const scales = new Map([
  ['rupee', 0], ['rupees', 0], ['inr', 0],
  ['lakh', 5], ['lakhs', 5], ['crore', 7], ['crores', 7],
])

export const clean = value => typeof value === 'string' ? value.trim() : ''
const identifier = value => Number.isSafeInteger(value) ? String(value) : clean(value) || null
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)

export function readSource(input) {
  let source
  try {
    source = typeof input === 'string'
      ? JSON.parse(input.replace(/^\uFEFF/, ''))
      : structuredClone(input)
  } catch {
    throw new TypeError('Cannot read the company file. Provide valid JSON.')
  }
  if (!isRecord(source) || !Array.isArray(source.filings)) {
    throw new TypeError('Expected one company object with a filings array.')
  }
  return source
}

function parseDate(value) {
  const text = clean(value)
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
  const date = iso ? text : dmy && [dmy[3], dmy[2], dmy[1]].join('-')
  if (!date || Number(date.slice(0, 4)) < 1000) return null
  const ms = Date.parse(date + 'T00:00:00Z')
  return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(date) ? date : null
}

function parseYear(value) {
  const match = /^([1-9]\d{3})-(\d{2}|\d{4})$/.exec(clean(value))
  if (!match) return null
  const year = Number(match[1])
  return String(year + 1).slice(-match[2].length) === match[2] ? year : null
}

function filingYear(date) {
  if (!date) return null
  return Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 4 ? 1 : 0)
}

// Shift decimal digits before converting to integer paise. Reject unsafe or sub-paise values.
function toRupees(value, scale) {
  if (!Number.isFinite(value) || scale === undefined) return null
  const [mantissa, exponent = '0'] = Math.abs(value).toString().split('e')
  const [whole, fraction = ''] = mantissa.split('.')
  const shift = scale + 2 + Number(exponent) - fraction.length
  if (shift < 0 || shift > 15) return null
  const paise = Number(whole + fraction + '0'.repeat(shift))
  if (!Number.isSafeInteger(paise)) return null
  return value < 0 ? -paise / 100 : paise / 100
}

// Compare all fields, including extensions, independent of JSON object key order.
function fingerprint(row, date) {
  return JSON.stringify({ ...row, filed: date ?? row.filed }, (_, value) =>
    isRecord(value) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value)
}

function normalizeRow(row, index, diagnostics) {
  const refs = [index]
  const problem = (code, field) => diagnostics.push({ code, field, refs })
  if (!isRecord(row) || !clean(row.form)) {
    problem('invalid-record', 'form')
    return null
  }
  const id = identifier(row.id)
  const form = clean(row.form).toLowerCase()
  const date = parseDate(row.filed)
  const annual = form === 'accounts' || form === 'annual return'
  const declared = parseYear(row.financial_year)
  if (!id) problem('missing-id', 'id')
  if (!date) problem('invalid-date', 'filed')
  if (declared === null && (annual || row.financial_year != null)) {
    problem('invalid-year', 'financial_year')
  }
  const record = {
    refs, id, form, date, year: annual ? declared : declared ?? filingYear(date),
    revised: clean(row.note).toLowerCase() === 'revised' || row.revised === true,
  }
  function money(field, scale) {
    const amount = toRupees(row[field], scale)
    if (amount === null || (amount < 0 && field.endsWith('_inr'))) {
      problem('invalid-amount', field)
      return null
    }
    return amount
  }
  function count(field) {
    if (Number.isSafeInteger(row[field]) && row[field] >= 0) return row[field]
    problem('invalid-count', field)
    return null
  }
  function name(field) {
    const text = clean(row[field])
    if (!text) problem('missing-name', field)
    return text || null
  }
  switch (form) {
    case 'accounts': {
      const scale = scales.get(clean(row.unit).toLowerCase())
      if (scale === undefined) problem('unknown-unit', 'unit')
      record.revenue = scale === undefined ? null : money('revenue', scale)
      record.profit = scale === undefined ? null : money('profit', scale)
      break
    }
    case 'annual return':
      record.shareholders = count('shareholders')
      break
    case 'director joined':
    case 'director left':
      record.name = name('name')
      break
    case 'incorporation':
      record.capital = money('capital_inr', 0)
      record.directors = Array.isArray(row.directors) ? row.directors.map(clean).filter(Boolean) : []
      if (!record.directors.length || record.directors.length !== row.directors.length) {
        problem('invalid-directors', 'directors')
      }
      break
    case 'share allotment':
      record.shares = count('shares')
      record.raised = money('raised_inr', 0)
      break
    case 'loan registered':
    case 'loan repaid':
      record.lender = name('lender')
      record.amount = money('amount_inr', 0)
      record.loanId = identifier(row.loan_id)
      break
  }
  return record
}

export function normalize(rows, diagnostics, adjustments) {
  const records = []
  const conflicts = []
  const ids = new Map()
  for (const [index, row] of rows.entries()) {
    const record = normalizeRow(row, index, diagnostics)
    if (!record) continue
    if (!record.id) records.push(record)
    else {
      if (!ids.has(record.id)) ids.set(record.id, [])
      ids.get(record.id).push(record)
    }
  }
  for (const [id, group] of ids) {
    const first = group[0]
    if (group.length > 1) {
      const refs = group.flatMap(r => r.refs)
      const keys = new Set(group.map(r => fingerprint(rows[r.refs[0]], r.date)))
      if (keys.size !== 1) {
        diagnostics.push({ code: 'conflicting-id', id, refs })
        for (const record of group) conflicts.push(record)
        continue
      }
      first.refs = refs
      adjustments.push({ code: 'duplicate', id, refs })
    }
    records.push(first)
  }
  records.sort((a, b) =>
    (a.date ?? '9999-99-99').localeCompare(b.date ?? '9999-99-99') ||
    (a.id ?? '').localeCompare(b.id ?? '') || a.refs[0] - b.refs[0])
  return { records, conflicts }
}

import { clean, normalize, readSource } from './normalize.mjs'
import { analyseYears } from './checks.mjs'

function selectAnnual(candidates, diagnostics, adjustments) {
  if (!candidates.length) return { status: 'missing', selected: null }
  if (candidates.length === 1) return { status: 'selected', selected: candidates[0] }

  // Sorted by filing date. A later date alone does not establish a revision.
  const latest = candidates.at(-1)
  const refs = candidates.flatMap(record => record.refs)
  const { form, year } = latest
  if (!latest.revised || !latest.date || candidates.at(-2).date === latest.date) {
    diagnostics.push({ code: 'ambiguous-annual', form, year, refs })
    return { status: 'ambiguous', selected: null }
  }
  adjustments.push({ code: 'revision', form, year, refs, selectedRefs: latest.refs })
  return { status: 'selected', selected: latest }
}

function buildYears(records, conflicts, diagnostics, adjustments) {
  const byYear = new Map()
  function place(record, disputed) {
    const { year } = record
    if (year === null) return
    if (!byYear.has(year)) byYear.set(year, { filings: [], disputed: [] })
    byYear.get(year)[disputed ? 'disputed' : 'filings'].push(record)
  }
  for (const record of records) place(record, false)
  for (const record of conflicts) place(record, true)

  // Keep both endpoints of very long gaps without manufacturing centuries of empty rows.
  const years = []
  const periods = []
  for (const year of [...byYear.keys()].sort((a,b) => a-b)) {
    const previous = periods.at(-1)
    if (year - previous > 101) {
      const refs = [previous,year].flatMap(endpoint => {
        const { filings, disputed } = byYear.get(endpoint)
        return [...filings,...disputed].flatMap(r => r.refs)
      })
      diagnostics.push({ code:'long-gap', refs })
    } else if (previous != null) {
      for (let gap = previous + 1; gap < year; gap++) periods.push(gap)
    }
    periods.push(year)
  }
  for (const year of periods) {
    const { filings = [], disputed = [] } = byYear.get(year) ?? {}
    // A disputed revision must not silently reinstate an older filing.
    const select = form => disputed.some(r => r.form === form)
      ? { status: 'ambiguous', selected: null }
      : selectAnnual(filings.filter(r => r.form === form), diagnostics, adjustments)
    const accounts = select('accounts')
    const annualReturn = select('annual return')
    years.push({
      year, label: year + '-' + String(year + 1).slice(-2),
      filings, disputed,
      events: filings.filter(r => r.form !== 'accounts' && r.form !== 'annual return'),
      accounts: accounts.selected, accountsStatus: accounts.status,
      annualReturn: annualReturn.selected, returnStatus: annualReturn.status,
      revenue: accounts.selected?.revenue ?? null,
      profit: accounts.selected?.profit ?? null,
      flagged: [],
    })
  }
  return years
}

/** Browser-safe entry point. All refs are zero-based indexes into source.filings. */
export function processFilings(input) {
  const source = readSource(input)
  const diagnostics = []
  const adjustments = []
  if (!clean(source.company)) diagnostics.push({ code: 'missing-company', refs: [] })
  const { records, conflicts } = normalize(source.filings, diagnostics, adjustments)
  const years = buildYears(records, conflicts, diagnostics, adjustments)
  const reviews = analyseYears(years, records, diagnostics)
  const complete = years.filter(y => y.revenue !== null && y.profit !== null)
  return {
    company: clean(source.company) || 'Unnamed company',
    source, records, years,
    unplaced: records.filter(record => record.year === null),
    reviews, diagnostics, adjustments,
    latestComplete: complete.at(-1) ?? null,
    latestResult: years.findLast(y => y.revenue != null || y.profit != null) ?? null,
    coverage: {
      inputRows: source.filings.length,
      retainedFilings: records.length,
      years: years.length,
      completeYears: complete.length,
      missingAccounts: years.filter(y => y.accountsStatus === 'missing').map(y => y.label),
      missingReturns: years.filter(y => y.returnStatus === 'missing').map(y => y.label),
    },
  }
}

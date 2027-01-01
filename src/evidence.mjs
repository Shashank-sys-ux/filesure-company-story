import { exact, fy, plural } from './story.mjs'

// One entry per input row, even if its ID is missing, disputed or repeated.
export function evidenceFor(data) {
  const years = new Map(data.years.map(y => [y.year,y]))
  const rows = data.source.filings.map(() => ({
    label: 'Excluded', reason: 'This record could not be read.', status: 'excluded'
  }))
  for (const y of data.years) {
    for (const r of y.disputed) rows[r.refs[0]].period = 'FY ' + fy(y)
  }
  for (const d of data.diagnostics) {
    if (d.code !== 'conflicting-id') continue
    for (const i of d.refs) {
      rows[i].label = 'Conflicting ID · Excluded'
      rows[i].reason = 'Conflicting versions share this ID. No version was selected.'
    }
  }
  let duplicates = 0
  for (const record of data.records) {
    const { refs, form, revised } = record
    const year = years.get(record.year)
    const accounts = form === 'accounts'
    const annual = accounts || form === 'annual return'
    const chosen = accounts ? year?.accounts : year?.annualReturn
    const conflict = (accounts ? year?.accountsStatus : year?.returnStatus) === 'ambiguous'
    const version = revised ? 'Revised' : 'Original'
    let status = 'kept', label = '', reason = ''
    if (!year) {
      label = 'Unplaced'
      reason = 'No usable financial year. Kept outside the timeline.'
    } else if (annual && conflict) {
      status = 'excluded'
      label = 'Unresolved'
      reason = 'Competing records could not be resolved. No figures were used.'
    } else if (annual && chosen !== record) {
      label = version + ' · Superseded'
      reason = 'Replaced by ' + (chosen?.id || 'a later revision') + '. These figures were not used.'
      status = 'replaced'
    } else if (annual) {
      const fields = accounts ? ['revenue','profit'] : ['shareholders']
      const used = fields.filter(k => record[k] != null)
      status = used.length ? 'selected' : 'excluded'
      label = version + ' · ' + (used.length === fields.length ? 'Used' : used.length ? 'Partial' : 'No usable figures')
      if (used.length !== fields.length) reason = used.length ? 'Only ' + used[0] + ' was available.' : 'No usable values were supplied.'
      else if (revised) reason = 'Selected because this filing was explicitly marked as revised.'
      else if (refs.length > 1) reason = 'Matching copies count as one filing. This is the first copy in file order.'
      if (accounts && used.length && year.flagged.length) {
        label += ' · Review'
        reason += ' Figures are displayed as filed. We skipped affected growth comparisons.'
      }
    } else if (refs.length > 1) label = 'Counted once'
    const values = accounts ? 'Revenue ' + exact(record.revenue) + ' · Profit ' + exact(record.profit) : ''
    const period = year ? 'FY ' + fy(year) : ''
    rows[refs[0]] = { label, status, reason, values, period }
    for (let n = 1; n < refs.length; n++) {
      duplicates++
      rows[refs[n]] = {
        period, values, label: 'Duplicate · Excluded', status: 'duplicate',
        reason: 'Matches row ' + (refs[0]+1) + ' after date formatting. This copy was not counted.'
      }
    }
  }
  const { retainedFilings, inputRows } = data.coverage
  const excluded = inputRows - retainedFilings - duplicates
  const count = excluded ? plural(inputRows,'record') + ' · ' + plural(excluded,'row') + ' excluded' : plural(retainedFilings, 'filing') +
    (inputRows !== retainedFilings ? ' from ' + plural(inputRows,'record') : '')
  const summary = (excluded ? plural(retainedFilings,'filing') + ' retained from ' + plural(inputRows,'record') : count) + '.' +
    (duplicates ? ' We counted each filing once and kept ' + plural(duplicates,'duplicate') + ' for reference.' : '') +
    (excluded ? ' We excluded ' + plural(excluded,'unusable or conflicting row') + '.' : '')
  return { rows, summary, count }
}

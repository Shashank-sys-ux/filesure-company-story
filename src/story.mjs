import { OUTLIER_FACTOR } from './data/checks.mjs'

export const num = (n, digits = 2) => n.toLocaleString('en-IN', { maximumFractionDigits: digits })
export function money(value, short = false) {
  if (value == null) return '—'
  const n = Math.abs(value)
  const [unit, suffix] = n >= 1e7 ? [1e7, short ? ' Cr' : ' crore'] :
    n >= 1e5 ? [1e5, short ? ' L' : ' lakh'] : [1, '']
  return (value < 0 ? '−' : '') + '₹' + num(n / unit) + suffix
}
export const exact = n => n == null ? '—' : (n < 0 ? '−' : '') + '₹' + num(Math.abs(n))
export const pct = n => n == null ? '—' : num(n, 1) + '%'
export const fy = y => y.label.replace('-', '–')
export const date = iso => iso ? new Date(iso).toLocaleDateString('en-GB', {
  timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric'
}) : 'Date unavailable'
export const plural = (n, noun) => num(n) + ' ' + noun + (n === 1 ? '' : 's')
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1)

function businessEvents(years) {
  const shares = years.findLast(y => y.events.some(e => e.form === 'share allotment' && e.raised > 0 && !e.dateQuestioned))
  const board = years.findLast(y => y.events.some(e => ['director joined','director left'].includes(e.form) && !e.dateQuestioned))
  const events = []
  if (shares) {
    const issue = shares.events.findLast(e => e.form === 'share allotment' && e.raised > 0 && !e.dateQuestioned)
    events.push([shares.year, 'A share issue raised ' + money(issue.raised) + ' in ' + fy(shares) + '.'])
  }
  if (board) events.push([board.year, 'The ' + fy(board) + ' filings show a board change.'])
  if (!events.length) {
    const recent = years.findLast(y => y.events.some(e => e.form !== 'incorporation' && !e.dateQuestioned))
    if (recent) {
      const event = recent.events.findLast(e => e.form !== 'incorporation' && !e.dateQuestioned)
      events.push([recent.year, 'The ' + fy(recent) + ' filings include “' + event.form + '”.'])
    }
  }
  return events
}

const resultText = profit => profit < 0 ? 'a loss of ' + money(-profit) :
  profit === 0 ? 'a break-even result' : 'a profit of ' + money(profit)

export function overview(data) {
  const { years, latestResult: last, records } = data
  if (!data.source.filings.length) return { title:'No dated history available',
    text:'This file contains no filings. Open another JSON file to explore its story.' }

  const start = records.find(r => r.form === 'incorporation' && !r.dateQuestioned)
  const context = businessEvents(years)
  const turnaround = years.find(y => last && y.year < last.year && y.profitTransition === 'turned-profitable' && !y.flagged.length)
  if (start) {
    const founding = 'in ' + start.date.slice(0,4) + (start.capital != null ? ' with ' + money(start.capital) + ' in capital' : '')
    context.push([start.year, turnaround ? 'Incorporated ' + founding + ', the company turned profitable in ' + fy(turnaround) + '.' :
      'The company was incorporated ' + founding + '.'])
  } else if (turnaround) context.push([turnaround.year,'The company turned profitable in ' + fy(turnaround) + '.'])
  const history = () => context.sort((a,b) => a[0]-b[0]).map(entry => entry[1]).join(' ')
  const newest = years.findLast(y => y.accountsStatus !== 'missing')
  const unresolved = newest && newest !== last ? 'Accounts for ' + fy(newest) +
    (newest.accountsStatus === 'ambiguous' ? ' conflict. No version was selected.' : ' have no usable figures.') : ''
  if (!last) {
    return { title: years.length ? 'The company’s filing history' : 'No dated history available',
      text: [history(), unresolved || 'No financial results could be placed on the timeline.'].filter(Boolean).join(' ') }
  }

  const first = years.find(y => y.profit !== null || y.revenue !== null)
  const partial = last.revenue == null || last.profit == null
  const compare = !partial && !unresolved && !last.flagged.length && !first.flagged.length && first !== last
  const recovery = compare && first.profit < 0 && last.profit > 0
  let title = 'Reported results for ' + fy(last)
  let accent = ''
  if (last.accounts.dateQuestioned) {
    title = 'Check the dates for ' + fy(last)
  } else if (recovery) {
    title = first.year === start?.year ? 'From a first‑year loss to' : 'From a loss in ' + fy(first) + ' to'
    accent = money(last.profit) + ' in profit'
  } else if (last.profit < 0) {
    title = 'A reported loss of ' + money(-last.profit)
    accent = 'in ' + fy(last)
  } else if (compare && first.revenue != null && money(first.revenue) !== money(last.revenue)) {
    title = 'Revenue ' + (first.revenue < last.revenue ? 'rose' : 'fell') + ' from ' + money(first.revenue)
    accent = 'to ' + money(last.revenue)
  }
  const setback = years.find(y => y.year < last.year && y.profitTransition === 'turned-loss-making' && !y.flagged.length)
  if (setback) context.push([setback.year,'The company lost ' + money(-setback.profit) + ' in ' + fy(setback) + '.'])
  const figures = []
  if (last.revenue != null) figures.push(money(last.revenue) + ' in revenue')
  if (last.profit != null && (last.profit >= 0 || last.accounts.dateQuestioned)) figures.push(resultText(last.profit))
  const peak = compare && last.profit > 0 && years.some(y => y !== last && y.profit !== null) &&
    years.every(y => y === last || y.profit === null || y.profit < last.profit)
  const latest = [
    figures.length ? (last.accounts.dateQuestioned ? 'The accounts marked ' + fy(last) + ' show ' :
      'In ' + fy(last) + ', the company reported ') + figures.join(' and ') +
      (peak ? ', the highest profit in the available accounts.' : '.') : '',
    partial ? (last.profit == null ? 'Profit' : 'Revenue') + ' is unavailable for ' + fy(last) + '.' : '',
    last.accounts.dateQuestioned ? 'The filing date needs review before comparing years.' :
      last.flagged.length ? 'These results need review.' : ''
  ].filter(Boolean).join(' ')
  const text = [history(), latest, unresolved].filter(Boolean).join(' ')
  return { title, accent, text }
}

function eventText(e) {
  switch (e.form) {
    case 'incorporation':
      return (e.directors.length ? new Intl.ListFormat('en').format(e.directors) +
        (e.directors.length === 1 ? ' was named a director' : ' were named directors') + ' at incorporation.' :
        'The company was incorporated.') + (e.capital != null ? ' Starting capital was ' + money(e.capital) + '.' : '')
    case 'share allotment':
      return e.raised != null ? 'The company raised ' + money(e.raised) + (e.shares != null ? ' by issuing ' + plural(e.shares, 'share') : ' through a share allotment') + '.' : 'A share allotment was filed.'
    case 'director joined':
    case 'director left':
      return (e.name || 'A director') + (e.form === 'director joined' ? ' joined' : ' left') + ' the board.'
    case 'loan registered':
    case 'loan repaid':
      return 'A loan ' + (e.form === 'loan registered' ? 'registration' : 'repayment') + (e.amount != null ? ' of ' + money(e.amount) : '') +
        (e.lender ? ' involving ' + e.lender : '') + ' was filed.'
    default: return cap(e.form) + ' was filed.'
  }
}

// Choose turning points across the whole history, independently of display order.
export function milestones(years) {
  const result = new Map()
  const firstProfit = years.find(y => y.profit > 0)
  const setback = years.find(y => y.profitTransition === 'turned-loss-making')
  const latest = years.findLast(y => y.profit !== null)
  if (firstProfit?.profitTransition === 'turned-profitable' && !firstProfit.flagged.length)
    result.set(firstProfit.year,'turnaround')
  if (setback && !setback.flagged.length) result.set(setback.year,'setback')
  if (latest?.profit > 0 && !latest.flagged.length && latest !== firstProfit &&
      !years.some(y => y.year >= latest.year && y.accountsStatus !== 'missing' && (y !== latest || y.revenue == null)) &&
      years.every(y => y === latest || y.profit === null || y.profit < latest.profit))
    result.set(latest.year,'peak')
  return result
}

export function chapter(y, previous, reviews, milestone) {
  const inc = y.events.find(e => e.form === 'incorporation')
  const shares = y.events.find(e => e.form === 'share allotment')
  const board = y.events.some(e => ['director joined','director left'].includes(e.form))
  const loan = reviews.find(r => r.code === 'loan-chronology')
  const change = y.revenueGrowthPct
  const detail = []
  let title = 'The year in filings', topic = ''
  if (milestone === 'turnaround') title = 'First reported profit of ' + money(y.profit)
  else if (milestone === 'setback') title = 'A swing to a ' + money(-y.profit) + ' loss'
  else if (milestone === 'peak') title = 'Profit reaches a new high of ' + money(y.profit)
  else if (y.accountsStatus === 'ambiguous') title = 'Conflicting accounts'
  else if (y.disputed.length) title = 'Conflicting filing records'
  else if (y.accounts?.dateQuestioned) title = 'The filing date needs review'
  else if (y.flagged.length) title = 'An unusual year in the accounts'
  else if (inc) title = 'The company takes shape'
  else if (y.profitTransition === 'turned-profitable') title = 'The business turns a profit'
  else if (y.profitTransition === 'turned-loss-making') title = 'A profit turns into a loss'
  else if (shares?.raised != null) {
    topic = 'shares'
    title = 'New shares bring in ' + money(shares.raised)
  }
  else if (board) title = 'A change in the boardroom'
  else if (previous?.accountsStatus === 'missing' && y.profit > 0) title = 'The next accounts show a profit'
  else if (change != null && Math.abs(change) >= 0.05) {
    topic = 'revenue'
    title = 'Revenue ' + (change > 0 ? 'grows ' : 'falls ') + pct(Math.abs(change))
  } else if (y.profit != null) {
    topic = 'profit'
    title = y.profit < 0 ? 'A loss of ' + money(-y.profit) : y.profit === 0 ? 'The company breaks even' : money(y.profit) + ' in reported profit'
  }
  else if (y.revenue != null) title = 'Reported revenue of ' + money(y.revenue)
  else if (y.events.length) title = cap(y.events[0].form)
  else if (!y.filings.length) title = 'No records available'
  if (y.disputed.length) detail.push('Records with the same ID disagree. The disputed rows are available for inspection.')
  if (topic === 'shares' && shares.shares != null && y.events.length===1) {
    detail.push('The company issued ' + plural(shares.shares, 'share') + '.')
  } else if (board && y.events.length===2 && y.events[0].date && y.events[0].date===y.events[1].date &&
      y.events.every(e=>e.name && ['director joined','director left'].includes(e.form))) {
    detail.push('Two board changes were filed on ' + date(y.events[0].date) + '. ' + y.events.map(e =>
      e.name + (e.form==='director left' ? ' left' : ' joined')).join(' and ') + '.')
  } else if (loan?.basis === 'lender-and-amount' && y.events.length === 2 &&
      y.events.every(e => loan.refs.includes(e.refs[0]))) {
    const e = y.events[0]
    detail.push('Two filings mention ' + e.lender + ' and ' + money(e.amount) +
      '. The repayment was filed first. These could be separate loans.')
  } else if (y.events.length <= 3) detail.push(...y.events.map(eventText))
  else detail.push(...y.events.slice(0, 2).map(eventText), plural(y.events.length - 2, 'other event') + ' recorded.')
  if (y.revenue !== null || y.profit !== null) {
    const growth = change > 100 && topic !== 'revenue' ? 'Revenue more than doubled to ' :
      change < -0.05 ? 'Revenue fell ' + pct(-change) + ' to ' : change > 0.05 ? 'Revenue rose to ' : 'Revenue was '
    const revenue = y.revenue == null ? 'Revenue is unavailable' : growth + money(y.revenue)
    const result = y.profit == null ? 'profit is unavailable' : resultText(y.profit)
    if (milestone === 'turnaround' && change != null) {
      const format = money(previous.revenue) === money(y.revenue) ? exact : money
      detail.push('Revenue ' + (change < 0 ? 'fell' : change > 0 ? 'rose' : 'held steady') +
        (change === 0 ? ' at ' : ' from ' + format(previous.revenue) + ' to ') + format(y.revenue) +
        '. A year earlier, the company had lost ' + money(-previous.profit) + '.')
    } else if (milestone === 'setback' && change!==null) {
      detail.unshift(revenue + ', after a year with ' + money(previous.profit) + ' in profit.')
    } else if (milestone === 'peak' && y.revenue > 0) {
      detail.push('Revenue reached ' + money(y.revenue) + '. The company earned about ₹' +
        num(y.marginPct,1) + ' in profit for every ₹100 of revenue.')
    } else if (y.profitTransition === 'turned-loss-making') {
      detail.unshift(revenue + '. Last year’s ' + money(previous.profit) + ' profit became ' + result + '.')
    } else if (y.accounts?.revised) {
      detail.push('The revised accounts show ' + (y.revenue == null ? 'no revenue figure' : money(y.revenue)+' in revenue') +
        (y.profit == null ? '.' : ' and ' + result + '.'))
    } else if (y.revenue > 0 && y.profit > 0 && !y.flagged.length && topic === 'profit') {
      detail.push(revenue + '. The company earned about ₹' + num(y.marginPct,1) + ' in profit for every ₹100 of revenue.')
    } else detail.push(revenue + (y.profit == null ? ' and ' : ', with ') + result + '.')
  } else if (y.accountsStatus !== 'missing') detail.push('Financial figures could not be resolved for this year.')
  else if (y.filings.length || y.disputed.length) {
    if (!detail.length) detail.push('No accounts are available for this year.')
  }
  else detail.push('This year is a gap in the supplied file.')
  if (y.annualReturn?.shareholders != null && y.annualReturn.shareholders !== previous?.annualReturn?.shareholders)
    detail.push('The annual return lists ' + plural(y.annualReturn.shareholders, 'shareholder') + '.')
  if (y.flagged.length) detail.push('The reported figures are shown unchanged.')
  return { title, text: detail.join(' ') }
}

export function reviewCopy(review, data) {
  if (review.code === 'loan-chronology') {
    const sameId = review.basis === 'loan-id'
    return {
      title: 'Loan filing dates',
      text: 'The repayment filing (' + date(review.repaymentDate) + ') predates the registration (' + date(review.registrationDate) +
        '). ' + (sameId ? 'Both share a loan ID.' : 'Both list ' + review.lender + ' and ' + money(review.amount) + ', but they could be different loans.') +
        ' These are filing dates. The outstanding balance is unknown.'
    }
  }
  const index = data.years.findIndex(y => y.year === review.year)
  const metric = review.metrics[0]
  const [a,b,c] = data.years.slice(index - 1,index + 2)
  if (review.code === 'latest-change') return {
    title: 'Large revenue change in ' + fy(b),
    text: 'Revenue went from ' + money(a.revenue) + ' in ' + fy(a) + ' to ' + money(b.revenue) +
      ' in ' + fy(b) + '. This crosses our ' + OUTLIER_FACTOR + '× review threshold. There is no later revenue figure for context. ' +
      'This may be a real business change. We kept both amounts and left out the growth rate until the figures can be checked.'
  }
  const margins = [a.marginPct,b.marginPct,c.marginPct]
  const similar = review.metrics.length === 2 && margins.every(n => n != null) &&
    Math.max(...margins) - Math.min(...margins) <= 1
  const context = similar ? ' Profit margins stayed close at ' + new Intl.ListFormat('en').format(margins.map((n,i) =>
    n.toFixed(2) + '% in ' + fy([a,b,c][i]))) +
    '. A unit change affecting both figures would leave the margin unchanged. Similar margins can also occur in normal business.' : ''
  return {
    title: 'Unusual ' + review.metrics.join(' and ') + ' in ' + fy(b),
    text: cap(metric) + ' went from ' + money(a[metric]) + ' to ' + money(b[metric]) + ', then to ' + money(c[metric]) +
      '. The ' + OUTLIER_FACTOR + '× check spots unusually large differences from both neighbouring years. It cannot prove an error.' +
      context + ' Check the reported unit. We kept the figures and omitted affected growth comparisons.'
  }
}

const explanations = {
  'missing-company': 'The file has no usable company name. We show a placeholder.',
  'invalid-record': 'A filing needs an object with a form name. These rows remain available in the source viewer.',
  'missing-id': 'Without an ID, we count each row separately because we cannot confirm duplicates.',
  'invalid-date': 'The filing date is missing or invalid. We keep any usable stated year and cannot confirm the filing order.',
  'invalid-year': 'We need consecutive years such as 2022–23. Annual filings without a valid period stay outside the timeline. Other events use their filing date when available.',
  'invalid-amount': 'The amount is missing or cannot be read as a valid number in rupees and paise. We keep the other usable figures.',
  'unknown-unit': 'The unit is missing or unsupported. We cannot convert these accounts to rupees, so both figures stay blank.',
  'invalid-count': 'This count must be a whole number of zero or more. We left it out.',
  'missing-name': 'The name is missing or blank. The filing remains available.',
  'invalid-directors': 'The director list is missing or incomplete. Only usable names are shown.',
  'conflicting-id': 'The same ID has different details. We retained all versions for inspection and excluded them from calculations.',
  'ambiguous-annual': 'Several filings cover the same period. We could not identify a uniquely latest, explicitly revised version, so we used none of their figures.',
  'early-filing': 'The filing date is before the end of its stated financial year on 31 March. Check both dates. We kept the stated period and amounts.',
  'before-incorporation': 'The filing date or period end precedes the incorporation filing. The dates may need clarification. We kept the records as supplied.',
  'future-filing': 'The filing date is in the future. Check the date and stated year. Both are preserved.',
  'negative-revenue': 'Revenue is below zero. This can reflect adjustments. We kept the amount and omitted the margin and affected revenue growth rates.',
  'long-gap': 'More than 100 consecutive years have no records. Check the dates. We show both ends of the gap without adding blank years or comparing across it.'
}

export function diagnosticGroups(diagnostics) {
  const groups = new Map()
  for (const {code,field,refs} of diagnostics) {
    const subject = field?.replace(/_inr$/, '').replaceAll('_',' ')
    const title = code === 'invalid-amount' ? cap(subject) + ' unavailable' :
      code === 'invalid-count' ? 'Invalid count · ' + subject :
      cap(code.replaceAll('-',' ').replace(/\bid$/, 'ID'))
    if (!groups.has(title)) groups.set(title,{title,text:explanations[code],refs:new Set()})
    const group = groups.get(title)
    for (const i of refs) group.refs.add(i)
  }
  return Array.from(groups.values(),g => ({...g,refs:[...g.refs]}))
}

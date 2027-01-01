// A review threshold, never a unit correction. Compare integer paise at the boundary.
export const OUTLIER_FACTOR = 10
const paise = n => Math.round(n * 100)
const tenfold = (a,b) => paise(a) >= paise(b) * OUTLIER_FACTOR

function unusual(before, current, after) {
  if (!(before > 0 && after > 0) || current === null || current < 0) return false
  return tenfold(Math.min(before,after), current) || tenfold(current, Math.max(before,after))
}

function checkDatesAndRevenue(records, years, diagnostics) {
  const start = records.find(r => r.form === 'incorporation' && r.date)
  const today = new Date().toISOString().slice(0,10)
  for (const r of records) {
    const annual = r.form === 'accounts' || r.form === 'annual return'
    const periodEnd = annual && r.year != null ? (r.year + 1) + '-03-31' : null
    const warn = (code, refs = r.refs) => diagnostics.push({code, refs})
    const early = periodEnd && r.date && r.date < periodEnd
    const predates = start && ((periodEnd && periodEnd < start.date) || (r.date && r.date < start.date))
    if (r.date > today) warn('future-filing')
    if (early) warn('early-filing')
    if (predates) warn('before-incorporation', [...start.refs,...r.refs])
    if (r.revenue < 0) warn('negative-revenue')
    r.dateQuestioned = !r.date || r.date > today || !!early || !!predates
  }
  for (const y of years) {
    if (y.accounts?.dateQuestioned) y.flagged.push('revenue','profit')
    else if (y.revenue < 0) y.flagged.push('revenue')
  }
}

function financialReviews(years) {
  const reviews = []
  for (let i = 1; i < years.length - 1; i++) {
    const window = years.slice(i - 1, i + 2)
    if (window[2].year - window[0].year !== 2 || window.some(y => y.accounts?.dateQuestioned)) continue
    const metrics = ['revenue', 'profit'].filter(metric =>
      unusual(...window.map(year => year[metric])))
    if (!metrics.length) continue
    years[i].flagged.push(...metrics)
    reviews.push({
      code: 'unusual-financials', year: years[i].year, metrics,
      refs: window.flatMap(y => y.accounts.refs),
    })
  }
  // A final change has no following year for confirmation. Don't double-count a rebound.
  const i = years.findLastIndex(y => y.revenue !== null)
  const a = years[i-1], b = years[i]
  if (a && a.year + 1 === b.year && a.revenue > 0 && b.revenue >= 0 &&
      !a.flagged.includes('revenue') && !b.flagged.includes('revenue') &&
      (tenfold(a.revenue,b.revenue) || tenfold(b.revenue,a.revenue))) {
    b.flagged.push('revenue')
    reviews.push({code:'latest-change', year:b.year, metrics:['revenue'],
      refs:[...a.accounts.refs, ...b.accounts.refs]})
  }
  return reviews
}

function loanReviews(records) {
  const groups = new Map()
  for (const r of records) {
    if (!r.date || !['loan registered', 'loan repaid'].includes(r.form)) continue
    if (!r.loanId && (!r.lender || !(r.amount > 0))) continue
    const key = r.loanId ? ['id', r.loanId] : ['terms', r.lender.toLowerCase(), r.amount]
    const token = JSON.stringify(key)
    if (!groups.has(token)) groups.set(token, [])
    groups.get(token).push(r)
  }
  const reviews = []
  for (const group of groups.values()) {
    // Compare filing chronology only. An earlier registration makes a later match ambiguous.
    const registration = group.find(r => r.form === 'loan registered')
    if (!registration) continue
    const early = group.filter(r => r.form === 'loan repaid' && r.date < registration.date)
    if (early.length) reviews.push({
      code: 'loan-chronology', year: early[0].year,
      repaymentDate: early[0].date, registrationDate: registration.date,
      lender: registration.lender, amount: registration.amount,
      basis: registration.loanId ? 'loan-id' : 'lender-and-amount',
      refs: [...early.flatMap(r => r.refs), ...registration.refs],
    })
  }
  return reviews
}

function growth(previous, current, key) {
  if (!previous || !(previous[key] > 0) || current[key] === null || current[key] < 0 ||
      previous.flagged.includes(key) || current.flagged.includes(key)) return null
  return ((current[key] - previous[key]) / previous[key]) * 100
}

function profitTransition(previous, current) {
  if (!previous || previous.flagged.includes('profit') || current.flagged.includes('profit')) return null
  if (previous.profit < 0 && current.profit > 0) return 'turned-profitable'
  if (previous.profit > 0 && current.profit < 0) return 'turned-loss-making'
  return null
}

export function analyseYears(years, records, diagnostics) {
  checkDatesAndRevenue(records, years, diagnostics)
  const reviews = [...loanReviews(records), ...financialReviews(years)]
  for (const [index, year] of years.entries()) {
    const previous = years[index - 1]?.year === year.year - 1 ? years[index - 1] : null
    year.marginPct = year.revenue > 0 && year.profit !== null
      ? year.profit / year.revenue * 100 : null
    year.revenueGrowthPct = growth(previous, year, 'revenue')
    year.profitGrowthPct = growth(previous, year, 'profit')
    year.profitTransition = profitTransition(previous, year)
    year.comparisonRefs = year.accounts && previous?.accounts
      ? [...previous.accounts.refs, ...year.accounts.refs] : []
  }
  return reviews
}

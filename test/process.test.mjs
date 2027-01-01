import test from 'node:test'
import assert from 'node:assert/strict'
import { processFilings } from '../src/data/process.mjs'

const run = (...filings) => processFilings({ company: 'Example', filings })
const account = (year, changes = {}) => ({
  id: 'A' + year, form: 'Accounts', filed: (year + 1) + '-08-01',
  financial_year: year + '-' + (year + 1), unit: 'rupees', revenue: 200, profit: 10,
  ...changes,
})
const event = (id, filed, changes = {}) => ({
  id, filed, form: 'Director joined', name: 'Alex', financial_year: null, ...changes,
})
const codes = result => result.diagnostics.map(d => d.code)

test('malformed JSON and wrong document shapes give readable errors', () => {
  assert.throws(() => processFilings('{'), /valid JSON/)
  for (const input of [null, [], 'null', {}, { filings: 'no' }]) {
    assert.throws(() => processFilings(input), /filings array/)
  }
})

test('empty input and missing company name have a safe result', () => {
  const r = processFilings('\uFEFF{"filings":[]}')
  assert.equal(r.company, 'Unnamed company')
  assert.deepEqual(codes(r), ['missing-company'])
  assert.deepEqual(r.years, [])
  assert.equal(r.latestComplete, null)
  assert.deepEqual(r.reviews, [])
})

test('bad rows do not discard valid neighbours or their original source indexes', () => {
  const r = run(7, null, {}, account(2002), ['Accounts'])
  assert.equal(r.diagnostics.length, 4)
  assert.deepEqual(r.latestComplete.accounts.refs, [3])
  assert.equal(r.source.filings.length, 5)
})

test('caller input stays untouched and the source snapshot is independent', () => {
  const row = account(2001, { unit: ' Lakhs ', extra: { values: [9] } })
  const input = { company: 'Atlas', filings: [row, account(2000)] }
  const before = structuredClone(input)
  const r = processFilings(input)
  assert.deepEqual(input, before)
  row.extra.values[0] = 8
  assert.deepEqual(r.source, before)
  assert.equal(r.latestComplete.revenue, 20000000)
  assert.deepEqual(r.latestComplete.comparisonRefs, [1, 0])
})

test('equivalent dates and reordered keys collapse only within the same ID', () => {
  const a = account(2000, { extra: { alpha: 2, beta: 1 } })
  const b = { ...a, filed: '01/08/2001', extra: { beta: 1, alpha: 2 } }
  const r = run(b, a, a)
  assert.equal(r.records.length, 1)
  assert.equal(r.adjustments[0].code, 'duplicate')
  assert.deepEqual(r.latestComplete.accounts.refs, [0, 1, 2])
  assert.equal(r.source.filings[0].filed, '01/08/2001')
  assert.equal(r.source.filings[1].filed, '2001-08-01')
  assert.equal(run(event('x', a.filed), event('y', a.filed)).records.length, 2)
})

test('conflicting IDs are quarantined, even when another copy matches', () => {
  const a = account(2004)
  const r = run(a, { ...a, profit: 11 }, a)
  assert.deepEqual(codes(r), ['conflicting-id'])
  assert.deepEqual(r.diagnostics[0].refs, [0, 1, 2])
  assert.deepEqual(r.records, [])
  assert.equal(r.latestComplete, null)
})

test('missing identifiers use separate source indexes', () => {
  const r = run(event(null, '2002-01-01'), event(null, '2002-01-01'))
  assert.equal(r.records.length, 2)
  assert.deepEqual(codes(r), ['missing-id', 'missing-id'])
})

test('conflicting numeric revision IDs block the old results and preserve the year', () => {
  const rev = account(2014, { id: 0, revised: true, filed: '2015-11-01' })
  const r = run(account(2014), rev, { ...rev, revenue: 500 })
  assert.deepEqual(codes(r), ['conflicting-id'])
  assert.equal(r.years[0].accountsStatus, 'ambiguous')
  assert.equal(r.years[0].revenue, null)
  assert.deepEqual(r.coverage.missingAccounts, [])
})

test('bad event fields are reported individually and unsupported forms remain inspectable', () => {
  const r = run(event('x', '2014-09-01', { form: 'Share allotment', shares: 2.5, raised_inr: -2 }),
    event('y', '2014-09-02', { form: 'Incorporation', capital_inr: 0, directors: null }),
    event('z', '2014-09-03', { form: 'Restructuring', details: 'New entity' }))
  assert.deepEqual(codes(r), ['invalid-count', 'invalid-amount', 'invalid-directors', 'before-incorporation'])
  assert.equal(r.records[0].raised, null)
  assert.equal(r.records[1].capital, 0)
  assert.equal(r.source.filings[r.records[2].refs[0]].details, 'New entity')
})

test('profit-only anomaly leaves revenue trends usable', () => {
  const r = run(account(2000), account(2001, { profit: 150 }), account(2002))
  assert.deepEqual(r.reviews[0].metrics, ['profit'])
  assert.equal(r.years[2].revenueGrowthPct, 0)
  assert.equal(r.years[2].profitGrowthPct, null)
})

test('latest explicitly revised version wins regardless of input order', () => {
  const original = account(2006)
  const revision = { ...original, id: 'b', filed: '2007-09-01', profit: 15, revised: true }
  const last = { ...original, id: 'c', filed: '2007-11-02', profit: 13, note: ' revised ' }
  for (const r of [run(last, original, revision), run(revision, last, original)]) {
    assert.equal(r.latestComplete.profit, 13)
    assert.deepEqual(r.years[0].filings.map(f => f.profit), [10, 15, 13])
    assert.equal(r.adjustments[0].code, 'revision')
    assert.equal(r.source.filings[r.adjustments[0].selectedRefs[0]].id, 'c')
  }
})

test('no winner for unmarked, tied, older or undated revisions', () => {
  for (const changes of [
    { filed: '2012-10-10' }, { note: 'Revised' },
    { note: 'Revised', filed: '2012-07-31' }, { note: 'Revised', filed: null },
  ]) {
    const r = run(account(2011), account(2011, { id: 'other', profit: 3, ...changes }))
    assert.equal(r.years[0].accountsStatus, 'ambiguous')
    assert.equal(r.years[0].profit, null)
    assert.ok(codes(r).includes('ambiguous-annual'))
    assert.deepEqual(r.coverage.missingAccounts, [])
  }
})

test('missing revised values are not silently backfilled from the original', () => {
  const r = run(account(2007), account(2007, {
    id: 'rev', filed: '2008-12-31', note: 'Revised', profit: null,
  }))
  assert.equal(r.years[0].revenue, 200)
  assert.equal(r.years[0].profit, null)
  assert.equal(r.latestComplete, null)
})

test('valid leap dates, April boundary, unknown forms and invalid dates', () => {
  const r = run(event('x', '2021-02-29'), event('y', '01/04/2020'),
    event('z', '2020-03-31'), event('q', '29/02/2020', { form: 'New form' }))
  assert.deepEqual(r.years.map(y => y.events.map(e => e.id)), [['q', 'z'], ['y']])
  assert.equal(r.unplaced[0].id, 'x')
  assert.deepEqual(codes(r), ['invalid-date'])
})

test('accounts use declared FY including century rollover, never a guessed year', () => {
  const r = run(account(1999, { financial_year: '1999-00', filed: '2002-11-01' }),
    account(2001, { financial_year: null }), account(2002, { financial_year: '2002-05' }))
  assert.deepEqual(r.years.map(y => y.label), ['1999-00'])
  assert.equal(r.unplaced.length, 2)
  assert.deepEqual(codes(r), ['invalid-year', 'invalid-year'])
})

test('mixed units, paise, margin, growth and rounded decimal inputs', () => {
  const r = run(account(2000, { revenue: 100000, profit: 10000 }),
    account(2001, { unit: 'LAKHS', revenue: 1.5, profit: 0.15 }),
    account(2002, { unit: 'crore', revenue: 1.01, profit: 0.100000001 }))
  const [, b, c] = r.years
  assert.deepEqual([b.revenue, b.profit, b.marginPct], [150000, 15000, 10])
  assert.deepEqual([b.revenueGrowthPct, b.profitGrowthPct], [50, 50])
  assert.equal(c.revenue, 10100000)
  assert.equal(c.profit, 1000000.01)
  assert.deepEqual(r.diagnostics, [])
})

test('unknown units and bad amounts never turn into zero', () => {
  for (const unit of ['billions', null, 'constructor']) {
    const r = run(account(2012, { unit }))
    assert.deepEqual(codes(r), ['unknown-unit'])
    assert.equal(r.years[0].revenue, null)
  }
  for (const value of [null, '', '456', true, Infinity, NaN, 0.001, 1e25, {}]) {
    const r = run(account(2012, { revenue: value }))
    assert.deepEqual(codes(r), ['invalid-amount'])
    assert.deepEqual([r.years[0].revenue, r.years[0].profit, r.years[0].marginPct], [null, 10, null])
  }
})

test('zero revenue and losses are valid, sign changes need no growth percentage', () => {
  const r = run(account(2001, { revenue: 0 }), account(2002, { profit: -12 }), account(2003))
  const [a, b, c] = r.years
  assert.deepEqual([a.marginPct, b.revenueGrowthPct, b.profitGrowthPct, c.profitGrowthPct],
    [null, null, null, null])
  assert.equal(b.marginPct, -6)
  assert.equal(b.profitTransition, 'turned-loss-making')
  assert.equal(c.profitTransition, 'turned-profitable')
  assert.deepEqual(r.reviews, [])
  assert.deepEqual(r.diagnostics, [])
})

test('gaps preserve events and returns without inventing financial comparisons', () => {
  const r = run(account(1990), account(1993), event('x', '1992-06-01'),
    event('y', '1993-08-01', { form: 'Annual return', financial_year: '1992-93', shareholders: 4 }))
  assert.deepEqual(r.coverage.missingAccounts, ['1991-92', '1992-93'])
  assert.equal(r.years[1].filings.length, 0)
  assert.equal(r.years[2].annualReturn.shareholders, 4)
  assert.equal(r.years[2].events.length, 1)
  assert.equal(r.latestComplete.revenueGrowthPct, null)
  assert.equal(r.latestComplete.annualReturn, null)
  assert.deepEqual(r.reviews, [])
})

test('isolated dips and spikes retain original figures and suppress affected comparisons only', () => {
  for (const revenue of [20, 2000]) {
    const r = run(account(1990), account(1991, { revenue }), account(1992), account(1993))
    assert.equal(r.reviews.length, 1)
    assert.deepEqual(r.reviews[0].refs, [0, 1, 2])
    assert.deepEqual(r.years[1].flagged, ['revenue'])
    assert.equal(r.years[1].revenue, revenue)
    assert.deepEqual(r.years.map(y => y.revenueGrowthPct), [null, null, null, 0])
    assert.equal(r.years[2].profitGrowthPct, 0)
  }
})

test('a sustained rise or a gap is not an isolated outlier', () => {
  const big = account(2001, { revenue: 50000 })
  assert.deepEqual(run(account(2000), big, account(2002, { revenue: 60000 })).reviews, [])
  assert.deepEqual(run(account(2000), big, account(2003)).reviews, [])
  assert.deepEqual(run(account(2000), big).reviews.map(r=>r.code), ['latest-change'])
})

test('loan dates are checked conservatively and explicit loan IDs take precedence', () => {
  const repayment = event('pay', '2001-07-20', { form: 'Loan repaid', lender: 'Issuer', amount_inr: 80 })
  const registration = { ...repayment, form: 'Loan registered', id: 'reg', filed: '2001-10-10' }
  const earlier = { ...registration, filed: '2001-01-01', id: 'first' }
  const review = run(registration, repayment).reviews[0]
  assert.equal(review.basis, 'lender-and-amount')
  assert.deepEqual(review.refs, [1, 0])
  assert.deepEqual(run(earlier, repayment, registration).reviews, [])
  assert.deepEqual(run(registration, { ...repayment, lender: 'Other' }).reviews, [])
  assert.deepEqual(run(registration, { ...repayment, amount_inr: 81 }).reviews, [])
  assert.deepEqual(run({ ...registration, loan_id: 'a' }, { ...repayment, loan_id: 'b' }).reviews, [])
  assert.equal(run({ ...registration, loan_id: 'a' }, { ...repayment, loan_id: 'a' }).reviews[0].basis, 'loan-id')
})

test('long, event-only files keep individual sources without fabricated accounts', () => {
  const filings = Array.from({ length: 10000 }, (_, i) => event(String(i), '2000-06-30'))
  const r = processFilings(JSON.stringify({ company: 'X'.repeat(500), filings }))
  assert.equal(r.latestComplete, null)
  assert.equal(r.years[0].events.length, filings.length)
  assert.equal(r.coverage.completeYears, 0)
  assert.deepEqual(r.diagnostics, [])
})

test('date conflicts and negative revenue keep their reported amounts and evidence', () => {
  const filings = [
    event('start','2023-05-04',{form:'Incorporation',capital_inr:1000,directors:['Alex']}),
    account(2020,{profit:-3}), account(2023,{revenue:-5, filed:'2018-10-02'}),
    account(2024,{filed:'2017-01-09'}),
  ]
  const r = run(...filings)
  assert.deepEqual(r.source.filings,filings)
  assert.equal(r.records.length,4)
  assert.deepEqual(r.diagnostics.find(d=>d.code === 'negative-revenue').refs,[2])
  assert.ok(r.diagnostics.some(d=>d.code === 'before-incorporation' && d.refs.includes(0) && d.refs.includes(1)))
  assert.equal(codes(r).filter(c=>c==='early-filing').length,2)
  assert.equal(r.years.at(-2).revenue,-5)
  assert.equal(r.years.at(-2).marginPct,null)
  assert.equal(r.latestResult.profitGrowthPct,null)
  assert.equal(r.latestResult.profitTransition,null)
})

test('distant dates preserve both records without filling millennia or bridging gaps', () => {
  const r = run(account(2016,{profit:-4}),account(9998))
  assert.deepEqual(r.years.map(y=>y.year),[2016,9998])
  assert.ok(codes(r).includes('long-gap'))
  assert.ok(codes(r).includes('future-filing'))
  assert.equal(r.latestResult.revenueGrowthPct,null)
  assert.equal(r.latestResult.profitTransition,null)
  assert.deepEqual(r.latestResult.comparisonRefs,[])
})

test('the tenfold boundary is exact in paise and a rebound is not counted twice', () => {
  const small = account(2000,{revenue:0.07})
  const large = account(2001,{revenue:0.70})
  assert.equal(run(small,large).reviews[0].code,'latest-change')
  assert.deepEqual(run(small,{...large,revenue:0.69}).reviews,[])
  const r = run(small,large,account(2002,{revenue:0.07}))
  assert.deepEqual(r.reviews.map(v=>v.code),['unusual-financials'])
  assert.equal(r.years[1].revenue,0.70)
  assert.equal(r.latestResult.revenueGrowthPct,null)
  assert.equal(r.latestResult.profitGrowthPct,0)
})

test('a normal loss and an event without a declared year do not raise date warnings', () => {
  const r = run(event('a','2018-08-13'),account(2018,{profit:-20,filed:'2020-01-01'}))
  assert.deepEqual(r.diagnostics,[])
  assert.deepEqual(r.reviews,[])
})

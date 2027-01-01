import test from 'node:test'
import assert from 'node:assert/strict'
import { processFilings } from '../src/data/process.mjs'
import { chapter, overview, reviewCopy, exact, diagnosticGroups, milestones } from '../src/story.mjs'
import { readFile } from 'node:fs/promises'
import { esc } from '../src/ui.mjs'

const process = filings => processFilings({company:'Test company', filings})
const accounts = (year, revenue, profit) => ({
  id: year, form:'Accounts', financial_year:year+'-'+(year+1),
  filed: (year+1)+'-09-14', revenue, profit, unit:'lakhs'
})

test('a second file changes the headline, margin, board change and transition',async()=>{
  const data = processFilings(await readFile(new URL('../examples/another-company.json',import.meta.url),'utf8'))
  assert.match(overview(data).title,/loss of ₹3.2 lakh/)
  assert.equal(data.latestComplete.profitTransition,'turned-loss-making')
  const entry = chapter(data.years[1],data.years[0],[])
  assert.match(entry.text,/Leena Patel/)
  assert.match(entry.text,/fell 10%/)
  assert.equal(exact(data.latestComplete.profit),'−₹3,20,000')
})

test('a new profit record is not claimed if a flagged amount was higher',()=>{
  const data = process([accounts(2000,10,-1),accounts(2001,20,1),accounts(2002,30,200),accounts(2003,40,8)])
  assert.doesNotMatch(overview(data).text,/most profitable/)
  assert.match(overview(data).accent,/₹8 lakh/)
  const review = reviewCopy(data.reviews[0],data)
  assert.match(review.text,/10×/)
  assert.match(review.text,/cannot prove/)
  assert.match(review.text,/₹2 crore/)
})

test('lender and amount are clues, with both filing dates shown',()=>{
  const loan = {lender:'Example Bank',amount_inr:100000}
  const data = process([{...loan,id:1,form:'Loan repaid',filed:'20/02/2002'},
    {...loan,id:2,form:'Loan registered',filed:'2003-06-07'}])
  const copy = reviewCopy(data.reviews[0],data).text
  assert.match(copy,/20 Feb 2002/)
  assert.match(copy,/7 Jun 2003/)
  assert.match(copy,/could be different loans/)
  assert.match(copy,/unknown/)
})

test('no accounts or missing amounts never imply zero profit',()=>{
  assert.match(overview(process([])).text,/no filings/)
  const data = process([accounts(2003,4,null)])
  assert.match(overview(data).text,/₹4 lakh in revenue. Profit is unavailable/)
  assert.match(chapter(data.years[0],null,[]).text,/profit is unavailable/)
})

test('source text with markup renders literally',()=>{
  assert.equal(esc('<b>"Text" & value</b>'),'&lt;b&gt;&quot;Text&quot; &amp; value&lt;/b&gt;')
})

test('newer losses and revenue-only results take precedence over an older complete profit',()=>{
  const older = [accounts(2021,60,1),accounts(2022,120,20)]
  const loss = process([...older,accounts(2023,null,-40)])
  assert.equal(loss.latestResult.year,2023)
  assert.equal(loss.latestComplete.year,2022)
  assert.match(overview(loss).title,/loss of ₹40 lakh/)
  assert.match(overview(loss).text,/Revenue is unavailable for 2023–24/)
  const partial = process([...older,accounts(2023,140,null)])
  assert.match(overview(partial).text,/₹1.4 crore in revenue. Profit is unavailable/)
  assert.doesNotMatch(overview(partial).text,/highest/)
  assert.equal(milestones(partial.years).has(2022),false)
})

test('disputed rows stay with the year, and the opening explains withheld results',()=>{
  const data = process([accounts(2021,60,1),accounts(2022,120,20),accounts(2022,130,-20)])
  const year = data.years.at(-1)
  assert.deepEqual(year.disputed.flatMap(r=>r.refs),[1,2])
  assert.match(overview(data).text,/2022–23 conflict/)
  assert.match(chapter(year,null,[]).title,/Conflicting/)
  assert.doesNotMatch(chapter(year,null,[]).text,/gap/)
})

test('a large final drop is described as a possible genuine change',()=>{
  const data = process([accounts(2021,399,32),accounts(2022,638,54),accounts(2023,8.91,0.77)])
  assert.equal(data.reviews.length,1)
  assert.deepEqual(data.reviews[0].refs,[1,2])
  assert.equal(data.latestResult.revenueGrowthPct,null)
  assert.match(reviewCopy(data.reviews[0],data).text,/real business change/)
  assert.match(overview(data).text,/₹8.91 lakh/)
  assert.doesNotMatch(chapter(data.latestResult,data.years[1],data.reviews).text,/98.6%/)
})

test('rounded revenue cannot produce an identical from and to claim',()=>{
  for (const profit of [6,-6]) {
    const data = process([accounts(2021,100,profit),accounts(2022,100.01,8)])
    assert.doesNotMatch(overview(data).title,/Revenue rose/)
    const entry = chapter(data.latestResult,data.years[0],[],milestones(data.years).get(2022))
    assert.doesNotMatch(entry.text,/from ₹1 crore to ₹1 crore/)
  }
})

test('event-only summaries cite business activity and group repeated diagnostics',()=>{
  const data = process([null,{}, {id:2,form:'Director joined',name:'Alex',filed:'2001-10-10'}])
  assert.match(overview(data).text,/board change/)
  const groups = diagnosticGroups(data.diagnostics)
  assert.equal(groups.length,1)
  assert.deepEqual(groups[0].refs,[0,1])
  assert.match(groups[0].text,/form name/)
})

test('sample story includes the share issue, board change and qualified margin comparison',async()=>{
  const data = processFilings(await readFile(new URL('../filings.json',import.meta.url),'utf8'))
  assert.equal(data.reviews.length,2)
  assert.deepEqual(data.diagnostics,[])
  const text = overview(data).text
  assert.match(text,/share issue raised ₹45 lakh/)
  assert.match(text,/board change/)
  assert.match(text,/highest profit in the available accounts/)
  const review = reviewCopy(data.reviews.find(d=>d.code==='unusual-financials'),data)
  assert.match(review.text,/8\.46%.*8\.64%.*9\.10%/)
  assert.match(review.text,/cannot prove/)
  const other = process([accounts(2001,100,10),accounts(2002,1,0.5),accounts(2003,120,12)])
  assert.doesNotMatch(reviewCopy(other.reviews[0],other).text,/stayed close/)
})

test('date warnings qualify even a loss, and missing figures have neutral labels',()=>{
  const data = process([{...accounts(9998,null,-1),filed:'2021-12-01'}])
  assert.match(overview(data).title,/Check the dates/)
  assert.match(overview(data).text,/loss of ₹1 lakh/)
  assert.match(overview(data).text,/filing date needs review/)
  assert.equal(diagnosticGroups(data.diagnostics)[0].title,'Revenue unavailable')
})

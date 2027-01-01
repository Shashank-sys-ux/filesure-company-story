import test from 'node:test'
import assert from 'node:assert/strict'
import { processFilings } from '../src/data/process.mjs'
import { evidenceFor } from '../src/evidence.mjs'
import { milestones } from '../src/story.mjs'
import { scale } from '../src/scale.mjs'

const analyze = (...filings) => processFilings({company:'Test',filings})
const annual = (year, profit, options={}) => ({
  form:'Accounts', id:'F'+year, filed:(year+1)+'-06-30',
  financial_year:year+'-'+(year+1), unit:'lakhs', revenue:85, profit, ...options,
})

test('original, revised and duplicate rows all retain the right labels in input order',()=>{
  const old = annual(2001,2)
  const update = annual(2001,5,{id:'R1',filed:'2002-12-12',note:'Revised'})
  const result = evidenceFor(analyze(update,old,{...update,filed:'12/12/2002'}))
  assert.equal(result.count,'2 filings from 3 records')
  assert.deepEqual(result.rows.map(r=>r.status),['selected','replaced','duplicate'])
  assert.equal(result.rows[0].label,'Revised · Used')
  assert.match(result.rows[0].values,/₹5,00,000/)
  assert.match(result.rows[1].reason,/R1/)
  assert.match(result.rows[2].reason,/row 1/)
})

test('partial, unresolved and invalid rows never claim full use',()=>{
  const r = evidenceFor(analyze(null,annual(2011,3),annual(2011,6,{id:'x'}),
    annual(2012,null),annual(2013,4,{unit:'unknown'})))
  assert.deepEqual(r.rows.map(row=>row.status),['excluded','excluded','excluded','selected','excluded'])
  assert.match(r.rows[3].label,/Partial/)
  assert.match(r.rows[3].reason,/revenue/)
  assert.doesNotMatch(r.summary,/duplicate/)
})

test('disputed IDs are distinct from copies',()=>{
  const result=evidenceFor(analyze(annual(1999,2),annual(1999,1)))
  assert.equal(result.count,'2 records · 2 rows excluded')
  assert.ok(result.rows.every(r => r.period === 'FY 1999–00'))
  assert.ok(result.rows.every(r=>r.status==='excluded' && r.reason.includes('Conflicting')))
})

test('chart scales preserve zero, losses and a consistent unit for each series',()=>{
  const profit=scale([-2300000,10500000])
  assert.deepEqual(profit.ticks.map(profit.tickLabel),['−₹30 L','₹0','₹60 L','₹120 L'])
  const revenue=scale([2000000,112000000])
  assert.deepEqual(revenue.ticks.map(revenue.tickLabel),['₹0','₹6 Cr','₹12 Cr'])
  for(const input of [[0],[],[-3,-2],[-.01,.03],[100,50,0],[2e8,-2e8]]) {
    const {min,max,ticks,tickLabel}=scale(input)
    assert.ok(max>min && ticks.includes(0))
    assert.ok(input.every(n=>n>=min && n<=max))
    assert.deepEqual([...ticks].sort((a,b)=>a-b),ticks)
    assert.equal(new Set(ticks.map(tickLabel)).size,ticks.length)
  }
})

test('turning points use chronology and do not imply a recovery across a missing year',()=>{
  const result=analyze(annual(2005,8),annual(2000,-3),annual(2001,4),annual(2002,-6),annual(2004,5))
  const moments=milestones(result.years)
  assert.equal(moments.get(2001),'turnaround')
  assert.equal(moments.get(2002),'setback')
  assert.equal(moments.get(2005),'peak')
  assert.equal(moments.size,3)
  assert.equal(milestones(analyze(annual(2000,-1),annual(2002,2)).years).size,0)
  assert.equal(milestones(analyze(annual(2000,5),annual(2001,5)).years).size,0)
})

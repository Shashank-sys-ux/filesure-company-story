import { readFile } from 'node:fs/promises'
import { processFilings } from '../src/data/process.mjs'

const path = process.argv[2] ?? new URL('../filings.json', import.meta.url)
const percent = n => n === null ? '—' : n.toFixed(2) + '%'
const money = n => n === null ? '—' : n.toLocaleString('en-IN')

try {
  const result = processFilings(await readFile(path, 'utf8'))
  console.log(result.company, result.coverage)
  console.table(result.years.map(y => ({
    FY: y.label, revenueINR: money(y.revenue), profitINR: money(y.profit),
    margin: percent(y.marginPct), revenueYoY: percent(y.revenueGrowthPct),
    profitYoY: y.profitTransition ?? percent(y.profitGrowthPct), accounts: y.accounts?.id ?? y.accountsStatus,
    events: y.events.map(r => r.form).join(', '),
  })))
  for (const name of ['reviews', 'adjustments', 'diagnostics']) {
    console.log(name, result[name].map(({ refs, ...detail }) => ({
      ...detail, sources: refs.map(i => result.source.filings[i]?.id ?? 'row ' + (i + 1)),
    })))
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}

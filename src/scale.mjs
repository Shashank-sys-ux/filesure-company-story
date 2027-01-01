import { num } from './story.mjs'

// Each chart has a zero baseline, two main intervals and one consistent unit.
// A shorter interval on the other side of zero keeps small losses visible.
export function scale(values) {
  const low = Math.min(...values, 0), high = Math.max(...values, 0)
  const approx = Math.max(.01, (Math.max(high,-low) || 1) / 2)
  const power = 10 ** Math.floor(Math.log10(approx))
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(s => s * power >= approx) * power
  const limit = n => n > 0 && n <= step/2 && step >= .02 ? step/2 : Math.ceil(n / step) * step
  const min = -limit(-low)
  const max = limit(high) || (low === 0 ? step : 0)
  const ticks = [min, -step, 0, step, max].filter((v,i,all)=>v>=min && v<=max && all.indexOf(v)===i)
  const [unit, suffix] = step >= 1e7 ? [1e7,' Cr'] : step >= 1e5 ? [1e5,' L'] :
    step >= 1e3 ? [1e3,'k'] : [1,'']
  const tickLabel = n => n === 0 ? '₹0' : (n < 0 ? '−' : '') + '₹' + num(Math.abs(n)/unit,3) + suffix
  return { min, max, ticks, tickLabel }
}

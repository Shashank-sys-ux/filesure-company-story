import { fy, pct, money, exact } from './story.mjs'
import { scale } from './scale.mjs'
import { icon, action, $ } from './ui.mjs'

const metrics = ['revenue', 'profit']
let years, page, selected, span
const warning = icon('alert') + '<span class="sr-only"> Figures need review</span>'
const hasRows = y => y.filings.length || y.disputed.length
function chartAxes(set) {
  const axes = metrics.map(k => scale(set.map(d => d[k]).filter(v => v !== null)))
  const longest = Math.max(...axes.flatMap(axis => axis.ticks.map(t => axis.tickLabel(t).length)))
  return { axes, gutter: Math.max(59, 12 + longest * 7) }
}

function pageSize() {
  // Keep short histories together when they fit. Reserve space for wider ticks as pages change.
  const gutter = years.length <= 10 ? chartAxes(years).gutter : 110
  const room = $('#financials').clientWidth - gutter - 17
  return Math.max(2, Math.min(10, 1 + Math.floor(room / 24)))
}

function summary(y) {
  const wide = metrics.some(k => money(y[k],true).length > 10) || pct(y.marginPct).length > 8
  return `<div class="when${wide ? ' wide' : ''}">FY ${fy(y)} ${y.flagged.length ? warning : ''}</div>
    ${metrics.map(k => `<div><div class="key ${k}">${k === 'revenue' ? 'Revenue' : 'Profit'}</div>
      <strong class="${y[k] < 0 ? 'loss' : ''}">${money(y[k], true)}</strong></div>`).join('')}
    <div class="margin">Profit margin <b>${pct(y.marginPct)}</b></div>
    ${hasRows(y) ? action('year:' + y.year, 'View filings ' + icon('arrow'), 'link') : '<small>No filings</small>'}`
}

function draw() {
  const root = $('#plot')
  if (!root) return
  const set = years.slice(page, page + span)
  const w = root.clientWidth, h = root.clientHeight
  if (!w) return
  const compact = w < 620
  const { axes, gutter } = chartAxes(set)
  const left = compact ? gutter : Math.max(82,gutter), right = compact ? 17 : 35
  const stride = (w - left - right) / Math.max(set.length - 1, 1)
  const x = i => set.length === 1 ? (w + left - right)/2 : left + i * stride
  const track = (h - 28) / 2

  function drawMetric(key,index) {
    const top = track * index + 30
    const base = (index+1) * track - 12
    const { min, max, ticks, tickLabel } = axes[index]
    const y = n => base - (n - min) / (max - min) * (base - top)
    const label = key === 'revenue' ? 'Revenue' : 'Profit'
    let grid = `<text x="1" y="${top-15}" class="series-label">${label}</text>`
    if (set.every(d => d[key] === null)) return grid + `<text x="${w/2}" text-anchor="middle" y="${(top+base)/2}">No ${key} figures in this period</text>`
    for (const v of ticks) {
      grid += `<path d="M${left-5} ${y(v)}H${w-right+5}" stroke="${v ? '#e3e1e9' : '#a9a3b6'}" stroke-dasharray="${v ? '4 4' : 'none'}"/>
        <text x="${left-11}" y="${y(v)+4}" text-anchor="end">${tickLabel(v)}</text>`
    }
    const segments = []
    let points = '', marks = '', segment = []
    set.forEach((d,i) => {
      const missing = d[key] === null
      if (missing || d.flagged.includes(key)) {
        const width = Math.min(stride * .7, 58)
        marks += `<rect x="${x(i)-width/2}" y="${top-4}" width="${width}" height="${base-top+8}" rx="4" fill="${missing ? 'url(#hatch)' : '#fff2d9'}"/>
          <text text-anchor="middle" x="${x(i)}" y="${top-12}" class="${missing ? '' : 'warning'}">${missing ? (compact ? '–' : 'N/A') : '⚠'}</text>`
      }
      if (missing) { segment = []; return }
      if (i && d.year !== set[i-1].year + 1) segment = []
      if (!segment.length) segments.push(segment)
      segment.push([x(i),y(d[key])])
      points += `<circle cx="${x(i)}" cy="${y(d[key])}" r="${compact ? 3 : 3.8}" fill="white" stroke="currentColor" stroke-width="2.3" data-point="${page+i}"/>`
    })
    const paths = segments.map(s => {
      const path = 'M' + s.join('L')
      return `<path d="${path}V${y(0)}H${s[0][0]}Z" fill="currentColor" opacity=".075"/>
        <path d="${path}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>`
    }).join('')
    return `<g class="${key}">${grid}${marks}${paths}${points}</g>`
  }

  const labels = set.map((d,i) => `<text text-anchor="middle" x="${x(i)}" y="${h-7}" data-point="${page+i}">${compact ? '’'+String(d.year+1).slice(-2) : fy(d)}</text>`).join('')
  root.innerHTML = `<svg width="${w}" height="${h}" aria-hidden="true">
    <defs><pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse">
      <path d="M0 7L7 0" stroke="#d9d6df" stroke-width="1"/></pattern></defs>
    ${metrics.map(drawMetric).join('')}${labels}</svg>` + set.map((d,i) =>
    `<button type="button" class="hit" data-select="${page+i}"
       aria-label="FY ${fy(d)}, revenue ${d.revenue == null ? 'unavailable' : exact(d.revenue)}, profit ${d.profit == null ? 'unavailable' : exact(d.profit)}${d.flagged.length ? ', check figures' : ''}"
       style="width:${Math.min(stride,2*x(i),2*(w-x(i)))}px;left:${x(i)}px"></button>`).join('')
  root.toggleAttribute('data-compact',compact)
  highlight()
}

function highlight() {
  for (const b of document.querySelectorAll('.hit')) {
    const active = +b.dataset.select === selected
    b.tabIndex = active ? 0 : -1
    b.setAttribute('aria-pressed',active)
  }
  for (const p of document.querySelectorAll('[data-point]')) p.classList.toggle('active',+p.dataset.point === selected)
}

function table() {
  return `<p class="scroll-hint" hidden>Scroll sideways to see all columns →</p>
    <div class="scroll results" role="region" aria-label="Financial results in rupees" tabindex="0"><table><thead><tr><th>FY</th><th>Revenue</th><th>Profit</th><th>Margin</th><th>Revenue YoY</th></tr></thead>
    <tbody>${years.map(d => `<tr><td>${hasRows(d) ? action('year:'+d.year,fy(d),'link') : fy(d)} ${d.flagged.length ? warning : ''}</td>
      <td>${exact(d.revenue)}</td><td class="${d.profit<0?'loss':''}">${exact(d.profit)}</td>
      <td>${pct(d.marginPct)}</td><td>${pct(d.revenueGrowthPct)}</td></tr>`).join('')}</tbody></table></div>
      <p class="subtle">Amounts in rupees. Select a year for its filings. YoY compares revenue with the previous year. A dash means unavailable or excluded from comparison.</p>`
}

function tableHint() {
  const table = $('.results')
  if (table) $('.scroll-hint').hidden = table.scrollWidth <= table.clientWidth
}

function showChart() {
  const multiple = years.length > span
  $('#visual').innerHTML = `<div class="chart"><div id="summary" aria-live="polite" aria-atomic="true">${summary(years[selected])}</div>
    <div class="graph"><div id="plot" role="group" aria-label="Choose a financial year. Use the left and right arrow keys to change year."></div>
      <div class="caption"><span>Separate scales · Select a year on either chart</span>
      ${years.some(y => y.flagged.length) ? action('review',icon('alert')+' Check figures','note') : ''}
      ${years.some(y => y.revenue === null || y.profit === null) ? '<span class="missing">No figures</span>' : ''}</div></div>
      </div>${multiple ? `<div class="pages">${page ? action('older',icon('prev')+' Earlier') : ''} 
      ${page+span < years.length ? action('newer','Later '+icon('next')) : ''}</div>` : ''}`
  draw()
  const select = button => {
    if (!button || +button.dataset.select === selected) return
    selected = +button.dataset.select
    $('#summary').innerHTML = summary(years[selected])
    highlight()
  }
  const plot = $('#plot')
  plot.onclick = e => select(e.target.closest('.hit'))
  plot.onkeydown = event => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    const next = selected + (event.key === 'ArrowRight' ? 1 : -1)
    const target = plot.querySelector('[data-select="'+next+'"]')
    select(target)
    target?.focus({preventScroll:true})
    event.preventDefault()
  }
}

export function renderPerformance(data) {
  years = data.years
  if (!data.latestResult) return
  span = pageSize()
  selected = years.indexOf(data.latestResult)
  page = Math.max(0, selected-span+1)
  $('#financials').innerHTML = `<div class="heading"><h2>Financial performance</h2>
    <div class="switch">${action('chart',icon('chart')+'Chart') + action('table',icon('table')+'Table')}</div></div>
    <div id="visual"></div>`
  performanceAction('chart')
}
export function performanceAction(key) {
  if (key === 'older' || key === 'newer') {
    page = key === 'older' ? Math.max(0,page-span) : Math.min(years.length-span,page+span)
    selected = page + span - 1
    showChart()
    $('.hit[aria-pressed=true]').focus({preventScroll:true})
    $('#visual').scrollIntoView({block:'nearest'})
  } else if (key === 'chart' || key === 'table') {
    for (const b of document.querySelectorAll('.switch button')) b.setAttribute('aria-pressed',b.dataset.action===key)
    if (key === 'table') {
      $('#visual').innerHTML = table()
      tableHint()
    } else {
      span = pageSize()
      page = Math.min(page,selected,Math.max(0,years.length-span))
      if (selected >= page+span) page = selected-span+1
      showChart()
    }
  }
}
window.addEventListener('resize',() => {
  if (!$('#plot')) return tableHint()
  const hadFocus = $('#plot').contains(document.activeElement)
  if (span !== pageSize()) performanceAction('chart')
  else draw()
  if (hadFocus) $('.hit[aria-pressed=true]').focus({preventScroll:true})
})

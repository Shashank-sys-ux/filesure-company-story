import { processFilings } from './data/process.mjs'
import { overview, chapter, reviewCopy, plural, fy, diagnosticGroups, milestones } from './story.mjs'
import { icon, esc, action, $ } from './ui.mjs'
import { renderPerformance, performanceAction } from './performance.mjs'
import { evidenceFor } from './evidence.mjs'

let data, sample, custom = false, descending = false, limit, byYear, issues, evidence, highlights, groups
const dialog = $('dialog')
for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = icon(el.dataset.icon)
const refsOf = records => records.flatMap(r => r.refs)
const source = i => data.source.filings[i]
const formatted = (refs, label) => action('sources:' + refs.join(','), label + ' ' + icon('arrow'), 'link')
const warning = n => plural(n, 'item') + ' to review'

function render() {
  limit = 12
  descending = false
  byYear = new Map(data.years.map(y => [y.year,y]))
  evidence = evidenceFor(data)
  highlights = milestones(data.years)
  issues = new Map()
  for (const r of data.reviews) {
    if (!issues.has(r.year)) issues.set(r.year, [])
    issues.get(r.year).push(r)
  }
  const { company, years, reviews, diagnostics } = data
  const { title, accent, text } = overview(data)
  groups = diagnosticGroups(diagnostics)
  const count = reviews.length + groups.length
  const descriptions = [...new Set(reviews.slice(0,2).map(r => r.code === 'loan-chronology' ?
    'Loan filing dates' : 'Unusual figures in ' + fy(byYear.get(r.year))))]
  const description = () => descriptions.map(label => '<span>' + esc(label) + '</span>').join(' · ')
  if (groups.length) descriptions.push(groups.length === 1 ? groups[0].title : 'Filing details to check')
  const range = years.length ? 'FY ' + fy(years[0]) + (years.length > 1 ? ' to ' + fy(years.at(-1)) : '') : ''
  document.title = company + ' · Company Story | FileSure'
  $('#story').innerHTML = `<div class="mast${custom ? ' local' : ''}"><div class="wrap intro">
      <div class="copy"><div class="company">${icon('building')}${esc(company)}</div>
      <h1>${esc(title)}${accent ? '<br><em>'+esc(accent)+'</em>' : ''}</h1>
      <p>${esc(text)}</p>
      <div class="meta">${range ? '<span>'+icon('calendar')+range+'</span>' : ''}
        ${action('all',icon('files')+evidence.count)}
        ${data.source.filings.length ? action('evidence',icon('link')+'Story sources') : ''}</div>
      </div>${custom ? '' : '<figure class="scene"><img alt="" src="assets/company.jpg"><figcaption>Illustration · Fictional company</figcaption></figure>'}</div></div>
    <div class="wrap body">
    ${count ? `<button class="banner" data-action="review">${icon('alert')}<b>${warning(count)}</b>
      <span>${description()}</span><strong>View details ${icon('arrow')}</strong></button>` : ''}
    <section id="financials"></section>
    ${years.length ? `<section class="timeline"><div class="heading"><h2>Company journey</h2>
      ${years.length>1 ? action('order', icon('sort')+'Oldest first','order') : ''}</div>
      <div id="chapters"></div></section>` : ''}
    <section class="end">${action('method',icon('info')+'How we prepared this story'+icon('next'))}
      ${action('all',icon('files')+'Browse all filings'+icon('next'))}</section></div>`
  $('footer').innerHTML = `<span>${custom ? 'Local file · Processed on this device' : 'FileSure · Fictional company and figures'}</span>
    ${custom ? action('reset','Restore sample','link') : ''}<a href="#story">Back to top ↑</a>`
  $('#status').innerHTML = custom ? 'Viewing your local file. ' + action('reset','Restore sample','link') : ''
  renderPerformance(data)
  if (years.length) timeline()
  window.scrollTo(0,0)
}

function timeline() {
  const years = descending ? [...data.years].reverse() : data.years
  $('#chapters').innerHTML = years.slice(0,limit).map(y => {
    const notes = issues.get(y.year) || []
    const moment = highlights.get(y.year)
    const story = chapter(y,byYear.get(y.year-1),notes,moment)
    const count = y.disputed.length ? plural(refsOf(y.filings).length + y.disputed.length,'record') : plural(y.filings.length,'filing')
    return `<article tabindex="-1" class="${moment ? 'moment '+moment : ''}"><div class="period">FY ${fy(y)}</div>
      <div class="piece">${moment ? '<span class="marker">'+icon(moment)+'</span>' : ''}<h3>${esc(story.title)}</h3><p>${esc(story.text)}</p>
        ${notes.length || y.flagged.length || y.events.some(e => e.dateQuestioned) ? action('review',icon('alert')+'Needs review','note') : ''}
        ${y.accounts?.revised ? action('year:'+y.year,'Revised accounts','tag') : ''}
        ${y.accountsStatus==='missing' ? '<span class="tag muted">Accounts unavailable</span>' : ''}
        ${y.accountsStatus==='ambiguous' || y.disputed.length || y.returnStatus==='ambiguous' ? action('review','Review conflict','note') : ''}
      </div>
      ${y.filings.length || y.disputed.length ? action('year:'+y.year,icon('files')+count+icon('next'),'source') : ''}</article>`
  }).join('') + (limit<years.length ? action('more','Show more years','secondary') : '')
}

function openPanel(title, body) {
  const content = $('#content')
  const heading = $('#dialog-title')
  let back
  if (dialog.open) {
    // Detach the live nodes so search filters, open records and pagination survive Back.
    const prior = [...content.childNodes]
    const priorTitle = heading.textContent
    const offset = content.scrollTop
    const focus = document.activeElement
    back = () => {
      content.replaceChildren(...prior)
      heading.textContent = priorTitle
      content.scrollTop = offset
      focus?.focus({preventScroll:true})
    }
  }
  heading.textContent = title
  content.innerHTML = (back ? action('back',icon('prev')+'Back','link back') : '') + body
  if (back) $('.back').onclick = back
  if (!dialog.open) dialog.showModal()
  content.scrollTop = 0
  dialog.querySelector('[autofocus]').focus()
}

function rawRow(i) {
  const row = source(i)
  const detail = evidence.rows[i]
  const name = typeof row?.form === 'string' && row.form.trim() ? row.form : 'Invalid filing'
  const date = typeof row?.filed === 'string' ? row.filed : 'No date'
  const id = typeof row?.id === 'string' || typeof row?.id === 'number' ? row.id : 'No ID'
  return `<details class="raw"><summary><b>${esc(name)}</b> ${detail.period}
    ${detail.label ? '<span class="state '+detail.status+'">'+detail.label+'</span>' : ''}
    <small>Row ${i+1} · ${esc(id)} · ${esc(date)}</small>
    ${detail.values ? '<small class="amounts">'+detail.values+'</small>' : ''}</summary>
    ${detail.reason ? '<p>'+esc(detail.reason)+'</p>' : ''}
    <pre>${esc(JSON.stringify(row,null,2))}</pre></details>`
}

function browser(title, refs, preface = '') {
  const search = refs.length > 5
  openPanel(title, preface + `${search ? '<input id="search" type="search" placeholder="Search by filing, year or status" aria-label="Search filings">' : ''}
    <p id="counter" role="status"></p><div id="rows"></div><div id="load-more"></div>`)
  const input = $('#search')
  let matches, resultLimit
  function showMatches(moveFocus = false) {
    const firstNew = resultLimit
    const batch = matches.slice(resultLimit,resultLimit + 40)
    resultLimit += batch.length
    $('#rows').insertAdjacentHTML('beforeend',batch.map(rawRow).join(''))
    $('#load-more').innerHTML = matches.length > resultLimit ? action('next','Show more records','secondary') : ''
    if (moveFocus) $('#rows').children[firstNew]?.querySelector('summary').focus()
    $('#counter').textContent = matches.length ? plural(matches.length,'source record') :
      (input?.value ? 'No matches. Try another year or filing ID.' : 'No source records available.')
  }
  $('#load-more').onclick = () => showMatches(true)
  const cached = []
  const filter = () => {
    const q = input?.value.trim().toLowerCase()
    matches = q ? refs.filter(i => {
      const { label, period, values } = evidence.rows[i]
      cached[i] ??= [label,period,values,JSON.stringify(source(i))].join(' ').toLowerCase()
      return cached[i].includes(q)
    }) : refs
    resultLimit = 0
    $('#rows').innerHTML = ''
    showMatches()
  }
  let timer
  if (search) input.oninput = () => {
    clearTimeout(timer)
    if (refs.length < 1000) filter()
    else timer = setTimeout(() => { if (input.isConnected) filter() },150)
  }
  filter()
}

function yearPanel(y) {
  const notes = issues.get(y.year) || []
  const previous = byYear.get(y.year-1)
  const info = chapter(y,previous,notes,highlights.get(y.year))
  const refs = refsOf([...y.filings,...y.disputed])
  const rows = new Set(refs)
  const messages = notes.map(r => reviewCopy(r,data).text)
  for (const group of groups) {
    if (group.refs.some(i => rows.has(i))) messages.push(group.text)
  }
  const prefix = `<h3>${esc(info.title)}</h3><p>${esc(info.text)}</p>
    ${y.accountsStatus === 'missing' && y.events.length ? '<p>Financial accounts are missing from the supplied file for this year.</p>' : ''}
    ${messages.map(text => '<p class="callout">'+esc(text)+'</p>').join('')}
    ${y.filings.some(f=>f.refs.length>1) ? '<p>Matching copies were counted once. All source rows are available below.</p>' : ''}
    ${y.comparisonRefs.length ? formatted(y.comparisonRefs,'Check both years’ accounts') : ''}`
  browser('FY '+fy(y),refs,prefix)
}

function reviewPanel() {
  const notes = data.reviews.map(r => {
    const note = reviewCopy(r,data)
    return `<section><h3>${icon('alert')} ${esc(note.title)}</h3><p>${esc(note.text)}</p>
      ${formatted(r.refs,'View source records')}</section>`
  }).join('')
  openPanel('Items to review', notes + groups.map(({title,text,refs}) =>
    `<section><h3>${esc(title)}</h3><p>${esc(text)}</p>
      ${refs.length ? formatted(refs,'Inspect records') : ''}</section>`).join(''))
}

function methodPanel() {
  const c = data.coverage
  const details = data.adjustments.map(a => `<section><h3>${a.code === 'revision' ? 'Revised '+a.form+' selected' : 'Duplicate counted once'}</h3>
    <p>${a.code==='revision' ? 'The latest version was explicitly marked as revised. Both versions are preserved.' :
    'The same ID and details matched after date formatting. Each original copy remains available.'}</p>${formatted(a.refs,'Compare records')}</section>`).join('')
  openPanel('About this story', `<p>${esc(data.company)} · ${custom ? 'Local JSON file' : 'Fictional sample data'}</p>
    <section><h3>Coverage</h3><p>${evidence.summary}
    Both figures are available for ${c.completeYears} of ${c.years} years. Annual returns are absent for ${c.missingReturns.length} years.
    A gap in this file doesn’t establish a missed filing.</p>
    ${c.missingAccounts.length ? '<p>Accounts absent for '+c.missingAccounts.join(', ')+'.</p>' : ''}
    ${data.unplaced.length ? formatted(refsOf(data.unplaced),'Records without a usable year') : ''}</section>
    ${details}<section><h3>Dates and amounts</h3><p>Accounts and annual returns use their stated financial year. Other events use the April–March year of filing when no year is supplied. Filing dates may differ from effective dates.</p>
    <p>We standardised dates and converted amounts to rupees. One lakh is ₹1,00,000 and one crore is ₹1,00,00,000. Margin is profit divided by positive revenue. Growth compares consecutive usable figures. A dash means a comparison or value is unavailable.</p></section>
    <section><h3>Checks and limitations</h3><p>We check for tenfold differences from both positive neighbouring years. For the latest revenue, we also check against the previous year alone. A change can be genuine. We keep the figures and skip growth rates affected by these checks or questionable account dates. Matching lenders and amounts alone cannot establish loan identity.</p>
    <p>The source viewer shows the supplied JSON records. This page does not verify them against external filings. Files you open stay in your browser.</p></section>`)
}

document.addEventListener('click',e => {
  const button = e.target.closest('[data-action]')
  if (!button) return
  const [key,arg] = button.dataset.action.split(':')
  if (key==='close') return dialog.close()
  if (key==='load') return $('#file').click()
  if (key==='reset') { data=sample; custom=false; return render() }
  if (!data) return
  switch (key) {
    case 'all': return browser('All filings', data.source.filings.map((_,i)=>i),
      '<p>'+evidence.summary+' Expand any row to see the original JSON. Earlier versions stay visible for comparison.</p>')
    case 'sources': return browser('Source records',arg.split(',').map(Number))
    case 'evidence': {
      const refs = data.source.filings.map((_,i)=>i)
      return browser('Story sources',refs,'<p>These records cover the business events and financial results. Figures are rounded in the story. Excluded rows are kept for inspection.</p>'+action('method','How we prepared this story '+icon('arrow'),'link'))
    }
    case 'year': return yearPanel(byYear.get(+arg))
    case 'method': return methodPanel()
    case 'review': return reviewPanel()
    case 'order':
      descending=!descending
      button.innerHTML=icon('sort')+(descending?'Newest first':'Oldest first')
      limit=12
      return timeline()
    case 'more': {
      const next = limit
      limit+=12
      timeline()
      return $('#chapters').children[next].focus()
    }
    default: performanceAction(key)
  }
})
dialog.onclick = e => { if(e.target===dialog) dialog.close() }

$('#file').onchange = async e => {
  const file = e.target.files[0]
  if (!file) return
  e.target.value = ''
  try {
    const parsed = processFilings(await file.text())
    data=parsed
    dialog.close()
    custom=true
    render()
  } catch (error) {
    openPanel('Unable to open file','<p>'+esc(error.message)+'</p>'+action('load','Choose another file','primary'))
  }
}
try {
  const response = await fetch('./filings.json')
  if (!response.ok) throw new Error('Cannot read the sample file.')
  sample = data = processFilings(await response.text())
  render()
} catch (error) {
  $('#story').innerHTML = '<p class="wrap">'+esc(error.message)+' Use Load JSON to select a file.</p>'
}

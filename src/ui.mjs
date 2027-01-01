const icons = {
  turnaround:'M3 17l7-7 4 4 7-9m-6 0h6v6',
  setback:'M3 7l7 7 4-4 7 9m-6 0h6v-6',
  peak:'M5 21V4m0 1c5-5 9 4 15 0v10c-6 4-10-5-15 0',
  upload:'M12 16V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  files:'M9 3h8l4 4v12H9zM17 3v5h4M5 6H3v15h13M12 12h6m-6 3h4',
  building:'M3 21h18M5 21V3h10v18m0-12h5v12M8 7h1m2 0h1M8 11h1m2 0h1M9 21v-5h2v5',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16',
  alert:'M10.3 4a2 2 0 0 1 3.4 0l8.1 14a2 2 0 0 1-1.7 3H3.9a2 2 0 0 1-1.7-3zM12 9v5m0 3v.1',
  arrow:'M3 12h17m-6-6 6 6-6 6',
  next:'M9 6l6 6-6 6', prev:'M15 6l-6 6 6 6',
  table:'M3 4h18v16H3zM3 10h18M3 15h18M10 10v10',
  chart:'M3 3v17h18M7 14l4-5 4 3 6-8',
  close:'M5 5l14 14M19 5 5 19',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.2',
  book:'M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',
  sort:'M7 20V4L3 8m4-4 4 4m6-4v16l4-4m-4 4-4-4',
  link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 6a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2'
}
export const icon = k => '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="' + icons[k] + '"/></svg>'
export const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
export const $ = selector => document.querySelector(selector)
export const action = (key, label, cls = '') => '<button class="' + cls + '" data-action="' + key + '">' + label + '</button>'

// Draws the sidebar for an option (now, A, B) on a programme and on a food tracker.
const I = {
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  ask: '<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>',
  trend: '<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>',
  house: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  layers: '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 .83.18 2 2 0 0 0 .83-.18l8.58-3.9a1 1 0 0 0 0-1.831z"/><path d="M16 17h6"/><path d="M19 14v6"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 .825.178"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l2.116-.962"/>',
  list: '<path d="M11 5h10"/><path d="M11 12h10"/><path d="M11 19h10"/><path d="M4 4h1v5"/><path d="M4 9h2"/><path d="M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02"/>',
  palette: '<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>',
  books: '<rect width="8" height="18" x="3" y="3" rx="1"/><path d="M7 3v18"/><path d="M20.4 18.9c.2.5-.1 1.1-.6 1.3l-1.9.7c-.5.2-1.1-.1-1.3-.6L11.1 5.1c-.2-.5.1-1.1.6-1.3l1.9-.7c.5-.2 1.1.1 1.3.6Z"/>',
  bin: '<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  print: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  sliders: '<path d="M10 5H3"/><path d="M12 19H3"/><path d="M14 3v4"/><path d="M16 17v4"/><path d="M21 12h-9"/><path d="M21 19h-5"/><path d="M21 5h-7"/><path d="M8 10v4"/><path d="M8 12H3"/>',
  person: '<path d="M17.925 20.056a6 6 0 0 0-11.851.001"/><circle cx="12" cy="11" r="4"/><circle cx="12" cy="12" r="10"/>',
}
const svg = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`
const item = ([icon, words, end = '', changed]) => `<li><button type="button" class="sb-item">${svg(icon)}<span>${words}</span>${changed ? `<span class="new">${changed}</span>` : ''}<span class="end">${end}</span></button></li>`
const group = (label, items, rows) => `<section class="sb-group${rows ? ' held' : ''}" style="--rows:${rows || 0}"><h3>${label}</h3><ul class="sb-list">${items.map(item).join('')}</ul></section>`
const VIEWS = { programme: ['On a programme', 'Kettlebells'], own: ['On your own tracker', 'Eating &amp; Drinking'] }
function sidebar(option, view) {
  const programme = view === 'programme', now = option === 'now'
  const tracker = option === 'A' || (option === 'B' && !programme)
  const own = [
    ...(programme ? (now ? [] : [['plus', 'Add activity', 'A', 'New']]) : [['plus', 'Add food', 'A']]),
    ['pencil', tracker ? 'Edit tracker' : 'Edit plan', 'E', tracker ? 'Renamed' : ''],
    ['ask', 'Ask', 'C'],
    ...(programme ? [['trend', 'Programme']] : []),
  ]
  const manage = [['layers', 'New tracker', 'T'], ['palette', 'Customise trackers', 'R'], ['books', 'Programmes library', 'P'], ['bin', 'Delete tracker', 'D']]
  const foot = [['print', 'Print…'], ['sliders', 'Settings', 'S'], ['person', 'Profile', 'you@example.com']]
  return `<div class="sb"><div class="sb-head">${svg('x')}</div><div class="sb-body"><div class="sb-gap"></div>${group(VIEWS[view][1], own, 4)}<div class="sb-gap next"></div>${group('Manage trackers', manage)}</div><div class="sb-end" style="--rows:3"><div class="sb-foot"><ul class="sb-list">${foot.map(item).join('')}</ul></div></div></div>`
}
for (const el of document.querySelectorAll('[data-frames]')) {
  const phone = el.dataset.phone !== undefined
  el.innerHTML = Object.keys(VIEWS).map((v) => `<div class="frame"><p class="caption">${VIEWS[v][0]}</p><div class="sb-stage${phone ? ' phone' : ''}">${sidebar(el.dataset.frames, v)}</div></div>`).join('')
}

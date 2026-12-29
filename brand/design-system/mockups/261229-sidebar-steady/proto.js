// Draws the sidebar for an option (now, A, B, C), the screen it opens over, and the page's name.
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
const NAMES = { customise: ['Customise trackers', 'palette'], order: ['Order and colours', 'palette'], setup: ['Set up trackers', 'palette'], arrange: ['Arrange trackers', 'list'] }
const item = ([icon, words, end = '', on]) => `<li><button type="button" class="sb-item${on ? ' on' : ''}">${svg(icon)}<span>${words}</span><span class="end">${end}</span></button></li>`
const group = (label, items, rows) => `<section class="sb-group${rows ? ' held' : ''}" style="--rows:${rows || 0}">${label ? `<h3>${label}</h3>` : ''}<ul class="sb-list">${items.map(item).join('')}</ul></section>`
const ASK = ['ask', 'Ask', 'C']
const VIEWS = {
  today: { title: 'On Today', name: 'Today', own: [] },
  programme: { title: 'On a programme’s tracker', name: 'Bodyweight', own: [['pencil', 'Edit plan', 'E'], ASK, ['trend', 'Programme']] },
  own: { title: 'On a tracker of your own', name: 'Kettlebells', own: [['plus', 'Add exercise', 'A'], ['pencil', 'Edit plan', 'E'], ASK, ['trend', 'Progress']] },
  page: { title: 'On another page, Settings', name: 'Go to', own: [['house', 'Home', 'H'], ASK] },
}
function sidebar(option, view, name) {
  const v = VIEWS[view], tracker = view === 'programme' || view === 'own'
  const [words, icon] = NAMES[option === 'now' ? 'arrange' : name]
  let own = v.own, foot = [['print', 'Print…'], ['sliders', 'Settings', 'S', view === 'page'], ['person', 'Profile', 'you@example.com']]
  if (view === 'page') foot = foot.slice(1)
  if (option === 'now' && view === 'today') foot = [ASK, ...foot]
  if ((option === 'A' || option === 'C') && view === 'today') own = [ASK]
  if (option === 'B') { own = own.filter((i) => i !== ASK); foot = [ASK, ...foot] }
  const manage = [['layers', 'New tracker', 'T'], [icon, words, 'R'], ['books', 'Programmes library', 'P'], ...(tracker ? [['bin', 'Delete tracker', 'D']] : [])]
  const held = { now: [0, 0], A: [4, 4], B: [3, 4], C: [4, 4] }[option]
  const mine = own.length || held[0] ? group(own.length ? v.name : '', own, held[0]) : ''
  const m = group('Manage trackers', manage, held[1])
  const parts = (option === 'C' ? [m, mine] : [mine, m]).filter(Boolean)
  return `<div class="sb"><div class="sb-head">${svg('x')}</div><div class="sb-body">${parts.map((p, i) => `<div class="sb-gap${i ? ' next' : ''}"></div>${p}`).join('')}</div><div class="sb-end" style="--rows:${{ now: 1, A: 3, B: 4, C: 3 }[option]}"><div class="sb-foot"><ul class="sb-list">${foot.map(item).join('')}</ul></div></div></div>`
}
let NAME = 'customise'
function draw() {
  for (const el of document.querySelectorAll('[data-sb]')) el.innerHTML = sidebar(el.dataset.sb, el.dataset.view, NAME)
  for (const el of document.querySelectorAll('[data-frames]')) {
    const phone = el.dataset.phone !== undefined
    el.innerHTML = (el.dataset.views || 'today programme own page').split(' ').map((v) => `<div class="frame"><p class="caption">${VIEWS[v].title}</p><div class="sb-stage${phone ? ' phone' : ''}">${sidebar(el.dataset.frames, v, NAME)}</div></div>`).join('')
  }
  for (const b of document.querySelectorAll('[data-name]')) b.setAttribute('aria-pressed', String(b.dataset.name === NAME))
}
for (const b of document.querySelectorAll('[data-name]')) b.onclick = () => { NAME = b.dataset.name; draw() }
draw()

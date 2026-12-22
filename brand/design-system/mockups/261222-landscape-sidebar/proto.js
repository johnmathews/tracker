// Draws a phone on its side (844 × 390) into each .device from its data-cfg: the title line's
// option (line: "a" Menu alone at its start, "b" Menu then +), Edit plan (edit), and the sidebar
// open (side: "a" a column per group, "b" one column that scrolls). Scaled to the page.
const P = {
  menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  layers: '<path d="M13 13.74a2 2 0 0 1-2 0L2.5 8.87a1 1 0 0 1 0-1.74L11 2.26a2 2 0 0 1 2 0l8.5 4.87a1 1 0 0 1 0 1.74z"/><path d="m20 14.285 1.5.845a1 1 0 0 1 0 1.74L13 21.74a2 2 0 0 1-2 0l-8.5-4.87a1 1 0 0 1 0-1.74l1.5-.845"/>',
  library: '<rect width="8" height="18" x="3" y="3" rx="1"/><path d="M7 3v18"/><path d="M20.4 18.9c.2.5-.1 1.1-.6 1.3l-1.9.7c-.5.2-1.1-.1-1.3-.6L11.1 5.1c-.2-.5.1-1.1.6-1.3l1.9-.7c.5-.2 1.1.1 1.3.6Z"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  trend: '<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>',
  sliders: '<path d="M10 5H3"/><path d="M12 19H3"/><path d="M14 3v4"/><path d="M16 17v4"/><path d="M21 12h-9"/><path d="M21 19h-5"/><path d="M21 5h-7"/><path d="M8 10v4"/><path d="M8 12H3"/>',
  printer: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  user: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>',
}
const ic = (k) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`
const it = (k, words, key = '') => `<div class="it">${ic(k)}<span>${words}</span>${key ? `<span class="k">${key}</span>` : ''}</div>`
function screen(c) {
  const menu = `<span class="ib" title="Menu">${ic('menu')}</span>`
  const plus = c.line === 'b' && !c.edit ? `<span class="ib" title="Add exercise">${ic('plus')}</span>` : ''
  const title = `<span class="title${c.edit ? ' field' : ''}">Strength &amp; Mobility</span>`
  const week = c.edit ? `<span class="week">Week 52 ${ic('chev')}</span><span class="ib done" title="Done">${ic('check')}</span>` : '<span class="week">Week 52</span>'
  const rows = [['Push-ups', 0], ['Squats', 0], ['Plank', 0], ['Kettlebell halos', -1]]
    .map(([n, on]) => `<div class="row"><span class="nm">${n}</span><div class="bx">${[0,1,2,3,4,5,6].map((d) => `<span class="${d === on ? 'on' : ''}"></span>`).join('')}</div></div>`).join('')
  let side = ''
  if (c.side) {
    const g1 = `<p class="hd">Strength &amp; Mobility</p>${it('plus', 'Add exercise', 'A')}${it(c.edit ? 'check' : 'pencil', c.edit ? 'Finish editing' : 'Edit plan', 'E')}${it('trash', 'Delete tracker')}`
    const g2 = `<p class="hd">Trackers</p>${it('layers', 'New tracker')}${it('library', 'Programmes library')}`
    const g3 = `${it('chat', 'Ask')}${it('trend', 'Progress')}${it('sliders', 'Settings', 'S')}${it('printer', 'Print…', 'P')}${it('user', 'Profile', 'demo@example.com')}`
    const head = `<div class="head"><span class="ib" title="Close">${ic('x')}</span></div>`
    side = c.side === 'a'
      ? `<div class="scrim"></div><div class="side" style="width: var(--candidate-side-cols-w)">${head}<div class="cols"><div class="col">${g1}</div><div class="col">${g2}</div><div class="col">${g3}</div></div></div>`
      : `<div class="scrim"></div><div class="side" style="width: var(--candidate-side-col-w)">${head}<div class="scroll">${g1}${g2}<div class="sep"></div>${g3}</div><span class="note">Scrolls</span></div>`
  }
  return `<div class="line">${menu}${plus}${title}${week}</div><div class="days">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d) => `<span>${d}</span>`).join('')}</div><div class="rule"></div><div class="rows">${rows}</div>${side}`
}
for (const el of document.querySelectorAll('.device')) {
  const c = JSON.parse(el.dataset.cfg)
  el.innerHTML = `<div class="view"><div class="fs">${screen(c)}</div></div>`
  const view = el.firstElementChild, fs = view.firstElementChild
  const fit = () => { const s = el.clientWidth / 844; fs.style.transform = `scale(${s})`; view.style.height = `${390 * s}px` }
  fit(); new ResizeObserver(fit).observe(el)
}

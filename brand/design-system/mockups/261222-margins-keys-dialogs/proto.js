// The margins, the sidebar's type and three dialogs, drawn at real window sizes. P.mount(el, cfg):
//   W, H   the window          view  'week' | 'side' | 'edit' | 'keys' | 'delete' | 'act'
//   pad    'a' | 'b' | ''      text  'a' | 'b' | ''     look  the dialog's option
//   crop   [x, y, w, h]: draw only this part
// Live: Menu and Close open and close the sidebar. None of it is the app's code.
;(() => {
  const s = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const p = (...d) => s(d.map((x) => `<path d="${x}"/>`).join(''))
  const I = {
    menu: p('M4 5h16', 'M4 12h16', 'M4 19h16'), x: p('M18 6 6 18', 'm6 6 12 12'), plus: p('M5 12h14', 'M12 5v14'), check: p('M20 6 9 17l-5-5'),
    pencil: p('M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z', 'm15 5 4 4'),
    ask: p('M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719'), trend: p('M16 7h6v6', 'm22 7-8.5 8.5-5-5L2 17'),
    layers: p('M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 .83.18 2 2 0 0 0 .83-.18l8.58-3.9a1 1 0 0 0 0-1.831z', 'M16 17h6', 'M19 14v6', 'M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 .825.178', 'M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l2.116-.962'),
    library: s('<rect width="8" height="18" x="3" y="3" rx="1"/><path d="M7 3v18"/><path d="M20.4 18.9c.2.5-.1 1.1-.6 1.3l-1.9.7c-.5.2-1.1-.1-1.3-.6L11.1 5.1c-.2-.5.1-1.1.6-1.3l1.9-.7c.5-.2 1.1.1 1.3.6Z"/>'),
    trash: p('M10 11v6', 'M14 11v6', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M3 6h18', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'),
    print: s('<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>'),
    sliders: p('M10 5H3', 'M12 19H3', 'M14 3v4', 'M16 17v4', 'M21 12h-9', 'M21 19h-5', 'M21 5h-7', 'M8 10v4', 'M8 12H3'),
    user: s('<path d="M17.925 20.056a6 6 0 0 0-11.851.001"/><circle cx="12" cy="11" r="4"/><circle cx="12" cy="12" r="10"/>'), list: p('M3 5h.01', 'M3 12h.01', 'M3 19h.01', 'M8 5h13', 'M8 12h13', 'M8 19h13'),
    grip: s([[9, 12], [9, 5], [9, 19], [15, 12], [15, 5], [15, 19]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1"/>`).join('')),
  }
  const ib = (icon, cls, label) => `<button type="button" class="ib ${cls}" data-toggle aria-label="${label}"><span>${I[icon]}</span></button>`
  const ROWS = [['Push-ups', '3 × 12', 1], ['Squats', '3 × 15', 1], ['Plank', '3 × 45 s', 1], ['Kettlebell halos', '8 each side', 0], ['Pull-ups', '3 × 5', 0], ['Walking lunges', '3 × 20 steps', 2], ['Park run', '', 1]]
  const week = (edit) => `${ib('menu', 'menu', 'Menu')}<h3 class="title">Strength &amp; Mobility</h3><div class="wk"><div class="wr hd"><span></span>${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<span>${d}</span>`).join('')}</div>${ROWS.map(([n, c, k]) => `<div class="wr"><span class="nm">${edit ? `<span class="grip">${I.grip}</span>` : ''}${n}<i>${c}</i></span>${[0, 1, 2, 3, 4, 5, 6].map((d) => `<span><span class="bx${d < k ? ' on' : ''}"></span></span>`).join('')}</div>`).join('')}</div>`
  const it = (i, n, k = '') => `<div class="it"><span>${I[i]}</span><span>${n}</span>${k && (k.length > 1 ? `<small>${k}</small>` : `<kbd>${k}</kbd>`)}</div>`
  const side = () => `<div class="scrim" data-toggle></div><nav class="side" aria-label="Menu">${ib('x', '', 'Close the menu')}<div class="sb"><div class="sg"><p class="cap">Strength &amp; Mobility</p>${it('plus', 'Add exercise', 'A')}${it('pencil', 'Edit plan', 'E')}${it('ask', 'Ask', 'C')}${it('trend', 'Progress')}</div><div class="sg"><p class="cap">Manage trackers</p>${it('layers', 'New tracker', 'T')}${it('library', 'Programmes library', 'P')}${it('trash', 'Delete tracker', 'D')}</div></div><div class="sf">${it('print', 'Print…')}${it('sliders', 'Settings', 'S')}${it('user', 'Profile', 'demo@example.com')}</div></nav>`
  const btn = (cls, icon, t) => `<span class="btn ${cls}" role="button" tabindex="0">${icon ? I[icon] : ''}${t}</span>`
  const KEYS = [
    ['This tracker', [['Add exercise', 'A'], ['Edit plan, or finish editing', 'E'], ['Ask', 'C'], ['Delete tracker', 'D']]],
    ['Go to', [['Menu', 'M', 'Q'], ['New tracker', 'T'], ['Programmes library', 'P'], ['Settings', 'S']]],
    ['The week', [['Previous week', '←'], ['Next week', '→'], ['Full screen', 'F']]],
    ['Anywhere', [['Back', 'B', 'H'], ['Forward', 'L'], ['Close, or go back', 'Esc'], ['Keyboard shortcuts', '?']]],
  ]
  const group = ([h, ks]) => `<div><h4>${h}</h4>${ks.map(([n, ...k]) => `<div class="k">${n}<span>${k.map((x) => `<kbd>${x}</kbd>`).join('or')}</span></div>`).join('')}</div>`
  const head = (t) => `<div class="dh"><h3>${t}</h3><span class="x">${I.x}</span></div>`
  const V = {
    week: () => week(), edit: () => week(true), side: () => week() + side(),
    keys: (o) => `${week()}<div class="scrim"></div><div class="dlg" style="width:calc(var(--u)*${o.look === 'a' ? 820 : 480})">${head('Keyboard shortcuts')}<div class="db"><div class="keys" data-cols="${o.look === 'a' ? 2 : 1}">${KEYS.map(group).join('')}</div></div></div>`,
    delete: (o) => `${week()}<div class="scrim"></div><div class="dlg" style="width:min(calc(100% - 32px), max(25rem, calc(var(--u)*600)))">${head('Delete Strength &amp; Mobility?')}<div class="db"><p>It comes off this week and the weeks after. Earlier weeks keep it.</p></div><div class="df">${o.look === 'a' ? btn('line', '', 'Cancel') + btn('danger', 'trash', 'Delete') : btn('danger', 'trash', 'Delete') + btn('save', 'check', 'Keep')}</div></div>`,
    act: () => `${week()}<div class="scrim"></div><div class="dlg act"><div class="dh sf-t"><div><p class="kind">Exercise</p><h3>Squats</h3></div><span class="x">${I.x}</span></div><div class="db"><div class="tiles"><div class="tile"><b>This week’s plan</b><p>3 sets of 15, 3 times a week</p></div><div class="tile"><b>Notes</b><p>Add notes</p></div></div></div><div class="df">${btn('l', 'list', 'Options')}${btn('danger', 'trash', 'Delete')}${btn('save', 'check', 'Save')}</div></div>`,
  }
  function mount(el, cfg) {
    const o = { W: 1440, H: 900, view: 'week', pad: 'a', text: 'a', look: 'a', ...cfg }
    const c = o.crop || [0, 0, o.W, o.H]
    const u = Math.max(0.75, Math.min(o.W / 1280, o.H / 800, 1.6))
    const view = document.createElement('div'); view.className = 'view'; view.style.cssText = `width:${c[2]}px;height:${c[3]}px`
    const fs = document.createElement('div'); fs.className = 'fs'
    Object.assign(fs.dataset, { pad: o.pad, text: o.text, shape: o.W < 700 ? 'phone' : 'laptop' })
    fs.style.cssText = `--u:${u}px;left:${-c[0]}px;top:${-c[1]}px;width:${o.W}px;height:${o.H}px`
    const draw = () => { fs.innerHTML = V[o.view](o) }
    draw(); view.append(fs); el.replaceChildren(view)
    fs.addEventListener('click', (e) => { if (e.target.closest('[data-toggle]')) { o.view = o.view === 'side' ? 'week' : 'side'; draw() } })
    const fit = () => { const k = Math.min(1, el.clientWidth / (c[2] + 2)); view.style.transform = `scale(${k})`; el.style.height = `${(c[3] + 2) * k}px` }
    fit(); if (!el._ro) { el._ro = new ResizeObserver(() => el._fit()); el._ro.observe(el) } el._fit = fit
  }
  window.P = { mount }
  addEventListener('DOMContentLoaded', () => { for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg)) })
})()

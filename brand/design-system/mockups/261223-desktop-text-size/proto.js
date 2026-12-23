// The week and the sidebar at real window sizes, with the names and the sidebar's text at a share
// of today's size. T.mount(el, cfg): W, H the window; view 'week' | 'side'; names, side the shares
// in percent; details 'stay' | 'follow'; crop [x, y, w, h]; live: follows the steppers.
// Menu and Close work in every window. None of it is the app's code.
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
  const ROWS = [['Run', '', '', 1], ['Back extensions', '3 × 2 min', '15x head on the chair', 0], ['Forward fold', '2 × 3 min', '', 0], ['Deep squats', '2 × 2 min', '', 0], ['Push ups', '3 × 12', '', 0], ['Crab diagonals', '3 × 12', 'Opposite hand and foot touches.', 0], ['Bear crawls', '2 × 10 steps', 'Forwards and backwards', 0], ['Hangs', '2 × 45 s', '', 0], ['Club swings', '3 × 12 each side · 5 kg', '', 0]]
  const ib = (icon, cls, label) => `<button type="button" class="ib ${cls}" data-toggle aria-label="${label}"><span>${I[icon]}</span></button>`
  const week = () => `${ib('menu', 'menu', 'Menu')}<h3 class="title">Strength &amp; Mobility</h3><div class="wk"><div class="wr hd"><span></span>${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<span>${d}</span>`).join('')}</div>${ROWS.map(([n, c, note, k]) => `<div class="wr"><div class="nm"><p><b>${n}</b><i>${c}</i></p>${note ? `<em>${note}</em>` : ''}</div>${[0, 1, 2, 3, 4, 5, 6].map((d) => `<span><span class="bx${k && d === 1 ? ' on' : ''}"></span></span>`).join('')}</div>`).join('')}</div>`
  const it = (i, n, k = '') => `<div class="it"><span>${I[i]}</span><span>${n}</span>${k && (k.length > 1 ? `<small>${k}</small>` : `<kbd>${k}</kbd>`)}</div>`
  const side = () => `<div class="scrim" data-toggle></div><nav class="side" aria-label="Menu">${ib('x', '', 'Close the menu')}<div class="sb"><div class="sg"><p class="cap">Strength &amp; Mobility</p>${it('plus', 'Add exercise', 'A')}${it('pencil', 'Edit plan', 'E')}${it('ask', 'Ask', 'C')}${it('trend', 'Progress')}</div><div class="sg"><p class="cap">Manage trackers</p>${it('layers', 'New tracker', 'T')}${it('library', 'Programmes library', 'P')}${it('trash', 'Delete tracker', 'D')}</div></div><div class="sf">${it('print', 'Print…')}${it('sliders', 'Settings', 'S')}${it('user', 'Profile', 'gym.log@example.com')}</div></nav>`
  const live = { names: 90, side: 75, details: 'follow' }
  const all = []
  function mount(el, cfg) {
    const o = { W: 1288, H: 645, view: 'week', names: 100, side: 100, details: 'follow', width: 340, least: 320, ...cfg }
    const view = document.createElement('div'); view.className = 'view'
    const fs = document.createElement('div'); fs.className = 'fs'
    const draw = () => {
      if (o.live) Object.assign(o, live)
      const c = o.crop || [0, 0, o.W, o.H]
      const u = Math.max(0.75, Math.min(o.W / 1280, o.H / 800, 1.6))
      view.style.cssText = `width:${c[2]}px;height:${c[3]}px`
      fs.dataset.details = o.details
      fs.style.cssText = `--u:${u}px;--candidate-names:${o.names / 100};--candidate-side:${o.side / 100};--candidate-width:${o.width};--candidate-least:${o.least}px;--rows:${ROWS.length};--h:${o.H}px;left:${-c[0]}px;top:${-c[1]}px;width:${o.W}px;height:${o.H}px`
      fs.innerHTML = week() + (o.view === 'side' ? side() : '')
      const k = Math.min(1, el.clientWidth / (c[2] + 2)); view.style.transform = `scale(${k})`; el.style.height = `${(c[3] + 2) * k}px`
    }
    view.append(fs); el.replaceChildren(view); draw()
    fs.addEventListener('click', (e) => { if (e.target.closest('[data-toggle]')) { o.view = o.view === 'side' ? 'week' : 'side'; draw() } })
    new ResizeObserver(draw).observe(el)
    all.push({ o, draw })
  }
  const redraw = () => { for (const m of all) if (m.o.live) m.draw() }

  // The system's Stepper (its card's markup), a share of today's size in steps of 5.
  let n = 0
  const stepper = (key, label, id = `l-${key}-${++n}`) => `<div class="field"><span class="label" id="${id}">${label}</span><div class="stepper" role="group" aria-labelledby="${id}"><button type="button" data-step="-5" data-key="${key}" aria-label="Smaller ${label.toLowerCase()}">${s('<path d="M5 12h14"/>')}</button><output class="value" data-value="${key}" aria-live="polite"></output><button type="button" data-step="5" data-key="${key}" aria-label="Larger ${label.toLowerCase()}">${I.plus}</button></div></div>`
  const NAMES = { 100: 'Large', 90: 'Medium', 80: 'Small' }
  const seg = (key, label, id = `g-${key}-${++n}`) => `<div class="field"><span class="label" id="${id}">${label}</span><div class="seg" role="group" aria-labelledby="${id}">${[80, 90, 100].map((v) => `<button type="button" class="label" data-set="${v}" data-key="${key}">${NAMES[v]}</button>`).join('')}</div></div>`
  function paint() {
    for (const el of document.querySelectorAll('[data-value]')) el.textContent = `${live[el.dataset.value]}%`
    for (const b of document.querySelectorAll('[data-step]')) b.toggleAttribute('data-limit', live[b.dataset.key] + +b.dataset.step > 110 || live[b.dataset.key] + +b.dataset.step < 70)
    for (const b of document.querySelectorAll('[data-set]')) b.setAttribute('aria-pressed', String(live[b.dataset.key] === +b.dataset.set))
    for (const b of document.querySelectorAll('[data-details]')) if (b.matches('button')) b.setAttribute('aria-pressed', String(live.details === b.dataset.details))
    redraw()
  }
  addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('[data-control]')) el.innerHTML = (el.dataset.control === 'step' ? stepper : seg)(el.dataset.for, el.dataset.label)
    for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg))
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-step], [data-set], button[data-details]'); if (!b) return
      if (b.dataset.step) live[b.dataset.key] = Math.min(110, Math.max(70, live[b.dataset.key] + +b.dataset.step))
      else if (b.dataset.set) live[b.dataset.key] = +b.dataset.set
      else live.details = b.dataset.details
      paint()
    })
    paint()
  })
})()

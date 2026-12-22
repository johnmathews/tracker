// Edit as a menu: the week band and the week, drawn from one description at a window's real size
// (sizes measured from the app on 2026-12-21: a laptop at 1440 × 900, a phone at 390 × 844).
//
// EM.mount(el, cfg) draws one window into `el` (a .device). cfg:
//   shape   'laptop' | 'phone'
//   edit    Edit plan is on
//   menu    Edit's menu is open
//   labels  Names under the icons (Labs, K336); on in the demo account
//   lift    Q1, the rule over the first row: 'a' (as built) | 'b' (+6px) | 'c' (as far as box to box)
//   seps    Q2, lines in the menu: true (A) | false (B)
//   centre  Q3, the name: 'a' (centred on the page on the week, in the gap in Edit plan) |
//           'b' (in the gap in both)
//   long    a long tracker name
//   gauge   brackets measuring the rule's space and the boxes' space
//   crop    [x, y, w, h]: draw only this part of the window
//
// Live: Edit opens and closes its menu; its first item opens or closes Edit plan, and the name
// slides. Nothing here is the app's code. Every icon is Lucide 1.61's own shape.
;(() => {
  const svg = (inner) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`
  const I = {
    gear: svg('<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>'),
    plus: svg('<path d="M5 12h14"/><path d="M12 5v14"/>'),
    trend: svg('<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>'),
    user: svg('<path d="M17.925 20.056a6 6 0 0 0-11.851.001"/><circle cx="12" cy="11" r="4"/><circle cx="12" cy="12" r="10"/>'),
    ask: svg('<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>'),
    max: svg('<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>'),
    print: svg('<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>'),
    sliders: svg(['M10 5H3', 'M12 19H3', 'M14 3v4', 'M16 17v4', 'M21 12h-9', 'M21 19h-5', 'M21 5h-7', 'M8 10v4', 'M8 12H3'].map((d) => `<path d="${d}"/>`).join('')),
    cal: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M3 10h18"/><path d="M8 2v4"/><path d="M17 14h-6"/><path d="M13 18H7"/><path d="M7 14h.01"/><path d="M17 18h.01"/>'),
    layers: svg('<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 .83.18 2 2 0 0 0 .83-.18l8.58-3.9a1 1 0 0 0 0-1.831z"/><path d="M16 17h6"/><path d="M19 14v6"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 .825.178"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l2.116-.962"/>'),
    trash: svg('<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
    pencil: svg('<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>'),
    check: svg('<path d="M20 6 9 17l-5-5"/>'),
    grip: svg('<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>'),
  }

  // The window's sizes, from the app (px).
  const G = {
    laptop: {
      W: 1440, H: 900, endX: 44, gap: 9, btnTop: 22.5, btnH: 67.5, btnPad: 12, icon: 33.8, nmFs: 15.75, nmLh: 20.5,
      iconOnly: 49.5, titleTop: 31.5, titleH: 49.5, titleFs: 45, titleGap: 15.75,
      thTop: 109, thH: 96, capH: 72, capInset: 6, dayFs: 30.4, nameX: 54, colX: 465.8, colW: 131.5,
      rowH: 83.3, boxCell: 79.2, itemFs: 30.4, chipFs: 21.4,
    },
    phone: {
      W: 390, H: 844, endX: 6, gap: 6, btnTop: 22.4, btnH: 56.3, btnPad: 10, icon: 26, nmFs: 16, nmLh: 20.8,
      iconOnly: 44, titleTop: 37.3, titleH: 26.4, titleFs: 24, titleGap: 4,
      thTop: 86, thH: 64, capH: 45, capInset: 3, dayFs: 20, nameX: 16, colX: 16, colW: 51.1,
      rowH: 106.3, nameLine: 48.3, boxRow: 54, boxCell: 41.4, itemFs: 20, chipFs: 18,
    },
  }
  // The hand-drawn box (DayMark): its outline spans 4.6 to 31.5 of 36.
  const BOX = 'M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z'
  const PEN = 'M8 27 L27 8 M7 19 L19 7 M15 29 L29 15 M9 31 L31 9'
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const ROWS = [
    { name: 'Push-ups', chips: ['3 × 12'], note: 'Slow on the way down. Form video', done: true },
    { name: 'Squats', chips: ['3 × 15', '16 kg'], done: true },
    { name: 'Plank', chips: ['3 × 45 s'], done: true },
    { name: 'Kettlebell halos', chips: ['8 each side', '12 kg'] },
    { name: 'Pull-ups', chips: ['3 × 5'] },
    { name: 'Walking lunges', chips: ['3 × 20 steps'] },
    { name: 'Park run', chips: [] },
  ]
  // Q1: the lift over the first row, in px at the laptop's size; 'c' is worked out from the boxes.
  const visGap = (g) => g.rowH - g.boxCell * (26.9 / 36) // the space from one box's foot to the next box's top
  const ruleGap = (g) => (g.rowH - g.boxCell) / 2 + g.boxCell * (4.6 / 36) // from the rule to the first box's top
  const LIFT = { a: () => 0, b: () => 6, c: (g) => visGap(g) - ruleGap(g) }

  /** A BarAction at the week's size. */
  function ba(o, g, icon, name, opt = {}) {
    const w = o.labels ? null : g.iconOnly
    const style = `height:${g.btnH}px;${w ? `width:${w}px;` : `padding:0 ${g.btnPad}px;`}gap:${o.labels ? 4 : 0}px`
    const label = o.labels ? `<span class="nm" style="font-size:${g.nmFs}px;line-height:${g.nmLh}px">${name}</span>` : ''
    const attrs = Object.entries(opt.attrs || {}).map(([k, v]) => ` ${k}="${v}"`).join('')
    return `<span class="ba" role="button" tabindex="0" aria-label="${opt.aria || name}"${attrs} data-k="${opt.k || ''}" style="${style}"><span style="width:${g.icon}px;height:${g.icon}px">${icon}</span>${label}<span class="tip">${name}</span></span>`
  }

  function band(o, g, name) {
    const add = ba(o, g, I.plus, 'Add', { aria: `Add exercise to ${name}`, k: 'add' })
    const work = ba(o, g, I.trend, 'Work', { aria: `Work for ${name}`, k: 'work' })
    const edit = ba(o, g, I.gear, 'Edit', { k: 'edit', attrs: { 'aria-haspopup': 'menu', 'aria-expanded': String(!!o.menu) } })
    return `<header class="band" style="height:${g.titleTop + g.titleH + 13}px">
      <div class="end lft" style="left:${g.endX}px;top:${g.btnTop}px;gap:${g.gap}px">${add}</div>
      <h1 class="title" style="top:${g.titleTop}px;height:${g.titleH}px;font-size:${g.titleFs}px;line-height:${g.titleH}px">${name}</h1>
      <div class="end rgt" style="right:${g.endX}px;top:${g.btnTop}px;gap:${g.gap}px"><span class="wk" style="display:contents">${work}</span>${edit}</div>
    </header>`
  }

  function menu(o) {
    const it = (icon, name) => `<span class="mi" role="menuitem" tabindex="-1" data-item="${name}">${icon}${name}</span>`
    const sep = '<span class="msep" role="separator"></span>'
    return `<div class="menu" role="menu" aria-label="Edit" data-seps="${o.seps === false ? 'no' : 'yes'}" hidden>
      <span class="mi" role="menuitem" tabindex="-1" data-item="toggle">${o.edit ? I.check : I.pencil}<span class="tl">${o.edit ? 'Done' : 'Edit plan'}</span></span>${sep}
      ${it(I.user, 'Profile')}${it(I.ask, 'Ask')}${it(I.trend, 'Work')}${it(I.max, 'Full screen')}${it(I.print, 'Print…')}${it(I.sliders, 'Settings')}${it(I.cal, 'Programmes')}${sep}
      ${it(I.layers, 'Add tracker')}${it(I.trash, 'Delete tracker')}
    </div>`
  }

  function mark(g, done, x, y) {
    const pen = done ? `<path class="pen" d="${PEN}"/>` : ''
    return `<span class="mk" style="left:${x}px;top:${y}px;width:${g.boxCell}px;height:${g.boxCell}px"><svg viewBox="0 0 36 36" aria-hidden="true">${pen}<path class="bx" d="${BOX}"/></svg></span>`
  }

  function week(o, g) {
    const lift = LIFT[o.lift || 'a'](g)
    const rule = g.thTop + g.thH
    const folded = o.shape === 'phone'
    let h = ''
    // The day names, today (Monday) filled, over the ink rule.
    if (!folded) h += `<div class="hd corner" style="left:${g.nameX}px;width:${g.colX - g.nameX}px;top:${g.thTop}px;height:${g.thH}px"></div>`
    DAYS.forEach((d, i) => {
      const x = g.colX + i * g.colW
      const cap = i === 0
        ? `<span class="dn" style="position:absolute;left:${g.capInset}px;right:${g.capInset}px;top:0;height:${g.capH}px;display:flex;align-items:center;justify-content:center;font-size:${g.dayFs}px">${d}</span>`
        : `<span class="dn" style="position:absolute;left:0;right:0;top:0;height:${g.capH}px;display:flex;align-items:center;justify-content:center;font-size:${g.dayFs}px">${d}</span>`
      h += `<div class="hd"${i === 0 ? ' data-today' : ''} style="left:${x}px;width:${g.colW}px;top:${g.thTop}px;height:${g.thH}px">${cap}</div>`
    })
    // The rows: on a laptop the name then seven boxes in one line; folded, the name's line over the boxes'.
    const top0 = rule + (folded ? 0 : lift)
    ROWS.forEach((r, ri) => {
      const t = top0 + ri * g.rowH
      const chips = r.chips.map((c) => `<span class="ch" style="font-size:${g.chipFs}px">${c}</span>`).join('')
      const l1 = `<span class="l1"><span class="it" style="font-size:${g.itemFs}px">${r.name}</span>${chips}</span>`
      const note = r.note && !folded ? `<span class="note" style="font-size:${g.chipFs}px">${r.note}</span>` : ''
      const grip = o.edit ? `<span class="grip" style="left:${folded ? -16 : -46}px;top:50%;translate:0 -50%;width:${folded ? 14 : 24}px;height:${folded ? 14 : 24}px">${I.grip}</span>` : ''
      let cells = ''
      DAYS.forEach((_, i) => {
        const x = g.colX + i * g.colW + (g.colW - g.boxCell) / 2
        const y = folded ? g.nameLine + (g.boxRow - g.boxCell) / 2 : (g.rowH - g.boxCell) / 2
        cells += mark(g, r.done && i === 0, x, y)
      })
      const nmc = folded
        ? `<div class="nmc" style="left:${g.nameX}px;right:${g.nameX}px;top:0;height:${g.nameLine}px">${l1}${grip}</div>`
        : `<div class="nmc" style="left:${g.nameX}px;width:${g.colX - g.nameX - 8}px;top:0;height:${g.rowH}px">${l1}${note}${grip}</div>`
      const line = folded ? `left:${g.nameX}px;right:${g.nameX}px` : `left:${g.nameX}px;right:${g.W - g.colX - 7 * g.colW}px`
      h += `<div class="row" style="${line};top:${t}px;height:${g.rowH}px">${nmc}${cells}</div>`
    })
    // Q1's gauge, at Tuesday's first two boxes.
    if (!folded) {
      const bx = g.colX + g.colW + (g.colW - g.boxCell) / 2 - 22
      const box1 = top0 + (g.rowH - g.boxCell) / 2 + g.boxCell * (4.6 / 36)
      const foot1 = top0 + (g.rowH - g.boxCell) / 2 + g.boxCell * (31.5 / 36)
      const box2 = box1 + g.rowH
      h += `<span class="gauge" style="left:${bx}px;top:${rule}px;height:${box1 - rule}px"><span>${(box1 - rule).toFixed(1)}</span></span>`
      h += `<span class="gauge" style="left:${bx}px;top:${foot1}px;height:${box2 - foot1}px"><span>${(box2 - foot1).toFixed(1)}</span></span>`
    }
    return `<section class="grid" aria-label="Week 52" style="top:0;height:${g.H}px">${h}</section>`
  }

  /** The name's room: between the ends, the band's name gap from each. Q3 A on the week centres it
   *  on the page while it fits there, as built (K365); otherwise it is centred in the room. */
  function placeTitle(fs, o, g) {
    const title = fs.querySelector('.title')
    const lft = fs.querySelector('.lft').getBoundingClientRect()
    const rgt = fs.querySelector('.rgt').getBoundingClientRect()
    const f = fs.getBoundingClientRect()
    const s = f.width / g.W
    const from = (lft.right - f.left) / s + g.titleGap
    const to = (rgt.left - f.left) / s - g.titleGap
    const probe = document.createElement('span')
    probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:600 ${g.titleFs}px var(--font-serif)`
    probe.textContent = title.textContent
    fs.append(probe)
    const natural = probe.getBoundingClientRect().width / s + 2
    probe.remove()
    const room = to - from
    const w = Math.min(natural, room)
    let left = from + (room - w) / 2
    const onPage = (g.W - w) / 2
    if ((o.centre || 'a') === 'a' && !o.edit && onPage >= from && onPage + w <= to) left = onPage
    title.style.left = `${left}px`
    title.style.width = `${w}px`
  }

  function setEdit(el, fs, o, g, on) {
    o.edit = on
    fs.toggleAttribute('data-edit', on)
    fs.querySelector('.wk').hidden = on
    fs.querySelector('.wk').style.display = on ? 'none' : 'contents'
    for (const row of fs.querySelectorAll('.row')) {
      const old = row.querySelector('.grip')
      if (old) old.remove()
      if (on) row.querySelector('.nmc').insertAdjacentHTML('beforeend', `<span class="grip" style="left:${o.shape === 'phone' ? -16 : -46}px;top:50%;translate:0 -50%;width:${o.shape === 'phone' ? 14 : 24}px;height:${o.shape === 'phone' ? 14 : 24}px">${I.grip}</span>`)
    }
    const tl = fs.querySelector('[data-item="toggle"]')
    tl.innerHTML = `${on ? I.check : I.pencil}<span class="tl">${on ? 'Done' : 'Edit plan'}</span>`
    placeTitle(fs, o, g)
  }

  function placeMenu(fs, g) {
    const m = fs.querySelector('.menu')
    const e = fs.querySelector('[data-k="edit"]')
    const f = fs.getBoundingClientRect()
    const s = f.width / g.W
    const r = e.getBoundingClientRect()
    const right = Math.max(o_margin(g), (f.right - r.right) / s)
    m.style.right = `${right}px`
    m.style.top = `${(r.bottom - f.top) / s + 8}px`
  }
  const o_margin = (g) => (g.W < 600 ? 16 : 0)

  function openMenu(fs, g, on) {
    const m = fs.querySelector('.menu')
    m.hidden = !on
    fs.querySelector('[data-k="edit"]').setAttribute('aria-expanded', String(on))
    if (on) placeMenu(fs, g)
  }

  let uid = 0
  function mount(el, cfg) {
    const o = { shape: 'laptop', edit: false, menu: false, labels: true, lift: 'a', seps: true, centre: 'a', long: false, gauge: false, crop: null, uid: ++uid, ...cfg }
    const g = G[o.shape]
    const name = o.long ? 'Strength & Mobility, upper body' : 'Strength & Mobility'
    const crop = o.crop || [0, 0, g.W, g.H]
    const fs = document.createElement('div')
    fs.className = 'fs'
    fs.dataset.shape = o.shape
    if (o.labels) fs.dataset.labels = ''
    if (o.gauge) fs.dataset.gauge = ''
    fs.style.width = `${g.W}px`
    fs.style.height = `${g.H}px`
    fs.style.left = `${-crop[0]}px`
    fs.style.top = `${-crop[1]}px`
    fs.innerHTML = band(o, g, name) + menu(o) + week(o, g)
    const view = document.createElement('div')
    view.className = 'view'
    view.style.width = `${crop[2]}px`
    view.style.height = `${crop[3]}px`
    view.append(fs)
    el.replaceChildren(view)
    const fit = () => {
      const sc = Math.min(1, el.clientWidth / (crop[2] + 2))
      view.style.transform = `scale(${sc})`
      el.style.height = `${(crop[3] + 2) * sc}px`
    }
    fit()
    if (!el._em) new ResizeObserver(() => el._em && el._em.fit()).observe(el)
    el._em = { fit, o }
    const ready = () => {
      // Drawn without the slide, then the slide switched on for later changes.
      const title = fs.querySelector('.title')
      title.style.transition = 'none'
      setEdit(el, fs, o, g, o.edit)
      openMenu(fs, g, !!o.menu)
      void title.offsetWidth
      title.style.transition = ''
      el.dispatchEvent(new CustomEvent('em:drawn', { detail: { fs, o } }))
    }
    if (document.fonts?.ready) document.fonts.ready.then(() => requestAnimationFrame(ready))
    else ready()
    fs.addEventListener('click', (e) => {
      const edit = e.target.closest('[data-k="edit"]')
      const item = e.target.closest('.mi')
      const m = fs.querySelector('.menu')
      if (edit) return openMenu(fs, g, m.hidden)
      if (item) {
        openMenu(fs, g, false)
        if (item.dataset.item === 'toggle') setEdit(el, fs, o, g, !o.edit)
        return
      }
      if (!m.hidden && !e.target.closest('.menu')) openMenu(fs, g, false)
    })
    return fs
  }

  window.EM = { mount }
  addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg))
  })
})()

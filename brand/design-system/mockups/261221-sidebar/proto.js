// Edit's menu as a sidebar: the week band, the sidebar and the week, drawn from one description at a
// window's real size (sizes measured from the app on 2026-12-21: a laptop at 1440 × 900, a phone at
// 390 × 844).
//
// SB.mount(el, cfg) draws one window into `el` (a .device). cfg:
//   shape   'laptop' | 'phone'
//   edit    Edit plan is on
//   side    the sidebar is open
//   labels  Names under the icons (Labs, K336); on in the demo account
//   look    Done's look at the band's right end in Edit plan: 'a' (a pen-green button, the tick and
//           the name in on-ink) | 'b' (a pen-green tick over the name, on the canvas)
//   crop    [x, y, w, h]: draw only this part of the window
//
// Live: Menu opens and closes the sidebar; the mode's item opens or closes the mode, and Done leaves
// it. Nothing here is the app's code. Every icon is Lucide 1.61's own shape.
;(() => {
  const svg = (inner) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`
  const I = {
    menu: svg('<path d="M4 5h16"/><path d="M4 12h16"/><path d="M4 19h16"/>'),
    x: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    plus: svg('<path d="M5 12h14"/><path d="M12 5v14"/>'),
    trend: svg('<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>'),
    user: svg('<path d="M17.925 20.056a6 6 0 0 0-11.851.001"/><circle cx="12" cy="11" r="4"/><circle cx="12" cy="12" r="10"/>'),
    ask: svg('<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>'),
    print: svg('<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>'),
    sliders: svg(['M10 5H3', 'M12 19H3', 'M14 3v4', 'M16 17v4', 'M21 12h-9', 'M21 19h-5', 'M21 5h-7', 'M8 10v4', 'M8 12H3'].map((d) => `<path d="${d}"/>`).join('')),
    cal: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M3 10h18"/><path d="M8 2v4"/><path d="M17 14h-6"/><path d="M13 18H7"/><path d="M7 14h.01"/><path d="M17 18h.01"/>'),
    layers: svg('<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 .83.18 2 2 0 0 0 .83-.18l8.58-3.9a1 1 0 0 0 0-1.831z"/><path d="M16 17h6"/><path d="M19 14v6"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 .825.178"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l2.116-.962"/>'),
    trash: svg('<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
    pencil: svg('<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>'),
    check: svg('<path d="M20 6 9 17l-5-5"/>'),
    history: svg('<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>'),
    library: svg('<rect width="8" height="18" x="3" y="3" rx="1"/><path d="M7 3v18"/><path d="M20.4 18.9c.2.5-.1 1.1-.6 1.3l-1.9.7c-.5.2-1.1-.1-1.3-.6L11.1 5.1c-.2-.5.1-1.1.6-1.3l1.9-.7c.5-.2 1.1.1 1.3.6Z"/>'),
    grip: svg('<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>'),
  }

  // The window's sizes, from the app (px).
  const G = {
    laptop: {
      W: 1440, H: 900, endX: 44, gap: 9, btnTop: 22.5, btnH: 67.5, btnPad: 12, icon: 33.8, nmFs: 15.75, nmLh: 20.5,
      iconOnly: 49.5, titleTop: 31.5, titleH: 49.5, titleFs: 45, titleGap: 15.75,
      thTop: 109, thH: 96, capH: 72, capInset: 6, dayFs: 30.4, nameX: 54, colX: 465.8, colW: 131.5, rightM: 53.7,
      rowH: 83.3, boxCell: 79.2, itemFs: 30.4, chipFs: 21.4, lift: 11.7, side: 304,
    },
    phone: {
      W: 390, H: 844, endX: 6, gap: 6, btnTop: 22.4, btnH: 56.3, btnPad: 10, icon: 26, nmFs: 16, nmLh: 20.8,
      iconOnly: 44, titleTop: 37.3, titleH: 26.4, titleFs: 24, titleGap: 4,
      thTop: 86, thH: 64, capH: 45, capInset: 3, dayFs: 20, nameX: 16, colX: 16, colW: 51.1, rightM: 16,
      rowH: 106.3, nameLine: 48.3, boxRow: 54, boxCell: 41.4, itemFs: 20, chipFs: 18, lift: 0, side: 320,
    },
  }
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
  const NAME = 'Strength & Mobility'

  /** A BarAction at the week's size. */
  function ba(o, g, icon, name, opt = {}) {
    const w = o.labels ? null : g.iconOnly
    const style = `height:${g.btnH}px;${w ? `width:${w}px;` : `padding:0 ${g.btnPad}px;`}gap:${o.labels ? 4 : 0}px`
    const label = o.labels ? `<span class="nm" style="font-size:${g.nmFs}px;line-height:${g.nmLh}px">${name}</span>` : ''
    const attrs = Object.entries(opt.attrs || {}).map(([k, v]) => ` ${k}="${v}"`).join('')
    return `<span class="ba" role="button" tabindex="0" aria-label="${opt.aria || name}"${attrs} data-k="${opt.k || ''}" style="${style}"><span style="width:${g.icon}px;height:${g.icon}px">${icon}</span>${label}<span class="tip">${name}</span></span>`
  }

  function band(o, g) {
    const menu = ba(o, g, I.menu, 'Menu', { k: 'menu', attrs: { 'aria-expanded': String(!!o.side), 'aria-controls': `sb-${o.uid}` } })
    const done = ba(o, g, I.check, 'Done', { k: 'done', aria: 'Done, leave Edit plan', attrs: { 'data-look': o.look } })
    return `<header class="band" style="height:${g.titleTop + g.titleH + 13}px">
      <div class="end lft" style="left:${g.endX}px;top:${g.btnTop}px;gap:${g.gap}px">${menu}</div>
      <h1 class="title" style="top:${g.titleTop}px;height:${g.titleH}px;font-size:${g.titleFs}px;line-height:${g.titleH}px">${NAME}</h1>
      <div class="end rgt" style="right:${g.endX}px;top:${g.btnTop}px;gap:${g.gap}px"><span class="dn-slot" style="display:contents">${done}</span></div>
    </header>`
  }

  /** The sidebar, in John's three groups (2026-12-21): this tracker's, every tracker's, and the
   *  person's, which sits at the foot with Profile last. */
  function sidebar(o, g) {
    const it = (icon, name, k, extra = '') => `<span class="si" role="button" tabindex="0" data-item="${k || name}">${icon}<span class="tl">${name}</span>${extra}</span>`
    const cap = (t) => `<p class="scap">${t}</p>`
    const tracker = `${cap(NAME)}${it(I.plus, 'Add exercise', 'add', '<kbd>A</kbd>')}${it(o.edit ? I.check : I.pencil, o.edit ? 'Done' : 'Edit plan', 'toggle', '<kbd>E</kbd>')}${it(I.trash, 'Delete tracker', 'delete')}`
    const trackers = `${cap('Trackers')}${it(I.layers, 'New tracker', 'new-tracker')}${it(I.library, 'Programmes library', 'programmes')}`
    const you = `${cap('You')}${it(I.ask, 'Ask', 'ask')}${it(I.history, 'History', 'history')}${it(I.sliders, 'Settings', 'settings', '<kbd>S</kbd>')}${it(I.print, 'Print…', 'print', '<kbd>P</kbd>')}${it(I.user, 'Profile', 'profile', '<span class="sub">alex@example.com</span>')}`
    const w = o.shape === 'phone' ? Math.min(g.side, g.W - 56) : g.side
    return `<nav class="side" id="sb-${o.uid}" aria-label="Menu" style="width:${w}px">
      <div class="shead" style="height:${g.titleTop + g.titleH + 13}px">
        <span class="ba close" role="button" tabindex="0" aria-label="Close the menu" data-k="close" style="position:absolute;left:${g.endX}px;top:${g.btnTop}px;height:${g.btnH}px;${o.labels ? `padding:0 ${g.btnPad}px;gap:4px` : `width:${g.iconOnly}px`}"><span style="width:${g.icon}px;height:${g.icon}px">${I.x}</span>${o.labels ? `<span class="nm" style="font-size:${g.nmFs}px;line-height:${g.nmLh}px">Close</span>` : ''}</span>
      </div>
      <div class="sbody">${tracker}<span class="ssep" role="separator"></span>${trackers}</div>
      <div class="sfoot">${you}</div>
    </nav>`
  }

  function mark(done, x, y, cell) {
    const pen = done ? `<path class="pen" d="${PEN}"/>` : ''
    return `<span class="mk" style="left:${x}px;top:${y}px;width:${cell}px;height:${cell}px"><svg viewBox="0 0 36 36" aria-hidden="true">${pen}<path class="bx" d="${BOX}"/></svg></span>`
  }

  /** The week in a width of `W`: on a laptop the name column and the days share it as the app's
   *  grid does, the boxes as wide as a day allows and never larger than they are at 1440. */
  function week(o, g, W) {
    const folded = o.shape === 'phone'
    const k = folded ? 1 : Math.min(1, (W - g.nameX - g.rightM) / (g.W - g.nameX - g.rightM))
    const colX = g.nameX + (g.colX - g.nameX) * k
    const colW = folded ? (W - 2 * g.nameX) / 7 : g.colW * k
    const rowH = folded ? g.rowH : g.rowH * k
    const cell = folded ? g.boxCell : g.boxCell * k
    const rule = g.thTop + g.thH
    let h = ''
    DAYS.forEach((d, i) => {
      const x = colX + i * colW
      const inset = i === 0 ? g.capInset : 0
      h += `<div class="hd"${i === 0 ? ' data-today' : ''} style="left:${x}px;width:${colW}px;top:${g.thTop}px;height:${g.thH}px"><span class="dn" style="position:absolute;left:${inset}px;right:${inset}px;top:0;height:${g.capH}px;display:flex;align-items:center;justify-content:center;font-size:${g.dayFs * (folded ? 1 : Math.max(k, 0.85))}px">${d}</span></div>`
    })
    if (!folded) h += `<div class="hd corner" style="left:${g.nameX}px;width:${colX - g.nameX}px;top:${g.thTop}px;height:${g.thH}px"></div>`
    const top0 = rule + g.lift
    const fs = folded ? 1 : Math.max(k, 0.8)
    ROWS.forEach((r, ri) => {
      const t = top0 + ri * rowH
      const chips = r.chips.map((c) => `<span class="ch" style="font-size:${g.chipFs * fs}px">${c}</span>`).join('')
      const l1 = `<span class="l1"><span class="it" style="font-size:${g.itemFs * fs}px">${r.name}</span>${chips}</span>`
      const note = r.note && !folded ? `<span class="note" style="font-size:${g.chipFs * fs}px">${r.note}</span>` : ''
      const grip = o.edit ? `<span class="grip" style="left:${folded ? -16 : -46}px;top:50%;translate:0 -50%;width:${folded ? 14 : 24}px;height:${folded ? 14 : 24}px">${I.grip}</span>` : ''
      let cells = ''
      DAYS.forEach((_, i) => {
        const x = colX + i * colW + (colW - cell) / 2
        const y = folded ? g.nameLine + (g.boxRow - cell) / 2 : (rowH - cell) / 2
        cells += mark(r.done && i === 0, x, y, cell)
      })
      const nmc = folded
        ? `<div class="nmc" style="left:${g.nameX}px;right:${g.nameX}px;top:0;height:${g.nameLine}px">${l1}${grip}</div>`
        : `<div class="nmc" style="left:${g.nameX}px;width:${colX - g.nameX - 8}px;top:0;height:${rowH}px">${l1}${note}${grip}</div>`
      const line = folded ? `left:${g.nameX}px;right:${g.nameX}px` : `left:${g.nameX}px;right:${W - colX - 7 * colW}px`
      h += `<div class="row" style="${line};top:${t}px;height:${rowH}px">${nmc}${cells}</div>`
    })
    return `<section class="grid" aria-label="Week 52" style="top:0;height:${g.H}px">${h}</section>`
  }

  /** The name, centred on the page while it fits between the ends, else in the gap (K365, K370). */
  function placeTitle(fs, g) {
    const pg = fs.querySelector('.page')
    const title = pg.querySelector('.title')
    const f = pg.getBoundingClientRect()
    const s = fs.getBoundingClientRect().width / g.W
    const W = f.width / s
    const lft = pg.querySelector('.lft').getBoundingClientRect()
    const rgtEl = pg.querySelector('.rgt')
    const rgt = rgtEl.getBoundingClientRect()
    const from = (lft.right - f.left) / s + g.titleGap
    const to = rgt.width ? (rgt.left - f.left) / s - g.titleGap : W - g.endX - (lft.width / s) - g.titleGap
    const probe = document.createElement('span')
    probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:600 ${g.titleFs}px var(--font-serif)`
    probe.textContent = title.textContent
    fs.append(probe)
    const natural = probe.getBoundingClientRect().width / s + 2
    probe.remove()
    const room = to - from
    const w = Math.min(natural, room)
    let left = from + (room - w) / 2
    const onPage = (W - w) / 2
    if (onPage >= from && onPage + w <= to) left = onPage
    title.style.left = `${left}px`
    title.style.width = `${w}px`
  }

  function draw(fs, o, g) {
    const docked = o.shape === 'laptop' && o.dock === 'b' && o.side
    const sideW = o.shape === 'phone' ? Math.min(g.side, g.W - 56) : g.side
    const W = docked ? g.W - sideW : g.W
    fs.toggleAttribute('data-edit', !!o.edit)
    fs.toggleAttribute('data-side', !!o.side)
    fs.dataset.dock = docked ? 'b' : 'a'
    fs.innerHTML = `<div class="page" style="left:${docked ? sideW : 0}px;width:${W}px">${band(o, g)}${week(o, g, W)}</div><div class="scrim" data-k="scrim"></div>${sidebar(o, g)}`
    const showDone = !!o.edit
    fs.querySelector('.dn-slot').style.display = showDone ? 'contents' : 'none'
    if (docked) fs.querySelector('[data-k="menu"]').style.visibility = 'hidden'
    placeTitle(fs, g)
  }

  let uid = 0
  function mount(el, cfg) {
    const o = { shape: 'laptop', edit: false, side: false, labels: true, dock: 'a', look: 'a', crop: null, uid: ++uid, ...cfg }
    const g = G[o.shape]
    const crop = o.crop || [0, 0, g.W, g.H]
    const fs = document.createElement('div')
    fs.className = 'fs'
    fs.dataset.shape = o.shape
    if (o.labels) fs.dataset.labels = ''
    fs.style.width = `${g.W}px`
    fs.style.height = `${g.H}px`
    fs.style.left = `${-crop[0]}px`
    fs.style.top = `${-crop[1]}px`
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
    if (!el._sb) new ResizeObserver(() => el._sb && el._sb.fit()).observe(el)
    el._sb = { fit, o }
    const redraw = () => { draw(fs, o, g); fs.querySelector('.side').toggleAttribute('data-open', !!o.side) }
    const ready = () => {
      fs.dataset.still = ''
      redraw()
      void fs.offsetWidth
      delete fs.dataset.still
    }
    if (document.fonts?.ready) document.fonts.ready.then(() => requestAnimationFrame(ready))
    else ready()
    // The slide: the sidebar is drawn closed or open, then its state flips one frame later.
    const setSide = (on) => {
      o.side = on
      const side = fs.querySelector('.side')
      if (o.shape === 'laptop' && o.dock === 'b') return redraw()
      fs.toggleAttribute('data-side', on)
      side.toggleAttribute('data-open', on)
      fs.querySelector('[data-k="menu"]').setAttribute('aria-expanded', String(on))
    }
    fs.addEventListener('click', (e) => {
      const k = e.target.closest('[data-k]')?.dataset.k
      const item = e.target.closest('.si')?.dataset.item
      if (k === 'menu') return setSide(!o.side)
      if (k === 'close' || k === 'scrim') return setSide(false)
      if (k === 'done') { o.edit = false; return redraw() }
      if (item === 'toggle') {
        o.edit = !o.edit
        if (!(o.shape === 'laptop' && o.dock === 'b')) o.side = false
        return redraw()
      }
      if (item && !(o.shape === 'laptop' && o.dock === 'b')) setSide(false)
    })
    fs.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && o.side) setSide(false)
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"]')) { e.preventDefault(); e.target.click() }
    })
    return fs
  }

  window.SB = { mount }
  addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg))
  })
})()

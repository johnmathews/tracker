// Edit, Work and Add by the week: the week view's windows, drawn from one description each.
//
// WH.mount(el, cfg) draws one window into `el` (a .device) at its real size, scaled down to the
// element's width. cfg:
//   shape  'laptop' (1280 × 800) | 'phone' (390 × 844, upright) | 'side' (800 × 380, on its side)
//   place  'a' Edit on the left, Work and Add on the right | 'b' all three on the right |
//          'c' Work and Add on the left, Edit on the right
//   edit   Edit plan is on;  done: 'a' the pen pressed | 'b' a Done button
//   rows   'few' (6, the list fits) | 'many' (9, it goes on below the window)
//   tight  null | 'a' | 'b' (how much a list taller than the window tightens)
//   shade  the old even-week shade on every day (Week 50, as in John's screenshot)
//   week   the week's title, 'Week 51' unless given
//   settings  draw Settings' Look section instead of a week
//
// Today is Thursday 17 December 2026, in Week 51. The tracker is Strength. Nothing here is the
// app's code.
;(() => {
  const ic = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const I = {
    edit: ic('<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>'),
    more: ic('<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>'),
    pen: ic('<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>'),
    up: ic('<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>'),
    plus: ic('<path d="M5 12h14"/><path d="M12 5v14"/>'),
    check: ic('<path d="M20 6 9 17l-5-5"/>'),
    left: ic('<path d="m15 18-6-6 6-6"/>'),
    right: ic('<path d="m9 18 6-6-6-6"/>'),
    trash: ic('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6M14 11v6"/>'),
    gear: ic('<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'),
    cal: ic('<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h8M8 18h5"/>'),
    print: ic('<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>'),
    full: ic('<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>'),
    user: ic('<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>'),
    down: ic('<path d="m6 9 6 6 6-6"/>'),
  }
  const BOX = `<svg class="bxsvg" viewBox="-4.8 -4.8 45.6 45.6" aria-hidden="true"><path d="M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z"/></svg>`
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const SIZE = { laptop: [1280, 800], phone: [390, 844], side: [800, 380] }

  // Strength, Week 51: each row's sets a day and the sets counted Mon to Thu.
  const ROWS = [
    { name: 'Upper body', chip: '', sets: 2, n: [2, 1, 1, 1] },
    { name: 'Squats', chip: '3 × 15', sets: 3, n: [1, 3, 3, 0] },
    { name: 'Plank', chip: '3 × 45 s', sets: 3, n: [3, 2, 0, 3] },
    { name: 'Kettlebell halos', chip: '8 each side', sets: 2, n: [0, 0, 2, 0] },
    { name: 'Walking lunges', chip: '3 × 20 steps', sets: 3, n: [0, 2, 0, 3] },
    { name: 'Park run', chip: 'Run', sets: 3, n: [0, 3, 0, 0] },
  ]
  const MORE = [
    { name: 'Side leg raises', chip: '3 × 90 s', sets: 3, n: [0, 3, 2, 3] },
    { name: 'L-sits', chip: '2 × 20 s', sets: 2, n: [0, 2, 1, 0] },
    { name: 'Seated twist', chip: '2 min', sets: 1, n: [0, 1, 0, 0] },
  ]
  const tilt = (r, d) => ((r * 37 + d * 17 + 5) % 15) - 7

  function box(row, ri, d) {
    const c = row.n[d] || 0
    const fill = c ? `<span class="fill" style="--t:${tilt(ri, d)}deg"></span><b>${c}</b>` : ''
    return `<span class="bx"${c ? ` data-m="${c >= row.sets ? 'g' : 'p'}"` : ''}>${fill}${BOX}</span>`
  }
  const nameLine = (row) => `<span class="nm">${row.name}</span>${row.chip ? `<span class="chip">${row.chip}</span>` : ''}`

  const ib = (icon, label, on) => `<span class="ib"${on ? ' data-on' : ''} role="img" aria-label="${label}" title="${label}">${icon}</span>`
  function toggle(o) {
    if (!o.edit) return ib(I.edit, 'Edit plan')
    return o.done === 'b' ? `<span class="ib done" role="img" aria-label="Done">${I.check}Done</span>` : ib(I.edit, 'Edit plan, on', true)
  }
  const work = () => ib(I.up, 'Work for Strength')
  const add = () => ib(I.plus, 'Add exercise to Strength')

  /** The icons at each end of the week's line, for the placement asked. */
  function ends(o) {
    const t = toggle(o)
    const wa = o.edit ? '' : work() + add()
    if (o.place === 'b') return { l: '', r: wa + t }
    if (o.place === 'c') return { l: wa, r: t }
    return { l: t, r: wa }
  }

  function band(o) {
    const e = ends(o)
    return `<div class="band"><div class="ends l">${e.l}</div><h1>${o.week}</h1><div class="ends r">${e.r}</div></div>`
  }

  function bar(o) {
    const t = toggle(o)
    const left = o.place === 'a' ? t : ''
    const right = o.place === 'a' ? '' : t
    const wk = `<div class="wk"><span class="arr">${I.left}</span><b>${o.week}</b><span class="arr">${I.right}</span></div>`
    const acts = (list) => list.map(([icon, label]) => `<span class="act">${icon}${label}</span>`).join('')
    if (o.shape === 'laptop')
      return `<div class="bar">${left}${wk}<div class="acts">${acts([[I.plus, 'Add tracker'], [I.gear, 'Settings'], [I.cal, 'Programmes'], [I.print, 'Print…'], [I.full, 'Full screen'], [I.user, 'Profile']])}</div>${right}</div>`
    return `<div class="bar"><div class="top"><div class="ends l">${left}</div>${wk}<div class="ends r" style="justify-self:end">${right}</div></div><div class="acts">${acts([[I.plus, 'Add tracker'], [I.gear, 'Settings'], [I.cal, 'Programmes'], [I.user, 'Profile']])}</div></div>`
  }

  function sectionHead(o) {
    if (o.shape === 'side') {
      // On its side there is no band: the title line is the week's line.
      const e = ends(o)
      // In Edit plan the week is a button that brings Edit plan's bar down over the screen.
      const wk = o.edit ? `<span class="side-wk btnwk">${o.week}${I.down}</span>` : `<span class="side-wk">${o.week}</span>`
      const tools = o.edit ? `<span class="pen">${I.pen}</span><span class="pen">${I.plus}</span><span class="pen">${I.more}</span>` : ''
      return `<div class="shead">${e.l}<h2 class="stitle">Strength</h2>${tools}${wk}${e.r}</div>`
    }
    if (o.edit)
      return `<div class="shead"><h2 class="stitle">Strength</h2><span class="pen">${I.pen}</span><span class="btn">${I.plus}Add exercise</span><span class="btn">${I.trash}Delete tracker</span></div>`
    return `<div class="shead"><h2 class="stitle">Strength</h2></div>`
  }

  function folded(o, rows) {
    const heads = DAY.map((d) => `<div class="hd">${d}</div>`).join('')
    const body = rows
      .map((row, ri) => {
        const cells = DAY.map((_, d) => `<div class="c"${o.shade ? ' data-shade' : ''}>${box(row, ri, d)}</div>`).join('')
        return `<div class="row"><div class="nl">${nameLine(row)}</div><div class="bl">${cells}</div></div>`
      })
      .join('')
    return `<div class="hrow">${heads}</div>${body}`
  }

  function wide(rows) {
    const heads = `<div class="corner"></div>` + DAY.map((d) => `<div class="hd">${d}</div>`).join('')
    const body = rows
      .map((row, ri) => `<div class="lrow"><div class="nmc">${nameLine(row)}</div>${DAY.map((_, d) => `<div class="c">${box(row, ri, d)}</div>`).join('')}</div>`)
      .join('')
    return `<div class="lhead">${heads}</div>${body}`
  }

  function settings() {
    return `<div class="set"><h2>Look</h2><div class="swrow"><span class="sw" aria-hidden="true"></span><div><b>Shade even weeks</b><span>In Last 7 days and Last 14 days, even weeks get a darker background, so you can see where a week starts.</span></div></div></div>`
  }

  function draw(o) {
    if (o.settings) return settings()
    const rows = o.rows === 'many' ? [...ROWS, ...MORE] : ROWS
    const top = o.shape === 'side' ? '' : o.edit ? bar(o) : band(o)
    const grid = o.shape === 'laptop' ? wide(rows) : folded(o, rows)
    return `${top}<div class="sec">${sectionHead(o)}${grid}</div>`
  }

  function mount(el, cfg) {
    const o = { shape: 'phone', place: 'a', edit: false, done: 'a', rows: 'few', tight: null, shade: false, week: 'Week 51', ...cfg }
    const [w, h] = SIZE[o.shape]
    const fs = document.createElement('div')
    fs.className = 'fs'
    fs.dataset.shape = o.shape
    if (o.tight) fs.dataset.tight = o.tight
    fs.style.width = `${w}px`
    fs.style.height = `${o.settings ? 200 : h}px`
    fs.innerHTML = draw(o)
    el.replaceChildren(fs)
    const fit = () => {
      const s = Math.min(1, el.clientWidth / w)
      fs.style.transform = `scale(${s})`
      el.style.height = `${(o.settings ? 200 : h) * s}px`
    }
    fit()
    new ResizeObserver(fit).observe(el)
  }

  window.WH = { mount }
  addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg))
  })
})()

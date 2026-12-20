// Today's loop on a phone, and Add tracker's icon: the week (folded on a phone, unfolded on a
// laptop for comparison) and Edit plan's header, drawn from one description each at a window's
// real size.
//
// NT.mount(el, cfg) draws one window into `el` (a .device). cfg:
//   shape     'phone' (390 × 844, folded) | 'laptop' (1440 × 900, u 1.125)
//   today     the day that is today: 6 (Sunday 20 December) | 2 (Wednesday 16 December)
//   loop      today's border (Q1): 'boxes' (as built, K352: a box round the name and each box) |
//             'a' (one loop over the words) | 'b' (one loop, the words keep it off them) |
//             'c' (one loop, the column tinted) | 'd' (one loop, the name lines stop short of it)
//   colour    today's colour: 'orange' (the default) | 'pale-red' | 'ink' | 'violet' | 'sand'
//   cap       Fill today's name (K353)
//   restToday today is a rest day (its band in the column, inside the loop)
//   edit      Edit plan is on (the gear toggles it in any live window)
//   labels    Names under the icons (Labs, K336)
//   add       Add tracker's icon (Q2): 'plus' (as built) | 'list-plus' | 'square-plus' |
//             'copy-plus' | 'layers-plus'
//   tall      a phone's height, when the whole page is wanted
//   crop      [x, y, w, h]: draw only this part of the window
//   zoom      1: at real size; otherwise scaled down to the element's width
//
// Nothing here is the app's code. Every icon is Lucide 1.61's own shape
// (node_modules/@lucide/vue/dist/esm/icons).
;(() => {
  const P = (d) => `<path d="${d}"/>`
  const C = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`
  const svg = (inner) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`
  const I = {
    gear: svg(P('M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915') + C(12, 12, 3)),
    sliders: svg(['M10 5H3', 'M12 19H3', 'M14 3v4', 'M16 17v4', 'M21 12h-9', 'M21 19h-5', 'M21 5h-7', 'M8 10v4', 'M8 12H3'].map(P).join('')),
    plus: svg(P('M5 12h14') + P('M12 5v14')),
    trash: svg(P('M10 11v6') + P('M14 11v6') + P('M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6') + P('M3 6h18') + P('M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2')),
    cal: svg('<rect x="3" y="3" width="18" height="18" rx="2"/>' + ['M16 2v3', 'M3 9h18', 'M8 2v3', 'M17 13h-6', 'M13 17H7', 'M7 13h.01', 'M17 17h.01'].map(P).join('')),
    ask: svg(P('M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719')),
    user: svg(P('M17.925 20.056a6 6 0 0 0-11.851.001') + C(12, 11, 4) + C(12, 12, 10)),
    trend: svg(P('M16 7h6v6') + P('m22 7-8.5 8.5-5-5L2 17')),
    chevDown: svg(P('m6 9 6 6 6-6')),
    grip: svg(C(9, 12, 1) + C(9, 5, 1) + C(9, 19, 1) + C(15, 12, 1) + C(15, 5, 1) + C(15, 19, 1)),
    // Q2: the candidates for Add tracker.
    'list-plus': svg(['M16 5H3', 'M11 12H3', 'M16 19H3', 'M18 9v6', 'M21 12h-6'].map(P).join('')),
    'square-plus': svg('<rect width="18" height="18" x="3" y="3" rx="2"/>' + P('M8 12h8') + P('M12 8v8')),
    'copy-plus': svg('<line x1="15" x2="15" y1="12" y2="18"/><line x1="12" x2="18" y1="15" y2="15"/><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/>' + P('M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2')),
    'layers-plus': svg(P('M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 .83.18 2 2 0 0 0 .83-.18l8.58-3.9a1 1 0 0 0 0-1.831z') + P('M16 17h6') + P('M19 14v6') + P('M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 .825.178') + P('M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l2.116-.962')),
  }
  I.plusAdd = I.plus
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const REST = 3 // Thursday is a rest day
  const TARGET = 3

  // Strength: a daily target of 3. Each row: its chips, its sets, an optional note, and the sets
  // counted Mon to Sun when today is Sunday (when today is Wednesday, the days after it are empty).
  const ROWS = [
    { name: 'Squats', chips: ['3 × 15', '16 kg'], sets: 3, n: [3, 0, 3, 0, 0, 3, 1] },
    { group: 'Upper body', members: ['Push-ups', 'Pull-ups'], sets: 4, n: [4, 0, 4, 0, 4, 2, 0] },
    { name: 'Plank', chips: ['3 × 45 s'], sets: 3, n: [3, 3, 0, 0, 3, 0, 2] },
    { name: 'Kettlebell halos', chips: ['8 each side', '12 kg'], sets: 1, n: [1, 0, 1, 0, 1, 1, 0] },
    { name: 'Hip flow', chips: ['1 × 5 min'], sets: 1, note: 'Slowly, and breathe out on each reach into the corners', n: [1, 1, 1, 0, 1, 1, 1] },
    { name: 'Walking lunges', chips: ['3 × 20 steps'], sets: 3, n: [0, 3, 0, 0, 0, 3, 0] },
  ]

  // The hand-drawn box (DayMark), and a counted day's solid fill under it.
  const BOX = 'M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z'
  const tilt = (r, d) => ((r * 37 + d * 17 + 5) % 9) - 4
  const count = (o, row, d) => (d > o.today ? 0 : (o.restToday && d === o.today) ? 0 : row.n[d] || 0)
  function mark(o, row, ri, d) {
    const c = count(o, row, d)
    const kind = c ? (c >= row.sets ? 'g' : 'p') : ''
    const ink = kind ? `<path class="ink" d="${BOX}" transform="rotate(${tilt(ri, d)} 18 18) translate(-0.6 -0.4) scale(1.04)"/>` : ''
    const n = c ? `<span class="ct">${c}</span>` : ''
    return `<span class="mk"${kind ? ` data-m="${kind}"` : ''}><svg viewBox="0 0 36 36" aria-hidden="true">${ink}<path class="bx" d="${BOX}"/></svg>${n}</span>`
  }
  function days(o) {
    return DAY.map((name, d) => {
      const rest = d === REST || (o.restToday && d === o.today)
      const full = ROWS.filter((r) => count(o, r, d) >= r.sets && count(o, r, d) > 0).length
      return { name, d, today: d === o.today, rest, met: !rest && d <= o.today && full >= TARGET }
    })
  }

  /** One control: an IconButton (its name in a Tooltip) or, with Names under the icons on, a tile
   *  with its name under the icon (BarAction). */
  function ctl(o, icon, name, opt = {}) {
    const aria = opt.aria || name
    const tone = opt.tone || 'ink'
    const pressed = opt.pressed != null ? ` aria-pressed="${opt.pressed}"` : ''
    const extra = opt.cls ? ` ${opt.cls}` : ''
    if (o.labels) return `<span class="tile${extra}" data-tone="${tone}" role="button" tabindex="0" aria-label="${aria}"${pressed}>${icon}<span class="nm">${name}</span></span>`
    return `<span class="ib${extra}" data-tone="${tone}" role="button" tabindex="0" aria-label="${aria}"${pressed}>${icon}<span class="tip" role="tooltip">${name}</span></span>`
  }

  /* ---- The band (K350): the gear and + at its start, the name centred, Work at the end on the
     week. Folded, Edit plan puts the bar's three groups (K351) on a line under it; a phone leaves
     out Print… and Full screen (K160). ---- */
  function band(o) {
    const name = 'Strength'
    const edit = ctl(o, I.gear, 'Edit plan', { tone: 'sec', pressed: !!o.edit, cls: 'tog' })
    const add = ctl(o, I.plus, 'Add exercise', { tone: 'sec', aria: `Add exercise to ${name}`, cls: 'band-add' })
    const work = ctl(o, I.trend, 'Work', { tone: 'sec', aria: `Work for ${name}` })
    const title = o.edit ? `<span class="tf" role="textbox" tabindex="0" aria-label="Tracker name, ${name}">${name}</span>` : name
    const ttl = `<div class="ttl"><h1 class="ttl-h"><span class="nmt">${title}</span><span class="sr">, Week 51</span></h1></div>`
    const right = `<div class="rgt"><span class="eo"${o.edit ? ' data-keep' : ''}>${work}</span></div>`
    const groups = [
      [[I[o.add] || I.plus, 'Add tracker', 'Add tracker', 'q2'], [I.trash, 'Delete tracker', `Delete tracker, ${name}`]],
      [[I.cal, 'Programmes'], [I.ask, 'Ask']],
      [[I.sliders, 'Settings'], [I.user, 'Profile']],
    ]
    const acts = o.edit && o.shape === 'phone'
      ? `<div class="acts2">${groups.map((g) => `<span class="grp">${g.map(([i, n, aria, q]) => ctl(o, i, n, { aria, cls: `act${q ? ' q2' : ''}` })).join('')}</span>`).join('')}</div>`
      : ''
    return `<header class="nb"><div class="bline"><div class="lft">${edit}${add}</div>${ttl}${right}</div>${acts}</header>`
  }

  const chips = (row) => row.chips.map((c) => `<span class="chip">${c}</span>`).join('')

  /* ---- The week folded (a phone): the day names over an ink rule, then each row's two lines
     (K340: the name line, then the note line; a row with no note centres its name, K354), and its
     seven boxes under them. ---- */
  function gridFolded(o) {
    const ds = days(o)
    const heads = ds.map((c) => `<div class="hd"${c.today ? ' data-today' : ''}${c.rest ? ' data-rest' : ''} data-col="${c.d}"><span class="db"><span class="dn${c.met ? ' met' : ''}">${c.name}</span>${c.rest ? '<span class="rw">rest</span>' : ''}</span></div>`).join('')
    const rows = ROWS.map((row, ri) => {
      const grip = o.edit ? `<span class="grip">${I.grip}</span>` : ''
      let lines
      if (row.group) {
        lines = `<span class="run nl1"><span class="nm">${row.group}</span><span class="chev">${I.chevDown}</span></span><span class="run nl2 members">${row.members.join(' · ')}</span>`
      } else {
        lines = `<span class="run nl1"><span class="nm">${row.name}</span>${chips(row)}</span>${row.note ? `<span class="run nl2 note">${row.note}</span>` : ''}`
      }
      const one = !row.group && !row.note ? ' data-one' : ''
      const cells = ds.map((c) => `<div class="c"${c.today ? ' data-today' : ''}${c.rest ? ' data-rest' : ''} data-col="${c.d}">${mark(o, row, ri, c.d)}</div>`).join('')
      return `<div class="frow"><div class="nl"${one}>${lines}${grip}</div><div class="bl">${cells}</div></div>`
    }).join('')
    const paint = o.loop === 'boxes' ? '' : `${o.loop === 'c' ? '<span class="ttint"></span>' : ''}${o.cap ? '<span class="tcap"></span>' : ''}<span class="tloop"></span>`
    return `<div class="grid folded" data-loop="${o.loop}">${paint}<div class="hrow">${heads}</div>${rows}</div>`
  }

  /* ---- The week unfolded (a laptop, for comparison): the name column, then seven days. Today's
     line is one loop down the column, as built (K352). ---- */
  function gridWide(o) {
    const ds = days(o)
    const heads = '<div class="corner"></div>' + ds.map((c) => `<div class="hd"${c.today ? ' data-today' : ''}${c.rest ? ' data-rest' : ''} data-col="${c.d}"><span class="db"><span class="dn${c.met ? ' met' : ''}">${c.name}</span>${c.rest ? '<span class="rw">rest</span>' : ''}</span></div>`).join('')
    const rows = ROWS.map((row, ri) => {
      const l1 = row.group ? `<span class="nm">${row.group}</span><span class="chev">${I.chevDown}</span>` : `<span class="nm">${row.name}</span>${chips(row)}`
      const l2 = row.group ? `<span class="nl2 members">${row.members.join(' · ')}</span>` : row.note ? `<span class="nl2 note">${row.note}</span>` : ''
      const cells = ds.map((c) => `<div class="c" data-col="${c.d}"${c.rest ? ' data-rest' : ''}>${mark(o, row, ri, c.d)}</div>`).join('')
      return `<div class="lrow"><div class="nmc"${l2 ? '' : ' data-one'}><span class="nl1">${l1}</span>${l2}</div>${cells}</div>`
    }).join('')
    const paint = ds.filter((c) => c.rest).map((c) => `<span class="rcol" data-col="${c.d}"></span>`).join('') +
      `<span class="tcol" data-col="${o.today}"></span>${o.cap ? `<span class="tcapw" data-col="${o.today}"></span>` : ''}`
    return `<div class="grid wide">${paint}<div class="lhead">${heads}</div>${rows}</div>`
  }

  function draw(o) {
    const grid = o.shape === 'laptop' ? gridWide(o) : gridFolded(o)
    return `${band(o)}<section class="sec" aria-label="Strength"><h2 class="sr">Strength</h2>${grid}</section>`
  }

  const scaleOf = (fs) => fs.getBoundingClientRect().width / fs.offsetWidth || 1

  /** Lays today's paints over the grid from the cells' own boxes: the loop (from the day's name to
   *  a foot under the last row), its tint, and the filled name (from the loop's top to the day
   *  names' rule); on a laptop the rest band too. */
  function paint(fs, o) {
    const grid = fs.querySelector('.grid')
    if (!grid) return
    const s = scaleOf(fs)
    const g = grid.getBoundingClientRect()
    const cs = getComputedStyle(fs)
    const inset = parseFloat(cs.getPropertyValue('--rest-inset')) || 3
    const foot = parseFloat(cs.getPropertyValue('--rest-foot-px')) || 6
    const at = (el) => { const r = el.getBoundingClientRect(); return { l: (r.left - g.left) / s, t: (r.top - g.top) / s, w: r.width / s, h: r.height / s, b: (r.bottom - g.top) / s } }
    const place = (p, k, from, to) => {
      const hd = at(grid.querySelector(`.hd[data-col="${k}"]`))
      p.style.left = `${hd.l + inset}px`
      p.style.width = `${hd.w - 2 * inset}px`
      p.style.top = `${from}px`
      p.style.height = `${to - from}px`
    }
    const lastCell = (k) => { const cells = grid.querySelectorAll(`.c[data-col="${k}"]`); return at(cells[cells.length - 1]) }
    if (grid.classList.contains('folded')) {
      const k = o.today
      const db = at(grid.querySelector(`.hd[data-col="${k}"] .db`))
      const rule = at(grid.querySelector('.hrow')).b
      const bottom = lastCell(k).b + foot
      for (const p of grid.querySelectorAll('.tloop, .ttint')) place(p, k, db.t, bottom)
      const cap = grid.querySelector('.tcap')
      if (cap) place(cap, k, db.t, rule - 1)
      // Option D: every name line stops short of the loop, with a fade over its last 20px.
      if (o.loop === 'd') {
        const loopL = at(grid.querySelector('.tloop')).l
        for (const nl of grid.querySelectorAll('.nl')) nl.style.setProperty('--stop', `${loopL - at(nl).l - 8}px`)
        for (const run of grid.querySelectorAll('.run')) if (run.scrollWidth > run.clientWidth + 0.5) run.dataset.cut = ''
      }
    } else {
      for (const p of grid.querySelectorAll('.rcol, .tcol, .tcapw')) {
        const k = p.dataset.col
        const hd = at(grid.querySelector(`.hd[data-col="${k}"]`))
        const last = lastCell(k)
        place(p, k, hd.t, p.classList.contains('tcapw') ? hd.b - 1 : last.b + foot)
      }
    }
  }

  let uid = 0
  function mount(el, cfg) {
    const o = {
      shape: 'phone', today: 6, loop: 'a', colour: 'orange', cap: false, restToday: false, edit: false,
      labels: false, add: 'plus', crop: null, zoom: null, uid: ++uid, ...cfg,
    }
    const [W, H] = o.shape === 'phone' ? [390, o.tall || 844] : [1440, 900]
    const crop = o.crop || [0, 0, W, H]
    const fs = document.createElement('div')
    fs.className = 'fs'
    fs.dataset.shape = o.shape
    fs.dataset.today = o.colour
    fs.dataset.loop = o.loop
    if (o.cap) fs.dataset.cap = ''
    if (o.labels) fs.dataset.labels = ''
    if (o.edit) fs.dataset.edit = ''
    fs.style.width = `${W}px`
    fs.style.height = `${H}px`
    fs.style.left = `${-crop[0]}px`
    fs.style.top = `${-crop[1]}px`
    fs.innerHTML = draw(o)
    const view = document.createElement('div')
    view.className = 'view'
    if (o.crop) view.dataset.crop = ''
    view.style.width = `${crop[2]}px`
    view.style.height = `${crop[3]}px`
    view.append(fs)
    el.replaceChildren(view)
    el.dataset.zoom = o.zoom === 1 ? '1' : 'fit'
    const fit = () => {
      const sc = o.zoom === 1 ? 1 : Math.min(1, el.clientWidth / crop[2])
      view.style.transform = `scale(${sc})`
      el.style.height = `${(crop[3] + 2) * sc + (o.zoom === 1 && el.clientWidth < crop[2] ? 14 : 0)}px`
    }
    fit()
    if (!el._nt) new ResizeObserver(() => el._nt && el._nt.fit()).observe(el)
    el._nt = { fit, o }
    const after = () => {
      paint(fs, o)
      el.dispatchEvent(new CustomEvent('nt:drawn', { detail: { fs, o } }))
    }
    if (document.fonts?.ready) document.fonts.ready.then(() => requestAnimationFrame(after))
    else after()
    // Live: the gear toggles Edit plan.
    fs.addEventListener('click', (e) => {
      if (e.target.closest('[aria-label="Edit plan"]')) mount(el, { ...cfg, edit: !o.edit })
    })
    return fs
  }

  window.NT = { mount, ready: () => (document.fonts ? document.fonts.ready : Promise.resolve()) }
  addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg))
  })
})()

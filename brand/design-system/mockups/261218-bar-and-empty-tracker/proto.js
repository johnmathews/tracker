// The bar and an empty tracker: the week, Edit plan and Settings › Labs, drawn from one
// description each, at a window's real size.
//
// BE.mount(el, cfg) draws one window into `el` (a .device). cfg:
//   shape    'laptop' (1440 × 900, u = 1.125) | 'phone' (390 × 844, folded)
//   screen   'week' | 'settings' (Settings › Labs)
//   edit     Edit plan is on (the bar in place of the band)
//   icon     Q1, the Edit plan toggle and Settings: 'a' gear and sliders | 'b' settings-2 and gear |
//            'c' pencil-ruler and gear | 'd' square-pen and gear (today)
//   labels   Q2, the Labs switch on: every icon in the bar and the band has its name under it
//   tip      the name of the control whose Tooltip is open (the pointer resting on it)
//   tracker  the tracker on show: 'sm' (Strength & Mobility) | 'ms' (Morning stretches, new and
//            empty) | 'food' (Food, new and empty)
//   empty    Q3, an empty tracker: 'none' (today: the day names only) | 'a' (a Button) | 'b' (a
//            quiet row)
//   crop     [x, y, w, h]: draw only this part of the window
//   zoom     1: at real size (the frame scrolls sideways where the page is narrower); otherwise
//            scaled down to the element's width
//   cropFrom start the crop 12px before the control of this accessible name
//   labsOn   Settings › Labs: the new switch is on
//
// Today is Friday 18 December 2026, in Week 51. Nothing here is the app's code. Every icon is
// Lucide 1.61's own shape (node_modules/@lucide/vue/dist/esm/icons).
;(() => {
  const P = (d) => `<path d="${d}"/>`
  const C = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`
  const svg = (inner) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`
  const I = {
    gear: svg(P('M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915') + C(12, 12, 3)),
    settings2: svg(P('M14 17H5') + P('M19 7h-9') + C(17, 17, 3) + C(7, 7, 3)),
    sliders: svg(['M10 5H3', 'M12 19H3', 'M14 3v4', 'M16 17v4', 'M21 12h-9', 'M21 19h-5', 'M21 5h-7', 'M8 10v4', 'M8 12H3'].map(P).join('')),
    pencilRuler: svg(P('M13 7 8.7 2.7a2.41 2.41 0 0 0-3.4 0L2.7 5.3a2.41 2.41 0 0 0 0 3.4L7 13') + P('m8 6 2-2') + P('m18 16 2-2') + P('m17 11 4.3 4.3c.94.94.94 2.46 0 3.4l-2.6 2.6c-.94.94-2.46.94-3.4 0L11 17') + P('M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z') + P('m15 5 4 4')),
    squarePen: svg(P('M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7') + P('M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z')),
    plus: svg(P('M5 12h14') + P('M12 5v14')),
    minus: svg(P('M5 12h14')),
    trash: svg(P('M10 11v6') + P('M14 11v6') + P('M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6') + P('M3 6h18') + P('M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2')),
    cal: svg('<rect x="3" y="3" width="18" height="18" rx="2"/>' + ['M16 2v3', 'M3 9h18', 'M8 2v3', 'M17 13h-6', 'M13 17H7', 'M7 13h.01', 'M17 17h.01'].map(P).join('')),
    ask: svg(P('M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719')),
    print: svg(P('M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2') + P('M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6') + '<rect x="6" y="14" width="12" height="8" rx="1"/>'),
    full: svg(P('M8 3H5a2 2 0 0 0-2 2v3') + P('M21 8V5a2 2 0 0 0-2-2h-3') + P('M3 16v3a2 2 0 0 0 2 2h3') + P('M16 21h3a2 2 0 0 0 2-2v-3')),
    user: svg(P('M17.925 20.056a6 6 0 0 0-11.851.001') + C(12, 11, 4) + C(12, 12, 10)),
    left: svg(P('m15 18-6-6 6-6')),
    right: svg(P('m9 18 6-6-6-6')),
    trend: svg(P('M16 7h6v6') + P('m22 7-8.5 8.5-5-5L2 17')),
    chevDown: svg(P('m6 9 6 6 6-6')),
    chevUp: svg(P('m18 15-6-6-6 6')),
    grip: svg(C(9, 12, 1) + C(9, 5, 1) + C(9, 19, 1) + C(15, 12, 1) + C(15, 5, 1) + C(15, 19, 1)),
    arrowLeft: svg(P('m12 19-7-7 7-7') + P('M19 12H5')),
  }
  // Q1: the Edit plan toggle's icon, and Settings' icon beside it.
  const ICONS = {
    a: { toggle: 'gear', settings: 'sliders' },
    b: { toggle: 'settings2', settings: 'gear' },
    c: { toggle: 'pencilRuler', settings: 'gear' },
    d: { toggle: 'squarePen', settings: 'gear' },
  }
  const SIZE = { laptop: [1440, 900], phone: [390, 844] }
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

  // The trackers. Strength & Mobility: each row's sets a day and the sets counted Mon to Fri.
  const TRACKERS = {
    sm: {
      name: 'Strength & Mobility', kind: 'strength', add: 'Add exercise', target: 3, first: true, last: false,
      rows: [
        { name: 'Squats', chips: ['3 × 15', '16 kg'], sets: 3, n: [3, 3, 0, 3, 1] },
        { name: 'Plank', chips: ['3 × 45 s'], sets: 3, n: [3, 0, 3, 2, 0] },
        { name: 'Kettlebell halos', chips: ['8 each side', '12 kg'], sets: 2, n: [0, 2, 0, 2, 0] },
        { name: 'Hip openers', chips: ['2 × 60 s'], sets: 2, n: [2, 0, 2, 0, 0] },
        { name: 'Walking lunges', chips: ['3 × 20 steps'], sets: 3, n: [0, 3, 0, 0, 0] },
      ],
    },
    ms: { name: 'Morning stretches', kind: 'mobility', add: 'Add exercise', target: 3, first: false, last: true, rows: [] },
    food: { name: 'Food', kind: 'food', add: 'Add food', target: 3, first: true, last: true, rows: [] },
  }

  // The hand-drawn box (DayMark), and a counted day's solid fill under it with the count.
  const BOX = 'M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z'
  const tilt = (r, d) => ((r * 37 + d * 17 + 5) % 9) - 4
  function mark(row, ri, d) {
    const c = row.n[d] || 0
    const kind = c ? (c >= row.sets ? 'g' : 'p') : ''
    const ink = c ? `<path class="ink" d="${BOX}" transform="rotate(${tilt(ri, d)} 18 18) translate(-0.6 -0.4) scale(1.03)"/><text x="18" y="18.6">${c}</text>` : ''
    return `<span class="mk"${kind ? ` data-m="${kind}"` : ''}><svg viewBox="0 0 36 36" aria-hidden="true">${ink}<path class="bx" d="${BOX}"/></svg></span>`
  }

  /** One control of the bar or the band: an IconButton (icons only, its name in a Tooltip) or,
   *  with the Labs switch on, a tile with its name under the icon (BarAction). */
  function ctl(o, icon, name, opt = {}) {
    const aria = opt.aria || name
    const tone = opt.tone || 'ink'
    const pressed = opt.pressed != null ? ` aria-pressed="${opt.pressed}"` : ''
    const extra = opt.cls ? ` ${opt.cls}` : ''
    if (o.labels) {
      return `<span class="tile${extra}" data-tone="${tone}" role="button" tabindex="0" aria-label="${aria}"${pressed}>${icon}<span class="nm">${name}</span></span>`
    }
    const open = o.tip === name ? ' data-tip' : ''
    return `<span class="ib${extra}" data-tone="${tone}" role="button" tabindex="0" aria-label="${aria}"${pressed}${open}>${icon}<span class="tip" role="tooltip">${name}</span></span>`
  }

  /* ---- The week band: the toggle and + at its left end, the week, Work alone at the right. ---- */
  function band(o, t) {
    const ic = ICONS[o.icon]
    const edit = ctl(o, I[ic.toggle], 'Edit plan', { tone: 'sec', pressed: false })
    const add = t.add ? ctl(o, I.plus, t.add, { tone: 'sec', aria: `${t.add} to ${t.name}` }) : ''
    const work = t.kind !== 'food' ? ctl(o, I.trend, 'Work', { tone: 'sec', aria: `Work for ${t.name}` }) : ''
    return `<div class="band"><div class="ends l">${edit}${add}</div><div class="trow"><h1>${o.week}</h1></div><div class="ends r">${work}</div></div>`
  }

  /* ---- Edit plan's bar: the toggle, the week with its arrows, then the actions, Ask before
     Print…. Below 640px wide Print… and Full screen are left out (K160). ---- */
  function bar(o, t) {
    const ic = ICONS[o.icon]
    const tog = ctl(o, I[ic.toggle], 'Edit plan', { tone: 'sec', pressed: true, cls: 'tog' })
    const nav = `<nav class="wk" aria-label="Week"><span class="arr" aria-label="Previous week">${I.left}</span><b>${o.week}</b><span class="arr" aria-label="Next week">${I.right}</span></nav>`
    let acts = [
      [I.plus, 'Add tracker'],
      [I.trash, 'Delete tracker', `Delete tracker, ${t.name}`],
      [I[ic.settings], 'Settings'],
      [I.cal, 'Programmes'],
      [I.ask, 'Ask'],
      [I.print, 'Print…'],
      [I.full, 'Full screen'],
      [I.user, 'Profile'],
    ]
    if (o.shape === 'phone') acts = acts.filter(([, n]) => n !== 'Print…' && n !== 'Full screen')
    const html = acts.map(([i, n, aria]) => ctl(o, i, n, { aria, cls: 'act' })).join('')
    return `<header class="bar"><div class="btop">${tog}${nav}</div><div class="acts">${html}</div></header>`
  }

  /* ---- A tracker's screen: its title line, then the WeekGrid. ---- */
  function head(o, t) {
    const up = !t.first ? `<span class="cue up" role="button" aria-label="Back to the tracker before">${I.chevUp}</span>` : ''
    if (!o.edit) return `<div class="shead">${up}<h2 class="stitle">${t.name}</h2></div>`
    const step = t.target
      ? `<span class="step" role="group" aria-label="Exercises a day"><span class="sb">${I.minus}</span><span class="sv">${t.target} per day</span><span class="sb">${I.plus}</span></span>`
      : ''
    return `<div class="shead edit">${up}<h2 class="stitle"><span class="tf">${t.name}</span></h2>${step}</div>`
  }

  function empty(o, t) {
    if (t.rows.length || o.empty === 'none' || !t.add) return ''
    if (o.empty === 'a') return `<div class="empty" data-o="a"><span class="btn2" role="button" tabindex="0" aria-label="${t.add} to ${t.name}">${I.plus}${t.add}</span></div>`
    return `<div class="empty" data-o="b"><span class="qrow" role="button" tabindex="0" aria-label="${t.add} to ${t.name}">${I.plus}<span>${t.add}</span></span></div>`
  }

  function gridWide(o, t) {
    const heads = `<div class="corner"></div>` + DAY.map((d) => `<div class="hd"><span>${d}</span></div>`).join('')
    const rows = t.rows
      .map((row, ri) => {
        const grip = o.edit ? `<span class="grip">${I.grip}</span>` : ''
        const chips = row.chips.map((c) => `<span class="chip">${c}</span>`).join('')
        const cells = DAY.map((_, d) => `<div class="c">${mark(row, ri, d)}</div>`).join('')
        return `<div class="lrow"><div class="nmc">${grip}<span class="nm">${row.name}</span>${chips}</div>${cells}</div>`
      })
      .join('')
    return `<div class="grid wide"><div class="lhead">${heads}</div>${rows}${empty(o, t)}</div>`
  }

  function gridFolded(o, t) {
    const heads = DAY.map((d) => `<div class="hd">${d}</div>`).join('')
    const rows = t.rows
      .map((row, ri) => {
        const grip = o.edit ? `<span class="grip">${I.grip}</span>` : ''
        const chips = row.chips.map((c) => `<span class="chip">${c}</span>`).join('')
        const cells = DAY.map((_, d) => `<div class="c">${mark(row, ri, d)}</div>`).join('')
        return `<div class="frow"><div class="nl"><span class="nm">${row.name}</span>${chips}${grip}</div><div class="bl">${cells}</div></div>`
      })
      .join('')
    return `<div class="grid folded"><div class="hrow">${heads}</div>${rows}${empty(o, t)}</div>`
  }

  function screen(o, t) {
    const grid = o.shape === 'laptop' ? gridWide(o, t) : gridFolded(o, t)
    const down = !t.last ? `<span class="cue down" role="button" aria-label="To the next tracker">${I.chevDown}</span>` : ''
    return `<section class="sec" aria-label="${t.name}">${head(o, t)}${grid}${down}</section>`
  }

  /* ---- Settings › Labs (SettingsPage card): the arrow back, the title, the tabs, the section. ---- */
  function settings(o) {
    const tabs = ['Appearance', 'Daily goal', 'Your data', 'Connections', 'Labs']
      .map((n) => `<span class="tab" role="tab" aria-selected="${n === 'Labs'}">${n}</span>`)
      .join('')
    const on = !!o.labsOn
    return `<div class="set">
      <span class="ib back" data-tone="sec" role="button" aria-label="Back to the week">${I.arrowLeft}</span>
      <h1 class="set-h1">Settings</h1>
      <div class="tabs" role="tablist">${tabs}</div>
      <section class="set-sec" aria-labelledby="s-labs-${o.uid}">
        <h2 id="s-labs-${o.uid}">Labs</h2>
        <div class="set-body">
          <div class="field">
            <span class="flabel">Activity sections</span>
            <span class="seg"><span data-on>Tiles</span><span>Dividers</span><span>Bands</span></span>
            <p class="hint">How the activity page sets its sections apart. Try each one on an activity.</p>
          </div>
          <div class="field sw">
            <span class="switch" role="switch" aria-checked="${on}" tabindex="0"><span class="track"><span class="thumb"></span></span>Names under the icons</span>
            <p class="hint">Shows each icon’s name under it, in the bar and beside the week. Off, an icon shows its name when you point at it.</p>
          </div>
        </div>
      </section>
    </div>`
  }

  function draw(o) {
    if (o.screen === 'settings') return settings(o)
    const t = TRACKERS[o.tracker]
    return `${o.edit ? bar(o, t) : band(o, t)}${screen(o, t)}`
  }

  /** The band's title stays centred while it fits between the icons, else moves over from the
   *  wider end (K300), so it never runs under them. */
  function fitTitle(fs) {
    const bandEl = fs.querySelector('.band')
    if (!bandEl) return
    const s = scaleOf(fs)
    const w = (el) => (el ? el.getBoundingClientRect().width / s : 0)
    const l = fs.querySelector('.band .ends.l')
    const r = fs.querySelector('.band .ends.r')
    // The ends sit on the page's margin less 10px: 6px on a phone, 44px (48u − 10) on the laptop.
    const inset = fs.dataset.shape === 'phone' ? 6 : 44
    const row = fs.querySelector('.band .trow')
    row.style.gridTemplateColumns = `minmax(${w(l) + inset + 6}px, 1fr) auto minmax(${w(r) + inset + 6}px, 1fr)`
  }
  const scaleOf = (fs) => fs.getBoundingClientRect().width / fs.offsetWidth || 1

  let uid = 0
  function mount(el, cfg) {
    const o = {
      shape: 'laptop', screen: 'week', edit: false, icon: 'a', labels: false, tip: null, tracker: 'sm',
      empty: 'none', crop: null, zoom: null, week: 'Week 51', labsOn: false, uid: ++uid, ...cfg,
    }
    const [W, H] = SIZE[o.shape]
    const crop = o.crop || [0, 0, W, H]
    const fs = document.createElement('div')
    fs.className = 'fs'
    fs.dataset.shape = o.shape
    fs.dataset.screen = o.screen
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
      const s = o.zoom === 1 ? 1 : Math.min(1, el.clientWidth / crop[2])
      view.style.transform = `scale(${s})`
      // The frame's 1px edge on each side, and room for a sideways scrollbar at real size.
      el.style.height = `${(crop[3] + 2) * s + (o.zoom === 1 && el.clientWidth < crop[2] ? 14 : 0)}px`
    }
    fit()
    new ResizeObserver(fit).observe(el)
    // At real size in a frame narrower than the crop, start scrolled to the crop's middle, where
    // the change is.
    if (o.zoom === 1 && el.clientWidth < crop[2]) el.scrollLeft = (crop[2] - el.clientWidth) / 2
    const after = () => {
      fitTitle(fs)
      // A crop that starts at a named control (cropFrom), 12px before its left edge.
      if (o.cropFrom) {
        const c = fs.querySelector(`[aria-label="${o.cropFrom}"]`)
        const s = scaleOf(fs)
        if (c) fs.style.left = `${-((c.getBoundingClientRect().left - fs.getBoundingClientRect().left) / s - 12)}px`
      }
    }
    if (document.fonts?.ready) document.fonts.ready.then(after)
    else after()
  }

  window.BE = { mount }
  addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg))
  })
})()

// The week's icons, Edit plan and the add page, round 2: the screens, drawn from one description
// each. Built on the drawing code of 261217-week-header-icons, which John picked from today.
//
// EP.mount(el, cfg) draws one window into `el` (a .device) at its real size, scaled down to the
// element's width. cfg:
//   shape   'laptop' (1280 × 800) | 'phone' (390 × 844)
//   screen  'week' | 'work' (a tracker's Work page) | 'item' (an activity's page) | 'line' (the
//           tracker's title line in Edit plan alone, for the renaming close-ups)
//   place   Q1: 'a' edit and + at the left, Work at the right | 'b' Work at the left, + and edit
//           at the right
//   size    Q2: 'today' (26px icons in 44px; the bar 32px icons over 16px labels) | 'a' (30 in 48,
//           the bar's labels 14px) | 'b' (30 in 48, the bar icons only)
//   edit    Edit plan is on
//   line    Q3: the tracker's line in Edit plan: 'today' | 'a' (+ and trash) | 'b' (+ and More)
//   menu    Q3 B: the More menu open
//   rename  the title as its field: 'rest' | 'hover' | 'focus' | 'editing'
//   tip     the name of a control whose tooltip shows
//   modal   Q4: 'a' a centred dialog | 'b' a panel from the right | 'sheet' (a phone)
//   content what the modal holds: 'new' (New exercise) | 'item' (Squats)
//   back    Q6: 'today' | 'a' (an arrow icon) | 'b' ("View tracker") | 'c' (the place's name)
//   backTo  the place's name for 'c' ("Strength", "Week 51")
//   hover   the way back drawn under the pointer
//   rows    'few' (6) | 'many' (9)
//   fit     Q7 on a laptop: 'a' every row the tallest row's height (today) | 'b' each row its own
//   crop    draw only the window's top this many pixels high
//   week    the week's title, 'Week 51' unless given
//   count   label each row that fits whole in the window
//   live    a press on the icons works (try.html): + opens the modal, Esc and × close it, the edit
//           icon turns Edit plan on and off
//
// Today is Thursday 17 December 2026, in Week 51. The tracker is Strength. Nothing here is the
// app's code.
;(() => {
  const ic = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  // Lucide's shapes.
  const I = {
    edit: ic('<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>'),
    more: ic('<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>'),
    pen: ic('<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>'),
    up: ic('<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>'),
    plus: ic('<path d="M5 12h14"/><path d="M12 5v14"/>'),
    left: ic('<path d="m15 18-6-6 6-6"/>'),
    right: ic('<path d="m9 18 6-6-6-6"/>'),
    arrow: ic('<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>'),
    x: ic('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    trash: ic('<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
    gear: ic('<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'),
    cal: ic('<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h8M8 18h5"/>'),
    print: ic('<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>'),
    full: ic('<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>'),
    user: ic('<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>'),
    down: ic('<path d="m6 9 6 6 6-6"/>'),
    grip: ic('<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>'),
    list: ic('<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>'),
  }
  // The pointer's I-beam, drawn where the pointer rests on the title (not a Lucide icon).
  const IBEAM = `<svg class="ibeam" viewBox="0 0 12 24" aria-hidden="true"><path d="M2 2.5h3.2c.5 0 .8.4.8.8v17.4c0 .4-.3.8-.8.8H2M10 2.5H6.8c-.5 0-.8.4-.8.8M10 21.5H6.8c-.5 0-.8-.4-.8-.8M3.6 12h4.8"/></svg>`
  const BOX = `<svg class="bxsvg" viewBox="-4.8 -4.8 45.6 45.6" aria-hidden="true"><path d="M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z"/></svg>`
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const SIZE = { laptop: [1280, 800], phone: [390, 844] }

  // Strength, Week 51: each row's sets a day and the sets counted Mon to Thu.
  const ROWS = [
    { name: 'Upper body', group: 'Push-ups · Pull-ups', chips: [], sets: 2, n: [2, 1, 1, 1] },
    { name: 'Squats', chips: ['3 × 15', '16 kg'], sets: 3, n: [1, 3, 3, 0] },
    { name: 'Plank', chips: ['3 × 45 s'], sets: 3, n: [3, 2, 0, 3] },
    { name: 'Kettlebell halos', chips: ['8 each side', '12 kg'], sets: 2, n: [0, 0, 2, 0] },
    { name: 'Walking lunges', chips: ['3 × 20 steps'], sets: 3, n: [0, 2, 0, 3] },
    { name: 'Park run', chips: ['Run'], sets: 3, n: [0, 3, 0, 0] },
  ]
  const MORE = [
    { name: 'Back extensions', chips: ['3 × 2 min'], note: 'Slow on the way down.', sets: 3, n: [3, 0, 3, 2] },
    { name: 'Hangs', chips: ['2 × 30 s'], sets: 2, n: [2, 0, 0, 2] },
    { name: 'Forward fold', chips: ['2 min'], sets: 1, n: [0, 1, 0, 0] },
  ]
  const NEW = { name: 'Hip thrusts', chips: ['1 × 1'], sets: 1, n: [], fresh: true }
  const tilt = (r, d) => ((r * 37 + d * 17 + 5) % 15) - 7

  function box(row, ri, d) {
    const c = row.n[d] || 0
    const fill = c ? `<span class="fill" style="--t:${tilt(ri, d)}deg"></span><b>${c}</b>` : ''
    return `<span class="bx"${c ? ` data-m="${c >= row.sets ? 'g' : 'p'}"` : ''}>${fill}${BOX}</span>`
  }
  function nameLine(row) {
    if (row.group) return `<span class="nm">${row.name}<span class="chev">${I.down}</span></span><span class="sub">${row.group}</span>`
    const chips = row.chips.map((c) => `<span class="chip">${c}</span>`).join('')
    const note = row.note ? `<span class="note">${row.note}</span>` : ''
    return `<span class="nm">${row.name}</span>${chips}${note}`
  }

  /** An IconButton: a target of --ib with its icon at --ibi; named for a screen reader. */
  function ib(icon, label, opt = {}) {
    const tip = opt.tip ? `<span class="tip" role="tooltip">${opt.tipText || label}</span>` : ''
    const attrs = [opt.on ? 'data-on' : '', opt.open ? 'data-open' : '', opt.act ? `data-act="${opt.act}"` : ''].join(' ')
    return `<span class="ib ${opt.cls || ''}" ${attrs} role="button" aria-label="${label}">${icon}${tip}</span>`
  }

  /* ---- The band (the week) and Edit plan's bar. ---- */
  function band(o) {
    const edit = ib(I.edit, 'Edit plan', { act: 'edit', tip: o.tip === 'Edit plan' })
    const add = ib(I.plus, 'Add exercise to Strength', { act: 'add', tip: o.tip === 'Add', tipText: 'Add exercise' })
    const work = ib(I.up, 'Work for Strength', { tip: o.tip === 'Work', tipText: 'Work' })
    const [l, r] = o.place === 'b' ? [work, add + edit] : [edit + add, work]
    return `<div class="band"><div class="ends l">${l}</div><h1>${o.week}</h1><div class="ends r">${r}</div></div>`
  }

  const ACTS = [[I.plus, 'Add tracker'], [I.gear, 'Settings'], [I.cal, 'Programmes'], [I.print, 'Print…'], [I.full, 'Full screen'], [I.user, 'Profile']]
  function bar(o) {
    const tog = ib(I.edit, 'Edit plan', { on: true, act: 'edit' })
    const wk = `<div class="wk"><span class="arr">${I.left}</span><b>${o.week}</b><span class="arr">${I.right}</span></div>`
    const [l, r] = o.place === 'b' ? ['', tog] : [tog, '']
    if (o.shape === 'laptop') {
      const acts = o.size === 'b'
        ? ACTS.map(([i, n]) => ib(i, n, { cls: 'act-ib', tip: o.tip === n })).join('')
        : ACTS.map(([i, n]) => `<span class="act">${i}<span>${n}</span></span>`).join('')
      return `<div class="bar">${l}${wk}<div class="acts">${acts}</div>${r}</div>`
    }
    const acts = [ACTS[0], ACTS[1], ACTS[2], ACTS[5]].map(([i, n]) => `<span class="act">${i}<span>${n}</span></span>`).join('')
    return `<div class="bar"><div class="top"><div class="ends l">${l}</div>${wk}<div class="ends r">${r}</div></div><div class="acts">${acts}</div></div>`
  }

  /* ---- A tracker's title line. ---- */
  function titleField(o) {
    const st = o.rename || 'rest'
    const words = st === 'editing' ? 'Strength and core' : 'Strength'
    const caret = st === 'editing' ? '<i class="caret"></i>' : ''
    const beam = st === 'hover' ? IBEAM : ''
    return `<span class="tf" data-state="${st}" role="textbox" aria-label="Tracker name, Strength">${words}${caret}${beam}</span>`
  }
  function sectionHead(o) {
    if (!o.edit) return `<div class="shead"><h2 class="stitle">Strength</h2></div>`
    if (o.line === 'today') {
      const btns = `<span class="btn">${I.plus}Add exercise</span><span class="btn">${I.trash}Delete tracker</span>`
      return `<div class="shead today"><h2 class="stitle">Strength</h2><span class="pen">${I.pen}</span><span class="btns">${btns}</span></div>`
    }
    const add = ib(I.plus, 'Add exercise to Strength', { act: 'add', tip: o.tip === 'Add exercise' })
    const last = o.line === 'b'
      ? ib(I.more, 'More for Strength', { open: o.menu, tip: o.tip === 'More' })
      : ib(I.trash, 'Delete tracker Strength', { tip: o.tip === 'Delete tracker' })
    const menu = o.line === 'b' && o.menu
      ? `<div class="menu" role="menu"><span class="mi" role="menuitem">${I.trash}Delete tracker</span></div>`
      : ''
    return `<div class="shead"><h2 class="stitle">${titleField(o)}</h2><div class="tools">${add}${last}${menu}</div></div>`
  }

  /* ---- The WeekGrid. ---- */
  function folded(o, rows) {
    const heads = DAY.map((d) => `<div class="hd">${d}</div>`).join('')
    const body = rows
      .map((row, ri) => {
        const cells = DAY.map((_, d) => `<div class="c">${box(row, ri, d)}</div>`).join('')
        const grip = o.edit ? `<span class="grip">${I.grip}</span>` : ''
        return `<div class="row"${row.fresh ? ' data-fresh' : ''}><div class="nl">${nameLine(row)}${grip}</div><div class="bl">${cells}</div></div>`
      })
      .join('')
    return `<div class="hrow">${heads}</div>${body}`
  }
  function wide(o, rows) {
    const heads = `<div class="corner"></div>` + DAY.map((d) => `<div class="hd">${d}</div>`).join('')
    const body = rows
      .map((row, ri) => {
        const grip = o.edit ? `<span class="grip">${I.grip}</span>` : ''
        const hl = row.fresh || (o.open && row.name === o.open) ? ' data-fresh' : ''
        return `<div class="lrow"${hl}><div class="nmc">${grip}<div class="nmw">${nameLine(row)}</div></div>${DAY.map((_, d) => `<div class="c">${box(row, ri, d)}</div>`).join('')}</div>`
      })
      .join('')
    return `<div class="lhead">${heads}</div>${body}`
  }

  /* ---- An activity's page: the new page (New exercise) or Squats'. ---- */
  const seg = (items, on) => `<span class="seg">${items.map((t, i) => `<span${i === on ? ' data-on' : ''}>${t}</span>`).join('')}</span>`
  function itemBody(_o, kind) {
    const isNew = kind === 'new'
    const title = isNew
      ? `<span class="tf" data-state="editing">Hip thrusts<i class="caret"></i></span>`
      : `<span class="tf">Squats</span>`
    const lede = isNew ? `<p class="ip-lede">Name it to add it to this week’s plan. The rest saves as you go.</p>` : ''
    const v = isNew ? ['1', '1', '3'] : ['3', '15', '3']
    const weight = isNew ? seg(['Bodyweight', 'In kg'], 0) : `${seg(['Bodyweight', 'In kg'], 1)}<span class="val">16 kg</span>`
    const tail = isNew ? '' : `<hr><div class="ip-foot"><span class="btn">${I.trash}Delete exercise</span></div>`
    return `<p class="eyebrow">${isNew ? 'New exercise' : 'Exercise'}</p>
      <h1 class="ip-title">${title}</h1>${lede}
      <div class="fld"><b>Group</b><span class="ph">Add to a group</span><small>Activities with the same group fold together under its name in the week.</small></div>
      <hr>
      <section class="ip-sec"><h2>This week’s plan</h2><div class="ip-body">
        <div class="trio"><div><b>Sets</b><span>${v[0]}</span></div><div><b>Reps</b><span>${v[1]}</span></div><div><b>Times a week</b><span>${v[2]}</span></div></div>
        <div class="duo"><div><b>Measure</b>${seg(['Reps', 'Time', 'Steps', 'Run'], 0)}</div><div><b>Sides</b>${seg(['Per set', 'Each side'], 0)}</div></div>
        <div><b>Weight</b>${weight}</div>
      </div></section>
      <hr>
      <section class="ip-sec"><h2>Notes</h2><div class="ip-body"><span class="ph">Add notes</span></div></section>${tail}`
  }
  const arrange = () => `<span class="arrange">${I.list}Arrange sections</span>`

  function overlay(o) {
    if (!o.modal) return ''
    const kind = o.content || 'new'
    const close = ib(I.x, 'Close', { cls: 'close', act: 'close' })
    const head = `<div class="m-head">${arrange()}${close}</div>`
    const body = `<div class="ip stack">${itemBody(o, kind)}</div>`
    if (o.modal === 'a') return `<div class="scrim"></div><div class="dlg" role="dialog" aria-modal="true">${head}${body}<span class="sbar"></span></div>`
    if (o.modal === 'b') return `<div class="side" role="dialog" aria-modal="true">${head}${body}</div>`
    return `<div class="sheet" role="dialog" aria-modal="true">${head}${body}</div>`
  }

  /* ---- The way back, on every page that has "Back to the week" today. ---- */
  function back(o) {
    const hov = o.hover ? ' data-hover' : ''
    if (o.back === 'a') return ib(I.arrow, 'Back to the week', { cls: 'back-ib', tip: o.hover, tipText: 'Back to the week' })
    if (o.back === 'b') return `<a class="back-link"${hov}>${I.arrow}<span>View tracker</span></a>`
    if (o.back === 'c') return `<a class="back-link"${hov}>${I.arrow}<span>${o.backTo || 'Strength'}</span></a>`
    return `<a class="back-today">${I.left}<span>Back to the week</span></a>`
  }

  const WEEKS = [['26 Oct', 5300], ['2 Nov', 5300], ['9 Nov', 5300], ['16 Nov', 5300], ['23 Nov', 5300], ['30 Nov', 4850], ['7 Dec', 3700], ['14 Dec', 1872]]
  function chart(_o) {
    const max = 6000
    const plan = 2544
    const grid = [6000, 4000, 2000, 0].map((v) => `<div class="gl" style="--y:${v / max}"><span>${v.toLocaleString('en-GB')}</span></div>`).join('')
    const cols = WEEKS.map(([w, d], i) => {
      const now = i === WEEKS.length - 1
      return `<div class="col"${now ? ' data-now' : ''}><div class="bars"><span class="done" style="--h:${d / max}"></span><span class="plan" style="--h:${plan / max}"></span></div><span class="wl">${w}</span></div>`
    }).join('')
    return `<div class="chart"><span class="unit">kg</span><div class="plot">${grid}<div class="cols">${cols}</div></div></div>`
  }
  function workPage(o) {
    return `<div class="pg" data-back="${o.back}">${back(o)}<div class="colm">
      <p class="eyebrow">Work</p><h1 class="pg-title">Strength</h1><p class="lede">The last eight weeks.</p>
      <h2 class="pg-h2">The whole tracker, in kg</h2>
      <p class="lede">This week: <b>1,872 kg</b> of 2,544 kg planned.</p>
      <div class="legend"><span><i class="lp"></i>Planned</span><span><i class="ld"></i>Done</span></div>
      ${chart(o)}
      <p class="foot">Push-ups, Pull-ups, Plank, Walking lunges and deep squats have no weight, so they are not in the total. Park run counts days of recovery, not work, so it is not in the total.</p>
      <hr><h2 class="pg-h2">By activity</h2></div></div>`
  }
  function itemPage(o) {
    return `<div class="pg" data-back="${o.back}">${back(o)}<div class="colm"><div class="pg-tools">${arrange()}</div><div class="ip wide">${itemBody(o, 'item')}</div></div></div>`
  }

  function draw(o) {
    if (o.screen === 'work') return workPage(o)
    if (o.screen === 'item') return itemPage(o)
    if (o.screen === 'line') return `<div class="sec">${sectionHead(o)}</div>`
    let rows = o.rows === 'many' ? [...ROWS, ...MORE] : ROWS
    if (o.fresh) rows = [...rows, NEW]
    const top = o.edit ? bar(o) : band(o)
    const grid = o.shape === 'laptop' ? wide(o, rows) : folded(o, rows)
    const sc = o.scroll ? ` data-scroll style="--scroll:${o.scroll}"` : ''
    return `${top}<div class="sec"${sc}>${sectionHead(o)}<div class="grid">${grid}</div></div>${overlay(o)}`
  }

  /** Every row the tallest row's height (today, Q7 A), measured as drawn. */
  function evenRows(fs) {
    const rows = [...fs.querySelectorAll('.lrow')]
    if (!rows.length || fs.dataset.fit === 'b') return
    const tallest = Math.max(...rows.map((r) => r.getBoundingClientRect().height / scaleOf(fs)))
    for (const r of rows) r.style.height = `${Math.ceil(tallest)}px`
    fs.dataset.rowH = Math.ceil(tallest)
  }
  const scaleOf = (fs) => fs.getBoundingClientRect().width / fs.offsetWidth || 1

  /** Labels each row that fits whole in the window, and counts them (Q7). */
  function countRows(fs, h) {
    const top = fs.getBoundingClientRect().top
    const s = scaleOf(fs)
    const rows = [...fs.querySelectorAll('.lrow, .row')]
    let n = 0
    for (const r of rows) {
      const b = (r.getBoundingClientRect().bottom - top) / s
      if (b <= h + 0.5) n++
    }
    rows.forEach((r, i) => {
      const tag = document.createElement('span')
      tag.className = 'count'
      tag.textContent = i < n ? `${i + 1}` : ''
      if (i < n) r.append(tag)
    })
    const sum = document.createElement('div')
    sum.className = 'countsum'
    sum.textContent = `${n} of ${rows.length} rows fit whole`
    fs.append(sum)
    return n
  }

  /** The band's title, a size smaller where it is wider than the room between the icons (K300). */
  function fitTitle(fs) {
    const h1 = fs.querySelector('.band h1')
    if (!h1) return
    h1.style.removeProperty('font-size')
    const s = scaleOf(fs)
    const row = fs.querySelector('.band').getBoundingClientRect().width / s
    const pad = 2 * (fs.dataset.shape === 'phone' ? 6 : 38)
    const ends = [...fs.querySelectorAll('.band .ends')].reduce((sum, e) => sum + e.getBoundingClientRect().width / s, 0)
    const room = row - pad - ends - 16
    const width = h1.getBoundingClientRect().width / s
    if (width > room) {
      h1.style.fontSize = `${(parseFloat(getComputedStyle(h1).fontSize) * room) / width}px`
      fs.dataset.shrunk = Math.round(parseFloat(h1.style.fontSize))
    }
  }

  function mount(el, cfg) {
    const o = {
      shape: 'phone', screen: 'week', place: 'a', size: 'a', edit: false, line: 'a', menu: false, rename: 'rest',
      tip: null, modal: null, content: 'new', back: 'a', backTo: null, hover: false, rows: 'few', fit: 'a',
      crop: null, scroll: 0, week: 'Week 51', count: false, live: false, fresh: false, open: null, ...cfg,
    }
    if (o.shape === 'phone' && o.size !== 'today') o.size = 'phone'
    const [w0, h0] = SIZE[o.shape]
    const w = o.screen === 'line' ? (o.w || 640) : w0
    const h = o.crop || (o.screen === 'line' ? 96 : h0)
    const fs = document.createElement('div')
    fs.className = 'fs'
    Object.assign(fs.dataset, { shape: o.shape, size: o.size, screen: o.screen, fit: o.fit })
    if (o.edit) fs.dataset.edit = ''
    fs.style.width = `${w}px`
    fs.style.height = `${h}px`
    fs.innerHTML = draw(o)
    el.replaceChildren(fs)
    const fit = () => {
      const s = Math.min(1, el.clientWidth / w)
      fs.style.transform = `scale(${s})`
      el.style.height = `${h * s}px`
    }
    fit()
    new ResizeObserver(fit).observe(el)
    const after = () => {
      evenRows(fs)
      fitTitle(fs)
      if (o.count) countRows(fs, h)
    }
    if (document.fonts?.ready) document.fonts.ready.then(after)
    else after()
    if (o.live) {
      fs.addEventListener('click', (ev) => {
        const act = ev.target.closest('[data-act]')?.dataset.act
        if (act === 'add') mount(el, { ...cfg, modal: o.shape === 'phone' ? 'sheet' : cfg.modalKind || 'b', fresh: o.shape === 'laptop', scroll: o.shape === 'laptop' && !o.edit ? 70 : 0 })
        else if (act === 'close') mount(el, { ...cfg, modal: null, fresh: false, scroll: 0 })
        else if (act === 'edit') mount(el, { ...cfg, edit: !o.edit, modal: null, fresh: false })
      })
      el.__cfg = { ...cfg, modal: o.modal }
    }
  }

  addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape') return
    for (const el of document.querySelectorAll('.device')) {
      if (el.__cfg?.modal) mount(el, { ...el.__cfg, modal: null, fresh: false, scroll: 0 })
    }
  })

  window.EP = { mount }
  addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg))
  })
})()

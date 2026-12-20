// The tracker's name as the title, today's column, and Edit plan's icons (round 2): the week
// band, Edit plan and Settings › Labs, drawn from one description each, at a window's real size.
//
// NT.mount(el, cfg) draws one window into `el` (a .device). cfg:
//   shape     'laptop' | 'phone' (390 × 844, folded)
//   size      [w, h] for a laptop: [1440, 900] (u 1.125) or [1288, 645] (u 0.806)
//   screen    'week' | 'settings' (Settings › Labs)
//   edit      Edit plan is on. The gear in the band toggles it in any live window.
//   legacy    today's app: "Week 51" as the band's title, the tracker's title line, Edit plan's bar
//   today     today's border colour (Settings › Labs): 'orange' (the default) | 'palered' | 'ink' |
//             'violet' | 'sand' | 'none' (Q1 B only)
//   cap       Fill today's name: the day's name cell filled in the border's colour, out to the border
//   labs      Settings › Labs (Q1): 'a' the border and the fill under the switch, shown while it is on |
//             'b' three settings of their own
//   state     'base' (Fri met, Sun a rest day) | 'met' (Sat, today, met too) | 'rest' (Sat, today,
//             a rest day)
//   rest      the rest day colour: 'green' (the default) | 'blue'
//   rows      draw only a tracker's first n rows (the colour crops)
//   tracker   'sm' (Strength & Mobility) | 'long' (a 52-character name) | 'ed' (Eating & Drinking)
//   screen    also 'swatches': the today colours as a row of swatches, cap off and on
//   week      0 this week (Week 51) | -1 the week before (Week 50), with View current week
//   labels    Names under the icons (Labs) is on
//   centred   draw the name centred over the band, as the week is today (to show the overlap)
//   strip     phone: the strip of days moved back a day (Sun 13 to Sat 19)
//   tip       the name of the control whose Tooltip is open
//   crop      [x, y, w, h]: draw only this part of the window
//   zoom      1: at real size; otherwise scaled down to the element's width
//   labsOn    Settings › Labs: the new switch is on
//
// Today is Saturday 19 December 2026, in Week 51. Nothing here is the app's code. Every icon is
// Lucide 1.61's own shape (node_modules/@lucide/vue/dist/esm/icons).
;(() => {
  const P = (d) => `<path d="${d}"/>`
  const C = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`
  const svg = (inner) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`
  const I = {
    gear: svg(P('M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915') + C(12, 12, 3)),
    sliders: svg(['M10 5H3', 'M12 19H3', 'M14 3v4', 'M16 17v4', 'M21 12h-9', 'M21 19h-5', 'M21 5h-7', 'M8 10v4', 'M8 12H3'].map(P).join('')),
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
    grip: svg(C(9, 12, 1) + C(9, 5, 1) + C(9, 19, 1) + C(15, 12, 1) + C(15, 5, 1) + C(15, 19, 1)),
    x: svg(P('M18 6 6 18') + P('m6 6 12 12')),
    arrowLeft: svg(P('m12 19-7-7 7-7') + P('M19 12H5')),
  }
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const TODAY = 5 // Saturday

  // The trackers. Each row: its chips, its sets and the sets counted Mon to Sun this week.
  // A run counts days of recovery (rec), shown as the number on a pen box.
  const SM_ROWS = [
    { name: 'Forward fold', chips: ['2 × 3 min'], sets: 2, n: [2, 2, 2, 0, 2, 1, 0] },
    { name: 'Back extensions', chips: ['3 × 2 min'], sets: 3, n: [3, 0, 3, 1, 3, 0, 0] },
    { name: 'Push Ups', chips: ['2 × 15'], sets: 2, n: [2, 2, 0, 2, 2, 2, 0] },
    { name: 'Hangs', chips: ['2 × 45 s'], sets: 2, n: [1, 0, 2, 0, 2, 0, 0] },
    { name: 'Run', chips: [], sets: 1, rec: [null, 1, null, null, 0, null, null] },
    { name: 'Deep Squats', chips: ['2 × 2 min'], sets: 2, n: [2, 0, 2, 1, 0, 0, 0] },
    { name: 'sideways pushups', chips: ['1 × 1'], sets: 1, n: [1, 1, 0, 1, 1, 1, 0] },
    { name: 'Crab Diagonals', chips: ['3 × 12'], sets: 3, n: [0, 3, 0, 3, 0, 0, 0] },
  ]
  const TRACKERS = {
    sm: { name: 'Strength & Mobility', kind: 'strength', add: 'Add exercise', target: 3, rows: SM_ROWS },
    long: { name: 'Morning mobility and the long hip routine before work', kind: 'mobility', add: 'Add exercise', target: 3, rows: SM_ROWS },
    ed: {
      name: 'Eating & Drinking', kind: 'food', add: 'Add food', target: 0,
      rows: [
        { name: 'Water', chips: [], food: true, n: [1, 1, 1, 1, 1, 1, 0] },
        { name: 'Vegetables', chips: [], food: true, n: [1, 0, 1, 1, 0, 1, 0] },
        { name: 'Fruit', chips: [], food: true, n: [0, 1, 1, 0, 1, 0, 0] },
      ],
    },
  }
  // Which days are met and which rest, by state (this week; Week 50 has its own).
  const STATES = {
    base: { met: [0, 2, 4], rest: [6] },
    met: { met: [0, 2, 4, 5], rest: [6] },
    rest: { met: [0, 2, 4], rest: [5] },
  }

  // The hand-drawn box (DayMark), and a counted day's solid fill under it.
  const BOX = 'M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z'
  const tilt = (r, d) => ((r * 37 + d * 17 + 5) % 9) - 4
  function mark(row, ri, d, wk) {
    let kind = ''
    let num = ''
    if (d == null) return `<span class="mk"><svg viewBox="0 0 36 36" aria-hidden="true"><path class="bx" d="${BOX}"/></svg></span>`
    // Week 50: the same plan, marked a little differently.
    const at = wk ? (d + ri + 2) % 7 : d
    if (wk && at === 6) return mark(row, ri, null)
    if (row.rec) {
      const r = row.rec[at]
      if (r != null) { kind = 'g'; num = String(r) }
    } else {
      const c = row.n[at] || 0
      if (c) {
        kind = row.food ? 'g' : c >= row.sets ? 'g' : 'p'
        num = row.food ? '' : String(c)
      }
    }
    const ink = kind ? `<path class="ink" d="${BOX}" transform="rotate(${tilt(ri, d)} 18 18) translate(-0.6 -0.4) scale(1.04)"/>` : ''
    const n = num ? `<span class="ct">${num}</span>` : ''
    return `<span class="mk"${kind ? ` data-m="${kind}"` : ''}><svg viewBox="0 0 36 36" aria-hidden="true">${ink}<path class="bx" d="${BOX}"/></svg>${n}</span>`
  }

  /** One control: an IconButton (its name in a Tooltip) or, with Names under the icons on, a tile
   *  with its name under the icon. */
  function ctl(o, icon, name, opt = {}) {
    const aria = opt.aria || name
    const tone = opt.tone || 'ink'
    const pressed = opt.pressed != null ? ` aria-pressed="${opt.pressed}"` : ''
    const extra = opt.cls ? ` ${opt.cls}` : ''
    const data = opt.data ? ` ${opt.data}` : ''
    if (o.labels) {
      return `<span class="tile${extra}" data-tone="${tone}" role="button" tabindex="0" aria-label="${aria}"${pressed}${data}>${icon}<span class="nm">${name}</span></span>`
    }
    const open = o.tip === name ? ' data-tip' : ''
    return `<span class="ib${extra}" data-tone="${tone}" role="button" tabindex="0" aria-label="${aria}"${pressed}${open}${data}>${icon}<span class="tip" role="tooltip">${name}</span></span>`
  }

  const weekName = (o) => (o.week ? 'Week 50' : 'Week 51')
  const weekDates = (o) => (o.week ? [7, 8, 9, 10, 11, 12, 13] : [14, 15, 16, 17, 18, 19, 20])

  /* ---- Edit plan's right-hand groups (decided, round 2): [Add tracker, Delete tracker]
     [Programmes, Ask] [Settings, Print…, Full screen, Profile]. Work is the week's only, at the
     far right; Edit plan hides it. Below 640px wide Print… and Full screen are left out (K160). ---- */
  function groups(o, t) {
    const phone = o.shape === 'phone'
    const A = (i, n, aria) => ({ i, n, aria })
    const g = [
      [A(I.plus, 'Add tracker'), A(I.trash, 'Delete tracker', `Delete tracker, ${t.name}`)],
      [A(I.cal, 'Programmes'), A(I.ask, 'Ask')],
      [A(I.sliders, 'Settings'), A(I.print, 'Print…'), A(I.full, 'Full screen'), A(I.user, 'Profile')],
    ]
    return g.map((x) => x.filter((a) => !(phone && (a.n === 'Print…' || a.n === 'Full screen'))))
  }
  function groupsHtml(o, t, g) {
    return g.map((grp) => `<span class="grp">${grp.map((a) => ctl(o, a.i, a.n, { aria: a.aria, cls: 'act' })).join('')}</span>`).join('')
  }

  /* ---- The band, under the experiment: the gear and + at its start, the name after them, then
     View current week on another week; at the right end Work on the week, or Edit plan's groups.
     The groups are laid out on the week too, unseen, so the name's room never changes. ---- */
  function nband(o, t) {
    const phone = o.shape === 'phone'
    const edit = ctl(o, I.gear, 'Edit plan', { tone: 'sec', pressed: !!o.edit, cls: 'tog' })
    const add = ctl(o, I.plus, t.add, { tone: 'sec', aria: `${t.add} to ${t.name}` })
    const work = t.kind !== 'food' ? ctl(o, I.trend, 'Work', { tone: 'sec', aria: `Work for ${t.name}` }) : ''
    const name = o.edit
      ? `<span class="tf" role="textbox" aria-label="Tracker name, ${t.name}" tabindex="0">${t.name}</span>`
      : t.name
    const vcw = o.week ? `<span class="vcw" role="button" tabindex="0" data-go="0">View current week</span>` : ''
    const ttl = `<div class="ttl"><h1 class="ttl-h"><span class="nmt" title="${t.name}">${name}</span><span class="sr">, ${weekName(o)}</span></h1>${vcw}</div>`
    const g = groups(o, t)
    const keep = o.edit ? '' : ' data-keep'
    let right
    if (phone) {
      // Folded: the groups take a line of their own in Edit plan; Work's room stays on the band's line.
      right = `<div class="rgt">${work ? `<span class="eo"${o.edit ? ' data-keep' : ''}>${work}</span>` : ''}</div>`
    } else {
      right = `<div class="rgt"><span class="grps"${keep}>${groupsHtml(o, t, g)}</span>${!o.edit && work ? `<span class="grp w over">${work}</span>` : ''}</div>`
    }
    const acts = phone && o.edit ? `<div class="acts2">${groupsHtml(o, t, g)}</div>` : ''
    return `<header class="nb${o.centred ? ' centred' : ''}"><div class="bline"><div class="lft">${edit}${add}</div>${ttl}${right}</div>${acts}</header>`
  }

  /* ---- Today's band and bar, for comparison (legacy). ---- */
  function oldBand(o, t) {
    const edit = ctl(o, I.gear, 'Edit plan', { tone: 'sec', pressed: false })
    const add = ctl(o, I.plus, t.add, { tone: 'sec', aria: `${t.add} to ${t.name}` })
    const work = t.kind !== 'food' ? ctl(o, I.trend, 'Work', { tone: 'sec', aria: `Work for ${t.name}` }) : ''
    return `<div class="band"><div class="ends l">${edit}${add}</div><div class="trow"><h1>${weekName(o)}</h1></div><div class="ends r">${work}</div></div>`
  }
  function oldBar(o, t) {
    const tog = ctl(o, I.gear, 'Edit plan', { tone: 'sec', pressed: true, cls: 'tog' })
    const nav = `<nav class="wk" aria-label="Week"><span class="arr" aria-label="Previous week">${I.left}</span><b>${weekName(o)}</b><span class="arr" aria-label="Next week">${I.right}</span></nav>`
    let acts = [
      [I.plus, 'Add tracker'], [I.trash, 'Delete tracker', `Delete tracker, ${t.name}`], [I.sliders, 'Settings'],
      [I.cal, 'Programmes'], [I.ask, 'Ask'], [I.print, 'Print…'], [I.full, 'Full screen'], [I.user, 'Profile'],
    ]
    if (o.shape === 'phone') acts = acts.filter(([, n]) => n !== 'Print…' && n !== 'Full screen')
    const html = acts.map(([i, n, aria]) => ctl(o, i, n, { aria, cls: 'act' })).join('')
    return `<header class="bar"><div class="btop">${tog}${nav}</div><div class="acts">${html}</div></header>`
  }

  /* ---- The daily target, a Stepper (K309). ---- */
  const stepper = (t) =>
    t.target
      ? `<span class="step" role="group" aria-label="Exercises a day"><span class="sb">${I.minus}</span><span class="sv">${t.target} per day</span><span class="sb">${I.plus}</span></span>`
      : ''

  /* ---- The tracker's title line: today's (legacy), or under the experiment only where it still
     holds something (a phone's Edit plan: the daily target). ---- */
  function head(o, t) {
    if (o.legacy) {
      if (!o.edit) return `<div class="shead"><h2 class="stitle">${t.name}</h2></div>`
      return `<div class="shead edit"><h2 class="stitle"><span class="tf">${t.name}</span></h2>${stepper(t)}</div>`
    }
    // The h2 stays for a screen reader; on screen the band says the name.
    const sr = `<h2 class="sr">${t.name}</h2>`
    if (o.shape === 'phone' && o.edit && t.target) return `${sr}<div class="shead pstep">${stepper(t)}</div>`
    return sr
  }

  function dayInfo(o) {
    const st = STATES[o.state] || STATES.base
    const wk = o.week
    const shift = o.shape === 'phone' && o.strip ? 1 : 0
    const dates = weekDates(o)
    // Each column: its day index in this week (null for a day of the week before, on the strip).
    const cols = []
    for (let k = 0; k < 7; k++) {
      const d = k - shift
      if (d < 0) cols.push({ name: 'Sun', date: 13, d: null, prev: true })
      else cols.push({ name: DAY[d], date: dates[d], d })
    }
    return cols.map((c) => ({
      ...c,
      today: !wk && c.d === TODAY,
      met: !wk && c.d != null && st.met.includes(c.d) && !st.rest.includes(c.d) && o.tracker !== 'ed',
      rest: !wk && c.d != null && st.rest.includes(c.d),
    }))
  }

  function dayHead(o, c, _wide) {
    const cls = c.rest ? 'rest' : c.met ? 'met' : ''
    const restw = c.rest ? `<span class="rw">rest</span>` : ''
    const attrs = `${c.today && !o.legacy && o.today !== 'none' ? ' data-today' : ''}${c.rest ? ' data-rest' : ''}`
    return `<div class="hd"${attrs} data-col="${c.k}"><span class="db" role="button" tabindex="-1"><span class="dn ${cls}">${c.name}</span>${restw}</span></div>`
  }

  // Edit plan, laptop: the daily target in the grid's empty corner, over the name column.
  const cornerWeek = (o, t) => (!o.legacy && o.edit && o.shape === 'laptop' ? stepper(t) : '')

  function gridWide(o, t) {
    const cols = dayInfo(o).map((c, k) => ({ ...c, k }))
    const heads = `<div class="corner">${cornerWeek(o, t)}</div>` + cols.map((c) => dayHead(o, c, true)).join('')
    const rows = t.rows
      .map((row, ri) => {
        const grip = o.edit ? `<span class="grip">${I.grip}</span>` : ''
        const chips = row.chips.map((c) => `<span class="chip">${c}</span>`).join('')
        const cells = cols.map((c) => `<div class="c" data-col="${c.k}"${c.today && !o.legacy && o.today !== 'none' ? ' data-today' : ''}${c.rest ? ' data-rest' : ''}>${mark(row, ri, c.d, o.week)}</div>`).join('')
        return `<div class="lrow"><div class="nmc">${grip}<span class="nm">${row.name}</span>${chips}</div>${cells}</div>`
      })
      .join('')
    const paint = cols.filter((c) => c.rest).map((c) => `<span class="rcol" data-col="${c.k}"></span>`).join('') +
      cols.filter((c) => c.today && !o.legacy && o.today !== 'none').map((c) => `<span class="tcol" data-col="${c.k}"></span>${o.cap ? `<span class="tcap" data-col="${c.k}"></span>` : ''}`).join('')
    return `<div class="grid wide">${paint}<div class="lhead">${heads}</div>${rows}</div>`
  }

  function gridFolded(o, t) {
    const cols = dayInfo(o).map((c, k) => ({ ...c, k }))
    const heads = cols.map((c) => dayHead(o, c, false)).join('')
    const rows = t.rows
      .map((row, ri) => {
        const grip = o.edit ? `<span class="grip">${I.grip}</span>` : ''
        const chips = row.chips.map((c) => `<span class="chip">${c}</span>`).join('')
        const cells = cols.map((c) => `<div class="c"${c.today && !o.legacy && o.today !== 'none' ? ' data-today' : ''}${c.rest ? ' data-rest' : ''}>${mark(row, ri, c.d, o.week)}</div>`).join('')
        return `<div class="frow"><div class="nl"><span class="nm">${row.name}</span>${chips}${grip}</div><div class="bl">${cells}</div></div>`
      })
      .join('')
    return `<div class="grid folded"><div class="hrow">${heads}</div>${rows}</div>`
  }

  function screen(o, t) {
    const grid = o.shape === 'laptop' ? gridWide(o, t) : gridFolded(o, t)
    return `<section class="sec" aria-label="${t.name}">${head(o, t)}${grid}<span class="cue down" role="button" aria-label="To the next tracker">${I.chevDown}</span></section>`
  }

  /* ---- The today colours (Q2): name, token suffix. ---- */
  const COLOURS = [['orange', 'Orange'], ['palered', 'Pale red'], ['ink', 'Ink'], ['violet', 'Violet'], ['sand', 'Sand']]

  /** A swatch (RadioCard, A swatch in columns): a little day's name, "Sat", in today's border, and
   *  with the fill on, filled. */
  const swatch = (c, cap) => `<span class="sw-pic" data-c="${c}"${cap ? ' data-cap' : ''} aria-hidden="true"><span>Sat</span></span>`

  /* ---- Settings › Labs (SettingsPage card): a dialog on a laptop (K339), a page folded. Q1: A, the
     border and the fill sit under the switch and show while it is on; B, three settings of their
     own. ---- */
  function settings(o) {
    const on = !!o.labsOn
    const tabsList = ['Appearance', 'Daily goal', 'Your data', 'Connections', 'Labs']
    const sw = (label, hint, checked, cls = '', key = '') => `<div class="field sw${cls}">
            <span class="switch"${key ? ` data-k="${key}"` : ''} role="switch" aria-checked="${checked}" tabindex="0"><span class="track"><span class="thumb"></span></span>${label}</span>
            <p class="hint">${hint}</p>
          </div>`
    const radios = (none) => {
      const opts = (none ? [['none', 'None']] : []).concat(COLOURS)
      return `<div class="field rc${o.labs === 'a' ? ' sub' : ''}"><span class="flabel" id="tb-${o.uid}">Today’s border</span>
            <div class="rcs" role="radiogroup" aria-labelledby="tb-${o.uid}">${opts
              .map(([v, n]) => `<span class="rcr" data-v="${v}" role="radio" tabindex="${v === o.today ? 0 : -1}" aria-checked="${v === o.today}"><span class="dot"></span><span class="rcn">${n}</span>${v === 'none' ? '' : swatch(v, o.cap)}</span>`)
              .join('')}</div>
            ${none ? '<p class="hint">A line round today’s column. None keeps the week as it is.</p>' : ''}
          </div>`
    }
    const fill = (cls) => sw('Fill today’s name', 'Fills the day’s name in the border’s colour, out to the border.', !!o.cap, cls, 'cap')
    const names = sw('Names under the icons', 'Shows each icon’s name under it, in the bar and beside the week. Off, an icon shows its name when you point at it.', false)
    let labsBody
    if (o.labs === 'b') {
      labsBody = `${names}
          ${sw('Tracker name as the title', 'Shows the tracker’s name at the top in place of the week. Edit plan then adds only the icons on the right.', on, '', 'on')}
          ${radios(true)}
          ${fill('')}`
    } else {
      labsBody = `${names}
          ${sw('Tracker name as the title', 'Shows the tracker’s name at the top in place of the week, with a line round today. Edit plan then adds only the icons on the right.', on, '', 'on')}
          ${on ? `<div class="subs">${radios(false)}${fill(' sub')}</div>` : ''}`
    }
    const body = `<div class="set-body">
          <div class="field">
            <span class="flabel">Activity sections</span>
            <span class="seg"><span data-on>Tiles</span><span>Dividers</span><span>Bands</span></span>
            <p class="hint">How the activity page sets its sections apart. Try each one on an activity.</p>
          </div>
          ${labsBody}
        </div>`
    if (o.shape === 'phone') {
      const tabs = tabsList.map((n) => `<span class="tab" role="tab" aria-selected="${n === 'Labs'}">${n}</span>`).join('')
      return `<div class="set">
      <span class="ib back" data-tone="sec" role="button" aria-label="Back to the week">${I.arrowLeft}</span>
      <h1 class="set-h1">Settings</h1>
      <div class="tabs" role="tablist">${tabs}</div>
      <section class="set-sec"><h2>Labs</h2>${body}</section>
    </div>`
    }
    const tabs = tabsList.map((n) => `<span class="vtab" role="tab" aria-selected="${n === 'Labs'}">${n}</span>`).join('')
    return `<div class="scrim"></div><div class="dlg" role="dialog" aria-label="Settings">
      <div class="dlg-head"><h2 class="dlg-h">Settings</h2><span class="ib" data-tone="sec" role="button" aria-label="Close">${I.x}</span></div>
      <div class="dlg-main"><div class="vtabs" role="tablist" aria-orientation="vertical">${tabs}</div>
      <section class="dlg-sec"><h2>Labs</h2>${body}</section></div>
    </div>`
  }

  /* ---- The swatch row: every colour, its border alone and with the fill. ---- */
  function swatches() {
    return `<div class="swrow">${COLOURS.map(([v, n]) => `<div class="swc"><span class="swn">${n}${v === 'orange' ? ' <span class="swd">(the default)</span>' : ''}</span><span class="swp">${swatch(v, false)}${swatch(v, true)}</span></div>`).join('')}</div>`
  }

  function draw(o) {
    if (o.screen === 'settings') return settings(o)
    if (o.screen === 'swatches') return swatches()
    const t0 = TRACKERS[o.tracker] || TRACKERS.sm
    // rows: n draws only the first n rows (the colour crops), so the whole column fits a crop.
    const t = o.rows ? { ...t0, rows: t0.rows.slice(0, o.rows) } : t0
    if (o.legacy) return `${o.edit ? oldBar(o, t) : oldBand(o, t)}${screen(o, t)}`
    return `${nband(o, t)}${screen(o, t)}`
  }

  const scaleOf = (fs) => fs.getBoundingClientRect().width / fs.offsetWidth || 1

  /** Today's legacy band title stays centred while it fits between the icons (K300). */
  function fitOld(fs) {
    const bandEl = fs.querySelector('.band')
    if (!bandEl) return
    const s = scaleOf(fs)
    const w = (el) => (el ? el.getBoundingClientRect().width / s : 0)
    const inset = fs.dataset.shape === 'phone' ? 6 : 44
    const row = fs.querySelector('.band .trow')
    row.style.gridTemplateColumns = `minmax(${w(fs.querySelector('.band .ends.l')) + inset + 6}px, 1fr) auto minmax(${w(fs.querySelector('.band .ends.r')) + inset + 6}px, 1fr)`
  }

  /** The name fits the room Edit plan leaves it, in both modes: a size smaller at a time down to
   *  the floor (the section title's size), then cut with an ellipsis. Returns what it did. */
  function fitName(fs) {
    const el = fs.querySelector('.nb .nmt')
    if (!el || fs.querySelector('.nb.centred')) return
    const cs = getComputedStyle(el)
    const start = parseFloat(cs.fontSize)
    el.style.fontSize = 'var(--name-floor)'
    const floor = parseFloat(getComputedStyle(el).fontSize) || start
    let size = start
    el.style.fontSize = ''
    while (el.scrollWidth > el.clientWidth + 0.5 && size > floor) {
      size = Math.max(floor, size - 1)
      el.style.fontSize = `${size}px`
    }
    fs.dataset.fit = el.scrollWidth > el.clientWidth + 0.5 ? 'cut' : size < start ? 'shrunk' : 'whole'
    fs.dataset.nameSize = String(Math.round(size * 10) / 10)
  }

  /** The grid's column paints, laid over the wide grid: a rest day's band behind the cells and
   *  today's border over them, from the day's name to a foot under the last row. */
  function paintColumns(fs) {
    const grid = fs.querySelector('.grid.wide')
    if (!grid) return
    const s = scaleOf(fs)
    const g = grid.getBoundingClientRect()
    for (const p of grid.querySelectorAll('.rcol, .tcol, .tcap')) {
      const k = p.dataset.col
      const hd = grid.querySelector(`.hd[data-col="${k}"]`).getBoundingClientRect()
      const cells = grid.querySelectorAll(`.lrow .c[data-col="${k}"]`)
      const last = cells[cells.length - 1].getBoundingClientRect()
      const inset = parseFloat(getComputedStyle(fs).getPropertyValue('--rest-inset')) || 6
      const foot = parseFloat(getComputedStyle(fs).getPropertyValue('--rest-foot-px')) || 12
      p.style.left = `${(hd.left - g.left) / s + inset}px`
      p.style.width = `${hd.width / s - 2 * inset}px`
      p.style.top = `${(hd.top - g.top) / s}px`
      p.style.height = p.classList.contains('tcap') ? `${hd.height / s}px` : `${(last.bottom - hd.top) / s + foot}px`
    }
  }

  let uid = 0
  function mount(el, cfg) {
    const o = {
      shape: 'laptop', size: [1440, 900], screen: 'week', edit: false, legacy: false, today: 'orange', cap: false, labs: 'a',
      state: 'base', rest: 'green', tracker: 'sm', week: 0, labels: false, centred: false, strip: false,
      tip: null, crop: null, zoom: null, labsOn: false, uid: ++uid, ...cfg,
    }
    const [W, H] = o.shape === 'phone' ? [390, o.tall || 844] : o.size
    const crop = o.crop || [0, 0, W, H]
    const fs = document.createElement('div')
    fs.className = 'fs'
    fs.dataset.shape = o.shape
    fs.dataset.screen = o.screen
    fs.dataset.today = o.today
    if (o.cap) fs.dataset.cap = ''
    fs.dataset.restColour = o.rest
    if (o.legacy) fs.dataset.legacy = ''
    if (o.labels) fs.dataset.labels = ''
    if (o.edit) fs.dataset.edit = ''
    if (o.shape === 'laptop') {
      const u = Math.min(1.6, Math.max(0.75, Math.min(W / 1280, H / 800)))
      fs.style.setProperty('--u', `${u}px`)
      fs.style.setProperty('--g', `${Math.min(2.4, Math.max(0.75, Math.min(W / 1280, H / 800)))}px`)
    }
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
    if (o.zoom === 1 && el.clientWidth < crop[2]) el.scrollLeft = (crop[2] - el.clientWidth) / 2
    const after = () => {
      fitOld(fs)
      fitName(fs)
      paintColumns(fs)
      el.dispatchEvent(new CustomEvent('nt:drawn', { detail: { fs, o } }))
    }
    if (document.fonts?.ready) document.fonts.ready.then(() => requestAnimationFrame(after))
    else after()
    // Live: the gear toggles Edit plan and nothing else; the week's arrows move the week.
    fs.addEventListener('click', (e) => {
      const tog = e.target.closest('[aria-label="Edit plan"]')
      if (tog) return mount(el, { ...cfg, edit: !o.edit })
      const go = e.target.closest('[data-go]')
      if (go) {
        const v = go.dataset.go
        const week = v === '0' ? 0 : Math.max(-1, Math.min(0, o.week + Number(v)))
        return mount(el, { ...cfg, edit: o.edit, week })
      }
    })
    return fs
  }

  window.NT = { mount, ready: () => (document.fonts ? document.fonts.ready : Promise.resolve()) }
  addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg))
  })
})()

// Modals on a laptop, and key and value on one line (round 4 of the week's icons): the screens,
// drawn from one description each. Built on the drawing code of 261217-edit-plan-icons.
//
// MF.mount(el, cfg) draws one window into `el` (a .device) at its real size, scaled down to the
// element's width. cfg:
//   shape   'laptop' (1280 × 800) | 'phone' (390 × 844)
//   view    what is under the modal: 'week' | 'edit' (Edit plan)
//   modal   null | 'item' (an activity's page, Push-ups) | 'new' (a new activity) | 'tracker'
//           (New tracker) | 'side' (today's side sheet, the activity's page, for comparison)
//   q1      the modal on a laptop: 'a' 720px, as tall as its content | 'b' 560px | 'c' 960px and
//           the window's height less 48px above and below, the page's two columns inside
//   q2      the activity's fields: 'today' (each label over its value, with the two help lines) |
//           'a' (a label column) | 'b' (pairs side by side) | 'c' (the value with its unit)
//   q3      New tracker's list of trackers: 'a' a column at the left | 'b' under the form |
//           'c' above the form
//   typed   New tracker's name so far ('' for none)
//   kind    New tracker's kind: 0 Strength | 1 Cardio | 2 Food | 3 Mobility
//   name    the activity's name (Push-ups unless given)
//   scroll  how far the modal's body is scrolled, in pixels
//   unroll  draw the modal's panel alone at its whole height, with no window round it
//   focus   'x' draws the focus ring on × (keyboard)
//   live    presses work (try.html): + opens the new activity, a row's name its page, the edit
//           icon turns Edit plan on and off, Add tracker opens New tracker; Escape and × close
//
// Today is Thursday 17 December 2026, in Week 51. The tracker on screen is Strength. Nothing here
// is the app's code.
;(() => {
  const ic = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  // Lucide's shapes.
  const I = {
    edit: ic('<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>'),
    up: ic('<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>'),
    plus: ic('<path d="M5 12h14"/><path d="M12 5v14"/>'),
    left: ic('<path d="m15 18-6-6 6-6"/>'),
    right: ic('<path d="m9 18 6-6-6-6"/>'),
    arrow: ic('<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>'),
    x: ic('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    trash: ic('<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
    ask: ic('<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>'),
    gear: ic('<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'),
    cal: ic('<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h8M8 18h5"/>'),
    print: ic('<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>'),
    full: ic('<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>'),
    user: ic('<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>'),
    down: ic('<path d="m6 9 6 6 6-6"/>'),
    grip: ic('<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>'),
    list: ic('<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>'),
  }
  const BOX = `<svg class="bxsvg" viewBox="-4.8 -4.8 45.6 45.6" aria-hidden="true"><path d="M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z"/></svg>`
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const SIZE = { laptop: [1280, 800], phone: [390, 844] }
  // Q1: the modal's width on a laptop.
  const WIDTH = { a: 720, b: 560, c: 960 }

  // Strength, Week 51: each row's sets a day and the sets counted Mon to Thu.
  const ROWS = [
    { name: 'Upper body', group: 'Push-ups · Pull-ups', chips: [], sets: 2, n: [2, 1, 1, 1] },
    { name: 'Squats', chips: ['3 × 15', '16 kg'], sets: 3, n: [1, 3, 3, 0] },
    { name: 'Plank', chips: ['3 × 45 s'], sets: 3, n: [3, 2, 0, 3] },
    { name: 'Kettlebell halos', chips: ['8 each side', '12 kg'], sets: 2, n: [0, 0, 2, 0] },
    { name: 'Walking lunges', chips: ['3 × 20 steps'], sets: 3, n: [0, 2, 0, 3] },
    { name: 'Park run', chips: ['Run'], sets: 3, n: [0, 3, 0, 0] },
  ]
  // The account's trackers, in their order (Q3).
  const TRACKERS = [
    ['Strength', 'Strength · 7 activities'],
    ['Cardio', 'Cardio · 2 activities'],
    ['Food', 'Food · 4 activities'],
    ['Mobility', 'Mobility · 5 activities'],
    ['Beginner 5×5', 'Strength · a programme, week 3 of 12'],
  ]
  const KINDS = ['Strength', 'Cardio', 'Food', 'Mobility']
  const KIND_LINE = [
    'Log sets, reps, steps, time, runs and weight.',
    'Log time and distance.',
    'Log portions.',
    'Log sets, reps, steps or hold time, each side, and runs.',
  ]
  const tilt = (r, d) => ((r * 37 + d * 17 + 5) % 15) - 7
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

  function box(row, ri, d) {
    const c = row.n[d] || 0
    const fill = c ? `<span class="fill" style="--t:${tilt(ri, d)}deg"></span><b>${c}</b>` : ''
    return `<span class="bx"${c ? ` data-m="${c >= row.sets ? 'g' : 'p'}"` : ''}>${fill}${BOX}</span>`
  }
  function nameLine(row) {
    const nm = `<span class="nm" data-act="open" data-name="${esc(row.group ? 'Push-ups' : row.name)}">${row.name}${row.group ? `<span class="chev">${I.down}</span>` : ''}</span>`
    if (row.group) return `${nm}<span class="sub">${row.group}</span>`
    return nm + row.chips.map((c) => `<span class="chip">${c}</span>`).join('')
  }

  /** An IconButton: a 48px target with a 30px icon on a laptop (K305); named for a screen reader. */
  function ib(icon, label, opt = {}) {
    const attrs = [opt.act ? `data-act="${opt.act}"` : '', opt.focus ? 'data-focus' : ''].join(' ')
    return `<span class="ib ${opt.cls || ''}" ${attrs} role="button" tabindex="0" aria-label="${label}">${icon}</span>`
  }

  /* ---- The week's band, and Edit plan's bar (Header card), Add exercise gone (note 4). ---- */
  function band() {
    const l = ib(I.edit, 'Edit plan', { act: 'edit' }) + ib(I.plus, 'Add exercise to Strength', { act: 'add' })
    return `<div class="band"><div class="ends l">${l}</div><h1>Week 51</h1><div class="ends r">${ib(I.up, 'Work for Strength')}</div></div>`
  }
  const ACTS = [[I.ask, 'Ask'], [I.plus, 'Add tracker', 'tracker'], [I.trash, 'Delete tracker'], [I.gear, 'Settings'], [I.cal, 'Programmes'], [I.print, 'Print…'], [I.full, 'Full screen'], [I.user, 'Profile']]
  function bar() {
    const tog = ib(I.edit, 'Edit plan', { act: 'edit' })
    const wk = `<div class="wk"><span class="arr">${I.left}</span><b>Week 51</b><span class="arr">${I.right}</span></div>`
    const acts = ACTS.map(([i, n, act]) => `<span class="act"${act ? ` data-act="${act}" role="button" tabindex="0"` : ''}>${i}<span>${n}</span></span>`).join('')
    return `<div class="bar">${tog}${wk}<div class="acts">${acts}</div></div>`
  }

  /* ---- The WeekGrid on a laptop. ---- */
  function wide(o) {
    const heads = `<div class="corner"></div>` + DAY.map((d) => `<div class="hd">${d}</div>`).join('')
    const body = ROWS.map((row, ri) => {
      const grip = o.view === 'edit' ? `<span class="grip">${I.grip}</span>` : ''
      return `<div class="lrow"><div class="nmc">${grip}<div class="nmw">${nameLine(row)}</div></div>${DAY.map((_, d) => `<div class="c">${box(row, ri, d)}</div>`).join('')}</div>`
    }).join('')
    return `<div class="lhead">${heads}</div>${body}`
  }
  function week(o) {
    const top = o.view === 'edit' ? bar() : band()
    return `${top}<div class="sec"><div class="shead"><h2 class="stitle">Strength</h2></div><div class="grid">${wide(o)}</div></div>`
  }

  /* ---- An activity's page: Push-ups (in the group Upper body), or a new one. ---- */
  const seg = (items, on, cls = '') => `<span class="seg ${cls}" role="group">${items.map((t, i) => `<span${i === on ? ' data-on' : ''} role="button" tabindex="-1">${t}</span>`).join('')}</span>`
  const tx = (v, ph) => (v ? `<span class="tx">${v}</span>` : `<span class="tx ph">${ph}</span>`)

  /** The activity's values, for its page or a new one. */
  function values(kind) {
    if (kind === 'new') return { group: '', sets: '1', reps: '1', times: '3', equipment: '', works: '', link: '' }
    return { group: 'Upper body', sets: '3', reps: '12', times: '4', equipment: '', works: 'Chest, triceps', link: '' }
  }

  /**
   * The fields as pairs, in Q2's option: each pair [label, control html, unit, wide]. `unit` is the
   * word the value takes in option C; `wide` marks a control that takes a row of its own in B.
   */
  function pairs(q2, list) {
    if (q2 === 'a') {
      return `<div class="kvs">${list.map(([k, v]) => `<div class="kv"><span class="k">${k}</span><span class="v">${v}</span></div>`).join('')}</div>`
    }
    if (q2 === 'b') {
      return `<div class="prs">${list.map(([k, v, , w]) => `<div class="pr${w ? ' w' : ''}"><span class="k">${k}</span>${v}</div>`).join('')}</div>`
    }
    if (q2 === 'c') {
      return `<div class="prs">${list.map(([k, v, unit, w]) => {
        if (unit) return `<div class="pr u">${v}<span class="unit">${unit}</span></div>`
        if (w === 'seg') return `<div class="pr w">${v}</div>`
        return `<div class="pr${w ? ' w' : ''}"><span class="k">${k}</span>${v}</div>`
      }).join('')}</div>`
    }
    // Today: each label over its value.
    return `<div class="stk">${list.map(([k, v]) => `<div class="st"><span class="k">${k}</span>${v}</div>`).join('')}</div>`
  }

  function planFields(o, v) {
    const p = [
      ['Sets', tx(v.sets), 'sets'],
      ['Reps', tx(v.reps), 'reps'],
      ['Times a week', tx(v.times), 'times a week'],
      ['Measure', seg(['Reps', 'Time', 'Steps', 'Run'], 0), null, 'seg'],
      ['Sides', seg(['Per set', 'Each side'], 0), null, 'seg'],
      ['Weight', seg(['Bodyweight', 'In kg'], 0), null, 'seg'],
    ]
    if (o.q2 !== 'today') return pairs(o.q2, p)
    // Today (K265): Sets, Reps, Times a week in a row; Measure and Sides; then Weight.
    const st = ([k, c]) => `<div class="st"><span class="k">${k}</span>${c}</div>`
    return `<div class="stk"><div class="trio">${p.slice(0, 3).map(st).join('')}</div><div class="duo">${p.slice(3, 5).map(st).join('')}</div>${st(p[5])}</div>`
  }

  const WEEKS = [['26 Oct', 144], ['2 Nov', 132], ['9 Nov', 144], ['16 Nov', 144], ['23 Nov', 108], ['30 Nov', 144], ['7 Dec', 120], ['14 Dec', 72]]
  function chart() {
    const max = 150
    const plan = 144
    const grid = [150, 100, 50, 0].map((v) => `<div class="gl" style="--y:${v / max}"><span>${v}</span></div>`).join('')
    const cols = WEEKS.map(([w, d], i) => {
      const now = i === WEEKS.length - 1
      return `<div class="col"${now ? ' data-now' : ''}><div class="bars"><span class="done" style="--h:${d / max}"></span><span class="plan" style="--h:${plan / max}"></span></div><span class="wl">${w}</span></div>`
    }).join('')
    return `<div class="chart"><span class="unit">reps</span><div class="plot">${grid}<div class="bcols">${cols}</div></div></div>`
  }
  const RECENT = [['14 Dec', [3, 3, 3, 3, 0, 0, 0], '4 of 4'], ['7 Dec', [3, 0, 3, 3, 0, 3, 0], '4 of 4'], ['30 Nov', [3, 3, 0, 3, 0, 3, 0], '4 of 4'], ['23 Nov', [3, 0, 2, 0, 3, 0, 0], '3 of 4']]
  function recent() {
    return `<div class="rw">${RECENT.map(([w, d, c]) => `<div class="rwr"><span class="rwd">${w}</span><span class="rwb">${d.map((_, i) => box({ n: d, sets: 3 }, 9, i)).join('')}</span><span class="rwc">${c}</span></div>`).join('')}</div>`
  }

  /** The sections, stacked (a heading over its content), or in Q1 C's two columns. */
  function sectionsOf(o, kind) {
    const v = values(kind)
    const isNew = kind === 'new'
    const plan = [planFields(o, v)]
    if (!isNew) {
      plan.push(`<p class="fd">Changes count from today, <b>Thu 17 Dec</b>. <span class="tl">Change day</span></p>`)
      plan.push(`<div class="work"><b class="wk-h">Work</b><p class="fd">This week: <b>72 reps</b> of 144 reps planned.</p><div class="legend"><span><i class="lp"></i>Planned</span><span><i class="ld"></i>Done</span></div>${chart()}</div>`)
    }
    const det = [
      ['Equipment', tx(v.equipment, 'Add equipment')],
      ['Muscle groups', tx(v.works, 'Add muscle groups')],
      ['Link', tx(v.link, 'Add a link'), null, 'w'],
    ]
    const notes = isNew ? tx('', 'Add notes') : `<p class="inote">Hands under the shoulders. Chest to a fist off the floor, then all the way up.</p>`
    const secs = [
      ['This week’s plan', plan.join('')],
      ['Notes', notes],
      ['Details', o.q2 === 'today' ? `<div class="stk det">${det.map(([k, c]) => `<div class="st"><span class="k">${k}</span>${c}</div>`).join('')}</div>` : pairs(o.q2 === 'c' ? 'b' : o.q2, det)],
      ['Recent weeks', isNew ? `<p class="fd">Nothing marked yet. Each week’s marks show here.</p>` : recent()],
    ]
    if (!isNew) secs.push(['Remove', `<span class="btn">${I.trash}Remove from this week on</span>`])
    return secs.map(([h, b]) => `<section class="isec"><h2>${h}</h2><div class="ibody">${b}</div></section>`).join('')
  }

  /** What heads the body: the name (its own field), the new item's line, then Group. */
  function itemTop(o, kind) {
    const isNew = kind === 'new'
    const name = isNew
      ? `<span class="tf">Hip thrusts<i class="caret"></i></span>`
      : `<span class="tf">${esc(o.name || 'Push-ups')}</span>`
    const v = values(kind)
    // Note 2: today's week line and the Group field's hint, drawn only in "today".
    const lede = isNew
      ? `<p class="lede">Name it to add it to this week’s plan. The rest saves as you go.</p>`
      : o.q2 === 'today' ? `<p class="lede">Notes and details for this week. An edit carries on into the weeks after it.</p>` : ''
    const groupCtl = tx(v.group, 'Add to a group')
    let group
    if (o.q2 === 'today') group = `<div class="st grp"><span class="k">Group</span>${groupCtl}<small class="hint">Activities with the same group fold together under its name in the week.</small></div>`
    else group = pairs(o.q2 === 'c' ? 'b' : o.q2, [['Group', groupCtl]])
    return `<h1 class="ititle">${name}</h1>${lede}<div class="igroup">${group}</div>`
  }

  function itemContent(o, kind) {
    return `${itemTop(o, kind)}${sectionsOf(o, kind)}`
  }
  const arrange = () => `<span class="arrange" role="button" tabindex="0">${I.list}Arrange sections</span>`

  /* ---- New tracker (note 5): a name, a kind, and the account's trackers for context. ---- */
  function trackerList(o, cols) {
    const items = TRACKERS.map(([n, k]) => `<li><b>${n}</b><span>${k}</span></li>`).join('')
    const typed = o.typed
    const fresh = `<li class="fresh" data-fresh><b class="nt-new"${typed ? '' : ' data-empty'}>${typed ? esc(typed) : 'New tracker'}</b><span class="nt-newkind">${KINDS[o.kind]} · new</span></li>`
    return `<div class="tlist${cols ? ' cols' : ''}"><h3 class="lab">Your trackers</h3><ul>${items}${fresh}</ul></div>`
  }
  function trackerForm(o) {
    const field = o.live
      ? `<input class="field" data-input="name" value="${esc(o.typed)}" placeholder="" maxlength="60" aria-label="Name">`
      : `<span class="field">${esc(o.typed)}<i class="caret"></i></span>`
    const segs = KINDS.map((t, i) => `<span${i === o.kind ? ' data-on' : ''} data-act="kind" data-kind="${i}" role="button" tabindex="0">${t}</span>`).join('')
    return `<div class="ntf"><label class="lab">Name</label>${field}<p class="lab">Kind</p><span class="seg kinds" role="group" aria-label="Kind">${segs}</span><p class="kline">${KIND_LINE[o.kind]}</p></div>`
  }
  function trackerBody(o) {
    const phone = o.shape === 'phone'
    if (o.q3 === 'a' && !phone) return `<div class="nt nt-a">${trackerList(o, false)}${trackerForm(o)}</div>`
    if (o.q3 === 'c') return `<div class="nt nt-c">${trackerList(o, !phone)}<hr>${trackerForm(o)}</div>`
    return `<div class="nt nt-b">${trackerForm(o)}<hr>${trackerList(o, !phone)}</div>`
  }
  const actions = () => `<span class="btn quiet" data-act="close" role="button" tabindex="0">Cancel</span><span class="btn primary" data-act="close" role="button" tabindex="0">Add tracker</span>`

  /* ---- The modal on a laptop (Q1), today's side sheet, and a phone's full screen. ---- */
  function overlay(o) {
    if (!o.modal) return ''
    const close = ib(I.x, 'Close', { cls: 'close', act: 'close', focus: o.focus === 'x' })
    const phone = o.shape === 'phone'
    if (o.modal === 'tracker') {
      if (phone) {
        // A phone keeps today's page (NewTrackerPage card): the arrow back, Cancel, Add tracker.
        return `<div class="page" role="main"><div class="pg-head">${ib(I.arrow, 'Back to the week', { cls: 'back', act: 'close' })}<span class="sp"></span>${actions()}</div><h1 class="pg-kind">New tracker</h1><div class="m-body">${trackerBody(o)}</div></div>`
      }
      const w = o.q3 === 'a' ? 'var(--candidate-tracker-w)' : `var(--candidate-modal-w-${o.q1 === 'b' ? 'b' : 'a'})`
      return `<div class="scrim"></div><div class="dlg fit" role="dialog" aria-modal="true" aria-label="New tracker" style="--w:${w}"><div class="m-head"><h2 class="m-title">New tracker</h2><span class="sp"></span>${close}</div><div class="m-body">${trackerBody(o)}</div><div class="m-foot">${actions()}</div></div>`
    }
    const kind = o.modal === 'new' ? 'new' : 'item'
    const label = kind === 'new' ? 'New exercise' : 'Exercise'
    if (phone || o.modal === 'side') {
      // Today's head: Arrange sections and ×, the kind in the body over the name.
      const cls = phone ? 'sheet' : 'side'
      return `<div class="${cls}" role="dialog" aria-modal="true" aria-label="${label}"><div class="m-head">${arrange()}${close}</div><div class="m-body"><p class="eyebrow">${label}</p>${itemContent(o, kind)}</div></div>`
    }
    const cols = o.q1 === 'c' ? ' cols' : ''
    return `<div class="scrim"></div><div class="dlg${o.q1 === 'c' ? ' tall' : ''}${cols}" role="dialog" aria-modal="true" aria-label="${label}" style="--w:var(--candidate-modal-w-${o.q1})"><div class="m-head"><p class="m-kind">${label}</p><span class="sp"></span>${arrange()}${close}</div><div class="m-body">${itemContent(o, kind)}</div></div>`
  }

  /** The modal's panel alone, at its whole height (Q2's unrolled views). */
  function unrolled(o) {
    const kind = o.modal === 'new' ? 'new' : 'item'
    const label = kind === 'new' ? 'New exercise' : 'Exercise'
    const close = ib(I.x, 'Close', { cls: 'close' })
    if (o.shape === 'phone') return `<div class="sheet un" role="dialog" aria-label="${label}"><div class="m-head">${arrange()}${close}</div><div class="m-body"><p class="eyebrow">${label}</p>${itemContent(o, kind)}</div></div>`
    return `<div class="dlg un${o.q1 === 'c' ? ' cols' : ''}" role="dialog" aria-label="${label}" style="--w:var(--candidate-modal-w-${o.q1})"><div class="m-head"><p class="m-kind">${label}</p><span class="sp"></span>${arrange()}${close}</div><div class="m-body">${itemContent(o, kind)}</div></div>`
  }

  function draw(o) {
    if (o.unroll) return unrolled(o)
    // On a phone the sheet and the page cover the screen: nothing of the week shows.
    // With none open (try.html, after ×), two ways back in stand in for the week.
    if (o.shape === 'phone') return o.modal ? overlay(o) : `<div class="stand"><span class="btn" data-act="open" data-name="Push-ups" role="button" tabindex="0">Open Push-ups’ page</span><span class="btn" data-act="tracker" role="button" tabindex="0">Open New tracker</span></div>`
    return `${week(o)}${overlay(o)}`
  }

  const DEFAULTS = {
    shape: 'laptop', view: 'week', modal: null, q1: 'a', q2: 'a', q3: 'a', typed: 'Climbing', kind: 0,
    name: null, scroll: 0, unroll: false, focus: null, live: false,
  }

  function mount(el, cfg) {
    const o = { ...DEFAULTS, ...cfg }
    const [w0, h0] = SIZE[o.shape]
    const w = o.unroll ? (o.shape === 'phone' ? 390 : WIDTH[o.q1]) : w0
    let h = o.unroll ? 400 : h0
    const fs = document.createElement('div')
    fs.className = 'fs'
    Object.assign(fs.dataset, { shape: o.shape, q2: o.q2 })
    if (o.unroll) fs.dataset.unroll = ''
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
      if (o.unroll) {
        h = fs.firstElementChild.offsetHeight
        fs.style.height = `${h}px`
        fit()
      }
      const body = fs.querySelector('.m-body')
      if (body && o.scroll) body.scrollTop = o.scroll
    }
    if (document.fonts?.ready) document.fonts.ready.then(after)
    else after()
    if (o.live) live(el, fs, o, cfg)
  }

  /** try.html: every press that opens or closes a view, and New tracker's name and kind. */
  function live(el, fs, o, cfg) {
    el.__cfg = { ...cfg, modal: o.modal }
    fs.addEventListener('click', (ev) => {
      const t = ev.target.closest('[data-act]')
      if (!t) return
      const act = t.dataset.act
      if (act === 'add') mount(el, { ...cfg, modal: 'new' })
      else if (act === 'open') mount(el, { ...cfg, modal: 'item', name: t.dataset.name })
      else if (act === 'tracker') mount(el, { ...cfg, modal: 'tracker', typed: '', kind: 0 })
      else if (act === 'close') mount(el, { ...cfg, modal: null })
      else if (act === 'edit') mount(el, { ...cfg, view: o.view === 'edit' ? 'week' : 'edit', modal: null })
      else if (act === 'kind') {
        const k = Number(t.dataset.kind)
        el.__cfg.kind = k
        for (const s of fs.querySelectorAll('[data-act="kind"]')) s.toggleAttribute('data-on', s === t)
        fs.querySelector('.kline').textContent = KIND_LINE[k]
        fs.querySelector('.nt-newkind').textContent = `${KINDS[k]} · new`
      }
    })
    fs.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && ev.target.matches('[role="button"]')) ev.target.click()
    })
    const input = fs.querySelector('[data-input="name"]')
    if (input) {
      input.addEventListener('input', () => {
        const nm = fs.querySelector('.nt-new')
        nm.textContent = input.value.trim() || 'New tracker'
        nm.toggleAttribute('data-empty', !input.value.trim())
        el.__cfg.typed = input.value
      })
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') mount(el, { ...cfg, modal: null })
      })
      input.focus({ preventScroll: true })
    }
  }

  addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape') return
    for (const el of document.querySelectorAll('.device')) {
      if (el.__cfg?.modal) mount(el, { ...el.__cfg, modal: null })
    }
  })

  window.MF = { mount }
  addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg))
  })
})()

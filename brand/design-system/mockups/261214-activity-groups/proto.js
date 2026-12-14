// Groups of variations, as a live prototype (mockups.md, "a live prototype").
//
// AG.mount(el, opts) draws one window of the app into `el`, at opts.w × opts.h pixels, scaled to
// el's width (a scaled frame on the page) unless `full` (try.html). Every frame is live:
//   - the week (Last 14 days on a laptop, the day strip on a phone, K252): a press on a group's
//     heading folds it or opens it; a press on a variation's box counts a set;
//   - Edit plan (Mon–Sun, the bar and the edit line, K273): rows move, by question 1's option;
//   - the activity page (K259): question 4's Group field, opened from a name or Add exercise.
//
// opts: { w, h, view: 'week' | 'edit' | 'page', q1, q3, q4 ('a' | 'b' | 'c'; decided a, a, c),
//         q2 ('d' | 'e' | 'f': the folded group's sum box's pen), full,
//         open: [group ids open at the start], still: 'onto' | 'menu' | null, playAnyway }
//
// Today is Monday 14 December 2026. The rows are John's Strength & Mobility tracker (prod, 9
// activities), with Push Ups and Hangs made into groups. Nothing here is the app's code.
;(() => {
  const TODAY = new Date(2026, 11, 14)
  const SEEN_FROM = new Date(2026, 11, 1) // the first day of each row's `seen` below
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  const REST = new Set(['2026-12-04', '2026-12-05', '2026-11-20', '2026-11-21'])

  // An activity: its chip, notes, sets, its own goal (times a week), the first Monday it was in the
  // plan, and its counts from Tue 1 Dec ('.' not in the plan yet, '-' an empty box).
  const DATA = () => [
    { id: 'be', name: 'Back extensions', chip: '3 × 2 min', note: '15x head on the chair', sets: 3, goal: 4, from: '2026-11-02', seen: '332--3-3-32-3-' },
    { id: 'g-push', group: 'Push Ups', items: [
      { id: 'pu', name: 'Push Ups', chip: '2 × 12', sets: 2, goal: 3, from: '2026-11-02', seen: '2-2--2-2--2-2-' },
      { id: 'sw', name: 'Sideways', chip: '2 × 8', sets: 2, goal: 1, from: '2026-12-07', seen: '......-2---2--' },
      { id: 'li', name: 'Lizard', chip: '2 × 6', sets: 2, goal: 1, from: '2026-12-07', seen: '......--1---1-' },
      { id: 'di', name: 'Diamond', chip: '2 × 8', sets: 2, goal: 1, from: '2026-12-07', seen: '......----2--2' },
    ] },
    { id: 'g-hang', group: 'Hangs', items: [
      { id: 'dh', name: 'Dead hang', chip: '2 × 45 s', sets: 2, goal: 3, from: '2026-11-02', seen: '-2---2--21-2--' },
      // No sets: its days step great, partial, missed (g, p, x below), as before counting.
      { id: 'ah', name: 'Active hang', chip: '30 s', sets: 0, goal: 2, from: '2026-12-07', seen: '......g--pxx--' },
    ] },
    { id: 'ds', name: 'Deep Squats', chip: '2 × 2 min', sets: 2, goal: 3, from: '2026-11-30', seen: '2-2--1-2-2-2-1' },
    { id: 'bc', name: 'Bear Crawls', chip: '2 × 10', note: 'In each direction', sets: 2, goal: 2, from: '2026-12-07', seen: '......-2--2---' },
    { id: 'cd', name: 'Crab Diagonals', chip: '3 × 12', note: 'Opposite hand and foot touches.', sets: 3, goal: 2, from: '2026-12-07', seen: '......--3--1--' },
    { id: 'rn', name: 'Run', chip: 'Run', sets: 1, goal: 2, run: true, from: '2026-12-07', seen: '......-1--1---' },
    { id: 'cs', name: 'Club swings', chip: '3 × 10', sets: 3, goal: 2, from: '2026-12-07', seen: '......3--3-2--' },
  ]

  const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const mondayOf = (d) => add(d, -((d.getDay() + 6) % 7))
  const isoWeek = (d) => {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
    t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7))
    return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7)
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const dayName = (d) => DAY[(d.getDay() + 6) % 7]
  const full = (d) => `${dayName(d)} ${d.getDate()} ${MONTH[d.getMonth()].slice(0, 3)}`

  // Icons: Lucide outline, 1.5px.
  const ic = (d, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const I = {
    down: ic('<path d="m6 9 6 6 6-6"/>'),
    up: ic('<path d="m18 15-6-6-6 6"/>'),
    right: ic('<path d="m9 18 6-6-6-6"/>'),
    left: ic('<path d="m15 18-6-6 6-6"/>'),
    grip: ic('<circle cx="9" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="19" r="1"/>'),
    updown: ic('<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>'),
    plus: ic('<path d="M5 12h14M12 5v14"/>'),
    trash: ic('<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>'),
    pencil: ic('<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>'),
    gear: ic('<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'),
    cal: ic('<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h8M8 18h5"/>'),
    print: ic('<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>'),
    fullscreen: ic('<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/>'),
    user: ic('<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>'),
    list: ic('<path d="M3 12h.01M3 18h.01M3 6h.01M8 12h13M8 18h13M8 6h13"/>'),
  }
  // The DayMark's hand-drawn box (DayMark card), drawn over the fill.
  const BOX = `<svg class="bxsvg" viewBox="-4.8 -4.8 45.6 45.6" aria-hidden="true"><path d="M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z"/></svg>`

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  let playAnyway = false
  const frames = new Set()

  // ---------------------------------------------------------------------------------------------
  // The model: a list of entries, each an activity or a group of them.

  function seed() {
    const list = DATA()
    const counts = new Map()
    const all = list.flatMap((e) => (e.group ? e.items : [e]))
    for (const a of all) {
      const m = new Map()
      // Before 1 Dec: a plausible count, the same every time; none on a rest day.
      for (let d = add(SEEN_FROM, -28); d < SEEN_FROM; d = add(d, 1)) {
        if (key(mondayOf(d)) < a.from || REST.has(key(d)) || a.run || !a.sets) continue
        const h = (a.id.charCodeAt(0) * 7919 + a.id.charCodeAt(1) * 31 + d.getDate() * 104729 + d.getMonth() * 13) % 97
        if (h < 34) m.set(key(d), a.sets)
        else if (h < 44) m.set(key(d), Math.max(1, a.sets - 1))
      }
      ;[...a.seen].forEach((c, i) => {
        if (/\d/.test(c)) m.set(key(add(SEEN_FROM, i)), Number(c))
        else if (/[gpx]/.test(c)) m.set(key(add(SEEN_FROM, i)), c)
      })
      counts.set(a.id, m)
    }
    return { list, counts }
  }

  const findEntry = (s, id) => {
    for (const e of s.list) {
      if (e.id === id) return { entry: e, parent: null }
      if (e.group) for (const v of e.items) if (v.id === id) return { entry: v, parent: e }
    }
    return null
  }
  const inPlan = (a, d) => key(mondayOf(d)) >= a.from
  const count = (s, a, d) => (d > TODAY ? 0 : s.counts.get(a.id)?.get(key(d)) ?? 0)
  // A day's mark: its pen (g great, p partial, x missed) and what it adds to a group's sum.
  const markOf = (s, a, d) => {
    const v = count(s, a, d)
    if (!v) return null
    if (typeof v === 'string') return { pen: v, adds: 1 } // a plain mark adds 1
    return { pen: a.run || v >= a.sets ? 'g' : 'p', adds: a.run ? 1 : v }
  }
  const anyPlanned = (g, d) => g.items.some((a) => inPlan(a, d))

  // ---------------------------------------------------------------------------------------------
  // Drawing.

  function days(o, s) {
    if (s.view === 'edit') return Array.from({ length: 7 }, (_, i) => add(mondayOf(TODAY), i))
    const n = o.folded ? 28 : 14 // a phone's strip holds four weeks (K252); a laptop's window 14 days
    return Array.from({ length: n }, (_, i) => add(TODAY, i - n + 1))
  }
  const shaded = (s, d) => s.view !== 'edit' && isoWeek(d) % 2 === 0 // K248, K253
  const cellAttrs = (s, d) => `${shaded(s, d) ? ' data-even' : ''}${REST.has(key(d)) && s.view !== 'edit' ? ' data-rest' : ''}`

  function box(s, a, d, tilt) {
    if (!inPlan(a, d)) return '<span class="off"></span>' // K244: no box
    const c = count(s, a, d)
    const plain = typeof c === 'string'
    const pen = c === 0 ? '' : plain ? c : a.run || c >= a.sets ? 'g' : 'p'
    const name = c === 0 ? 'not marked' : plain ? { g: 'done', p: 'partly done', x: 'too difficult' }[c] : a.run ? 'ran' : `${c} of ${a.sets} sets`
    return `<button type="button" class="bx"${pen ? ` data-m="${pen}"` : ''} data-box="${a.id}|${key(d)}" aria-label="${esc(a.name)}, ${full(d)}${key(d) === key(TODAY) ? ', today' : ''}, ${name}">${
      pen ? `<span class="fill${plain ? ' zz' : ''}" style="--t:${tilt}deg"></span>` : ''
    }${BOX}${pen && !a.run && !plain ? `<b>${c}</b>` : ''}</button>`
  }

  // A folded group's day: a normal box with the day's sets summed over its variations (a plain
  // mark or a run adds 1). Not a control; the whole row opens the group. Question 2 is its pen:
  // d the best mark of the day, e always green, f the worst mark of the day.
  function sumOf(s, g, d) {
    const marks = g.items.filter((a) => inPlan(a, d)).map((a) => markOf(s, a, d)).filter(Boolean)
    if (!marks.length) return null
    const pens = new Set(marks.map((m) => m.pen))
    const n = marks.reduce((t, m) => t + m.adds, 0)
    const best = pens.has('g') ? 'g' : pens.has('p') ? 'p' : 'x'
    const worst = pens.has('x') ? 'x' : pens.has('p') ? 'p' : 'g'
    return { n, best, worst }
  }
  function summary(o, s, g, d) {
    if (!anyPlanned(g, d)) return ''
    const t = sumOf(s, g, d)
    if (!t) return `<span class="sbx">${BOX}</span>`
    const pen = o.q2 === 'e' ? 'g' : o.q2 === 'f' ? t.worst : t.best
    return `<span class="sbx" data-m="${pen}"><span class="fill" style="--t:${tiltOf(g.id, d)}deg"></span>${BOX}<b>${t.n}</b></span>`
  }

  const tiltOf = (id, d) => ((id.charCodeAt(0) * 31 + id.charCodeAt(1) * 7 + d.getDate() * 17) % 15) - 7

  function nameBlock(o, s, a, _inGroup) {
    const chip = a.chip ? `<span class="chip">${esc(a.chip)}</span>` : ''
    const note = a.note && !o.folded ? `<span class="note">${esc(a.note)}</span>` : ''
    return `<span class="nmw"><span class="nl1"><a href="#" class="nm" data-open-page="${a.id}">${esc(a.name)}</a>${chip}</span>${note}</span>`
  }

  // Question 1's controls on a row in Edit plan.
  function moveCtl(o, s, id, label, index, total) {
    if (s.view !== 'edit' || s.reorder) return ''
    if (o.q1 === 'a')
      return `<button type="button" class="grip" data-grip="${id}" aria-label="Move ${esc(label)}" aria-describedby="${o.uid}-help">${I.grip}</button>`
    if (o.q1 === 'b')
      return `<span class="mv"><button type="button" class="mvb" data-step="${id}|-1" aria-label="Move ${esc(label)} up"${index === 0 ? ' disabled' : ''}>${I.up}</button><button type="button" class="mvb" data-step="${id}|1" aria-label="Move ${esc(label)} down"${index === total - 1 ? ' disabled' : ''}>${I.down}</button></span>`
    return ''
  }

  function row(o, s, a, ds, { inGroup = false, index = 0, total = 1 } = {}) {
    const cells = ds.map((d) => `<div class="c"${cellAttrs(s, d)}>${box(s, a, d, tiltOf(a.id, d))}</div>`).join('')
    const ctl = moveCtl(o, s, a.id, a.name, index, total)
    const cls = `row${inGroup ? ' var' : ''}`
    if (o.folded)
      return `<div class="${cls}"><div class="nl">${nameBlock(o, s, a, inGroup)}${ctl}</div><div class="bl">${cells}</div></div>`
    return `<div class="${cls}"><div class="nc">${nameBlock(o, s, a, inGroup)}${ctl}</div>${cells}</div>`
  }

  function groupBlock(o, s, g, ds, index, total) {
    const open = s.open.has(g.id)
    const names = g.items.map((a) => esc(a.name)).join(' · ')
    const label = `${g.group}, a group of ${g.items.length}: ${g.items.map((a) => a.name).join(', ')}`
    const chevL = ''
    const chevR = `<span class="chev">${open ? I.up : I.down}</span>`
    const ctl = moveCtl(o, s, g.id, g.group, index, total)
    // Folded: the heading, the names under it, and the summary. Open: question 3.
    const showSum = !open || o.q3 === 'b'
    const showNames = !open
    const look = open ? `open q3-${o.q3}` : 'shut'
    const head = `<span class="gl">${chevL}<span class="gname">${esc(g.group)}</span>${chevR}</span>${showNames ? `<span class="gnames">${names}</span>` : ''}`
    const sums = ds.map((d) => `<div class="c"${cellAttrs(s, d)}>${showSum ? summary(o, s, g, d) : ''}</div>`).join('')
    const btn = `role="button" tabindex="0" aria-expanded="${open}" aria-label="${esc(label)}" data-fold="${g.id}"`
    let headHtml
    if (o.folded)
      headHtml = `<div class="row ghead ${look} sum-${o.q2}"><div class="nl"><span class="gbtn" ${btn}>${head}</span>${ctl}</div>${showSum ? `<div class="bl" data-fold-row="${g.id}" aria-hidden="true">${sums}</div>` : ''}</div>`
    else
      headHtml = `<div class="row ghead ${look} sum-${o.q2}" data-fold-row="${g.id}"><div class="nc"><span class="gbtn" ${btn}>${head}</span>${ctl}</div>${showSum ? sums : `<div class="span"></div>`}</div>`
    const vars = open
      ? `<div class="vars q3-${o.q3}">${g.items.map((a, i) => `<div class="vblk" data-k="${a.id}" data-blk="${a.id}">${row(o, s, a, ds, { inGroup: true, index: i, total: g.items.length })}</div>`).join('')}</div>`
      : ''
    return `<div class="blk grp${open ? ' is-open' : ''}" data-k="${g.id}" data-blk="${g.id}">${headHtml}${vars}</div>`
  }

  function grid(o, s) {
    const ds = days(o, s)
    const heads = ds
      .map((d) => {
        const rest = REST.has(key(d)) && s.view !== 'edit'
        return `<div class="hd"${cellAttrs(s, d)}><span class="dn">${dayName(d)}</span>${rest ? '<i>rest</i>' : ''}</div>`
      })
      .join('')
    const blocks = s.list
      .map((e, i) => (e.group ? groupBlock(o, s, e, ds, i, s.list.length) : `<div class="blk" data-k="${e.id}" data-blk="${e.id}">${row(o, s, e, ds, { index: i, total: s.list.length })}</div>`))
      .join('')
    const style = `--days:${ds.length}`
    if (o.folded)
      return `<div class="win" style="${style}"><div class="strip"><div class="hrow">${heads}</div><div class="list">${blocks}</div></div></div>`
    return `<div class="grid" style="${style}"><div class="hrow"><div class="hc"></div>${heads}</div><div class="list">${blocks}</div></div>`
  }

  // Question 1, C: Reorder, a mode of its own: the names alone, each row a handle.
  function reorderList(o, s) {
    const item = (id, label, chip, cls = '') =>
      `<div class="rrow${cls}" data-grip="${id}" tabindex="0" role="button" aria-label="Move ${esc(label)}" aria-describedby="${o.uid}-help"><span class="rname">${esc(label)}</span>${chip ? `<span class="chip">${esc(chip)}</span>` : ''}<span class="rgrip">${I.grip}</span></div>`
    return `<div class="rlist list">${s.list
      .map((e) =>
        e.group
          ? `<div class="blk grp" data-k="${e.id}" data-blk="${e.id}">${item(e.id, e.group, '', ' rhead')}<div class="vars">${e.items
              .map((a) => `<div class="vblk" data-k="${a.id}" data-blk="${a.id}">${item(a.id, a.name, a.chip, ' rvar')}</div>`)
              .join('')}</div></div>`
          : `<div class="blk" data-k="${e.id}" data-blk="${e.id}">${item(e.id, e.name, e.chip)}</div>`,
      )
      .join('')}</div>`
  }

  function weekView(o, s) {
    const title = o.folded ? 'Last 7 days' : 'Last 14 days'
    return `<div class="scroller" data-scroller>
      <div class="band">${o.folded ? '<span class="handle" aria-hidden="true"></span>' : ''}<h1>${title}</h1></div>
      <section class="sec"><h2 class="stitle">Strength &amp; Mobility</h2>${grid(o, s)}</section>
    </div>`
  }

  function editView(o, s) {
    const tiles = o.folded
      ? [['Add tracker', I.plus], ['Settings', I.gear], ['Programmes', I.cal], ['Profile', I.user]]
      : [['Add tracker', I.plus], ['Settings', I.gear], ['Programmes', I.cal], ['Print…', I.print], ['Full screen', I.fullscreen], ['Profile', I.user]]
    const reorderBtn =
      o.q1 === 'c'
        ? `<button type="button" class="btn ${s.reorder ? 'primary' : 'secondary'}" data-reorder>${s.reorder ? 'Done' : `${I.updown}Reorder`}</button>`
        : ''
    return `<div class="scroller" data-scroller>
      <header class="bar">
        <div class="wk"><button type="button" class="arrow" aria-label="Previous week">${I.left}</button><h1>14–20 December</h1><button type="button" class="arrow" aria-label="Next week">${I.right}</button></div>
        <nav class="acts" aria-label="Actions">${tiles.map(([t, i]) => `<button type="button" class="tile">${i}<span>${t}</span></button>`).join('')}</nav>
      </header>
      <section class="sec">
        <div class="shead"><span class="stl"><h2 class="stitle">Strength &amp; Mobility</h2><button type="button" class="ib" aria-label="Rename Strength &amp; Mobility">${I.pencil}</button></span>
          <span class="sacts">${reorderBtn}${s.reorder ? '' : `<button type="button" class="btn secondary" data-add>${I.plus}Add exercise</button><button type="button" class="btn secondary">${I.trash}Delete tracker</button>`}</span></div>
        ${s.reorder ? `<p class="rhint">Drag a row, or press it and use ↑ and ↓. A group moves with its variations.</p>${reorderList(o, s)}` : grid(o, s)}
      </section>
    </div>
    <div class="edit-line" aria-hidden="true"></div>`
  }

  // Question 4: the activity page (K259), with the Group field (A and C).
  function pageView(o, s) {
    const p = s.page
    const found = p.id ? findEntry(s, p.id) : null
    const a = found?.entry ?? { name: '', sets: 1, chip: '1 × 1', goal: 3 }
    const groupName = found?.parent?.group ?? ''
    const hasField = o.q4 !== 'b'
    const typed = p.typed ?? groupName
    const groups = s.list.filter((e) => e.group).map((e) => e.group)
    const q = typed.trim().toLowerCase()
    const offers = groups.filter((g) => !q || g.toLowerCase().includes(q))
    const exact = groups.some((g) => g.toLowerCase() === q)
    const items = [...offers.map((g) => ({ g, label: g })), ...(q && !exact ? [{ g: typed.trim(), label: `New group “${typed.trim()}”` }] : [])]
    const hi = Math.min(p.hi ?? 0, items.length - 1)
    const menu = p.menu && items.length
      ? `<div class="menu" role="listbox" id="${o.uid}-groups" aria-label="Groups">${items
          .map((x, i) => `<div class="mi" role="option" data-pick="${esc(x.g)}"${i === hi ? ' data-hi aria-selected="true"' : ''}>${esc(x.label)}${x.label === x.g ? `<span class="mn">${s.list.find((e) => e.group === x.g)?.items.length ?? 0} variations</span>` : ''}</div>`)
          .join('')}</div>`
      : ''
    const exists = Boolean(found)
    const line = exists
      ? p.isNew ? 'Added to this week’s plan. An edit carries on into the weeks after it.' : 'Notes and details for this week. An edit carries on into the weeks after it.'
      : 'Name it to add it to this week’s plan. The rest saves as you go.'
    const field = hasField
      ? `<div class="gfield"><label class="field"><span class="label">Group</span>
          <input class="plain" type="text" value="${esc(typed)}" placeholder="Add to a group" autocomplete="off" spellcheck="false" data-group role="combobox" aria-expanded="${Boolean(menu)}" aria-controls="${o.uid}-groups"${exists ? '' : ' disabled'}></label>
          ${menu}
          <p class="hint">Activities with the same group fold together under its name in the week.</p></div>`
      : ''
    return `<div class="scroller" data-scroller><div class="page">
      <div class="topline"><a href="#" class="back" data-back>${I.left}Back to the week</a><button type="button" class="btn quiet">${I.list}Arrange sections</button></div>
      <p class="type">${exists ? 'Exercise' : 'New exercise'}</p>
      <h1 class="name-h"><span class="name" contenteditable="plaintext-only" role="textbox" aria-label="Name" spellcheck="false" data-name data-placeholder="Name">${esc(a.name)}</span></h1>
      <p class="lede">${line}</p>
      ${field}
      <section class="psec"><h2>This week’s plan</h2><div class="prow">
        <label class="field narrow"><span class="label">Sets</span><input class="plain num" type="text" inputmode="numeric" value="${a.sets}"></label>
        <label class="field narrow"><span class="label">Reps</span><input class="plain num" type="text" inputmode="numeric" value="${(a.chip.match(/× (\d+)/) || [0, 1])[1]}"></label>
        <label class="field times"><span class="label">Times a week</span><input class="plain num" type="text" inputmode="numeric" value="${a.goal}"></label>
      </div><p class="hint">Each variation keeps its own times a week. A group has no goal of its own.</p></section>
      <section class="psec"><h2>Notes</h2><p class="ph">${a.note ? esc(a.note) : 'Add notes'}</p></section>
    </div></div>`
  }

  // ---------------------------------------------------------------------------------------------
  // A frame.

  function mount(el, opts) {
    const o = { view: 'week', q1: 'a', q2: 'd', q3: 'a', q4: 'c', w: 390, h: 844, open: [], still: null, ...opts }
    o.uid = 'ag' + Math.random().toString(36).slice(2, 8)
    o.folded = o.w < 760 || (o.w < 1000 && o.h > o.w)
    const s = { ...seed(), view: o.view, open: new Set(o.open), reorder: false, page: null, back: 'week', kbd: null }
    if (o.view === 'page') {
      // A new activity just named, its Group being typed (question 4, A).
      s.list.unshift({ id: 'ar', name: 'Archer', chip: '2 × 6', sets: 2, goal: 1, from: '2026-12-14', seen: '' })
      s.counts.set('ar', new Map())
      s.page = { id: 'ar', isNew: true, typed: o.still === 'menu' ? 'Pu' : undefined, menu: o.still === 'menu', hi: 0 }
      s.back = 'week'
    }

    const fs = document.createElement('div')
    fs.className = 'fs' + (o.folded ? ' folded' : '') + (o.full ? ' full' : '')
    fs.style.width = o.w + 'px'
    fs.style.height = o.h + 'px'
    fs.dataset.q1 = o.q1
    // The sizes the app takes from the window (main.css): u on a laptop, n on a phone.
    const u = Math.min(1.6, Math.max(0.75, Math.min(o.w / 1280, o.h / 800)))
    const n = Math.min(1.4, Math.max(1, o.w / 600))
    fs.style.setProperty('--u', u + 'px')
    fs.style.setProperty('--n', n + 'px')
    fs.style.setProperty('--fw', o.w + 'px')
    el.replaceChildren(fs)
    const live = document.createElement('p')
    live.className = 'sr'
    live.setAttribute('aria-live', 'polite')

    const sizes = () => {
      const pad = o.folded ? 16 * n : 48 * u
      fs.style.setProperty('--pad', pad + 'px')
      if (o.folded) {
        const col = (o.w - 2 * pad) / 7
        const boxH = Math.min(110, Math.max(48, Math.min(0.19 * o.w, 0.075 * o.h)))
        fs.style.setProperty('--col', col + 'px')
        fs.style.setProperty('--box-h', boxH + 'px')
        fs.style.setProperty('--box', Math.min(128, 0.72 * Math.min(col, boxH)) + 'px')
      } else {
        const nameCol = 320 * u
        const nd = s.view === 'edit' ? 7 : 14
        const col = (o.w - 2 * pad - nameCol) / nd
        const rowH = s.view === 'edit' ? Math.max(76, 100 * u) : Math.max(56, Math.min(82 * u, col * 1.25))
        fs.style.setProperty('--name-col', nameCol + 'px')
        fs.style.setProperty('--col', col + 'px')
        fs.style.setProperty('--row', rowH + 'px')
        fs.style.setProperty('--box', Math.min(128, (s.view === 'edit' ? 0.62 : 0.7) * Math.min(col, rowH)) + 'px')
      }
    }

    const scale = () => fs.getBoundingClientRect().width / o.w || 1
    const motion = () => playAnyway || !reduced()

    // Draw, keeping the scroll, and slide what moved from where it was (none under reduced motion).
    function render(flip = false) {
      // Each block's top, relative to the block it sits in, so a group and its rows move once.
      const tops = () => {
        const m = new Map()
        for (const x of fs.querySelectorAll('[data-k]')) {
          const up = x.parentElement.closest('[data-k]')
          m.set(x.dataset.k, x.getBoundingClientRect().top - (up ? up.getBoundingClientRect().top : 0))
        }
        return m
      }
      const animate = flip && motion()
      const before = animate ? tops() : null
      const sc = fs.querySelector('[data-scroller]')
      const top = sc?.scrollTop ?? 0
      const win = fs.querySelector('.win')
      const left = win ? win.scrollLeft : null
      const focusKey = document.activeElement && fs.contains(document.activeElement) ? focusId(document.activeElement) : null
      sizes()
      fs.classList.toggle('play', playAnyway)
      fs.innerHTML = (s.view === 'week' ? weekView(o, s) : s.view === 'edit' ? editView(o, s) : pageView(o, s)) +
        `<p class="sr" id="${o.uid}-help">${o.q1 === 'b' ? '' : 'Space picks the row up. Up and Down move it. Space puts it down; Escape puts it back.'}</p>`
      fs.append(live)
      const sc2 = fs.querySelector('[data-scroller]')
      if (sc2) sc2.scrollTop = top
      const win2 = fs.querySelector('.win')
      if (win2) win2.scrollLeft = left ?? win2.scrollWidth
      if (focusKey) fs.querySelector(focusKey)?.focus({ preventScroll: true })
      if (s.kbd) fs.querySelector(`[data-blk="${s.kbd.id}"]`)?.classList.add('carried')
      if (animate) {
        const k = scale()
        const after = tops()
        for (const x of fs.querySelectorAll('[data-k]')) {
          const was = before.get(x.dataset.k)
          if (was === undefined) {
            x.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'ease-out' })
            continue
          }
          const dy = (was - after.get(x.dataset.k)) / k
          if (Math.abs(dy) > 0.5)
            x.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' })
        }
      }
      if (o.still === 'onto' && s.view === 'edit') stillOnto()
    }
    const focusId = (a) => {
      if (a.dataset.grip) return `[data-grip="${a.dataset.grip}"]`
      if (a.dataset.step) return `[data-step="${a.dataset.step}"]`
      if (a.dataset.fold) return `[data-fold="${a.dataset.fold}"]`
      if (a.dataset.group !== undefined) return '[data-group]'
      return null
    }

    // ---- The model's moves. ----
    const siblingsOf = (id) => {
      const f = findEntry(s, id)
      return f.parent ? f.parent.items : s.list
    }
    function move(id, to) {
      const list = siblingsOf(id)
      const from = list.findIndex((e) => e.id === id)
      const [it] = list.splice(from, 1)
      list.splice(Math.max(0, Math.min(list.length, to)), 0, it)
    }
    function groupOnto(id, target) {
      const it = s.list.splice(s.list.findIndex((e) => e.id === id), 1)[0]
      const t = s.list.find((e) => e.id === target)
      if (t.group) t.items.unshift(it) // new at the top (decided)
      else {
        const g = { id: 'g-' + t.id, group: t.name, items: [it, t] }
        s.list.splice(s.list.indexOf(t), 1, g)
      }
      const g = s.list.find((e) => e.group && e.items.includes(it))
      s.open.add(g.id)
      live.textContent = `${it.name} is in ${g.group} now.`
    }
    function setGroup(id, name) {
      const f = findEntry(s, id)
      if (!f) return
      const it = f.entry
      const now = f.parent?.group ?? ''
      name = name.trim()
      if (name.toLowerCase() === now.toLowerCase()) return
      // Out of where it is.
      let at = 0
      if (f.parent) {
        f.parent.items.splice(f.parent.items.indexOf(it), 1)
        at = s.list.indexOf(f.parent) + 1
        if (!f.parent.items.length) { at -= 1; s.list.splice(at, 1) }
      } else {
        at = s.list.indexOf(it)
        s.list.splice(at, 1)
      }
      // Into its group, at the top (new at the top, decided), or back into the list.
      if (!name) { s.list.splice(at, 0, it); return }
      const g = s.list.find((e) => e.group && e.group.toLowerCase() === name.toLowerCase())
      if (g) { g.items.unshift(it); s.open.add(g.id); return }
      const ng = { id: 'g-' + it.id, group: name, items: [it] }
      s.list.splice(at, 0, ng)
      s.open.add(ng.id)
    }

    // ---- Presses. ----
    fs.addEventListener('click', (e) => {
      const t = e.target
      if (dragged) { e.preventDefault(); return }
      const fold = t.closest('[data-fold], [data-fold-row]')
      if (fold && !t.closest('.grip, .mv, .bx') && !s.reorder) {
        const id = fold.dataset.fold || fold.dataset.foldRow
        if (s.open.has(id)) s.open.delete(id)
        else s.open.add(id)
        render(true)
        return
      }
      const bx = t.closest('[data-box]')
      if (bx) {
        const [id, k] = bx.dataset.box.split('|')
        const a = findEntry(s, id).entry
        const m = s.counts.get(id)
        if (!a.sets) {
          // No sets: great, partial, missed, empty.
          const next = { undefined: 'g', g: 'p', p: 'x', x: undefined }[m.get(k)]
          if (next) m.set(k, next)
          else m.delete(k)
        } else {
          const c = (m.get(k) ?? 0) + 1
          if (c > a.sets) m.delete(k)
          else m.set(k, c)
        }
        render()
        return
      }
      const step = t.closest('[data-step]')
      if (step) {
        const [id, way] = step.dataset.step.split('|')
        const list = siblingsOf(id)
        const i = list.findIndex((x) => x.id === id)
        move(id, i + Number(way))
        live.textContent = `${labelOf(id)}, ${i + Number(way) + 1} of ${list.length}.`
        render(true)
        const again = fs.querySelector(`[data-step="${id}|${way}"]`)
        ;(again && !again.disabled ? again : fs.querySelector(`[data-step="${id}|${-way}"]`))?.focus({ preventScroll: true })
        return
      }
      if (t.closest('[data-reorder]')) { s.reorder = !s.reorder; render(); return }
      const pg = t.closest('[data-open-page]')
      if (pg) {
        e.preventDefault()
        s.back = s.view
        s.page = { id: pg.dataset.openPage, isNew: false }
        s.view = 'page'
        render()
        return
      }
      if (t.closest('[data-add]')) {
        s.back = s.view
        s.page = { id: null, isNew: true }
        s.view = 'page'
        render()
        fs.querySelector('[data-name]')?.focus()
        return
      }
      if (t.closest('[data-back]')) {
        e.preventDefault()
        commitName()
        s.view = s.back
        s.page = null
        render()
        return
      }
      const pick = t.closest('[data-pick]')
      if (pick) {
        setGroup(s.page.id, pick.dataset.pick)
        s.page.typed = undefined
        s.page.menu = false
        live.textContent = `${labelOf(s.page.id)} is in ${pick.dataset.pick} now.`
        render()
        return
      }
      if (s.view === 'page' && s.page.menu && !t.closest('.gfield')) { s.page.menu = false; render() }
      if (t.closest('a[href="#"]')) e.preventDefault()
    })
    const labelOf = (id) => {
      const f = findEntry(s, id)
      return f ? f.entry.name || f.entry.group : ''
    }

    // The name on the activity page: Enter or a click away adds a new one, at the top (K259).
    function commitName() {
      if (s.view !== 'page') return
      const el = fs.querySelector('[data-name]')
      const name = el?.textContent.trim()
      if (!name) return
      if (s.page.id) { findEntry(s, s.page.id).entry.name = name; return }
      const id = 'n' + Math.random().toString(36).slice(2, 6)
      s.list.unshift({ id, name, chip: '1 × 1', sets: 1, goal: 3, from: key(mondayOf(TODAY)), seen: '' })
      s.counts.set(id, new Map())
      s.page.id = id
      live.textContent = `${name} added at the top of the list.`
    }
    fs.addEventListener('focusout', (e) => {
      if (e.target.matches?.('[data-name]') && s.view === 'page' && !s.page.id) { commitName(); render() }
      if (e.target.matches?.('[data-group]') && s.view === 'page') {
        // A click on the menu keeps it; anything else saves what was typed.
        setTimeout(() => {
          if (!s.page || fs.contains(document.activeElement) && document.activeElement.matches('[data-group]')) return
          if (s.page.typed !== undefined && !s.page.menuClick) { setGroup(s.page.id, s.page.typed); s.page.typed = undefined; s.page.menu = false; render() }
        }, 150)
      }
    })
    fs.addEventListener('input', (e) => {
      if (e.target.matches('[data-group]')) {
        s.page.typed = e.target.value
        s.page.menu = true
        s.page.hi = 0
        const pos = e.target.selectionStart
        render()
        const inp = fs.querySelector('[data-group]')
        inp.focus({ preventScroll: true })
        inp.setSelectionRange(pos, pos)
      }
    })
    fs.addEventListener('focusin', (e) => {
      if (e.target.matches('[data-group]') && !s.page.menu) {
        s.page.menu = true
        s.page.typed = e.target.value
        render()
        const inp = fs.querySelector('[data-group]')
        inp.focus({ preventScroll: true })
        inp.setSelectionRange(inp.value.length, inp.value.length)
      }
    })
    fs.addEventListener('pointerdown', (e) => { if (s.page && e.target.closest('[data-pick]')) s.page.menuClick = true })
    fs.addEventListener('pointerup', () => { if (s.page) setTimeout(() => { if (s.page) s.page.menuClick = false }, 200) })

    // ---- Keys: a heading folds, a grip carries its row (question 1), the group menu. ----
    fs.addEventListener('keydown', (e) => {
      const t = e.target
      if (t.matches('[data-name]') && e.key === 'Enter') { e.preventDefault(); t.blur(); return }
      if (t.matches('[data-group]')) {
        const opts = [...fs.querySelectorAll('[data-pick]')]
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          s.page.menu = true
          s.page.hi = Math.max(0, Math.min(opts.length - 1, (s.page.hi ?? 0) + (e.key === 'ArrowDown' ? 1 : -1)))
          render()
          fs.querySelector('[data-group]').focus({ preventScroll: true })
        } else if (e.key === 'Enter') {
          e.preventDefault()
          const pick = opts[s.page.hi ?? 0]?.dataset.pick ?? t.value
          setGroup(s.page.id, pick)
          s.page.typed = undefined
          s.page.menu = false
          render()
          fs.querySelector('[data-group]').focus({ preventScroll: true })
        } else if (e.key === 'Escape') {
          s.page.typed = undefined
          s.page.menu = false
          render()
        }
        return
      }
      if (t.dataset.fold && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        const id = t.dataset.fold
        if (s.open.has(id)) s.open.delete(id)
        else s.open.add(id)
        render(true)
        return
      }
      const grip = t.closest('[data-grip]')
      if (!grip) return
      const id = grip.dataset.grip
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        if (s.kbd?.id === id) { s.kbd = null; live.textContent = `${labelOf(id)} put down.`; render(); return }
        const list = siblingsOf(id)
        s.kbd = { id, from: list.findIndex((x) => x.id === id) }
        live.textContent = `${labelOf(id)} picked up, ${s.kbd.from + 1} of ${list.length}. Up and Down move it.`
        render()
        return
      }
      if (!s.kbd || s.kbd.id !== id) return
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        const list = siblingsOf(id)
        const i = list.findIndex((x) => x.id === id)
        const to = i + (e.key === 'ArrowUp' ? -1 : 1)
        if (to < 0 || to >= list.length) return
        move(id, to)
        live.textContent = `${labelOf(id)}, ${to + 1} of ${list.length}.`
        render(true)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        move(id, s.kbd.from)
        s.kbd = null
        live.textContent = `${labelOf(id)} put back.`
        render(true)
      }
    })
    // ---- Drag (question 1, A and C; question 4, B and C onto another row). ----
    let dragged = false
    fs.addEventListener('pointerdown', (e) => {
      const grip = e.target.closest('[data-grip]')
      if (!grip || e.button > 0) return
      const blk = fs.querySelector(`[data-blk="${grip.dataset.grip}"]`)
      if (!blk) return
      e.preventDefault()
      startDrag(e, grip, blk)
    })

    function startDrag(e, grip, blk) {
      const k = scale()
      const sc = fs.querySelector('[data-scroller]')
      const sibs = [...blk.parentElement.children].filter((x) => x.dataset.blk)
      const from = sibs.indexOf(blk)
      const top0 = sc.scrollTop
      const rects = sibs.map((x) => { const r = x.getBoundingClientRect(); return { top: r.top, h: r.height } })
      const h = rects[from].h
      const y0 = e.clientY
      const canOnto = o.q4 !== 'a' && s.view === 'edit' && !blk.classList.contains('grp') && blk.parentElement.classList.contains('list')
      let to = from
      let onto = null
      let lastY = y0
      let started = false
      let raf = 0
      grip.setPointerCapture?.(e.pointerId)

      const update = () => {
        const scroll = (sc.scrollTop - top0) * k
        const dy = lastY - y0 + scroll
        if (!started && Math.abs(dy) < 4) return
        if (!started) { started = true; dragged = true; blk.classList.add('lifted'); fs.classList.add('dragging') }
        blk.style.transform = `translateY(${dy / k}px)`
        const mid = rects[from].top + h / 2 + dy
        // Onto another top-level row (question 4, B and C): its middle half.
        onto = null
        if (canOnto)
          sibs.forEach((x, i) => {
            if (i === from) return
            const r = rects[i]
            const y = lastY + scroll
            if (y > r.top + r.h * 0.25 && y < r.top + r.h * 0.75) onto = x
          })
        to = from
        if (!onto) {
          to = 0
          sibs.forEach((x, i) => { if (i !== from && rects[i].top + rects[i].h / 2 < mid) to++ })
        }
        sibs.forEach((x, i) => {
          if (i === from) return
          let shift = 0
          if (!onto && from < i && i <= to) shift = -h
          if (!onto && to <= i && i < from) shift = h
          x.style.transform = shift ? `translateY(${shift / k}px)` : ''
          x.classList.toggle('onto', x === onto)
        })
        blk.classList.toggle('over', Boolean(onto))
        const tag = fs.querySelector('.onto-tag')
        if (onto) {
          const label = onto.classList.contains('grp') ? `Add to ${labelOf(onto.dataset.blk)}` : `Group with ${labelOf(onto.dataset.blk)}`
          if (tag) tag.textContent = label
          else blk.insertAdjacentHTML('beforeend', `<span class="onto-tag">${esc(label)}</span>`)
        } else tag?.remove()
      }
      // Near the window's top or foot, the page scrolls under the row being carried.
      const edge = () => {
        const r = sc.getBoundingClientRect()
        const zone = 56 * k
        if (lastY < r.top + zone) sc.scrollTop -= 8
        else if (lastY > r.bottom - zone) sc.scrollTop += 8
        update()
        raf = requestAnimationFrame(edge)
      }
      const onMove = (ev) => { lastY = ev.clientY; update() }
      const end = (ev, cancel) => {
        cancelAnimationFrame(raf)
        removeEventListener('pointermove', onMove)
        removeEventListener('pointerup', onUp)
        removeEventListener('pointercancel', onCancel)
        removeEventListener('keydown', onKey, true)
        fs.classList.remove('dragging')
        if (!started) return
        const id = blk.dataset.blk
        if (!cancel && onto) groupOnto(id, onto.dataset.blk)
        else if (!cancel && to !== from) {
          move(id, to)
          live.textContent = `${labelOf(id)}, ${to + 1} of ${sibs.length}.`
        }
        // The rows are where they land already; settle the carried one into its place.
        const landed = blk.getBoundingClientRect().top
        render()
        const now = fs.querySelector(`[data-blk="${id}"]`)
        if (now && motion() && !onto) {
          const dy = (landed - now.getBoundingClientRect().top) / k
          now.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' })
        }
        setTimeout(() => { dragged = false }, 0)
      }
      const onUp = (ev) => end(ev, false)
      const onCancel = (ev) => end(ev, true)
      const onKey = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); end(ev, true) } }
      addEventListener('pointermove', onMove)
      addEventListener('pointerup', onUp)
      addEventListener('pointercancel', onCancel)
      addEventListener('keydown', onKey, true)
      raf = requestAnimationFrame(edge)
    }

    // Question 4, B: the page's still shows Club swings carried onto Deep Squats.
    function stillOnto() {
      const blk = fs.querySelector('[data-blk="cs"]')
      const target = fs.querySelector('[data-blk="ds"]')
      if (!blk || !target) return
      const dy = target.offsetTop - blk.offsetTop + target.offsetHeight * 0.35
      blk.classList.add('lifted', 'over')
      blk.style.transform = `translateY(${dy}px)`
      target.classList.add('onto')
      blk.insertAdjacentHTML('beforeend', `<span class="onto-tag">Group with Deep Squats</span>`)
      o.still = null
    }

    const fit = () => {
      if (o.full) return
      const k = el.clientWidth / o.w
      fs.style.transform = `scale(${k})`
      el.style.height = o.h * k + 'px'
    }
    new ResizeObserver(fit).observe(el)
    fit()
    render()
    const f = { el, fs, o, s, redraw: () => render() }
    frames.add(f)
    return f
  }

  window.AG = {
    mount,
    setPlayAnyway(v) {
      playAnyway = Boolean(v)
      for (const f of frames) f.fs.classList.toggle('play', playAnyway)
    },
  }
})()

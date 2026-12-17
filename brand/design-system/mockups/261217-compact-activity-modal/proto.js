// A compact activity modal (round 5 of the week's icons): the activity's modal over the week,
// drawn from one description. Built on the drawing code of 261217-modals-and-fields.
//
// CM.mount(el, cfg) draws one window into `el` (a .device) at its real size, scaled down to the
// element's width. cfg:
//   shape    'laptop' (1280 × 800) | 'phone' (390 × 844)
//   modal    null | 'item' (Squats, in the week, with its Work and Recent weeks) | 'new' (a new
//            exercise, its name not typed yet)
//   look     'today' (the app as built: ItemPage.vue, PlanFields.vue, PageDialog.vue, K319–K321) |
//            'next' (the compact modal, with q1–q3)
//   q1       how the sections are told apart: 'a' tiles | 'b' dividers | 'c' header bands
//   q2       the plan's numbers: 'a' a table | 'b' a sentence
//   q3       the layout and Arrange sections: 'a' two columns, two lists | 'b' one column |
//            'c' the plan on the left, the rest one list on the right
//   arrange  draw the modal while arranging its sections
//   cols     the sections in each column ({ left: [...], right: [...] }); one column reads left
//            then right
//   hidden   the sections hidden
//   order    today's order (look 'today'), the default plan, notes, details, history
//   scroll   how far the modal's body is scrolled, in pixels
//   unroll   draw the modal's panel alone at its whole height, with no window round it
//   live     presses work (try.html)
//
// After drawing, a laptop modal is measured: el.dataset.need is the height its content needs
// (head and body), el.dataset.avail the most the window gives it (800 less the inset above and
// below). A 'measured' event follows on el. Today is Thursday 17 December 2026, Week 51.
// Nothing here is the app's code.
;(() => {
  const ic = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  // Lucide's shapes.
  const I = {
    edit: ic('<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>'),
    work: ic('<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>'),
    plus: ic('<path d="M5 12h14"/><path d="M12 5v14"/>'),
    x: ic('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    trash: ic('<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
    down: ic('<path d="m6 9 6 6 6-6"/>'),
    list: ic('<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>'),
    check: ic('<path d="M20 6 9 17l-5-5"/>'),
    up: ic('<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>'),
    dn: ic('<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>'),
    toR: ic('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
    toL: ic('<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>'),
  }
  const BOX = `<svg class="bxsvg" viewBox="-4.8 -4.8 45.6 45.6" aria-hidden="true"><path d="M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z"/></svg>`
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const SIZE = { laptop: [1280, 800], phone: [390, 844] }
  // The modal's width on a laptop: today's Page size (K319), and the compact one by Q3.
  const WIDTH = { today: 960, a: 960, b: 720, c: 960 }
  const INSET = 48
  const TITLES = { plan: 'This week’s plan', notes: 'Notes', details: 'Details', history: 'Recent weeks' }

  // Strength, Week 51: each row's sets a day and the sets counted Mon to Thu.
  const ROWS = [
    { name: 'Upper body', group: 'Push-ups · Pull-ups', chips: [], sets: 2, n: [2, 1, 1, 1] },
    { name: 'Squats', chips: ['3 × 15', '16 kg'], sets: 3, n: [3, 3, 3, 0] },
    { name: 'Plank', chips: ['3 × 45 s'], sets: 3, n: [3, 2, 0, 3] },
    { name: 'Kettlebell halos', chips: ['8 each side', '12 kg'], sets: 2, n: [0, 0, 2, 0] },
    { name: 'Walking lunges', chips: ['3 × 20 steps'], sets: 3, n: [0, 2, 0, 3] },
    { name: 'Park run', chips: ['Run'], sets: 3, n: [0, 3, 0, 0] },
  ]
  // The two activities: Squats (in the week, its Work and eight recent weeks) and a new one, as
  // John showed it (Weight on In kg with 30 typed).
  const ACT = {
    item: { kind: 'Exercise', name: 'Squats', group: '', sets: '3', reps: '15', times: '4', kg: '16',
      notes: 'Feet shoulder-width apart, the kettlebell held at the chest. Elbows inside the knees at the bottom, then drive up through the heels.',
      equipment: 'Kettlebell', works: '', link: '' },
    new: { kind: 'New exercise', name: '', group: '', sets: '1', reps: '1', times: '3', kg: '30', notes: '', equipment: '', works: '', link: '' },
  }
  const tilt = (r, d) => ((r * 37 + d * 17 + 5) % 15) - 7
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

  function box(row, ri, d) {
    const c = row.n[d] || 0
    const fill = c ? `<span class="fill" style="--t:${tilt(ri, d)}deg"></span><b>${c}</b>` : ''
    return `<span class="bx"${c ? ` data-m="${c >= row.sets ? 'g' : 'p'}"` : ''}>${fill}${BOX}</span>`
  }
  function nameLine(row) {
    const nm = `<span class="nm" data-act="open" role="button" tabindex="0">${row.name}${row.group ? `<span class="chev">${I.down}</span>` : ''}</span>`
    if (row.group) return `${nm}<span class="sub">${row.group}</span>`
    return nm + row.chips.map((c) => `<span class="chip">${c}</span>`).join('')
  }
  /** An IconButton, named for a screen reader. */
  function ib(icon, label, opt = {}) {
    const attrs = [opt.act ? `data-act="${opt.act}"` : '', opt.key ? `data-key="${opt.key}"` : '', opt.off ? 'aria-disabled="true"' : ''].join(' ')
    return `<span class="ib ${opt.cls || ''}" ${attrs} role="button" tabindex="0" aria-label="${label}">${icon}</span>`
  }

  /* ---- The week behind the modal: the band and the WeekGrid on a laptop. ---- */
  function week() {
    const l = ib(I.edit, 'Edit plan') + ib(I.plus, 'Add exercise to Strength', { act: 'add' })
    const band = `<div class="band"><div class="ends l">${l}</div><h1>Week 51</h1><div class="ends r">${ib(I.work, 'Work for Strength')}</div></div>`
    const heads = `<div class="corner"></div>` + DAY.map((d) => `<div class="hd">${d}</div>`).join('')
    const body = ROWS.map((row, ri) => `<div class="lrow"><div class="nmc"><div class="nmw">${nameLine(row)}</div></div>${DAY.map((_, d) => `<div class="c">${box(row, ri, d)}</div>`).join('')}</div>`).join('')
    return `${band}<div class="sec"><div class="shead"><h2 class="stitle">Strength</h2></div><div class="grid"><div class="lhead">${heads}</div>${body}</div></div>`
  }

  /* ---- Shared pieces of the activity. ---- */
  const WEEKS = [['26 Oct', 180], ['2 Nov', 165], ['9 Nov', 180], ['16 Nov', 180], ['23 Nov', 135], ['30 Nov', 180], ['7 Dec', 150], ['14 Dec', 135]]
  function chart() {
    const max = 200
    const plan = 180
    const grid = [200, 100, 0].map((v) => `<div class="gl" style="--y:${v / max}"><span>${v}</span></div>`).join('')
    const cols = WEEKS.map(([w, d], i) => {
      const now = i === WEEKS.length - 1
      return `<div class="col"${now ? ' data-now' : ''}><div class="bars"><span class="done" style="--h:${d / max}"></span><span class="plan" style="--h:${plan / max}"></span></div><span class="wl">${w}</span></div>`
    }).join('')
    return `<div class="chart"><span class="unit">reps</span><div class="plot">${grid}<div class="bcols">${cols}</div></div></div>`
  }
  function work() {
    const legend = `<div class="legend"><span><i class="lp"></i>Planned</span><span><i class="ld"></i>Done</span></div>`
    return `<div class="work"><div class="wk-top"><b class="wk-h">Work</b>${legend}</div><p class="lede">This week: <b>135 reps</b> of 180 reps planned.</p>${chart()}</div>`
  }
  const fromDay = () => `<p class="lede fd">Changes count from today, <b>Thu 17 Dec</b>. <span class="tl">Change day</span></p>`
  // Eight weeks, newest first (RecentWeeks card): the marks Mon to Sun and the count.
  const RECENT = [
    ['This week', [3, 3, 3, 0, 0, 0, 0], '3 of 4', false],
    ['7 Dec', [3, 0, 3, 3, 0, 3, 0], '4 of 4', true],
    ['30 Nov', [3, 3, 0, 3, 0, 3, 0], '4 of 4', true],
    ['23 Nov', [3, 0, 2, 0, 3, 0, 0], '2 of 4', false],
    ['16 Nov', [3, 3, 0, 3, 3, 0, 0], '4 of 4', true],
    ['9 Nov', [0, 3, 3, 0, 3, 3, 0], '4 of 4', true],
    ['2 Nov', [3, 0, 3, 0, 2, 0, 0], '2 of 4', false],
    ['26 Oct', [3, 3, 0, 3, 0, 3, 0], '4 of 4', true],
  ]
  function recent(isNew) {
    if (isNew) return `<p class="lede">Nothing marked yet. Each week’s marks show here.</p>`
    const rows = RECENT.map(([w, d, c, met], i) => `<li${i === 0 ? ' data-now' : ''}><span class="rwd">${w}</span><span class="rwb">${d.map((_, j) => box({ n: d, sets: 3 }, 9 + i, j)).join('')}</span><span class="rwc"${met ? ' data-met' : ''}>${c}</span></li>`).join('')
    return `<div class="rw"><p class="lede">You met the goal in <span class="ink">five of the last eight weeks</span>.</p><ol>${rows}</ol></div>`
  }
  const seg = (items, on, cls = '') => `<span class="seg ${cls}" role="group">${items.map((t, i) => `<span${i === on ? ' data-on' : ''} role="button" tabindex="0" data-act="seg">${t}</span>`).join('')}</span>`

  /* ======================= Today: the modal as built (K319–K321). ======================= */
  // A field as words, plain (K262): its value, or its hint in ink-secondary.
  const tx = (v, ph, cls = '') => (v ? `<span class="tx ${cls}">${esc(v)}</span>` : `<span class="tx ph ${cls}">${ph}</span>`)
  const kv = (k, v) => `<div class="kv"><span class="k">${k}</span><span class="v">${v}</span></div>`

  function todayPlan(o, a, isNew) {
    // PlanFields in the label column: one field to a line, each at least the control's height.
    const kg = `<span class="t-kg"><span class="tx">${a.kg}</span><span>kg</span></span>`
    const fields = [
      kv('Sets', tx(a.sets)), kv('Reps', tx(a.reps)), kv('Times a week', tx(a.times)),
      kv('Measure', seg(['Reps', 'Time', 'Steps', 'Run'], 0, 'measure')), kv('Sides', seg(['Per set', 'Each side'], 0)),
      kv('Weight', `<span class="t-wt">${seg(['Bodyweight', 'In kg'], 1)}${kg}</span>`),
    ].join('')
    const left = `<div class="t-body"><div class="kvs">${fields}</div>${isNew ? '' : fromDay()}</div>`
    if (isNew) return left
    return `<div class="t-split">${left}${work()}</div>`
  }
  function todaySection(o, key, a, isNew) {
    let body
    if (key === 'plan') body = todayPlan(o, a, isNew)
    else if (key === 'notes') body = a.notes ? `<p class="note">${esc(a.notes)}</p>` : tx('', 'Add notes')
    else if (key === 'details') body = `<div class="kvs det">${[['Equipment', a.equipment, 'Add equipment'], ['Muscle groups', a.works, 'Add muscle groups'], ['Link', a.link, 'Add a link']].map(([k, v, ph]) => kv(k, tx(v, ph, 'cut'))).join('')}</div>`
    else if (key === 'history') body = recent(isNew)
    else body = `<span class="btn">${I.trash}Remove from this week on</span>`
    const h = key === 'remove' ? 'Remove' : TITLES[key]
    return `<section class="t-sec"><h2>${h}</h2><div class="t-body">${body}</div></section>`
  }
  /** sectionRows (src/lib/itemPage.ts, K320): two to a row; a full one alone; wide beside a half. */
  function sectionRows(list) {
    const rows = []
    let i = 0
    while (i < list.length) {
      const [a, sa] = list[i]
      const next = list[i + 1]
      if (sa === 'full' || !next || next[1] === 'full' || (sa === 'wide' && next[1] === 'wide')) {
        rows.push({ cols: 'one', keys: [a] })
        i += 1
        continue
      }
      const cols = sa === 'wide' ? 'wide-first' : next[1] === 'wide' ? 'wide-last' : 'halves'
      rows.push({ cols, keys: [a, next[0]] })
      i += 2
    }
    return rows
  }
  function todayItem(o, kind) {
    const a = ACT[kind]
    const isNew = kind === 'new'
    const name = isNew ? `<span class="tf ph">Name</span><i class="caret"></i>` : `<span class="tf">${a.name}</span>`
    const lede = isNew ? `<p class="t-lede">Name it to add it to this week’s plan. The rest saves as you go.</p>` : ''
    // The Group field's input is the plain field's 16px (text-base), not the page's 19px.
    const group = `<div class="kv t-group"><span class="k">Group</span><span class="v">${tx(a.group, 'Add to a group', 'small')}</span></div>`
    const order = o.order || ['plan', 'notes', 'details', 'history']
    const sizeOf = (k) => (k !== 'plan' ? 'half' : isNew ? 'wide' : 'full')
    const list = [...order.map((k) => [k, sizeOf(k)]), ...(isNew ? [] : [['remove', 'half']])]
    const rows = sectionRows(list).map((r) => `<div class="t-row" data-cols="${r.cols}">${r.keys.map((k) => todaySection(o, k, a, isNew)).join('')}</div>`).join('')
    // On a laptop the kind is the modal's title, in its head; on a phone it leads the body.
    const phone = o.shape === 'phone'
    const head = `<div class="m-head">${phone ? '' : `<p class="m-kind">${a.kind}</p>`}<span class="sp"></span><span class="arrange" role="button" tabindex="0">${I.list}Arrange sections</span>${ib(I.x, 'Close', { cls: 'close', act: 'close' })}</div>`
    const body = `<div class="m-body">${phone ? `<p class="m-kind">${a.kind}</p>` : ''}<h1 class="t-title">${name}</h1>${lede}${group}${rows}</div>`
    return { head, body }
  }

  /* ======================= Next: the compact modal (Q1–Q3). ======================= */
  /** A number in a visible box (Q2): an input, so try.html can type in it. */
  const num = (v, label, cls = '') => `<input class="nbox ${cls}" value="${esc(v)}" inputmode="numeric" maxlength="3" aria-label="${label}">`
  /** Weight's kg number: a box set right after In kg, with "kg" inside it as its suffix. */
  const kgBox = (v) => `<span class="kgbox"><input value="${esc(v)}" inputmode="decimal" maxlength="5" placeholder="0" aria-label="Weight in kg"><span class="sfx" aria-hidden="true">kg</span></span>`
  function weightCtl(a, inKg) {
    return `<span class="wt">${seg(['Bodyweight', 'In kg'], inKg ? 1 : 0, 'weight')}${inKg ? kgBox(a.kg) : ''}</span>`
  }
  function planNext(o, a) {
    const st = o.state || {}
    const measure = st.measure ?? 0
    const amount = ['Reps', 'Seconds', 'Steps', 'Reps'][measure]
    const inKg = st.inKg ?? true
    const measureSeg = seg(['Reps', 'Time', 'Steps', 'Run'], measure, 'measure')
    const sidesSeg = seg(['Per set', 'Each side'], st.sides ?? 0, 'sides')
    if (o.q2 === 'b') {
      // B: one bordered group, the numbers as a sentence, the choices on the lines under it.
      const unit = ['reps', 'seconds', 'steps', 'reps'][measure]
      return `<div class="psent" role="group" aria-label="The plan">
        <p class="pline nums"><span class="np">${num(a.sets, 'Sets')}sets of</span><span class="np">${num(a.reps, amount)}${unit},</span><span class="np">${num(a.times, 'Times a week')}times a week</span></p>
        <p class="pline"><span class="pk">Measure</span>${measureSeg}</p>
        <p class="pline"><span class="pk">Sides</span>${sidesSeg}</p>
        <p class="pline"><span class="pk">Weight</span>${weightCtl(a, inKg)}</p></div>`
    }
    // A: a table, its labels over one row of boxes; the choices under it in the label column.
    const table = `<div class="ptab" role="table" aria-label="Sets, ${amount.toLowerCase()} and times a week">
      <div class="ptr hd" role="row"><span role="columnheader">Sets</span><span role="columnheader">${amount}</span><span role="columnheader">Times a week</span></div>
      <div class="ptr" role="row"><span role="cell">${num(a.sets, 'Sets')}</span><span role="cell">${num(a.reps, amount)}</span><span role="cell">${num(a.times, 'Times a week')}</span></div></div>`
    const lines = [['Measure', measureSeg], ['Sides', sidesSeg], ['Weight', weightCtl(a, inKg)]]
    return `${table}<div class="nkvs">${lines.map(([k, v]) => `<div class="nkv"><span class="nk">${k}</span><span class="nv">${v}</span></div>`).join('')}</div>`
  }
  const ntx = (v, ph) => (v ? `<span class="ntx">${esc(v)}</span>` : `<span class="ntx ph">${ph}</span>`)
  function nextSection(o, key, a, isNew) {
    let body
    if (key === 'plan') {
      const fields = `<div class="pf">${planNext(o, a)}${isNew ? '' : fromDay()}</div>`
      body = isNew ? fields : `<div class="psplit">${fields}${work()}</div>`
    } else if (key === 'notes') body = a.notes ? `<p class="note">${esc(a.notes)}</p>` : `<p class="ntx ph">Add notes</p>`
    else if (key === 'details') body = `<div class="nkvs">${[['Equipment', a.equipment, 'Add equipment'], ['Muscle groups', a.works, 'Add muscle groups'], ['Link', a.link, 'Add a link']].map(([k, v, ph]) => `<div class="nkv w"><span class="nk">${k}</span><span class="nv">${ntx(v, ph)}</span></div>`).join('')}</div>`
    else body = recent(isNew)
    return `<section class="n-sec" data-key="${key}"><h2>${TITLES[key]}</h2><div class="n-body">${body}</div></section>`
  }
  const removeBtn = () => `<span class="btn n-remove" role="button" tabindex="0">${I.trash}Remove from this week on</span>`
  const DEFAULT_COLS = { left: ['plan'], right: ['notes', 'details', 'history'] }

  /** A Switch, "Show", for arranging. */
  const sw = (on, key) => `<span class="swl"><span class="sw"${on ? ' data-on' : ''} role="switch" aria-checked="${on}" aria-label="Show ${TITLES[key]}" tabindex="0" data-act="show" data-key="${key}"><i></i></span><span class="swt" aria-hidden="true">Show</span></span>`
  function arrangeRow(o, key, i, list, col) {
    const hidden = (o.hidden || []).includes(key)
    let moves = ''
    const pinned = o.q3 === 'c' && key === 'plan'
    if (!pinned) {
      moves = ib(I.up, `Move ${TITLES[key]} up`, { act: 'up', key, off: i === 0 }) + ib(I.dn, `Move ${TITLES[key]} down`, { act: 'down', key, off: i === list.length - 1 })
      if (o.q3 === 'a') moves += col === 'left' ? ib(I.toR, `Move ${TITLES[key]} to the right column`, { act: 'across', key }) : ib(I.toL, `Move ${TITLES[key]} to the left column`, { act: 'across', key })
    }
    return `<section class="n-sec ar"${hidden ? ' data-hidden' : ''}><div class="ar-row"><h2>${TITLES[key]}</h2>${sw(!hidden, key)}<span class="ar-moves">${moves}</span></div></section>`
  }
  function arrangeBody(o) {
    const cols = o.cols || DEFAULT_COLS
    const line = `<p class="lede ar-line">Choose which sections every exercise page shows, and their order.</p>`
    const list = (keys, col) => keys.map((k, i) => arrangeRow(o, k, i, keys, col)).join('')
    if (o.q3 === 'b') {
      const all = [...cols.left, ...cols.right]
      return `${line}<div class="n-col">${list(all, 'one')}</div>`
    }
    const capL = o.q3 === 'c' ? 'Left column: the plan, always' : 'Left column, top to bottom'
    const capR = o.q3 === 'c' ? 'Right column, top to bottom' : 'Right column, top to bottom'
    return `${line}<div class="n-cols"><div class="n-col"><p class="ar-cap">${capL}</p>${list(cols.left, 'left')}</div><div class="n-col"><p class="ar-cap">${capR}</p>${list(cols.right, 'right')}</div></div>`
  }
  function nextItem(o, kind) {
    const a = ACT[kind]
    const isNew = kind === 'new'
    const phone = o.shape === 'phone'
    const name = isNew ? `<span class="tf ph">Name</span><i class="caret"></i>` : `<span class="tf">${a.name}</span>`
    const arrange = o.arrange
      ? `<span class="arrange on" role="button" tabindex="0" data-act="arrange">${I.check}Done</span>`
      : `<span class="arrange" role="button" tabindex="0" data-act="arrange">${I.list}Arrange sections</span>`
    const close = ib(I.x, 'Close', { cls: 'close', act: 'close' })
    // The name in the head on a laptop, under its kind, so it stays as the body scrolls; on a phone
    // the head keeps Arrange sections and ×, and the kind and name lead the body, as today.
    // Group (K280) beside the name on a laptop, under it on a phone: its label, then its words.
    const group = `<div class="nkv w n-group"><span class="nk">Group</span><span class="nv">${ntx(a.group, 'Add to a group')}</span></div>`
    const titleBlock = `<div class="n-titles"><p class="m-kind">${a.kind}</p><h1 class="n-title">${name}</h1></div>`
    const head = phone
      ? `<div class="m-head"><span class="sp"></span>${arrange}${close}</div>`
      : `<div class="m-head n-head">${titleBlock}${group}<span class="sp"></span>${arrange}${close}</div>`
    let content
    if (o.arrange) content = arrangeBody(o)
    else {
      const cols = o.cols || DEFAULT_COLS
      const hidden = o.hidden || []
      const show = (keys) => keys.filter((k) => !hidden.includes(k) || (isNew && k === 'plan'))
      const sec = (k) => nextSection(o, k, a, isNew)
      const rm = isNew ? '' : removeBtn()
      if (o.q3 === 'b' || phone) {
        content = `${phone ? group : ''}<div class="n-col">${show([...cols.left, ...cols.right]).map(sec).join('')}${rm}</div>`
      } else {
        content = `<div class="n-cols"><div class="n-col">${show(cols.left).map(sec).join('')}${rm}</div><div class="n-col">${show(cols.right).map(sec).join('')}</div></div>`
      }
    }
    const body = `<div class="m-body">${phone ? titleBlock : ''}${content}</div>`
    return { head, body }
  }

  /* ---- The modal on a laptop, the full-screen sheet on a phone. ---- */
  function overlay(o) {
    if (!o.modal) return ''
    const kind = o.modal
    const label = ACT[kind].kind
    const { head, body } = o.look === 'today' ? todayItem(o, kind) : nextItem(o, kind)
    const attrs = `data-look="${o.look}" data-q1="${o.q1}" data-q2="${o.q2}" data-q3="${o.q3}"${o.arrange ? ' data-arranging' : ''}`
    if (o.shape === 'phone') return `<div class="sheet${o.unroll ? ' un' : ''}" role="dialog" aria-modal="true" aria-label="${label}" ${attrs}>${head}${body}</div>`
    const w = o.look === 'today' ? WIDTH.today : WIDTH[o.q3]
    const dlg = `<div class="dlg${o.look === 'today' ? ' tall' : ''}${o.unroll ? ' un' : ''}" role="dialog" aria-modal="true" aria-label="${label}" ${attrs} style="--w:${w}px">${head}${body}</div>`
    return o.unroll ? dlg : `<div class="scrim" data-act="close"></div>${dlg}`
  }

  function draw(o) {
    if (o.unroll) return overlay(o)
    if (o.shape === 'phone') return o.modal ? overlay(o) : `<div class="stand"><span class="btn" data-act="open" role="button" tabindex="0">Open Squats’ page</span><span class="btn" data-act="add" role="button" tabindex="0">Open a new exercise</span></div>`
    return `${week()}${overlay(o)}`
  }

  const DEFAULTS = {
    shape: 'laptop', modal: 'item', look: 'next', q1: 'a', q2: 'a', q3: 'a', arrange: false,
    cols: null, hidden: [], order: null, scroll: 0, unroll: false, live: false, state: null,
  }

  function measure(el, fs, o) {
    const dlg = fs.querySelector('.dlg, .sheet')
    if (!dlg) return
    const body = dlg.querySelector('.m-body')
    // What the content needs: the panel as drawn (its head and borders), with the body at its
    // whole height rather than the part that shows (it scrolls inside).
    const need = Math.round(dlg.offsetHeight - body.clientHeight + body.scrollHeight)
    const avail = o.shape === 'phone' ? 844 : 800 - 2 * INSET
    el.dataset.need = String(need)
    el.dataset.avail = String(avail)
    el.dispatchEvent(new CustomEvent('measured', { detail: { need, avail } }))
  }

  function mount(el, cfg) {
    const o = { ...DEFAULTS, ...cfg }
    const [w0, h0] = SIZE[o.shape]
    const w = o.unroll ? (o.shape === 'phone' ? 390 : o.look === 'today' ? WIDTH.today : WIDTH[o.q3]) : w0
    let h = o.unroll ? 400 : h0
    const fs = document.createElement('div')
    fs.className = 'fs'
    Object.assign(fs.dataset, { shape: o.shape })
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
    if (!el.__ro) {
      el.__ro = new ResizeObserver(() => el.__fit?.())
      el.__ro.observe(el)
    }
    el.__fit = fit
    const after = () => {
      if (!fs.isConnected) return
      if (o.unroll) {
        h = fs.firstElementChild.offsetHeight
        fs.style.height = `${h}px`
        fit()
      }
      const body = fs.querySelector('.m-body')
      if (body && o.scroll) body.scrollTop = o.scroll
      measure(el, fs, o)
    }
    // Measured once the fonts are in, and again a moment later in case they arrive late.
    if (document.fonts?.ready) document.fonts.ready.then(after)
    else after()
    setTimeout(after, 600)
    if (o.live) live(el, fs, o, cfg)
  }

  /** try.html: + and a row's name open the modal; ×, Escape and the scrim close it; Arrange
   * sections arranges, its moves and Show work; the choices switch. */
  function live(el, fs, o, cfg) {
    el.__cfg = { ...cfg, modal: o.modal }
    const again = (patch) => mount(el, { ...el.__cfg, ...patch })
    const cols = () => {
      const c = o.cols || DEFAULT_COLS
      return { left: [...c.left], right: [...c.right] }
    }
    fs.addEventListener('click', (ev) => {
      const t = ev.target.closest('[data-act]')
      if (!t || t.getAttribute('aria-disabled') === 'true') return
      const act = t.dataset.act
      const key = t.dataset.key
      if (act === 'add') again({ modal: 'new', arrange: false })
      else if (act === 'open') again({ modal: 'item', arrange: false })
      else if (act === 'close') again({ modal: null, arrange: false })
      else if (act === 'arrange') again({ arrange: !o.arrange })
      else if (act === 'show') {
        const hidden = new Set(o.hidden || [])
        if (hidden.has(key)) hidden.delete(key)
        else hidden.add(key)
        again({ hidden: [...hidden] })
      } else if (act === 'up' || act === 'down') {
        const c = cols()
        const d = act === 'up' ? -1 : 1
        if (o.q3 === 'b') {
          const all = [...c.left, ...c.right]
          const i = all.indexOf(key)
          ;[all[i], all[i + d]] = [all[i + d], all[i]]
          // One column: the list is the order; the laptop's two columns aren't drawn.
          again({ cols: { left: all.slice(0, c.left.length), right: all.slice(c.left.length) } })
          return
        }
        const side = c.left.includes(key) ? c.left : c.right
        const i = side.indexOf(key)
        ;[side[i], side[i + d]] = [side[i + d], side[i]]
        again({ cols: c })
      } else if (act === 'across') {
        const c = cols()
        const from = c.left.includes(key) ? c.left : c.right
        const to = from === c.left ? c.right : c.left
        from.splice(from.indexOf(key), 1)
        to.push(key)
        again({ cols: c })
      } else if (act === 'seg') {
        const g = t.parentElement
        const i = [...g.children].indexOf(t)
        const st = { ...o.state }
        if (g.classList.contains('measure')) st.measure = i
        else if (g.classList.contains('sides')) st.sides = i
        else if (g.classList.contains('weight')) st.inKg = i === 1
        else {
          for (const s of g.children) s.toggleAttribute('data-on', s === t)
          return
        }
        again({ state: st })
      }
    })
    fs.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && ev.target.matches('[role="button"], [role="switch"]')) ev.target.click()
    })
  }

  addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape') return
    for (const el of document.querySelectorAll('.device')) {
      if (!el.__cfg?.modal) continue
      // Escape leaves arranging first, then closes the modal, as the app does.
      if (el.__cfg.arrange) mount(el, { ...el.__cfg, arrange: false })
      else mount(el, { ...el.__cfg, modal: null })
    }
  })

  window.CM = { mount, DEFAULT_COLS }
  addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg))
  })
})()

// Plan changes that count from a day: the phone screens, drawn from one description each.
//
// PC.mount(el, cfg) draws one 390×844 phone window into `el` (a .device), at its real size, scaled
// down only when the page is narrower than the phone. cfg.kind is one of:
//   'item'  the activity page (ItemPage card, folded), scrolled to cfg.scroll;
//           q1: 'a' | 'b' | 'c' (the from-day control), week: 'this' | 'last', open: the 1C Popover,
//           typing: 15 being typed in Reps, change: null | 'reps' | 'goal' (saved from Wed),
//           q3: 'a' | 'b' | 'c' (how the plan shows the change), work: null | 'a' | 'b'
//   'week'  the week view (PlannerScreen and WeekGrid, folded); q2: 'a' | 'b' | 'c'
//   'total' a tracker's Work page (option 4C)
//
// Today is Wednesday 16 December 2026. The tracker is John's Strength & Mobility; Push Ups is
// 2 × 12, changed to 15 reps from today. Nothing here is the app's code.
;(() => {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const ic = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const I = {
    left: ic('<path d="m15 18-6-6 6-6"/>'),
    list: ic('<path d="M3 12h.01M3 18h.01M3 6h.01M8 12h13M8 18h13M8 6h13"/>'),
    cal: ic('<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
  }
  const BOX = `<svg class="bxsvg" viewBox="-4.8 -4.8 45.6 45.6" aria-hidden="true"><path d="M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z"/></svg>`

  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const DAYFULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const WEEKS = {
    this: { first: 14, month: 'Dec', monthFull: 'December', today: 2 },
    last: { first: 7, month: 'Dec', monthFull: 'December', today: null },
  }

  // ---------------------------------------------------------------------------------------------
  // The week view: Strength & Mobility, Mon 14 to Sun 20 December, today Wednesday.
  // sets: each day's own sets (D6); n: the sets counted each day.
  const ROWS = [
    { name: 'Back extensions', chip: '3 × 2 min', sets: [3, 3, 3, 3, 3, 3, 3], n: [3, 0, 3, 0, 0, 0, 0] },
    {
      name: 'Push Ups', sets: [2, 2, 2, 2, 2, 2, 2], n: [2, 2, 2, 0, 0, 0, 0], from: 2,
      unit: 'reps', vals: [12, 12, 15, 15, 15, 15, 15],
      chipA: '2 × <span class="old">12</span> → <span class="new">15</span> from Wed',
      chipNow: '2 × 15', stretch: ['2 × 12', '2 × 15'],
      said: '2 × 12 reps, then 15 reps from Wednesday',
    },
    {
      name: 'Deep Squats', sets: [2, 2, 3, 3, 3, 3, 3], n: [2, 0, 2, 0, 0, 0, 0], from: 2,
      unit: 'sets', vals: [2, 2, 3, 3, 3, 3, 3],
      chipA: '<span class="old">2</span> → <span class="new">3</span> × 2 min from Wed',
      chipNow: '3 × 2 min', stretch: ['2 × 2 min', '3 × 2 min'],
      said: '2 sets of 2 minutes, then 3 sets from Wednesday',
    },
    { name: 'Bear Crawls', chip: '2 × 10', sets: [2, 2, 2, 2, 2, 2, 2], n: [0, 2, 0, 0, 0, 0, 0] },
    { name: 'Club swings', chip: '3 × 10', sets: [3, 3, 3, 3, 3, 3, 3], n: [0, 3, 0, 0, 0, 0, 0] },
  ]
  const tilt = (r, d) => ((r * 37 + d * 17 + 5) % 15) - 7

  function box(row, ri, d) {
    const c = row.n[d]
    const sets = row.sets[d]
    const amount = row.unit === 'reps' ? ` of ${row.vals[d]} reps` : ''
    const when = `${DAYFULL[d]} ${14 + d} December${d === 2 ? ', today' : ''}`
    const said = c ? `${c} of ${sets} sets${amount}` : 'not marked'
    const pen = !c ? '' : c >= sets ? 'g' : 'p'
    return `<span class="bx" role="button" aria-label="${esc(row.name)}, ${when}, ${said}"${pen ? ` data-m="${pen}"` : ''}>${
      pen ? `<span class="fill" style="--t:${tilt(ri, d)}deg"></span>` : ''
    }${BOX}${c ? `<b>${c}</b>` : ''}</span>`
  }

  function weekRow(o, row, ri) {
    let chip = row.chip ? `<span class="chip">${esc(row.chip)}</span>` : ''
    let under = ''
    let split = ''
    if (row.from != null) {
      if (o.q2 === 'a') chip = `<span class="chip"><span aria-hidden="true">${row.chipA}</span><span class="sr">${esc(row.said)}</span></span>`
      if (o.q2 === 'b') {
        chip = ''
        // Each stretch of days with one plan, its amount under its boxes.
        const a = row.from, b = 7 - row.from
        under = `<div class="stretches" aria-hidden="true"><span style="flex:${a}">${esc(row.stretch[0])}</span><span style="flex:${b}" class="ch">${esc(row.stretch[1])}</span></div>`
      }
      if (o.q2 === 'c') {
        chip = `<span class="chip">${esc(row.chipNow)}</span>`
        split = `<span class="split" style="left: calc(var(--col) * ${row.from})" aria-hidden="true"></span>`
      }
    }
    const cells = row.sets.map((_, d) => `<div class="c">${box(row, ri, d)}</div>`).join('')
    return `<div class="row"><div class="nl"><span class="nmw"><span class="nl1"><a href="#" class="nm">${esc(row.name)}</a>${chip}</span></span></div><div class="bl">${cells}${split}</div>${under}</div>`
  }

  function weekView(o) {
    const heads = DAY.map((d) => `<div class="hd">${d}</div>`).join('')
    return `<div class="scroller">
      <div class="band"><span class="handle" aria-hidden="true"></span><h1>14–20 December</h1></div>
      <section class="sec"><h2 class="stitle">Strength &amp; Mobility</h2>
        <div class="hrow">${heads}</div>
        <div class="list">${ROWS.map((r, i) => weekRow(o, r, i)).join('')}</div>
      </section></div>`
  }

  // ---------------------------------------------------------------------------------------------
  // The activity page.

  const seg = (label, opts, on) =>
    `<div class="field"><span class="label">${label}</span><div class="seg" role="group" aria-label="${label}">${opts
      .map((x) => `<span aria-pressed="${x === on}">${x}</span>`)
      .join('')}</div></div>`

  // A plan number: plain words under its label (K262). In 3B a changed one reads "12 → 15", the
  // day under it.
  function num(o, label, value, { cls = 'narrow', was = null, typing = false } = {}) {
    if (was != null && o.q3 === 'b')
      return `<div class="field wide"><span class="label">${label}</span><span class="val was"><span class="old">${was}</span><span class="old" aria-hidden="true">→</span><span class="new">${value}</span></span><p class="from">from Wed</p></div>`
    return `<div class="field ${cls}"><span class="label">${label}</span><span class="val">${value}${typing ? '<span class="caret"></span>' : ''}</span></div>`
  }

  // 1: where the next change counts from.
  function fromControl(o, wk) {
    const W = WEEKS[wk]
    const isThis = wk === 'this'
    const chosen = isThis ? W.today : 0
    const dayText = (d) => `${DAY[d]} ${W.first + d} ${W.month}`
    if (o.q1 === 'a') {
      const chips = DAY.map((d, i) => {
        const off = isThis && i > W.today
        return `<span role="radio" aria-checked="${i === chosen}"${off ? ' aria-disabled="true"' : ''}>${d}</span>`
      }).join('')
      const line = isThis
        ? 'From today, Wed 16 Dec. Mon and Tue keep the plan they had.'
        : 'From Mon 7 Dec: the whole week.'
      return `<div class="field"><span class="label" id="${o.uid}-cf">Counts from</span><div class="days" role="radiogroup" aria-labelledby="${o.uid}-cf">${chips}</div><p class="hint">${line}</p></div>`
    }
    if (o.q1 === 'b') {
      const value = isThis ? '16 Dec 2026' : '7 Dec 2026'
      const hint = isThis ? 'A day from Mon 14 Dec to today.' : 'A day from Mon 7 Dec to Sun 13 Dec.'
      return `<div class="field"><span class="label">From</span><span class="val datev">${value}${I.cal}</span><p class="hint">${hint}</p></div>`
    }
    // C: one line, and a Popover of days.
    const words = isThis ? `today, <strong>Wed 16 Dec</strong>` : `<strong>Mon 7 Dec</strong>, the whole week`
    let pop = ''
    if (o.open) {
      const days = isThis ? [2, 1, 0] : [0, 1, 2, 3, 4, 5, 6]
      const rows = days
        .map((d) => {
          const name = isThis && d === 2 ? `Today, ${dayText(d)}` : dayText(d)
          const sub = d === 0 ? '<span class="sub">, the whole week</span>' : ''
          return `<div class="rr" role="radio" aria-checked="${d === chosen}"><span class="dot"></span><span>${name}${sub}</span></div>`
        })
        .join('')
      pop = `<div class="pop" role="dialog" aria-label="Count changes from"><span class="label">Count changes from</span><div role="radiogroup">${rows}</div></div>`
    }
    return `<div class="fromline" data-from>Changes count from ${words}. <a href="#" class="tl${o.open ? ' on' : ''}" aria-expanded="${!!o.open}">Change day</a>${pop}</div>`
  }

  // 3: the change in force, and the week's goal when it changed.
  function changeShown(o) {
    if (!o.change) return ''
    const goal = o.change === 'goal'
    if (o.q3 === 'a') {
      const what = goal ? '15 reps, 5 times a week' : '15 reps'
      const kept = goal ? '12 reps, 3 times a week' : '12'
      const g = goal ? `<p class="chline">This week’s goal is <strong>5</strong>. Mon and Tue count at 3 a week, the other days at 5.</p>` : ''
      // With 1C, the sentence ends in 1C's Change day, which moves the change to another day.
      const link = o.q1 === 'c' ? ` <a href="#" class="tl">Change day</a>` : ''
      return `<div class="chline" data-from>From today, <strong>Wed 16 Dec</strong>: ${what}. Mon and Tue keep ${kept}.${link}</div>${g}`
    }
    if (o.q3 === 'b') {
      return goal ? `<p class="chline">This week’s goal is <strong>5</strong>. Mon and Tue count at 3 a week, the other days at 5.</p>` : ''
    }
    // C: the week strip, a column per day, a row per changed field.
    const head = `<span class="rh"></span>${DAY.map((d) => `<span class="dh">${d}</span>`).join('')}`
    const line = (label, a, b) =>
      `<span class="rh">${label}</span>${DAY.map((_, i) => `<span${i === 2 ? ' class="ch"' : ''}>${i < 2 ? a : b}</span>`).join('')}`
    const g = goal ? `<p class="chline">This week’s goal is <strong>5</strong>. Mon and Tue count at 3 a week, the other days at 5.</p>` : ''
    return `<div class="wstrip" role="table" aria-label="Each day’s plan this week">${head}${line('Reps', 12, 15)}${goal ? line('Goal', 3, 5) : ''}</div>${g}`
  }

  function workPart(o, asSection) {
    const body = `<p class="wline" data-line>This week: <b>78 reps</b> of 85 reps planned.</p>
      <ul class="legend"><li><span class="sw planned" aria-hidden="true"></span>Planned</li><li><span class="sw done" aria-hidden="true"></span>Done</li></ul>
      <div class="chart" data-series="push" data-h="200"></div>`
    if (asSection) return `<section class="psec" data-work><h2>Work</h2><div class="work">${body}</div></section>`
    return `<div class="work" data-work><h3>Work</h3>${body}</div>`
  }

  function itemPage(o) {
    const wk = o.week || 'this'
    const isThis = wk === 'this'
    const reps = o.typing ? 15 : o.change ? 15 : 12
    const goalNow = o.change === 'goal' ? 5 : 3
    const heading = isThis ? 'This week’s plan' : 'Plan for the week of 7 December'
    const weekline = isThis
      ? 'Notes and details for this week. An edit carries on into the weeks after it.'
      : 'Notes and details for the week of 7 December. An edit changes only that week.'
    const fields = `<div class="prows">
        <div class="prow">${num(o, 'Sets', 2)}${num(o, 'Reps', reps, { was: o.change ? 12 : null, typing: o.typing })}${num(o, 'Times a week', goalNow, { cls: 'times', was: o.change === 'goal' ? 3 : null })}</div>
        <div class="prow">${seg('Measure', ['Reps', 'Time', 'Steps', 'Run'], 'Reps')}${seg('Sides', ['Per set', 'Each side'], 'Per set')}</div>
        <div class="prow">${seg('Weight', ['Bodyweight', 'In kg'], 'Bodyweight')}</div>
      </div>`
    // 3A with 1C is one line: the change in force and its Change day.
    const control = o.q1 && !(o.change && o.q3 === 'a' && o.q1 === 'c') ? fromControl(o, wk) : ''
    const work = o.work === 'a' ? workPart(o, false) : ''
    const after = o.work === 'b' ? workPart(o, true) : ''
    return `<div class="scroller"><div class="page">
      <div class="topline"><a href="#" class="back">${I.left}Back to the week</a><span class="btn quiet">${I.list}Arrange sections</span></div>
      <p class="type">Exercise</p>
      <h1 class="name-h">Push Ups</h1>
      <p class="lede">${weekline}</p>
      <div class="gfield"><div class="field"><span class="label">Group</span><span class="val empty">Add to a group</span></div><p class="hint">Activities with the same group fold together under its name in the week.</p></div>
      <section class="psec" data-plan><h2>${heading}</h2><div class="content">${fields}${changeShown(o)}${control}${work}</div></section>
      ${after}
      <section class="psec"><h2>Notes</h2><span class="val empty">Add notes</span></section>
      <section class="psec"><h2>Details</h2>
        <div class="field"><span class="label">Equipment</span><span class="val empty">Add equipment</span></div>
        <div class="field"><span class="label">Muscle groups</span><span class="val empty">Add muscle groups</span></div>
        <div class="field"><span class="label">Link</span><span class="val empty">Add a link</span></div>
      </section>
      <h2 class="peek">Recent weeks</h2>
    </div></div>`
  }

  // ---------------------------------------------------------------------------------------------
  // 4C: a tracker's Work page, the total of its activities counted in reps.
  function totalPage() {
    return `<div class="scroller"><div class="page">
      <div class="topline"><a href="#" class="back">${I.left}Back to the week</a></div>
      <p class="type">Work</p>
      <h1 class="name-h">Strength &amp; Mobility</h1>
      <p class="lede">The last eight weeks.</p>
      <div class="work">
        <h2 class="wt">The whole tracker, in reps</h2>
        <p class="wline">This week: <b>128 reps</b> of 257 reps planned.</p>
        <ul class="legend"><li><span class="sw planned" aria-hidden="true"></span>Planned</li><li><span class="sw done" aria-hidden="true"></span>Done</li></ul>
        <div class="chart" data-series="total" data-h="300"></div>
        <p class="leftout">Back extensions, Deep Squats and Hangs count time, and Run counts days of recovery, so they are not in the total.</p>
        <h2 class="acts-h">By activity</h2>
        <ul class="multi"><li class="work"><h3>Push Ups, total reps</h3><p class="wline">This week: <b>78 reps</b> of 85 reps planned.</p><div class="chart" data-series="push" data-h="200"></div></li></ul>
      </div>
    </div></div>`
  }

  // ---------------------------------------------------------------------------------------------
  // The Work chart (WorkChart card), labelled by each week's Monday in place of "Wk N".
  const MONDAYS = [[26, 'Oct'], [2, 'Nov'], [9, 'Nov'], [16, 'Nov'], [23, 'Nov'], [30, 'Nov'], [7, 'Dec'], [14, 'Dec']]
  const SERIES = {
    // Push Ups: 2 × 10 three times a week to 16 Nov, 2 × 12 from 23 Nov, 15 reps from Wed 16 Dec.
    // This week plans Mon and Tue at 24 reps a session and the other days at 30, three times.
    push: { unit: 'reps', label: 'Push Ups: total reps planned and done, week by week', planned: [60, 60, 60, 60, 72, 72, 72, 85], done: [60, 40, 60, 60, 72, 72, 72, 78] },
    // Push Ups with Bear Crawls, Crab Diagonals and Club swings, added on 7 December.
    total: { unit: 'reps', label: 'Strength & Mobility: total reps planned and done, week by week', planned: [60, 60, 60, 60, 72, 72, 244, 257], done: [60, 40, 60, 60, 72, 72, 220, 128] },
  }
  const fmt = (v) => Math.round(v).toLocaleString('en-GB')
  const T = 40, B = 30, R = 8, CH = 9, GAP = 8
  const nice = (v) => {
    const e = 10 ** Math.floor(Math.log10(v || 1))
    const m = v / e
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e
  }
  function draw(host, sr) {
    const W = host.clientWidth, H = Number(host.dataset.h)
    const n = sr.planned.length, now = n - 1
    const top = Math.max(...sr.planned, ...sr.done)
    const step = nice(top / 4), max = Math.ceil(top / step) * step || step
    const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, k) => k * step)
    const L = Math.max(44, Math.max(...ticks.map((t) => fmt(t).length), sr.unit.length) * CH + 16)
    const y = (v) => T + (H - T - B) * (1 - v / max)
    const PW = W - L
    const pitch = (PW - R) / n
    const cx = (i) => i * pitch + pitch / 2
    const bw = Math.min(44, Math.max(4, pitch * 0.56))
    let axis = `<text x="${L - 8}" y="${T - 22}" text-anchor="end">${sr.unit}</text>`
    let plot = ''
    for (const t of ticks) {
      axis += `<text x="${L - 8}" y="${y(t) + 5}" text-anchor="end">${fmt(t)}</text>`
      plot += `<line class="rule" x1="0" x2="${PW}" y1="${y(t)}" y2="${y(t)}"/>`
    }
    const inset = pitch >= 30 ? 2 : 1
    plot = `<rect class="bandr" x="${now * pitch + inset}" y="${T - 22}" width="${pitch - 2 * inset}" height="${H - T - B + 22}" rx="${pitch >= 30 ? 4 : 3}"/>` + plot
    sr.planned.forEach((p, i) => {
      const bx = cx(i) - bw / 2
      const d = sr.done[i]
      if (d) plot += `<rect class="done" x="${bx}" y="${y(d)}" width="${bw}" height="${y(0) - y(d)}"/>`
      plot += `<rect class="planned" x="${bx + 0.75}" y="${y(p) + 0.75}" width="${bw - 1.5}" height="${Math.max(y(0) - y(p) - 1.5, 0)}"/>`
    })
    // Each week's Monday, "14 Dec", thinned to stay apart; this week's always shows and touches none.
    const texts = MONDAYS.map(([d, m]) => `${d} ${m}`)
    const room = (i) => texts[i].length * CH
    const every = Math.max(1, Math.ceil((Math.max(...texts.map((_, i) => room(i))) + GAP) / pitch))
    const clear = (i) => Math.abs(cx(i) - cx(now)) >= (room(i) + room(now)) / 2 + GAP
    texts.forEach((t, i) => {
      if (i !== now && !(i % every === 0 && clear(i))) return
      // Kept inside the plot: a first or last label wider than its column moves in.
      const x = Math.min(Math.max(cx(i), room(i) / 2), PW - room(i) / 2)
      plot += `<text x="${x}" y="${H - 8}" text-anchor="middle"${i === now ? ' class="now"' : ''}>${t}</text>`
    })
    host.innerHTML =
      `<div class="row2"><svg class="axis" width="${L}" height="${H}" viewBox="0 0 ${L} ${H}" aria-hidden="true">${axis}</svg>` +
      `<div class="plot"><svg width="${PW}" height="${H}" viewBox="0 0 ${PW} ${H}" role="img" aria-label="${esc(sr.label)}">${plot}</svg></div></div>`
  }

  // ---------------------------------------------------------------------------------------------
  let uid = 0
  function mount(el, cfg) {
    const o = { ...cfg, uid: `pc${++uid}` }
    const fs = document.createElement('div')
    fs.className = 'fs'
    fs.style.height = '844px'
    fs.innerHTML = o.kind === 'week' ? weekView(o) : o.kind === 'total' ? totalPage(o) : itemPage(o)
    el.replaceChildren(fs)
    for (const host of fs.querySelectorAll('.chart[data-series]')) draw(host, SERIES[host.dataset.series])
    // Scroll the page so the part in question ends near the window's foot (a phone scrolled to it).
    const scroller = fs.querySelector('.scroller')
    const target = o.scroll && fs.querySelector(o.scroll)
    if (scroller && target) {
      const end = o.open ? target.querySelector('.pop') || target : target
      const top0 = scroller.getBoundingClientRect().top
      const bottom = end.getBoundingClientRect().bottom - top0
      const want = Math.max(0, bottom + 16 - 844)
      // Rest on a clean edge: the first of these that starts at or below the scroll wanted, so no
      // line is cut through at the window's top.
      const edges = [...fs.querySelectorAll('.topline, .type, .name-h, .lede, .gfield, .psec, .psec h2, .prow, .fromline, .chline')]
        .map((e) => e.getBoundingClientRect().top - top0 - 4)
        .filter((y) => y >= want - 14)
        .sort((a, b) => a - b)
      scroller.scrollTop = want === 0 ? 0 : (edges[0] ?? want)
    }
    const fit = () => {
      const s = Math.min(1, el.clientWidth / 390)
      fs.style.transform = s < 1 ? `scale(${s})` : ''
      el.style.height = `${844 * s}px`
    }
    fit()
    new ResizeObserver(fit).observe(el)
  }

  window.PC = { mount }
})()

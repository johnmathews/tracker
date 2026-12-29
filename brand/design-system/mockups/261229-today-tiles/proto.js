/* Draws a live window into every [data-win]: the app with its Today screen. data-layout: now (as
   built), A, B or C. data-day: usual (two trackers due) or busy (four). The marks are shared, so a
   change shows in every window of the same day. */
(() => {
  const BOX = 'M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z'
  const STAMP = 'M5.8 33.2C5.2 33 4.9 32.7 4.9 32.4C4.9 31.9 4.6 31.8 3.3 31.7C2 31.6 1.9 31.6 1.6 31.1C1.4 30.8 1.3 30.2 1.3 29.7C1.2 29.4 1.6 29.1 2.2 29C2.5 29 2.7 29 2.8 28.9C2.9 28.8 3.1 28.7 3.2 28.7C3.6 28.7 3.7 28.5 3.5 27.6C3.4 26.8 3.5 23.7 3.6 23.3C3.6 23.3 3.7 23 3.7 22.7C3.8 22.2 3.8 22 3.9 21.3C4 20.8 4.1 20.7 4.3 20.6C4.4 20.5 4.5 20.4 4.5 20.1C4.5 19.8 4.5 19.7 4.8 19.6C5.2 19.4 5.2 17.9 4.8 17.3C4.7 17.1 4.6 16.2 4.6 16C4.7 15.9 4.7 15.8 4.6 15.7C4.6 15.5 4.6 15.2 4.6 14C4.6 12.5 4.5 12.3 4.3 12.3C4 12.3 3.4 9.5 3.5 8.4C3.5 8.2 3.5 7.9 3.4 7.2C3.3 6.3 3.3 6 3.5 5.6C3.7 5 4.1 4.8 4.5 5C4.8 5.3 6 5.3 6.2 5C6.4 4.9 6.4 4.9 6.7 4.8C6.9 4.8 7 4.8 7.2 4.7C7.4 4.6 7.4 4.6 7.9 4.6C8.2 4.6 9 4.7 9.7 4.7C10.3 4.7 11 4.7 11.2 4.7C11.4 4.7 11.9 4.8 12.3 4.8C12.7 4.8 13.3 4.8 13.6 4.8C14 4.9 14.4 4.9 14.9 4.9C15.6 4.8 16.1 4.9 16.3 5.1C16.4 5.1 16.6 5.2 16.7 5.2C16.9 5.2 17 5.3 17.1 5.3C17.4 5.5 18.1 5.5 18.3 5.3C18.6 5.1 18.8 5.1 19.1 5.3C19.4 5.5 21.7 5.5 23.8 5.2C25.2 5.1 25.5 5.1 26.9 5.1C27.8 5.1 28.9 5.1 29.5 5.1C30.5 5.1 30.5 5.1 30.8 5.2C30.9 5.3 31.1 5.4 31.2 5.4C31.2 5.3 31.4 5.4 31.5 5.5C31.6 5.6 31.7 5.8 31.8 5.8C32.1 6 32.2 6.9 32.1 7.6C31.9 8.1 31.9 8.3 32 8.6C32.1 8.6 32.2 8.9 32.3 9.1C32.7 9.9 33.2 12.2 33.1 13.3C33.1 13.8 33 14.8 33 15.4C32.9 16.1 32.9 16.7 32.9 16.9C32.8 17 32.8 17.6 32.7 18.1C32.6 18.7 32.6 19.2 32.5 19.3C32.5 19.4 32.4 20.2 32.3 21C32.2 21.9 32.1 22.6 32.1 22.7C32.1 22.8 32 23.3 32 23.8C32 24.2 31.9 24.7 31.9 24.8C31.8 25 31.7 25.5 31.7 26.1C31.6 26.5 31.6 26.8 31.5 27C31.2 27.7 31.2 27.7 31 27.8C30.6 27.9 30.5 28.6 30.7 29.1C31.1 29.8 31 31.1 30.5 31.1C30.4 31.1 30.3 31.3 30.2 31.5C30.2 31.6 30 32.1 29.9 32.2C29.4 32.5 27.6 32.4 26.2 32.1C25.9 32 25.6 32 25.4 31.9C24.5 31.8 24.3 31.8 23.8 31.8C23.4 31.7 23 31.7 22.9 31.7C22.7 31.6 22.3 31.6 22 31.6C21.6 31.6 21.2 31.5 21.1 31.5C20.9 31.4 20.8 31.4 20.3 31.5C19.9 31.5 19.7 31.5 19.4 31.5C18.9 31.3 18.7 31.3 18.1 31.4C17.3 31.5 17.2 31.5 16.8 31.3C16.5 31.2 16.5 31.2 15.6 31.2C14.4 31.3 14.4 31.3 14.2 31.1C14 31 12.6 30.9 11.6 31.1C11.3 31.1 10.7 31.1 10.3 31.2C9.3 31.2 8.9 31.2 8.6 31.4C8.5 31.4 8.3 31.5 8.2 31.5C8 31.5 8 31.5 7.7 31.8C7.7 31.9 7.6 31.9 7.6 32C7.6 32 7.5 32.1 7.5 32.2C7.4 32.6 7.1 33 6.7 33.2C6.3 33.4 6.3 33.4 5.8 33.2Z'
  const I = {
    menu: '<path d="M4 5h16"/><path d="M4 12h16"/><path d="M4 19h16"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    grip: '<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>',
  }
  const svg = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const TODAY = 1
  const NUM = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve']
  const COLOURS = ['none', 'blue', 'teal', 'violet', 'pink', 'orange', 'yellow', 'brown']
  const NAMES = { none: 'No colour', blue: 'Blue', teal: 'Teal', violet: 'Violet', pink: 'Pink', orange: 'Orange', yellow: 'Yellow', brown: 'Brown' }

  // Sample data. An item: name, plan, sets (or the count that makes a day), goal a week,
  // recommended days, and what each day has so far.
  const item = (id, name, plan, sets, goal, days, marks = {}) => ({ id, name, plan, sets, goal, days, marks: DAYS.map((_, i) => marks[i] ?? 0) })
  const world = (busy) => ({
    colour: { body: 'teal', clubs: 'yellow', kb: 'blue', move: 'violet', food: 'pink' },
    trackers: [
      { id: 'body', name: 'Bodyweight', kind: 'Strength', items: [
        item('push', 'Push-ups', '2 × 12', 2, 2, busy ? [1, 5] : [2, 5]), item('hang', 'Hangs', '2 × 40 s', 2, 2, [2, 5]),
        item('squat', 'Squats', '3 × 15', 3, 2, [2, 5]), item('run', '5 km run', '', 1, 3, [1, 3, 5], { 0: 1 })] },
      { id: 'clubs', name: 'Heavy clubs: first eight weeks', kind: 'Strength', items: [
        item('inside', 'Two-arm inside circles', '5 × 5 each side 6 kg', 5, 2, [1, 4]), item('outside', 'Two-arm outside circles', '5 × 5 each side 6 kg', 5, 2, [1, 4]),
        item('cast', 'Two-arm shield casts', '5 × 5 each side 6 kg', 5, 2, [1, 4])] },
      { id: 'kb', name: 'Kettlebells', kind: 'Strength', items: [
        item('swing', 'One-arm swings', '5 × 5 each side 16 kg', 5, 2, busy ? [1, 4] : [0, 3]), item('press', 'Clean and press', '5 × 5 each side 16 kg', 5, 2, busy ? [1, 4] : [0, 3]),
        item('getup', 'Get-ups', '3 × 1 each side 16 kg', 3, 1, [0])] },
      ...(busy ? [{ id: 'move', name: 'Mobility', kind: 'Mobility', items: [
        item('hips', 'Hip opener', '2 × 60 s each side', 2, 3, [1, 3, 5]), item('ankle', 'Ankle rocks', '2 × 15 each side', 2, 3, [1, 3, 5])] }] : []),
      { id: 'food', name: 'Food', kind: 'Food', items: [
        item('water', 'Water', '6 cups a day', 6, 5, [], { 0: 6 }), item('fruit', 'Fruit', '2 a day', 2, 5, [], { 0: 1 }),
        item('veg', 'Vegetables', '3 portions a day', 3, 5, [], { 0: 3 })] },
    ],
  })
  const worlds = { usual: world(false), busy: world(true) }
  const wins = []
  const redraw = () => wins.forEach((w) => w.draw())

  const isFood = (t) => t.kind === 'Food'
  const met = (t, i, d) => (isFood(t) ? i.marks[d] >= i.sets : i.marks[d] > 0)
  const before = (t, i) => i.marks.filter((_, d) => d !== TODAY && met(t, i, d)).length
  /** For today: recommended today, and its week's goal not reached on the other days. */
  const planned = (t) => t.items.filter((i) => i.days.includes(TODAY) && before(t, i) < i.goal)
  /** Any day: no recommended days, or one that has gone by and too few left for the goal. */
  const open = (t) => t.items.filter((i) => {
    if (i.days.includes(TODAY) || before(t, i) >= i.goal) return false
    return !i.days.length || (i.days.some((d) => d < TODAY) && i.days.filter((d) => d > TODAY).length < i.goal - before(t, i))
  })
  const done = (i) => i.marks[TODAY] >= i.sets
  const left = (t) => planned(t).filter((i) => !done(i)).length

  const box = (i, d, label) => {
    const n = i.marks[d]
    const fill = n ? `<path class="ink ${n >= i.sets ? 'full' : 'part'}" d="${STAMP}"/>` : ''
    const rec = !n && d >= TODAY && i.days.includes(d) ? ' rec' : ''
    const says = `${label}, ${DAYS[d]}${d === TODAY ? ', today' : ''}, ${n ? `${n} of ${i.sets}` : 'empty'}`
    return `<button type="button" class="mk" data-item="${i.id}" data-day="${d}" aria-label="${says}"><svg viewBox="0 0 36 36" aria-hidden="true">${fill}<path class="bx${rec}" d="${BOX}"/>${n && i.sets > 1 ? `<text x="18" y="23.5">${n}</text>` : ''}</svg></button>`
  }

  function mount(host) {
    const { today = 'A', accent = 'line', shape = 'laptop', layout = 'A', day = 'usual' } = host.dataset
    const world = worlds[day]
    const find = (id) => world.trackers.flatMap((t) => t.items).find((i) => i.id === id)
    const allLeft = () => world.trackers.reduce((n, t) => n + left(t), 0)
    const tint = (id) => `--accent:var(--candidate-accent-${world.colour[id]})`
    const swatches = (t) => `<span class="sw" role="radiogroup" aria-label="Colour for ${t.name}">${COLOURS.map((c) => `<button type="button" role="radio" aria-checked="${world.colour[t.id] === c}" aria-label="${NAMES[c]}" title="${NAMES[c]}" data-colour="${c}" data-for="${t.id}" style="--accent:var(--candidate-accent-${c})"><i class="${c}"></i></button>`).join('')}</span>`
    const full = host.dataset.full !== undefined
    const phone = shape === 'phone'
    // Full size, a laptop's screen is drawn at the app's own scale (its u).
    const u = full && !phone ? Math.max(0.75, Math.min(innerWidth / 1280, innerHeight / 800, 1.6)) : 1
    const W = full ? innerWidth / u : phone ? 390 : Number(host.dataset.w) || 1280
    const H = full ? (innerHeight - 62) / u : Number(host.dataset.h) || (phone ? 780 : 800)
    const screens = [...(today === 'A' ? [{ id: 'today', name: 'Today' }] : []), ...world.trackers]
    const start = host.dataset.open || screens[0].id
    const s = { at: Math.max(0, screens.findIndex((x) => x.id === start)), over: ['panel', 'arrange'].includes(start) ? start : '' }
    const fit = document.createElement('div')
    fit.className = 'fit'
    if (phone) fit.style.maxWidth = W + 'px'
    const win = document.createElement('div')
    win.className = `win ${phone ? 'phone' : 'laptop'} ac-${accent} td-${today} ly-${layout}${full ? ' full' : ''}`
    win.style.width = W + 'px'
    win.style.height = H + 'px'
    fit.append(win)
    host.append(fit)
    // B: as many columns as fit, and no more than the longer list has trackers.
    const cols = Math.min(Math.max(1, Math.floor((W - 48 + 20) / 500)), Math.max(...[planned, open].map((f) => world.trackers.filter((t) => f(t).length).length)))
    win.style.setProperty('--cols', cols)
    const size = () => {
      const k = full ? u : Math.min(1, fit.clientWidth / W)
      win.style.transform = k !== 1 ? `scale(${k})` : ''
      fit.style.height = H * k + 'px'
    }
    new ResizeObserver(size).observe(fit)
    size()

    const title = (x) => `<span class="ttl" style="${x.id === 'today' ? '--accent:transparent' : tint(x.id)}">${x.name}</span>`
    const row = (t, i, note) => `<li class="tr${done(i) ? ' did' : ''}">${box(i, TODAY, i.name)}<span class="tn"><b>${i.name}</b>${i.plan ? `<span class="pl">${i.plan.replace(/ (?=\d+ kg)/, '\u2003')}</span>` : ''}</span><span class="wk">${note}</span></li>`
    const week = (t, i) => `${i.marks.filter((_, d) => met(t, i, d)).length} of ${i.goal} this week`
    const group = (t, items, note) => items.length ? `<section class="tg" style="${tint(t.id)}"><h4><button type="button" data-go="${t.id}">${t.name}</button></h4><ul>${items.map((i) => row(t, i, note(t, i))).join('')}</ul></section>` : ''
    const lists = () => {
      const all = world.trackers.flatMap(planned)
      const n = all.filter(done).length
      const say = !all.length ? 'Nothing planned' : !n ? `${NUM[all.length]} to do` : n === all.length ? `All ${NUM[n].toLowerCase()} done` : `${NUM[n]} of ${NUM[all.length].toLowerCase()} done`
      return `<div class="col plan"><p class="ch"><span>Planned for Tue 29 Dec</span><span>${say}</span></p><div class="tiles">${world.trackers.map((t) => group(t, planned(t), week)).join('')}</div></div><div class="col rest"><p class="ch"><span>Any day this week</span></p><div class="tiles">${world.trackers.map((t) => group(t, open(t), (tr, i) => (i.days.length ? `${week(tr, i).replace(' this week', '')}, planned for ${DAYS[i.days[0]]}` : week(tr, i)))).join('')}</div></div>`
    }
    const grid = (t) => `<div class="gd"><span></span>${DAYS.map((d) => `<span class="dn">${d}</span>`).join('')}</div>${t.items.map((i) => `<div class="gr"><span class="tn"><b>${i.name}</b>${i.plan ? `<span class="pl">${i.plan.replace(/ (?=\d+ kg)/, '\u2003')}</span>` : ''}</span>${DAYS.map((_, d) => box(i, d, i.name)).join('')}</div>`).join('')}`
    const line = () => {
      const here = screens[s.at].id
      const due = world.trackers.filter((t) => planned(t).length)
      return `<nav class="tl" aria-label="Today"><span class="tl-w">Today</span>${due.map((t) => `<button type="button" data-go="${t.id}" style="${tint(t.id)}"${t.id === here ? ' aria-current="true"' : ''}><u>${t.name}</u> ${left(t) || 'done'}</button>`).join('')}</nav>`
    }
    const tabs = () => `<nav class="tabs" aria-label="Trackers">${world.trackers.map((t) => `<button type="button" data-go="${t.id}" aria-label="${t.name}" title="${t.name}" style="${tint(t.id)}"${t.id === screens[s.at].id ? ' aria-current="true"' : ''}><i></i></button>`).join('')}</nav>`
    const arrange = () => {
      const list = `<ul class="arr">${world.trackers.map((t) => `<li><span class="grip">${svg('grip')}</span><span class="t"><span class="n"><span class="ttl2" style="${tint(t.id)}">${t.name}</span></span><span class="c">${t.kind}</span></span>${swatches(t)}</li>`).join('')}</ul>`
      const say = '<p class="say">Today comes first, then your trackers in this order.</p>'
      return phone
        ? `<div class="page"><button type="button" class="p-back" data-act="close">${svg('back')}${screens[s.at].name}</button><h3>Arrange trackers</h3>${say}${list}</div>`
        : `<div class="scrim" data-act="close"></div><div class="modal" role="group" aria-label="Arrange trackers"><div class="m-head"><h3>Arrange trackers</h3><button type="button" class="ic" data-act="close" aria-label="Close">${svg('x')}</button></div>${say}${list}</div>`
    }
    const panel = () => `<div class="scrim" data-act="close"></div><div class="panel" role="group" aria-label="Today"><div class="m-head"><h3>Today</h3><button type="button" class="ic" data-act="close" aria-label="Close">${svg('x')}</button></div><div class="p-body lists">${lists()}</div></div>`

    const band = () => {
      const x = screens[s.at]
      const n = allLeft()
      const end = today === 'B' ? `<button type="button" class="tbtn" data-act="panel" aria-label="Today, ${n} to do">Today <b>${n || 'done'}</b></button>` : ''
      return `<button type="button" class="ic" data-act="arrange" aria-label="Menu (here it opens Arrange trackers)">${svg('menu')}</button><h3 class="nm">${title(x)}</h3><span class="end">${end}</span>${today === 'C' ? line() : ''}`
    }
    const screen = (x) => `<section class="scr" data-screen="${x.id}">${x.id === 'today' ? `<div class="lists">${lists()}</div>` : grid(x)}</section>`
    // A and C: once the tiles wrap, the block is as wide as its widest row, so it stays centred.
    function hug() {
      if (phone || layout === 'now' || layout === 'B') return
      win.querySelectorAll('.scr .lists').forEach((l) => {
        const ends = [...l.querySelectorAll('.tg')].map((t) => t.offsetLeft + t.offsetWidth)
        l.style.width = Math.ceil(Math.max(...ends) - l.querySelector('.tg').offsetLeft) + 1 + 'px'
      })
    }
    document.fonts.ready.then(() => { win.querySelectorAll('.lists').forEach((l) => (l.style.width = '')); hug() })
    function draw() {
      const roll = win.querySelector('.roll')
      const top = roll?.scrollTop
      const inner = [...win.querySelectorAll('.scr')].map((e) => e.scrollTop)
      const bodyTop = win.querySelector('.p-body')?.scrollTop ?? 0
      const f = win.contains(document.activeElement) ? document.activeElement : null
      const key = f && ['item', 'day', 'colour', 'for', 'go', 'act'].filter((k) => f.dataset[k] !== undefined).map((k) => `[data-${k}="${f.dataset[k]}"]`).join('')
      win.innerHTML = `<header class="band">${band()}</header><div class="roll"><div class="track">${screens.map(screen).join('')}</div></div>${accent === 'tabs' ? `<div class="tabs-at">${tabs()}</div>` : ''}<nav class="cues"><button type="button" class="cue" data-step="-1" aria-label="The one before">${svg('up')}</button><button type="button" class="cue" data-step="1" aria-label="The next one">${svg('down')}</button></nav>${s.over === 'arrange' ? arrange() : s.over === 'panel' ? panel() : ''}`
      hug()
      win.querySelectorAll('.scr').forEach((e, i) => (e.scrollTop = inner[i] ?? 0))
      const r = win.querySelector('.roll')
      if (full) {
        r.scrollTop = top ?? s.at * r.clientHeight
        r.addEventListener('scroll', () => {
          const at = Math.round(r.scrollTop / r.clientHeight)
          if (at !== s.at) { s.at = at; bands() }
        })
      } else win.querySelector('.track').style.transform = `translateY(${-s.at * 100}%)`
      const b = win.querySelector('.p-body')
      if (b) b.scrollTop = bodyTop
      if (key) win.querySelector(key)?.focus({ preventScroll: true })
    }
    function bands() {
      win.querySelector('.band').innerHTML = band()
      const t = win.querySelector('.tabs-at')
      if (t) t.innerHTML = tabs()
    }
    function go(at) {
      s.at = (at + screens.length) % screens.length
      if (s.over) { s.over = ''; draw() }
      const r = win.querySelector('.roll')
      if (full) r.scrollTo({ top: s.at * r.clientHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      else win.querySelector('.track').style.transform = `translateY(${-s.at * 100}%)`
      bands()
    }
    win.addEventListener('click', (e) => {
      const b = e.target.closest('button, [data-act]')
      if (!b) return
      const d = b.dataset
      if (d.item) {
        const i = find(d.item)
        i.marks[d.day] = i.marks[d.day] >= i.sets ? 0 : i.marks[d.day] + 1
        redraw()
      } else if (d.colour) { world.colour[d.for] = d.colour; redraw() }
      else if (d.go) go(screens.findIndex((x) => x.id === d.go))
      else if (d.step) go(s.at + Number(d.step))
      else if (d.act) { s.over = d.act === 'close' ? '' : d.act; draw() }
    })
    const w = { draw }
    wins.push(w)
    draw()
    return () => { wins.splice(wins.indexOf(w), 1); fit.remove() }
  }
  window.mountWindow = mount
  document.querySelectorAll('[data-win]').forEach(mount)
})()

// The prototype (mockups.md, "a live prototype"): the week band and the Strength & Mobility grid
// in Last 14 days on a laptop, drawn into any element and sized from its box. ← and → while the
// frame has focus, and a sideways swipe on a trackpad move the window 7 days; the day
// columns slide, the names stay still. As in the app, the band is the title alone: the bar with
// its arrow buttons is hidden on the week (Header card).
//
// Proto.draw(el, { slide: 'a' | 'b' | 'c', still: 'a' | 'b' | 'c', playAnyway: bool })
// Today is Friday 11 December 2026. The window on John's account, from his screenshot of that day.
;(() => {
  const TODAY = new Date(2026, 11, 11)
  const N = 14
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  // Name, chip, note, sets, first week in the plan (the Monday), a run.
  const ROWS = [
    { name: 'Back extensions', chip: '3 × 2 min', note: '15x head on the chair', sets: 3, from: '2026-11-02' },
    { name: 'Push Ups', chip: '2 × 12', sets: 2, from: '2026-11-02' },
    { name: 'Hangs', chip: '2 × 45 s', sets: 2, from: '2026-11-02' },
    { name: 'Deep Squats', chip: '2 × 2 min', sets: 2, from: '2026-11-30' },
    { name: 'Bear Crawls', chip: '2 × 10', note: 'In each direction', sets: 2, from: '2026-12-07' },
    { name: 'Crab Diagonals', chip: '3 × 12', note: 'Opposite hand and foot touches.', sets: 3, from: '2026-12-07' },
    { name: 'Run', chip: 'Run', sets: 1, from: '2026-12-07', run: true },
  ]
  // The screenshot's counts, 28 Nov to 11 Dec ('-' an empty box).
  const SEEN = [
    '--3332---3-32-',
    '--2222---232--',
    '--2222---2--2-',
    '--11211--2112-',
    '---------3----',
    '-----------1--',
    '----------00--',
  ]
  const SEEN_FROM = new Date(2026, 10, 28)
  const REST = new Set(['2026-12-04', '2026-12-05', '2026-11-20', '2026-11-21', '2026-11-13', '2026-11-14'])
  const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
  const key = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const isoWeek = (d) => {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
    const day = t.getUTCDay() || 7
    t.setUTCDate(t.getUTCDate() + 4 - day)
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
    return Math.ceil(((t - y0) / 86400000 + 1) / 7)
  }
  const mondayOf = (d) => add(d, -((d.getDay() + 6) % 7))
  const inPlan = (r, d) => key(mondayOf(d)) >= ROWS[r].from
  // A day's count: the screenshot's where it has one, else a plausible one, the same every time.
  const count = (r, d) => {
    if (d > TODAY) return null
    const i = Math.round((d - SEEN_FROM) / 86400000)
    if (i >= 0 && i < N) {
      const c = SEEN[r][i]
      return c === '-' ? null : Number(c)
    }
    if (REST.has(key(d)) || ROWS[r].run) return null
    const h = (r * 7919 + d.getDate() * 104729 + d.getMonth() * 31) % 97
    return h < 45 ? ROWS[r].sets : h < 60 ? ROWS[r].sets - 1 : null
  }
  // Each box its own scribble (K203): a turn and tilt by row and day.
  const tilt = (r, d) => ((r * 31 + d.getDate() * 17) % 15) - 7
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

  // Question 1: the slide.
  const SLIDE = {
    a: { ms: 720, ease: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
    b: { ms: 720, ease: 'cubic-bezier(0.45, 0, 0.25, 1)' },
    c: { ms: 360, ease: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
  }

  function draw(el, opts) {
    const o = { slide: 'a', still: 'a', playAnyway: false, ...opts }
    let offset = 0
    let busy = null
    el.classList.add('pf')
    el.tabIndex = 0
    const first = (off) => add(TODAY, 7 * off - N + 1)
    const title = (off) => {
      if (off === 0) return `Last ${N} days`
      const a = first(off)
      const b = add(a, N - 1)
      return a.getMonth() === b.getMonth()
        ? `${a.getDate()}–${b.getDate()} ${LONG[b.getMonth()]}`
        : `${a.getDate()} ${MONTH[a.getMonth()]} – ${b.getDate()} ${MONTH[b.getMonth()]}`
    }

    el.innerHTML = `
      <div class="band"><h1 aria-live="polite"></h1><button class="today-btn">View today</button></div>
      <section class="sec"><h2>Strength &amp; Mobility</h2>
        <div class="g"><div class="names"><div class="hd"></div>${ROWS.map(
          (r) => `<div class="nm"><div class="nl"><span class="n">${r.name}</span><span class="chip">${r.chip}</span></div>${
            r.note ? `<div class="note">${r.note}</div>` : ''
          }</div>`,
        ).join('')}</div><div class="win"><div class="strip"></div></div></div></section>`
    const win = el.querySelector('.win')
    const strip = el.querySelector('.strip')
    const h1 = el.querySelector('h1')
    const todayBtn = el.querySelector('.today-btn')

    const col = () => win.clientWidth / N

    function columns(from, count_) {
      return Array.from({ length: count_ }, (_, i) => {
        const d = add(from, i)
        const even = isoWeek(d) % 2 === 0
        const rest = REST.has(key(d))
        return `<div class="col"${even ? ' data-even' : ''}${rest ? ' data-rest' : ''}>
          <div class="hd"><span>${DAY[(d.getDay() + 6) % 7]}</span>${rest ? '<i>rest</i>' : ''}</div>
          ${ROWS.map((r, ri) => {
            if (!inPlan(ri, d)) return '<div class="c"></div>'
            const c = count(ri, d)
            const pen = c === null ? '' : r.run || c >= r.sets ? 'g' : 'p'
            return `<div class="c"><div class="box" data-m="${pen}">${
              pen ? `<span class="fill" style="--t:${tilt(ri, d)}deg"></span><b>${c}</b>` : ''
            }</div></div>`
          }).join('')}</div>`
      }).join('')
    }

    function render() {
      el.style.setProperty('--col-w', `${col()}px`)
      strip.getAnimations().forEach((a) => a.cancel())
      strip.style.transform = 'none'
      strip.innerHTML = columns(first(offset), N)
      h1.textContent = title(offset)
      todayBtn.toggleAttribute('data-on', offset !== 0)
    }

    // How the days move: questions 1 and 2.
    function motion() {
      if (reduced() && !o.playAnyway) return o.still === 'b' ? 'slide' : 'fade'
      return 'slide'
    }

    function go(way) {
      // A move before the last lands: the last lands at once, as the app's slide does.
      if (busy) { busy.finish(); busy = null }
      offset += way
      const how = motion()
      el.style.setProperty('--col-w', `${col()}px`)
      h1.textContent = title(offset)
      todayBtn.toggleAttribute('data-on', offset !== 0)
      if (how === 'slide') {
        const { ms, ease } = SLIDE[o.slide]
        // The old window and the new side by side; the strip moves from one to the other.
        const lo = Math.min(offset - way, offset)
        strip.innerHTML = columns(first(lo), N + 7)
        const shift = 7 * col()
        const [start, end] = way < 0 ? [-shift, 0] : [0, -shift]
        busy = strip.animate(
          [{ transform: `translateX(${start}px)` }, { transform: `translateX(${end}px)` }],
          { duration: ms, easing: ease },
        )
      } else {
        strip.innerHTML = columns(first(offset), N)
        busy = strip.animate([{ opacity: 0 }, { opacity: 1 }], { duration: o.still === 'c' ? 140 : 280 })
      }
      const me = busy
      busy.onfinish = () => { if (busy === me) { busy = null; render() } }
    }

    el.addEventListener('click', (e) => {
      const b = e.target.closest('button')
      if (!b) return
      if (b === todayBtn) { offset = 0; render() }
    })
    el.addEventListener('pointerdown', () => el.focus({ preventScroll: true }))
    el.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { go(-1); e.preventDefault() }
      if (e.key === 'ArrowRight') { go(1); e.preventDefault() }
    })

    // A trackpad's sideways swipe: one swipe, one step. The swipe counts once it has gone 40px
    // sideways, more sideways than up or down; its momentum is ignored until the wheel is still
    // for 150ms, or a new swipe starts inside it (its speed falls, then grows again).
    let sum = 0
    let spent = false
    let last = 0
    let quiet = 0
    let fell = false
    el.addEventListener('wheel', (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
      e.preventDefault()
      const now = performance.now()
      const size = Math.abs(e.deltaX)
      if (now - quiet > 150) { spent = false; sum = 0; fell = false; last = 0 }
      quiet = now
      if (spent) {
        if (size < last) fell = true
        else if (fell && size > last * 1.5 && size > 6) { spent = false; sum = 0; fell = false }
      }
      last = size
      if (spent) return
      sum += e.deltaX
      if (Math.abs(sum) >= 40) {
        spent = true
        fell = false
        go(sum > 0 ? 1 : -1)
      }
    }, { passive: false })

    // A finger's swipe on a touch screen, as in the app (K231).
    let x0 = null
    el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX }, { passive: true })
    el.addEventListener('touchend', (e) => {
      if (x0 === null) return
      const dx = e.changedTouches[0].clientX - x0
      if (Math.abs(dx) > 60) go(dx > 0 ? -1 : 1)
      x0 = null
    })
    new ResizeObserver(() => { if (!busy) render() }).observe(el)
    render()
    return { go, set(next) { Object.assign(o, next); render() } }
  }

  window.Proto = { draw }
})()

// The prototype (mockups.md, "a live prototype"): the band and the Strength grid of a rolling
// window, drawn into any element and sized from its box. ‹ and › (or ← and → while the frame has
// focus) move the window 7 days; the day columns slide, the names stay still.
//
// Proto.draw(el, { view: 'last7' | 'last14' | 'week', shade: 'a' | 'b' | 'c',
//   slide: 'a' | 'b', monSun: 'a' | 'b', still: 'a' | 'b', playAnyway: bool })
// Today is Wednesday 9 December 2026. Sundays 29 Nov and 6 Dec are rest days (Band, green).
;(() => {
  const TODAY = new Date(2026, 11, 9)
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const ROWS = [
    ['Push-ups', '3 × 12'],
    ['Squats', '3 × 15'],
    ['Plank', '3 × 45 s'],
    ['Kettlebell halos', '8 each side'],
    ['Pull-ups', '3 × 5'],
  ]
  const REST = new Set(['2026-11-29', '2026-12-06'])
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
  // A plausible mark for a row on a day, the same every time; none after today.
  const mark = (row, d) => {
    if (d > TODAY) return ''
    const h = (row * 7919 + d.getDate() * 104729 + d.getMonth() * 31) % 97
    return h < 40 ? 'g' : h < 50 ? 'p' : h < 57 ? 'm' : ''
  }
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

  function draw(el, opts) {
    const o = { view: 'last7', shade: 'b', slide: 'a', monSun: 'a', still: 'a', playAnyway: false, ...opts }
    let offset = 0
    let busy = false
    el.classList.add('pf')
    el.dataset.shade = o.shade
    el.dataset.view = o.view
    el.tabIndex = 0
    const n = o.view === 'last14' ? 14 : 7
    const folded = () => el.clientWidth < 760
    const first = (off) =>
      o.view === 'week' ? add(mondayOf(TODAY), 7 * off) : add(TODAY, 7 * off - n + 1)
    const title = (off) => {
      if (off === 0) return o.view === 'week' ? '7–13 December' : `Last ${n} days`
      const a = first(off)
      const b = add(a, n - 1)
      return a.getMonth() === b.getMonth()
        ? `${a.getDate()}–${b.getDate()} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][b.getMonth()]}`
        : `${a.getDate()} ${MONTH[a.getMonth()]} – ${b.getDate()} ${MONTH[b.getMonth()]}`
    }

    el.innerHTML = `
      <div class="band"><button class="arrow" data-way="-1" aria-label="Previous week">‹</button>
        <h1></h1><button class="arrow" data-way="1" aria-label="Next week">›</button>
        <button class="today-btn">${o.view === 'week' ? 'View current week' : 'View today'}</button></div>
      <div class="sec"><h2>Strength</h2>
        <div class="g"><div class="names"><div class="hd"></div>${ROWS.map(
          ([name, chip]) => `<div class="nm"><span>${name}</span><span class="chip">${chip}</span></div>`,
        ).join('')}</div><div class="win"><div class="strip"></div></div></div></div>`
    const win = el.querySelector('.win')
    const strip = el.querySelector('.strip')

    function sizes() {
      const f = folded()
      el.toggleAttribute('data-folded', f)
      const u = Math.min(el.clientWidth / 1280, el.clientHeight / 800)
      const winW = win.clientWidth
      const col = f ? (el.clientWidth - 32) / 7 : winW / n
      el.style.setProperty('--col-w', `${col}px`)
      el.style.setProperty('--head-h', f ? '44px' : `${Math.max(56, 80 * u)}px`)
      el.style.setProperty('--row-h', f ? '52px' : `${Math.max(56, 82 * u)}px`)
      el.style.setProperty('--line-h', f ? '36px' : '0px')
      el.style.setProperty('--box', f ? `${Math.min(40, col - 10)}px` : `${Math.min(Math.max(44, 64 * u), col - 14)}px`)
      win.classList.toggle('scrolls', f && n > 7)
      return col
    }

    function columns(from, count) {
      return Array.from({ length: count }, (_, i) => {
        const d = add(from, i)
        const even = isoWeek(d) % 2 === 0
        const rest = REST.has(key(d))
        const today = key(d) === key(TODAY)
        return `<div class="col"${even ? ' data-even' : ''}${rest ? ' data-rest' : ''}>
          <div class="hd${today ? ' today' : ''}"><span>${DAY[(d.getDay() + 6) % 7]}</span></div>
          ${ROWS.map((_, r) => `<div class="c"><div class="box" data-m="${mark(r, d)}"></div></div>`).join('')}</div>`
      }).join('')
    }

    function render() {
      sizes()
      strip.style.transition = 'none'
      strip.style.transform = 'none'
      strip.style.opacity = '1'
      strip.innerHTML = columns(first(offset), n)
      el.querySelector('h1').textContent = title(offset)
      el.querySelector('.today-btn').toggleAttribute('data-on', offset !== 0)
      if (win.classList.contains('scrolls')) win.scrollLeft = win.scrollWidth
    }

    // How the days move (questions 2 to 4).
    function motion() {
      if (o.view === 'week' && o.monSun === 'b') return 'none'
      if (reduced() && !o.playAnyway) return o.still === 'a' ? 'fade' : 'none'
      return o.slide === 'a' ? 'slide' : 'nudge'
    }

    function go(way) {
      if (busy) return
      const from = offset
      offset += way
      const how = motion()
      if (how === 'none') return render()
      const col = sizes()
      const scrolls = win.classList.contains('scrolls')
      el.querySelector('h1').textContent = title(offset)
      el.querySelector('.today-btn').toggleAttribute('data-on', offset !== 0)
      if (how === 'slide') {
        // The old window and the new side by side, the strip moved from one to the other.
        const lo = Math.min(from, offset)
        strip.innerHTML = columns(first(lo), n + 7)
        const shift = 7 * col
        // On a laptop the window shows the strip's left; folded, Last 14 days shows its right end.
        const [start, end] = scrolls
          ? way < 0 ? [0, shift] : [shift, 0]
          : way < 0 ? [-shift, 0] : [0, -shift]
        if (scrolls) win.scrollLeft = win.scrollWidth
        strip.style.transition = 'none'
        strip.style.transform = `translateX(${start}px)`
        void strip.offsetWidth
        busy = true
        strip.style.transition = 'transform 360ms cubic-bezier(0.2, 0.7, 0.2, 1)'
        strip.style.transform = `translateX(${end}px)`
        setTimeout(() => { busy = false; render() }, 280)
        return
      }
      strip.innerHTML = columns(first(offset), n)
      if (scrolls) win.scrollLeft = win.scrollWidth
      strip.style.transition = 'none'
      if (how === 'nudge') {
        strip.style.transform = `translateX(${(way < 0 ? -1 : 1) * col * 0.75}px)`
        strip.style.opacity = '0'
      } else strip.style.opacity = '0'
      void strip.offsetWidth
      busy = true
      strip.style.transition =
        how === 'nudge' ? 'transform 180ms ease-out, opacity 180ms ease-out' : 'opacity 140ms linear'
      strip.style.transform = 'none'
      strip.style.opacity = '1'
      setTimeout(() => { busy = false; render() }, 200)
    }

    el.addEventListener('click', (e) => {
      const b = e.target.closest('button')
      if (!b) return
      if (b.classList.contains('today-btn')) {
        offset = 0
        return render()
      }
      go(Number(b.dataset.way))
    })
    el.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { go(-1); e.preventDefault() }
      if (e.key === 'ArrowRight') { go(1); e.preventDefault() }
    })
    // A finger swipe on the band or a heading moves the window, as in the app (K231).
    let x0 = null
    el.addEventListener('touchstart', (e) => {
      x0 = e.target.closest('.win.scrolls') ? null : e.touches[0].clientX
    }, { passive: true })
    el.addEventListener('touchend', (e) => {
      if (x0 === null) return
      const dx = e.changedTouches[0].clientX - x0
      if (Math.abs(dx) > 60) go(dx > 0 ? -1 : 1)
      x0 = null
    })
    new ResizeObserver(() => { if (!busy) render() }).observe(el)
    render()
    return { go, set(next) { Object.assign(o, next); el.dataset.shade = o.shade; render() } }
  }

  window.Proto = { draw }
})()

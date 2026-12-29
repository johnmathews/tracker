/* The planner at full size, to judge the room round the dots. The options are plain hashes: #now, #a,
   #b, #c, and the same with -dark or -light, and the switch in the corner picks them too. Built from
   mockup 261229-position-dots; the push from a screen's edge is close to the app's, not the same. */
{
  const BOX = 'M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z'
  const STAMP = 'M5.8 33.2C5.2 33 4.9 32.7 4.9 32.4C4.9 31.9 4.6 31.8 3.3 31.7C2 31.6 1.9 31.6 1.6 31.1C1.4 30.8 1.3 30.2 1.3 29.7C1.2 29.4 1.6 29.1 2.2 29C2.5 29 2.7 29 2.8 28.9C2.9 28.8 3.1 28.7 3.2 28.7C3.6 28.7 3.7 28.5 3.5 27.6C3.4 26.8 3.5 23.7 3.6 23.3C3.6 23.3 3.7 23 3.7 22.7C3.8 22.2 3.8 22 3.9 21.3C4 20.8 4.1 20.7 4.3 20.6C4.4 20.5 4.5 20.4 4.5 20.1C4.5 19.8 4.5 19.7 4.8 19.6C5.2 19.4 5.2 17.9 4.8 17.3C4.7 17.1 4.6 16.2 4.6 16C4.7 15.9 4.7 15.8 4.6 15.7C4.6 15.5 4.6 15.2 4.6 14C4.6 12.5 4.5 12.3 4.3 12.3C4 12.3 3.4 9.5 3.5 8.4C3.5 8.2 3.5 7.9 3.4 7.2C3.3 6.3 3.3 6 3.5 5.6C3.7 5 4.1 4.8 4.5 5C4.8 5.3 6 5.3 6.2 5C6.4 4.9 6.4 4.9 6.7 4.8C6.9 4.8 7 4.8 7.2 4.7C7.4 4.6 7.4 4.6 7.9 4.6C8.2 4.6 9 4.7 9.7 4.7C10.3 4.7 11 4.7 11.2 4.7C11.4 4.7 11.9 4.8 12.3 4.8C12.7 4.8 13.3 4.8 13.6 4.8C14 4.9 14.4 4.9 14.9 4.9C15.6 4.8 16.1 4.9 16.3 5.1C16.4 5.1 16.6 5.2 16.7 5.2C16.9 5.2 17 5.3 17.1 5.3C17.4 5.5 18.1 5.5 18.3 5.3C18.6 5.1 18.8 5.1 19.1 5.3C19.4 5.5 21.7 5.5 23.8 5.2C25.2 5.1 25.5 5.1 26.9 5.1C27.8 5.1 28.9 5.1 29.5 5.1C30.5 5.1 30.5 5.1 30.8 5.2C30.9 5.3 31.1 5.4 31.2 5.4C31.2 5.3 31.4 5.4 31.5 5.5C31.6 5.6 31.7 5.8 31.8 5.8C32.1 6 32.2 6.9 32.1 7.6C31.9 8.1 31.9 8.3 32 8.6C32.1 8.6 32.2 8.9 32.3 9.1C32.7 9.9 33.2 12.2 33.1 13.3C33.1 13.8 33 14.8 33 15.4C32.9 16.1 32.9 16.7 32.9 16.9C32.8 17 32.8 17.6 32.7 18.1C32.6 18.7 32.6 19.2 32.5 19.3C32.5 19.4 32.4 20.2 32.3 21C32.2 21.9 32.1 22.6 32.1 22.7C32.1 22.8 32 23.3 32 23.8C32 24.2 31.9 24.7 31.9 24.8C31.8 25 31.7 25.5 31.7 26.1C31.6 26.5 31.6 26.8 31.5 27C31.2 27.7 31.2 27.7 31 27.8C30.6 27.9 30.5 28.6 30.7 29.1C31.1 29.8 31 31.1 30.5 31.1C30.4 31.1 30.3 31.3 30.2 31.5C30.2 31.6 30 32.1 29.9 32.2C29.4 32.5 27.6 32.4 26.2 32.1C25.9 32 25.6 32 25.4 31.9C24.5 31.8 24.3 31.8 23.8 31.8C23.4 31.7 23 31.7 22.9 31.7C22.7 31.6 22.3 31.6 22 31.6C21.6 31.6 21.2 31.5 21.1 31.5C20.9 31.4 20.8 31.4 20.3 31.5C19.9 31.5 19.7 31.5 19.4 31.5C18.9 31.3 18.7 31.3 18.1 31.4C17.3 31.5 17.2 31.5 16.8 31.3C16.5 31.2 16.5 31.2 15.6 31.2C14.4 31.3 14.4 31.3 14.2 31.1C14 31 12.6 30.9 11.6 31.1C11.3 31.1 10.7 31.1 10.3 31.2C9.3 31.2 8.9 31.2 8.6 31.4C8.5 31.4 8.3 31.5 8.2 31.5C8 31.5 8 31.5 7.7 31.8C7.7 31.9 7.6 31.9 7.6 32C7.6 32 7.5 32.1 7.5 32.2C7.4 32.6 7.1 33 6.7 33.2C6.3 33.4 6.3 33.4 5.8 33.2Z'
  const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
  const MENU = icon('<path d="M4 5h16"/><path d="M4 12h16"/><path d="M4 19h16"/>')
  const DOWN = icon('<path d="m6 9 6 6 6-6"/>')
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const TODAY = 1

  // Sample data. An item: name, plan, how many make a day, recommended days, Monday's count.
  const item = (name, plan, sets, days, mon = 0) => ({ name, plan, sets, days, marks: [mon, 0, 0, 0, 0, 0, 0] })
  const TRACKERS = [
    { name: 'Bodyweight', colour: 'blue', items: [item('Push-ups', '2 × 15', 2, [2, 5]), item('Hangs', '2 × 45 s', 2, [2, 5]), item('Back extensions', '3 × 2 min', 3, [2, 5]), item('Forward fold', '1 × 2 min', 1, [2, 5]), item('Shin box get-ups', '2 × 5 each side', 2, [2, 5]), item('Deck squats', '3 × 5', 3, [2, 5]), item('5 km run', '', 1, [3, 5], 1)] },
    { name: 'Heavy clubs: first eight weeks', colour: 'yellow', items: [item('Two-arm inside circles', '5 × 5 each side', 5, [1, 4]), item('Two-arm outside circles', '5 × 5 each side', 5, [1, 4]), item('Two-arm shield casts', '5 × 5 each side', 5, [1, 4])] },
    { name: 'Kettlebells', colour: 'blue', items: [item('One-arm swings', '5 × 5 each side', 5, [0, 3], 5), item('Clean and press', '5 × 5 each side', 5, [0, 3], 3), item('Get-ups', '3 × 1 each side', 3, [0], 3)] },
    { name: 'Mobility', colour: 'violet', items: [item('Hip opener', '2 × 60 s each side', 2, [1, 3, 5]), item('Ankle rocks', '2 × 15 each side', 2, [1, 3, 5])] },
    { name: 'Food', colour: 'pink', items: [item('Water', '6 cups a day', 6, [], 6), item('Fruit', '2 a day', 2, [], 1), item('Vegetables', '3 portions a day', 3, [], 3)] },
  ]
  const SCREENS = [{ name: 'Today' }, ...TRACKERS]

  const app = document.getElementById('app')
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  let at = 1

  const box = (t, i, d) => {
    const n = t.items[i].marks[d]
    const { sets, days, name } = t.items[i]
    const fill = n ? `<path class="${n >= sets ? 'full' : 'part'}" d="${STAMP}"/>` : ''
    const rec = !n && d >= TODAY && days.includes(d) ? ' class="rec"' : ''
    return `<button type="button" class="mk" data-mark="${TRACKERS.indexOf(t)}.${i}.${d}" aria-label="${name}, ${DAYS[d]}, ${n ? `${n} of ${sets}` : 'empty'}"><svg viewBox="0 0 36 36" aria-hidden="true">${fill}<path${rec} d="${BOX}"/>${n && sets > 1 ? `<text x="18" y="23.5">${n}</text>` : ''}</svg></button>`
  }
  const words = (i) => `<span class="tn"><b>${i.name}</b>${i.plan ? ` <span>${i.plan}</span>` : ''}</span>`
  const week = (t) => `<div class="days"><span></span>${DAYS.map((d) => `<b>${d}</b>`).join('')}</div>${t.items.map((x, i) => `<div class="row">${words(x)}${DAYS.map((_, d) => box(t, i, d)).join('')}</div>`).join('')}`
  const today = () => {
    const due = TRACKERS.map((t) => [t, t.items.map((x, i) => i).filter((i) => t.items[i].days.includes(TODAY))]).filter(([, l]) => l.length)
    const n = due.flatMap(([, l]) => l).length
    const done = due.flatMap(([t, l]) => l.filter((i) => t.items[i].marks[TODAY] >= t.items[i].sets)).length
    return `<div class="plan"><p>Planned for Tue 29 Dec <b>${done ? `${done} of ${n} done` : `${n} to do`}</b></p><div class="tiles">${due.map(([t, l]) => `<section class="tile"><h3><span class="line" style="--line-colour:var(--tracker-${t.colour})">${t.name}</span></h3>${l.map((i) => `<div class="do">${box(t, i, TODAY)}${words(t.items[i])}</div>`).join('')}</section>`).join('')}</div></div>`
  }
  const body = (i) => (i === 0 ? today() : week(SCREENS[i]))

  app.innerHTML = `<header class="band"><button type="button" class="menu" aria-label="Menu">${MENU}</button><h1><span></span></h1><i class="foot"></i></header>
    <nav class="dots" aria-label="Trackers">${SCREENS.map((s, i) => `<button type="button" class="dot" data-go="${i}" aria-label="Go to ${s.name}"><i></i><span class="bubble" aria-hidden="true">${s.name}</span></button>`).join('')}</nav>
    <main>${SCREENS.map((s, i) => `<section class="screen" aria-label="${s.name}">${body(i)}</section>`).join('')}</main>
    <button type="button" class="next">${DOWN}</button>`
  const screens = [...app.querySelectorAll('.screen')]
  const dots = [...app.querySelectorAll('.dot')]
  const title = app.querySelector('h1 span')
  const next = app.querySelector('.next')

  function show() {
    const s = SCREENS[at]
    title.textContent = s.name
    // A long name steps down until it fits, as the app's does.
    title.parentElement.style.fontSize = ''
    for (let px = parseFloat(getComputedStyle(title.parentElement).fontSize); px > 20 && title.scrollWidth > title.parentElement.clientWidth; px -= 1) title.parentElement.style.fontSize = px + 'px'
    const foot = app.querySelector('.foot')
    foot.style.width = `${title.offsetWidth}px`
    foot.style.background = s.colour ? `var(--tracker-${s.colour})` : 'transparent'
    dots.forEach((d, i) => (i === at ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')))
    screens.forEach((e, i) => { e.classList.toggle('on', i === at); e.inert = i !== at })
    next.hidden = at === SCREENS.length - 1
    next.setAttribute('aria-label', `Go to ${SCREENS[at + 1]?.name ?? ''}`)
  }
  let moving = false
  function go(to, way = Math.sign(to - at)) {
    to = (to + SCREENS.length) % SCREENS.length
    if (to === at) return
    screens.forEach((e) => e.getAnimations().forEach((a) => a.id === 'move' && a.cancel()))
    const from = screens[at]
    const into = screens[to]
    into.scrollTop = 0
    at = to
    show()
    if (still.matches) return
    moving = true
    const course = { id: 'move', duration: innerWidth < 760 ? 500 : 260, easing: innerWidth < 760 ? 'ease-in-out' : 'cubic-bezier(.2,.7,.2,1)' }
    from.animate([{ transform: 'none' }, { transform: `translateY(${-way * 100}%)` }], course)
    const slide = into.animate([{ transform: `translateY(${way * 100}%)` }, { transform: 'none' }], course)
    slide.onfinish = () => { moving = false }
  }

  app.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.dataset.go) go(Number(b.dataset.go))
    else if (b === next) go(at + 1)
    else if (b.dataset.mark) {
      const [t, i, d] = b.dataset.mark.split('.').map(Number)
      const x = TRACKERS[t].items[i]
      x.marks[d] = x.marks[d] >= x.sets ? 0 : x.marks[d] + 1
      screens[0].innerHTML = body(0)
      screens[t + 1].innerHTML = body(t + 1)
      screens[at].querySelector(`[data-mark="${b.dataset.mark}"]`)?.focus({ preventScroll: true })
    }
  })

  dots.forEach((d) => {
    d.addEventListener('pointerdown', () => d.classList.add('pressed'))
    d.addEventListener('pointerleave', () => d.classList.remove('pressed'))
    d.addEventListener('blur', () => d.classList.remove('pressed'))
  })

  // The push from an edge: one move a gesture. What is left of the swipe is held until it stops.
  const edge = (way) => {
    const s = screens[at]
    return way > 0 ? s.scrollTop + s.clientHeight >= s.scrollHeight - 1 : s.scrollTop <= 0
  }
  let push = 0
  let last = 0
  let held = false
  app.addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
    const quiet = e.timeStamp - last
    last = e.timeStamp
    if (quiet > 150) held = false
    if (quiet > 650) push = 0
    const step = e.deltaY * (e.deltaMode ? 40 : 1)
    if (!edge(step)) { held = true; push = 0; return }
    e.preventDefault()
    if (held || moving) return
    push = Math.sign(push) === Math.sign(step) ? push + step : step
    if (Math.abs(push) < 150) return
    held = true
    push = 0
    go(at + Math.sign(step), Math.sign(step))
  }, { passive: false })
  let touch = null
  app.addEventListener('touchstart', (e) => { touch = { y: e.touches[0].clientY, foot: edge(1), top: edge(-1) } }, { passive: true })
  app.addEventListener('touchend', (e) => {
    const pull = touch ? touch.y - e.changedTouches[0].clientY : 0
    if (Math.abs(pull) > innerHeight * 0.12 && (pull > 0 ? touch.foot : touch.top)) go(at + Math.sign(pull), Math.sign(pull))
    touch = null
  })
  addEventListener('keydown', (e) => {
    const way = { PageDown: 1, PageUp: -1 }[e.key]
    if (way) { e.preventDefault(); go(at + way, way) }
  })

  const FOLDED = matchMedia('(max-width: 759px), (orientation: portrait) and (max-width: 999px)')
  // The mockup's own switch, not part of the design. With no pick, the recommended one.
  const picks = document.getElementById('picks')
  const gaps = document.getElementById('gaps')
  let picked = null
  const look = () => {
    const [hash, ...more] = location.hash.slice(1).split('-')
    const option = picked ?? (['now', 'a', 'b', 'c'].includes(hash) ? hash : 'b')
    app.dataset.option = option
    app.dataset.place = FOLDED.matches ? 'side' : 'row'
    picks.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.pick === option))
    const theme = more.find((x) => x === 'dark' || x === 'light')
    for (const e of [app, picks]) {
      if (theme) e.dataset.theme = theme
      else delete e.dataset.theme
    }
    // What the picture shows, measured: the space from the colour line to the dots, and to the hairline.
    const at = (sel) => app.querySelector(sel).getBoundingClientRect()
    const ring = at('.dot i')
    const px = (n) => `${Math.round(n)}px`
    gaps.textContent = FOLDED.matches ? 'Unchanged on a phone' : `${px(ring.top - at('.foot').bottom)} above, ${px(at('.band').bottom - 1 - ring.bottom)} below`
  }
  picks.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    picked = b.dataset.pick
    look()
  })
  addEventListener('hashchange', () => { picked = null; look() })
  FOLDED.addEventListener('change', look)
  addEventListener('resize', () => { show(); look() })
  look()
  show()
  document.fonts.ready.then(() => { show(); look() })
}

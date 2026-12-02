// Question 2: the Edit plan bar easing in. EB.mount(el, { option }) draws the week into `el`
// (bar.css) and returns toggle(). Entering Edit plan puts the bar into the flow and the page
// moves down under it, all in one frame in the app today. Here, as the app would do it, the
// layout switches first, then the bar and the page are animated from where they were to where
// they are now (Web Animations), so nothing jumps.
//   option 'a'  Slide together: the bar slides down and the page eases down with it, 300ms in, 200ms out (picked).
//   option 'b'  Slide over, then settle: the bar slides over the page in 220ms, then the page
//               eases down under it, 200ms after a 100ms start.
//   option 'c'  Drop and fade: the bar fades in from 16px up and the page eases down, 160ms.
// reduce (EB.reduce = true, or the device's prefers-reduced-motion with EB.followDevice): the
// bar and the frame fade, 150ms, and nothing moves (John's pick: "fade under reduce").
;(() => {
  const DAYS = ['Mon 30', 'Tue 1', 'Wed 2', 'Thu 3', 'Fri 4', 'Sat 5', 'Sun 6']
  const ROWS = [
    ['Push Ups', '2 × 10', ['on', 'on', 'part', '', '', '', '']],
    ['Back extensions', '3 × 120 s', ['on', 'on', '', '', '', '', '']],
    ['Hangs', '2 × 30 s', ['on', 'on', '', '', '', '', '']],
    ['Deep Squats', '1 × 120 s', ['', '', 'on', '', '', '', '']],
  ]
  const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const chev = (l) => icon(`<path d="${l ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'}"/>`)
  const gear = icon('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>')
  const plus = icon('<path d="M12 5v14M5 12h14"/>')
  const print = icon('<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 9V3h12v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>')
  const pencil = icon('<path d="M21.2 6.8a1 1 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8l-1.3 4.4 4.4-1.3a2 2 0 0 0 .8-.5zM15 5l4 4"/>')

  const TIMING = {
    a: { enter: { bar: [300, 0], page: [300, 0], ease: 'cubic-bezier(.2,.8,.2,1)' },
         exit: { bar: [200, 0], page: [200, 0], ease: 'cubic-bezier(.4,0,.8,.4)' } },
    b: { enter: { bar: [220, 0], page: [200, 100], ease: 'cubic-bezier(.2,.8,.2,1)' },
         exit: { bar: [180, 60], page: [180, 0], ease: 'cubic-bezier(.4,0,.8,.4)' } },
    c: { enter: { bar: [160, 0], page: [160, 0], ease: 'ease-out', drop: 16 },
         exit: { bar: [120, 0], page: [140, 0], ease: 'ease-in', drop: 16 } },
  }

  function mount(el, o = {}) {
    el.classList.add('ebp')
    const head = DAYS.map((d) => `<div class="ebp-head">${d}</div>`).join('')
    const body = ROWS.map(([n, c, days]) =>
      `<div class="ebp-name">${n}<span class="ebp-chip">${c}</span><span class="ebp-pencil">${pencil}</span></div>` +
      days.map((x) => `<div class="ebp-cell"><span class="ebp-box ${x}"></span></div>`).join('')).join('')
    el.innerHTML =
      `<div class="ebp-view"><header class="ebp-bar"><span class="ebp-week"><i>${chev(true)}</i>30 Nov – 6 Dec<i>${chev(false)}</i></span>` +
      `<span class="ebp-actions"><span>${plus}Add tracker</span><span>${gear}Settings</span><span>${print}Print</span></span></header>` +
      `<main class="ebp-page"><h3 class="ebp-title">Strength &amp; Mobility</h3><div class="ebp-grid"><div class="ebp-corner"></div>${head}${body}</div>` +
      `<span class="ebp-add">+ Add exercise</span></main><div class="ebp-frame"></div></div>`
    const bar = el.querySelector('.ebp-bar')
    const page = el.querySelector('.ebp-page')
    const frame = el.querySelector('.ebp-frame')
    let running = []

    function reduced() {
      if (EB.reduce !== null) return EB.reduce
      return matchMedia('(prefers-reduced-motion: reduce)').matches
    }

    function toggle() {
      running.forEach((a) => a.cancel())
      const option = el.dataset.option || o.option || 'a'
      const entering = !el.classList.contains('is-edit')
      const before = page.getBoundingClientRect().top
      el.classList.toggle('is-edit', entering)
      const moved = before - page.getBoundingClientRect().top
      const t = TIMING[option][entering ? 'enter' : 'exit']
      const anim = []
      if (reduced()) {
        // Nothing moves: the bar and the frame fade in, or out.
        const fade = entering ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }]
        anim.push(frame.animate(fade, { duration: 150 }))
        if (entering) anim.push(bar.animate(fade, { duration: 150 }))
        else anim.push(bar.animate([{ transform: 'none', opacity: 1 }, { transform: 'none', opacity: 0 }], { duration: 150 }))
      } else {
        const out = t.drop ? `translateY(${-t.drop}px)` : 'translateY(-100%)'
        const barFrames = entering
          ? [{ transform: out, opacity: t.drop ? 0 : 1 }, { transform: 'none', opacity: 1 }]
          : [{ transform: 'none', opacity: 1 }, { transform: out, opacity: t.drop ? 0 : 1 }]
        anim.push(bar.animate(barFrames, { duration: t.bar[0], delay: t.bar[1], easing: t.ease, fill: 'backwards' }))
        anim.push(page.animate([{ transform: `translateY(${moved}px)` }, { transform: 'none' }],
          { duration: t.page[0], delay: t.page[1], easing: t.ease, fill: 'backwards' }))
        anim.push(frame.animate(entering ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }],
          { duration: Math.max(t.bar[0], t.page[0]) }))
        // Leaving, the frame has already gone in the layout; hold it while it fades.
      }
      if (!entering) {
        el.classList.add('is-leaving')
        Promise.all(anim.map((a) => a.finished.catch(() => {}))).then(() => el.classList.remove('is-leaving'))
      }
      running = anim
      return entering
    }
    return { toggle }
  }

  window.EB = { mount, reduce: null }
})()

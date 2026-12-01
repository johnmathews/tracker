// Press animations on the DayMark (paths.js holds its own paths). Three consumers on the page:
//   .fx-card[data-fx]      one box per animation: a press adds a set and plays it.
//   .stage[data-live]      a week of the Strength tracker with the real presses (K201); the
//                          animation is the one picked in the .seg[data-fx-pick] above it.
//   .choice[data-fx]       Settings rows: picking a row plays its animation on its sample box.
// Every particle is drawn in the pen of the box after the press, the marker's own colour.
// Under prefers-reduced-motion nothing plays, as in the app.
;(() => {
  let REDUCED = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  const KINDS = ['pop', 'wiggle', 'stardust', 'explosion', 'fireworks', 'whirlpool', 'ripple', 'stamp', 'splat']
  let lastRandom = null
  const pickRandom = () => {
    const pool = KINDS.filter((k) => k !== lastRandom)
    lastRandom = pool[Math.floor(Math.random() * pool.length)]
    return lastRandom
  }

  // ---------- The box (as in 261130-count-look-and-presses, variation D) ----------
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const MAX = 20
  const CYCLE = [null, ['great', 'zigzag'], ['partial', 'zigzag'], ['missed', 'zigzag'],
    ['great', 'hatch'], ['partial', 'hatch'], ['missed', 'hatch']]
  const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }
  const rand = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const variation = (key) => {
    const r = rand(hash(key))
    const k = Math.floor(r() * 8)
    const turn = `rotate(${(k % 4) * 90} 18 18)` + (k >= 4 ? ' translate(36 0) scale(-1 1)' : '')
    const a = (r() * 2 - 1) * 7, dx = r() * 2 - 1, dy = r() * 2 - 1, s = 0.95 + r() * 0.1
    return `translate(${18 + dx} ${18 + dy}) rotate(${a.toFixed(2)}) scale(${s.toFixed(3)}) translate(-18 -18) ${turn}`
  }
  const look = (row, day) => {
    if (row.sets) return day.count ? { pen: day.count >= row.sets ? 'great' : 'partial', drawing: 'solid', count: day.count } : null
    const step = CYCLE[day.step]
    return step ? { pen: step[0], drawing: step[1], count: 0 } : null
  }
  const svg = (l, key) => {
    const fill = l ? `<path class="ink" d="${PATHS[l.drawing]}" data-pen="${l.pen}" fill-rule="evenodd" transform="${variation(key)}"/>` : ''
    const count = l && l.count
      ? `<text class="count" x="18" y="18" text-anchor="middle" dominant-baseline="central" font-size="18">${l.count}</text>` : ''
    return `<svg viewBox="0 0 36 36" aria-hidden="true">${fill}<path class="outline" d="${PATHS.box}" fill="none" stroke-width="1.75"/>${count}</svg>`
  }
  const words = (row, day) => {
    const l = look(row, day)
    if (!l) return 'empty'
    if (row.sets) return `${day.count} of ${row.sets} sets`
    return { great: 'done', partial: 'partly done', missed: 'too difficult' }[l.pen]
  }
  const PEN_VAR = { great: 'var(--pen)', partial: 'var(--pen-partial)', missed: 'var(--pen-missed)' }

  // ---------- The animations ----------
  // A layer over the box, as wide as three boxes, that ignores the pointer. Particles are small
  // divs in currentColor, moved with the Web Animations API, then removed.
  const layerFor = (btn, pen) => {
    const layer = document.createElement('div')
    layer.className = 'fx-layer'
    layer.style.color = PEN_VAR[pen] || 'var(--pen)'
    btn.append(layer)
    return layer
  }
  const dot = (layer, size, extra = '') => {
    const d = document.createElement('i')
    d.className = 'fx-dot ' + extra
    d.style.width = d.style.height = `${size}px`
    d.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`
    layer.append(d)
    return d
  }
  const done = (layer, ms) => setTimeout(() => layer.remove(), ms + 60)
  const art = (btn) => btn.querySelector('svg')
  const rnd = (a, b) => a + Math.random() * (b - a)

  const FX = {
    // A quick swell of the mark, and back.
    pop(btn) {
      art(btn)?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)', offset: 0.4 }, { transform: 'scale(1)' }],
        { duration: 220, easing: 'ease-out' })
    },
    // The box shakes its head: a few small turns either way.
    wiggle(btn) {
      art(btn)?.animate([0, -9, 8, -6, 4, -2, 0].map((a) => ({ transform: `rotate(${a}deg)` })),
        { duration: 420, easing: 'ease-in-out' })
    },
    // A few tiny four-point stars rise from the box and fade.
    stardust(btn, pen) {
      const layer = layerFor(btn, pen)
      for (let i = 0; i < 9; i++) {
        const s = dot(layer, rnd(5, 9), 'star')
        const x0 = rnd(-24, 24), y0 = rnd(-10, 22)
        const ms = rnd(650, 950)
        s.animate([
          { transform: `translate(${x0}px, ${y0}px) scale(0) rotate(0deg)`, opacity: 0 },
          { transform: `translate(${x0 * 1.1}px, ${y0 - 14}px) scale(1) rotate(45deg)`, opacity: 1, offset: 0.3 },
          { transform: `translate(${x0 * 1.25}px, ${y0 - 38}px) scale(0.3) rotate(120deg)`, opacity: 0 },
        ], { duration: ms, delay: i * 35, easing: 'ease-out', fill: 'backwards' })
      }
      done(layer, 950 + 9 * 35)
    },
    // Dots and short streaks burst out from the box; the box jolts.
    explosion(btn, pen) {
      const layer = layerFor(btn, pen)
      art(btn)?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1)', offset: 0.25 }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' })
      const n = 16
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rnd(-0.15, 0.15)
        const dist = rnd(40, 64)
        const streak = i % 2 === 0
        const p = dot(layer, streak ? 0 : rnd(4, 6), streak ? 'streak' : '')
        if (streak) { p.style.width = '10px'; p.style.height = '3px'; p.style.margin = '-1.5px 0 0 -5px' }
        const deg = (a * 180) / Math.PI
        p.animate([
          { transform: `rotate(${deg}deg) translateX(14px) scale(1)`, opacity: 1 },
          { transform: `rotate(${deg}deg) translateX(${dist}px) scale(0.4)`, opacity: 0 },
        ], { duration: rnd(420, 560), easing: 'cubic-bezier(.15,.8,.3,1)' })
      }
      done(layer, 560)
    },
    // A spark climbs from the box and bursts into a ring that drifts down; a second, smaller one follows.
    fireworks(btn, pen) {
      const layer = layerFor(btn, pen)
      const burst = (x, top, delay, size) => {
        const spark = dot(layer, 4)
        spark.animate([
          { transform: 'translate(0px, 10px)', opacity: 0 },
          { transform: 'translate(0px, 0px)', opacity: 1, offset: 0.15 },
          { transform: `translate(${x}px, ${top}px)`, opacity: 1 },
        ], { duration: 320, delay, easing: 'ease-out', fill: 'both' }).onfinish = () => spark.remove()
        const n = 12
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2
          const p = dot(layer, 3.5)
          const ex = x + Math.cos(a) * size, ey = top + Math.sin(a) * size
          p.animate([
            { transform: `translate(${x}px, ${top}px) scale(1)`, opacity: 0 },
            { transform: `translate(${x}px, ${top}px) scale(1)`, opacity: 1, offset: 0.01 },
            { transform: `translate(${ex}px, ${ey}px) scale(1)`, opacity: 1, offset: 0.55 },
            { transform: `translate(${ex}px, ${ey + 12}px) scale(0.5)`, opacity: 0 },
          ], { duration: 700, delay: delay + 320, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'backwards' })
        }
      }
      burst(-8, -58, 0, 22)
      burst(18, -42, 220, 14)
      done(layer, 220 + 320 + 700)
    },
    // Dots circle in towards the box and vanish into it; the mark turns in after them.
    whirlpool(btn, pen) {
      const layer = layerFor(btn, pen)
      const n = 10, steps = 10
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2
        const frames = []
        for (let k = 0; k <= steps; k++) {
          const t = k / steps
          const r = 52 * (1 - t) + 4 * t
          const a = a0 + t * Math.PI * 1.6
          frames.push({ transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px) scale(${1 - 0.6 * t})`, opacity: t < 0.1 ? t * 10 : 1 - Math.max(0, t - 0.75) * 4 })
        }
        dot(layer, 4.5).animate(frames, { duration: 600, easing: 'ease-in' })
      }
      art(btn)?.animate([{ transform: 'rotate(-40deg) scale(0.86)' }, { transform: 'rotate(-40deg) scale(0.86)', offset: 0.55 }, { transform: 'rotate(0deg) scale(1)' }],
        { duration: 820, easing: 'cubic-bezier(.2,.8,.3,1.2)' })
      done(layer, 620)
    },
    // A ring in the pen grows out of the box and fades, like a drop in water.
    ripple(btn, pen) {
      const layer = layerFor(btn, pen)
      for (const [delay, to] of [[0, 1.75], [140, 1.45]]) {
        const ring = document.createElement('i')
        ring.className = 'fx-ring'
        layer.append(ring)
        ring.animate([{ transform: 'scale(0.9)', opacity: 0.9 }, { transform: `scale(${to})`, opacity: 0 }],
          { duration: 560, delay, easing: 'ease-out', fill: 'backwards' })
      }
      done(layer, 700)
    },
    // The mark lands like a rubber stamp: big and light, then down hard with a small bounce.
    stamp(btn) {
      art(btn)?.animate([
        { transform: 'scale(1.35)', opacity: 0.25 },
        { transform: 'scale(0.92)', opacity: 1, offset: 0.55 },
        { transform: 'scale(1.03)', offset: 0.8 },
        { transform: 'scale(1)' },
      ], { duration: 280, easing: 'ease-in' })
    },
    // Marker ink flicks out past the box in a few blots, then dries away.
    splat(btn, pen) {
      const layer = layerFor(btn, pen)
      for (let i = 0; i < 6; i++) {
        const a = rnd(0, Math.PI * 2)
        const r = rnd(32, 42)
        const b = dot(layer, rnd(5, 10), 'blot')
        b.style.borderRadius = `${rnd(35, 65)}% ${rnd(35, 65)}% ${rnd(35, 65)}% ${rnd(35, 65)}%`
        const x = Math.cos(a) * r, y = Math.sin(a) * r
        b.animate([
          { transform: `translate(${x * 0.6}px, ${y * 0.6}px) scale(0.2)`, opacity: 1 },
          { transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 1, offset: 0.2 },
          { transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 1, offset: 0.6 },
          { transform: `translate(${x}px, ${y}px) scale(0.9)`, opacity: 0 },
        ], { duration: 640, easing: 'ease-out' })
      }
      art(btn)?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)', offset: 0.2 }, { transform: 'scale(1)' }], { duration: 200 })
      done(layer, 640)
    },
  }

  const play = (kind, btn, pen) => {
    if (REDUCED || !kind || kind === 'none') return null
    const k = kind === 'random' ? pickRandom() : kind
    FX[k](btn, pen)
    return k
  }
  const NAMES = { pop: 'Pop', wiggle: 'Wiggle', stardust: 'Stardust', explosion: 'Explosion', fireworks: 'Fireworks', whirlpool: 'Whirlpool', ripple: 'Ripple', stamp: 'Stamp', splat: 'Splat' }

  if (REDUCED) {
    for (const n of document.querySelectorAll('.reduced-note')) n.hidden = false
    document.querySelector('[data-motion-anyway]')?.addEventListener('click', (e) => {
      REDUCED = false
      e.currentTarget.closest('.reduced-note').textContent = 'The animations play on this page now. Press any box.'
    })
  }

  // ---------- 1. The gallery: one box per animation ----------
  for (const card of document.querySelectorAll('.fx-card')) {
    const btn = card.querySelector('.mark')
    const kind = card.dataset.fx
    const row = { name: 'Push Ups', sets: 2 }
    const day = { count: Number(card.dataset.start || 1) }
    const draw = () => {
      btn.innerHTML = svg(look(row, day), `gallery|${kind}`)
      btn.setAttribute('aria-label', `${NAMES[kind] || kind}: Push Ups, ${words(row, day)}. Press to add a set.`)
    }
    draw()
    btn.addEventListener('click', () => {
      day.count = day.count >= 5 ? 1 : day.count + 1
      draw()
      play(kind, btn, look(row, day).pen)
    })
  }

  // ---------- 2. The week, with the real presses ----------
  const ROWS = [
    { name: 'Back extensions', chip: '3 × 2 min', sets: 3, counts: [3, 4, 2, 3, 0, 1, 0] },
    { name: 'Push Ups', chip: '2 × 10', sets: 2, counts: [2, 2, 3, 1, 2, 0, 0] },
    { name: 'Hangs', chip: '2 × 30 s', sets: 2, counts: [2, 0, 2, 2, 1, 2, 0] },
    { name: 'Plank', chip: '45 s', sets: 0, steps: [1, 2, 0, 4, 1, 0, 0] },
  ]
  let picked = 'random'
  for (const seg of document.querySelectorAll('[data-fx-pick]')) {
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-fx]')
      if (!b) return
      picked = b.dataset.fx
      for (const x of seg.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b))
    })
  }
  const LONG_MS = 500, TRIPLE_GAP_MS = 400, MOVE_PX = 10
  for (const stage of document.querySelectorAll('.stage')) {
    const log = stage.parentElement.querySelector('.log')
    const data = ROWS.map((row) => DAYS.map((_, i) => ({ count: row.counts ? row.counts[i] : 0, step: row.steps ? row.steps[i] : 0 })))
    const head = `<thead><tr><th class="c-name"><span class="vh">Exercise</span></th>${DAYS.map((d) => `<th class="d" scope="col">${d}</th>`).join('')}</tr></thead>`
    const body = ROWS.map((row, r) => `<tr><th scope="row"><span class="nl"><span class="name">${row.name}</span><span class="chip">${row.chip}</span></span></th>` +
      DAYS.map((_, i) => `<td><div class="day"><button type="button" class="mark" data-r="${r}" data-i="${i}"></button></div></td>`).join('') + '</tr>').join('')
    stage.innerHTML = `<table class="grid"><colgroup><col class="c-name">${DAYS.map(() => '<col>').join('')}</colgroup>${head}<tbody>${body}</tbody></table>`

    const draw = (btn) => {
      const row = ROWS[btn.dataset.r], day = data[btn.dataset.r][btn.dataset.i], d = DAYS[btn.dataset.i]
      const l = look(row, day)
      btn.innerHTML = svg(l, `${row.name}|${d}`)
      btn.setAttribute('aria-label', `${row.name}, ${d}, ${words(row, day)}`)
    }
    // A press that adds plays the animation: one more set, or a day without sets that lands on
    // done (green). A step back, an empty, a yellow or a red step plays nothing.
    const act = (btn, how, said) => {
      const row = ROWS[btn.dataset.r], day = data[btn.dataset.r][btn.dataset.i]
      const before = row.sets ? day.count : day.step
      if (row.sets) {
        if (how === 'add') day.count = Math.min(day.count + 1, MAX)
        if (how === 'less') day.count = Math.max(day.count - 1, 0)
        if (how === 'empty') day.count = 0
      } else {
        if (how === 'add') day.step = (day.step + 1) % CYCLE.length
        if (how === 'less') day.step = Math.max(day.step - 1, 0)
        if (how === 'empty') day.step = 0
      }
      draw(btn)
      const l = look(row, day)
      const grew = row.sets ? day.count > before : how === 'add' && l?.pen === 'great'
      const shown = how === 'add' && grew ? play(picked, btn, l.pen) : null
      if (log) log.textContent = `${row.name}, ${DAYS[btn.dataset.i]}: ${said} → ${words(row, day)}` +
        (shown ? ` · ${NAMES[shown]}` : how === 'add' && !grew ? ' · no animation' : '')
    }
    for (const btn of stage.querySelectorAll('.mark')) {
      draw(btn)
      let timer = null, start = null, last = 0, streak = 0
      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return
        start = [e.clientX, e.clientY]
        timer = setTimeout(() => { timer = null; streak = 0; act(btn, 'less', 'long press'); navigator.vibrate?.(10) }, LONG_MS)
      })
      btn.addEventListener('pointermove', (e) => {
        if (timer && start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > MOVE_PX) { clearTimeout(timer); timer = null; start = null }
      })
      const cancel = () => { if (timer) clearTimeout(timer); timer = null; start = null }
      btn.addEventListener('pointercancel', cancel)
      btn.addEventListener('pointerleave', cancel)
      btn.addEventListener('pointerup', () => {
        if (!timer) return
        cancel()
        const now = performance.now()
        streak = now - last < TRIPLE_GAP_MS ? streak + 1 : 1
        last = now
        if (streak >= 3) { streak = 0; act(btn, 'empty', 'triple press') } else act(btn, 'add', 'press')
      })
      btn.addEventListener('contextmenu', (e) => e.preventDefault())
      btn.addEventListener('click', (e) => e.preventDefault())
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(btn, 'add', e.key === ' ' ? 'Space' : 'Enter') }
        if (e.key === 'Backspace') { e.preventDefault(); act(btn, 'less', 'Backspace') }
        if (e.key === 'Delete') { e.preventDefault(); act(btn, 'empty', 'Delete') }
      })
    }
  }

  // ---------- 3. Settings: a RadioCard per animation ----------
  for (const group of document.querySelectorAll('.choices[data-fx-group]')) {
    const sample = group.parentElement.querySelector('.fx-sample .mark')
    const rows = [...group.querySelectorAll('[role="radio"]')]
    for (const row of rows) {
      const box = row.querySelector('.mark')
      if (box) box.innerHTML = svg({ pen: 'great', drawing: 'solid', count: 2 }, `settings|${row.dataset.fx}`)
    }
    if (sample) sample.innerHTML = svg({ pen: 'great', drawing: 'solid', count: 2 }, 'settings|sample')
    const choose = (row) => {
      rows.forEach((r) => { r.setAttribute('aria-checked', String(r === row)); r.tabIndex = r === row ? 0 : -1 })
      const target = row.querySelector('.mark') || sample
      if (target) play(row.dataset.fx, target, 'great')
    }
    group.addEventListener('click', (e) => { const row = e.target.closest('[role="radio"]'); if (row) choose(row) })
    group.addEventListener('keydown', (e) => {
      const row = e.target.closest('[role="radio"]')
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
      if (!row || !d) return
      e.preventDefault()
      const next = rows[(rows.indexOf(row) + d + rows.length) % rows.length]
      choose(next)
      next.focus()
    })
    sample?.addEventListener('click', () => {
      const row = rows.find((r) => r.getAttribute('aria-checked') === 'true')
      if (row) play(row.dataset.fx, sample, 'great')
    })
  }
})()

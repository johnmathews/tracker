// Draws each .stage as a week of the Strength tracker, with the DayMark's own paths (paths.js).
// data-vary picks the drawing's variation: none, turn, tilt or both. data-live makes the boxes
// press: a press adds a set, a long press takes one off, a triple press empties the box.
;(() => {
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const MAX = 20
  const LONG_MS = 500
  const TRIPLE_GAP_MS = 400
  const MOVE_PX = 10
  // An exercise without sets steps great, partial, missed in the zigzag, then in the hatch.
  const CYCLE = [null, ['great', 'zigzag'], ['partial', 'zigzag'], ['missed', 'zigzag'],
    ['great', 'hatch'], ['partial', 'hatch'], ['missed', 'hatch']]
  const ROWS = [
    { name: 'Back extensions', chip: '3 × 2 min', sets: 3, counts: [3, 4, 2, 3, 0, 1, 0] },
    { name: 'Push Ups', chip: '2 × 10', sets: 2, counts: [2, 2, 3, 1, 2, 0, 0] },
    { name: 'Hangs', chip: '2 × 30 s', sets: 2, counts: [2, 0, 2, 2, 1, 2, 0] },
    { name: 'Plank', chip: '45 s', sets: 0, steps: [1, 2, 0, 4, 1, 0, 0] },
  ]

  // A small seeded random, so a box's variation follows from its row and day alone.
  const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }
  const rand = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const variation = (vary, key) => {
    if (vary === 'none') return ''
    const r = rand(hash(key))
    const k = Math.floor(r() * 8)
    const turn = `rotate(${(k % 4) * 90} 18 18)` + (k >= 4 ? ' translate(36 0) scale(-1 1)' : '')
    const a = (r() * 2 - 1) * 7, dx = r() * 2 - 1, dy = r() * 2 - 1, s = 0.95 + r() * 0.1
    const tilt = `translate(${18 + dx} ${18 + dy}) rotate(${a.toFixed(2)}) scale(${s.toFixed(3)}) translate(-18 -18)`
    if (vary === 'turn') return turn
    if (vary === 'tilt') return tilt
    return `${tilt} ${turn}`
  }

  const look = (row, day) => {
    if (row.sets) {
      const n = day.count
      return n ? { pen: n >= row.sets ? 'great' : 'partial', drawing: 'solid', count: n } : null
    }
    const step = CYCLE[day.step]
    return step ? { pen: step[0], drawing: step[1], count: 0 } : null
  }

  const svg = (row, day, vary, key) => {
    const l = look(row, day)
    const fill = l ? `<path d="${PATHS[l.drawing]}" data-pen="${l.pen}" fill-rule="evenodd" transform="${variation(vary, key)}"/>` : ''
    const count = l && l.count
      ? `<text class="count" data-pen="${l.pen}" x="18" y="18" text-anchor="middle" dominant-baseline="central" font-size="18">${l.count}</text>`
      : ''
    return `<svg viewBox="0 0 36 36" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">${fill}` +
      `<path class="outline" d="${PATHS.box}" fill="none" stroke-width="1.75"/>${count}</svg>`
  }

  const words = (row, day) => {
    const l = look(row, day)
    if (!l) return 'empty'
    if (row.sets) return `${day.count} of ${row.sets} sets`
    return { great: 'done', partial: 'partly done', missed: 'too difficult' }[l.pen]
  }

  // The presses. A counted row: +1 up to 20, −1 down to empty, or empty. Plank: the cycle.
  const press = (row, day, how) => {
    if (row.sets) {
      if (how === 'add') day.count = Math.min(day.count + 1, MAX)
      if (how === 'less') day.count = Math.max(day.count - 1, 0)
      if (how === 'empty') day.count = 0
    } else {
      if (how === 'add') day.step = (day.step + 1) % CYCLE.length
      if (how === 'less') day.step = Math.max(day.step - 1, 0)
      if (how === 'empty') day.step = 0
    }
  }

  for (const stage of document.querySelectorAll('.stage')) {
    const vary = stage.dataset.vary || 'none'
    const live = stage.hasAttribute('data-live')
    const log = stage.parentElement.querySelector('.log')
    const data = ROWS.map((row) => DAYS.map((_, i) => ({ count: row.counts ? row.counts[i] : 0, step: row.steps ? row.steps[i] : 0 })))
    const head = `<thead><tr><th class="c-name"><span class="vh">Exercise</span></th>${DAYS.map((d) => `<th class="d" scope="col">${d}</th>`).join('')}</tr></thead>`
    const body = ROWS.map((row, r) => `<tr><th scope="row"><span class="nl"><span class="name">${row.name}</span><span class="chip">${row.chip}</span></span></th>` +
      DAYS.map((_, i) => `<td><div class="day"><button type="button" class="mark" data-r="${r}" data-i="${i}"></button></div></td>`).join('') + '</tr>').join('')
    stage.innerHTML = `<table class="grid"><colgroup><col class="c-name">${DAYS.map(() => '<col>').join('')}</colgroup>${head}<tbody>${body}</tbody></table>`

    const draw = (btn) => {
      const row = ROWS[btn.dataset.r], day = data[btn.dataset.r][btn.dataset.i], d = DAYS[btn.dataset.i]
      const l = look(row, day)
      btn.innerHTML = svg(row, day, vary, `${row.name}|${d}`)
      if (l) btn.dataset.mark = l.pen; else delete btn.dataset.mark
      btn.setAttribute('aria-pressed', String(Boolean(l)))
      btn.setAttribute('aria-label', `${row.name}, ${d}, ${words(row, day)}`)
    }
    const act = (btn, how, said) => {
      const row = ROWS[btn.dataset.r], day = data[btn.dataset.r][btn.dataset.i]
      press(row, day, how)
      draw(btn)
      if (log) log.textContent = `${row.name}, ${DAYS[btn.dataset.i]}: ${said} → ${words(row, day)}`
    }

    for (const btn of stage.querySelectorAll('.mark')) {
      draw(btn)
      if (!live) { btn.tabIndex = -1; continue }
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
        if (!timer) return // a long press, or a press that turned into a scroll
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
})()

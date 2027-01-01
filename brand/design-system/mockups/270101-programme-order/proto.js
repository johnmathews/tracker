/* Draws the live screens: [data-grid] a tracker's week on a phone, [data-today] the Today screen and
   [data-order] the Order tab. Sizes are the app's at u = 1, scaled to the column. The data is John's
   own for Fri 1 Jan 2027, under the shifting order. */
(() => {
  const BOX = 'M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z'
  const STAMP = 'M5.8 33.2C5.2 33 4.9 32.7 4.9 32.4C4.9 31.9 4.6 31.8 3.3 31.7C2 31.6 1.9 31.6 1.6 31.1C1.4 30.8 1.3 30.2 1.3 29.7C1.2 29.4 1.6 29.1 2.2 29C2.5 29 2.7 29 2.8 28.9C2.9 28.8 3.1 28.7 3.2 28.7C3.6 28.7 3.7 28.5 3.5 27.6C3.4 26.8 3.5 23.7 3.6 23.3C3.6 23.3 3.7 23 3.7 22.7C3.8 22.2 3.8 22 3.9 21.3C4 20.8 4.1 20.7 4.3 20.6C4.4 20.5 4.5 20.4 4.5 20.1C4.5 19.8 4.5 19.7 4.8 19.6C5.2 19.4 5.2 17.9 4.8 17.3C4.7 17.1 4.6 16.2 4.6 16C4.7 15.9 4.7 15.8 4.6 15.7C4.6 15.5 4.6 15.2 4.6 14C4.6 12.5 4.5 12.3 4.3 12.3C4 12.3 3.4 9.5 3.5 8.4C3.5 8.2 3.5 7.9 3.4 7.2C3.3 6.3 3.3 6 3.5 5.6C3.7 5 4.1 4.8 4.5 5C4.8 5.3 6 5.3 6.2 5C6.4 4.9 6.4 4.9 6.7 4.8C6.9 4.8 7 4.8 7.2 4.7C7.4 4.6 7.4 4.6 7.9 4.6C8.2 4.6 9 4.7 9.7 4.7C10.3 4.7 11 4.7 11.2 4.7C11.4 4.7 11.9 4.8 12.3 4.8C12.7 4.8 13.3 4.8 13.6 4.8C14 4.9 14.4 4.9 14.9 4.9C15.6 4.8 16.1 4.9 16.3 5.1C16.4 5.1 16.6 5.2 16.7 5.2C16.9 5.2 17 5.3 17.1 5.3C17.4 5.5 18.1 5.5 18.3 5.3C18.6 5.1 18.8 5.1 19.1 5.3C19.4 5.5 21.7 5.5 23.8 5.2C25.2 5.1 25.5 5.1 26.9 5.1C27.8 5.1 28.9 5.1 29.5 5.1C30.5 5.1 30.5 5.1 30.8 5.2C30.9 5.3 31.1 5.4 31.2 5.4C31.2 5.3 31.4 5.4 31.5 5.5C31.6 5.6 31.7 5.8 31.8 5.8C32.1 6 32.2 6.9 32.1 7.6C31.9 8.1 31.9 8.3 32 8.6C32.1 8.6 32.2 8.9 32.3 9.1C32.7 9.9 33.2 12.2 33.1 13.3C33.1 13.8 33 14.8 33 15.4C32.9 16.1 32.9 16.7 32.9 16.9C32.8 17 32.8 17.6 32.7 18.1C32.6 18.7 32.6 19.2 32.5 19.3C32.5 19.4 32.4 20.2 32.3 21C32.2 21.9 32.1 22.6 32.1 22.7C32.1 22.8 32 23.3 32 23.8C32 24.2 31.9 24.7 31.9 24.8C31.8 25 31.7 25.5 31.7 26.1C31.6 26.5 31.6 26.8 31.5 27C31.2 27.7 31.2 27.7 31 27.8C30.6 27.9 30.5 28.6 30.7 29.1C31.1 29.8 31 31.1 30.5 31.1C30.4 31.1 30.3 31.3 30.2 31.5C30.2 31.6 30 32.1 29.9 32.2C29.4 32.5 27.6 32.4 26.2 32.1C25.9 32 25.6 32 25.4 31.9C24.5 31.8 24.3 31.8 23.8 31.8C23.4 31.7 23 31.7 22.9 31.7C22.7 31.6 22.3 31.6 22 31.6C21.6 31.6 21.2 31.5 21.1 31.5C20.9 31.4 20.8 31.4 20.3 31.5C19.9 31.5 19.7 31.5 19.4 31.5C18.9 31.3 18.7 31.3 18.1 31.4C17.3 31.5 17.2 31.5 16.8 31.3C16.5 31.2 16.5 31.2 15.6 31.2C14.4 31.3 14.4 31.3 14.2 31.1C14 31 12.6 30.9 11.6 31.1C11.3 31.1 10.7 31.1 10.3 31.2C9.3 31.2 8.9 31.2 8.6 31.4C8.5 31.4 8.3 31.5 8.2 31.5C8 31.5 8 31.5 7.7 31.8C7.7 31.9 7.6 31.9 7.6 32C7.6 32 7.5 32.1 7.5 32.2C7.4 32.6 7.1 33 6.7 33.2C6.3 33.4 6.3 33.4 5.8 33.2Z'
  const esc = (s) => s.replace(/&/g, '&amp;')
  const mark = ({ n = 0, of = 1, rec = false, text = true }) => `<svg viewBox="0 0 36 36" aria-hidden="true">${n ? `<path class="${n >= of ? 'full' : 'part'}" d="${STAMP}"/>` : ''}<path class="bx${rec ? ' rec' : ''}${n ? ' on' : ''}" d="${BOX}"/>${n && text ? `<text x="18" y="24">${n}</text>` : ''}</svg>`

  /** A window of the app at its own size, scaled down to its column. */
  function frame(host, cls, W, H, label) {
    const fit = document.createElement('div'); fit.className = 'fit'; fit.style.maxWidth = W + 'px'
    const win = document.createElement('div'); fit.append(win); host.append(fit)
    win.className = `win ${cls}`; win.style.cssText = `width:${W}px;height:${H}px`
    win.tabIndex = 0; win.setAttribute('role', 'group'); win.setAttribute('aria-label', label)
    const size = () => { const k = Math.min(1, fit.clientWidth / W); win.style.transform = k < 1 ? `scale(${k})` : ''; win.k = k; fit.style.height = H * k + 'px' }
    const ro = new ResizeObserver(size); ro.observe(fit); size()
    return win
  }
  const MENU = '<span class="menu" aria-hidden="true"><i></i><i></i><i></i></span>'

  /* ---- 2. A tracker's week on a phone. Days 0 to 6; `plan` is the days it was or is planned on. ---- */
  const KB = [
    ['Single-arm swings', '5 × 5 each side', [0, 1, 4], { 1: 5 }, 5], ['Clean and press', '5 × 5 each side', [0, 1, 4], { 1: 5 }, 5],
    ['Turkish get-up', '3 × 1 each side', [0, 1], {}, 3], ['Step-back squat', '3 × 5 each side', [4], { 1: 3 }, 3],
  ]
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  for (const host of document.querySelectorAll('[data-grid]')) {
    const kind = host.dataset.grid, win = frame(host, `phone grid g-${kind}`, 374, 590, 'Kettlebells this week, on a phone')
    win.innerHTML = `<header class="band">${MENU}<h3 class="name" style="border-color:var(--tracker-teal)">Kettlebells</h3></header><div class="week"><div class="days head">${DAYS.map((d) => `<span>${d}</span>`).join('')}</div>${KB.map(([name, plan, on, marks, of]) => `<div class="act"><p><b>${name}</b> <span>${plan}</span> <span>12 kg</span></p><div class="days">${DAYS.map((d, i) => `<span class="mk" role="img" aria-label="${d}${kind !== 'now' && on.includes(i) ? ', planned' : ''}${marks[i] ? ', done' : ''}">${mark({ n: marks[i] || 0, of, rec: kind !== 'now' && on.includes(i) })}</span>`).join('')}</div></div>`).join('')}</div>`
  }

  /* ---- 3. Today. name, plan in words, weight, done, of, the day it was planned for ---- */
  const KETTLE = ['Kettlebells', 'teal', [['Single-arm swings', '5 sets of 5 each side', '12 kg', 0, 5], ['Clean and press', '5 sets of 5 each side', '12 kg', 0, 5]]]
  const EAT = ['Eating & Drinking', 'pink', [['Water', '6 cups a day', '', 2, 6], ['Fruit', '2 fruits a day', '', 0, 2], ['Vegetables', '3 portions a day', '', 1, 3]]]
  const LISTS = {
    missed: ['Missed in the last 7 days', [KETTLE, EAT], [
      ['Kettlebells', 'teal', [['Turkish get-up', '3 sets of 1 each side', '12 kg', 0, 3, 'Tue']]],
      ['Bodyweight', 'blue', [['Shin box get-ups', '2 sets of 5 each side', '', 0, 2, 'Thu'], ['Deck squats', '3 sets of 5', '', 0, 3, 'Thu']]]]],
    tomorrow: ['Tomorrow', [KETTLE, EAT], [
      ['Heavy Clubs: two-hand basics', 'violet', ['inside circle', 'outside circle', 'shield cast'].map((n) => [`Two-hand ${n}`, '5 sets of 5 each side', '5 kg', 0, 5])]]],
  }
  const draws = []
  const tile = ([name, colour, rows], at) => `<section class="tg"><h4 style="border-color:var(--tracker-${colour})">${esc(name)}</h4><ul>${rows.map(([n, plan, kg, done, of, day], i) => `<li><button type="button" class="mk" data-at="${at}.${i}" aria-label="${n}, today, ${done ? `${done} of ${of}` : 'empty'}">${mark({ n: done, of, rec: at.startsWith('1.0') })}</button><b>${n}</b><span class="say"><span>${plan}</span>${kg ? `<span>${kg}</span>` : ''}${day ? `<span>Planned for ${day}</span>` : ''}</span></li>`).join('')}</ul></section>`
  function wall(tiles, max) {
    let x = 0, y = 0, w = 0, h = 0, line = 0
    for (const el of tiles) {
      const tw = Math.ceil(el.offsetWidth)
      if (x && x + tw > max) { x = 0; y += line + 20; line = 0 }
      el.style.left = x + 'px'; el.style.top = y + 'px'
      line = Math.max(line, el.offsetHeight); w = Math.max(w, x + tw); h = Math.max(h, y + line); x += tw + 20
    }
    return { w, h }
  }
  for (const host of document.querySelectorAll('[data-today]')) {
    const data = LISTS[host.dataset.today], phone = 'phone' in host.dataset
    const W = phone ? 390 : 1440, H = phone ? 860 : 720
    const win = frame(host, `today ${phone ? 'phone' : 'laptop'}`, W, H, 'Today')
    const draw = () => {
      const top = win.scrollTop, at = win.contains(document.activeElement) && document.activeElement.dataset.at
      win.innerHTML = `<header class="band">${MENU}<h3>Today</h3></header><div class="lists">${[1, 2].map((l) => `<section class="list l${l}">${l === 2 ? `<p class="ch">${data[0]}</p>` : ''}<div class="tiles">${data[l].map((g, t) => tile(g, `${l}.${t}`)).join('')}</div></section>`).join('')}</div>`
      if (!phone) for (const list of win.querySelectorAll('.list')) {
        const box = list.querySelector('.tiles'), { w, h } = wall([...box.children], W * 0.85)
        box.style.cssText = `width:${w}px;height:${h}px`; list.style.width = w + 'px'
      }
      win.scrollTop = top
      if (at) win.querySelector(`[data-at="${at}"]`)?.focus({ preventScroll: true })
    }
    win.addEventListener('click', (e) => {
      const b = e.target.closest('[data-at]'); if (!b) return
      const [l, t, i] = b.dataset.at.split('.'), r = data[l][t][2][i]
      r[3] = r[3] >= r[4] ? 0 : r[3] + 1
      draws.forEach((d) => d())
    })
    draws.push(draw); draw(); document.fonts.ready.then(draw)
  }

  /* ---- 1. The order. `slots` starts with today; a place done early is passed over once. ---- */
  const P = {
    K: ['Kettlebells', 'teal', ['Swings, clean and press, get-up', 'Swings, clean and press, squat']],
    H: ['Heavy Clubs', 'violet', ['Inside circle, outside circle, shield cast']],
    B: ['Bodyweight', 'blue', ['Push-ups, hangs and 4 more']],
    R: ['Rest', '', ['']],
  }
  const START = new Date(2026, 11, 28)
  const dateOf = (d) => new Date(START.getFullYear(), START.getMonth(), START.getDate() + d)
  const short = (d) => `${DAYS[((d % 7) + 7) % 7]} ${dateOf(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
  let st
  const reset = () => {
    st = {
      day: 4,
      slots: [['K', 1], ['H', 0], ['B', 0, 'Thu 31 Dec'], ['R', 0], ['K', 0], ['H', 0], ['B', 0]].map(([p, part, early]) => ({ p, part, early })),
      past: [[{ p: 'K' }], [{ p: 'K', done: 1 }], [{ p: 'B', done: 1 }, { p: 'H' }], [{ p: 'H', done: 1 }, { p: 'B', done: 1 }]],
    }
  }
  const on = () => { st.slots.push(st.slots.shift()); while (st.slots[0].early) { delete st.slots[0].early; st.slots.push(st.slots.shift()) } }
  /** The place on each day from today: its index in `slots`. */
  const ahead = (n) => {
    const out = [], early = new Set(st.slots.flatMap((s, i) => (s.early ? [i] : [])))
    for (let i = 0; out.length < n; i = (i + 1) % st.slots.length) { if (early.delete(i)) continue; out.push(i) }
    return out
  }
  const when = (d) => (d === st.day ? 'Today' : d === st.day + 1 ? 'Tomorrow' : short(d))
  const GRIP = '<svg viewBox="0 0 24 24" aria-hidden="true">' + [5, 12, 19].map((y) => `<circle cx="9" cy="${y}" r="1"/><circle cx="15" cy="${y}" r="1"/>`).join('') + '</svg>'
  const grip = (i) => `<button type="button" class="grip" data-drag="${i}" aria-label="Move ${P[st.slots[i].p][0]}">${GRIP}</button>`
  const pick = (i) => `<span class="pick" style="--t:${P[st.slots[i].p][1] ? `var(--tracker-${P[st.slots[i].p][1]})` : 'transparent'}"><select data-pick="${i}" aria-label="Place ${i + 1}">${Object.entries(P).map(([k, v]) => `<option value="${k}"${k === st.slots[i].p ? ' selected' : ''}>${v[0]}</option>`).join('')}</select><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></span>`
  const named = (p) => `<b class="nm" style="border-color:${P[p][1] ? `var(--tracker-${P[p][1]})` : 'transparent'}">${P[p][0]}</b>`
  const wrong = () => ['K', 'H', 'B'].map((p) => [P[p][0], st.slots.filter((s) => s.p === p).length]).filter(([, n]) => n !== 2)
    .map(([n, c]) => `<p class="wrong">${n} has ${['no sessions', 'one session', '', 'three sessions', 'four sessions', 'five sessions', 'six sessions', 'seven sessions'][c]} here. Its goal is two a week.</p>`).join('')
  const list = () => {
    const first = {}; ahead(21).forEach((i, n) => { first[i] ??= st.day + n })
    return `<ol class="order">${st.slots.map((s, i) => `<li data-slot="${i}" class="${s.p === 'R' ? 'rest' : ''}">${grip(i)}<div class="what">${pick(i)}<span class="acts">${P[s.p][2][s.part] ?? P[s.p][2][0]}</span></div><span class="when${!s.early && first[i] === st.day ? ' now' : ''}">${s.early ? `Done ${s.early}` : when(first[i])}</span></li>`).join('')}</ol>${wrong()}`
  }
  const calendar = (phone) => {
    const week = Math.floor(st.day / 7) * 7, plan = ahead(week + 14 - st.day), cells = []
    for (let d = week; d < week + 14; d++) {
      const was = st.past[d], i = plan[d - st.day]
      const inner = d < st.day
        ? was.map((w) => `<div class="ses">${w.p === 'R' ? '' : mark({ n: w.done ? 1 : 0, rec: true, text: false })}<span>${named(w.p)}${w.p !== 'R' && !w.done ? '<em>Missed</em>' : ''}</span></div>`).join('')
        : `<div class="ses" ${phone ? '' : `data-drag="${i}" tabindex="0" role="button" aria-label="Move ${P[st.slots[i].p][0]}, ${short(d)}"`}>${st.slots[i].p === 'R' ? '' : mark({ rec: true })}<span>${named(st.slots[i].p)}</span>${phone ? grip(i) : ''}</div>`
      cells.push(`<li class="${d < st.day ? 'past' : d === st.day ? 'now' : ''}" ${d >= st.day ? `data-slot="${i}"` : ''}><span class="dt">${d === st.day ? (phone ? 'Today' : `Today, ${short(d)}`) : short(d)}</span><div class="sess">${inner}</div></li>`)
    }
    return `<ol class="cal">${cells.join('')}</ol>${wrong()}`
  }
  const orders = []
  const redraw = () => {
    orders.forEach((d) => d())
    const p = st.slots[0].p
    document.querySelector('[data-now]').textContent = `${short(st.day)}: ${P[p][0]}`
    document.querySelector('[data-act=done]').textContent = p === 'R' ? 'Rest' : 'Do it'
    document.querySelector('[data-act=miss]').disabled = p === 'R'
  }
  const move = (from, to, swap) => {
    if (from === to || to < 0 || to >= st.slots.length) return false
    if (swap) [st.slots[from], st.slots[to]] = [st.slots[to], st.slots[from]]
    else st.slots.splice(to, 0, ...st.slots.splice(from, 1))
    while (st.slots[0].early) { delete st.slots[0].early; st.slots.push(st.slots.shift()) }
    parts(); redraw(); return true
  }
  /** Kettlebells has two sessions that differ, and they take turns. */
  const parts = () => { const s = st.slots.filter((x) => x.p === 'K'), from = s[0]?.part ?? 0; s.forEach((x, i) => { x.part = (from + i) % 2 }) }
  for (const host of document.querySelectorAll('[data-order]')) {
    const kind = host.dataset.order, phone = 'phone' in host.dataset, swap = kind === 'calendar'
    const win = frame(host, `ord o-${kind} ${phone ? 'phone' : 'laptop'}`, phone ? 390 : 1280, phone ? 844 : 800, 'Programmes, Order')
    win.innerHTML = `<header class="page">${MENU}<span class="back">← Today</span><h3>Programmes</h3></header><div class="col"><div class="tabs" aria-hidden="true"><span>Started</span><span class="open">Order</span><span>Library</span><span>Reference</span><span>Add</span></div><div class="body-"></div></div>`
    const box = win.querySelector('.body-')
    const draw = () => { box.innerHTML = swap ? calendar(phone) : list() }
    orders.push(draw)
    win.addEventListener('change', (e) => {
      const i = e.target.dataset.pick; if (i === undefined) return
      st.slots[i] = { p: e.target.value, part: 0 }; parts(); redraw(); win.querySelector(`[data-pick="${i}"]`)?.focus({ preventScroll: true })
    })
    win.addEventListener('keydown', (e) => {
      const h = e.target.closest('[data-drag]'), by = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key]
      if (!h || !by) return
      e.preventDefault(); const to = +h.dataset.drag + by
      if (move(+h.dataset.drag, to, swap)) win.querySelector(`[data-drag="${to}"]`)?.focus({ preventScroll: true })
    })
    win.addEventListener('pointerdown', (e) => {
      const h = e.target.closest('[data-drag]'); if (!h || e.button) return
      const el = swap && !phone ? h : h.closest('[data-slot]'), from = +h.dataset.drag, x = e.clientX, y = e.clientY
      let to = from
      const go = (m) => {
        el.classList.add('carried'); el.style.transform = `translate(${swap && !phone ? (m.clientX - x) / win.k : 0}px, ${(m.clientY - y) / win.k}px)`
        const over = document.elementsFromPoint(m.clientX, m.clientY).map((n) => n.closest?.('[data-slot]')).find((n) => n && n !== el && win.contains(n) && !(swap && !phone && n.contains(el)))
        win.querySelectorAll('.over').forEach((n) => n.classList.remove('over', 'after'))
        to = over ? +over.dataset.slot : from
        if (over) { over.classList.add('over'); if (!swap && to > from) over.classList.add('after') }
      }
      const end = (ok) => () => {
        removeEventListener('pointermove', go); removeEventListener('pointerup', up); removeEventListener('pointercancel', no)
        if (!(ok && move(from, to, swap))) redraw()
      }
      const up = end(true), no = end(false)
      addEventListener('pointermove', go); addEventListener('pointerup', up); addEventListener('pointercancel', no)
      e.preventDefault(); h.focus({ preventScroll: true })
    })
  }
  document.querySelector('.tools').addEventListener('click', (e) => {
    const act = e.target.dataset.act; if (!act) return
    if (act === 'reset') reset()
    else {
      const s = st.slots[0]
      st.past[st.day] = [{ p: s.p, done: act === 'done' }]; st.day++
      if (act === 'done') { if (s.p === 'K') s.part = 1 - s.part; on(); parts() }
    }
    redraw()
  })
  reset(); redraw()
})()

/* Draws a live Today into every [data-win]. data-layout: now (as built), A or B. data-day: yours (the
   panels of the local app on 29 December) or busy (five trackers). data-share: the most of the page the
   panels take, in percent. The panels are placed by pack(); everything else is the app as it is. */
(() => {
  const BOX = 'M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z'
  const STAMP = 'M5.8 33.2C5.2 33 4.9 32.7 4.9 32.4C4.9 31.9 4.6 31.8 3.3 31.7C2 31.6 1.9 31.6 1.6 31.1C1.4 30.8 1.3 30.2 1.3 29.7C1.2 29.4 1.6 29.1 2.2 29C2.5 29 2.7 29 2.8 28.9C2.9 28.8 3.1 28.7 3.2 28.7C3.6 28.7 3.7 28.5 3.5 27.6C3.4 26.8 3.5 23.7 3.6 23.3C3.6 23.3 3.7 23 3.7 22.7C3.8 22.2 3.8 22 3.9 21.3C4 20.8 4.1 20.7 4.3 20.6C4.4 20.5 4.5 20.4 4.5 20.1C4.5 19.8 4.5 19.7 4.8 19.6C5.2 19.4 5.2 17.9 4.8 17.3C4.7 17.1 4.6 16.2 4.6 16C4.7 15.9 4.7 15.8 4.6 15.7C4.6 15.5 4.6 15.2 4.6 14C4.6 12.5 4.5 12.3 4.3 12.3C4 12.3 3.4 9.5 3.5 8.4C3.5 8.2 3.5 7.9 3.4 7.2C3.3 6.3 3.3 6 3.5 5.6C3.7 5 4.1 4.8 4.5 5C4.8 5.3 6 5.3 6.2 5C6.4 4.9 6.4 4.9 6.7 4.8C6.9 4.8 7 4.8 7.2 4.7C7.4 4.6 7.4 4.6 7.9 4.6C8.2 4.6 9 4.7 9.7 4.7C10.3 4.7 11 4.7 11.2 4.7C11.4 4.7 11.9 4.8 12.3 4.8C12.7 4.8 13.3 4.8 13.6 4.8C14 4.9 14.4 4.9 14.9 4.9C15.6 4.8 16.1 4.9 16.3 5.1C16.4 5.1 16.6 5.2 16.7 5.2C16.9 5.2 17 5.3 17.1 5.3C17.4 5.5 18.1 5.5 18.3 5.3C18.6 5.1 18.8 5.1 19.1 5.3C19.4 5.5 21.7 5.5 23.8 5.2C25.2 5.1 25.5 5.1 26.9 5.1C27.8 5.1 28.9 5.1 29.5 5.1C30.5 5.1 30.5 5.1 30.8 5.2C30.9 5.3 31.1 5.4 31.2 5.4C31.2 5.3 31.4 5.4 31.5 5.5C31.6 5.6 31.7 5.8 31.8 5.8C32.1 6 32.2 6.9 32.1 7.6C31.9 8.1 31.9 8.3 32 8.6C32.1 8.6 32.2 8.9 32.3 9.1C32.7 9.9 33.2 12.2 33.1 13.3C33.1 13.8 33 14.8 33 15.4C32.9 16.1 32.9 16.7 32.9 16.9C32.8 17 32.8 17.6 32.7 18.1C32.6 18.7 32.6 19.2 32.5 19.3C32.5 19.4 32.4 20.2 32.3 21C32.2 21.9 32.1 22.6 32.1 22.7C32.1 22.8 32 23.3 32 23.8C32 24.2 31.9 24.7 31.9 24.8C31.8 25 31.7 25.5 31.7 26.1C31.6 26.5 31.6 26.8 31.5 27C31.2 27.7 31.2 27.7 31 27.8C30.6 27.9 30.5 28.6 30.7 29.1C31.1 29.8 31 31.1 30.5 31.1C30.4 31.1 30.3 31.3 30.2 31.5C30.2 31.6 30 32.1 29.9 32.2C29.4 32.5 27.6 32.4 26.2 32.1C25.9 32 25.6 32 25.4 31.9C24.5 31.8 24.3 31.8 23.8 31.8C23.4 31.7 23 31.7 22.9 31.7C22.7 31.6 22.3 31.6 22 31.6C21.6 31.6 21.2 31.5 21.1 31.5C20.9 31.4 20.8 31.4 20.3 31.5C19.9 31.5 19.7 31.5 19.4 31.5C18.9 31.3 18.7 31.3 18.1 31.4C17.3 31.5 17.2 31.5 16.8 31.3C16.5 31.2 16.5 31.2 15.6 31.2C14.4 31.3 14.4 31.3 14.2 31.1C14 31 12.6 30.9 11.6 31.1C11.3 31.1 10.7 31.1 10.3 31.2C9.3 31.2 8.9 31.2 8.6 31.4C8.5 31.4 8.3 31.5 8.2 31.5C8 31.5 8 31.5 7.7 31.8C7.7 31.9 7.6 31.9 7.6 32C7.6 32 7.5 32.1 7.5 32.2C7.4 32.6 7.1 33 6.7 33.2C6.3 33.4 6.3 33.4 5.8 33.2Z'
  const GAP = 20
  const DAYS = {
    yours: [
      ['Strength & Mobility', 'none', [['Push-ups', '3 × 12', 0, 3, '1 of 4'], ['Squats', '3 × 15\u200316 kg', 3, 3, '2 of 3'], ['Plank', '3 × 45 s', 1, 3, '2 of 3'], ['Kettlebell halos', '8 each side\u200312 kg', 0, 3, '0 of 2'], ['Pull-ups', '3 × 5', 3, 3, '2 of 3'], ['Walking lunges', '3 × 20 steps', 2, 3, '1 of 2'], ['Park run', '', 1, 1, '1 of 2']]],
      ['Cardio', 'none', [['Cycling', '30 min', 0, 1, '1 of 2'], ['Running', '5 km', 0, 1, '0 of 2']]],
      ['Food', 'none', [['Vegetables', '', 1, 1, '1 of 7'], ['Fruit', '', 0, 1, '1 of 5'], ['Fish', '', 0, 1, '0 of 2'], ['Nuts', '', 0, 1, '1 of 3'], ['Water', '5 cups a day', 3, 5, '1 of 7']]],
    ],
    busy: [
      ['Cardio', 'none', [['Cycling', '30 min', 0, 1, '1 of 2'], ['Running', '5 km', 0, 1, '0 of 2']]],
      ['Habits', 'violet', [['Read', '', 0, 1, '3 of 7'], ['Lights out by eleven', '', 0, 1, '2 of 5']]],
      ['Food', 'pink', [['Vegetables', '', 1, 1, '1 of 7'], ['Fruit', '', 0, 1, '1 of 5'], ['Water', '5 cups a day', 3, 5, '1 of 7']]],
      ['Strength & Mobility', 'teal', [['Push-ups', '3 × 12', 0, 3, '1 of 4'], ['Squats', '3 × 15\u200316 kg', 3, 3, '2 of 3'], ['Plank', '3 × 45 s', 1, 3, '2 of 3'], ['Kettlebell halos', '8 each side\u200312 kg', 0, 3, '0 of 2'], ['Pull-ups', '3 × 5', 3, 3, '2 of 3'], ['Walking lunges', '3 × 20 steps', 2, 3, '1 of 2'], ['Park run', '', 1, 1, '1 of 2']]],
      ['Heavy clubs', 'yellow', [['Two-arm inside circles', '5 × 5 each side\u20036 kg', 0, 5, '0 of 2'], ['Two-arm shield casts', '5 × 5 each side\u20036 kg', 0, 5, '1 of 2']]],
    ],
  }

  /** Places the panels one by one, each at the highest free place it fits, and the leftmost of those. */
  function place(sizes, max) {
    const put = []
    for (const s of sizes) {
      const xs = [0, ...put.map((p) => p.x + p.w + GAP)].filter((x) => x === 0 || x + s.w <= max)
      const ys = [0, ...put.map((p) => p.y + p.h + GAP)].sort((a, b) => a - b)
      const free = (x, y) => put.every((p) => x >= p.x + p.w + GAP || p.x >= x + s.w + GAP || y >= p.y + p.h + GAP || p.y >= y + s.h + GAP)
      let best
      for (const y of ys) {
        const x = xs.filter((v) => free(v, y)).sort((a, b) => a - b)[0]
        if (x !== undefined) { best = { ...s, x, y }; break }
      }
      put.push(best)
    }
    return { put, w: Math.max(...put.map((p) => p.x + p.w)), h: Math.max(...put.map((p) => p.y + p.h)) }
  }
  const orders = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => orders([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r])))
  /** now: lines that wrap. A: placed in the trackers' order. B: the order that makes the lowest page; a
      swap has to save something, so the trackers' own order wins a tie. */
  function pack(sizes, max, layout) {
    if (layout === 'now') {
      let x = 0, y = 0, line = 0
      const put = sizes.map((s) => {
        if (x && x + s.w > max) { x = 0; y += line + GAP; line = 0 }
        const p = { ...s, x, y }
        x += s.w + GAP; line = Math.max(line, s.h)
        return p
      })
      return { put, w: Math.max(...put.map((p) => p.x + p.w)), h: Math.max(...put.map((p) => p.y + p.h)) }
    }
    if (layout === 'A') return place(sizes, max)
    return orders(sizes).map((o) => place(o, max)).reduce((a, b) => (b.h < a.h - 1 ? b : a))
  }

  const wins = []
  function mount(host) {
    const { layout = 'A', day = 'yours', shape = 'laptop' } = host.dataset
    const share = Number(host.dataset.share) || 75
    const full = host.dataset.full !== undefined
    const phone = shape === 'phone'
    const u = full && !phone ? Math.max(0.75, Math.min(innerWidth / 1280, innerHeight / 800, 1.6)) : 1
    const W = full ? innerWidth / u : phone ? 390 : Number(host.dataset.w) || 1280
    const H = full ? (innerHeight - 62) / u : Number(host.dataset.h) || 800
    const fit = document.createElement('div')
    fit.className = 'fit'
    if (phone) fit.style.maxWidth = W + 'px'
    const win = document.createElement('div')
    win.className = `win ${phone ? 'phone' : 'laptop'}`
    win.tabIndex = 0
    win.setAttribute('role', 'group')
    win.setAttribute('aria-label', 'Today')
    win.style.cssText = `width:${W}px;height:${H}px`
    fit.append(win)
    host.append(fit)
    const size = () => {
      const k = full ? u : Math.min(1, fit.clientWidth / W)
      win.style.transform = k !== 1 ? `scale(${k})` : ''
      fit.style.height = H * k + 'px'
    }
    const ro = new ResizeObserver(size)
    ro.observe(fit)
    size()
    const row = ([name, plan, n, sets, week], t, i) => `<li><button type="button" class="mk" data-at="${t}.${i}" aria-label="${name}, today, ${n ? `${n} of ${sets}` : 'empty'}"><svg viewBox="0 0 36 36" aria-hidden="true">${n ? `<path class="${n >= sets ? 'full' : 'part'}" d="${STAMP}"/>` : ''}<path class="bx" d="${BOX}"/>${n && sets > 1 ? `<text x="18" y="23.5">${n}</text>` : ''}</svg></button><span class="tn"><b>${name}</b>${plan ? `<span class="pl">${plan}</span>` : ''}</span><span class="wk">${week} this week</span></li>`
    function draw() {
      const top = win.scrollTop
      const at = win.contains(document.activeElement) ? document.activeElement.dataset.at : undefined
      win.innerHTML = `<header class="band"><span class="menu" aria-hidden="true"><i></i><i></i><i></i></span><h3>Today</h3><span class="dots" aria-hidden="true">${['on', ...DAYS[day]].map((d) => `<i class="${d === 'on' ? 'on' : ''}"></i>`).join('')}</span></header><div class="lists"><p class="ch">Planned for Tue 29 Dec</p><p class="none">Nothing planned for today.</p><p class="ch any">Any day this week</p><div class="tiles">${DAYS[day].map(([name, colour, rows], t) => `<section class="tg"><h4 style="border-color:var(--candidate-accent-${colour})">${name}</h4><ul>${rows.map((r, i) => row(r, t, i)).join('')}</ul></section>`).join('')}</div></div>`
      if (!phone) {
        const box = win.querySelector('.tiles')
        const tiles = [...box.children]
        const max = Math.max(520, Math.min(W - 48, (W * share) / 100))
        tiles.forEach((t) => (t.style.maxWidth = max + 'px'))
        const { put, w, h } = pack(tiles.map((el) => ({ el, w: Math.ceil(el.offsetWidth), h: el.offsetHeight })), max, layout)
        put.forEach((p) => { p.el.style.left = p.x + 'px'; p.el.style.top = p.y + 'px' })
        box.style.cssText = `width:${w}px;height:${h}px`
        win.querySelector('.lists').style.width = w + 'px'
        win.dataset.tall = h
        const says = host.parentElement.querySelector('[data-tall-of]')
        if (says) says.textContent = `The panels are ${h}px tall.`
      }
      win.scrollTop = top
      if (at) win.querySelector(`[data-at="${at}"]`).focus({ preventScroll: true })
    }
    win.addEventListener('click', (e) => {
      const b = e.target.closest('[data-at]')
      if (!b) return
      const [t, i] = b.dataset.at.split('.')
      const r = DAYS[day][t][2][i]
      r[2] = r[2] >= r[3] ? 0 : r[2] + 1
      wins.forEach((w) => w.draw())
    })
    const w = { draw }
    wins.push(w)
    draw()
    document.fonts.ready.then(draw)
    return () => { wins.splice(wins.indexOf(w), 1); ro.disconnect(); fit.remove() }
  }
  window.mountWindow = mount
  document.querySelectorAll('[data-win]').forEach(mount)
})()

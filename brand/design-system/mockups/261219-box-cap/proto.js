// Box cap: BC.mount(el, cfg) draws one window of the week (proto.css) into `el` at cfg.w × cfg.h
// pixels, scaled down to el's width unless cfg.full. Every size inside comes from the window's own
// box, so the same code draws John's laptop at 1288 × 645 and a laptop at 1440 × 900.
//   tracker  'ed' Eating & Drinking (3 rows) or 'sm' Strength & Mobility (8 rows, two with notes)
//   cap      the row cap in g: 82 (today), 78 (A), 74 (B) or 70 (C); 'd' is 74g, never under
//            the two-line row's least height (D)
//   row      a row height the research measured in the app, in px, for a tracker whose rows the
//            window's share or the lines set (Strength & Mobility); left out, the rule decides
//   tight    the list runs past the window (K303): the floor is 48px, not 56px
//   scroll   px to scroll the list at once
//   only     draw only the first n rows (a close-up), sized as if all were there
//
// The data is John's trackers, week 51 (14–20 December 2026). Today is Saturday 19 December.
// Nothing here is the app's code. Started from mockups/261218-week-rows/proto.js.
;(() => {
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const DATE = [14, 15, 16, 17, 18, 19, 20]
  const TODAY = 5
  // n: the count on each day from Monday (null for none). A counted row fills solid with its
  // count; any other marked day takes the zigzag.
  const TRACKERS = {
    sm: {
      name: 'Strength & Mobility', kind: 'exercise',
      rows: [
        { name: 'Forward fold', pills: ['2 × 3 min'], sets: 2, n: [2, 2, null, 2, 1, 2] },
        { name: 'Back extensions', pills: ['3 × 2 min'], sets: 3, counted: true, note: '15x head on the chair', n: [3, 3, 2, null, 3] },
        { name: 'Push Ups', pills: ['2 × 15'], sets: 2, counted: true, n: [2, 2, 2, 1, 2, 2] },
        { name: 'Hangs', pills: ['2 × 45 s'], sets: 2, n: [2, 2, null, 2] },
        { name: 'Run', pills: ['Run'], sets: 1, n: [1, null, null, 1, null, 1] },
        { name: 'Deep Squats', pills: ['2 × 2 min'], sets: 2, n: [1, 2, 1, 2, 2] },
        { name: 'sideways pushups', pills: ['1 × 1'], sets: 1, n: [1, 1, 1, 1, 1, 1] },
        { name: 'Crab Diagonals', pills: ['3 × 12'], sets: 3, counted: true, note: 'Opposite hand and foot touches.', n: [3, null, 2, 3] },
      ],
      next: 'Eating & Drinking',
    },
    ed: {
      name: 'Eating & Drinking', kind: 'food',
      rows: [
        { name: 'Water', pills: [], sets: 1, n: [1, 1, 1, 1, 1, 1] },
        { name: 'Vegetables', pills: [], sets: 1, n: [1, 1, null, 1, 1] },
        { name: 'Fruit', pills: [], sets: 1, n: [1, null, 1, 1, null, 1] },
      ],
      prev: 'Strength & Mobility',
    },
  }

  const ic = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const I = {
    gear: ic('<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>'),
    plus: ic('<path d="M5 12h14"/><path d="M12 5v14"/>'),
    work: ic('<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>'),
    up: ic('<path d="m18 15-6-6-6 6"/>'),
    down: ic('<path d="m6 9 6 6 6-6"/>'),
  }
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

  // Each box its own scribble (K203): one of eight ways round, a tilt of up to 7°, a shift of up
  // to 1 unit of 36 and a scale from 95% to 105%, decided by the row and the day alone.
  function vary(seed) {
    let h = 2166136261
    for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
    const r = (k) => ((h >>> k) & 255) / 255
    const turn = (h & 3) * 90, flip = h & 4 ? -1 : 1
    const tilt = (r(3) * 14 - 7).toFixed(1), dx = (r(11) * 5.6 - 2.8).toFixed(1), dy = (r(19) * 5.6 - 2.8).toFixed(1)
    const s = (0.95 + r(24) * 0.1).toFixed(3)
    return `rotate(${turn}deg) scaleX(${flip}) rotate(${tilt}deg) translate(${dx}%, ${dy}%) scale(${s})`
  }

  function box(row, ri, d) {
    const c = row.n[d] ?? null
    const pen = c == null ? '' : c >= row.sets ? 'great' : 'partial'
    const words = c == null ? '' : row.sets === 1 ? ', done' : `, ${c} of ${row.sets} sets`
    const day = `${LONG[d]} ${DATE[d]} December${d === TODAY ? ', today' : ''}`
    const count = row.counted && c != null ? `<b aria-hidden="true">${c}</b>` : ''
    return `<div class="c" role="gridcell"><button type="button" class="mk" data-r="${ri}" data-d="${d}"${pen ? ` data-pen="${pen}"` : ''}${row.counted ? ' data-solid' : ''}
      style="--vary:${vary(row.name + '|' + d)}" aria-pressed="${c != null}"${d === TODAY ? ' aria-current="date"' : ''}
      aria-label="${esc(row.name)}, ${day}${words}">${count}</button></div>`
  }

  function nameCell(row, anyNote) {
    const pills = row.pills.length ? `<span class="pills">${row.pills.map((p) => `<span class="pill">${esc(p)}</span>`).join('')}</span>` : ''
    const line = anyNote ? `<span class="note">${esc(row.note || '')}</span>` : ''
    return `<div class="nmc" role="rowheader"><div class="nl"><a class="nm" href="#" tabindex="-1">${esc(row.name)}</a>${pills}</div>${line}</div>`
  }

  function draw(o, t, rows, anyNote) {
    const heads = DAYS.map((d, i) => `<div class="hd" role="columnheader"${i === TODAY ? ' aria-current="date"' : ''}>${d}</div>`).join('')
    const body = rows.map((row, ri) => `<div class="row" role="row">${nameCell(row, anyNote)}${DAYS.map((_, d) => box(row, ri, d)).join('')}</div>`).join('')
    const add = t.kind === 'food' ? 'food' : 'exercise'
    const up = t.prev ? `<button type="button" class="ib" aria-label="Back to ${esc(t.prev)}">${I.up}</button>` : ''
    const down = `<button type="button" class="ib" aria-label="Go to ${esc(t.next || 'Cardio')}">${I.down}</button>`
    return `
      <div class="win"${anyNote ? ' data-notes' : ''}${o.tight ? ' data-tight' : ''}${o.cap === 'd' ? ' data-floor2' : ''} style="--rows:${t.rows.length};--candidate-row-cap:${o.cap === 'd' ? 74 : o.cap}${o.row ? `;--row-measured:${o.row}px` : ''}">
        <header class="band">
          <div class="ends l"><button type="button" class="ib" aria-label="Edit plan" aria-pressed="false">${I.gear}</button><button type="button" class="ib" aria-label="Add ${add} to ${esc(t.name)}">${I.plus}</button></div>
          <h1>Week 51</h1>
          <div class="ends r"><a class="ib" href="#" aria-label="Work for ${esc(t.name)}">${I.work}</a></div>
        </header>
        <div class="scr">
          <section class="screen" aria-label="${esc(t.name)}">
            <div class="shead"><h2>${esc(t.name)}</h2>${up}</div>
            <div class="grid" role="grid" aria-label="${esc(t.name)}, week 51">
              <div class="hrow" role="row"><span role="columnheader"></span>${heads}</div>
              ${body}
            </div>
            <div class="spacer"></div>
            <div class="foot">${down}</div>
          </section>
        </div>
      </div>`
  }

  function mount(el, cfg) {
    const o = { tracker: 'ed', cap: 82, w: 1288, h: 645, ...cfg }
    const t = TRACKERS[o.tracker]
    const all = t.rows.map((r) => ({ ...r, n: [...r.n] }))
    const anyNote = all.some((r) => r.note)
    const rows = o.only ? all.slice(0, o.only) : all
    const fs = document.createElement('div')
    fs.className = 'fs'
    if (o.full) fs.dataset.full = ''
    fs.style.width = o.w + 'px'
    fs.style.height = o.h + 'px'
    fs.innerHTML = draw(o, t, rows, anyNote)
    el.replaceChildren(fs)
    const win = fs.querySelector('.win'), scr = fs.querySelector('.scr')
    fitNames(win)
    // A tight list (K303), when no measured row is given: the list runs past the window at the
    // floor of 56px, so the floor drops to 48px.
    if (!o.row && o.tight == null) {
      const over = scr.scrollHeight > scr.clientHeight + 0.5
      win.toggleAttribute('data-tight', over)
    }

    const fit = () => {
      if (o.full) return
      const scale = el.clientWidth / o.w || 1
      fs.style.transform = `scale(${scale})`
      el.style.height = o.h * scale + 'px'
    }
    if (!o.full) new ResizeObserver(fit).observe(el)
    fit()

    const under = () => win.toggleAttribute('data-under', scr.scrollTop > 0)
    scr.addEventListener('scroll', under)

    // A press counts one set more; past the sets, it empties.
    fs.addEventListener('click', (e) => {
      if (e.target.closest('a, .ib')) { e.preventDefault(); return }
      const b = e.target.closest('.mk')
      if (!b) return
      const row = rows[+b.dataset.r], d = +b.dataset.d
      const c = row.n[d] ?? null
      row.n[d] = c == null ? 1 : c >= row.sets ? null : c + 1
      const wrap = document.createElement('div')
      wrap.innerHTML = box(row, +b.dataset.r, d)
      const nb = wrap.firstElementChild.firstElementChild
      b.replaceWith(nb)
      nb.focus({ preventScroll: true })
    })

    requestAnimationFrame(() => { if (o.scroll) scr.scrollTop = o.scroll; under() })
    return { fs, measure: () => measure(fs) }
  }

  // The name column (K343): the widest name line in full, with the column's gap after it.
  function fitNames(win) {
    let widest = 0
    for (const nl of win.querySelectorAll('.nl')) {
      const kids = [...nl.children]
      const gap = parseFloat(getComputedStyle(nl).columnGap) || 0
      const w = kids.reduce((sum, k) => sum + (k.classList.contains('nm') ? k.scrollWidth + 1 : k.offsetWidth), 0)
      widest = Math.max(widest, w + gap * (kids.length - 1))
    }
    const pad = parseFloat(getComputedStyle(win.querySelector('.nmc')).paddingRight) || 0
    win.style.setProperty('--name-fit', Math.ceil(widest + pad) + 'px')
  }

  // What a window drew, in the window's own px: the row, the box (DayMark's button), the drawn
  // square, and the space under the grid down to the foot's arrow.
  function measure(fs) {
    const s = fs.getBoundingClientRect().width / fs.offsetWidth
    const row = fs.querySelector('.row'), mk = fs.querySelector('.mk')
    const r1 = (v) => Math.round(v * 10) / 10
    const grid = fs.querySelector('.grid').getBoundingClientRect(), foot = fs.querySelector('.foot').getBoundingClientRect()
    return {
      row: r1(row.getBoundingClientRect().height / s),
      box: r1(mk.getBoundingClientRect().width / s),
      draw: r1(mk.getBoundingClientRect().width / s - 12),
      under: Math.max(0, Math.round((foot.top - grid.bottom) / s)),
    }
  }

  // The name-line measure needs the system's sans loaded: wait for it before the first mount.
  function ready() {
    const sans = getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || 'sans-serif'
    return Promise.all(['400', '600'].map((w) => document.fonts.load(`${w} 20px ${sans}`))).catch(() => {})
  }

  window.BC = { mount, ready }
})()

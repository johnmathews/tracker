// Week rows: WR.mount(el, cfg) draws one window of the week (proto.css) into `el` at cfg.w × cfg.h
// pixels, scaled down to el's width unless cfg.full. Every size inside comes from the window's own
// box, so the same code draws a 4K screen, a laptop, an iPad and a phone.
// Round 2: questions 1 A, 2 A and 3 B are decided; 4 and 5 are open.
//   q1    the box fills the row less 8px, from 44px to min(0.86 × the day's width, 144px) (decided)
//   q2    'a' every row two lines: the name, then the note (blank without one) (decided)
//         'b' every row one line: the note after the pills (ruled out, kept for the record)
//   q3    'a' a hidden note shows nothing   'b' a NoteMark after the pills opens it (decided)
//   q4    the drawn square: 'a' the box less 12px, 'b' the box less 22px, 'r1' round 1's (75%)
//   q5    the name column: 'a' the widest name line, from 320u to 40% of the grid, 'b' 400u,
//         'r1' round 1's 320u
//   list  'short' (John's ten rows) or 'long' (eighteen, so the list runs past the window)
//   hide  Crab Diagonals' note is hidden (question 3's case)
//   open  open the hidden note's NoteMark at once (a still of question 3 B)
//   scroll  px to scroll the list at once, or 'end'
//
// The data is John's Strength & Mobility tracker, week 51 (14–20 December 2026). Today is Friday
// 18 December. Nothing here is the app's code.
;(() => {
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const DATE = [14, 15, 16, 17, 18, 19, 20]
  const TODAY = 4
  // n: the count on each day from Monday (null for none). A run's number is its days of recovery.
  const ROWS = [
    { name: 'sideways pushups', pills: ['1 × 1'], sets: 1, n: [] },
    { name: 'Forward fold', pills: ['2 × 3 min'], sets: 2, n: [2, 2] },
    { name: 'Back extensions', pills: ['3 × 2 min'], sets: 3, note: '15x head on the chair', n: [3, 3, 2] },
    { name: 'Push Ups', pills: ['2 × 15'], sets: 2, n: [2, 2, 2] },
    { name: 'Hangs', pills: ['2 × 45 s'], sets: 2, n: [2, 2] },
    { name: 'Run', pills: ['Run'], run: true, n: [0, 0, null, 0] },
    { name: 'Deep Squats', pills: ['2 × 2 min'], sets: 2, n: [1, 3, 1, 1] },
    { name: 'Crab Diagonals', pills: ['3 × 12'], sets: 3, note: 'Opposite hand and foot touches.', hideable: true, n: [] },
    { name: 'Bear Crawls', pills: ['2 × 10 steps'], sets: 2, note: 'Forwards & Backwards', n: [null, null, 2] },
    { name: 'Club swings', pills: ['3 × 12 each side', '5 kg'], sets: 3, n: [null, null, null, 1] },
  ]
  const MORE = [
    { name: 'Kettlebell halos', pills: ['3 × 10', '12 kg'], sets: 3, n: [3, null, 2] },
    { name: 'Dead bugs', pills: ['3 × 8'], sets: 3, n: [null, 3] },
    { name: 'Wall sit', pills: ['3 × 40 s'], sets: 3, n: [3, null, 3] },
    { name: 'Cat cow', pills: ['2 × 10'], sets: 2, n: [2, 2, 2, 2] },
    { name: 'Glute bridges', pills: ['3 × 12'], sets: 3, n: [null, 3, null, 1] },
    { name: 'Side plank', pills: ['2 × 30 s each side'], sets: 2, n: [1] },
    { name: 'Pigeon pose', pills: ['2 × 1 min each side'], sets: 2, n: [] },
    { name: 'Hip flexor stretch', pills: ['2 × 45 s each side'], sets: 2, n: [2, null, 2] },
  ]

  const ic = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const I = {
    edit: ic('<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>'),
    plus: ic('<path d="M5 12h14"/><path d="M12 5v14"/>'),
    work: ic('<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>'),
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

  function markState(row, c) {
    if (c == null) return { pen: '', text: '', words: '' }
    if (row.run) return { pen: 'great', text: String(c), words: `, ${c} day${c === 1 ? '' : 's'} of recovery` }
    return { pen: c >= row.sets ? 'great' : 'partial', text: String(c), words: `, ${c} of ${row.sets} set${row.sets === 1 ? '' : 's'}` }
  }

  function box(row, ri, d) {
    const c = row.n[d] ?? null
    const st = markState(row, c)
    const day = `${LONG[d]} ${DATE[d]} December${d === TODAY ? ', today' : ''}`
    return `<div class="c" role="gridcell"><button type="button" class="mk" data-r="${ri}" data-d="${d}"${st.pen ? ` data-pen="${st.pen}"` : ''}
      style="--vary:${vary(row.name + '|' + d)}" aria-pressed="${c != null}"${d === TODAY ? ' aria-current="date"' : ''}
      aria-label="${esc(row.name)}, ${day}${st.words}">${st.text ? `<b aria-hidden="true">${st.text}</b>` : ''}</button></div>`
  }

  function nameCell(row, o) {
    const hidden = o.hide && row.hideable
    const shown = row.note && !hidden ? row.note : ''
    const pills = `<span class="pills">${row.pills.map((p) => `<span class="pill">${esc(p)}</span>`).join('')}</span>`
    const inline = o.q2 === 'b' && shown ? `<span class="note">${esc(shown)}</span>` : ''
    const mark = hidden && o.q3 === 'b'
      ? `<button type="button" class="nmk" aria-haspopup="dialog" aria-expanded="false" aria-label="${esc(row.name)}: a hidden note" data-note="${esc(row.note)}"></button>`
      : ''
    const line = o.q2 === 'a' && o.anyNote ? `<span class="note">${esc(shown)}</span>` : ''
    return `<div class="nmc" role="rowheader"><div class="nl"><a class="nm" href="#" tabindex="-1">${esc(row.name)}</a>${pills}${inline}${mark}</div>${line}</div>`
  }

  function draw(o, rows) {
    const heads = DAYS.map((d, i) => `<div class="hd" role="columnheader"${i === TODAY ? ' aria-current="date"' : ''}>${d}</div>`).join('')
    const body = rows
      .map((row, ri) => `<div class="row" role="row">${nameCell(row, o)}${DAYS.map((_, d) => box(row, ri, d)).join('')}</div>`)
      .join('')
    return `
      <div class="win" data-q2="${o.q2}" data-q3="${o.q3}" data-q4="${o.q4}" data-q5="${o.q5}"${o.anyNote ? ' data-notes' : ''} style="--rows:${rows.length}">
        <header class="band">
          <div class="ends l"><button type="button" class="ib" aria-label="Edit plan" aria-pressed="false">${I.edit}</button><button type="button" class="ib" aria-label="Add exercise to Strength &amp; Mobility">${I.plus}</button></div>
          <h1>Week 51</h1>
          <div class="ends r"><a class="ib" href="#" aria-label="Work for Strength &amp; Mobility">${I.work}</a></div>
        </header>
        <div class="scr">
          <section class="screen" aria-label="Strength &amp; Mobility">
            <div class="shead"><h2>Strength &amp; Mobility</h2></div>
            <div class="grid" role="grid" aria-label="Strength &amp; Mobility, week 51">
              <div class="hrow" role="row"><span class="corner" role="columnheader"></span>${heads}</div>
              ${body}
            </div>
            <div class="spacer"></div>
            <div class="foot"><button type="button" class="ib" aria-label="Go to Cardio">${I.down}</button></div>
          </section>
        </div>
        <div class="pop" role="dialog" aria-label="Note" hidden><p class="pn"></p><p class="pc">Hidden in the week. Show it again on the activity’s page.</p></div>
      </div>`
  }

  function mount(el, cfg) {
    const o = { q2: 'a', q3: 'b', q4: 'a', q5: 'a', list: 'short', w: 1280, h: 800, ...cfg }
    const rows = (o.list === 'long' ? ROWS.concat(MORE) : ROWS).map((r) => ({ ...r, n: [...r.n] }))
    o.anyNote = rows.some((r) => r.note && !(o.hide && r.hideable))
    const fs = document.createElement('div')
    fs.className = 'fs'
    if (o.full) fs.dataset.full = ''
    fs.style.width = o.w + 'px'
    fs.style.height = o.h + 'px'
    fs.innerHTML = draw(o, rows)
    el.replaceChildren(fs)
    const $ = (s) => fs.querySelector(s)
    const win = $('.win'), scr = $('.scr'), pop = $('.pop')
    let scale = 1
    fitNames(win)

    const fit = () => {
      if (o.full) return
      scale = el.clientWidth / o.w || 1
      fs.style.transform = `scale(${scale})`
      el.style.height = o.h * scale + 'px'
    }
    if (!o.full) new ResizeObserver(fit).observe(el)
    fit()

    const under = () => win.toggleAttribute('data-under', scr.scrollTop > 0)
    // A scroll closes the note, once it moves the list from where the note opened.
    let openedAt = 0
    scr.addEventListener('scroll', () => { under(); if (Math.abs(scr.scrollTop - openedAt) > 4) closePop() })

    // A press counts one set more; past the sets and one, it empties. A run counts 0 to 3 days.
    fs.addEventListener('click', (e) => {
      const nm = e.target.closest('.nm')
      if (nm) { e.preventDefault(); return }
      if (e.target.closest('a.ib')) { e.preventDefault(); return }
      const k = e.target.closest('.nmk')
      if (k) { if (k.getAttribute('aria-expanded') === 'true') closePop(); else openPop(k); return }
      if (!e.target.closest('.pop')) closePop()
      const b = e.target.closest('.mk')
      if (!b) return
      const row = rows[+b.dataset.r], d = +b.dataset.d
      const c = row.n[d] ?? null
      const top = row.run ? 3 : row.sets + 1
      row.n[d] = c == null ? (row.run ? 0 : 1) : c >= top ? null : c + 1
      const wrap = document.createElement('div')
      wrap.innerHTML = box(row, +b.dataset.r, d)
      const nb = wrap.firstElementChild.firstElementChild
      b.replaceWith(nb)
      nb.focus({ preventScroll: true })
    })
    fs.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePop() })

    function openPop(k) {
      closePop()
      pop.querySelector('.pn').textContent = k.dataset.note
      pop.hidden = false
      openedAt = scr.scrollTop
      k.setAttribute('aria-expanded', 'true')
      const f = fs.getBoundingClientRect(), r = k.getBoundingClientRect()
      const s = f.width / o.w
      const left = Math.max(16, Math.min((r.left - f.left) / s - 16, o.w - pop.offsetWidth - 16))
      pop.style.left = left + 'px'
      // Under the corner, or over it when the window's foot is too near.
      const below = (r.bottom - f.top) / s + 10
      const above = (r.top - f.top) / s - 10 - pop.offsetHeight
      pop.style.top = (below + pop.offsetHeight > o.h - 16 && above > 16 ? above : below) + 'px'
    }
    function closePop() {
      if (pop.hidden) return
      pop.hidden = true
      fs.querySelectorAll('.nmk[aria-expanded="true"]').forEach((k) => k.setAttribute('aria-expanded', 'false'))
    }

    requestAnimationFrame(() => {
      if (o.scroll === 'end') scr.scrollTop = scr.scrollHeight
      else if (o.scroll) scr.scrollTop = o.scroll
      under()
      if (o.open) { const k = $('.nmk'); if (k) openPop(k) }
    })
    return { fs, measure: () => measure(fs) }
  }

  // Question 5, A: the widest name line in full (the name, its pills, a hidden note's corner, the
  // gaps between them and the column's gap after them), for the name column's clamp.
  function fitNames(win) {
    let widest = 0
    for (const nl of win.querySelectorAll('.nl')) {
      const kids = [...nl.children].filter((k) => !k.classList.contains('note'))
      const gap = parseFloat(getComputedStyle(nl).columnGap) || 0
      const w = kids.reduce((sum, k) => sum + (k.classList.contains('nm') ? k.scrollWidth + 1 : k.offsetWidth), 0)
      widest = Math.max(widest, w + gap * (kids.length - 1))
    }
    const pad = parseFloat(getComputedStyle(win.querySelector('.nmc')).paddingRight) || 0
    win.style.setProperty('--name-fit', Math.ceil(widest + pad) + 'px')
    win.dataset.nameFit = Math.ceil(widest + pad)
  }

  // What a window drew: the row height, the box (DayMark's button) and its drawn square in px,
  // the name column and a day's width, and how many rows show whole before any scroll.
  function measure(fs) {
    const rows = [...fs.querySelectorAll('.row')]
    const scr = fs.querySelector('.scr')
    const box = scr.getBoundingClientRect()
    const inView = rows.filter((r) => { const b = r.getBoundingClientRect(); return b.bottom <= box.bottom + 0.5 && b.top >= box.top - 0.5 }).length
    const heights = new Set(rows.map((r) => r.offsetHeight))
    return {
      row: rows[0].offsetHeight,
      rowsAlike: heights.size === 1,
      box: fs.querySelector('.mk').offsetWidth,
      draw: Math.round(parseFloat(getComputedStyle(fs.querySelector('.mk'), '::before').width) * 28.75 / 45.6),
      nameFit: +fs.querySelector('.win').dataset.nameFit,
      nameCol: Math.round(fs.querySelector('.nmc').getBoundingClientRect().width / (fs.getBoundingClientRect().width / fs.offsetWidth)),
      dayW: Math.round(fs.querySelector('.hd').getBoundingClientRect().width / (fs.getBoundingClientRect().width / fs.offsetWidth)),
      inView,
      total: rows.length,
      count: parseFloat(getComputedStyle(fs.querySelector('.pill')).fontSize),
      countInBox: parseFloat(getComputedStyle(fs.querySelector('.mk b') || fs.querySelector('.pill')).fontSize),
    }
  }

  // The name-line measure needs the system's sans loaded: wait for it before the first mount.
  function ready() {
    const sans = getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || 'sans-serif'
    return Promise.all(['400', '600'].map((w) => document.fonts.load(`${w} 20px ${sans}`))).catch(() => {})
  }

  window.WR = { mount, measure, ready }
})()

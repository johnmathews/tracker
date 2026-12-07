// Add from the blank space: AB.mount(el, { option, list, w, h, input, full }) draws one window
// of the week (proto.css) into `el` at w×h pixels, scaled to el's width unless `full`.
//   option 'a'  A press on the blank space under the last row shows Add exercise there; a press
//               anywhere else, a scroll or Esc hides it again. Add opens the new item page.
//   option 'b'  Add exercise is always there under the last row, as a quiet row.
//   option 'c'  As A, and until the first time, the space says "Tap here to add an exercise".
//   list        'short' (3 rows, the space fills the rest of the screen) or 'long' (8 rows, the
//               screen scrolls and the space is one row tall at its foot).
//   input       'touch' or 'mouse'. With a mouse, a double-click on empty space toggles Edit
//               plan as in the app (K193), so the first click's button can be seen to clash.
;(() => {
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const ROWS = [
    ['Push-ups', ['3 × 12'], 'great'],
    ['Squats', ['3 × 15', '16 kg'], 'partial'],
    ['Plank', ['3 × 45 s'], 'great'],
    ['Kettlebell halos', ['8 each side', '12 kg'], ''],
    ['Pull-ups', ['3 × 5'], ''],
    ['Lunges', ['3 × 10', '12 kg'], ''],
    ['Dead bugs', ['3 × 10'], ''],
    ["Farmer's carry", ['3 × 40 m', '24 kg'], ''],
  ]
  const icon = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const plus = icon('<path d="M5 12h14M12 5v14"/>')
  const down = icon('<path d="m6 9 6 6 6-6"/>')
  const back = icon('<path d="m15 18-6-6 6-6"/>')
  const hints = new Set()
  const frames = []

  function draw(o) {
    const rows = o.list === 'long' ? ROWS : ROWS.slice(0, 3)
    const tap = o.input === 'mouse' ? 'Click' : 'Tap'
    const reveal = o.option !== 'b'
    return `
      <div class="band"><span class="handle" aria-hidden="true"></span><h1>7–13 December</h1></div>
      <div class="scroller"><section class="screen" aria-labelledby="h-${o.id}">
        <div class="sec-head"><h2 id="h-${o.id}">Strength</h2></div>
        <div class="days" aria-hidden="true">${o.folded ? '' : '<span></span>'}${DAYS.map((d, i) => `<span class="${i ? '' : 'today'}">${d}</span>`).join('')}</div>
        ${rows
          .map(
            ([name, chips, pen]) => `<div class="row"><div class="nm">${name}${chips.map((c) => `<span class="chip">${c}</span>`).join('')}</div>
            ${DAYS.map((d, i) => `<button type="button" class="bx" aria-label="${name}, ${d}" ${i === 0 && pen ? `data-pen="${pen}"` : ''}></button>`).join('')}</div>`,
          )
          .join('')}
        <div class="zone" data-zone>
          <div class="slot">${
            reveal
              ? `<button type="button" class="add" hidden>${plus}Add exercise</button>`
              : `<button type="button" class="quiet">${plus}Add exercise</button>`
          }</div>
          ${o.option === 'c' ? `<p class="hint">${tap} here to add an exercise</p>` : ''}
          <button type="button" class="cue" aria-label="Go to Cardio">${down}</button>
        </div>
      </section></div>
      <div class="frame" hidden></div><span class="edit-tag" hidden>Edit plan</span>
      <div class="newpage" hidden>
        <div class="np-bar"><button type="button" class="np-back">${back}Back to the week</button><span class="np-add">Add exercise</span></div>
        <h2>New exercise</h2><p>The new item page, #/new/strength, as Edit plan’s Add opens it today (K104).</p>
        <div class="np-field"></div>
      </div>`
  }

  function mount(el, opts) {
    const o = { option: 'a', list: 'short', input: 'touch', w: 390, h: 844, ...opts }
    o.id = Math.random().toString(36).slice(2, 8)
    o.folded = o.w < 760
    const fs = document.createElement('div')
    fs.className = 'fs' + (o.folded ? ' folded' : '')
    fs.style.width = o.w + 'px'
    fs.style.height = o.h + 'px'
    if (o.full) fs.style.borderRadius = '0'
    fs.innerHTML = draw(o)
    el.replaceChildren(fs)

    const $ = (s) => fs.querySelector(s)
    const band = $('.band'), scroller = $('.scroller'), add = $('.add'), hint = $('.hint')
    const frame = $('.frame'), tag = $('.edit-tag'), page = $('.newpage'), zone = $('[data-zone]')
    let edit = false
    const key = `${o.option}`

    const fit = () => {
      scroller.style.paddingTop = band.offsetHeight + 'px'
      if (o.full) return
      const s = el.clientWidth / o.w
      fs.style.transform = `scale(${s})`
      el.style.height = o.h * s + 'px'
    }
    new ResizeObserver(fit).observe(el)
    fit()

    const syncHint = () => { if (hint) hint.hidden = hints.has(key) || edit }
    syncHint()
    const show = () => {
      if (!add || edit) return
      hints.add(key)
      frames.forEach((f) => f.syncHint())
      if (!add.hidden) return
      add.hidden = false
      add.classList.add('entering')
      requestAnimationFrame(() => requestAnimationFrame(() => add.classList.remove('entering')))
      zone.classList.add('flash')
      setTimeout(() => zone.classList.remove('flash'), 160)
    }
    const hide = () => { if (add) add.hidden = true }

    // Empty space is anything not a control (K193); the blank space is the zone under the rows.
    const isControl = (t) => t.closest('button, a, [role="button"]')
    fs.addEventListener('click', (e) => {
      const t = e.target
      if (t.closest('.add, .quiet')) { page.hidden = false; hide(); return }
      if (t.closest('.np-back')) { page.hidden = true; return }
      if (t.closest('[data-zone]') && !isControl(t)) show()
      else hide()
    })
    if (o.input === 'mouse')
      fs.addEventListener('dblclick', (e) => {
        if (isControl(e.target) || !page.hidden) return
        edit = !edit
        frame.hidden = tag.hidden = !edit
        if (edit) hide()
        const q = $('.quiet')
        if (q) q.hidden = edit
        syncHint()
        getSelection()?.removeAllRanges()
      })
    let at = 0
    scroller.addEventListener('scroll', () => {
      if (Math.abs(scroller.scrollTop - at) > 8) hide()
    })
    add?.addEventListener('transitionstart', () => { at = scroller.scrollTop })
    fs.addEventListener('pointerdown', () => { at = scroller.scrollTop })
    fs.tabIndex = -1
    fs.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide() })
    const f = { syncHint }
    frames.push(f)
    return f
  }

  window.AB = {
    mount,
    resetHints() { hints.clear(); frames.forEach((f) => f.syncHint()) },
  }
})()

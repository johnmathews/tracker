// One activity page: OA.mount(el, opts) draws one window of the activity page (proto.css) into
// `el` at w×h pixels, scaled to el's width unless `full`. The same page adds an activity and
// edits one; the options are how a new one is saved, and what it shows before it exists.
//   start  'new' (#/new/strength) or 'item' (Kettlebell swings, which exists).
//   save   'a'  Saved as you go: the head is the same on both (Back, Arrange sections). The
//               moment the name is entered (Enter, or a click away) the activity is in this
//               week's plan and the page is its page; everything after saves as you type.
//          'b'  Add and Cancel stay in the head of a new one, in Arrange sections' place;
//               nothing is saved until Add, which goes back to the week (today's behaviour).
//          'c'  Add and Cancel move to the last row, where an existing one has Remove; the head
//               is the same on both. Nothing is saved until Add.
//   empties 'a' Before it exists, the page shows every row an activity has: the chips from the
//               plan, a line on how it is saved, and Recent weeks with nothing marked yet.
//           'b' Before it exists, those are left out, as today.
;(() => {
  const NAME = 'Kettlebell swings'
  const NOTES_HTML =
    '<p>Hinge from the hips, not the knees. Let the bell float to chest height, no higher.</p>' +
    '<ul><li><strong>Breathe out</strong> at the top</li><li>Grip loose, wrists straight</li></ul>'
  const WEEKS = [
    ['This week', 'g.p..g.', 3],
    ['30 Nov', 'g.g.g..', 3],
    ['23 Nov', 'gg.p.g.', 4],
    ['16 Nov', 'g..g.m.', 3],
    ['9 Nov', '.g.g...', 2],
    ['2 Nov', 'g.g.g.g', 4],
  ]
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const icon = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const back = icon('<path d="m15 18-6-6 6-6"/>')
  const list = icon('<path d="M3 12h.01M3 18h.01M3 6h.01M8 12h13M8 18h13M8 6h13"/>')
  const trash = icon('<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/>')

  const fresh = (start) =>
    start === 'item'
      ? { exists: true, added: false, name: NAME, sets: 3, reps: 15, weight: '16', target: 3, notesHtml: NOTES_HTML, equipment: '16 kg kettlebell', works: 'Glutes, hamstrings, grip', link: '', gone: null }
      : { exists: false, added: false, name: '', sets: 1, reps: 1, weight: '', target: 3, notesHtml: '', equipment: '', works: '', link: '', gone: null }

  function chips(s) {
    const c = [`${s.sets} × ${s.reps}`]
    if (s.weight) c.push(`${s.weight} kg`)
    return c.map((x) => `<span class="chip">${esc(x)}</span>`).join('')
  }
  function head(o, s) {
    const right =
      !s.exists && o.save === 'b'
        ? `<span class="actions"><button type="button" class="btn quiet" data-cancel>Cancel</button><button type="button" class="btn primary" data-add>Add exercise</button></span>`
        : `<button type="button" class="btn quiet" data-noop>${list}Arrange sections</button>`
    // No chips beside the name: the plan they summed up sits right under it (John, 2026-12-11).
    const showChips = false
    let line = ''
    if (s.exists && s.added) line = `<p class="lede weekline added" data-line>Added to this week’s plan. An edit carries on into the weeks after it.</p>`
    else if (s.exists) line = `<p class="lede weekline" data-line>Notes and details for this week. An edit carries on into the weeks after it.</p>`
    else if (o.empties === 'a')
      line =
        o.save === 'a'
          ? `<p class="lede weekline" data-line>Name it to add it to this week’s plan. The rest saves as you go.</p>`
          : `<p class="lede weekline" data-line>Adds to this week’s plan and the weeks after it.</p>`
    return `
      <div class="topline">
        <a class="back" href="#" data-back>${back}Back to the week</a>
        ${right}
      </div>
      <p class="type">${s.exists ? 'Exercise' : 'New exercise'}</p>
      <div class="titleline"><h1 class="name-h"><span class="name seamless" data-name contenteditable="plaintext-only" role="textbox" aria-label="Name" spellcheck="false" data-placeholder="Name">${esc(s.name)}</span></h1>${showChips ? `<span class="chips" data-chips>${chips(s)}</span>` : ''}</div>
      <p class="error" data-error hidden>Enter a name.</p>
      ${line}`
  }
  function plan(s) {
    // Three rows (John, 2026-12-11): the numbers, then the two choices, then the weight.
    return `<div class="prows">
      <div class="prow">
        <label class="field narrow"><span class="label">Sets</span><input class="num" type="text" inputmode="numeric" value="${s.sets}" data-k="sets"></label>
        <label class="field narrow"><span class="label">Reps</span><input class="num" type="text" inputmode="numeric" value="${s.reps}" data-k="reps"></label>
        <label class="field times"><span class="label">Times a week</span><input class="num" type="text" inputmode="numeric" maxlength="1" value="${s.target}" data-k="target"></label>
      </div>
      <div class="prow">
        <div class="field"><span class="label">Measure</span><span class="seg"><button type="button" aria-pressed="true">Reps</button><button type="button">Time</button><button type="button">Steps</button><button type="button">Run</button></span></div>
        <div class="field"><span class="label">Sides</span><span class="seg"><button type="button" aria-pressed="true">Per set</button><button type="button">Each side</button></span></div>
      </div>
      <div class="prow">
        <div class="field"><span class="label" id="w-label">Weight</span>
          <span class="wrow">
            <span class="seg" role="group" aria-labelledby="w-label" data-wseg><button type="button" aria-pressed="${!s.weight}" data-w="body">Bodyweight</button><button type="button" aria-pressed="${!!s.weight}" data-w="kg">In kg</button></span>
            <label class="kg" data-kg${s.weight ? '' : ' hidden'}><input class="num" type="text" inputmode="decimal" aria-label="Weight in kg" placeholder="0" value="${esc(s.weight)}" data-k="weight"><span class="unit">kg</span></label>
          </span>
          <p class="error" data-werror hidden>Enter a weight.</p>
        </div>
      </div>
    </div>`
  }
  function notes(s) {
    const has = s.notesHtml.replace(/<[^>]*>/g, '').trim()
    return `<div class="note-body rich${has ? '' : ' is-empty'}" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Notes" data-placeholder="Add notes" data-rich>${has ? s.notesHtml : ''}</div>`
  }
  function details(s) {
    return `<div class="fields">
      <label class="field"><span class="label">Equipment</span><input type="text" placeholder="Add equipment" value="${esc(s.equipment)}" data-k="equipment"></label>
      <label class="field"><span class="label">Muscle groups</span><input type="text" placeholder="Add muscle groups" value="${esc(s.works)}" data-k="works"></label>
      <label class="field wide"><span class="label">Link</span><input type="text" placeholder="Add a link" value="${esc(s.link)}" data-k="link"></label>
    </div>`
  }
  function weeks(o, s) {
    const row = ([when, marks, n], target) =>
      `<div class="wk"><span class="when${when === 'This week' ? ' this' : ''}">${when}</span><span class="boxes">${[...marks]
        .map((m) => `<span class="box" data-m="${m === '.' ? '' : m}"></span>`)
        .join('')}</span><span class="count${n >= target ? ' met' : ''}">${n} of ${target}</span></div>`
    if (s.exists && !s.added)
      return `<div class="weeks"><p class="sum">You met the goal in five of the last six weeks.</p>${WEEKS.map((w) => row(w, s.target)).join('')}</div>`
    if (s.exists) return `<div class="weeks">${row(['This week', '.......', 0], s.target)}</div>`
    return `<p class="lede">Nothing marked yet. Each week’s marks show here.</p>`
  }
  function last(o, s) {
    if (s.exists)
      return `<section class="sec" aria-labelledby="r-${o.id}"><h2 id="r-${o.id}">Remove</h2><div class="content"><div class="rowbuttons"><button type="button" class="btn secondary" data-noop>${trash}Remove from this week on</button></div></div></section>`
    if (o.save === 'c')
      return `<section class="sec" aria-labelledby="r-${o.id}"><h2 id="r-${o.id}">Add</h2><div class="content"><div class="rowbuttons"><button type="button" class="btn primary" data-add>Add exercise</button><button type="button" class="btn quiet" data-cancel>Cancel</button></div></div></section>`
    return ''
  }
  function draw(o, s) {
    if (s.gone !== null)
      return `<div class="scroller"><div class="weekstub">
        <a class="back" href="#" data-again>${back}Back to the activity page</a>
        <h1>This week</h1>
        <p>${esc(s.gone)}</p>
        <p class="stand-in caption">A stand-in for the week. Press the link above to try again.</p>
      </div></div>`
    const showWeeks = s.exists || o.empties === 'a'
    return `<div class="scroller"><div class="page">
      ${head(o, s)}
      <section class="sec" aria-labelledby="p-${o.id}"><h2 id="p-${o.id}">This week’s plan</h2><div class="content">${plan(s)}</div></section>
      <section class="sec" aria-labelledby="n-${o.id}"><h2 id="n-${o.id}">Notes</h2><div class="content notes">${notes(s)}</div></section>
      <section class="sec" aria-labelledby="d-${o.id}"><h2 id="d-${o.id}">Details</h2><div class="content">${details(s)}</div></section>
      ${showWeeks ? `<section class="sec" aria-labelledby="w-${o.id}"><h2 id="w-${o.id}">Recent weeks</h2><div class="content">${weeks(o, s)}</div></section>` : ''}
      ${last(o, s)}
    </div></div>`
  }

  function mount(el, opts) {
    const o = { start: 'new', save: 'a', empties: 'a', w: 1280, h: 800, ...opts }
    o.id = Math.random().toString(36).slice(2, 8)
    o.folded = o.w < 760
    const fs = document.createElement('div')
    fs.className = 'fs' + (o.folded ? ' folded' : '') + (o.flow ? ' flow' : '')
    fs.style.width = o.w + 'px'
    fs.style.height = o.h + 'px'
    if (o.full) fs.style.borderRadius = '0'
    el.replaceChildren(fs)
    let s = fresh(o.start)
    const fit = () => {
      if (o.full || o.flow) return
      const k = el.clientWidth / o.w
      fs.style.transform = `scale(${k})`
      el.style.height = o.h * k + 'px'
    }
    new ResizeObserver(fit).observe(el)
    fit()

    const render = (focus) => {
      const top = fs.querySelector('.scroller')?.scrollTop ?? 0
      fs.innerHTML = draw(o, s)
      const sc = fs.querySelector('.scroller')
      if (sc && !o.flow) sc.scrollTop = top
      if (o.flow && s.gone !== null) scrollTo(0, 0)
      wire()
      if (focus) fs.querySelector(focus)?.focus({ preventScroll: true })
    }
    const nameEl = () => fs.querySelector('[data-name]')
    const sync = () => {
      const n = nameEl()
      if (n) n.classList.toggle('is-empty', !n.textContent)
    }
    const add = () => {
      if (!s.name.trim()) {
        fs.querySelector('[data-error]').hidden = false
        nameEl().focus()
        return
      }
      s.gone = `${s.name.trim()} is in this week’s plan, with focus on the Add button that opened the page.`
      render()
    }
    function wire() {
      for (const a of fs.querySelectorAll('[data-noop]')) a.addEventListener('click', (e) => e.preventDefault())
      fs.querySelector('[data-again]')?.addEventListener('click', (e) => { e.preventDefault(); s = fresh(o.start); render('[data-name]') })
      fs.querySelector('[data-back]')?.addEventListener('click', (e) => {
        e.preventDefault()
        // Saved as you go: a named one is already in the week; an unnamed one adds nothing.
        s.gone = !s.exists ? 'Nothing was added.' : s.added ? `${s.name} is in this week’s plan.` : 'The week, with every change already saved.'
        render()
      })
      for (const b of fs.querySelectorAll('[data-cancel]')) b.addEventListener('click', () => { s.gone = 'Nothing was added.'; render() })
      for (const b of fs.querySelectorAll('[data-add]')) b.addEventListener('click', add)
      const n = nameEl()
      if (n) {
        let was = s.name
        n.addEventListener('focus', () => { was = n.textContent })
        n.addEventListener('input', () => {
          s.name = n.textContent
          sync()
          if (s.name.trim()) fs.querySelector('[data-error]').hidden = true
        })
        const commit = () => {
          if (!n.isConnected) return
          const v = n.textContent.replace(/\s+/g, ' ').trim()
          if (!s.exists) {
            s.name = v
            n.textContent = v
            sync()
            // A: the name entered adds it, and the page becomes its page.
            if (o.save === 'a' && v) { s.exists = true; s.added = true; render() }
            return
          }
          if (!v) { n.textContent = s.name = was; sync(); return }
          s.name = v
          n.textContent = v
        }
        n.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            if (!n.textContent.trim()) { fs.querySelector('[data-error]').hidden = false; return }
            if (!s.exists && o.save !== 'a') { s.name = n.textContent.trim(); add(); return }
            n.blur()
          }
          if (e.key === 'Escape') { e.preventDefault(); n.textContent = s.exists ? was : ''; s.name = n.textContent; sync(); n.blur() }
        })
        n.addEventListener('blur', commit)
        sync()
      }
      for (const i of fs.querySelectorAll('input[data-k]'))
        i.addEventListener('input', () => {
          const k = i.dataset.k
          if (k === 'target') return
          s[k] = k === 'sets' || k === 'reps' ? Math.max(1, parseInt(i.value, 10) || 1) : i.value
          const c = fs.querySelector('[data-chips]')
          if (c) c.innerHTML = chips(s)
        })
      // Times a week: a number from 1 to 7, typed like Sets and Reps; Recent weeks follow it.
      const tgt = fs.querySelector('[data-k="target"]')
      if (tgt)
        tgt.addEventListener('input', () => {
          const v = parseInt(tgt.value, 10)
          if (!(v >= 1 && v <= 7)) return
          s.target = v
          for (const c of fs.querySelectorAll('.wk .count')) {
            const n = parseInt(c.textContent, 10)
            c.textContent = `${n} of ${s.target}`
            c.classList.toggle('met', n >= s.target)
          }
        })
      // Weight: Bodyweight, or In kg with the number beside the switch. Bodyweight clears the
      // weight; In kg left empty says so.
      const wseg = fs.querySelector('[data-wseg]')
      if (wseg) {
        const box = fs.querySelector('[data-kg]')
        const kg = box.querySelector('input')
        const err = fs.querySelector('[data-werror]')
        wseg.addEventListener('click', (e) => {
          const b = e.target.closest('button')
          if (!b) return
          const inKg = b.dataset.w === 'kg'
          for (const x of wseg.querySelectorAll('button')) x.setAttribute('aria-pressed', x === b)
          box.hidden = !inKg
          err.hidden = true
          if (inKg) kg.focus()
          else { kg.value = ''; s.weight = '' }
        })
        kg.addEventListener('blur', () => {
          if (box.hidden) return
          err.hidden = kg.value.trim() !== ''
          kg.setAttribute('aria-invalid', String(!err.hidden))
        })
        kg.addEventListener('input', () => {
          if (kg.value.trim()) { err.hidden = true; kg.removeAttribute('aria-invalid') }
        })
      }
      for (const seg of fs.querySelectorAll('.seg:not([data-wseg])'))
        seg.addEventListener('click', (e) => {
          const b = e.target.closest('button')
          if (!b) return
          for (const x of seg.querySelectorAll('button')) x.setAttribute('aria-pressed', x === b)
        })
      const rich = fs.querySelector('[data-rich]')
      if (rich) rich.addEventListener('input', () => { s.notesHtml = rich.innerHTML; rich.classList.toggle('is-empty', !rich.textContent.trim()) })
      fs.addEventListener('keydown', (e) => { if (e.key === 'Tab') fs.classList.add('kbd') })
      fs.addEventListener('pointerdown', () => fs.classList.remove('kbd'))
    }
    render(o.autofocus && o.start === 'new' ? '[data-name]' : null)
  }
  window.OA = { mount }
})()

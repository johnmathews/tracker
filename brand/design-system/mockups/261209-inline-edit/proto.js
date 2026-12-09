// Click to edit: IE.mount(el, opts) draws one window of an activity's page (proto.css) into `el`
// at w×h pixels, scaled to el's width unless `full`.
//   page   'item' (an activity that exists, #/item/…) or 'new' (#/new/strength).
//   notes  'a'  The formatted notes; a click turns them into their markdown in place, the cursor
//               where you clicked. Click away or Esc: formatted again. No notes: the open box.
//          'b'  The notes stay formatted while you type (a rich text editor, as Linear's).
//          'c'  Always the box, showing the markdown, as the details are.
//   name   'a'  The name is the field: a click puts the cursor there, in the title's own type and
//               place, with no box and no pen. Enter or click away saves; Esc puts it back.
//          'b'  A click turns the name into today's boxed field (K121), with no Done and no pen.
//   newName 'a' On the new page, the name is an empty title with "Name" in it, as A above.
//           'b' Today's Name TextField.
//   empty  true: the activity has no notes yet.
;(() => {
  const NAME = 'Kettlebell swings'
  const NOTES = [
    'Hinge from the hips, not the knees. Let the bell float to chest height, no higher.',
    '',
    '- **Breathe out** at the top',
    '- Grip loose, wrists straight',
    '',
    'The [RKC video](https://www.youtube.com/watch?v=YSxHifyI6s8) shows the *hip snap* well.',
  ].join('\n')
  const DETAILS = [
    ['equipment', 'Equipment', '16 kg kettlebell'],
    ['works', 'Works', 'Glutes, hamstrings, grip'],
    ['link', 'Link', 'https://www.youtube.com/watch?v=YSxHifyI6s8'],
  ]
  const HINT = 'Markdown works: **bold**, *italic*, lists, links.'
  const HINT_B = 'Select words to format them. “- ” starts a list, and **bold** works as you type.'

  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const icon = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const back = icon('<path d="m15 18-6-6 6-6"/>')
  const list = icon('<path d="M3 12h.01M3 18h.01M3 6h.01M8 12h13M8 18h13M8 6h13"/>')
  const minus = icon('<path d="M5 12h14"/>')
  const plus = icon('<path d="M5 12h14M12 5v14"/>')

  /* ---- A small markdown: paragraphs, "- " lists, **bold**, *italic*, `code`, [links](url). ---- */
  const inline = (s) =>
    esc(s)
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
  function render(md) {
    const out = []
    for (const block of md.split(/\n{2,}/)) {
      const lines = block.split('\n').filter((l) => l.trim())
      if (!lines.length) continue
      if (lines.every((l) => /^\s*[-*] /.test(l)))
        out.push(`<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*] /, ''))}</li>`).join('')}</ul>`)
      else out.push(`<p>${lines.map(inline).join('<br>')}</p>`)
    }
    return out.join('')
  }
  /** The source positions of the characters the formatted notes show, in order: syntax skipped. */
  function visible(md) {
    const hide = Array.from({ length: md.length }, () => false)
    const mark = (re, groups) => {
      for (const m of md.matchAll(re)) {
        let at = m.index
        // Hide every part of the match except the groups listed as text.
        const keep = []
        for (const g of groups) {
          const i = md.indexOf(m[g], at)
          keep.push([i, i + m[g].length])
          at = i + m[g].length
        }
        for (let i = m.index; i < m.index + m[0].length; i++)
          if (!keep.some(([a, b]) => i >= a && i < b)) hide[i] = true
      }
    }
    mark(/\[([^\]]+)\]\(([^)\s]+)\)/g, [1])
    mark(/\*\*([^*]+)\*\*/g, [1])
    mark(/(?<!\*)\*([^*]+)\*(?!\*)/g, [1])
    mark(/`([^`]+)`/g, [1])
    mark(/^\s*[-*] /gm, [])
    const at = []
    for (let i = 0; i < md.length; i++) if (!hide[i] && md[i] !== '\n') at.push(i)
    return at
  }
  /** The text offset, in `root`'s text, of the point (x, y): where a click lands. */
  function offsetAt(root, x, y) {
    let node, off
    if (document.caretPositionFromPoint) {
      const p = document.caretPositionFromPoint(x, y)
      if (p) [node, off] = [p.offsetNode, p.offset]
    } else if (document.caretRangeFromPoint) {
      const r = document.caretRangeFromPoint(x, y)
      if (r) [node, off] = [r.startContainer, r.startOffset]
    }
    if (!node || !root.contains(node)) return null
    const r = document.createRange()
    r.setStart(root, 0)
    r.setEnd(node, off)
    return r.toString().length
  }
  /** The source index for a click at `shown` characters into the formatted text. */
  function sourceIndex(md, shown) {
    if (shown == null) return md.length
    const at = visible(md)
    if (shown <= 0) return at[0] ?? 0
    if (shown >= at.length) return md.length
    return at[shown - 1] + 1
  }

  /* ---- Drawing ---- */
  function chips() {
    return `<span class="chip">3 × 15</span><span class="chip">16 kg</span>`
  }
  function head(o) {
    if (o.page === 'new')
      return `
      <div class="topline">
        <a class="back" href="#" data-noop>${back}Back to the week</a>
        <span class="actions"><button type="button" class="btn quiet" data-noop>Cancel</button><button type="button" class="btn primary" data-noop>Add exercise</button></span>
      </div>
      <h1 class="type">New exercise</h1>
      ${
        o.newName === 'a'
          ? `<div class="titleline"><span class="name seamless" data-name contenteditable="plaintext-only" role="textbox" aria-label="Name" spellcheck="false" data-placeholder="Name"></span></div>`
          : `<label class="field newname"><span class="label">Name</span><input type="text" autocomplete="off"></label>`
      }`
    const name =
      o.name === 'a'
        ? `<h1 class="name-h"><span class="name seamless" data-name contenteditable="plaintext-only" role="textbox" aria-label="Name" spellcheck="false">${NAME}</span></h1>`
        : `<h1 class="name-h"><span class="name clickable" data-name tabindex="0" role="button" aria-label="${NAME}, rename">${NAME}</span></h1>`
    return `
      <div class="topline">
        <a class="back" href="#" data-noop>${back}Back to the week</a>
        <button type="button" class="btn quiet" data-noop>${list}Arrange sections</button>
      </div>
      <p class="type">Exercise</p>
      <div class="titleline">${name}<span class="chips">${chips()}</span></div>
      <p class="lede weekline">Notes and details for this week. An edit carries on into the weeks after it.</p>`
  }
  function notes(o) {
    const md = o.page === 'new' || o.empty ? '' : NOTES
    if (o.page === 'new')
      return `<textarea class="area box" rows="3" aria-label="Notes" data-box></textarea><p class="hint">${HINT}</p>`
    if (o.notes === 'b')
      return `<div class="note-body rich${md ? '' : ' is-empty'}" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Notes" data-rich data-placeholder="">${render(md)}</div><p class="hint">${HINT_B}</p>`
    if (o.notes === 'c' || !md)
      return `<textarea class="area box" rows="3" aria-label="Notes" data-box>${esc(md)}</textarea><p class="hint">${HINT}</p>`
    return `<div class="note-body readable" tabindex="0" role="button" aria-label="Notes. Press to edit." data-read>${render(md)}</div>
      <textarea class="area inplace" aria-label="Notes" data-edit hidden>${esc(md)}</textarea><p class="hint" data-edit-hint hidden>${HINT}</p>`
  }
  function details(o) {
    return DETAILS.map(
      ([k, label, value]) => `<label class="field${k === 'link' ? ' wide' : ''}"><span class="label">${label}</span><input type="text" value="${o.page === 'new' ? '' : esc(value)}" autocomplete="off">${
        k === 'link' && o.page !== 'new' ? `<a class="link" href="${value}" target="_blank" rel="noopener">Open youtube.com in a new tab</a>` : ''
      }</label>`,
    ).join('')
  }
  function plan() {
    return `
      <label class="field"><span class="label">Sets</span><input class="num" type="text" value="3"></label>
      <div class="field"><span class="label">Measure</span><span class="seg"><button type="button" aria-pressed="true">Reps</button><button type="button">Time</button><button type="button">Steps</button><button type="button">Run</button></span></div>
      <label class="field"><span class="label">Reps</span><input class="num" type="text" value="15"></label>
      <label class="field"><span class="label">Weight in kg</span><input class="weight" type="text" value="16"></label>
      <div class="field"><span class="label">Times a week</span><span class="stepper"><button type="button" aria-label="Fewer times a week">${minus}</button><span class="value">3</span><button type="button" aria-label="More times a week">${plus}</button></span></div>`
  }
  function draw(o) {
    return `<div class="scroller"><div class="page">
      ${head(o)}
      <section class="sec" aria-labelledby="n-${o.id}"><h2 id="n-${o.id}">Notes</h2><div class="content notes">${notes(o)}</div></section>
      <section class="sec" aria-labelledby="d-${o.id}"><h2 id="d-${o.id}">Details</h2><div class="content"><div class="fields">${details(o)}</div></div></section>
      <section class="sec" aria-labelledby="p-${o.id}"><h2 id="p-${o.id}">This week’s plan</h2><div class="content"><div class="fields">${plan()}</div></div></section>
    </div></div>`
  }

  /* ---- Behaviour ---- */
  const grow = (ta) => {
    ta.style.height = 'auto'
    ta.style.height = ta.scrollHeight + 2 + 'px'
  }
  function wireNotes(fs, o) {
    const read = fs.querySelector('[data-read]')
    const edit = fs.querySelector('[data-edit]')
    const hint = fs.querySelector('[data-edit-hint]')
    if (read && edit) {
      let md = edit.value
      const open = (at) => {
        const h = read.offsetHeight
        read.hidden = true
        edit.hidden = hint.hidden = false
        edit.style.minHeight = h + 'px'
        grow(edit)
        edit.focus({ preventScroll: true })
        edit.setSelectionRange(at, at)
      }
      const close = () => {
        md = edit.value
        if (!md.trim()) return // no notes left: the open box stays
        read.innerHTML = render(md)
        edit.hidden = hint.hidden = true
        read.hidden = false
      }
      read.addEventListener('click', (e) => {
        if (e.target.closest('a')) return // a link still opens
        if (getSelection()?.toString()) return // a drag to select text copies; no edit
        open(sourceIndex(md, offsetAt(read, e.clientX, e.clientY)))
      })
      read.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(md.length) }
      })
      edit.addEventListener('input', () => grow(edit))
      edit.addEventListener('blur', close)
      edit.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close(); read.focus({ preventScroll: true }) }
      })
    }
    for (const box of fs.querySelectorAll('[data-box]')) {
      grow(box)
      box.addEventListener('input', () => grow(box))
    }
    const rich = fs.querySelector('[data-rich]')
    if (rich) {
      const sync = () => rich.classList.toggle('is-empty', !rich.textContent.trim())
      rich.addEventListener('input', () => {
        sync()
        // "- " at the start of a paragraph makes a list, as Linear's editor does.
        const sel = getSelection()
        const n = sel?.anchorNode
        if (!n || n.nodeType !== 3) return
        if (/^[-*] |^[-*] /.test(n.textContent) && sel.anchorOffset === 2 && !n.parentElement.closest('li')) {
          n.textContent = n.textContent.slice(2)
          document.execCommand('insertUnorderedList')
        }
        // **word** becomes bold once closed.
        const m = n.textContent.match(/\*\*([^*]+)\*\*$/)
        if (m && sel.anchorOffset === n.textContent.length) {
          const r = document.createRange()
          r.setStart(n, n.textContent.length - m[0].length)
          r.setEnd(n, n.textContent.length)
          sel.removeAllRanges()
          sel.addRange(r)
          document.execCommand('insertHTML', false, `<strong>${esc(m[1])}</strong>​`)
        }
      })
      rich.addEventListener('click', (e) => { if (e.target.closest('a') && !e.metaKey) e.preventDefault() })
      sync()
      wireBar(fs, o, rich)
    }
  }

  /* ---- The formatting bar (round 2): over a selection, or docked above a phone's keyboard. ---- */
  const BAR = [
    ['bold', 'Bold', icon('<path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"/>')],
    ['italic', 'Italic', icon('<path d="M19 4h-9M14 20H5M15 4 9 20"/>')],
    ['insertUnorderedList', 'Bulleted list', icon('<path d="M3 12h.01M3 18h.01M3 6h.01M8 12h13M8 18h13M8 6h13"/>')],
    ['insertOrderedList', 'Numbered list', icon('<path d="M10 12h11M10 18h11M10 6h11M4 10h2M4 6h1v4M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>')],
    ['link', 'Link', icon('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>')],
    ['code', 'Code', icon('<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>')],
  ]
  function wireBar(fs, o, rich) {
    const touch = o.input === 'touch'
    const docked = touch && o.phone === 'b'
    const realKeys = o.full && matchMedia('(pointer: coarse)').matches
    const bar = document.createElement('div')
    bar.className = `fmt fmt-${o.bar || 'a'}${docked ? ' docked' : ''}`
    bar.setAttribute('role', 'toolbar')
    bar.setAttribute('aria-label', 'Format')
    bar.hidden = true
    bar.innerHTML = `<span class="fmt-buttons">${BAR.map(([c, l, i]) => `<button type="button" data-cmd="${c}" aria-label="${l}" aria-pressed="false" title="${l}">${i}</button>`).join('')}</span>
      <span class="fmt-link" hidden><input type="url" placeholder="Paste a link" aria-label="Link"><button type="button" data-apply>Add</button></span>`
    fs.append(bar)
    const keys = document.createElement('div')
    keys.className = 'keys-sim'
    keys.hidden = true
    keys.innerHTML = '<span>The phone’s keyboard</span>'
    if (docked && !realKeys) fs.append(keys)
    const scroller = fs.querySelector('.scroller')
    const linkBox = bar.querySelector('.fmt-link'), linkIn = linkBox.querySelector('input'), buttons = bar.querySelector('.fmt-buttons')
    let saved = null
    const scale = () => fs.getBoundingClientRect().width / fs.offsetWidth || 1
    const inRich = (sel) => sel && sel.rangeCount && rich.contains(sel.getRangeAt(0).commonAncestorContainer)
    const state = () => {
      for (const b of bar.querySelectorAll('[data-cmd]')) {
        const c = b.dataset.cmd
        let on = false
        try {
          if (c === 'link') on = !!getSelection().anchorNode?.parentElement?.closest('a')
          else if (c === 'code') on = !!getSelection().anchorNode?.parentElement?.closest('code')
          else on = document.queryCommandState(c)
        } catch {}
        b.setAttribute('aria-pressed', on)
      }
    }
    const place = (rect) => {
      if (docked) return
      const f = fs.getBoundingClientRect(), k = scale()
      const w = bar.offsetWidth, h = bar.offsetHeight
      let x = (rect.left + rect.width / 2 - f.left) / k - w / 2
      x = Math.max(8, Math.min(x, fs.offsetWidth - w - 8))
      // Over the selection on a laptop; under it on a phone, clear of the phone's own Copy menu.
      let y = touch ? (rect.bottom - f.top) / k + 12 : (rect.top - f.top) / k - h - 10
      if (y < 8) y = (rect.bottom - f.top) / k + 10
      bar.style.left = x + 'px'
      bar.style.top = y + 'px'
    }
    const dock = (on) => {
      if (!docked) return
      bar.hidden = !on
      if (realKeys) {
        const vv = visualViewport
        bar.style.bottom = Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px'
      } else {
        keys.hidden = !on
        bar.style.bottom = on ? keys.offsetHeight + 'px' : ''
      }
      scroller.style.paddingBottom = on ? (bar.offsetHeight + (realKeys ? 0 : keys.offsetHeight)) + 'px' : ''
    }
    const update = () => {
      if (!linkBox.hidden) return
      const sel = getSelection()
      if (docked) { if (document.activeElement === rich) state(); return }
      if (!inRich(sel) || sel.isCollapsed) { bar.hidden = true; return }
      bar.hidden = false
      state()
      place(sel.getRangeAt(0).getBoundingClientRect())
    }
    document.addEventListener('selectionchange', update)
    rich.addEventListener('focus', () => { dock(true); clearDemo() })
    rich.addEventListener('blur', () => setTimeout(() => {
      if (bar.contains(document.activeElement)) return
      if (docked) dock(false)
      else if (!inRich(getSelection())) bar.hidden = true
    }))
    if (realKeys) visualViewport.addEventListener('resize', () => dock(document.activeElement === rich))
    scroller.addEventListener('scroll', update)
    bar.addEventListener('pointerdown', (e) => { if (!e.target.closest('input')) e.preventDefault() })
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cmd]')
      if (b) {
        clearDemo()
        rich.focus({ preventScroll: true })
        const c = b.dataset.cmd
        if (c === 'link') {
          const sel = getSelection()
          if (!sel.rangeCount) return
          saved = sel.getRangeAt(0).cloneRange()
          buttons.hidden = true
          linkBox.hidden = false
          bar.hidden = false
          linkIn.value = ''
          linkIn.focus()
          return
        }
        if (c === 'code') {
          const sel = getSelection()
          const t = sel.toString()
          if (t) document.execCommand('insertHTML', false, `<code>${esc(t)}</code>`)
        } else document.execCommand(c)
        rich.dispatchEvent(new Event('input'))
        update()
        return
      }
      if (e.target.closest('[data-apply]')) applyLink()
    })
    const closeLink = () => {
      linkBox.hidden = true
      buttons.hidden = false
      rich.focus({ preventScroll: true })
      if (saved) { const s = getSelection(); s.removeAllRanges(); s.addRange(saved) }
      saved = null
      update()
    }
    const applyLink = () => {
      const url = linkIn.value.trim()
      const sel = getSelection()
      rich.focus({ preventScroll: true })
      if (saved) { sel.removeAllRanges(); sel.addRange(saved) }
      if (/^https?:\/\//.test(url)) document.execCommand('createLink', false, url)
      saved = null
      linkBox.hidden = true
      buttons.hidden = false
      update()
    }
    linkIn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); applyLink() }
      if (e.key === 'Escape') { e.preventDefault(); closeLink() }
    })
    // A still: some words picked, with the bar showing, until the frame is touched.
    let demo = null
    function clearDemo() {
      if (!demo) return
      demo.replaceWith(...demo.childNodes)
      demo = null
      if (!docked) bar.hidden = true
      else if (document.activeElement !== rich) dock(false)
    }
    if (o.demo && o.notes === 'b' && !o.empty) {
      const em = rich.querySelector('em')
      if (em) {
        demo = document.createElement('span')
        demo.className = 'demo-sel'
        em.replaceWith(demo)
        demo.append(em)
        requestAnimationFrame(() => {
          if (docked) {
            dock(true)
            bar.querySelector('[data-cmd="italic"]').setAttribute('aria-pressed', 'true')
            // Scroll the picked words clear of the bar, as the phone does for the cursor.
            const over = demo.getBoundingClientRect().bottom - bar.getBoundingClientRect().top + 24 * scale()
            if (over > 0) scroller.scrollTop += over / scale()
          }
          else {
            bar.hidden = false
            bar.querySelector('[data-cmd="italic"]').setAttribute('aria-pressed', 'true')
            place(demo.getBoundingClientRect())
          }
        })
        fs.addEventListener('pointerdown', (e) => { if (!bar.contains(e.target)) clearDemo() }, { capture: true })
      }
    }
  }
  function wireName(fs, o) {
    const el = fs.querySelector('[data-name]')
    if (!el) return
    if (el.classList.contains('seamless')) {
      let was = el.textContent
      const err = document.createElement('p')
      err.className = 'error'
      err.hidden = true
      err.textContent = 'Enter a name.'
      el.closest('.titleline').after(err)
      const sync = () => el.classList.toggle('is-empty', !el.textContent)
      el.addEventListener('focus', () => { was = el.textContent })
      el.addEventListener('input', () => { sync(); if (el.textContent.trim()) err.hidden = true })
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          if (!el.textContent.trim() && o.page !== 'new') { err.hidden = false; return }
          el.blur()
        }
        if (e.key === 'Escape') { e.preventDefault(); el.textContent = was; sync(); err.hidden = true; el.blur() }
      })
      el.addEventListener('blur', () => {
        if (o.page !== 'new' && !el.textContent.trim()) { el.textContent = was; err.hidden = true }
        el.textContent = el.textContent.replace(/\s+/g, ' ').trim()
        sync()
      })
      sync()
      return
    }
    // B: the boxed field, opened where the click landed.
    const line = el.closest('.titleline')
    const open = (at) => {
      const name = el.textContent
      const box = document.createElement('input')
      box.type = 'text'
      box.className = 'namebox'
      box.value = name
      box.setAttribute('aria-label', 'Name')
      line.classList.add('renaming')
      el.closest('h1').hidden = true
      line.prepend(box)
      box.focus({ preventScroll: true })
      box.setSelectionRange(at ?? name.length, at ?? name.length)
      let done = false
      const finish = (keep) => {
        if (done) return
        done = true
        if (keep && box.value.trim()) el.textContent = box.value.trim()
        box.remove()
        el.closest('h1').hidden = false
        line.classList.remove('renaming')
      }
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); finish(true); el.focus() }
        if (e.key === 'Escape') { e.preventDefault(); finish(false); el.focus() }
      })
      box.addEventListener('blur', () => finish(true))
    }
    el.addEventListener('click', (e) => open(offsetAt(el, e.clientX, e.clientY)))
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); open() } })
  }

  function mount(el, opts) {
    const o = { page: 'item', notes: 'b', name: 'a', newName: 'a', bar: 'a', phone: 'b', empty: false, w: 1280, h: 800, ...opts }
    o.id = Math.random().toString(36).slice(2, 8)
    o.folded = o.w < 760
    if (!o.input) o.input = o.folded ? 'touch' : 'mouse'
    const fs = document.createElement('div')
    fs.className = 'fs' + (o.folded ? ' folded' : '')
    fs.style.width = o.w + 'px'
    fs.style.height = o.h + 'px'
    if (o.full) fs.style.borderRadius = '0'
    fs.innerHTML = draw(o)
    el.replaceChildren(fs)
    const fit = () => {
      if (o.full) return
      const s = el.clientWidth / o.w
      fs.style.transform = `scale(${s})`
      el.style.height = o.h * s + 'px'
    }
    new ResizeObserver(fit).observe(el)
    fit()
    for (const a of fs.querySelectorAll('[data-noop]')) a.addEventListener('click', (e) => e.preventDefault())
    // The keyboard's own ring: shown when focus came from a key, as :focus-visible would.
    fs.addEventListener('keydown', (e) => { if (e.key === 'Tab') fs.classList.add('kbd') })
    fs.addEventListener('pointerdown', () => fs.classList.remove('kbd'))
    wireNotes(fs, o)
    wireName(fs, o)
    if (o.autofocus && o.page === 'new') fs.querySelector('[data-name], .newname input')?.focus()
  }

  window.IE = { mount, render, sourceIndex, visible }
})()

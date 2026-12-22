// The activity modal: Add another, Delete, a notes switch and arranging by dragging. The modal
// over the week, drawn from one description, in the ItemPage card's markup (its compact modal,
// `.cm`), with the week and the Work chart of the mockup 261217-compact-activity-modal.
//
// AM.mount(el, cfg) draws one window into `el` (a .device) at its real size, scaled down to the
// element's width. Every window is live: presses, the keyboard and drags work in it. cfg:
//   shape     'laptop' (1280 × 800) | 'phone' (390 × 844)
//   act       'added' (Kettlebell halos, just added by Enter) | 'back' (Back extensions, eight
//             weeks of marks and a Work chart) | 'new' (a new exercise, its name not typed yet)
//   q1        Delete's look: 'a' a pale red fill | 'b' an error-ink edge
//   q2        arranging: 'a' tiles at full size | 'b' tiles shrink to their heading lines
//   q3        the notes in the week: 'a' a Switch on the Notes heading | 'b' a quiet button
//   modal     the modal is open (else the week alone)
//   arrange   the modal is arranging its sections
//   cols      the sections in each column ({ left, right }); a phone reads left then right
//   hidden    the sections hidden
//   notes     whether each activity's notes line shows in the week ({ back: true, ... })
//   confirm   Delete's question is open
//   hover     'del': draw Delete under the pointer, with its tooltip
//   focus     'add': draw the keyboard's focus on Add another
//   drag      { key, col, at, dx, dy }: draw a tile mid-drag (lifted, its slot at `at` in `col`)
//
// After drawing, a laptop modal is measured: el.dataset.need is the height its content needs
// (head, body and foot), el.dataset.avail the most the window gives it (800 less 48px above and
// below), and a 'measured' event follows on el. Today is Friday 18 December 2026, Week 51.
// AM.motion(true) plays the slides even when the device asks for reduced motion.
// Nothing here is the app's code.
;(() => {
  const ic = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  // Lucide's shapes.
  const I = {
    edit: ic('<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>'),
    work: ic('<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>'),
    plus: ic('<path d="M5 12h14"/><path d="M12 5v14"/>'),
    x: ic('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    trash: ic('<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
    list: ic('<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>'),
    check: ic('<path d="M20 6 9 17l-5-5"/>'),
    grip: ic('<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>'),
  }
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const SIZE = { laptop: [1280, 800], phone: [390, 844] }
  const INSET = 48
  const TITLES = { plan: 'This week’s plan', notes: 'Notes', details: 'Details', history: 'Recent weeks' }
  const TIP = 'Takes it off this week and the weeks after.\nEarlier weeks keep it, with its marks and notes.'
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  let uid = 0

  /* ---- Motion: the slides follow the device's reduced-motion wish, unless the page's
     "Play the motion anyway" is on. ---- */
  let anyway = false
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const moving = () => anyway || !reduce.matches

  /* ---- The two activities. ---- */
  const ACT = {
    back: { key: 'back', kind: 'Exercise', name: 'Back extensions', amount: 'Seconds', sets: '3', reps: '120', times: '3',
      measure: 1, notes: 'Two seconds at the top', equipment: 'A chair', works: 'Lower back, glutes', link: '' },
    added: { key: 'added', kind: 'Exercise', name: 'Kettlebell halos', amount: 'Reps', sets: '1', reps: '1', times: '3',
      measure: 0, notes: '', equipment: '', works: '', link: '' },
    new: { key: 'new', kind: 'New exercise', name: '', amount: 'Reps', sets: '1', reps: '1', times: '3',
      measure: 0, notes: '', equipment: '', works: '', link: '' },
  }

  /* ---- The week behind the modal: Strength, Week 51, today Friday. ---- */
  const BOXSVG = `<svg class="pw-bxsvg" viewBox="-4.8 -4.8 45.6 45.6" aria-hidden="true"><path d="M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z"/></svg>`
  const tilt = (r, d) => ((r * 37 + d * 17 + 5) % 15) - 7
  function rows(o) {
    return [
      { key: 'squats', name: 'Squats', chips: ['3 × 15', '16 kg'], sets: 3, n: [3, 3, 0, 3, 0] },
      { key: 'back', name: 'Back extensions', chips: ['3 × 2 min'], sets: 3, n: [3, 2, 0, 3, 0], note: ACT.back.notes },
      { key: 'plank', name: 'Plank', chips: ['3 × 45 s'], sets: 3, n: [3, 2, 0, 3, 0], note: 'Elbows under the shoulders.' },
      { key: 'lunges', name: 'Walking lunges', chips: ['3 × 20 steps'], sets: 3, n: [0, 3, 0, 0, 3] },
      { key: 'added', name: o.name || ACT.added.name, chips: ['1 × 1'], sets: 1, n: [], fresh: o.act === 'added' && o.modal },
    ].filter((r) => !(o.removed || []).includes(r.key))
  }
  function box(row, ri, d) {
    const c = row.n[d] || 0
    const fill = c ? `<span class="pw-fill" style="--t:${tilt(ri, d)}deg"></span><b>${c}</b>` : ''
    return `<span class="pw-bx"${c ? ` data-m="${c >= row.sets ? 'g' : 'p'}"` : ''}>${fill}${BOXSVG}</span>`
  }
  function week(o) {
    const l = `<span class="pw-ib" role="button" tabindex="0" aria-label="Edit plan">${I.edit}</span><span class="pw-ib" role="button" tabindex="0" aria-label="Add exercise to Strength" data-act="add">${I.plus}</span>`
    const band = `<div class="pw-band"><div class="pw-ends l">${l}</div><h1>Week 51</h1><div class="pw-ends r"><span class="pw-ib" aria-label="Work for Strength">${I.work}</span></div></div>`
    const heads = `<div class="pw-corner"></div>` + DAY.map((d) => `<div class="pw-hd">${d}</div>`).join('')
    const body = rows(o).map((row, ri) => {
      const shown = row.note && (o.notes?.[row.key] ?? true)
      const opens = row.key === 'back' || row.key === 'added' ? ` role="button" tabindex="0" data-act="open" data-key="${row.key}"` : ''
      const name = `<span class="pw-nl"><span class="pw-nm"${opens}>${esc(row.name)}</span>${row.chips.map((c) => `<span class="pw-chip">${c}</span>`).join('')}</span>`
      const note = shown ? `<span class="pw-note">${esc(row.note)}</span>` : ''
      return `<div class="pw-row"${row.fresh ? ' data-fresh' : ''}><div class="pw-nmc">${name}${note}</div>${DAY.map((_, d) => `<div class="pw-c">${box(row, ri, d)}</div>`).join('')}</div>`
    }).join('')
    return `${band}<div class="pw-sec"><div class="pw-shead"><h2 class="pw-stitle">Strength</h2></div><div><div class="pw-lhead">${heads}</div>${body}</div></div>`
  }

  /* ---- Work (WorkChart card): Back extensions counts minutes. ---- */
  const WORK = [['26 Oct', 18], ['2 Nov', 18], ['9 Nov', 6], ['16 Nov', 18], ['23 Nov', 12], ['30 Nov', 18], ['7 Dec', 18], ['14 Dec', 12]]
  function work() {
    const max = 20
    const plan = 18
    const grid = [20, 10, 0].map((v) => `<div class="wc-gl" style="--y:${v / max}"><span>${v}</span></div>`).join('')
    const cols = WORK.map(([w, d], i) => {
      const now = i === WORK.length - 1
      return `<div class="wc-col"${now ? ' data-now' : ''}><div class="wc-bars"><span class="done" style="--h:${d / max}"></span><span class="plan" style="--h:${plan / max}"></span></div><span class="wc-wl">${now ? 'This week' : w}</span></div>`
    }).join('')
    const legend = `<div class="wc-legend"><span><i class="lp"></i>Planned</span><span><i class="ld"></i>Done</span></div>`
    return `<div class="wc"><div class="wc-top"><h3>Work</h3>${legend}</div><p class="lede">This week: <strong>12 min</strong> of 18 min planned.</p><div class="wc-chart"><span class="wc-unit">min</span><div class="wc-plot">${grid}<div class="wc-cols">${cols}</div></div></div></div>`
  }

  /* ---- Recent weeks (RecentWeeks card), as the ItemPage card draws them: Stamped ticks. ---- */
  const MBOX = 'M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z'
  const STAMP = 'M5.8 33.2C5.2 33 4.9 32.7 4.9 32.4C4.9 31.9 4.6 31.8 3.3 31.7C2 31.6 1.9 31.6 1.6 31.1C1.4 30.8 1.3 30.2 1.3 29.7C1.2 29.4 1.6 29.1 2.2 29C2.5 29 2.7 29 2.8 28.9C2.9 28.8 3.1 28.7 3.2 28.7C3.6 28.7 3.7 28.5 3.5 27.6C3.4 26.8 3.5 23.7 3.6 23.3C3.6 23.3 3.7 23 3.7 22.7C3.8 22.2 3.8 22 3.9 21.3C4 20.8 4.1 20.7 4.3 20.6C4.4 20.5 4.5 20.4 4.5 20.1C4.5 19.8 4.5 19.7 4.8 19.6C5.2 19.4 5.2 17.9 4.8 17.3C4.7 17.1 4.6 16.2 4.6 16C4.7 15.9 4.7 15.8 4.6 15.7C4.6 15.5 4.6 15.2 4.6 14C4.6 12.5 4.5 12.3 4.3 12.3C4 12.3 3.4 9.5 3.5 8.4C3.5 8.2 3.5 7.9 3.4 7.2C3.3 6.3 3.3 6 3.5 5.6C3.7 5 4.1 4.8 4.5 5C4.8 5.3 6 5.3 6.2 5C6.4 4.9 6.4 4.9 6.7 4.8C6.9 4.8 7 4.8 7.2 4.7C7.4 4.6 7.4 4.6 7.9 4.6C8.2 4.6 9 4.7 9.7 4.7C10.3 4.7 11 4.7 11.2 4.7C11.4 4.7 11.9 4.8 12.3 4.8C12.7 4.8 13.3 4.8 13.6 4.8C14 4.9 14.4 4.9 14.9 4.9C15.6 4.8 16.1 4.9 16.3 5.1C16.4 5.1 16.6 5.2 16.7 5.2C16.9 5.2 17 5.3 17.1 5.3C17.4 5.5 18.1 5.5 18.3 5.3C18.6 5.1 18.8 5.1 19.1 5.3C19.4 5.5 21.7 5.5 23.8 5.2C25.2 5.1 25.5 5.1 26.9 5.1C27.8 5.1 28.9 5.1 29.5 5.1C30.5 5.1 30.5 5.1 30.8 5.2C30.9 5.3 31.1 5.4 31.2 5.4C31.2 5.3 31.4 5.4 31.5 5.5C31.6 5.6 31.7 5.8 31.8 5.8C32.1 6 32.2 6.9 32.1 7.6C31.9 8.1 31.9 8.3 32 8.6C32.1 8.6 32.2 8.9 32.3 9.1C32.7 9.9 33.2 12.2 33.1 13.3C33.1 13.8 33 14.8 33 15.4C32.9 16.1 32.9 16.7 32.9 16.9C32.8 17 32.8 17.6 32.7 18.1C32.6 18.7 32.6 19.2 32.5 19.3C32.5 19.4 32.4 20.2 32.3 21C32.2 21.9 32.1 22.6 32.1 22.7C32.1 22.8 32 23.3 32 23.8C32 24.2 31.9 24.7 31.9 24.8C31.8 25 31.7 25.5 31.7 26.1C31.6 26.5 31.6 26.8 31.5 27C31.2 27.7 31.2 27.7 31 27.8C30.6 27.9 30.5 28.6 30.7 29.1C31.1 29.8 31 31.1 30.5 31.1C30.4 31.1 30.3 31.3 30.2 31.5C30.2 31.6 30 32.1 29.9 32.2C29.4 32.5 27.6 32.4 26.2 32.1C25.9 32 25.6 32 25.4 31.9C24.5 31.8 24.3 31.8 23.8 31.8C23.4 31.7 23 31.7 22.9 31.7C22.7 31.6 22.3 31.6 22 31.6C21.6 31.6 21.2 31.5 21.1 31.5C20.9 31.4 20.8 31.4 20.3 31.5C19.9 31.5 19.7 31.5 19.4 31.5C18.9 31.3 18.7 31.3 18.1 31.4C17.3 31.5 17.2 31.5 16.8 31.3C16.5 31.2 16.5 31.2 15.6 31.2C14.4 31.3 14.4 31.3 14.2 31.1C14 31 12.6 30.9 11.6 31.1C11.3 31.1 10.7 31.1 10.3 31.2C9.3 31.2 8.9 31.2 8.6 31.4C8.5 31.4 8.3 31.5 8.2 31.5C8 31.5 8 31.5 7.7 31.8C7.7 31.9 7.6 31.9 7.6 32C7.6 32 7.5 32.1 7.5 32.2C7.4 32.6 7.1 33 6.7 33.2C6.3 33.4 6.3 33.4 5.8 33.2Z'
  const TICKS = {
    great: 'M8.6 18.2C10.6 19.9 12.6 22.4 14.6 25.9C15 26.6 15.6 26.6 16 25.9C19.4 19.2 24.6 11.6 31.6 5.2',
    partial: 'M8.2 20.6C9.6 15.2 13.8 14.4 17.4 18C21 21.6 25.6 21.8 27.8 15.6',
  }
  const mark = (kind) => `<span class="mk"${kind ? ` data-mark="${kind}"` : ''}><svg viewBox="0 0 36 36" fill="none" stroke-linecap="round" stroke-linejoin="round">${kind ? `<path class="ink" d="${STAMP}" fill-rule="evenodd"/><path class="sym" d="${TICKS[kind]}" stroke-width="3.25"/>` : ''}<path class="bx" d="${MBOX}" stroke-width="1.75"/></svg></span>`
  const g = 'great', p = 'partial', _ = null
  const RECENT = [
    ['This week', [g, _, g, _, _, _, _]], ['7 Dec', [g, _, g, _, g, _, _]], ['30 Nov', [g, _, _, g, _, g, _]],
    ['23 Nov', [_, g, _, _, p, _, _]], ['16 Nov', [g, _, g, _, _, g, _]], ['9 Nov', [g, _, _, _, _, _, _]],
    ['2 Nov', [_, g, _, g, _, _, g]], ['26 Oct', [g, _, g, _, g, _, _]],
  ]
  function recent(a, hid) {
    if (a.key !== 'back') return `<p class="lede">Nothing marked yet. Each week’s marks show here.</p>`
    const li = RECENT.map(([w, ms], i) => {
      const n = ms.filter(Boolean).length
      const met = i > 0 && n >= 3
      return `<li class="wk"${i === 0 ? ' aria-current="date"' : ''}><span class="wk-when">${w}</span><span class="wk-marks" aria-hidden="true">${ms.map(mark).join('')}</span><span class="wk-count"${met ? ' data-met' : ''}>${n} of 3</span></li>`
    }).join('')
    return `<p class="lede">You met the goal in <strong>five of the last eight weeks</strong>.</p><ol class="weeks" aria-labelledby="${hid}">${li}</ol>`
  }

  /* ---- The sections, in the ItemPage card's compact markup. ---- */
  const seg = (items, on, label) => `<div class="seg" role="group" aria-label="${label}">${items.map((t, i) => `<button type="button" aria-pressed="${i === on}"${i === on ? '' : ' tabindex="-1"'} data-act="seg">${t}</button>`).join('')}</div>`
  const SW = (on, label, ctx, act, key) => `<button type="button" class="sw" role="switch" aria-checked="${on}" data-act="${act}"${key ? ` data-key="${key}"` : ''}>${label}${ctx ? `<span class="vh"> ${ctx}</span>` : ''} <span class="track" aria-hidden="true"><span class="thumb"></span></span></button>`
  function planBody(o, a, id) {
    const table = `<table class="cm-table"><thead><tr><th id="${id}-sets" scope="col">Sets</th><th id="${id}-amt" scope="col">${a.amount}</th><th id="${id}-times" scope="col">Times a week</th></tr></thead>
      <tbody><tr><td><input inputmode="numeric" value="${a.sets}" aria-labelledby="${id}-sets"></td><td><input inputmode="numeric" value="${a.reps}" aria-labelledby="${id}-amt"></td><td class="wide"><input inputmode="numeric" value="${a.times}" aria-labelledby="${id}-times"></td></tr></tbody></table>`
    const kv = (k, v) => `<div class="kv"><span class="label">${k}</span>${v}</div>`
    const from = a.key === 'new' ? '' : `<p class="fromline">Changes count from today, <strong>Fri 18 Dec</strong>. <button type="button" class="change">Change day</button></p>`
    // A new activity's Work is hidden while it has no weeks (the same in every option).
    const chart = a.key === 'back' ? work() : ''
    return table + kv('Measure', seg(['Reps', 'Time', 'Steps', 'Run'], a.measure, 'Measure')) + kv('Sides', seg(['Per set', 'Each side'], 0, 'Sides')) +
      kv('Weight', seg(['Bodyweight', 'In kg'], 0, 'Weight')) + from + chart
  }
  function notesBody(o, a, hid) {
    const text = a.notes
    const ed = `<div class="note-body editable" contenteditable="true" role="textbox" tabindex="0" aria-multiline="true" aria-labelledby="${hid}" data-placeholder="Add notes"${text ? '' : ' data-empty'}>${text ? `<p>${esc(text)}</p>` : ''}</div>`
    if (o.q3 !== 'b' || a.key === 'new' || o.arrange) return ed
    const shown = o.notes?.[a.key] ?? true
    return ed + `<button type="button" class="btn quiet am-notes-btn" data-act="notes-btn" aria-pressed="${!shown}">${shown ? 'Hide from the week' : 'Show in the week'}</button>`
  }
  function detailsBody(a, id) {
    return [['Equipment', a.equipment, 'Add equipment'], ['Muscle groups', a.works, 'Add muscle groups'], ['Link', a.link, 'Add a link']]
      .map(([k, v, ph], i) => `<div class="kv"><label class="label" for="${id}-d${i}">${k}</label><input id="${id}-d${i}" placeholder="${ph}" value="${esc(v)}"></div>`).join('')
  }
  function section(o, a, key, id) {
    const hid = `${id}-h-${key}`
    const hidden = (o.hidden || []).includes(key)
    let body
    if (key === 'plan') body = planBody(o, a, id)
    else if (key === 'notes') body = notesBody(o, a, hid)
    else if (key === 'details') body = detailsBody(a, id)
    else body = recent(a, hid)
    let line
    if (o.arrange) {
      // Q2: the grip leads the heading line, Show ends it.
      line = `<button type="button" class="am-grip" aria-label="Move ${TITLES[key]}" aria-pressed="false" aria-describedby="${id}-howto" data-key="${key}">${I.grip}</button><h2 id="${hid}">${TITLES[key]}</h2>${SW(!hidden, 'Show', TITLES[key], 'show', key)}`
    } else if (key === 'notes' && o.q3 === 'a' && a.key !== 'new') {
      // Q3 A: the notes line's switch on the heading line, for this activity.
      const shown = o.notes?.[a.key] ?? true
      line = `<h2 id="${hid}">Notes</h2>${SW(shown, 'Show in the week', '', 'notes-sw')}`
    } else line = `<h2 id="${hid}">${TITLES[key]}</h2>`
    return `<section class="cm-sec" data-key="${key}" aria-labelledby="${hid}"${hidden && o.arrange ? ' data-hidden' : ''}><div class="am-hl">${line}</div><div class="cm-in"${o.arrange ? ' inert' : ''}>${body}</div></section>`
  }

  const DEFAULT_COLS = { left: ['plan'], right: ['notes', 'details', 'history'] }
  /** The sections each column shows. Outside arranging, a hidden one goes; a new activity keeps
   * its plan, and Recent weeks is hidden while it is empty (the same in every option). */
  function columns(o, a) {
    const c = o.cols || DEFAULT_COLS
    if (o.arrange) return o.shape === 'phone' ? [['one', [...c.left, ...c.right]]] : [['left', c.left], ['right', c.right]]
    const show = (keys) => keys.filter((k) => (!(o.hidden || []).includes(k) || (a.key === 'new' && k === 'plan')) && !(k === 'history' && a.key !== 'back'))
    if (o.shape === 'phone') return [['one', show([...c.left, ...c.right])]]
    return [['left', show(c.left)], ['right', show(c.right)]].filter(([, keys]) => keys.length)
  }

  function modal(o) {
    const a = o.act === 'added' ? { ...ACT.added, name: o.name || ACT.added.name } : ACT[o.act]
    const id = `am${++uid}`
    const phone = o.shape === 'phone'
    const isNew = a.key === 'new'
    const name = `<span class="namefield" contenteditable="plaintext-only" role="textbox" tabindex="0" aria-label="Name" spellcheck="false" data-name${isNew ? ' data-empty' : ''}>${esc(a.name)}</span>`
    const title = `<p class="cm-kind" id="${id}-kind">${a.kind}</p><h1 class="title-1" tabindex="-1">${name}</h1>`
    const group = `<div class="cm-group"${isNew ? ' data-disabled' : ''}><label class="label" for="${id}-grp">Group</label><input id="${id}-grp" type="text" placeholder="Add to a group"${isNew ? ' disabled' : ''}></div>`
    const arrange = o.arrange
      ? `<button type="button" class="btn quiet" data-arranging="true" data-act="arrange">${I.check}Done</button>`
      : `<button type="button" class="btn quiet" data-act="arrange">${I.list}Arrange sections</button>`
    const close = `<button type="button" class="ib close" aria-label="Close" data-act="close">${I.x}</button>`
    const head = `<div class="cm-head">${phone ? '' : `<div class="cm-id"><div>${title}</div>${group}</div>`}<div class="cm-acts">${arrange}${close}</div></div>`
    // The week line: an activity just added says so; arranging has its own line.
    const lede = o.arrange
      ? `<p class="lede">Drag a section by its grip to move it. Every exercise page follows this layout.</p>`
      : a.key === 'added' ? `<p class="lede">Added to this week’s plan. An edit carries on into the weeks after it.</p>` : ''
    const cols = columns(o, a)
    const colHtml = cols.map(([n, keys]) => `<div class="cm-col" data-column="${n}">${keys.map((k) => section(o, a, k, id)).join('')}<p class="am-empty">No sections in this column.</p></div>`).join('')
    const one = cols.length < 2 ? ' data-one' : ''
    const howto = `<p class="vh" id="${id}-howto">Space picks the section up. The arrow keys move it. Space puts it down; Escape puts it back.</p>`
    const body = `<div class="cm-body">${phone ? `<div class="cm-phone-id">${title}${group}</div>` : ''}${lede}<div class="cm-cols"${one}>${colHtml}</div>${howto}</div>`
    // Q1: the foot. Add another only on an activity just added; Delete once it exists.
    let foot = ''
    if (!isNew && !o.arrange) {
      const add = a.key === 'added' ? `<button type="button" class="btn am-add${o.focus === 'add' ? ' is-focus' : ''}" data-act="another">${I.plus}Add another</button>` : ''
      const tipOn = o.hover === 'del'
      const del = `<span class="am-tipwrap"><button type="button" class="btn am-del${tipOn ? ' is-hover' : ''}" data-act="delete"${tipOn ? ` aria-describedby="${id}-tip"` : ''}>${I.trash}Delete</button><span class="am-tip" role="tooltip" id="${id}-tip"${tipOn ? '' : ' hidden'}>${TIP}</span></span>`
      foot = `<div class="am-foot">${add}${del}</div>`
    }
    const attrs = `data-q1="${o.q1}" data-q2="${o.q2}" data-q3="${o.q3}" data-section-look="tiles"${o.arrange ? ' data-arranging' : ''}`
    let html = `<div class="dlg cm" role="dialog" aria-modal="true" aria-labelledby="${id}-kind" ${attrs}>${head}${body}${foot}</div>`
    if (o.confirm) {
      html += `<div class="am-cscrim"></div><div class="am-confirm" role="alertdialog" aria-modal="true" aria-labelledby="${id}-ct" aria-describedby="${id}-cb"><h2 id="${id}-ct">Delete ${esc(a.name)}?</h2><p id="${id}-cb">It comes off this week and the weeks after. Earlier weeks keep it, with its marks and notes.</p><div class="am-cacts"><button type="button" class="btn" data-act="c-cancel">Cancel</button><button type="button" class="btn primary" data-act="c-delete">Delete</button></div></div>`
    }
    return phone ? html : `<div class="scrim" data-act="close"></div>${html}`
  }

  function draw(o) {
    if (o.shape === 'phone') {
      if (o.modal) return modal(o)
      return `<div class="pw-stand"><p>The week, folded, is left out here.</p><button type="button" data-act="open" data-key="back">Open Back extensions</button><button type="button" data-act="add">Open a new exercise</button></div>`
    }
    return week(o) + (o.modal ? modal(o) : '')
  }

  const DEFAULTS = {
    shape: 'laptop', act: 'back', q1: 'a', q2: 'a', q3: 'a', modal: true, arrange: false, cols: null, hidden: [],
    notes: null, confirm: false, hover: null, focus: null, drag: null, name: '', removed: [],
  }

  function measure(el, fs, o) {
    const dlg = fs.querySelector('.dlg')
    if (!dlg) return
    const body = dlg.querySelector('.cm-body')
    const need = Math.round(dlg.offsetHeight - body.clientHeight + body.scrollHeight)
    const avail = o.shape === 'phone' ? 844 : 800 - 2 * INSET
    // Said once per change, so a second look (fonts arriving late) moves nothing on the page.
    if (el.dataset.need === String(need) && el.dataset.avail === String(avail)) return
    el.dataset.need = String(need)
    el.dataset.avail = String(avail)
    el.dispatchEvent(new CustomEvent('measured', { detail: { need, avail } }))
  }

  function mount(el, cfg, focus) {
    const o = { ...DEFAULTS, ...cfg }
    el.__cfg = o
    delete el.dataset.need
    const [w, h] = SIZE[o.shape]
    let fs = el.querySelector(':scope > .fs')
    if (!fs) {
      fs = document.createElement('div')
      fs.className = 'fs'
      el.replaceChildren(fs)
      wire(el, fs)
    }
    fs.dataset.shape = o.shape
    fs.style.width = `${w}px`
    fs.style.height = `${h}px`
    fs.innerHTML = draw(o) + `<div class="vh" aria-live="polite" data-live></div>`
    const fit = () => {
      const s = Math.min(1, el.clientWidth / w)
      fs.style.transform = `scale(${s})`
      el.style.height = `${h * s}px`
    }
    fit()
    if (!el.__ro) {
      el.__ro = new ResizeObserver(() => el.__fit?.())
      el.__ro.observe(el)
    }
    el.__fit = fit
    if (focus) fs.querySelector(focus)?.focus({ preventScroll: true })
    const after = () => {
      if (!fs.isConnected) return
      measure(el, fs, o)
      if (o.drag && !fs.querySelector('.am-lifted')) demoDrag(el, fs, o.drag)
    }
    if (document.fonts?.ready) document.fonts.ready.then(after)
    else after()
    setTimeout(after, 600)
  }
  const again = (el, patch, focus) => mount(el, { ...el.__cfg, ...patch }, focus)
  const scaleOf = (el, fs) => fs.getBoundingClientRect().width / SIZE[el.__cfg.shape][0]
  const say = (fs, text) => { const live = fs.querySelector('[data-live]'); if (live) { live.textContent = ''; setTimeout(() => { live.textContent = text }, 30) } }

  /* ---- Arranging: the order in the columns, read back from the page after a move. ---- */
  function readCols(fs) {
    const out = { left: [], right: [] }
    for (const col of fs.querySelectorAll('.cm-col')) {
      const keys = [...col.children].filter((c) => c.matches('.cm-sec')).map((c) => c.dataset.key)
      if (col.dataset.column === 'one') { out.left = keys; out.right = [] } else out[col.dataset.column] = keys
    }
    return out
  }
  function place(fs, tile) {
    const anchor = tile.__slot || tile
    const col = anchor.closest('.cm-col')
    const list = [...col.children].filter((c) => c.matches('.cm-sec:not(.am-lifted), .am-slot'))
    const at = list.indexOf(anchor) + 1
    const n = list.length
    const where = col.dataset.column === 'one' ? '' : ` in the ${col.dataset.column} column`
    return `${at} of ${n}${where}`
  }
  /** Move things in the page, the other tiles sliding to their new places (FLIP). */
  function slide(el, fs, change, ms) {
    const tiles = [...fs.querySelectorAll('.cm-cols .cm-sec:not(.am-lifted)')]
    if (!moving()) { change(); return }
    const before = new Map(tiles.map((t) => [t, t.getBoundingClientRect()]))
    for (const t of tiles) { t.style.transition = 'none'; t.style.transform = '' }
    change()
    const s = scaleOf(el, fs)
    const moved = []
    for (const t of tiles) {
      const a = before.get(t)
      const b = t.getBoundingClientRect()
      const dx = (a.left - b.left) / s
      const dy = (a.top - b.top) / s
      if (Math.abs(dx) + Math.abs(dy) < 0.5) continue
      t.style.transform = `translate(${dx}px, ${dy}px)`
      moved.push(t)
    }
    void fs.offsetWidth
    for (const t of moved) {
      t.style.transition = `transform ${ms}ms cubic-bezier(0.2, 0.7, 0.2, 1)`
      t.style.transform = ''
    }
  }
  const nextTile = (node, skip) => { let n = node.nextElementSibling; while (n && (n === skip || !n.matches('.cm-sec, .am-slot'))) n = n.nextElementSibling; return n }

  /* ---- A drag by the pointer (mouse, pen or touch): the tile lifts after 4px and follows the
     grip; the others slide to make room in either column. Let go and it settles; Escape or a
     cancelled touch puts it back. ---- */
  function lift(el, fs, tile, grabX, grabY) {
    const cols = fs.querySelector('.cm-cols')
    const slot = document.createElement('div')
    slot.className = 'am-slot'
    slot.style.height = `${tile.offsetHeight}px`
    const d = {
      tile, slot, cols, grabX, grabY,
      origin: { col: tile.closest('.cm-col'), next: nextTile(tile) },
      left: tile.offsetLeft, top: tile.offsetTop,
    }
    tile.style.width = `${tile.offsetWidth}px`
    tile.before(slot)
    tile.__slot = slot
    tile.classList.add('am-lifted')
    tile.style.left = `${d.left}px`
    tile.style.top = `${d.top}px`
    tile.querySelector('.am-grip').setAttribute('aria-pressed', 'true')
    return d
  }
  function follow(el, fs, d, clientX, clientY) {
    const s = scaleOf(el, fs)
    const r = d.cols.getBoundingClientRect()
    const px = (clientX - r.left) / s
    const py = (clientY - r.top) / s
    d.tile.style.left = `${px - d.grabX}px`
    d.tile.style.top = `${py - d.grabY}px`
    // The column under the pointer, then the place in it: before the first tile whose middle is
    // below the pointer.
    const colEls = [...d.cols.querySelectorAll(':scope > .cm-col')]
    let col = colEls[0]
    for (const c of colEls) if (px >= c.offsetLeft - 8) col = c
    const others = [...col.children].filter((c) => c.matches('.cm-sec') && c !== d.tile)
    const at = others.filter((c) => c.offsetTop + c.offsetHeight / 2 < py).length
    const ref = others[at] || col.querySelector(':scope > .am-empty')
    if (d.slot.parentElement === col && nextTile(d.slot, d.tile) === (others[at] || null)) return
    slide(el, fs, () => col.insertBefore(d.slot, ref), Number.parseInt(getComputedStyle(fs).getPropertyValue('--candidate-slide-drag')) || 160)
  }
  function settle(el, fs, d, back) {
    const finish = () => {
      d.tile.classList.remove('am-lifted')
      d.tile.style.cssText = ''
      d.slot.replaceWith(d.tile)
      delete d.tile.__slot
      d.tile.querySelector('.am-grip').setAttribute('aria-pressed', 'false')
      el.__cfg.cols = readCols(fs)
      if (!el.__cfg.cols.right.length && el.__cfg.shape === 'phone') el.__cfg.cols.right = []
    }
    if (back) slide(el, fs, () => d.origin.col.insertBefore(d.slot, d.origin.next || d.origin.col.querySelector(':scope > .am-empty')), 160)
    if (!moving()) return finish()
    d.tile.style.transition = 'left 160ms cubic-bezier(0.2, 0.7, 0.2, 1), top 160ms cubic-bezier(0.2, 0.7, 0.2, 1)'
    d.tile.style.left = `${d.slot.offsetLeft}px`
    d.tile.style.top = `${d.slot.offsetTop}px`
    setTimeout(finish, 170)
  }
  /** The page's still of a drag: a tile lifted, its slot at a place, the tile a little off it. */
  function demoDrag(el, fs, spec) {
    const tile = fs.querySelector(`.cm-sec[data-key="${spec.key}"]`)
    if (!tile) return
    const d = lift(el, fs, tile, 20, 18)
    const col = fs.querySelector(`.cm-col[data-column="${spec.col}"]`)
    const others = [...col.children].filter((c) => c.matches('.cm-sec') && c !== tile)
    col.insertBefore(d.slot, others[spec.at] || col.querySelector(':scope > .am-empty'))
    tile.style.left = `${d.slot.offsetLeft + (spec.dx || 0)}px`
    tile.style.top = `${d.slot.offsetTop + (spec.dy || 0)}px`
  }

  /* ---- Every window's presses, keys and drags. ---- */
  function wire(el, fs) {
    let drag = null
    let press = null
    let carry = null
    let tipTimer = 0

    fs.addEventListener('pointerdown', (ev) => {
      const grip = ev.target.closest('.am-grip')
      if (!grip || ev.button > 0 || carry) return
      ev.preventDefault()
      grip.setPointerCapture(ev.pointerId)
      press = { grip, x0: ev.clientX, y0: ev.clientY, id: ev.pointerId }
    })
    fs.addEventListener('pointermove', (ev) => {
      if (!press || ev.pointerId !== press.id) return
      if (!drag) {
        if (Math.hypot(ev.clientX - press.x0, ev.clientY - press.y0) < 4) return
        const tile = press.grip.closest('.cm-sec')
        const s = scaleOf(el, fs)
        const r = tile.getBoundingClientRect()
        drag = lift(el, fs, tile, (press.x0 - r.left) / s, (press.y0 - r.top) / s)
        say(fs, `${TITLES[tile.dataset.key]} picked up, ${place(fs, tile)}.`)
      }
      drag.last = ev
      follow(el, fs, drag, ev.clientX, ev.clientY)
      scrollNear(ev)
    })
    // Near the body's top or foot, the body scrolls under the tile.
    let scrollRaf = 0
    function scrollNear(ev) {
      cancelAnimationFrame(scrollRaf)
      const body = fs.querySelector('.cm-body')
      if (!drag || !body) return
      const r = body.getBoundingClientRect()
      const edge = 40 * scaleOf(el, fs)
      const v = ev.clientY < r.top + edge ? -8 : ev.clientY > r.bottom - edge ? 8 : 0
      if (!v) return
      const step = () => {
        if (!drag) return
        body.scrollTop += v
        follow(el, fs, drag, drag.last.clientX, drag.last.clientY)
        scrollRaf = requestAnimationFrame(step)
      }
      scrollRaf = requestAnimationFrame(step)
    }
    const endPress = (ev, back) => {
      if (!press || (ev && ev.pointerId !== press.id)) return
      cancelAnimationFrame(scrollRaf)
      press = null
      if (!drag) return
      const d = drag
      drag = null
      settle(el, fs, d, back)
      say(fs, `${TITLES[d.tile.dataset.key]} ${back ? 'put back' : 'put down'}.`)
    }
    // Escape while the pointer drags puts the tile back, wherever focus is.
    addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && drag && fs.isConnected) { ev.preventDefault(); ev.stopPropagation(); endPress({ pointerId: press?.id }, true) }
    }, true)
    fs.addEventListener('pointerup', (ev) => endPress(ev, false))
    fs.addEventListener('pointercancel', (ev) => endPress(ev, true))

    // The keyboard: Space picks a section up, the arrows move it, Space puts it down, Escape
    // puts it back.
    function keyMove(dir) {
      const tile = carry.tile
      const col = tile.closest('.cm-col')
      const colEls = [...fs.querySelectorAll('.cm-cols > .cm-col')]
      const list = [...col.children].filter((c) => c.matches('.cm-sec'))
      const i = list.indexOf(tile)
      let target = col
      let ref
      if (dir === 'up' || dir === 'down') {
        const j = i + (dir === 'up' ? -1 : 1)
        if (j < 0 || j >= list.length) return
        ref = dir === 'up' ? list[j] : list[j].nextElementSibling
      } else {
        const k = colEls.indexOf(col) + (dir === 'left' ? -1 : 1)
        if (k < 0 || k >= colEls.length) return
        target = colEls[k]
        const there = [...target.children].filter((c) => c.matches('.cm-sec'))
        ref = there[Math.min(i, there.length)] || target.querySelector(':scope > .am-empty')
      }
      carry.moving = true
      slide(el, fs, () => target.insertBefore(tile, ref), 240)
      tile.querySelector('.am-grip').focus({ preventScroll: true })
      carry.moving = false
      say(fs, `${TITLES[tile.dataset.key]}, ${place(fs, tile)}.`)
    }
    function drop(back) {
      const c = carry
      carry = null
      if (back) slide(el, fs, () => c.origin.col.insertBefore(c.tile, c.origin.next || c.origin.col.querySelector(':scope > .am-empty')), 240)
      c.tile.classList.remove('am-carried')
      const grip = c.tile.querySelector('.am-grip')
      grip.setAttribute('aria-pressed', 'false')
      grip.focus({ preventScroll: true })
      el.__cfg.cols = readCols(fs)
      say(fs, `${TITLES[c.tile.dataset.key]} ${back ? 'put back' : 'put down'}.`)
    }
    fs.addEventListener('keydown', (ev) => {
      const grip = ev.target.closest?.('.am-grip')
      if (grip) {
        if (ev.key === ' ' || ev.key === 'Enter') {
          ev.preventDefault()
          if (carry) return drop(false)
          const tile = grip.closest('.cm-sec')
          carry = { tile, origin: { col: tile.closest('.cm-col'), next: nextTile(tile) } }
          tile.classList.add('am-carried')
          grip.setAttribute('aria-pressed', 'true')
          const across = el.__cfg.shape === 'phone' ? 'Up and Down move it' : 'The arrow keys move it, Left and Right to the other column'
          return say(fs, `${TITLES[tile.dataset.key]} picked up, ${place(fs, tile)}. ${across}.`)
        }
        const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[ev.key]
        if (carry && dir) { ev.preventDefault(); return keyMove(dir) }
        if (carry && ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); return drop(true) }
      }
      if (ev.key === 'Escape') {
        if (drag) { ev.stopPropagation(); return endPress({ pointerId: press?.id }, true) }
        const tip = fs.querySelector('.am-tip:not([hidden])')
        if (tip) { hideTip(); return }
        const o = el.__cfg
        if (o.confirm) return again(el, { confirm: false }, '.am-del')
        if (ev.target.closest?.('.namefield')) return
        if (o.arrange) return again(el, { arrange: false }, '[data-act="arrange"]')
        if (o.modal && o.live) return again(el, { modal: false, arrange: false })
      }
      // TitleField: Enter adds a new activity once it has a name, and focus goes to Add another.
      const nf = ev.target.closest?.('.namefield')
      if (nf && ev.key === 'Enter') {
        ev.preventDefault()
        const text = nf.textContent.trim()
        if (el.__cfg.act === 'new' && text) return again(el, { act: 'added', name: text }, '.am-add')
        nf.blur()
      }
      if (ev.key === 'Enter' && ev.target.matches('[role="button"]')) ev.target.click()
    })
    fs.addEventListener('focusout', (ev) => {
      if (carry && !carry.moving && ev.target === carry.tile.querySelector('.am-grip')) drop(false)
    })
    fs.addEventListener('input', (ev) => {
      const t = ev.target
      if (t.matches('.namefield')) t.toggleAttribute('data-empty', !t.textContent)
      if (t.matches('.note-body.editable')) t.toggleAttribute('data-empty', !t.textContent.trim())
    })

    // Delete's tooltip: after 400ms of hover, at once on keyboard focus; gone on leaving, a press
    // or Escape.
    function showTip(btn) {
      const tip = btn.parentElement.querySelector('.am-tip')
      tip.hidden = false
      btn.setAttribute('aria-describedby', tip.id)
    }
    function hideTip() {
      clearTimeout(tipTimer)
      for (const tip of fs.querySelectorAll('.am-tip')) {
        if (el.__cfg.hover === 'del') continue
        tip.hidden = true
        tip.parentElement.querySelector('.am-del')?.removeAttribute('aria-describedby')
      }
    }
    fs.addEventListener('pointerover', (ev) => {
      const btn = ev.target.closest('.am-del')
      if (!btn || btn.contains(ev.relatedTarget)) return
      clearTimeout(tipTimer)
      tipTimer = setTimeout(() => showTip(btn), 400)
    })
    fs.addEventListener('pointerout', (ev) => {
      const btn = ev.target.closest('.am-del')
      if (btn && !btn.contains(ev.relatedTarget) && document.activeElement !== btn) hideTip()
    })
    fs.addEventListener('focusin', (ev) => { if (ev.target.matches('.am-del:focus-visible')) showTip(ev.target) })
    fs.addEventListener('focusout', (ev) => { if (ev.target.matches?.('.am-del')) hideTip() })

    fs.addEventListener('click', (ev) => {
      const t = ev.target.closest('[data-act]')
      if (!t || ev.target.closest('.am-grip')) return
      const o = el.__cfg
      const act = t.dataset.act
      if (act === 'arrange') again(el, { arrange: !o.arrange, hover: null, focus: null, drag: null }, '[data-act="arrange"]')
      else if (act === 'close') again(el, { modal: false, arrange: false, confirm: false, hover: null, focus: null })
      else if (act === 'add') again(el, { modal: true, act: 'new', arrange: false, hover: null, focus: null }, '.namefield')
      else if (act === 'open') again(el, { modal: true, act: t.dataset.key === 'back' ? 'back' : 'added', arrange: false, hover: null, focus: null })
      else if (act === 'another') again(el, { act: 'new', hover: null, focus: null }, '.namefield')
      else if (act === 'delete') { hideTip(); again(el, { confirm: true, hover: null, focus: null }, '[data-act="c-cancel"]') }
      else if (act === 'c-cancel') again(el, { confirm: false }, '.am-del')
      else if (act === 'c-delete') again(el, { confirm: false, modal: false, removed: [...(o.removed || []), o.act] })
      else if (act === 'show') {
        const key = t.dataset.key
        const hidden = new Set(o.hidden || [])
        if (hidden.has(key)) hidden.delete(key)
        else hidden.add(key)
        o.hidden = [...hidden]
        t.setAttribute('aria-checked', String(!hidden.has(key)))
        t.closest('.cm-sec').toggleAttribute('data-hidden', hidden.has(key))
      } else if (act === 'notes-sw' || act === 'notes-btn') {
        const key = o.act
        const notes = { ...o.notes }
        notes[key] = !(notes[key] ?? true)
        again(el, { notes }, `[data-act="${act}"]`)
      } else if (act === 'seg') {
        for (const b of t.parentElement.children) { b.setAttribute('aria-pressed', String(b === t)); b.tabIndex = b === t ? 0 : -1 }
      }
    })
  }

  window.AM = { mount, motion: (on) => { anyway = !!on }, DEFAULT_COLS }
  addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg))
  })
})()

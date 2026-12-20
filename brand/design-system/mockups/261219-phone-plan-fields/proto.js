// The activity modal on a portrait phone, with the plan's numbers drawn four ways. The modal as
// the ItemPage card draws it folded (its compact markup, `.cm`, in the tiles look), from the
// mockup 261218-activity-modal, with the plan's fields as PlanFields.vue lays them out.
//
// PF.mount(el, cfg) draws one phone into `el` (a .device) at its real size, scaled down to the
// element's width (or, with fill, at the size given). Every phone is live: the boxes take typing,
// the choices press, and C's line opens its sheet. cfg:
//   opt     'now' (today: the table) | 'a' (stacked rows) | 'b' (field cards) | 'c' (a line and a sheet)
//   kind    'strength' (Kettlebell halos, just added) | 'cardio' (Cycling) | 'food' (Vegetables)
//   w, h    the window, 390 × 844 by default (320 × 693 is an iPhone with Display Zoom)
//   sheet   C: the plan's sheet is open
//   fill    draw at w × h without scaling (try.html)
//   ctl     Q2: every control's height, 44 (today), 40, 36 or 32; the touch area stays 44
//   touch   Q2: show each control's touch area, faintly
//   scroll  the body opens scrolled this far, to show the plan's lower lines
// Today is Saturday 19 December 2026, Week 51. Nothing here is the app's code.
;(() => {
  const ic = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  // Lucide's shapes.
  const I = {
    plus: ic('<path d="M5 12h14"/><path d="M12 5v14"/>'),
    x: ic('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    trash: ic('<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
    list: ic('<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>'),
    check: ic('<path d="M20 6 9 17l-5-5"/>'),
    chev: ic('<path d="m9 18 6-6-6-6"/>'),
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  let uid = 0
  const MBOX = 'M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z'
  const STAMP = 'M5.8 33.2C5.2 33 4.9 32.7 4.9 32.4C4.9 31.9 4.6 31.8 3.3 31.7C2 31.6 1.9 31.6 1.6 31.1C1.4 30.8 1.3 30.2 1.3 29.7C1.2 29.4 1.6 29.1 2.2 29C2.5 29 2.7 29 2.8 28.9C2.9 28.8 3.1 28.7 3.2 28.7C3.6 28.7 3.7 28.5 3.5 27.6C3.4 26.8 3.5 23.7 3.6 23.3C3.6 23.3 3.7 23 3.7 22.7C3.8 22.2 3.8 22 3.9 21.3C4 20.8 4.1 20.7 4.3 20.6C4.4 20.5 4.5 20.4 4.5 20.1C4.5 19.8 4.5 19.7 4.8 19.6C5.2 19.4 5.2 17.9 4.8 17.3C4.7 17.1 4.6 16.2 4.6 16C4.7 15.9 4.7 15.8 4.6 15.7C4.6 15.5 4.6 15.2 4.6 14C4.6 12.5 4.5 12.3 4.3 12.3C4 12.3 3.4 9.5 3.5 8.4C3.5 8.2 3.5 7.9 3.4 7.2C3.3 6.3 3.3 6 3.5 5.6C3.7 5 4.1 4.8 4.5 5C4.8 5.3 6 5.3 6.2 5C6.4 4.9 6.4 4.9 6.7 4.8C6.9 4.8 7 4.8 7.2 4.7C7.4 4.6 7.4 4.6 7.9 4.6C8.2 4.6 9 4.7 9.7 4.7C10.3 4.7 11 4.7 11.2 4.7C11.4 4.7 11.9 4.8 12.3 4.8C12.7 4.8 13.3 4.8 13.6 4.8C14 4.9 14.4 4.9 14.9 4.9C15.6 4.8 16.1 4.9 16.3 5.1C16.4 5.1 16.6 5.2 16.7 5.2C16.9 5.2 17 5.3 17.1 5.3C17.4 5.5 18.1 5.5 18.3 5.3C18.6 5.1 18.8 5.1 19.1 5.3C19.4 5.5 21.7 5.5 23.8 5.2C25.2 5.1 25.5 5.1 26.9 5.1C27.8 5.1 28.9 5.1 29.5 5.1C30.5 5.1 30.5 5.1 30.8 5.2C30.9 5.3 31.1 5.4 31.2 5.4C31.2 5.3 31.4 5.4 31.5 5.5C31.6 5.6 31.7 5.8 31.8 5.8C32.1 6 32.2 6.9 32.1 7.6C31.9 8.1 31.9 8.3 32 8.6C32.1 8.6 32.2 8.9 32.3 9.1C32.7 9.9 33.2 12.2 33.1 13.3C33.1 13.8 33 14.8 33 15.4C32.9 16.1 32.9 16.7 32.9 16.9C32.8 17 32.8 17.6 32.7 18.1C32.6 18.7 32.6 19.2 32.5 19.3C32.5 19.4 32.4 20.2 32.3 21C32.2 21.9 32.1 22.6 32.1 22.7C32.1 22.8 32 23.3 32 23.8C32 24.2 31.9 24.7 31.9 24.8C31.8 25 31.7 25.5 31.7 26.1C31.6 26.5 31.6 26.8 31.5 27C31.2 27.7 31.2 27.7 31 27.8C30.6 27.9 30.5 28.6 30.7 29.1C31.1 29.8 31 31.1 30.5 31.1C30.4 31.1 30.3 31.3 30.2 31.5C30.2 31.6 30 32.1 29.9 32.2C29.4 32.5 27.6 32.4 26.2 32.1C25.9 32 25.6 32 25.4 31.9C24.5 31.8 24.3 31.8 23.8 31.8C23.4 31.7 23 31.7 22.9 31.7C22.7 31.6 22.3 31.6 22 31.6C21.6 31.6 21.2 31.5 21.1 31.5C20.9 31.4 20.8 31.4 20.3 31.5C19.9 31.5 19.7 31.5 19.4 31.5C18.9 31.3 18.7 31.3 18.1 31.4C17.3 31.5 17.2 31.5 16.8 31.3C16.5 31.2 16.5 31.2 15.6 31.2C14.4 31.3 14.4 31.3 14.2 31.1C14 31 12.6 30.9 11.6 31.1C11.3 31.1 10.7 31.1 10.3 31.2C9.3 31.2 8.9 31.2 8.6 31.4C8.5 31.4 8.3 31.5 8.2 31.5C8 31.5 8 31.5 7.7 31.8C7.7 31.9 7.6 31.9 7.6 32C7.6 32 7.5 32.1 7.5 32.2C7.4 32.6 7.1 33 6.7 33.2C6.3 33.4 6.3 33.4 5.8 33.2Z'
  const TICKS = {
    great: 'M8.6 18.2C10.6 19.9 12.6 22.4 14.6 25.9C15 26.6 15.6 26.6 16 25.9C19.4 19.2 24.6 11.6 31.6 5.2',
    partial: 'M8.2 20.6C9.6 15.2 13.8 14.4 17.4 18C21 21.6 25.6 21.8 27.8 15.6',
  }
  const mark = (kind) => `<span class="mk"${kind ? ` data-mark="${kind}"` : ''}><svg viewBox="0 0 36 36" fill="none" stroke-linecap="round" stroke-linejoin="round">${kind ? `<path class="ink" d="${STAMP}" fill-rule="evenodd"/><path class="sym" d="${TICKS[kind]}" stroke-width="3.25"/>` : ''}<path class="bx" d="${MBOX}" stroke-width="1.75"/></svg></span>`
  const g = 'great', _ = null

  /* ---- The three activities, one of each kind. ---- */
  const KINDS = {
    strength: {
      kind: 'Exercise', name: 'Kettlebell halos', plan: 'exercise', group: true, added: true,
      v: { sets: '3', reps: '10', times: '3', kg: '12' }, measure: 0, perSide: true, inKg: true,
      details: [['Equipment', 'Add equipment'], ['Muscle groups', 'Add muscle groups'], ['Link', 'Add a link']],
    },
    cardio: {
      kind: 'Cardio', name: 'Cycling', plan: 'cardio',
      v: { minutes: '30', distance: '', times: '2' },
      details: [['Route', 'Add a route'], ['Link', 'Add a link']],
      work: { unit: 'min', max: 150, grid: [150, 100, 50, 0], plan: 60, lede: 'This week: <strong>60 min</strong> of 60 min planned.',
        weeks: [['26 Oct', 60], ['2 Nov', 90], ['9 Nov', 0, 0], ['16 Nov', 150], ['23 Nov', 150], ['30 Nov', 120], ['7 Dec', 90], ['14 Dec', 60]] },
      recent: { goal: 2, lede: 'You met the goal in <strong>six of the last eight weeks</strong>.', weeks: [
        ['This week', [_, g, _, _, g, _, _]], ['7 Dec', [g, _, _, g, _, g, _]], ['30 Nov', [_, g, _, g, _, _, g]], ['23 Nov', [g, _, g, _, _, g, g]],
        ['16 Nov', [_, g, _, g, _, g, _]], ['9 Nov', [_, _, _, _, _, _, _]], ['2 Nov', [g, _, _, _, g, _, g]], ['26 Oct', [g, _, _, _, _, _, _]]] },
    },
    food: {
      kind: 'Food', name: 'Vegetables', plan: 'food',
      v: { times: '7' },
      details: [['A serving', 'Add a serving'], ['Examples', 'Add examples']],
      recent: { goal: 7, lede: 'You met the goal in <strong>seven of the last eight weeks</strong>.', weeks: [
        ['This week', [g, g, g, _, g, g, _]], ['7 Dec', [g, g, g, g, g, g, g]], ['30 Nov', [g, g, g, g, g, g, g]], ['23 Nov', [g, g, g, g, g, g, g]],
        ['16 Nov', [g, g, g, g, g, g, g]], ['9 Nov', [g, g, g, g, g, g, g]], ['2 Nov', [g, g, g, g, g, g, g]], ['26 Oct', [g, g, g, g, g, _, g]]] },
    },
  }
  const MEASURES = ['Reps', 'Time', 'Steps', 'Run']
  const AMOUNT = ['Reps', 'Seconds', 'Steps', 'Reps']

  /** The plan's numbers, in order, for the state's kind. `now` keeps today's headings and hints. */
  function numbers(s, now) {
    const times = { key: 'times', label: 'Times a week', mode: 'numeric', max: 3, w: true }
    if (s.a.plan === 'exercise') {
      const run = s.measure === 3
      return [
        { key: 'sets', label: 'Sets', mode: 'numeric', max: 3, off: run },
        { key: 'reps', label: AMOUNT[s.measure], mode: 'numeric', max: 5, off: run },
        times,
      ]
    }
    if (s.a.plan === 'cardio') {
      return now
        ? [{ key: 'minutes', label: 'Minutes', mode: 'decimal', max: 7, ph: 'Add minutes', w: true },
           { key: 'distance', label: 'Distance in km', mode: 'decimal', max: 7, ph: 'Add a distance', w: true }, times]
        : [{ key: 'minutes', label: 'Time', unit: 'min', mode: 'decimal', max: 7, ph: 'Add' },
           { key: 'distance', label: 'Distance', unit: 'km', mode: 'decimal', max: 7, ph: 'Add' }, times]
    }
    return [times]
  }
  const input = (s, n, id, extra = '') => `<input id="${id}" value="${esc(s.v[n.key] ?? '')}" inputmode="${n.mode}" maxlength="${n.max}" data-k="${n.key}"${n.ph ? ` placeholder="${n.ph}"` : ''}${n.off ? ' disabled' : ''} autocomplete="off"${extra}>`
  const unit = (n) => (n.unit ? `<span class="u" aria-hidden="true">${n.unit}</span>` : '')

  /** Today's table (K328), the wide layout of every option. */
  function table(s, id, now) {
    const ns = numbers(s, now)
    const th = ns.map((n) => `<th id="${id}-${n.key}-h" scope="col"${n.w ? ' class="w"' : ''}${n.off ? ' data-off' : ''}>${n.label}${!now && n.unit ? ` <span class="vh">in ${n.unit}</span>` : ''}</th>`).join('')
    const td = ns.map((n) => `<td${n.w ? ' class="w"' : ''}${n.off ? ' data-off' : ''}>${input(s, n, `${id}-${n.key}-t`, ` aria-labelledby="${id}-${n.key}-h"`)}</td>`).join('')
    return `<table class="pf-table"><thead><tr>${th}</tr></thead><tbody><tr>${td}</tr></tbody></table>`
  }
  /** A: each label in the label column, its box right of it. */
  function rowsA(s, id) {
    return `<div class="pf-narrow pf-rows">${numbers(s).map((n) => `<div class="pf-row"${n.off ? ' data-off' : ''}><label class="pf-lab" for="${id}-${n.key}-a">${n.label}</label><span class="pf-box">${input(s, n, `${id}-${n.key}-a`)}${unit(n)}</span></div>`).join('')}</div>`
  }
  /** B: two field cards to a row, each a label over its number. */
  function cardsB(s, id) {
    return `<div class="pf-narrow pf-grid">${numbers(s).map((n) => `<label class="pf-card"${n.off ? ' data-off' : ''}><span class="l">${n.label}</span><span class="in">${input(s, n, `${id}-${n.key}-b`)}${unit(n)}</span></label>`).join('')}</div>`
  }
  /** C: the plan said in one line, the way the week's chips say it. */
  function summary(s) {
    const v = s.v
    const times = `${v.times || '0'}× a week`
    if (s.a.plan === 'food') return times
    if (s.a.plan === 'cardio') return [v.minutes && `${v.minutes} min`, v.distance && `${v.distance} km`, times].filter(Boolean).join(' · ')
    const kg = s.inKg && v.kg ? `${v.kg} kg` : ''
    if (s.measure === 3) return ['Run', kg || 'bodyweight', times].join(' · ')
    const word = [' reps', ' s', ' steps'][s.measure]
    return [`${v.sets || '0'} × ${v.reps || '0'}${word}${s.perSide ? ' each side' : ''}`, kg, times].filter(Boolean).join(' · ')
  }
  const sumButton = (s, id) => `<div class="pf-narrow"><button type="button" class="pf-sum" data-act="sheet" aria-expanded="${!!s.sheet}" aria-controls="${id}-sheet" aria-label="Plan: ${esc(summary(s))}. Edit"><span class="t" data-sum>${esc(summary(s))}</span>${I.chev}</button></div>`

  const seg = (items, on, label, key, off) => `<div class="seg" role="group" aria-label="${label}">${items.map((t, i) => `<button type="button" aria-pressed="${i === on}"${i === on ? '' : ' tabindex="-1"'} data-seg="${key}" data-i="${i}"${off ? ' disabled' : ''}>${t}</button>`).join('')}</div>`
  /** Measure, Sides and Weight with In kg's box (K238, K140, K268, K329). */
  function choices(s, id) {
    if (s.a.plan !== 'exercise') return ''
    const run = s.measure === 3
    const kg = s.inKg ? `<span class="pf-box">${input(s, { key: 'kg', mode: 'decimal', max: 7, ph: '0' }, `${id}-kg${s.where || ''}`, ' aria-label="Weight in kg"')}<span class="u" aria-hidden="true">kg</span></span>` : ''
    return `<div class="pf-choice"><span class="label">Measure</span>${seg(MEASURES, s.measure, 'Measure', 'measure')}</div>
      <div class="pf-choice"${run ? ' data-off' : ''}><span class="label">Sides</span>${seg(['Per set', 'Each side'], s.perSide ? 1 : 0, 'Sides', 'sides', run)}</div>
      <div class="pf-choice"><span class="label">Weight</span><div class="pf-wrow">${seg(['Bodyweight', 'In kg'], s.inKg ? 1 : 0, 'Weight', 'weight')}${kg}</div></div>`
  }
  const from = `<p class="fromline">Changes count from today, <strong>Sat 19 Dec</strong>. <button type="button" class="change">Change day</button></p>`

  function work(w) {
    const grid = w.grid.map((v) => `<div class="wc-gl" style="--y:${v / w.max}"><span>${v}</span></div>`).join('')
    const cols = w.weeks.map(([d, n, p = w.plan], i) => {
      const now = i === w.weeks.length - 1
      return `<div class="wc-col"${now ? ' data-now' : ''}><div class="wc-bars"><span class="done" style="--h:${n / w.max}"></span>${p ? `<span class="plan" style="--h:${p / w.max}"></span>` : ''}</div><span class="wc-wl">${d}</span></div>`
    }).join('')
    return `<div class="wc"><div class="wc-top"><h3>Work</h3><div class="wc-legend"><span><i class="lp"></i>Planned</span><span><i class="ld"></i>Done</span></div></div><p class="lede">${w.lede}</p><div class="wc-chart"><span class="wc-unit">${w.unit}</span><div class="wc-plot">${grid}<div class="wc-cols">${cols}</div></div></div></div>`
  }
  function recent(r, hid) {
    const li = r.weeks.map(([w, ms], i) => {
      const n = ms.filter(Boolean).length
      const met = i > 0 && n >= r.goal
      return `<li class="wk"${i === 0 ? ' aria-current="date"' : ''}><span class="wk-when">${w}</span><span class="wk-marks" aria-hidden="true">${ms.map(mark).join('')}</span><span class="wk-count"${met ? ' data-met' : ''}>${n} of ${r.goal}</span></li>`
    }).join('')
    return `<p class="lede">${r.lede}</p><ol class="weeks" aria-labelledby="${hid}">${li}</ol>`
  }
  const SW = (label) => `<button type="button" class="sw" role="switch" aria-checked="true" data-act="sw">${label} <span class="track" aria-hidden="true"><span class="thumb"></span></span></button>`
  const tile = (id, key, title, body, extra = '') => `<section class="cm-sec" data-key="${key}" aria-labelledby="${id}-h-${key}"><div class="am-hl"><h2 id="${id}-h-${key}">${title}</h2>${extra}</div><div class="cm-in">${body}</div></section>`

  /** The plan's tile body, as the option lays it out. */
  function plan(s, id) {
    const o = s.opt
    let nums
    if (o === 'now') nums = table(s, id, true)
    else {
      const narrow = o === 'a' ? rowsA(s, id) : o === 'b' ? cardsB(s, id) : sumButton(s, id)
      nums = `<div class="pf-wide">${table(s, id, true)}</div>${narrow}`
    }
    // C keeps the choices on a wide page; folded, they go into the sheet with the numbers.
    const ch = o === 'c' ? `<div class="pf-cwide">${choices(s, id)}</div>` : choices(s, id)
    const chart = s.a.work ? work(s.a.work) : ''
    return `<div class="pf" data-opt="${o}">${nums}${ch}${from}</div>${chart}`
  }
  /** C's sheet: every field of the plan, each label over its box, then the choices. */
  function sheet(s, id) {
    const fields = numbers(s).map((n) => `<div class="pf-field"${n.off ? ' data-off' : ''}><label class="pf-lab" for="${id}-${n.key}-s">${n.label}</label><span class="pf-box">${input(s, n, `${id}-${n.key}-s`)}${unit(n)}</span></div>`).join('')
    const ch = choices({ ...s, where: '-s' }, id)
    return `<div class="pf-scrim" data-act="sheet-done"></div><div class="pf-sheet" id="${id}-sheet" role="dialog" aria-modal="true" aria-labelledby="${id}-sh"><div class="pf-sheet-head"><h2 id="${id}-sh">This week’s plan</h2><button type="button" class="btn" data-act="sheet-done">${I.check}Done</button></div><div class="pf-sheet-body"><div class="pf"><p class="lede" data-sum-line>${esc(summary(s))}</p>${fields}${ch}</div></div></div>`
  }

  function modal(s) {
    const a = s.a
    const id = `pf${++uid}`
    const head = `<div class="cm-head"><div class="cm-acts"><button type="button" class="btn quiet">${I.list}Arrange sections</button><button type="button" class="ib close" aria-label="Close">${I.x}</button></div></div>`
    const group = a.group ? `<div class="cm-group"><label class="label" for="${id}-grp">Group</label><input id="${id}-grp" type="text" placeholder="Add to a group"></div>` : ''
    const ident = `<div class="cm-phone-id"><p class="cm-kind">${a.kind}</p><h1 class="title-1" tabindex="-1"><span class="namefield" contenteditable="plaintext-only" role="textbox" tabindex="0" aria-label="Name" spellcheck="false">${esc(a.name)}</span></h1>${group}</div>`
    const lede = a.added ? `<p class="lede">Added to this week’s plan. An edit carries on into the weeks after it.</p>` : ''
    const details = a.details.map(([k, ph], i) => `<div class="kv"><label class="label" for="${id}-d${i}">${k}</label><input id="${id}-d${i}" placeholder="${ph}"></div>`).join('')
    const notes = `<div class="note-body editable" contenteditable="true" role="textbox" tabindex="0" aria-multiline="true" aria-labelledby="${id}-h-notes" data-placeholder="Add notes" data-empty></div>`
    const secs = [
      tile(id, 'plan', 'This week’s plan', plan(s, id)),
      tile(id, 'notes', 'Notes', notes, SW('Show in the week')),
      tile(id, 'details', 'Details', details),
      a.recent ? tile(id, 'history', 'Recent weeks', recent(a.recent, `${id}-h-history`)) : '',
    ].join('')
    const body = `<div class="cm-body">${ident}${lede}<div class="cm-cols" data-one><div class="cm-col" data-column="one">${secs}</div></div></div>`
    const add = a.added ? `<button type="button" class="btn">${I.plus}Add another</button>` : ''
    const foot = `<div class="am-foot">${add}<button type="button" class="btn am-del">${I.trash}Delete</button></div>`
    const dlg = `<div class="dlg cm" role="dialog" aria-modal="true" aria-label="${a.kind}" data-section-look="tiles"${s.sheet ? ' inert' : ''}>${head}${body}${foot}</div>`
    return dlg + (s.opt === 'c' && s.sheet ? sheet(s, id) : '')
  }

  function render(el) {
    const s = el.__s
    s.fs.innerHTML = modal(s)
  }

  function mount(el, cfg) {
    const a = KINDS[cfg.kind || 'strength']
    const s = { opt: 'b', w: 390, h: 844, sheet: false, ...cfg, a, v: { ...a.v }, measure: a.measure ?? 0, perSide: !!a.perSide, inKg: !!a.inKg }
    el.__s = s
    let fs = el.querySelector(':scope > .fs')
    if (!fs) {
      fs = document.createElement('div')
      fs.className = 'fs'
      fs.dataset.shape = 'phone'
      el.replaceChildren(fs)
      wire(el, fs)
    }
    s.fs = fs
    fs.toggleAttribute('data-fill', !!s.fill)
    fs.toggleAttribute('data-touch', !!s.touch)
    if (s.ctl) fs.style.setProperty('--candidate-control-h', `${s.ctl}px`)
    else fs.style.removeProperty('--candidate-control-h')
    fs.style.width = `${s.w}px`
    fs.style.height = `${s.h}px`
    render(el)
    const fit = () => {
      const k = s.fill ? 1 : Math.min(1, el.clientWidth / s.w)
      fs.style.transform = k === 1 ? '' : `scale(${k})`
      el.style.height = `${s.h * k}px`
    }
    fit()
    // A still can open further down the page, to show the plan's lower lines.
    if (s.scroll) fs.querySelector('.cm-body').scrollTop = s.scroll
    if (!el.__ro) { el.__ro = new ResizeObserver(() => el.__fit?.()); el.__ro.observe(el) }
    el.__fit = fit
  }

  /* ---- Typing, the choices, and C's sheet. ---- */
  function wire(el, fs) {
    fs.addEventListener('input', (ev) => {
      const t = ev.target
      const s = el.__s
      if (t.matches('.note-body.editable')) t.toggleAttribute('data-empty', !t.textContent.trim())
      const k = t.dataset?.k
      if (!k) return
      // Whole numbers where a count is meant (K269); decimals for minutes, km and kg.
      if (t.inputMode === 'numeric') t.value = t.value.replace(/\D/g, '')
      else t.value = t.value.replace(/[^\d.,]/g, '')
      s.v[k] = t.value
      // The same number elsewhere on the page (the wide table and the narrow layout) follows.
      for (const other of fs.querySelectorAll(`input[data-k="${k}"]`)) if (other !== t) other.value = t.value
      const text = summary(s)
      for (const n of fs.querySelectorAll('[data-sum], [data-sum-line]')) n.textContent = text
      const btn = fs.querySelector('.pf-sum')
      if (btn) btn.setAttribute('aria-label', `Plan: ${text}. Edit`)
    })
    fs.addEventListener('keydown', (ev) => {
      const s = el.__s
      if (ev.key === 'Enter' && ev.target.matches('input')) { ev.preventDefault(); ev.target.blur() }
      if (ev.key === 'Escape' && s.sheet) { ev.preventDefault(); closeSheet() }
    })
    function closeSheet() {
      el.__s.sheet = false
      render(el)
      fs.querySelector('.pf-sum')?.focus({ preventScroll: true })
    }
    fs.addEventListener('click', (ev) => {
      const s = el.__s
      // A press on a box's edge or its touch strip puts the cursor in it.
      const box = ev.target.closest('.pf-box')
      if (box && ev.target === box) box.querySelector('input:not(:disabled)')?.focus()
      const b = ev.target.closest('[data-seg], [data-act]')
      if (!b) return
      if (b.dataset.seg) {
        const i = Number(b.dataset.i)
        if (b.dataset.seg === 'measure') s.measure = i
        else if (b.dataset.seg === 'sides') s.perSide = i === 1
        else s.inKg = i === 1
        const scroll = (s.sheet ? fs.querySelector('.pf-sheet-body') : fs.querySelector('.cm-body'))?.scrollTop ?? 0
        const inSheet = !!b.closest('.pf-sheet')
        render(el)
        const box = (inSheet ? fs.querySelector('.pf-sheet-body') : fs.querySelector('.cm-body'))
        if (box) box.scrollTop = scroll
        const scope = inSheet ? fs.querySelector('.pf-sheet') : fs.querySelector('.dlg')
        if (b.dataset.seg === 'weight' && s.inKg) scope.querySelector('input[data-k="kg"]')?.focus({ preventScroll: true })
        else scope.querySelector(`[data-seg="${b.dataset.seg}"][data-i="${i}"]`)?.focus({ preventScroll: true })
        return
      }
      const act = b.dataset.act
      if (act === 'sheet') {
        s.sheet = true
        render(el)
        fs.querySelector('.pf-sheet input:not(:disabled)')?.focus({ preventScroll: true })
      } else if (act === 'sheet-done') closeSheet()
      else if (act === 'sw') b.setAttribute('aria-checked', String(b.getAttribute('aria-checked') !== 'true'))
    })
  }

  window.PF = { mount, summary: (cfg) => summary({ ...cfg }) }
  addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg))
  })
})()

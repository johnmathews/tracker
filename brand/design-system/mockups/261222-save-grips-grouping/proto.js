// Four calls in one prototype, drawn at real window sizes measured from the app on 2026-12-22 (a
// laptop at 1440 x 900, a phone at 390 x 844) and scaled to the page.
//
// P.mount(el, cfg) draws one window into `el` (a .device). cfg:
//   shape  'laptop' | 'phone'
//   view   'edit' (the week in Edit plan) | 'side' (the sidebar over it) | 'modal' (an activity's)
//   group  'slide' (A: slide right to group) | 'hold' (B: hold still) | 'today' (the middle half)
//   grip   'line' (A: starts the name's line) | 'margin' (B: in the page's margin) | 'end' (today)
//   save   'pale' (A) | 'solid' (B)
//   space  'even' (A) | 'open' (B) | 'today'
//   crop   [x, y, w, h]: draw only this part of the window
//
// Live: a grip drags its row. Nothing here is the app's code. Icons are Lucide 1.61's shapes.
;(() => {
  const svg = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const p = (...ds) => svg(ds.map((d) => `<path d="${d}"/>`).join(''))
  const dots = [[9, 12], [9, 5], [9, 19], [15, 12], [15, 5], [15, 19]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1"/>`).join('')
  const I = {
    menu: p('M4 5h16', 'M4 12h16', 'M4 19h16'), x: p('M18 6 6 18', 'm6 6 12 12'), plus: p('M5 12h14', 'M12 5v14'),
    minus: p('M5 12h14'), check: p('M20 6 9 17l-5-5'), down: p('m6 9 6 6 6-6'), trend: p('M16 7h6v6', 'm22 7-8.5 8.5-5-5L2 17'),
    grip: svg(dots), user: svg('<path d="M17.925 20.056a6 6 0 0 0-11.851.001"/><circle cx="12" cy="11" r="4"/><circle cx="12" cy="12" r="10"/>'),
    ask: p('M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719'),
    print: svg('<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>'),
    sliders: p('M10 5H3', 'M12 19H3', 'M14 3v4', 'M16 17v4', 'M21 12h-9', 'M21 19h-5', 'M21 5h-7', 'M8 10v4', 'M8 12H3'),
    layers: p('M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 .83.18 2 2 0 0 0 .83-.18l8.58-3.9a1 1 0 0 0 0-1.831z', 'M16 17h6', 'M19 14v6', 'M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 .825.178', 'M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l2.116-.962'),
    trash: p('M10 11v6', 'M14 11v6', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M3 6h18', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'),
    library: svg('<rect width="8" height="18" x="3" y="3" rx="1"/><path d="M7 3v18"/><path d="M20.4 18.9c.2.5-.1 1.1-.6 1.3l-1.9.7c-.5.2-1.1-.1-1.3-.6L11.1 5.1c-.2-.5.1-1.1.6-1.3l1.9-.7c.5-.2 1.1.1 1.3.6Z"/>'),
    list: p('M3 5h.01', 'M3 12h.01', 'M3 19h.01', 'M8 5h13', 'M8 12h13', 'M8 19h13'),
  }
  const BOX = 'M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z'
  const PEN = 'M8 27 L27 8 M7 19 L19 7 M15 29 L29 15 M9 31 L31 9'
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const G = {
    laptop: { W: 1440, H: 900, band: 96, pad: 54, bx: 44, by: 29.25, bs: 54, bi: 33.8, title: 45, ty: 31.5, days: 100, rule: 204, dayFs: 30.4, x0: 414, cw: 138.85, row: 83.25, head: 83.25, item: 30.4, chip: 21.4, cell: 79 },
    phone: { W: 390, H: 844, band: 76, pad: 16, bx: 6, by: 28.5, bs: 44, bi: 26, title: 30, ty: 34, days: 86, rule: 191, dayFs: 20, x0: 16, cw: 51.14, row: 123.6, head: 62, item: 20, chip: 18, cell: 41.4 },
  }
  const PLAN = () => [
    { id: 'pu', name: 'Push-ups', chip: '3 × 12', note: 'Slow on the way down', done: [0, 1] },
    { id: 'pl', name: 'Pull-ups', chip: '3 × 5', group: 'Upper body', done: [0] },
    { id: 'ro', name: 'Rows', chip: '3 × 10', group: 'Upper body', done: [] },
    { id: 'sq', name: 'Squats', chip: '3 × 15', done: [1] },
    { id: 'pk', name: 'Plank', chip: '3 × 45 s', done: [] },
  ]
  const SLIDE = 36 // px to the right that groups (A)
  const HOLD = 500 // ms still that groups (B)

  /* ---- The plan as blocks and rows, as src/lib/rowOrder.ts has them. ---- */
  const blocksOf = (items) => {
    const out = []
    for (const it of items) {
      const b = it.group && out.find((x) => x.key === `g:${it.group}`)
      if (b) b.members.push(it)
      else out.push(it.group ? { key: `g:${it.group}`, name: it.group, members: [it] } : { key: `i:${it.id}`, name: it.name, item: it })
    }
    return out
  }
  const flat = (bs) => bs.flatMap((b) => b.members || [b.item])
  const rowsOf = (items) => blocksOf(items).flatMap((b) => b.item ? [{ key: b.key, item: b.item, block: b.key }] : [{ key: b.key, head: b.name, block: b.key }, ...b.members.map((m) => ({ key: `i:${m.id}`, item: m, member: true, block: b.key }))])
  const mid = (r) => r.top + r.h / 2

  /**
   * The new order for a carried row whose middle is at `c`, never grouping: rows only move. A row
   * gives way once the carried one's leading edge reaches its middle, half a row's travel; `late`
   * is today's rule, once the carried one's middle does, a whole row's.
   */
  function reorder(items, rows, key, c, h, late) {
    const row = rows.find((r) => r.key === key)
    const from = row.top
    const before = (s) => mid(s) < (late ? c : s.top < from ? c - h / 2 : c + h / 2)
    const bs = blocksOf(items)
    const spans = bs.map((b) => { const rs = rows.filter((r) => r.block === b.key); return { key: b.key, top: rs[0].top, h: rs.at(-1).top + rs.at(-1).h - rs[0].top } })
    if (row.member) {
      const head = rows.find((r) => r.key === row.block)
      const span = spans.find((s) => s.key === row.block)
      if (c >= mid(head) && c <= span.top + span.h) {
        const b = bs.find((x) => x.key === row.block)
        const me = b.members.find((m) => m.id === row.item.id)
        const rest = b.members.filter((m) => m !== me)
        const to = rows.filter((r) => r.member && r.block === row.block && r.key !== key && before(r)).length
        rest.splice(to, 0, me)
        b.members = rest
        return { next: flat(bs), inside: true }
      }
      const to = spans.filter((s) => mid(s) < c).length
      const b = bs.find((x) => x.key === row.block)
      b.members = b.members.filter((m) => m.id !== row.item.id)
      const { group, ...free } = row.item
      bs.splice(to, 0, { key, name: free.name, item: free })
      return { next: flat(bs.filter((x) => x.item || x.members.length)), from: group }
    }
    const at = bs.findIndex((b) => b.key === key)
    const [me] = bs.splice(at, 1)
    bs.splice(spans.filter((s) => s.key !== key && before(s)).length, 0, me)
    return { next: flat(bs) }
  }
  /** `key`'s item into the block `target`, at the top of it (K280). */
  function join(items, key, target) {
    const me = items.find((i) => `i:${i.id}` === key)
    const rest = items.filter((i) => i !== me)
    const bs = blocksOf(rest)
    const b = bs.find((x) => x.key === target)
    const name = b.name
    const members = [{ ...me, group: name }, ...(b.members || [{ ...b.item, group: name }])]
    return bs.flatMap((x) => (x === b ? members : x.members || [x.item]))
  }

  /* ---- Drawing. ---- */
  const at = (x, y, w, h) => `left:${x}px;top:${y}px;width:${w}px;height:${h}px;`
  const box = (on, x, y, s) => `<span class="mk" style="${at(x, y, s, s)}"><svg viewBox="0 0 36 36" aria-hidden="true">${on ? `<path class="pen" d="${PEN}"/>` : ''}<path class="bx" d="${BOX}"/></svg></span>`

  function band(o, g) {
    const lap = o.shape === 'laptop'
    const save = lap
      ? `<span class="save" role="button" tabindex="0" data-save="${o.save}" style="right:${g.bx}px;top:${g.by + 4}px;height:46px;padding:0 20px;font-size:20px;gap:10px"><span style="width:22px;height:22px">${I.check}</span>Save</span>`
      : `<span class="save" role="button" tabindex="0" aria-label="Save, leave Edit plan" data-save="${o.save}" style="right:${g.bx}px;top:${g.by}px;height:${g.bs}px;width:${g.bs}px"><span style="width:${g.bi}px;height:${g.bi}px">${I.check}</span></span>`
    return `<header class="band" style="height:${g.band}px"><span class="ib" style="${at(g.bx, g.by, g.bs, g.bs)}"><span style="width:${g.bi}px;height:${g.bi}px">${I.menu}</span></span>
      <h3 class="title" style="top:${g.ty}px;font-size:${g.title}px;line-height:1.1">Strength &amp; Mobility</h3>${save}</header>`
  }
  function days(o, g) {
    let h = ''
    DAYS.forEach((d, i) => { h += `<span class="day" ${i === 1 ? 'data-today' : ''} style="${at(g.x0 + i * g.cw, g.days + (o.shape === 'phone' ? 42 : 0), g.cw, o.shape === 'phone' ? 45 : 72)}font-size:${g.dayFs}px">${d}</span>` })
    return `${h}<span class="rule" style="left:${g.pad}px;right:${g.pad}px;top:${g.rule}px"></span>`
  }
  function rowHtml(o, g, r) {
    const ph = o.shape === 'phone'
    const inset = r.member ? (ph ? 14 : 24) : 0
    // The grip: 44px round a 24px icon. A: its dots start on the page's edge line, the name after.
    const line = ph && o.grip === 'line'
    const gx = !ph ? -49 : line ? -13 : o.grip === 'margin' ? -32 : g.W - 2 * g.pad - 34
    const shift = line ? 26 : 0
    const gy = r.head ? (g.head - 44) / 2 : ph ? (r.item.note ? 2 : 6) : (g.row - 44) / 2
    const grip = `<button type="button" class="grip" data-grip="${r.key}" aria-label="Move ${r.head || r.item.name}" style="${at(gx + (ph && o.grip === 'line' ? inset : 0), gy, 44, 44)}">${I.grip}</button>`
    if (r.head) return `${grip}<div class="nmc" style="left:${shift}px;top:0;height:${g.head}px"><span class="l1"><span class="it" style="font-size:${g.item}px">${r.head}</span><span class="chev" style="width:22px;height:22px">${I.down}</span></span></div>`
    const it = r.item
    const cells = DAYS.map((_, i) => box(it.done.includes(i), g.x0 - g.pad + i * g.cw + (g.cw - g.cell) / 2, ph ? 64 : (g.row - g.cell) / 2, g.cell)).join('')
    const l1 = `<span class="l1"><span class="it" style="font-size:${g.item}px">${it.name}</span><span class="ch" style="font-size:${g.chip}px">${it.chip}</span></span>`
    const note = it.note ? `<span class="note" style="font-size:${g.chip}px">${it.note}</span>` : ''
    return `${cells}${grip}<div class="nmc" style="left:${shift + inset}px;top:${ph ? 6 : 0}px;height:${ph ? (it.note ? 50 : 44) : g.row}px">${l1}${note}</div>`
  }

  /** The rows, and the drag. */
  function list(host, o, g, scale) {
    let items = PLAN()
    const lay = (its) => { let y = 0; return rowsOf(its).map((r) => { const h = r.head ? g.head : g.row; const q = { ...r, top: y, h }; y += h; return q }) }
    const els = new Map()
    const draw = () => {
      host.replaceChildren(); els.clear()
      for (const r of lay(items)) {
        const el = document.createElement('div')
        el.className = 'row'
        el.dataset.key = r.key
        if (r.member) el.dataset.member = ''
        el.style.cssText = `top:0;height:${r.h}px;translate:0 ${r.top}px`
        el.innerHTML = rowHtml(o, g, r)
        host.append(el); els.set(r.key, el)
      }
    }
    draw()
    host.addEventListener('pointerdown', (ev) => {
      const grip = ev.target.closest('[data-grip]')
      if (!grip) return
      ev.preventDefault()
      const key = grip.dataset.grip
      const rows = lay(items)
      const row = rows.find((r) => r.key === key)
      const mine = row.head ? rows.filter((r) => r.block === row.block) : [row]
      const h = mine.reduce((s, r) => s + r.h, 0)
      const s = scale()
      const [x0, y0] = [ev.clientX, ev.clientY]
      let dx = 0, dy = 0, stillAt = [x0, y0], held = false, timer = 0, next = null, onto = null, live = false
      const tag = document.createElement('span')
      tag.className = 'tag'
      const update = () => {
        if (!live) return
        const c = row.top + h / 2 + dy
        const re = reorder(items, rows, key, c, h, o.group === 'today')
        onto = null
        if (!row.head && !re.inside) {
          if (o.group === 'slide' && dx >= SLIDE) {
            const bs = blocksOf(re.next)
            const i = bs.findIndex((b) => b.key === key)
            onto = (bs[i - 1] || bs[i + 1] || {}).key || null
          } else if (o.group === 'hold' && held) {
            const u = rows.find((r) => r.key !== key && c > r.top + 4 && c < r.top + r.h - 4)
            if (u && u.block !== row.block) onto = u.block
          } else if (o.group === 'today') {
            const u = rows.find((r) => r.key !== key && c > r.top + r.h * 0.25 && c < r.top + r.h * 0.75)
            if (u && !(row.member && u.block === row.block)) onto = u.block
          }
        }
        next = onto && o.group !== 'slide' ? items : re.next
        const pos = new Map(lay(next).map((r) => [r.key, r.top]))
        for (const [k, el] of els) {
          const m = mine.find((r) => r.key === k)
          const nudge = o.group === 'slide' && !row.head ? Math.max(0, Math.min(dx, SLIDE)) : 0
          if (m) { el.style.translate = `${nudge}px ${m.top + dy}px`; el.dataset.lift = '' }
          else el.style.translate = `0 ${pos.get(k) ?? rows.find((r) => r.key === k).top}px`
          const r = rows.find((q) => q.key === k)
          el.toggleAttribute('data-onto', !!onto && r.block === onto && !m)
        }
        if (onto) { tag.textContent = onto[0] === 'g' ? `Add to ${onto.slice(2)}` : `Group with ${blocksOf(items).find((b) => b.key === onto).name}`; tag.dataset.on = '' }
        else if (o.group === 'slide' && !row.head && !re.inside) { tag.textContent = 'Slide right to group'; delete tag.dataset.on }
        else { tag.textContent = ''; delete tag.dataset.on }
        tag.hidden = !tag.textContent
        host.toggleAttribute('data-over', !!onto && o.group !== 'slide')
      }
      const move = (e) => {
        dx = (e.clientX - x0) / s; dy = (e.clientY - y0) / s
        if (!live && Math.hypot(dx, dy) < 4) return
        if (!live) { live = true; host.dataset.drag = ''; els.get(key).append(tag) }
        if (Math.hypot(e.clientX - stillAt[0], e.clientY - stillAt[1]) > (held ? 12 : 5)) {
          stillAt = [e.clientX, e.clientY]; held = false
          clearTimeout(timer); timer = setTimeout(() => { held = true; update() }, HOLD)
        }
        update()
      }
      const end = (e) => {
        clearTimeout(timer)
        removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end)
        if (!live) return
        delete host.dataset.drag
        delete host.dataset.over
        if (e.type === 'pointerup') items = onto ? join(o.group === 'slide' ? next : items, key, onto) : next
        draw()
      }
      grip.setPointerCapture?.(ev.pointerId)
      addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end)
    })
  }

  function side(o, g) {
    const it = (icon, name, end = '') => `<span class="si" role="button" tabindex="0">${icon}<span>${name}</span>${end}</span>`
    const k = (t) => `<kbd>${t}</kbd>`
    return `<div class="scrim"></div><nav class="side" data-space="${o.space}" aria-label="Menu">
      <div class="shead" style="height:${g.band}px"><span class="ib" style="${at(20 - (g.bs - g.bi) / 2, g.by, g.bs, g.bs)}"><span style="width:${g.bi}px;height:${g.bi}px">${I.x}</span></span></div>
      <div class="sbody"><div class="sg"><p class="cap">Strength &amp; Mobility</p>${it(I.plus, 'Add exercise', k('A'))}${it(I.check, 'Finish editing', k('E'))}${it(I.ask, 'Ask')}${it(I.trend, 'Progress')}</div>
      <div class="sg"><p class="cap">Manage trackers</p>${it(I.layers, 'New tracker')}${it(I.library, 'Programmes library', k('P'))}${it(I.trash, 'Delete tracker')}</div></div>
      <div class="sfoot">${it(I.print, 'Print…')}${it(I.sliders, 'Settings', k('S'))}${it(I.user, 'Profile', '<span class="sub">alex@example.com</span>')}</div></nav>`
  }

  function modal(o) {
    const ph = o.shape === 'phone'
    const seg = (a, ...b) => `<span class="seg"><b>${a}</b>${b.map((t) => `<span>${t}</span>`).join('')}</span>`
    const f = (l, v) => `<div class="fl"><span class="lb">${l}</span>${v}</div>`
    const plan = `<section class="tile"><h4>This week’s plan</h4>${ph ? f('Sets', '<span class="num">3</span>') + f('Reps', '<span class="num">12</span>') + f('Times a week', '<span class="num">4</span>') : '<div class="tab"><span>Sets<b>3</b></span><span>Reps<b>12</b></span><span>Times a week<b>4</b></span></div>'}${f('Measure', seg('Reps', 'Time', 'Steps', 'Run'))}${f('Sides', seg('Per set', 'Each side'))}${f('Weight', seg('Bodyweight', 'In kg'))}</section>`
    const rest = `<section class="tile"><h4>Notes</h4><p>Slow on the way down.</p></section><section class="tile"><h4>Details</h4>${f('Equipment', '<span class="ph">Add equipment</span>')}${f('Muscle groups', '<span class="ph">Add muscle groups</span>')}${f('Link', '<span class="ph">Add a link</span>')}</section>`
    const opts = `<span class="btn quiet">${I.list}Options</span><span class="btn quiet sq" aria-label="Close">${I.x}</span>`
    const name = `<div><p class="kind">Exercise</p><h3 class="nm">Push-ups</h3></div>`
    const group = f('Group', '<span class="ph">Add to a group</span>')
    return `<div class="scrim"></div><div class="modal" ${ph ? 'data-ph' : ''}><div class="mh">${ph ? '<span></span>' : `${name}${group}`}<span class="mo">${opts}</span></div>
      <div class="mb">${ph ? `${name}${group}${plan}${rest}` : `<div>${plan}</div><div>${rest}</div>`}</div>
      <div class="mf"><span class="btn danger">${I.trash}Delete</span><span class="btn save" data-save="${o.save}">${I.check}Save</span></div></div>`
  }

  function mount(el, cfg) {
    const o = { shape: 'laptop', view: 'edit', group: 'slide', grip: 'line', save: 'pale', space: 'even', crop: null, ...cfg }
    const g = G[o.shape]
    const c = o.crop || [0, 0, g.W, g.H]
    const view = document.createElement('div')
    view.className = 'view'
    view.style.cssText = `width:${c[2]}px;height:${c[3]}px`
    const fs = document.createElement('div')
    fs.className = 'fs'
    fs.dataset.shape = o.shape
    fs.style.cssText = at(-c[0], -c[1], g.W, g.H)
    fs.innerHTML = `${band(o, g)}${days(o, g)}<div class="rows" style="left:${g.pad}px;right:${g.pad}px;top:${g.rule + (o.shape === 'laptop' ? 12 : 0)}px"></div>${o.view === 'side' ? side(o, g) : o.view === 'modal' ? modal(o) : ''}`
    view.append(fs)
    el.replaceChildren(view)
    const scale = () => Math.min(1, el.clientWidth / (c[2] + 2))
    const fit = () => { view.style.transform = `scale(${scale()})`; el.style.height = `${(c[3] + 2) * scale()}px` }
    fit()
    if (!el._ro) { el._ro = new ResizeObserver(() => el._fit()); el._ro.observe(el) }
    el._fit = fit
    list(fs.querySelector('.rows'), o, g, scale)
  }
  window.P = { mount }
  addEventListener('DOMContentLoaded', () => { for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg)) })
})()

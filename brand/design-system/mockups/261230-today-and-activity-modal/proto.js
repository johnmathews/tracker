/* Draws a live Today into every [data-today] and a live activity dialog into every [data-dialog].
   data-row: A, B or C (how a row says its plan). data-charts: open or closed. data-save: now or
   check (how a programme's change is saved). Sizes are the app's at u = 1, scaled to the column. */
(() => {
  const BOX = 'M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z'
  const STAMP = 'M5.8 33.2C5.2 33 4.9 32.7 4.9 32.4C4.9 31.9 4.6 31.8 3.3 31.7C2 31.6 1.9 31.6 1.6 31.1C1.4 30.8 1.3 30.2 1.3 29.7C1.2 29.4 1.6 29.1 2.2 29C2.5 29 2.7 29 2.8 28.9C2.9 28.8 3.1 28.7 3.2 28.7C3.6 28.7 3.7 28.5 3.5 27.6C3.4 26.8 3.5 23.7 3.6 23.3C3.6 23.3 3.7 23 3.7 22.7C3.8 22.2 3.8 22 3.9 21.3C4 20.8 4.1 20.7 4.3 20.6C4.4 20.5 4.5 20.4 4.5 20.1C4.5 19.8 4.5 19.7 4.8 19.6C5.2 19.4 5.2 17.9 4.8 17.3C4.7 17.1 4.6 16.2 4.6 16C4.7 15.9 4.7 15.8 4.6 15.7C4.6 15.5 4.6 15.2 4.6 14C4.6 12.5 4.5 12.3 4.3 12.3C4 12.3 3.4 9.5 3.5 8.4C3.5 8.2 3.5 7.9 3.4 7.2C3.3 6.3 3.3 6 3.5 5.6C3.7 5 4.1 4.8 4.5 5C4.8 5.3 6 5.3 6.2 5C6.4 4.9 6.4 4.9 6.7 4.8C6.9 4.8 7 4.8 7.2 4.7C7.4 4.6 7.4 4.6 7.9 4.6C8.2 4.6 9 4.7 9.7 4.7C10.3 4.7 11 4.7 11.2 4.7C11.4 4.7 11.9 4.8 12.3 4.8C12.7 4.8 13.3 4.8 13.6 4.8C14 4.9 14.4 4.9 14.9 4.9C15.6 4.8 16.1 4.9 16.3 5.1C16.4 5.1 16.6 5.2 16.7 5.2C16.9 5.2 17 5.3 17.1 5.3C17.4 5.5 18.1 5.5 18.3 5.3C18.6 5.1 18.8 5.1 19.1 5.3C19.4 5.5 21.7 5.5 23.8 5.2C25.2 5.1 25.5 5.1 26.9 5.1C27.8 5.1 28.9 5.1 29.5 5.1C30.5 5.1 30.5 5.1 30.8 5.2C30.9 5.3 31.1 5.4 31.2 5.4C31.2 5.3 31.4 5.4 31.5 5.5C31.6 5.6 31.7 5.8 31.8 5.8C32.1 6 32.2 6.9 32.1 7.6C31.9 8.1 31.9 8.3 32 8.6C32.1 8.6 32.2 8.9 32.3 9.1C32.7 9.9 33.2 12.2 33.1 13.3C33.1 13.8 33 14.8 33 15.4C32.9 16.1 32.9 16.7 32.9 16.9C32.8 17 32.8 17.6 32.7 18.1C32.6 18.7 32.6 19.2 32.5 19.3C32.5 19.4 32.4 20.2 32.3 21C32.2 21.9 32.1 22.6 32.1 22.7C32.1 22.8 32 23.3 32 23.8C32 24.2 31.9 24.7 31.9 24.8C31.8 25 31.7 25.5 31.7 26.1C31.6 26.5 31.6 26.8 31.5 27C31.2 27.7 31.2 27.7 31 27.8C30.6 27.9 30.5 28.6 30.7 29.1C31.1 29.8 31 31.1 30.5 31.1C30.4 31.1 30.3 31.3 30.2 31.5C30.2 31.6 30 32.1 29.9 32.2C29.4 32.5 27.6 32.4 26.2 32.1C25.9 32 25.6 32 25.4 31.9C24.5 31.8 24.3 31.8 23.8 31.8C23.4 31.7 23 31.7 22.9 31.7C22.7 31.6 22.3 31.6 22 31.6C21.6 31.6 21.2 31.5 21.1 31.5C20.9 31.4 20.8 31.4 20.3 31.5C19.9 31.5 19.7 31.5 19.4 31.5C18.9 31.3 18.7 31.3 18.1 31.4C17.3 31.5 17.2 31.5 16.8 31.3C16.5 31.2 16.5 31.2 15.6 31.2C14.4 31.3 14.4 31.3 14.2 31.1C14 31 12.6 30.9 11.6 31.1C11.3 31.1 10.7 31.1 10.3 31.2C9.3 31.2 8.9 31.2 8.6 31.4C8.5 31.4 8.3 31.5 8.2 31.5C8 31.5 8 31.5 7.7 31.8C7.7 31.9 7.6 31.9 7.6 32C7.6 32 7.5 32.1 7.5 32.2C7.4 32.6 7.1 33 6.7 33.2C6.3 33.4 6.3 33.4 5.8 33.2Z'
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;')
  const scale = (host, W, H) => {
    const fit = document.createElement('div'); fit.className = 'fit'; fit.style.maxWidth = W + 'px'
    const win = document.createElement('div'); fit.append(win); host.append(fit)
    win.style.width = W + 'px'
    if (H) win.style.height = H + 'px'
    const size = () => { const k = Math.min(1, fit.clientWidth / W); win.style.transform = k < 1 ? `scale(${k})` : ''; fit.style.height = win.offsetHeight * k + 'px' }
    new ResizeObserver(size).observe(fit); new ResizeObserver(size).observe(win); size()
    return win
  }

  /* ---- Today ---- */
  const GAP = 20
  // name, plan in words, weight, sets done, sets, a day that went by
  const PLANNED = [['Bodyweight', 'blue', [
    ['Push-ups', '2 sets of 15', '', 2, 2], ['Hangs', '2 sets of 45 seconds', '', 2, 2], ['Back extensions', '3 sets of 2 minutes', '', 0, 3],
    ['Forward fold', '1 set of 2 minutes', '', 0, 1], ['Shin box get-ups', '2 sets of 5 each side', '', 0, 2], ['Deck squats', '3 sets of 5', '', 0, 3]]]]
  const ANY = [
    ['Kettlebells', 'teal', [['Turkish get-up', '3 sets of 1 each side', '12 kg', 0, 3, 'Mon']]],
    ['Heavy Clubs: two-hand basics', 'violet', [['Two-hand inside circle', '5 sets of 5 each side', '5 kg', 0, 5, 'Tue'], ['Two-hand outside circle', '5 sets of 5 each side', '5 kg', 0, 5, 'Tue'], ['Two-hand shield cast', '5 sets of 5 each side', '5 kg', 0, 5, 'Tue']]]]
  const LISTS = [PLANNED, ANY]
  const todays = []
  function row([name, plan, kg, n, sets, missed], at) {
    const words = `<span class="pl">${plan}</span>${kg ? `<span class="pl">${kg}</span>` : ''}`
    const was = missed ? `<span class="pl was">Planned for ${missed}</span>` : ''
    return `<li><button type="button" class="mk" data-at="${at}" aria-label="${name}, today, ${n ? `${n} of ${sets}` : 'empty'}"><svg viewBox="0 0 36 36" aria-hidden="true">${n ? `<path class="${n >= sets ? 'full' : 'part'}" d="${STAMP}"/>` : ''}<path class="bx${missed ? '' : ' rec'}${n ? ' on' : ''}" d="${BOX}"/>${n && sets > 1 ? `<text x="18" y="23.5">${n}</text>` : ''}</svg></button><span class="tn"><b>${name}</b><span class="say">${words}${was}</span></span></li>`
  }
  // Highest free place, then leftmost: two panels need no search.
  function wall(tiles, max) {
    const put = []
    for (const el of tiles) {
      const s = { el, w: Math.ceil(el.offsetWidth), h: el.offsetHeight }
      const last = put.at(-1)
      const x = last && last.x + last.w + GAP + s.w <= max ? last.x + last.w + GAP : 0
      put.push({ ...s, x, y: x || !last ? (last?.y ?? 0) : Math.max(...put.map((p) => p.y + p.h)) + GAP })
    }
    put.forEach((p) => { p.el.style.left = p.x + 'px'; p.el.style.top = p.y + 'px' })
    return { w: Math.max(...put.map((p) => p.x + p.w)), h: Math.max(...put.map((p) => p.y + p.h)) }
  }
  function mountToday(host) {
    const phone = host.dataset.shape === 'phone'
    const W = phone ? 390 : Number(host.dataset.w) || 1440, H = Number(host.dataset.h) || 900
    const win = scale(host, W, H)
    win.className = `win ${phone ? 'phone' : 'laptop'} row-${host.dataset.row}`
    win.tabIndex = 0; win.setAttribute('role', 'group'); win.setAttribute('aria-label', 'Today')
    const draw = () => {
      const top = win.scrollTop, at = win.contains(document.activeElement) && document.activeElement.dataset.at
      const done = PLANNED[0][2].filter((r) => r[3] >= r[4]).length
      const count = done === 6 ? 'All six done' : done ? `${['', 'One', 'Two', 'Three', 'Four', 'Five'][done]} of six done` : 'Six to do'
      win.innerHTML = `<header class="band"><span class="menu" aria-hidden="true"><i></i><i></i><i></i></span><h3>Today</h3><span class="dots" aria-hidden="true"><i class="on"></i><i></i><i></i><i></i><i></i></span></header><div class="lists">${LISTS.map((list, l) => `<section class="list"><p class="ch">${l ? 'Any day this week' : `Planned for Wed 30 Dec<strong>${count}</strong>`}</p><div class="tiles">${list.map(([name, c, rows], t) => `<section class="tg"><h4 style="border-color:var(--tracker-${c})">${name}</h4><ul>${rows.map((r, i) => row(r, `${l}.${t}.${i}`)).join('')}</ul></section>`).join('')}</div></section>`).join('')}</div>`
      if (!phone) for (const list of win.querySelectorAll('.list')) {
        const box = list.querySelector('.tiles'), { w, h } = wall([...box.children], W - 48)
        box.style.cssText = `width:${w}px;height:${h}px`; list.style.width = w + 'px'
      }
      win.scrollTop = top
      if (at) win.querySelector(`[data-at="${at}"]`).focus({ preventScroll: true })
    }
    win.addEventListener('click', (e) => {
      const b = e.target.closest('[data-at]'); if (!b) return
      const [l, t, i] = b.dataset.at.split('.'), r = LISTS[l][t][2][i]
      r[3] = r[3] >= r[4] ? 0 : r[3] + 1
      todays.forEach((d) => d())
    })
    todays.push(draw); draw(); document.fonts.ready.then(draw)
  }

  /* ---- The activity's dialog ---- */
  const I = (p, w = 1.5) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`
  const LIST = I('<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>')
  const CHECK = I('<path d="M20 6 9 17l-5-5"/>', 2.25), UNDO = I('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>')
  const PAUSE = I('<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>'), END = I('<circle cx="12" cy="12" r="10"/><rect x="9" y="9" width="6" height="6" rx="1"/>')
  const TRASH = I('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'), DOWN = I('<path d="m6 9 6 6 6-6"/>')
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  // ups: field, by how much, how often, the most. An ordinary activity has none.
  const ACTS = {
    push: { name: 'Push-ups', run: true, boxes: [['Sets', 2], ['Reps', 15], ['Times a week', 2]], ups: [['Reps', 2, 'a week', 20], ['Sets', 1, 'every 4 weeks', 3]], days: [2, 5], notes: 'Warm up with crawls and a deep squat hold.', weeks: [['This week', [0, 3, 2, 0, 0, 0, 0], '2 of 2']], plan: [15, 17, 19, 20, 15, 17, 19, 20], fixed: { Reps: { 4: 15, 5: 17, 6: 19 } }, unit: 'reps', met: true, work: [60, 68, 76, 80, 90, 102, 114, 120], done: 75 },
    swing: { name: 'Single-arm swings', run: true, boxes: [['Sets', 5], ['Reps', 5], ['Times a week', 2]], sides: 'Each side', kg: 12, ups: [['Sets', 1, 'a week', 10]], days: [0, 3], notes: 'Each set is 5 right, then 5 left.\nWarm up first with crawls, then halos and pullovers with the 4 kg bell.', weeks: [['This week', [5, 0, 0, 0, 0, 0, 0], '1 of 2']], plan: [5, 6, 7, 8, 9, 10, 10, 10], unit: 'sets', met: false, work: [1200, 1440, 1680, 1920, 2160, 2400, 2400, 2400], done: 600 },
    squat: { name: 'Squats', run: false, boxes: [['Sets', 3], ['Reps', 15], ['Times a week', 3]], days: [0, 2, 4], notes: 'Heels down. Slow on the way down.', weeks: [['This week', [3, 0, 3, 0, 0, 0, 0], '2 of 3'], ['Last week', [3, 0, 3, 0, 2, 0, 0], '3 of 3']], work: [1440, 2160, 1920, 2160, 2160, 1440], done: 1440 },
  }
  function bars(a) {
    const W = 420, H = 190, n = a.work.length, x0 = 44, top = 14, base = 158, max = Math.max(...a.work) * 1.1, bw = (W - x0) / n
    const y = (v) => base - (v / max) * (base - top)
    const ticks = [0, 0.5, 1].map((k) => Math.round((Math.max(...a.work) * k) / 10) * 10)
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${a.name}: work by week">${ticks.map((t) => `<path class="gl" d="M${x0} ${y(t)}H${W}"/><text class="ax" x="${x0 - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`).join('')}${a.work.map((v, i) => {
      const x = x0 + i * bw + bw * 0.22, w = bw * 0.56, past = !a.run
      const fill = past ? (i === n - 1 ? a.done : v) : i === 0 ? a.done : 0
      return `${a.run ? `<rect class="${i ? 'todo' : 'plan'}" x="${x}" y="${y(v)}" width="${w}" height="${base - y(v)}"/>` : ''}${fill ? `<rect class="done" x="${x}" y="${y(fill)}" width="${w}" height="${base - y(fill)}"/>` : ''}<text class="ax${(a.run ? i === 0 : i === n - 1) ? ' now' : ''}" x="${x + w / 2}" y="${base + 20}" text-anchor="middle">${a.run ? i + 1 : ['23 Nov', '30 Nov', '7 Dec', '14 Dec', '21 Dec', '28 Dec'][i]}</text>`
    }).join('')}</svg>`
  }
  function steps(a) {
    const W = 420, H = 190, n = 8, x0 = 44, top = 24, base = 158, lo = Math.min(...a.plan) - 1, hi = Math.max(...a.plan) + 1, bw = (W - x0) / n
    const y = (v) => base - ((v - lo) / (hi - lo)) * (base - top), x = (i) => x0 + i * bw
    let d = `M${x(1)} ${y(a.plan[0])}`
    for (let i = 1; i < n; i++) d += `V${y(a.plan[i])}H${x(i + 1)}`
    const ticks = [...new Set([Math.min(...a.plan), Math.round((lo + hi) / 2), Math.max(...a.plan)])]
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${a.name}: planned ${a.unit} by week">${ticks.map((t) => `<path class="gl" d="M${x0} ${y(t)}H${W}"/><text class="ax" x="${x0 - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`).join('')}<path class="ln dash" d="${d}"/><path class="ln" d="M${x0} ${y(a.plan[0])}H${x(1)}"/><circle class="${a.met ? 'met' : 'not'}" cx="${x0 + bw / 2}" cy="${y(a.plan[0])}" r="6"/>${a.plan.map((_, i) => `<text class="ax${i ? '' : ' now'}" x="${x(i) + bw / 2}" y="${base + 20}" text-anchor="middle">${i + 1}</text>`).join('')}</svg>`
  }
  function charts(a) {
    const total = a.unit === 'reps' ? 'reps' : 'kg'
    const work = `<figure><figcaption><b>Work</b> ${a.run ? 'done and planned' : 'done'} each week, in ${total}</figcaption>${bars(a)}</figure>`
    return a.run ? `<div class="pair"><figure><figcaption><b>Plan</b> ${a.unit === 'sets' ? 'sets' : 'reps in each set'}, by week</figcaption>${steps(a)}</figure>${work}</div>` : `<div class="pair">${work}</div>`
  }
  // The weeks of a field after a change: from the new value, up by its step, to its most.
  function after(a, field, value) {
    const up = a.ups.find((u) => u[0] === field)
    if (!up) return `${value} every week`
    const every = up[2] === 'a week' ? 1 : 4
    return Array.from({ length: 8 }, (_, i) => a.fixed?.[field]?.[i] ?? Math.min(Math.max(up[3], value), value + up[1] * Math.floor(i / every))).join(', ')
  }
  function mountDialog(host) {
    const a = structuredClone(ACTS[host.dataset.dialog]), phone = host.dataset.shape === 'phone', check = host.dataset.save === 'check'
    let open = host.dataset.charts !== 'closed', change = null
    if (host.dataset.show) { const [f, v] = host.dataset.show.split(':'); change = { field: f, old: a.boxes.find((b) => b[0] === f)[1], value: Number(v) } }
    if (change) a.boxes.find((b) => b[0] === change.field)[1] = change.value
    const win = scale(host, phone ? 390 : 960)
    win.className = `sheet ${phone ? 'phone' : ''}`
    const said = () => {
      if (!change) return a.run ? '<p class="fromline">Changes count from today, <strong>Wed 30 Dec</strong>. <u>Change day</u></p>' : '<p class="fromline">Changes count from today, <strong>Wed 30 Dec</strong>. <u>Change day</u></p>'
      const weeks = change.up ? '' : `Weeks 1 to 8: ${after(a, change.field, change.value)}.`
      if (check) return `<div class="ask"><p><b>${change.field} ${change.old} → ${change.value} from today.</b> ${weeks}</p><div><button type="button" class="btn line" data-do="undo">Cancel</button><button type="button" class="btn ink" data-do="keep">Confirm change</button></div></div>`
      return `<div class="ask saved" role="status"><p><b>${change.up ? `${change.field} now go up ${change.value} ${change.often}.` : `${change.field} ${change.old} → ${change.value} from today.`}</b> ${weeks}</p><button type="button" class="btn quiet" data-do="undo">${UNDO}Undo</button></div>`
    }
    const draw = () => {
      const box = ([label, v]) => `<label><span class="label">${label}</span><input class="bx" inputmode="decimal" data-field="${esc(label)}" value="${v}"></label>`
      const seg = (label, all, on, more = '') => `<div class="kv ctl"><span class="label">${label}</span><span class="segs"><span class="seg" role="group" aria-label="${label}">${all.map((o) => `<button type="button" aria-pressed="${o === on}">${o}</button>`).join('')}</span>${more}</span></div>`
      const say = (label, html) => `<div class="kv ctl"><span class="label">${label}</span><span class="kg">${html}</span></div>`
      const kinds = a.run
        ? say('Weight', a.kg ? `<input class="bx sm" inputmode="decimal" aria-label="Weight in kg" data-kg value="${a.kg}"> kg` : 'Bodyweight') + (a.sides ? say('Sides', a.sides) : '')
        : seg('Measure', ['Reps', 'Time', 'Steps', 'Run'], 'Reps') + seg('Sides', ['Per set', 'Each side'], 'Per set') + seg('Weight', ['Bodyweight', 'In kg'], 'In kg', `<span class="kg"><input class="bx sm" inputmode="decimal" aria-label="Weight in kg" value="16"> kg</span>`)
      const plan = `<section class="cm-sec"><h2>This week’s plan</h2><div class="cm-in"><div class="pboxes">${a.boxes.map(box).join('')}</div><div class="kinds">${kinds}</div>${a.ups ? `<div class="ups"><span class="label">Increase</span><div>${a.ups.map((u, i) => `<p><span class="uf">${u[0]}</span>+ <input class="bx sm" inputmode="decimal" aria-label="${u[0]} increase" data-up="${i}" value="${u[1]}"> ${u[2]}, up to ${u[3]}</p>`).join('')}</div></div>` : ''}<div class="dayrow"><span class="label">Recommended</span><div class="days" role="group" aria-label="Recommended">${DAYS.map((d, i) => `<button type="button" data-day="${i}" aria-pressed="${a.days.includes(i)}">${d}</button>`).join('')}</div></div>${said()}</div></section>`
      const notes = `<section class="cm-sec"><div class="cm-hl"><h2>Notes</h2><span class="sw">Show in the week <span class="track"><span class="thumb"></span></span></span></div><div class="note-body">${a.notes.split('\n').map((n) => `<p>${n}</p>`).join('')}</div></section>`
      const details = `<section class="cm-sec"><h2>Details</h2><div class="cm-in">${[['Equipment', 'Add equipment'], ['Muscle groups', 'Add muscle groups'], ['Link', 'Add a link']].map(([l, p]) => `<div class="kv"><span class="label">${l}</span><span class="ph">${p}</span></div>`).join('')}</div></section>`
      const recent = `<section class="cm-sec"><h2>Recent weeks</h2>${a.weeks.map(([w, m, of]) => `<div class="rw"><span class="label">${w}</span><span class="cells">${m.map((v) => `<i class="${v ? 'y' : ''}">${v || ''}</i>`).join('')}</span><span class="of">${of}</span></div>`).join('')}</section>`
      const chart = `<section class="cm-sec wide"><button type="button" class="ch-h" data-do="charts" aria-expanded="${open}" ${host.dataset.charts === 'closed' ? '' : 'disabled'}><h2>Charts</h2>${host.dataset.charts === 'closed' ? DOWN : ''}</button>${open ? charts(a) : ''}</section>`
      const foot = a.run ? `<span class="btn line">${PAUSE}Pause</span><span class="btn line">${END}End</span>` : `<span class="btn danger">${TRASH}Remove</span>`
      win.innerHTML = `<header class="cm-head"><span class="caption-t">Exercise</span><h3 class="title-1">${a.name}</h3></header><div class="cm-body">${phone ? `<div class="cm-col">${plan}${notes}${details}${recent}${chart}</div>` : `<div class="cm-cols"><div class="cm-col">${plan}</div><div class="cm-col">${notes}${details}${recent}</div></div>${chart}`}</div><footer class="cm-foot"><span class="btn start">${LIST}Options</span>${foot}<span class="btn save">${CHECK}Save</span></footer>`
    }
    win.addEventListener('change', (e) => {
      const t = e.target, v = Number(t.value)
      if (!v) return draw()
      if (t.dataset.field) { const b = a.boxes.find((x) => x[0] === t.dataset.field); if (b[1] === v) return; if (a.run) change = { field: b[0], old: b[1], value: v }; b[1] = v }
      if ('kg' in t.dataset) { change = { field: 'Weight', old: `${a.kg} kg`, value: `${v} kg`, was: a.kg }; a.kg = v }
      if (t.dataset.up) { const u = a.ups[t.dataset.up]; change = { field: u[0], old: u[1], value: v, up: t.dataset.up, often: u[2] }; u[1] = v }
      // The press that left the box still lands on what it was on.
      setTimeout(draw, 160)
    })
    win.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return
      if (b.dataset.day) { const d = Number(b.dataset.day); a.days = a.days.includes(d) ? a.days.filter((x) => x !== d) : [...a.days, d] }
      else if (b.dataset.do === 'charts') open = !open
      else if (b.dataset.do === 'keep') change = null
      else if (b.dataset.do === 'undo') { if (change.was) a.kg = change.was; else if (change.up) a.ups[change.up][1] = change.old; else a.boxes.find((x) => x[0] === change.field)[1] = change.old; change = null }
      else return
      draw()
    })
    draw()
  }
  document.querySelectorAll('[data-today]').forEach(mountToday)
  document.querySelectorAll('[data-dialog]').forEach(mountDialog)
})()

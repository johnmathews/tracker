/* Draws a live window into every [data-win]: "A" or "B", "laptop" or "phone", and what is open. */
(() => {
  const I = {
    menu: '<path d="M4 5h16"/><path d="M4 12h16"/><path d="M4 19h16"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
    ask: '<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>',
    up: '<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>',
    layers: '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 .83.18 2 2 0 0 0 .83-.18l8.58-3.9a1 1 0 0 0 0-1.831z"/><path d="M16 17h6"/><path d="M19 14v6"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 .825.178"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l2.116-.962"/>',
    order: '<path d="M11 5h10"/><path d="M11 12h10"/><path d="M11 19h10"/><path d="M4 4h1v5"/><path d="M4 9h2"/><path d="M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02"/>',
    library: '<rect width="8" height="18" x="3" y="3" rx="1"/><path d="M7 3v18"/><path d="M20.4 18.9c.2.5-.1 1.1-.6 1.3l-1.9.7c-.5.2-1.1-.1-1.3-.6L11.1 5.1c-.2-.5.1-1.1.6-1.3l1.9-.7c.5-.2 1.1.1 1.3.6Z"/>',
    trash: '<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    print: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
    settings: '<path d="M10 5H3"/><path d="M12 19H3"/><path d="M14 3v4"/><path d="M16 17v4"/><path d="M21 12h-9"/><path d="M21 19h-5"/><path d="M21 5h-7"/><path d="M8 10v4"/><path d="M8 12H3"/>',
    user: '<path d="M17.925 20.056a6 6 0 0 0-11.851.001"/><circle cx="12" cy="11" r="4"/><circle cx="12" cy="12" r="10"/>',
    grip: '<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>',
  }
  const svg = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`
  const START = [
    { id: 'food', name: 'Food', line: 'Food · 5 activities', add: 'Add food', rows: ['Vegetables', 'Fruit', 'Water', 'Fish', 'Oats'] },
    { id: 'kb', name: 'Kettlebells', line: 'Strength · a programme, week 1 of 8', work: 'Programme', rows: ['Swings', 'Goblet squats', 'Halos', 'Cleans', 'Carries'] },
    { id: 'clubs', name: 'Club swinging for beginners', line: 'Strength · a programme, week 1 of 8', work: 'Programme', rows: ['Inside circles', 'Outside circles', 'Shield casts', 'Mills', 'Pendulums'] },
    { id: 'body', name: 'Bodyweight', line: 'Strength · 6 activities', add: 'Add exercise', work: 'Progress', rows: ['Push-ups', 'Squats', 'Plank', 'Hangs', 'Lunges'] },
  ]
  const SIZE = { laptop: [1280, 800], phone: [390, 780] }
  const calm = matchMedia('(prefers-reduced-motion: reduce)')

  function mount(host) {
    const { win: option, shape = 'laptop' } = host.dataset
    const start = host.dataset.open || ''
    const [W, H] = SIZE[shape]
    const s = { list: [...START], on: 'food', open: start, held: null, before: null, said: '' }
    const fit = document.createElement('div')
    fit.className = 'fit'
    if (shape === 'phone') fit.style.maxWidth = W + 'px'
    const win = document.createElement('div')
    win.className = `win ${shape}`
    win.style.width = W + 'px'
    win.style.height = H + 'px'
    fit.append(win)
    host.append(fit)
    let k = 1
    const size = () => {
      k = Math.min(1, fit.clientWidth / W)
      win.style.transform = `scale(${k})`
      fit.style.height = H * k + 2 + 'px'
    }
    new ResizeObserver(size).observe(fit)

    const item = (icon, words, key = '', act = '', on = false) =>
      `<li><button type="button" class="it${on ? ' on' : ''}" ${act ? `data-act="${act}"` : ''}>${svg(icon)}<span class="w">${words}</span>${key ? `<span class="k" aria-hidden="true">${key}</span>` : ''}</button></li>`
    const grip = (t) =>
      `<button type="button" class="grip" data-grip="${t.id}" aria-label="Move ${t.name}" aria-pressed="${s.held === t.id}">${svg('grip')}</button>`
    const tag = '<span class="first">Opens first</span>'
    const rows = () =>
      s.list.map((t, i) => `<li data-id="${t.id}" class="${s.held === t.id ? 'up' : ''}">${grip(t)}<span class="t"><span class="n">${t.name}</span><span class="c">${t.line}</span></span>${i === 0 ? tag : ''}</li>`).join('')
    const say = 'The app opens on the first tracker.'

    function sidebar() {
      const t = s.list.find((x) => x.id === s.on)
      const own = `<p class="hd">${t.name}</p><ul>${t.add ? item('plus', t.add, 'A') : ''}${item('pencil', 'Edit plan', 'E')}${item('ask', 'Ask', 'C')}${t.work ? item('up', t.work) : ''}</ul>`
      const list = option === 'B'
        ? `<p class="hd">Trackers</p><ul class="srt">${s.list.map((x, i) => `<li data-id="${x.id}" class="tr${x.id === s.on ? ' on' : ''}${s.held === x.id ? ' up' : ''}"><button type="button" class="go" data-go="${x.id}"><span class="w">${x.name}</span></button>${i === 0 ? '<span class="first">Opens first</span>' : ''}${grip(x)}</li>`).join('')}</ul>`
        : ''
      const manage = `<p class="hd">Manage trackers</p><ul>${item('layers', 'New tracker', 'T')}${option === 'A' ? item('order', 'Arrange trackers', 'R', 'arrange') : ''}${item('library', 'Programmes library', 'P')}${item('trash', 'Delete tracker', 'D')}</ul>`
      return `<div class="scrim" data-act="close"></div><div class="side" role="group" aria-label="Menu"><div class="side-head"><button type="button" class="ic" data-act="close" aria-label="Close the menu">${svg('x')}</button></div><div class="side-body">${list}${own}${manage}</div><div class="side-foot"><ul>${item('print', 'Print…')}${item('settings', 'Settings', 'S')}${item('user', 'Profile')}</ul></div></div>`
    }
    const arrange = () =>
      shape === 'phone'
        ? `<div class="page"><div class="p-line"><button type="button" class="ic" data-act="menu" aria-label="Menu">${svg('menu')}</button><button type="button" class="p-back" data-act="close">${svg('back')}${s.list.find((x) => x.id === s.on).name}</button></div><h3>Arrange trackers</h3><p class="say">${say}</p><ul class="arr srt">${rows()}</ul></div>`
        : `<div class="scrim" data-act="close"></div><div class="modal" role="group" aria-label="Arrange trackers"><div class="m-head"><h3>Arrange trackers</h3><button type="button" class="ic" data-act="close" aria-label="Close">${svg('x')}</button></div><p class="say">${say}</p><ul class="arr srt">${rows()}</ul></div>`

    function draw() {
      const at = win.querySelector('.side-body')?.scrollTop ?? 0
      const t = s.list.find((x) => x.id === s.on)
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      win.innerHTML = `<div class="wk-band"><button type="button" class="ic" data-act="menu" aria-label="Menu">${svg('menu')}</button><p class="wk-name">${t.name}</p><span></span></div><div class="wk" aria-hidden="true"><div class="wk-days"><span></span>${days.map((d) => `<span>${d}</span>`).join('')}</div>${t.rows.map((r) => `<div class="wk-row"><b>${r}</b>${'<i></i>'.repeat(7)}</div>`).join('')}</div>${s.open === 'menu' ? sidebar() : s.open === 'arrange' ? arrange() : ''}<p class="sr" role="status">${s.said}</p>`
      const body = win.querySelector('.side-body')
      if (body) body.scrollTop = at
    }
    /** Redraws, sliding each row from where it was. */
    function slide(change, ms = 160) {
      const tops = new Map([...win.querySelectorAll('.srt > li')].map((li) => [li.dataset.id, li.offsetTop]))
      change()
      draw()
      if (calm.matches) return
      for (const li of win.querySelectorAll('.srt > li')) {
        const d = (tops.get(li.dataset.id) ?? li.offsetTop) - li.offsetTop
        if (d) li.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' })
      }
    }
    const focusGrip = (id) => win.querySelector(`[data-grip="${id}"]`)?.focus({ preventScroll: true })
    const move = (id, to) => {
      const list = s.list.filter((x) => x.id !== id)
      list.splice(to, 0, s.list.find((x) => x.id === id))
      s.list = list
    }

    win.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act
      const go = e.target.closest('[data-go]')?.dataset.go
      if (go) { s.on = go; s.open = '' }
      else if (act === 'menu') s.open = 'menu'
      else if (act === 'arrange') s.open = 'arrange'
      else if (act === 'close') s.open = ''
      else return
      draw()
    })
    // A drag: the row follows the pointer, the others make room at half a row's travel.
    win.addEventListener('pointerdown', (e) => {
      const g = e.target.closest('[data-grip]')
      if (!g || e.button) return
      e.preventDefault()
      const id = g.dataset.grip
      const lis = [...win.querySelectorAll('.srt > li')]
      const li = lis.find((x) => x.dataset.id === id)
      const boxes = lis.map((x) => ({ el: x, top: x.offsetTop, h: x.offsetHeight }))
      const from = lis.indexOf(li)
      const y0 = e.clientY
      let to = from
      const step = boxes[from].h
      const onMove = (ev) => {
        const min = boxes[0].top - boxes[from].top
        const last = boxes.at(-1)
        const max = last.top + last.h - step - boxes[from].top
        const dy = Math.max(min, Math.min(max, (ev.clientY - y0) / k))
        if (Math.abs(dy) > 4) li.classList.add('up')
        li.style.transform = `translateY(${dy}px)`
        to = from
        boxes.forEach((b, i) => {
          if (i < from && boxes[from].top + dy < b.top + b.h / 2) to = Math.min(to, i)
          if (i > from && boxes[from].top + step + dy > b.top + b.h / 2) to = Math.max(to, i)
        })
        boxes.forEach((b, i) => {
          if (i === from) return
          const by = i >= to && i < from ? step : i <= to && i > from ? -step : 0
          b.el.style.transition = calm.matches ? 'none' : 'transform 160ms cubic-bezier(0.2, 0.7, 0.2, 1)'
          b.el.style.transform = by ? `translateY(${by}px)` : ''
        })
        // "Opens first" stays with the top place, not with the row that was in it.
        const top = to === 0 ? li : boxes[from === 0 ? 1 : 0].el
        const tagged = win.querySelector('.srt .first')
        if (tagged.parentElement !== top) {
          if (option === 'B') top.querySelector('.go').after(tagged)
          else top.append(tagged)
        }
      }
      const stop = (ev) => {
        removeEventListener('pointermove', onMove)
        removeEventListener('pointerup', stop)
        removeEventListener('pointercancel', stop)
        if (ev.type === 'pointerup') move(id, to)
        draw()
      }
      addEventListener('pointermove', onMove)
      addEventListener('pointerup', stop)
      addEventListener('pointercancel', stop)
    })
    // The keyboard, as RowGrip's: Space picks up, the arrows move, Space puts down, Escape puts back.
    win.addEventListener('keydown', (e) => {
      const id = e.target.closest('[data-grip]')?.dataset.grip
      if (!id) return
      const at = s.list.findIndex((x) => x.id === id)
      const name = s.list[at].name
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        s.said = s.held ? `${name} put down.` : `${name} picked up, ${at + 1} of ${s.list.length}. Up and Down move it.`
        s.before = s.held ? null : [...s.list]
        s.held = s.held ? null : id
        draw()
      } else if (s.held && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault()
        const to = Math.max(0, Math.min(s.list.length - 1, at + (e.key === 'ArrowUp' ? -1 : 1)))
        s.said = `${name}, ${to + 1} of ${s.list.length}.`
        slide(() => move(id, to), 240)
      } else if (s.held && e.key === 'Escape') {
        e.preventDefault()
        s.list = s.before
        s.held = null
        s.said = `${name} put back.`
        draw()
      } else return
      focusGrip(id)
    })

    if (host.dataset.bare === undefined) {
      const under = document.createElement('div')
      under.className = 'under'
      under.innerHTML = '<button type="button">Open the app again</button>'
      under.firstChild.addEventListener('click', () => { s.on = s.list[0].id; s.open = ''; draw() })
      host.append(under)
    }
    draw()
    size()
  }
  window.mountWindow = mount
  document.querySelectorAll('[data-win]').forEach(mount)
})()

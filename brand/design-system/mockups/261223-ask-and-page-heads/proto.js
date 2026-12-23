// Ask, Programmes, the sidebar and the shortcuts list, at real window sizes and scaled to fit.
// data-cfg: W, H the window; view 'ask' | 'prog' | 'add' | 'week'; head 'now' | 'a' | 'b' | 'c';
// wide '' | 'wide' | 'wide stack'; compact; side (the sidebar open); y: scrolled this far down.
// Menu opens and closes the sidebar in every window. None of it is the app's code.
;(() => {
  const s = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const p = (...d) => s(d.map((x) => `<path d="${x}"/>`).join(''))
  const I = {
    menu: p('M4 5h16', 'M4 12h16', 'M4 19h16'), x: p('M18 6 6 18', 'm6 6 12 12'), left: p('m12 19-7-7 7-7', 'M19 12H5'), home: p('M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8', 'M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'),
    panel: s('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>'), send: p('M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z', 'm21.854 2.147-10.94 10.939'), pen: p('M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7', 'M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z'),
    pencil: p('M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z', 'm15 5 4 4'), play: p('M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z'), copy: s('<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>'),
    ask: p('M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719'), trash: p('M10 11v6', 'M14 11v6', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M3 6h18', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'),
    layers: p('M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 .83.18 2 2 0 0 0 .83-.18l8.58-3.9a1 1 0 0 0 0-1.831z', 'M16 17h6', 'M19 14v6', 'M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 .825.178', 'M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l2.116-.962'),
    library: s('<rect width="8" height="18" x="3" y="3" rx="1"/><path d="M7 3v18"/><path d="M20.4 18.9c.2.5-.1 1.1-.6 1.3l-1.9.7c-.5.2-1.1-.1-1.3-.6L11.1 5.1c-.2-.5.1-1.1.6-1.3l1.9-.7c.5-.2 1.1.1 1.3.6Z"/>'),
    sliders: p('M10 5H3', 'M12 19H3', 'M14 3v4', 'M16 17v4', 'M21 12h-9', 'M21 19h-5', 'M21 5h-7', 'M8 10v4', 'M8 12H3'), user: s('<path d="M17.925 20.056a6 6 0 0 0-11.851.001"/><circle cx="12" cy="11" r="4"/><circle cx="12" cy="12" r="10"/>'),
  }
  const ib = (icon, label, cls = '', attr = '') => `<button type="button" class="ib ${cls}" ${attr} aria-label="${label}"><span>${I[icon]}</span></button>`
  const menu = ib('menu', 'Menu', 'menu', 'data-toggle')
  const back = `<button type="button" class="back"><span>${I.left}</span><span>Strength &amp; Mobility</span></button>`
  function head(o, title) {
    const ph = o.W < 600
    if (o.head === 'now') return `<div class="head-now">${ib('left', 'Back to the week')}<div class="line"><h3 class="serif"${o.view === 'ask' ? ' style="font-size:var(--ask-title)"' : ''}>${title}</h3>${o.view === 'ask' ? '<div class="seg"><span class="on">Document</span><span>Conversation</span></div>' : ''}</div></div>`
    const lead = `<div class="lead">${menu}${o.head === 'c' ? ib('left', 'Back to Strength & Mobility') : back}${ph && o.view === 'ask' ? ib('panel', 'Show history', 'end') : ''}</div>`
    return `<div class="band ${o.head === 'b' ? 'left' : ''}">${lead}<h3 class="serif">${title}</h3></div>`
  }
  const ANSWER = `<p>Here are the themes in your Strength &amp; Mobility tracker. They cover the weeks of 30 November to 21 December.</p><ul>${[['The plan has grown.', 'It began with three or four items: Back extensions, Push-ups, Hangs and Deep squats. By the week of 7 December it had ten, including Run, Bear crawls, Club swings and Crab diagonals. The load rose too. Push-ups went from ten reps to 12, then 15.'], ['Your core items are steady.', 'Push-ups met their goal in each of the last three weeks. Deep squats met theirs in the weeks of 30 November, 7 December and 14 December.'], ['Running has been regular.', 'You did three runs in the week of 7 December and four in the week of 14 December, all easy and marked great.'], ['Activity is front-loaded in the week.', 'In the week of 14 December, Monday and Tuesday had six marks each. The count fell to three a day by Friday and Saturday, and Sunday had none.'], ['Newer items get less attention.', 'Over the last two weeks, Crab diagonals, Sideways push-ups and Forward fold were mostly unmarked.']].map(([b, t]) => `<li><b>${b}</b> ${t}</li>`).join('')}</ul><p>This week is early, with one mark so far. A next step is to pick two or three of the newer items to focus on.</p>`
  const ask = (o) => `<div class="ask"><section class="hist"><div class="hh">History<span>${I.panel}</span></div><button type="button" class="btn"><span>${I.pen}</span>New conversation</button><p class="g">Today</p><p class="c on">what themes are you seeing in my recent activities?</p><p class="g">Earlier</p><p class="c">did i do more exercise this week?</p></section><div class="am">${head(o, 'Ask')}<div class="doc"><article class="turn"><p class="qn">what themes are you seeing in my recent activities?</p><div class="ans">${ANSWER}</div></article><div class="boxq"><div class="in"><div><label>Your question</label><div class="ta"></div></div><button type="button" class="btn ink"><span>${I.send}</span>Send</button><div class="ft"><b>29 questions left today</b><span>Answers come from an AI and can be wrong. They aren’t medical advice.</span></div></div></div></div></div></div>`
  const pb = (i, n, c = '') => `<button type="button" class="pb ${c}">${i ? `<span>${I[i]}</span>` : ''}${n}</button>`
  const prog = (o) => {
    const h = head(o, 'Programmes'), now = !o.compact && !o.fixed
    const row = (n, m, d) => `<div class="pg"><div><h4>${n}</h4><p class="m">${m}</p><p class="d">${d}</p></div><div class="acts">${pb('play', 'Preview and start', 'o')}${pb('pencil', 'Edit', now ? 'bug' : '')}${pb('copy', 'Duplicate')}${pb('trash', 'Remove')}</div></div>`
    if (o.view === 'add') return `<div class="pr">${o.head === 'now' ? '' : h}<div class="col">${o.head === 'now' ? h : ''}<div class="tabs"><span>Started</span><span>Library</span><span>Reference</span><span class="on">Add</span></div><div class="add">${pb('', 'Build a programme', now ? 'k bug full' : 'k')}<hr><h4>Programme JSON</h4><div class="ta"></div><p class="m">Paste a programme in the tracker-programme/1 format, or choose a file. Claude can add one for you through your connection.</p><div class="acts">${pb('copy', 'Choose file', 'o')}${pb('', 'Check and add', 'k')}</div></div></div></div>`
    return `<div class="pr">${o.head === 'now' ? '' : h}<div class="col">${o.head === 'now' ? h : ''}<div class="tabs"><span>Started</span><span class="on">Library</span><span>Reference</span><span>Add</span></div>${row('Beginner 5×5', 'Strength · 8 weeks · 5 activities', 'Three full-body sessions a week, adding weight each week, with a deload in weeks 4 and 8.')}${row('First 10 km', 'Cardio · 10 weeks · 3 activities', 'Two easy runs and one long run a week. The long run grows by about a kilometre at a time.')}</div></div>`
  }
  const it = (i, n, k = '', c = '') => `<div class="it ${c}"><span>${I[i]}</span><span>${n}</span>${k && `<kbd>${k}</kbd>`}</div>`
  const side = (o) => `<div class="scrim" data-toggle></div><nav class="side" aria-label="Menu">${ib('x', 'Close the menu', '', 'data-toggle')}<p class="cap">Go to</p>${it('home', 'Home', 'H')}${it('ask', 'Ask', 'C', o.view === 'ask' ? 'on' : '')}<p class="cap">Manage trackers</p>${it('layers', 'New tracker', 'T')}${it('library', 'Programmes library', 'P', o.view === 'prog' ? 'on' : '')}<div class="foot">${it('sliders', 'Settings', 'S')}${it('user', 'Profile')}</div></nav>`

  function mount(el, cfg) {
    const o = { W: 1440, H: 900, view: 'ask', head: 'a', wide: 'wide', compact: true, y: 0, ...cfg }
    const view = document.createElement('div'); view.className = 'view'
    const fs = document.createElement('div')
    const u = Math.max(0.75, Math.min(o.W / 1280, o.H / 800, 1.6))
    const draw = () => {
      fs.className = `fs ${o.W < 600 ? 'ph' : ''} ${o.view === 'ask' ? o.wide : ''} ${o.compact ? 'compact' : ''}`
      fs.style.cssText = `--u:${u}px`
      fs.innerHTML = (o.view === 'ask' ? ask(o) : prog(o)) + (o.side ? side(o) : '')
      const sc = fs.querySelector('.am'); if (sc && o.y) sc.scrollTop = o.y
    }
    const fit = () => { const k = Math.min(1, el.clientWidth / (o.W + 2)); view.style.cssText = `width:${o.W}px;height:${o.H}px;transform:scale(${k})`; el.style.height = `${(o.H + 2) * k}px` }
    view.append(fs); el.replaceChildren(view); fit(); draw()
    fs.addEventListener('click', (e) => { if (e.target.closest('[data-toggle]')) { o.side = !o.side; draw() } })
    new ResizeObserver(fit).observe(el)
  }

  const LIST = [
    ['This tracker', [['Add an activity', 'A'], ['Edit plan, or save', 'E'], ['Delete tracker', 'D']], 1],
    ['The week', [['Previous week', '←'], ['Next week', '→'], ['Mark the day in focus', 'Enter', 'Space'], ['Take a mark back', 'Backspace'], ['Full screen', 'F']], 1],
    ['Go to', [['Home, your first tracker', 'H'], ['Menu', 'M', 'Q'], ['Ask', 'C'], ['New tracker', 'T'], ['Programmes library', 'P'], ['Settings', 'S'], ['Labs, in Settings', 'L']]],
    ['Anywhere', [['Back', 'B'], ['Close, or go back', 'Esc'], ['Close what’s open', 'Q', 'X'], ['Keyboard shortcuts', '?']]],
  ]
  const keys = (mode) => `<h3>Keyboard shortcuts</h3><div class="cols">${LIST.filter((g) => mode !== 'hide' || !g[2]).map(([t, rows, week]) => `<section class="${mode === 'grey' && week ? 'off' : ''}"><h4>${t}${mode === 'grey' && week ? ' <small>· on a tracker only</small>' : ''}</h4>${rows.map(([n, ...k]) => `<div class="r"><span>${n}</span><span class="k">${k.map((x) => `<kbd>${x}</kbd>`).join('or')}</span></div>`).join('')}</section>`).join('')}</div>`
  addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg))
    for (const el of document.querySelectorAll('.keys[data-mode]')) el.innerHTML = keys(el.dataset.mode)
  })
})()

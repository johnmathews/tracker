// Settings and Profile as modals over the week: the windows, drawn from one description each.
// Built on the drawing code of 261217-modals-and-fields; Settings' tabs are the SettingsPage
// card's own markup (settings-card.js), Connections the ConnectionsSection card's listed state.
//
// SP.mount(el, cfg) draws one window into `el` (a .device) at its real size, scaled down to the
// element's width. cfg:
//   shape    'laptop' (1440 × 900, u = 1.125) | 'phone' (390 × 844, folded)
//   dialog   null | 'settings' | 'profile' | 'settings-page' | 'profile-page' (today's pages)
//   tab      Settings' open tab: 'look' | 'daily' | 'data' | 'conn' | 'labs'
//   q1       Settings on a laptop: 'a' the activity modal's width, tabs in a row, a fixed height |
//            'b' wider, the tabs down the left
//   q2       on a phone: 'a' a full-screen sheet with × | 'b' a page, as today
//   q3       Profile on a laptop: 'a' narrow, as tall as its content | 'b' Settings' size
//   menu     the bar's Profile menu open, the pointer on Profile
//   confirm  Sign out's question open over Profile
//   focus    'settings' | 'profile': the focus ring on that bar action (after Esc or ×)
//   scroll   how far the body is scrolled, in pixels
//   live     presses work (try.html): the bar's Settings and Profile, the menu, ×, Esc and the
//            scrim, Sign out and Cancel. The tabs, segments, choices and switches work everywhere.
//
// After drawing, a dialog is measured: el.dataset.need is the height its body's content needs,
// el.dataset.avail the body's height, el.dataset.dlg the dialog's; a 'measured' event follows.
// Today is Friday 18 December 2026, Week 51. Nothing here is the app's code.
;(() => {
  const ic = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  // Lucide's shapes.
  const I = {
    edit: ic('<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>'),
    plus: ic('<path d="M5 12h14"/><path d="M12 5v14"/>'),
    left: ic('<path d="m15 18-6-6 6-6"/>'),
    right: ic('<path d="m9 18 6-6-6-6"/>'),
    back: ic('<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>'),
    x: ic('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    trash: ic('<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
    ask: ic('<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>'),
    gear: ic('<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'),
    cal: ic('<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h8M8 18h5"/>'),
    print: ic('<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>'),
    full: ic('<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>'),
    user: ic('<path d="M17.925 20.056a6 6 0 0 0-11.851.001"/><circle cx="12" cy="11" r="4"/><circle cx="12" cy="12" r="10"/>'),
    userRound: ic('<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>'),
    logout: ic('<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>'),
    down: ic('<path d="m6 9 6 6 6-6"/>'),
    grip: ic('<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>'),
    copy: ic('<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>'),
  }
  const BOX = `<svg class="bxsvg" viewBox="-4.8 -4.8 45.6 45.6" aria-hidden="true"><path d="M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z"/></svg>`
  const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const SIZE = { laptop: [1440, 900], phone: [390, 844] }
  const TABS = [['look', 'Appearance'], ['daily', 'Daily goal'], ['data', 'Your data'], ['conn', 'Connections'], ['labs', 'Labs']]

  // Strength, Week 51: each row's sets a day and the sets counted Mon to Fri.
  const ROWS = [
    { name: 'Upper body', group: 'Push-ups · Pull-ups', chips: [], sets: 2, n: [2, 1, 1, 1, 2] },
    { name: 'Squats', chips: ['3 × 15', '16 kg'], sets: 3, n: [3, 3, 3, 0, 3] },
    { name: 'Plank', chips: ['3 × 45 s'], sets: 3, n: [3, 2, 0, 3, 0] },
    { name: 'Kettlebell halos', chips: ['8 each side', '12 kg'], sets: 2, n: [0, 0, 2, 0, 2] },
    { name: 'Walking lunges', chips: ['3 × 20 steps'], sets: 3, n: [0, 2, 0, 3, 0] },
    { name: 'Park run', chips: ['Run'], sets: 3, n: [0, 3, 0, 0, 0] },
  ]
  const tilt = (r, d) => ((r * 37 + d * 17 + 5) % 15) - 7

  function box(row, ri, d) {
    const c = row.n[d] || 0
    const fill = c ? `<span class="fill" style="--t:${tilt(ri, d)}deg"></span><b>${c}</b>` : ''
    return `<span class="bx"${c ? ` data-m="${c >= row.sets ? 'g' : 'p'}"` : ''}>${fill}${BOX}</span>`
  }
  function nameLine(row) {
    const nm = `<span class="nm">${row.name}${row.group ? `<span class="chev">${I.down}</span>` : ''}</span>`
    if (row.group) return `${nm}<span class="sub">${row.group}</span>`
    return nm + row.chips.map((c) => `<span class="chip">${c}</span>`).join('')
  }
  /** An IconButton, named for a screen reader. */
  function ib(icon, label, opt = {}) {
    const attrs = [opt.act ? `data-act="${opt.act}"` : '', opt.focus ? 'data-focus' : ''].join(' ')
    return `<button type="button" class="ib ${opt.cls || ''}" ${attrs} aria-label="${label}">${icon}</button>`
  }

  /* ---- Edit plan: the bar in view (Header card), then Strength's WeekGrid with its grips. ---- */
  function bar(o) {
    const acts = [
      [I.ask, 'Ask'], [I.plus, 'Add tracker'], [I.trash, 'Delete tracker'], [I.gear, 'Settings', 'settings'],
      [I.cal, 'Programmes'], [I.print, 'Print…'], [I.full, 'Full screen'], [I.user, 'Profile', 'profile-menu'],
    ].map(([i, n, act]) => {
      const a = act ? ` data-act="${act}"` : ''
      const menu = act === 'profile-menu' ? ` aria-haspopup="menu" aria-expanded="${o.menu}"` : ''
      const focus = (act === 'settings' && o.focus === 'settings') || (act === 'profile-menu' && o.focus === 'profile') ? ' data-focus' : ''
      return `<span class="act" role="button" tabindex="0"${a}${menu}${focus}>${i}<span>${n}</span></span>`
    }).join('')
    const tog = ib(I.edit, 'Edit plan', { cls: 'tog' })
    const wk = `<nav class="wk" aria-label="Week"><span class="arr">${I.left}</span><b>Week 51</b><span class="arr">${I.right}</span></nav>`
    return `<header class="bar">${tog}${wk}<div class="acts">${acts}</div></header>`
  }
  function editPlan(o) {
    const heads = `<div class="corner"></div>` + DAY.map((d) => `<div class="hd">${d}</div>`).join('')
    const body = ROWS.map((row, ri) => `<div class="lrow"><div class="nmc"><span class="grip">${I.grip}</span><div class="nmw">${nameLine(row)}</div></div>${DAY.map((_, d) => `<div class="c">${box(row, ri, d)}</div>`).join('')}</div>`).join('')
    return `${bar(o)}<div class="sec"><div class="shead"><h2 class="stitle">Strength</h2></div><div class="grid"><div class="lhead">${heads}</div>${body}</div></div>`
  }
  function menu() {
    return `<div class="menu" role="menu" aria-label="Profile"><p class="who"><span class="c">Signed in as</span><span class="e">alex@example.com</span></p>
      <ul><li class="item" role="menuitem" data-act="profile" data-highlighted>${I.userRound}Profile</li><li class="item" role="menuitem" data-act="signout-menu">${I.logout}Sign out</li></ul></div>`
  }

  /* ---- Settings: the tabs, and each tab's part (the SettingsPage card's markup). ---- */
  const btnSvg = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`
  // ConnectionsSection's listed state (its card), with no banner.
  const CONN = `<section><h2 class="title-2">Connections</h2><div class="body-col">
    <p class="lede">Let Claude or ChatGPT read your weeks and, if you allow it, mark days and edit your plans.</p>
    <div class="copy"><code>https://tracker.itsa-pizza.com/api/mcp</code><button type="button" class="btn">${btnSvg('<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>')}Copy</button></div>
    <div class="how">
      <p><b>Claude (claude.ai, desktop and phone):</b> in Claude’s Settings › Connectors, choose Add custom connector and paste this address. Claude opens this page to ask for your password.</p>
      <p><b>Claude Code:</b> run <code>claude mcp add --transport http tracker https://tracker.itsa-pizza.com/api/mcp</code>, then <code>/mcp</code> to sign in. Or use a token below.</p>
      <p><b>ChatGPT (on the web):</b> in ChatGPT’s Plugins, choose + then Add custom MCP server, paste this address and choose OAuth. ChatGPT opens this page to ask for your password.</p>
    </div>
    <div class="cgroup"><h3>Apps</h3><ul>
      <li><div class="what"><span class="nm2">Claude <span class="host">· claude.ai</span></span><span class="facts">Read and change · connected 3 Nov at 14:02 · last used today at 14:05 · ends 1 Feb</span></div><button type="button" class="btn">Remove</button></li>
      <li><div class="what"><span class="nm2">Claude Code <span class="host">· claude.ai</span></span><span class="facts">Read only · connected 28 Oct at 09:12 · last used yesterday · ends 26 Jan</span></div><button type="button" class="btn">Remove</button></li>
    </ul></div>
    <div class="cgroup"><h3>Tokens</h3><p class="lede">For Claude Code, Claude Desktop and scripts. A token works until you remove it.</p><ul>
      <li><div class="what"><span class="nm2">Laptop</span><span class="facts"><span class="mono">trk_Xq7mPa2L…</span> · Read and change · created 24 Oct · last used 2 Nov</span></div><button type="button" class="btn">Remove</button></li>
      <li><div class="what"><span class="nm2">Weekly report script</span><span class="facts"><span class="mono">trk_b9RkT0wc…</span> · Read only · created 30 Oct · never used</span></div><button type="button" class="btn">Remove</button></li>
    </ul><div class="btns"><button type="button" class="btn">${btnSvg('<path d="M5 12h14"/><path d="M12 5v14"/>')}Create token</button></div></div>
  </div></section>`
  function part(tab) {
    if (tab === 'conn') return CONN
    return (window.SETTINGS_PANELS || {})[tab] || ''
  }
  function tabs(o, vertical) {
    const b = TABS.map(([k, n]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === o.tab}" tabindex="${k === o.tab ? 0 : -1}">${n}</button>`).join('')
    return `<div class="tabs${vertical ? ' v' : ''}" role="tablist" aria-label="Settings"${vertical ? ' aria-orientation="vertical"' : ''}>${b}</div>`
  }
  const head = (title) => `<div class="m-head"><h2 class="m-title">${title}</h2>${ib(I.x, 'Close', { cls: 'close', act: 'close' })}</div>`
  const tabpanel = (o) => `<div class="m-body sp" role="tabpanel" aria-label="${TABS.find(([k]) => k === o.tab)[1]}" tabindex="0">${part(o.tab)}</div>`

  function settings(o) {
    if (o.shape === 'phone') {
      if (o.q2 === 'b') return settingsPage(o)
      return `<div class="sheet set-a" role="dialog" aria-modal="true" aria-label="Settings">${head('Settings')}<div class="tabbar">${tabs(o)}</div>${tabpanel(o)}</div>`
    }
    if (o.q1 === 'b') {
      return `<div class="scrim" data-act="scrim"></div><div class="dlg set-b" role="dialog" aria-modal="true" aria-label="Settings">${head('Settings')}<div class="split"><div class="sidelist">${tabs(o, true)}</div>${tabpanel(o)}</div></div>`
    }
    return `<div class="scrim" data-act="scrim"></div><div class="dlg set-a" role="dialog" aria-modal="true" aria-label="Settings">${head('Settings')}<div class="tabbar">${tabs(o)}</div>${tabpanel(o)}</div>`
  }
  function backArrow() {
    return ib(I.back, 'Back to the week', { cls: 'back' })
  }
  function settingsPage(o) {
    return `<main class="page"><div class="col">${backArrow()}<h1>Settings</h1>${tabs(o)}<div class="sp" role="tabpanel">${part(o.tab)}</div></div></main>`
  }

  /* ---- Profile (the ProfilePage card's sections). ---- */
  function profileParts() {
    const area = (label, text, hint) => `<div class="tfield"><label>${label}</label><textarea rows="4" maxlength="1000">${text}</textarea><p class="hint">${hint}</p></div>`
    return `<section><h2>Account</h2><div class="row"><p class="who">Signed in as <span>alex@example.com</span></p><button type="button" class="btn" data-act="signout">${btnSvg('<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>')}Sign out</button></div></section>
      <section><h2>Your goals</h2>${area('What you’re working towards', 'Run 5 km in under 25 minutes by March. Keep two strength days a week. Eat more protein at breakfast.', 'Ask and your connected apps read this. Nothing else does.')}</section>
      <section><h2>Your limits</h2>${area('What you have to work around', 'Left knee: no jumping and no deep squats. Dumbbells up to 20 kg at home; the gym only on Saturdays. 40 minutes on weekdays. Vegetarian.', 'Injuries, equipment, time and food. Ask and your connected apps read this too.')}</section>`
  }
  function profile(o) {
    if (o.shape === 'phone') {
      if (o.q2 === 'b') return profilePage()
      return `<div class="sheet prof-a" role="dialog" aria-modal="true" aria-label="Profile">${head('Profile')}<div class="m-body pp">${profileParts()}</div></div>`
    }
    const cls = o.q3 === 'b' ? 'prof-b' : 'prof-a fit'
    return `<div class="scrim" data-act="scrim"></div><div class="dlg ${cls}" role="dialog" aria-modal="true" aria-label="Profile">${head('Profile')}<div class="m-body pp">${profileParts()}</div></div>`
  }
  function profilePage() {
    return `<main class="page prof"><div class="col">${backArrow()}<h1>Profile</h1><div class="pp">${profileParts()}</div></div></main>`
  }
  function confirm() {
    return `<div class="scrim over" data-act="cancel"></div><div class="confirm" role="alertdialog" aria-modal="true" aria-label="Sign out now?"><h2>Sign out now?</h2>
      <p>Two changes on this device haven’t reached the server yet. Signing out now loses them.</p>
      <div class="actions"><button type="button" class="btn" data-act="cancel">Cancel</button><button type="button" class="btn primary">Sign out</button></div></div>`
  }

  function draw(o) {
    const phone = o.shape === 'phone'
    let top = ''
    if (o.dialog === 'settings') top = settings(o)
    else if (o.dialog === 'profile') top = profile(o)
    else if (o.dialog === 'settings-page') return settingsPage(o)
    else if (o.dialog === 'profile-page') return profilePage()
    if (phone) {
      if (!top) return `<div class="stand"><button type="button" class="btn" data-act="settings">Open Settings</button><button type="button" class="btn" data-act="profile">Open Profile</button></div>`
      return top + (o.confirm ? confirm() : '')
    }
    return `${editPlan(o)}${o.menu ? menu() : ''}${top}${o.confirm ? confirm() : ''}`
  }

  const DEFAULTS = { shape: 'laptop', dialog: 'settings', tab: 'look', q1: 'a', q2: 'a', q3: 'a', menu: false, confirm: false, focus: null, scroll: 0, live: false }

  function measure(el, fs) {
    const dlg = fs.querySelector('.dlg, .sheet')
    const body = dlg?.querySelector('.m-body')
    if (!body) return
    // What the content needs: from the body's top to its last child's foot, with the body's own
    // padding below it, at the window's real size (the frame is scaled on the page).
    const box = body.getBoundingClientRect()
    const s = box.height / body.offsetHeight || 1
    const foot = Math.max(...[...body.children].map((k) => k.getBoundingClientRect().bottom))
    const need = Math.round((foot - box.top) / s + body.scrollTop + parseFloat(getComputedStyle(body).paddingBottom))
    const avail = Math.round(body.clientHeight)
    Object.assign(el.dataset, { need, avail, dlg: Math.round(dlg.offsetHeight) })
    el.dispatchEvent(new CustomEvent('measured', { detail: { need, avail, dlg: Math.round(dlg.offsetHeight), tab: fs.__o.tab } }))
  }

  function mount(el, cfg) {
    const o = { ...DEFAULTS, ...cfg }
    const [w, h] = SIZE[o.shape]
    const fs = document.createElement('div')
    fs.className = 'fs'
    fs.dataset.shape = o.shape
    fs.style.width = `${w}px`
    fs.style.height = `${h}px`
    fs.innerHTML = draw(o)
    fs.__o = o
    el.replaceChildren(fs)
    el.__cfg = { ...cfg }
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
    const after = () => {
      if (!fs.isConnected) return
      const body = fs.querySelector('.m-body, .page')
      if (body && o.scroll) body.scrollTop = o.scroll
      measure(el, fs)
    }
    if (document.fonts?.ready) document.fonts.ready.then(after)
    else after()
    setTimeout(after, 600)
    wire(el, fs, o)
  }

  /** Presses. The tabs, segments, choices and switches work in every frame; the rest in try.html. */
  function wire(el, fs, o) {
    const again = (patch) => mount(el, { ...el.__cfg, ...patch })
    fs.addEventListener('click', (ev) => {
      const tab = ev.target.closest('[data-tab]')
      if (tab) return again({ tab: tab.dataset.tab, scroll: 0 })
      const seg = ev.target.closest('.seg button')
      if (seg) {
        for (const b of seg.parentElement.children) b.setAttribute('aria-pressed', String(b === seg))
        return
      }
      const choice = ev.target.closest('.choice')
      if (choice) {
        for (const b of choice.parentElement.children) b.setAttribute('aria-checked', String(b === choice))
        return
      }
      const sw = ev.target.closest('.switch')
      if (sw) return sw.setAttribute('aria-checked', String(sw.getAttribute('aria-checked') !== 'true'))
      if (!o.live) return
      const act = ev.target.closest('[data-act]')?.dataset.act
      if (act === 'settings') again({ dialog: 'settings', menu: false, focus: null, tab: 'look', scroll: 0 })
      else if (act === 'profile-menu') again({ menu: !o.menu, focus: null })
      else if (act === 'profile') again({ dialog: 'profile', menu: false, focus: null })
      else if (act === 'signout' || act === 'signout-menu') again({ confirm: true, menu: false })
      else if (act === 'cancel') again({ confirm: false })
      else if (act === 'close' || act === 'scrim') again({ dialog: null, focus: o.dialog === 'profile' ? 'profile' : 'settings' })
    })
    fs.addEventListener('keydown', (ev) => {
      const tab = ev.target.closest('[role="tab"]')
      if (!tab || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(ev.key)) return
      ev.preventDefault()
      const keys = TABS.map(([k]) => k)
      const i = keys.indexOf(tab.dataset.tab)
      const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[ev.key]
      const next = ev.key === 'Home' ? 0 : ev.key === 'End' ? keys.length - 1 : (i + step + keys.length) % keys.length
      again({ tab: keys[next], scroll: 0 })
      el.querySelector(`[data-tab="${keys[next]}"]`)?.focus()
    })
  }

  // Escape in try.html: the question first, then the menu, then the dialog, back to the week with
  // the focus ring on the bar's button that opened it.
  addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape') return
    for (const el of document.querySelectorAll('.device')) {
      const c = el.__cfg
      if (!c?.live) continue
      if (c.confirm) mount(el, { ...c, confirm: false })
      else if (c.menu) mount(el, { ...c, menu: false, focus: 'profile' })
      else if (c.dialog) mount(el, { ...c, dialog: null, focus: c.dialog === 'profile' ? 'profile' : 'settings' })
    }
  })

  window.SP = { mount }
  addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('.device[data-cfg]')) mount(el, JSON.parse(el.dataset.cfg))
  })
})()

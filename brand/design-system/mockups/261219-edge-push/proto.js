// Edge push: a live prototype of the week's three trackers as screens, and of how the page moves
// from one to the next with a mouse wheel, a trackpad and a finger.
//
// EP.mount(host, cfg) draws the week band and three trackers into `host`:
//   cfg.doc   true: into the page itself, which scrolls (try.html, as the app's page does);
//             false: into a frame cfg.w × cfg.h px that scrolls inside, scaled to host's width.
//   cfg.mode  'today' (screenSprint.ts as it is, simplified) or 'a' (edge push, no hint: decided)
//   cfg.fit   true: a tracker that fits the window needs the push too (decided; reverses K95)
//   cfg.wheelShare, cfg.clicks, cfg.touchShare, cfg.resetMs   the edge push's constants
//   cfg.demo  { pull } starts at the tall tracker's foot with a finger's pull of that many px
//             held there (the still pictures); {} just at the foot
// The two rules (John, 2026-12-19): a scroll that scrolls a tracker never also moves on, and a
// scroll that moves on never also scrolls the tracker it lands on.
//   cfg.onState(state)   told what the page is doing, for try.html's read-out
// It returns { set(cfg), at(where), state() }.
//
// The data: Week 51, 14–20 December 2026; today is Saturday 19 December. Strength & Mobility has
// John's eight rows and seven more, so it runs past the window; Eating & Drinking has three rows;
// Cardio six. Nothing here is the app's code: the paging follows src/composables/screenSprint.ts.
;(() => {
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const DATE = [14, 15, 16, 17, 18, 19, 20]
  const TODAY = 5
  // n: the count on each day from Monday (null for none). A run's number is its days of recovery.
  const TRACKERS = [
    {
      name: 'Strength & Mobility',
      rows: [
        { name: 'Forward fold', pills: ['2 × 3 min'], sets: 2, n: [2, 2, null, 2, 1, 2] },
        { name: 'Back extensions', pills: ['3 × 2 min'], sets: 3, note: '15x head on the chair', n: [3, 3, 2, null, 3] },
        { name: 'Push Ups', pills: ['2 × 15'], sets: 2, n: [2, 2, 2, null, 2, 1] },
        { name: 'Hangs', pills: ['2 × 45 s'], sets: 2, n: [2, 2, null, 2] },
        { name: 'Run', pills: ['Run'], run: true, n: [2, null, null, 1] },
        { name: 'Deep Squats', pills: ['2 × 2 min'], sets: 2, n: [1, 2, 1, 1, 2] },
        { name: 'sideways pushups', pills: ['1 × 1'], sets: 1, n: [] },
        { name: 'Crab Diagonals', pills: ['3 × 12'], sets: 3, note: 'Opposite hand and foot touches.', n: [null, 3, null, 2] },
        { name: 'Bear Crawls', pills: ['2 × 10 steps'], sets: 2, note: 'Forwards & Backwards', n: [null, null, 2] },
        { name: 'Club swings', pills: ['3 × 12 each side', '5 kg'], sets: 3, n: [null, null, null, 1] },
        { name: 'Kettlebell halos', pills: ['3 × 10', '12 kg'], sets: 3, n: [3, null, 2] },
        { name: 'Dead bugs', pills: ['3 × 8'], sets: 3, n: [null, 3, null, 3] },
        { name: 'Wall sit', pills: ['3 × 40 s'], sets: 3, n: [3, null, 3] },
        { name: 'Cat cow', pills: ['2 × 10'], sets: 2, n: [2, 2, 2, 2, 2] },
        { name: 'Glute bridges', pills: ['3 × 12'], sets: 3, n: [null, 3, null, 1] },
      ],
    },
    {
      name: 'Eating & Drinking',
      rows: [
        { name: 'Water', pills: [], sets: 8, n: [8, 6, 8, 7, 8, 5] },
        { name: 'Vegetables', pills: [], sets: 3, n: [3, 2, 3, 3, 1, 2] },
        { name: 'Fruit', pills: [], sets: 2, n: [2, 1, 2, 2, 2, 1] },
      ],
    },
    {
      name: 'Cardio',
      rows: [
        { name: 'Easy run', pills: ['30 min', '5 km'], sets: 1, plain: true, n: [1, null, null, 1, null, 1] },
        { name: 'Bike', pills: ['45 min', '20 km'], sets: 1, plain: true, n: [null, 1] },
        { name: 'Swim', pills: ['30 min', '1 km'], sets: 1, plain: true, n: [null, null, 1] },
        { name: 'Rowing', pills: ['20 min', '4 km'], sets: 1, plain: true, n: [null, null, null, null, 1] },
        { name: 'Walk', pills: ['60 min', '5 km'], sets: 1, plain: true, n: [1, 1, null, 1, 1, 1] },
        { name: 'Skipping', pills: ['10 min'], sets: 1, plain: true, n: [] },
      ],
    },
  ]

  // ---- Today's constants (screenSprint.ts) ----------------------------------------------------
  const REST_MS = 120
  const STEP_SHARE = 0.04
  const MIN_STEP_PX = 16
  const SPRINT_MS = 260
  const WHEEL_MS = 150
  const CLICK_GAP_MS = 100
  const MIN_STEP_MS = 8
  const STOP_SHARE = 0.8
  const TURN_SHARE = 0.2
  const SLOW_SPEED = 0.3
  const SPEED_MS = 100
  // ---- Edge push's ---------------------------------------------------------------------------
  const DEFAULTS = { wheelShare: 0.3, clicks: 4, touchShare: 0.4, resetMs: 650 }
  // A mouse wheel's click: a step in lines (deltaMode 1, Firefox), or one of 50px or more after
  // 100ms (CLICK_GAP_MS) of silence. A trackpad's steps come every frame and are smaller.
  const CLICK_PX = 50

  /** MomentumWatch, as in screenSprint.ts (K95, K96): tells a new push from a push's momentum. */
  class MomentumWatch {
    constructor() { this.prev = 0; this.reset() }
    reset() { this.peak = 0; this.low = Infinity; this.armed = false; this.rising = 0 }
    next(size, gap) {
      const prev = this.prev
      this.prev = size
      if (gap >= CLICK_GAP_MS && (size >= 10 || (size >= 4 && size > prev * 1.5))) return true
      const speed = size / Math.max(gap, MIN_STEP_MS)
      this.peak = Math.max(this.peak, speed)
      if (!this.armed) {
        if (speed < this.peak * 0.7) { this.armed = true; this.low = speed }
        return false
      }
      if (speed < this.low) { this.low = speed; this.rising = 0; return false }
      if (speed >= Math.max(this.low * 1.6, this.low + 6 / 16)) return ++this.rising >= 2
      this.rising = 0
      return false
    }
  }

  /** Where a tall tracker's touch stops go (K101): every 80% of the window, and at its foot. */
  function stopOffsets(height, room) {
    const over = Math.round(height - room)
    if (over <= 1) return []
    const step = Math.max(1, Math.round(room * STOP_SHARE))
    const stops = []
    for (let at = step; at < over - step / 4; at += step) stops.push(at)
    stops.push(over)
    return stops
  }

  /** A finger's pull past the edge, damped like iOS's own bounce: never more than the room. */
  const rubber = (pull, room) => room * (1 - 1 / ((pull * 0.55) / room + 1))

  // ---- Drawing -------------------------------------------------------------------------------
  const ic = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`
  const I = {
    gear: ic('<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'),
    plus: ic('<path d="M5 12h14"/><path d="M12 5v14"/>'),
    work: ic('<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>'),
    down: ic('<path d="m6 9 6 6 6-6"/>'),
    up: ic('<path d="m18 15-6-6-6 6"/>'),
  }
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

  // Each box its own scribble (K203), decided by the row and the day alone.
  function vary(seed) {
    let h = 2166136261
    for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
    const r = (k) => ((h >>> k) & 255) / 255
    const turn = (h & 3) * 90, flip = h & 4 ? -1 : 1
    const tilt = (r(3) * 14 - 7).toFixed(1), dx = (r(11) * 5.6 - 2.8).toFixed(1), dy = (r(19) * 5.6 - 2.8).toFixed(1)
    const s = (0.95 + r(24) * 0.1).toFixed(3)
    return `rotate(${turn}deg) scaleX(${flip}) rotate(${tilt}deg) translate(${dx}%, ${dy}%) scale(${s})`
  }

  function box(row, d) {
    const c = row.n[d] ?? null
    const pen = c == null ? '' : row.run || c >= row.sets ? 'great' : 'partial'
    const text = c == null || row.plain ? '' : String(c)
    const day = `${LONG[d]} ${DATE[d]} December${d === TODAY ? ', today' : ''}`
    return `<div class="c" role="gridcell"><button type="button" class="mk"${pen ? ` data-pen="${pen}"` : ''}
      style="--vary:${vary(row.name + '|' + d)}" aria-pressed="${c != null}"${d === TODAY ? ' aria-current="date"' : ''}
      aria-label="${esc(row.name)}, ${day}">${text ? `<b aria-hidden="true">${text}</b>` : ''}</button></div>`
  }

  function section(t, i) {
    const prev = TRACKERS[i - 1], next = TRACKERS[i + 1]
    const notes = t.rows.some((r) => r.note)
    const heads = DAYS.map((d, k) => `<div class="hd" role="columnheader"${k === TODAY ? ' aria-current="date"' : ''}>${d}</div>`).join('')
    const rows = t.rows.map((r) => `<div class="row" role="row"><div class="nmc" role="rowheader"><div class="nl"><span class="nm">${esc(r.name)}</span><span class="pills">${r.pills
      .map((p) => `<span class="pill">${esc(p)}</span>`).join('')}</span></div>${notes ? `<span class="note">${esc(r.note || '')}</span>` : ''}</div>${DAYS.map((_, d) => box(r, d)).join('')}</div>`).join('')
    return `<section class="sec" data-i="${i}" style="--rows:${t.rows.length}"${notes ? ' data-notes' : ''} aria-labelledby="ep-h-${i}">
      <div class="top-mark" aria-hidden="true"></div>
      <div class="shead"><h2 id="ep-h-${i}">${esc(t.name)}</h2>${prev ? `<button type="button" class="ib back" aria-label="Back to ${esc(prev.name)}">${I.up}</button>` : ''}</div>
      <div class="grid" role="grid" aria-label="${esc(t.name)}, week 51">
        <div class="hrow" role="row"><span class="corner"></span>${heads}</div>${rows}
      </div>
      <div class="spacer"></div>
      <div class="foot">${next ? `<button type="button" class="ib go" aria-label="Go to ${esc(next.name)}">${I.down}</button>` : ''}</div>
    </section>`
  }

  function draw() {
    return `<header class="band">
        <div class="ends l"><button type="button" class="ib" aria-label="Edit plan">${I.gear}</button><button type="button" class="ib" aria-label="Add exercise">${I.plus}</button></div>
        <h1>Week 51</h1>
        <div class="ends r"><button type="button" class="ib" aria-label="Work">${I.work}</button></div>
      </header>${TRACKERS.map(section).join('')}`
  }

  // The name column fits the widest name line (261218-week-rows, question 5 A).
  function fitNames(ep) {
    let widest = 0
    for (const nl of ep.querySelectorAll('.nl')) {
      const kids = [...nl.children]
      const gap = parseFloat(getComputedStyle(nl).columnGap) || 0
      widest = Math.max(widest, kids.reduce((sum, k) => sum + k.scrollWidth + 1, 0) + gap * (kids.length - 1))
    }
    const pad = parseFloat(getComputedStyle(ep.querySelector('.nmc')).paddingRight) || 0
    ep.style.setProperty('--name-fit', Math.ceil(widest + pad) + 'px')
  }

  // ---- The page ------------------------------------------------------------------------------
  function mount(host, cfg) {
    const o = { mode: 'a', fit: true, ...DEFAULTS, doc: false, w: 1280, h: 800, demo: null, onState: null, ...cfg }
    let ep, scroller, evt, snapEl, fs = null, scale = 1
    if (o.doc) {
      ep = document.createElement('div')
      host.replaceChildren(ep)
      scroller = document.scrollingElement
      evt = window
      snapEl = document.documentElement
    } else {
      fs = document.createElement('div')
      fs.className = 'fs'
      fs.style.width = o.w + 'px'
      fs.style.height = o.h + 'px'
      scroller = document.createElement('div')
      scroller.className = 'scr'
      ep = document.createElement('div')
      scroller.append(ep)
      fs.append(scroller)
      host.replaceChildren(fs)
      evt = scroller
      snapEl = scroller
    }
    ep.className = 'ep'
    ep.innerHTML = draw()
    const band = ep.querySelector('.band')
    const secs = [...ep.querySelectorAll('.sec')]

    const top = () => (o.doc ? window.scrollY : scroller.scrollTop)
    const setTop = (y) => (o.doc ? window.scrollTo({ top: y, behavior: 'instant' }) : (scroller.scrollTop = y))
    const viewW = () => (o.doc ? document.documentElement.clientWidth : o.w)
    const viewH = () => (o.doc ? window.innerHeight : o.h)
    const maxTop = () => scroller.scrollHeight - viewH()
    const touchy = () => matchMedia('(hover: none) and (pointer: coarse)').matches
    // The sprint and the spring back follow the device, as in the app (K45).
    const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
    const motion = () => !still()
    const stepPx = () => Math.max(MIN_STEP_PX, viewH() * STEP_SHARE)
    
    /** Each tracker's place: `rest` where its top meets the band, `foot` where its foot meets the window's. */
    function geo() {
      const b = band.offsetHeight, H = viewH(), room = H - b
      let rest = 0
      const list = secs.map((el, i) => {
        const h = el.offsetHeight
        const s = { el, i, rest, h, foot: rest + Math.max(0, h - room), tall: h - room > 1 }
        rest += h
        return s
      })
      return { band: b, H, room, secs: list }
    }
    const cur = (g, y) => g.secs.reduce((at, s) => (s.rest <= y + 1 ? s.i : at), 0)
    const holds = (s) => o.mode !== 'today' && (s.tall || o.fit)

    function size() {
      ep.style.setProperty('--W', viewW() + 'px')
      ep.style.setProperty('--H', viewH() + 'px')
      const W = viewW(), H = viewH()
      ep.toggleAttribute('data-fold', (H > W && W < 1000) || W < 760)
      ep.toggleAttribute('data-motion', motion())
      fitNames(ep)
      const g = geo()
      snapEl.style.setProperty('--band-px', g.band + 'px')
      // A tall tracker's touch stops (K101).
      for (const s of g.secs) {
        s.el.querySelectorAll('.stop').forEach((x) => x.remove())
        for (const at of stopOffsets(s.h, g.room)) {
          const m = document.createElement('div')
          m.className = 'stop'
          m.style.top = at + 'px'
          m.setAttribute('aria-hidden', 'true')
          s.el.append(m)
        }
      }
      snapEl.classList.toggle('snaps', touchy())
      if (fs) fit()
    }
    function fit() {
      scale = host.clientWidth / o.w || 1
      fs.style.transform = `scale(${scale})`
      host.style.height = o.h * scale + 'px'
    }

    // ---- Sprints (K45) and the wrap round (K92) ----------------------------------------------
    let frame = 0
    let landing = null
    let wrapping = null
    let heading = 0
    const sprinting = () => landing !== null || wrapping !== null
    const snapOff = () => snapEl.classList.add('snap-off')
    const snapOn = () => snapEl.classList.remove('snap-off')

    function halt() {
      cancelAnimationFrame(frame)
      if (landing) { landing = null; snapOn() }
    }
    function sprintTo(y, done) {
      halt()
      heading = y > top() ? 1 : y < top() ? -1 : 0
      snapOff()
      if (still()) { setTop(y); snapOn(); done?.(); return }
      const from = top(), t0 = performance.now()
      landing = () => { landing = null; snapOn(); done?.() }
      const step = (now) => {
        const k = Math.min(1, Math.max(0, (now - t0) / SPRINT_MS))
        setTop(from + (y - from) * (1 - (1 - k) ** 3))
        if (k < 1) frame = requestAnimationFrame(step)
        else landing?.()
      }
      frame = requestAnimationFrame(step)
    }
    /** Past an end: the first tracker comes up from below, or the last down from above (K92). */
    function wrap(way) {
      halt()
      const g = geo()
      const y = way > 0 ? 0 : g.secs.at(-1).foot
      heading = way
      snapOff()
      setShift(0)
      setTop(y)
      if (still()) { snapOn(); landed(); return }
      const anims = secs.map((el) => el.animate([{ translate: `0 ${way * g.room}px` }, { translate: '0 0' }],
        { duration: SPRINT_MS, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' }))
      wrapping = anims[0]
      anims[0].onfinish = () => { wrapping = null; snapOn(); landed() }
    }
    function landed() {
      last = top()
      report()
    }

    // ---- The push's hint: B's ring, C's ease ------------------------------------------------
    let shift = 0
    function setShift(px, how) {
      ep.removeAttribute('data-easing')
      ep.removeAttribute('data-springing')
      if (how) ep.setAttribute('data-' + how, '')
      shift = px
      ep.style.setProperty('--shift', px + 'px')
      // The days' names stuck under the band stay there while the rows move, as in iOS's bounce.
      const g = geo(), y = top(), cs = g.secs[cur(g, y)]
      for (const q of g.secs) q.el.toggleAttribute('data-stuck', q === cs && q.tall && y - q.rest >= q.el.querySelector('.grid').offsetTop)
    }
    function clearPush() {
      push = null
      clearTimeout(resetTimer)
      if (shift && !(touch && touch.taken)) setShift(0, motion() ? 'springing' : null)
      report()
    }

    // ---- The wheel and the trackpad ----------------------------------------------------------
    let wheelAt = -1e9
    let spent = false
    let last = 0
    let direction = 0
    let timer = 0
    let resetTimer = 0
    const momentum = new MomentumWatch()
    const arrival = new MomentumWatch()
    let gesture = 0
    let arrived = -1
    let push = null
    let endPush = null
    let input = ''
    let note = ''

    const pixels = (e) => e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewH() : 1)
    const through = (px) => (o.doc ? window.scrollBy({ top: px, behavior: 'instant' }) : (scroller.scrollTop += px))
    const pageEnd = (y = top()) => (y >= maxTop() - 1 ? 1 : y <= 1 ? -1 : 0)

    const outside = (e) => e.target instanceof Element && e.target.closest('[data-ep-ignore]')
    function onWheel(e) {
      if (touchy() || outside(e)) return
      // A frame on the options page takes the wheel once clicked, so the page still scrolls past it.
      if (fs && !fs.hasAttribute('data-active')) return
      // The browser's own (K108): a pinch, a sideways swipe.
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
      e.preventDefault()
      const now = performance.now(), gap = now - wheelAt
      wheelAt = now
      const way = Math.sign(e.deltaY)
      if (!way) return
      const px = pixels(e), size = Math.abs(px)
      const click = e.deltaMode === 1 || (gap >= CLICK_GAP_MS && size >= CLICK_PX)
      input = click ? 'click' : 'pixels'
      let fresh = gap >= WHEEL_MS
      if (fresh) spent = false
      // One push, one screen (K94–K96): a moved gesture's momentum is swallowed; a new push the
      // same way counts once the sprint has landed; a wheel the other way stops the sprint (K89).
      if (sprinting() || spent) {
        const again = way === heading && momentum.next(size, gap)
        if (again && !sprinting()) { spent = false; fresh = true }
        else if (way === heading || wrapping) { note = 'swallowed'; report(); return }
        else { halt(); spent = false; last = top(); fresh = true }
      }
      if (o.mode === 'today') todayWheel(px, way, fresh, size)
      else edgeWheel(px, way, fresh || click, click, size, gap, now)
    }

    /** Today: every step goes through; the scroll decides (K45), and the ends wrap (K92). */
    function todayWheel(px, way, fresh, size) {
      const end = pageEnd()
      if (fresh) endPush = end !== 0 && end === way ? { way, sum: 0 } : null
      if (endPush && way === endPush.way && end === way) {
        endPush.sum += size
        if (endPush.sum >= stepPx()) { endPush = null; spent = true; momentum.reset(); wrap(way) }
        return
      }
      endPush = null
      note = ''
      through(px)
    }

    /**
     * Edge push. A step that would cross the edge of a tracker that holds stops at the edge, and
     * the rest of its gesture is swallowed there. A new push from the edge builds up: pixels
     * towards wheelShare of the window under the band, or clicks towards `clicks`; it moves on
     * once either is reached. It is forgotten after resetMs without a push, or on a turn back.
     * At a page end of a tracker that doesn't hold, the same with K92's step: one click or 4%.
     */
    function edgeWheel(px, way, newPush, click, size, gap, now) {
      if (newPush) gesture++
      const g = geo(), y = top(), i = cur(g, y), s = g.secs[i]
      const atEnd = way > 0 ? i === g.secs.length - 1 : i === 0
      const hold = holds(s)
      note = ''
      if ((!hold && !atEnd) || y < s.rest - 0.5 || y > s.foot + 0.5) { if (push) clearPush(); through(px); return }
      const edge = way > 0 ? s.foot : s.rest
      const crosses = way > 0 ? y + px > edge + 0.5 : y + px < edge - 0.5
      // A gesture that moved the page inside the tracker has arrived at the edge, not started
      // there: what is left of it is held at the edge.
      if (!crosses) { if (push) clearPush(); through(px); arrive(); return }
      if (Math.abs(y - edge) >= 1) {
        setTop(edge)
        arrive()
        note = 'stopped'
        report()
        return
      }
      if (arrived === gesture) {
        if (arrival.next(size, gap)) gesture++
        else { note = 'held'; report(); return }
      }
      const thrPx = hold ? o.wheelShare * g.room : stepPx()
      const thrClicks = hold ? o.clicks : 1
      if (!push || push.way !== way || push.i !== i || now - push.at > o.resetMs) push = { way, i, sum: 0, clicks: 0, at: now, thrPx, thrClicks }
      push.at = now
      if (click) push.clicks++
      else push.sum += size
      push.p = Math.min(1, Math.max(push.sum / thrPx, push.clicks / thrClicks))
      clearTimeout(resetTimer)
      resetTimer = setTimeout(clearPush, o.resetMs)
      if (push.p >= 1) { moveOn(i, way); return }
      report()
    }

    function arrive() {
      if (arrived !== gesture) arrival.reset()
      arrived = gesture
    }

    /** Past the edge: on to the next tracker (its top), the one before (its foot), or wrap (K92). */
    function moveOn(i, way) {
      const g = geo()
      spent = true
      momentum.reset()
      push = null
      clearTimeout(resetTimer)
      if ((way > 0 && i === g.secs.length - 1) || (way < 0 && i === 0)) { wrap(way); return }
      // A pull's shift becomes scroll, so nothing jumps, then the sprint runs.
      if (shift) { snapOff(); const y = top() - shift; setShift(0); setTop(y) }
      sprintTo(way > 0 ? g.secs[i + 1].rest : g.secs[i - 1].foot, landed)
    }

    function onScroll() {
      ep.toggleAttribute('data-under', top() > 0)
      if (touchy()) { restSoon(); return }
      if (sprinting()) return
      const now = top()
      if (now !== last) direction = now > last ? 1 : -1
      last = now
      clearTimeout(timer)
      // A wheel sprints at once; a scrollbar drag or the keyboard waits for rest (K45).
      if (performance.now() - wheelAt < WHEEL_MS && go(stepPx())) return
      timer = setTimeout(settle, REST_MS)
    }
    /** The line between two trackers, once more than `step` inside the window: on the way it went (K38). */
    function go(step) {
      const g = geo(), y = top()
      for (const s of g.secs.slice(1)) {
        if (s.rest > y + step && s.rest < y + g.room - step) {
          const down = direction === 0 ? s.rest - y < g.room / 2 : direction > 0
          spent = true
          momentum.reset()
          if (push) clearPush()
          sprintTo(down ? s.rest : g.secs[s.i - 1].foot, landed)
          return true
        }
      }
      return false
    }
    function settle() {
      if (!sprinting() && !touch) go(1)
      report()
    }

    // ---- A finger ----------------------------------------------------------------------------
    let touch = null
    let restTimer = 0
    // Rule 1 on touch: a swipe that began inside a tracker that holds may scroll it to its edge,
    // never past. While it runs, no other tracker is a snap position, so the browser's own snap
    // brings a drag or a fling that went past the edge back to it, in its own smooth movement.
    let guard = false
    function setGuard(i) {
      guard = i !== null
      secs.forEach((el, k) => el.toggleAttribute('data-beyond', guard && k !== i))
    }
    function restSoon() {
      clearTimeout(restTimer)
      restTimer = setTimeout(() => {
        if (touch) return
        setGuard(null)
        // K118's freeing lasts one swipe.
        secs.forEach((el) => el.removeAttribute('data-free'))
        report()
      }, 150)
    }
    function onTouchStart(e) {
      if (!touchy() || e.touches.length > 1 || outside(e)) return
      const p = e.touches[0]
      if (sprinting() && !wrapping) halt()
      const g = geo(), y = top(), i = cur(g, y), s = g.secs[i]
      touch = { x0: p.clientX, y0: p.clientY, from: y, i, taken: undefined, pull: 0, track: [{ t: performance.now(), y: p.clientY }], turning: false }
      setGuard(null)
      if (o.mode !== 'today') {
        const hold = holds(s)
        touch.down = (hold || i === g.secs.length - 1) && Math.abs(y - s.foot) < 2
        touch.up = (hold || i === 0) && Math.abs(y - s.rest) < 2
        touch.thr = hold ? o.touchShare * g.H : stepPx()
      }
      // From a tracker's top, a tall tracker above is freed for this touch (K118).
      if (i > 0 && Math.abs(y - s.rest) < 2 && g.secs[i - 1].tall) g.secs[i - 1].el.setAttribute('data-free', '')
    }
    function onTouchMove(e) {
      if (!touch) return
      if (sprinting()) { if (e.cancelable) e.preventDefault(); return }
      const p = e.touches[0]
      const dy = (touch.y0 - p.clientY) / scale, dx = (touch.x0 - p.clientX) / scale
      if (touch.taken === undefined) {
        if (!dx && !dy) return
        // Only the first move can be taken: once the page scrolls, it is the browser's.
        let w = 0
        if (e.cancelable && Math.abs(dy) >= Math.abs(dx)) w = dy > 0 && touch.down ? 1 : dy < 0 && touch.up ? -1 : 0
        touch.taken = w
        // Not taken: this swipe scrolls the tracker, so it may not also move on (rule 1).
        if (!w && o.mode !== 'today' && holds(geo().secs[touch.i])) setGuard(touch.i)
      }
      if (touch.taken) {
        e.preventDefault()
        if (!touch.held) {
          // The trackers move by transform now: snapping off, so the browser doesn't snap again
          // to the moved snap areas, and no tracker freed for this touch (K118).
          touch.held = true
          snapOff()
          secs.forEach((el) => el.removeAttribute('data-free'))
        }
        const g = geo()
        touch.pull = Math.max(0, touch.taken * dy)
        setShift(-touch.taken * rubber(touch.pull, g.room))
        input = 'finger'
        note = touch.pull >= touch.thr ? 'release' : 'pull'
        report()
        return
      }
      // A slow drag gone a fifth of the window turns on lifting (K103).
      const now = performance.now()
      touch.track.push({ t: now, y: p.clientY })
      const k = touch.track.findIndex((s) => s.t >= now - SPEED_MS)
      if (k > 1) touch.track = touch.track.slice(k - 1)
      judge()
      // A finger held still sends no more moves: look again once it has been still SPEED_MS.
      clearTimeout(stillTimer)
      stillTimer = setTimeout(judge, SPEED_MS)
    }
    let stillTimer = 0
    function judge() {
      if (!touch || touch.taken) return
      const now = performance.now()
      const a = touch.track.find((s) => s.t >= now - SPEED_MS - 1) ?? touch.track.at(-1), b = touch.track.at(-1)
      const speed = now - b.t >= SPEED_MS ? 0 : Math.abs(b.y - a.y) / Math.max(1, b.t - a.t)
      const room = geo().room
      if (speed < SLOW_SPEED && Math.abs(top() - touch.from) >= room * TURN_SHARE) {
        if (!touch.turning) { touch.turning = true; snapOff() }
      } else if (touch.turning && speed >= SLOW_SPEED) { touch.turning = false; snapOn() }
    }
    function onTouchEnd(e) {
      if (!touch) return
      const t = touch
      touch = null
      clearTimeout(stillTimer)
      if (t.taken) {
        if (t.pull >= t.thr) moveOn(t.i, t.taken)
        else {
          setShift(0, motion() ? 'springing' : null)
          clearPush()
          setTimeout(() => { if (!sprinting()) snapOn() }, motion() ? 300 : 0)
        }
        note = ''
        report()
        return
      }
      const g = geo(), y = top(), s = g.secs[t.i]
      if (t.turning) {
        // On to the next snap position the way the drag went, never past a tracker that holds.
        const way = Math.sign(y - t.from)
        const points = g.secs.flatMap((q) => [q.rest, ...stopOffsets(q.h, g.room).map((at) => q.rest + at)]).sort((m, n) => m - n)
        let to = way > 0 ? points.find((p) => p > y - 1) : points.filter((p) => p < y + 1).at(-1)
        if (holds(s) && way > 0 && t.from < s.foot - 1 && to > s.foot) to = s.foot
        if (holds(s) && way < 0 && t.from > s.rest + 1 && to < s.rest) to = s.rest
        if (to === undefined || Math.abs(to - y) < 1) snapOn()
        else sprintTo(to, landed)
        return
      }
      // Edge push: a drag or fling from inside that went past the edge comes back to it by the
      // browser's snap, the only snap positions left being this tracker's (setGuard).
      // Today: a swipe from an end, past it, wraps round (K92).
      if (o.mode === 'today') {
        const y1 = e.changedTouches?.[0]?.clientY ?? t.y0
        const way = Math.sign(t.y0 - y1), end = pageEnd(t.from)
        if (end && way === end && Math.abs(t.y0 - y1) / scale >= stepPx()) wrap(end)
      }
    }

    // ---- What the page is doing, for the read-out --------------------------------------------
    function state() {
      const g = geo(), y = top(), i = cur(g, y), s = g.secs[i]
      const where = y > s.foot + 1 ? 'between' : s.tall && Math.abs(y - s.foot) < 1 ? 'foot' : Math.abs(y - s.rest) < 1 ? 'top' : 'inside'
      return {
        mode: o.mode, name: TRACKERS[i].name, i, where, tall: s.tall, holds: holds(s), input, note,
        push: push ? { way: push.way, p: push.p, sum: Math.round(push.sum), thrPx: Math.round(push.thrPx), clicks: push.clicks, thrClicks: push.thrClicks } : null,
        pull: touch && touch.taken ? { p: touch.pull / touch.thr, px: Math.round(touch.pull), thr: Math.round(touch.thr) } : null,
        top: Math.round(y), foot: Math.round(s.foot), rest: Math.round(s.rest), room: g.room,
      }
    }
    let reportFrame = 0
    function report() {
      if (!o.onState || reportFrame) return
      reportFrame = requestAnimationFrame(() => { reportFrame = 0; o.onState(state()) })
    }

    // ---- Wiring --------------------------------------------------------------------------------
    ep.addEventListener('click', (e) => {
      const b = e.target.closest('.go, .back')
      if (!b) return
      const i = Number(b.closest('.sec').dataset.i)
      const g = geo()
      spent = false
      sprintTo(b.classList.contains('go') ? g.secs[i + 1].rest : g.secs[i - 1].rest, landed)
    })
    const opts = { passive: false }
    evt.addEventListener('wheel', onWheel, opts)
    evt.addEventListener('scroll', onScroll, { passive: true })
    evt.addEventListener('touchstart', onTouchStart, { passive: true })
    evt.addEventListener('touchmove', onTouchMove, opts)
    evt.addEventListener('touchend', onTouchEnd, { passive: true })
    evt.addEventListener('touchcancel', onTouchEnd, { passive: true })
    let w0 = viewW()
    const onResize = () => {
      // The address bar coming and going changes the height a little: the drawing keeps its size.
      if (o.doc && viewW() === w0 && Math.abs(viewH() - parseFloat(ep.style.getPropertyValue('--H'))) < 120) return
      w0 = viewW()
      size()
      direction = 0
      clearTimeout(timer)
      if (!touchy()) timer = setTimeout(settle, REST_MS)
    }
    if (o.doc) addEventListener('resize', onResize)
    else {
      new ResizeObserver(fit).observe(host)
      fs.addEventListener('pointerdown', () => fs.setAttribute('data-active', ''))
      document.addEventListener('pointerdown', (e) => { if (!fs.contains(e.target)) fs.removeAttribute('data-active') })
    }
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => ep.toggleAttribute('data-motion', motion()))

    size()
    // The system's sans changes the names' widths: measure again once it is in.
    document.fonts?.ready.then(() => { size(); if (o.demo) at('demo') })
    if (o.demo) at('demo')
    report()

    /** Put the page somewhere: 'top', 'foot' (the tall tracker's), or 'demo' (foot, push shown). */
    function at(where) {
      const g = geo()
      clearPush()
      setShift(0)
      setTop(where === 'top' ? 0 : g.secs[0].foot)
      last = top()
      if (where === 'demo' && o.demo && o.demo.pull && o.mode !== 'today') {
        // A finger's pull from the foot, held part way (a still of the rubber band).
        setShift(-rubber(o.demo.pull, g.room))
      }
      report()
    }

    return {
      el: ep,
      at,
      state,
      set(next) {
        Object.assign(o, next)
        clearPush()
        setShift(0)
        size()
        report()
      },
    }
  }

  window.EP = { mount, TRACKERS, DEFAULTS, stopOffsets, rubber }
})()

// Only the current tracker shows (K356), a finger's pull swapping to the tracker it would move on
// to as it passes the threshold, and on a touch screen a slide between trackers eases in and out
// over about half a second, its spring back over 0.4s (K357). Every frame is sampled, as
// touch.spec samples them: how opaque each tracker's screens and copies are, in the window under
// the band and anywhere, which of them are fading, where each screen is, how many rows of day
// names show, and the tracker the band names. The fixture's trackers are Strength (`exercise`),
// Cardio and Food (`diet`).
import { expect, test, type Page } from '@playwright/test'
import { callUpBar, openApp, settle, toTracker } from './support'

/** How long a tracker takes to fade in (FADE_MS; out in 100ms, FADE_OUT_MS). */
const FADE_MS = 150
/** A hidden tracker's opacity: none an eye sees, and WebKit keeps it painted (main.css). */
const HIDDEN = 0.01
/** Hidden, or near enough in a fade's last frame. */
const hidden = (o: number | undefined) => (o ?? 0) <= HIDDEN + 0.001
/** A pull's threshold on the phone: 0.32 of 844px, and how far back under it swaps back. */
const THRESHOLD = 0.32 * 844
const SWAP_SLACK_PX = 8
/** A touch slide's length, and the most of it one frame moves on (K357). */
const SLIDE_MS = 500
const FRAME_CAP_MS = 20

/** One frame, sampled once every script of it has run. */
type Look = {
  /** The frame's time, and the clock's when it was sampled. */
  f: number
  t: number
  y: number
  /** The tracker the band names, by id. */
  name: string
  /** Each tracker in the window under the band: its most opaque screen or copy there. */
  shows: Record<string, number>
  /** Each tracker's most opaque screen or copy, anywhere on the page. */
  all: Record<string, number>
  /** Trackers with a fade running on a screen or copy. */
  fading: string[]
  /** Rows of day names in the window under the band on a screen more than half shown. */
  days: number
  /** Each tracker's own screen's top and foot in the window, and the band's foot. */
  top: Record<string, number>
  bottom: Record<string, number>
  under: number
  /** The tracker keyboard focus is in, if any. */
  focus: string | null
  /** What the test was doing. */
  tag: string
}

/**
 * Samples every frame from now until `looks` (Look). `tag` names what the test is doing in each;
 * `mark` notes the clock as a move starts (`window.__marks`).
 */
async function watch(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __looks: unknown[]; __on: boolean; __tag: string }
    w.__looks = []
    w.__on = true
    w.__tag = ''
    const band = document.querySelector<HTMLElement>('[data-slot="week-band"]')!
    const ids = new Map<string, string>()
    for (const s of document.querySelectorAll<HTMLElement>('[data-planner-screen]'))
      ids.set(
        document.getElementById(s.getAttribute('aria-labelledby')!)!.textContent!.trim(),
        s.dataset.tracker!,
      )
    const look = (f: number) => {
      const under = band.getBoundingClientRect().bottom
      const shows: Record<string, number> = {}
      const all: Record<string, number> = {}
      const top: Record<string, number> = {}
      const bottom: Record<string, number> = {}
      const fading = new Set<string>()
      const rows: number[] = []
      for (const el of document.querySelectorAll<HTMLElement>(
        '[data-planner-screen], [data-snap-copy], [data-wrap-copy]',
      )) {
        const id = el.dataset.tracker!
        const box = el.getBoundingClientRect()
        const o = Number(getComputedStyle(el).opacity)
        all[id] = Math.max(all[id] ?? 0, o)
        if (el.hasAttribute('data-planner-screen')) [top[id], bottom[id]] = [box.top, box.bottom]
        if (el.getAnimations().some((a) => a.playState === 'running')) fading.add(id)
        if (Math.min(box.bottom, innerHeight) - Math.max(box.top, under) > 1)
          shows[id] = Math.max(shows[id] ?? 0, o)
        if (o <= 0.5) continue
        // Its day names: the grid's own and the copy that sticks for them, each where it shows
        // under the band and isn't covered by the other (the copy lies over them, z-4 over z-3).
        const own = [
          ...el.querySelectorAll<HTMLElement>(
            '[data-week-grid] thead > tr, [data-slot="day-names-copy"]',
          ),
        ]
          .filter((row) => row.getClientRects().length > 0)
          .map((row) => ({
            box: row.getBoundingClientRect(),
            z: Number(getComputedStyle(row).zIndex) || 0,
          }))
        for (const { box, z } of own) {
          let [from, to] = [Math.max(box.top, under), Math.min(box.bottom, innerHeight)]
          for (const over of own) {
            if (over.z <= z || over.box.top > from || over.box.bottom < from) continue
            from = Math.max(from, over.box.bottom)
          }
          for (const over of own) {
            if (over.z <= z || over.box.top < from || over.box.top > to) continue
            to = Math.min(to, over.box.top)
          }
          if (to - from >= 2 && !rows.some((t) => Math.abs(t - from) < 3)) rows.push(from)
        }
      }
      const name = document.querySelector('[data-slot="band-name"]')!.textContent!.trim()
      const focused = document.activeElement?.closest<HTMLElement>('[data-planner-screen]')
      w.__looks.push({
        f,
        t: performance.now(),
        y: scrollY,
        name: ids.get(name) ?? name,
        shows,
        all,
        fading: [...fading],
        days: rows.length,
        top,
        bottom,
        under,
        focus: focused?.dataset.tracker ?? null,
        tag: w.__tag,
      })
    }
    const frame = () =>
      requestAnimationFrame((f) => {
        if (!w.__on) return
        setTimeout(() => look(f), 0)
        frame()
      })
    frame()
    // Where the page was as the band's name changed, as soon as it did.
    const named = document.querySelector('[data-slot="band-name"]')!
    const v = window as unknown as { __named: { name: string; y: number }[] }
    v.__named = []
    new MutationObserver(() => {
      const name = named.textContent!.trim()
      if (w.__on) v.__named.push({ name: ids.get(name) ?? name, y: scrollY })
    }).observe(named, { subtree: true, childList: true, characterData: true })
  })
}

/** Each change of the band's name since `watch`, and where the page was as it changed. */
function named(page: Page): Promise<{ name: string; y: number }[]> {
  return page.evaluate(
    () => (window as unknown as { __named: { name: string; y: number }[] }).__named,
  )
}

/** The frames sampled since `watch`, which stops. */
function looks(page: Page): Promise<Look[]> {
  return page.evaluate(() => {
    const w = window as unknown as { __looks: Look[]; __on: boolean }
    w.__on = false
    return w.__looks
  })
}

/** Name what the test does from the next frame on. */
function tag(page: Page, what: string): Promise<void> {
  return page.evaluate((what) => {
    ;(window as unknown as { __tag: string }).__tag = what
  }, what)
}

/** Waits until the page and its screens have been still for 10 frames and 300ms (5s at most). */
async function still(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const at = () =>
      [
        scrollY,
        ...[...document.querySelectorAll('[data-planner-screen]')].map(
          (s) => s.getBoundingClientRect().top,
        ),
      ].join()
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
    let was = at()
    let n = 0
    let since = performance.now()
    const from = performance.now()
    while (performance.now() - from < 5000) {
      await frame()
      const now = at()
      if (now !== was) {
        n = 0
        since = performance.now()
      } else if (++n >= 10 && performance.now() - since >= 300) break
      was = now
    }
  })
  await page.waitForTimeout(FADE_MS + 100)
}

/**
 * What breaks the rule that only the current tracker shows (K356), frame by frame: a tracker shown
 * in full under the band, not fading, that isn't the one the band names; two trackers shown more
 * than half under the band; more than one row of day names there.
 */
function others(seen: Look[]): string[] {
  const problems = new Set<string>()
  for (const look of seen) {
    for (const [id, o] of Object.entries(look.shows)) {
      if (id === look.name || o < 0.99 || look.fading.includes(id)) continue
      problems.add(`${look.tag}: ${id} shows in full under the band naming ${look.name}`)
    }
    const half = Object.entries(look.shows).filter(([, o]) => o > 0.5)
    if (half.length > 1) problems.add(`${look.tag}: ${half.map(([id]) => id).join(' and ')} show`)
    if (look.days > 1) problems.add(`${look.tag}: ${look.days} rows of day names show`)
  }
  return [...problems]
}

/**
 * The page at rest on tracker `id`: the band names it, its screens and copies show in full, and
 * every other tracker's are hidden (a press on them does nothing: the tap test).
 */
async function restsOn(page: Page, id: string): Promise<void> {
  const seen = await page.evaluate(() => ({
    name: document.querySelector('[data-slot="band-name"]')!.textContent!.trim(),
    screens: [
      ...document.querySelectorAll<HTMLElement>(
        '[data-planner-screen], [data-snap-copy], [data-wrap-copy]',
      ),
    ].map((el) => ({
      id: el.dataset.tracker!,
      opacity: getComputedStyle(el).opacity,
      name: document.getElementById(el.getAttribute('aria-labelledby') ?? '')?.textContent?.trim(),
    })),
  }))
  const own = seen.screens.find((s) => s.id === id && s.name)!
  expect(seen.name, 'the band names it').toBe(own.name)
  for (const s of seen.screens) {
    if (s.id === id) expect(s.opacity, `${s.id} shows`).toBe('1')
    else expect(s.opacity, `${s.id} is hidden`).toBe(String(HIDDEN))
  }
}

/**
 * A finger at `x` going through `ys` (its first where it comes down), a move every `every` ms, each
 * tagged `pull:<distance>`, held `hold` ms at the last, then lifting (tagged `lift`). The clock as
 * it lifts.
 */
async function finger(
  page: Page,
  x: number,
  ys: number[],
  { every = 40, hold = 150, tagged = 'pull' } = {},
): Promise<number> {
  return page.evaluate(
    async ({ x, ys, every, hold, tagged }) => {
      const w = window as unknown as { __tag: string }
      const fire = (type: string, y: number) => {
        const target = document.elementFromPoint(x, y) ?? document.body
        const point = { clientX: x, clientY: y, identifier: 1, target }
        const event = new Event(type, { bubbles: true, cancelable: true })
        Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [point] })
        Object.defineProperty(event, 'changedTouches', { value: [point] })
        target.dispatchEvent(event)
      }
      const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
      fire('touchstart', ys[0]!)
      for (const y of ys.slice(1)) {
        await wait(every)
        w.__tag = `${tagged}:${Math.abs(ys[0]! - y)}`
        fire('touchmove', y)
      }
      await wait(hold)
      w.__tag = 'lift'
      const lift = performance.now()
      fire('touchend', ys.at(-1)!)
      return lift
    },
    { x, ys, every, hold, tagged },
  )
}

/** From `a` to `b` in steps of `by`, both included. */
function steps(a: number, b: number, by = 10): number[] {
  const out: number[] = []
  for (let y = a; a < b ? y <= b : y >= b; y += a < b ? by : -by) out.push(y)
  return out
}

/**
 * How near its end a move counts as arrived (paced), and how far through its course an eased in
 * and out move gets there: 0.92, its last 8% moving it 0.2% of the way, a pixel or so.
 */
const ARRIVED = 0.002
const ARRIVES = 1 - Math.cbrt(2 * ARRIVED) / 2

/** The cubic ease in and out (slideEase). */
function slideEase(k: number): number {
  if (k <= 0) return 0
  if (k >= 1) return 1
  return k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2
}

/**
 * How a move sampled in `seen` from the clock `start` strays from `ease` over `ms`, paced by its
 * frames (FRAME_CAP_MS a frame at most): `at(look)` is how far it has gone, 0 to 1. Each frame's
 * course is where a paced slide would be; the worst miss, and the course when it arrived.
 */
function paced(
  seen: Look[],
  start: number,
  at: (look: Look) => number,
  ms: number,
): { worst: number; course: number; wall: number } {
  // The course at each frame; a frame's sample may show the move a frame early or late, as the
  // page's own step and the sampling share the frame.
  const courses: number[] = []
  let last = start
  for (const look of seen) {
    courses.push((courses.at(-1) ?? 0) + Math.min(FRAME_CAP_MS, Math.max(0, look.f - last)))
    last = Math.max(last, look.f)
  }
  let worst = 0
  for (const [i, look] of seen.entries()) {
    const near = [i - 1, i, i + 1].filter((j) => j >= 0 && j < courses.length)
    worst = Math.max(
      worst,
      Math.min(...near.map((j) => Math.abs(at(look) - slideEase(courses[j]! / ms)))),
    )
    if (Math.abs(at(look) - 1) < ARRIVED)
      return { worst, course: courses[i]!, wall: look.t - start }
  }
  return { worst, course: Infinity, wall: Infinity }
}

test.describe('a phone held upright, 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  test.slow() // every frame sampled, and WebKit's first load

  test.beforeEach(async ({ page }) => {
    await openApp(page)
    await settle(page)
  })

  test('at rest only the current tracker shows, its copies too, and the others take no taps (K356)', async ({
    page,
  }) => {
    await restsOn(page, 'exercise')
    // With the next tracker's top in the window, Strength still showing most: a press there meets
    // the hidden tracker's cover, not what it holds (main.css), and one on Strength reaches its own.
    // The snap points let go for the look, or they would hold the page where it rests.
    const hits = await page.evaluate(() => {
      const from = scrollY
      document.documentElement.style.scrollSnapType = 'none'
      const screen = (id: string) =>
        document.querySelector<HTMLElement>(`[data-planner-screen][data-tracker="${id}"]`)!
      const top = screen('cardio').getBoundingClientRect().top
      window.scrollTo({ top: from + top - (innerHeight - 150), behavior: 'instant' })
      const on = (y: number) => document.elementFromPoint(innerWidth / 2, y)
      const [hidden, shown] = [on(innerHeight - 75), on(innerHeight - 300)]
      window.scrollTo({ top: from, behavior: 'instant' })
      document.documentElement.style.scrollSnapType = ''
      return {
        cardio: hidden === screen('cardio'),
        exercise: !!shown && shown !== screen('exercise') && screen('exercise').contains(shown),
      }
    })
    expect(hits).toEqual({ cardio: true, exercise: true })
  })

  test('a pull swaps to the next tracker as it passes the threshold, the finger still down, back under it, and moves on as it lifts; one tracker and one row of day names at a time (K356)', async ({
    page,
  }) => {
    // Strength fits the window: a pull up the window from its foot would move on to Cardio from
    // 0.32 of the window, 270px; 10px every 40ms is too slow to flick. The finger stays 240ms at
    // 280px, goes back past 262px, stays 240ms at 140px, and goes on to 320px.
    await watch(page)
    const stay = (y: number) => Array<number>(6).fill(y)
    const ys = [
      ...steps(700, 420),
      ...stay(420),
      ...steps(430, 560),
      ...stay(560),
      ...steps(550, 380),
    ]
    await finger(page, 200, ys, { hold: 300 })
    await still(page)
    const seen = await looks(page)
    const pulled = (l: Look) => Number(l.tag.split(':')[1] ?? -1)
    const first = seen.findIndex((l) => l.tag === 'pull:280')
    // 270px is short of 0.32 of 844px (270.08px); back under, 262.08px swaps back.
    const back = seen.findIndex((l, i) => i > first && pulled(l) <= THRESHOLD - SWAP_SLACK_PX)
    const again = seen.findIndex((l, i) => i > back && pulled(l) >= 280)
    const lifted = seen.findIndex((l) => l.tag === 'lift')
    expect([first, back, again, lifted].every((i) => i > 0)).toBe(true)
    // Short of the threshold Cardio never shows; the band names Strength.
    for (const l of seen.slice(0, first)) {
      expect(hidden(l.all.cardio), l.tag).toBe(true)
      expect(l.name, l.tag).toBe('exercise')
    }
    // Past it, the finger still down, the band names Cardio, which fades in as Strength fades out:
    // Cardio there in full and Strength gone before the finger goes back, and still Cardio within
    // SWAP_SLACK_PX of the threshold (270px on the way back).
    const swapped = seen.slice(first, back)
    expect(swapped.every((l) => l.name === 'cardio')).toBe(true)
    expect(swapped.some((l) => l.tag === 'pull:270')).toBe(true)
    expect(swapped.some((l) => l.fading.includes('cardio'))).toBe(true)
    expect(swapped.at(-1)!.shows.cardio).toBe(1)
    expect(hidden(swapped.at(-1)!.all.exercise)).toBe(true)
    // Back under it, Strength again: in full, and Cardio gone, before the finger goes on.
    const under = seen.slice(back, again)
    expect(under.every((l) => l.name === 'exercise')).toBe(true)
    expect(under.at(-1)!.shows.exercise).toBe(1)
    expect(hidden(under.at(-1)!.all.cardio)).toBe(true)
    // Past it again and lifting: Cardio all the way, Strength hidden as the slide starts.
    const after = seen.slice(again)
    expect(after.every((l) => l.name === 'cardio')).toBe(true)
    expect(hidden(seen[lifted]!.all.exercise)).toBe(true)
    expect(seen[lifted]!.top.cardio, 'before the slide has gone far').toBeGreaterThan(400)
    expect(others(seen)).toEqual([])
    await restsOn(page, 'cardio')
  })

  test('a quick pull swaps from a flick’s distance, and back once the finger holds still; a short pull never swaps (K356)', async ({
    page,
  }) => {
    await watch(page)
    // 120px in four moves 16ms apart (1.9px/ms): past FLICK_SHARE, 101px, while it goes quickly.
    await finger(page, 200, [700, 670, 640, 610, 580], { every: 16, hold: 400 })
    await still(page)
    let seen = await looks(page)
    const held = seen.filter((l) => l.tag === 'pull:120')
    expect(held.some((l) => l.name === 'cardio')).toBe(true)
    expect(held.at(-1)!.name, 'held still: no flick').toBe('exercise')
    expect(hidden(held.at(-1)!.all.cardio)).toBe(true)
    expect(others(seen)).toEqual([])
    await restsOn(page, 'exercise')
    // A slow short pull: Cardio never shows.
    await watch(page)
    await finger(page, 200, steps(700, 500))
    await still(page)
    seen = await looks(page)
    expect(seen.every((l) => hidden(l.all.cardio))).toBe(true)
    expect(seen.every((l) => l.name === 'exercise')).toBe(true)
    await restsOn(page, 'exercise')
  })

  test('a pull’s move on slides eased in and out over half a second (K357)', async ({ page }) => {
    await watch(page)
    const lift = await finger(page, 200, steps(700, 380))
    await still(page)
    const seen = await looks(page)
    const band = seen[0]!.under
    const lifted = seen.findIndex((l) => l.tag === 'lift')
    const from = seen[lifted - 1]!.top.cardio!
    const slide = paced(
      seen.slice(lifted),
      lift,
      (l) => (from - l.top.cardio!) / (from - band),
      SLIDE_MS,
    )
    expect(slide.worst, 'each frame where slideEase has it').toBeLessThan(0.05)
    expect(slide.course).toBeGreaterThan(SLIDE_MS * ARRIVES - FRAME_CAP_MS)
    expect(slide.course).toBeLessThan(SLIDE_MS + 30)
    expect(slide.wall, 'about half a second by the clock').toBeLessThan(1000)
  })

  test('the arrow slides to the next tracker eased in and out, which shows as it starts (K356, K357)', async ({
    page,
  }) => {
    await watch(page)
    await page.evaluate(() => {
      addEventListener(
        'click',
        () => ((window as unknown as { __at: number }).__at = performance.now()),
        { capture: true, once: true },
      )
    })
    await tag(page, 'arrow')
    await page.locator('[data-planner-screen] [data-testid="to-cardio"]').tap()
    await still(page)
    const seen = (await looks(page)).filter((l) => l.tag === 'arrow')
    const at = await page.evaluate(() => (window as unknown as { __at: number }).__at)
    const moving = seen.filter((l) => l.t > at)
    const from = seen.filter((l) => l.t <= at).at(-1)!.top.cardio!
    expect(moving[0]!.name).toBe('cardio')
    const band = seen[0]!.under
    const slide = paced(moving, at, (l) => (from - l.top.cardio!) / (from - band), SLIDE_MS)
    expect(slide.worst).toBeLessThan(0.05)
    expect(slide.course).toBeGreaterThan(SLIDE_MS * ARRIVES - FRAME_CAP_MS)
    expect(others(seen)).toEqual([])
    await restsOn(page, 'cardio')
  })

  test('round the wrap, a pull swaps to the copy of the last tracker at the threshold, which stays current through the lift (K92, K100, K356)', async ({
    page,
  }) => {
    // Down the window from the top of Today, the first screen (K432): up the page, onto the copy of
    // Food above it.
    await toTracker(page, ':today')
    await restsOn(page, ':today')
    await watch(page)
    await finger(page, 200, steps(300, 620))
    await still(page)
    const seen = await looks(page)
    const lifted = seen.findIndex((l) => l.tag === 'lift')
    const first = seen.findIndex((l) => l.tag === 'pull:280')
    for (const l of seen.slice(0, first)) {
      expect(hidden(l.all.diet), l.tag).toBe(true)
      expect(l.name, l.tag).toBe(':today')
    }
    expect(seen.slice(first).every((l) => l.name === 'diet')).toBe(true)
    expect(seen[lifted - 1]!.shows.diet).toBe(1)
    expect(hidden(seen[lifted - 1]!.all[':today'])).toBe(true)
    expect(others(seen)).toEqual([])
    await restsOn(page, 'diet')
  })

  test('with motion reduced a pull swaps at once at the threshold, and the move jumps (K356)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await watch(page)
    await finger(page, 200, steps(700, 380), { hold: 300 })
    await still(page)
    const seen = await looks(page)
    expect(seen.flatMap((l) => l.fading)).toEqual([])
    const between = seen.flatMap((l) => Object.values(l.all)).filter((o) => !hidden(o) && o < 1)
    expect(between).toEqual([])
    const swap = seen.findIndex((l) => l.name === 'cardio')
    expect(seen[swap]!.tag, 'the finger still down').toBe('pull:280')
    expect([seen[swap]!.shows.cardio, hidden(seen[swap]!.all.exercise)]).toEqual([1, true])
    const lifted = seen.findIndex((l) => l.tag === 'lift')
    expect(seen[lifted]!.top.cardio).toBeCloseTo(seen[0]!.under, 0) // there at once
    expect(others(seen)).toEqual([])
    await restsOn(page, 'cardio')
  })

  test('a tap during a move on marks nothing on the tracker it leaves (K356)', async ({ page }) => {
    const marked = () =>
      page
        .locator('[data-planner-screen] [data-slot="day-mark-button"]')
        .evaluateAll((days) => days.map((d) => d.getAttribute('aria-pressed')).join())
    const before = await marked()
    // Lift past the threshold, then tap Strength's first day where it still is as the slide starts.
    const at = await page.evaluate(async () => {
      const fire = (type: string, y: number) => {
        const target = document.elementFromPoint(200, y) ?? document.body
        const point = { clientX: 200, clientY: y, identifier: 1, target }
        const event = new Event(type, { bubbles: true, cancelable: true })
        Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [point] })
        Object.defineProperty(event, 'changedTouches', { value: [point] })
        target.dispatchEvent(event)
      }
      fire('touchstart', 700)
      for (let y = 690; y >= 380; y -= 10) {
        await new Promise((resolve) => setTimeout(resolve, 30))
        fire('touchmove', y)
      }
      await new Promise((resolve) => setTimeout(resolve, 150))
      fire('touchend', 380)
      // A day in sight: the phone's strip scrolls sideways, today at its right (K247).
      const box = [
        ...document.querySelectorAll(
          '[data-planner-screen][data-tracker="exercise"] [data-slot="day-mark-button"]',
        ),
      ]
        .map((day) => day.getBoundingClientRect())
        .find((b) => b.left >= 0 && b.right <= innerWidth && b.top > 200 && b.bottom < 700)!
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    })
    await page.touchscreen.tap(at.x, at.y)
    await still(page)
    expect(await marked()).toBe(before)
    await restsOn(page, 'cardio')
  })
})

test.describe('a laptop, 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })
  test.slow() // every frame sampled

  test.beforeEach(async ({ page }) => {
    await openApp(page)
    await settle(page)
    await page.mouse.move(640, 400)
  })

  /** One push past an edge (K345): three clicks of a mouse wheel 200ms apart, each tagged. */
  async function push(page: Page, dy: number): Promise<void> {
    for (let i = 1; i <= 3; i++) {
      await tag(page, `click ${i}`)
      await page.mouse.wheel(0, dy)
      await page.waitForTimeout(200)
    }
  }

  /**
   * A move from tracker `from` to `to` names `to` as it starts: the band's name changes once, to
   * `to`, before the page has moved, and the first frame that has moved names it.
   */
  async function switched(page: Page, seen: Look[], to: string): Promise<Look> {
    const y0 = seen[0]!.y
    expect((await named(page)).map(({ name, y }) => [name, Math.abs(y - y0) < 1])).toEqual([
      [to, true],
    ])
    const look = seen.find((l) => Math.abs(l.y - y0) > 0.5)!
    expect(look.name, 'named from the start').toBe(to)
    return look
  }

  test('the wheel’s third click moves on: the next tracker shows as the sprint starts, and the old fades during it (K356)', async ({
    page,
  }) => {
    await restsOn(page, 'exercise')
    await watch(page)
    await push(page, 100)
    await still(page)
    const seen = await looks(page)
    expect(seen.filter((l) => l.tag !== 'click 3').every((l) => l.name === 'exercise')).toBe(true)
    const look = await switched(page, seen, 'cardio')
    expect(look.tag).toBe('click 3')
    expect(seen.some((l) => l.fading.includes('exercise'))).toBe(true)
    expect(others(seen)).toEqual([])
    await restsOn(page, 'cardio')
  })

  test('the arrow sprints on, the next tracker shown from the start (K42, K356)', async ({
    page,
  }) => {
    await watch(page)
    await tag(page, 'arrow')
    await page.getByTestId('to-cardio').click()
    await still(page)
    const seen = await looks(page)
    await switched(page, seen, 'cardio')
    expect(others(seen)).toEqual([])
    await restsOn(page, 'cardio')
  })

  test('round the wrap the copy of Today, the first screen, shows, current from the third click (K92, K356)', async ({
    page,
  }) => {
    await page.getByTestId('to-cardio').click()
    await still(page)
    await page.getByTestId('to-diet').click()
    await still(page)
    await restsOn(page, 'diet')
    await watch(page)
    await push(page, 100)
    await still(page)
    const seen = await looks(page)
    const look = seen.find((l) => l.name === ':today')!
    expect(look.tag).toBe('click 3')
    expect(others(seen)).toEqual([])
    await restsOn(page, ':today')
  })

  test('a scroll no one sprints (a scrollbar drag) shows the tracker showing most, switching where that does (K115, K356)', async ({
    page,
  }) => {
    await watch(page)
    await tag(page, 'drag')
    const step = 24 // px a frame
    await page.evaluate(async (step) => {
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
      const from = scrollY
      for (let d = 0; d <= 20 * step; d += step) {
        window.scrollTo({ top: from + d, behavior: 'instant' })
        await frame()
      }
    }, step)
    await still(page)
    const changes = await named(page)
    const seen = (await looks(page)).filter((l) => l.tag === 'drag')
    // The band names Cardio once, where Cardio comes to show more than Strength, a frame late at
    // most: the page was past the last place sampled showing more of Strength, and no more than a
    // step past the first showing more of Cardio.
    const shown = (l: Look, id: string) =>
      Math.min(l.bottom[id]!, 800) - Math.max(l.top[id]!, l.under)
    const turn = seen.findIndex((l) => shown(l, 'cardio') > shown(l, 'exercise'))
    expect(turn).toBeGreaterThan(0)
    expect(changes.map((c) => c.name)).toEqual(['cardio'])
    expect(changes[0]!.y).toBeGreaterThan(seen[turn - 1]!.y)
    expect(changes[0]!.y).toBeLessThanOrEqual(seen[turn]!.y + step)
    expect(others(seen)).toEqual([])
    await restsOn(page, 'cardio') // and at rest it sprints on to its top
  })

  test('Tab into the next tracker shows it at once, never fading, the band naming it (K356)', async ({
    page,
  }) => {
    await page.getByTestId('to-cardio').focus()
    await watch(page)
    await tag(page, 'tab')
    await page.keyboard.press('Tab')
    await still(page)
    const seen = (await looks(page)).filter((l) => l.tag === 'tab')
    const into = seen.filter((l) => l.focus === 'cardio')
    expect(into.length).toBeGreaterThan(0)
    expect(into[0]!.all.cardio, 'at once').toBe(1)
    for (const l of into) {
      expect(l.name).toBe('cardio')
      expect(l.all.cardio).toBe(1)
      expect(l.fading).not.toContain('cardio')
    }
    expect(others(seen)).toEqual([])
    await restsOn(page, 'cardio')
  })

  test('with motion reduced the wheel’s move on swaps at once, no fade (K356)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await watch(page)
    await push(page, 100)
    await still(page)
    const seen = await looks(page)
    expect(seen.flatMap((l) => l.fading)).toEqual([])
    expect(seen.flatMap((l) => Object.values(l.all)).filter((o) => !hidden(o) && o < 1)).toEqual([])
    await restsOn(page, 'cardio')
  })

  test('a push takes keyboard focus along to the next tracker’s heading, so Space presses nothing on the one it left (K356)', async ({
    page,
  }) => {
    const marks = () =>
      page.evaluate(() =>
        [
          ...document.querySelectorAll(
            '[data-planner-screen][data-tracker="exercise"] [aria-pressed], [data-planner-screen][data-tracker="exercise"] [aria-checked]',
          ),
        ].map((el) => `${el.getAttribute('aria-pressed')}${el.getAttribute('aria-checked')}`),
      )
    const mark = page
      .locator('[data-planner-screen][data-tracker="exercise"] [role="grid"] button')
      .first()
    await mark.focus()
    const before = await marks()
    await push(page, 100)
    await still(page)
    await restsOn(page, 'cardio')
    await expect(page.locator('#tracker-cardio-heading')).toBeFocused()
    await page.keyboard.press('Space')
    expect(await marks()).toEqual(before)
  })

  test('a push with a dialog over the page moves nothing behind it: Delete tracker still names the tracker it opened for', async ({
    page,
  }) => {
    await callUpBar(page)
    // Delete tracker is in the sidebar (K369).
    await page.getByTestId('bar-sidebar-toggle').click()
    await page.getByTestId('sidebar-delete-exercise').click()
    const ask = page.getByRole('alertdialog', { name: 'Remove Strength?' })
    await ask.waitFor()
    await settle(page)
    const before = await page.evaluate(() => ({
      y: scrollY,
      name: document.querySelector('[data-slot="band-name"]')!.textContent!.trim(),
    }))
    await page.mouse.move(640, 400) // over the scrim, at the screen's foot behind it
    for (let i = 1; i <= 4; i++) {
      await page.mouse.wheel(0, 100)
      await page.waitForTimeout(200)
    }
    await page.waitForTimeout(600) // a sprint's time to land
    const after = await page.evaluate(() => ({
      y: scrollY,
      name: document.querySelector('[data-slot="band-name"]')!.textContent!.trim(),
    }))
    expect(after).toEqual(before)
    await expect(ask).toBeVisible()
    // Escape closes the question only: Edit plan stays, Menu has focus back.
    await page.keyboard.press('Escape')
    await expect(ask).toHaveCount(0)
    await expect(page.locator('html.edit-screens')).toHaveCount(1)
    await expect(page.getByTestId('bar-sidebar-toggle')).toBeFocused()
  })
})

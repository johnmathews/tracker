// A phone held upright, by touch (K98). Edit plan draws no line along the window's top (K314).
// The fling test (K116, K118) was removed on 2026-12-10: it timed the browser's momentum frame by
// frame, and slow machines failed it at random (JOH-32).
import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { openApp, settle, sidebarSettled } from './support'
import phone from '../src/composables/__tests__/fixtures/phone-touches.json' with { type: 'json' }

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

test('Edit plan draws no line along the top on a phone either (K314)', async ({ page }) => {
  await openApp(page)
  await page.keyboard.press('e')
  await expect(page.getByTestId('edit-plan-button').filter({ hasText: 'Save' })).toHaveCount(1)
  await settle(page)
  await expect(page.locator('[data-slot="edit-frame"]')).toHaveCount(0)
})

/**
 * A finger moving from (x0, y0) to (x1, y1) in ten steps a frame apart, through Chrome's input
 * pipeline as `fling` above, then lifting.
 */
async function swipe(
  page: Page,
  cdp: CDPSession,
  [x0, y0]: [number, number],
  [x1, y1]: [number, number],
) {
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: x0, y: y0 }],
  })
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x0 + ((x1 - x0) * i) / 10, y: y0 + ((y1 - y0) * i) / 10 }],
    })
    await page.waitForTimeout(16)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

// John's iPhone, 2026-12-22: a row held at the window's edge scrolled the page on into the next
// tracker, and the page was placed again under the finger.
test.describe('a row carried to the window’s edge scrolls its own tracker only (K387)', () => {
  /** The page's place, the exercises' screen and what the browser may rest on. */
  const seen = (page: Page) =>
    page.evaluate(() => {
      const bar = document.querySelector('[data-slot="bar"]')!.getBoundingClientRect()
      const screen = document
        .querySelector('[data-planner-screen][data-tracker="exercise"]')!
        .getBoundingClientRect()
      return {
        top: Math.round(screen.top - bar.bottom),
        foot: Math.round(screen.bottom - window.innerHeight),
        names: [
          ...document.querySelectorAll(
            '[data-planner-screen][data-tracker="exercise"] [data-testid="item-name"]',
          ),
        ].map((n) => n.textContent!.trim()),
        snap: document.documentElement.style.scrollSnapType,
      }
    })

  for (const [name, edge] of [
    ['Push-ups', 'foot'],
    ['Exercise 3', 'top'],
  ] as const)
    test(`to its ${edge}`, async ({ page }) => {
      await openApp(page, { moreExercises: 3 })
      await page.keyboard.press('e')
      await page.getByTestId('bar-done').waitFor()
      await settle(page)
      const grip = page
        .locator('[data-planner-screen]')
        .getByRole('button', { name: `Move ${name}`, exact: true })
      if (edge === 'top') {
        await grip.focus()
        await expect.poll(async () => (await seen(page)).foot).toBeLessThanOrEqual(1)
        await settle(page)
      }
      const box = (await grip.boundingBox())!
      const cdp = await page.context().newCDPSession(page)
      const x = box.x + box.width / 2
      const from = box.y + box.height / 2
      const to = edge === 'foot' ? 838 : 160
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y: from }],
      })
      for (let i = 1; i <= 10; i++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x, y: from + ((to - from) * i) / 10 }],
        })
        await page.waitForTimeout(16)
      }
      // Held there, the page comes to the tracker's edge and stays.
      await expect.poll(async () => Math.abs((await seen(page))[edge])).toBeLessThanOrEqual(1)
      await page.waitForTimeout(500)
      const held = await seen(page)
      expect(Math.abs(held[edge])).toBeLessThanOrEqual(1)
      expect(held.snap).toBe('none')
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect.poll(async () => (await seen(page)).snap).toBe('')
      await settle(page)
      const after = await seen(page)
      expect(Math.abs(after[edge])).toBeLessThanOrEqual(1)
      expect(after.names.at(edge === 'foot' ? -1 : 0)).toBe(name)
    })

  test('a carry the browser takes back rests the page where the row stands again (K389)', async ({
    page,
  }) => {
    await openApp(page, { moreExercises: 12 })
    await page.keyboard.press('e')
    await page.getByTestId('bar-done').waitFor()
    await settle(page)
    const grip = page
      .locator('[data-planner-screen]')
      .getByRole('button', { name: 'Move Push-ups', exact: true })
    const box = (await grip.boundingBox())!
    const cdp = await page.context().newCDPSession(page)
    const x = box.x + box.width / 2
    const from = box.y + box.height / 2
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y: from }],
    })
    for (let i = 1; i <= 10; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: from + ((838 - from) * i) / 10 }],
      })
      await page.waitForTimeout(16)
    }
    await expect.poll(async () => Math.abs((await seen(page)).foot)).toBeLessThanOrEqual(1)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await expect.poll(async () => (await seen(page)).snap).toBe('')
    await settle(page)
    expect((await seen(page)).names[0]).toBe('Push-ups')
    await expect(grip).toBeInViewport({ ratio: 0.9 })
    expect(Math.abs((await seen(page)).top)).toBeLessThanOrEqual(1)
  })
})

// An iPad held upright folds the week too, but keeps it: the phone has a strip of days instead
// (K252, rolling-days.spec.ts).
test.describe('on an iPad held upright', () => {
  test.use({ viewport: { width: 820, height: 1180 } })

  test('a sideways swipe goes to the next or the previous week, as ← and → do (K231)', async ({
    page,
  }) => {
    await openApp(page)
    const cdp = await page.context().newCDPSession(page)
    const week = page.getByTestId('week-label')
    await expect(week).toHaveText('19–25 October')
    // The first swipe starts on a day box: back on this week, the box is as it was, not marked.
    const day = page.getByTestId('exercise-grid').locator('[data-slot="day-mark-button"]').nth(6)
    const label = await day.getAttribute('aria-label')
    const box = (await day.boundingBox())!
    const on: [number, number] = [box.x + box.width / 2, box.y + box.height / 2]

    // The tracker on show stays at rest just under the band, which is taller on another week, with
    // "View current week" (K130, K234).
    const rests = async () => {
      await page.waitForTimeout(400)
      return page.evaluate(() => {
        const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect()
        const screen = document
          .querySelector('[data-planner-screen][data-tracker="exercise"]')!
          .getBoundingClientRect()
        return Math.abs(Math.round(screen.top - band.bottom))
      })
    }
    expect(await rests()).toBe(0)

    // The finger moving left brings in the next week, moving right the previous one.
    await swipe(page, cdp, on, [on[0] - 180, on[1] + 20])
    await expect(week).toHaveText('26 Oct – 1 Nov')
    expect(await rests()).toBe(0)
    await swipe(page, cdp, [80, 400], [280, 380])
    await expect(week).toHaveText('19–25 October')
    expect(await rests()).toBe(0)
    await expect(day).toHaveAttribute('aria-label', label!)
    await swipe(page, cdp, [80, 400], [280, 400])
    await expect(week).toHaveText('12–18 October')
    expect(await rests()).toBe(0)

    // A scroll up or down, and a short sideways movement, stay where they are.
    await swipe(page, cdp, [195, 600], [215, 300])
    await swipe(page, cdp, [200, 400], [160, 400])
    await page.waitForTimeout(300)
    await expect(week).toHaveText('12–18 October')
  })
})

test('along the top edge only the week band is pinned, Menu inside it, so iOS Safari fills the status bar with its canvas (K233, K369)', async ({
  page,
}) => {
  await openApp(page)
  await page.waitForTimeout(600)
  const edge = await page.evaluate(() => {
    // What is pinned at each point along the top edge: the nearest fixed or sticky box.
    const pinned = (x: number) => {
      for (let el = document.elementFromPoint(x, 1); el; el = el.parentElement) {
        const at = getComputedStyle(el).position
        if (at === 'fixed' || at === 'sticky') return el.getAttribute('data-slot')
      }
      return null
    }
    const band = document.querySelector('[data-slot="week-band"]')!
    const toggle = [...document.querySelectorAll('[data-slot="sidebar-toggle"]')].find(
      (t) => t.getClientRects().length > 0,
    )!
    return {
      pinned: [5, 100, 195, 290, 385].map(pinned),
      toggleInBand: band.contains(toggle),
      handles: document.querySelectorAll('[data-slot="bar-handle"]').length,
      canvas:
        getComputedStyle(band).backgroundColor === getComputedStyle(document.body).backgroundColor,
    }
  })
  expect(edge).toEqual({
    pinned: Array(5).fill('week-band'),
    toggleInBand: true,
    handles: 0,
    canvas: true,
  })
})

test('a tap on the band’s Menu opens the sidebar, a tap on its Edit plan opens Edit plan, and Save at the bar’s end closes it; a held finger opens nothing (K369, K371)', async ({
  page,
}) => {
  await openApp(page)
  const cdp = await page.context().newCDPSession(page)
  const band = page.locator('[data-slot="week-band"]')
  const bar = page.locator('[data-slot="bar"]')
  const sidebar = page.locator('[data-slot="sidebar"]')
  const editing = page.locator('html.edit-screens')
  const menu = page.getByTestId('band-sidebar-toggle')
  /** A finger held a second at (x, y), then lifted. */
  const holdAt = async (x: number, y: number) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await page.waitForTimeout(1000)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(300)
  }
  /** A finger's tap where `box` is (Playwright's own tap scrolls first, onto the last tracker). */
  const tapOn = (box: { x: number; y: number; width: number; height: number }) =>
    page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  // The margin and a row's name, held: nothing opens.
  await holdAt(6, 500)
  await expect(sidebar).toHaveCount(0)
  await expect(editing).toHaveCount(0)
  const name = (await page.getByTestId('item-name').first().boundingBox())!
  await holdAt(name.x + 4, name.y + name.height / 2)
  await expect(sidebar).toHaveCount(0)
  await expect(editing).toHaveCount(0)
  // At the left end of the week's line, level with the tracker's name.
  const t = (await menu.boundingBox())!
  const title = (await band.getByTestId('band-name').boundingBox())!
  expect(t.width).toBe(44)
  expect(t.x).toBeLessThan(16)
  expect(t.x + t.width).toBeLessThan(title.x)
  expect(Math.abs(t.y + t.height / 2 - (title.y + title.height / 2))).toBeLessThan(4)
  /**
   * The tracker on show: the screen across the window's upper quarter. A screen a little taller
   * than the window (two-line rows, K340) snaps with its top a pixel or two above the window's.
   */
  const screen = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('section[data-planner-screen]')]
        .filter((s) => {
          const r = s.getBoundingClientRect()
          return r.top <= innerHeight / 4 && r.bottom > innerHeight / 4
        })
        .map((s) => s.dataset.tracker),
    )
  const before = await screen()
  expect(before).toEqual(['exercise'])
  await tapOn(t)
  await sidebarSettled(page)
  await tapOn((await sidebar.getByTestId('sidebar-edit-plan').boundingBox())!)
  await expect(editing).toHaveCount(1)
  await expect(sidebar).toHaveCount(0)
  await expect(bar).toHaveClass(/sticky/)
  // Nothing slides since K350 (everyone's since K373); measured once the sidebar's close has
  // settled, all at once.
  await settle(page)
  const [m, field, d] = await page.evaluate(() =>
    ['bar-sidebar-toggle', 'name-field-exercise', 'bar-done'].map((id) => {
      const r = document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }),
  )
  // The folded bar's line: Menu at its left, Save at its right, the name centred between them
  // (K370), all level.
  expect(m!.x).toBeLessThan(16)
  expect(d!.x + d!.width).toBeGreaterThan(390 - 16)
  expect(Math.abs(m!.y + m!.height / 2 - (d!.y + d!.height / 2))).toBeLessThan(1)
  expect(Math.abs(field!.y + field!.height / 2 - (m!.y + m!.height / 2))).toBeLessThan(6)
  expect(Math.abs(field!.x + field!.width / 2 - 195)).toBeLessThan(2)
  // The tracker on show stays (K115).
  expect(await screen()).toEqual(before)
  await holdAt(6, 600)
  await expect(editing).toHaveCount(1)
  await tapOn(d!)
  await expect(editing).toHaveCount(0)
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await settle(page)
  expect(await screen()).toEqual(before)
})

/**
 * A finger from (x, y0) to (x, y1), a move a frame for 12 frames, then lifting, as touch events
 * sent in the page, so the same in WebKit, which has no CDP. Every frame from the first move until
 * the screens have been still for 10 frames and 200ms (5s at most) notes when it came, by the
 * frame's own time (`f`) and by the clock (`t`), and where each screen shows: its top in the
 * window, a pull's transform included.
 */
async function pullAndWatch(
  page: Page,
  [x, y0, y1]: [number, number, number],
  stall = 0,
): Promise<{ f: number; t: number; n: number; tops: number[] }[]> {
  return page.evaluate(
    async ({ x, y0, y1, stall }) => {
      const seen: { f: number; t: number; n: number; tops: number[] }[] = []
      // Every frame drawn, counted, so a look that comes a frame late still knows how many went.
      let n = 0
      let counting = true
      const count = () => {
        n++
        if (counting) requestAnimationFrame(count)
      }
      const look = (f: number) =>
        seen.push({
          f,
          n,
          t: performance.now(),
          // The trackers' alone: Today is above them (K432).
          tops: [
            ...document.querySelectorAll('[data-planner-screen]:not([data-tracker=":today"])'),
          ].map((s) => s.getBoundingClientRect().top),
        })
      const fire = (type: string, y: number) => {
        const target = document.elementFromPoint(x, y) ?? document.body
        const point = { clientX: x, clientY: y, identifier: 1, target }
        const event = new Event(type, { bubbles: true, cancelable: true })
        Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [point] })
        Object.defineProperty(event, 'changedTouches', { value: [point] })
        target.dispatchEvent(event)
      }
      // A frame's time, once every script of that frame (a sprint's step) has moved the page.
      const frame = () =>
        new Promise<number>((resolve) =>
          requestAnimationFrame((f) => setTimeout(() => resolve(f), 0)),
        )
      fire('touchstart', y0)
      requestAnimationFrame(count)
      for (let i = 1; i <= 12; i++) {
        look(await frame())
        fire('touchmove', y0 + ((y1 - y0) * i) / 12)
      }
      look(await frame())
      fire('touchend', y1)
      // A phone too busy to draw for `stall` ms as the finger lifts, after the frame that hands
      // the pull's stretch to the scroll.
      if (stall)
        requestAnimationFrame(() => {
          const from = performance.now()
          while (performance.now() - from < stall);
        })
      const lift = performance.now()
      let still = 0
      let since = lift
      while (performance.now() - lift < 5000) {
        look(await frame())
        const [a, b] = seen.slice(-2).map((f) => f.tops)
        if (a!.some((top, i) => Math.abs(top - b![i]!) > 0.5)) {
          still = 0
          since = performance.now()
        } else if (++still >= 10 && performance.now() - since >= 200) break
      }
      counting = false
      return seen
    },
    { x, y0, y1, stall },
  )
}

/**
 * What keeps a screen's top, frame by frame (`track`), from moving smoothly to `to`, the band's
 * foot (K345): a step back the way it came of more than a pixel, going faster than a quarter of
 * the window in a 60Hz frame (the browser's own smooth scroll went a third and more on a long way;
 * a pull's move on starts at a sixth, PULL_PACE), so the eye loses where the page is going, or not
 * resting there at the end. Speed is over the longer of the frames' own time and the clock's, so a
 * busy machine's late or bunched frames don't count as jumps.
 */
function unsmooth(
  track: { f: number; t: number; top: number }[],
  to: number,
  height: number,
): string[] {
  const problems: string[] = []
  const fastest = height / 4 / (1000 / 60)
  let near = Math.abs(track[0]!.top - to)
  for (let i = 1; i < track.length; i++) {
    const [a, b] = [track[i - 1]!, track[i]!]
    const ms = Math.max(8, b.f - a.f, b.t - a.t)
    if (Math.abs(b.top - a.top) / ms > fastest)
      problems.push(`${Math.round(a.top)} → ${Math.round(b.top)} in ${Math.round(ms)}ms`)
    const off = Math.abs(b.top - to)
    if (off > near + 1) problems.push(`back from ${Math.round(a.top)} to ${Math.round(b.top)}`)
    near = Math.min(near, off)
  }
  const last = track.at(-1)!.top
  if (Math.abs(last - to) > 1) problems.push(`rests at ${Math.round(last)}, not ${Math.round(to)}`)
  return problems
}

test('a pull past an edge moves on smoothly, however far: never back, never a jump (K345)', async ({
  page,
}) => {
  test.slow() // two pulls, each watched until the page is still, and WebKit's first load
  // A Strength tracker two windows tall and more, as John's is: moving up onto it runs its length.
  await openApp(page, { moreExercises: 20 })
  await settle(page)
  const [band, height] = await page.evaluate(() => [
    document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect().bottom,
    innerHeight,
  ])
  const foot = await page.evaluate(() => {
    const ex = document
      .querySelector('[data-planner-screen][data-tracker="exercise"]')!
      .getBoundingClientRect()
    return Math.round(ex.bottom + scrollY - innerHeight)
  })
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), foot)
  await page.waitForTimeout(800)
  // Past Exercises' foot, 300px: past 0.32 of the window (270px), so on to Cardio's top.
  let seen = await pullAndWatch(page, [200, 650, 350])
  const track = (i: number) => seen.map(({ f, t, tops }) => ({ f, t, top: tops[i]! }))
  expect(unsmooth(track(1), band, height), 'down onto Cardio').toEqual([])
  // Up from Cardio's top, 300px: on to Exercises' top, its whole length away (2,700px).
  seen = await pullAndWatch(page, [200, 300, 600])
  expect(unsmooth(track(0), band, height), 'up onto Exercises').toEqual([])
})

test('a pull’s move on carries on from where it was when the phone draws late as the finger lifts, never jumping (K345)', async ({
  page,
}) => {
  test.slow() // watched until the page is still, and WebKit's first load
  // John's iPhone drew the first frame after every pull lifted 32–41ms late, and the page moved
  // 195–320px in it (2026-12-19). Here it is 80ms late, so a sprint by the clock jumps in either
  // browser.
  await openApp(page, { moreExercises: 20 })
  await settle(page)
  const [band, height] = await page.evaluate(() => [
    document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect().bottom,
    innerHeight,
  ])
  const foot = await page.evaluate(() => {
    const ex = document
      .querySelector('[data-planner-screen][data-tracker="exercise"]')!
      .getBoundingClientRect()
    return Math.round(ex.bottom + scrollY - innerHeight)
  })
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), foot)
  await page.waitForTimeout(800)
  const seen = await pullAndWatch(page, [200, 650, 350], 80)
  // Cardio's top, look by look; a look a frame or two late counts each frame drawn between.
  const jumps = seen
    .slice(1)
    .map((b, i) => ({ a: seen[i]!, b }))
    .filter(({ a, b }) => Math.abs(b.tops[1]! - a.tops[1]!) / Math.max(1, b.n - a.n) > height / 4)
    .map(({ a, b }) => `${Math.round(a.tops[1]!)} → ${Math.round(b.tops[1]!)} in ${b.n - a.n}`)
  expect(jumps, 'a frame further than a quarter of the window').toEqual([])
  expect(Math.abs(seen.at(-1)!.tops[1]! - band)).toBeLessThan(1) // Cardio's top under the band
})

/**
 * One of John's touches from his iPhone (phone-touches.json), at its own pace, as touch events sent
 * in the page at `x`: when it came down, each move, the lift. Whether the page cancelled each move.
 */
async function replay(page: Page, at: number, x = 200): Promise<boolean[]> {
  const touch = phone.touches.find((t) => t.at === at)!
  return page.evaluate(
    async ({ x, touch }) => {
      const fire = (type: string, y: number) => {
        const target = document.elementFromPoint(x, y) ?? document.body
        const point = { clientX: x, clientY: y, identifier: 1, target }
        const event = new Event(type, { bubbles: true, cancelable: true })
        Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [point] })
        Object.defineProperty(event, 'changedTouches', { value: [point] })
        target.dispatchEvent(event)
        return event.defaultPrevented
      }
      const start = performance.now()
      const until = (ms: number) =>
        new Promise((resolve) => setTimeout(resolve, Math.max(0, start + ms - performance.now())))
      fire('touchstart', touch.y)
      const cancelled: boolean[] = []
      for (const [ms, y] of touch.moves as [number, number][]) {
        await until(ms)
        cancelled.push(fire('touchmove', y))
      }
      await until(touch.lift[0]!)
      fire('touchend', touch.lift[1]!)
      return cancelled
    },
    { x, touch },
  )
}

test.describe('in the window John’s iPhone had once its address bar went (K345)', () => {
  test.use({ viewport: { width: phone.window.width, height: phone.window.height } })

  /** The tops of the trackers' screens in the window, and the band's foot. */
  const tops = (page: Page) =>
    page.evaluate(() => ({
      band: document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect().bottom,
      tops: [
        ...document.querySelectorAll('[data-planner-screen]:not([data-tracker=":today"])'),
      ].map((s) => s.getBoundingClientRect().top),
    }))
  /** Rest the page on the second tracker, which fits the window. */
  async function onSecond(page: Page): Promise<void> {
    await openApp(page)
    await settle(page)
    await page.evaluate(() => {
      const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect()
      const second = document.querySelectorAll(
        '[data-planner-screen]:not([data-tracker=":today"])',
      )[1]!
      const box = second.getBoundingClientRect()
      if (box.height > innerHeight - band.bottom + 1) throw new Error('the second doesn’t fit')
      window.scrollTo({ top: box.top + scrollY - band.bottom, behavior: 'instant' })
    })
    await page.waitForTimeout(800)
  }

  test('a quick pull moves on: 232px in 102ms, short of 0.32 of the window', async ({ page }) => {
    await onSecond(page)
    expect(await replay(page, 14157)).not.toContain(false)
    await page.waitForTimeout(1500)
    const { band, tops: at } = await tops(page)
    expect(Math.abs(at[2]! - band)).toBeLessThan(1) // the third tracker's top under the band
  })

  test('a tap’s finger shifting a few pixels is no pull, so the tap clicks', async ({ page }) => {
    await onSecond(page)
    for (const at of [15556, 31296]) expect(await replay(page, at), `${at}ms`).not.toContain(true)
    const { band, tops: at } = await tops(page)
    expect(Math.abs(at[1]! - band)).toBeLessThan(1) // still on the second
  })
})

/**
 * What shows just under the band, at three places across and three down the day names' height, by
 * `elementFromPoint`, as each frame drew it: the band's foot and the day names flush under it, or
 * a screen's own top before its names, but never a row of a grid, nor a sideways grid's own names
 * cut by the band where their copy should stand over them (K344). Each is noted with the frame and
 * what moved the page then: the finger (`pull`), the pull springing back (`spring`), or the scroll
 * (`scroll`).
 */
const ROWS_UNDER_BAND = `(phase, cuts = true) => {
  const band = document.querySelector('[data-slot="week-band"]').getBoundingClientRect().bottom
  const names = [...document.querySelectorAll('[data-week-grid] thead > tr')]
  const h = Math.max(...names.map((el) => el.getBoundingClientRect().height))
  // A copy that lets a press through to the names under it isn't found at a point, but shows
  // there: over the grid's own names when its z-index is above theirs, over rows always.
  const copyAt = (x, y, over) =>
    [...document.querySelectorAll('[data-slot="day-names-copy"]')].some((c) => {
      const r = c.getBoundingClientRect()
      if (!r.height || x < r.left || x >= r.right || y < r.top || y >= r.bottom) return false
      return !over || Number(getComputedStyle(c).zIndex) > Number(getComputedStyle(over).zIndex)
    })
  const seen = []
  for (const dy of [2, h / 2, h - 3])
    for (const x of [40, 195, 350]) {
      const el = document.elementFromPoint(x, band + dy)
      const own = el?.closest('[data-week-grid] thead > tr')
      const row = el?.closest('[data-week-grid] tbody') && !copyAt(x, band + dy, null)
      const cut =
        cuts &&
        own &&
        getComputedStyle(own).position !== 'sticky' &&
        own.getBoundingClientRect().top < band - 0.5 &&
        !copyAt(x, band + dy, own)
      if (!row && !cut) continue
      const screen = el.closest('[data-planner-screen]')
      const name = screen?.getAttribute('data-tracker') ?? '?'
      const what = row ? "'s rows " : "'s own names, cut, "
      seen.push(phase + ': ' + name + what + Math.round(dy) + 'px under the band')
    }
  return [...new Set(seen)]
}`

/**
 * A finger from (x, y0) to (x, y1) in 12 moves a frame apart, then lifting, as `pullAndWatch` sends
 * it; every frame until the page has been still 10 frames, what shows under the band
 * (ROWS_UNDER_BAND).
 */
async function rowsUnderBand(page: Page, [x, y0, y1]: [number, number, number]): Promise<string[]> {
  return page.evaluate(
    async ({ x, y0, y1, probe }) => {
      const rows = new Function(`return ${probe}`)() as (phase: string, cuts?: boolean) => string[]
      const seen = new Set<string>()
      const fire = (type: string, y: number) => {
        const target = document.elementFromPoint(x, y) ?? document.body
        const point = { clientX: x, clientY: y, identifier: 1, target }
        const event = new Event(type, { bubbles: true, cancelable: true })
        Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [point] })
        Object.defineProperty(event, 'changedTouches', { value: [point] })
        target.dispatchEvent(event)
      }
      // After the frame's scripts (a sprint's step, a spring's) have moved the page and it drew,
      // and before the next frame's scroll event tells the page where it went.
      const frame = () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))
      const moved = () =>
        [...document.querySelectorAll<HTMLElement>('[data-planner-screen]')].some(
          (s) => s.style.transform,
        )
      const look = (phase: string) => rows(phase).forEach((r) => seen.add(r))
      fire('touchstart', y0)
      for (let i = 1; i <= 12; i++) {
        await frame()
        look('pull')
        fire('touchmove', y0 + ((y1 - y0) * i) / 12)
      }
      await frame()
      look('pull')
      fire('touchend', y1)
      let still = 0
      let last = scrollY
      const lift = performance.now()
      while (performance.now() - lift < 5000 && still < 10) {
        await frame()
        look(moved() ? 'spring' : 'scroll')
        still = !moved() && Math.abs(scrollY - last) < 0.5 ? still + 1 : 0
        last = scrollY
      }
      return [...seen]
    },
    { x, y0, y1, probe: ROWS_UNDER_BAND },
  )
}

/**
 * A finger from (x, y0) to (x, y1) in 12 moves a frame apart, then lifting; every frame until the
 * page has been still 10 frames, whether the band is drawn over the screens (what the window shows
 * at three points of it is the band's), and whether any tracker but the one it names shows in full
 * under it (K356): only one fading out may, the finger down or not, as a pull swaps at its
 * threshold. A copy beyond an end counts as its tracker's (K92).
 */
async function bandOverScreens(
  page: Page,
  [x, y0, y1]: [number, number, number],
): Promise<string[]> {
  return page.evaluate(
    async ({ x, y0, y1 }) => {
      const seen = new Set<string>()
      const band = document.querySelector<HTMLElement>('[data-slot="week-band"]')!
      const names = new Map<string, string>()
      for (const s of document.querySelectorAll<HTMLElement>('[data-planner-screen]'))
        names.set(
          s.dataset.tracker!,
          document.getElementById(s.getAttribute('aria-labelledby')!)!.textContent!.trim(),
        )
      const look = (phase: string) => {
        const box = band.getBoundingClientRect()
        for (const [px, py] of [
          [195, 6],
          [30, box.bottom - 6],
          [360, box.bottom / 2],
        ] as const) {
          const el = document.elementFromPoint(px, py)
          if (!el || !band.contains(el)) seen.add(`${phase}: no band at (${px}, ${Math.round(py)})`)
        }
        const name = document.querySelector('[data-slot="band-name"]')!.textContent!.trim()
        for (const el of document.querySelectorAll<HTMLElement>(
          '[data-planner-screen], [data-snap-copy], [data-wrap-copy]',
        )) {
          const at = el.getBoundingClientRect()
          if (Math.min(at.bottom, innerHeight) - Math.max(at.top, box.bottom) <= 1) continue
          const shown = names.get(el.dataset.tracker!)!
          if (shown === name) continue
          if (Number(getComputedStyle(el).opacity) >= 0.99 && !el.getAnimations().length)
            seen.add(`${phase}: ${shown} shows in full under the band naming ${name}`)
        }
      }
      const fire = (type: string, y: number) => {
        const target = document.elementFromPoint(x, y) ?? document.body
        const point = { clientX: x, clientY: y, identifier: 1, target }
        const event = new Event(type, { bubbles: true, cancelable: true })
        Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [point] })
        Object.defineProperty(event, 'changedTouches', { value: [point] })
        target.dispatchEvent(event)
      }
      const frame = () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))
      const moved = () =>
        [...document.querySelectorAll<HTMLElement>('[data-planner-screen]')].some(
          (s) => s.style.transform,
        )
      fire('touchstart', y0)
      for (let i = 1; i <= 12; i++) {
        await frame()
        look('pull')
        fire('touchmove', y0 + ((y1 - y0) * i) / 12)
      }
      await frame()
      look('pull')
      fire('touchend', y1)
      let still = 0
      let last = scrollY
      const lift = performance.now()
      while (performance.now() - lift < 5000 && still < 10) {
        await frame()
        look(moved() ? 'spring' : 'move')
        still = !moved() && Math.abs(scrollY - last) < 0.5 ? still + 1 : 0
        last = scrollY
      }
      return [...seen]
    },
    { x, y0, y1 },
  )
}

test.describe('the day names under the band, which names the tracker on show (K373)', () => {
  /** Rest the page on Cardio, which fits the window, under the band. */
  async function onCardio(page: Page): Promise<void> {
    await page.evaluate(() => {
      const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect()
      const cardio = document.querySelector('section[data-tracker="cardio"][data-planner-screen]')!
      const box = cardio.getBoundingClientRect()
      if (box.height > innerHeight - band.bottom + 1) throw new Error('Cardio doesn’t fit')
      window.scrollTo({ top: box.top + scrollY - band.bottom, behavior: 'instant' })
    })
    await page.waitForTimeout(800)
  }

  test('no row shows between the band and the day names while a pull moves the screens, springs back or moves on (K344, K345)', async ({
    page,
  }) => {
    test.slow() // three pulls, each watched until the page is still, and WebKit's first load
    await openApp(page)
    await settle(page)
    await onCardio(page)
    // A short pull up the window springs back; Cardio's names have gone above the band's foot.
    const seen = await rowsUnderBand(page, [200, 600, 520])
    await onCardio(page)
    // A long one moves on to Food, Cardio's names going up under the band as it goes.
    seen.push(...(await rowsUnderBand(page, [200, 650, 300])))
    await onCardio(page)
    // Down the window onto Exercises: its names, at its grid's foot above the band, come down.
    seen.push(...(await rowsUnderBand(page, [200, 300, 750])))
    expect(seen).toEqual([])
  })

  test('the day names stand at the band’s foot in the frame a scroll lands, before the page hears of it (K344)', async ({
    page,
  }) => {
    // iOS Safari scrolls the page on its own and tells the page later: frames go by meanwhile
    // (John's recording, 2026-12-20: the grid's own names stood 14px up, cut by the band, for 16
    // frames as Safari's toolbar folded away). Neither rows nor the grid's own names cut by the
    // band show in them.
    await openApp(page)
    await settle(page)
    await onCardio(page)
    const seen = await page.evaluate((probe) => {
      const rows = new Function(`return ${probe}`)() as (phase: string, cuts?: boolean) => string[]
      const found: string[] = []
      // Between the places the page snaps to, as a finger's drag or a fling leaves it.
      document.documentElement.style.scrollSnapType = 'none'
      for (const by of [24, 40, 80, 160, -160, -80, -40, -24]) {
        window.scrollBy({ top: by, behavior: 'instant' })
        found.push(...rows(`${by}px`))
      }
      document.documentElement.style.scrollSnapType = ''
      return found
    }, ROWS_UNDER_BAND)
    expect(seen).toEqual([])
  })

  test('the grid’s own names lie over their copy while the days move sideways, from the finger’s first sideways move, and the copy over them again once they rest (K252, K344)', async ({
    page,
  }) => {
    await openApp(page)
    await settle(page)
    await onCardio(page)
    const steps = await page.evaluate(async () => {
      const screen = document.querySelector('section[data-tracker="cardio"][data-planner-screen]')!
      const table = screen.querySelector<HTMLElement>('[role="grid"]')!
      const copy = screen.querySelector<HTMLElement>('[data-slot="day-names-copy"]')!
      const own = table.querySelector<HTMLElement>('thead > tr')!
      const over = () =>
        Number(getComputedStyle(copy).zIndex) > Number(getComputedStyle(own).zIndex)
          ? 'copy'
          : 'own'
      const box = own.getBoundingClientRect()
      const [x, y] = [195, box.top + box.height / 2]
      // What a finger at the names comes down on: the grid's own, through the copy.
      const target = document.elementFromPoint(x, y)!
      const fire = (type: string, dx: number, dy: number) => {
        const point = { clientX: x + dx, clientY: y + dy, identifier: 1, target }
        const event = new Event(type, { bubbles: true, cancelable: true })
        Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [point] })
        Object.defineProperty(event, 'changedTouches', { value: [point] })
        target.dispatchEvent(event)
      }
      const tick = () => new Promise((r) => setTimeout(r, 0))
      const seen: string[] = [`at rest: ${over()}`, `under the finger: ${own.contains(target)}`]
      // Up the page (a pull, Cardio fitting the window): the copy stays over them.
      fire('touchstart', 0, 0)
      fire('touchmove', 0, -12)
      await tick()
      seen.push(`up: ${over()}`)
      fire('touchend', 0, -12)
      await new Promise((r) => setTimeout(r, 600))
      // Sideways: the grid's own, before the days have moved at all.
      fire('touchstart', 0, 0)
      fire('touchmove', -12, 1)
      await tick()
      seen.push(`sideways: ${over()}`)
      const col = table.querySelector('[data-testid="day-head"]')!.getBoundingClientRect().width
      table.scrollLeft -= col
      seen.push(`scrolled: ${over()}`)
      fire('touchend', -40, 1)
      await new Promise((r) => setTimeout(r, 800))
      // At rest the copy again, each name over its own.
      const heads = [...table.querySelectorAll('[data-testid="day-head"]')]
      const names = [...copy.querySelectorAll('[data-slot="day-head-copy"]')]
      const t = table.getBoundingClientRect()
      const off = heads
        .map((h, i) => [h.getBoundingClientRect(), names[i]!.getBoundingClientRect()] as const)
        .filter(([h]) => h.right > t.left + 1 && h.left < t.right - 1)
        .map(([h, n]) => Math.abs(h.left - n.left))
      seen.push(
        `rested: ${over()}, ${Math.max(...off) <= 1 ? 'in line' : `out ${Math.max(...off)}px`}`,
      )
      return seen
    })
    expect(steps).toEqual([
      'at rest: copy',
      'under the finger: true',
      'up: copy',
      'sideways: own',
      'scrolled: own',
      'rested: copy, in line',
    ])
  })

  test('the band is drawn over the screens in every frame of a move, and no tracker but the one it names shows in full, round the wrap too (K92, K345, K356)', async ({
    page,
  }) => {
    test.slow() // three pulls, each watched until the page is still, and WebKit's first load
    await openApp(page)
    await settle(page)
    // Down the window from the top of Today, the first screen (K432): up round the wrap, the copy of the last tracker coming
    // down from above, onto the last tracker.
    await page.evaluate(() => {
      const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect()
      const first = document.querySelector('[data-planner-screen]')!.getBoundingClientRect()
      window.scrollTo({ top: first.top + scrollY - band.bottom, behavior: 'instant' })
    })
    await page.waitForTimeout(800)
    const seen = await bandOverScreens(page, [200, 300, 650])
    // Up the window from there: down round the wrap onto Today.
    await page.waitForTimeout(300)
    seen.push(...(await bandOverScreens(page, [200, 650, 300])))
    // And from Cardio on to the tracker after it, no end in the way.
    await onCardio(page)
    seen.push(...(await bandOverScreens(page, [200, 650, 300])))
    expect(seen).toEqual([])
  })
})

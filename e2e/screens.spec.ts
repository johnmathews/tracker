// The planner's screens (PlannerScreen card, K24): with more rows than fit, a section scrolls
// as usual, but the page never comes to rest showing part of two sections at once. There are
// one per tracker, after Today (K432, today.spec); a new account's are Strength, Cardio and Food
// (K90, K123). openApp goes on to the first tracker unless a test asks for Today.
import { expect, test, type Page } from '@playwright/test'
import {
  closeActivity,
  expectNoAxeViolations,
  openApp,
  openSidebar,
  settle,
  sidebarSettled,
  toTracker,
  type MockState,
} from './support'

test.use({ viewport: { width: 1280, height: 800 } })
// Wheel clicks 700ms apart, each left to settle, and pushes of two clicks (K345, K436).
test.setTimeout(90_000)

/**
 * Where the sections sit once the scroll has come to rest. `band` is the fixed week's foot (K88):
 * the screens move in the window below it, and 0 where it isn't fixed (a short screen).
 */
async function atRest(page: Page) {
  await page.waitForTimeout(700)
  return page.evaluate(() => {
    const screens = [...document.querySelectorAll('[data-planner-screen]')]
    const week = document.querySelector<HTMLElement>('[data-slot="week-band"]')!
    const band =
      getComputedStyle(week).position === 'sticky' ? week.getBoundingClientRect().bottom : 0
    return {
      // Each screen's foot but the last's: below the fixed week and inside the window, part of
      // the next screen shows beneath it.
      bottoms: screens.slice(0, -1).map((s) => Math.round(s.getBoundingClientRect().bottom)),
      vh: innerHeight,
      band: Math.round(band),
    }
  })
}

/** A screen's foot that rests inside the window, so two screens show; none when at rest. */
function across(at: Awaited<ReturnType<typeof atRest>>): number | undefined {
  return at.bottoms.find((b) => b > at.band + 1 && b < at.vh - 1)
}

/**
 * Wheel steps as a trackpad sends them, `every` ms apart, dispatched in the page: Playwright's own
 * wheel lands about 50ms apart, slower than any trackpad. Each step the page doesn't take scrolls
 * it, as the browser would.
 */
async function wheelSteps(page: Page, deltas: number[], every = 16): Promise<void> {
  await page.evaluate(
    async ({ deltas, every }) => {
      for (const deltaY of deltas) {
        const event = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })
        ;(document.elementFromPoint(640, 400) ?? document.body).dispatchEvent(event)
        if (!event.defaultPrevented) window.scrollBy(0, deltaY)
        await new Promise((resolve) => setTimeout(resolve, every))
      }
    },
    { deltas, every },
  )
}

/** Wheels `steps` times by `dy`, noting each place the scroll comes to rest. */
async function wheel(page: Page, steps: number, dy: number) {
  const stops: string[] = []
  const ends = new Set<string>()
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, dy)
    const at = await atRest(page)
    const both = across(at) !== undefined
    // A screen's foot at the fixed week's: the next screen starts there.
    if (at.bottoms.some((b) => Math.abs(b - at.band) <= 1)) ends.add('next-start')
    stops.push(
      `${dy > 0 ? 'down' : 'up'} ${i + 1}: screens end at ${at.bottoms.join(', ')} of ${at.vh}${both ? '  <-- both' : ''}`,
    )
  }
  return { stops, ends }
}

/** The page's scroll position, rounded. */
function scrollTop(page: Page): Promise<number> {
  return page.evaluate(() => Math.round(window.scrollY))
}

/**
 * Clicks of a mouse wheel, `dy` px each and `every` ms apart: each a click of its own (K345), far
 * enough apart to count one by one and close enough to be one push (650ms). The scroll position
 * after each.
 */
async function clicks(page: Page, n: number, dy: number, every = 300): Promise<number[]> {
  const at: number[] = []
  for (let i = 0; i < n; i++) {
    await page.mouse.wheel(0, dy)
    await page.waitForTimeout(every)
    at.push(await scrollTop(page))
  }
  return at
}

/** One push past an edge (K345): two clicks 200ms apart, then the sprint's landing. */
async function push(page: Page, dy: number): Promise<number> {
  for (let i = 0; i < 2; i++) {
    await page.mouse.wheel(0, dy)
    await page.waitForTimeout(200)
  }
  await page.waitForTimeout(500)
  return scrollTop(page)
}

/**
 * Where tracker `id`'s screen rests, as scroll positions: `rest` with its top under the fixed week
 * (K88), `foot` with its foot at the window's foot (the same as `rest` for a screen that fits).
 */
function reach(page: Page, id: string): Promise<{ rest: number; foot: number }> {
  return page.evaluate((id) => {
    const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect().height
    const box = document
      .querySelector(`[data-planner-screen][data-tracker="${id}"]`)!
      .getBoundingClientRect()
    const rest = box.top + window.scrollY - band
    const foot = Math.max(rest, box.bottom + window.scrollY - window.innerHeight)
    return { rest: Math.round(rest), foot: Math.round(foot) }
  }, id)
}

test('a rotation never leaves the page resting across two screens (K40)', async ({ page }) => {
  await openApp(page, { moreExercises: 10 })
  await page.mouse.move(640, 400)
  // Down Exercises, then turn the screen: the layout changes height under the scroll position.
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 120)
  await atRest(page)
  for (const size of [
    { width: 800, height: 1280 },
    { width: 1280, height: 800 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size)
    const at = await atRest(page)
    expect(
      across(at),
      `at ${size.width}×${size.height} screens end at ${at.bottoms.join(', ')} of ${at.vh}`,
    ).toBeUndefined()
  }
})

for (const [name, opts, id, arrows] of [
  ['a tall Exercises screen', { moreExercises: 10 }, 'exercise', []],
  ['a tall Cardio screen', { moreCardio: 12 }, 'cardio', ['to-cardio']],
  ['a tall Food screen', { moreFoods: 14 }, 'diet', ['to-cardio', 'to-diet']],
] as const) {
  test(`${name} scrolls as usual, stops at its foot and its top, and never rests beside the other (K345)`, async ({
    page,
  }) => {
    await openApp(page, opts)
    // To the tall screen by the arrows at each screen's foot (K42).
    for (const arrow of arrows) {
      await page.getByTestId(arrow).click()
      await page.waitForTimeout(700)
    }
    const screen = await reach(page, id)
    expect(screen.foot).toBeGreaterThan(screen.rest)
    expect(await scrollTop(page)).toBe(screen.rest)
    // Clicks 700ms apart: each a push forgotten before the next (K345), so the wheel scrolls the
    // screen down to its foot and up to its top, and never moves on.
    await page.mouse.move(640, 400)
    const down = await wheel(page, 8, 120)
    const foot = await scrollTop(page)
    const up = await wheel(page, 8, -120)
    const stops = [...down.stops, ...up.stops]
    expect(
      stops.filter((s) => s.includes('<--')),
      stops.join('\n'),
    ).toEqual([])
    expect(foot, stops.join('\n')).toBe(screen.foot)
    expect(await scrollTop(page), stops.join('\n')).toBe(screen.rest)
  })
}

test('a click past a tall tracker’s foot rests at the foot (K345)', async ({ page }) => {
  await openApp(page, { moreExercises: 10 })
  await page.mouse.move(640, 400)
  const ex = await reach(page, 'exercise')
  // 40px clicks from the top: the one that crosses the foot stops there.
  const at = await clicks(page, Math.ceil((ex.foot - ex.rest) / 40), 40)
  expect(at.at(-2)).toBeLessThan(ex.foot)
  expect(at.at(-1)).toBe(ex.foot)
  await page.waitForTimeout(700)
  expect(await scrollTop(page)).toBe(ex.foot)
  // Cardio's top stays below the window: one tracker shows.
  const next = await page.evaluate(
    () =>
      document
        .querySelector('[data-planner-screen][data-tracker="cardio"]')!
        .getBoundingClientRect().top - window.innerHeight,
  )
  expect(next).toBeGreaterThanOrEqual(-1)
})

test('from a tall tracker’s foot, one click holds and the second moves on (K345, K436)', async ({
  page,
}) => {
  await openApp(page, { moreExercises: 10 })
  await page.mouse.move(640, 400)
  const ex = await reach(page, 'exercise')
  const cardio = await reach(page, 'cardio')
  await clicks(page, Math.ceil((ex.foot - ex.rest) / 100), 100)
  expect(await scrollTop(page)).toBe(ex.foot)
  expect(await clicks(page, 1, 100)).toEqual([ex.foot])
  await clicks(page, 1, 100)
  await page.waitForTimeout(500)
  expect(await scrollTop(page)).toBe(cardio.rest)
})

test('a short tracker needs two clicks too (K345, K436)', async ({ page }) => {
  await openApp(page)
  await page.mouse.move(640, 400)
  const ex = await reach(page, 'exercise')
  const cardio = await reach(page, 'cardio')
  expect(ex.foot).toBe(ex.rest)
  expect(await clicks(page, 1, 100)).toEqual([ex.rest])
  await clicks(page, 1, 100)
  await page.waitForTimeout(500)
  expect(await scrollTop(page)).toBe(cardio.rest)
})

test('Settings › Labs › Scrolling at Normal takes three clicks, kept over a reload (K500)', async ({
  page,
}) => {
  const s = (await openApp(page)) as MockState
  await page.goto('/#/settings/labs')
  await settle(page)
  const pick = page.getByRole('group', { name: 'Scrolling' })
  await expect(pick.getByRole('button', { name: 'Sensitive' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await pick.getByRole('button', { name: 'Normal' }).click()
  await expect.poll(() => s.settings).toMatchObject({ wheelClicks: 3 })
  await expectNoAxeViolations(page)

  await page.goto('/')
  await page.reload()
  await settle(page)
  await toTracker(page)
  await page.mouse.move(640, 400)
  const ex = await reach(page, 'exercise')
  const cardio = await reach(page, 'cardio')
  expect(await clicks(page, 2, 100)).toEqual([ex.rest, ex.rest])
  await clicks(page, 1, 100)
  await page.waitForTimeout(500)
  expect(await scrollTop(page)).toBe(cardio.rest)
})

test('a mouse on a Mac, 13px a click, needs two clicks too, down and up (K421)', async ({
  page,
}) => {
  await openApp(page)
  await page.mouse.move(640, 400)
  const ex = await reach(page, 'exercise')
  const cardio = await reach(page, 'cardio')
  expect(await clicks(page, 1, 13)).toEqual([ex.rest])
  await clicks(page, 1, 13)
  await page.waitForTimeout(500)
  expect(await scrollTop(page)).toBe(cardio.rest)
  expect(await clicks(page, 1, -13)).toEqual([cardio.rest])
  await clicks(page, 1, -13)
  await page.waitForTimeout(500)
  expect(await scrollTop(page)).toBe(ex.rest)
})

test('a pause of more than 650ms between clicks starts the count again (K345)', async ({
  page,
}) => {
  await openApp(page)
  await page.mouse.move(640, 400)
  const ex = await reach(page, 'exercise')
  const cardio = await reach(page, 'cardio')
  await clicks(page, 1, 100)
  await page.waitForTimeout(700) // with the click's own 300ms, a second without a click
  expect(await clicks(page, 1, 100)).toEqual([ex.rest])
  await clicks(page, 1, 100)
  await page.waitForTimeout(500)
  expect(await scrollTop(page)).toBe(cardio.rest)
})

test('two small trackpad scrolls add up to a big one, and one alone stays (K498)', async ({
  page,
}) => {
  // A tall window, where 0.30 of it is a long push: John's home display.
  await page.setViewportSize({ width: 2560, height: 1300 })
  await openApp(page)
  const ex = await reach(page, 'exercise')
  const cardio = await reach(page, 'cardio')
  // 86px, its coasting dying away.
  const small = [1, 3, 6, 9, 12, 12, 10, 8, 6, 5, 4, 3, 2, 2, 1, 1, 1]
  await wheelSteps(page, small, 8)
  await page.waitForTimeout(1000)
  expect(await scrollTop(page)).toBe(ex.rest)
  for (const [way, to] of [
    [1, cardio.rest],
    [-1, ex.rest],
  ] as const) {
    const steps = small.map((px) => way * px)
    await wheelSteps(page, steps, 8)
    await page.waitForTimeout(100)
    await wheelSteps(page, steps, 8)
    await page.waitForTimeout(700)
    expect(await scrollTop(page)).toBe(to)
  }
})

test('a wheel turned back starts the count again (K345)', async ({ page }) => {
  await openApp(page)
  await page.mouse.move(640, 400)
  const ex = await reach(page, 'exercise')
  const cardio = await reach(page, 'cardio')
  await clicks(page, 1, 100)
  // Up: the first click of a push up, round the top (K92).
  expect(await clicks(page, 1, -100)).toEqual([ex.rest])
  expect(await clicks(page, 1, 100)).toEqual([ex.rest])
  await clicks(page, 1, 100)
  await page.waitForTimeout(500)
  expect(await scrollTop(page)).toBe(cardio.rest)
})

test('a fling sprints to Cardio while it is still moving, not after (K45)', async ({ page }) => {
  await openApp(page)
  await page.mouse.move(640, 400)
  // The page notes when Cardio's top, the next screen (K90), reaches the fixed week's foot (K88).
  await page.evaluate(() => {
    const w = window as unknown as { arrivedAt: number | null }
    w.arrivedAt = null
    const cardio = document.querySelector('[aria-labelledby="tracker-cardio-heading"]')!
    const band = document.querySelector('[data-slot="week-band"]')!
    const watch = () => {
      const gap = cardio.getBoundingClientRect().top - band.getBoundingClientRect().bottom
      if (Math.abs(gap) <= 1) w.arrivedAt = performance.now()
      else requestAnimationFrame(watch)
    }
    requestAnimationFrame(watch)
  })
  // A trackpad fling: a wheel step every 16 ms for a second, the momentum dying away.
  await wheelSteps(
    page,
    Array.from({ length: 60 }, (_, i) => Math.max(3, 12 - Math.floor(i / 6))),
  )
  const endedAt = await page.evaluate(() => performance.now())
  await page.waitForTimeout(700)
  const arrivedAt = await page.evaluate(
    () => (window as unknown as { arrivedAt: number | null }).arrivedAt,
  )
  expect(arrivedAt, 'the page never reached Cardio').not.toBeNull()
  expect(
    arrivedAt!,
    `reached Cardio ${Math.round(arrivedAt! - endedAt)} ms after the fling ended`,
  ).toBeLessThan(endedAt)
})

test('Menu at the band’s left opens the sidebar, whose Edit plan opens Edit plan, Menu staying put; Save at the bar’s end closes it; a hold or a double-click opens nothing (K369, K371)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openApp(page)
  const band = page.locator('[data-slot="week-band"]')
  const bar = page.locator('[data-slot="bar"]')
  const sidebar = page.locator('[data-slot="sidebar"]')
  const menu = page.getByTestId('band-sidebar-toggle')
  const barMenu = page.getByTestId('bar-sidebar-toggle')
  const done = page.getByTestId('bar-done')
  const editing = page.locator('html.edit-screens')
  await expect(menu).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('[data-slot="bar-handle"]')).toHaveCount(0)

  // Held a second in the margin, then double-clicked there: nothing opens.
  await page.mouse.move(4, 400)
  await page.mouse.down()
  await page.waitForTimeout(1000)
  await page.mouse.up()
  await page.mouse.dblclick(4, 400)
  await page.waitForTimeout(300)
  await expect(sidebar).toHaveCount(0)
  await expect(editing).toHaveCount(0)
  await expect(bar).not.toHaveClass(/sticky/)

  // A 48px target (the week's size on a laptop, W7) at the left end of the week's line, level
  // with the tracker's name, which stays centred (K365); the line keeps its height (--week-band).
  const t = (await menu.boundingBox())!
  const title = (await band.getByTestId('band-name').boundingBox())!
  expect(t.width).toBe(48)
  expect(t.height).toBe(48)
  expect(t.x).toBeLessThan(48)
  expect(Math.abs(t.y + t.height / 2 - (title.y + title.height / 2))).toBeLessThan(4)
  expect(Math.abs(title.x + title.width / 2 - 640)).toBeLessThan(2)
  const line = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.height = 'var(--week-band)'
    document.body.append(probe)
    const h = probe.getBoundingClientRect().height
    probe.remove()
    return h
  })
  expect(Math.abs((await band.boundingBox())!.height - line)).toBeLessThan(1)
  // The icon in ink-secondary.
  const colours = await page.evaluate(() => {
    const probe = document.createElement('div')
    document.body.append(probe)
    const of = (v: string) => ((probe.style.color = `var(${v})`), getComputedStyle(probe).color)
    const c = { secondary: of('--ink-secondary'), ink: of('--ink') }
    probe.remove()
    return c
  })
  await expect(menu).toHaveCSS('color', colours.secondary)

  // A press opens the sidebar; its Edit plan: Edit plan, the bar sticky, its Menu where the
  // band's was and Save at its end.
  await openSidebar(page)
  await sidebar.getByTestId('sidebar-edit-plan').click()
  await expect(editing).toHaveCount(1)
  await expect(sidebar).toHaveCount(0)
  await expect(bar).toHaveClass(/sticky/)
  await expect(barMenu).toBeVisible()
  const p = (await barMenu.boundingBox())!
  expect(p.width).toBe(48)
  expect(Math.abs(p.x - t.x)).toBeLessThan(2)
  const d = (await done.boundingBox())!
  expect(d.x).toBeGreaterThan(640)
  expect(Math.abs(d.y + d.height / 2 - (p.y + p.height / 2))).toBeLessThan(1)
  // The pointer off it, Menu is drawn as on the week: no tile, the icon in ink-secondary.
  await page.mouse.move(640, 700)
  await expect(barMenu).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(barMenu).toHaveCSS('color', colours.secondary)
  // Under the pointer it darkens to ink, with the band's tile: measured once the bar has slid in.
  await settle(page)
  const at = (await barMenu.boundingBox())!
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
  await expect(barMenu).toHaveCSS('color', colours.ink)
  const tile = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.backgroundColor = 'var(--tile)'
    document.body.append(probe)
    const c = getComputedStyle(probe).backgroundColor
    probe.remove()
    return c
  })
  await expect(barMenu).toHaveCSS('background-color', tile)

  // Held and double-clicked in Edit plan: it stays on.
  await page.mouse.move(4, 600)
  await page.mouse.down()
  await page.waitForTimeout(1000)
  await page.mouse.up()
  await page.mouse.dblclick(4, 600)
  await page.waitForTimeout(300)
  await expect(editing).toHaveCount(1)

  // Save: back to the week.
  await done.click()
  await expect(editing).toHaveCount(0)
  await expect(menu).toHaveAttribute('aria-expanded', 'false')

  // By keyboard, focus follows Menu between the band and the bar: Edit plan picked by a key puts
  // it on Edit plan's Menu (K369), and Save by a key on the week's (K371).
  // As Tab lands on it, scrolling nothing (a script's focus scrolls a sticky line's page).
  await menu.evaluate((el: HTMLElement) => el.focus({ preventScroll: true }))
  await page.keyboard.press('Enter')
  await sidebarSettled(page)
  await sidebar.getByTestId('sidebar-edit-plan').focus()
  await page.keyboard.press('Enter')
  await expect(editing).toHaveCount(1)
  await expect(barMenu).toBeFocused()
  await done.focus()
  await page.keyboard.press('Enter')
  await expect(editing).toHaveCount(0)
  await expect(menu).toBeFocused()
})

/** The page's scroll position, and its foot. */
async function place(page: Page) {
  return page.evaluate(() => ({
    y: Math.round(window.scrollY),
    max: document.documentElement.scrollHeight - window.innerHeight,
    copies: document.querySelectorAll('[data-wrap-copy]').length,
  }))
}

/**
 * Where each screen rests: Today at the top (K432), Exercises and Cardio under the fixed week, Food
 * at the foot.
 */
async function rests(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect().height
    return [...document.querySelectorAll('[data-planner-screen]')].map((el) =>
      Math.round(el.getBoundingClientRect().top + window.scrollY - band),
    )
  })
}

test('the screens wrap round: past the last the first comes up, above the first the last (K92)', async ({
  page,
}) => {
  await openApp(page)
  await page.mouse.move(640, 400)
  const [, , cardio] = await rests(page)
  // A push of two clicks a screen (K345, K436).
  for (const expected of [cardio, 'foot'] as const) {
    await push(page, 120)
    const at = await place(page)
    expect(at.y).toBe(expected === 'foot' ? at.max : expected)
  }
  // On down, past the end: back on the first screen, with no copy left behind.
  await push(page, 120)
  let at = await place(page)
  expect(at).toEqual({ y: 0, max: at.max, copies: 0 })
  // Up, past the top: the last screen.
  await push(page, -120)
  at = await place(page)
  expect(at).toEqual({ y: at.max, max: at.max, copies: 0 })
})

test('a fling that reaches the foot of a tall screen stops there, and doesn’t wrap (K92)', async ({
  page,
}) => {
  await openApp(page, { moreFoods: 14 })
  // To Food's top by the arrows (K42).
  for (const arrow of ['to-cardio', 'to-diet']) {
    await page.getByTestId(arrow).click()
    await page.waitForTimeout(700)
  }
  await page.mouse.move(640, 400)
  // Steps without a pause, each continuing the last, all the way down and on past the foot: held
  // there, the gesture having scrolled Food (K345).
  await wheelSteps(page, Array<number>(40).fill(60))
  await page.waitForTimeout(700)
  const at = await place(page)
  expect(at.y).toBe(at.max)
  expect(at.copies).toBe(0)
})

test('the week’s keys: E in and out of Edit plan, Esc out, S to Settings (K91)', async ({
  page,
}) => {
  await openApp(page)
  const bar = page.locator('[data-slot="bar"]')
  await page.keyboard.press('e')
  await expect(bar).toHaveClass(/sticky/)
  await page.keyboard.press('e')
  await expect(bar).not.toHaveClass(/sticky/)
  await page.keyboard.press('e')
  await page.keyboard.press('Escape')
  await expect(bar).not.toHaveClass(/sticky/)
  await page.keyboard.press('s')
  await expect(page).toHaveURL(/#\/settings$/)
  // Settings opens on its first tab (K119).
  await expect(page.getByRole('tab', { name: 'Appearance' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
})

test('a wrap turns straight back too: a push the other way at an end wraps back, never swallowed (K89, K92, K345)', async ({
  page,
}) => {
  await openApp(page, { today: true })
  await page.mouse.move(640, 400)
  const top = () => page.evaluate(() => Math.round(window.scrollY))
  // Up past Today: a push of two clicks wraps to Food, the page's foot (K345).
  await push(page, -120)
  const food = await top()
  expect(food).toBe((await place(page)).max)
  // On down past Food, a fast spin (clicks 16ms apart, each counted by its size, K437), the
  // wheel still busy as the wrap lands on Today…
  await wheelSteps(page, Array<number>(3).fill(120))
  await page.waitForTimeout(300)
  expect(await top()).toBe(0)
  // …then at once up again: back to Food, not swallowed.
  await wheelSteps(page, Array<number>(3).fill(-120))
  await page.waitForTimeout(500)
  expect(await top()).toBe(food)
})

test('each push the same way moves one screen, and keeps going round (K94, K345)', async ({
  page,
}) => {
  // Tall enough for all of Today: a push through a taller screen scrolls to its foot first.
  await page.setViewportSize({ width: 1280, height: 1400 })
  await openApp(page)
  await page.mouse.move(640, 400)
  const [today, ex, cardio, food] = await rests(page)
  // A push of two clicks of a mouse wheel, 200ms apart: a screen each.
  const down: number[] = []
  for (let i = 0; i < 5; i++) down.push(await push(page, 120))
  expect(down).toEqual([cardio, food, today, ex, cardio])
  const up: number[] = []
  for (let i = 0; i < 5; i++) up.push(await push(page, -120))
  expect(up).toEqual([ex, today, food, cardio, ex])
})

/** A swipe: the finger speeding up to `peak`, then momentum fading by `fade` a step, `n` steps. */
function swipe(peak: number, fade: number, n: number): number[] {
  const size = Math.abs(peak)
  const way = Math.sign(peak)
  const ramp = [0.1, 0.2, 0.4, 0.6, 0.8, 1].map((k) => Math.max(1, Math.round(size * k)))
  const coast = Array.from({ length: n }, (_, i) => Math.max(1, Math.round(size * fade ** i)))
  return [...ramp, ...coast].map((d) => way * d)
}

test('two swipes move twice, the second made while the first still coasts (K95)', async ({
  page,
}) => {
  await openApp(page)
  const [, ex, cardio, food] = await rests(page)
  // The second swipe cuts the first one's momentum off about a third of a second in.
  await wheelSteps(page, [...swipe(40, 0.98, 15), ...swipe(40, 0.98, 80)])
  await page.waitForTimeout(700)
  expect(await page.evaluate(() => Math.round(window.scrollY))).toBe(food)
  // And back up the same way: two swipes, two screens.
  await wheelSteps(page, [...swipe(-40, 0.98, 15), ...swipe(-40, 0.98, 80)])
  await page.waitForTimeout(700)
  expect(await page.evaluate(() => Math.round(window.scrollY))).toBe(ex)
  expect(cardio).toBeGreaterThan(ex)
})

test('two clicks of a mouse wheel move once, four twice; one made mid-sprint is let go (K96, K345)', async ({
  page,
}) => {
  await openApp(page)
  await page.mouse.move(640, 400)
  const [today, ex, cardio, food] = await rests(page)
  expect(await push(page, 100)).toBe(cardio)
  expect(await push(page, 100)).toBe(food)
  // Two clicks up, and a third 80ms after the second: it lands mid-sprint and is let go, so it
  // counts for nothing, and one more after it holds.
  for (let i = 0; i < 2; i++) {
    await page.mouse.wheel(0, -100)
    await page.waitForTimeout(i < 1 ? 200 : 80)
  }
  await page.mouse.wheel(0, -100)
  await page.waitForTimeout(500)
  expect(await scrollTop(page)).toBe(cardio)
  expect(await clicks(page, 1, -100, 200)).toEqual([cardio])
  expect(today).toBe(0)
  expect(ex).toBeLessThan(cardio!)
})

test('a small scroll moves one screen, though its momentum comes merged mid-sprint (K96)', async ({
  page,
}) => {
  await openApp(page, { noCardio: true })
  const [, , cardio] = await rests(page)
  // The finger moves a little; then, while the page sprints, the browser sends the momentum late,
  // every third frame carrying four steps' worth after 64ms.
  const steps: [number, number][] = [
    [3, 16],
    [6, 16],
    [10, 16],
    [14, 16],
    [12, 16],
  ]
  let d = 12
  for (let i = 0; i < 40; i++) {
    d *= 0.93
    const merged = i % 3 === 1
    steps.push([Math.max(1, Math.round(merged ? d * 4 : d)), merged ? 64 : 16])
  }
  await page.evaluate(async (steps) => {
    for (const [deltaY, wait] of steps) {
      const event = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })
      ;(document.elementFromPoint(640, 400) ?? document.body).dispatchEvent(event)
      if (!event.defaultPrevented) window.scrollBy(0, deltaY)
      await new Promise((resolve) => setTimeout(resolve, wait))
    }
  }, steps)
  await page.waitForTimeout(800)
  expect(await page.evaluate(() => Math.round(window.scrollY))).toBe(cardio)
})

test('prints each tracker on a page of its own, the week over each (K97)', async ({ page }) => {
  await openApp(page)
  await page.emulateMedia({ media: 'print' })
  // However many trackers the week shows: a new account's three here.
  // Today isn't on paper (K432).
  await expect(page.getByTestId('today-screen').first()).toBeHidden()
  const trackers = '[data-planner-screen]:not([data-tracker=":today"])'
  const screens = await page.locator(trackers).count()
  expect(screens).toBeGreaterThan(1)
  const weeks = page.locator('[data-slot="section-week"]')
  await expect(weeks).toHaveCount(screens)
  for (const week of await weeks.all()) await expect(week).toBeVisible()
  const breaks = await page
    .locator(trackers)
    .evaluateAll((all) => all.map((el) => getComputedStyle(el).breakBefore))
  expect(breaks).toEqual(['auto', ...Array<string>(screens - 1).fill('page')])
  const pdf = (await page.pdf({ format: 'A4' })).toString('latin1')
  expect(pdf.match(/\/Type\s*\/Page[^s]/g)).toHaveLength(screens)
})

test('a tracker with few rows keeps them at 74g on a mouse, from the top of its screen (K110, K114, K347)', async ({
  page,
}) => {
  // Cardio has two rows: before K110 they stretched to fill the screen.
  await openApp(page)
  const cardio = await page.evaluate(() => {
    const screen = document.querySelector('[aria-labelledby="tracker-cardio-heading"]')!
    const rows = [...screen.querySelectorAll('[role="rowheader"]')].map((r) =>
      r.getBoundingClientRect(),
    )
    const heading = screen.querySelector('#tracker-cardio-heading')!.getBoundingClientRect()
    const arrow = screen.querySelector('[data-testid="to-diet"]')!.getBoundingClientRect()
    const box = screen.getBoundingClientRect()
    return {
      rows: rows.map((r) => r.height),
      above: heading.top - box.top,
      below: box.bottom - rows.at(-1)!.bottom,
      arrowFoot: box.bottom - arrow.bottom,
    }
  })
  expect(cardio.rows).toHaveLength(2)
  // 1280 × 800 makes g 1px: the cap is 74g on a fine pointer (K347), not 82g.
  for (const h of cardio.rows) expect(h).toBeLessThanOrEqual(74.5)
  // The heading at the top, as on a page; the space left over under the rows; the arrow at the foot.
  expect(cardio.above).toBeLessThan(40)
  expect(cardio.below).toBeGreaterThan(200)
  expect(cardio.arrowFoot).toBeLessThan(40)
})

/** The height of a tracker's first box (its day-mark button) on the Strength or Cardio screen. */
function boxHeight(page: Page, id: string): Promise<number> {
  return page.evaluate((id) => {
    const screen = document.querySelector(`[aria-labelledby="tracker-${id}-heading"]`)!
    return screen.querySelector('[data-slot="day-mark-button"]')!.getBoundingClientRect().height
  }, id)
}

test.describe('the box cap on a mouse: 74g, never under a two-line row (K347)', () => {
  test('a three-row tracker has a 75px box at 1440 × 900, and an eight-row one with notes 69px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openApp(page, { moreCardio: 1, moreExercises: 3 })
    expect(Math.abs((await boxHeight(page, 'cardio')) - 75.3)).toBeLessThan(1)
    expect(Math.abs((await boxHeight(page, 'exercise')) - 69)).toBeLessThan(1)
  })

  test('a three-row tracker has a 54.4px box at 1288 × 645, as Strength with notes does', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1288, height: 645 })
    await openApp(page, { moreCardio: 1 })
    expect(Math.abs((await boxHeight(page, 'cardio')) - 54.4)).toBeLessThan(0.6)
    expect(Math.abs((await boxHeight(page, 'exercise')) - 54.4)).toBeLessThan(0.6)
  })
})

test.describe('the box cap on a touch screen keeps 82g (K347)', () => {
  test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true })

  test('an iPad held sideways: a three-row tracker has a 67.6px box', async ({ page }) => {
    await openApp(page, { moreCardio: 1 })
    expect(
      await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches),
    ).toBe(false)
    expect(Math.abs((await boxHeight(page, 'cardio')) - 67.6)).toBeLessThan(0.6)
  })
})

test('Edit plan’s screens and bar hold no + or bin: the sidebar has Add and Delete tracker, for the tracker on show (K369, K373)', async ({
  page,
}) => {
  await openApp(page)
  await page.keyboard.press('e')
  await expect(page.locator('html.edit-screens')).toHaveCount(1)
  const ids = await page
    .locator('[data-planner-screen]')
    .evaluateAll((els) => els.map((el) => el.getAttribute('data-tracker')!))
  expect(ids.length).toBeGreaterThan(1)
  for (const id of ids) {
    const screen = page.locator(`[aria-labelledby="tracker-${id}-heading"]`)
    await expect(screen.getByTestId(`add-${id}`)).toHaveCount(0)
    await expect(screen.getByTestId(`delete-${id}`)).toHaveCount(0)
    await expect(screen.getByRole('button', { name: /^(Add .* to |Delete )/ })).toHaveCount(0)
  }
  const bar = page.locator('[data-slot="bar"]')
  await expect(bar.getByRole('button', { name: /^(Add|Delete) / })).toHaveCount(0)
  await openSidebar(page)
  const sidebar = page.locator('[data-slot="sidebar"]')
  await expect(sidebar.getByTestId('sidebar-add')).toHaveText('Add exerciseA')
  await expect(sidebar.getByTestId('sidebar-delete-exercise')).toHaveAccessibleName(
    'Delete tracker Strength',
  )
})

test('Edit plan on and off keeps the tracker on show, its top under the bar or the week (K115)', async ({
  page,
}) => {
  await openApp(page)
  const tops = () =>
    page.evaluate(() => {
      const band = [
        ...document.querySelectorAll<HTMLElement>('[data-slot="week-band"], [data-slot="bar"]'),
      ]
        .filter((b) => getComputedStyle(b).position === 'sticky')
        .map((b) => b.getBoundingClientRect().bottom)[0]!
      const at = (id: string) =>
        document.querySelector(`[aria-labelledby="${id}"]`)!.getBoundingClientRect().top - band
      return {
        cardio: Math.round(at('tracker-cardio-heading')),
        food: Math.round(at('tracker-diet-heading')),
      }
    })
  await page.getByTestId('to-cardio').click()
  await page.waitForTimeout(700)
  expect(Math.abs((await tops()).cardio)).toBeLessThanOrEqual(1)
  await page.keyboard.press('e')
  await page.waitForTimeout(400)
  expect(Math.abs((await tops()).cardio)).toBeLessThanOrEqual(1)
  await page.getByTestId('to-diet').click()
  await page.waitForTimeout(700)
  await page.keyboard.press('e')
  await page.waitForTimeout(400)
  expect(Math.abs((await tops()).food)).toBeLessThanOrEqual(1)
})

test('Edit plan draws no line along the window’s top: the bar alone says it is on (K314)', async ({
  page,
}) => {
  await openApp(page)
  await page.keyboard.press('e')
  await expect(page.getByTestId('edit-plan-button').filter({ hasText: 'Save' })).toHaveCount(1)
  await settle(page)
  await expect(page.locator('[data-slot="edit-frame"]')).toHaveCount(0)
  // The window's top 8px is the bar's, in its own canvas, with no other colour over it.
  const top = await page.evaluate(() => {
    const at = document.elementFromPoint(400, 4) as HTMLElement | null
    const bar = document.querySelector('[data-slot="bar"]')!
    const probe = document.createElement('div')
    probe.style.borderTopColor = 'var(--edit)'
    document.body.append(probe)
    const edit = getComputedStyle(probe).borderTopColor
    probe.remove()
    const blue = [...document.querySelectorAll<HTMLElement>('body *')].filter((el) => {
      const s = getComputedStyle(el)
      return s.position === 'fixed' && parseFloat(s.borderTopWidth) > 0 && s.borderTopColor === edit
    })
    return { inBar: !!at && bar.contains(at), blue: blue.length }
  })
  expect(top).toEqual({ inBar: true, blue: 0 })
})

test('after Add, the page stays on the tracker it was adding to, focus on Edit plan’s Menu (K111, K318, K373)', async ({
  page,
}) => {
  // Five exercises at Edit plan's 100u rows already run past an 800px window, so the sixth makes
  // Exercises a tall screen with Add near its foot, where the browser's own scroll left the page
  // across two trackers and the sprint moved on to Cardio.
  await openApp(page)
  await page.keyboard.press('e')
  await expect(page.getByTestId('edit-plan-button').filter({ hasText: 'Save' })).toHaveCount(1)
  const toggle = page.getByTestId('bar-sidebar-toggle')
  await page.keyboard.press('a')
  await page.getByLabel('Name', { exact: true }).fill('Lunges')
  await page.getByLabel('Name', { exact: true }).press('Enter')
  // The way back to the week: Escape, the modal has no × on a laptop (K404).
  await closeActivity(page)
  await expect(toggle).toBeFocused()
  await page.waitForTimeout(700)
  const at = await page.evaluate(() => {
    const bar = document.querySelector('[data-slot="bar"]')!.getBoundingClientRect().bottom
    const [exercises, cardio] = [...document.querySelectorAll('[data-planner-screen]')].map((s) =>
      s.getBoundingClientRect(),
    )
    return {
      bar,
      vh: innerHeight,
      exercisesTop: exercises!.top,
      exercisesBottom: exercises!.bottom,
      cardioTop: cardio!.top,
    }
  })
  // Exercises fills the window: the next tracker's top is out of sight.
  expect(at.exercisesTop).toBeLessThanOrEqual(at.bar + 1)
  expect(at.exercisesBottom).toBeGreaterThanOrEqual(at.vh - 1)
  expect(at.cardioTop).toBeGreaterThanOrEqual(at.vh - 1)
})

test('Edit plan is one tracker per screen too, each resting under the sticky bar (K99)', async ({
  page,
}) => {
  await openApp(page)
  await page.keyboard.press('e')
  await expect(page.getByTestId('edit-plan-button').filter({ hasText: 'Save' })).toHaveCount(1)
  // Measure once the bar stands in the band's place and the page is still (K350, K373).
  await page.waitForFunction(
    () =>
      document.querySelector('main')!.getAnimations().length === 0 &&
      document.querySelector('[data-slot="bar"]')!.getAnimations().length === 0,
  )
  const place = () =>
    page.evaluate(() => {
      const bar = document.querySelector('[data-slot="bar"]')!.getBoundingClientRect().bottom
      const screens = [...document.querySelectorAll('[data-planner-screen]')].map((s) =>
        s.getBoundingClientRect(),
      )
      return {
        bar: Math.round(bar),
        tops: screens.map((s) => Math.round(s.top)),
        // A screen's foot inside the window, below the bar: two trackers show.
        across: screens
          .slice(0, -1)
          .some((s) => s.bottom > bar + 1 && s.bottom < window.innerHeight - 1),
      }
    })
  // Each screen is at least the window less the bar (option B: Edit plan's rows, from the top).
  const first = await place()
  const heights = await page.evaluate(() =>
    [...document.querySelectorAll('[data-planner-screen]')].map((s) => s.clientHeight),
  )
  for (const h of heights) expect(h).toBeGreaterThanOrEqual(800 - first.bar - 1)
  // A mouse wheel's notches 700ms apart, each a push forgotten before the next (K345), scroll
  // Exercises to its foot and hold there: never two trackers showing, and never on to Cardio.
  await page.mouse.move(640, 500)
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, 120)
    await page.waitForTimeout(700)
    const at = await place()
    expect(at.across).toBe(false)
    expect(at.tops[1]!).toBeGreaterThanOrEqual(800 - 1)
  }
  // Two clicks close together: on to Cardio, under the bar.
  for (let i = 0; i < 2; i++) {
    await page.mouse.wheel(0, 120)
    await page.waitForTimeout(200)
  }
  await page.waitForTimeout(500)
  const at = await place()
  expect(at.across).toBe(false)
  expect(Math.abs(at.tops[1]! - at.bar)).toBeLessThanOrEqual(1)
  // The arrow at Cardio's foot goes on to Food, its top just under the bar.
  await page.getByTestId('to-diet').click()
  await page.waitForTimeout(700)
  const food = await place()
  expect(Math.abs(food.tops[2]! - food.bar)).toBeLessThanOrEqual(1)
})

test('Edit plan: the bar takes the band’s place in a frame, nothing sliding or fading, the page staying put, in and out, under reduced motion too (K210 as K350 amends it, K373)', async ({
  page,
}) => {
  await openApp(page)
  // Each frame after E: the bar's top, the first tracker's screen's top and the bar's opacity.
  const frames = () =>
    page.evaluate(async () => {
      const bar = document.querySelector<HTMLElement>('[data-slot="bar"]')!
      const screen = () =>
        document
          .querySelector('[data-planner-screen][data-tracker="exercise"]')!
          .getBoundingClientRect().top
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }))
      const out: { bar: number; screen: number; opacity: number }[] = []
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => requestAnimationFrame(r))
        out.push({
          bar: Math.round(bar.getBoundingClientRect().top),
          screen: Math.round(screen()),
          opacity: Number(getComputedStyle(bar).opacity),
        })
      }
      return out
    })
  /** How far a value moved over the frames. */
  const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs)
  // Every motion done, the page's and the bar's, and the sprint's scroll with them.
  const still = async () => {
    await page.waitForFunction(
      () =>
        document.querySelector('main')!.getAnimations().length === 0 &&
        document.querySelector('[data-slot="bar"]')!.getAnimations().length === 0,
    )
    await page.waitForTimeout(400)
  }
  const editing = page.locator('html.edit-screens')
  const bar = page.locator('[data-slot="bar"]')
  // Opening: the bar is the band's line in the band's place (K350), at the top from the first
  // frame, wholly drawn; the page under it stays put.
  const opening = await frames()
  await expect(editing).toHaveCount(1)
  expect(opening.map((f) => f.bar)).toEqual(Array(30).fill(0))
  expect(opening.map((f) => f.opacity)).toEqual(Array(30).fill(1))
  expect(spread(opening.map((f) => f.screen))).toBeLessThanOrEqual(1)
  await still()
  // Closing: the bar goes out of sight in a frame, the page staying put.
  const closing = await frames()
  await expect(editing).toHaveCount(0)
  expect(closing.at(-1)!.bar).toBeLessThan(0)
  expect(closing.filter((f) => f.bar < 0)).toHaveLength(closing.length)
  expect(spread(closing.map((f) => f.screen))).toBeLessThanOrEqual(1)
  await still()
  // Under reduced motion the same: no fade, nothing moves.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const reduced = await frames()
  await expect(editing).toHaveCount(1)
  expect(reduced.map((f) => f.opacity)).toEqual(Array(30).fill(1))
  expect(reduced.map((f) => f.bar)).toEqual(Array(30).fill(0))
  expect(spread(reduced.map((f) => f.screen))).toBeLessThanOrEqual(1)
  await expect(bar).toHaveClass(/sticky/)
})

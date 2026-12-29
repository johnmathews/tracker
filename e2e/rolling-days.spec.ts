// Week view's rolling windows (K243–K247): Last 7 days and Last 14 days end on today, the
// right-most column. Each day is its own week's: a press on last Saturday saves to last week. On a
// phone the days are one strip that scrolls sideways a day at a time and ends at today (K252).
import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectNoSidewaysScroll, leaveSettings, openApp, settle } from './support'

const bandTitle = (page: Page) => page.locator('[data-slot="week-band"] h1')
const strength = (page: Page) =>
  page.locator('section[data-tracker="exercise"][data-planner-screen]').getByTestId('exercise-grid')
const heads = (page: Page) =>
  strength(page).locator('[data-testid="day-head"] [data-slot="day-name"]')

/**
 * How many of a grid's days are wholly on show inside it, the last of them today's: a phone's
 * strip (K252).
 */
async function onShow(grid: ReturnType<typeof strength>): Promise<number> {
  await grid.scrollIntoViewIfNeeded()
  await settle(grid.page())
  return grid.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const heads = [...el.querySelectorAll('[data-testid="day-head"]')].map((h) =>
      h.getBoundingClientRect(),
    )
    const shown = heads.filter((r) => r.left >= box.left - 1 && r.right <= box.right + 1)
    const today = el.querySelector('[data-testid="day-head"][aria-current="date"]')!
    const last = today.getBoundingClientRect()
    return Math.abs(last.right - box.right) <= 1 ? shown.length : -1
  })
}

/** Settings › Appearance › Week view, then back to the week. */
async function pickView(page: Page, name: 'Mon–Sun' | 'Last 7 days' | 'Last 14 days') {
  await page.goto('/#/settings/appearance')
  await page.getByTestId('week-view-control').getByRole('button', { name }).click()
  await leaveSettings(page)
  await settle(page)
}

/**
 * Presses a control of the bar from the keyboard. On the week the bar is out of sight and only the
 * keyboard brings it down (K25, K359), so its arrows are pressed as a keyboard presses them.
 */
async function pressInBar(page: Page, control: Locator): Promise<void> {
  await page.keyboard.press('Shift')
  await control.focus()
  await control.press('Enter')
}

/** Settings › Appearance › Shade even weeks on, then back to the week. */
async function shadeOn(page: Page) {
  await page.goto('/#/settings/appearance')
  const shade = page.getByTestId('shade-weeks')
  await expect(shade).toHaveAttribute('aria-checked', 'false')
  await shade.click()
  await expect(shade).toHaveAttribute('aria-checked', 'true')
  await leaveSettings(page)
  await settle(page)
}

test.describe('desktop, 1280 wide', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('Last 7 days ends on today, and a press on last Saturday saves to last week', async ({
    page,
  }) => {
    await openApp(page)
    await pickView(page, 'Last 7 days')
    // Wednesday 21 October: Thursday 15 to today.
    await expect(bandTitle(page)).toHaveText('Last 7 days')
    await expect(heads(page)).toHaveText(['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'])
    const grid = strength(page)
    await expect(grid.locator('[data-testid="day-head"]').last()).toHaveAttribute(
      'aria-current',
      'date',
    )
    const saturday = grid.getByRole('button', { name: /, Saturday 17 October$/ }).first()
    const sent = page.waitForRequest(
      (r) => r.method() === 'PUT' && /\/api\/ticks\/exercise\/2026-10-12\/[^/]+\/5$/.test(r.url()),
    )
    // The press counts a set on last week's Saturday, its sixth day.
    await saturday.click()
    await sent

    // Seven days back (← outside a grid, K133), then View today.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.keyboard.press('ArrowLeft')
    await expect(bandTitle(page)).toHaveText('8–14 October')
    await page.getByTestId('band-this-week-button').click()
    await expect(bandTitle(page)).toHaveText('Last 7 days')
  })

  test('Last 14 days has 14 columns across three weeks, and Mon–Sun is the week again', async ({
    page,
  }) => {
    await openApp(page)
    await pickView(page, 'Last 14 days')
    await expect(bandTitle(page)).toHaveText('Last 14 days')
    await expect(heads(page)).toHaveCount(14)
    await expect(heads(page).first()).toHaveText('Thu')
    await pickView(page, 'Mon–Sun')
    await expect(bandTitle(page)).toHaveText('19–25 October')
    await expect(heads(page)).toHaveText(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
  })
})

test.describe('an even week’s shade and the sliding days (K248–K250)', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('shades week 42 in Last 14 days once Shade even weeks is on, and Mon–Sun not at all', async ({
    page,
  }) => {
    await openApp(page)
    await pickView(page, 'Last 14 days')
    // Off by default: every week shares one background.
    await expect(strength(page).locator('[data-shade]')).toHaveCount(0)
    await shadeOn(page)
    // 8–11 October in week 41, 12–18 in week 42, 19–21 in week 43.
    const shaded = await strength(page)
      .locator('[data-testid="day-head"]')
      .evaluateAll((hs) => hs.map((h) => h.hasAttribute('data-shade')))
    expect(shaded).toEqual([
      ...Array(4).fill(false),
      ...Array(7).fill(true),
      ...Array(3).fill(false),
    ])
    const tile = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--tile').trim(),
    )
    const fill = await strength(page)
      .locator('td[data-shade]')
      .first()
      .evaluate((td) => getComputedStyle(td).backgroundColor)
    const probe = await page.evaluate((c) => {
      const el = document.createElement('div')
      el.style.backgroundColor = c
      document.body.append(el)
      const out = getComputedStyle(el).backgroundColor
      el.remove()
      return out
    }, tile)
    expect(fill).toBe(probe)
    await pickView(page, 'Mon–Sun')
    await expect(strength(page).locator('[data-shade]')).toHaveCount(0)
  })

  test('slides the days and holds the names still when the week moves', async ({ page }) => {
    await openApp(page)
    await pickView(page, 'Last 7 days')
    const name = strength(page).locator('tbody th').first()
    const at = (await name.boundingBox())!
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.keyboard.press('ArrowLeft')
    const box = page.locator('section[data-tracker="exercise"] [data-slot="day-slide"]')
    await expect(box.locator('table')).toHaveCount(2)
    await expect(strength(page)).toHaveAttribute('data-sliding')
    const now = (await name.boundingBox())!
    // Where the page rests a tracker after Today is within a pixel: it scrolls by whole ones (K432).
    expect({ ...now, y: 0 }).toEqual({ ...at, y: 0 })
    expect(Math.abs(now.y - at.y)).toBeLessThan(1)
    await expect(box).toHaveCount(0)
    await expect(strength(page)).not.toHaveAttribute('data-sliding')
    await expect(bandTitle(page)).toHaveText('8–14 October')
  })

  test('fades the new days in, with nothing sliding, under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openApp(page)
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.keyboard.press('ArrowLeft')
    const box = page.locator('section[data-tracker="exercise"] [data-slot="day-slide"]')
    await expect(box.locator('table')).toHaveCount(1)
    await expect(box).toHaveCount(0)
  })
})

test.describe('phone held upright, 390 wide', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('Last 14 days scrolls sideways inside the grid, opening at today', async ({ page }) => {
    await openApp(page)
    await pickView(page, 'Last 14 days')
    // Upright, the strip shows a week's worth of days, and the title counts those (K274).
    await expect(page.getByTestId('week-label')).toHaveText('Last 7 days')
    const grid = strength(page)
    await grid.scrollIntoViewIfNeeded()
    const scroll = await grid.evaluate((el) => ({
      left: el.scrollLeft,
      max: el.scrollWidth - el.clientWidth,
    }))
    expect(scroll.max).toBeGreaterThan(0)
    expect(scroll.left).toBeCloseTo(scroll.max, 0)
    const today = grid.locator('[data-testid="day-head"][aria-current="date"]')
    const box = (await today.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(390)
    // The page itself never scrolls sideways; only the days do.
    await expectNoSidewaysScroll(page)
  })
})

test.describe('a phone’s strip of days, 390 wide (K252)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  /** The finger drags the days from `x0` to `x1` across the first day box, then lifts. */
  /**
   * A finger's swipe across the days. Lifted while still moving, the strip glides on by as much as the
   * machine's timing gives it; with `still`, the finger stops first, so the days rest where it left them.
   */
  async function drag(page: Page, x0: number, x1: number, still = false): Promise<void> {
    const cdp = await page.context().newCDPSession(page)
    const box = (await strength(page)
      .locator('[data-slot="day-mark-button"]')
      .first()
      .boundingBox())!
    const y = box.y + box.height / 2
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] })
    for (let i = 1; i <= 10; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x0 + ((x1 - x0) * i) / 10, y }],
      })
      await page.waitForTimeout(16)
    }
    if (still) {
      await page.waitForTimeout(150)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1, y }] })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(600)
  }
  const lefts = (page: Page) =>
    page
      .locator('[data-planner-screen] table[role="grid"]')
      .evaluateAll((els) => els.map((el) => Math.round(el.scrollLeft)))

  test('an activity only an earlier week has is a row in that week, and not in this one (K386)', async ({
    page,
  }) => {
    await openApp(page, {
      seed: (s) => {
        const plans = s.exercise.plans as Record<string, { id: string; name: string }[]>
        const now = plans['2026-10-19']!
        plans['2026-10-12'] = [
          ...now,
          { id: 'old', name: 'Wall sits', reps: 10, target: 3 } as (typeof now)[number],
        ]
      },
    })
    const old = strength(page).getByTestId('item-name').filter({ hasText: 'Wall sits' })
    await expect(page.getByTestId('week-label')).toHaveText('19–25 October')
    await expect(old).toHaveCount(0)
    await drag(page, 40, 370)
    await expect(old).toHaveCount(1)
  })

  /** Strength with `now` exercises this week and `before` last week. */
  const openWith = (page: Page, now: number, before: number) => {
    const rows = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: `r${i}`,
        name: `Exercise ${i + 1}`,
        reps: 10,
        target: 2,
      }))
    return openApp(page, {
      seed: (s) => {
        const plans = s.exercise.plans as Record<string, ReturnType<typeof rows>>
        plans['2026-10-19'] = rows(now)
        plans['2026-10-12'] = rows(before)
      },
    })
  }
  /** How far a tracker's top is under the band, and its foot under the window's. */
  const stands = (page: Page, id: string) =>
    page.locator(`section[data-tracker="${id}"][data-planner-screen]`).evaluate((el) => {
      const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect()
      const box = el.getBoundingClientRect()
      return { top: box.top - band.bottom, foot: box.bottom - window.innerHeight }
    })
  /** Rests the page on a tracker's top or its foot. */
  async function restAt(page: Page, id: string, edge: 'top' | 'foot'): Promise<void> {
    const by = (await stands(page, id))[edge]
    await page.evaluate((by) => window.scrollTo(0, window.scrollY + by), by)
    await expect.poll(async () => Math.abs((await stands(page, id))[edge])).toBeLessThanOrEqual(1)
    await settle(page)
  }

  test('the tracker being read stays put as one above it loses rows (K389)', async ({ page }) => {
    await openWith(page, 14, 3)
    await restAt(page, 'cardio', 'top')
    await pressInBar(page, page.getByRole('button', { name: 'Previous week' }))
    await expect(strength(page).getByTestId('item-name')).toHaveCount(3)
    await settle(page)
    expect(Math.abs((await stands(page, 'cardio')).top)).toBeLessThanOrEqual(1)
    await expect(page.getByTestId('band-name')).toHaveText('Cardio')
  })

  for (const before of [3, 11])
    test(`read at its foot, a tracker of 14 rows stays on show in a week with ${before} (K389)`, async ({
      page,
    }) => {
      await openWith(page, 14, before)
      await restAt(page, 'exercise', 'foot')
      await pressInBar(page, page.getByRole('button', { name: 'Previous week' }))
      await expect(page.getByTestId('week-label')).toHaveText('12–18 October')
      await expect(strength(page).getByTestId('item-name')).toHaveCount(before)
      await settle(page)
      await expect(page.getByTestId('band-name')).toHaveText('Strength')
      // Inside its own screen, with none of the next tracker's in the window.
      const at = await stands(page, 'exercise')
      expect(at.top).toBeLessThanOrEqual(1)
      expect(at.foot).toBeGreaterThanOrEqual(-1)
    })

  test('Mon–Sun runs back weeks a day at a time, to this Sunday, and the title follows', async ({
    page,
  }) => {
    await openApp(page)
    const label = page.getByTestId('week-label')
    await expect(label).toHaveText('19–25 October')
    const grid = strength(page)
    expect(await onShow(grid)).toBe(-1)
    // No stripes by default; with Shade even weeks on, weeks are shaded by their number.
    expect(await grid.locator('[data-testid="day-head"][data-shade]').count()).toBe(0)
    await shadeOn(page)
    expect(await onShow(grid)).toBe(-1)
    // It opens on this week, Sunday its last day, with weeks before it.
    const names = await grid
      .locator('[data-testid="day-head"]')
      .evaluateAll((els) =>
        els.map((el) => el.querySelector('[data-slot="day-name"]')!.textContent),
      )
    expect(names.length).toBeGreaterThan(14)
    expect(names.at(-1)).toBe('Sun')
    expect(await grid.locator('[data-testid="day-head"][data-shade]').count()).toBeGreaterThan(0)

    // The finger drags the days right: earlier days come in, and the strip rests on a day.
    await drag(page, 40, 360)
    await expect(label).not.toHaveText('19–25 October')
    const col = await grid.evaluate((el) => el.clientWidth / 7)
    const left = await grid.evaluate((el) => el.scrollLeft)
    expect(Math.abs(left / col - Math.round(left / col))).toBeLessThan(0.05)
    // Every tracker's days rest on the same day.
    expect(new Set(await lefts(page)).size).toBe(1)
  })

  test('View current week shows once no day of this week is on show (K390)', async ({ page }) => {
    await openApp(page)
    const label = page.getByTestId('week-label')
    const link = page.getByTestId('band-this-week-button')
    await expect(label).toHaveText('19–25 October')
    await expect(link).toHaveCount(0)
    // Swiped back five or six days, today (Wednesday 21st) is off the screen, and Monday is not.
    await drag(page, 40, 305, true)
    await expect(label).toHaveText(/^1[34]–(19|20) October$/)
    await expect(link).toHaveCount(0)
    // A week further back, none are.
    await pressInBar(page, page.getByRole('button', { name: 'Previous week' }))
    await expect(link).toHaveText('View current week')
    // The bar the arrow is in still covers the band here, so its own link is pressed.
    await pressInBar(page, page.getByTestId('this-week-button'))
    await expect(label).toHaveText('19–25 October')
    await expect(link).toHaveCount(0)
  })

  test('the arrows scroll 7 days, View today goes back, and earlier weeks load', async ({
    page,
  }) => {
    await openApp(page)
    await pickView(page, 'Last 7 days')
    const label = page.getByTestId('week-label')
    await expect(label).toHaveText('Last 7 days')
    const grid = strength(page)
    expect(await onShow(grid)).toBe(7)
    // The strip holds four weeks at first, from Monday 28 September. Resting within two weeks of
    // its start, it loads earlier weeks, the same days still on show.
    const before = await grid.locator('[data-testid="day-head"]').count()
    await pressInBar(page, page.getByRole('button', { name: 'Previous week' }))
    await expect(label).toHaveText('8–14 October')
    await expect
      .poll(() => grid.locator('[data-testid="day-head"]').count())
      .toBeGreaterThan(before)
    await expect(label).toHaveText('8–14 October')
    await pressInBar(page, page.getByRole('button', { name: 'Previous week' }))
    await expect(label).toHaveText('1–7 October')
    await pressInBar(page, page.getByRole('button', { name: 'Previous week' }))
    await expect(label).toHaveText('24–30 September')
    // Presses before the strip lands add up.
    await pressInBar(page, page.getByRole('button', { name: 'Next week' }))
    await pressInBar(page, page.getByRole('button', { name: 'Next week' }))
    await expect(label).toHaveText('8–14 October')
    await expect(page.getByTestId('this-week-button')).toHaveText('View today')
    await pressInBar(page, page.getByTestId('this-week-button'))
    await expect(label).toHaveText('Last 7 days')
    expect(await onShow(grid)).toBe(7)
    await expectNoSidewaysScroll(page)
  })

  test('Edit plan opens on the week on show, and the strip comes back to it', async ({ page }) => {
    await openApp(page)
    await pickView(page, 'Mon–Sun')
    const label = page.getByTestId('week-label')
    await pressInBar(page, page.getByRole('button', { name: 'Previous week' }))
    await expect(label).toHaveText('12–18 October')
    await page.keyboard.press('e')
    // Edit plan's bar holds the tracker's name, not the week (K370): the week is the h1.
    await expect(bandTitle(page)).toHaveText('12–18 October')
    await expect(strength(page).locator('[data-testid="day-head"]')).toHaveCount(7)
    await page.keyboard.press('Escape')
    await expect(label).toHaveText('12–18 October')
    expect(new Set(await lefts(page)).size).toBe(1)
  })
})

test.describe('phone on its side, 750 × 340', () => {
  // An iPhone held on its side leaves the page about 750px: the week folds, at a phone's type a
  // step smaller, and the window's days share the width (K251).
  test.use({ viewport: { width: 750, height: 340 }, hasTouch: true, isMobile: true })

  test('Last 14 days fits every day across at 18px type, and Last 7 days keeps a seventh each (K251)', async ({
    page,
  }) => {
    await openApp(page)
    await pickView(page, 'Last 14 days')
    const grid = strength(page)
    // The strip's last fourteen days are on show, each a fourteenth of the grid (K252).
    expect(await onShow(grid)).toBe(14)
    const today = grid.locator('[data-testid="day-head"][aria-current="date"]')
    const box = (await today.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(750)
    const size = (sel: string) =>
      grid
        .locator(sel)
        .first()
        .evaluate((el) => getComputedStyle(el).fontSize)
    expect(await size('[data-testid="item-name"]')).toBe('18px')
    expect(await size('[data-slot="day-name"]')).toBe('18px')
    await expectNoSidewaysScroll(page)
    // The bar's controls on show (not the 1px skip link) keep a 44px target with the type a step
    // smaller.
    const small = await page
      .locator('[data-slot="bar"] button, [data-slot="bar"] a')
      .evaluateAll(
        (els) =>
          els
            .map((el) => el.getBoundingClientRect())
            .filter((r) => r.width > 1 && (r.width < 44 || r.height < 44)).length,
      )
    expect(small).toBe(0)

    await pickView(page, 'Last 7 days')
    expect(await onShow(strength(page))).toBe(7)
    const width = await strength(page)
      .locator('[data-testid="day-head"]')
      .last()
      .evaluate((el) => el.getBoundingClientRect().width)
    expect(width).toBeGreaterThan(90)
  })

  test("the days share the grid's own width, as wide as iOS Safari's safe areas leave it (K251)", async ({
    page,
  }) => {
    await openApp(page)
    await pickView(page, 'Last 14 days')
    // On its side iOS Safari keeps the page clear of the notch, so the grid is narrower than
    // 100vw less the margins.
    await page.addStyleTag({ content: 'body { padding-inline: 60px }' })
    await settle(page)
    expect(await onShow(strength(page))).toBe(14)
  })

  test("each tracker's name heads its screen, after Menu (K251, K374)", async ({ page }) => {
    await openApp(page)
    await pickView(page, 'Last 14 days')
    const screen = page.locator('section[data-tracker="exercise"][data-planner-screen]')
    await screen.evaluate((el) =>
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY),
    )
    await settle(page)
    const title = screen.getByRole('heading', { level: 2 })
    const box = (await title.boundingBox())!
    expect(box.width).toBeGreaterThan(20)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(340)
    // Menu starts the line, before the title; no handle is pinned at the top.
    const toggle = (await screen.getByTestId('line-sidebar-toggle-exercise').boundingBox())!
    expect(toggle.x + toggle.width).toBeLessThanOrEqual(box.x + 1)
    await expect(page.locator('[data-slot="bar-handle"]')).toHaveCount(0)
  })
})

test.describe('on paper', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('Last 14 days prints all fourteen days across landscape A4 (K247)', async ({ page }) => {
    await openApp(page)
    await pickView(page, 'Last 14 days')
    await page.emulateMedia({ media: 'print' })
    // A4 landscape less the 12mm margins: 273mm wide at 96 dpi.
    await page.setViewportSize({ width: 1032, height: 703 })
    await settle(page)
    const grid = strength(page)
    await expect(grid.locator('[data-testid="day-head"]')).toHaveCount(14)
    const fits = await grid.evaluate((el) => el.scrollWidth <= el.clientWidth)
    expect(fits).toBe(true)
    const today = grid.locator('[data-slot="day-mark-button"][aria-current="date"]').first()
    const box = (await today.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(1032)
  })
})

// The Today screen (K432, K433): the planner's first screen, before the trackers. What is planned
// for today and what can be done any day this week, by tracker, each marked with the tracker's own
// DayMark. It joins the screens' machinery: the push past an edge, the wrap, the arrows, the keys
// and the snaps on a phone. The clock is fixed to Wednesday 21 October 2026.
import { expect, test, type Page } from '@playwright/test'
import {
  THEMES,
  expectNoAxeViolations,
  expectNoSidewaysScroll,
  leaveSettings,
  openApp,
  openSidebar,
  settle,
  toTracker,
  touchArea,
  type MockState,
} from './support'

const MONDAY = '2026-10-19'

/** Gives an item recommended days this week (K415). */
function recommend(s: MockState, tracker: 'exercise' | 'cardio', item: string, days: string[]) {
  const { details, detailRevs } = s[tracker] as unknown as {
    details: Record<string, Record<string, object>>
    detailRevs: Record<string, Record<string, number>>
  }
  details[item] = { [MONDAY]: { ...details[item]?.[MONDAY], recommendedDays: days } }
  detailRevs[item] = { [MONDAY]: 1 }
}
/**
 * Push-ups, Back extensions and Running are planned for today, the first and the last marked already.
 * Cycling's last day, Tuesday, went by with its goal not met.
 */
function planToday(s: MockState): void {
  recommend(s, 'exercise', 'pu', ['mon', 'wed', 'fri', 'sun'])
  recommend(s, 'exercise', 'be', ['mon', 'wed', 'sat'])
  recommend(s, 'cardio', 'ru', ['wed', 'fri', 'sun'])
  recommend(s, 'cardio', 'cy', ['mon', 'tue'])
}

/** The same, with Labs › Today screen picked (K438). */
const withLayout = (todayLayout: 'beside' | 'above') => (s: MockState) => {
  planToday(s)
  s.settings = { accent: '#30d158', dailyPick: 3, foodPick: 2, todayLayout }
}

const today = (page: Page) => page.locator('[data-planner-screen][data-tracker=":today"]')
const planned = (page: Page) => today(page).getByTestId('today-planned')
const anyDay = (page: Page) => today(page).getByTestId('today-any-day')
const row = (page: Page, name: string) =>
  today(page)
    .getByTestId('today-row')
    .filter({ has: page.getByRole('link', { name, exact: true }) })
const mark = (page: Page, name: string) => row(page, name).locator('[data-slot="day-mark-button"]')
const inTracker = (page: Page, tracker: string, name: string) =>
  page
    .locator(`[data-planner-screen][data-tracker="${tracker}"]`)
    .getByRole('button', { name: new RegExp(`^${name}, Wednesday 21 October`) })
/** Both lists between the edges of a tracker's week, Any day under Planned (K438). */
async function expectFullWidth(page: Page): Promise<void> {
  const top = (await planned(page).boundingBox())!
  const below = (await anyDay(page).boundingBox())!
  const week = (await page.getByTestId('exercise-grid').boundingBox())!
  for (const list of [top, below]) {
    expect(Math.abs(list.x - week.x)).toBeLessThan(1)
    expect(Math.abs(list.x + list.width - (week.x + week.width))).toBeLessThan(1)
  }
  expect(below.y).toBeGreaterThanOrEqual(top.y + top.height)
}
const bandName = (page: Page) => page.locator('[data-slot="band-name"]')
/** How far the top of a screen is from the band's foot. */
const under = (page: Page, id: string) =>
  page.locator(`[data-planner-screen][data-tracker="${id}"]`).evaluate((el) => {
    const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect()
    return Math.abs(Math.round(el.getBoundingClientRect().top - band.bottom))
  })
/** Two clicks of a mouse wheel, a push past an edge (K345, K436), and the sprint's landing. */
async function push(page: Page, dy: number): Promise<void> {
  for (let i = 0; i < 2; i++) {
    await page.mouse.wheel(0, dy)
    await page.waitForTimeout(200)
  }
  await page.waitForTimeout(600)
}

test.describe('a laptop, 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('the app opens on it: today’s plan at full width over any day, by tracker (K432, K433, K438)', async ({
    page,
  }) => {
    await openApp(page, { today: true, seed: planToday })
    await expect(bandName(page)).toHaveText('Today')
    expect(await under(page, ':today')).toBe(0)
    await expect(planned(page).getByRole('heading', { level: 3 })).toHaveText(
      /^Planned for Wed 21 Oct\s*Two of three done$/,
    )
    await expect(planned(page).getByRole('heading', { level: 4 })).toHaveText([
      'Strength',
      'Cardio',
    ])
    await expect(planned(page).getByTestId('today-name')).toHaveText([
      'Push-ups',
      'Back extensions',
      'Running',
    ])
    await expect(row(page, 'Back extensions').getByTestId('today-standing')).toHaveText(
      '0 of 3 this week',
    )
    await expect(anyDay(page).getByRole('heading', { level: 3 })).toHaveText('Any day this week')
    await expect(row(page, 'Cycling').getByTestId('today-standing')).toHaveText(
      '1 of 2, planned for Tue',
    )
    await expectFullWidth(page)
    await expectNoSidewaysScroll(page)
  })

  test('a mark made here shows in the tracker, and one made there shows here', async ({ page }) => {
    await openApp(page, { today: true, seed: planToday })
    // The same name in both, its recommended day said.
    const name = 'Back extensions, Wednesday 21 October, today, recommended'
    await expect(mark(page, 'Back extensions')).toHaveAccessibleName(name)
    await expect(inTracker(page, 'exercise', 'Back extensions')).toHaveAccessibleName(name)
    const put = page.waitForRequest((r) => r.method() === 'PUT' && r.url().includes('/ticks/'))
    await mark(page, 'Back extensions').click()
    expect((await put).url()).toContain(`/ticks/exercise/${MONDAY}/be/2`)
    await expect(mark(page, 'Back extensions')).toHaveAttribute('aria-pressed', 'true')
    await expect(inTracker(page, 'exercise', 'Back extensions')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(today(page).getByTestId('today-count')).toHaveText('All three done')
    // The row stays in its place, and its week moves on.
    await expect(planned(page).getByTestId('today-name')).toHaveText([
      'Push-ups',
      'Back extensions',
      'Running',
    ])
    await expect(row(page, 'Back extensions').getByTestId('today-standing')).toHaveText(
      '1 of 3 this week',
    )
    // The other way round.
    await toTracker(page, 'exercise')
    await inTracker(page, 'exercise', 'Back extensions').focus()
    await page.keyboard.press('Backspace')
    await expect(mark(page, 'Back extensions')).toHaveAttribute('aria-pressed', 'false')
  })

  for (const layout of ['beside', 'above'] as const) {
    test(`Labs › Today screen, ${layout}: where each tracker’s name goes (K438)`, async ({
      page,
    }) => {
      await openApp(page, { today: true, seed: withLayout(layout) })
      await expectFullWidth(page)
      const name = (await planned(page).getByTestId('today-go-exercise').boundingBox())!
      const first = (await mark(page, 'Push-ups').boundingBox())!
      const second = (await mark(page, 'Back extensions').boundingBox())!
      const middle = (b: { y: number; height: number }) => b.y + b.height / 2
      if (layout === 'beside') {
        // Level with the first row, before it, and the rows start on one line.
        expect(name.x + name.width).toBeLessThan(first.x)
        expect(Math.abs(middle(name) - middle(first))).toBeLessThan(4)
      } else {
        expect(name.y + name.height).toBeLessThanOrEqual(first.y + 1)
        expect(first.x - name.x).toBeLessThan(12)
      }
      expect(second.x).toBeCloseTo(first.x, 0)
      expect(second.y).toBeGreaterThan(first.y + first.height)
      await expectNoSidewaysScroll(page)
      await expectNoAxeViolations(page)
    })
  }

  test('Labs › Today screen changes it, and a reload keeps the pick (K438)', async ({ page }) => {
    const s = await openApp(page, { today: true, seed: planToday })
    const nameX = async () =>
      (await planned(page).getByTestId('today-name').first().boundingBox())!.x
    const beside = await nameX()
    await page.goto('/#/settings/labs')
    await page
      .getByTestId('today-layout-control')
      .getByRole('button', { name: 'Names above' })
      .click()
    await expect.poll(() => s.settings).toMatchObject({ todayLayout: 'above' })
    await leaveSettings(page)
    await settle(page)
    expect(await nameX()).toBeLessThan(beside - 200)
    await page.reload()
    await settle(page)
    expect(await nameX()).toBeLessThan(beside - 200)
  })

  test('nothing planned says so, over what can be done any day', async ({ page }) => {
    await openApp(page, { today: true })
    await expect(planned(page)).toContainText('Nothing planned for today.')
    await expect(today(page).getByTestId('today-count')).toHaveCount(0)
    await expect(anyDay(page).getByTestId('today-row').first()).toBeVisible()
  })

  test('another week and Edit plan leave it out, and H brings it back', async ({ page }) => {
    await openApp(page, { today: true, seed: planToday })
    await page.keyboard.press('ArrowRight')
    await settle(page)
    await expect(today(page)).toHaveCount(0)
    await expect(bandName(page)).toHaveText('Strength')
    expect(await under(page, 'exercise')).toBe(0)
    await page.keyboard.press('h')
    await settle(page)
    await expect(bandName(page)).toHaveText('Today')
    expect(await under(page, ':today')).toBe(0)
    await page.keyboard.press('e')
    await settle(page)
    await expect(page.locator('html.edit-screens')).toHaveCount(1)
    await expect(today(page)).toHaveCount(0)
    await page.keyboard.press('h')
    await settle(page)
    await expect(page.locator('html.edit-screens')).toHaveCount(0)
    await expect(bandName(page)).toHaveText('Today')
  })

  test('H from another page, opened from Edit plan, goes to Today and out of Edit plan', async ({
    page,
  }) => {
    await openApp(page, { today: true, seed: planToday })
    await page.keyboard.press('e')
    await settle(page)
    await expect(page.locator('html.edit-screens')).toHaveCount(1)
    await page.keyboard.press('p')
    await expect(page.getByTestId('back-to-week')).toBeVisible()
    await page.keyboard.press('h')
    await settle(page)
    await expect(page.locator('html.edit-screens')).toHaveCount(0)
    await expect(bandName(page)).toHaveText('Today')
    expect(await under(page, ':today')).toBe(0)
  })

  test('another week from a tracker keeps that tracker on show, and so does coming back', async ({
    page,
  }) => {
    await openApp(page, { seed: planToday })
    await toTracker(page, 'cardio')
    await page.keyboard.press('ArrowLeft')
    await settle(page)
    await expect(bandName(page)).toHaveText('Cardio')
    expect(await under(page, 'cardio')).toBe(0)
    await page.keyboard.press('ArrowRight')
    await settle(page)
    await expect(today(page)).toHaveCount(1)
    await expect(bandName(page)).toHaveText('Cardio')
    expect(await under(page, 'cardio')).toBe(0)
  })

  test('a push past an edge moves on from it and wraps round over it (K92, K345)', async ({
    page,
  }) => {
    test.slow()
    await openApp(page, { today: true, seed: planToday })
    await page.mouse.move(640, 400)
    // Taller than the window with this much to do, so from its foot, as from a tall tracker's.
    await page.evaluate(() => {
      const today = document.querySelector('[data-planner-screen]')!.getBoundingClientRect()
      window.scrollTo({ top: today.bottom + scrollY - innerHeight, behavior: 'instant' })
    })
    await settle(page)
    await expect(bandName(page)).toHaveText('Today')
    await push(page, 100)
    await expect(bandName(page)).toHaveText('Strength')
    await push(page, -100)
    await expect(bandName(page)).toHaveText('Today')
    await push(page, -100)
    await expect(bandName(page)).toHaveText('Food')
    await push(page, 100)
    await expect(bandName(page)).toHaveText('Today')
    expect(await under(page, ':today')).toBe(0)
  })

  test('its arrow and a tracker’s name go to the tracker', async ({ page }) => {
    await openApp(page, { today: true, seed: planToday })
    await expect(today(page).getByTestId('to-exercise')).toHaveAccessibleName('Go to Strength')
    await today(page).getByTestId('to-exercise').click()
    await expect(bandName(page)).toHaveText('Strength')
    await page.keyboard.press('h')
    await settle(page)
    await planned(page).getByTestId('today-go-cardio').click()
    await settle(page)
    await expect(bandName(page)).toHaveText('Cardio')
    expect(await under(page, 'cardio')).toBe(0)
  })

  test('by keyboard: Skip to today, then each row’s mark and name in turn', async ({ page }) => {
    await openApp(page, { today: true, seed: planToday })
    await page.keyboard.press('Tab')
    await expect(page.getByTestId('skip-to-today')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(mark(page, 'Push-ups')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(row(page, 'Push-ups').getByTestId('today-name')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(mark(page, 'Back extensions')).toBeFocused()
    await page.keyboard.press('Space')
    await expect(mark(page, 'Back extensions')).toHaveAttribute('aria-pressed', 'true')
    await expect(mark(page, 'Back extensions')).toBeFocused()
    // The name opens the activity, and closing it puts focus back on this row, not the tracker's.
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#\/item\/exercise\/be$/)
    await settle(page)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(row(page, 'Back extensions').getByTestId('today-name')).toBeFocused()
    await expect(bandName(page)).toHaveText('Today')
  })

  test('Tab goes through every row down to the first tracker, and back up, each stop in sight', async ({
    page,
  }) => {
    test.slow()
    await openApp(page, { today: true, seed: planToday })
    const count = await today(page).getByTestId('today-row').count()
    // Taller than the window, so the page scrolls to follow.
    const tall = await today(page).evaluate((el) => el.getBoundingClientRect().height > innerHeight)
    expect(tall).toBe(true)
    /** What has focus: its row or test id, and whether it is wholly under the band and in the window. */
    const stop = () =>
      page.evaluate(() => {
        const el = document.activeElement as HTMLElement
        const box = el.getBoundingClientRect()
        const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect()
        return {
          mark: el.dataset.slot === 'day-mark-button' ? el.getAttribute('aria-label') : null,
          id: el.dataset.testid ?? null,
          tracker: el.closest<HTMLElement>('[data-planner-screen]')?.dataset.tracker ?? null,
          seen: box.top >= band.bottom - 1 && box.bottom <= innerHeight + 1,
        }
      })
    /** Presses `key` until focus is on `to` in a screen, resting each time; the marks passed. */
    const walk = async (key: string, to: (at: Awaited<ReturnType<typeof stop>>) => boolean) => {
      const marks: (string | null)[] = []
      for (let i = 0; i < 60; i++) {
        const at = await stop()
        if (to(at)) return marks
        if (at.tracker === ':today') {
          expect(at.seen, `${at.mark ?? at.id} in sight`).toBe(true)
          if (at.mark) marks.push(at.mark)
        }
        await page.keyboard.press(key)
        // Long enough for the page to rest, and to sprint if it would.
        await page.waitForTimeout(450)
      }
      throw new Error(`${key} never got there`)
    }
    await page.getByTestId('today-go-exercise').first().focus()
    const down = await walk('Tab', (at) => at.tracker === 'exercise')
    expect(down).toHaveLength(count)
    await expect(bandName(page)).toHaveText('Strength')
    const up = await walk('Shift+Tab', (at) => at.id === 'band-sidebar-toggle')
    expect(up).toEqual(down.toReversed())
    await expect(bandName(page)).toHaveText('Today')
  })

  test('no tracker is on show: the sidebar has no tracker’s group, A and D do nothing, E opens the first', async ({
    page,
  }) => {
    await openApp(page, { today: true, seed: planToday })
    await openSidebar(page)
    await expect(page.getByTestId('sidebar-progress')).toHaveCount(0)
    await expect(page.locator('[data-testid^="sidebar-delete-"]')).toHaveCount(0)
    await page.keyboard.press('Escape')
    for (const key of ['a', 'd']) await page.keyboard.press(key)
    await settle(page)
    await expect(page.locator('[role="dialog"], [role="alertdialog"]')).toHaveCount(0)
    await page.keyboard.press('e')
    await settle(page)
    await expect(page.getByTestId('name-field-exercise').first()).toBeVisible()
  })

  test('a page opened from it goes back to it, and one from a tracker to the tracker', async ({
    page,
  }) => {
    await openApp(page, { today: true })
    await page.keyboard.press('p')
    await expect(page.getByTestId('back-to-week')).toHaveText('Today')
    await page.getByTestId('back-to-week').click()
    await settle(page)
    await expect(bandName(page)).toHaveText('Today')
    await toTracker(page, 'cardio')
    await page.keyboard.press('p')
    await expect(page.getByTestId('back-to-week')).toHaveText('Cardio')
    await page.getByTestId('back-to-week').click()
    await settle(page)
    await expect(bandName(page)).toHaveText('Cardio')
  })

  for (const theme of THEMES) {
    test(`passes axe, ${theme}`, async ({ page }) => {
      await openApp(page, { today: true, theme, seed: planToday })
      await expectNoAxeViolations(page)
    })
  }
})

test.describe('a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('each layout the same: the name above, the week under each activity, marks of 44px, nothing sideways at 375px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await openApp(page, { today: true, seed: withLayout('beside') })
    const tracker = (await planned(page).getByTestId('today-go-cardio').boundingBox())!
    const run = (await mark(page, 'Running').boundingBox())!
    expect(tracker.y + tracker.height).toBeLessThanOrEqual(run.y + 1)
    expect(Math.abs(run.x - tracker.x)).toBeLessThan(6)
    await expect(bandName(page)).toHaveText('Today')
    const top = (await planned(page).boundingBox())!
    const below = (await anyDay(page).boundingBox())!
    expect(below.y).toBeGreaterThanOrEqual(top.y + top.height)
    expect(below.width).toBeCloseTo(top.width, 0)
    const name = (await row(page, 'Running').getByTestId('today-name').boundingBox())!
    const week = (await row(page, 'Running').getByTestId('today-standing').boundingBox())!
    expect(week.y).toBeGreaterThanOrEqual(name.y + name.height - 1)
    expect(Math.abs(week.x - name.x)).toBeLessThan(1)
    for (const box of await today(page).locator('[data-slot="day-mark-button"]').all()) {
      const size = (await box.boundingBox())!
      expect(size.width).toBeGreaterThanOrEqual(43.9)
      expect(size.height).toBeGreaterThanOrEqual(43.9)
    }
    expect((await touchArea(planned(page).getByTestId('today-go-cardio'))).touch).toBeGreaterThan(
      43,
    )
    await expectNoSidewaysScroll(page)
  })

  test('a tap marks today in the tracker; an activity’s page goes back to Today', async ({
    page,
  }) => {
    await openApp(page, { today: true, seed: planToday })
    await mark(page, 'Running').tap()
    await expect(inTracker(page, 'cardio', 'Running')).toHaveAccessibleName(
      (await mark(page, 'Running').getAttribute('aria-label'))!,
    )
    await row(page, 'Back extensions').getByTestId('today-name').tap()
    await expect(page).toHaveURL(/#\/item\/exercise\/be$/)
    await settle(page)
    await page.goBack()
    await settle(page)
    await expect(bandName(page)).toHaveText('Today')
  })

  test('on the strip it goes when today is scrolled away, and H brings today back (K252, K386)', async ({
    page,
  }) => {
    await openApp(page, { seed: planToday })
    await page.goto('/#/settings/appearance')
    await page.getByTestId('week-view-control').getByRole('button', { name: 'Last 7 days' }).click()
    await leaveSettings(page)
    await toTracker(page)
    await expect(today(page)).toHaveCount(1)
    await page
      .locator('[data-planner-screen]')
      .getByTestId('exercise-grid')
      .evaluate((g) => g.scrollBy({ left: -g.clientWidth }))
    await expect(today(page)).toHaveCount(0)
    await expect(bandName(page)).toHaveText('Strength')
    await page.keyboard.press('h')
    await settle(page)
    await expect(today(page)).toHaveCount(1)
    await expect(bandName(page)).toHaveText('Today')
  })

  for (const theme of THEMES) {
    test(`passes axe, ${theme}`, async ({ page }) => {
      await openApp(page, { today: true, theme, seed: planToday })
      await expectNoAxeViolations(page)
    })
  }
})

test.describe('a phone on its side, 800×380', () => {
  test.use({ viewport: { width: 800, height: 380 }, hasTouch: true, isMobile: true })

  test('with no band, its line has Menu and its title, and nothing runs off the side (K284, K374)', async ({
    page,
  }) => {
    await openApp(page, { today: true, seed: planToday })
    const title = today(page).getByRole('heading', { level: 2, name: 'Today' })
    await expect(title).toBeVisible()
    const menu = (await today(page).locator('[data-slot="sidebar-toggle"]').boundingBox())!
    const at = (await title.boundingBox())!
    expect(menu.x).toBeGreaterThanOrEqual(0)
    expect(at.x).toBeGreaterThanOrEqual(menu.x + menu.width - 12)
    expect(at.y + at.height).toBeLessThan(120)
    await expect(today(page).getByTestId('to-exercise')).toBeHidden()
    await expectNoSidewaysScroll(page)
    await expectNoAxeViolations(page)
  })
})

// The Today screen (K432; docs/specs/2027-01-01-programme-order.md §5): the planner's first screen,
// before the trackers. What is for today over what was missed in the last 7 days, or else tomorrow's,
// by tracker, each marked with the tracker's own DayMark. John's own Friday is in today-order.spec.ts. It joins the screens' machinery: the push past an edge, the wrap, the arrows, the keys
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

type Id = 'exercise' | 'cardio' | 'diet'

/** Gives an item recommended days this week (K415). */
function recommend(s: MockState, tracker: Id, item: string, days: string[]) {
  const { details, detailRevs } = s[tracker] as unknown as {
    details: Record<string, Record<string, object>>
    detailRevs: Record<string, Record<string, number>>
  }
  details[item] = { [MONDAY]: { ...details[item]?.[MONDAY], recommendedDays: days } }
  detailRevs[item] = { [MONDAY]: 1 }
}
const FOODS = ['veg', 'fruit', 'fish', 'nuts']
/** Plans items for Tuesday alone, which went by without a mark: each was missed. */
function missOn(s: MockState, tracker: Id, items: string[]): void {
  const log = s[tracker].log[MONDAY] as Record<string, (string | null)[]>
  for (const item of items) {
    recommend(s, tracker, item, ['tue'])
    if (log[item]) log[item][1] = null
  }
}
/**
 * Push-ups, Back extensions and Running are planned for today, the first and the last marked already.
 * Every other activity was missed on Tuesday.
 */
function planToday(s: MockState): void {
  recommend(s, 'exercise', 'pu', ['mon', 'wed', 'fri', 'sun'])
  recommend(s, 'exercise', 'be', ['mon', 'wed', 'sat'])
  recommend(s, 'cardio', 'ru', ['wed', 'fri', 'sun'])
  missOn(s, 'exercise', ['pl', 'sq', 'kh'])
  missOn(s, 'cardio', ['cy'])
  missOn(s, 'diet', FOODS)
}
/** Every activity was missed on Tuesday, and nothing is planned for today. */
function missAll(s: MockState): void {
  planToday(s)
  missOn(s, 'exercise', ['pu', 'be'])
  missOn(s, 'cardio', ['ru'])
}

/** Leaves these items alone in the plans, and no Food, which an empty plan gives its first foods. */
function only(s: MockState, ...items: string[]): void {
  s.trackers = s.trackers.filter((t) => t.id !== 'diet')
  for (const { id } of s.trackers) {
    const { plans } = s[id as 'exercise'] as { plans: Record<string, { id: string }[]> }
    for (const week in plans) plans[week] = plans[week]!.filter((it) => items.includes(it.id))
  }
}

/** The same, with Labs › Width of Today picked (K440). */
const withWidth = (todayWidth: 50 | 75 | 100) => (s: MockState) => {
  planToday(s)
  s.settings = { accent: '#30d158', dailyPick: 3, foodPick: 2, todayWidth }
}

/** Six of Strength's activities planned for today, enough for two columns (K509). */
function sixPlanned(s: MockState): void {
  planToday(s)
  const { plans } = s.exercise as { plans: Record<string, { id: string }[]> }
  const plan = plans[MONDAY]!
  const names = ['Hangs', 'Forward fold', 'Shin box get-ups', 'Deck squats', 'Rows', 'Bridges']
  plans[MONDAY] = names.map((name, i) => ({ ...plan[0]!, id: `x${i}`, name, sets: 2, reps: 5 }))
  for (let i = 0; i < names.length; i++) recommend(s, 'exercise', `x${i}`, ['wed', 'fri'])
  missOn(s, 'cardio', ['ru'])
}

const today = (page: Page) => page.locator('[data-planner-screen][data-tracker=":today"]')
const planned = (page: Page) => today(page).getByTestId('today-planned')
const second = (page: Page) => today(page).getByTestId('today-next')
const row = (page: Page, name: string) =>
  today(page)
    .getByTestId('today-row')
    .filter({ has: page.getByRole('link', { name, exact: true }) })
const mark = (page: Page, name: string) => row(page, name).locator('[data-slot="day-mark-button"]')
const inTracker = (page: Page, tracker: string, name: string) =>
  page
    .locator(`[data-planner-screen][data-tracker="${tracker}"]`)
    .getByRole('button', { name: new RegExp(`^${name}, Wednesday 21 October`) })
/** Where the block of tiles is, each list's tiles, and how wide a tracker's week is. */
const layout = (page: Page) =>
  today(page).evaluate((screen) => {
    const box = (el: Element) => {
      const { left, right, top, bottom, width } = el.getBoundingClientRect()
      return { left, right, top, bottom, width }
    }
    const tiles = (list: string) =>
      [...screen.querySelectorAll(`[data-testid="${list}"] [data-testid="today-tile"]`)].map(box)
    const lists = ['today-planned', 'today-next'].flatMap((id) => {
      const el = screen.querySelector(`[data-testid="${id}"]`)
      return el ? [box(el)] : []
    })
    return {
      block: box(screen.querySelector('[data-testid="today-lists"]')!),
      /** Each list on show, Planned first, and the second's heading, the one in sight. */
      lists,
      heading: [...screen.querySelectorAll('[data-testid="today-next"] h3 > span')].map(box),
      planned: tiles('today-planned'),
      second: tiles('today-next'),
      week: box(document.querySelector('[data-testid="exercise-grid"]')!),
    }
  })
type Layout = Awaited<ReturnType<typeof layout>>
/**
 * Each list is in the middle by itself, as wide as its tiles reach, with no blank strip in it, and the
 * second's heading over its first tile's left edge (K439, K503, K508).
 */
function expectHugged({ lists, heading, planned, second, week }: Layout): void {
  for (const [i, tiles] of [planned, second].entries()) {
    if (!tiles.length) continue
    const list = lists[i]!
    expect(Math.abs(list.left + list.right - (week.left + week.right))).toBeLessThan(2)
    expect(Math.abs(list.right - Math.max(...tiles.map((t) => t.right)))).toBeLessThan(2)
    expect(Math.abs(Math.min(...tiles.map((t) => t.left)) - list.left)).toBeLessThan(1)
  }
  for (const h of heading) expect(Math.abs(h.left - lists[1]!.left)).toBeLessThan(1)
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

  test('the app opens on it: today’s plan over what was missed, a tile for each tracker (K432, K438, K439)', async ({
    page,
  }) => {
    await openApp(page, { today: true, seed: planToday })
    await expect(bandName(page)).toHaveText('Today')
    expect(await under(page, ':today')).toBe(0)
    // Named for a screen reader, with nothing over the tiles in sight (K508).
    const heading = planned(page).getByRole('heading', { level: 3 })
    await expect(heading).toHaveText('Planned for today')
    expect((await heading.boundingBox())!.height).toBeLessThanOrEqual(1)
    const first = (await planned(page).getByTestId('today-tile').first().boundingBox())!
    expect(first.y).toBeCloseTo((await planned(page).boundingBox())!.y, 0)
    await expect(planned(page).getByRole('heading', { level: 4 })).toHaveText([
      'Strength',
      'Cardio',
    ])
    await expect(planned(page).getByTestId('today-name')).toHaveText([
      'Push-ups',
      'Back extensions',
      'Running',
    ])
    await expect(row(page, 'Push-ups').getByTestId('today-detail')).toHaveText(['3 sets of 12'])
    await expect(second(page).getByRole('heading', { level: 3 })).toHaveText(
      'Missed in the last 7 days',
    )
    await expect(row(page, 'Cycling').getByTestId('today-missed')).toHaveText('Planned for Tue')
    // The week's count is the tracker's own to say (K502).
    expect((await today(page).getByTestId('today-row').allInnerTexts()).join()).not.toMatch(
      /\d of \d|this week/,
    )
    expectHugged(await layout(page))
    await expectNoSidewaysScroll(page)
    // Side by side on a wide window, the plan's over what was missed.
    await page.setViewportSize({ width: 2000, height: 800 })
    await settle(page)
    const at = await layout(page)
    expectHugged(at)
    const [strength, cardio] = at.planned
    expect(at.planned).toHaveLength(2)
    expect(cardio!.top).toBeCloseTo(strength!.top, 0)
    expect(cardio!.left).toBeGreaterThan(strength!.right)
    expect(Math.min(...at.second.map((t) => t.top))).toBeGreaterThan(strength!.bottom)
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
    // The row stays in its place.
    await expect(planned(page).getByTestId('today-name')).toHaveText([
      'Push-ups',
      'Back extensions',
      'Running',
    ])
    // The other way round.
    await toTracker(page, 'exercise')
    await inTracker(page, 'exercise', 'Back extensions').focus()
    await page.keyboard.press('Backspace')
    await expect(mark(page, 'Back extensions')).toHaveAttribute('aria-pressed', 'false')
  })

  test('a tile is as wide as its own content, a name over its rows (K439)', async ({ page }) => {
    await openApp(page, { today: true, seed: planToday })
    const name = (await planned(page).getByTestId('today-go-exercise').boundingBox())!
    const first = (await mark(page, 'Push-ups').boundingBox())!
    const second = (await mark(page, 'Back extensions').boundingBox())!
    expect(name.y + name.height).toBeLessThanOrEqual(first.y + 1)
    expect(first.x - name.x).toBeLessThan(12)
    expect(second.x).toBeCloseTo(first.x, 0)
    expect(second.y).toBeGreaterThan(first.y + first.height)
    // Planned for today, the plans are beside the names and start on one line (K508).
    const at = async (item: string, part: 'today-name' | 'today-detail') =>
      (await row(page, item).getByTestId(part).first().boundingBox())!
    for (const item of ['Push-ups', 'Back extensions']) {
      const title = await at(item, 'today-name')
      const plan = await at(item, 'today-detail')
      expect(plan.x).toBeGreaterThan(title.x + title.width)
      expect(Math.abs(plan.y + plan.height / 2 - title.y - title.height / 2)).toBeLessThan(3)
      expect(plan.x).toBeCloseTo((await at('Push-ups', 'today-detail')).x, 0)
    }
    // A name's link ends with its words, so a press in the space after a short one opens nothing.
    const short = await at('Push-ups', 'today-name')
    const words = await row(page, 'Push-ups')
      .getByTestId('today-name')
      .evaluate((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        return range.getBoundingClientRect().width
      })
    expect(short.width).toBeLessThan(words + 2)
    // In the second list, a plan is under its name, on its left edge.
    const title = await at('Cycling', 'today-name')
    const plan = await at('Cycling', 'today-detail')
    expect(plan.y).toBeGreaterThanOrEqual(title.y + title.height - 1)
    expect(Math.abs(plan.x - title.x)).toBeLessThan(1)
    // No wider than its longest row, past the least a tile is.
    const wide = await planned(page)
      .getByTestId('today-tile')
      .evaluateAll((tiles) =>
        tiles.map((tile) => {
          const { right, width } = tile.getBoundingClientRect()
          const words = [
            ...tile.querySelectorAll(
              '[data-testid="today-name"], [data-testid="today-detail"], [data-testid="today-missed"]',
            ),
          ]
          const end = Math.max(...words.map((w) => w.getBoundingClientRect().right))
          return { spare: right - end, width }
        }),
      )
    for (const { spare, width } of wide) expect(spare < 24 || width < 341).toBe(true)
  })

  test('Labs › Width of Today changes it, and a reload keeps the pick (K440)', async ({ page }) => {
    await page.setViewportSize({ width: 2000, height: 800 })
    const s = await openApp(page, { today: true, seed: planToday })
    const wide = await layout(page)
    await page.goto('/#/settings/labs')
    await page.getByTestId('today-width-control').getByRole('button', { name: '50%' }).click()
    await expect.poll(() => s.settings).toMatchObject({ todayWidth: 50 })
    await leaveSettings(page)
    await settle(page)
    const half = await layout(page)
    expectHugged(half)
    expect(half.lists[1]!.width).toBeLessThanOrEqual(half.week.width / 2 + 1)
    expect(half.lists[1]!.width).toBeLessThan(wide.lists[1]!.width)
    await page.reload()
    await settle(page)
    expect((await layout(page)).lists[1]!.width).toBeCloseTo(half.lists[1]!.width, 0)
  })

  test('Labs › Columns of Today: two columns, read down then across, where they fit (K509)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 2000, height: 874 })
    const s = await openApp(page, {
      today: true,
      seed: (state) => {
        withWidth(50)(state)
        sixPlanned(state)
      },
    })
    const names = () => planned(page).getByTestId('today-name').allTextContents()
    const order = await names()
    expect(order).toHaveLength(6)
    /** Each row's mark, in the order Tab takes them. */
    const marks = () =>
      planned(page)
        .locator('[data-slot="day-mark-button"]')
        .evaluateAll((all) =>
          all.map((m) => {
            const { left, top, height } = m.getBoundingClientRect()
            return { left: Math.round(left), top: Math.round(top), height }
          }),
        )
    const columns = async () => new Set((await marks()).map((m) => m.left)).size
    const one = (await layout(page)).planned[0]!
    expect(await columns()).toBe(1)
    await page.goto('/#/settings/labs')
    await page.getByTestId('today-columns-control').getByRole('button', { name: 'Two' }).click()
    await expect.poll(() => s.settings).toMatchObject({ todayColumns: 2 })
    await leaveSettings(page)
    await settle(page)
    const two = await layout(page)
    expectHugged(two)
    expect(two.planned[0]!.width).toBeGreaterThan(one.width * 1.5)
    expect(two.planned[0]!.bottom - two.planned[0]!.top).toBeLessThan((one.bottom - one.top) * 0.7)
    // Three rows, side by side, in the order they were in.
    const at = await marks()
    expect(at.slice(3).map((m) => m.top)).toEqual(at.slice(0, 3).map((m) => m.top))
    expect(at[1]!.top).toBeGreaterThan(at[0]!.top)
    expect(at[3]!.left).toBeGreaterThan(at[0]!.left)
    expect(await names()).toEqual(order)
    for (const m of at) expect(m.height).toBeGreaterThanOrEqual(43.9)
    await expectNoSidewaysScroll(page)
    // A reload keeps the pick. A window too narrow for two has one, and two come back with the room.
    await page.reload()
    await settle(page)
    expect(await columns()).toBe(2)
    await page.setViewportSize({ width: 1280, height: 800 })
    await settle(page)
    expect(await columns()).toBe(1)
    expectHugged(await layout(page))
    await page.setViewportSize({ width: 390, height: 844 })
    await settle(page)
    expect(await columns()).toBe(1)
    await expectNoSidewaysScroll(page)
    await page.setViewportSize({ width: 2000, height: 874 })
    await settle(page)
    expect(await columns()).toBe(2)
    await expectNoAxeViolations(page)
  })

  test('six planned and three missed fit a big window at 90%, with no scrolling (K508)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 2576, height: 1303 })
    await openApp(page, {
      today: true,
      seed: (s) => {
        sixPlanned(s)
        s.trackers = s.trackers.filter((t) => t.id !== 'diet')
        const { plans } = s.cardio as { plans: Record<string, { id: string }[]> }
        plans[MONDAY]!.push({ ...plans[MONDAY]![0]!, id: 'x7' })
        missOn(s, 'cardio', ['x7'])
        s.settings = { accent: '#30d158', dailyPick: 3, foodPick: 2, uiSize: 90 }
      },
    })
    await expect(planned(page).getByTestId('today-row')).toHaveCount(6)
    await expect(second(page).getByTestId('today-row')).toHaveCount(3)
    expect((await layout(page)).block.bottom).toBeLessThan(1303)
  })

  for (const width of [50, 75, 100] as const) {
    for (const size of [
      { width: 2000, height: 713 },
      { width: 1280, height: 800 },
      { width: 1024, height: 700 },
    ]) {
      test(`${width}% at ${size.width}×${size.height}: within its width, centred, and nothing cut off (K439, K440)`, async ({
        page,
      }) => {
        await page.setViewportSize(size)
        await openApp(page, { today: true, seed: withWidth(width) })
        const at = await layout(page)
        expectHugged(at)
        const u = Math.min(size.width / 1280, size.height / 800)
        const most = Math.min(at.week.width, Math.max(520 * u, (at.week.width * width) / 100))
        for (const list of at.lists) expect(list.width).toBeLessThanOrEqual(most + 1)
        const cut = await today(page)
          .getByTestId('today-row')
          .evaluateAll((rows) => rows.filter((r) => r.scrollWidth > r.clientWidth + 1).length)
        expect(cut).toBe(0)
        await expectNoSidewaysScroll(page)
      })
    }
  }

  test('a lone tile is in the middle at 100%, under a wider list or over one (K503)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 2000, height: 800 })
    await openApp(page, {
      today: true,
      seed: (s) => {
        withWidth(100)(s)
        missOn(s, 'cardio', ['ru'])
      },
    })
    const at = await layout(page)
    expect(at.planned).toHaveLength(1)
    expect(at.second.length).toBeGreaterThan(1)
    const tile = at.planned[0]!
    expect(Math.abs(tile.left + tile.right - (at.week.left + at.week.right))).toBeLessThan(2)
    expectHugged(at)
  })

  test('the block follows the window, and a tile that no longer fits beside another goes under it (K439, K501)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 2000, height: 800 })
    await openApp(page, { today: true, seed: withWidth(50) })
    const lines = (l: Layout) => new Set(l.planned.map((t) => Math.round(t.top))).size
    const wide = await layout(page)
    expect(lines(wide)).toBe(1)
    await page.setViewportSize({ width: 1280, height: 800 })
    await settle(page)
    const narrow = await layout(page)
    expect(lines(narrow)).toBe(2)
    expectHugged(narrow)
    await page.setViewportSize({ width: 2000, height: 800 })
    await settle(page)
    const back = await layout(page)
    expect(back.lists[0]!.width).toBeCloseTo(wide.lists[0]!.width, 0)
  })

  test('a tile stands under a shorter one, not on a new line, and Tab keeps the trackers’ order (K501)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 2304, height: 1145 })
    await openApp(page, {
      today: true,
      seed: (s) => {
        missAll(s)
        s.settings = { accent: '#30d158', dailyPick: 3, foodPick: 2, todayWidth: 50 }
      },
    })
    const at = await layout(page)
    expectHugged(at)
    expect(at.second.length).toBeGreaterThan(2)
    const gap = 20 * Math.min(2304 / 1280, 1145 / 800, 1.6)
    // No two overlap, and the closest stand the gap apart.
    const apart = (a: Layout['block'], b: Layout['block']) =>
      Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom)
    for (const [i, a] of at.second.entries())
      for (const b of at.second.slice(i + 1)) expect(apart(a, b)).toBeGreaterThan(gap - 1)
    // One starts beside a taller tile's side, where a new line would have put it under its foot.
    const first = Math.min(...at.second.map((t) => t.top))
    const tucked = at.second.filter(
      (t) => t.top > first + 1 && at.second.some((o) => o.top < t.top && o.bottom > t.top + 1),
    )
    expect(tucked.length).toBeGreaterThan(0)
    // The list is as tall as its lowest tile, so nothing after it runs into one.
    const foot = Math.max(...at.second.map((t) => t.bottom))
    expect(Math.abs(at.block.bottom - foot)).toBeLessThan(2)
    const names = await second(page).locator('h4').allTextContents()
    const trackers = await page
      .locator('[data-planner-screen]')
      .evaluateAll((all) => all.map((s) => (s as HTMLElement).dataset.tracker))
    const shown = await second(page)
      .locator('h4 button')
      .evaluateAll((all) =>
        all.map((b) => (b as HTMLElement).dataset.testid!.replace('today-go-', '')),
      )
    expect(names).toHaveLength(shown.length)
    expect(shown).toEqual(trackers.filter((t) => shown.includes(t!)))
  })

  test('its tiles are in place before Edit plan closes on a tracker: the page goes there at once (K501)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await openApp(page)
    // Chromium moves the page when something over what is on show grows. Not every browser does.
    await page.addStyleTag({ content: '* { overflow-anchor: none !important }' })
    const from = await page.evaluate(() => window.scrollY)
    await page.keyboard.press('e')
    await expect(today(page)).toHaveCount(0)
    // Where the page is at each frame, from the first with Today back.
    await page.evaluate(() => {
      const seen: number[] = []
      Object.assign(window, { seen })
      const look = () => {
        if (document.querySelector('[data-tracker=":today"]')) seen.push(window.scrollY)
        requestAnimationFrame(look)
      }
      look()
    })
    await page.keyboard.press('e')
    await expect(today(page)).toHaveCount(1)
    await settle(page)
    await page.waitForTimeout(400)
    const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen)
    expect(seen.length).toBeGreaterThan(5)
    expect(from).toBeGreaterThan(0)
    expect([...new Set(seen)]).toEqual([from])
  })

  test('nothing planned says so, over what was missed', async ({ page }) => {
    await openApp(page, { today: true, seed: missAll })
    await expect(planned(page)).toContainText('Nothing planned for today.')
    await expect(second(page).getByTestId('today-row').first()).toBeVisible()
  })

  test('nothing at all: the words stay on one line, in the middle (K439)', async ({ page }) => {
    await openApp(page, {
      today: true,
      seed: (s) => {
        only(s)
      },
    })
    await expect(today(page).getByTestId('today-row')).toHaveText([])
    await expect(second(page)).toHaveCount(0)
    const words = planned(page).getByText('Nothing planned for today.')
    expect(await words.evaluate((w) => w.getClientRects().length)).toBe(1)
  })

  test('a tile grows with its words, on a line of its own too (K439)', async ({ page }) => {
    // Alone, the tile is what the block's width is measured from, and its row has room for the plan on
    // a second line, so wrapping would change no size.
    await openApp(page, {
      today: true,
      seed: (s) => {
        planToday(s)
        only(s, 'ru')
      },
    })
    const tile = planned(page)
      .getByTestId('today-tile')
      .filter({ has: page.getByTestId('today-go-cardio') })
    const name = tile.getByTestId('today-name').first()
    const before = (await tile.boundingBox())!.width
    const line = (await name.boundingBox())!.height
    await name.evaluate((n) => (n.textContent = 'Running home the long way round'))
    await expect.poll(async () => (await tile.boundingBox())!.width).toBeGreaterThan(before + 20)
    expect((await name.boundingBox())!.height).toBeCloseTo(line, 0)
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
    await page.setViewportSize({ width: 1280, height: 600 })
    await openApp(page, { today: true, seed: sixPlanned })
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

  test('one column of tiles as wide as the page, even at 50%, the plan under each activity, marks of 44px, nothing sideways at 375px (K439, K440)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await openApp(page, { today: true, seed: withWidth(50) })
    const { block, planned: tiles } = await layout(page)
    expect([block.left, block.right]).toEqual([16, 359])
    for (const t of tiles) expect(t.width).toBeCloseTo(block.width, 0)
    expect(tiles[1]!.top).toBeGreaterThanOrEqual(tiles[0]!.bottom + 11)
    const tracker = (await planned(page).getByTestId('today-go-cardio').boundingBox())!
    const run = (await mark(page, 'Running').boundingBox())!
    expect(tracker.y + tracker.height).toBeLessThanOrEqual(run.y + 1)
    expect(Math.abs(run.x - tracker.x)).toBeLessThan(6)
    await expect(bandName(page)).toHaveText('Today')
    const top = (await planned(page).boundingBox())!
    const below = (await second(page).boundingBox())!
    expect(below.y).toBeGreaterThanOrEqual(top.y + top.height)
    expect(below.width).toBeCloseTo(top.width, 0)
    const name = (await row(page, 'Running').getByTestId('today-name').boundingBox())!
    const plan = (await row(page, 'Running').getByTestId('today-detail').first().boundingBox())!
    expect(plan.y).toBeGreaterThanOrEqual(name.y + name.height - 1)
    expect(Math.abs(plan.x - name.x)).toBeLessThan(1)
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

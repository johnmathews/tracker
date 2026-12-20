// A phone on its side (K251, K284, K285): each tracker's line starts with the edit toggle (1A)
// and, outside Edit plan, + after it and Work at the line's end (W2, round 2's W7); Edit plan keeps the view's rows to the
// pixel, hiding what the view hides (an item's chips and its note), keeps the bar out of sight, and
// ends each tracker's line with the week, a button that brings the bar down (2A), the bar fitting
// the window's width; the first tracker's line repeats the page's title, which follows the strip
// as it scrolls. 760px or wider the line is above the grid too, with five rows under it.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { leaveSettings, openApp, rowPitch, rowsOnScreen, settle } from './support'

/** Settings › Appearance › Week view, then back to the week. */
async function pickView(page: Page, name: 'Mon–Sun' | 'Last 7 days' | 'Last 14 days') {
  await page.goto('/#/settings/appearance')
  await page.getByTestId('week-view-control').getByRole('button', { name }).click()
  await leaveSettings(page)
  await settle(page)
  // Back to the week leaves focus in the bar, which floats it over the screen.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.waitForTimeout(300)
}

const strength = (page: Page) => page.locator('section[aria-labelledby="tracker-exercise-heading"]')
const grid = (page: Page) => strength(page).getByRole('grid')
const pageTitle = (page: Page) => strength(page).locator('[data-slot="section-page"]')

/** Whether the bar is on screen: its foot below the window's top. */
async function barInView(page: Page): Promise<boolean> {
  const box = await page.locator('[data-slot="bar"]').boundingBox()
  return box !== null && box.y + box.height > 1
}

/** A tracker's screen, by its id. */
const screenOf = (page: Page, id: string) =>
  page.locator(`section[data-tracker="${id}"][data-planner-screen]`)
/** The edit toggle at the start of Strength's line. */
const toggle = (page: Page) => strength(page).getByRole('button', { name: 'Edit plan' })

async function openEditPlan(page: Page): Promise<void> {
  await toggle(page).tap()
  await settle(page)
  await expect(page.locator('html.edit-screens')).toHaveCount(1)
  await strength(page).evaluate((s) => s.scrollIntoView())
  await settle(page)
}

async function expectChipsAndNotesHidden(where: Locator): Promise<void> {
  await expect(where.getByTestId('item-detail').first()).toBeHidden()
  await expect(where.getByTestId('item-note').first()).toBeHidden()
}

for (const { name, viewport } of [
  { name: 'folded, as an iPhone leaves the page (750×340)', viewport: { width: 750, height: 340 } },
  { name: 'an iPhone SE (667×375)', viewport: { width: 667, height: 375 } },
  { name: 'wide enough not to fold (844×390)', viewport: { width: 844, height: 390 } },
]) {
  test.describe(`a phone on its side, ${name}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })

    test('a tap into Edit plan makes the copies beyond each end afresh: each holds its screen’s week, inert (K100)', async ({
      page,
    }) => {
      await openApp(page)
      await settle(page)
      const copies = page.locator('[data-snap-copy]')
      await expect(copies).toHaveCount(2)
      await expect(copies.locator('[data-slot="bar-pull"]')).toHaveCount(0) // the view has none
      // A tap scrolls nothing, and the browser sends no scrollend: the copies follow Edit plan all
      // the same (they once stayed as the view drew them until the next scroll).
      await toggle(page).tap()
      await expect(page.locator('html.edit-screens')).toHaveCount(1)
      await settle(page)
      for (const copy of await copies.all()) {
        await expect(copy).toHaveAttribute('inert')
        await expect(copy.locator('[data-slot="bar-pull"]')).toHaveCount(1)
      }
    })

    test('Edit plan keeps the view’s rows, with chips and notes hidden as there (K284)', async ({
      page,
    }) => {
      // Push-ups and Kettlebell halos have notes, every row has chips, and two rows are a group.
      await openApp(page, { groups: { sq: 'Legs', be: 'Legs' } })
      await pickView(page, 'Last 14 days')
      await expectChipsAndNotesHidden(grid(page))
      const view = await rowPitch(grid(page))
      const viewAt = await rowsOnScreen(page, 'exercise')
      expect(view.length).toBeGreaterThanOrEqual(3)
      await openEditPlan(page)
      await expectChipsAndNotesHidden(grid(page))
      const edit = await rowPitch(grid(page))
      expect(edit).toHaveLength(view.length)
      for (const [i, v] of view.entries()) expect(edit[i], `row ${i + 1}`).toBeCloseTo(v, 0)
      // The same screen: the first row where the view has it, and as many rows wholly in view.
      const editAt = await rowsOnScreen(page, 'exercise')
      expect(editAt.top).toBeCloseTo(viewAt.top, 0)
      expect(editAt.whole).toBe(viewAt.whole)
    })

    test('each line starts with the toggle; in Edit plan the bar stays out of sight and each tracker’s week brings it down (1A, 2A, K284)', async ({
      page,
    }) => {
      await openApp(page)
      await pickView(page, 'Last 14 days')
      expect(await barInView(page)).toBe(false)
      await expect(page.locator('[data-slot="bar-handle"]')).toHaveCount(0)
      // The toggle before the title, level with it: a 44px target.
      await expect(toggle(page)).toBeVisible()
      await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
      const t = (await toggle(page).boundingBox())!
      const title = (await strength(page).locator('h2').boundingBox())!
      expect(t.width).toBeGreaterThanOrEqual(44)
      expect(t.x + t.width).toBeLessThanOrEqual(title.x + 1)
      expect(Math.abs(t.y + t.height / 2 - (title.y + title.height / 2))).toBeLessThan(6)
      // The view's week is no button.
      await expect(page.locator('[data-slot="bar-pull"]:visible')).toHaveCount(0)
      const look = await toggle(page).evaluate((el) => {
        const c = getComputedStyle(el)
        return [c.color, c.backgroundColor]
      })
      await openEditPlan(page)
      expect(await barInView(page)).toBe(false)
      await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
      // Pressed, but drawn as in the view (K315).
      await page.mouse.move(4, page.viewportSize()!.height - 4)
      await expect(toggle(page)).toHaveCSS('color', look[0]!)
      await expect(toggle(page)).toHaveCSS('background-color', look[1]!)
      // From every tracker's screen: its week brings the bar down, a press outside puts it back;
      // 760px or wider too, where the line is above the grid as on a narrower screen.
      for (const id of ['exercise', 'cardio', 'diet']) {
        const screen = screenOf(page, id)
        await screen.evaluate((s) => s.scrollIntoView())
        await settle(page)
        const week = screen.locator('[data-slot="bar-pull"]')
        await expect(week).toBeVisible()
        await expect(week).toHaveAttribute('aria-expanded', 'false')
        const w = (await week.boundingBox())!
        // A 44px target reaching past the line, the window's top at most a pixel off.
        expect(w.height).toBeGreaterThanOrEqual(44)
        expect(w.y).toBeGreaterThanOrEqual(-1)
        expect(w.x + w.width).toBeLessThanOrEqual(page.viewportSize()!.width)
        await week.tap()
        await page.waitForTimeout(300)
        expect(await barInView(page), `${id}: the bar down`).toBe(true)
        await expect(week).toHaveAttribute('aria-expanded', 'true')
        await expect(page.getByTestId('add-tracker-button')).toBeVisible()
        // The bar brought down holds no Add or Delete tracker of its own: the line keeps its +
        // and More (K316); every action fits the window.
        const bar = page.locator('[data-slot="bar"]')
        await expect(
          bar.getByRole('button', { name: /^Add (exercise|cardio|food) to / }),
        ).toBeHidden()
        await expect(bar.getByRole('button', { name: /^Delete / })).toBeHidden()
        // Icons only (K336): each icon whole inside its action, the name for a screen reader
        // and the Tooltip.
        const fit = await bar.locator('[data-slot="bar-action"]:visible').evaluateAll((els) =>
          els.every((el) => {
            const r = el.getBoundingClientRect()
            const icon = el.querySelector('svg')!.getBoundingClientRect()
            return (
              r.left >= 0 &&
              r.right <= innerWidth &&
              icon.left >= r.left - 0.5 &&
              icon.right <= r.right + 0.5 &&
              el.querySelector('span')!.classList.contains('sr-only')
            )
          }),
        )
        expect(fit, `${id}: the bar's actions fit`).toBe(true)
        // A press on the page puts it back, and Edit plan stays.
        await page.mouse.click(4, page.viewportSize()!.height - 4)
        await page.waitForTimeout(300)
        expect(await barInView(page), `${id}: the bar back`).toBe(false)
        await expect(page.locator('html.edit-screens')).toHaveCount(1)
      }
      // Food's pressed toggle leaves Edit plan.
      await screenOf(page, 'diet').getByRole('button', { name: 'Edit plan' }).tap()
      await expect(page.locator('html.planner-screens')).toHaveCount(1)
    })

    test('Edit plan’s title line holds Add, and More the daily target and Delete tracker (K284)', async ({
      page,
    }) => {
      await openApp(page)
      await pickView(page, 'Last 14 days')
      await openEditPlan(page)
      const title = strength(page).locator('h2')
      const add = strength(page).getByTestId('add-icon-exercise')
      const more = strength(page).getByTestId('more-exercise')
      // The worded controls give way; the icons share the title's line, 44px targets.
      await expect(strength(page).getByTestId('add-exercise')).toHaveCount(0)
      await expect(strength(page).getByTestId('delete-exercise')).toHaveCount(0)
      await expect(strength(page).getByTestId('exercise-a-day')).toBeHidden()
      await expect(add).toHaveAttribute('aria-label', 'Add exercise to Strength')
      await expect(more).toHaveAttribute('aria-label', 'More for Strength')
      // No pen: the title is its field (W7, Q3 A).
      await expect(strength(page).getByTestId('rename-exercise')).toHaveCount(0)
      await expect(title.getByRole('textbox', { name: 'Tracker name, Strength' })).toBeVisible()
      const line = (await title.boundingBox())!
      for (const button of [add, more]) {
        const box = (await button.boundingBox())!
        expect(box.width).toBeGreaterThanOrEqual(44)
        expect(box.height).toBeGreaterThanOrEqual(44)
        expect(Math.abs(box.y + box.height / 2 - (line.y + line.height / 2))).toBeLessThan(6)
      }
      // More: the daily target, kept open as it steps, and Delete tracker, which asks first.
      await more.click()
      const menu = page.getByRole('menu')
      await expect(menu).toContainText('Exercises a day')
      await expect(menu).toContainText('3 per day')
      await menu.getByRole('menuitem', { name: 'One more a day' }).click()
      await expect(menu).toContainText('4 per day')
      await menu.getByRole('menuitem', { name: 'One fewer a day' }).click()
      await expect(menu).toContainText('3 per day')
      await menu.getByRole('menuitem', { name: 'Delete tracker' }).click()
      const dialog = page.getByRole('alertdialog')
      await expect(dialog).toContainText('Delete Strength?')
      await dialog.getByRole('button', { name: 'Cancel' }).click()
      await expect(more).toBeFocused()
      // Add opens the new item page.
      await add.click()
      await expect(page).toHaveURL(/#\/new\/exercise/)
    })

    test('the first tracker’s line: toggle and + first, then the title, the page’s title and Work, on one line (K285, W2, W7)', async ({
      page,
    }) => {
      await openApp(page)
      await pickView(page, 'Last 14 days')
      // Above the grid at every width: nothing in its corner (K251's corner retired).
      const header = (await strength(page).locator('[data-slot="section-header"]').boundingBox())!
      const top = (await grid(page).boundingBox())!.y
      expect(header.y + header.height).toBeLessThanOrEqual(top + 0.5)
      await expect(pageTitle(page)).toHaveText('Last 14 days')
      await expectOneLine(page)
      // Folded, the strip back a few days: the title follows it, as the bar's does.
      const folded = viewport.width < 760
      if (folded) {
        await grid(page).evaluate((g) => g.scrollBy({ left: -4 * (g.clientWidth / 14) }))
        await expect(pageTitle(page)).toHaveText('4–17 October')
        await expect(page.getByTestId('week-label')).toHaveText('4–17 October')
        await expectOneLine(page)
      }
      // Only the first tracker's line has the page's title; every line has its icons, Food only
      // Add.
      await expect(
        page.locator('section[aria-labelledby] [data-slot="section-page"]:visible'),
      ).toHaveCount(1)
      for (const [id, works] of [
        ['cardio', true],
        ['diet', false],
      ] as const) {
        const line = screenOf(page, id).locator('[data-slot="section-header"]')
        await screenOf(page, id).evaluate((s) => s.scrollIntoView())
        await settle(page)
        await expect(line.getByTestId(`line-add-${id}`)).toBeVisible()
        await expect(line.getByTestId(`line-work-${id}`)).toHaveCount(works ? 1 : 0)
        const add = (await line.getByTestId(`line-add-${id}`).boundingBox())!
        expect(add.x + add.width).toBeLessThanOrEqual(page.viewportSize()!.width)
      }
      await strength(page).evaluate((s) => s.scrollIntoView())
      await settle(page)
      await openEditPlan(page)
      // In Edit plan, the week it edits: the week holding the last day on show, a button; the
      // view's icons give way to Edit plan's.
      await expect(pageTitle(page)).toHaveText(folded ? '12–18 October' : '19–25 October')
      await expect(pageTitle(page).locator('[data-slot="bar-pull"]')).toBeVisible()
      await expect(strength(page).getByTestId('line-work-exercise')).toHaveCount(0)
      await expect(strength(page).getByTestId('line-add-exercise')).toHaveCount(0)
      const title = (await strength(page).locator('h2').boundingBox())!
      const shown = (await pageTitle(page).boundingBox())!
      expect(title.x + title.width).toBeLessThanOrEqual(shown.x)
      expect(shown.x + shown.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    })

    test('Edit plan’s bar, brought down, fits the window’s width, every action named (W2)', async ({
      page,
    }) => {
      await openApp(page)
      await openEditPlan(page)
      await strength(page).locator('[data-slot="bar-pull"]').tap()
      await page.waitForTimeout(400)
      expect(await barInView(page)).toBe(true)
      const width = page.viewportSize()!.width
      const bar = page.locator('[data-slot="bar"]')
      expect(await bar.evaluate((b) => b.scrollWidth <= b.clientWidth)).toBe(true)
      const controls = bar.locator('button:visible, a:visible')
      const names = await controls.evaluateAll((els) =>
        els.map((el) => el.getAttribute('aria-label') ?? el.textContent!.trim()),
      )
      for (const name of [
        'Edit plan',
        'Previous week',
        'Next week',
        'Add tracker',
        'Settings',
        'Programmes',
        'Profile',
      ])
        expect(names).toContain(name)
      for (const box of await controls.evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect()
          return {
            left: r.left,
            right: r.right,
            name: el.getAttribute('aria-label') ?? el.textContent,
          }
        }),
      )) {
        expect(box.left, `${box.name} starts in the window`).toBeGreaterThanOrEqual(0)
        expect(box.right, `${box.name} ends in the window`).toBeLessThanOrEqual(width + 0.5)
      }
    })
  })
}

for (const viewport of [
  { width: 844, height: 390 },
  { width: 800, height: 380 },
]) {
  test.describe(`a phone on its side that doesn’t fold, ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })

    test('the title line is above the grid: toggle, +, title, week, Work; five rows fit under it (W2, W7)', async ({
      page,
    }) => {
      await openApp(page)
      await expect(pageTitle(page)).toHaveText('19–25 October')
      await expectOneLine(page)
      const header = (await strength(page).locator('[data-slot="section-header"]').boundingBox())!
      const days = (await grid(page).getByRole('columnheader').first().boundingBox())!
      expect(header.y + header.height).toBeLessThanOrEqual(days.y + 0.5)
      // The five rows of 52px, wholly in the window, under the line.
      const pitch = await rowPitch(grid(page))
      for (const p of pitch) expect(p).toBeGreaterThanOrEqual(52 - 0.5)
      expect((await rowsOnScreen(page, 'exercise')).whole).toBe(5)
    })
  })
}

test.describe('a phone on its side on a Monday, 750×340', () => {
  test.use({ viewport: { width: 750, height: 340 }, hasTouch: true, isMobile: true })

  // At the strip's end, its last day on show is today, a Monday: Edit plan edits this week, not
  // the one before (K252), held upright first or not.
  for (const upright of [false, true]) {
    test(`Edit plan from the strip's end edits today's week${upright ? ', turned from upright' : ''}`, async ({
      page,
    }) => {
      if (upright) await page.setViewportSize({ width: 340, height: 750 })
      await openApp(page)
      await page.clock.setFixedTime(new Date(2026, 9, 26, 10))
      await pickView(page, 'Last 14 days')
      await page.reload()
      await settle(page)
      if (upright) {
        await page.setViewportSize({ width: 750, height: 340 })
        await settle(page)
      }
      await expect(pageTitle(page)).toHaveText('Last 14 days')
      await openEditPlan(page)
      await expect(pageTitle(page)).toHaveText('26 Oct – 1 Nov')
    })
  }
})

/**
 * The title, then the page's title on the same line, the page's never cut; after it, outside Edit
 * plan, Work and Add (W2), the line inside the window.
 */
async function expectOneLine(page: Page): Promise<void> {
  const title = (await strength(page).locator('h2').boundingBox())!
  const shown = (await pageTitle(page).boundingBox())!
  const middle = (b: { y: number; height: number }) => b.y + b.height / 2
  expect(
    await pageTitle(page).evaluate((p) => p.scrollWidth <= p.clientWidth),
    'the page’s title is never cut',
  ).toBe(true)
  // Round 2 (W7, Q1 A): the toggle and + start the line, then the title, the page's title (the
  // first tracker's), and Work alone at the end; 44px targets with 26px icons, level with the
  // title.
  const order = [
    ['the toggle', toggle(page)],
    ['+', strength(page).getByTestId('line-add-exercise')],
    ['the title', strength(page).locator('h2')],
    ['the page’s title', pageTitle(page)],
    ['Work', strength(page).getByTestId('line-work-exercise')],
  ] as const
  let end = -Infinity
  for (const [name, at] of order) {
    const box = (await at.boundingBox())!
    expect(box.x, `${name} after what comes before it`).toBeGreaterThanOrEqual(end - 0.5)
    expect(Math.abs(middle(title) - middle(box)), `${name} level with the title`).toBeLessThan(6)
    end = box.x + box.width
  }
  expect(title.x + title.width).toBeLessThanOrEqual(shown.x)
  expect(end).toBeLessThanOrEqual(page.viewportSize()!.width)
  for (const [name, at] of [order[0], order[1], order[4]]) {
    const size = await at.evaluate((el) => {
      const svg = el.querySelector('svg')!.getBoundingClientRect()
      return [el.getBoundingClientRect().width, el.getBoundingClientRect().height, svg.width]
    })
    expect(size, `${name}: a 44px target, a 26px icon`).toEqual([44, 44, 26])
  }
}

test.describe('a laptop, 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('keeps the page’s title to the bar and the band (K285)', async ({ page }) => {
    await openApp(page)
    await expect(pageTitle(page)).toBeHidden()
  })
})

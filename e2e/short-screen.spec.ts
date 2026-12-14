// A phone on its side (K251, K284, K285): Edit plan keeps the view's rows to the pixel, hiding what
// the view hides (an item's chips and its note), keeps the bar out of sight under its handle, and
// the first tracker's line repeats the page's title, which follows the strip as it scrolls.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { openApp, rowPitch, settle } from './support'

/** Settings › Appearance › Week view, then back to the week. */
async function pickView(page: Page, name: 'Mon–Sun' | 'Last 7 days' | 'Last 14 days') {
  await page.goto('/#/settings/appearance')
  await page.getByTestId('week-view-control').getByRole('button', { name }).click()
  await page.getByRole('link', { name: 'Back to the week' }).click()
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

/** The handle pinned at the top, for a phone on its side. */
const handle = (page: Page) =>
  page.locator('[data-slot="bar-handle"]:not([data-slot="week-band"] [data-slot="bar-handle"])')

async function openEditPlan(page: Page): Promise<void> {
  await handle(page).click()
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

    test('Edit plan keeps the view’s rows, with chips and notes hidden as there (K284)', async ({
      page,
    }) => {
      // Push-ups and Kettlebell halos have notes, every row has chips, and two rows are a group.
      await openApp(page, { groups: { sq: 'Legs', be: 'Legs' } })
      await pickView(page, 'Last 14 days')
      await expectChipsAndNotesHidden(grid(page))
      const view = await rowPitch(grid(page))
      expect(view.length).toBeGreaterThanOrEqual(3)
      await openEditPlan(page)
      await expectChipsAndNotesHidden(grid(page))
      const edit = await rowPitch(grid(page))
      expect(edit).toHaveLength(view.length)
      for (const [i, v] of view.entries()) expect(edit[i], `row ${i + 1}`).toBeCloseTo(v, 0)
    })

    test('Edit plan keeps the bar out of sight; the handle brings it down (K284)', async ({
      page,
    }) => {
      await openApp(page)
      await pickView(page, 'Last 14 days')
      expect(await barInView(page)).toBe(false)
      await openEditPlan(page)
      expect(await barInView(page)).toBe(false)
      // Add exercise and Delete tracker stay, on the line under the title.
      const add = strength(page).getByTestId('add-exercise')
      const title = strength(page).locator('h2')
      await expect(add).toBeVisible()
      await expect(strength(page).getByTestId('delete-exercise')).toBeVisible()
      expect((await add.boundingBox())!.y).toBeGreaterThan(
        (await title.boundingBox())!.y + (await title.boundingBox())!.height - 1,
      )
      await expect(handle(page)).toHaveAttribute('aria-label', 'Week and actions')
      await handle(page).click()
      await page.waitForTimeout(300)
      expect(await barInView(page)).toBe(true)
      await expect(page.getByTestId('add-tracker-button')).toBeVisible()
      // A press on the page puts it back, and Edit plan stays.
      await page.mouse.click(4, page.viewportSize()!.height - 4)
      await page.waitForTimeout(300)
      expect(await barInView(page)).toBe(false)
      await expect(page.locator('html.edit-screens')).toHaveCount(1)
    })

    test('the first tracker’s line ends with the page’s title, clear of the handle (K285)', async ({
      page,
    }) => {
      await openApp(page)
      await pickView(page, 'Last 14 days')
      const folded = viewport.width < 760
      if (!folded) {
        // Not folded, the title is in the grid's corner and the line is gone (K251): the header
        // is there for a screen reader only.
        const header = strength(page).locator('[data-slot="section-header"]')
        expect((await header.boundingBox())!.width).toBeLessThanOrEqual(1)
      } else {
        await expect(pageTitle(page)).toHaveText('Last 14 days')
        await expectClearOfHandle(page)
        // The strip back a few days: the title follows it, as the bar's does.
        await grid(page).evaluate((g) => g.scrollBy({ left: -4 * (g.clientWidth / 14) }))
        await expect(pageTitle(page)).toHaveText('4–17 October')
        await expect(page.getByTestId('week-label')).toHaveText('4–17 October')
        await expectClearOfHandle(page)
        // Only the first tracker's line has it.
        await expect(
          page.locator('section[aria-labelledby] [data-slot="section-page"]:visible'),
        ).toHaveCount(1)
      }
      await openEditPlan(page)
      // In Edit plan, the week it edits: the week holding the last day on show.
      await expect(pageTitle(page)).toBeVisible()
      await expect(pageTitle(page)).toHaveText(folded ? '12–18 October' : '19–25 October')
      await expectClearOfHandle(page)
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

/** The title and the page's title on either side of the handle, the page's never cut. */
async function expectClearOfHandle(page: Page): Promise<void> {
  const h = (await handle(page).boundingBox())!
  const title = (await strength(page).locator('h2').boundingBox())!
  const shown = (await pageTitle(page).boundingBox())!
  expect(title.x + title.width).toBeLessThanOrEqual(h.x)
  expect(shown.x).toBeGreaterThanOrEqual(h.x + h.width)
  expect(shown.x + shown.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  expect(
    await pageTitle(page).evaluate((p) => p.scrollWidth <= p.clientWidth),
    'the page’s title is never cut',
  ).toBe(true)
}

test.describe('a laptop, 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('keeps the page’s title to the bar and the band (K285)', async ({ page }) => {
    await openApp(page)
    await expect(pageTitle(page)).toBeHidden()
  })
})

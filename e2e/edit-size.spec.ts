// Edit plan at the view's size (K281): Edit plan shows the Mon–Sun week, yet its rows and boxes
// keep the size the view gave them, so opening and closing it moves no row.
import { expect, test, type Page } from '@playwright/test'
import { openApp, settle } from './support'

/** Settings › Appearance › Week view, then back to the week. */
async function pickView(page: Page, name: 'Mon–Sun' | 'Last 7 days' | 'Last 14 days') {
  await page.goto('/#/settings/appearance')
  await page.getByTestId('week-view-control').getByRole('button', { name }).click()
  await page.getByRole('link', { name: 'Back to the week' }).click()
  await settle(page)
}

/** Each of the first two trackers' first row: its day cell's height and its box's size. */
function sizes(page: Page): Promise<{ row: number; box: number }[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('section[data-planner-screen]')].slice(0, 2).map((s) => ({
      row: s.querySelector('tr[data-row-kind] td')!.getBoundingClientRect().height,
      box: s.querySelector('[data-slot="day-mark-button"]')!.getBoundingClientRect().width,
    })),
  )
}

async function expectSameInEditPlan(page: Page): Promise<void> {
  const view = await sizes(page)
  await page.keyboard.press('e')
  await settle(page)
  await expect(page.locator('html.edit-screens')).toHaveCount(1)
  const edit = await sizes(page)
  for (const [i, v] of view.entries()) {
    expect(edit[i]!.row, `tracker ${i}'s row`).toBeCloseTo(v.row, 1)
    expect(edit[i]!.box, `tracker ${i}'s box`).toBeCloseTo(v.box, 1)
  }
  await page.keyboard.press('e')
  await settle(page)
  expect(await sizes(page)).toEqual(view)
}

test.describe('a laptop, 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('Last 14 days keeps its rows and boxes in Edit plan', async ({ page }) => {
    await openApp(page)
    await pickView(page, 'Last 14 days')
    const [{ row, box }] = await sizes(page)
    // Fourteen days' rows and boxes, smaller than Mon–Sun's 82px and 70px.
    expect(row).toBeLessThan(80)
    expect(box).toBeLessThan(60)
    await expectSameInEditPlan(page)
  })

  test('Mon–Sun with more rows than fit keeps its rows in Edit plan', async ({ page }) => {
    await openApp(page, { moreExercises: 8 })
    await settle(page)
    await expectSameInEditPlan(page)
  })
})

test.describe('a larger laptop window, 1512×860', () => {
  test.use({ viewport: { width: 1512, height: 860 } })

  // Five rows share the screen here: Edit plan's bar leaves a little less of it, so the rows are
  // held at the view's measured height.
  test('a few rows sharing the screen keep their height in Edit plan', async ({ page }) => {
    await openApp(page)
    await settle(page)
    await expectSameInEditPlan(page)
  })
})

test.describe('a phone, 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('Last 14 days keeps its rows and boxes in Edit plan', async ({ page }) => {
    await openApp(page)
    await pickView(page, 'Last 14 days')
    await expectSameInEditPlan(page)
  })
})

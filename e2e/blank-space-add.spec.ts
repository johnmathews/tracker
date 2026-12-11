// Add from the blank space under a tracker's last row (K236): a press there shows the tracker's
// Add, which opens the new item page; a press elsewhere hides it. Measured in a real layout, since
// what counts is the space below the grid.
import { expect, test, type Page } from '@playwright/test'
import { openApp, settle } from './support'

/** The screen itself, not its inert copy beyond an end (K92, K100). */
const screen = (page: Page, tracker: string) =>
  page.locator(`[data-planner-screen][data-tracker="${tracker}"]`)

/** The space under a tracker's grid, from its foot to the screen's, with the screen in view. */
async function under(page: Page, tracker: string) {
  const grid = screen(page, tracker).getByRole('grid')
  await grid.scrollIntoViewIfNeeded()
  await settle(page)
  const g = (await grid.boundingBox())!
  const s = (await screen(page, tracker).boundingBox())!
  return { x: g.x, y: g.y + g.height, height: s.y + s.height - (g.y + g.height) }
}

/** The row of space a screen taller than the window keeps at its foot. */
async function footRow(page: Page, tracker: string) {
  const zone = screen(page, tracker).getByTestId(`blank-space-${tracker}`)
  await zone.scrollIntoViewIfNeeded()
  await settle(page)
  return (await zone.boundingBox())!
}

test.describe('on a desktop, with a mouse', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('a click under the last row shows Add there, which opens the new item page', async ({
    page,
  }) => {
    await openApp(page)
    const add = page.getByTestId('blank-add-exercise')
    await expect(add).toHaveCount(0)
    // A screen that fits the window takes no room for it until it shows.
    await expect(page.getByTestId('blank-space-exercise')).toHaveCount(0)
    const zone = await under(page, 'exercise')
    expect(zone.height).toBeGreaterThanOrEqual(56)
    await page.mouse.click(zone.x + 300, zone.y + 30)
    await expect(add).toBeVisible()
    await expect(add).toHaveText('Add exercise')
    // Under the last row, at the names' edge.
    const box = (await add.boundingBox())!
    expect(box.y).toBeGreaterThan(zone.y)
    expect(Math.abs(box.x - zone.x)).toBeLessThan(2)
    await add.click()
    await expect(page).toHaveURL(/#\/new\/exercise$/)
    await page.getByTestId('back-to-week').click()
    // Back on the week, Add shows again with focus on it, ready for the next (K104).
    await expect(add).toBeFocused()
  })

  test('a click on a day box or above the grid’s foot shows nothing; a click elsewhere hides it', async ({
    page,
  }) => {
    await openApp(page)
    const add = page.getByTestId('blank-add-exercise')
    const zone = await under(page, 'exercise')
    await page.getByTestId('exercise-grid').getByRole('gridcell').nth(3).click()
    await expect(add).toHaveCount(0)
    await page.mouse.click(zone.x + 300, zone.y + 20)
    await expect(add).toBeVisible()
    await page.getByRole('heading', { level: 2, name: 'Strength' }).click()
    await expect(add).toHaveCount(0)
  })

  test('a double-click on the space opens Edit plan, as on any empty space (K193)', async ({
    page,
  }) => {
    await openApp(page)
    const zone = await under(page, 'exercise')
    await page.mouse.dblclick(zone.x + 300, zone.y + 30)
    await expect(page.getByTestId('edit-plan-button')).toHaveText('Done')
    await expect(page.getByTestId('blank-add-exercise')).toHaveCount(0)
    await expect(page.getByTestId('blank-space-exercise')).toHaveCount(0)
  })
})

test.describe('on a phone, by touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('a tap on the space under a short list shows Add; a tap elsewhere hides it', async ({
    page,
  }) => {
    await openApp(page)
    const add = page.getByTestId('blank-add-cardio')
    const zone = await under(page, 'cardio')
    await page.touchscreen.tap(zone.x + 100, zone.y + 40)
    await expect(add).toBeVisible()
    await expect(add).toHaveText('Add cardio')
    await page.touchscreen.tap(zone.x + 100, zone.y - 300)
    await expect(add).toHaveCount(0)
  })

  test('a long list keeps the space at its foot, a row tall', async ({ page }) => {
    await openApp(page, { moreExercises: 8 })
    const zone = await footRow(page, 'exercise')
    expect(zone.height).toBeGreaterThanOrEqual(96)
    await page.touchscreen.tap(zone.x + 100, zone.y + 48)
    await expect(page.getByTestId('blank-add-exercise')).toBeVisible()
  })
})

// The way back is an arrow (W9, mockup 261217-edit-plan-icons Q6 A): on Work and Settings the
// control is a link named "Back to the week", an arrow at the page's top left with its name in a
// tooltip, and it returns to the week with focus where it went from. On a phone the arrow has a
// row of its own above the heading. Axe passes with the tooltip showing, in both themes.
import { expect, test, type Page } from '@playwright/test'
import {
  callUpBar,
  expectNoAxeViolations,
  openApp,
  PLAIN_PUSH_UPS,
  servePlainWork,
  settle,
  THEMES,
} from './support'

const SIZES = [
  { width: 1280, height: 800, where: 'laptop' },
  { width: 390, height: 844, where: 'phone' },
] as const

/** The arrow is the first thing on the page: a link with an SVG, no words, near the top left. */
async function expectArrowAtTopLeft(page: Page, view: string, heading: string): Promise<void> {
  const back = page.getByRole('link', { name: 'Back to the week' })
  await expect(back).toHaveCount(1)
  await expect(back).toHaveAttribute('href', '#/')
  await expect(back).toHaveText('')
  await expect(back.locator('svg')).toHaveCount(1)
  const arrow = (await back.boundingBox())!
  const page_ = (await page.getByTestId(view).boundingBox())!
  const title = (await page.getByRole('heading', { level: 1, name: heading }).boundingBox())!
  expect(arrow.width).toBeGreaterThanOrEqual(44)
  expect(arrow.height).toBeGreaterThanOrEqual(44)
  // The page's first row, and at its left edge (the icon's own padding hangs outside the column).
  expect(arrow.y).toBeLessThan(title.y)
  expect(arrow.y + arrow.height).toBeLessThanOrEqual(title.y + 1)
  expect(arrow.x).toBeLessThanOrEqual(page_.x + 8)
}

for (const { width, height, where } of SIZES) {
  test.describe(where, () => {
    test.use({ viewport: { width, height } })

    test('Work: an arrow at the top left, named Back to the week, back to Work with focus on it', async ({
      page,
    }) => {
      await openApp(page, { exercises: [PLAIN_PUSH_UPS] })
      await servePlainWork(page)
      const work = page.getByRole('link', { name: 'Work for Strength' })
      await work.focus()
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(/#\/work\/exercise$/)
      await page.getByTestId('work-total').waitFor()
      await expectArrowAtTopLeft(page, 'tracker-work-page', 'Strength')
      const back = page.getByRole('link', { name: 'Back to the week' })
      await back.click()
      await settle(page)
      await expect(page).toHaveURL(/\/(#\/)?$/)
      await expect(page.getByRole('link', { name: 'Work for Strength' })).toBeFocused()
    })

    test('Settings: an arrow at the top left, back to the week with focus on Settings', async ({
      page,
    }) => {
      await openApp(page)
      await callUpBar(page)
      await page.getByTestId('settings-button').click()
      await expect(page).toHaveURL(/#\/settings$/)
      await expectArrowAtTopLeft(page, 'settings-page', 'Settings')
      await page.getByRole('link', { name: 'Back to the week' }).click()
      await settle(page)
      await expect(page).toHaveURL(/\/(#\/)?$/)
      await expect(page.getByTestId('settings-button')).toBeFocused()
    })

    test('the tooltip shows once, on hover, and Escape hides it with the page (K323)', async ({
      page,
    }) => {
      await openApp(page)
      await page.goto('/#/settings')
      const back = page.getByRole('link', { name: 'Back to the week' })
      await back.hover()
      const tip = page.locator('[data-slot="tooltip-content"]')
      await expect(tip).toContainText('Back to the week')
      await expect(tip).toHaveCSS('font-size', '14px')
      // Esc is the page's Back (K323): the tooltip goes with the page.
      await page.keyboard.press('Escape')
      await expect(tip).toHaveCount(0)
      await expect(page).toHaveURL(/\/(#\/)?$/)
    })
  })
}

for (const theme of THEMES) {
  test(`axe passes on Work and Settings with the tooltip showing, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openApp(page, { theme, exercises: [PLAIN_PUSH_UPS] })
    await servePlainWork(page)
    for (const route of ['/#/work/exercise', '/#/settings']) {
      await page.goto(route)
      await page.getByRole('link', { name: 'Back to the week' }).focus()
      await expect(page.locator('[data-slot="tooltip-content"]')).toContainText('Back to the week')
      await settle(page)
      await expectNoAxeViolations(page)
    }
  })
}

// The way back is an arrow (W9, mockup 261217-edit-plan-icons Q6 A): on Work, and on Settings
// folded, the control is a link named "Back to the week", an arrow at the page's top left with its
// name in a tooltip, and it returns to the week with focus on Menu, whose sidebar opened the page
// (K369, K373). On a phone the arrow has a row of its own above the heading. On a laptop Settings
// is a dialog, and × replaces the arrow (K339). Axe passes with the tooltip showing, in both
// themes.
import { expect, test, type Page } from '@playwright/test'
import {
  expectNoAxeViolations,
  openApp,
  pickInSidebar,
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

    test('Work: an arrow at the top left, named Back to the week, back to the week with focus on Menu (K373)', async ({
      page,
    }) => {
      await openApp(page, { exercises: [PLAIN_PUSH_UPS] })
      await servePlainWork(page)
      // The sidebar's Progress is the tracker's Work page (K372).
      await pickInSidebar(page, 'sidebar-progress')
      await expect(page).toHaveURL(/#\/work\/exercise$/)
      await page.getByTestId('work-total').waitFor()
      await expectArrowAtTopLeft(page, 'tracker-work-page', 'Strength')
      const back = page.getByRole('link', { name: 'Back to the week' })
      await back.click()
      await settle(page)
      await expect(page).toHaveURL(/\/(#\/)?$/)
      await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
    })

    if (where === 'laptop')
      test('Settings: a dialog with × at its top right and no arrow, back to the week with focus on Menu (K339, K373)', async ({
        page,
      }) => {
        await openApp(page)
        await pickInSidebar(page, 'sidebar-settings')
        await expect(page).toHaveURL(/#\/settings$/)
        const dialog = page.getByRole('dialog', { name: 'Settings' })
        await expect(dialog.getByRole('link', { name: 'Back to the week' })).toHaveCount(0)
        const close = dialog.getByRole('button', { name: 'Close' })
        const x = (await close.boundingBox())!
        const box = (await dialog.boundingBox())!
        const title = (await dialog
          .getByRole('heading', { level: 2, name: 'Settings' })
          .boundingBox())!
        // × on the title's line, at the dialog's top right.
        expect(Math.abs(x.y + x.height / 2 - (title.y + title.height / 2))).toBeLessThanOrEqual(2)
        expect(box.x + box.width - (x.x + x.width)).toBeLessThanOrEqual(24)
        await close.click()
        await settle(page)
        await expect(page).toHaveURL(/\/(#\/)?$/)
        await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
      })
    else
      test('Settings: an arrow at the top left, back to the week with focus on Menu (K373)', async ({
        page,
      }) => {
        await openApp(page)
        await pickInSidebar(page, 'sidebar-settings')
        await expect(page).toHaveURL(/#\/settings$/)
        await expectArrowAtTopLeft(page, 'settings-page', 'Settings')
        await page.getByRole('link', { name: 'Back to the week' }).click()
        await settle(page)
        await expect(page).toHaveURL(/\/(#\/)?$/)
        await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
      })
  })
}

test.describe('phone, the tooltip', () => {
  test.use({ viewport: { width: 390, height: 844 } })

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
    // Esc is the page's Back (K323): the tooltip goes with the page. Focus comes back to Menu by
    // the keyboard, so its ring shows and its own Tooltip may name it (K336, K373).
    await page.keyboard.press('Escape')
    await expect(tip.filter({ hasText: 'Back to the week' })).toHaveCount(0)
    await expect(page).toHaveURL(/\/(#\/)?$/)
  })
})

for (const theme of THEMES) {
  test(`axe passes on Work and Settings with the tooltip showing, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openApp(page, { theme, exercises: [PLAIN_PUSH_UPS] })
    await servePlainWork(page)
    // Settings has the arrow folded only (K339): a phone's width.
    for (const [route, width, height] of [
      ['/#/work/exercise', 1280, 800],
      ['/#/settings', 390, 844],
    ] as const) {
      await page.setViewportSize({ width, height })
      // The app has to see the new width first: at a laptop's, Settings opens as a modal.
      await settle(page)
      await page.goto(route)
      await page.getByRole('link', { name: 'Back to the week' }).focus()
      await expect(page.locator('[data-slot="tooltip-content"]')).toContainText('Back to the week')
      await settle(page)
      await expectNoAxeViolations(page)
    }
  })
}

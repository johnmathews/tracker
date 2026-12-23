// The way back (W9; K397, mockup 261223-ask-and-page-heads Q1 A): on Work, and on Settings folded,
// the page's top line has Menu, then a link of an arrow and the tracker's name, and the title
// centred. The link returns to the week with focus on Menu, whose sidebar opened the page (K369,
// K373). On a laptop Settings is a dialog, and × replaces the link (K339). Axe passes with the
// link in focus, in both themes. The rest of the line is in page-head.spec.ts.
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

/** The way back, on the page's first line: an arrow and the tracker's name, after Menu (K397). */
async function expectWayBack(page: Page, heading: string): Promise<void> {
  const back = page.getByRole('link', { name: 'Back to Strength' })
  await expect(back).toHaveCount(1)
  await expect(back).toHaveAttribute('href', '#/')
  await expect(back).toHaveText('Strength')
  await expect(back.locator('svg')).toHaveCount(1)
  const link = (await back.boundingBox())!
  const menu = (await page.getByRole('button', { name: 'Menu' }).boundingBox())!
  const title = (await page.getByRole('heading', { level: 1, name: heading }).boundingBox())!
  expect(link.height).toBeGreaterThanOrEqual(44)
  expect(Math.abs(link.y + link.height / 2 - (menu.y + menu.height / 2))).toBeLessThan(1)
  expect(link.x).toBeGreaterThanOrEqual(menu.x + menu.width)
  // The title is centred in the window: on the same line on a laptop, under it on a phone.
  const { width } = page.viewportSize()!
  expect(Math.abs(title.x + title.width / 2 - width / 2)).toBeLessThan(1.5)
  if (width >= 760) expect(link.x + link.width).toBeLessThan(title.x)
  else expect(link.y + link.height).toBeLessThanOrEqual(title.y + 1)
}

for (const { width, height, where } of SIZES) {
  test.describe(where, () => {
    test.use({ viewport: { width, height } })

    test('Work: the way back is Menu’s neighbour, named by its tracker, back to the week with focus on Menu (K373, K397)', async ({
      page,
    }) => {
      await openApp(page, { exercises: [PLAIN_PUSH_UPS] })
      await servePlainWork(page)
      // The sidebar's Progress is the tracker's Work page (K372).
      await pickInSidebar(page, 'sidebar-progress')
      await expect(page).toHaveURL(/#\/work\/exercise$/)
      await page.getByTestId('work-total').waitFor()
      await expectWayBack(page, 'Strength')
      const back = page.getByRole('link', { name: 'Back to Strength' })
      await back.click()
      await settle(page)
      await expect(page).toHaveURL(/\/(#\/)?$/)
      await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
    })

    if (where === 'laptop')
      test('Settings: a dialog with × at its top right and no way back, back to the week with focus on Menu (K339, K373)', async ({
        page,
      }) => {
        await openApp(page)
        await pickInSidebar(page, 'sidebar-settings')
        await expect(page).toHaveURL(/#\/settings$/)
        const dialog = page.getByRole('dialog', { name: 'Settings' })
        await expect(dialog.getByTestId('back-to-week')).toHaveCount(0)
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
      test('Settings: the way back over the title, back to the week with focus on Menu (K373, K397)', async ({
        page,
      }) => {
        await openApp(page)
        await pickInSidebar(page, 'sidebar-settings')
        await expect(page).toHaveURL(/#\/settings$/)
        await expectWayBack(page, 'Settings')
        await page.getByRole('link', { name: 'Back to Strength' }).click()
        await settle(page)
        await expect(page).toHaveURL(/\/(#\/)?$/)
        await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
      })
  })
}

for (const theme of THEMES) {
  test(`axe passes on Work and Settings with the way back in focus, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openApp(page, { theme, exercises: [PLAIN_PUSH_UPS] })
    await servePlainWork(page)
    // Settings has the way back folded only (K339): a phone's width.
    for (const [route, width, height] of [
      ['/#/work/exercise', 1280, 800],
      ['/#/settings', 390, 844],
    ] as const) {
      await page.setViewportSize({ width, height })
      // The app has to see the new width first: at a laptop's, Settings opens as a modal.
      await settle(page)
      await page.goto(route)
      await page.getByRole('link', { name: 'Back to Strength' }).focus()
      await settle(page)
      await expectNoAxeViolations(page)
    }
  })
}

// Esc is a back button (K323): on every page opened from the week (Ask, a Work page, and Settings
// and Profile folded), Esc does what the page's way back (PageHead, K397) does, back to the week with focus on
// Menu, whose sidebar opened the page (K369, K373). On a laptop Settings and Profile are dialogs
// (K339), which Esc closes the same way. An Esc that a confirm uses stays its own: the page stays,
// and the next Esc goes back.
// Programmes, a programme's overview and an open menu are in programmes.spec.ts, with their story;
// the builder is in builder.spec.ts.
import { expect, test, type Page } from '@playwright/test'
import { openApp, pickInSidebar, PLAIN_PUSH_UPS, servePlainWork, settle } from './support'

test.use({ viewport: { width: 1280, height: 800 } })

/** The week is on screen again, at its own address. */
async function expectWeek(page: Page): Promise<void> {
  await settle(page)
  await expect(page).toHaveURL(/\/(#\/)?$/)
  await expect(page.getByTestId('exercise-grid')).toBeVisible()
}

test('Esc closes the Settings dialog on the week, focus on Menu (K339, K373)', async ({ page }) => {
  await openApp(page)
  await pickInSidebar(page, 'sidebar-settings')
  await expect(page).toHaveURL(/#\/settings$/)
  await page.getByRole('dialog', { name: 'Settings' }).waitFor()
  await page.keyboard.press('Escape')
  await expectWeek(page)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
})

test('Esc closes the Profile dialog on the week, focus on Menu (K339, K373)', async ({ page }) => {
  await openApp(page)
  await pickInSidebar(page, 'sidebar-profile')
  await page.getByRole('dialog', { name: 'Profile' }).waitFor()
  await page.keyboard.press('Escape')
  await expectWeek(page)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
})

test('Esc in Ask’s question box goes back to the week, and the draft is there on return', async ({
  page,
}) => {
  await openApp(page, { ask: true })
  await pickInSidebar(page, 'sidebar-ask')
  await page.getByRole('heading', { level: 1, name: 'Ask' }).waitFor()
  const box = page.getByLabel('Your question')
  await box.fill('Is my diet good enough?')
  await expect(box).toBeFocused()
  await page.keyboard.press('Escape')
  await expectWeek(page)
  await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
  await pickInSidebar(page, 'sidebar-ask')
  await expect(page.getByLabel('Your question')).toHaveValue('Is my diet good enough?')
})

test('Esc on a Work page goes back to the week, focus on Menu (K373)', async ({ page }) => {
  await openApp(page, { exercises: [PLAIN_PUSH_UPS] })
  await servePlainWork(page)
  await pickInSidebar(page, 'sidebar-progress')
  await expect(page).toHaveURL(/#\/work\/exercise$/)
  await page.getByTestId('work-total').waitFor()
  await page.keyboard.press('Escape')
  await expectWeek(page)
  await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
})

test('a confirm takes the Esc first; the next Esc goes back', async ({ page }) => {
  await openApp(page, { ask: true })
  await pickInSidebar(page, 'sidebar-ask')
  await page.getByRole('heading', { level: 1, name: 'Ask' }).waitFor()
  await page.getByRole('button', { name: 'Remove all conversations' }).click()
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await settle(page)
  await expect(page).toHaveURL(/#\/ask$/)
  await page.keyboard.press('Escape')
  await expectWeek(page)
  await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
})

test('Esc on the week leaves the page where it is', async ({ page }) => {
  await openApp(page)
  await page.keyboard.press('Escape')
  await settle(page)
  await expect(page).toHaveURL(/\/(#\/)?$/)
  await expect(page.getByTestId('exercise-grid')).toBeVisible()
})

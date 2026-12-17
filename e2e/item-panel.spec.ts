// Add and an activity's page in a modal (W8, K313; K319, mockup 261217-modals-and-fields, Q1 C):
// the new item page (`#/new/<tracker>`) and an item's page (`#/item/<tracker>/<id>`) open in the
// PageDialog over the dimmed week, 960px wide at 1280 × 800, as tall as its content up to the
// window's height less 48px at each end (K330). Escape, × and a press on the scrim close it, and focus goes back to what opened it:
// the band's +, Edit plan's edit toggle, or the activity's name. On a phone it covers the screen.
// The address keeps working: a reload opens the week with the modal open, and the browser's Back
// closes it. The week behind doesn't move while it is open. Measured in a real layout;
// e2e/modals.spec.ts measures the layout inside.
import { expect, test, type Page } from '@playwright/test'
import { callUpBar, openApp, settle } from './support'

const band = (page: Page) => page.locator('[data-slot="week-band"]')
const bandAdd = (page: Page) => band(page).getByTestId('band-add-exercise')
const sheet = (page: Page) => page.getByRole('dialog')
const grid = (page: Page) => page.getByTestId('exercise-grid')
const nameOf = (page: Page, name: string) => grid(page).getByRole('link', { name, exact: true })
/** An activity's name in the week behind the open modal, hidden from the accessibility tree. */
const behind = (page: Page, name: string) =>
  grid(page)
    .locator('[data-slot="item-link"]')
    .filter({ hasText: new RegExp(`^${name}$`) })
const nameField = (page: Page) => sheet(page).getByRole('textbox', { name: 'Name', exact: true })

/** Presses the band's + by its place, as a pointer does (its press doesn't focus it, W1). */
async function pressBandAdd(page: Page): Promise<void> {
  const a = (await bandAdd(page).boundingBox())!
  await page.mouse.click(a.x + a.width / 2, a.y + a.height / 2)
  await expect(page).toHaveURL(/#\/new\/exercise$/)
  await expect(sheet(page)).toBeVisible()
  await settle(page)
}

/** Focus's place: its test id, or its href for a link with none. */
function focused(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const el = document.activeElement
    return el?.getAttribute('data-testid') ?? el?.getAttribute('href') ?? el?.tagName ?? null
  })
}

test.describe('a laptop, 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('the band’s + opens a modal in the middle, 960px wide and as tall as its content, over the dimmed week', async ({
    page,
  }) => {
    await openApp(page)
    await pressBandAdd(page)
    await expect(sheet(page)).toHaveAccessibleName('New exercise')
    const box = (await sheet(page).boundingBox())!
    // As tall as what it holds, up to the window's height less 48px at each end (K330).
    expect(box).toMatchObject({ x: 160, width: 960 })
    expect(box.height).toBeLessThanOrEqual(704)
    expect(Math.abs(box.y + box.height / 2 - 400)).toBeLessThan(1)
    // The week is still behind it, under the system's scrim at 40%.
    await expect(band(page).locator('h1')).toBeVisible()
    const scrim = page.locator('[data-slot="page-dialog-scrim"]')
    await expect(scrim).toHaveCSS('opacity', '0.4')
    expect((await scrim.boundingBox())!).toEqual({ x: 0, y: 0, width: 1280, height: 800 })
    // No "Back to the week" link: × closes it, with Arrange sections beside it.
    await expect(sheet(page).getByTestId('back-to-week')).toHaveCount(0)
    const close = sheet(page).getByRole('button', { name: 'Close', exact: true })
    const arrange = sheet(page).getByRole('button', { name: 'Arrange sections' })
    const c = (await close.boundingBox())!
    const r = (await arrange.boundingBox())!
    expect(r.x + r.width).toBeLessThanOrEqual(c.x + 0.5)
    expect(Math.abs(r.y + r.height / 2 - (c.y + c.height / 2))).toBeLessThan(2)
    expect(c.y).toBeLessThan(box.y + 40)
    // The cursor is in the new item's name.
    await expect(nameField(page)).toBeFocused()
  })

  test('the new row shows in the week behind as it is named', async ({ page }) => {
    await openApp(page)
    await pressBandAdd(page)
    await page.keyboard.type('Hip thrusts')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#\/item\/exercise\/[^/]+$/)
    await expect(sheet(page)).toBeVisible()
    await expect(behind(page, 'Hip thrusts')).toBeVisible()
  })

  test('Escape closes it, focus back on the band’s +, and the week didn’t move', async ({
    page,
  }) => {
    await openApp(page)
    const y = await page.evaluate(() => scrollY)
    await pressBandAdd(page)
    // A wheel over the week while it is open scrolls nothing.
    await page.mouse.move(300, 500)
    await page.mouse.wheel(0, 600)
    await page.waitForTimeout(500)
    expect(await page.evaluate(() => scrollY)).toBe(y)
    await page.keyboard.press('Escape')
    await expect(sheet(page)).toHaveCount(0)
    await expect(page).not.toHaveURL(/#\/new/)
    await settle(page)
    expect(await focused(page)).toBe('band-add-exercise')
    expect(await page.evaluate(() => scrollY)).toBe(y)
  })

  test('× closes it, focus back on the band’s +', async ({ page }) => {
    await openApp(page)
    await pressBandAdd(page)
    await sheet(page).getByRole('button', { name: 'Close', exact: true }).click()
    await expect(sheet(page)).toHaveCount(0)
    await settle(page)
    expect(await focused(page)).toBe('band-add-exercise')
  })

  test('a press on the scrim closes it, and marks nothing under it', async ({ page }) => {
    await openApp(page)
    const marks = () => grid(page).locator('[aria-pressed="true"]').count()
    const before = await marks()
    await pressBandAdd(page)
    // On a day's box outside the modal, under the scrim.
    const box = (await grid(page).locator('[aria-label^="Squats, Sunday"]').boundingBox())!
    expect(box.x).toBeGreaterThan(1120)
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(sheet(page)).toHaveCount(0)
    await settle(page)
    expect(await marks()).toBe(before)
  })

  test('focus stays inside while it is open', async ({ page }) => {
    await openApp(page)
    await pressBandAdd(page)
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab')
      expect(
        await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')),
        `Tab ${i + 1}`,
      ).toBe(true)
    }
  })

  test('Edit plan’s A key: Escape returns focus to the edit toggle (K318)', async ({ page }) => {
    await openApp(page)
    await callUpBar(page)
    const toggle = page.locator('[data-slot="bar"] [data-slot="edit-toggle"]')
    await page.keyboard.press('a')
    await expect(sheet(page)).toBeVisible()
    // Edit plan stays on behind it.
    await expect(page.locator('html.edit-screens')).toHaveCount(1)
    await settle(page)
    await page.keyboard.press('Escape')
    await expect(sheet(page)).toHaveCount(0)
    await settle(page)
    await expect(toggle).toBeFocused()
  })

  test('an activity’s name opens its page in the modal; Escape returns focus to the name', async ({
    page,
  }) => {
    await openApp(page)
    await callUpBar(page)
    await nameOf(page, 'Squats').click()
    await expect(page).toHaveURL(/#\/item\/exercise\/sq$/)
    await expect(sheet(page)).toHaveAccessibleName('Exercise')
    await expect(sheet(page).getByRole('heading', { level: 1, name: 'Squats' })).toBeFocused()
    // The week behind, still in Edit plan.
    await expect(behind(page, 'Push-ups')).toBeVisible()
    await expect(page.locator('html.edit-screens')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(sheet(page)).toHaveCount(0)
    await settle(page)
    await expect(nameOf(page, 'Squats')).toBeFocused()
  })

  test('a reload on the new item’s address opens the week with the modal open', async ({
    page,
  }) => {
    await openApp(page)
    await page.goto('/#/new/exercise')
    await page.reload()
    await expect(sheet(page)).toBeVisible()
    await expect(nameField(page)).toBeFocused()
    await expect(behind(page, 'Push-ups')).toBeVisible()
    // Closed, the week is there, its address too.
    await page.keyboard.press('Escape')
    await expect(sheet(page)).toHaveCount(0)
    await expect(page).not.toHaveURL(/#\/new/)
    await expect(nameOf(page, 'Push-ups')).toBeVisible()
  })

  test('the browser’s Back closes it', async ({ page }) => {
    await openApp(page)
    await pressBandAdd(page)
    await page.goBack()
    await expect(sheet(page)).toHaveCount(0)
    await expect(page).not.toHaveURL(/#\/new/)
    await expect(nameOf(page, 'Push-ups')).toBeVisible()
  })
})

test.describe('a phone upright, 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the modal covers the screen, × at its top', async ({ page }) => {
    await openApp(page)
    await bandAdd(page).tap()
    await expect(sheet(page)).toBeVisible()
    await settle(page)
    expect((await sheet(page).boundingBox())!).toEqual({ x: 0, y: 0, width: 390, height: 844 })
    const close = (await sheet(page)
      .getByRole('button', { name: 'Close', exact: true })
      .boundingBox())!
    expect(close.y).toBeLessThan(40)
    expect(close.x + close.width).toBeGreaterThan(330)
    await sheet(page).getByRole('button', { name: 'Close', exact: true }).tap()
    await expect(sheet(page)).toHaveCount(0)
  })
})

test.describe('a phone upright, 390×844, on the second screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the screens’ snap doesn’t move while the modal opens and closes; focus back on the band’s +', async ({
    page,
  }) => {
    await openApp(page)
    await page.locator('[data-testid="to-cardio"]:not([inert] *)').click()
    await settle(page)
    await page.waitForTimeout(400)
    const y = await page.evaluate(() => scrollY)
    expect(y).toBeGreaterThan(0)
    // Pressed by its place, as week-icons.spec does on a phone: a tap right after the arrow's
    // scripted move turns the screens before the + is reached, with or without the modal.
    const a = (await band(page).getByTestId('band-add-cardio').boundingBox())!
    await page.mouse.click(a.x + a.width / 2, a.y + a.height / 2)
    await expect(sheet(page)).toBeVisible()
    await settle(page)
    expect(await page.evaluate(() => scrollY)).toBe(y)
    await sheet(page).getByRole('button', { name: 'Close', exact: true }).tap()
    await expect(sheet(page)).toHaveCount(0)
    await settle(page)
    await page.waitForTimeout(400)
    expect(await page.evaluate(() => scrollY)).toBe(y)
    expect(await focused(page)).toBe('band-add-cardio')
  })
})

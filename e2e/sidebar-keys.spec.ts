// Menu and Close in one place, the days that don't move as Edit plan opens (K381), and the keys C, T,
// D and ? (K383), measured in a real layout.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectNoAxeViolations, openApp, settle } from './support'

const sidebar = (page: Page) => page.locator('[data-slot="sidebar"]')
const box = async (l: Locator) => (await l.boundingBox())!
const screen = (page: Page) => page.locator('[data-planner-screen][data-tracker="exercise"]')

for (const [width, height] of [
  [1280, 800],
  [1440, 900],
  [2576, 1281],
] as const) {
  test.describe(`a window of ${width}×${height}`, () => {
    test.use({ viewport: { width, height } })

    test('Close is where Menu is, on the names’ line, and the days stay put as Edit plan opens (K381)', async ({
      page,
    }) => {
      await openApp(page)
      const menu = await box(page.getByTestId('band-sidebar-toggle').locator('svg'))
      const name = await box(screen(page).getByTestId('item-name').first())
      const day = screen(page).locator('[data-slot="day-mark-button"]').first()
      const days = await box(day)
      expect(Math.abs(menu.x - name.x)).toBeLessThan(1)
      await page.keyboard.press('m')
      await expect(sidebar(page)).toBeVisible()
      await settle(page)
      const close = await box(sidebar(page).locator('[data-slot="sidebar-close"] svg'))
      for (const side of ['x', 'y', 'width', 'height'] as const)
        expect(Math.abs(close[side] - menu[side]), side).toBeLessThan(1)
      expect(Math.abs((await box(day)).x - days.x)).toBeLessThan(1)
      // The items are 75% of the pages' labels (K382), a laptop's size until Labs has a pick
      // (K391), and never under 14px.
      const [item, label] = await sidebar(page)
        .locator('[data-slot="sidebar-item"]')
        .first()
        .evaluate((el) => {
          const probe = document.body.appendChild(document.createElement('i'))
          probe.style.fontSize = 'var(--set-label)'
          const sizes = [el, probe].map((e) => parseFloat(getComputedStyle(e).fontSize))
          probe.remove()
          return sizes
        })
      expect(item).toBeCloseTo(Math.max(14, label! * 0.75), 1)
      // A laptop's width (K394).
      const u = Math.min(1.6, Math.max(0.75, Math.min(width / 1280, height / 800)))
      expect((await box(sidebar(page))).width).toBeCloseTo(Math.max(280, 300 * u), 0)
      // The email's line is as tall as its letters, so the cut at its end leaves a g and a y whole:
      // Source Sans 3 takes 1.257 of its size from the top of its letters to the foot of them.
      const [line, size] = await sidebar(page)
        .getByTestId('sidebar-profile')
        .locator('span')
        .last()
        .evaluate((el) => {
          const style = getComputedStyle(el)
          return [parseFloat(style.lineHeight), parseFloat(style.fontSize)] as const
        })
      expect(line).toBeGreaterThanOrEqual(size * 1.257)
      // Edit plan: the names make room for the grips; no day moves.
      await page.keyboard.press('e')
      await expect(page.locator('html.edit-screens')).toHaveCount(1)
      await settle(page)
      const edited = await box(day)
      expect(Math.abs(edited.x - days.x)).toBeLessThan(1)
      expect(Math.abs(edited.width - days.width)).toBeLessThan(1)
      expect((await box(screen(page).getByTestId('item-name').first())).x).toBeGreaterThan(name.x)
    })
  })
}

test.describe('the keys on a laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('C opens Ask, T the new tracker, and D asks to remove the tracker on show', async ({
    page,
  }) => {
    await openApp(page, { ask: true })
    await page.keyboard.press('c')
    await expect(page).toHaveURL(/#\/ask$/)
    await page.keyboard.press('Escape')
    await expect(screen(page)).toBeVisible()
    await settle(page)
    await page.keyboard.press('t')
    await expect(page).toHaveURL(/#\/new-tracker$/)
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await settle(page)
    await page.keyboard.press('d')
    const ask = page.getByRole('alertdialog', { name: 'Remove Strength?' })
    await expect(ask.getByRole('button', { name: 'Remove' })).toHaveAttribute(
      'data-variant',
      'danger',
    )
    await page.keyboard.press('Escape')
    await expect(ask).toHaveCount(0)
    await expect(screen(page)).toBeVisible()
  })

  test('L opens Settings on Labs, and moves to it from another tab (K396)', async ({ page }) => {
    await openApp(page)
    const labs = page.getByRole('dialog').getByRole('tab', { name: 'Labs' })
    await page.keyboard.press('l')
    await expect(labs).toHaveAttribute('aria-selected', 'true')
    await expect(page).toHaveURL(/#\/settings\/labs$/)
    await page.keyboard.press('q')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await settle(page)
    await page.keyboard.press('s')
    await expect(page.getByRole('dialog').getByRole('tab', { name: 'Appearance' })).toBeVisible()
    await page.keyboard.press('l')
    await expect(labs).toHaveAttribute('aria-selected', 'true')
    await expect(page).toHaveURL(/#\/settings\/labs$/)
  })

  test('Q and X close the dialog on top, and only it (K395)', async ({ page }) => {
    await openApp(page)
    const any = page.locator('[role="dialog"], [role="alertdialog"]')
    for (const key of ['q', 'x']) {
      // Settings, straight after a press on a stepper, whose field has the focus.
      await page.keyboard.press('l')
      await page.getByRole('button', { name: 'Smaller activity names' }).click()
      await page.keyboard.press(key)
      await expect(any).toHaveCount(0)
      await expect(sidebar(page)).toHaveCount(0)
      await settle(page)
      // An activity, with the question over it: one press each.
      await screen(page).getByTestId('item-name').first().click()
      await expect(page.locator('[data-slot="page-dialog"]')).toBeVisible()
      await settle(page)
      await page.getByRole('button', { name: 'Remove', exact: true }).click()
      await expect(page.getByRole('alertdialog')).toBeVisible()
      await page.keyboard.press(key)
      await expect(page.getByRole('alertdialog')).toHaveCount(0)
      await expect(page.locator('[data-slot="page-dialog"]')).toBeVisible()
      await settle(page)
      await page.keyboard.press(key)
      await expect(any).toHaveCount(0)
      await settle(page)
      // The list of shortcuts.
      await page.keyboard.press('?')
      await expect(any).toHaveCount(1)
      await page.keyboard.press(key)
      await expect(any).toHaveCount(0)
      await settle(page)
    }
    // Typed into a name, they are letters.
    await page.keyboard.press('t')
    const name = page.getByRole('dialog').getByRole('textbox', { name: 'Name' })
    await expect(name).toBeFocused()
    await page.keyboard.type('qx')
    await expect(name).toHaveValue('qx')
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`? shows every shortcut in two columns, over the sidebar too, and closes them again, ${theme}`, async ({
      page,
    }) => {
      await openApp(page, { ask: true, theme })
      await page.keyboard.press('m')
      await expect(sidebar(page)).toBeVisible()
      await page.keyboard.press('?')
      const list = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
      await expect(list).toBeVisible()
      await expect(sidebar(page)).toHaveCount(0)
      await settle(page)
      const [first, , third] = await Promise.all(
        (await list.getByRole('heading', { level: 3 }).all()).map(box),
      )
      expect(third!.x).toBeGreaterThan(first!.x + 200)
      expect(Math.abs(third!.y - first!.y)).toBeLessThan(2)
      await expect(list).toHaveCSS('outline-style', 'none')
      await expectNoAxeViolations(page)
      await page.keyboard.press('?')
      await expect(list).toHaveCount(0)
    })
  }
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('Close is where Menu is (K381)', async ({ page }) => {
    await openApp(page)
    const menu = await box(page.getByTestId('band-sidebar-toggle').locator('svg'))
    await page.getByTestId('band-sidebar-toggle').tap()
    await settle(page)
    const close = await box(sidebar(page).locator('[data-slot="sidebar-close"] svg'))
    expect(Math.abs(close.x - menu.x)).toBeLessThan(1)
    expect(Math.abs(close.y - menu.y)).toBeLessThan(1)
    // Its width stays (K394): all but 56px, up to 320px.
    expect((await box(sidebar(page))).width).toBeCloseTo(320, 0)
  })
})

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
      // The items are the size of the pages' labels (K382).
      const [item, label] = await sidebar(page)
        .locator('[data-slot="sidebar-item"]')
        .first()
        .evaluate((el) => {
          const probe = document.body.appendChild(document.createElement('i'))
          probe.style.fontSize = 'var(--set-label)'
          const sizes = [getComputedStyle(el).fontSize, getComputedStyle(probe).fontSize]
          probe.remove()
          return sizes
        })
      expect(item).toBe(label)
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
  })
})

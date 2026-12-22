// Moving rows in Edit plan (K276): each row's grip carries it, by keyboard or by pointer, and the
// week's plan takes the new order. Measured in a real layout, since the grip sits in front of the name.
import { expect, test, type Page } from '@playwright/test'
import { openApp, settle } from './support'

/** The mock's account, as openApp keeps it: the week's plan as the app last wrote it. */
type Kept = { exercise: { plans: Record<string, { id: string }[]> } }
const plan = (s: Kept) => s.exercise.plans['2026-10-19']!.map((it) => it.id)

const names = (page: Page) =>
  page
    .locator('[data-planner-screen][data-tracker="exercise"]')
    .getByTestId('item-name')
    .allTextContents()

test.describe('on a laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('the keyboard moves a row: Tab to its grip, Space, arrows, Space', async ({ page }) => {
    const s = (await openApp(page)) as unknown as Kept
    await page.keyboard.press('e')
    await settle(page)
    expect(await names(page)).toEqual([
      'Push-ups',
      'Pull-ups',
      'Squats',
      'Back extensions',
      'Kettlebell halos',
    ])
    const grip = page.getByRole('button', { name: 'Move Squats' })
    // The grip sits in front of the name, its dots clear of it (K381).
    const g = (await grip.boundingBox())!
    const name = (await page.getByTestId('item-name').filter({ hasText: 'Squats' }).boundingBox())!
    const dots = await Promise.all((await grip.locator('circle').all()).map((c) => c.boundingBox()))
    for (const dot of dots) expect(dot!.x + dot!.width).toBeLessThan(name.x)
    expect(g.x).toBeGreaterThanOrEqual(0)
    expect(g.width).toBe(44)
    await grip.focus()
    await page.keyboard.press('Space')
    const said = page.getByTestId('arrange-said-exercise')
    await expect(said).toHaveText('Squats picked up, 3 of 5. Up and Down move it.')
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp')
    await expect(said).toHaveText('Squats, 1 of 5.')
    await expect(grip).toBeFocused()
    await page.keyboard.press('Space')
    await expect(said).toHaveText('Squats put down.')
    expect(await names(page)).toEqual([
      'Squats',
      'Push-ups',
      'Pull-ups',
      'Back extensions',
      'Kettlebell halos',
    ])
    // Saved as the week's plan.
    await expect.poll(() => plan(s)).toEqual(['sq', 'pu', 'pl', 'be', 'kh'])
    // Escape puts a row back, and Edit plan stays open.
    await page.getByRole('button', { name: 'Move Kettlebell halos' }).focus()
    await page.keyboard.press('Space')
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Escape')
    await expect(said).toHaveText('Kettlebell halos put back.')
    expect((await names(page)).at(-1)).toBe('Kettlebell halos')
    await expect(page.getByTestId('edit-plan-button')).toHaveText('Done')
  })

  test('a drag by the grip moves a row', async ({ page }) => {
    const s = (await openApp(page)) as unknown as Kept
    await page.keyboard.press('e')
    await settle(page)
    const grip = (await page.getByRole('button', { name: 'Move Back extensions' }).boundingBox())!
    // Over the middle of Push-ups' row: straight up only moves it, it never groups (K378).
    const top = (await page.locator('th:has([aria-label="Move Push-ups"])').boundingBox())!
    await page.mouse.move(grip.x + 22, grip.y + 22)
    await page.mouse.down()
    await page.mouse.move(grip.x + 22, top.y + 20, { steps: 8 })
    await page.mouse.up()
    await expect
      .poll(() => names(page))
      .toEqual(['Back extensions', 'Push-ups', 'Pull-ups', 'Squats', 'Kettlebell halos'])
    await expect.poll(() => plan(s)).toEqual(['be', 'pu', 'pl', 'sq', 'kh'])
  })

  test('the week itself has no grips', async ({ page }) => {
    await openApp(page)
    await expect(page.locator('[data-slot="row-grip"]')).toHaveCount(0)
  })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the grip is in front of the name, 44px, its dots on the page’s edge line (K379)', async ({
    page,
  }) => {
    await openApp(page)
    await page.keyboard.press('e')
    await settle(page)
    const screen = page.locator('[data-planner-screen][data-tracker="exercise"]')
    const grip = (await screen.getByRole('button', { name: 'Move Push-ups' }).boundingBox())!
    const name = (await screen.getByTestId('item-name').first().boundingBox())!
    expect(grip.width).toBe(44)
    const dots = (await screen
      .getByRole('button', { name: 'Move Push-ups' })
      .locator('circle')
      .first()
      .boundingBox())!
    expect(dots.x).toBeGreaterThanOrEqual(14)
    expect(dots.x).toBeLessThan(22)
    expect(grip.x + grip.width / 2).toBeLessThan(name.x)
    // On the name's line.
    expect(Math.abs(grip.y + grip.height / 2 - (name.y + name.height / 2))).toBeLessThan(12)
  })
})

// Arrange trackers (K431): the sidebar's item and R open it, a modal on a laptop and a page on a
// phone. A tracker is moved by its grip, with a mouse, a finger or the keyboard; the first one
// comes right after Today, which the app opens on (K432).
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  THEMES,
  expectNoAxeViolations,
  expectNoSidewaysScroll,
  openApp,
  pickInSidebar,
  settle,
} from './support'

const list = (page: Page) => page.getByTestId('arrange-trackers-page')
const names = (page: Page) =>
  list(page)
    .locator('[data-arrange-row]')
    .evaluateAll((rows) => rows.map((r) => r.getAttribute('data-arrange-row')))
const screens = (page: Page) =>
  page
    .locator('[data-planner-screen]:not([data-tracker=":today"])')
    .evaluateAll((all) => all.map((s) => s.getAttribute('data-tracker')))
const grip = (page: Page, name: string) =>
  list(page).getByRole('button', { name: `Move ${name}`, exact: true })
const row = (page: Page, id: string) => list(page).locator(`[data-arrange-row="${id}"]`)
const band = (page: Page) => page.locator('[data-slot="week-band"]')
async function middle(l: Locator): Promise<{ x: number; y: number }> {
  const b = (await l.boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

test.describe('a laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('a drag puts a tracker first, the week stays on its tracker, and the new first one then comes right after Today', async ({
    page,
  }) => {
    await openApp(page)
    const before = await screens(page)
    expect(before[0]).toBe('exercise')
    await pickInSidebar(page, 'sidebar-arrange-trackers')
    await expect(page).toHaveURL(/#\/arrange-trackers$/)
    const modal = page.getByRole('dialog', { name: 'Arrange trackers' })
    await expect(modal).toBeVisible()
    expect((await modal.boundingBox())!.width).toBeCloseTo(720, 0)
    await expect(row(page, 'exercise').getByTestId('opens-first')).toBeVisible()

    const from = await middle(grip(page, 'Food'))
    const to = await middle(grip(page, 'Strength'))
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x, to.y + 30, { steps: 6 })
    await page.mouse.move(from.x, to.y - 5, { steps: 4 })
    // The tag is with the place, while Food is still carried.
    await expect(row(page, 'diet').getByTestId('opens-first')).toBeVisible()
    await page.mouse.up()
    const order = ['diet', ...before.filter((id) => id !== 'diet')]
    await expect.poll(() => names(page)).toEqual(order)

    await page.keyboard.press('Escape')
    await expect(modal).toHaveCount(0)
    expect(await screens(page)).toEqual(order)
    await settle(page)
    // The tracker that was on show still is, and focus is on Menu.
    await expect(band(page)).toContainText('Strength')
    const box = (await page
      .locator('[data-planner-screen][data-tracker="exercise"]')
      .boundingBox())!
    expect(box.y).toBeLessThan(120)
    expect(box.y).toBeGreaterThan(0)
    await expect(page.locator('[data-slot="sidebar-toggle"][data-place="band"]')).toBeFocused()

    await page.goto('/')
    await page.reload()
    await expect(band(page)).toContainText('Today')
    await expect.poll(() => screens(page)).toEqual(order)
  })

  test('R opens it; the keyboard moves a tracker, Escape puts it back and leaves it open', async ({
    page,
  }) => {
    await openApp(page)
    const before = await screens(page)
    await page.keyboard.press('r')
    await expect(grip(page, 'Strength')).toBeFocused()
    await page.keyboard.press('Space')
    await page.keyboard.press('ArrowDown')
    await expect(page.getByTestId('arrange-trackers-said')).toHaveText(
      `Strength, 2 of ${before.length}.`,
    )
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('arrange-trackers-said')).toHaveText('Strength put back.')
    expect(await names(page)).toEqual(before)
    await page.keyboard.press('Space')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Space')
    await expect.poll(() => screens(page)).toEqual([before[1], before[0], ...before.slice(2)])
    await expect(grip(page, 'Strength')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})

test.describe('a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('a page, where a finger on a grip moves the tracker and the page stays put', async ({
    page,
  }) => {
    await openApp(page)
    const before = await screens(page)
    await pickInSidebar(page, 'sidebar-arrange-trackers')
    await expect(page.getByRole('heading', { level: 1, name: 'Arrange trackers' })).toBeFocused()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await settle(page)
    await expectNoSidewaysScroll(page)
    const cdp = await page.context().newCDPSession(page)
    const from = await middle(grip(page, 'Strength'))
    const to = await middle(row(page, before[1]!))
    const touch = (type: string, y?: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type: type as 'touchStart',
        touchPoints: y === undefined ? [] : [{ x: from.x, y }],
      })
    await touch('touchStart', from.y)
    for (let i = 1; i <= 8; i++) await touch('touchMove', from.y + ((to.y - from.y) * i) / 8)
    await expect(row(page, 'exercise')).toHaveAttribute('data-held', '')
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await touch('touchEnd')
    await expect.poll(() => names(page)).toEqual([before[1], before[0], ...before.slice(2)])
    // The way back goes to the tracker it left.
    await page.getByTestId('back-to-week').click()
    await expect(band(page)).toContainText('Strength')
  })
})

for (const theme of THEMES) {
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ] as const) {
    test(`passes axe, at rest and with a tracker picked up, ${width}px, ${theme}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await openApp(page, { theme })
      await page.goto('/#/arrange-trackers')
      await grip(page, 'Strength').waitFor()
      await settle(page)
      await expectNoAxeViolations(page)
      await grip(page, 'Strength').focus()
      await page.keyboard.press('Space')
      await settle(page)
      await expectNoAxeViolations(page)
    })
  }
}

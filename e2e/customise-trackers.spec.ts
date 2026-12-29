// Customise trackers (K431): the sidebar's item and R open it, a modal on a laptop and a page on a
// phone. A tracker is moved by its grip, with a mouse, a finger or the keyboard; the first one
// comes right after Today, which the app opens on (K432).
// Each has a colour, picked from its swatches (K435). The address it had as Arrange trackers still
// opens it (K442).
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  THEMES,
  TODAY,
  expectNoAxeViolations,
  expectNoSidewaysScroll,
  openApp,
  pickInSidebar,
  settle,
} from './support'

const list = (page: Page) => page.getByTestId('customise-trackers-page')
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
const colours = (page: Page, name: string) =>
  list(page).getByRole('radiogroup', { name: `Colour for ${name}`, exact: true })
const swatch = (page: Page, name: string, colour: string) =>
  colours(page, name).getByRole('radio', { name: colour, exact: true })
/** The colour on the line under a row's name, or null for no line. */
const nameLine = (page: Page, id: string) =>
  row(page, id)
    .locator('[data-slot="arrange-name"]')
    .evaluate((el) => {
      const css = getComputedStyle(el)
      return parseFloat(css.borderBottomWidth) ? css.borderBottomColor : null
    })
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
    await pickInSidebar(page, 'sidebar-customise-trackers')
    await expect(page).toHaveURL(/#\/customise-trackers$/)
    const modal = page.getByRole('dialog', { name: 'Customise trackers' })
    await expect(modal).toBeVisible()
    expect((await modal.boundingBox())!.width).toBeCloseTo(720, 0)

    const from = await middle(grip(page, 'Food'))
    const to = await middle(grip(page, 'Strength'))
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x, to.y + 30, { steps: 6 })
    await page.mouse.move(from.x, to.y - 5, { steps: 4 })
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
    await expect(page.getByTestId('customise-trackers-said')).toHaveText(
      `Strength, 2 of ${before.length}.`,
    )
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('customise-trackers-said')).toHaveText('Strength put back.')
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

test.describe('the colours (K435)', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('a click and the arrow keys pick one, saved at once, and a drag still works after it', async ({
    page,
  }) => {
    await openApp(page)
    const before = await screens(page)
    await page.keyboard.press('r')
    await expect(grip(page, 'Strength')).toBeFocused()
    await expect(swatch(page, 'Strength', 'None')).toBeChecked()
    expect(await nameLine(page, 'exercise')).toBeNull()

    const patched = (colour: string | null) =>
      page.waitForRequest(
        (r) =>
          r.method() === 'PATCH' && (r.postDataJSON() as { colour?: unknown }).colour === colour,
      )
    let saved = patched('violet')
    await swatch(page, 'Strength', 'Violet').click()
    await saved
    await expect(swatch(page, 'Strength', 'Violet')).toBeChecked()
    expect(await nameLine(page, 'exercise')).toBe('rgb(122, 79, 196)')

    // One Tab stop a row, on the chosen one; the arrows move and pick. A radio is picked while its
    // arrow is down, so the key is held as a finger holds it. The frozen clock stops focus handlers
    // in a dialog (docs/development.md §3.3): it moves on past the dialog's making first.
    await page.clock.setFixedTime(TODAY.getTime() + 5000)
    await swatch(page, 'Food', 'None').focus()
    saved = patched('blue')
    await page.keyboard.press('ArrowRight', { delay: 50 })
    await saved
    await expect(swatch(page, 'Food', 'Blue')).toBeFocused()
    await expect(swatch(page, 'Food', 'Blue')).toBeChecked()
    saved = patched(null)
    await page.keyboard.press('ArrowLeft', { delay: 50 })
    await saved
    await expect(swatch(page, 'Food', 'None')).toBeChecked()
    expect(await nameLine(page, 'diet')).toBeNull()
    expect(await names(page)).toEqual(before)

    const from = await middle(grip(page, 'Food'))
    const to = await middle(grip(page, 'Strength'))
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x, to.y + 30, { steps: 6 })
    await page.mouse.move(from.x, to.y - 5, { steps: 4 })
    await page.mouse.up()
    await expect.poll(() => names(page)).toEqual(['diet', ...before.filter((id) => id !== 'diet')])
    await expect(swatch(page, 'Strength', 'Violet')).toBeChecked()

    await page.reload()
    await expect(swatch(page, 'Strength', 'Violet')).toBeChecked()
    await expect(swatch(page, 'Food', 'None')).toBeChecked()
  })

  for (const [width, height, least] of [
    [1280, 800, 40],
    [375, 812, 40],
  ] as const) {
    test(`eight swatches on one line, None first, each at least ${least} by 44px, at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await openApp(page)
      await page.goto('/#/arrange-trackers')
      await grip(page, 'Strength').waitFor()
      await settle(page)
      await expectNoSidewaysScroll(page)
      const all = colours(page, 'Strength').getByRole('radio')
      await expect(all).toHaveCount(8)
      await expect(all.first()).toHaveAccessibleName('None')
      const boxes = await all.evaluateAll((els) =>
        els.map((el) => {
          const b = el.getBoundingClientRect()
          return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right }
        }),
      )
      for (const b of boxes) {
        expect(b.y).toBeCloseTo(boxes[0]!.y, 0)
        expect(b.w).toBeGreaterThanOrEqual(least)
        expect(b.h).toBeGreaterThanOrEqual(44)
      }
      expect(boxes.at(-1)!.right).toBeLessThanOrEqual(width)
      // On a phone they are under the name, on a laptop beside it.
      const name = (await row(page, 'exercise')
        .locator('[data-slot="arrange-name"]')
        .boundingBox())!
      if (width < 760) expect(boxes[0]!.y).toBeGreaterThan(name.y + name.height)
      else expect(boxes[0]!.x).toBeGreaterThan(name.x + name.width)
    })
  }
})

test.describe('a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('a page, where a finger on a grip moves the tracker and the page stays put', async ({
    page,
  }) => {
    await openApp(page)
    const before = await screens(page)
    await pickInSidebar(page, 'sidebar-customise-trackers')
    await expect(page.getByRole('heading', { level: 1, name: 'Customise trackers' })).toBeFocused()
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
      await page.goto('/#/customise-trackers')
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

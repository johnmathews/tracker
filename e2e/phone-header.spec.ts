// The phone's band and bar, as John's iPhone showed them on 2026-12-20 (K358 to K361). Measured
// in a real layout at 390×844 with touch.
// - K358: the band's name takes the room its ends leave (K350), with names under the icons too;
//   the end is empty since the sidebar and as wide as Menu (K368).
// - K359: the bar slides down over the week only for keyboard focus, so a press that leaves focus
//   in it (Back from Settings, then out of Edit plan) doesn't leave it over the band.
// - K360, as K369 and K373 have it: the bar lays out no groups at all, on the week or in Edit
//   plan: the sidebar holds them, inside the window.
// - K361: in Edit plan, a row's grip is level with its name, with a note or without (K354).
import { expect, test, type Locator, type Page } from '@playwright/test'
import { callUpBar, namesOn, openApp, settle, sidebarSettled, type MockState } from './support'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

const band = (page: Page) => page.locator('[data-slot="week-band"]')
const bar = (page: Page) => page.locator('[data-slot="bar"]')
const bandName = (page: Page) => page.getByTestId('band-name')

function seed(name: string, named: boolean): (s: MockState) => void {
  return (s) => {
    if (named) namesOn(s)
    s.trackers[0]!.name = name
  }
}

/** The words' box, its right edge where the element cuts them off, and whether it does. */
function words(el: Locator) {
  return el.evaluate((node) => {
    const range = document.createRange()
    range.selectNodeContents(node)
    const w = range.getBoundingClientRect()
    const box = node.getBoundingClientRect()
    return {
      left: w.left,
      right: Math.min(w.right, box.right),
      width: box.width,
      cut: node.scrollWidth > node.clientWidth + 0.5,
    }
  })
}

/** The band's empty end's left edge: as wide as Menu's start, mirrored (K368). */
async function endX(page: Page): Promise<number> {
  const start = (await band(page).locator('[data-slot="band-start"]').boundingBox())!
  return 390 - (start.x + start.width)
}

/** Presses the centre of `el` as a finger does. */
async function tap(page: Page, el: Locator): Promise<void> {
  const b = (await el.boundingBox())!
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
}

test.describe('K358: the band’s name takes the room its ends leave', () => {
  test('icons only, "Strength & Mobility" shows whole, clear of Menu and of the empty end', async ({
    page,
  }) => {
    await openApp(page, { seed: seed('Strength & Mobility', false) })
    const name = bandName(page)
    await expect(name).toHaveText('Strength & Mobility')
    const w = await words(name)
    expect(w.cut, `cut at ${w.width}px`).toBe(false)
    const menu = (await band(page).getByTestId('band-sidebar-toggle').boundingBox())!
    expect(w.left).toBeGreaterThanOrEqual(menu.x + menu.width)
    expect(w.right).toBeLessThanOrEqual((await endX(page)) + 0.5)
  })

  test('with names under the icons, the name has the room between Menu and the empty end', async ({
    page,
  }) => {
    await openApp(page, { seed: seed('Strength & Mobility', true) })
    const name = bandName(page)
    const start = (await band(page).locator('[data-slot="band-start"]').boundingBox())!
    const end = await endX(page)
    const w = await words(name)
    // The name whole if it fits the room, else filling it.
    if (w.cut) expect(w.width).toBeGreaterThanOrEqual(end - (start.x + start.width) - 8 - 1)
    expect(w.left).toBeGreaterThanOrEqual(start.x + start.width)
    expect(w.right).toBeLessThanOrEqual(end + 0.5)
  })
})

test.describe('K359: a press leaves the bar out of sight on the week', () => {
  test('Edit plan, Settings, back, then out of Edit plan by a press: the band shows', async ({
    page,
  }) => {
    await openApp(page)
    await callUpBar(page)
    await tap(page, bar(page).getByTestId('bar-sidebar-toggle'))
    await sidebarSettled(page)
    await tap(page, page.getByTestId('sidebar-settings'))
    await expect(page).toHaveURL(/#\/settings$/)
    await tap(page, page.getByRole('link', { name: 'Back to the week' }))
    await settle(page)
    await tap(page, bar(page).getByTestId('bar-done'))
    await page.locator('html.planner-screens').waitFor()
    await settle(page)
    const b = (await bar(page).boundingBox())!
    expect(b.y + b.height, 'the bar above the window').toBeLessThanOrEqual(0)
    // The band's controls take presses again.
    const menu = page.getByTestId('band-sidebar-toggle')
    const g = (await menu.boundingBox())!
    const hit = await page.evaluate(
      ([x, y]) =>
        document.elementFromPoint(x!, y!)?.closest('[data-testid]')?.getAttribute('data-testid'),
      [g.x + g.width / 2, g.y + g.height / 2],
    )
    expect(hit).toBe('band-sidebar-toggle')
  })

  test('keyboard focus in the bar still brings it down', async ({ page }) => {
    await openApp(page)
    await page.keyboard.press('Shift')
    await page.getByTestId('skip-to-today').focus()
    await settle(page)
    expect((await bar(page).boundingBox())!.y).toBe(0)
  })
})

test.describe('K360, K369: the bar holds no groups, and the sidebar fits the window', () => {
  for (const ask of [false, true])
    test(`with names under the icons${ask ? ' and Ask' : ''}, on the week and in Edit plan`, async ({
      page,
    }) => {
      await openApp(page, { ask, seed: seed('Strength', true) })
      await expect(bar(page).locator('[data-slot="bar-action"]')).toHaveCount(0)
      await tap(page, band(page).getByTestId('band-sidebar-toggle'))
      await sidebarSettled(page)
      const side = page.locator('[data-slot="sidebar"]')
      await expect(side.locator('[data-slot="sidebar-item"]')).toHaveCount(ask ? 10 : 9)
      const box = (await side.boundingBox())!
      expect(box.x).toBe(0)
      expect(box.x + box.width).toBeLessThanOrEqual(390 - 56)
      for (const item of await side.locator('[data-slot="sidebar-item"]').all()) {
        const b = (await item.boundingBox())!
        expect(b.y + b.height).toBeLessThanOrEqual(844)
      }
      await tap(page, page.getByTestId('sidebar-edit-plan'))
      await page.locator('[data-slot="bar"].sticky').waitFor()
      await expect(bar(page).locator('[data-slot="bar-action"]')).toHaveCount(0)
    })
})

test.describe('K361: in Edit plan a row’s grip is level with its name', () => {
  test('a row without a note and a row with one', async ({ page }) => {
    await openApp(page)
    await callUpBar(page)
    await settle(page)
    const screen = page.locator('section[data-tracker="exercise"]:not([inert], [inert] *)')
    for (const name of ['Squats', 'Push-ups']) {
      const row = screen
        .getByRole('row')
        .filter({ has: page.getByTestId('item-name').getByText(name, { exact: true }) })
      const link = (await row.getByTestId('item-name').boundingBox())!
      const grip = (await row.locator('[data-slot="row-grip"]').boundingBox())!
      const middle = (b: { y: number; height: number }) => b.y + b.height / 2
      expect(Math.abs(middle(grip) - middle(link)), name).toBeLessThanOrEqual(2)
    }
  })
})

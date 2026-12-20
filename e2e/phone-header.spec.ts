// The phone's band and bar, as John's iPhone showed them on 2026-12-20 (K358 to K361). Measured
// in a real layout at 390×844 with touch.
// - K358: the band's name takes the room each end leaves, so a long name moves towards the narrower end
//   rather than being cut while room is spare (K350), with names under the icons too.
// - K359: the bar slides down over the week only for keyboard focus, so a press that leaves focus
//   in it (Back from Settings, then out of Edit plan) doesn't leave it over the band.
// - K360: folded, the week's bar lays out no hidden group, so with names its groups share a line
//   inside the window.
// - K361: in Edit plan, a row's grip is level with its name, with a note or without (K354).
import { expect, test, type Locator, type Page } from '@playwright/test'
import { callUpBar, labsOn, namesOn, openApp, settle, type MockState } from './support'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

const band = (page: Page) => page.locator('[data-slot="week-band"]')
const bar = (page: Page) => page.locator('[data-slot="bar"]')
const bandName = (page: Page) => page.getByTestId('band-name')

function seed(name: string, named: boolean): (s: MockState) => void {
  return (s) => {
    if (named) namesOn(s)
    labsOn({ nameTitle: true })(s)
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

/** Presses the centre of `el` as a finger does. */
async function tap(page: Page, el: Locator): Promise<void> {
  const b = (await el.boundingBox())!
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
}

test.describe('K358: the band’s name takes the room its ends leave', () => {
  test('icons only, "Strength & Mobility" shows whole, clear of + and Work', async ({ page }) => {
    await openApp(page, { seed: seed('Strength & Mobility', false) })
    const name = bandName(page)
    await expect(name).toHaveText('Strength & Mobility')
    const w = await words(name)
    expect(w.cut, `cut at ${w.width}px`).toBe(false)
    const add = (await band(page).getByTestId('band-add-exercise').boundingBox())!
    const work = (await band(page).getByTestId('work-link-exercise').boundingBox())!
    expect(w.left).toBeGreaterThanOrEqual(add.x + add.width)
    expect(w.right).toBeLessThanOrEqual(work.x)
  })

  test('with names under the icons, the name has the room between + and Work', async ({ page }) => {
    await openApp(page, { seed: seed('Strength & Mobility', true) })
    const name = bandName(page)
    const add = (await band(page).locator('[data-slot="band-start"]').boundingBox())!
    const work = (await band(page).locator('[data-slot="band-end"]').boundingBox())!
    const room = work.x - (add.x + add.width)
    const w = await words(name)
    // Two gaps of 4px between the columns; the name's own box fills the rest.
    expect(w.width, `room ${room}px`).toBeGreaterThanOrEqual(room - 8 - 1)
    expect(w.left).toBeGreaterThanOrEqual(add.x + add.width)
    expect(w.right).toBeLessThanOrEqual(work.x + 0.5)
  })
})

test.describe('K359: a press leaves the bar out of sight on the week', () => {
  test('Edit plan, Settings, back, then out of Edit plan by a press: the band shows', async ({
    page,
  }) => {
    await openApp(page, { seed: labsOn({ nameTitle: true }) })
    await callUpBar(page)
    await tap(page, page.getByTestId('settings-button'))
    await expect(page).toHaveURL(/#\/settings$/)
    await tap(page, page.getByRole('link', { name: 'Back to the week' }))
    await settle(page)
    await expect(page.getByTestId('settings-button')).toBeFocused()
    await tap(page, bar(page).getByTestId('bar-edit-toggle'))
    await page.locator('html.planner-screens').waitFor()
    await settle(page)
    const b = (await bar(page).boundingBox())!
    expect(b.y + b.height, 'the bar above the window').toBeLessThanOrEqual(0)
    // The band's controls take presses again.
    const gear = page.getByTestId('band-edit-toggle')
    const g = (await gear.boundingBox())!
    const hit = await page.evaluate(
      ([x, y]) =>
        document.elementFromPoint(x!, y!)?.closest('[data-testid]')?.getAttribute('data-testid'),
      [g.x + g.width / 2, g.y + g.height / 2],
    )
    expect(hit).toBe('band-edit-toggle')
  })

  test('keyboard focus in the bar still brings it down', async ({ page }) => {
    await openApp(page, { seed: labsOn({ nameTitle: true }) })
    await page.keyboard.press('Shift')
    await page.getByTestId('settings-button').focus()
    await settle(page)
    expect((await bar(page).boundingBox())!.y).toBe(0)
  })
})

test.describe('K360: folded, the week’s bar holds only its own groups', () => {
  for (const ask of [false, true])
    test(`with names under the icons${ask ? ' and Ask' : ''}, the groups share one line in the window`, async ({
      page,
    }) => {
      await openApp(page, { ask, seed: seed('Strength', true) })
      await page.keyboard.press('Shift')
      await page.getByTestId('settings-button').focus()
      await settle(page)
      const boxes = await bar(page)
        .locator('[data-slot="bar-action"]:visible')
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))
      expect(boxes.length).toBe(ask ? 4 : 3)
      expect(new Set(boxes.map((b) => Math.round(b.top))).size, 'one line').toBe(1)
      for (const b of boxes) {
        expect(b.left).toBeGreaterThanOrEqual(8)
        expect(b.right).toBeLessThanOrEqual(390 - 8)
      }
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

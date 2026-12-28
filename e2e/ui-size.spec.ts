// The whole interface's size on a laptop or desktop (Settings › Labs, K410), a share of the page's
// unit, and Settings' dialog at the activity modal's sizes (K411). The day boxes, a touch screen
// and each text's least size stay as they are.
import { expect, test, type Page } from '@playwright/test'
import {
  expectNoAxeViolations,
  expectNoSidewaysScroll,
  openApp,
  settle,
  type MockState,
} from './support'

const sized = (uiSize?: number) => (s: MockState) => {
  s.settings = { accent: '#30d158', dailyPick: 3, foodPick: 2, ...(uiSize ? { uiSize } : {}) }
}
const LABS = '/#/settings/labs'
const dialog = (page: Page) => page.locator('[data-slot="page-dialog"]')
const width = async (page: Page) => (await dialog(page).boundingBox())!.width

/** Sets the share on the page, as App does with the account's. */
const share = async (page: Page, size: number) => {
  await page.evaluate(
    (s) => document.documentElement.style.setProperty('--ui-share', String(s)),
    size / 100,
  )
  await settle(page)
}

/** The first tracker's name size and its boxes' sizes. */
const week = (page: Page) =>
  page.locator('[data-planner-screen][data-tracker="exercise"]').evaluate((screen) => ({
    name: parseFloat(getComputedStyle(screen.querySelector('[data-testid="item-name"]')!).fontSize),
    boxes: [...screen.querySelectorAll('[data-slot="day-mark-button"]')].map((b) =>
      Math.round(b.getBoundingClientRect().height),
    ),
  }))

for (const [w, h] of [
  [1850, 1142],
  [2576, 1281],
] as const) {
  test(`at ${w} × ${h} 75% makes the names and Settings three quarters, and no box smaller`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: h })
    await openApp(page, { seed: sized() })
    await settle(page)
    const full = await week(page)
    await share(page, 75)
    const small = await week(page)
    expect(small.name).toBeCloseTo(full.name * 0.75, 1)
    expect(small.boxes).toEqual(full.boxes)

    await page.goto(LABS)
    await settle(page)
    const at75 = await width(page)
    await share(page, 100)
    expect(at75 / (await width(page))).toBeCloseTo(0.75, 2)
  })
}

test('a small window keeps every text at its least size and nothing in Settings scrolls sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1288, height: 645 })
  await openApp(page, { seed: sized(70) })
  await settle(page)
  expect((await week(page)).name).toBeGreaterThanOrEqual(16)
  for (const tab of ['appearance', 'daily-goal', 'data', 'connections', 'labs']) {
    await page.goto(`/#/settings/${tab}`)
    await settle(page)
    await expectNoSidewaysScroll(page)
  }
})

test('the pointer can stay on − until the presses pause; then the page resizes, and a reload keeps it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 2576, height: 1281 })
  const s = (await openApp(page, { seed: sized() })) as MockState
  await page.goto(LABS)
  await settle(page)
  const size = page.getByRole('spinbutton', { name: 'Interface size' })
  await expect(size).toHaveValue('100%')
  // "100%" fits its field.
  expect(await size.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  const full = await width(page)
  const box = (await page.getByRole('button', { name: 'Smaller interface' }).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  for (let i = 0; i < 5; i++) {
    await page.mouse.down()
    await page.mouse.up()
  }
  await expect(size).toHaveValue('75%')
  await page.clock.runFor(700)
  await expect.poll(() => width(page)).toBeCloseTo(full * 0.75, 0)
  await expect.poll(() => s.settings).toMatchObject({ uiSize: 75 })
  await settle(page)
  await expectNoAxeViolations(page)

  await page.reload()
  await settle(page)
  await expect(size).toHaveValue('75%')
  expect(await width(page)).toBeCloseTo(full * 0.75, 0)
})

test('Settings’ controls are the size of the activity modal’s (K411)', async ({ page }) => {
  await page.setViewportSize({ width: 1850, height: 1142 })
  await openApp(page, { seed: sized() })
  const control = async () => {
    const button = dialog(page).locator('[data-slot="segmented-control"] button').first()
    return button.evaluate((el) => {
      const s = getComputedStyle(el)
      return [s.height, s.fontSize]
    })
  }
  await page.goto(LABS)
  await settle(page)
  const settings = await control()
  await page.goto('/#/item/exercise/pu')
  await settle(page)
  expect(await control()).toEqual(settings)
})

test.describe('a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })
  for (const [name, w, h] of [
    ['a phone', 390, 844],
    ['a tablet on its side', 1180, 820],
  ] as const) {
    test(`${name} keeps its size whatever Labs says`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h })
      await openApp(page, { seed: sized(70) })
      await page.goto(LABS)
      await settle(page)
      const read = () =>
        page.evaluate(() => {
          const el = document.querySelector('[data-testid="section-look-control"] button')!
          const root = getComputedStyle(document.documentElement)
          return [root.getPropertyValue('--ui-share'), getComputedStyle(el).height, root.fontSize]
        })
      const [picked, height] = await read()
      expect(picked).toBe('0.7')
      await share(page, 100)
      expect((await read())[1]).toBe(height)
    })
  }
})

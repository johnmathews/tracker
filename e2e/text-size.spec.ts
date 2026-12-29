// The activity names' and the sidebar's text on a laptop or desktop (Settings › Labs, K391, K392):
// 90% of the size they had until the account picks another, tuned in steps of 5%, with every box and
// row where it was. A touch screen and a phone keep the size they had.
import { expect, test, type Page } from '@playwright/test'
import { expectNoAxeViolations, openApp, openSidebar, settle, type MockState } from './support'

const sized =
  (nameSize: number, sidebarSize = nameSize) =>
  (s: MockState) => {
    s.settings = { accent: '#30d158', dailyPick: 3, foodPick: 2, nameSize, sidebarSize }
  }

/** The first tracker's text sizes, and where its rows and boxes stand. */
async function week(page: Page) {
  return page.locator('[data-planner-screen][data-tracker="exercise"]').evaluate((screen) => {
    const font = (selector: string) =>
      parseFloat(getComputedStyle(screen.querySelector(selector)!).fontSize)
    // From the screen's own top: Today above it has a height of its own at each size (K432).
    const top = screen.getBoundingClientRect().top
    return {
      name: font('[data-testid="item-name"]'),
      detail: font('[data-testid="item-detail"]'),
      boxes: [...screen.querySelectorAll('[data-slot="day-mark-button"]')].map((b) => {
        const r = b.getBoundingClientRect()
        // Not its x: the name column fits its widest name (K343), so the days move with it a little.
        return [r.y - top, r.width, r.height].map((n) => Math.round(n * 10) / 10)
      }),
      // A name's line, for its letters: under 1.2 of their size a g or a y would be cut.
      line: parseFloat(
        getComputedStyle(screen.querySelector('[data-testid="item-name"]')!).lineHeight,
      ),
    }
  })
}

for (const [width, height] of [
  [1288, 645],
  [1850, 1142],
] as const) {
  test(`at ${width} × ${height} the names shrink with their details, and every box keeps its size and row`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    const at: Record<number, Awaited<ReturnType<typeof week>>> = {}
    await openApp(page, { seed: sized(100) })
    await settle(page)
    at[100] = await week(page)
    for (const size of [90, 70, 110]) {
      await page.evaluate(
        (share) => document.documentElement.style.setProperty('--name-share', String(share)),
        size / 100,
      )
      await settle(page)
      at[size] = await week(page)
    }
    const full = at[100]
    for (const size of [90, 70]) {
      expect(at[size]!.name).toBeCloseTo(Math.max(16, (full.name * size) / 100), 1)
      expect(at[size]!.detail).toBeCloseTo(Math.max(16, (full.detail * size) / 100), 1)
      expect(at[size]!.boxes, `boxes at ${size}%`).toEqual(full.boxes)
    }
    // Larger names, with their details at their size.
    expect(at[110]!.name).toBeCloseTo(full.name * 1.1, 1)
    expect(at[110]!.detail).toBe(full.detail)
    for (const seen of Object.values(at)) expect(seen.line).toBeGreaterThan(seen.name * 1.19)
  })
}

test('an account with no pick has names at 90% and the sidebar at 75%; Labs tunes them, and a reload keeps them', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const s = (await openApp(page)) as MockState
  const before = await week(page)
  expect(before.name).toBeCloseTo(27 * 1.125 * 0.9, 1)
  await page.goto('/#/settings/labs')
  const names = page.getByRole('spinbutton', { name: 'Activity names' })
  await expect(names).toHaveValue('90%')
  await expect(page.getByRole('spinbutton', { name: 'Sidebar text' })).toHaveValue('75%')
  // "100%" fits its field.
  for (let i = 0; i < 5; i++)
    await page.getByRole('button', { name: 'Larger sidebar text' }).click()
  const side = page.getByRole('spinbutton', { name: 'Sidebar text' })
  await expect(side).toHaveValue('100%')
  expect(await side.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  await page.getByRole('button', { name: 'Smaller activity names' }).click()
  await expect(names).toHaveValue('85%')
  await expect.poll(() => s.settings).toMatchObject({ nameSize: 85, sidebarSize: 100 })
  await expectNoAxeViolations(page)

  await page.goto('/#/')
  await page.reload()
  await page.waitForSelector('[data-testid="exercise-grid"]')
  await settle(page)
  expect((await week(page)).name).toBeCloseTo(27 * 1.125 * 0.85, 1)
  await openSidebar(page)
  const item = page.locator('[data-slot="sidebar-item"]').first()
  expect(await item.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeCloseTo(
    19 * 1.125,
    1,
  )
})

test.describe('a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })
  for (const [name, width, height] of [
    ['a phone', 390, 844],
    ['a phone on its side', 844, 390],
    ['a tablet on its side', 1180, 820],
  ] as const) {
    test(`${name} keeps its sizes whatever Labs says`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await openApp(page, { seed: sized(70) })
      const sizes = await page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement('i'))
        const px = (value: string) => {
          probe.style.fontSize = value
          return getComputedStyle(probe).fontSize
        }
        const read = [
          [px('var(--name-text)'), px('var(--fs-name)')],
          [px('var(--detail-text)'), px('var(--fs-chip)')],
          [px('var(--side-text)'), px('var(--set-label)')],
          [px('var(--side-caption)'), px('var(--set-caption)')],
        ]
        probe.remove()
        return read
      })
      for (const [now, had] of sizes) expect(now).toBe(had)
    })
  }
})

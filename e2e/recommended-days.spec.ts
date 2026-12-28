// Recommended days (K415 to K417, docs/specs/2026-12-28-recommended-days.md): an activity's empty box
// on a recommended day still to do has its border in the colour from Settings › Labs, at the box's
// own weight. axe doesn't measure an SVG's stroke, so this reads the painted colour and works out
// its WCAG ratio, in every colour and both themes. The days are picked on the activity's page, on a
// laptop and on a phone. Today is Wednesday 21 October.
import { expect, test, type Page } from '@playwright/test'
import {
  THEMES,
  canvasToken,
  expectNoAxeViolations,
  expectNoSidewaysScroll,
  openApp,
  settle,
  touchArea,
  type MockState,
} from './support'

const COLOURS = ['violet', 'orange', 'amber', 'ink', 'blue', 'dark-green', 'light-green'] as const
const MONDAY = '2026-10-19'

/** An opaque `rgb(r, g, b)` or `#rrggbb` colour's relative luminance (WCAG 2.2). */
function luminance(colour: string): number {
  const parts = colour.startsWith('#')
    ? [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16))
    : colour
        .match(/[\d.]+/g)!
        .slice(0, 3)
        .map(Number)
  const [r, g, b] = parts
    .map((c) => c / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light! + 0.05) / (dark! + 0.05)
}

/** Back extensions (three times a week, no marks yet) is best done on Monday, Wednesday, Saturday. */
function recommend(s: MockState): void {
  const { details, detailRevs } = s.exercise as unknown as {
    details: Record<string, unknown>
    detailRevs: Record<string, unknown>
  }
  details.be = { [MONDAY]: { recommendedDays: ['mon', 'wed', 'sat'] } }
  detailRevs.be = { [MONDAY]: 1 }
}

const box = (page: Page, day: string) =>
  page
    .getByTestId('exercise-grid')
    .first()
    .getByRole('button', { name: new RegExp(`^Back extensions, ${day}`) })

/** How a day's box is drawn: its border's painted colour and weight. */
const border = (page: Page, day: string) =>
  box(page, day)
    .locator('[data-slot="day-mark-outline"]')
    .evaluate((el) => {
      const s = getComputedStyle(el)
      return { stroke: s.stroke, width: s.strokeWidth }
    })

/** The days of the row whose box is in the colour. */
const coloured = (page: Page) =>
  page
    .getByTestId('exercise-grid')
    .first()
    .locator('button[aria-label^="Back extensions,"]:has([data-recommended])')
    .evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')))

test.describe('in the week (K415, K416)', () => {
  for (const theme of THEMES) {
    test(`each colour draws the border alone, at least 3:1 on the page, ${theme}`, async ({
      page,
    }) => {
      await openApp(page, { theme, seed: recommend })
      await expect(page.locator('html')).toHaveAttribute('data-recommended-colour', 'violet')
      // Monday has passed; today and Saturday are to do.
      expect(await coloured(page)).toEqual([
        'Back extensions, Wednesday 21 October, today, recommended',
        'Back extensions, Saturday 24 October, recommended',
      ])
      await page.mouse.move(0, 0)
      const canvas = await canvasToken(page)
      const plain = await border(page, 'Friday')
      const seen = new Set<string>()
      for (const colour of COLOURS) {
        await page.evaluate(
          (c) => document.documentElement.setAttribute('data-recommended-colour', c),
          colour,
        )
        await settle(page)
        const drawn = await border(page, 'Saturday')
        expect(drawn.width).toBe(plain.width)
        expect(drawn.stroke).not.toBe(plain.stroke)
        seen.add(drawn.stroke)
        const ratio = contrast(drawn.stroke, canvas)
        expect(ratio, `${colour}, ${theme}: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3)
        expect(await border(page, 'Monday')).toEqual(plain)
      }
      expect(seen.size).toBe(COLOURS.length)
      // Paper keeps the plain box.
      await page.emulateMedia({ media: 'print' })
      expect((await border(page, 'Saturday')).stroke).toBe((await border(page, 'Friday')).stroke)
    })
  }

  test('a marked day loses the colour, and so does Saturday once the week’s goal is met', async ({
    page,
  }) => {
    await openApp(page, { seed: recommend })
    const saturday = 'Back extensions, Saturday 24 October, recommended'
    await box(page, 'Wednesday').click()
    await expect.poll(() => coloured(page)).toEqual([saturday])
    await box(page, 'Monday').click()
    await expect.poll(() => coloured(page)).toEqual([saturday])
    await box(page, 'Tuesday').click()
    await expect.poll(() => coloured(page)).toEqual([])
  })
})

test('Labs saves a colour for Recommended days, and a reload keeps it (K416)', async ({ page }) => {
  const s = (await openApp(page, { seed: recommend })) as MockState
  await page.goto('/#/settings/labs')
  const group = page.getByRole('radiogroup', { name: 'Recommended days' })
  await expect(group.getByRole('radio', { name: 'Violet' })).toBeChecked()
  const saved = page.waitForResponse(
    (r) => r.url().endsWith('/api/settings') && r.request().method() === 'PUT',
  )
  await group.getByRole('radio', { name: 'Dark green' }).click()
  await saved
  expect(s.settings).toMatchObject({ recommendedColour: 'dark-green' })
  await page.reload()
  await settle(page)
  await expect(group.getByRole('radio', { name: 'Dark green' })).toBeChecked()
  await expectNoAxeViolations(page)
})

for (const [size, viewport] of [
  ['a laptop', { width: 1280, height: 800 }],
  ['a phone', { width: 375, height: 800 }],
] as const) {
  test.describe(`on the activity’s page, on ${size} (K417)`, () => {
    test.use({ viewport })

    test('the days sit in one row, are saved as pressed, and colour the week', async ({ page }) => {
      await openApp(page)
      await page.goto('/#/item/exercise/be')
      const days = page.getByRole('group', { name: 'Recommended' })
      await expect(days.getByRole('button')).toHaveCount(7)
      await settle(page)
      const tops = await days
        .getByRole('button')
        .evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)))
      expect(new Set(tops).size).toBe(1)
      // On a laptop beside the label, as Measure and Sides are; on a phone under it.
      const label = (await page.getByText('Recommended', { exact: true }).boundingBox())!
      const row = (await days.boundingBox())!
      if (viewport.width < 640) expect(row.y).toBeGreaterThanOrEqual(label.y + label.height)
      else expect(row.x).toBeGreaterThanOrEqual(label.x + label.width)
      if (viewport.width < 640) {
        expect(
          (await touchArea(days.getByRole('button', { name: 'Saturday' }))).touch,
        ).toBeGreaterThanOrEqual(44)
        await expectNoSidewaysScroll(page)
      }
      const saved = page.waitForResponse(
        (r) =>
          r.request().method() === 'PUT' &&
          r.url().includes('/details') &&
          String(r.request().postData()).includes('"recommendedDays":["sat"]'),
      )
      await days.getByRole('button', { name: 'Saturday' }).click()
      await expect(days.getByRole('button', { name: 'Saturday' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect((await saved).ok()).toBe(true)
      await expectNoAxeViolations(page)
      await page.goto('/#/')
      await expect
        .poll(() => coloured(page))
        .toEqual(['Back extensions, Saturday 24 October, recommended'])
    })
  })
}

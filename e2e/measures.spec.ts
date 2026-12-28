// What a food or a habit records each day (K424 to K427, docs/specs/2026-12-28-measures.md): yes or no, a
// traffic light, or a count against a target for the day. The box's colours and symbols are read as
// painted, in both themes; the measure is picked on the item's page, on a laptop and a phone; and
// New tracker offers Habits. Today is Wednesday 21 October.
import { expect, test, type Page } from '@playwright/test'
import {
  THEMES,
  TODAY,
  closeActivity,
  expectNoAxeViolations,
  expectNoSidewaysScroll,
  openApp,
  settle,
  type MockState,
} from './support'

const MONDAY = '2026-10-19'

/** A Food tracker with one food of each measure and nothing marked. */
function foods(s: MockState): void {
  s.diet.plans = {
    [MONDAY]: [
      { id: 'fish', name: 'Fish', target: 2 },
      { id: 'veg', name: 'Vegetables', target: 7, measure: 'light' },
      { id: 'water', name: 'Water', target: 7, measure: 'count', perDay: 5, unit: 'cups' },
    ],
  }
  s.diet.log = { [MONDAY]: {} } as typeof s.diet.log
}

const box = (page: Page, name: string) =>
  page
    .getByTestId('diet-grid')
    .first()
    .getByRole('button', { name: new RegExp(`^${name}, Wednesday 21 October, today`) })

/** The colour a design token paints in the theme on show. */
const token = (page: Page, name: string) =>
  page.evaluate((n) => {
    const el = document.body.appendChild(document.createElement('i'))
    el.style.color = `var(--${n})`
    const colour = getComputedStyle(el).color
    el.remove()
    return colour
  }, name)

const inkOf = (page: Page, name: string) =>
  box(page, name)
    .locator('[data-slot="day-mark-stroke"]')
    .evaluate((el) => getComputedStyle(el).color)

/**
 * One press on its own. The frozen clock would put three presses within 400ms of each other, which
 * empties the day (K201), so each moves it on a second.
 */
let seconds = 0
async function press(page: Page, name: string): Promise<void> {
  seconds += 1
  await page.clock.setFixedTime(TODAY.getTime() + seconds * 1000)
  await box(page, name).click()
}

for (const theme of THEMES) {
  test(`each measure’s box steps through its own marks, ${theme}`, async ({ page }) => {
    await openApp(page, { theme, seed: foods })
    const pens = {
      green: await token(page, 'pen'),
      yellow: await token(page, 'pen-partial'),
      red: await token(page, 'pen-missed'),
    }
    const symbol = (name: string) => box(page, name).locator('[data-slot="day-mark-symbol"]')

    // Yes or no: a tick, then a cross, then empty.
    for (const [word, pen] of [
      ['yes', 'green'],
      ['no', 'red'],
    ] as const) {
      await press(page, 'Fish')
      await expect(box(page, 'Fish')).toHaveAccessibleName(new RegExp(`, ${word}$`))
      await expect(symbol('Fish')).toBeVisible()
      expect(await inkOf(page, 'Fish')).toBe(pens[pen])
    }
    await press(page, 'Fish')
    await expect(box(page, 'Fish')).toHaveAttribute('aria-pressed', 'false')

    // A traffic light: the colour alone.
    for (const [word, pen] of [
      ['good', 'green'],
      ['in between', 'yellow'],
      ['bad', 'red'],
    ] as const) {
      await press(page, 'Vegetables')
      await expect(box(page, 'Vegetables')).toHaveAccessibleName(new RegExp(`, ${word}$`))
      await expect(symbol('Vegetables')).toHaveCount(0)
      expect(await inkOf(page, 'Vegetables')).toBe(pens[pen])
    }

    // A count: yellow below its target, green at it.
    for (let n = 1; n <= 5; n++) {
      await press(page, 'Water')
      await expect(box(page, 'Water')).toHaveAccessibleName(new RegExp(`, ${n} of 5 cups$`))
      await expect(box(page, 'Water').locator('[data-slot="day-mark-count"]')).toHaveText(`${n}`)
      expect(await inkOf(page, 'Water')).toBe(pens[n < 5 ? 'yellow' : 'green'])
    }
    await settle(page)
    await expectNoAxeViolations(page)
  })
}

for (const [where, viewport] of [
  ['a laptop', { width: 1280, height: 900 }],
  ['a phone', { width: 375, height: 812 }],
] as const) {
  test(`a food becomes a count of 5 cups a day on its page, ${where}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    let kept!: MockState
    await openApp(page, {
      seed: (s) => {
        foods(s)
        kept = s
      },
    })
    await page.goto('/#/item/diet/fish')
    const measure = page.getByRole('group', { name: 'Measure' })
    await expect(measure.getByRole('button')).toHaveText(['Yes or no', 'Traffic light', 'Count'])
    // The three fit on one line.
    const tops = await measure
      .getByRole('button')
      .evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)))
    expect(new Set(tops).size).toBe(1)

    await measure.getByRole('button', { name: 'Count' }).click()
    await page.locator('input[data-field="perDay"]').fill('5')
    await page.locator('input[data-field="unit"]').fill('cups')
    await page.locator('input[data-field="unit"]').press('Tab')
    await expect
      .poll(() => (kept.diet.plans as Record<string, object[]>)[MONDAY]?.[0])
      .toMatchObject({ id: 'fish', measure: 'count', perDay: 5, unit: 'cups' })
    await settle(page)
    await expectNoSidewaysScroll(page)
    await expectNoAxeViolations(page)
  })

  test(`New tracker offers Habits, ${where}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await openApp(page)
    await page.goto('/#/new-tracker')
    const kind = page.getByRole('group', { name: 'Kind' })
    await expect(kind.getByRole('button')).toHaveText([
      'Strength',
      'Cardio',
      'Food',
      'Mobility',
      'Habits',
    ])
    await kind.getByRole('button', { name: 'Habits' }).click()
    await expect(page.getByText('Log yes or no, a traffic light or a count.')).toBeVisible()
    await settle(page)
    await expectNoSidewaysScroll(page)
    await expectNoAxeViolations(page)
  })
}

test('a count’s page has its target and unit, and the week’s chip says them', async ({ page }) => {
  await openApp(page, { seed: foods })
  await page.goto('/#/item/diet/water')
  await expect(page.locator('input[data-field="perDay"]')).toHaveValue('5')
  await expect(page.locator('input[data-field="unit"]')).toHaveValue('cups')
  await closeActivity(page)
  await expect(
    page
      .getByTestId('diet-grid')
      .first()
      .getByTestId('item-detail')
      .filter({ hasText: '5 cups a day' }),
  ).toBeVisible()
})

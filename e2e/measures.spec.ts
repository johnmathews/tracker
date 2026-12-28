// What a food or a habit records each day (K424 to K428, docs/specs/2026-12-28-measures.md): yes or no, a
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

/** A food's or a habit's goal on its page: a sentence with boxes in it (K428). */
const goal = (page: Page) => page.getByRole('group', { name: 'Goal' })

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
    await goal(page).getByRole('textbox', { name: 'Target a day' }).fill('5')
    // The unit is a word: a number says so, and isn't saved.
    const unit = goal(page).getByRole('textbox', { name: 'Unit' })
    await expect(unit).toHaveAttribute('placeholder', 'e.g. cups')
    await unit.fill('3')
    await unit.press('Tab')
    await expect(page.getByText('Enter a word, such as cups.')).toBeVisible()
    await expect(unit).toHaveAccessibleDescription('Enter a word, such as cups.')
    await settle(page)
    await expectNoAxeViolations(page)
    expect((kept.diet.plans as Record<string, object[]>)[MONDAY]?.[0]).not.toHaveProperty('unit')
    await unit.fill('cups')
    await unit.press('Tab')
    await expect(page.getByText('Enter a word, such as cups.')).toHaveCount(0)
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

/** A large screen, a laptop, an iPad held upright, and the three phones the plan is drawn on (K348). */
for (const [width, height] of [
  [2240, 1400],
  [1280, 900],
  [820, 1180],
  [390, 844],
  [375, 667],
  [320, 693],
] as const) {
  test(`the goal reads as a sentence that breaks only between its halves, ${width} wide`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await openApp(page, { seed: foods })
    for (const [hash, parts, words] of [
      ['/#/item/diet/water', 2, 'Goal a day, on days a week'],
      ['/#/item/diet/veg', 1, 'Goal days a week'],
      ['/#/new/diet', 1, 'Goal days a week'],
    ] as const) {
      await page.goto(hash)
      await expect(goal(page)).toHaveText(words)
      await page.evaluate(() => document.fonts.ready)
      await settle(page)
      // Measure comes first, since it decides what the goal asks for.
      const measure = (await page.getByRole('group', { name: 'Measure' }).boundingBox())!
      const at = (await goal(page).boundingBox())!
      expect(at.y, hash).toBeGreaterThan(measure.y + measure.height)
      // The plan's labels are one size, whatever the page's.
      const sizes = await page
        .getByTestId('item-plan')
        .locator(
          '[data-slot="segmented-control-label"], [data-slot="plan-goal-label"], [data-slot="days-field"] > .label',
        )
        .evaluateAll((all) => all.map((el) => getComputedStyle(el).fontSize))
      expect(sizes.length, hash).toBeGreaterThanOrEqual(2)
      expect(new Set(sizes).size, `${hash} ${sizes.join()}`).toBe(1)
      // Each half is one line, and inside the tile.
      const tile = (await page.getByTestId('item-plan').boundingBox())!
      const halves = await goal(page).locator('[data-slot="plan-goal-part"]').all()
      expect(halves, hash).toHaveLength(parts)
      for (const half of halves) {
        const b = (await half.boundingBox())!
        expect(b.height, hash).toBeLessThan(width > 2000 ? 80 : 50)
        expect(b.x + b.width, hash).toBeLessThanOrEqual(tile.x + tile.width)
      }
      await expectNoSidewaysScroll(page)
    }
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

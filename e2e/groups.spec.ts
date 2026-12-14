// Groups of activities (K277 to K280): two activities grouped in Edit plan, folded and opened in
// the week, and the folded row's contrast and axe in both themes.
import { expect, test, type Page } from '@playwright/test'
import { THEMES, expectNoAxeViolations, openApp, settle } from './support'

/** The mock's account, as openApp keeps it: the week's plan as the app last wrote it. */
type Kept = { exercise: { plans: Record<string, { id: string; group?: string }[]> } }
const plan = (s: Kept) => s.exercise.plans['2026-10-19']!.map((it) => [it.id, it.group ?? null])

const strength = (page: Page) => page.locator('[data-planner-screen][data-tracker="exercise"]')

/** An opaque `rgb(r, g, b)` colour's relative luminance (WCAG 2.2). */
function luminance(colour: string): number {
  const [r, g, b] = colour
    .match(/[\d.]+/g)!
    .slice(0, 3)
    .map((c) => Number(c) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light! + 0.05) / (dark! + 0.05)
}

test.describe('on a laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('two activities grouped in Edit plan fold under one row, and a press opens it', async ({
    page,
  }) => {
    const s = (await openApp(page)) as unknown as Kept
    await page.keyboard.press('e')
    await settle(page)
    // Pull-ups' grip, let go over the middle of Push-ups' row: "Group with Push-ups".
    const grip = (await page.getByRole('button', { name: 'Move Pull-ups' }).boundingBox())!
    const onto = (await page.getByRole('button', { name: 'Move Push-ups' }).boundingBox())!
    await page.mouse.move(grip.x + 22, grip.y + 22)
    await page.mouse.down()
    await page.mouse.move(grip.x + 22, onto.y + 22, { steps: 10 })
    await expect(page.locator('[data-slot="row-onto-tag"]')).toHaveText('Group with Push-ups')
    await page.mouse.up()
    await expect
      .poll(() => plan(s))
      .toEqual([
        ['pl', 'Push-ups'],
        ['pu', 'Push-ups'],
        ['sq', null],
        ['be', null],
        ['kh', null],
      ])
    await page.keyboard.press('e')
    await settle(page)

    // Folded: the group's name, its activities' names and a box a day.
    const toggle = strength(page).getByTestId('group-toggle')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(toggle).toHaveAccessibleName('Push-ups: Pull-ups, Push-ups. A group of 2.')
    await expect(strength(page).getByTestId('group-names')).toHaveText('Pull-ups Push-ups')
    // On screen the names are joined by " · ", drawn by CSS so the text holds the words alone.
    const dot = await strength(page)
      .getByTestId('group-names')
      .locator('span')
      .nth(1)
      .evaluate((s) => getComputedStyle(s, '::before').content)
    expect(dot).toBe('"·\u00a0"')
    // Monday: both great, 1 each. Wednesday: Push-ups great and Pull-ups partial, so great.
    const days = strength(page).getByTestId('group-day')
    await expect(days.nth(0)).toHaveAttribute('data-count', '2')
    await expect(days.nth(2)).toHaveAttribute('data-mark', 'great')
    await expect(strength(page).getByTestId('item-name')).toHaveText([
      'Squats',
      'Back extensions',
      'Kettlebell halos',
    ])

    // A press on a box opens the group and marks nothing; the activities follow, in from it.
    await days.nth(4).click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(strength(page).getByTestId('item-name').first()).toHaveText('Pull-ups')
    await expect(strength(page).locator('tr[data-member]')).toHaveCount(2)
    const indent = await strength(page)
      .locator('tr[data-member] > th')
      .first()
      .evaluate((th) => parseFloat(getComputedStyle(th).paddingLeft))
    expect(indent).toBeGreaterThanOrEqual(28)
    // It stays open on this device after a reload, and the keyboard folds it again.
    await page.reload()
    await settle(page)
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await toggle.focus()
    await page.keyboard.press('Enter')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  for (const theme of THEMES) {
    test(`a folded group passes axe, and its numbers reach 4.5:1 on each pen, ${theme}`, async ({
      page,
    }) => {
      await openApp(page, {
        theme,
        groups: { pu: 'Upper body', pl: 'Upper body', sq: 'Upper body' },
      })
      await settle(page)
      await page.mouse.move(4, 4)
      await expectNoAxeViolations(page)
      // axe skips the boxes (they are aria-hidden), so measure the number on its pen here. Tuesday
      // is Squats' missed alone, so all three pens show: great Monday, missed Tuesday.
      const days = strength(page).getByTestId('group-day')
      for (const day of [0, 1, 2]) {
        const { text, pen } = await days.nth(day).evaluate((td) => ({
          text: getComputedStyle(td.querySelector('[data-slot="day-mark-count"]')!).color,
          pen: getComputedStyle(td.querySelector('[data-slot="day-mark-stroke"]')!).color,
        }))
        expect(contrast(text, pen), `day ${day}`).toBeGreaterThanOrEqual(4.5)
      }
      await expect(days.nth(1)).toHaveAttribute('data-mark', 'missed')
    })
  }
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('an open group’s activities are in 16px, with the rule on the name’s line', async ({
    page,
  }) => {
    await openApp(page, { groups: { pu: 'Upper body', pl: 'Upper body' } })
    await settle(page)
    await strength(page).getByTestId('group-toggle').tap()
    const member = strength(page).locator('tr[data-member] > th > div').first()
    expect(await member.evaluate((d) => getComputedStyle(d).paddingLeft)).toBe('16px')
    expect(await member.evaluate((d) => getComputedStyle(d, '::before').width)).toBe('3px')
  })
})

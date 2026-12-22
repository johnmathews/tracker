// A plan change that counts from a day (K286, K287, K288; mockup 261216-plan-changes-from-a-day),
// at phone width: the item page's line says which day an edit counts from and Change day picks
// another; after a change, one sentence says what holds from when, and the week's chip says the
// change, "2 × 12 → 15 from Wed", while each counted day's box names its own amount.
import { expect, test, type Page } from '@playwright/test'
import { callUpBar, openApp, settle } from './support'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

const PUSH_UPS = { id: 'pux', name: 'Push Ups', sets: 2, reps: 12, target: 3 }
const grid = (page: Page) => page.getByTestId('exercise-grid')
const box = (page: Page, day: string) =>
  grid(page).getByRole('button', { name: new RegExp(`^Push Ups, ${day}`) })
const line = (page: Page) => page.locator('#item-from-day')

/** Two presses on a day's box: 2 of 2 sets, each press waited for, so none fold together. */
async function twoSets(page: Page, day: string): Promise<void> {
  await box(page, day).click()
  await expect(box(page, day)).toHaveAccessibleName(new RegExp(`1 of 2 sets$`))
  await box(page, day).click()
  await expect(box(page, day)).toHaveAccessibleName(new RegExp(`2 of 2 sets$`))
}

/**
 * The week after, in Edit plan: a phone's strip ends this Sunday (→ on the week moves the strip),
 * so Edit plan is the way to a later week. Its bar has no arrows: → moves the week (K133, K370).
 */
async function nextWeek(page: Page): Promise<void> {
  await callUpBar(page)
  // Focus in a grid keeps the arrows for itself.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('h1[data-slot="week-band-title"]')).toContainText('26 Oct')
  await settle(page)
}

async function openPushUps(page: Page): Promise<void> {
  await grid(page).getByRole('link', { name: 'Push Ups', exact: true }).click()
  await expect(page).toHaveURL(/#\/item\/exercise\/pux$/)
  await settle(page)
}

test('Push Ups to 15 on Wednesday: Monday and Tuesday keep 12, and the chip says so', async ({
  page,
}) => {
  await openApp(page, { exercises: [PUSH_UPS] })
  await twoSets(page, 'Monday 19 October')
  await twoSets(page, 'Tuesday 20 October')

  await openPushUps(page)
  await expect(line(page)).toHaveText('Changes count from today, Wed 21 Oct. Change day')
  const sent = page.waitForRequest(
    (r) => r.method() === 'PUT' && r.url().includes('/api/plans/exercise/2026-10-19'),
  )
  await page.locator('input[data-field="reps"]').fill('15')
  await page.keyboard.press('Tab')
  // The plan goes out with the days before today keeping 12 (D3).
  expect((await sent).postDataJSON().days).toEqual({
    '0': { pux: { reps: 12 } },
    '1': { pux: { reps: 12 } },
  })
  await expect(line(page)).toHaveText(
    'From today, Wed 21 Oct: 15 reps. Mon and Tue keep 12. Change day',
  )

  // The modal's ×, the way back to the week (K319).
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  const chip = grid(page)
    .getByRole('rowheader')
    .filter({ hasText: 'Push Ups' })
    .getByTestId('item-detail')
  await expect(chip.locator('[aria-hidden="true"]')).toHaveText('2 × 12 → 15 from Wed')
  await expect(chip.locator('.sr-only')).toHaveText('2 × 12, then 2 × 15 from Wednesday')
  await expect(box(page, 'Monday 19 October')).toHaveAccessibleName(
    'Push Ups, Monday 19 October, 2 of 2 sets of 12 reps',
  )
  await expect(box(page, 'Tuesday 20 October')).toHaveAccessibleName(
    'Push Ups, Tuesday 20 October, 2 of 2 sets of 12 reps',
  )
  await box(page, 'Wednesday 21 October').click()
  await expect(box(page, 'Wednesday 21 October')).toHaveAccessibleName(
    'Push Ups, Wednesday 21 October, today, 1 of 2 sets of 15 reps',
  )

  // The next week is the same every day: the plain chip again (in Edit plan, see nextWeek).
  await nextWeek(page)
  await expect(chip).toHaveText('2 × 15')
})

test('Change day picks an earlier day, and another week offers all seven, Monday chosen', async ({
  page,
}) => {
  await openApp(page, { exercises: [PUSH_UPS] })
  await openPushUps(page)
  const change = page.locator('#item-from-day-change')
  await change.click()
  const days = page.getByRole('radiogroup', { name: 'Count changes from' })
  await expect(days.getByRole('radio')).toHaveText([
    'Today, Wed 21 Oct',
    'Tue 20 Oct',
    'Mon 19 Oct, the whole week',
  ])
  await expect(days.getByRole('radio', { name: 'Today, Wed 21 Oct' })).toBeFocused()
  // The arrows check a row without picking it; Enter picks it, which closes the panel.
  // Held a moment, as a key is: Reka checks the row the arrow focuses while the key is down.
  await page.keyboard.press('ArrowDown', { delay: 50 })
  await expect(days.getByRole('radio', { name: 'Tue 20 Oct' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await expect(line(page)).toContainText('Changes count from today, Wed 21 Oct.')
  await page.keyboard.press('Enter')
  await expect(days).toHaveCount(0)
  await expect(change).toBeFocused()
  await expect(line(page)).toHaveText('Changes count from Tue 20 Oct. Change day')

  await page.locator('input[data-field="reps"]').fill('15')
  await page.keyboard.press('Tab')
  await expect(line(page)).toHaveText('From Tue 20 Oct: 15 reps. Mon keeps 12. Change day')

  // Another week: every day, Monday first and chosen.
  // The modal's ×, the way back to the week (K319).
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await nextWeek(page)
  await openPushUps(page)
  await expect(line(page)).toHaveText('Changes count from Mon 26 Oct, the whole week. Change day')
  await change.click()
  await expect(days.getByRole('radio')).toHaveText([
    'Mon 26 Oct, the whole week',
    'Tue 27 Oct',
    'Wed 28 Oct',
    'Thu 29 Oct',
    'Fri 30 Oct',
    'Sat 31 Oct',
    'Sun 1 Nov',
  ])
  const monday = days.getByRole('radio', { name: 'Mon 26 Oct, the whole week' })
  await expect(monday).toHaveAttribute('aria-checked', 'true')
  await expect(monday).toBeFocused()
  await days.getByRole('radio', { name: 'Thu 29 Oct' }).click()
  await expect(line(page)).toHaveText('Changes count from Thu 29 Oct. Change day')
})

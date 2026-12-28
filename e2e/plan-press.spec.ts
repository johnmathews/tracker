// A press straight after typing in a plan's box lands (K430): leaving the box saves it, which changes
// the page's height, and the activity's modal is centred in the window, so the button pressed used to
// move from under the pointer. Today is Wednesday 21 October, so a changed goal adds two lines.
import { expect, test, type Page } from '@playwright/test'
import { openApp, settle } from './support'

/** Types in a box, then presses `name` by hand, holding the button down a moment. */
async function typeThenPress(
  page: Page,
  [item, box, value]: readonly [string, string, string],
  name: string,
): Promise<void> {
  await openApp(page)
  await page.goto(`/#/item/${item}`)
  await settle(page)
  const button = page.getByRole('dialog').getByRole('button', { name, exact: true })
  await page.locator(`[data-field=${box}]`).fill(value)
  const before = (await button.boundingBox())!
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2)
  await page.mouse.down()
  // Long enough for the page to draw what leaving the box changed.
  await page.waitForTimeout(80)
  expect((await button.boundingBox())!.y).toBe(before.y)
  await page.mouse.up()
}

const GOALS = [
  ['exercise/be', 'target', '2'],
  ['diet/veg', 'target', '2'],
  ['cardio/ru', 'target', '1'],
] as const

for (const goal of GOALS) {
  test(`a day and Save, pressed straight after a goal is typed, on ${goal[0]}`, async ({
    page,
  }) => {
    await typeThenPress(page, goal, 'Friday')
    const friday = page.getByRole('dialog').getByRole('button', { name: 'Friday', exact: true })
    await expect(friday).toHaveAttribute('aria-pressed', 'true')
    // The goal is saved with it.
    await expect(page.getByRole('dialog')).toContainText('From today, Wed 21 Oct: ')

    await typeThenPress(page, goal, 'Save')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.goto(`/#/item/${goal[0]}`)
    await expect(page.locator('[data-field=target]')).toHaveValue(goal[2])
  })
}

test('Change day, pressed straight after the reps or the sets are typed', async ({ page }) => {
  for (const box of [
    ['exercise/be', 'reps', '14'],
    ['exercise/be', 'sets', '4'],
  ] as const) {
    await typeThenPress(page, box, 'Change day')
    await expect(page.getByRole('radio').first()).toBeVisible()
  }
})

test('a goal over its limit says so and stays, and a press on the scrim still saves a good one', async ({
  page,
}) => {
  await typeThenPress(page, ['exercise/be', 'target', '9'], 'Friday')
  await expect(page.getByText('Enter 7 or fewer.')).toBeVisible()
  await page.locator('[data-field=target]').fill('2')
  await page.mouse.click(8, 400)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.goto('/#/item/exercise/be')
  await expect(page.locator('[data-field=target]')).toHaveValue('2')
})

// Steps and Run (K237–K242): the new item page's Notes is open from the start; Measure offers
// Steps and Run; a run greys out Sets, Reps and Sides; a run's box counts days of recovery,
// 0 to 3, always green, and the next press empties it.
import { expect, test } from '@playwright/test'
import { openApp, settle } from './support'

test.use({ viewport: { width: 1280, height: 900 } })

test('the new item page opens with Notes ready to type in, and a run greys out Sets, Reps and Sides (K237, K239)', async ({
  page,
}) => {
  await openApp(page)
  await page.keyboard.press('e')
  await page.keyboard.press('a')
  await expect(page.getByTestId('item-type')).toHaveText('New exercise')

  // Notes: editable from the start, "Add notes" in them while empty, no button (K254, K262).
  const notes = page.getByRole('textbox', { name: 'Notes' })
  await expect(notes).toBeVisible()
  await expect(notes).toHaveAttribute('data-placeholder', 'Add notes')
  await expect(page.getByRole('button', { name: 'Add notes' })).toHaveCount(0)

  // Run: Sets, Reps and Sides disabled and empty; Weight and Times a week stay.
  const measure = page.getByRole('group', { name: 'Measure' })
  await expect(measure.getByRole('button')).toHaveText(['Reps', 'Time', 'Steps', 'Run'])
  await measure.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(page.locator('input[data-field="sets"]')).toBeDisabled()
  await expect(page.locator('input[data-field="sets"]')).toHaveValue('')
  await expect(page.locator('input[data-field="reps"]')).toBeDisabled()
  // In the plan's table (K328), their headings grey with them; Times a week's stays.
  const table = page.locator('[data-slot="plan-table"]')
  await expect(table.getByRole('columnheader', { name: 'Sets' })).toHaveCSS('opacity', '0.4')
  await expect(table.getByRole('columnheader', { name: 'Reps' })).toHaveCSS('opacity', '0.4')
  await expect(table.getByRole('columnheader', { name: 'Times a week' })).toHaveCSS('opacity', '1')
  await expect(page.getByRole('button', { name: 'Each side', exact: true })).toBeDisabled()
  await expect(page.getByRole('group', { name: 'Weight' })).toBeVisible()

  // Back to Reps: the fields come back as a new exercise's.
  await measure.getByRole('button', { name: 'Reps', exact: true }).click()
  await expect(page.locator('input[data-field="sets"]')).toBeEnabled()
  await expect(page.locator('input[data-field="sets"]')).toHaveValue('1')

  // Add a run with a note: the name adds it, and the page becomes its page (K259).
  await measure.getByRole('button', { name: 'Run', exact: true }).click()
  await notes.fill('Easy pace.')
  await page.getByTestId('item-name-field').fill('Park run')
  await page.getByTestId('item-name-field').press('Enter')
  await expect(page).toHaveURL(/#\/item\/exercise\/[^/]+$/)
  await expect(page.getByTestId('item-week-line')).toHaveText(
    'Added to this week’s plan. An edit carries on into the weeks after it.',
  )
  // The modal's ×, the way back to the week (K319).
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  const grid = page.getByTestId('exercise-grid')
  await expect(grid.getByRole('link', { name: 'Park run' })).toBeVisible()
})

test('a run’s box counts days of recovery from 0 to 3, always green, then empties (K240)', async ({
  page,
}) => {
  const run = { id: 'pr', name: 'Park run', measure: 'run', reps: 0, target: 2 }
  const lunges = {
    id: 'wl',
    name: 'Walking lunges',
    measure: 'steps',
    sets: 3,
    reps: 20,
    target: 2,
  }
  await openApp(page, { exercises: [run, lunges] })
  const grid = page.getByTestId('exercise-grid')
  await expect(grid.getByTestId('item-detail').filter({ hasText: '3 × 20 steps' })).toBeVisible()

  const box = grid.getByRole('button', { name: 'Park run, Wednesday 21 October, today' })
  const fill = box.locator('[data-slot="day-mark-stroke"]')
  const count = box.locator('[data-slot="day-mark-count"]')

  async function press(): Promise<Record<string, unknown>> {
    const sent = page.waitForRequest(
      (r) => r.method() === 'PUT' && r.url().includes('/api/ticks/exercise/2026-10-19/pr/2'),
    )
    await box.click()
    return (await sent).postDataJSON() as Record<string, unknown>
  }

  // An easy run: 0, stored as a count of 1, green.
  expect(await press()).toEqual({ mark: 'great-solid', done: true, sets: 1 })
  await expect(box).toHaveAccessibleName(
    'Park run, Wednesday 21 October, today, Easy run, 0 days of recovery',
  )
  await expect(count).toHaveText('0')
  await expect(fill).toHaveClass(/(^|\s)text-pen(\s|$)/)

  expect(await press()).toEqual({ mark: 'great-solid', done: true, sets: 2 })
  await expect(count).toHaveText('1')
  await expect(box).toHaveAccessibleName('Park run, Wednesday 21 October, today, 1 day of recovery')

  // Read back from the server after a reload.
  await page.reload()
  await page.waitForSelector('[data-testid="exercise-grid"]')
  await settle(page)
  await expect(count).toHaveText('1')

  expect(await press()).toEqual({ mark: 'great-solid', done: true, sets: 3 })
  expect(await press()).toEqual({ mark: 'great-solid', done: true, sets: 4 })
  await expect(count).toHaveText('3')
  await expect(box).toHaveAccessibleName(
    'Park run, Wednesday 21 October, today, 3 days of recovery',
  )
  await expect(fill).toHaveClass(/(^|\s)text-pen(\s|$)/)

  // The press after 3 empties the box.
  expect(await press()).toEqual({ mark: null, done: false })
  await expect(box).toHaveAttribute('aria-pressed', 'false')
  await expect(count).toHaveCount(0)
})

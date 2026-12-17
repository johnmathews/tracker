// The Work chart on a plain tracker (K289, K291; mockup 261216-plan-changes-from-a-day, option 4C),
// at phone width: Push Ups' page ends its plan with its chart, each week labelled by its Monday's
// date, this week's planned and done as the server counts them (spec §7: 3 × 12 on Monday and
// Tuesday, 3 × 15 from Wednesday, three times a week, plans 127 reps); and Work, the up-trend icon
// at the week band's right end (W2, 1A), opens the tracker's Work page, its total in reps and the
// sentence naming what it leaves out, then a chart per activity.
import { expect, test } from '@playwright/test'
import {
  PLAIN_PUSH_UPS as PUSH_UPS,
  expectNoSidewaysScroll,
  openApp,
  servePlainWork as serveWork,
  settle,
} from './support'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

test('Push Ups’ page ends its plan with its Work chart, labelled by date (K289)', async ({
  page,
}) => {
  await openApp(page, { exercises: [PUSH_UPS] })
  const asked = await serveWork(page)
  await page
    .getByTestId('exercise-grid')
    .getByRole('link', { name: 'Push Ups', exact: true })
    .click()
  await expect(page).toHaveURL(/#\/item\/exercise\/pux$/)
  const work = page.getByTestId('item-plan').getByTestId('activity-work')
  await expect(work.getByRole('heading', { level: 3 })).toHaveText('Work')
  await expect(work.getByTestId('activity-work-line')).toHaveText(
    'This week: 105 reps of 127 reps planned.',
  )
  expect(asked).toEqual(['/api/trackers/exercise/work?weeks=8'])
  await expect(work.getByTestId('work-chart-legend').locator('li')).toHaveText(['Planned', 'Done'])
  const chart = work.getByTestId('work-chart')
  await expect(chart).toHaveAttribute('height', '158') // K330's compact chart
  await expect(chart).toHaveAttribute(
    'aria-label',
    'Push Ups: total reps planned and done, week by week',
  )
  await expect(chart.locator('text[data-current]')).toHaveText('19 Oct')
  // The dates thin out to stay apart; this week's always shows, and none reads "Wk".
  const labels = await chart.locator('text[data-label]').allTextContents()
  expect(labels.at(-1)).toBe('19 Oct')
  expect(labels.every((l) => /^\d{1,2} [A-Z][a-z]{2}$/.test(l))).toBe(true)
  await expect(work.locator('text[data-wk]')).toHaveCount(0)
  // A screen reader reads every week by its dates, this one as This week.
  await expect(work.getByTestId('work-chart-table').locator('tbody tr').last()).toContainText(
    'This week, 19–25 Oct127 reps105 reps so far',
  )
  await expectNoSidewaysScroll(page)
})

test('Work by the week opens the tracker’s Work page: the total, what it leaves out, then each activity (K289, W2)', async ({
  page,
}) => {
  await openApp(page, { exercises: [PUSH_UPS] })
  await serveWork(page)
  // The band's up-trend icon, named for the tracker on show; the title line has no Work.
  const link = page
    .locator('[data-slot="week-band"]')
    .getByRole('link', { name: 'Work for Strength' })
  await expect(link).toHaveText('')
  await expect(link).toHaveAttribute('data-testid', 'work-link-exercise')
  await expect(
    page.locator('[data-slot="section-header"] a:visible', { hasText: 'Work' }),
  ).toHaveCount(0)
  // Food has no amounts, so no Work.
  await expect(page.getByTestId('work-link-diet')).toHaveCount(0)
  await expect(page.getByTestId('line-work-diet')).toHaveCount(0)
  // A finger's tap where it is (Playwright's own tap scrolls first, through the band).
  const box = (await link.boundingBox())!
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page).toHaveURL(/#\/work\/exercise$/)
  const view = page.getByTestId('tracker-work-page')
  await expect(view.getByRole('heading', { level: 1 })).toHaveText('Strength')
  await expect(view.getByTestId('tracker-work-lede')).toHaveText('The last eight weeks.')
  await expect(view.getByRole('heading', { level: 2 })).toHaveText([
    'The whole tracker, in reps',
    'By activity',
  ])
  await expect(view.getByTestId('work-total-line')).toHaveText(
    'This week: 141 reps of 235 reps planned.',
  )
  await expect(view.getByTestId('work-left-out')).toHaveText(
    'Back extensions and Plank count time, and Park run counts days of recovery, so they are not in the total.',
  )
  await expect(view.getByTestId('work-total').getByTestId('work-chart')).toHaveAttribute(
    'height',
    '300',
  )
  await expect(view.getByTestId('work-activity').locator('h3')).toHaveText([
    'Push Ups, total reps',
    'Push-ups, total reps',
    'Back extensions, seconds held',
    'Plank, seconds held',
  ])
  await expect(view.getByTestId('work-activity-line').first()).toHaveText(
    'This week: 105 reps of 127 reps planned.',
  )
  // Folded, one chart to a row, and nothing scrolls sideways.
  const lefts = await view
    .getByTestId('work-activity')
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)))
  expect(new Set(lefts).size).toBe(1)
  await expectNoSidewaysScroll(page)
  // Back to the week, focus on the icon that opened it.
  await view.getByTestId('back-to-week').click()
  await settle(page)
  await expect(page.getByRole('link', { name: 'Work for Strength' })).toBeFocused()
})

test('offline, with nothing read yet, the activity’s page says it can’t load the chart', async ({
  page,
}) => {
  await openApp(page, { exercises: [PUSH_UPS] })
  await page.route('**/api/trackers/exercise/work**', (route) =>
    route.abort('internetdisconnected'),
  )
  await page
    .getByTestId('exercise-grid')
    .getByRole('link', { name: 'Push Ups', exact: true })
    .click()
  await expect(page.getByTestId('activity-work-error')).toHaveText(
    'Can’t reach the server, so the work chart couldn’t load. Try again when you’re online.',
  )
})

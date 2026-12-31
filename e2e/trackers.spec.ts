// The account's own trackers (K122, K123, K124): the sidebar's New tracker opens New tracker, a
// modal on a laptop (K322, K369); a new tracker shows last, with its name; its title renames it in
// Edit plan (W7); the sidebar's Delete tracker takes it off this week and every week after, and
// earlier weeks keep it with its marks. A removed tracker is off every view that has today on show,
// a rolling window's and a phone's strip's too (K510).
import { expect, test, type Page } from '@playwright/test'
import { closeActivity, MONDAY, openApp, pickInSidebar, settle, type MockState } from './support'

test.use({ viewport: { width: 1280, height: 900 } })

/** Edit plan, by its key (K91): the bar is sticky and in view, with Menu and Save. */
async function editPlan(page: Page): Promise<void> {
  await page.keyboard.press('e')
  await page.getByTestId('bar-done').waitFor()
  await settle(page)
}

/** The week the page is on, as its h1 says it for a screen reader. */
const week = (page: Page) => page.locator('h1[data-slot="week-band-title"]')

/** Adds a tracker by the sidebar's New tracker (K369), and gives its id: the last screen's. */
async function addTracker(page: Page, name: string, kind?: string): Promise<string> {
  await pickInSidebar(page, 'sidebar-new-tracker')
  // On a laptop New tracker is a modal over Edit plan (K322).
  await page.getByRole('dialog', { name: 'New tracker' }).waitFor()
  await expect(page.getByRole('textbox', { name: 'Name' })).toBeFocused()
  await page.getByRole('textbox', { name: 'Name' }).fill(name)
  if (kind)
    await page.getByRole('group', { name: 'Kind' }).getByRole('button', { name: kind }).click()
  await page.getByTestId('new-tracker-add').click()
  await page.getByTestId('new-tracker-page').waitFor({ state: 'detached' })
  const id = await page.locator('[data-planner-screen]').last().getAttribute('data-tracker')
  return id!
}

test('a new tracker shows last, with its name, and its title renames it (K124, W7)', async ({
  page,
}) => {
  await openApp(page)
  await editPlan(page)
  const before = await page.locator('[data-planner-screen]').count()
  const id = await addTracker(page, '  Upper body ')
  const screens = page.locator('[data-planner-screen]')
  await expect(screens).toHaveCount(before + 1)
  const heading = page.locator(`#tracker-${id}-heading`)
  await expect(heading).toHaveText('Upper body')
  await expect(screens.last()).toHaveAttribute('data-kind', 'strength')
  // Back in Edit plan, on the new tracker's screen, with focus on Menu (K322, K373), and the
  // sidebar's Delete tracker naming the new one (K316, K369).
  await expect(page.getByTestId('bar-sidebar-toggle')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId(`sidebar-delete-${id}`)).toHaveAccessibleName(
    'Delete tracker Upper body',
  )
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-slot="sidebar"]')).toHaveCount(0)
  // The tracker before it now has an arrow to it.
  await expect(page.getByTestId(`to-${id}`)).toHaveAccessibleName('Go to Upper body')

  // The name is its field in Edit plan's bar (K370): a click, then Enter saves the new name.
  // Pressed where it is, as a pointer does: Playwright's own click scrolls the sticky bar's field
  // into view first, which moves the page off the tracker.
  const field = page.getByTestId(`name-field-${id}`)
  const press = async () => {
    const box = (await field.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  }
  await press()
  await expect(field).toBeFocused()
  await field.fill('Push day')
  await field.press('Enter')
  await expect(heading).toHaveText('Push day')
  await expect(field).not.toBeFocused()
  // Escape puts the old name back, and Edit plan stays on.
  await press()
  await field.fill('Nope')
  await field.press('Escape')
  await expect(heading).toHaveText('Push day')
  await expect(page.locator('html.edit-screens')).toHaveCount(1)
  await expect(page.getByTestId('bar-done')).toBeVisible()
})

test('typing a tracker’s name leaves the page on that tracker', async ({ page }) => {
  await openApp(page)
  await editPlan(page)
  const id = await addTracker(page, 'Upper body')
  await expect(page.getByTestId('bar-sidebar-toggle')).toBeFocused()
  await settle(page)
  const top = await page.evaluate(() => scrollY)
  expect(top).toBeGreaterThan(0)
  const box = (await page.getByTestId(`name-field-${id}`).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.keyboard.press('End')
  await page.keyboard.type(' and arms')
  // Longer than the page waits before it settles on a tracker.
  await page.waitForTimeout(600)
  expect(await page.evaluate(() => scrollY)).toBe(top)
  await page.keyboard.press('Enter')
  await expect(page.locator(`#tracker-${id}-heading`)).toHaveText('Upper body and arms')
})

test('Cancel adds nothing, and the name is asked for', async ({ page }) => {
  await openApp(page)
  await editPlan(page)
  const before = await page.locator('[data-planner-screen]').count()
  await pickInSidebar(page, 'sidebar-new-tracker')
  await page.getByTestId('new-tracker-add').click()
  await expect(page.getByText('Enter a name.')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Name' })).toBeFocused()
  await page.getByTestId('new-tracker-cancel').click()
  // Focus back on Menu, whose sidebar opened it (K373).
  await expect(page.getByTestId('bar-sidebar-toggle')).toBeFocused()
  await expect(page.locator('[data-planner-screen]')).toHaveCount(before)
})

test('a mobility tracker takes an item by hold time; deleted, it leaves this week and keeps the last (K122)', async ({
  page,
}) => {
  await openApp(page)
  await editPlan(page)
  // Made in the week before, so that week still shows it once it is deleted from this one. Edit
  // plan's bar has no arrows: ← and → move the week (K133, K370).
  await page.keyboard.press('ArrowLeft')
  await expect(week(page)).toContainText('12–18 October')
  const id = await addTracker(page, 'Mobility', 'Mobility')
  await expect(page.locator('[data-planner-screen]').last()).toHaveAttribute(
    'data-kind',
    'mobility',
  )
  await expect(page.getByTestId(`${id}-a-day`)).toBeVisible()

  // Add mobility: an exercise's plan without Weight.
  await page.keyboard.press('a')
  await expect(page.getByTestId('item-type')).toHaveText('New exercise')
  await expect(page.getByRole('group', { name: 'Weight' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Time', exact: true }).click()
  await page.locator('input[data-field="reps"]').fill('45')
  await page.getByRole('button', { name: 'Each side', exact: true }).click()
  await page.getByTestId('item-name-field').fill('Hip hold')
  await page.getByTestId('item-name-field').press('Enter')
  // The way back to the week: Escape, the modal has no × on a laptop (K404).
  await closeActivity(page)
  const grid = page.getByTestId(`${id}-grid`)
  await expect(grid.getByRole('link', { name: 'Hip hold' })).toBeVisible()
  await expect(grid.getByTestId('item-detail')).toHaveText(['1 × 45 s each side'])

  // Marked on the Monday of that week, out of Edit plan.
  await page.keyboard.press('e')
  await expect(page.locator('html.edit-screens')).toHaveCount(0)
  const monday = grid.locator('[data-slot="day-mark-button"]').first()
  await monday.click()
  await expect(monday).toHaveAttribute('aria-pressed', 'true')

  // This week carries its plan forward; Delete tracker takes it off this week.
  await editPlan(page)
  // By its key (K133).
  await page.keyboard.press('ArrowRight')
  await expect(week(page)).toContainText('19–25 October')
  await expect(page.getByTestId(`${id}-grid`).getByRole('link', { name: 'Hip hold' })).toBeVisible()
  // The new week leaves the page on Food, not on Mobility, the tracker on show before it: a
  // smooth scroll takes it there after K234's rest (App's code for it is unchanged by W11). It
  // comes to rest first, then Mobility's arrow brings it back.
  await page.waitForFunction(
    () =>
      new Promise<boolean>((done) => {
        const at = scrollY
        setTimeout(() => done(scrollY === at), 500)
      }),
  )
  // The sidebar's Delete tracker is for the tracker on show, which the bar names (K369).
  if ((await page.locator(`[data-slot="bar"] [data-testid="name-field-${id}"]`).count()) === 0) {
    await page.locator(`[data-testid="to-${id}"]:not([inert] *)`).click()
    await settle(page)
  }
  const screens = await page.locator('[data-planner-screen]').count()
  await pickInSidebar(page, `sidebar-delete-${id}`)
  const dialog = page.getByRole('alertdialog', { name: 'Remove Mobility?' })
  await expect(dialog).toContainText('Earlier weeks keep it.')
  await dialog.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.locator('[data-planner-screen]')).toHaveCount(screens - 1)
  await expect(page.locator(`[data-tracker="${id}"]`)).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(week(page)).toContainText('26 Oct')
  await expect(page.locator(`[data-tracker="${id}"]`)).toHaveCount(0)

  // The week before keeps it, with its mark.
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(week(page)).toContainText('12–18 October')
  const kept = page.getByTestId(`${id}-grid`)
  await expect(kept.getByRole('link', { name: 'Hip hold' })).toBeVisible()
  await expect(kept.locator('[data-slot="day-mark-button"]').first()).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('a press on an exercise with 2 sets counts one, past the goal too; a long press takes one off, a triple press empties (K198, K201)', async ({
  page,
}) => {
  const dips = { id: 'dp', name: 'Dips', sets: 2, reps: 8, target: 3 }
  await openApp(page, { exercises: [dips] })
  const grid = page.getByTestId('exercise-grid')
  await expect(grid.getByTestId('item-detail').filter({ hasText: '2 × 8' })).toBeVisible()
  // Today, Wednesday: its name grows the count, so it is found by the start of it.
  const box = grid.getByRole('button', { name: 'Dips, Wednesday 21 October, today' })
  await expect(box).toHaveAttribute('aria-pressed', 'false')
  const fill = box.locator('[data-slot="day-mark-stroke"]')
  const count = box.locator('[data-slot="day-mark-count"]')

  /** Press the box (or hold it, or press it three times quickly), and give the tick it sends. */
  async function press(how: 'add' | 'back' | 'empty' = 'add'): Promise<Record<string, unknown>> {
    const sent = page.waitForRequest(
      (r) =>
        r.method() === 'PUT' &&
        r.url().includes('/api/ticks/exercise/2026-10-19/dp/2') &&
        // A triple press's first two presses may go first, or fold into its last.
        (how !== 'empty' || (r.postDataJSON() as { mark: unknown }).mark === null),
    )
    if (how === 'add') await box.click()
    else if (how === 'empty') await box.click({ clickCount: 3, delay: 20 })
    else {
      await box.hover()
      await page.mouse.down()
      await expect(count).toHaveText('2')
      await page.mouse.up()
    }
    return (await sent).postDataJSON() as Record<string, unknown>
  }

  expect(await press()).toEqual({ mark: 'partial-solid', done: true, sets: 1 })
  await expect(box).toHaveAccessibleName('Dips, Wednesday 21 October, today, 1 of 2 sets')
  await expect(box).toHaveAttribute('aria-pressed', 'true')
  await expect(fill).toHaveAttribute('data-drawing', 'solid')
  await expect(fill).toHaveClass(/text-pen-partial/)
  await expect(count).toHaveText('1')

  expect(await press()).toEqual({ mark: 'great-solid', done: true, sets: 2 })
  await expect(box).toHaveAccessibleName('Dips, Wednesday 21 October, today, 2 of 2 sets')
  await expect(fill).toHaveClass(/(^|\s)text-pen(\s|$)/)
  await expect(count).toHaveText('2')
  // The count is the chips' size (K342), centred on the fill.
  const size = (l: typeof count) => l.evaluate((el) => getComputedStyle(el).fontSize)
  expect(await size(count)).toBe(await size(grid.getByTestId('item-detail').first()))
  const svg = (await box.locator('[data-slot="day-mark-box"]').boundingBox())!
  const text = (await count.boundingBox())!
  expect(Math.abs(text.x + text.width / 2 - (svg.x + svg.width / 2))).toBeLessThan(1)
  expect(Math.abs(text.y + text.height / 2 - (svg.y + svg.height / 2))).toBeLessThan(1)

  // Read back from the server after a reload, the count is still there.
  await page.reload()
  await page.waitForSelector('[data-testid="exercise-grid"]')
  await settle(page)
  await expect(box).toHaveAccessibleName('Dips, Wednesday 21 October, today, 2 of 2 sets')

  // Past the goal: still green, and counting.
  expect(await press()).toEqual({ mark: 'great-solid', done: true, sets: 3 })
  await expect(box).toHaveAccessibleName('Dips, Wednesday 21 October, today, 3 of 2 sets')
  await expect(count).toHaveText('3')
  await expect(fill).toHaveClass(/(^|\s)text-pen(\s|$)/)

  // A long press takes one off, and opens no Edit plan.
  expect(await press('back')).toEqual({ mark: 'great-solid', done: true, sets: 2 })
  await expect(page.getByTestId('edit-plan-button').filter({ hasText: 'Save' })).toHaveCount(0)

  // A triple press empties it.
  expect(await press('empty')).toEqual({ mark: null, done: false })
  await expect(box).toHaveAccessibleName('Dips, Wednesday 21 October, today')
  await expect(box).toHaveAttribute('aria-pressed', 'false')
  await expect(count).toHaveCount(0)
})

test('a day’s name marks a rest day by pointer and by keyboard, a hold opens no Edit plan, and a reload keeps it (K218, K223)', async ({
  page,
}) => {
  await openApp(page)
  const grid = page.getByTestId('exercise-grid')
  const heads = grid.getByTestId('day-head')
  // Wednesday is today, and its marks meet the pick: its name is pen, underlined.
  const wed = grid.getByRole('button', {
    name: 'Wed 21 October, today, daily goal met, rest day',
  })
  await expect(wed).toHaveAttribute('aria-pressed', 'false')
  await expect(heads.nth(2)).toHaveAttribute('data-met', 'true')

  /** Waits for the rest day PUT for a day of this week, and gives its body. */
  const restSent = (day: number) =>
    page
      .waitForRequest(
        (r) => r.method() === 'PUT' && r.url().endsWith(`/api/rest/exercise/2026-10-19/${day}`),
      )
      .then((r) => r.postDataJSON() as unknown)

  // Pressed: "rest" under the name, rest beats met, and the band down the column.
  let sent = restSent(2)
  await wed.click()
  expect(await sent).toEqual({ rest: true })
  const rested = grid.getByRole('button', { name: 'Wed 21 October, today, rest day' })
  await expect(rested).toHaveAttribute('aria-pressed', 'true')
  await expect(rested.locator('[data-slot="rest-word"]')).toHaveText('rest')
  await expect(rested.locator('[data-slot="rest-word"]')).toBeVisible()
  await expect(heads.nth(2)).not.toHaveAttribute('data-met', 'true')
  const band = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.backgroundColor = 'var(--rest-band)'
    document.body.append(probe)
    const colour = getComputedStyle(probe).backgroundColor
    probe.remove()
    return colour
  })
  expect(band).not.toBe('rgba(0, 0, 0, 0)')
  await expect(heads.nth(2)).toHaveCSS('background-color', band)
  await expect(heads.nth(1)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  const cell = grid.locator('tbody tr').first().locator('td').nth(2)
  await expect(cell).toHaveAttribute('data-rest', '')
  await expect(cell).toHaveCSS('background-image', /linear-gradient/)
  // The foot reaches below the last row's rule by three quarters of the space above the name
  // (K230).
  const foot = await grid.evaluate((g) => {
    const th = g.querySelectorAll<HTMLElement>('[data-testid="day-head"]')[2]!
    const btn = th.querySelector('button')!
    const above =
      btn.getBoundingClientRect().top +
      parseFloat(getComputedStyle(btn).paddingTop) -
      th.getBoundingClientRect().top
    const last = [...g.querySelectorAll('tbody tr')].at(-1)!.querySelectorAll('td')[2]!
    const after = getComputedStyle(last, '::after')
    return {
      above,
      height: parseFloat(after.height),
      // 0 when it starts just under the rule, the cell's border-bottom.
      below: parseFloat(after.top) - last.getBoundingClientRect().height,
      colour: after.backgroundColor,
    }
  })
  expect(foot.height).toBeCloseTo((foot.above * 3) / 4, 0)
  expect(foot.below).toBeCloseTo(0, 0)
  expect(foot.colour).toBe(band)

  // Pressed again: cleared.
  sent = restSent(2)
  await rested.click()
  expect(await sent).toEqual({ rest: false })
  await expect(wed).toHaveAttribute('aria-pressed', 'false')
  await expect(heads.nth(2)).not.toHaveAttribute('data-rest')

  // By keyboard: from the first item's Monday box, Up reaches Monday's name, Space marks it.
  const monday = grid.getByRole('button', { name: 'Mon 19 October, rest day' })
  await grid.getByRole('button', { name: /^Push-ups, Monday 19 October/ }).focus()
  await page.keyboard.press('ArrowUp')
  await expect(monday).toBeFocused()
  await expect(grid.locator('[tabindex="0"]')).toHaveCount(1)
  sent = restSent(0)
  await page.keyboard.press('Space')
  expect(await sent).toEqual({ rest: true })
  await expect(monday).toHaveAttribute('aria-pressed', 'true')
  // Enter toggles too: off, and on again.
  await page.keyboard.press('Enter')
  await expect(monday).toHaveAttribute('aria-pressed', 'false')
  sent = restSent(0)
  await page.keyboard.press('Enter')
  expect(await sent).toEqual({ rest: true })
  // Down goes back to the box.
  await page.keyboard.press('ArrowDown')
  await expect(grid.getByRole('button', { name: /^Push-ups, Monday 19 October/ })).toBeFocused()

  // A hold on a name is the name's own: no Edit plan.
  const fri = grid.getByRole('button', { name: 'Fri 23 October, rest day' })
  await fri.hover()
  await page.mouse.down()
  await page.waitForTimeout(800)
  await page.mouse.up()
  await expect(page.getByTestId('edit-plan-button').filter({ hasText: 'Save' })).toHaveCount(0)

  // Read back from the server after a reload, Monday is still a rest day.
  await page.reload()
  await page.waitForSelector('[data-testid="exercise-grid"]')
  await settle(page)
  await expect(monday).toHaveAttribute('aria-pressed', 'true')
  await expect(monday.locator('[data-slot="rest-word"]')).toBeVisible()
})

/** Cardio, removed from this week on: last week had it, as any tracker removed this week. */
const removed = (s: MockState) => {
  s.trackers.find((t) => t.id === 'cardio')!.endWeek = MONDAY
}
const cardio = (page: Page) => page.locator('[data-planner-screen][data-tracker="cardio"]')

for (const view of ['last7', 'last14'] as const)
  test(`a removed tracker is off ${view}, whose days reach back to the weeks it had (K510)`, async ({
    page,
  }) => {
    await openApp(page, {
      seed: (s) => {
        removed(s)
        s.settings = { accent: '#30d158', dailyPick: 3, foodPick: 2, weekView: view }
      },
    })
    await expect(cardio(page)).toHaveCount(0)
    // Back until today is off the window: the days it had show it.
    await page.keyboard.press('ArrowLeft')
    await expect(cardio(page)).toHaveCount(1)
    await page.keyboard.press('ArrowRight')
    await expect(cardio(page)).toHaveCount(0)
  })

test.describe('on a phone, whose strip holds weeks back (K510)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  /** The strip's arrow, pressed as a keyboard presses it: only the keyboard brings the bar down. */
  async function arrow(page: Page, name: string): Promise<void> {
    await page.keyboard.press('Shift')
    const control = page.getByRole('button', { name })
    await control.focus()
    await control.press('Enter')
    await settle(page)
  }

  test('Remove takes the tracker, its screen and its dot off at once, and last week keeps it', async ({
    page,
  }) => {
    await openApp(page)
    const dots = page.locator('[data-slot="position-dot"]')
    const screens = page.locator('[data-planner-screen]')
    const [dotsBefore, before] = [await dots.count(), await screens.count()]
    await cardio(page).evaluate((el) => el.scrollIntoView())
    await settle(page)
    await expect(page.getByTestId('band-name')).toHaveText('Cardio')
    await pickInSidebar(page, 'sidebar-delete-cardio')
    const ask = page.getByRole('alertdialog', { name: 'Remove Cardio?' })
    await ask.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(cardio(page)).toHaveCount(0)
    await expect(screens).toHaveCount(before - 1)
    await expect(dots).toHaveCount(dotsBefore - 1)
    // The page rests on the tracker that takes its place, not between two.
    await settle(page)
    const next = await page.getByTestId('band-name').textContent()
    expect(next).not.toBe('Cardio')

    // Last week has it, with the days it had, and the page stays on the tracker being read.
    await arrow(page, 'Previous week')
    await expect(cardio(page)).toHaveCount(1)
    await expect(cardio(page).locator('[data-slot="day-mark-button"]').first()).toBeAttached()
    await expect(page.getByTestId('band-name')).toHaveText(next!)
    // Read there, it gives way to a neighbour as this week comes back.
    await cardio(page).evaluate((el) => el.scrollIntoView())
    await settle(page)
    await expect(page.getByTestId('band-name')).toHaveText('Cardio')
    await arrow(page, 'Next week')
    await expect(cardio(page)).toHaveCount(0)
    await expect(page.getByTestId('band-name')).toHaveText(next!)
  })

  /** Scrolls the days on show by `by` days, as a finger does, and lets the strip rest. */
  async function days(page: Page, id: string, by: number): Promise<void> {
    await page
      .locator(`[data-planner-screen][data-tracker="${id}"] table[role="grid"]`)
      .evaluate((el, by) => el.scrollBy({ left: (el.clientWidth / 7) * by }), by)
    await page.waitForTimeout(400)
    await settle(page)
  }

  test('read a day back in Last 7 days, a removed tracker gives way to its neighbour, not to Today', async ({
    page,
  }) => {
    await openApp(page, {
      seed: (s) => {
        removed(s)
        s.settings = { accent: '#30d158', dailyPick: 3, foodPick: 2, weekView: 'last7' }
      },
    })
    await expect(cardio(page)).toHaveCount(0)
    await days(page, 'exercise', -1)
    await cardio(page).evaluate((el) => el.scrollIntoView())
    await settle(page)
    await expect(page.getByTestId('band-name')).toHaveText('Cardio')
    await days(page, 'cardio', 1)
    await expect(cardio(page)).toHaveCount(0)
    await expect(page.getByTestId('band-name')).toHaveText('Food')
  })

  for (const edge of ['top', 'foot'] as const)
    test(`a long tracker read at its ${edge} stays there as a removed one over it goes`, async ({
      page,
    }) => {
      await openApp(page, {
        seed: (s) => {
          removed(s)
          // Last week alone had it. It stands over the long one, which has a tracker under it too.
          const at = (id: string) => s.trackers.find((t) => t.id === id)!
          at('cardio').startWeek = '2026-10-12'
          at('cardio').position = 0
          at('diet').position = 1
          at('exercise').position = 2
          s.trackers.sort((a, b) => a.position - b.position)
          const foods = Array.from({ length: 16 }, (_, i) => ({
            id: `f${i}`,
            name: `Food ${i + 1}`,
            target: 2,
          }))
          s.diet.plans = { '2026-09-28': foods }
        },
      })
      // iOS Safari doesn't keep the page in place by itself, as Chrome does.
      await page.addStyleTag({ content: '* { overflow-anchor: none !important }' })
      await arrow(page, 'Previous week')
      await expect(cardio(page)).toHaveCount(1)
      const off = () =>
        page.locator('[data-planner-screen][data-tracker="diet"]').evaluate((el, edge) => {
          const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect()
          const box = el.getBoundingClientRect()
          return Math.round(edge === 'top' ? box.top - band.bottom : box.bottom - innerHeight)
        }, edge)
      const by = await off()
      await page.evaluate((by) => window.scrollTo(0, window.scrollY + by), by)
      await settle(page)
      expect(Math.abs(await off())).toBeLessThanOrEqual(2)
      await arrow(page, 'Previous week')
      await expect(cardio(page)).toHaveCount(0)
      expect(Math.abs(await off())).toBeLessThanOrEqual(2)
      await expect(page.getByTestId('band-name')).toHaveText('Food')
    })
})

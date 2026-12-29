// An item's own page (ItemPage card, K64; rows like Settings, K65), in the compact PageDialog over
// the week (K319, K330): pressing a name opens it, by the pointer or by Enter on its cell (F9); its notes save as
// you type, belong to the week on show, and an edit on an earlier week stays there (option B,
// 261129-week-notes); closing returns to the week with focus on the name; nothing scrolls sideways
// on a phone.
import { expect, test, type Page } from '@playwright/test'
import { closeActivity, expectNoSidewaysScroll, openApp, settle } from './support'

const grid = (page: Page) => page.getByTestId('exercise-grid')
/** Closes the PageDialog the page is in: the way back to the week (K319), by × folded, by Escape on a laptop (K404). */
const closeSheet = closeActivity
const nameOf = (page: Page, name: string) => grid(page).getByRole('link', { name, exact: true })

/**
 * The week before or after, by its key (K133): out of whatever holds focus first, as a grid keeps
 * the arrows for itself.
 */
async function moveWeek(page: Page, key: 'ArrowLeft' | 'ArrowRight'): Promise<void> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press(key)
  await settle(page)
}

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('a press on a name opens its page in the modal, and × returns with focus on the name', async ({
    page,
  }) => {
    await openApp(page)
    await nameOf(page, 'Push-ups').click()
    await expect(page).toHaveURL(/#\/item\/exercise\/pu$/)
    const h1 = page.getByRole('heading', { level: 1, name: 'Push-ups' })
    await expect(h1).toBeFocused()
    // The kind is the dialog's title, in its head (K319).
    await expect(page.getByRole('dialog', { name: 'Exercise' })).toBeVisible()
    await settle(page)
    // No chips beside the name: the plan is right under it (K261).
    await expect(page.getByTestId('item-chip')).toHaveCount(0)
    // The modal's head holds the name under the kind, Group beside it (K330).
    const head = page.locator('[data-slot="page-dialog-head"]')
    await expect(head.getByRole('heading', { level: 1, name: 'Push-ups' })).toBeVisible()
    await expect(head.getByRole('combobox', { name: 'Group' })).toBeVisible()
    // Layout A's order (K65): This week's plan, Notes, Details, Recent weeks, each heading over
    // its content, in two columns (K327): the plan with Work at the left, the rest at the right.
    // Remove is in the foot, at the modal's bottom right (K332).
    const heads = page.getByRole('heading', { level: 2 })
    await expect(heads).toHaveText(['This week’s plan', 'Notes', 'Details', 'Recent weeks'])
    const boxes = await Promise.all((await heads.all()).map(async (h) => (await h.boundingBox())!))
    const [plan, notes, details, recent] = boxes as [
      (typeof boxes)[0],
      (typeof boxes)[0],
      (typeof boxes)[0],
      (typeof boxes)[0],
    ]
    for (const right of [notes, details, recent]) expect(right.x).toBeGreaterThan(plan.x + 300)
    expect(Math.abs(notes.y - plan.y)).toBeLessThan(2)
    expect(details.y).toBeGreaterThan(notes.y)
    expect(recent.y).toBeGreaterThan(details.y)
    const remove = (await page.getByTestId('item-remove-button').boundingBox())!
    const modal = (await page.getByRole('dialog').boundingBox())!
    const save = (await page.getByTestId('item-save-button').boundingBox())!
    expect(save.x).toBeGreaterThan(remove.x + remove.width)
    expect(modal.x + modal.width - (save.x + save.width)).toBeLessThan(20)
    expect(remove.y).toBeGreaterThan(recent.y)
    await expect(page.getByTestId('item-plan-line')).toHaveCount(0)
    // The numbers' boxes under the plan's heading (K406).
    const sets = (await page
      .getByTestId('item-plan')
      .locator('[data-slot="plan-box-label"]', { hasText: 'Sets' })
      .boundingBox())!
    const planHead = boxes[0]!
    expect(Math.abs(sets.x - planHead.x)).toBeLessThan(2)
    expect(sets.y).toBeGreaterThan(planHead.y + planHead.height)
    // All of it inside the modal.
    const sheet = (await page.getByRole('dialog').boundingBox())!
    expect(planHead.x).toBeGreaterThan(sheet.x)
    expect(recent.x + recent.width).toBeLessThan(sheet.x + sheet.width)

    await closeSheet(page)
    await expect(page).not.toHaveURL(/#\/item/)
    await expect(nameOf(page, 'Push-ups')).toBeFocused()
  })

  test('Enter on a name’s cell opens its page in one press', async ({ page }) => {
    await openApp(page)
    // Today's first mark is the grid's tab stop; Home goes to the row's name.
    await grid(page)
      .getByRole('button', { name: /^Push-ups, Wednesday 21 October/ })
      .focus()
    await page.keyboard.press('Home')
    await expect(nameOf(page, 'Push-ups')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1, name: 'Push-ups' })).toBeFocused()
    // The browser's Back closes it, as × does.
    await page.goBack()
    await expect(nameOf(page, 'Push-ups')).toBeFocused()
  })

  test('a note typed on the page shows in this week’s row', async ({ page }) => {
    await openApp(page)
    await nameOf(page, 'Squats').click()
    // The notes are the box itself (K254): a click, and the cursor is in them.
    const field = page.getByRole('textbox', { name: 'Notes' })
    await field.click()
    await expect(field).toBeFocused()
    // Markdown typed turns into its format as it goes.
    await field.pressSequentially('Knees **out**, chest up.')
    await expect(field.locator('strong')).toHaveText('out')
    await closeSheet(page)
    const note = grid(page)
      .getByRole('row', { name: /Squats/ })
      .getByTestId('item-note')
    await expect(note).toHaveText('Knees out, chest up.')
  })

  test('selected words get the FormatBar, and Bold shows in this week’s row (K255)', async ({
    page,
  }) => {
    await openApp(page)
    await nameOf(page, 'Squats').click()
    const field = page.getByRole('textbox', { name: 'Notes' })
    await field.click()
    await field.pressSequentially('Knees out, chest up.')
    const bar = page.getByRole('toolbar', { name: 'Format' })
    await expect(bar).toHaveCount(0)
    await field.getByText('Knees out, chest up.').dblclick({ position: { x: 4, y: 8 } })
    await expect(bar).toBeVisible()
    // Over the selection, inside the window.
    const box = (await bar.boundingBox())!
    const notes = (await field.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(notes.y + 12)
    await bar.getByRole('button', { name: 'Bold' }).click()
    await expect(bar.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true')
    await expect(field.locator('strong')).toHaveText('Knees')
    await expect(field).toBeFocused()
    await closeSheet(page)
    const note = grid(page)
      .getByRole('row', { name: /Squats/ })
      .getByTestId('item-note')
    await expect(note.locator('strong')).toHaveText('Knees')
  })

  test('an address that can’t be a link says so, the bar clear of the words (K480)', async ({
    page,
  }) => {
    await openApp(page)
    await nameOf(page, 'Squats').click()
    const field = page.getByRole('textbox', { name: 'Notes' })
    await field.click()
    await field.pressSequentially('Knees out, chest up.')
    await field.getByText('Knees out, chest up.').dblclick({ position: { x: 4, y: 8 } })
    const bar = page.getByRole('toolbar', { name: 'Format' })
    await bar.getByRole('button', { name: 'Link' }).click()
    const before = (await bar.boundingBox())!
    const address = bar.getByRole('textbox', { name: 'Link' })
    await address.fill('squat video')
    await bar.getByRole('button', { name: 'Add' }).click()
    await expect(bar.getByRole('alert')).toHaveText('That isn’t a web address. Paste another.')
    await expect(address).toBeFocused()
    // It grows upwards by the message's line, no wider, and never over the words it is for.
    await expect
      .poll(async () => {
        const box = (await bar.boundingBox())!
        return Math.round(box.y + box.height - before.y - before.height)
      })
      .toBe(0)
    const after = (await bar.boundingBox())!
    expect(after.height).toBeGreaterThan(before.height + 12)
    expect(after.width).toBeCloseTo(before.width, 0)
    await address.fill('youtube.com/squat')
    await expect(bar.getByRole('alert')).toHaveCount(0)
    await address.press('Enter')
    await expect(field.getByRole('link', { name: 'Knees' })).toHaveAttribute(
      'href',
      'https://youtube.com/squat',
    )
  })

  test('the name is its field: a click, a new name, Enter, and the week shows it (K257)', async ({
    page,
  }) => {
    await openApp(page)
    await nameOf(page, 'Squats').click()
    const name = page.getByRole('textbox', { name: 'Name', exact: true })
    await expect(page.getByRole('heading', { level: 1, name: 'Squats' })).toBeVisible()
    // The cursor goes where the click lands: here, after the last letter.
    const box = (await name.boundingBox())!
    await name.click({ position: { x: box.width - 2, y: box.height / 2 } })
    await expect(name).toBeFocused()
    await page.keyboard.type(' (goblet)')
    await page.keyboard.press('Enter')
    await expect(name).not.toBeFocused()
    await expect(page.getByRole('heading', { level: 1, name: 'Squats (goblet)' })).toBeVisible()
    // Escape puts the name back as it was.
    await name.click()
    await page.keyboard.type('xx')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { level: 1, name: 'Squats (goblet)' })).toBeVisible()
    await closeSheet(page)
    await expect(nameOf(page, 'Squats (goblet)')).toBeVisible()
  })

  test('a note edited on last week stays there: this week keeps its own', async ({ page }) => {
    await openApp(page)
    // ← and → move the week (K133).
    await moveWeek(page, 'ArrowLeft')
    await nameOf(page, 'Push-ups').click()
    await expect(page.getByTestId('item-week-line')).toHaveText(
      /^Notes and details for the week of .+\. Changes apply to that week only\.$/,
    )
    await page.getByRole('textbox', { name: 'Notes' }).fill('Last week, on the knees.')
    await closeSheet(page)
    const note = () =>
      grid(page)
        .getByRole('row', { name: /Push-ups/ })
        .getByTestId('item-note')
    await expect(note()).toHaveText('Last week, on the knees.')
    await moveWeek(page, 'ArrowRight')
    await expect(note()).toHaveText('Slow on the way down. Form video')
  })

  test('a plan change on the page shows in this week’s row', async ({ page }) => {
    await openApp(page)
    await nameOf(page, 'Squats').click()
    await page.getByLabel('Sets').fill('5')
    await closeSheet(page)
    // The change counts from today, Wednesday, so the chip says it (K287); the weight is as it was.
    const chips = grid(page)
      .getByRole('row', { name: /Squats/ })
      .getByTestId('item-detail')
    await expect(chips.first().locator('[aria-hidden="true"]')).toHaveText('3 → 5 × 15 from Wed')
    await expect(chips.first().locator('.sr-only')).toHaveText('3 × 15, then 5 × 15 from Wednesday')
    await expect(chips.nth(1)).toHaveText('16 kg')
  })

  test('recent weeks match the log', async ({ page }) => {
    await openApp(page)
    await nameOf(page, 'Pull-ups').click()
    const weeks = page.getByRole('list', { name: 'Recent weeks' }).getByRole('listitem')
    // The plan starts this week, so only this week shows: two marks of a goal of three.
    await expect(weeks).toHaveCount(1)
    await expect(weeks.first()).toHaveAttribute('aria-current', 'date')
    await expect(weeks.first().getByTestId('recent-week-count')).toHaveText('2 of 3')
  })

  test('prints its head, notes and details only', async ({ page }) => {
    await openApp(page)
    await nameOf(page, 'Push-ups').click()
    await page.emulateMedia({ media: 'print' })
    // The notes as they read, no fill and no hint (K254).
    await expect(page.getByTestId('item-notes-field')).toBeVisible()
    await expect(page.getByTestId('item-notes-field')).toHaveCSS(
      'background-color',
      'rgba(0, 0, 0, 0)',
    )
    // The modal prints alone, and the week behind it is off the paper (K319).
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Close' })).toBeHidden()
    await expect(page.locator('main')).toBeHidden()
    await expect(page.getByTestId('item-plan')).toBeHidden()
    await expect(page.getByTestId('item-weeks')).toBeHidden()
    await expect(page.getByTestId('item-details')).toBeVisible()
  })
})

test.describe('arranging the sections (K66)', () => {
  test.use({ viewport: { width: 1280, height: 800 } })
  const heads = (page: Page) => page.getByRole('heading', { level: 2 })

  test('by keyboard: hide Details and move Recent weeks to the top, for every exercise', async ({
    page,
  }) => {
    const server = await openApp(page)
    await nameOf(page, 'Push-ups').click()
    const arrange = page.getByRole('button', { name: 'Options' })
    await arrange.focus()
    await page.keyboard.press('Enter')
    const done = page.getByRole('button', { name: 'Done' })
    await expect(done).toBeFocused()
    await expect(heads(page)).toHaveText(['This week’s plan', 'Notes', 'Details', 'Recent weeks'])

    // Show by Space: the switch keeps focus and turns off.
    const details = page.getByRole('switch', { name: 'Show Details' })
    await details.focus()
    await page.keyboard.press('Space')
    await expect(details).toHaveAttribute('aria-checked', 'false')
    await expect(details).toBeFocused()

    // The tiles keep their columns (K327, K334): Recent weeks' grip carries it up the right
    // column twice, then across to the left at the same place, its top, and Space saves it.
    const weeksGrip = page.getByRole('button', { name: 'Move Recent weeks' })
    await weeksGrip.focus()
    await page.keyboard.press('Space')
    await page.keyboard.press('ArrowUp')
    await expect(heads(page)).toHaveText(['This week’s plan', 'Notes', 'Recent weeks', 'Details'])
    await expect(weeksGrip).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(heads(page)).toHaveText(['This week’s plan', 'Recent weeks', 'Notes', 'Details'])
    await page.keyboard.press('ArrowLeft')
    await expect(weeksGrip).toBeFocused()
    await expect(heads(page)).toHaveText(['Recent weeks', 'This week’s plan', 'Notes', 'Details'])
    await page.keyboard.press('Space')
    await expect(weeksGrip).toHaveAttribute('aria-pressed', 'false')

    // Escape leaves arranging, with focus back on the button.
    await page.keyboard.press('Escape')
    await expect(arrange).toBeFocused()
    await expect(heads(page)).toHaveText(['Recent weeks', 'This week’s plan', 'Notes'])
    await expect(page.getByTestId('item-details')).toHaveCount(0)

    // It is sent as the account's settings, the left column with it. (The mock keeps what it is
    // sent, so this and the reload below do not run the API's normaliser: api/tests/test_api.py
    // covers `left` through the real one, and fixtures/item-sections/normalise.json both sides.)
    await expect
      .poll(() => server.settings?.itemSections)
      .toEqual({
        // Group, not drawn in the name-line layout, keeps its place before Notes (K408).
        strength: {
          order: ['history', 'plan', 'group', 'notes', 'details'],
          hidden: ['details'],
          left: ['plan', 'history'],
        },
      })

    // Every exercise's page takes it; a food's page doesn't.
    await closeSheet(page)
    await nameOf(page, 'Squats').click()
    await expect(heads(page)).toHaveText(['Recent weeks', 'This week’s plan', 'Notes'])
    await page.goto('/#/item/diet/veg')
    await expect(page.getByRole('heading', { level: 1, name: 'Vegetables' })).toBeVisible()
    await expect(heads(page)).toHaveText(['This week’s plan', 'Notes', 'Details', 'Recent weeks'])

    // It survives a reload, read back from the server.
    await page.goto('/#/item/exercise/sq')
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Squats' })).toBeVisible()
    await settle(page)
    await expect(heads(page)).toHaveText(['Recent weeks', 'This week’s plan', 'Notes'])
    // The columns held too: Recent weeks is still in the plan's column, with Notes at the right.
    const [weeks, plan, notes] = await Promise.all(
      ['item-weeks', 'item-plan', 'item-notes'].map(async (id) =>
        page.getByTestId(id).boundingBox(),
      ),
    )
    expect(Math.abs(weeks!.x - plan!.x)).toBeLessThan(2)
    expect(notes!.x).toBeGreaterThan(plan!.x + plan!.width)
  })
})

test.describe('phone, 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('folds to one column in the same order, and nothing scrolls sideways', async ({ page }) => {
    await openApp(page)
    await nameOf(page, 'Kettlebell halos').click()
    await expect(page.getByRole('heading', { level: 1, name: 'Kettlebell halos' })).toBeFocused()
    await settle(page)
    const heads = await page.getByRole('heading', { level: 2 }).allTextContents()
    expect(heads).toEqual(['This week’s plan', 'Notes', 'Details', 'Recent weeks'])
    // Remove and Save in the foot, at the screen's bottom right while the sections scroll (K332).
    const order = await page
      .locator('[data-slot="item-column"] > [data-testid]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
    expect(order.at(-1)).toBe('item-weeks')
    const del = (await page.getByTestId('item-remove-button').boundingBox())!
    expect(844 - (del.y + del.height)).toBeLessThan(20)
    const save = (await page.getByTestId('item-save-button').boundingBox())!
    expect(390 - (save.x + save.width)).toBeLessThan(20)
    // Each heading over its content: the plan's rows (K348) start under its heading, not beside it.
    const plan = (await page
      .getByRole('heading', { level: 2, name: 'This week’s plan' })
      .boundingBox())!
    const sets = (await page.getByTestId('item-plan').getByTestId('plan-row-sets').boundingBox())!
    expect(sets.y).toBeGreaterThan(plan.y + plan.height)
    expect(Math.abs(sets.x - plan.x)).toBeLessThan(2)
    await expectNoSidewaysScroll(page)
    await page.getByRole('textbox', { name: 'Notes' }).click()
    await expectNoSidewaysScroll(page)
  })

  test('arranging puts each tile’s grip and Show on its heading’s line (K334)', async ({
    page,
  }) => {
    await openApp(page)
    await nameOf(page, 'Kettlebell halos').click()
    await page.getByRole('button', { name: 'Options' }).click()
    await settle(page)
    const head = (await page
      .getByRole('heading', { level: 2, name: 'Recent weeks' })
      .boundingBox())!
    const grip = (await page.getByRole('button', { name: 'Move Recent weeks' }).boundingBox())!
    const sw = (await page.getByRole('switch', { name: 'Show Recent weeks' }).boundingBox())!
    // On the heading's line: the grip before it, 40 by 44, and Show after it, inside the screen.
    expect(Math.abs(sw.y + sw.height / 2 - (head.y + head.height / 2))).toBeLessThan(8)
    expect(Math.abs(grip.y + grip.height / 2 - (head.y + head.height / 2))).toBeLessThan(8)
    expect(grip.x + grip.width).toBeLessThanOrEqual(head.x + 1)
    expect(Math.round(grip.width)).toBe(40)
    expect(Math.round(grip.height)).toBe(44)
    expect(sw.x).toBeGreaterThan(head.x)
    expect(sw.x + sw.width).toBeLessThanOrEqual(390)
    await expectNoSidewaysScroll(page)
  })
})

test.describe('phone, touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('the FormatBar sits full width along the bottom while the notes are edited (K256)', async ({
    page,
  }) => {
    await openApp(page)
    await nameOf(page, 'Squats').tap()
    const field = page.getByRole('textbox', { name: 'Notes' })
    const bar = page.getByRole('toolbar', { name: 'Format' })
    await expect(bar).toHaveCount(0)
    await field.tap()
    await expect(bar).toBeVisible()
    await expect(bar).toHaveAttribute('data-docked', 'true')
    const box = (await bar.boundingBox())!
    expect(box.x).toBe(0)
    expect(box.width).toBe(390)
    expect(Math.round(box.y + box.height)).toBe(844)
    // A tap on a format keeps the notes in focus, so the keyboard stays up.
    await field.pressSequentially('Brace')
    await page.keyboard.press('ControlOrMeta+A')
    await bar.getByRole('button', { name: 'Bold' }).tap()
    await expect(field.locator('strong')).toHaveText('Brace')
    await expect(field).toBeFocused()
    await expectNoSidewaysScroll(page)
    // An address that can't be a link (K480): one line more, over the bar's own foot.
    await bar.getByRole('button', { name: 'Link' }).tap()
    // The field takes all the bar's width but Add's.
    const address = (await bar.getByRole('textbox', { name: 'Link' }).boundingBox())!
    const add = (await bar.getByRole('button', { name: 'Add' }).boundingBox())!
    expect(add.x - address.x - address.width).toBeLessThan(6)
    await bar.getByRole('textbox', { name: 'Link' }).fill('squat video')
    await bar.getByRole('button', { name: 'Add' }).tap()
    await expect(bar.getByRole('alert')).toHaveText('That isn’t a web address. Paste another.')
    const grown = (await bar.boundingBox())!
    expect(grown.width).toBe(390)
    expect(grown.height).toBeGreaterThan(box.height + 12)
    expect(Math.round(grown.y + grown.height)).toBe(844)
    await expectNoSidewaysScroll(page)
  })
})

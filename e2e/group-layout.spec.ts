// Settings › Labs › Activity group (K407, K408): where the activity modal shows an activity's
// group. Name line (every account's until it picks): no "Group" label, the group in brackets after
// the name in the name's serif, a press making it the field in place. Section: a Group section
// headed like Notes, first in the right column, with Remove from group on its heading line and the
// group's other activities under its field.
import { expect, test, type Page } from '@playwright/test'
import { TODAY, expectNoAxeViolations, openApp, settle, type MockState } from './support'

/** The mock's account, as openApp keeps it: the week's plan as the app last wrote it. */
type Kept = {
  exercise: { plans: Record<string, { id: string; name: string; group?: string }[]> }
}
const groupOf = (s: Kept, id: string): string | null =>
  s.exercise.plans['2026-10-19']!.find((it) => it.id === id)?.group ?? null
/** A new activity's group, found by its name: its id is the app's to make. */
const groupOfNamed = (s: Kept, name: string): string | null | undefined => {
  const it = s.exercise.plans['2026-10-19']!.find((x) => x.name === name)
  return it && (it.group ?? null)
}

const dialog = (page: Page) => page.locator('[data-slot="page-dialog"]')
const head = (page: Page) => dialog(page).locator('[data-slot="page-dialog-head"]')
const words = (page: Page) => head(page).getByTestId('item-group-words')
const field = (page: Page) => dialog(page).getByRole('combobox', { name: 'Group' })
const option = (page: Page, name: string) =>
  dialog(page).getByRole('option', { name: new RegExp(`^${name}`) })
const groupSection = (page: Page) => dialog(page).getByTestId('item-group')
const mates = (page: Page) => dialog(page).getByTestId('item-group-mates')

/** The account's settings with the Section layout picked, for `openApp`'s `seed`. */
function sectionLayout(s: MockState): void {
  s.settings = {
    ...(s.settings ?? { accent: '#30d158', dailyPick: 3, foodPick: 2 }),
    groupLayout: 'section',
  } as MockState['settings']
}

/**
 * Moves the frozen clock on a second. Frozen, it makes Vue skip a handler on an element made at
 * the same instant as the event (docs/development.md §3.3): the modal's field, and the menu's
 * options, each made after the last move. The app's running clock never does this.
 */
let seconds = 0
async function tick(page: Page): Promise<void> {
  seconds += 1
  await page.clock.setFixedTime(TODAY.getTime() + seconds * 1000)
}

/** Presses one of the menu's options, the clock moved on past the menu's making. */
async function pick(page: Page, name: string): Promise<void> {
  await tick(page)
  await option(page, name).click()
}

/** Presses the group after the name, the clock moved on past the field's making. */
async function press(page: Page): Promise<void> {
  await tick(page)
  await field(page).click()
}

/** The activity's modal, from its address: a grouped activity's row is folded in the week. */
async function openActivity(page: Page, id: string): Promise<void> {
  await tick(page)
  await page.goto(`/#/item/exercise/${id}`)
  await expect(page.getByTestId('item-page')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await settle(page)
}

test.describe('on a laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('Labs switches the group layout, each one working, and the choice survives a reload', async ({
    page,
  }) => {
    const s = (await openApp(page, { groups: { pl: 'Upper body' } })) as MockState
    await page.goto('/#/settings/labs')
    const control = page.getByTestId('group-layout-control')
    const segment = (name: string) => control.getByRole('button', { name })
    await expect(control.getByText('Activity group', { exact: true })).toBeVisible()
    await expect(segment('Name line')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('group-layout-hint')).toHaveText(
      'Where an activity’s group shows: in brackets after its name, or as a section of its own.',
    )

    // Name line, as every account starts: the group after the name, no Group section.
    await openActivity(page, 'pl')
    await expect(words(page)).toHaveText('(Upper body)')
    await expect(groupSection(page)).toHaveCount(0)
    await page.keyboard.press('Escape')

    await page.goto('/#/settings/labs')
    const saved = page.waitForResponse(
      (r) =>
        r.url().endsWith('/api/settings') &&
        r.request().method() === 'PUT' &&
        r.request().postDataJSON().groupLayout === 'section',
    )
    await segment('Section').click()
    await expect(segment('Section')).toHaveAttribute('aria-pressed', 'true')
    expect((await saved).ok()).toBe(true)
    await page.reload()
    await settle(page)
    await expect(segment('Section')).toHaveAttribute('aria-pressed', 'true')
    expect((s.settings as { groupLayout?: string }).groupLayout).toBe('section')

    // Section: a Group section, and only the name in the head.
    await openActivity(page, 'pl')
    await expect(groupSection(page).getByRole('heading', { level: 2 })).toHaveText('Group')
    await expect(words(page)).toHaveCount(0)
    await expect(groupSection(page).getByRole('combobox', { name: 'Group' })).toHaveValue(
      'Upper body',
    )
  })

  test('Name line: sets, changes, makes and clears the group from after the name (K407)', async ({
    page,
  }) => {
    const s = (await openApp(page, {
      groups: { pl: 'Upper body', sq: 'Upper body' },
    })) as unknown as Kept
    await openActivity(page, 'pu')
    await expect(head(page).getByText('Group', { exact: true })).toHaveCount(0)
    await expect(words(page)).toHaveText('Add to a group')
    // Its name for a screen reader is still Group.
    await expect(field(page)).toHaveCount(1)

    // A press on the words is a press in the field lying over them: it puts the activity in a
    // group the tracker has.
    await press(page)
    await expect(field(page)).toBeFocused()
    // Editing: no brackets, the typed words in the field itself, in the sans at the text size.
    await expect(words(page)).toHaveCount(0)
    expect(await field(page).evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
    await page.keyboard.type('Upp')
    await pick(page, 'Upper body')
    await expect.poll(() => groupOf(s, 'pu')).toBe('Upper body')
    await expect(words(page)).toHaveText('(Upper body)')

    // In brackets in the name's serif, at its size, not bold, in ink-secondary.
    const look = await page.evaluate(() => {
      const h1 = getComputedStyle(document.querySelector('[data-slot="page-dialog-head"] h1')!)
      const w = getComputedStyle(document.querySelector('[data-testid="item-group-words"]')!)
      return {
        family: w.fontFamily === h1.fontFamily,
        size: w.fontSize === h1.fontSize,
        weight: w.fontWeight,
      }
    })
    expect(look).toEqual({ family: true, size: true, weight: '400' })
    const name = (await head(page).getByRole('heading', { level: 1 }).boundingBox())!
    const group = (await words(page).boundingBox())!
    expect(group.x).toBeGreaterThan(name.x + name.width)
    expect(Math.abs(group.y + group.height - (name.y + name.height))).toBeLessThan(8)

    // A new group from the words typed, then Enter.
    await press(page)
    await expect(field(page)).toHaveValue('Upper body')
    await field(page).fill('Core')
    await expect(option(page, 'New group “Core”')).toBeVisible()
    await page.keyboard.press('Enter')
    await expect.poll(() => groupOf(s, 'pu')).toBe('Core')
    await expect(words(page)).toHaveText('(Core)')

    // Escape puts the stored group back, and the modal stays open.
    await press(page)
    await field(page).fill('Legs')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(words(page)).toHaveText('(Core)')
    await expect(dialog(page)).toBeVisible()
    expect(groupOf(s, 'pu')).toBe('Core')

    // Emptied and left, it takes the activity out of its group.
    await press(page)
    await field(page).fill('')
    await page.keyboard.press('Tab')
    await expect.poll(() => groupOf(s, 'pu')).toBeNull()
    await expect(words(page)).toHaveText('Add to a group')
    await expectNoAxeViolations(page)
  })

  test('Section: changes, makes and removes the group from its own section (K408)', async ({
    page,
  }) => {
    const s = (await openApp(page, {
      groups: { pl: 'Upper body', sq: 'Upper body' },
      seed: sectionLayout,
    })) as unknown as Kept
    await openActivity(page, 'pu')
    const section = groupSection(page)
    // First in the right column, headed like Notes.
    const plan = (await dialog(page).getByTestId('item-plan').boundingBox())!
    const box = (await section.boundingBox())!
    const notes = (await dialog(page).getByTestId('item-notes').boundingBox())!
    expect(box.x).toBeGreaterThan(plan.x + plan.width)
    expect(box.y).toBeLessThan(notes.y)
    const sizes = await page.evaluate(() =>
      ['item-group', 'item-notes'].map(
        (id) => getComputedStyle(document.querySelector(`[data-testid="${id}"] h2`)!).fontSize,
      ),
    )
    expect(sizes[0]).toBe(sizes[1])
    await expect(mates(page)).toHaveText('Activities in a group fold together in the week.')
    await expect(section.getByRole('button', { name: 'Remove from group' })).toHaveCount(0)

    // Into a group the tracker has: the line names its others, in plan order.
    const input = section.getByRole('combobox', { name: 'Group' })
    await input.click()
    await page.keyboard.type('Upp')
    await pick(page, 'Upper body')
    await expect.poll(() => groupOf(s, 'pu')).toBe('Upper body')
    await expect(mates(page)).toHaveText('With Pull-ups and Squats.')
    await expectNoAxeViolations(page)

    // Remove from group, on the heading line.
    const remove = section.getByRole('button', { name: 'Remove from group' })
    const heading = (await section.getByRole('heading', { level: 2 }).boundingBox())!
    const button = (await remove.boundingBox())!
    expect(Math.abs(button.y + button.height / 2 - (heading.y + heading.height / 2))).toBeLessThan(
      4,
    )
    await remove.click()
    await expect.poll(() => groupOf(s, 'pu')).toBeNull()
    await expect(mates(page)).toHaveText('Activities in a group fold together in the week.')
    await expect(remove).toHaveCount(0)

    // A new group, alone in it: no line.
    await input.click()
    await input.fill('Legs')
    await page.keyboard.press('Enter')
    await expect.poll(() => groupOf(s, 'pu')).toBe('Legs')
    await expect(mates(page)).toHaveCount(0)
    await expect(input).toHaveValue('Legs')
  })
})

for (const layout of ['name', 'section'] as const) {
  test(`${layout === 'name' ? 'Name line' : 'Section'}: a new activity's group waits for its name, then takes one (K407, K408)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    const s = (await openApp(page, {
      groups: { pl: 'Upper body' },
      ...(layout === 'section' && { seed: sectionLayout }),
    })) as unknown as Kept
    await tick(page)
    await page.goto('/#/new/exercise')
    await expect(page.getByTestId('new-item-page')).toBeVisible()
    await settle(page)
    await expect(field(page)).toBeDisabled()
    // No Remove from group while the new activity is in none.
    await expect(dialog(page).getByTestId('item-group-remove')).toHaveCount(0)
    await page.keyboard.type('Ring rows')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#\/item\/exercise\//)
    await expect(field(page)).toBeEnabled()
    await press(page)
    await page.keyboard.type('Upp')
    await pick(page, 'Upper body')
    await expect.poll(() => groupOfNamed(s, 'Ring rows')).toBe('Upper body')
    if (layout === 'name') await expect(words(page)).toHaveText('(Upper body)')
    else await expect(mates(page)).toHaveText('With Pull-ups.')
  })
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('Name line: the group follows the name, wrapping under it when long (K407)', async ({
    page,
  }) => {
    await openApp(page, { groups: { kh: 'Mobility and shoulder warm-up' } })
    await openActivity(page, 'kh')
    const body = dialog(page).locator('[data-slot="page-dialog-body"]')
    const group = body.getByTestId('item-group-words')
    await expect(group).toHaveText('(Mobility and shoulder warm-up)')
    const name = (await body.getByRole('heading', { level: 1 }).boundingBox())!
    const box = (await group.boundingBox())!
    // Too long for the name's line: under it, at the name's left.
    expect(box.y).toBeGreaterThanOrEqual(name.y + name.height - 2)
    expect(Math.abs(box.x - name.x)).toBeLessThan(16)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
  })
})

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
    // Pull-ups' grip, slid right where it stands, under Push-ups: "Group with Push-ups" (K378).
    const grip = (await page.getByRole('button', { name: 'Move Pull-ups' }).boundingBox())!
    await page.mouse.move(grip.x + 22, grip.y + 22)
    await page.mouse.down()
    await page.mouse.move(grip.x + 22 + 40, grip.y + 22, { steps: 10 })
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
    // The new group's name is open, ready to type (K282): Escape keeps it as it is.
    await page.keyboard.press('Escape')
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

test.describe('renaming a group in Edit plan (K282), on a laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } })
  const GROUPED = { pu: 'Bear Crawls', pl: 'Bear Crawls' }
  const field = (page: Page) => strength(page).getByRole('textbox', { name: /^Group name, / })
  const groupsOf = (s: Kept) => plan(s).map(([, g]) => g)

  test('a click on the name and typing renames every activity of the group', async ({ page }) => {
    const s = (await openApp(page, { groups: GROUPED })) as unknown as Kept
    await page.keyboard.press('e')
    await settle(page)
    await expect(field(page)).toHaveAccessibleName('Group name, Bear Crawls')
    await field(page).click()
    // The click edits the name: the group stays folded, and no ring shows.
    await expect(strength(page).getByTestId('group-toggle')).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(await field(page).evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none')
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('Crawls')
    await page.keyboard.press('Enter')
    await expect.poll(() => groupsOf(s)).toEqual(['Crawls', 'Crawls', null, null, null])
    await expect(field(page)).toHaveText('Crawls')
    // Enter puts focus on the heading's button.
    await expect(strength(page).getByTestId('group-toggle')).toBeFocused()
    // Outside Edit plan the heading is the button again, and opens the group on a press.
    await page.keyboard.press('e')
    await settle(page)
    await expect(field(page)).toHaveCount(0)
    await expect(strength(page).getByTestId('group-name')).toHaveText('Crawls')
  })

  test('the keyboard reaches the name, and Escape puts it back', async ({ page }) => {
    const s = (await openApp(page, { groups: GROUPED })) as unknown as Kept
    await page.keyboard.press('e')
    await settle(page)
    // Shift+Tab from the heading's grip reaches its name.
    await page.getByRole('button', { name: 'Move Bear Crawls' }).focus()
    await page.keyboard.press('Shift+Tab')
    await expect(field(page)).toBeFocused()
    expect(await field(page).evaluate((el) => el.matches(':focus-visible'))).toBe(true)
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('Nope')
    await page.keyboard.press('Escape')
    await expect(field(page)).toHaveText('Bear Crawls')
    await expect(strength(page).getByTestId('group-toggle')).toBeFocused()
    // Escape stayed the name's: Edit plan is still open.
    await expect(page.locator('html.edit-screens')).toHaveCount(1)
    // Shift+Tab from the heading's button is the name again. The arrows move the cursor in it,
    // not the grid's focus; Enter saves.
    await page.keyboard.press('Shift+Tab')
    await expect(field(page)).toBeFocused()
    await page.keyboard.press('End')
    await page.keyboard.press('ArrowLeft')
    await expect(field(page)).toBeFocused()
    await page.keyboard.press('End')
    await page.keyboard.type(' 2')
    await page.keyboard.press('Enter')
    await expect
      .poll(() => groupsOf(s))
      .toEqual(['Bear Crawls 2', 'Bear Crawls 2', null, null, null])
  })

  test('Tab out of a new name renames the group, and focus stays on what Tab reached', async ({
    page,
  }) => {
    const s = (await openApp(page, { groups: GROUPED })) as unknown as Kept
    await page.keyboard.press('e')
    await settle(page)
    await page.getByRole('button', { name: 'Move Bear Crawls' }).focus()
    await page.keyboard.press('Shift+Tab')
    await expect(field(page)).toBeFocused()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('Crawls')
    // Tab reaches the heading's grip. The rename draws the heading's row again under its new
    // name, and focus goes with it to the new row's grip, not to the page.
    await page.keyboard.press('Tab')
    await expect.poll(() => groupsOf(s)).toEqual(['Crawls', 'Crawls', null, null, null])
    await expect(page.getByRole('button', { name: 'Move Crawls' })).toBeFocused()
    // And Shift+Tab goes back from there to the name.
    await page.keyboard.press('Shift+Tab')
    await expect(field(page)).toBeFocused()
    await expect(field(page)).toHaveText('Crawls')
  })

  test('a drop that makes a group opens its name, selected, and typing names it', async ({
    page,
  }) => {
    const s = (await openApp(page)) as unknown as Kept
    await page.keyboard.press('e')
    await settle(page)
    const grip = (await page.getByRole('button', { name: 'Move Pull-ups' }).boundingBox())!
    await page.mouse.move(grip.x + 22, grip.y + 22)
    await page.mouse.down()
    await page.mouse.move(grip.x + 22 + 40, grip.y + 22, { steps: 10 })
    await page.mouse.up()
    await expect(field(page)).toBeFocused()
    expect(await page.evaluate(() => window.getSelection()!.toString())).toBe('Push-ups')
    await page.keyboard.type('Pushes and pulls')
    await page.keyboard.press('Enter')
    await expect
      .poll(() => groupsOf(s))
      .toEqual(['Pushes and pulls', 'Pushes and pulls', null, null, null])
  })

  for (const theme of THEMES) {
    test(`Edit plan with a group's name open passes axe, ${theme}`, async ({ page }) => {
      await openApp(page, { theme, groups: GROUPED })
      await page.keyboard.press('e')
      await settle(page)
      await field(page).click()
      await expect(field(page)).toBeFocused()
      await expectNoAxeViolations(page)
    })
  }
})

test.describe('the focus ring after a mouse press (K283), on a laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('a shortcut after a click on a group’s heading or a box brings no ring up', async ({
    page,
  }) => {
    await openApp(page, { groups: { pu: 'Bear Crawls', pl: 'Bear Crawls' } })
    await settle(page)
    const ringed = () =>
      page.evaluate(() => document.querySelector(':focus-visible')?.outerHTML.slice(0, 80) ?? null)
    await strength(page).getByTestId('group-toggle').click()
    expect(await ringed()).toBeNull()
    await page.keyboard.press('e')
    await settle(page)
    expect(await ringed()).toBeNull()
    await strength(page).getByTestId('group-toggle').click()
    await page.keyboard.press('e')
    await settle(page)
    expect(await ringed()).toBeNull()
    // An ordinary row's box: the same.
    await strength(page).locator('[data-slot="day-mark-button"]').first().click()
    await page.keyboard.press('e')
    await settle(page)
    expect(await ringed()).toBeNull()
    // The keyboard's own focus keeps its ring.
    await page.keyboard.press('e')
    await settle(page)
    await page.keyboard.press('Tab')
    expect(await ringed()).not.toBeNull()
  })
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

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('a row dragged beside an open group leaves the rows it hasn’t passed where they are, and slides right to group (K378)', async ({
    page,
  }) => {
    const s = (await openApp(page, { groups: { pl: 'Pulls', be: 'Pulls' } })) as unknown as Kept
    await page.keyboard.press('e')
    await settle(page)
    await strength(page).getByTestId('group-toggle').click()
    await settle(page)
    const top = async (name: string) =>
      (await strength(page).getByRole('button', { name }).boundingBox())!.y
    const before = [await top('Move Push-ups'), await top('Move Squats')]
    const grip = (await strength(page).getByRole('button', { name: 'Move Squats' }).boundingBox())!
    await page.mouse.move(grip.x + 22, grip.y + 22)
    await page.mouse.down()
    await page.mouse.move(grip.x + 24, grip.y + 12, { steps: 5 })
    const tag = strength(page).locator('[data-slot="row-onto-tag"]')
    await expect(tag).toHaveText('Slide right to group')
    await settle(page)
    expect(await top('Move Push-ups')).toBeCloseTo(before[0]!, 0)
    await page.mouse.move(grip.x + 70, grip.y + 12, { steps: 5 })
    await expect(tag).toHaveText('Add to Pulls')
    // The tag is whole in the window.
    const box = (await tag.locator('span').boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(390)
    await page.mouse.up()
    await expect.poll(() => plan(s).find(([id]) => id === 'sq')).toEqual(['sq', 'Pulls'])
  })
})

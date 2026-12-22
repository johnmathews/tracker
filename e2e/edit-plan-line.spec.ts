// Edit plan's line since the sidebar became everyone's header (K369–K373): Menu, the tracker on
// show's name as its field (TitleField card, K257, K262; centred in the gap, K370) and the green
// Save (K371). The tracker's own actions are the sidebar's first group, headed by the tracker on
// show's name and following it as the screens move: Add (K368), Edit plan's Finish editing, and
// Delete tracker (named "Delete tracker Strength", asked first, K122). A screen's title line has
// gone off a short screen (K350, K373), so it holds no + or bin. The name field renames the tracker:
// a press puts the cursor in it, Enter or a press away saves, Escape puts the old name back.
// Measured in a real layout.
import { expect, test, type Page } from '@playwright/test'
import {
  callUpBar,
  expectNoSidewaysScroll,
  namesOn,
  openApp,
  openSidebar,
  pickInSidebar,
  settle,
} from './support'

const screenOf = (page: Page, id: string) =>
  page.locator(`section[data-tracker="${id}"][data-planner-screen]:not([inert] *)`)
const titleOf = (page: Page, id: string) => screenOf(page, id).locator('h2')
const bar = (page: Page) => page.locator('[data-slot="bar"]')
const sidebar = (page: Page) => page.locator('[data-slot="sidebar"]')
/** Edit plan's name, the field for Strength, the tracker on show (K370). */
const field = (page: Page) => bar(page).getByTestId('name-field-exercise')

/** Moves to tracker `id`'s screen by its arrow, as a person does, and waits for it to rest. */
async function goTo(page: Page, id: string): Promise<void> {
  await page.locator(`[data-testid="to-${id}"]:not([inert] *)`).click()
  await settle(page)
  await page.waitForTimeout(400)
}

for (const { name, viewport, touch } of [
  { name: 'a laptop, 1280×800', viewport: { width: 1280, height: 800 }, touch: false },
  { name: 'a phone upright, 390×844', viewport: { width: 390, height: 844 }, touch: true },
]) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: touch, isMobile: touch })

    test('the sidebar’s first group is the tracker on show’s, followed as the screens move; the screens have no + or bin (K369)', async ({
      page,
    }) => {
      await openApp(page)
      await callUpBar(page)
      for (const [id, tracker, add] of [
        ['exercise', 'Strength', 'Add exercise'],
        ['cardio', 'Cardio', 'Add cardio'],
        ['diet', 'Food', 'Add food'],
      ] as const) {
        if (id !== 'exercise') await goTo(page, id)
        await openSidebar(page)
        // Headed by the tracker's name: Add, Finish editing (in Edit plan, K372), and Progress where
        // the tracker has a Work page, which Food hasn't (K375).
        const group = sidebar(page).getByRole('list', { name: tracker, exact: true })
        await expect(group.getByRole('listitem')).toHaveCount(id === 'diet' ? 2 : 3)
        await expect(group.getByTestId('sidebar-add')).toHaveText(`${add}A`)
        await expect(group.getByTestId('sidebar-edit-plan')).toHaveText('Finish editingE')
        // Delete tracker is in Manage trackers, named for the tracker on show (K375).
        const manage = sidebar(page).getByRole('list', { name: 'Manage trackers', exact: true })
        await expect(manage.getByTestId(`sidebar-delete-${id}`)).toHaveAccessibleName(
          `Delete tracker ${tracker}`,
        )
        await page.keyboard.press('Escape')
        await expect(sidebar(page)).toHaveCount(0)
        // The screen has no + and no bin, worded or not.
        await expect(screenOf(page, id).getByRole('button', { name: /^Add / })).toHaveCount(0)
        await expect(
          screenOf(page, id).getByRole('button', { name: /^Delete (tracker|Strength)/ }),
        ).toHaveCount(0)
        await expect(screenOf(page, id).getByRole('button', { name: /^Rename/ })).toHaveCount(0)
      }
    })

    test('the sidebar’s Delete tracker asks first; Cancel keeps the tracker, focus on Edit plan’s Menu', async ({
      page,
    }) => {
      await openApp(page)
      await callUpBar(page)
      await pickInSidebar(page, 'sidebar-delete-exercise')
      const dialog = page.getByRole('alertdialog')
      await expect(dialog).toContainText('Remove Strength?')
      await dialog.getByRole('button', { name: 'Cancel' }).click()
      await expect(dialog).toHaveCount(0)
      await expect(titleOf(page, 'exercise')).toHaveText('Strength')
      await expect(page.getByTestId('bar-sidebar-toggle')).toBeFocused()
    })

    test('by the keyboard, Escape in Delete tracker’s question closes it and only it: Edit plan and the tracker stay (K336)', async ({
      page,
    }) => {
      await openApp(page)
      await callUpBar(page)
      await page
        .getByTestId('bar-sidebar-toggle')
        .evaluate((el) => el.focus({ preventScroll: true }))
      await page.keyboard.press('m')
      await expect(sidebar(page)).toBeVisible()
      const bin = sidebar(page).getByTestId('sidebar-delete-exercise')
      await bin.focus()
      await page.keyboard.press('Enter')
      const dialog = page.getByRole('alertdialog')
      await expect(dialog).toContainText('Remove Strength?')
      await expect(sidebar(page)).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await expect(page.locator('html.edit-screens')).toHaveCount(1)
      await expect(titleOf(page, 'exercise')).toHaveText('Strength')
      await expect(page.getByTestId('bar-sidebar-toggle')).toBeFocused()
    })

    test('the sidebar’s Delete tracker ends the tracker on show; the page rests on the next, which the line then names', async ({
      page,
    }) => {
      await openApp(page)
      await callUpBar(page)
      await goTo(page, 'cardio')
      await pickInSidebar(page, 'sidebar-delete-cardio')
      await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click()
      await expect(screenOf(page, 'cardio')).toHaveCount(0)
      await settle(page)
      await expect(page.getByTestId('bar-sidebar-toggle')).toBeFocused()
      await expect(bar(page).getByTestId('name-field-diet')).toHaveText('Food')
      // Food's screen rests just under the bar.
      const [barFoot, foodTop] = await page.evaluate(() => [
        document.querySelector('[data-slot="bar"]')!.getBoundingClientRect().bottom,
        // Not the copy of a screen beyond an end (K100).
        document
          .querySelector('section[data-tracker="diet"][data-planner-screen]:not([inert] *)')!
          .getBoundingClientRect().top,
      ])
      expect(Math.abs(foodTop! - barFoot!)).toBeLessThanOrEqual(1)
    })

    test('A opens the new item page for the tracker on show; closing it puts focus on Edit plan’s Menu (K318, K373)', async ({
      page,
    }) => {
      await openApp(page)
      await callUpBar(page)
      await goTo(page, 'cardio')
      await page.keyboard.press('a')
      await expect(page).toHaveURL(/#\/new\/cardio$/)
      await expect(page.getByRole('dialog').getByTestId('item-type')).toHaveText('New cardio')
      await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
      await expect(page.getByTestId('bar-sidebar-toggle')).toBeFocused()
      await expect(page.locator('html.edit-screens')).toHaveCount(1)
    })
  })
}

test.describe('a laptop, 1280×800: Edit plan’s name renames the tracker (TitleField)', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('outside Edit plan the name is plain text', async ({ page }) => {
    await openApp(page)
    await expect(page.getByTestId('band-name')).toHaveText('Strength')
    await expect(page.locator('[data-slot="week-band"]').getByRole('textbox')).toHaveCount(0)
    await expect(titleOf(page, 'exercise')).toHaveText('Strength')
    await expect(titleOf(page, 'exercise').getByRole('textbox')).toHaveCount(0)
  })

  test('a press puts the cursor in the name, with no ring and no fill; Enter saves', async ({
    page,
  }) => {
    await openApp(page)
    await callUpBar(page)
    const before = (await field(page).boundingBox())!
    await expect(
      bar(page).getByRole('textbox', { name: 'Tracker name, Strength', exact: true }),
    ).toHaveCSS('cursor', 'text')
    await field(page).click()
    await expect(field(page)).toBeFocused()
    // The pointer's: the caret alone, no focus ring, no fill (K262).
    await expect(field(page)).toHaveCSS('outline-style', 'none')
    await expect(field(page)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.type('Strength and core')
    await page.keyboard.press('Enter')
    await expect(field(page)).not.toBeFocused()
    await expect(titleOf(page, 'exercise')).toHaveText('Strength and core')
    // Edit plan stays on, the name on the line where it was.
    await expect(page.locator('html.edit-screens')).toHaveCount(1)
    const after = (await field(page).boundingBox())!
    expect(after.y).toBeCloseTo(before.y, 0)
    await expect(field(page)).toHaveAccessibleName('Tracker name, Strength and core')
  })

  test('Escape puts the old name back and keeps Edit plan on', async ({ page }) => {
    await openApp(page)
    await callUpBar(page)
    await field(page).click()
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.type('Legs')
    await expect(field(page)).toHaveText('Legs')
    await page.keyboard.press('Escape')
    await expect(field(page)).toHaveText('Strength')
    await expect(titleOf(page, 'exercise')).toHaveText('Strength')
    await expect(field(page)).not.toBeFocused()
    await expect(page.locator('html.edit-screens')).toHaveCount(1)
  })

  test('by keyboard: Tab from Menu reaches the name with the focus ring; typing renames, Enter saves', async ({
    page,
  }) => {
    await openApp(page)
    await callUpBar(page)
    await page.getByTestId('bar-sidebar-toggle').focus()
    await page.keyboard.press('Tab')
    await expect(field(page)).toBeFocused()
    await expect(field(page)).toHaveCSS('outline-style', 'solid')
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.type('Gym')
    await page.keyboard.press('Enter')
    await expect(titleOf(page, 'exercise')).toHaveText('Gym')
  })

  test('an empty name waits with a message on Enter; a press away puts the old name back', async ({
    page,
  }) => {
    await openApp(page)
    await callUpBar(page)
    await field(page).click()
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Enter')
    await expect(field(page)).toHaveAttribute('aria-invalid', 'true')
    await expect(bar(page).getByText('Enter a name.')).toBeVisible()
    await expect(field(page)).toBeFocused()
    // A press on the page's margin, clear of every control.
    await page.mouse.click(4, 600)
    await expect(field(page)).toHaveText('Strength')
    await expect(titleOf(page, 'exercise')).toHaveText('Strength')
    await expect(bar(page).getByText('Enter a name.')).toHaveCount(0)
  })
})

// Edit plan's line on a laptop: Menu, the name and Save, and "View current week" after the name on
// another week (K370, K371). Each stays whole in the window, on one line the band's height, with
// Ask on (which no longer adds to the line) and with Names under the icons too, every name uncut.
for (const named of [false, true])
  for (const { width, height, week } of [
    { width: 1280, height: 800, week: 'this' },
    { width: 1280, height: 800, week: 'another' },
    { width: 1024, height: 768, week: 'this' },
    { width: 1440, height: 900, week: 'another' },
  ]) {
    test(`at ${width}×${height} with Ask on, on ${week} week, ${named ? 'with names' : 'icons only'}, Edit plan's line keeps Menu, the name and Save whole in the window on one line (K370, K371)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await openApp(page, { ask: true, seed: named ? namesOn : undefined })
      await callUpBar(page)
      if (week === 'another') {
        await page.keyboard.press('ArrowLeft')
        await expect(bar(page).getByTestId('this-week-button')).toBeVisible()
        await settle(page)
      }
      const parts = [
        page.getByTestId('bar-sidebar-toggle'),
        field(page),
        ...(week === 'another' ? [bar(page).getByTestId('this-week-button')] : []),
        page.getByTestId('bar-done'),
      ]
      const tops: number[] = []
      for (const part of parts) {
        const box = (await part.boundingBox())!
        const label = (await part.getAttribute('aria-label')) ?? (await part.textContent())
        expect(box.x, `${label}'s left`).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width, `${label}'s right`).toBeLessThanOrEqual(width)
        tops.push(box.y + box.height / 2)
      }
      // One line: every part centred on the same line, within a pixel.
      for (const top of tops) expect(Math.abs(top - tops[0]!)).toBeLessThanOrEqual(1)
      // Icons only, Menu's and Save's names are for a screen reader and the Tooltip; with names,
      // each shows whole under its icon.
      for (const [id, text] of [
        ['bar-sidebar-toggle', 'Menu'],
        ['bar-done', 'Save'],
      ] as const) {
        const look = await page.getByTestId(id).evaluate((el) => {
          const r = el.getBoundingClientRect()
          const icon = el.querySelector('svg')!.getBoundingClientRect()
          const span = [...el.querySelectorAll('span')].find((s) => s.textContent!.trim() !== '')
          return {
            iconInside: icon.left >= r.left - 0.5 && icon.right <= r.right + 0.5,
            text: el.textContent!.trim(),
            cut: span ? span.scrollWidth > span.clientWidth + 0.5 : false,
          }
        })
        expect(look.iconInside, `${text}'s icon`).toBe(true)
        if (named) expect([look.text, look.cut], `${text}'s name`).toEqual([text, false])
        // A laptop's Save always has its word (K377).
        else
          expect(look.text, `${text}'s name`).toBe(id === 'bar-done' && width > 1000 ? 'Save' : '')
      }
      await expectNoSidewaysScroll(page)
    })
  }

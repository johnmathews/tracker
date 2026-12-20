// Edit plan's title line, round 2 (W7, mockup 261217-edit-plan-icons, Q3 A), and round 3 (K316):
// the line's bin moved up into Edit plan's bar, as "Delete tracker" (named "Delete tracker,
// Strength", asked first) right after Add tracker, a BarAction for the tracker on show that
// follows it as the screens move. The line's + went with it, and the bar has no Add of the
// tracker's (K318): the week's + and the A key open the add page. The line keeps
// the title, which is its own field (TitleField card, K257, K262): a press puts the cursor in it,
// Enter or a press away saves, Escape puts the old name back. Measured in a real layout.
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  callUpBar,
  expectNoSidewaysScroll,
  keyboardFocus,
  namesOn,
  openApp,
  settle,
} from './support'

const screenOf = (page: Page, id: string) =>
  page.locator(`section[data-tracker="${id}"][data-planner-screen]:not([inert] *)`)
const titleOf = (page: Page, id: string) => screenOf(page, id).locator('h2')
const bar = (page: Page) => page.locator('[data-slot="bar"]')

/**
 * Presses `target` in the sticky bar where it is, as a pointer does: Playwright's own click
 * scrolls first, which moves the page (on a touch screen, round to another tracker) and so the
 * tracker the bar's actions are for.
 */
async function press(page: Page, target: Locator): Promise<void> {
  const box = (await target.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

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

    test('the bar has Delete tracker after Add tracker, for the tracker on show, and no Add; the line has neither (K316, K318)', async ({
      page,
    }) => {
      await openApp(page)
      await callUpBar(page)
      const icon = viewport.width > 1000 ? 30 : 26
      for (const [id, tracker, add] of [
        ['exercise', 'Strength', 'Add exercise to Strength'],
        ['cardio', 'Cardio', 'Add cardio to Cardio'],
        ['diet', 'Food', 'Add food to Food'],
      ] as const) {
        if (id !== 'exercise') await goTo(page, id)
        const bin = bar(page).getByRole('button', {
          name: `Delete tracker, ${tracker}`,
          exact: true,
        })
        await expect(bin).toBeVisible()
        await expect(bin).toHaveText('Delete tracker')
        await expect(bar(page).getByRole('button', { name: add, exact: true })).toHaveCount(0)
        // Add tracker, then Delete tracker, their group, then Programmes, the next group's (K351);
        // no Add of the tracker's.
        const names = await bar(page)
          .locator('[data-slot="bar-action"]:visible')
          .evaluateAll((els) => els.map((el) => el.textContent!.trim()))
        const at = names.indexOf('Add tracker')
        expect(names.slice(at, at + 3), id).toEqual(['Add tracker', 'Delete tracker', 'Programmes'])
        expect(
          names.filter((n) => n.startsWith('Add ')),
          id,
        ).toEqual(['Add tracker'])
        // Icons only (K336): the icon at the week's size, the name for a screen reader and the
        // Tooltip.
        const size = await bin.evaluate((el) => [
          el.querySelector('svg')!.getBoundingClientRect().width,
          el.querySelector('span')!.classList.contains('sr-only'),
        ])
        expect(size, id).toEqual([icon, true])
        // The line has no + and no bin any more, worded or not.
        const line = screenOf(page, id).locator('[data-slot="section-header"]')
        await expect(line.getByRole('button', { name: add })).toHaveCount(0)
        await expect(line.getByRole('button', { name: `Delete ${tracker}` })).toHaveCount(0)
        await expect(line.getByRole('button', { name: /^Rename/ })).toHaveCount(0)
        await expect(
          screenOf(page, id).getByRole('button', { name: 'Delete tracker' }),
        ).toHaveCount(0)
      }
    })

    test('the bar’s Delete tracker asks first; Cancel keeps the tracker, focus back on it', async ({
      page,
    }) => {
      await openApp(page)
      await callUpBar(page)
      const bin = bar(page).getByRole('button', { name: 'Delete tracker, Strength' })
      await press(page, bin)
      const dialog = page.getByRole('alertdialog')
      await expect(dialog).toContainText('Delete Strength?')
      await dialog.getByRole('button', { name: 'Cancel' }).click()
      await expect(dialog).toHaveCount(0)
      await expect(titleOf(page, 'exercise')).toHaveText('Strength')
      await expect(bin).toBeFocused()
    })

    test('a Tooltip on the bar’s Delete tracker leaves Escape to the dialog it opens (K336)', async ({
      page,
    }) => {
      await openApp(page)
      await callUpBar(page)
      const bin = bar(page).getByRole('button', { name: 'Delete tracker, Strength' })
      // Folded, focus scrolls the page and a Tooltip closes on a scroll under it: the page is
      // kept still here to see the bubble.
      await keyboardFocus(page, bin, true)
      await expect(page.getByRole('tooltip')).toHaveText('Delete tracker')
      await page.keyboard.press('Enter')
      const dialog = page.getByRole('alertdialog')
      await expect(dialog).toContainText('Delete Strength?')
      await expect(page.getByRole('tooltip')).toHaveCount(0)
      // Escape closes the dialog, and only the dialog: Edit plan stays, the tracker stays.
      await page.keyboard.press('Escape')
      await expect(dialog).toHaveCount(0)
      await expect(page.locator('html.edit-screens')).toHaveCount(1)
      await expect(titleOf(page, 'exercise')).toHaveText('Strength')
      await expect(bin).toBeFocused()
    })

    test('the bar’s Delete tracker ends the tracker on show; the page rests on the next, which the bar then names', async ({
      page,
    }) => {
      await openApp(page)
      await callUpBar(page)
      await goTo(page, 'cardio')
      await press(page, bar(page).getByRole('button', { name: 'Delete tracker, Cardio' }))
      await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()
      await expect(screenOf(page, 'cardio')).toHaveCount(0)
      await settle(page)
      const next = bar(page).getByRole('button', { name: 'Delete tracker, Food' })
      await expect(next).toBeFocused()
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

    test('A opens the new item page for the tracker on show; closing it puts focus on the edit toggle (K318)', async ({
      page,
    }) => {
      await openApp(page)
      await callUpBar(page)
      await goTo(page, 'cardio')
      await page.keyboard.press('a')
      await expect(page).toHaveURL(/#\/new\/cardio$/)
      await expect(page.getByRole('dialog').getByTestId('item-type')).toHaveText('New cardio')
      await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
      await expect(bar(page).locator('[data-slot="edit-toggle"]')).toBeFocused()
      await expect(page.locator('html.edit-screens')).toHaveCount(1)
    })
  })
}

test.describe('a laptop, 1280×800: the title renames the tracker (TitleField)', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  const field = (page: Page) => titleOf(page, 'exercise').getByTestId('name-field-exercise')

  test('outside Edit plan the title is plain text', async ({ page }) => {
    await openApp(page)
    await expect(titleOf(page, 'exercise')).toHaveText('Strength')
    await expect(titleOf(page, 'exercise').getByRole('textbox')).toHaveCount(0)
  })

  test('a press puts the cursor in the title, with no ring and no fill; Enter saves', async ({
    page,
  }) => {
    await openApp(page)
    await callUpBar(page)
    const before = (await titleOf(page, 'exercise').boundingBox())!
    await expect(
      titleOf(page, 'exercise').getByRole('textbox', { name: 'Tracker name, Strength' }),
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
    // Edit plan stays on, the line where it was.
    await expect(page.locator('html.edit-screens')).toHaveCount(1)
    const after = (await titleOf(page, 'exercise').boundingBox())!
    expect(after.y).toBeCloseTo(before.y, 0)
    await expect(
      bar(page).getByRole('button', { name: 'Delete tracker, Strength and core' }),
    ).toBeVisible()
  })

  test('Escape puts the old name back and keeps Edit plan on', async ({ page }) => {
    await openApp(page)
    await callUpBar(page)
    await field(page).click()
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.type('Legs')
    await expect(titleOf(page, 'exercise')).toHaveText('Legs')
    await page.keyboard.press('Escape')
    await expect(titleOf(page, 'exercise')).toHaveText('Strength')
    await expect(field(page)).not.toBeFocused()
    await expect(page.locator('html.edit-screens')).toHaveCount(1)
  })

  test('by keyboard: Tab reaches the title with the focus ring; typing renames, Enter saves', async ({
    page,
  }) => {
    await openApp(page)
    await callUpBar(page)
    // From the bar's last action, Tab goes into the first screen, its title first.
    await page.getByTestId('profile-button').focus()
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
    await expect(screenOf(page, 'exercise').getByText('Enter a name.')).toBeVisible()
    await expect(field(page)).toBeFocused()
    await page.getByTestId('week-label').click()
    await expect(titleOf(page, 'exercise')).toHaveText('Strength')
    await expect(screenOf(page, 'exercise').getByText('Enter a name.')).toHaveCount(0)
  })
})

// Edit plan's bar holds one more action than the week's, Delete tracker after Add tracker
// (K316, K318). On a laptop they must all stay in
// the window, whole, with Ask on and on another week too (View current week after the week),
// never pushing Profile past the window's edge (K317). At 1280 × 800 on this week, with Ask, they
// keep one row, so the bar stays the band's height (K306): icons only (K336), and with Names
// under the icons too, every name uncut.
for (const named of [false, true])
  for (const { width, height, week } of [
    { width: 1280, height: 800, week: 'this' },
    { width: 1280, height: 800, week: 'another' },
    { width: 1024, height: 768, week: 'this' },
    { width: 1440, height: 900, week: 'another' },
  ]) {
    test(`at ${width}×${height} with Ask on, on ${week} week, ${named ? 'with names' : 'icons only'}, Edit plan's bar keeps every action whole in the window (K317)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await openApp(page, { ask: true, seed: named ? namesOn : undefined })
      await callUpBar(page)
      if (week === 'another') {
        await page.keyboard.press('ArrowLeft')
        await expect(page.getByTestId('this-week-button')).toBeVisible()
        await settle(page)
      }
      const actions = bar(page).locator('[data-slot="bar-action"]')
      await expect(actions).toHaveCount(8)
      for (const action of await actions.all()) {
        const box = (await action.boundingBox())!
        const name = (await action.textContent())!.trim()
        expect(box.x, `${name}'s left`).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width, `${name}'s right`).toBeLessThanOrEqual(width)
        const look = await action.evaluate((el) => {
          const r = el.getBoundingClientRect()
          const icon = el.querySelector('svg')!.getBoundingClientRect()
          const span = el.querySelector('span')!
          return {
            iconInside: icon.left >= r.left - 0.5 && icon.right <= r.right + 0.5,
            hidden: span.classList.contains('sr-only'),
            cut: span.scrollWidth > span.clientWidth + 0.5,
          }
        })
        expect(look.iconInside, `${name}'s icon`).toBe(true)
        // Icons only, the name is for a screen reader and the Tooltip; with names, it shows whole.
        if (named) expect([look.hidden, look.cut], `${name}'s name`).toEqual([false, false])
        else expect(look.hidden, `${name}'s name`).toBe(true)
      }
      await expectNoSidewaysScroll(page)
      if (width === 1280 && week === 'this') {
        const tops = await actions.evaluateAll((els) =>
          els.map((el) => Math.round(el.getBoundingClientRect().top)),
        )
        expect(new Set(tops).size, 'one row').toBe(1)
      }
    })
  }

// The actions in three groups (K351, request point 6): [Add tracker, Delete tracker] [Programmes,
// Ask] [Settings, Print…, Full screen, Profile], a gap between groups wider than the gap inside
// one, on the week's bar floated by the keyboard and in Edit plan. The tab order is the groups'.
test.describe('a laptop, 1280×800, with Ask on', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  /** The gaps between the visible actions, left to right, in px. */
  async function gaps(page: Page): Promise<number[]> {
    const boxes = await bar(page)
      .locator('[data-slot="bar-action"]:visible')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()))
    return boxes.slice(1).map((b, i) => Math.round(b.left - boxes[i]!.right))
  }

  test('the bar’s actions sit in three groups, Ask after Programmes, the tab stops the groups’ order (K336, K351)', async ({
    page,
  }) => {
    await openApp(page, { ask: true })
    const actions = bar(page).locator('[data-slot="bar-action"]')
    // On the week, the bar the keyboard floats.
    await expect(actions).toHaveText([
      'Programmes',
      'Ask',
      'Settings',
      'Print…',
      'Full screen',
      'Profile',
    ])
    await page.getByTestId('programmes-button').focus()
    await page.keyboard.press('Tab')
    await expect(page.getByTestId('ask-button')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByTestId('settings-button')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(bar(page).getByRole('button', { name: 'Print…' })).toBeFocused()
    await page.keyboard.press('Escape')
    // In Edit plan, the tracker's group first.
    await callUpBar(page)
    await expect(actions).toHaveText([
      'Add tracker',
      'Delete tracker',
      'Programmes',
      'Ask',
      'Settings',
      'Print…',
      'Full screen',
      'Profile',
    ])
    await expect(bar(page).locator('[data-slot="bar-group"]')).toHaveCount(3)
    // 8u inside a group, 32u between groups: u is 1 at 1280×800.
    expect(await gaps(page)).toEqual([8, 32, 8, 32, 8, 8, 8])
    await page.getByTestId('add-tracker-button').focus()
    for (const next of [
      'bar-delete-exercise',
      'programmes-button',
      'ask-button',
      'settings-button',
    ]) {
      await page.keyboard.press('Tab')
      await expect(page.getByTestId(next)).toBeFocused()
    }
    await page.keyboard.press('Shift+Tab')
    await expect(page.getByTestId('ask-button')).toBeFocused()
  })
})

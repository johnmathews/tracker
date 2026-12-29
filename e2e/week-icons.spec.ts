// The week's icons since the sidebar (K368, K369, K373; once W2 and W7's gear, + and Work, K293–
// K306): the week band holds Menu alone at its start, on a laptop a 30px icon in a 48px target, on
// a phone 26px in 44px, level with the tracker on show's name; Edit plan's bar puts its Menu where
// the band's stood, drawn as the band's, with Save at its end, and is the band's height, so the
// grid stays put as Edit plan opens and closes. Every icon is an icon alone with its name in a
// Tooltip, or, with Settings › Labs' Names under the icons on, shows its name under it (K336).
// The sidebar's Add and Progress follow the tracker on show; a food tracker has no Progress. Back
// from the pages they open, focus is on Menu (K373). A opens the new item page for the tracker on
// show (K346). Nothing shows under the last row on a click (K236 retired). Measured in a real
// layout.
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  callUpBar,
  closeActivity,
  keyboardFocus,
  namesOn,
  openApp,
  openSidebar,
  settle,
  toTracker,
} from './support'

const band = (page: Page) => page.locator('[data-slot="week-band"]')
const bandMenu = (page: Page) => page.getByTestId('band-sidebar-toggle')
const bandName = (page: Page) => page.getByTestId('band-name')
const barOf = (page: Page) => page.locator('[data-slot="bar"]')
const sidebar = (page: Page) => page.locator('[data-slot="sidebar"]')

/**
 * Focuses `control`. Folded (a phone, an upright iPad) focus scrolls the page, and a Tooltip
 * closes on any scroll of the page under it (Reka's), so there the focus keeps the page still to
 * see the bubble; a laptop's focus scrolls nothing.
 */
async function focusOn(page: Page, control: Locator): Promise<void> {
  const folded = await page.evaluate(
    () =>
      matchMedia(
        'screen and (orientation: portrait) and (width < 1000px), screen and (width < 760px)',
      ).matches,
  )
  await keyboardFocus(page, control, folded)
}

/**
 * Each control, by its accessible name, has a Tooltip with its shown name on keyboard focus, its
 * bubble inside the window (K336). `[label, shown]`: "Save, leave Edit plan" shows "Save".
 */
async function expectTooltips(
  page: Page,
  within: Locator,
  controls: (readonly [string, string])[],
): Promise<void> {
  const width = page.viewportSize()!.width
  for (const [label, shown] of controls) {
    const control = within.getByRole('button', { name: label, exact: true })
    await expect(control, label).toHaveAccessibleName(label)
    await focusOn(page, control)
    await expect(page.getByRole('tooltip'), label).toHaveText(shown)
    const bubble = page.locator('[data-slot="tooltip-content"]')
    await expect(bubble, label).toBeVisible()
    const box = (await bubble.boundingBox())!
    expect(box.x, `${label}'s bubble starts in the window`).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width, `${label}'s bubble ends in the window`).toBeLessThanOrEqual(width)
  }
}

/** The page's ink-secondary, as the colour the browser computes for it. */
function secondaryInk(page: Page): Promise<string> {
  return page.evaluate(() => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--ink-secondary)'
    document.body.append(probe)
    const color = getComputedStyle(probe).color
    probe.remove()
    return color
  })
}

/** Moves to tracker `id`'s screen by its arrow, as a person does, and waits for it to rest. */
async function goTo(page: Page, id: string): Promise<void> {
  // The screen's own arrow, not its inert copy beyond an end (K100).
  await page.locator(`[data-testid="to-${id}"]:not([inert] *)`).click()
  await settle(page)
  await page.waitForTimeout(400)
}

/** Opens the sidebar by the keyboard, from the band's Menu, and moves focus to item `testid`. */
async function sidebarByKeyboard(page: Page, testid: string): Promise<void> {
  await bandMenu(page).evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }))
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-slot="sidebar"]')).toBeFocused()
  await page.getByTestId(testid).focus()
}

for (const { name, viewport, touch } of [
  { name: 'a laptop, 1280×800', viewport: { width: 1280, height: 800 }, touch: false },
  { name: 'a phone upright, 390×844', viewport: { width: 390, height: 844 }, touch: true },
]) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: touch, isMobile: touch })

    test('the band: Menu alone at its start, at the week’s size, level with the name, its name in a Tooltip (K368, K369, K336)', async ({
      page,
    }) => {
      // From the top: further down, Chrome's scroll for the focused Menu closes its Tooltip.
      await openApp(page, { today: true })
      const menu = bandMenu(page)
      await expect(band(page).locator('[data-slot="band-start"] :is(a, button)')).toHaveCount(1)
      // A laptop's is a 30px icon in a 48px target; a phone's 26px in 44px.
      const [target, icon] = viewport.width > 1000 ? [48, 30] : [44, 26]
      const size = await menu.evaluate((el) => {
        const r = el.getBoundingClientRect()
        return [r.width, r.height, el.querySelector('svg')!.getBoundingClientRect().width]
      })
      expect(size).toEqual([target, target, icon])
      // Level with the name, and before it.
      const m = (await menu.boundingBox())!
      const title = (await bandName(page).boundingBox())!
      expect(Math.abs(m.y + m.height / 2 - (title.y + title.height / 2))).toBeLessThan(4)
      expect(m.x + m.width).toBeLessThanOrEqual(title.x + 0.5)
      // In ink-secondary, an icon alone, named in a Tooltip (K336).
      await expect(menu).toHaveCSS('color', await secondaryInk(page))
      await expect(menu).toHaveText('')
      await expectTooltips(page, band(page), [['Menu', 'Menu']])
    })

    test('Edit plan’s bar: Menu where the band’s was, drawn as the band’s, and Save at the week’s size, each named in a Tooltip; on the week the bar’s arrows too (K336, K369, K371)', async ({
      page,
    }) => {
      await openApp(page)
      const before = (await bandMenu(page).boundingBox())!
      const look = await bandMenu(page).evaluate((el) => {
        const s = getComputedStyle(el)
        return [s.color, s.backgroundColor]
      })
      // On the week, the bar the keyboard floats over the band: the week's arrows alone.
      await expectTooltips(page, barOf(page), [
        ['Previous week', 'Previous week'],
        ['Next week', 'Next week'],
      ])
      await page.keyboard.press('Escape')
      await callUpBar(page)
      const bar = barOf(page)
      const menu = bar.getByTestId('bar-sidebar-toggle')
      const done = bar.getByTestId('bar-done')
      const [target, icon] = viewport.width > 1000 ? [48, 30] : [44, 26]
      const sizes = await Promise.all(
        [menu, done].map((at) =>
          at.evaluate((el) => {
            const r = el.getBoundingClientRect()
            return [r.width, r.height, el.querySelector('svg')!.getBoundingClientRect().width]
          }),
        ),
      )
      expect(sizes[0], 'Menu').toEqual([target, target, icon])
      // Save (K377): its word beside the tick on a laptop, the tick alone in Menu's size on a phone.
      const laptop = viewport.width > 1000
      if (laptop) expect(sizes[1]![1], 'Save').toBe(46)
      else expect(sizes[1]!.slice(0, 2), 'Save').toEqual([target, target])
      // Drawn as the band's. The pointer off it first: it is where the band's was pressed.
      await page.mouse.move(viewport.width / 2, viewport.height - 40)
      await expect(menu).toHaveCSS('color', look[0]!)
      await expect(menu).toHaveCSS('background-color', look[1]!)
      // Where the band's was: a press to open the sidebar lands in the same place either way.
      const m = (await menu.boundingBox())!
      expect(Math.abs(m.x - before.x), 'x').toBeLessThan(1)
      expect(Math.abs(m.y - before.y), 'y').toBeLessThan(1)
      // Save at the end, as far in from the right as Menu is from the left.
      const d = (await done.boundingBox())!
      expect(Math.abs(viewport.width - (d.x + d.width) - m.x)).toBeLessThan(1)
      await expect(menu).toHaveText('')
      await expect(done).toHaveText(laptop ? 'Save' : '')
      await expectTooltips(page, bar, [
        ['Menu', 'Menu'],
        // The laptop's says its word already, so it has no Tooltip.
        ...(laptop ? [] : [['Save, leave Edit plan', 'Save'] as const]),
      ])
      // No arrows and no actions: the sidebar holds them.
      await expect(bar.getByRole('button', { name: 'Next week' })).toHaveCount(0)
      await expect(bar.locator('[data-slot="bar-action"]')).toHaveCount(0)
    })

    test('with Names under the icons, Menu and Save show their names, the arrows none (K336)', async ({
      page,
    }) => {
      await openApp(page, { seed: namesOn, today: true })
      const laptop = viewport.width > 1000
      const [icon, text] = laptop ? [30, 14] : [26, 16]
      const menu = bandMenu(page)
      const ink = await secondaryInk(page)
      /** The control's icon, and its name's size, colour, and whether it shows whole inside it. */
      const named = (at: Locator) =>
        at.evaluate((el) => {
          const span = el.querySelector('span')!
          const s = span.getBoundingClientRect()
          const r = el.getBoundingClientRect()
          return {
            icon: el.querySelector('svg')!.getBoundingClientRect().width,
            size: parseFloat(getComputedStyle(span).fontSize),
            colour: getComputedStyle(span).color,
            uncut: span.scrollWidth <= Math.ceil(s.width) + 0.5,
            inside: s.left >= r.left - 0.5 && s.right <= r.right + 0.5 && r.right <= innerWidth,
          }
        })
      await expect(menu).toHaveText('Menu')
      // The band's name takes its icon's ink-secondary.
      expect(await named(menu)).toEqual({
        icon,
        size: text,
        colour: ink,
        uncut: true,
        inside: true,
      })
      // No Tooltip: the name is on show.
      await menu.focus()
      await page.waitForTimeout(100)
      await expect(page.getByRole('tooltip')).toHaveCount(0)
      // The tracker's name keeps clear of Menu.
      const m = (await menu.boundingBox())!
      const title = (await bandName(page).boundingBox())!
      expect(m.x + m.width, 'the name after Menu').toBeLessThanOrEqual(title.x + 0.5)
      // The arrows of the bar out of sight stay bare, their names in Tooltips.
      for (const name of ['Previous week', 'Next week']) {
        const arrow = barOf(page).getByRole('button', { name, exact: true })
        await expect(arrow).toHaveText('')
        await focusOn(page, arrow)
        await expect(page.getByRole('tooltip')).toHaveText(name)
      }
      await page.keyboard.press('Escape')
      // In Edit plan, Menu is the band's width, and Save shows its name whole.
      await toTracker(page) // the sidebar on Today has no Edit plan (K432)
      await callUpBar(page)
      const bar = barOf(page)
      const barMenu = bar.getByTestId('bar-sidebar-toggle')
      await expect(barMenu).toHaveText('Menu')
      expect(Math.abs((await barMenu.boundingBox())!.width - m.width)).toBeLessThan(1)
      const done = bar.getByTestId('bar-done')
      await expect(done).toHaveText('Save')
      if (laptop) return
      const d = await named(done)
      expect({ size: d.size, uncut: d.uncut, inside: d.inside }).toEqual({
        size: text,
        uncut: true,
        inside: true,
      })
    })

    test('the sidebar names and acts on the tracker on show after moving to the next screen (K369)', async ({
      page,
    }) => {
      await openApp(page)
      await goTo(page, 'cardio')
      await expect(bandName(page)).toHaveText('Cardio')
      await openSidebar(page)
      await expect(sidebar(page).locator('[data-slot="sidebar-heading"]').first()).toHaveText(
        'Cardio',
      )
      await expect(page.getByTestId('sidebar-progress')).toHaveAccessibleName('Progress of Cardio')
      await expect(page.getByTestId('sidebar-add')).toHaveText(/^Add cardio/)
      await page.getByTestId('sidebar-add').click()
      await expect(page).toHaveURL(/#\/new\/cardio$/)
      // The address changes before the page is drawn, and an Escape in between closes nothing.
      await expect(page.getByTestId('new-item-page')).toBeVisible()
      // The new item page is a sheet over the week (W8): Escape closes it on a laptop (K404).
      await closeActivity(page)
      await settle(page)
      // Back on Cardio, its Progress in the sidebar.
      await expect(bandName(page)).toHaveText('Cardio')
      await openSidebar(page)
      await page.getByTestId('sidebar-progress').click()
      await expect(page).toHaveURL(/#\/work\/cardio$/)
    })

    test('a food tracker’s sidebar has Add and no Progress', async ({ page }) => {
      await openApp(page)
      await goTo(page, 'cardio')
      await goTo(page, 'diet')
      await openSidebar(page)
      await expect(page.getByTestId('sidebar-add')).toHaveText(/^Add food/)
      await expect(page.getByTestId('sidebar-progress')).toHaveCount(0)
    })
  })
}

test.describe('a laptop, 1280×800, with a mouse', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('back from the Work page, focus is on Menu, the band naming that tracker (K291, K373)', async ({
    page,
  }) => {
    await openApp(page)
    await goTo(page, 'cardio')
    await sidebarByKeyboard(page, 'sidebar-progress')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#\/work\/cardio$/)
    await page.getByTestId('back-to-week').click()
    await settle(page)
    await expect(bandMenu(page)).toBeFocused()
    await expect(bandName(page)).toHaveText('Cardio')
  })

  test('back from the new item page, by keyboard, focus is on Menu, the band naming that tracker (K104, F7, W8, K373)', async ({
    page,
  }) => {
    await openApp(page)
    for (const [id, name] of [
      ['exercise', 'Strength'],
      ['cardio', 'Cardio'],
    ] as const) {
      if (id !== 'exercise') await goTo(page, id)
      await sidebarByKeyboard(page, 'sidebar-add')
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(new RegExp(`#/new/${id}$`))
      // The modal has no × on a laptop (K404): Escape is the way back, and focus goes to Menu.
      await expect(page.getByRole('dialog').getByRole('button', { name: 'Close' })).toHaveCount(0)
      await page.keyboard.press('Escape')
      await settle(page)
      await expect(page).not.toHaveURL(/#\/new/)
      const active = await page.evaluate(() => {
        const el = document.activeElement
        return {
          testid: el?.getAttribute('data-testid') ?? null,
          inBand: !!el?.closest('[data-slot="week-band"]'),
        }
      })
      expect(active, `focus after Back, on ${id}`).toEqual({
        testid: 'band-sidebar-toggle',
        inBand: true,
      })
      await expect(bandName(page)).toHaveText(name)
    }
  })

  test('Tab into the band’s Menu leaves the page on the tracker on show', async ({ page }) => {
    await openApp(page)
    await goTo(page, 'cardio')
    const y = await page.evaluate(() => scrollY)
    await bandMenu(page).evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }))
    await page.keyboard.press('Shift+Tab')
    await expect(bandMenu(page)).not.toBeFocused()
    await page.keyboard.press('Tab')
    await expect(bandMenu(page)).toBeFocused()
    await page.waitForTimeout(400)
    expect(await page.evaluate(() => scrollY)).toBe(y)
    await expect(bandName(page)).toHaveText('Cardio')
  })

  test('Edit plan’s bar is the band’s height, so the days’ row stays put as Edit plan opens and closes (W7, Q2 A)', async ({
    page,
  }) => {
    await openApp(page)
    /** The band's or the bar's foot, and the screen's days' row, in the window. */
    const measure = (id: string) =>
      page.evaluate((id) => {
        const screen = document.querySelector(`[data-planner-screen][data-tracker="${id}"]`)!
        const days = screen.querySelector('[role="columnheader"]')!.getBoundingClientRect()
        const title = screen.querySelector('h2')!.getBoundingClientRect()
        const top = document.documentElement.classList.contains('edit-screens')
          ? document.querySelector('[data-slot="bar"]')!.getBoundingClientRect()
          : document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect()
        return { head: top.height, days: days.y, title: title.y }
      }, id)
    for (const id of ['exercise', 'cardio', 'diet']) {
      if (id !== 'exercise') await goTo(page, id)
      const view = await measure(id)
      expect(view.head).toBeCloseTo(85, 0)
      await callUpBar(page)
      const edit = await measure(id)
      expect(edit.head, `${id}: the bar the band’s height`).toBeCloseTo(view.head, 0)
      expect(edit.title, `${id}: the title where it was`).toBeCloseTo(view.title, 0)
      expect(edit.days, `${id}: the days’ row where it was`).toBeCloseTo(view.days, 0)
      // Out by Save, pressed where it is (K371).
      const d = (await page.getByTestId('bar-done').boundingBox())!
      await page.mouse.click(d.x + d.width / 2, d.y + d.height / 2)
      await page.locator('html.planner-screens').waitFor()
      await settle(page)
      const back = await measure(id)
      expect(back.days, `${id}: the days’ row back where it was`).toBeCloseTo(view.days, 0)
    }
  })

  test('nothing appears under the last row on a click', async ({ page }) => {
    await openApp(page)
    const screen = page.locator('[data-planner-screen][data-tracker="exercise"]')
    const grid = (await screen.getByRole('grid').boundingBox())!
    const s = (await screen.boundingBox())!
    const controls = () => screen.locator('button:visible, a:visible').count()
    const before = await controls()
    // Under the grid's foot, clear of the arrow to the next screen.
    const y = (grid.y + grid.height + s.y + s.height) / 2 - 20
    expect(y).toBeGreaterThan(grid.y + grid.height)
    await page.mouse.click(grid.x + 40, y)
    await page.waitForTimeout(400)
    expect(await controls()).toBe(before)
    await expect(page.locator('[data-slot="blank-space"]')).toHaveCount(0)
    await expect(screen.getByRole('button', { name: 'Add exercise' })).toHaveCount(0)
  })
})

// A adds to the tracker on show (K346, K109): the sidebar's Add carries A, Ask C (K383), and
// A opens the new item page for the tracker the screen shows.
test.describe('the A key on a laptop, 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('opens the new item page for the tracker on show, "New food" on Food; C opens Ask (K346, K383)', async ({
    page,
  }) => {
    await openApp(page, { ask: true })
    await openSidebar(page)
    await expect(page.getByTestId('sidebar-add')).toHaveAttribute('aria-keyshortcuts', 'A')
    await expect(page.getByTestId('sidebar-ask')).toHaveAttribute('aria-keyshortcuts', 'C')
    await page.keyboard.press('Escape')
    await expect(sidebar(page)).toHaveCount(0)
    await page.keyboard.press('a')
    await expect(page).toHaveURL(/#\/new\/exercise$/)
    await expect(page.getByTestId('item-type')).toHaveText('New exercise')
    await closeActivity(page)
    await settle(page)
    await expect(page).not.toHaveURL(/#\/new/)
    await expect(bandMenu(page)).toBeFocused()
    await goTo(page, 'diet')
    await page.keyboard.press('a')
    await expect(page).toHaveURL(/#\/new\/diet$/)
    await expect(page.getByTestId('item-type')).toHaveText('New food')
    await expect(page).not.toHaveURL(/#\/ask/)
  })
})

test.describe('the A key on a short screen, 844×390', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

  test('opens the new item page for the screen showing most (K346, K284, K374)', async ({
    page,
  }) => {
    await openApp(page)
    await page.keyboard.press('a')
    await expect(page).toHaveURL(/#\/new\/exercise$/)
    await expect(page.getByTestId('item-type')).toHaveText('New exercise')
    await closeActivity(page)
    await settle(page)
    // Cardio's screen scrolled to the window's top: it shows most.
    await page
      .locator('section[data-planner-screen][data-tracker="cardio"]:not([inert], [inert] *)')
      .evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }))
    await settle(page)
    await page.keyboard.press('a')
    await expect(page).toHaveURL(/#\/new\/cardio$/)
  })
})

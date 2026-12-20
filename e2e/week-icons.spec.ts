// Work and Add by the week (W2, mockup 261217-week-header-icons, 1A; round 2, W7, mockup
// 261217-edit-plan-icons, Q1 A and Q2 A): Add (a plus, which opens the new item page) beside the
// edit toggle at the week band's left end, and the tracker on show's Work (an up-trend icon, a
// link to its Work page, or a programme's overview) alone at its right end; on a laptop 30px icons
// in 48px targets, and Edit plan's bar the band's height. They follow the tracker as the screens
// move; a food tracker has no Work and a programme tracker no Add. Nothing shows under the last
// row on a click any more (K236 retired). Round 3 (K336, mockup 261218-bar-and-empty-tracker):
// every icon in the band and the bar is an icon alone with its name in a Tooltip, or, with
// Settings › Labs' Names under the icons on, shows its name under it. Measured in a real layout.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { callUpBar, keyboardFocus, namesOn, openApp, settle } from './support'

const band = (page: Page) => page.locator('[data-slot="week-band"]')
const work = (page: Page) => band(page).locator('[data-slot="band-work"]')
const add = (page: Page) => band(page).locator('[data-slot="band-add"]')
const barOf = (page: Page) => page.locator('[data-slot="bar"]')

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
 * bubble inside the window (K336). `[label, shown]`: "Delete tracker, Strength" shows "Delete
 * tracker".
 */
async function expectTooltips(
  page: Page,
  within: Locator,
  controls: (readonly [string, string])[],
): Promise<void> {
  const width = page.viewportSize()!.width
  for (const [label, shown] of controls) {
    const control = within.getByRole(label === 'Work for Strength' ? 'link' : 'button', {
      name: label,
      exact: true,
    })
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

/** Moves to tracker `id`'s screen by its arrow, as a person does, and waits for it to rest. */
async function goTo(page: Page, id: string): Promise<void> {
  // The screen's own arrow, not its inert copy beyond an end (K100).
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

    test('the band: the edit toggle and + together at its left, Work alone at its right (W7, Q1 A, Q2 A)', async ({
      page,
    }) => {
      await openApp(page)
      const toggle = band(page).getByRole('button', { name: 'Edit plan' })
      const title = (await band(page).locator('h1').boundingBox())!
      await expect(work(page)).toHaveAttribute('aria-label', 'Work for Strength')
      await expect(work(page)).toHaveAttribute('href', '#/work/exercise')
      await expect(add(page)).toHaveAttribute('aria-label', 'Add exercise to Strength')
      const t = (await toggle.boundingBox())!
      const a = (await add(page).boundingBox())!
      const w = (await work(page).boundingBox())!
      // A laptop's are 30px icons in 48px targets; a phone's 26px in 44px.
      const [target, icon] = viewport.width > 1000 ? [48, 30] : [44, 26]
      for (const [name, at] of [
        ['the toggle', toggle],
        ['+', add(page)],
        ['Work', work(page)],
      ] as const) {
        const size = await at.evaluate((el) => {
          const r = el.getBoundingClientRect()
          return [r.width, r.height, el.querySelector('svg')!.getBoundingClientRect().width]
        })
        expect(size, name).toEqual([target, target, icon])
      }
      for (const box of [t, a, w])
        expect(Math.abs(box.y + box.height / 2 - (title.y + title.height / 2))).toBeLessThan(4)
      // The toggle, then + beside it, both before the title; Work after it, at the right end,
      // its right edge where the toggle's left edge is from the other side.
      expect(t.x + t.width).toBeLessThanOrEqual(a.x + 0.5)
      expect(a.x + a.width).toBeLessThanOrEqual(title.x + 0.5)
      expect(w.x).toBeGreaterThanOrEqual(title.x + title.width - 0.5)
      expect(Math.abs(viewport.width - (w.x + w.width) - t.x)).toBeLessThan(1)
      // The icons are in the toggle's colour.
      const ink = await toggle.evaluate((el) => getComputedStyle(el).color)
      await expect(work(page)).toHaveCSS('color', ink)
      await expect(add(page)).toHaveCSS('color', ink)
      // Icons alone, each named in a Tooltip by its short name (K336).
      for (const at of [toggle, add(page), work(page)]) await expect(at).toHaveText('')
      await expectTooltips(page, band(page), [
        ['Edit plan', 'Edit plan'],
        ['Add exercise to Strength', 'Add exercise'],
        ['Work for Strength', 'Work'],
      ])
    })

    test('every icon in the bar has a Tooltip with its name and keeps its accessible name, on the week and in Edit plan (K336)', async ({
      page,
    }) => {
      await openApp(page, { ask: true })
      const laptop = viewport.width > 1000
      const wide = laptop
        ? ([
            ['Print…', 'Print…'],
            ['Full screen', 'Full screen'],
          ] as const)
        : []
      // In their groups (K351): the pages', then the page's own.
      const actions = [
        ['Programmes', 'Programmes'],
        ['Ask', 'Ask'],
        ['Settings', 'Settings'],
        ...wide,
        ['Profile', 'Profile'],
      ] as const
      const arrows = [
        ['Previous week', 'Previous week'],
        ['Next week', 'Next week'],
      ] as const
      // On the week, the bar the keyboard floats over the band.
      await expectTooltips(page, barOf(page), [...arrows, ...actions])
      await page.keyboard.press('Escape')
      await callUpBar(page)
      await expectTooltips(page, barOf(page), [
        ['Edit plan', 'Edit plan'],
        ...arrows,
        ['Add tracker', 'Add tracker'],
        ['Delete tracker, Strength', 'Delete tracker'],
        ...actions,
      ])
      // No action shows its name: each is for a screen reader and the Tooltip.
      const shown = await barOf(page)
        .locator('[data-slot="bar-action"]:visible > span:not(.sr-only)')
        .count()
      expect(shown).toBe(0)
    })

    test('Edit plan’s bar: the pressed toggle where the band’s was, drawn as the band’s, its actions at the week’s size (W7, Q2 A, K315)', async ({
      page,
    }) => {
      await openApp(page)
      const bandToggle = band(page).getByRole('button', { name: 'Edit plan' })
      const before = (await bandToggle.boundingBox())!
      const look = await bandToggle.evaluate((el) => {
        const s = getComputedStyle(el)
        return [s.color, s.backgroundColor]
      })
      await callUpBar(page)
      const bar = page.locator('[data-slot="bar"]')
      const pressed = bar.getByRole('button', { name: 'Edit plan', pressed: true })
      const laptop = viewport.width > 1000
      const [target, icon] = laptop ? [48, 30] : [44, 26]
      const t = await pressed.evaluate((el) => {
        const r = el.getBoundingClientRect()
        return [r.x, r.y, r.width, r.height, el.querySelector('svg')!.getBoundingClientRect().width]
      })
      expect(t.slice(2)).toEqual([target, target, icon])
      // Pressed, but drawn as the band's: no ink square, the icon in ink-secondary (K315). The
      // pointer off it first: it is where the band's was pressed.
      await page.mouse.move(viewport.width / 2, viewport.height - 40)
      await expect(pressed).toHaveAttribute('aria-pressed', 'true')
      await expect(pressed).toHaveCSS('color', look[0]!)
      await expect(pressed).toHaveCSS('background-color', look[1]!)
      // On a laptop, at the bar's start, where the band's was: a press to open and a press to
      // close land in the same place.
      if (laptop) {
        expect(Math.abs(t[0]! - before.x), 'x').toBeLessThan(1)
        expect(Math.abs(t[1]! - before.y), 'y').toBeLessThan(1)
      }
      // Icons only (K336): each action the week's icon in at least the week's target, its name
      // for a screen reader and the Tooltip.
      const actions = await bar.locator('[data-slot="bar-action"]:visible').evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect()
          const i = el.querySelector('svg')!.getBoundingClientRect()
          return {
            name: el.textContent!.trim(),
            icon: i.width,
            width: r.width,
            height: r.height,
            inside: r.left >= 0 && r.right <= innerWidth,
            iconInside: i.left >= r.left && i.right <= r.right && i.top >= r.top,
            hidden: el.querySelector('span')!.classList.contains('sr-only'),
          }
        }),
      )
      expect(actions.length).toBeGreaterThanOrEqual(5)
      for (const a of actions) {
        expect([a.icon, a.inside, a.iconInside, a.hidden], a.name).toEqual([icon, true, true, true])
        expect(a.height, a.name).toBeCloseTo(target, 0)
        expect(a.width, a.name).toBeGreaterThanOrEqual(target - 0.5)
      }
      // Delete tracker among them, for the tracker on show, and no Add (K316, K318).
      await expect(bar.getByRole('button', { name: /^Add .* to / })).toHaveCount(0)
      await expect(bar.getByRole('button', { name: 'Delete tracker, Strength' })).toBeVisible()
    })

    test('with Names under the icons, the band and the bar show every name, the arrows none (K336)', async ({
      page,
    }) => {
      await openApp(page, { seed: namesOn })
      const laptop = viewport.width > 1000
      const [icon, text] = laptop ? [30, 14] : [26, 16]
      const toggle = band(page).getByRole('button', { name: 'Edit plan' })
      const ends = [
        [toggle, 'Edit plan'],
        [add(page), 'Add exercise'],
        [work(page), 'Work'],
      ] as const
      const title = (await band(page).locator('h1').boundingBox())!
      const ink = await toggle.evaluate((el) => getComputedStyle(el).color)
      for (const [at, name] of ends) {
        await expect(at).toHaveText(name)
        const look = await at.evaluate((el) => {
          const span = el.querySelector('span')!
          const s = span.getBoundingClientRect()
          const r = el.getBoundingClientRect()
          return {
            icon: el.querySelector('svg')!.getBoundingClientRect().width,
            size: parseFloat(getComputedStyle(span).fontSize),
            colour: getComputedStyle(span).color,
            uncut: span.scrollWidth <= Math.ceil(s.width) + 0.5,
            inside: s.left >= r.left - 0.5 && s.right <= r.right + 0.5,
          }
        })
        // The band's names take their icon's ink-secondary.
        expect(look, name).toEqual({ icon, size: text, colour: ink, uncut: true, inside: true })
        // No Tooltip: the name is on show.
        await at.focus()
        await page.waitForTimeout(100)
        await expect(page.getByRole('tooltip')).toHaveCount(0)
      }
      // The title keeps clear of the named ends.
      const t = (await toggle.boundingBox())!
      const a = (await add(page).boundingBox())!
      const w = (await work(page).boundingBox())!
      const now = (await band(page).locator('h1').boundingBox())!
      expect(a.x + a.width, 'the title after Add').toBeLessThanOrEqual(now.x + 0.5)
      expect(now.x + now.width, 'the title before Work').toBeLessThanOrEqual(w.x + 0.5)
      expect(Math.abs(now.y - title.y)).toBeLessThan(1)
      // In Edit plan, the toggle is the band's width, and every action shows its name in ink.
      await callUpBar(page)
      const bar = barOf(page)
      const pressed = bar.getByRole('button', { name: 'Edit plan', pressed: true })
      await expect(pressed).toHaveText('Edit plan')
      expect(Math.abs((await pressed.boundingBox())!.width - t.width)).toBeLessThan(1)
      const names = await bar.locator('[data-slot="bar-action"]:visible').evaluateAll((els) =>
        els.map((el) => {
          const span = el.querySelector('span')!
          const s = span.getBoundingClientRect()
          const r = el.getBoundingClientRect()
          return {
            name: span.textContent!.trim(),
            size: parseFloat(getComputedStyle(span).fontSize),
            hidden: span.classList.contains('sr-only'),
            uncut: span.scrollWidth <= Math.ceil(s.width) + 0.5,
            inside: s.left >= r.left - 0.5 && s.right <= r.right + 0.5 && r.right <= innerWidth,
          }
        }),
      )
      expect(names.length).toBeGreaterThanOrEqual(5)
      for (const n of names)
        expect(n, n.name).toEqual({ ...n, size: text, hidden: false, uncut: true, inside: true })
      const barInk = await bar
        .getByTestId('settings-button')
        .evaluate((el) => getComputedStyle(el.querySelector('span')!).color)
      expect(barInk, 'the bar’s names in ink').not.toBe(ink)
      // The arrows stay bare, their names in Tooltips.
      for (const name of ['Previous week', 'Next week']) {
        const arrow = bar.getByRole('button', { name, exact: true })
        await expect(arrow).toHaveText('')
        await focusOn(page, arrow)
        await expect(page.getByRole('tooltip')).toHaveText(name)
      }
    })

    test('the icons name and act on the tracker on show after moving to the next screen', async ({
      page,
    }) => {
      await openApp(page)
      await goTo(page, 'cardio')
      await expect(work(page)).toHaveAttribute('aria-label', 'Work for Cardio')
      await expect(add(page)).toHaveAttribute('aria-label', 'Add cardio to Cardio')
      const a = (await add(page).boundingBox())!
      await page.mouse.click(a.x + a.width / 2, a.y + a.height / 2)
      await expect(page).toHaveURL(/#\/new\/cardio$/)
      // The new item page is a sheet over the week (W8): its × closes it.
      await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
      await settle(page)
      // Back on Cardio, its Add named in the band.
      await expect(add(page)).toHaveAttribute('aria-label', 'Add cardio to Cardio')
      const w = (await work(page).boundingBox())!
      await page.mouse.click(w.x + w.width / 2, w.y + w.height / 2)
      await expect(page).toHaveURL(/#\/work\/cardio$/)
    })

    test('a food tracker has Add and no Work', async ({ page }) => {
      await openApp(page)
      await goTo(page, 'cardio')
      await goTo(page, 'diet')
      await expect(add(page)).toHaveAttribute('aria-label', 'Add food to Food')
      await expect(work(page)).toHaveCount(0)
    })
  })
}

test.describe('a phone upright, 390×844, a long week', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('the band’s title keeps clear of the toggle and the icons, at its size while it fits (K130)', async ({
    page,
  }) => {
    await openApp(page)
    const title = band(page).locator('h1')
    const clear = async () => {
      const t = (await title.boundingBox())!
      const toggle = (await band(page).getByRole('button', { name: 'Edit plan' }).boundingBox())!
      const w = (await work(page).boundingBox())!
      expect(t.x, 'after the toggle').toBeGreaterThanOrEqual(toggle.x + toggle.width - 0.5)
      expect(t.x + t.width, 'before Work').toBeLessThanOrEqual(w.x + 0.5)
      return parseFloat(await title.evaluate((h) => getComputedStyle(h).fontSize))
    }
    expect(await clear()).toBe(30)
    // Back to last year by the bar's arrow, in Edit plan: "22–28 September 2025" doesn't fit at
    // 30px, so it is a size smaller.
    await callUpBar(page)
    const back = page.getByRole('button', { name: 'Previous week' })
    for (let i = 0; i < 56; i++) await back.click()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await settle(page)
    await expect(title).toHaveText(/2025$/)
    expect(await clear()).toBeLessThan(30)
  })
})

test.describe('a laptop, 1280×800, with a mouse', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('back from the Work page, focus is on the band’s Work for that tracker (K291)', async ({
    page,
  }) => {
    await openApp(page)
    await goTo(page, 'cardio')
    await band(page)
      .getByRole('button', { name: 'Edit plan' })
      .evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }))
    // Tab from the toggle: +, then Work (W7, Q1 A).
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(work(page)).toHaveAttribute('aria-label', 'Work for Cardio')
    await expect(work(page)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#\/work\/cardio$/)
    await page.getByTestId('back-to-week').click()
    await settle(page)
    await expect(page.getByRole('link', { name: 'Work for Cardio' })).toBeFocused()
    await expect(page.getByTestId('work-link-cardio')).toBeFocused()
  })

  test('back from the new item page, by keyboard, focus is on the band’s Add for that tracker (K104, F7, W8)', async ({
    page,
  }) => {
    await openApp(page)
    for (const id of ['exercise', 'cardio']) {
      if (id !== 'exercise') await goTo(page, id)
      // Tab from the Edit plan toggle: Add, beside it (W7, Q1 A).
      await band(page)
        .getByRole('button', { name: 'Edit plan' })
        .evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }))
      await page.keyboard.press('Tab')
      await expect(page.getByTestId(`band-add-${id}`)).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(new RegExp(`#/new/${id}$`))
      // Closed by the modal's ×, the way back now (K319): focused, then Enter.
      await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).focus()
      await page.keyboard.press('Enter')
      await settle(page)
      await expect(page).not.toHaveURL(/#\/new/)
      const active = await page.evaluate(() => {
        const el = document.activeElement
        return {
          testid: el?.getAttribute('data-testid') ?? null,
          inBand: !!el?.closest('[data-slot="week-band"]'),
          tag: el?.tagName,
        }
      })
      expect(active, `focus after Back, on ${id}`).toEqual({
        testid: `band-add-${id}`,
        inBand: true,
        tag: 'BUTTON',
      })
    }
  })

  test('Tab through the band’s controls leaves the page on the tracker on show', async ({
    page,
  }) => {
    await openApp(page)
    await goTo(page, 'cardio')
    const y = await page.evaluate(() => scrollY)
    await band(page)
      .getByRole('button', { name: 'Edit plan' })
      .evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }))
    await page.keyboard.press('Tab')
    await expect(add(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(work(page)).toBeFocused()
    await page.waitForTimeout(400)
    expect(await page.evaluate(() => scrollY)).toBe(y)
    await expect(add(page)).toHaveAttribute('aria-label', 'Add cardio to Cardio')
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
      const pressed = page.locator('[data-slot="bar"] [data-slot="edit-toggle"]')
      const p = (await pressed.boundingBox())!
      await page.mouse.click(p.x + p.width / 2, p.y + p.height / 2)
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

// K317 at a phone's width (K336): Edit plan's six actions (Add tracker, Delete tracker, Settings,
// Programmes, Ask, Profile) keep one line, icons only, so the bar is a line shorter than with
// names; with Names under the icons they take two lines, and no name is cut.
test.describe('a phone upright, 390×844, Edit plan’s bar with Ask on', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  for (const named of [false, true]) {
    test(`${named ? 'with names, two lines of actions' : 'icons only, one line of actions'} (K317, K336)`, async ({
      page,
    }) => {
      await openApp(page, { ask: true, seed: named ? namesOn : undefined })
      await callUpBar(page)
      const bar = barOf(page)
      const actions = bar.locator('[data-slot="bar-action"]:visible')
      await expect(actions).toHaveCount(6)
      const boxes = await actions.evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect()
          const span = el.querySelector('span')!
          return {
            top: Math.round(r.top),
            left: r.left,
            right: r.right,
            uncut: span.classList.contains('sr-only') || span.scrollWidth <= span.clientWidth + 0.5,
          }
        }),
      )
      const lines = new Set(boxes.map((b) => b.top)).size
      const height = (await bar.boundingBox())!.height
      test.info().annotations.push({
        type: 'measured',
        description: `390×844 ${named ? 'names' : 'icons'}: ${lines} line(s), bar ${height}px`,
      })
      expect(lines).toBe(named ? 2 : 1)
      for (const b of boxes) {
        expect(b.left).toBeGreaterThanOrEqual(0)
        expect(b.right).toBeLessThanOrEqual(390)
        expect(b.uncut).toBe(true)
      }
      await expect(page.locator('[data-slot="bar"]')).toBeVisible()
    })
  }
})

// A adds to the tracker on show (K346, K109): the band's + and a short screen's title-line + carry
// A, Ask has none, and the key opens the new item page for the tracker the screen shows.
test.describe('the A key on a laptop, 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('opens the new item page for the tracker on show, "New food" on Food, and Ask has no key (K346)', async ({
    page,
  }) => {
    await openApp(page, { ask: true })
    await expect(add(page)).toHaveAttribute('aria-keyshortcuts', 'A')
    await expect(page.getByTestId('ask-button')).not.toHaveAttribute('aria-keyshortcuts', /.*/)
    await page.keyboard.press('a')
    await expect(page).toHaveURL(/#\/new\/exercise$/)
    await expect(page.getByTestId('item-type')).toHaveText('New exercise')
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
    await settle(page)
    await expect(page).not.toHaveURL(/#\/new/)
    await expect(page.getByTestId('band-add-exercise')).toBeFocused()
    await goTo(page, 'diet')
    await page.keyboard.press('a')
    await expect(page).toHaveURL(/#\/new\/diet$/)
    await expect(page.getByTestId('item-type')).toHaveText('New food')
    await expect(page).not.toHaveURL(/#\/ask/)
  })
})

test.describe('the A key on a short screen, 844×390', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

  test('presses the title line’s + of the screen showing most (K346, K284)', async ({ page }) => {
    await openApp(page)
    await expect(page.getByTestId('line-add-exercise').first()).toHaveAttribute(
      'aria-keyshortcuts',
      'A',
    )
    await page.keyboard.press('a')
    await expect(page).toHaveURL(/#\/new\/exercise$/)
    await expect(page.getByTestId('item-type')).toHaveText('New exercise')
  })
})

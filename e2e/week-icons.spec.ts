// Work and Add by the week (W2, mockup 261217-week-header-icons, 1A; round 2, W7, mockup
// 261217-edit-plan-icons, Q1 A and Q2 A): Add (a plus, which opens the new item page) beside the
// edit toggle at the week band's left end, and the tracker on show's Work (an up-trend icon, a
// link to its Work page, or a programme's overview) alone at its right end; on a laptop 30px icons
// in 48px targets, and Edit plan's bar the band's height. They follow the tracker as the screens
// move; a food tracker has no Work and a programme tracker no Add. Nothing shows under the last
// row on a click any more (K236 retired). Measured in a real layout.
import { expect, test, type Page } from '@playwright/test'
import { callUpBar, openApp, settle } from './support'

const band = (page: Page) => page.locator('[data-slot="week-band"]')
const work = (page: Page) => band(page).locator('[data-slot="band-work"]')
const add = (page: Page) => band(page).locator('[data-slot="band-add"]')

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
      const actions = await bar
        .locator('[data-slot="bar-action"]:visible')
        .evaluateAll((els) =>
          els.map((el) => [
            el.querySelector('svg')!.getBoundingClientRect().width,
            parseFloat(getComputedStyle(el.querySelector('span')!).fontSize),
          ]),
        )
      expect(actions.length).toBeGreaterThanOrEqual(5)
      for (const a of actions) expect(a).toEqual(laptop ? [30, 14] : [26, 16])
      // Delete tracker among them, for the tracker on show, and no Add (K316, K318), and every
      // action whole inside the window, its name uncut.
      await expect(bar.getByRole('button', { name: /^Add .* to / })).toHaveCount(0)
      await expect(bar.getByRole('button', { name: 'Delete tracker, Strength' })).toBeVisible()
      const fit = await bar.locator('[data-slot="bar-action"]:visible').evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect()
          const name = el.querySelector('span')!
          return {
            name: name.textContent!.trim(),
            inside: r.left >= 0 && r.right <= innerWidth,
            uncut: name.scrollWidth <= Math.ceil(name.getBoundingClientRect().width) + 0.5,
            nameInside:
              name.getBoundingClientRect().left >= r.left - 0.5 &&
              name.getBoundingClientRect().right <= r.right + 0.5,
          }
        }),
      )
      for (const f of fit)
        expect(f, f.name).toEqual({ ...f, inside: true, uncut: true, nameInside: true })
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

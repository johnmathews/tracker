// One modal on a laptop (W13, mockup 261217-modals-and-fields, Q1 C amended, Q2 A and Q3 A): an
// activity's page, a new activity and New tracker open as a centred modal over the dimmed view,
// 960u wide and the window's height less 48u above and below (New tracker as tall as it needs).
// Escape, × and Back close each one, back to the view it came from, with focus on what opened it:
// an activity's name, or the Menu whose sidebar opened a new activity or New tracker (K369, K373).
// The activity's sections flow into two columns, each label beside its value. A phone keeps its
// full-screen page, with the label column; New tracker stays a page there, its list under the
// form. Measured in a real layout.
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  THEMES,
  callUpBar,
  expectNoAxeViolations,
  expectNoSidewaysScroll,
  openApp,
  pickInSidebar,
  servePlainWork,
  settle,
} from './support'

const modal = (page: Page) => page.getByRole('dialog')
const grid = (page: Page) => page.getByTestId('exercise-grid')
const nameOf = (page: Page, name: string) => grid(page).getByRole('link', { name, exact: true })
const box = async (l: Locator) => (await l.boundingBox())!

/** The middle of a box, up and down. */
const midY = (b: { y: number; height: number }) => b.y + b.height / 2

/** Focus's place: its test id, or its href for a link with none. */
function focused(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const el = document.activeElement
    return el?.getAttribute('data-testid') ?? el?.getAttribute('href') ?? el?.tagName ?? null
  })
}

/** Opens Push-ups' page from its name, its Work served. */
async function openPushUps(page: Page): Promise<void> {
  await servePlainWork(page)
  await nameOf(page, 'Push-ups').click()
  await expect(page).toHaveURL(/#\/item\/exercise\/pu$/)
  await expect(modal(page)).toBeVisible()
  await settle(page)
}

for (const [width, height] of [
  [1280, 800],
  [1440, 900],
] as const) {
  test.describe(`a laptop, ${width}×${height}`, () => {
    test.use({ viewport: { width, height } })
    const u = Math.min(width / 1280, height / 800)

    test('an activity’s page is a modal: 960u wide, centred, as tall as its content, over the dimmed week', async ({
      page,
    }) => {
      await openApp(page)
      await openPushUps(page)
      await expect(modal(page)).toHaveAttribute('aria-modal', 'true')
      await expect(modal(page)).toHaveAccessibleName('Exercise')
      const m = await box(modal(page))
      expect(Math.abs(m.width - 960 * u)).toBeLessThan(2)
      expect(Math.abs(m.x - (width - m.width) / 2)).toBeLessThan(2)
      // As tall as what it holds (K330), up to the window's height less 48u at each end; centred.
      expect(m.height).toBeLessThanOrEqual(height - 96 * u + 1)
      expect(Math.abs(midY(m) - height / 2)).toBeLessThan(2)
      // The scrim dims the week behind: the system's, 40%.
      const scrim = page.locator('[data-slot="page-dialog-scrim"]')
      await expect(scrim).toHaveCSS('opacity', '0.4')
      // The kind heads it at the left, the name under it, a line under the head, and no × on a
      // laptop (K404). Options is at the foot's start (K385).
      const head = modal(page).locator('[data-slot="page-dialog-head"]')
      const kind = await box(head.locator('[data-slot="page-dialog-title"]'))
      const name = await box(head.getByRole('heading', { level: 1, name: 'Push-ups' }))
      await expect(modal(page).getByRole('button', { name: 'Close' })).toHaveCount(0)
      const arrange = await box(modal(page).getByRole('button', { name: 'Options' }))
      expect(kind.x).toBeLessThan(m.x + 48 * u)
      expect(Math.abs(name.x - kind.x)).toBeLessThan(2)
      expect(name.y).toBeGreaterThan(kind.y + kind.height - 1)
      const save = await box(modal(page).getByTestId('item-save-button'))
      expect(Math.abs(midY(arrange) - midY(save))).toBeLessThan(1)
      expect(arrange.x).toBeLessThan(m.x + 48 * u)
      await expect(head).toHaveCSS('border-bottom-width', '1px')
      await expect(modal(page).getByRole('heading', { level: 1, name: 'Push-ups' })).toBeFocused()
    })

    test('the plan’s numbers are boxes; each other label sits beside its value, the controls too', async ({
      page,
    }) => {
      await openApp(page)
      await openPushUps(page)
      const plan = modal(page).getByTestId('item-plan')
      // The boxes (K406): a box for each number, each under its label.
      const table = plan.locator('[data-slot="plan-boxes"]')
      await expect(table.locator('[data-slot="plan-box-label"]')).toHaveText([
        'Sets',
        'Reps',
        'Times a week',
      ])
      for (const [name, field] of [
        ['Sets', 'sets'],
        ['Reps', 'reps'],
        ['Times a week', 'target'],
      ] as const) {
        const th = await box(
          table.locator('[data-slot="plan-box-label"]').filter({ hasText: name }),
        )
        // The box, not its number: the number sits inside the box's padding.
        const input = await box(
          table.locator('[data-slot="plan-box"]', {
            has: page.locator(`input[data-field="${field}"]`),
          }),
        )
        expect(input.y, name).toBeGreaterThan(th.y + th.height - 2)
        expect(Math.abs(input.x - th.x), name).toBeLessThan(2)
        await expect(table.getByRole('textbox', { name })).toHaveCount(1)
      }
      const pairs: [string, Locator][] = [
        ['Measure', plan.locator('[data-field="measure"] [role="group"]')],
        ['Sides', plan.locator('[data-field="sides"] [role="group"]')],
        ['Weight', plan.locator('[data-field="weight-mode"] [role="group"]')],
      ]
      const labelXs: number[] = []
      const valueXs: number[] = []
      for (const [name, value] of pairs) {
        const label = await box(plan.getByText(name, { exact: true }).first())
        const v = await box(value)
        expect(Math.abs(midY(label) - midY(v)), name).toBeLessThan(6)
        expect(v.x, name).toBeGreaterThan(label.x + label.width)
        labelXs.push(label.x)
        valueXs.push(v.x)
      }
      // The labels line up, and so do the values, 112u plus the 12u gap to the right (K330).
      for (const x of labelXs) expect(Math.abs(x - labelXs[0]!)).toBeLessThan(1)
      for (const x of valueXs) expect(Math.abs(x - valueXs[0]!)).toBeLessThan(1)
      expect(Math.abs(valueXs[0]! - labelXs[0]! - 124 * u)).toBeLessThan(2)
      // The group in the head, right after the name with no label (K407); the details beside
      // their labels.
      const head = modal(page).locator('[data-slot="page-dialog-head"]')
      const nm = await box(head.locator('h1'))
      const gw = await box(head.getByTestId('item-group-words'))
      expect(gw.x).toBeGreaterThan(nm.x + nm.width)
      expect(gw.x - (nm.x + nm.width)).toBeLessThan(20 * u)
      const details = modal(page).getByTestId('item-details')
      for (const name of ['Equipment', 'Muscle groups', 'Link']) {
        const l = await box(details.getByText(name, { exact: true }))
        const i = await box(details.getByRole('textbox', { name }))
        expect(Math.abs(midY(l) - midY(i)), name).toBeLessThan(6)
        expect(i.x).toBeGreaterThan(l.x + l.width)
      }
    })

    test('two columns: the plan at the left; Notes, Details and Recent weeks at the right; Charts under both; Remove in the foot', async ({
      page,
    }) => {
      await openApp(page)
      await openPushUps(page)
      const m = await box(modal(page))
      const plan = modal(page).getByTestId('item-plan')
      const p = await box(plan)
      const work = await box(modal(page).getByTestId('activity-work'))
      // Remove then Save at the foot's right end, under the body (K332, K377).
      const remove = await box(modal(page).getByTestId('item-remove-button'))
      const body = await box(modal(page).locator('[data-slot="page-dialog-body"]'))
      const save = await box(modal(page).getByTestId('item-save-button'))
      expect(save.x).toBeGreaterThan(remove.x + remove.width)
      expect(m.x + m.width - (save.x + save.width)).toBeLessThan(20)
      expect(remove.y).toBeGreaterThanOrEqual(body.y + body.height - 1)
      const notes = await box(modal(page).getByTestId('item-notes'))
      const details = await box(modal(page).getByTestId('item-details'))
      const weeks = await box(modal(page).getByTestId('item-weeks'))
      expect(Math.abs(notes.y - p.y)).toBeLessThan(1)
      for (const b of [notes, details, weeks]) {
        expect(b.x).toBeGreaterThan(p.x + p.width - 1)
        expect(Math.abs(b.x - notes.x)).toBeLessThan(1)
      }
      expect(details.y).toBeGreaterThan(notes.y + notes.height - 1)
      expect(weeks.y).toBeGreaterThan(details.y + details.height - 1)
      // The charts end the page, across both columns (K507).
      const charts = await box(modal(page).getByTestId('item-charts'))
      expect(Math.abs(charts.x - p.x)).toBeLessThan(1)
      expect(Math.abs(charts.x + charts.width - (notes.x + notes.width))).toBeLessThan(1)
      expect(charts.y).toBeGreaterThan(Math.max(p.y + p.height, weeks.y + weeks.height) - 1)
      // Nothing sticks out of the modal's sides.
      for (const b of [notes, details, weeks, remove, work])
        expect(b.x + b.width).toBeLessThanOrEqual(m.x + m.width)
      // The body scrolls inside when it must; the head stays put.
      const head = await box(modal(page).locator('[data-slot="page-dialog-head"]'))
      await modal(page)
        .locator('[data-slot="page-dialog-body"]')
        .evaluate((b) => (b.scrollTop = 400))
      expect(await box(modal(page).locator('[data-slot="page-dialog-head"]'))).toEqual(head)
    })
  })
}

test.describe('a laptop, 1280×800, closing', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('Escape closes an activity’s page, focus back on its name', async ({ page }) => {
    await openApp(page)
    await openPushUps(page)
    await page.keyboard.press('Escape')
    await expect(modal(page)).toHaveCount(0)
    await expect(page).not.toHaveURL(/#\/item/)
    await settle(page)
    await expect(nameOf(page, 'Push-ups')).toBeFocused()
  })

  test('Save closes it, and so does the browser’s Back', async ({ page }) => {
    await openApp(page)
    await openPushUps(page)
    await modal(page).getByTestId('item-save-button').click()
    await expect(modal(page)).toHaveCount(0)
    await settle(page)
    await expect(nameOf(page, 'Push-ups')).toBeFocused()
    await nameOf(page, 'Push-ups').click()
    await expect(modal(page)).toBeVisible()
    await page.goBack()
    await expect(modal(page)).toHaveCount(0)
    await expect(page).not.toHaveURL(/#\/item/)
    await expect(nameOf(page, 'Push-ups')).toBeVisible()
  })

  test('a press on the dimmed week closes it, and marks nothing', async ({ page }) => {
    await openApp(page)
    const marks = () => grid(page).locator('[aria-pressed="true"]').count()
    const before = await marks()
    await openPushUps(page)
    await page.mouse.click(60, 400)
    await expect(modal(page)).toHaveCount(0)
    await settle(page)
    expect(await marks()).toBe(before)
  })

  test('the new-activity modal: the sidebar’s Add opens it, the plan at the left beside Notes; Escape goes back to Menu', async ({
    page,
  }) => {
    await openApp(page)
    await pickInSidebar(page, 'sidebar-add')
    await expect(page).toHaveURL(/#\/new\/exercise$/)
    await expect(modal(page)).toHaveAccessibleName('New exercise')
    await settle(page)
    const m = await box(modal(page))
    expect(Math.abs(m.width - 960)).toBeLessThan(2)
    const plan = await box(modal(page).getByTestId('item-plan'))
    const notes = await box(modal(page).getByTestId('item-notes'))
    expect(Math.abs(plan.y - notes.y)).toBeLessThan(1)
    expect(notes.x).toBeGreaterThan(plan.x + plan.width - 1)
    // Measure fits beside its label in the left column.
    const measure = modal(page).getByTestId('item-plan').locator('[data-field="measure"]')
    const ml = await box(measure.locator('[data-slot="segmented-control-label"]'))
    const mg = await box(measure.locator('[role="group"]'))
    expect(Math.abs(midY(ml) - midY(mg))).toBeLessThan(6)
    await expect(modal(page).getByRole('textbox', { name: 'Name', exact: true })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(modal(page)).toHaveCount(0)
    await settle(page)
    expect(await focused(page)).toBe('band-sidebar-toggle')
  })

  test('New tracker is a modal over Edit plan: your trackers at its left, the new one filling in as it is named', async ({
    page,
  }) => {
    await openApp(page)
    await callUpBar(page)
    await pickInSidebar(page, 'sidebar-new-tracker')
    await expect(page).toHaveURL(/#\/new-tracker$/)
    await expect(modal(page)).toHaveAccessibleName('New tracker')
    await settle(page)
    // Edit plan stays on behind it.
    await expect(page.locator('html.edit-screens')).toHaveCount(1)
    const m = await box(modal(page))
    expect(Math.abs(m.width - 960)).toBeLessThan(2)
    expect(Math.abs(m.x - 160)).toBeLessThan(2)
    const list = modal(page).getByTestId('new-tracker-list')
    const name = modal(page).getByRole('textbox', { name: 'Name' })
    await expect(name).toBeFocused()
    const l = await box(list)
    const n = await box(name)
    expect(l.x + l.width).toBeLessThan(n.x)
    expect(Math.abs(l.width - 264)).toBeLessThan(2)
    await expect(list.locator('li').first()).toContainText('Strength')
    await page.keyboard.type('Climbing')
    await modal(page)
      .getByRole('group', { name: 'Kind' })
      .getByRole('button', { name: 'Mobility' })
      .click()
    await expect(list.getByTestId('new-tracker-fresh')).toHaveText(/Climbing\s*Mobility · new/)
    // Cancel and Add tracker at the foot.
    const foot = modal(page).locator('[data-slot="page-dialog-foot"]')
    await expect(foot.getByRole('button')).toHaveText(['Cancel', 'Add tracker'])
    await page.keyboard.press('Escape')
    await expect(modal(page)).toHaveCount(0)
    await expect(page).not.toHaveURL(/#\/new-tracker/)
    await expect(page.locator('html.edit-screens')).toHaveCount(1)
    await settle(page)
    expect(await focused(page)).toBe('bar-sidebar-toggle')
  })

  test('New tracker’s Add tracker adds it, and the modal goes', async ({ page }) => {
    await openApp(page)
    await pickInSidebar(page, 'sidebar-new-tracker')
    await expect(modal(page)).toBeVisible()
    await page.keyboard.type('Climbing')
    await modal(page).getByTestId('new-tracker-add').click()
    await expect(modal(page)).toHaveCount(0)
    // The week rests on it: the band names it, and its screen's heading is there.
    await expect(page.getByTestId('band-name')).toHaveText('Climbing')
    await expect(page.getByRole('heading', { level: 2, name: 'Climbing' })).toHaveCount(1)
  })
})

test.describe('a phone upright, 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('an activity’s page covers the screen, the plan’s rows and choices under their labels', async ({
    page,
  }) => {
    await openApp(page)
    await servePlainWork(page)
    await nameOf(page, 'Push-ups').tap()
    await expect(modal(page)).toBeVisible()
    await settle(page)
    expect(await box(modal(page))).toEqual({ x: 0, y: 0, width: 390, height: 844 })
    // The kind over the name, in the page, as before.
    await expect(modal(page).getByTestId('item-type')).toBeVisible()
    await expect(modal(page).locator('[data-slot="page-dialog-title"]')).not.toBeInViewport()
    const plan = modal(page).getByTestId('item-plan')
    // The numbers' rows under its heading, the width of the screen less its margins (K348).
    const rows = await box(plan.getByTestId('plan-rows'))
    expect(rows.x + rows.width).toBeLessThanOrEqual(390 - 16)
    // Sides and Weight under their labels too, as Measure (K330): a phone has no label column.
    for (const field of ['measure', 'sides', 'weight-mode']) {
      const l = await box(
        plan.locator(`[data-field="${field}"] [data-slot="segmented-control-label"]`),
      )
      const g = await box(plan.locator(`[data-field="${field}"] [role="group"]`))
      expect(g.y, field).toBeGreaterThan(l.y + l.height - 1)
    }
    // One column: Notes under the plan.
    const notes = await box(modal(page).getByTestId('item-notes'))
    expect(notes.x).toBeLessThan(40)
    await expectNoSidewaysScroll(page)
  })

  test('closing an activity’s page on the last tracker puts focus back on its name, not on the copy of it above the first', async ({
    page,
  }) => {
    await openApp(page)
    await servePlainWork(page)
    // The page resting on the last tracker, whose copy sits above the first (K100).
    const last = await page.evaluate(() => {
      const screens = document.querySelectorAll<HTMLElement>('[data-planner-screen]')
      const screen = screens[screens.length - 1]!
      const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect()
      window.scrollTo({
        top: screen.getBoundingClientRect().top + scrollY - band.height,
        behavior: 'instant',
      })
      return screen.dataset.tracker!
    })
    await settle(page)
    expect(await page.locator('[data-snap-copy] [data-slot="item-link"]').count()).toBeGreaterThan(
      0,
    )
    const name = page
      .locator(`[data-planner-screen][data-tracker="${last}"] [data-slot="item-link"]`)
      .first()
    await name.tap()
    await expect(modal(page)).toBeVisible()
    await settle(page)
    await page.keyboard.press('Escape')
    await expect(modal(page)).toHaveCount(0)
    await expect(name).toBeFocused()
  })

  test('New tracker stays a page, the list under the form; Escape goes back', async ({ page }) => {
    await openApp(page)
    await pickInSidebar(page, 'sidebar-new-tracker')
    await expect(page).toHaveURL(/#\/new-tracker$/)
    await expect(page.getByTestId('new-tracker-page')).toBeVisible()
    await expect(modal(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: 'New tracker' })).toBeVisible()
    const form = await box(page.getByRole('textbox', { name: 'Name' }))
    const list = await box(page.getByTestId('new-tracker-list'))
    expect(list.y).toBeGreaterThan(form.y + form.height)
    await expectNoSidewaysScroll(page)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('new-tracker-page')).toHaveCount(0)
    await expect(page).not.toHaveURL(/#\/new-tracker/)
  })
})

test.describe('the modals pass axe', () => {
  for (const theme of THEMES) {
    test(`an activity’s page, 1280×800, ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await openApp(page, { theme })
      await openPushUps(page)
      await expectNoAxeViolations(page)
    })

    test(`a new activity, 1280×800, ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await openApp(page, { theme })
      await page.goto('/#/new/exercise')
      await expect(modal(page)).toBeVisible()
      await settle(page)
      await expectNoAxeViolations(page)
    })

    test(`New tracker with a name typed, 1280×800, ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await openApp(page, { theme })
      await pickInSidebar(page, 'sidebar-new-tracker')
      await expect(modal(page)).toBeVisible()
      await page.keyboard.type('Climbing')
      await settle(page)
      await expectNoAxeViolations(page)
    })
  }
})

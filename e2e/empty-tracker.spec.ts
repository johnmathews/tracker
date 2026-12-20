// An empty tracker's Add (W9, K338, mockup 261218-bar-and-empty-tracker, Q3 B): a tracker with no
// rows shows one quiet row under its day names, "+ Add exercise" (or "Add food"), on the week and
// in Edit plan. One press opens the new item page, and cancelling it puts focus back on the row's
// button. The row spans the grid, so it never changes the name column, and folded it sits under
// the day names inside the grid.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { callUpBar, openApp, settle } from './support'

/** Where the tests run: a laptop's week and Edit plan, a short screen, a phone and an iPad upright. */
const SIZES = [
  { name: 'a laptop, 1440×900', width: 1440, height: 900, touch: false },
  { name: 'a short screen, 844×390', width: 844, height: 390, touch: true },
  { name: 'a phone upright, 390×844', width: 390, height: 844, touch: true },
  { name: 'an iPad upright, 820×1180', width: 820, height: 1180, touch: true },
] as const

/** Edit plan on, as a pointer does, where the bar is out of sight until it opens (callUpBar). */
async function enterEditPlan(page: Page): Promise<void> {
  if (page.viewportSize()!.height > 540) return callUpBar(page)
  // A short screen has no band: the toggle is on each tracker's own line.
  await page
    .locator('section[data-tracker="exercise"]')
    .getByRole('button', { name: 'Edit plan' })
    .tap()
  await expect(page.locator('html.edit-screens')).toHaveCount(1)
  await settle(page)
}

/** Edit plan off, by its key (K91). */
async function leaveEditPlan(page: Page): Promise<void> {
  await page.keyboard.press('e')
  await expect(page.locator('html.edit-screens')).toHaveCount(0)
  await settle(page)
}

/**
 * Adds a tracker through Add tracker in Edit plan's bar, whichever way New tracker opens (a modal
 * on a laptop, a page folded), and gives its id: the last screen's. The bar may be out of sight on
 * a short screen, so the call goes through its key, which opens the same dialog.
 */
async function addTracker(page: Page, name: string, kind: string): Promise<string> {
  const { height } = page.viewportSize()!
  // A short screen's bar stays out of sight until a week's title brings it down (2A, K284). Not
  // in a screen's inert copy beyond an end (K100), the first in the page on a touch screen.
  if (height <= 540)
    await page.locator('[data-slot="bar-pull"]:visible:not([inert] *)').first().tap()
  await page.getByTestId('add-tracker-button').first().click()
  // A modal on a laptop, a page folded (K322).
  await page
    .getByRole('dialog', { name: 'New tracker' })
    .or(page.getByRole('heading', { level: 1, name: 'New tracker' }))
    .waitFor()
  await page.getByRole('textbox', { name: 'Name' }).fill(name)
  await page.getByRole('group', { name: 'Kind' }).getByRole('button', { name: kind }).click()
  await page.getByTestId('new-tracker-add').click()
  await page.getByTestId('new-tracker-page').waitFor({ state: 'detached' })
  await settle(page)
  return (await page.locator('[data-planner-screen]').last().getAttribute('data-tracker'))!
}

const emptyAdd = (page: Page, id: string): Locator =>
  page.locator(`section[data-tracker="${id}"] [data-testid="empty-add"]:not([inert] *)`)

/** The first track of a grid's column template, in px (the name column). */
function nameTrack(grid: Locator): Promise<number> {
  return grid.evaluate((el) => parseFloat(getComputedStyle(el).gridTemplateColumns.split(' ')[0]!))
}

for (const { name, width, height, touch } of SIZES) {
  test.describe(name, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

    for (const where of ['Edit plan', 'the week'] as const) {
      test(`a new tracker in ${where}: one press on Add opens the new item page, Back returns focus to it`, async ({
        page,
      }) => {
        await openApp(page)
        await enterEditPlan(page)
        const id = await addTracker(page, 'Upper body', 'Strength')
        if (where === 'the week') await leaveEditPlan(page)

        const add = emptyAdd(page, id)
        await add.scrollIntoViewIfNeeded()
        await expect(add).toBeVisible()
        await expect(add).toHaveText('Add exercise')
        await expect(add).toHaveAccessibleName('Add exercise to Upper body')
        // A 44px target, at least, in ink-secondary.
        const box = (await add.boundingBox())!
        expect(box.height).toBeGreaterThanOrEqual(43.9)
        await expect(add).toHaveCSS('color', await secondaryInk(page))

        await add.click()
        await expect(page.getByTestId('new-item-page')).toBeVisible()
        await page.goBack()
        await expect(page.getByTestId('new-item-page')).toHaveCount(0)
        await settle(page)
        await expect(add).toBeFocused()

        // Keyboard: the button is the grid's one tab stop, and Enter opens the page too.
        await page.keyboard.press('Enter')
        await expect(page.getByTestId('new-item-page')).toBeVisible()
        await page.goBack()
        await expect(add).toBeFocused()
      })
    }

    test('a food tracker says "Add food", and a programme tracker shows no row', async ({
      page,
    }) => {
      await openApp(page)
      await enterEditPlan(page)
      const id = await addTracker(page, 'Snacks', 'Food')
      const add = emptyAdd(page, id)
      await add.scrollIntoViewIfNeeded()
      await expect(add).toHaveText('Add food')
      await expect(add).toHaveAccessibleName('Add food to Snacks')
      // Strength has rows: no empty row there.
      await expect(emptyAdd(page, 'exercise')).toHaveCount(0)
    })

    test('the row sits in the grid, under the day names, and the name column is as it was without it', async ({
      page,
    }) => {
      await openApp(page)
      await enterEditPlan(page)
      const id = await addTracker(page, 'Upper body', 'Strength')
      const add = emptyAdd(page, id)
      await add.scrollIntoViewIfNeeded()
      const grid = page.locator(`[data-testid="${id}-grid"]:not([inert] *)`)
      const gridBox = (await grid.boundingBox())!
      const heads = grid.locator('[data-testid="day-head"]')
      const headBottom = (await heads.first().boundingBox())!
      const addBox = (await add.boundingBox())!
      // Inside the grid, under the first row of day names. The button's tile reaches 10px past the
      // grid's edge, so its words start where a row's name does.
      expect(addBox.x).toBeGreaterThanOrEqual(gridBox.x - 11)
      expect(addBox.x + addBox.width).toBeLessThanOrEqual(gridBox.x + gridBox.width + 1)
      expect(addBox.y).toBeGreaterThan(headBottom.y + headBottom.height - 1)
      // Left-aligned: the button's words start in the first 15% of the grid, where a name would.
      expect(addBox.x - gridBox.x).toBeLessThan(gridBox.width * 0.15)

      // The name column: unfolded, the grid's least (320u) however long the button's words, so the
      // days stand where a short list's do; folded there is none, only the seven days.
      const columns = await grid.evaluate((el) =>
        getComputedStyle(el).gridTemplateColumns.split(' '),
      )
      if (columns.length === 7) {
        expect(addBox.width).toBeLessThan(gridBox.width)
      } else {
        const floor = await grid.evaluate((el) => {
          const probe = document.createElement('div')
          probe.style.width = 'var(--grid-name-w)'
          el.append(probe)
          const px = probe.getBoundingClientRect().width
          probe.remove()
          return px
        })
        expect(await nameTrack(grid)).toBeCloseTo(floor, 0)
        await add.evaluate(
          (el) => (el.lastChild!.textContent = 'Add an exercise to this tracker, please, now'),
        )
        expect(await nameTrack(grid)).toBeCloseTo(floor, 0)
      }
      // And the page doesn't scroll sideways.
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
    })
  })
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

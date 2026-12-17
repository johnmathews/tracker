// The compact activity modal (K326 to K331, mockup 261217-compact-activity-modal): a new exercise
// and Squats with its Work and eight recent weeks fit a 1280 × 800 window with no scrolling; the
// three section looks; contrast measured where axe can't (text on a tile, a met count in ink); the
// two lists of Arrange sections by keyboard; and the phone's sheet at 390 × 844.
import { expect, test, type Page } from '@playwright/test'
import {
  THEMES,
  expectNoAxeViolations,
  expectNoSidewaysScroll,
  openApp,
  settle,
  type MockState,
  type Theme,
} from './support'

/** Where screenshots go when SHOTS names a folder (for a look by eye; nothing compares them). */
const SHOTS = process.env.SHOTS

const LOOKS = ['tiles', 'dividers', 'bands'] as const
type Look = (typeof LOOKS)[number]

/** The eight Mondays up to this one (the e2e's today is Wed 21 Oct 2026). */
const MONDAYS = [
  '2026-08-31',
  '2026-09-07',
  '2026-09-14',
  '2026-09-21',
  '2026-09-28',
  '2026-10-05',
  '2026-10-12',
  '2026-10-19',
]
const G = 'great'
const _ = null
/** Squats' marks, oldest week first: the goal (four a week) met in five of the seven before. */
const MARKS: (string | null)[][] = [
  [G, G, _, G, _, G, _],
  [G, _, G, _, G, _, _],
  [_, G, G, _, G, G, _],
  [G, G, _, G, G, _, _],
  [G, _, G, _, G, _, _],
  [G, G, _, G, _, G, _],
  [G, _, G, G, _, G, _],
  [G, G, G, _, _, _, _],
]
const NOTES =
  'Feet shoulder-width apart, the kettlebell held at the chest. Elbows inside the knees at the bottom, then drive up through the heels.'

/** Squats as the mockup drew it: 3 × 15 at 16 kg four times a week, its notes, eight weeks. */
function squats(look: Look) {
  return (s: MockState) => {
    // The mock's exercise tracker, read as the Section it is, so any week can be keyed.
    const ex = s.exercise as unknown as {
      plans: Record<string, Record<string, unknown>[]>
      log: Record<string, Record<string, (string | null)[]>>
      details: Record<string, Record<string, unknown>>
      detailRevs: Record<string, Record<string, number>>
    }
    const today = ex.plans['2026-10-19']!
    Object.assign(
      today.find((it) => it.id === 'sq')!,
      { sets: 3, reps: 15, weight: 16, target: 4 },
    )
    MONDAYS.forEach((monday, i) => {
      ex.plans[monday] = today.map((it) => ({ ...it }))
      ;(ex.log[monday] ??= {}).sq = MARKS[i]!
    })
    ex.details.sq = { [MONDAYS[0]!]: { notes: NOTES, fields: { equipment: 'Kettlebell' } } }
    ex.detailRevs.sq = { [MONDAYS[0]!]: 1 }
    s.settings = { sectionLook: look } as unknown as MockState['settings']
  }
}

/** Squats' work, as `GET /api/trackers/exercise/work` sends it (K289). */
const WORK = {
  total: null,
  activities: [
    {
      key: 'sq',
      name: 'Squats',
      measure: 'reps',
      unit: 'reps',
      weeks: MONDAYS.map((monday, i) => ({
        monday,
        programmeWeeks: [],
        planned: 180,
        done: [180, 165, 180, 180, 135, 180, 150, 135][i]!,
      })),
    },
  ],
}

async function open(page: Page, look: Look, theme: Theme = 'dark'): Promise<void> {
  await openApp(page, { theme, seed: squats(look) })
  // After openApp's own routes, so this one answers first.
  await page.route('**/api/trackers/exercise/work**', (route) => route.fulfill({ json: WORK }))
}

const dialog = (page: Page) => page.locator('[data-slot="page-dialog"]')

async function openSquats(page: Page): Promise<void> {
  await page.getByTestId('exercise-grid').getByRole('link', { name: 'Squats', exact: true }).click()
  await expect(page.getByTestId('item-page')).toBeVisible()
  await expect(page.getByTestId('activity-work')).toBeVisible()
  await expect(page.getByTestId('recent-week')).toHaveCount(8)
  await page.evaluate(() => document.fonts.ready)
  await settle(page)
}

async function openNew(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Add exercise to Strength' }).first().click()
  await expect(page.getByTestId('new-item-page')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await settle(page)
}

/**
 * What the modal's content needs, as the mockup's Fit table measured it: the panel as drawn, with
 * its body at its whole height rather than the part that shows; and the most the window gives it.
 */
function measure(page: Page): Promise<{ need: number; avail: number; scrolls: boolean }> {
  return page.evaluate(() => {
    const dlg = document.querySelector<HTMLElement>('[data-slot="page-dialog"]')!
    const body = dlg.querySelector<HTMLElement>('[data-slot="page-dialog-body"]')!
    const u = Math.min(Math.max(Math.min(innerWidth / 1280, innerHeight / 800), 0.75), 1.6)
    return {
      need: Math.round(dlg.offsetHeight - body.clientHeight + body.scrollHeight),
      avail: Math.round(innerHeight - 2 * 48 * u),
      scrolls: body.scrollHeight > body.clientHeight,
    }
  })
}

async function shot(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` })
}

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

/** An element's computed style, picked by a selector inside the modal. */
function style(page: Page, selector: string, prop: string, pseudo?: string): Promise<string> {
  return page.evaluate(
    ([sel, p, ps]) => {
      const el = document.querySelector(`[data-slot="page-dialog"] ${sel}`)
      if (!el) throw new Error(`${sel} not found`)
      return getComputedStyle(el, ps ?? null).getPropertyValue(p)
    },
    [selector, prop, pseudo] as const,
  )
}

test.describe('on a laptop, 1280 × 800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('a new exercise and Squats with its Work and eight weeks fit with no scrolling, in tiles (K330)', async ({
    page,
  }, info) => {
    await open(page, 'tiles')
    await openSquats(page)
    const item = await measure(page)
    await shot(page, 'laptop-dark-tiles-item')
    await page.keyboard.press('Escape')
    await settle(page)
    await openNew(page)
    const fresh = await measure(page)
    await shot(page, 'laptop-dark-tiles-new')
    info.annotations.push({
      type: 'fit',
      description: `tiles: new ${fresh.need}px, Squats ${item.need}px, of ${item.avail}px`,
    })
    console.log(`fit tiles: new ${fresh.need} Squats ${item.need} of ${item.avail}`)
    expect(item.avail).toBe(704)
    expect(item.need).toBeLessThanOrEqual(item.avail)
    expect(item.scrolls).toBe(false)
    expect(fresh.need).toBeLessThanOrEqual(fresh.avail)
    expect(fresh.scrolls).toBe(false)
  })

  for (const look of ['dividers', 'bands'] as const) {
    test(`measures the fit in ${look} too`, async ({ page }, info) => {
      await open(page, look)
      await openSquats(page)
      const item = await measure(page)
      await shot(page, `laptop-dark-${look}-item`)
      await page.keyboard.press('Escape')
      await settle(page)
      await openNew(page)
      const fresh = await measure(page)
      info.annotations.push({
        type: 'fit',
        description: `${look}: new ${fresh.need}px, Squats ${item.need}px, of ${item.avail}px`,
      })
      console.log(`fit ${look}: new ${fresh.need} Squats ${item.need} of ${item.avail}`)
      // Dividers and bands take less height than tiles (the mockup's Fit table).
      expect(item.need).toBeLessThanOrEqual(item.avail)
      expect(fresh.need).toBeLessThanOrEqual(fresh.avail)
    })
  }

  test('the head holds the kind, the name and Group; the plan is a table; Remove sits under the plan', async ({
    page,
  }) => {
    await open(page, 'tiles')
    await openSquats(page)
    const head = dialog(page).locator('[data-slot="page-dialog-head"]')
    await expect(head.getByRole('heading', { level: 1, name: 'Squats' })).toBeFocused()
    await expect(head.locator('[data-slot="page-dialog-title"]')).toBeVisible()
    await expect(head.getByRole('combobox', { name: 'Group' })).toBeVisible()
    // The name under the kind, Group beside the name.
    const kind = (await head.locator('[data-slot="page-dialog-title"]').boundingBox())!
    const name = (await head.getByRole('heading', { level: 1 }).boundingBox())!
    const group = (await head.getByText('Group', { exact: true }).boundingBox())!
    expect(name.y).toBeGreaterThan(kind.y)
    expect(group.x).toBeGreaterThan(name.x + name.width)
    // Two columns: the plan at the left, Notes, Details and Recent weeks at the right.
    const plan = (await page.getByTestId('item-plan').boundingBox())!
    for (const id of ['item-notes', 'item-details', 'item-weeks']) {
      const box = (await page.getByTestId(id).boundingBox())!
      expect(box.x).toBeGreaterThan(plan.x + plan.width)
    }
    const remove = (await page.getByTestId('item-remove').boundingBox())!
    expect(Math.abs(remove.x - plan.x)).toBeLessThan(2)
    expect(remove.y).toBeGreaterThan(plan.y + plan.height)
    // The numbers' table: headings over one row of boxes.
    const table = page.locator('[data-slot="plan-table"]')
    await expect(table.getByRole('columnheader')).toHaveText(['Sets', 'Reps', 'Times a week'])
    await expect(table.getByRole('textbox', { name: 'Sets' })).toHaveValue('3')
    await expect(table.getByRole('textbox', { name: 'Reps' })).toHaveValue('15')
    await expect(table.getByRole('textbox', { name: 'Times a week' })).toHaveValue('4')
    // The kg box right after In kg, at a control's height, "kg" inside it.
    const inKg = (await page.getByRole('button', { name: 'In kg' }).boundingBox())!
    const kg = (await page.locator('[data-slot="kg-field"]').boundingBox())!
    expect(kg.x).toBeGreaterThan(inKg.x + inKg.width)
    expect(kg.x - (inKg.x + inKg.width)).toBeLessThan(16)
    expect(Math.abs(kg.y + kg.height / 2 - (inKg.y + inKg.height / 2))).toBeLessThan(2)
    expect(Math.round(kg.height)).toBe(36)
    await expect(page.getByRole('textbox', { name: 'Weight in kg' })).toHaveValue('16')
    // One body size: "Add to a group" as every other value.
    const sizes = await page.evaluate(() =>
      [
        '[data-slot="group-field-input"]',
        '[data-slot="plan-table-input"]',
        '[data-field="equipment"]',
        '[data-slot="notes-editor-input"]',
      ].map((s) => getComputedStyle(document.querySelector(s)!).fontSize),
    )
    expect(sizes).toEqual(['16px', '16px', '16px', '16px'])
    // Details' words are never cut.
    const cut = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLInputElement>('[data-testid="item-details"] input')].some(
        (i) => i.scrollWidth > i.clientWidth,
      ),
    )
    expect(cut).toBe(false)
    await expectNoAxeViolations(page)
  })

  test('draws each of the three looks as the mockup did (K326)', async ({ page }) => {
    for (const look of LOOKS) {
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await open(page, look)
      await openSquats(page)
      await expect(dialog(page)).toHaveAttribute('data-section-look', look)
      await expect(page.getByTestId('item-page')).toHaveAttribute('data-section-look', look)
      const tile = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--tile').trim(),
      )
      const fill = await style(page, '[data-testid="item-notes"]', 'background-color')
      const head = await style(page, '[data-testid="item-notes"] > h2', 'background-color')
      const after = await style(
        page,
        '[data-testid="item-notes"] > h2',
        'border-top-style',
        '::after',
      )
      const between = await style(
        page,
        '[data-slot="item-column"] + [data-slot="item-column"]',
        'border-left-width',
      )
      if (look === 'tiles') {
        expect(fill).not.toBe('rgba(0, 0, 0, 0)')
        expect(await style(page, '[data-testid="item-notes"]', 'border-top-width')).toBe('1px')
        expect(head).toBe('rgba(0, 0, 0, 0)')
      } else if (look === 'dividers') {
        expect(fill).toBe('rgba(0, 0, 0, 0)')
        expect(after).toBe('solid')
        expect(between).toBe('1px')
      } else {
        expect(fill).toBe('rgba(0, 0, 0, 0)')
        expect(head).not.toBe('rgba(0, 0, 0, 0)')
        expect(between).toBe('0px')
      }
      expect(tile).not.toBe('')
      await shot(page, `laptop-dark-${look}-look`)
      await page.goto('about:blank')
    }
  })

  for (const theme of THEMES) {
    test(`measures the text on tiles in ${theme}: words, hints, boxes and a met count in ink (K326)`, async ({
      page,
    }) => {
      await open(page, 'tiles', theme)
      await openSquats(page)
      const tile = await style(page, '[data-testid="item-details"]', 'background-color')
      const panel = await style(page, '[data-slot="plan-table"]', 'background-color')
      // Words and hints on a tile.
      expect(
        contrast(await style(page, '[data-testid="item-details"] h2', 'color'), tile),
      ).toBeGreaterThanOrEqual(4.5)
      const hint = await style(page, '[data-field="works"]', 'color', '::placeholder')
      expect(contrast(hint, tile)).toBeGreaterThanOrEqual(4.5)
      // A box's edge on a tile, a number and "kg" in their boxes.
      const edge = await style(page, '[data-slot="plan-table"]', 'border-top-color')
      expect(contrast(edge, tile)).toBeGreaterThanOrEqual(3)
      expect(
        contrast(await style(page, '[data-field="sets"]', 'color'), panel),
      ).toBeGreaterThanOrEqual(4.5)
      const kgBox = await style(page, '[data-slot="kg-field"]', 'background-color')
      const kg = await style(page, '[data-slot="kg-field"] > span', 'color')
      expect(contrast(kg, kgBox)).toBeGreaterThanOrEqual(4.5)
      // A chosen segment.
      const on = '[data-field="weight-mode"] [data-state="on"]'
      expect(
        contrast(await style(page, on, 'color'), await style(page, on, 'background-color')),
      ).toBeGreaterThanOrEqual(4.5)
      // A met week's count: ink on the tile, its underline the pen.
      const met = '[data-testid="recent-week-count"][data-met]'
      const ink = await page.evaluate(() => {
        const probe = document.createElement('span')
        probe.style.color = 'var(--ink)'
        document.querySelector('[data-slot="page-dialog"]')!.append(probe)
        const c = getComputedStyle(probe).color
        probe.remove()
        return c
      })
      expect(await style(page, met, 'color')).toBe(ink)
      expect(contrast(await style(page, met, 'color'), tile)).toBeGreaterThanOrEqual(4.5)
      const pen = await page.evaluate(() => {
        const probe = document.createElement('span')
        probe.style.color = 'var(--pen)'
        document.querySelector('[data-slot="page-dialog"]')!.append(probe)
        const c = getComputedStyle(probe).color
        probe.remove()
        return c
      })
      expect(await style(page, met, 'text-decoration-color')).toBe(pen)
      expect(contrast(pen, tile)).toBeGreaterThanOrEqual(3)
      await shot(page, `laptop-${theme}-tiles-item`)
    })
  }

  test('keeps the text ratios in dividers and bands, in dark (the dividers themselves are decorative)', async ({
    page,
  }) => {
    for (const look of ['dividers', 'bands'] as const) {
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await open(page, look, 'dark')
      await openSquats(page)
      const panel = await style(page, '[data-slot="plan-table"]', 'background-color')
      const band =
        look === 'bands'
          ? await style(page, '[data-testid="item-details"] > h2', 'background-color')
          : panel
      expect(
        contrast(await style(page, '[data-testid="item-details"] > h2', 'color'), band),
      ).toBeGreaterThanOrEqual(4.5)
      const hint = await style(page, '[data-field="works"]', 'color', '::placeholder')
      expect(contrast(hint, panel)).toBeGreaterThanOrEqual(4.5)
      // The pen on the panel stays the met count's colour, as on the week.
      const met = '[data-testid="recent-week-count"][data-met]'
      expect(contrast(await style(page, met, 'color'), panel)).toBeGreaterThanOrEqual(4.5)
      await page.goto('about:blank')
    }
  })

  test('arranges the two columns as two lists by keyboard (K327)', async ({ page }) => {
    await open(page, 'tiles')
    await openSquats(page)
    const arrange = page.getByTestId('item-arrange')
    await arrange.focus()
    await page.keyboard.press('Enter')
    await expect(arrange).toHaveText('Done')
    const lists = page.locator('[data-slot="item-arrange-list"]')
    await expect(page.getByRole('group', { name: 'Left column, top to bottom' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Right column, top to bottom' })).toBeVisible()
    const listed = () =>
      lists.evaluateAll((els) =>
        els.map((l) => [...l.querySelectorAll('h2')].map((h) => h.textContent!.trim())),
      )
    expect(await listed()).toEqual([['This week’s plan'], ['Notes', 'Details', 'Recent weeks']])
    // Side by side.
    const [left, right] = [(await lists.nth(0).boundingBox())!, (await lists.nth(1).boundingBox())!]
    expect(Math.abs(left.y - right.y)).toBeLessThan(2)
    expect(right.x).toBeGreaterThan(left.x + left.width)
    // Notes across to the left, by Enter; focus goes with it.
    await page.getByRole('button', { name: 'Move Notes to the left column' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Move Notes to the right column' })).toBeFocused()
    expect(await listed()).toEqual([
      ['This week’s plan', 'Notes'],
      ['Details', 'Recent weeks'],
    ])
    // Up in its column, by Space; then at the top, its Move up is at an end.
    await page.getByRole('button', { name: 'Move Notes up' }).focus()
    await page.keyboard.press(' ')
    expect((await listed())[0]).toEqual(['Notes', 'This week’s plan'])
    await expect(page.getByRole('button', { name: 'Move Notes down' })).toBeFocused()
    await expect(page.getByRole('button', { name: 'Move Notes up' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    // Recent weeks down at the bottom of its column does nothing.
    await page.getByRole('button', { name: 'Move Recent weeks down' }).focus()
    await page.keyboard.press('Enter')
    expect((await listed())[1]).toEqual(['Details', 'Recent weeks'])
    await shot(page, 'laptop-dark-tiles-arrange')
    // Escape leaves arranging; the page shows the columns as arranged.
    await page.keyboard.press('Escape')
    await expect(arrange).toHaveText('Arrange sections')
    await expect(arrange).toBeFocused()
    const notes = (await page.getByTestId('item-notes').boundingBox())!
    const plan = (await page.getByTestId('item-plan').boundingBox())!
    const details = (await page.getByTestId('item-details').boundingBox())!
    expect(Math.abs(notes.x - plan.x)).toBeLessThan(2)
    expect(plan.y).toBeGreaterThan(notes.y)
    expect(details.x).toBeGreaterThan(plan.x + plan.width)
    // Put it back, so the next look starts from the default.
    await arrange.click()
    await page.getByRole('button', { name: 'Move Notes to the right column' }).click()
    await page.getByRole('button', { name: 'Move Notes up' }).click()
    await page.getByRole('button', { name: 'Move Notes up' }).click()
  })
})

test.describe('on a phone, 390 × 844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('covers the screen: the kind and name lead it, one column, the choices under their labels (K327, K330)', async ({
    page,
  }) => {
    await open(page, 'tiles', 'dark')
    await openSquats(page)
    const sheet = dialog(page)
    await expect(sheet).toHaveAttribute('data-section-look', 'tiles')
    const box = (await sheet.boundingBox())!
    expect(box).toMatchObject({ x: 0, y: 0, width: 390, height: 844 })
    // The head keeps Arrange sections and ×; the kind and the name lead the body.
    const head = sheet.locator('[data-slot="page-dialog-head"]')
    await expect(head.getByRole('heading', { level: 1 })).toHaveCount(0)
    const body = sheet.locator('[data-slot="page-dialog-body"]')
    await expect(body.getByRole('heading', { level: 1, name: 'Squats' })).toBeVisible()
    await expect(body.getByTestId('item-type')).toHaveText('Exercise')
    await expect(body.getByRole('combobox', { name: 'Group' })).toBeVisible()
    // One column, in the order, Remove last.
    const order = await page
      .locator('[data-slot="item-column"] > [data-testid]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
    expect(order).toEqual(['item-plan', 'item-notes', 'item-details', 'item-weeks', 'item-remove'])
    // Measure's label over its segments; Weight's box on In kg's line, 44px tall.
    const measureLabel = (await page.getByText('Measure', { exact: true }).boundingBox())!
    const reps = (await page.getByRole('button', { name: 'Reps', exact: true }).boundingBox())!
    expect(reps.y).toBeGreaterThan(measureLabel.y + measureLabel.height - 1)
    const inKg = (await page.getByRole('button', { name: 'In kg' }).boundingBox())!
    const kg = (await page.locator('[data-slot="kg-field"]').boundingBox())!
    expect(Math.abs(kg.y - inKg.y)).toBeLessThan(4)
    expect(Math.round(kg.height)).toBe(44)
    await expectNoSidewaysScroll(page)
    await shot(page, 'phone-dark-tiles-item')
    // Arrange sections stays one list, with no move across.
    await page.getByTestId('item-arrange').click()
    await expect(page.locator('[data-slot="item-arrange-list"]')).toHaveCount(1)
    await expect(page.locator('[data-move="across"]')).toHaveCount(0)
    await expectNoSidewaysScroll(page)
    await shot(page, 'phone-dark-tiles-arrange')
    await expectNoAxeViolations(page)
  })

  test('a new exercise’s sheet: the name leads it, the table and the choices fit the width', async ({
    page,
  }) => {
    await open(page, 'tiles', 'light')
    await openNew(page)
    const body = dialog(page).locator('[data-slot="page-dialog-body"]')
    await expect(body.getByRole('textbox', { name: 'Name' })).toBeFocused()
    await expect(body.getByRole('table')).toBeVisible()
    await expectNoSidewaysScroll(page)
    await shot(page, 'phone-light-tiles-new')
  })
})

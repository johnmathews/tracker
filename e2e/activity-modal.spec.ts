// The compact activity modal (K326 to K331, mockup 261217-compact-activity-modal): a new exercise
// and Squats with its Work and eight recent weeks fit a 1280 × 800 window with no scrolling; the
// three section looks; contrast measured where axe can't (text on a tile, a met count in ink, and
// Remove's error-ink on its pale red fill, K333); Options' tiles by keyboard (K334);
// the foot's Add another and Remove (K332, mockup 261218-activity-modal), two activities added
// from the keyboard alone; and the phone's sheet at 390 × 844. On a phone at 320, 375 and 390 the
// plan's numbers are rows, each label beside a short box, for every kind, and nothing runs past
// the plan's tile (K348); the controls are 36px with a 44px touch area (K349; mockup
// 261219-phone-plan-fields).
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  THEMES,
  expectNoAxeViolations,
  expectNoSidewaysScroll,
  fakeKeyboard,
  keyboard,
  keyboardFocus,
  openApp,
  overflowInside,
  pickInSidebar,
  settle,
  touchArea,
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

async function open(
  page: Page,
  look: Look,
  theme: Theme = 'dark',
  more: Parameters<typeof openApp>[1] = {},
): Promise<void> {
  await openApp(page, { theme, seed: squats(look), ...more })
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

/** A new exercise for Strength, from the sidebar's Add (K369), as the band's + opened it before. */
async function openNew(page: Page): Promise<void> {
  await pickInSidebar(page, 'sidebar-add')
  await expect(page.getByTestId('new-item-page')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await settle(page)
}

/**
 * What the modal's content needs, as the mockup's Fit table measured it: the panel as drawn, with
 * its body at its whole height rather than the part that shows; and the most the window gives it.
 */
function measure(
  page: Page,
): Promise<{ need: number; avail: number; scrolls: boolean; foot: number; charts: number }> {
  return page.evaluate(() => {
    const dlg = document.querySelector<HTMLElement>('[data-slot="page-dialog"]')!
    const body = dlg.querySelector<HTMLElement>('[data-slot="page-dialog-body"]')!
    const foot = dlg.querySelector<HTMLElement>('[data-slot="page-dialog-foot"]')
    const u = Math.min(Math.max(Math.min(innerWidth / 1280, innerHeight / 800), 0.75), 1.6)
    // Charts and the gap over it (K507): what ends the page, under the rest.
    const charts = dlg.querySelector<HTMLElement>('[data-testid="item-charts"]')
    const above = charts?.previousElementSibling?.getBoundingClientRect().bottom ?? 0
    return {
      charts: charts ? Math.round(charts.getBoundingClientRect().bottom - above) : 0,
      need: Math.round(dlg.offsetHeight - body.clientHeight + body.scrollHeight),
      avail: Math.round(innerHeight - 2 * 48 * u),
      scrolls: body.scrollHeight > body.clientHeight,
      foot: Math.round(foot?.offsetHeight ?? 0),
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

  test('a new exercise fits with no scrolling, and Squats with its eight weeks but for the foot and its Charts, in tiles (K330, K332, K507)', async ({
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
    console.log(
      `fit tiles: new ${fresh.need} Squats ${item.need} (foot ${item.foot}) of ${item.avail}`,
    )
    expect(item.avail).toBe(704)
    // The foot (K332) costs its height, as the mockup 261218-activity-modal measured: Squats' head
    // and sections still fit. Its Charts are under them, a scroll away (K507).
    expect(item.charts).toBeGreaterThan(0)
    expect(item.foot).toBeGreaterThan(0)
    expect(item.need - item.foot - item.charts).toBeLessThanOrEqual(item.avail)
    // A new exercise has Save alone in its foot (K377), and no Recent weeks: it fits.
    expect(fresh.foot).toBeGreaterThan(0)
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
      // Dividers and bands take less height than tiles (the mockup's Fit table). With the foot
      // (K332) Squats comes within a few pixels of the window on a Mac, and Linux's fonts differ,
      // so the foot's height is left out here as in tiles, and Charts, a scroll away (K507).
      expect(item.need - item.foot - item.charts).toBeLessThanOrEqual(item.avail)
      expect(fresh.need).toBeLessThanOrEqual(fresh.avail)
    })
  }

  test('the head holds the kind, the name and Group; the plan is a row of boxes; Options starts the foot, Remove and Save end it', async ({
    page,
  }) => {
    await open(page, 'tiles')
    await openSquats(page)
    const head = dialog(page).locator('[data-slot="page-dialog-head"]')
    await expect(head.getByRole('heading', { level: 1, name: 'Squats' })).toBeFocused()
    await expect(head.locator('[data-slot="page-dialog-title"]')).toBeVisible()
    await expect(head.getByRole('combobox', { name: 'Group' })).toBeVisible()
    // The name under the kind, and the group right after the name, with no label (K407).
    const kind = (await head.locator('[data-slot="page-dialog-title"]').boundingBox())!
    const name = (await head.getByRole('heading', { level: 1 }).boundingBox())!
    const group = (await head.getByTestId('item-group-words').boundingBox())!
    expect(name.y).toBeGreaterThan(kind.y)
    expect(group.x).toBeGreaterThan(name.x + name.width)
    // Two columns: the plan at the left, Notes, Details and Recent weeks at the right.
    const plan = (await page.getByTestId('item-plan').boundingBox())!
    for (const id of ['item-notes', 'item-details', 'item-weeks']) {
      const box = (await page.getByTestId(id).boundingBox())!
      expect(box.x).toBeGreaterThan(plan.x + plan.width)
    }
    // Save at the foot's right end, under the body, the modal's bottom right, Remove beside it
    // (K332, K377).
    const modal = (await dialog(page).boundingBox())!
    const body = (await dialog(page).locator('[data-slot="page-dialog-body"]').boundingBox())!
    const del = (await page.getByTestId('item-remove-button').boundingBox())!
    await expect(page.getByTestId('item-remove-button')).toHaveText('Remove')
    expect(del.y).toBeGreaterThanOrEqual(body.y + body.height)
    const save = (await page.getByTestId('item-save-button').boundingBox())!
    expect(save.x - (del.x + del.width)).toBeCloseTo(12, 0)
    expect([save.y, save.height]).toEqual([del.y, del.height])
    expect(modal.x + modal.width - (save.x + save.width)).toBeLessThan(20)
    expect(modal.y + modal.height - (del.y + del.height)).toBeLessThan(20)
    expect(Math.round(del.height)).toBe(36)
    // Options at the foot's other end, on their line, its icon on the head's text's line (K385).
    const options = (await page.getByTestId('item-arrange').boundingBox())!
    expect(Math.abs(options.y + options.height / 2 - (del.y + del.height / 2))).toBeLessThan(1)
    const list = (await page.getByTestId('item-arrange').locator('svg').boundingBox())!
    expect(Math.abs(list.x - kind.x)).toBeLessThan(4)
    // No × on a laptop (K404), and the foot's buttons are not the head's: it holds no button.
    await expect(head.getByRole('button')).toHaveCount(0)
    await expect(page.getByTestId('item-another')).toHaveCount(0)
    // The numbers: a box each with its label over it (K406); a laptop never has the phone's rows.
    await expect(page.locator('[data-slot="plan-row"]')).toHaveCount(0)
    const boxes = page.locator('[data-slot="plan-boxes"]')
    await expect(boxes.locator('[data-slot="plan-box-label"]')).toHaveText([
      'Sets',
      'Reps',
      'Times a week',
    ])
    await expect(boxes.getByRole('textbox', { name: 'Sets' })).toHaveValue('3')
    await expect(boxes.getByRole('textbox', { name: 'Reps' })).toHaveValue('15')
    await expect(boxes.getByRole('textbox', { name: 'Times a week' })).toHaveValue('4')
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
        '[data-slot="plan-box-input"]',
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
      // Notes' heading line holds Show in the week (K335): the band runs behind the line, and the
      // divider runs from the heading to the switch.
      const line = '[data-testid="item-notes"] > [data-slot="item-section-head"]'
      const head = await style(page, line, 'background-color')
      const after = await style(page, `${line} > h2`, 'border-top-style', '::after')
      // The line is as tall as a plain heading, so Notes stands level with the plan's heading.
      const [plan, notes] = await Promise.all([
        dialog(page).locator('[data-testid="item-plan"] > h2').boundingBox(),
        dialog(page).locator(line).boundingBox(),
      ])
      expect(Math.abs(plan!.y - notes!.y)).toBeLessThan(1)
      expect(Math.abs(plan!.height - notes!.height)).toBeLessThan(1)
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
      const panel = await style(page, '[data-slot="plan-box"]', 'background-color')
      // Words and hints on a tile.
      expect(
        contrast(await style(page, '[data-testid="item-details"] h2', 'color'), tile),
      ).toBeGreaterThanOrEqual(4.5)
      const hint = await style(page, '[data-field="works"]', 'color', '::placeholder')
      expect(contrast(hint, tile)).toBeGreaterThanOrEqual(4.5)
      // A box's edge on a tile, a number and "kg" in their boxes.
      const edge = await style(page, '[data-slot="plan-box"]', 'border-top-color')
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
      const panel = await style(page, '[data-slot="plan-box"]', 'background-color')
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

  test('arranges the two columns’ tiles by keyboard (K327, K334)', async ({ page }) => {
    await open(page, 'tiles')
    await openSquats(page)
    const arrange = page.getByTestId('item-arrange')
    await arrange.focus()
    await page.keyboard.press('Enter')
    await expect(arrange).toHaveText('Done')
    const cols = page.locator('[data-slot="item-column"]')
    const listed = () =>
      cols.evaluateAll((els) =>
        els.map((l) => [...l.querySelectorAll('section h2')].map((h) => h.textContent!.trim())),
      )
    expect(await listed()).toEqual([['This week’s plan'], ['Notes', 'Details', 'Recent weeks']])
    // Side by side.
    const [left, right] = [(await cols.nth(0).boundingBox())!, (await cols.nth(1).boundingBox())!]
    expect(Math.abs(left.y - right.y)).toBeLessThan(2)
    expect(right.x).toBeGreaterThan(left.x + left.width)
    // Notes across to the left by its grip, keeping its place at the top; then down under the
    // plan, and back up. Focus stays on the grip.
    const grip = page.getByRole('button', { name: 'Move Notes' })
    await grip.focus()
    await page.keyboard.press(' ')
    await page.keyboard.press('ArrowLeft')
    await expect(grip).toBeFocused()
    await expect.poll(listed).toEqual([
      ['Notes', 'This week’s plan'],
      ['Details', 'Recent weeks'],
    ])
    await page.keyboard.press('ArrowDown')
    await expect.poll(async () => (await listed())[0]).toEqual(['This week’s plan', 'Notes'])
    await page.keyboard.press('ArrowUp')
    await expect.poll(async () => (await listed())[0]).toEqual(['Notes', 'This week’s plan'])
    // At the top of its column, Up says where it is and moves nothing.
    await page.keyboard.press('ArrowUp')
    await expect(page.getByTestId('item-arrange-said')).toHaveText(
      'Notes, 1 of 2 in the left column.',
    )
    await page.keyboard.press(' ')
    await shot(page, 'laptop-dark-tiles-arrange')
    // Escape leaves arranging; the page shows the columns as arranged.
    await page.keyboard.press('Escape')
    await expect(arrange).toHaveText('Options')
    await expect(arrange).toBeFocused()
    // The last key's slide ends first.
    await settle(page)
    const notes = (await page.getByTestId('item-notes').boundingBox())!
    const plan = (await page.getByTestId('item-plan').boundingBox())!
    const details = (await page.getByTestId('item-details').boundingBox())!
    expect(Math.abs(notes.x - plan.x)).toBeLessThan(2)
    expect(plan.y).toBeGreaterThan(notes.y)
    expect(details.x).toBeGreaterThan(plan.x + plan.width)
  })
})

/** Remove's fill under its words: the danger Button's own background, opaque (K333). */
async function deleteColours(page: Page): Promise<{ ink: string; fill: string }> {
  return page.getByTestId('item-remove-button').evaluate((el) => {
    const cs = getComputedStyle(el)
    return { ink: cs.color, fill: cs.backgroundColor }
  })
}

test.describe('the foot: Add another and Remove (K332, K333)', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('adds two activities with Enter, Enter, a name and Enter, no mouse; neither shows Recent weeks or Work', async ({
    page,
  }) => {
    await open(page, 'tiles', 'light')
    await openNew(page)
    const name = () => dialog(page).getByRole('textbox', { name: 'Name', exact: true })
    await expect(name()).toBeFocused()
    // Options and Save alone in the foot until the name adds it (K377, K385).
    await expect(page.getByTestId('item-foot').getByRole('button')).toHaveText(['Options', 'Save'])
    await page.keyboard.type('Goblet squats')
    await page.keyboard.press('Enter')
    const another = page.getByTestId('item-another')
    await expect(another).toBeFocused()
    await expect(page).toHaveURL(/#\/item\/exercise\//)
    // Options, then Add another, Remove and Save at the foot's right end (K377, K385).
    const foot = dialog(page).locator('[data-slot="page-dialog-foot"]')
    await expect(foot.getByRole('button')).toHaveText(['Options', 'Add another', 'Remove', 'Save'])
    // A new activity has no marks and no work: no Recent weeks, no Work (K332).
    await expect(page.getByTestId('item-weeks')).toHaveCount(0)
    await expect(page.getByTestId('activity-work')).toHaveCount(0)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#\/new\/exercise$/)
    await expect(page.getByTestId('new-item-page')).toBeVisible()
    await expect(name()).toBeFocused()
    await expect(name()).toHaveText('')
    await expect(page.getByTestId('item-foot').getByRole('button')).toHaveText(['Options', 'Save'])
    await page.keyboard.type('Walking lunges')
    await page.keyboard.press('Enter')
    await expect(another).toBeFocused()
    await expect(page.getByTestId('item-weeks')).toHaveCount(0)
    await expect(page.getByTestId('activity-work')).toHaveCount(0)
    // Both are in the week behind the modal.
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    const grid = page.getByTestId('exercise-grid')
    await expect(grid.getByRole('link', { name: 'Goblet squats', exact: true })).toBeVisible()
    await expect(grid.getByRole('link', { name: 'Walking lunges', exact: true })).toBeVisible()
  })

  for (const theme of THEMES) {
    test(`Remove is pale red with error-ink words, measured in ${theme} (axe misses ink on a coloured fill)`, async ({
      page,
    }) => {
      await open(page, 'tiles', theme)
      await openSquats(page)
      const rest = await deleteColours(page)
      const restRatio = contrast(rest.ink, rest.fill)
      // K333: 6.45:1 in light and 6.04:1 in dark, at rest.
      expect(restRatio).toBeGreaterThanOrEqual(theme === 'light' ? 6.45 : 6.04)
      expect(rest.fill).toBe(theme === 'light' ? 'rgb(249, 228, 225)' : 'rgb(58, 34, 32)')
      expect(rest.ink).toBe(theme === 'light' ? 'rgb(159, 29, 29)' : 'rgb(240, 138, 126)')
      // Under the pointer the fill deepens, and the tooltip says how far it reaches, over it.
      await page.getByTestId('item-remove-button').hover()
      const tip = page.locator('[data-slot="tooltip-content"]')
      await expect(tip).toContainText('Removes it from this week on.')
      await expect(tip).toContainText('Earlier weeks keep it.')
      // One sentence a line: two lines of 14px at a 1.35 line height, inside 340px.
      const tipBox = (await tip.boundingBox())!
      expect(tipBox.height).toBeGreaterThan(2 * 14 * 1.3)
      expect(tipBox.width).toBeLessThanOrEqual(340)
      await expect
        .poll(async () => (await deleteColours(page)).fill)
        .toBe(theme === 'light' ? 'rgb(243, 211, 206)' : 'rgb(74, 42, 39)')
      const hover = await deleteColours(page)
      const hoverRatio = contrast(hover.ink, hover.fill)
      expect(hoverRatio).toBeGreaterThanOrEqual(theme === 'light' ? 5.63 : 5.23)
      const t = (await tip.boundingBox())!
      const b = (await page.getByTestId('item-remove-button').boundingBox())!
      expect(t.y + t.height).toBeLessThanOrEqual(b.y)
      console.log(
        `delete ${theme}: rest ${restRatio.toFixed(2)}:1, hover ${hoverRatio.toFixed(2)}:1`,
      )
      // The question's own Remove is the same red button (K384).
      await page.getByTestId('item-remove-button').click()
      const ask = page.getByRole('alertdialog')
      await expect(ask.getByRole('heading')).toHaveText('Remove Squats?')
      const yes = ask.getByRole('button', { name: 'Remove' })
      await expect(yes).toHaveAttribute('data-variant', 'danger')
      await expectNoAxeViolations(page)
      await ask.getByRole('button', { name: 'Cancel' }).click()
      await expect(ask).toHaveCount(0)
    })
  }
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
    // The head keeps ×; the kind and the name lead the body.
    const head = sheet.locator('[data-slot="page-dialog-head"]')
    await expect(head.getByRole('heading', { level: 1 })).toHaveCount(0)
    const body = sheet.locator('[data-slot="page-dialog-body"]')
    await expect(body.getByRole('heading', { level: 1, name: 'Squats' })).toBeVisible()
    await expect(body.getByTestId('item-type')).toHaveText('Exercise')
    await expect(body.getByRole('combobox', { name: 'Group' })).toBeVisible()
    // One column, in the order; Remove and Save in the foot at the screen's bottom right, 36px with a 44px
    // touch area (K332, K349).
    const order = await page
      .locator('[data-slot="item-column"] > [data-testid]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
    expect(order).toEqual(['item-plan', 'item-notes', 'item-details', 'item-weeks'])
    const del = (await page.getByTestId('item-remove-button').boundingBox())!
    expect(Math.round(del.height)).toBe(36)
    const save = (await page.getByTestId('item-save-button').boundingBox())!
    expect(save.x).toBeGreaterThan(del.x + del.width)
    expect(390 - (save.x + save.width)).toBeLessThan(20)
    expect(844 - (del.y + del.height)).toBeLessThan(20)
    // Measure's label over its segments; Weight's box on In kg's line, 36px tall (K349).
    const measureLabel = (await page.getByText('Measure', { exact: true }).boundingBox())!
    const reps = (await page.getByRole('button', { name: 'Reps', exact: true }).boundingBox())!
    expect(reps.y).toBeGreaterThan(measureLabel.y + measureLabel.height - 1)
    const inKg = (await page.getByRole('button', { name: 'In kg' }).boundingBox())!
    const kg = (await page.locator('[data-slot="kg-field"]').boundingBox())!
    expect(Math.abs(kg.y + kg.height / 2 - (inKg.y + inKg.height / 2))).toBeLessThan(2)
    expect(Math.round(kg.height)).toBe(36)
    await expectNoSidewaysScroll(page)
    await shot(page, 'phone-dark-tiles-item')
    // Arranging keeps one column of tiles (K334).
    await page.getByTestId('item-arrange').click()
    await expect(page.locator('[data-slot="item-column"]')).toHaveCount(1)
    await expect(page.locator('[data-slot="row-grip"]')).toHaveCount(4)
    await expectNoSidewaysScroll(page)
    await shot(page, 'phone-dark-tiles-arrange')
    await expectNoAxeViolations(page)
  })

  test('a new exercise’s sheet: the name leads it, the plan’s rows and the choices fit the width', async ({
    page,
  }) => {
    await open(page, 'tiles', 'light')
    await openNew(page)
    const body = dialog(page).locator('[data-slot="page-dialog-body"]')
    await expect(body.getByRole('textbox', { name: 'Name' })).toBeFocused()
    await expect(body.getByRole('table')).toHaveCount(0)
    await expect(body.getByTestId('plan-rows')).toBeVisible()
    await expectNoSidewaysScroll(page)
    await shot(page, 'phone-light-tiles-new')
  })

  test('with the keyboard up, the sheet fills what shows above it: a new exercise’s name in view at its top (K355)', async ({
    page,
  }) => {
    await fakeKeyboard(page)
    await open(page, 'tiles', 'light')
    await openNew(page)
    const name = dialog(page).getByRole('textbox', { name: 'Name' })
    await name.click()
    await page.keyboard.type('Pull ups')
    // Safari pans the part that shows down as the keyboard comes up: here by 160px. The name is
    // whole on screen, near the top, with nothing to scroll back.
    const shows = await keyboard(page, 160)
    await expect(name).toBeFocused()
    const field = (await name.boundingBox())!
    expect(field.y).toBeGreaterThanOrEqual(shows.top)
    expect(field.y - shows.top).toBeLessThan(120)
    expect(field.y + field.height).toBeLessThanOrEqual(shows.bottom)
    // The sheet is the part that shows.
    const sheet = (await dialog(page).boundingBox())!
    expect(Math.round(sheet.y)).toBe(shows.top)
    expect(Math.round(sheet.y + sheet.height)).toBe(shows.bottom)
    // Down again, the sheet covers the screen as before.
    await keyboard(page, 'down')
    expect((await dialog(page).boundingBox())!).toMatchObject({
      x: 0,
      y: 0,
      width: 390,
      height: 844,
    })
  })

  test('with the keyboard up in Squats’ notes, the notes and the foot’s Remove show above it (K355)', async ({
    page,
  }) => {
    await fakeKeyboard(page)
    await open(page, 'tiles', 'light')
    await openSquats(page)
    const notes = page.getByTestId('item-notes').locator('[data-slot="notes-editor-input"]')
    await notes.click()
    const shows = await keyboard(page, 0)
    // The notes come up into the part that shows, and the foot sits on the keyboard.
    const field = (await notes.boundingBox())!
    expect(field.y).toBeGreaterThanOrEqual(shows.top)
    expect(field.y).toBeLessThan(shows.bottom - 24)
    const del = (await page.getByTestId('item-remove-button').boundingBox())!
    expect(del.y + del.height).toBeLessThanOrEqual(shows.bottom)
    expect(shows.bottom - (del.y + del.height)).toBeLessThan(20)
  })

  test('every control is drawn 36px with a 44px touch area: the boxes, the choices, the kg box, Options and Remove (K349)', async ({
    page,
  }) => {
    await open(page, 'tiles', 'light')
    await openSquats(page)
    const plan = page.getByTestId('item-plan')
    const controls: [string, ReturnType<Page['locator']>, ReturnType<Page['locator']>][] = [
      [
        'Sets',
        plan.locator('[data-testid="plan-row-sets"] [data-slot="plan-row-box"]'),
        plan.locator('[data-testid="plan-row-sets"] [data-slot="plan-row-box"]'),
      ],
      [
        'Times a week',
        plan.locator('[data-testid="plan-row-target"] [data-slot="plan-row-box"]'),
        plan.locator('[data-testid="plan-row-target"] [data-slot="plan-row-box"]'),
      ],
      // A choice's drawn height is its outline's; each segment inside takes the touch.
      [
        'Measure',
        plan.locator('[data-field="measure"] [role="group"]'),
        plan.getByRole('button', { name: 'Time', exact: true }),
      ],
      [
        'Sides',
        plan.locator('[data-field="sides"] [role="group"]'),
        plan.getByRole('button', { name: 'Each side' }),
      ],
      [
        'Weight',
        plan.locator('[data-field="weight-mode"] [role="group"]'),
        plan.getByRole('button', { name: 'In kg' }),
      ],
      ['kg', plan.locator('[data-slot="kg-field"]'), plan.locator('[data-slot="kg-field"]')],
      ['Options', page.getByTestId('item-arrange'), page.getByTestId('item-arrange')],
      ['Remove', page.getByTestId('item-remove-button'), page.getByTestId('item-remove-button')],
    ]
    for (const [name, drawn, touched] of controls) {
      const outline = await touchArea(drawn)
      expect(Math.round(outline.drawn), `${name} drawn`).toBe(36)
      const { touch } = await touchArea(touched)
      expect(touch, `${name} touch area`).toBeGreaterThanOrEqual(43.5)
      expect(touch, `${name} touch area`).toBeLessThanOrEqual(45)
    }
    // A press in a box's touch strip, above its edge, puts the cursor in the box. (A click at the
    // point: Chrome's emulated tap moves itself to the nearest input, here the box above.)
    const timesBox = plan.locator('[data-testid="plan-row-target"] [data-slot="plan-row-box"]')
    await timesBox.scrollIntoViewIfNeeded()
    const times = (await timesBox.boundingBox())!
    await page.mouse.click(times.x + times.width / 2, times.y - 3)
    await expect(plan.getByRole('textbox', { name: 'Times a week' })).toBeFocused()
    // And In kg's, under its edge.
    const kg = (await plan.locator('[data-slot="kg-field"]').boundingBox())!
    await page.mouse.click(kg.x + kg.width / 2, kg.y + kg.height + 3)
    await expect(plan.getByRole('textbox', { name: 'Weight in kg' })).toBeFocused()
    // The words keep 16px, so iOS doesn't zoom in on a box.
    await expect(plan.getByRole('textbox', { name: 'Sets' })).toHaveCSS('font-size', '16px')
  })
})

/** The three phones the plan is drawn on (mockup 261219-phone-plan-fields): Display Zoom's 320, an
 * iPhone SE's 375 and an iPhone 14's 390. */
const PHONES = [
  { width: 320, height: 693 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
] as const
/** Each kind's plan, open and new, with its numbers' names and their visible labels (K348). A food's
 * or a habit's is a sentence (K428), which measures.spec.ts holds to the same phones. */
const KINDS = [
  {
    kind: 'strength',
    pages: ['/#/item/exercise/sq', '/#/new/exercise'],
    names: ['Sets', 'Reps', 'Times a week'],
    words: ['Sets', 'Reps', 'Times a week'],
  },
  {
    kind: 'cardio',
    pages: ['/#/item/cardio/cy', '/#/new/cardio'],
    names: ['Time in minutes', 'Distance in km', 'Times a week'],
    words: ['Time', 'Distance', 'Times a week'],
  },
] as const

for (const phone of PHONES) {
  test.describe(`on a phone ${phone.width} wide, the plan’s numbers are rows (K348)`, () => {
    test.use({ viewport: phone, hasTouch: true, isMobile: true })

    for (const k of KINDS) {
      test(`${k.kind}, open and new: each number a label tied to its box, and nothing runs past the tile`, async ({
        page,
      }) => {
        await open(page, 'tiles', 'light', { moreFoods: 1 })
        for (const hash of k.pages) {
          await page.goto(hash)
          const tile = dialog(page).getByTestId('item-plan')
          await expect(tile.getByTestId('plan-rows')).toBeVisible()
          await page.evaluate(() => document.fonts.ready)
          await settle(page)
          await expect(tile.locator('[data-slot="plan-boxes"]'), hash).toHaveCount(0)
          const rows = tile.locator('[data-slot="plan-row"]')
          await expect(rows, hash).toHaveCount(k.names.length)
          for (const [i, name] of k.names.entries()) {
            const row = rows.nth(i)
            const label = row.locator('label')
            const box = row.getByRole('textbox', { name, exact: true })
            // The label shows its words and names its box (a <label for>); the box is right of it.
            await expect(box, `${hash} ${name}`).toBeVisible()
            await expect(label).toContainText(k.words[i]!)
            expect(await label.getAttribute('for')).toBe(await box.getAttribute('id'))
            const l = (await label.boundingBox())!
            const b = (await row.locator('[data-slot="plan-row-box"]').boundingBox())!
            expect(b.x, name).toBeGreaterThan(l.x + l.width - 1)
            expect(Math.abs(b.y + b.height / 2 - (l.y + l.height / 2)), name).toBeLessThan(3)
          }
          // Nothing in the plan's fields runs past the tile's content, and nothing makes the
          // modal's body scroll sideways (F2).
          expect(
            await overflowInside(tile, '[data-slot="plan-fields"], [data-slot="plan-fields"] *'),
            `${hash} at ${phone.width}`,
          ).toEqual([])
          await expectNoSidewaysScroll(page)
          await shot(
            page,
            `phone-${phone.width}-${k.kind}-${hash.includes('new') ? 'new' : 'open'}`,
          )
        }
      })
    }

    test('In kg’s box keeps its line beside the switch (K329)', async ({ page }) => {
      await open(page, 'tiles', 'light')
      await page.goto('/#/item/exercise/sq')
      const plan = dialog(page).getByTestId('item-plan')
      await expect(plan.getByTestId('plan-rows')).toBeVisible()
      await settle(page)
      const inKg = (await plan.getByRole('button', { name: 'In kg' }).boundingBox())!
      const kg = (await plan.locator('[data-slot="kg-field"]').boundingBox())!
      expect(Math.abs(kg.y + kg.height / 2 - (inKg.y + inKg.height / 2))).toBeLessThan(2)
      expect(kg.x).toBeGreaterThan(inKg.x + inKg.width)
      expect(kg.width).toBeGreaterThanOrEqual(64)
      expect(await overflowInside(plan, '[data-slot="plan-fields"] *')).toEqual([])
    })
  })
}

test('Save keeps what was typed and closes; a new activity goes into the week with one press (K377)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page, 'tiles', 'light')
  await openNew(page)
  const save = page.getByTestId('item-save-button')
  // The pale green twin of Remove.
  await expect(save).toHaveCSS('background-color', 'rgb(225, 240, 229)')
  await save.click()
  await expect(dialog(page)).toContainText('Enter a name.')
  await expect(dialog(page).getByRole('textbox', { name: 'Name', exact: true })).toBeFocused()
  await page.keyboard.type('Goblet squats')
  await save.click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(
    page.getByTestId('item-name').filter({ hasText: 'Goblet squats' }).first(),
  ).toBeVisible()
  // An activity in the week: the note typed is saved by the same press.
  await page.getByTestId('item-name').filter({ hasText: 'Goblet squats' }).first().click()
  await dialog(page).locator('[data-slot="notes-editor-input"]').click()
  await page.keyboard.type('Elbows in')
  await save.click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByText('Elbows in').first()).toBeVisible()
})

test('at 1920 × 1080 a number’s label is the size of "Measure", each over its own box (K406)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await open(page, 'tiles', 'light')
  await openSquats(page)
  const sizeOf = (selector: string) =>
    page.evaluate((sel) => {
      const el = document.querySelector(`[data-slot="page-dialog"] ${sel}`)!
      return parseFloat(getComputedStyle(el).fontSize)
    }, selector)
  const measure = await sizeOf('[data-field="measure"] [data-slot="segmented-control-label"]')
  // Bigger than the 16px the table's headings were stuck at (F2).
  expect(measure).toBeGreaterThan(16)
  const labels = dialog(page).locator('[data-slot="plan-box-label"]')
  await expect(labels).toHaveText(['Sets', 'Reps', 'Times a week'])
  for (const name of ['Sets', 'Reps', 'Times a week']) {
    const label = labels.filter({ hasText: name })
    expect(
      await label.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
      name,
    ).toBeCloseTo(measure, 1)
    // The label is over its box, and a press on the label puts the cursor in the number.
    const l = (await label.boundingBox())!
    const input = dialog(page).getByRole('textbox', { name, exact: true })
    const b = (await input.boundingBox())!
    expect(b.y, name).toBeGreaterThan(l.y + l.height - 2)
    expect(Math.abs(b.x - l.x), name).toBeLessThan(12)
    await label.click()
    await expect(input, name).toBeFocused()
  }
})

for (const theme of THEMES) {
  test(`the chosen segment is a quiet fill in an ink ring, with ink words, in ${theme} (K405)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await open(page, 'tiles', theme)
    await openSquats(page)
    const group = dialog(page).getByRole('group', { name: 'Measure' })
    const chosen = group.locator('button[aria-pressed="true"]')
    const unchosen = group.locator('button[aria-pressed="false"]').first()
    const read = (el: Locator) =>
      el.evaluate((node) => {
        const probe = (v: string) => {
          const p = document.createElement('span')
          p.style.color = `var(${v})`
          document.body.append(p)
          const c = getComputedStyle(p).color
          p.remove()
          return c
        }
        const s = getComputedStyle(node)
        const g = getComputedStyle(node.parentElement!)
        return {
          fill: s.backgroundColor,
          words: s.color,
          shadow: s.boxShadow,
          panel: g.backgroundColor,
          tileHover: probe('--tile-hover'),
          ink: probe('--ink'),
          onInk: probe('--on-ink'),
          panelVar: probe('--panel'),
          height: Math.round(node.getBoundingClientRect().height),
        }
      })
    const on = await read(chosen)
    const off = await read(unchosen)
    expect(on.fill).toBe(on.tileHover)
    expect(on.words).toBe(on.ink)
    expect(on.words).not.toBe(on.onInk)
    // An inset 1.5px ring in ink, drawn inside the segment.
    expect(on.shadow).toContain(on.ink)
    expect(on.shadow).toContain('inset')
    expect(on.shadow).toContain('1.5px')
    // The control sits on the panel; an unchosen segment draws nothing of its own.
    expect(on.panel).toBe(on.panelVar)
    expect(off.fill).toBe('rgba(0, 0, 0, 0)')
    expect(off.shadow).toBe('none')
    expect(on.height).toBe(off.height)
    // Words 4.5:1 on the fill, the ring 3:1 on the panel (measured, 12.3 and 16.7 in light).
    expect(contrast(on.words, on.fill)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(on.ink, on.panel)).toBeGreaterThanOrEqual(3)
  })
}

test.describe('closing the activity modal: no × on a laptop (K404)', () => {
  test.describe('on a laptop, 1280 × 800', () => {
    test.use({ viewport: { width: 1280, height: 800 } })
    const squats = (page: Page) =>
      page.getByTestId('exercise-grid').getByRole('link', { name: 'Squats', exact: true })

    test('an item’s page has no Close, and Escape closes it with focus back on the name', async ({
      page,
    }) => {
      await open(page, 'tiles', 'light')
      await openSquats(page)
      await expect(dialog(page)).toBeVisible()
      await expect(page.getByRole('button', { name: 'Close' })).toHaveCount(0)
      await expect(
        dialog(page).locator('[data-slot="page-dialog-head"]').getByRole('button'),
      ).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toHaveCount(0)
      await settle(page)
      await expect(squats(page)).toBeFocused()
    })

    test('a new item’s page has no Close either, and Escape closes it', async ({ page }) => {
      await open(page, 'tiles', 'light')
      await openNew(page)
      await expect(page.getByRole('button', { name: 'Close' })).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toHaveCount(0)
      await expect(page).not.toHaveURL(/#\/new/)
    })

    test('Save closes an item’s page', async ({ page }) => {
      await open(page, 'tiles', 'light')
      await openSquats(page)
      await page.getByTestId('item-save-button').click()
      await expect(dialog(page)).toHaveCount(0)
      await expect(page).not.toHaveURL(/#\/item/)
    })

    test('Q closes it in one press, even with a tooltip open on Remove', async ({ page }) => {
      await open(page, 'tiles', 'light')
      await openSquats(page)
      // The frozen clock makes Vue skip a handler on an element made at that instant (development.md
      // §3.3): move it on past the modal's making first. The app's running clock never does this.
      const now = await page.evaluate(() => Date.now())
      await page.clock.setFixedTime(now + 5000)
      await keyboardFocus(page, dialog(page).getByTestId('item-remove-button'))
      await expect(page.getByRole('tooltip')).toBeVisible()
      await page.keyboard.press('q')
      await expect(dialog(page)).toHaveCount(0)
      await expect(page).not.toHaveURL(/#\/item/)
    })

    test('Settings keeps its Close', async ({ page }) => {
      await open(page, 'tiles', 'light')
      await pickInSidebar(page, 'sidebar-settings')
      const settings = page.getByRole('dialog', { name: 'Settings' })
      await expect(settings.getByRole('button', { name: 'Close' })).toHaveCount(1)
      await settings.getByRole('button', { name: 'Close' }).click()
      await expect(settings).toHaveCount(0)
    })
  })

  test.describe('on a phone, 390 × 844', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

    test('an item’s page keeps its Close, and it closes the page', async ({ page }) => {
      await open(page, 'tiles', 'light')
      await openSquats(page)
      const close = dialog(page).getByRole('button', { name: 'Close', exact: true })
      await expect(close).toHaveCount(1)
      await close.tap()
      await expect(dialog(page)).toHaveCount(0)
    })

    test('a new item’s page keeps its Close too', async ({ page }) => {
      await open(page, 'tiles', 'light')
      await openNew(page)
      const close = dialog(page).getByRole('button', { name: 'Close', exact: true })
      await expect(close).toHaveCount(1)
      await close.tap()
      await expect(dialog(page)).toHaveCount(0)
    })
  })
})

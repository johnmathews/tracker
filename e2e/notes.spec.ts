// An item's note (WeekGrid card, K43): one line under the name and chips, and the whole of it in
// a popover with working links. The note is the item's details' notes for the week on show
// (D2). The popover opens in a real browser here; jsdom can't lay it out.
import { expect, test, type Page } from '@playwright/test'
import { THEMES, openApp, settle, type MockState } from './support'

test.use({ viewport: { width: 1280, height: 800 } })

test('a note shows on one line, and a press opens it whole with its link', async ({ page }) => {
  await openApp(page)
  const grid = page.getByTestId('exercise-grid')
  const note = grid.getByRole('row', { name: /Push-ups/ }).getByTestId('item-note')
  await expect(note).toHaveText('Slow on the way down. Form video')
  await expect(note.locator('a')).toHaveCount(0)
  // Its line sits below the name's line, which the chips share.
  const name = grid.getByRole('row', { name: /Push-ups/ }).getByTestId('item-name')
  const chip = grid.getByRole('row', { name: /Push-ups/ }).getByTestId('item-detail')
  const [n, c, l] = await Promise.all([name.boundingBox(), chip.boundingBox(), note.boundingBox()])
  expect(Math.abs(n!.y + n!.height / 2 - (c!.y + c!.height / 2))).toBeLessThan(4)
  expect(l!.y).toBeGreaterThanOrEqual(n!.y + n!.height - 1)

  await note.click()
  const panel = page.getByRole('dialog', { name: 'Push-ups' })
  await expect(panel).toBeVisible()
  const link = panel.getByRole('link', { name: 'Form video' })
  await expect(link).toHaveAttribute('href', 'https://example.com/push-ups')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(link).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  // Escape parks the cell's controls and puts focus back on the cell's widget, the name's link
  // (gridNav), as in Edit plan.
  await expect(name).toBeFocused()
})

test('a row without a note is one line', async ({ page }) => {
  await openApp(page)
  const row = page.getByTestId('exercise-grid').getByRole('row', { name: /Squats/ })
  await expect(row.getByTestId('item-note')).toHaveCount(0)
})

test('a long note opens in a panel that fits the window and scrolls', async ({ page }) => {
  await openApp(page)
  // Notes run to 20,000 characters (D2): far taller than the window.
  const long = Array.from({ length: 120 }, (_, i) => `Line ${i + 1} of the notes.`).join('\n\n')
  await page.route('**/api/state', (route) =>
    route.fulfill({
      // A version 6 state (docs/api.md §3): the Strength tracker alone, its one item's long note.
      json: {
        trackers: [
          {
            id: 'exercise',
            name: 'Strength',
            kind: 'strength',
            position: 0,
            dailyTarget: 3,
            startWeek: null,
            endWeek: null,
            rev: 1,
          },
        ],
        sections: {
          exercise: {
            plans: { '2026-10-19': [{ id: 'pu', name: 'Push-ups', sets: 3, reps: 12, target: 4 }] },
            log: {},
            revs: {},
          },
        },
        details: { exercise: { pu: { notes: long } } },
        detailRevs: { exercise: { pu: 1 } },
        settings: null,
      },
    }),
  )
  await page.reload()
  const note = page.getByTestId('exercise-grid').getByTestId('item-note')
  await expect(note).toHaveText(/^Line 1 of the notes\. Line 2/)
  await note.click()
  const panel = page.getByRole('dialog', { name: 'Push-ups' })
  await expect(panel).toBeVisible()
  const box = (await panel.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(800)
  const scrolled = await panel.evaluate((el) => {
    el.scrollTop = el.scrollHeight
    return { overflows: el.scrollHeight > el.clientHeight, top: el.scrollTop }
  })
  expect(scrolled.overflows).toBe(true)
  expect(scrolled.top).toBeGreaterThan(0)
  await expect(panel.getByText('Line 120 of the notes.')).toBeInViewport()
})

/*
 * A note hidden from the week (K335): the activity page's Show in the week, on the Notes heading's
 * line, hides the note's line from the week it shows and the weeks after. The row keeps a
 * NoteMark after its chips that opens the note (NoteMark card), and the lines follow the notes on
 * show, not the notes kept (K340).
 */
const EARLIER = '2026-10-12'
const PUSH_UPS_NOTE = 'Slow on the way down. [Form video](https://example.com/push-ups)'

/** The mock's exercise tracker, read as the Section it is, so any week and document can be kept. */
function exercise(s: MockState) {
  return s.exercise as unknown as {
    plans: Record<string, Record<string, unknown>[]>
    details: Record<string, Record<string, { notes?: string; notesHidden?: true }>>
    detailRevs: Record<string, Record<string, number>>
  }
}

/** Push-ups' note from the week before, its plan there too, so the week before shows it. */
function fromTheWeekBefore(s: MockState): void {
  const ex = exercise(s)
  ex.plans[EARLIER] = ex.plans['2026-10-19']!.map((it) => ({ ...it }))
  ex.details.pu = { [EARLIER]: { notes: PUSH_UPS_NOTE } }
  ex.detailRevs.pu = { [EARLIER]: 1 }
}

const row = (page: Page, name: RegExp) =>
  page.getByTestId('exercise-grid').getByRole('row', { name })

/**
 * The week before or after, by its key (K133): out of whatever holds focus first, as a grid keeps
 * the arrows for itself.
 */
async function moveWeek(page: Page, key: 'ArrowLeft' | 'ArrowRight'): Promise<void> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press(key)
  await settle(page)
}

async function hidePushUpsNote(page: Page): Promise<void> {
  await row(page, /Push-ups/)
    .getByRole('link', { name: 'Push-ups', exact: true })
    .click()
  const shown = page.getByRole('switch', { name: 'Show in the week' })
  await expect(shown).toHaveAttribute('aria-checked', 'true')
  await shown.click()
  await expect(shown).toHaveAttribute('aria-checked', 'false')
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByTestId('item-page')).toBeHidden()
}

test('Show in the week hides a note from this week and the weeks after; earlier weeks keep it', async ({
  page,
}) => {
  const s = (await openApp(page, { seed: fromTheWeekBefore })) as MockState
  await hidePushUpsNote(page)
  // Saved at once, as this week's row with the switch: the note itself stays.
  await expect
    .poll(() => exercise(s).details.pu)
    .toEqual({
      [EARLIER]: { notes: PUSH_UPS_NOTE },
      '2026-10-19': { notes: PUSH_UPS_NOTE, notesHidden: true },
    })
  const pu = () => row(page, /Push-ups/)
  await expect(pu().getByTestId('item-note')).toHaveCount(0)
  await expect(pu().getByTestId('item-hidden-note')).toBeVisible()
  // Kettlebell halos still shows its note, so rows keep two lines.
  await expect(page.getByTestId('exercise-grid')).toHaveAttribute('data-two-lines', '')
  // ← and → move the week (K133).
  await moveWeek(page, 'ArrowRight')
  await expect(pu().getByTestId('item-note')).toHaveCount(0)
  await expect(pu().getByTestId('item-hidden-note')).toBeVisible()
  await moveWeek(page, 'ArrowLeft')
  await moveWeek(page, 'ArrowLeft')
  await expect(pu().getByTestId('item-note')).toHaveText('Slow on the way down. Form video')
  await expect(pu().getByTestId('item-hidden-note')).toHaveCount(0)
})

test('the NoteMark follows the chips on the name’s line and opens the hidden note', async ({
  page,
}) => {
  await openApp(page, {
    seed: (s) => {
      exercise(s).details.pu = { '2026-10-19': { notes: PUSH_UPS_NOTE, notesHidden: true } }
    },
  })
  const mark = row(page, /Push-ups/).getByRole('button', { name: 'Push-ups: a hidden note' })
  const chip = row(page, /Push-ups/)
    .getByTestId('item-detail')
    .last()
  const name = row(page, /Push-ups/).getByTestId('item-name')
  const [m, c, n] = await Promise.all([mark.boundingBox(), chip.boundingBox(), name.boundingBox()])
  // After the chip, at the top of the name's line, 10px square at this size (u is 1).
  expect(m!.x).toBeGreaterThan(c!.x + c!.width)
  expect(m!.y).toBeGreaterThanOrEqual(n!.y - 1)
  expect(m!.y + m!.height).toBeLessThanOrEqual(n!.y + n!.height)
  expect(Math.round(m!.width)).toBe(10)
  // One of the name cell's other controls: out of the Tab order until F2 (gridNav).
  await expect(mark).toHaveAttribute('tabindex', '-1')
  await expect(mark).toHaveAttribute('aria-expanded', 'false')
  await mark.click()
  const panel = page.getByRole('dialog', { name: 'Push-ups' })
  await expect(panel).toBeVisible()
  await expect(mark).toHaveAttribute('aria-expanded', 'true')
  await expect(panel.getByRole('link', { name: 'Form video' })).toHaveAttribute(
    'href',
    'https://example.com/push-ups',
  )
  await expect(panel).toContainText('Hidden in the week. Show it again on its page.')
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(mark).toHaveAttribute('aria-expanded', 'false')
})

test('a second device reads the hidden note after a reload', async ({ page, browser }) => {
  const s = (await openApp(page, { seed: fromTheWeekBefore })) as MockState
  // Another device on the same account: its own browser storage, the same server.
  const other = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const second = await other.newPage()
  await openApp(second, {
    seed: (s2) => {
      s2.exercise = s.exercise
    },
  })
  await expect(row(second, /Push-ups/).getByTestId('item-note')).toBeVisible()
  await hidePushUpsNote(page)
  await expect.poll(() => exercise(s).details.pu!['2026-10-19']).toBeTruthy()
  await second.reload()
  await second.waitForSelector('[data-testid="exercise-grid"]')
  await expect(row(second, /Push-ups/).getByTestId('item-note')).toHaveCount(0)
  await expect(row(second, /Push-ups/).getByTestId('item-hidden-note')).toBeVisible()
  await row(second, /Push-ups/)
    .getByRole('link', { name: 'Push-ups', exact: true })
    .click()
  await expect(second.getByRole('switch', { name: 'Show in the week' })).toHaveAttribute(
    'aria-checked',
    'false',
  )
  await other.close()
})

test('with every note in a tracker hidden, its rows are one line', async ({ page }) => {
  await openApp(page, {
    seed: (s) => {
      const ex = exercise(s)
      for (const id of ['pu', 'kh']) {
        const notes = ex.details[id]!['2026-10-19']!.notes
        ex.details[id] = { '2026-10-19': { notes, notesHidden: true } }
      }
    },
  })
  const grid = page.getByTestId('exercise-grid')
  await expect(grid).not.toHaveAttribute('data-two-lines')
  await expect(grid.getByTestId('item-note')).toHaveCount(0)
  await expect(grid.getByTestId('item-hidden-note')).toHaveCount(2)
  // Each row's lines are its name's line alone.
  const lines = await grid.locator('[data-slot="row-lines"]').evaluateAll((els) =>
    els.map((el) => {
      const name = el.querySelector<HTMLElement>('[data-slot="name-line"]')!
      return el.getBoundingClientRect().height - name.getBoundingClientRect().height
    }),
  )
  expect(lines.length).toBeGreaterThan(0)
  for (const extra of lines) expect(extra).toBeLessThan(1)
})

/** Push-ups' note hidden this week; with `all`, Kettlebell halos' too, so rows are one line. */
function hiddenThisWeek(all = false) {
  return (s: MockState): void => {
    const ex = exercise(s)
    for (const id of all ? ['pu', 'kh'] : ['pu']) {
      const notes = id === 'pu' ? PUSH_UPS_NOTE : ex.details[id]!['2026-10-19']!.notes
      ex.details[id] = { '2026-10-19': { notes, notesHidden: true } }
    }
  }
}

/*
 * Folded, the name cell is sticky, so it paints under the day cells after it: while its panel is
 * open it stands above them (TrackerRow), and the panel covers every box it overlaps.
 */
for (const viewport of [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
]) {
  for (const theme of THEMES) {
    test.describe(`the hidden note's panel at ${viewport.width} × ${viewport.height}, ${theme}`, () => {
      test.use({ viewport, hasTouch: true, isMobile: viewport.width < 500 })

      test('covers every box it overlaps, on an opaque panel', async ({ page }) => {
        await openApp(page, { theme, seed: hiddenThisWeek() })
        await row(page, /Push-ups/)
          .getByTestId('item-hidden-note')
          .tap()
        const panel = page.getByRole('dialog', { name: 'Push-ups' })
        await expect(panel).toBeVisible()
        await settle(page)
        const seen = await panel.evaluate((el) => {
          const p = el.getBoundingClientRect()
          // The grid on show: a phone keeps an aria-hidden copy beside it.
          const boxes = [
            ...el.closest('table')!.querySelectorAll<HTMLElement>('[data-slot="day-mark-button"]'),
          ]
          const under: string[] = []
          const through: string[] = []
          for (const box of boxes) {
            const b = box.getBoundingClientRect()
            const [x, y] = [b.left + b.width / 2, b.top + b.height / 2]
            if (x <= p.left + 1 || x >= p.right - 1 || y <= p.top + 1 || y >= p.bottom - 1) continue
            under.push(box.getAttribute('aria-label')!)
            if (!el.contains(document.elementFromPoint(x, y)))
              through.push(box.getAttribute('aria-label')!)
          }
          return { under, through, fill: getComputedStyle(el).backgroundColor }
        })
        expect(seen.under.length).toBeGreaterThan(0)
        expect(seen.through).toEqual([])
        expect(seen.fill).toMatch(/^rgb\(/)
        if (theme === 'light' && viewport.width === 390) {
          await page.screenshot({ path: test.info().outputPath('open.png') })
        }
      })
    })
  }
}

test.describe('the hidden note’s corner on a phone, 390 × 844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  /**
   * Where a tap reaches the corner: each point round it that `elementFromPoint` gives as the
   * corner, its extent, and any of those points inside a box's button.
   */
  const corner = (page: Page) => row(page, /Push-ups/).getByTestId('item-hidden-note')

  function hitArea(page: Page) {
    return corner(page).evaluate((mark) => {
      const m = mark.getBoundingClientRect()
      const [cx, cy] = [m.left + m.width / 2, m.top + m.height / 2]
      // The grid on show: a phone keeps an aria-hidden copy beside it.
      const buttons = [
        ...mark.closest('table')!.querySelectorAll<HTMLElement>('[data-slot="day-mark-button"]'),
      ]
      const boxes = buttons.map((b) => b.getBoundingClientRect())
      let [left, right, top, bottom] = [cx, cx, cy, cy]
      let onABox = 0
      for (let x = cx - 40; x <= cx + 40; x += 0.5) {
        for (let y = cy - 40; y <= cy + 40; y += 0.5) {
          if (!mark.contains(document.elementFromPoint(x, y))) continue
          ;[left, right, top, bottom] = [
            Math.min(left, x),
            Math.max(right, x),
            Math.min(top, y),
            Math.max(bottom, y),
          ]
          if (boxes.some((b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom))
            onABox++
        }
      }
      // The boxes keep their own presses: each box on screen (a phone's strip holds earlier
      // weeks off to the left) answers at its centre.
      const ownCentres = buttons
        .filter((b) => {
          const r = b.getBoundingClientRect()
          const [x, y] = [r.left + r.width / 2, r.top + r.height / 2]
          if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) return false
          return !b.contains(document.elementFromPoint(x, y))
        })
        .map((b) => b.getAttribute('aria-label'))
      return {
        width: right - left + 0.5,
        height: bottom - top + 0.5,
        onABox,
        ownCentres,
        layout: (mark as HTMLElement).offsetWidth,
        centre: { x: cx, y: cy },
        reach: { left, right, top, bottom },
      }
    })
  }

  test('has a 44px target that takes no room in the name line and reaches no box', async ({
    page,
  }) => {
    await openApp(page, { seed: hiddenThisWeek() })
    const area = await hitArea(page)
    // The design system's 44px target for an icon-only button (foundations), round a 10px corner.
    expect(area.layout).toBe(10)
    expect(area.width).toBeGreaterThanOrEqual(44)
    expect(area.height).toBeGreaterThanOrEqual(44)
    expect(area.onABox).toBe(0)
    expect(area.ownCentres).toEqual([])
  })

  test('in one-line rows, keeps its target to the name’s cell, clear of the boxes', async ({
    page,
  }) => {
    await openApp(page, { seed: hiddenThisWeek(true) })
    await expect(page.getByRole('grid', { name: /^Strength/ })).not.toHaveAttribute(
      'data-two-lines',
    )
    const area = await hitArea(page)
    expect(area.layout).toBe(10)
    expect(area.width).toBeGreaterThanOrEqual(44)
    // The cell is 36px tall here: the day cells under it keep their own presses.
    expect(area.height).toBeGreaterThanOrEqual(24)
    expect(area.onABox).toBe(0)
    expect(area.ownCentres).toEqual([])
  })

  test('a tap on the corner or the edge of its target opens the note and marks no box', async ({
    page,
  }) => {
    await openApp(page, { seed: hiddenThisWeek() })
    const ticks: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/api/ticks/')) ticks.push(r.url())
    })
    const pressed = () =>
      page
        .getByRole('grid', { name: /^Strength/ })
        .locator('[data-slot="day-mark-button"]')
        .evaluateAll((els) =>
          els.map((el) => `${el.getAttribute('aria-label')} ${el.getAttribute('aria-pressed')}`),
        )
    const before = await pressed()
    const { centre } = await hitArea(page)
    const panel = page.getByRole('dialog', { name: 'Push-ups' })
    for (const [dx, dy] of [
      [0, 0],
      [20, 20],
      [-20, -20],
      [20, -20],
      [-20, 20],
    ] as const) {
      await page.touchscreen.tap(centre.x + dx, centre.y + dy)
      await expect(panel).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(panel).toBeHidden()
    }
    await settle(page)
    expect(ticks).toEqual([])
    expect(await pressed()).toEqual(before)
  })
})

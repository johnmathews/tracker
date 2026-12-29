// A list taller than the window tightens (3A, K340): a tracker's screen whose rows, at today's
// sizes, run past the window under the week band marks itself tight (`data-tight`). Folded, each
// name line has 4px above it and each line of boxes is 52px on a phone, its boxes as big as before;
// unfolded, the rows' floor drops, 56px to 48px, and 52px to 46px on a phone on its side, while
// every row stays one height and every box the row less 8px. A list that fits keeps today's sizes.
// The mark is decided on the untightened list, so tightening never undoes it, and Edit plan keeps
// the view's rows (K281).
import { expect, test, type Page } from '@playwright/test'
import { callUpBar, openApp, rowPitch, rowsOnScreen, settle } from './support'

const screen = (page: Page) => page.locator('section[data-tracker="exercise"][data-planner-screen]')
const grid = (page: Page) => screen(page).getByRole('grid')

/** The first row's sizes: its name line's space above, its line of boxes (or row) and its box. */
function sizes(page: Page): Promise<{ nameTop: number; line: number; box: number }> {
  return screen(page).evaluate((s) => {
    const row = s.querySelector('tr[data-row-kind]')!
    return {
      nameTop: parseFloat(getComputedStyle(row.querySelector('th')!).paddingTop),
      line: row.querySelector('td')!.getBoundingClientRect().height,
      box: row.querySelector('[data-slot="day-mark-button"]')!.getBoundingClientRect().width,
    }
  })
}

/** Counts every change to the screen's mark from now on, as `window.tightFlips`. */
async function countFlips(page: Page): Promise<() => Promise<number>> {
  await screen(page).evaluate((s) => {
    const w = window as unknown as { tightFlips: number }
    w.tightFlips = 0
    let was = s.hasAttribute('data-tight')
    new MutationObserver(() => {
      const now = s.hasAttribute('data-tight')
      if (now !== was) w.tightFlips++
      was = now
    }).observe(s, { attributes: true, attributeFilter: ['data-tight'] })
  })
  return () => page.evaluate(() => (window as unknown as { tightFlips: number }).tightFlips)
}

/** Opens Edit plan by the E key and waits for it; the same again closes it. */
async function toggleEditPlan(page: Page, on: boolean): Promise<void> {
  await page.keyboard.press('e')
  await settle(page)
  await expect(page.locator(on ? 'html.edit-screens' : 'html.planner-screens')).toHaveCount(1)
}

test.describe('a phone upright, 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('nine rows tighten: 4px above each name, 52px lines of boxes, the boxes as before', async ({
    page,
  }) => {
    await openApp(page, { moreExercises: 4 })
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    const s = await sizes(page)
    expect(s.nameTop).toBeCloseTo(4, 1)
    expect(s.line).toBeCloseTo(52, 1)
    // A box is the day's width that holds it, not its line: 44px, as at today's sizes.
    expect(s.box).toBeCloseTo(43.97, 0)
    // Every row two lines, as two of them have notes (K340): four whole rows at today's sizes; six
    // tightened.
    expect((await rowsOnScreen(page, 'exercise')).whole).toBe(6)
  })

  test('five rows fit, keep today’s sizes and carry no mark', async ({ page }) => {
    await openApp(page)
    await expect(screen(page)).not.toHaveAttribute('data-tight')
    const s = await sizes(page)
    expect(s.nameTop).toBeCloseTo(10, 1)
    // 7.5% of the window's height.
    expect(s.line).toBeCloseTo(63.3, 1)
    expect(s.box).toBeCloseTo(43.97, 1)
    expect((await rowsOnScreen(page, 'exercise')).whole).toBe(5)
  })

  test('Edit plan opened from a tight view keeps the rows’ sizes, and so does leaving it', async ({
    page,
  }) => {
    await openApp(page, { moreExercises: 4 })
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    const view = await sizes(page)
    await toggleEditPlan(page, true)
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    expect(await sizes(page)).toEqual(view)
    await toggleEditPlan(page, false)
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    expect(await sizes(page)).toEqual(view)
  })

  test('the mark never flips back and forth, across resizes either', async ({ page }) => {
    await openApp(page, { moreExercises: 4 })
    const flips = await countFlips(page)
    await page.waitForTimeout(500)
    expect(await flips()).toBe(0)
    // Taller, until the untightened list fits: the mark goes, once.
    await page.setViewportSize({ width: 390, height: 1700 })
    await settle(page)
    await expect(screen(page)).not.toHaveAttribute('data-tight')
    // Back, and between: tight again, once, and it stays.
    await page.setViewportSize({ width: 390, height: 844 })
    await settle(page)
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    await page.setViewportSize({ width: 390, height: 900 })
    await settle(page)
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    await page.waitForTimeout(500)
    expect(await flips()).toBe(2)
  })
})

test.describe('a phone upright that snaps, 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('a tight screen’s stops (K101) follow its tightened height, the last at its foot', async ({
    page,
  }) => {
    await openApp(page, { moreExercises: 4 })
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    const at = () =>
      screen(page).evaluate((s) => {
        const band = document.querySelector('[data-slot="week-band"]')!
        const room = window.innerHeight - band.getBoundingClientRect().height
        return {
          foot: Math.round(s.getBoundingClientRect().height - room),
          stops: [...s.querySelectorAll<HTMLElement>(':scope > [data-snap-stop]')].map((el) =>
            Number(el.dataset.snapStop),
          ),
        }
      })
    await expect.poll(async () => (await at()).stops.length).toBeGreaterThan(0)
    const { foot, stops } = await at()
    expect(stops.at(-1)).toBe(foot)
  })
})

for (const viewport of [
  { width: 844, height: 390 },
  { width: 800, height: 380 },
]) {
  test.describe(`a phone on its side that doesn’t fold, ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })

    test('nine rows tighten to 46px rows', async ({ page }) => {
      await openApp(page, { moreExercises: 4 })
      await expect(screen(page)).toHaveAttribute('data-tight', '')
      const pitch = await rowPitch(grid(page))
      for (const p of pitch) expect(p).toBeCloseTo(46, 0)
      // Five whole rows, as at 52px, and more than half the sixth, where at 52px only its top
      // 10px or so showed.
      expect((await rowsOnScreen(page, 'exercise')).whole).toBe(5)
      const sixth = await grid(page)
        .locator('tr[data-row-kind]')
        .nth(5)
        .locator('td')
        .first()
        .boundingBox()
      expect(sixth!.y + sixth!.height).toBeLessThan(viewport.height + 23)
    })

    test('five rows fit: 52px each, all five whole, no mark', async ({ page }) => {
      await openApp(page)
      await expect(screen(page)).not.toHaveAttribute('data-tight')
      const pitch = await rowPitch(grid(page))
      for (const p of pitch) expect(p).toBeCloseTo(52, 0)
      expect((await rowsOnScreen(page, 'exercise')).whole).toBe(5)
    })

    test('Edit plan keeps the tight rows', async ({ page }) => {
      await openApp(page, { moreExercises: 4 })
      await expect(screen(page)).toHaveAttribute('data-tight', '')
      const view = await rowPitch(grid(page))
      // The line's Menu opens the sidebar, whose Edit plan opens it (K374).
      await callUpBar(page)
      await expect(page.locator('html.edit-screens')).toHaveCount(1)
      const edit = await rowPitch(grid(page))
      expect(edit).toHaveLength(view.length)
      for (const [i, v] of view.entries()) expect(edit[i], `row ${i + 1}`).toBeCloseTo(v, 0)
    })
  })
}

test.describe('a laptop, 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  /**
   * Each row's height, its name's space above and below, whether it shows a note or a group's
   * names, its first box's size, and how far that box's centre sits from its row's.
   */
  function laptopRows(page: Page): Promise<
    {
      name: string
      h: number
      top: number
      padTop: number
      padBottom: number
      second: boolean
      box: number | null
      off: number | null
    }[]
  > {
    return screen(page).evaluate((s) =>
      [...s.querySelectorAll('tr[data-row-kind]')].map((tr) => {
        const th = tr.querySelector('th')!
        const td = tr.querySelector('td')!.getBoundingClientRect()
        const box = tr.querySelector(
          '[data-slot="day-mark-button"], [data-testid="group-day"] > div > span',
        )
        const b = box?.getBoundingClientRect()
        return {
          name: th.textContent!.trim().split(/\s+/).slice(0, 2).join(' '),
          h: td.height,
          top: td.top,
          padTop: parseFloat(getComputedStyle(th).paddingTop),
          padBottom: parseFloat(getComputedStyle(th).paddingBottom),
          second: Boolean(
            tr.querySelector('[data-testid="item-note"], [data-testid="group-names"]'),
          ),
          box: b ? b.width : null,
          off: b ? b.top + b.height / 2 - (td.top + td.height / 2) : null,
        }
      }),
    )
  }

  test('nine rows, two with notes: every row one height, two lines, 2px round each name', async ({
    page,
  }) => {
    await openApp(page, { moreExercises: 4 })
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    const rows = await laptopRows(page)
    expect(rows).toHaveLength(9)
    expect(rows.filter((r) => r.second)).toHaveLength(2)
    for (const r of rows) {
      expect(r.padTop, `${r.name}: space above the name`).toBeCloseTo(2, 1)
      // The row's 1px rule takes the other pixel below.
      expect(r.padBottom, `${r.name}: space below the name`).toBeCloseTo(1, 1)
      // A two-line row already needs more than the 48px floor: its two lines and 12px (K340).
      expect(r.h, `${r.name}: one height for every row`).toBeCloseTo(70.05, 0)
      // The box is the row less 8px in every row, centred in it.
      expect(r.box, `${r.name}: its box`).toBeCloseTo(r.h - 8, 0)
      expect(Math.abs(r.off!), `${r.name}: its box off centre`).toBeLessThanOrEqual(1)
    }
    // Eight whole rows of nine: since K373 the week shows no title line over the list (the band
    // names the tracker), so the list starts just under the band.
    expect((await rowsOnScreen(page, 'exercise')).whole).toBe(8)
  })

  test('thirteen rows without a note tighten to the 48px floor, one line each', async ({
    page,
  }) => {
    await openApp(page, {
      moreExercises: 8,
      seed: (s) => {
        s.exercise.details = {} as typeof s.exercise.details
        s.exercise.detailRevs = {} as typeof s.exercise.detailRevs
      },
    })
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    const rows = await laptopRows(page)
    expect(rows.filter((r) => r.second)).toHaveLength(0)
    for (const r of rows) {
      expect(r.h, r.name).toBeCloseTo(48, 0)
      // The row less 8px is under the box's 44px least.
      expect(r.box, r.name).toBeCloseTo(44, 0)
    }
    // Twelve whole rows of thirteen at 48px, the list starting just under the band (K373).
    expect((await rowsOnScreen(page, 'exercise')).whole).toBe(12)
  })

  test('pin: six rows, whose last ends inside the window, carry no mark and keep today’s sizes', async ({
    page,
  }) => {
    await openApp(page, { moreExercises: 1 })
    await expect(screen(page)).not.toHaveAttribute('data-tight')
    expect((await rowsOnScreen(page, 'exercise')).whole).toBe(6)
    // Every row one height, sharing the screen up to the laptop's 74g cap (K347), 6px round its
    // lines, the boxes the row less 8px.
    for (const r of await laptopRows(page)) {
      expect(r.h, r.name).toBeCloseTo(74, 0)
      expect(r.padTop, r.name).toBeCloseTo(6, 1)
      expect(r.box, r.name).toBeCloseTo(r.h - 8, 0)
    }
  })

  test('pin: Edit plan opened from a tight list moves no row, and leaving it neither', async ({
    page,
  }) => {
    await openApp(page, { moreExercises: 4 })
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    const place = async () =>
      (await laptopRows(page)).map((r) => ({ top: r.top, h: r.h, box: r.box }))
    const view = await place()
    await toggleEditPlan(page, true)
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    // Less than a pixel: the page scrolls in whole ones, and Today above ends on a fraction (K432).
    const expectSame = async () => {
      const now = await place()
      expect(now.map(({ h, box }) => ({ h, box }))).toEqual(view.map(({ h, box }) => ({ h, box })))
      for (const [i, r] of now.entries())
        expect(Math.abs(r.top - view[i]!.top), `row ${i + 1}`).toBeLessThan(1)
    }
    await expectSame()
    await toggleEditPlan(page, false)
    await expectSame()
  })

  test('the mark never flips back and forth: 800, 1000 and 800 tall again', async ({ page }) => {
    await openApp(page, { moreExercises: 4 })
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    const at800 = (await laptopRows(page)).map((r) => r.h)
    const flips = await countFlips(page)
    await page.waitForTimeout(500)
    expect(await flips()).toBe(0)
    // 1000 tall, the untightened list fits: the mark goes, once, and the rows share the screen,
    // still one height.
    await page.setViewportSize({ width: 1280, height: 1000 })
    await settle(page)
    await expect(screen(page)).not.toHaveAttribute('data-tight')
    const at1000 = (await laptopRows(page)).map((r) => r.h)
    for (const h of at1000) expect(h).toBeCloseTo(at1000[0]!, 1)
    // 800 again: tight, once, and it stays, at the rows' sizes before.
    await page.setViewportSize({ width: 1280, height: 800 })
    await settle(page)
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    await page.waitForTimeout(500)
    expect(await flips()).toBe(2)
    expect((await laptopRows(page)).map((r) => r.h)).toEqual(at800)
  })

  test('a folded group’s names are its second line, and every row stays one height, folded or open', async ({
    page,
  }) => {
    // Ten exercises, two of them in the group: nine rows, which run past the window. (Eight, with
    // no title line over the list since K373, fit it.)
    await openApp(page, { moreExercises: 5, groups: { pu: 'Upper body', pl: 'Upper body' } })
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    const folded = await laptopRows(page)
    const group = folded.find((r) => r.name.startsWith('Upper body'))!
    expect(group.second, 'the group’s names').toBe(true)
    expect(group.padTop).toBeCloseTo(2, 1)
    for (const r of folded) {
      expect(r.h, r.name).toBeCloseTo(group.h, 1)
      expect(r.box, `${r.name}: its box, as big as a row’s`).toBeCloseTo(group.box!, 1)
      expect(Math.abs(r.off!)).toBeLessThanOrEqual(1)
    }
    // Opened, Pull-ups, one line, and Push-ups, with its note, are one height.
    await screen(page).getByTestId('group-toggle').click()
    await settle(page)
    await expect(screen(page)).toHaveAttribute('data-tight', '')
    const open = await laptopRows(page)
    const pull = open.find((r) => r.name.startsWith('Pull-ups'))!
    expect(open.find((r) => r.name.startsWith('Push-ups'))!.h).toBeCloseTo(pull.h, 1)
  })
})

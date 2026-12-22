// Every row of a tracker is one height, and its boxes fill the row (K340, K341; mockup
// 261218-week-rows). With ten made-up Strength & Mobility rows, three of them with notes, each row
// at every screen size is the same height, two lines tall: the name line, then the note's line,
// blank in a row without one. A day's box is the row less 8px, from 44px to 86% of the day's
// width or 144px, and its drawn square is the box less 12px, never under three quarters of it.
// On a true 4K screen the rows grow on past the type's cap (82g), so the grid fills the height.
import { expect, test, type Page } from '@playwright/test'
import { openTenRows } from './tenRows'

type Row = { name: string; h: number; box: number; square: number; expected: number }

/**
 * Each row of the first tracker: its height (from its first cell's top to its last cell's foot,
 * so folded it is the name line and the line of boxes), its first box's size, that box's drawn
 * square (the outline, 28.75 of the drawing's 36 units) and the box the rule gives its cell.
 */
function rows(page: Page): Promise<Row[]> {
  return page.evaluate(() => {
    const screen = document.querySelector('section[data-tracker="exercise"][data-planner-screen]')!
    return [...screen.querySelectorAll('[role="grid"] tr[data-row-kind]')].map((tr) => {
      const cells = [...tr.querySelectorAll('th, td')].map((c) => c.getBoundingClientRect())
      const td = tr.querySelector('td')!.getBoundingClientRect()
      const button = tr.querySelector('[data-slot="day-mark-button"]')!.getBoundingClientRect()
      const drawing = tr.querySelector('[data-slot="day-mark-box"]')!.getBoundingClientRect()
      return {
        name: tr.querySelector('[data-testid="item-name"]')!.textContent!.trim(),
        h: Math.max(...cells.map((c) => c.bottom)) - Math.min(...cells.map((c) => c.top)),
        box: button.width,
        square: (drawing.width * 28.75) / 36,
        expected: Math.max(44, Math.min(td.height - 8, td.width * 0.86, 144)),
      }
    })
  })
}

// Each size the mockup drew (K341), with the box it measured there, less a margin for a browser's
// rounding: the screen's room under the band is not the mockup's to the pixel.
const SIZES = [
  { width: 2560, height: 1290, box: 79 },
  { width: 1920, height: 970, box: 71 },
  { width: 1440, height: 900, box: 66 },
  { width: 820, height: 1180, box: 57 },
  { width: 390, height: 844, box: 43.5 },
]

for (const { width, height, box } of SIZES) {
  test.describe(`${width}×${height}`, () => {
    test.use({ viewport: { width, height } })

    test('every row is one height, two lines, and its boxes fill it', async ({ page }) => {
      await openTenRows(page)
      const all = await rows(page)
      expect(all).toHaveLength(10)
      const heights = all.map((r) => r.h)
      expect(
        Math.max(...heights) - Math.min(...heights),
        `rows: ${heights.map((h) => h.toFixed(1)).join(', ')}`,
      ).toBeLessThanOrEqual(0.5)
      // The rows with a note and the rows without keep the same two lines.
      expect(await page.getByTestId('item-note').count()).toBe(3)
      for (const r of all) {
        expect(r.box, `${r.name}: the box`).toBeGreaterThanOrEqual(box)
        expect(r.box, `${r.name}: the row less 8px, held by the day`).toBeCloseTo(r.expected, 0)
        expect(r.square, `${r.name}: the square, the box less 12px`).toBeCloseTo(
          Math.max(r.box * 0.94 * (28.75 / 36), r.box - 12),
          0,
        )
      }
    })
  })
}

test.describe('a true 4K screen, 3840×2160', () => {
  test.use({ viewport: { width: 3840, height: 2160 } })

  test('the rows grow past the type’s cap and leave at most a row under the grid', async ({
    page,
  }) => {
    await openTenRows(page)
    const all = await rows(page)
    const heights = all.map((r) => r.h)
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(0.5)
    // 82u stopped rows at 131px here (u held at 1.6); g lets them take the height.
    expect(heights[0]).toBeGreaterThan(140)
    const under = await page.evaluate(() => {
      const grid = document.querySelector(
        'section[data-tracker="exercise"][data-planner-screen] [role="grid"]',
      )!
      return window.innerHeight - grid.getBoundingClientRect().bottom
    })
    expect(under, `space under the grid, rows ${heights[0]!.toFixed(1)}px`).toBeLessThanOrEqual(
      heights[0]!,
    )
  })
})

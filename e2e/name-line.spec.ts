// A week row's name line and its numbers (K342, K343; mockup 261218-week-rows). With ten
// Strength & Mobility rows: the chips sit on the name's baseline with no fill, the count in a box
// is the chips' size, and the name column is the widest name line, from 344u to 40% of the grid,
// so "Rope swings 3 × 15 each side 6 kg" shows whole. The count keeps its paper on either pen, so
// its contrast is the card's (K23, K202): axe skips the boxes, so it is measured here.
import { expect, test, type Page } from '@playwright/test'
import { THEMES, settle } from './support'
import { openTenRows } from './tenRows'

const SCREEN = 'section[data-tracker="exercise"][data-planner-screen]'

type Line = { name: string; nameBase: number; chipBases: number[]; chipFills: string[] }

/**
 * Each row's name line: the name's baseline and each chip's, found with a zero-size inline-block
 * set on the baseline inside each, and each chip's fill.
 */
function nameLines(page: Page): Promise<Line[]> {
  return page.evaluate((screen) => {
    const baseline = (el: Element): number => {
      const probe = document.createElement('span')
      probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'
      el.append(probe)
      const at = probe.getBoundingClientRect().bottom
      probe.remove()
      return at
    }
    return [...document.querySelectorAll(`${screen} [data-slot="name-line"]`)].map((line) => {
      const chips = [...line.querySelectorAll('[data-testid="item-detail"]')]
      return {
        name: line.querySelector('[data-testid="item-name"]')!.textContent!.trim(),
        nameBase: baseline(line.querySelector('[data-testid="item-name"]')!),
        chipBases: chips.map(baseline),
        chipFills: chips.map((c) => getComputedStyle(c).backgroundColor),
      }
    })
  }, SCREEN)
}

/** The chips' font size, and each counted box's count: its size and its centre's offset. */
function counts(page: Page) {
  return page.evaluate((screen) => {
    const chip = document.querySelector(`${screen} [data-testid="item-detail"]`)!
    return {
      chip: parseFloat(getComputedStyle(chip).fontSize),
      counts: [...document.querySelectorAll(`${screen} [data-slot="day-mark-count"]`)].map((c) => {
        const box = c.parentElement!.querySelector('[data-slot="day-mark-box"]')!
        const a = c.getBoundingClientRect()
        const b = box.getBoundingClientRect()
        return {
          size: parseFloat(getComputedStyle(c).fontSize),
          dx: a.left + a.width / 2 - (b.left + b.width / 2),
          dy: a.top + a.height / 2 - (b.top + b.height / 2),
        }
      }),
    }
  }, SCREEN)
}

for (const { width, height } of [
  { width: 2560, height: 1290 },
  { width: 390, height: 844 },
]) {
  test.describe(`${width}×${height}`, () => {
    test.use({ viewport: { width, height } })

    test('the chips sit on the name’s baseline with no fill, and the count is their size', async ({
      page,
    }) => {
      await openTenRows(page)
      const lines = await nameLines(page)
      expect(lines).toHaveLength(10)
      for (const line of lines) {
        // Every row has a chip but Run's: a run has no amount chip (K354).
        if (line.name === 'Run') expect(line.chipBases, line.name).toHaveLength(0)
        else expect(line.chipBases.length, line.name).toBeGreaterThan(0)
        for (const base of line.chipBases)
          expect(Math.abs(base - line.nameBase), `${line.name}: the chip’s baseline`).toBeLessThan(
            1,
          )
        for (const fill of line.chipFills) expect(fill, line.name).toBe('rgba(0, 0, 0, 0)')
      }
      const { chip, counts: all } = await counts(page)
      // Every counted day in the made-up week: 19 boxes.
      expect(all).toHaveLength(19)
      for (const c of all) {
        expect(c.size).toBe(chip)
        // Centred on the drawing.
        expect(Math.abs(c.dx)).toBeLessThan(1)
        expect(Math.abs(c.dy)).toBeLessThan(1)
      }
    })
  })
}

/**
 * The name column and the grid's width; the widest name line as its words need it (the name's
 * words, its chips, the gaps between them and the cell's padding after them); and Rope swings'
 * name: its words' width and its box's.
 */
function column(page: Page) {
  return page.evaluate((screen) => {
    const grid = document.querySelector(`${screen} [role="grid"]`)!
    const words = (el: Element): number => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return range.getBoundingClientRect().width
    }
    const lines = [...grid.querySelectorAll('[data-slot="name-line"]')].map((line) => {
      const kids = [...line.children]
      const gap = parseFloat(getComputedStyle(line).columnGap)
      const cell = line.closest('th')!
      return (
        kids.reduce(
          (sum, k, i) => sum + (i === 0 ? words(k) : k.getBoundingClientRect().width),
          0,
        ) +
        gap * (kids.length - 1) +
        parseFloat(getComputedStyle(cell).paddingRight)
      )
    })
    const link = [...grid.querySelectorAll<HTMLElement>('[data-testid="item-name"]')].find(
      (a) => a.textContent!.trim() === 'Rope swings',
    )!
    return {
      col: grid.querySelector('th[role="rowheader"]')!.getBoundingClientRect().width,
      grid: grid.clientWidth,
      widest: Math.max(...lines),
      scroll: link.scrollWidth,
      client: link.clientWidth,
      text: words(link),
      box: link.getBoundingClientRect().width,
    }
  }, SCREEN)
}

for (const { width, height } of [
  { width: 2560, height: 1290 },
  { width: 1920, height: 970 },
]) {
  test.describe(`${width}×${height}`, () => {
    test.use({ viewport: { width, height } })

    test('the name column fits Rope swings 3 × 15 each side 6 kg, whole (K343)', async ({
      page,
    }) => {
      await openTenRows(page)
      const row = page.locator(`${SCREEN} [data-slot="name-line"]`, { hasText: 'Rope swings' })
      await expect(row.getByTestId('item-detail')).toHaveText(['3 × 15 each side', '6 kg'])
      const c = await column(page)
      const u = Math.min(1.6, Math.max(0.75, Math.min(width / 1280, height / 800)))
      // clamp(344u, the widest name line, 40% of the grid).
      const rule = Math.max(344 * u, Math.min(c.widest, c.grid * 0.4))
      expect(c.col, `widest line ${c.widest.toFixed(1)}px`).toBeCloseTo(rule, 0)
      // The name isn't cut: no ellipsis, its words no wider than its box.
      expect(c.scroll, `Rope swings: ${c.scroll} of ${c.client}px`).toBeLessThanOrEqual(c.client)
      expect(c.text).toBeLessThanOrEqual(c.box + 0.5)
      test.info().annotations.push({
        type: 'measure',
        description: `column ${c.col.toFixed(1)}px (widest line ${c.widest.toFixed(1)}, 344u ${(344 * u).toFixed(1)}, 40% ${(c.grid * 0.4).toFixed(1)}); Rope swings ${c.text.toFixed(1)} in ${c.box.toFixed(1)}px`,
      })
    })
  })
}

test.describe('a short name keeps 344u (K343)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('a tracker of short names keeps the floor', async ({ page }) => {
    await openTenRows(page)
    // The names at the size they had (K391): at a laptop's 90% the long ones fit the floor too.
    await page.evaluate(() => document.documentElement.style.setProperty('--name-share', '1'))
    await settle(page)
    // The cardio tracker's names are short: its column stays at 344u.
    const cols = await page.evaluate(() =>
      [...document.querySelectorAll('[data-planner-screen] [role="grid"]')].map((g) => ({
        tracker: g.closest('[data-tracker]')!.getAttribute('data-tracker'),
        col: g.querySelector('thead th')!.getBoundingClientRect().width,
      })),
    )
    const exercise = cols.find((c) => c.tracker === 'exercise')!
    const short = cols.filter((c) => c.tracker !== 'exercise')
    expect(short.length).toBeGreaterThan(0)
    for (const c of short) expect(c.col, c.tracker!).toBeCloseTo(344 * 1.125, 0)
    expect(exercise.col).toBeGreaterThan(344 * 1.125)
  })
})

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
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

// The count in paper on each pen, as the DayMark card has it (K202, K23): unchanged by K342.
const RATIOS = {
  light: { great: 4.9, partial: 1.8 },
  dark: { great: 8.8, partial: 10.8 },
}

for (const theme of THEMES) {
  test.describe(`the count’s contrast, ${theme}`, () => {
    test.use({ viewport: { width: 1440, height: 900 } })

    test('paper on green and on yellow, as before (K202, K23)', async ({ page }) => {
      await openTenRows(page, theme)
      const pairs = await page.evaluate((screen) => {
        return [...document.querySelectorAll(`${screen} [data-slot="day-mark-count"]`)].map((c) => {
          const button = c.closest('[data-slot="day-mark-button"]')!
          const stroke = button.querySelector('[data-slot="day-mark-stroke"]')!
          return {
            pen: stroke.classList.contains('text-pen-partial') ? 'partial' : 'great',
            text: getComputedStyle(c).color,
            fill: getComputedStyle(stroke).color,
          }
        })
      }, SCREEN)
      const pens = new Set(pairs.map((p) => p.pen))
      expect([...pens].sort()).toEqual(['great', 'partial'])
      for (const p of pairs)
        expect(contrast(p.text, p.fill), `${p.pen}: ${p.text} on ${p.fill}`).toBeCloseTo(
          RATIOS[theme][p.pen as 'great' | 'partial'],
          1,
        )
    })
  })
}

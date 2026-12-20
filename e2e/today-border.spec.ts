// Today's border (K352) and its filled name (K353), Settings › Labs: a line round today's column in
// one of five colours, on a laptop, on the folded week and on a phone's strip, in both themes. axe
// measures neither a border nor a pseudo-element's paint (memory: axe blind spots), so this reads
// the painted colours with getComputedStyle and works out the WCAG ratios itself: the line at
// least 3:1 on canvas, tile and every rest band, and the filled name's words at least 4.5:1 on
// the fill. With None the week is as it was (K36): nothing marks today.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { THEMES, labsOn, openApp, settle, type Theme } from './support'

const COLOURS = ['orange', 'pale-red', 'ink', 'violet', 'sand'] as const
type Colour = (typeof COLOURS)[number]
const REST_BANDS = ['green', 'blue', 'violet', 'sand'] as const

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

/** Each colour the line has to stand out from, as the page paints it in its theme. */
function grounds(page: Page): Promise<Record<string, string>> {
  return page.evaluate(
    (bands) => {
      const paint = (value: string) => {
        const probe = document.createElement('div')
        probe.style.backgroundColor = value
        document.body.append(probe)
        const colour = getComputedStyle(probe).backgroundColor
        probe.remove()
        return colour
      }
      return Object.fromEntries([
        ['canvas', paint('var(--canvas)')],
        ['tile', paint('var(--tile)')],
        ...bands.map((b) => [`rest-band-${b}`, paint(`var(--rest-band-${b})`)]),
      ])
    },
    REST_BANDS as unknown as string[],
  )
}

/** The chosen colour's line and the fill's words, from the root as App sets them. */
function chosen(page: Page): Promise<{ line: string; on: string }> {
  return page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.backgroundColor = 'var(--today-line)'
    probe.style.color = 'var(--today-on)'
    document.body.append(probe)
    const s = getComputedStyle(probe)
    const out = { line: s.backgroundColor, on: s.color }
    probe.remove()
    return out
  })
}

/** Picks a colour on the root, as App does from Settings › Labs. */
async function pick(page: Page, colour: Colour): Promise<void> {
  await page.evaluate((c) => document.documentElement.setAttribute('data-today-border', c), colour)
  await settle(page)
}

function expectStandsOut(line: string, ground: Record<string, string>, what: string): void {
  for (const [name, colour] of Object.entries(ground)) {
    const ratio = contrast(line, colour)
    expect(ratio, `${what} on ${name}: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3)
  }
}

/** Today's column as a laptop paints it: the heading's line and fill, each row's sides, the foot. */
function laptopPaint(grid: Locator) {
  return grid.evaluate((g) => {
    const th = g.querySelector<HTMLElement>('th[data-today="true"]')!
    const cells = [...g.querySelectorAll('tbody > tr')].map((r) =>
      r.querySelector<HTMLElement>('td[data-today="true"]')!,
    )
    const head = getComputedStyle(th, '::before')
    const name = th.querySelector<HTMLElement>('[data-slot="day-name"]')!
    return {
      head: {
        content: head.content,
        top: parseFloat(head.borderTopWidth),
        left: parseFloat(head.borderLeftWidth),
        right: parseFloat(head.borderRightWidth),
        colour: head.borderTopColor,
        radius: parseFloat(head.borderTopLeftRadius),
        fill: head.backgroundImage,
        name: getComputedStyle(name).color,
        ground: getComputedStyle(th).backgroundColor,
      },
      cells: cells.map((c) => {
        const b = getComputedStyle(c, '::before')
        return {
          content: b.content,
          left: parseFloat(b.borderLeftWidth),
          right: parseFloat(b.borderRightWidth),
          bottom: parseFloat(b.borderBottomWidth),
          colour: b.borderLeftColor,
        }
      }),
    }
  })
}

test.describe('today’s border on a laptop (K352, K353)', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  for (const theme of THEMES) {
    test(`each colour stands out on every ground, and its filled name reads, ${theme}`, async ({
      page,
    }) => {
      await openApp(page, { theme, seed: labsOn({ todayBorder: 'orange', todayFill: true }) })
      const grid = page.getByTestId('exercise-grid').first()
      await expect(page.locator('html')).toHaveAttribute('data-today-border', 'orange')
      await expect(page.locator('html')).toHaveAttribute('data-today-fill', '')
      // Today, Wednesday, rests too, so the line runs over its band.
      const wed = grid.getByRole('button', { name: /^Wed 21 October, today, / })
      await wed.click()
      await expect(wed).toHaveAttribute('aria-pressed', 'true')
      await page.mouse.move(4, 450)
      const ground = await grounds(page)
      for (const colour of COLOURS) {
        await pick(page, colour)
        const { line, on } = await chosen(page)
        const paint = await laptopPaint(grid)
        // The heading: a line on the top and both sides, rounded at the top, max(2px, 3u).
        expect(paint.head.content).not.toBe('none')
        expect(paint.head.colour).toBe(line)
        for (const width of [paint.head.top, paint.head.left, paint.head.right])
          expect(width).toBeGreaterThanOrEqual(2)
        expect(paint.head.radius).toBeGreaterThan(0)
        // Each row: both sides; the last row closes it with a foot.
        for (const cell of paint.cells) {
          expect(cell.content).not.toBe('none')
          expect(cell.colour).toBe(line)
          expect(cell.left).toBeGreaterThanOrEqual(2)
          expect(cell.right).toBeGreaterThanOrEqual(2)
        }
        expect(paint.cells.at(-1)!.bottom).toBeGreaterThanOrEqual(2)
        expect(paint.cells.slice(0, -1).every((c) => c.bottom === 0)).toBe(true)
        expectStandsOut(line, ground, `${colour} line, ${theme}`)
        // Filled: the name's cell is the line's colour, and its words reach 4.5:1 on it. The
        // rest band stays the heading's own background under the fill.
        expect(paint.head.fill).toContain(line)
        expect(paint.head.name).toBe(on)
        const words = contrast(paint.head.name, line)
        expect(words, `${colour} words, ${theme}: ${words.toFixed(2)}:1`).toBeGreaterThanOrEqual(
          4.5,
        )
        expect(paint.head.ground).toBe(ground['rest-band-green'])
      }
    })
  }

  test('unfilled, the name keeps its own ink, and the rest band shows inside the line', async ({
    page,
  }) => {
    await openApp(page, { seed: labsOn({ todayBorder: 'ink' }) })
    await expect(page.locator('html')).not.toHaveAttribute('data-today-fill', /.*/)
    const grid = page.getByTestId('exercise-grid').first()
    const paint = await laptopPaint(grid)
    expect(paint.head.content).not.toBe('none')
    expect(paint.head.fill).toBe('none')
    expect(paint.head.name).not.toBe((await chosen(page)).on)
  })

  test('None, the default, marks nothing: the week is as it was (K36)', async ({ page }) => {
    await openApp(page)
    await expect(page.locator('html')).toHaveAttribute('data-today-border', 'none')
    const paint = await laptopPaint(page.getByTestId('exercise-grid').first())
    expect(paint.head.content).toBe('none')
    expect(paint.head.ground).toBe('rgba(0, 0, 0, 0)')
    for (const cell of paint.cells) expect(cell.content).toBe('none')
  })
})

/** Today's boxes as the folded week paints them: the name's box and a box in each row. */
function foldedPaint(grid: Locator) {
  return grid.evaluate((g) => {
    const th = g.querySelector<HTMLElement>('th[data-today="true"]')!
    const button = th.querySelector<HTMLElement>('[data-slot="rest-day-button"]')!
    const cells = [...g.querySelectorAll('tbody > tr')]
      .map((r) => r.querySelector<HTMLElement>('td[data-today="true"]'))
      .filter((c): c is HTMLElement => c !== null)
    return {
      ring: getComputedStyle(button).boxShadow,
      fill: getComputedStyle(button).backgroundColor,
      name: getComputedStyle(button.querySelector('[data-slot="day-name"]')!).color,
      head: getComputedStyle(th, '::before').content,
      // The last row's rest box, under today's box in the same cell.
      rest: cells.length ? getComputedStyle(cells.at(-1)!, '::before').content : 'none',
      boxes: cells.map((c) => {
        const a = getComputedStyle(c, '::after')
        return {
          content: a.content,
          width: parseFloat(a.borderTopWidth),
          colour: a.borderTopColor,
          radius: parseFloat(a.borderTopLeftRadius),
          top: parseFloat(a.top),
          bottom: parseFloat(a.bottom),
        }
      }),
    }
  })
}

async function checkFolded(page: Page, theme: Theme): Promise<void> {
  const grid = page.getByTestId('exercise-grid').first()
  await expect(page.locator('html')).toHaveAttribute('data-today-border', 'orange')
  // Today rests too, so each box sits with the rest day's box in its cell, the last row's too.
  const wed = grid.getByRole('button', { name: /^Wed 21 October, today, / })
  await wed.click()
  await expect(wed).toHaveAttribute('aria-pressed', 'true')
  const ground = await grounds(page)
  for (const colour of COLOURS) {
    await pick(page, colour)
    const { line, on } = await chosen(page)
    const paint = await foldedPaint(grid)
    expect(paint.rest).not.toBe('none')
    // No column line folded: the name lines break the column, so a box in each cell instead.
    expect(paint.head).toBe('none')
    expect(paint.ring).toContain(line)
    expect(paint.boxes.length).toBeGreaterThan(0)
    for (const box of paint.boxes) {
      expect(box.content).not.toBe('none')
      expect(box.colour).toBe(line)
      expect(box.width).toBeGreaterThanOrEqual(2)
      expect(box.radius).toBeGreaterThan(0)
      expect(box.top).toBeGreaterThan(0)
      expect(box.bottom).toBeGreaterThan(0)
    }
    expectStandsOut(line, ground, `${colour} box, ${theme}`)
    // Filled: the name's box is the line's colour, its words 4.5:1 on it.
    expect(paint.fill).toBe(line)
    expect(paint.name).toBe(on)
    const words = contrast(paint.name, line)
    expect(words, `${colour} words, ${theme}: ${words.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
  }
}

test.describe('today’s border on the folded week (K352, K353)', () => {
  test.use({ viewport: { width: 375, height: 800 } })

  for (const theme of THEMES) {
    test(`a box round today’s name and each of its boxes, ${theme}`, async ({ page }) => {
      await openApp(page, { theme, seed: labsOn({ todayBorder: 'orange', todayFill: true }) })
      await checkFolded(page, theme)
    })
  }

  test('None marks nothing folded (K36)', async ({ page }) => {
    await openApp(page)
    const paint = await foldedPaint(page.getByTestId('exercise-grid').first())
    expect(paint.ring).toBe('none')
    for (const box of paint.boxes) expect(box.content).toBe('none')
  })
})

test.describe('today’s border on a phone’s strip (K252, K352)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  for (const theme of THEMES) {
    test(`a box round today’s name, each of its boxes and the names’ copy, ${theme}`, async ({
      page,
    }) => {
      await openApp(page, { theme, seed: labsOn({ todayBorder: 'orange', todayFill: true }) })
      const grid = page.getByTestId('exercise-grid').first()
      await expect(grid).toHaveAttribute('data-strip', '')
      // Today is in view: the strip opens at its end.
      await expect(grid.locator('th[data-today="true"]')).toBeInViewport()
      await checkFolded(page, theme)
      // The copy of the names over the strip (K344) boxes today as the names do.
      const copy = await page.evaluate(() => {
        const day = document.querySelector<HTMLElement>(
          '[data-slot="day-head-copy"][data-today="true"] > [data-slot="rest-day-copy"]',
        )!
        return getComputedStyle(day).boxShadow
      })
      expect(copy).toContain((await chosen(page)).line)
    })
  }
})

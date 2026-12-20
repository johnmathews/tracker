// Today's highlight (K363, Settings › Labs; the setting keeps K352's key, `todayBorder`): a colour
// fills today's day name, its words in the colour's -on, and nothing else marks today. No line
// anywhere: not round the column on a laptop, not round the name or each box on a phone. Checked
// in every colour, on a laptop, on the folded week and on a phone's strip, in both themes. axe
// measures neither a pseudo-element's paint nor a border (memory: axe blind spots), so this reads
// the painted colours with getComputedStyle and works out the words' WCAG ratio on the fill itself.
// "No line" is measured as every border, outline and box-shadow in the grid (and the names' copy)
// being the same as with None. With None the week is as it was (K36): nothing marks today.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { THEMES, labsOn, openApp, settle, type Theme } from './support'

const COLOURS = ['orange', 'pale-red', 'ink', 'violet', 'sand'] as const
type Colour = (typeof COLOURS)[number] | 'none'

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

/** The chosen colour's fill and its words, from the root as App sets them. */
function chosen(page: Page): Promise<{ fill: string; on: string }> {
  return page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.backgroundColor = 'var(--today-line)'
    probe.style.color = 'var(--today-on)'
    document.body.append(probe)
    const s = getComputedStyle(probe)
    const out = { fill: s.backgroundColor, on: s.color }
    probe.remove()
    return out
  })
}

/** Picks a colour on the root, as App does from Settings › Labs. */
async function pick(page: Page, colour: Colour): Promise<void> {
  await page.evaluate((c) => document.documentElement.setAttribute('data-today-border', c), colour)
  await settle(page)
}

/**
 * Every line the grid and the names' copy paint: each element's and pseudo-element's borders,
 * outline and box-shadow, in document order. Equal under a colour and under None means the
 * highlight draws no line anywhere.
 */
function lines(grid: Locator): Promise<string[]> {
  return grid.evaluate((g) => {
    const roots = [g, ...document.querySelectorAll<HTMLElement>('[data-slot="day-head-copy"]')]
    const out: string[] = []
    for (const root of roots) {
      for (const el of [root, ...root.querySelectorAll('*')]) {
        for (const pseudo of [null, '::before', '::after']) {
          const s = getComputedStyle(el, pseudo)
          // A pseudo-element that isn't drawn paints no line, as one drawn with none.
          if (pseudo && s.content === 'none') {
            out.push('- - - - | - | none')
            continue
          }
          const sides = ['Top', 'Right', 'Bottom', 'Left'].map((side) => {
            const w = s.getPropertyValue(`border-${side.toLowerCase()}-width`)
            const style = s.getPropertyValue(`border-${side.toLowerCase()}-style`)
            const colour = s.getPropertyValue(`border-${side.toLowerCase()}-color`)
            return style === 'none' || parseFloat(w) === 0 ? '-' : `${w} ${colour}`
          })
          const outline = s.outlineStyle === 'none' ? '-' : `${s.outlineWidth} ${s.outlineColor}`
          out.push(`${sides.join(' ')} | ${outline} | ${s.boxShadow}`)
        }
      }
    }
    return out
  })
}

/** Today's heading as a laptop paints it: the fill (the heading's ::before) and the name. */
function laptopPaint(grid: Locator) {
  return grid.evaluate((g) => {
    const th = g.querySelector<HTMLElement>('th[data-today="true"]')!
    const head = getComputedStyle(th, '::before')
    const button = th.querySelector<HTMLElement>('[data-slot="rest-day-button"]')!
    return {
      content: head.content,
      fill: head.backgroundColor,
      top: head.top,
      bottom: head.bottom,
      left: head.left,
      right: head.right,
      radiusTop: parseFloat(head.borderTopLeftRadius),
      radiusBottom: parseFloat(head.borderBottomLeftRadius),
      border: ['Top', 'Right', 'Bottom', 'Left'].map((side) =>
        parseFloat(head.getPropertyValue(`border-${side.toLowerCase()}-width`)),
      ),
      name: getComputedStyle(th.querySelector('[data-slot="day-name"]')!).color,
      button: getComputedStyle(button).backgroundColor,
      ground: getComputedStyle(th).backgroundColor,
    }
  })
}

test.describe('today’s highlight on a laptop (K363)', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  for (const theme of THEMES) {
    test(`each colour fills today’s name, its words read, and nothing draws a line, ${theme}`, async ({
      page,
    }) => {
      await openApp(page, { theme })
      const grid = page.getByTestId('exercise-grid').first()
      await expect(page.locator('html')).toHaveAttribute('data-today-border', 'none')
      // Today, Wednesday, rests too, so the fill lies over its band.
      const wed = grid.getByRole('button', { name: /^Wed 21 October, today, / })
      await wed.click()
      await expect(wed).toHaveAttribute('aria-pressed', 'true')
      await page.mouse.move(4, 450)
      await settle(page)
      const none = await lines(grid)
      const band = (await laptopPaint(grid)).ground
      for (const colour of COLOURS) {
        await pick(page, colour)
        const { fill, on } = await chosen(page)
        const paint = await laptopPaint(grid)
        // The heading's fill: the colour, down to the day names' rule, the rest band's inset in
        // from the column's edges, rounded at the top only, with no border of its own.
        expect(paint.content).not.toBe('none')
        expect(paint.fill).toBe(fill)
        expect([paint.top, paint.bottom]).toEqual(['0px', '0px'])
        expect([paint.left, paint.right]).toEqual(['6px', '6px'])
        expect(paint.radiusTop).toBeGreaterThan(0)
        expect(paint.radiusBottom).toBe(0)
        expect(paint.border).toEqual([0, 0, 0, 0])
        // The name's button lets the fill through; the rest band stays the heading's own ground.
        expect(paint.button).toBe('rgba(0, 0, 0, 0)')
        expect(paint.ground).toBe(band)
        // The words in the colour's -on, at least 4.5:1 on the fill.
        expect(paint.name).toBe(on)
        const words = contrast(paint.name, fill)
        expect(words, `${colour} words, ${theme}: ${words.toFixed(2)}:1`).toBeGreaterThanOrEqual(
          4.5,
        )
        // No line anywhere: every border, outline and shadow is as with None.
        expect(await lines(grid)).toEqual(none)
      }
    })
  }

  test('an account’s stored todayFill, off, doesn’t stop the fill: the switch is gone', async ({
    page,
  }) => {
    await openApp(page, { seed: labsOn({ todayBorder: 'orange', todayFill: false }) })
    await expect(page.locator('html')).toHaveAttribute('data-today-border', 'orange')
    await expect(page.locator('html')).not.toHaveAttribute('data-today-fill', /.*/)
    const paint = await laptopPaint(page.getByTestId('exercise-grid').first())
    expect(paint.fill).toBe((await chosen(page)).fill)
    expect(paint.name).toBe((await chosen(page)).on)
  })

  test('None, the default, marks nothing: the week is as it was (K36)', async ({ page }) => {
    await openApp(page)
    await expect(page.locator('html')).toHaveAttribute('data-today-border', 'none')
    const paint = await laptopPaint(page.getByTestId('exercise-grid').first())
    expect(paint.content).toBe('none')
    expect(paint.ground).toBe('rgba(0, 0, 0, 0)')
  })
})

/** Today's name as the folded week paints it: the name's button and, on a strip, its copy. */
function foldedPaint(grid: Locator) {
  return grid.evaluate((g) => {
    const th = g.querySelector<HTMLElement>('th[data-today="true"]')!
    const button = th.querySelector<HTMLElement>('[data-slot="rest-day-button"]')!
    const copy = document.querySelector<HTMLElement>(
      '[data-slot="day-head-copy"][data-today="true"] > [data-slot="rest-day-copy"]',
    )
    return {
      head: getComputedStyle(th, '::before').content,
      fill: getComputedStyle(button).backgroundColor,
      ring: getComputedStyle(button).boxShadow,
      radius: parseFloat(getComputedStyle(button).borderTopLeftRadius),
      name: getComputedStyle(button.querySelector('[data-slot="day-name"]')!).color,
      copy: copy
        ? {
            fill: getComputedStyle(copy).backgroundColor,
            ring: getComputedStyle(copy).boxShadow,
            words: getComputedStyle(copy.querySelector('span')!).color,
          }
        : null,
    }
  })
}

async function checkFolded(page: Page, theme: Theme, strip: boolean): Promise<void> {
  const grid = page.getByTestId('exercise-grid').first()
  // Today rests too, so its boxes sit in the rest day's box, which keeps its own look.
  const wed = grid.getByRole('button', { name: /^Wed 21 October, today, / })
  await wed.click()
  await expect(wed).toHaveAttribute('aria-pressed', 'true')
  await pick(page, 'none')
  const none = await lines(grid)
  for (const colour of COLOURS) {
    await pick(page, colour)
    const { fill, on } = await chosen(page)
    const paint = await foldedPaint(grid)
    // No column fill folded: the name's button is filled, rounded, with no ring.
    expect(paint.head).toBe('none')
    expect(paint.fill).toBe(fill)
    expect(paint.ring).toBe('none')
    expect(paint.radius).toBeGreaterThan(0)
    expect(paint.name).toBe(on)
    const words = contrast(paint.name, fill)
    expect(words, `${colour} words, ${theme}: ${words.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
    if (strip) {
      // The copy of the names over the strip (K344) fills today's name as the names do.
      expect(paint.copy).not.toBeNull()
      expect(paint.copy!.fill).toBe(fill)
      expect(paint.copy!.ring).toBe('none')
      expect(paint.copy!.words).toBe(on)
    }
    // No box round the name or any of today's boxes: every line is as with None.
    expect(await lines(grid)).toEqual(none)
  }
}

test.describe('today’s highlight on the folded week (K363)', () => {
  test.use({ viewport: { width: 375, height: 800 } })

  for (const theme of THEMES) {
    test(`today’s name filled, and no box round it or its boxes, ${theme}`, async ({ page }) => {
      await openApp(page, { theme, seed: labsOn({ todayBorder: 'orange' }) })
      await expect(page.locator('html')).toHaveAttribute('data-today-border', 'orange')
      await checkFolded(page, theme, false)
    })
  }

  test('None marks nothing folded (K36)', async ({ page }) => {
    await openApp(page)
    const grid = page.getByTestId('exercise-grid').first()
    const paint = await foldedPaint(grid)
    expect(paint.ring).toBe('none')
    // The name keeps the look a colour would replace.
    await pick(page, 'orange')
    const filled = await foldedPaint(grid)
    expect(paint.fill).not.toBe(filled.fill)
    expect(paint.name).not.toBe(filled.name)
  })
})

test.describe('today’s highlight on a phone’s strip (K252, K363)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  for (const theme of THEMES) {
    test(`today’s name and its copy filled, and no box anywhere, ${theme}`, async ({ page }) => {
      await openApp(page, { theme, seed: labsOn({ todayBorder: 'orange' }) })
      const grid = page.getByTestId('exercise-grid').first()
      await expect(grid).toHaveAttribute('data-strip', '')
      // Today is in view: the strip opens at its end.
      await expect(grid.locator('th[data-today="true"]')).toBeInViewport()
      await checkFolded(page, theme, true)
    })
  }
})

// A tracker's colour (K434, mockup 261229-today-and-colours, 2A): a line under its name in the band,
// Edit plan's bar and a phone on its side's title line, as wide as the name. None without a colour.
// It is drawn by ::after (`tint-line` in main.css), so it is measured from the computed styles.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { THEMES, expectNoAxeViolations, openApp, settle, type MockState } from './support'

const COLOURS = {
  blue: ['#2f6fd0', '#74a8f5'],
  teal: ['#0f8a8a', '#4fc4c4'],
  violet: ['#7a4fc4', '#b394f0'],
  pink: ['#c2407f', '#f083b4'],
  orange: ['#cc5a17', '#f59256'],
  yellow: ['#b58100', '#f0c040'],
  brown: ['#8a5a3c', '#c99a78'],
} as const
type Colour = keyof typeof COLOURS

const bandName = (page: Page) => page.getByTestId('band-name')
const barField = (page: Page) =>
  page.locator('[data-slot="bar"] [data-slot="bar-name"] [data-slot="title-field"]')

/** The first tracker in `colour`, named `name` when given. */
const coloured =
  (colour?: Colour, name?: string) =>
  (s: MockState): void => {
    if (colour) s.trackers[0]!.colour = colour
    if (name) s.trackers[0]!.name = name
  }

const rgb = (hex: string): string =>
  `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`

/** The line as drawn: its box in the page, its colour, and the box of the name's words over it. */
function lineOf(el: Locator) {
  return el.evaluate((node) => {
    const css = getComputedStyle(node, '::after')
    const box = node.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(node)
    const words = range.getBoundingClientRect()
    const left = box.left + parseFloat(css.left)
    const top = box.top + parseFloat(css.top)
    return {
      colour: css.backgroundColor,
      left,
      right: box.right - parseFloat(css.right),
      top,
      bottom: top + parseFloat(css.height),
      height: parseFloat(css.height),
      u: parseFloat(getComputedStyle(node).getPropertyValue('--u')) || 1,
      words: { left: words.left, right: words.right, top: words.top, bottom: words.bottom },
      box: { right: box.right, bottom: box.bottom },
    }
  })
}

/** The line is as wide as the name's words, under their middle, and inside the box that clips it. */
async function expectUnderName(el: Locator, colour: string): Promise<void> {
  const l = await lineOf(el)
  expect(l.colour).toBe(rgb(colour))
  expect(Math.abs(l.left - l.words.left)).toBeLessThanOrEqual(1.5)
  expect(Math.abs(l.right - l.words.right)).toBeLessThanOrEqual(1.5)
  expect(l.height).toBeGreaterThanOrEqual(5)
  expect(l.top).toBeGreaterThan((l.words.top + l.words.bottom) / 2)
  expect(l.bottom).toBeLessThanOrEqual(l.box.bottom + 0.5)
}

function contrast(a: string, b: string): number {
  const luminance = (colour: string): number => {
    const [r, g, bl] = colour
      .match(/[\d.]+/g)!
      .slice(0, 3)
      .map((c) => Number(c) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!
  }
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light! + 0.05) / (dark! + 0.05)
}

for (const [i, theme] of THEMES.entries()) {
  test(`the band and Edit plan's bar draw the line under the name, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openApp(page, { theme, seed: coloured('violet') })
    await settle(page)
    await expectUnderName(bandName(page), COLOURS.violet[i]!)
    await expectNoAxeViolations(page)
    await page.keyboard.press('e')
    await barField(page).waitFor()
    await settle(page)
    await expectUnderName(barField(page), COLOURS.violet[i]!)
    await expectNoAxeViolations(page)
  })

  test(`each colour is at least 3:1 on the page, ${theme}`, async ({ page }) => {
    await openApp(page, { theme, seed: coloured('blue') })
    await settle(page)
    const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    for (const [colour, values] of Object.entries(COLOURS)) {
      await bandName(page).evaluate(
        (el, c) => el.style.setProperty('--tracker', `var(--tracker-${c})`),
        colour,
      )
      const { colour: drawn } = await lineOf(bandName(page))
      expect(drawn, colour).toBe(rgb(values[i]!))
      expect(contrast(drawn, canvas), colour).toBeGreaterThanOrEqual(3)
    }
  })
}

test('no colour draws no line, and paper has none', async ({ page }) => {
  await openApp(page)
  await settle(page)
  expect((await lineOf(bandName(page))).colour).toBe('rgba(0, 0, 0, 0)')
  await bandName(page).evaluate((el) => el.style.setProperty('--tracker', 'var(--tracker-blue)'))
  await page.emulateMedia({ media: 'print' })
  expect(await bandName(page).evaluate((el) => getComputedStyle(el, '::after').display)).toBe(
    'none',
  )
})

test('on a phone the line is under the name', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openApp(page, { seed: coloured('teal') })
  await settle(page)
  await expectUnderName(bandName(page), COLOURS.teal[0])
})

test('a name too long for its place is cut, and the line with it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openApp(page, {
    seed: coloured('teal', 'Morning mobility and the long hip routine before work, daily'),
  })
  await settle(page)
  const l = await lineOf(bandName(page))
  expect(l.words.right).toBeGreaterThan(l.box.right)
  expect(l.right).toBeCloseTo(l.box.right, 0)
  expect(l.right).toBeLessThanOrEqual(390)
})

test('a phone on its side draws it on the title line, in Edit plan too', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await openApp(page, { seed: coloured('orange') })
  await settle(page)
  const title = page.locator('section[data-tracker="exercise"]:not([inert], [inert] *) h2')
  await expectUnderName(title, COLOURS.orange[0])
  await page.keyboard.press('e')
  const field = page.getByTestId('name-field-exercise').first()
  await field.waitFor()
  await settle(page)
  await expectUnderName(field, COLOURS.orange[0])
})

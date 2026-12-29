// Where you are in the trackers (K443, K499): a dot for Today and one for each tracker, the one on show
// filled. A row under the band's name, with room of its own in a window 900px tall or more, and more of it from 1100px (E), and
// in the gap over the day names in a shorter one (D); down the left margin where the week folds
// (A). Edit plan has no dots, and the days stay put as it opens and closes, whichever it is.
import { expect, test, type Page } from '@playwright/test'
import { openApp, settle, type MockState } from './support'

const dots = (page: Page) => page.locator('[data-slot="position-dots"]')
const dot = (page: Page, name: string) => dots(page).getByRole('button', { name, exact: true })
const bandName = (page: Page) => page.locator('[data-slot="band-name"]')
/** The filled dot, pressable or not. */
const filled = (page: Page) => dots(page).locator('[aria-current], [data-current]')

/** Cardio, with more rows than any window here holds. */
const tall = (s: MockState) => {
  const plans = (s as unknown as { cardio: { plans: Record<string, Record<string, unknown>[]> } })
    .cardio.plans
  const week = Object.keys(plans)[0]!
  for (let i = 0; i < 24; i++)
    plans[week]!.push({ id: `ride${i}`, name: `Ride ${i}`, duration: 1200, target: 1 })
}

/**
 * A press where a dot is, by the mouse itself: Playwright's own click first scrolls a target under
 * the band "into view", which no mouse does.
 */
async function press(page: Page, name: string): Promise<void> {
  const b = (await dot(page, name).boundingBox())!
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
}

/** Where things are: the name's foot, the band's, each dot's target and ring, the day names. */
const layout = (page: Page, tracker: string) =>
  page.evaluate((tracker) => {
    const box = (el: Element) => {
      const { left, right, top, bottom, width, height } = el.getBoundingClientRect()
      return { left, right, top, bottom, width, height }
    }
    const screen = document.querySelector(`[data-planner-screen][data-tracker="${tracker}"]`)!
    const targets = [...document.querySelectorAll('[data-slot="position-dot"]')]
    return {
      name: box(document.querySelector('[data-slot="band-title"]')!),
      line: (() => {
        const name = document.querySelector('[data-slot="band-name"]')!
        const line = getComputedStyle(name, '::after')
        return name.getBoundingClientRect().top + parseFloat(line.top) + parseFloat(line.height)
      })(),
      band: box(document.querySelector('[data-slot="week-band"]')!),
      targets: targets.map(box),
      rings: targets.map((t) => box(t.firstElementChild!)),
      days: box(screen.querySelector('thead button')!),
      margin: parseFloat(getComputedStyle(screen).paddingLeft),
      wide: document.documentElement.scrollWidth - innerWidth,
    }
  }, tracker)

/** The top of the day names and of each row of a tracker's screen, on the week or in Edit plan. */
const tops = (page: Page, tracker: string) =>
  page.evaluate(
    (tracker) =>
      [
        ...document.querySelectorAll(
          `[data-planner-screen][data-tracker="${tracker}"] :is(thead > tr > th, tr[data-row-kind] > td:nth-child(2))`,
        ),
      ].map((el) => el.getBoundingClientRect().top),
    tracker,
  )

async function editPlan(page: Page, on: boolean): Promise<void> {
  await page.keyboard.press('e')
  await page.locator(on ? 'html.edit-screens' : 'html.planner-screens').waitFor()
  await settle(page)
  await page.waitForTimeout(400)
}

for (const { width, height, room } of [
  { width: 1024, height: 560, room: 0 },
  { width: 1280, height: 800, room: 0 },
  { width: 1440, height: 899, room: 0 },
  { width: 1440, height: 900, room: 24 },
  { width: 1920, height: 1099, room: 24 },
  { width: 1920, height: 1100, room: 36 },
  { width: 2560, height: 1300, room: 36 },
])
  test.describe(`a row under the name, ${width}×${height}`, () => {
    test.use({ viewport: { width, height } })

    test(`${room ? 'with room of its own' : 'in the gap already there'}, clear of the name and the day names`, async ({
      page,
    }) => {
      await openApp(page, { today: true })
      await expect(filled(page)).toHaveAccessibleName('Today')
      await press(page, 'Strength')
      await expect(bandName(page)).toHaveText('Strength')
      await page.waitForTimeout(600)
      const l = await layout(page, 'exercise')
      const u = Math.min(1.6, Math.max(0.75, Math.min(width / 1280, height / 800)))
      const plain = u * 28 + Math.max(30, u * 40) * 1.1 + u * 12 + 1
      expect(l.band.height).toBeCloseTo(plain + u * room, 0)
      expect(l.targets).toHaveLength(4)
      for (const t of l.targets) {
        expect(t.width).toBeGreaterThanOrEqual(24)
        expect(t.height).toBeGreaterThanOrEqual(24)
        expect(t.top).toBeGreaterThanOrEqual(l.name.bottom - 0.5)
        expect(t.bottom).toBeLessThanOrEqual(l.days.top + 0.5)
      }
      expect(l.rings[0]!.left + l.rings[3]!.right).toBeCloseTo(width, 0)
      if (room) {
        // Midway between the tracker's colour line and the hairline (K499), with air to see.
        const above = l.rings[0]!.top - l.line
        const below = l.band.bottom - 1 - l.rings[0]!.bottom
        expect(Math.abs(above - below)).toBeLessThan(1)
        expect(above).toBeGreaterThan(u * (room === 36 ? 15 : 9))
      }
      expect(l.wide).toBe(0)
    })

    test('Edit plan has no dots, and no day or row moves as it opens and closes', async ({
      page,
    }) => {
      await openApp(page)
      await page.mouse.move(width / 2, height / 2)
      const week = await tops(page, 'exercise')
      expect(week.length).toBeGreaterThan(8)
      await editPlan(page, true)
      await expect(dots(page)).toHaveCount(0)
      const edit = await tops(page, 'exercise')
      expect(edit).toHaveLength(week.length)
      for (const [i, top] of edit.entries()) expect(Math.abs(top - week[i]!)).toBeLessThan(1)
      await editPlan(page, false)
      expect(await tops(page, 'exercise')).toEqual(week)
    })
  })

for (const { width, height } of [
  { width: 1280, height: 800 },
  { width: 1920, height: 950 },
])
  test(`scrolled inside a tall tracker, the dots stay clear of the stuck day names, ${width}×${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await openApp(page, { today: true, seed: tall })
    await press(page, 'Cardio')
    await page.waitForTimeout(600)
    await page.evaluate(() => scrollBy({ top: 300, behavior: 'instant' }))
    await settle(page)
    const at = await page.evaluate(() => {
      const rings = [...document.querySelectorAll('[data-slot="position-dot"] > span')]
      const range = document.createRange()
      const heads = [
        ...document.querySelectorAll('[data-planner-screen][data-tracker="cardio"] thead button'),
      ]
      const words = heads.map((h) => {
        // The top of its capitals, about 0.35em over the middle of its line.
        range.selectNodeContents(h)
        const line = range.getClientRects()[0]!
        return line.top + line.height / 2 - 0.35 * parseFloat(getComputedStyle(h).fontSize)
      })
      const mid = rings[1]!.getBoundingClientRect()
      return {
        ring: Math.max(...rings.map((r) => r.getBoundingClientRect().bottom)),
        words: Math.min(...words),
        hit: !!document
          .elementFromPoint(mid.x + mid.width / 2, mid.y + mid.height / 2)
          ?.closest('[data-slot="position-dot"]'),
      }
    })
    expect(at.ring + 4).toBeLessThan(at.words)
    expect(at.hit).toBe(true)
    await expect(filled(page)).toHaveAccessibleName('Cardio')
    // Tab along the dots leaves the page where it is.
    const y = await page.evaluate(() => scrollY)
    await page
      .locator('[data-slot="week-band"] [data-slot="sidebar-toggle"]')
      .evaluate((el: HTMLElement) => el.focus({ preventScroll: true }))
    for (const name of ['Today', 'Strength', 'Cardio', 'Food']) {
      await page.keyboard.press('Tab')
      await expect(dot(page, name)).toBeFocused()
    }
    await page.waitForTimeout(400)
    expect(await page.evaluate(() => scrollY)).toBe(y)
    await expect(bandName(page)).toHaveText('Cardio')
    await press(page, 'Today')
    await expect(bandName(page)).toHaveText('Today')
  })

test.describe('a laptop, 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('the dot fills as the name changes, whatever makes the move', async ({ page }) => {
    await openApp(page, { today: true })
    // Both read in one frame, every frame of a move by a dot, the wheel and the arrow.
    await page.evaluate(() => {
      const w = window as unknown as { apart: string[]; seen: Set<string> }
      w.apart = []
      w.seen = new Set()
      const look = () => {
        const name = document.querySelector('[data-slot="band-name"]')!.textContent!.trim()
        const on = [...document.querySelectorAll('[data-slot="position-dot"][aria-current]')].map(
          (d) => d.getAttribute('aria-label'),
        )
        if (on.length !== 1 || on[0] !== name) w.apart.push(`${name}: ${on.join()}`)
        w.seen.add(name)
        requestAnimationFrame(look)
      }
      // At once: a frame later, the press below can have come first.
      look()
    })
    await press(page, 'Food')
    await page.waitForTimeout(600)
    await page.mouse.move(640, 500)
    for (let i = 0; i < 2; i++) {
      await page.mouse.wheel(0, -100)
      await page.waitForTimeout(200)
    }
    await expect(bandName(page)).toHaveText('Cardio')
    await page.waitForTimeout(600)
    await page.getByTestId('to-diet').first().click()
    await expect(bandName(page)).toHaveText('Food')
    await page.waitForTimeout(600)
    const w = await page.evaluate(() => {
      const { apart, seen } = window as unknown as { apart: string[]; seen: Set<string> }
      return { apart, seen: [...seen] }
    })
    expect(w.apart).toEqual([])
    expect(w.seen).toEqual(['Today', 'Food', 'Cardio'])
  })

  test('the keyboard: focus shows the name at once, and Enter goes there', async ({ page }) => {
    await openApp(page, { today: true })
    await page.locator('[data-slot="week-band"] [data-slot="sidebar-toggle"]').focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(dot(page, 'Strength')).toBeFocused()
    await expect(page.locator('[data-slot="tooltip-content"]')).toContainText('Strength')
    await page.keyboard.press('Enter')
    await expect(bandName(page)).toHaveText('Strength')
    await expect(dot(page, 'Strength')).toBeFocused()
  })

  test('one screen has no dots: a lone tracker on a week without Today', async ({ page }) => {
    await openApp(page, { seed: (s) => void s.trackers.splice(1) })
    await expect(page.locator('[data-slot="position-dot"]')).toHaveCount(2)
    await page.keyboard.press('ArrowLeft')
    await expect(page.getByTestId('band-this-week-button')).toBeVisible()
    await expect(dots(page)).toHaveCount(0)
    await expect(bandName(page)).toHaveText('Strength')
  })

  test('none on paper', async ({ page }) => {
    await openApp(page)
    await expect(dots(page)).toBeVisible()
    await page.emulateMedia({ media: 'print' })
    await expect(dots(page)).toBeHidden()
  })
})

for (const { name, width, height } of [
  { name: 'a phone', width: 390, height: 844 },
  { name: 'an iPad held upright', width: 820, height: 1180 },
])
  test.describe(`${name}, ${width}×${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

    test('down the left margin, in the middle, only showing the position', async ({ page }) => {
      await openApp(page, { today: true })
      await expect(dots(page).getByRole('button')).toHaveCount(0)
      await expect(filled(page)).toHaveAttribute('data-id', ':today')
      await page.getByTestId('to-exercise').first().click()
      await expect(bandName(page)).toHaveText('Strength')
      await expect(filled(page)).toHaveAttribute('data-id', 'exercise')
      await page.waitForTimeout(800)
      const l = await layout(page, 'exercise')
      expect((l.rings[0]!.top + l.rings[3]!.bottom) / 2).toBeCloseTo(height / 2, 0)
      for (const r of l.rings) {
        expect(r.left).toBeGreaterThanOrEqual(2)
        expect(r.right).toBeLessThanOrEqual(l.margin)
      }
      // A finger there reaches the page under it.
      const hit = await page.evaluate(
        ({ x, y }) => !!document.elementFromPoint(x, y)?.closest('[data-slot="position-dots"]'),
        { x: l.rings[1]!.left + 4, y: l.rings[1]!.top + 4 },
      )
      expect(hit).toBe(false)
      expect(l.wide).toBe(0)
    })
  })

test.describe('a finger on a wide screen, 1180×820', () => {
  test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true })

  test('the row only shows the position', async ({ page }) => {
    await openApp(page)
    await expect(dots(page)).toHaveAttribute('data-direction', 'row')
    await expect(dots(page).getByRole('button')).toHaveCount(0)
  })
})

test.describe('a phone on its side, 844×390', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

  test('no dots, as it has no band', async ({ page }) => {
    await openApp(page)
    await expect(dots(page)).toHaveCount(0)
  })
})

test.describe('forced colours, where a browser drops every background', () => {
  test.use({ viewport: { width: 1280, height: 800 }, forcedColors: 'active' })

  test('the line fills the dot on show, at the same size, and no other', async ({ page }) => {
    await openApp(page, { today: true })
    await expect(filled(page)).toHaveAccessibleName('Today')
    const rings = await dots(page)
      .locator('[data-slot="position-dot"] > span')
      .evaluateAll((all) =>
        all.map((el) => ({
          width: el.getBoundingClientRect().width,
          inside: el.clientWidth,
        })),
      )
    expect(rings).toHaveLength(4)
    expect(new Set(rings.map((r) => r.width)).size).toBe(1)
    expect(rings[0]!.inside).toBe(0)
    for (const r of rings.slice(1)) expect(r.inside).toBeGreaterThan(0)
  })
})

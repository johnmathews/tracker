// A phone held upright, by touch (K98). Edit plan draws no line along the window's top (K314).
// The fling test (K116, K118) was removed on 2026-12-10: it timed the browser's momentum frame by
// frame, and slow machines failed it at random (JOH-32).
import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { openApp, settle } from './support'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

test('Edit plan draws no line along the top on a phone either (K314)', async ({ page }) => {
  await openApp(page)
  await page.keyboard.press('e')
  await expect(page.getByTestId('edit-plan-button').filter({ hasText: 'Done' })).toHaveCount(1)
  await settle(page)
  await expect(page.locator('[data-slot="edit-frame"]')).toHaveCount(0)
})

/**
 * A finger moving from (x0, y0) to (x1, y1) in ten steps a frame apart, through Chrome's input
 * pipeline as `fling` above, then lifting.
 */
async function swipe(
  page: Page,
  cdp: CDPSession,
  [x0, y0]: [number, number],
  [x1, y1]: [number, number],
) {
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: x0, y: y0 }],
  })
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x0 + ((x1 - x0) * i) / 10, y: y0 + ((y1 - y0) * i) / 10 }],
    })
    await page.waitForTimeout(16)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

// An iPad held upright folds the week too, but keeps it: the phone has a strip of days instead
// (K252, rolling-days.spec.ts).
test.describe('on an iPad held upright', () => {
  test.use({ viewport: { width: 820, height: 1180 } })

  test('a sideways swipe goes to the next or the previous week, as ← and → do (K231)', async ({
    page,
  }) => {
    await openApp(page)
    const cdp = await page.context().newCDPSession(page)
    const week = page.getByTestId('week-label')
    await expect(week).toHaveText('19–25 October')
    // The first swipe starts on a day box: back on this week, the box is as it was, not marked.
    const day = page.locator('[data-slot="day-mark-button"]').nth(6)
    const label = await day.getAttribute('aria-label')
    const box = (await day.boundingBox())!
    const on: [number, number] = [box.x + box.width / 2, box.y + box.height / 2]

    // The tracker on show stays at rest just under the band, which is taller on another week, with
    // "View current week" (K130, K234).
    const rests = async () => {
      await page.waitForTimeout(400)
      return page.evaluate(() => {
        const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect()
        const screen = document.querySelector('[data-planner-screen]')!.getBoundingClientRect()
        return Math.round(screen.top - band.bottom)
      })
    }
    expect(await rests()).toBe(0)

    // The finger moving left brings in the next week, moving right the previous one.
    await swipe(page, cdp, on, [on[0] - 180, on[1] + 20])
    await expect(week).toHaveText('26 Oct – 1 Nov')
    expect(await rests()).toBe(0)
    await swipe(page, cdp, [80, 400], [280, 380])
    await expect(week).toHaveText('19–25 October')
    expect(await rests()).toBe(0)
    await expect(day).toHaveAttribute('aria-label', label!)
    await swipe(page, cdp, [80, 400], [280, 400])
    await expect(week).toHaveText('12–18 October')
    expect(await rests()).toBe(0)

    // A scroll up or down, and a short sideways movement, stay where they are.
    await swipe(page, cdp, [195, 600], [215, 300])
    await swipe(page, cdp, [200, 400], [160, 400])
    await page.waitForTimeout(300)
    await expect(week).toHaveText('12–18 October')
  })
})

test('along the top edge only the week band is pinned, the edit toggle inside it, so iOS Safari fills the status bar with its canvas (K233)', async ({
  page,
}) => {
  await openApp(page)
  await page.waitForTimeout(600)
  const edge = await page.evaluate(() => {
    // What is pinned at each point along the top edge: the nearest fixed or sticky box.
    const pinned = (x: number) => {
      for (let el = document.elementFromPoint(x, 1); el; el = el.parentElement) {
        const at = getComputedStyle(el).position
        if (at === 'fixed' || at === 'sticky') return el.getAttribute('data-slot')
      }
      return null
    }
    const band = document.querySelector('[data-slot="week-band"]')!
    const toggle = [...document.querySelectorAll('[data-slot="edit-toggle"]')].find(
      (t) => getComputedStyle(t).display !== 'none',
    )!
    return {
      pinned: [5, 100, 195, 290, 385].map(pinned),
      toggleInBand: band.contains(toggle),
      handles: document.querySelectorAll('[data-slot="bar-handle"]').length,
      canvas:
        getComputedStyle(band).backgroundColor === getComputedStyle(document.body).backgroundColor,
    }
  })
  expect(edge).toEqual({
    pinned: Array(5).fill('week-band'),
    toggleInBand: true,
    handles: 0,
    canvas: true,
  })
})

test('a tap on the band’s edit toggle opens Edit plan, and its pressed twin at the bar’s start closes it; a held finger opens nothing (1A, 2A)', async ({
  page,
}) => {
  await openApp(page)
  const cdp = await page.context().newCDPSession(page)
  const band = page.locator('[data-slot="week-band"]')
  const bar = page.locator('[data-slot="bar"]')
  const done = page.getByTestId('edit-plan-button').filter({ hasText: 'Done' })
  const toggle = band.getByRole('button', { name: 'Edit plan' })
  /** A finger held a second at (x, y), then lifted. */
  const holdAt = async (x: number, y: number) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await page.waitForTimeout(1000)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(300)
  }
  // The margin and a row's name, held: nothing opens.
  await holdAt(6, 500)
  await expect(done).toHaveCount(0)
  const name = (await page.getByTestId('item-name').first().boundingBox())!
  await holdAt(name.x + 4, name.y + name.height / 2)
  await expect(done).toHaveCount(0)
  // At the left end of the week's line, level with the title.
  const t = (await toggle.boundingBox())!
  const title = (await band.locator('h1').boundingBox())!
  expect(t.width).toBe(44)
  expect(t.x).toBeLessThan(16)
  expect(t.x + t.width).toBeLessThan(title.x)
  expect(Math.abs(t.y + t.height / 2 - (title.y + title.height / 2))).toBeLessThan(4)
  // A finger's tap where it is (Playwright's own tap scrolls first, onto the last tracker).
  /**
   * The tracker on show: the screen across the window's upper quarter. A screen a little taller
   * than the window (two-line rows, K340) snaps with its top a pixel or two above the window's.
   */
  const screen = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('section[data-planner-screen]')].findIndex((s) => {
        const r = s.getBoundingClientRect()
        return r.top <= innerHeight / 4 && r.bottom > innerHeight / 4
      }),
    )
  const before = await screen()
  await page.touchscreen.tap(t.x + t.width / 2, t.y + t.height / 2)
  await expect(done).toHaveCount(1)
  await expect(bar).toHaveClass(/sticky/)
  // The bar slides in (K210): measured at rest, both at once.
  await settle(page)
  await expect(bar.getByRole('button', { name: 'Edit plan', pressed: true })).toBeVisible()
  const [p, label] = await page.evaluate(() =>
    ['[data-slot="bar"] [data-slot="edit-toggle"]', '[data-testid="week-label"]'].map((q) => {
      const r = document.querySelector(q)!.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }),
  )
  // The folded bar's first line: the toggle at its left, the week centred.
  expect(p!.x).toBeLessThan(16)
  expect(Math.abs(p!.y + p!.height / 2 - (label!.y + label!.height / 2))).toBeLessThan(6)
  expect(Math.abs(label!.x + label!.width / 2 - 195)).toBeLessThan(2)
  // The tracker on show stays (K115).
  expect(await screen()).toBe(before)
  await holdAt(6, 600)
  await expect(done).toHaveCount(1)
  await page.touchscreen.tap(p!.x + p!.width / 2, p!.y + p!.height / 2)
  await expect(done).toHaveCount(0)
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await settle(page)
  expect(await screen()).toBe(before)
})

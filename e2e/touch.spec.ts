// A phone held upright, by touch (K98): Edit plan's frame is half its desktop width there (K117).
// The fling test (K116, K118) was removed on 2026-12-10: it timed the browser's momentum frame by
// frame, and slow machines failed it at random (JOH-32).
import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { openApp } from './support'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

test('Edit plan’s frame is a 4px line along the top on a phone, with no sides (K117, K162)', async ({
  page,
}) => {
  await openApp(page)
  await page.keyboard.press('e')
  const widths = await page.locator('[data-slot="edit-frame"]').evaluate((el) => {
    const s = getComputedStyle(el)
    return [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth]
  })
  expect(widths).toEqual(['4px', '0px', '0px', '0px'])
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

test('along the top edge only the week band is pinned, the handle inside it, so iOS Safari fills the status bar with its canvas (K233)', async ({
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
    // The handle on show: the band's (the bar's own, pinned, is for a phone on its side).
    const handle = [...document.querySelectorAll('[data-slot="bar-handle"]')].find(
      (h) => getComputedStyle(h).display !== 'none',
    )!
    const r = handle.getBoundingClientRect()
    return {
      pinned: [5, 100, 195, 290, 385].map(pinned),
      handleInBand: band.contains(handle),
      handle: { top: Math.round(r.top), centre: Math.round(r.left + r.width / 2) },
      canvas:
        getComputedStyle(band).backgroundColor === getComputedStyle(document.body).backgroundColor,
    }
  })
  expect(edge).toEqual({
    pinned: Array(5).fill('week-band'),
    handleInBand: true,
    handle: { top: 0, centre: 195 },
    canvas: true,
  })
})

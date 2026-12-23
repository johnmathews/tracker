// An open group shows whole at one of a tall tracker's touch stops (K403, amends K101): John, "we
// dont want grouped activities to be spread across multiple screens unless there are so many
// activities in a group that it becomes unavoidable". Touch screens only (his answer, 2026-12-23).
import { expect, test, type Page } from '@playwright/test'
import { openApp, settle } from './support'

const strength = (page: Page) => page.locator('[data-planner-screen][data-tracker="exercise"]')

/**
 * Fifteen exercises, the sixth to ninth in Core: on a 390 × 844 phone, K101's plain stops cut the
 * open group (its top under the day names at the foot, its foot below the window at the stop
 * before).
 */
const CORE = { x5: 'Core', x6: 'Core', x7: 'Core', x8: 'Core' }

/** The exercises' screen: its stops, the window under the band, and Core open's span in it. */
function measure(page: Page) {
  return strength(page).evaluate((screen) => {
    const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect().height
    const box = screen.getBoundingClientRect()
    const head = screen.querySelector('thead > tr')!.getBoundingClientRect().height
    const rows = [...screen.querySelectorAll<HTMLTableRowElement>('tr[data-row-group="g:core"]')]
    const cells = rows
      .flatMap((row) => [...row.cells].map((cell) => cell.getBoundingClientRect()))
      .filter((b) => b.height)
    return {
      room: window.innerHeight - band,
      height: box.height,
      stops: [...screen.querySelectorAll<HTMLElement>(':scope > [data-snap-stop]')].map((el) =>
        Number(el.dataset.snapStop),
      ),
      // As offsets from the screen's top, the heading's less the day names stuck over it.
      group: {
        top: Math.min(...cells.map((b) => b.top)) - box.top - head,
        bottom: Math.max(...cells.map((b) => b.bottom)) - box.top,
      },
    }
  })
}

/** K101's stops for a screen `height` tall in a window `room` tall: no groups. */
function plainStops(height: number, room: number): number[] {
  const over = Math.round(height - room)
  const step = Math.round(room * 0.8)
  const stops: number[] = []
  for (let at = step; at < over - step / 4; at += step) stops.push(at)
  return [...stops, over]
}

test.describe('a phone upright that snaps, 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('an open group shows whole, every member in the window, at one of its tracker’s stops', async ({
    page,
  }) => {
    await openApp(page, { moreExercises: 10, groups: CORE })
    const toggle = strength(page).getByTestId('group-toggle')
    await toggle.tap()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await settle(page)
    const { room, height, stops, group } = await measure(page)
    const shows = (at: number) => group.top >= at - 1 && group.bottom <= at + room + 1
    // The plain steps would never show it whole: the case K403 is for.
    expect(group.bottom - group.top).toBeLessThanOrEqual(room)
    expect([0, ...plainStops(height, room)].some(shows)).toBe(false)
    const stop = stops.find(shows)
    expect(stop, `stops ${stops.join(', ')}; group ${group.top}–${group.bottom}`).toBeDefined()

    // At rest on that stop, the heading and all four members are in the window, below the band
    // and the day names stuck under it.
    const rest = await strength(page).evaluate((screen) => {
      const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect()
      return screen.getBoundingClientRect().top + window.scrollY - band.height
    })
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), rest + stop!)
    await settle(page)
    const seen = await strength(page).evaluate((screen) => {
      const under =
        document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect().bottom +
        screen.querySelector('thead > tr')!.getBoundingClientRect().height
      const rows = [...screen.querySelectorAll<HTMLTableRowElement>('tr[data-row-group="g:core"]')]
      return rows.map((row) => {
        const boxes = [...row.cells].map((c) => c.getBoundingClientRect()).filter((b) => b.height)
        const top = Math.min(...boxes.map((b) => b.top))
        const bottom = Math.max(...boxes.map((b) => b.bottom))
        return {
          name: row.querySelector('th')!.textContent!.trim(),
          whole: top >= under - 1 && bottom <= window.innerHeight + 1,
        }
      })
    })
    expect(seen.map((r) => r.name)).toEqual([
      expect.stringContaining('Core'),
      expect.stringContaining('Exercise 5'),
      expect.stringContaining('Exercise 6'),
      expect.stringContaining('Exercise 7'),
      expect.stringContaining('Exercise 8'),
    ])
    expect(seen.filter((r) => !r.whole)).toEqual([])

    // Folded, the group has no stop of its own: the plain steps for the shorter screen.
    await toggle.tap()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await settle(page)
    await expect
      .poll(async () => {
        const now = await measure(page)
        return now.stops.join() === plainStops(now.height, now.room).join()
      })
      .toBe(true)
  })
})

test.describe('on a laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('an open group lays no stops: the wheel scrolls freely inside a tracker (K345)', async ({
    page,
  }) => {
    await openApp(page, { moreExercises: 10, groups: CORE })
    await strength(page).getByTestId('group-toggle').click()
    await settle(page)
    await expect(page.locator('[data-snap-stop]')).toHaveCount(0)
  })
})

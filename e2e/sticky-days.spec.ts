// The day names stay (K344, WeekGrid card, Day names stay): when a tracker's rows run past the
// window, its row of day names sticks under the week band on the week, and under the bar in Edit
// plan, while the rows scroll under it. Each tracker's names stick only within its own grid, so
// the next tracker's take over and two rows of names never stack. On a phone's strip, and a 14-day
// window held upright, the grid scrolls sideways and its own names can't stick: an aria-hidden copy
// of them, outside the grid, sticks in their place and moves sideways with the days. A focused box
// never rests under the names (WCAG 2.4.11), paper keeps its plain table, and the rest-day buttons
// are in the accessibility tree once.
import { expect, test, type Page } from '@playwright/test'
import { callUpBar, expectNoAxeViolations, leaveSettings, openApp, settle } from './support'
import { openTenRows } from './tenRows'

const SCREEN = (id: string) => `section[data-tracker="${id}"][data-planner-screen]`

/** Where the names stick: the week band's foot on the week, the bar's in Edit plan. */
function stickLine(page: Page): Promise<number> {
  return page.evaluate(() => {
    const edit = document.documentElement.classList.contains('edit-screens')
    const el = document.querySelector(`[data-slot="${edit ? 'bar' : 'week-band'}"]`)
    return el ? el.getBoundingClientRect().bottom : 0
  })
}

type Names = { top: number; bottom: number; copy: boolean; tableTop: number; tableBottom: number }

/**
 * The day names on show for tracker `id`: the copy where it is over the grid's own names (a grid
 * that scrolls sideways, its names gone above the band), else the grid's own heading row. With
 * the grid's top and foot.
 */
function names(page: Page, id: string): Promise<Names> {
  return page.evaluate((sel) => {
    const screen = document.querySelector(sel)!
    const table = screen.querySelector('[role="grid"]')!
    const copy = screen.querySelector<HTMLElement>('[data-slot="day-names-copy"]')
    const own = table.querySelector('thead > tr')!
    // The copy is always drawn, under the grid's own names until they go above it (K344).
    const shown =
      copy &&
      copy.getClientRects().length > 0 &&
      Number(getComputedStyle(copy).zIndex) > Number(getComputedStyle(own).zIndex)
    const box = (shown ? copy : own).getBoundingClientRect()
    const t = table.getBoundingClientRect()
    return {
      top: box.top,
      bottom: box.bottom,
      copy: Boolean(shown),
      tableTop: t.top,
      tableBottom: t.bottom,
    }
  }, SCREEN(id))
}

/**
 * Rest the page with tracker `id`'s screen's foot at the window's foot: a place the page rests on
 * every device, a tall screen's last snap stop on a touch screen (K101). The grid's top is then
 * well above the band, so its names must stick.
 */
async function toScreenFoot(page: Page, id: string): Promise<void> {
  await page.evaluate((sel) => {
    const screen = document.querySelector(sel)!.getBoundingClientRect()
    window.scrollTo({ top: screen.bottom + window.scrollY - window.innerHeight, behavior: 'auto' })
  }, SCREEN(id))
  await settle(page)
}

const SIZES = [
  { label: 'a laptop, 1440×900', viewport: { width: 1440, height: 900 }, touch: false },
  { label: 'an iPad held upright, 820×1180', viewport: { width: 820, height: 1180 }, touch: true },
  { label: 'a phone held upright, 390×844', viewport: { width: 390, height: 844 }, touch: true },
]

for (const { label, viewport, touch } of SIZES) {
  test.describe(label, () => {
    test.use({ viewport, hasTouch: touch, isMobile: touch })

    test('after scrolling a long list, the day names stand at the band’s foot', async ({
      page,
    }) => {
      await openTenRows(page)
      await toScreenFoot(page, 'exercise')
      const line = await stickLine(page)
      const n = await names(page, 'exercise')
      // The grid's top has gone under the band: the names would be gone without sticking.
      expect(n.tableTop, 'the grid starts above the band').toBeLessThan(line - 20)
      expect(Math.abs(n.top - line), `names at ${n.top}, band at ${line}`).toBeLessThanOrEqual(1)
      // The names' row is opaque: the page's own background, so no row shows through it.
      const bg = await page.evaluate((sel) => {
        const tr = document.querySelector(`${sel} [role="grid"] > thead > tr`)!
        return getComputedStyle(tr).backgroundColor
      }, SCREEN('exercise'))
      expect(bg).not.toBe('rgba(0, 0, 0, 0)')
    })

    test('a box moved to by the keyboard never rests under the day names', async ({ page }) => {
      await openTenRows(page)
      const grid = page.locator(SCREEN('exercise')).getByTestId('exercise-grid')
      await grid.locator('[data-slot="day-mark-button"][aria-current="date"]').first().focus()
      // The last row, then up through every row to the first.
      await page.keyboard.press('Control+End')
      for (let step = 0; step <= 9; step++) {
        if (step > 0) await page.keyboard.press('ArrowUp')
        await page.waitForTimeout(50)
        const { focused, n } = await page.evaluate((sel) => {
          const el = document.activeElement!
          const r = el.getBoundingClientRect()
          const screen = document.querySelector(sel)!
          const copy = screen.querySelector<HTMLElement>('[data-slot="day-names-copy"]')
          const own = screen.querySelector('thead > tr')!
          const shown =
            copy &&
            copy.getClientRects().length > 0 &&
            Number(getComputedStyle(copy).zIndex) > Number(getComputedStyle(own).zIndex)
          const head = (shown ? copy : own).getBoundingClientRect()
          return {
            focused: { top: r.top, bottom: r.bottom, slot: el.getAttribute('data-slot') },
            n: { bottom: head.bottom },
          }
        }, SCREEN('exercise'))
        expect(focused.slot).toBe('day-mark-button')
        // The focus ring is 2px out from the box and 2px wide.
        expect(
          focused.top - 4,
          `step ${step}: the box's ring is below the names`,
        ).toBeGreaterThanOrEqual(n.bottom - 1)
        expect(focused.bottom, `step ${step}: the box is in the window`).toBeLessThanOrEqual(
          viewport.height + 1,
        )
      }
    })
  })
}

test.describe('Edit plan, 1440×900', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('the day names stand at the bar’s foot', async ({ page }) => {
    await openTenRows(page)
    await callUpBar(page)
    await toScreenFoot(page, 'exercise')
    const line = await stickLine(page)
    const n = await names(page, 'exercise')
    expect(n.tableTop, 'the grid starts above the bar').toBeLessThan(line - 20)
    expect(Math.abs(n.top - line), `names at ${n.top}, bar at ${line}`).toBeLessThanOrEqual(1)
  })

  test('a row carried up to the stuck names scrolls the page (K276)', async ({ page }) => {
    await openTenRows(page)
    await callUpBar(page)
    await toScreenFoot(page, 'exercise')
    const line = await stickLine(page)
    const n = await names(page, 'exercise')
    const grip = (await page.getByRole('button', { name: 'Move Rope swings' }).boundingBox())!
    const before = await page.evaluate(() => scrollY)
    await page.mouse.move(grip.x + 22, grip.y + 22)
    await page.mouse.down()
    // Just under the stuck names: below the bar's own scroll zone, over the names' height.
    const y = n.bottom + 8
    expect(y, 'the pointer is past the bar’s own 56px zone').toBeGreaterThan(line + 56)
    await page.mouse.move(grip.x + 22, y, { steps: 8 })
    await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(before - 40)
    await page.keyboard.press('Escape')
    await page.mouse.up()
  })
})

test.describe('two long trackers, 1440×900', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('the second tracker’s names take over from the first’s, never stacked', async ({ page }) => {
    await openApp(page, { moreExercises: 8, moreCardio: 12 })
    const line = await stickLine(page)
    // Measured in one task, so the sprint (K38) never moves the page between the scroll and the
    // measure: the page here rests where no person would leave it, across two screens.
    const at = (y: number) =>
      page.evaluate(
        ([y, a, b]) => {
          window.scrollTo({ top: y, behavior: 'auto' })
          const grid = (sel: string) => {
            const table = document.querySelector(`${sel} [role="grid"]`)!
            const head = table.querySelector('thead > tr')!.getBoundingClientRect()
            const t = table.getBoundingClientRect()
            return { top: head.top, bottom: head.bottom, tableTop: t.top, tableBottom: t.bottom }
          }
          return { first: grid(a), second: grid(b) }
        },
        [y, SCREEN('exercise'), SCREEN('cardio')] as const,
      )
    const grids = await page.evaluate(
      ([a, b]) =>
        [a, b].map((sel) => {
          const t = document.querySelector(`${sel} [role="grid"]`)!.getBoundingClientRect()
          return { top: t.top + window.scrollY, bottom: t.bottom + window.scrollY }
        }),
      [SCREEN('exercise'), SCREEN('cardio')] as const,
    )
    const [first, second] = grids as [
      { top: number; bottom: number },
      { top: number; bottom: number },
    ]
    const head = (await at(0)).first.bottom - (await at(0)).first.top

    // The first grid's foot just under the band: its names ride up with it, under the band.
    const pushed = await at(first.bottom - line - head / 2)
    expect(pushed.first.bottom).toBeLessThanOrEqual(pushed.first.tableBottom + 0.5)
    expect(pushed.first.top).toBeLessThan(line)
    expect(pushed.second.top, 'the second’s names sit lower, at their grid’s top').toBeGreaterThan(
      pushed.first.bottom,
    )

    // The second grid's top past the band: its names stand at the band's foot, and the first's
    // have gone up under the band.
    const over = await at(second.top - line + 150)
    expect(Math.abs(over.second.top - line)).toBeLessThanOrEqual(1)
    expect(over.first.bottom).toBeLessThanOrEqual(line + 0.5)
  })
})

test.describe('a phone’s strip, 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the copy of the names lines up with its columns after a sideways scroll', async ({
    page,
  }) => {
    await openTenRows(page)
    await toScreenFoot(page, 'exercise')
    const line = await stickLine(page)
    const before = await names(page, 'exercise')
    expect(before.copy, 'the copy shows in place of the grid’s own names').toBe(true)
    expect(Math.abs(before.top - line)).toBeLessThanOrEqual(1)
    // Three days back, then measure each copied name against its column's box.
    const offsets = await page.evaluate(async (sel) => {
      const screen = document.querySelector(sel)!
      const table = screen.querySelector<HTMLElement>('[role="grid"]')!
      const col = table.querySelector('[data-testid="day-head"]')!.getBoundingClientRect().width
      table.scrollLeft = table.scrollLeft - 3 * col
      await new Promise((r) => setTimeout(r, 400))
      const copies = [...screen.querySelectorAll('[data-slot="day-head-copy"]')]
      const heads = [...table.querySelectorAll('[data-testid="day-head"]')]
      const box = table.getBoundingClientRect()
      return heads
        .map((h, i) => ({
          head: h.getBoundingClientRect(),
          copy: copies[i]!.getBoundingClientRect(),
        }))
        .filter(({ head }) => head.right > box.left && head.left < box.right)
        .map(({ head, copy }) => [copy.left - head.left, copy.width - head.width])
    }, SCREEN('exercise'))
    expect(offsets.length).toBeGreaterThanOrEqual(7)
    for (const [left, width] of offsets) {
      expect(Math.abs(left!)).toBeLessThanOrEqual(1)
      expect(Math.abs(width!)).toBeLessThanOrEqual(1)
    }
  })

  test('the rest-day buttons are there once, and axe passes with the copy on show', async ({
    page,
  }) => {
    await openTenRows(page)
    await toScreenFoot(page, 'exercise')
    expect((await names(page, 'exercise')).copy).toBe(true)
    const screen = page.locator(SCREEN('exercise'))
    const days = await screen.getByTestId('day-head').count()
    await expect(screen.getByRole('button', { name: /, rest day$/ })).toHaveCount(days)
    // The copy holds nothing a screen reader or the keyboard reaches.
    const copy = screen.locator('[data-slot="day-names-copy"]')
    await expect(copy).toHaveAttribute('aria-hidden', 'true')
    expect(
      await copy.locator('button, a, input, [tabindex]').count(),
      'nothing focusable in the copy',
    ).toBe(0)
    await expectNoAxeViolations(page)
  })

  test('a press on a copied name marks the rest day', async ({ page }) => {
    await openTenRows(page)
    await toScreenFoot(page, 'exercise')
    const screen = page.locator(SCREEN('exercise'))
    const today = screen.locator('[data-testid="day-head"][aria-current="date"] button')
    await expect(today).toHaveAttribute('aria-pressed', 'false')
    const i = await screen
      .getByTestId('day-head')
      .evaluateAll((els) => els.findIndex((el) => el.getAttribute('aria-current') === 'date'))
    await screen.locator('[data-slot="day-head-copy"]').nth(i).tap()
    await expect(today).toHaveAttribute('aria-pressed', 'true')
    // The press landed on the copy, not a box in the row under it.
    expect((await names(page, 'exercise')).copy).toBe(true)
  })

  test('under reduced motion nothing new moves', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openTenRows(page)
    await toScreenFoot(page, 'exercise')
    const moving = await page.evaluate(async (sel) => {
      const screen = document.querySelector(sel)!
      const table = screen.querySelector<HTMLElement>('[role="grid"]')!
      table.scrollLeft -= 200
      await new Promise((r) => setTimeout(r, 50))
      const copy = screen.querySelector<HTMLElement>('[data-slot="day-names-copy"]')!
      const row = table.querySelector<HTMLElement>('thead > tr')!
      return {
        animations: document.getAnimations().filter((a) => {
          const t = (a.effect as KeyframeEffect | null)?.target
          return t instanceof Element && (copy.contains(t) || row.contains(t))
        }).length,
        transitions: [copy, ...copy.querySelectorAll<HTMLElement>('*')]
          .map((el) => getComputedStyle(el).transitionDuration)
          .filter((d) => d.split(',').some((v) => parseFloat(v) > 0)).length,
      }
    }, SCREEN('exercise'))
    expect(moving).toEqual({ animations: 0, transitions: 0 })
  })
})

test.describe('Last 14 days on an iPad held upright, 820×1180', () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true })

  test('the 14-day window’s names stay, by the copy', async ({ page }) => {
    await openTenRows(page)
    await page.goto('/#/settings/appearance')
    await page
      .getByTestId('week-view-control')
      .getByRole('button', { name: 'Last 14 days' })
      .click()
    await leaveSettings(page)
    await settle(page)
    await toScreenFoot(page, 'exercise')
    const line = await stickLine(page)
    const n = await names(page, 'exercise')
    expect(n.copy).toBe(true)
    expect(Math.abs(n.top - line)).toBeLessThanOrEqual(1)
  })
})

test.describe('paper', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('the day names print once, at the table’s top, not stuck', async ({ page }) => {
    await openTenRows(page)
    await toScreenFoot(page, 'exercise')
    await page.emulateMedia({ media: 'print' })
    const positions = await page.evaluate((sel) => {
      const table = document.querySelector(`${sel} [role="grid"]`)!
      return [table.querySelector('thead > tr')!, ...table.querySelectorAll('thead th')].map(
        (el) => getComputedStyle(el).position,
      )
    }, SCREEN('exercise'))
    expect(new Set(positions)).toEqual(new Set(['static']))
  })
})

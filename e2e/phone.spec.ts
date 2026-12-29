// Phone width (375px): nothing scrolls the page sideways, and the folded week (K26) fits the
// screen, every cell in view as the keyboard walks it.
import { expect, test } from '@playwright/test'
import {
  callUpBar,
  THEMES,
  expectNoSidewaysScroll,
  openApp,
  openAsk,
  openSignIn,
  openSignUp,
  openForgot,
  openConfirmed,
  openSidebar,
  openStyleGuide,
  pickInSidebar,
  settle,
} from './support'
import { openEditWithDeadlift, openEditWithLegsRest, openNewWithActivity } from './builder-support'

test.use({ viewport: { width: 375, height: 800 } })

test.describe('no sideways scroll at 375px', () => {
  for (const theme of THEMES) {
    test(`the style guide, ${theme}`, async ({ page }) => {
      await openStyleGuide(page, { theme })
      await expectNoSidewaysScroll(page)
    })
  }

  test('sign-in', async ({ page }) => {
    await openSignIn(page, 'light')
    await expectNoSidewaysScroll(page)
  })

  test('create an account', async ({ page }) => {
    await openSignUp(page, 'light')
    await expectNoSidewaysScroll(page)
  })

  test('reset your password', async ({ page }) => {
    await openForgot(page, 'light')
    await expectNoSidewaysScroll(page)
  })

  test('email confirmed', async ({ page }) => {
    await openConfirmed(page, 'light')
    await expectNoSidewaysScroll(page)
  })

  test('the app with the confirm-your-email banner', async ({ page }) => {
    await openApp(page, { unconfirmed: true })
    await expect(page.getByTestId('email-status')).toBeVisible()
    await expectNoSidewaysScroll(page)
  })

  test('the app, the folded week', async ({ page }) => {
    await openApp(page)
    await expect(page.getByTestId('exercise-grid')).toBeVisible()
    await expectNoSidewaysScroll(page)
  })

  test('the app, the folded week with a rest day, in each look', async ({ page }) => {
    await openApp(page)
    const grid = page.getByTestId('exercise-grid')
    const wed = grid.getByRole('button', { name: /^Wed 21 October, today, .*rest day$/ })
    await wed.click()
    await expect(wed).toHaveAttribute('aria-pressed', 'true')
    await settle(page)
    await expectNoSidewaysScroll(page)
    // "rest" fits under the name: the name's button stays inside its column and its header.
    const head = (await grid.getByTestId('day-head').nth(2).boundingBox())!
    const button = (await wed.boundingBox())!
    expect(button.x).toBeGreaterThanOrEqual(head.x - 0.5)
    expect(button.x + button.width).toBeLessThanOrEqual(head.x + head.width + 0.5)
    expect(button.y + button.height).toBeLessThanOrEqual(head.y + head.height + 0.5)
    // Folded, a rest day is a rounded box in each cell, with room round it, and no foot (K230):
    // the name's button carries the heading's, and each box cell's ::before its own.
    const band = await page.evaluate(() => {
      const probe = document.createElement('div')
      probe.style.backgroundColor = 'var(--rest-band)'
      document.body.append(probe)
      const colour = getComputedStyle(probe).backgroundColor
      probe.remove()
      return colour
    })
    // Off the button, its hover fades out (120ms) to the band.
    await page.mouse.move(0, 0)
    await expect(wed).toHaveCSS('background-color', band)
    const paint = await grid.evaluate((g) => {
      const th = g.querySelectorAll<HTMLElement>('[data-testid="day-head"]')[2]!
      const btn = th.querySelector('button')!
      const cells = [...g.querySelectorAll('tbody tr')].map((r) => r.querySelectorAll('td')[2]!)
      return {
        head: getComputedStyle(th).backgroundColor,
        buttonRadius: parseFloat(getComputedStyle(btn).borderTopLeftRadius),
        boxes: cells.map((c) => {
          const b = getComputedStyle(c, '::before')
          return {
            colour: b.backgroundColor,
            top: parseFloat(b.top),
            bottom: parseFloat(b.bottom),
            left: parseFloat(b.left),
            radius: parseFloat(b.borderTopLeftRadius),
          }
        }),
        foot: getComputedStyle(cells.at(-1)!, '::after').content,
      }
    })
    expect(paint.head).toBe('rgba(0, 0, 0, 0)')
    expect(paint.buttonRadius).toBeGreaterThan(0)
    for (const box of paint.boxes) {
      expect(box.colour).toBe(band)
      expect(box.top).toBeGreaterThan(0)
      expect(box.bottom).toBeGreaterThan(0)
      expect(box.left).toBeGreaterThan(0)
      expect(box.radius).toBeGreaterThan(0)
    }
    expect(paint.foot).toBe('none')
    // Name only, from the root as Settings sets it.
    await page.evaluate(() => document.documentElement.setAttribute('data-rest-look', 'name'))
    await settle(page)
    await expectNoSidewaysScroll(page)
  })

  test('the app, the folded week in Edit plan', async ({ page }) => {
    await openApp(page)
    // The band's Menu opens the sidebar, whose Edit plan opens it (K369).
    await callUpBar(page)
    await expectNoSidewaysScroll(page)
  })
  for (const theme of THEMES) {
    test(`the Ask page with an answer, and its history drawer, ${theme}`, async ({ page }) => {
      await openAsk(page, theme)
      await expectNoSidewaysScroll(page)
      await page.getByRole('button', { name: 'Show history' }).click()
      await page.getByRole('dialog', { name: 'Conversation history' }).waitFor()
      await settle(page)
      await expectNoSidewaysScroll(page)
    })
  }

  test('the Ask page, empty, with no goals yet', async ({ page }) => {
    await openApp(page, { ask: true })
    await pickInSidebar(page, 'sidebar-ask')
    await page.getByText('Your goals in Profile are empty').waitFor()
    await expectNoSidewaysScroll(page)
  })

  test('the Settings page, every tab', async ({ page }) => {
    await openApp(page)
    await pickInSidebar(page, 'sidebar-settings')
    await page.getByRole('heading', { level: 1, name: 'Settings' }).waitFor()
    // The five tabs wrap onto two lines rather than scroll sideways (K119, Labs by K325).
    const tabs = page.getByRole('tab')
    await expect(tabs).toHaveText(['Appearance', 'Daily goal', 'Your data', 'Connections', 'Labs'])
    const first = (await tabs.first().boundingBox())!
    const last = (await tabs.last().boundingBox())!
    expect(last.y).toBeGreaterThan(first.y)
    for (const name of ['Appearance', 'Daily goal', 'Your data', 'Connections', 'Labs']) {
      await page.getByRole('tab', { name }).click()
      await expect(page.getByRole('heading', { level: 2 })).toHaveText([name])
      await settle(page)
      await expectNoSidewaysScroll(page)
    }
  })

  test('the sidebar with Ask on, and Edit plan’s line: every control whole in the screen, none over another (K369, K371)', async ({
    page,
  }) => {
    await openApp(page, { ask: true })
    const width = page.viewportSize()!.width
    /** Each box inside the screen's width, and none over the next. */
    function expectApart(boxes: { left: number; right: number; top: number; bottom: number }[]) {
      for (const [i, box] of boxes.entries()) {
        expect(box.left, `${i + 1}'s left`).toBeGreaterThanOrEqual(0)
        expect(box.right, `${i + 1}'s right`).toBeLessThanOrEqual(width)
        const next = boxes[i + 1]
        if (next)
          expect(next.top, `${i + 2} under ${i + 1}`).toBeGreaterThanOrEqual(box.bottom - 0.5)
      }
    }
    const boxesOf = (selector: string) =>
      page.locator(selector).evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect()
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
        }),
      )
    // The sidebar: its ten items, Ask among them, one under another inside the screen.
    await openSidebar(page)
    const side = (await page.locator('[data-slot="sidebar"]').boundingBox())!
    expect(side.x).toBeGreaterThanOrEqual(0)
    expect(side.x + side.width).toBeLessThanOrEqual(width)
    await expect(page.locator('[data-slot="sidebar"] [data-slot="sidebar-item"]')).toHaveCount(11)
    await expect(page.getByTestId('sidebar-ask')).toBeVisible()
    expectApart(await boxesOf('[data-slot="sidebar"] [data-slot="sidebar-item"]'))
    await expectNoSidewaysScroll(page)
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-slot="sidebar"]')).toHaveCount(0)
    // Edit plan's line: Menu, the name, Save, left to right on one line, none over another.
    await callUpBar(page)
    const line = await boxesOf(
      '[data-testid="bar-sidebar-toggle"], [data-slot="bar"] [data-slot="title-field"], [data-testid="bar-done"]',
    )
    expect(line).toHaveLength(3)
    for (const [i, box] of line.entries()) {
      expect(box.left).toBeGreaterThanOrEqual(0)
      expect(box.right).toBeLessThanOrEqual(width)
      const next = line[i + 1]
      if (next) expect(next.left).toBeGreaterThanOrEqual(box.right - 0.5)
    }
    await expectNoSidewaysScroll(page)
  })

  test('the programme builder, new, with an activity open', async ({ page }) => {
    await openNewWithActivity(page)
    await expect(page.getByTestId('activity-name')).toBeVisible()
    await expectNoSidewaysScroll(page)
  })

  test('the programme builder, editing, with an activity open over its limit', async ({ page }) => {
    await openEditWithDeadlift(page, { over: true })
    await expect(page.getByTestId('value-error')).toBeVisible()
    await expectNoSidewaysScroll(page)
  })

  test('the programme builder, an exception week open with its rest list', async ({ page }) => {
    await openEditWithLegsRest(page)
    await expect(page.getByTestId('exception-rest')).toBeVisible()
    await expectNoSidewaysScroll(page)
  })

  test('the Profile page, from the sidebar’s foot', async ({ page }) => {
    await openApp(page)
    await pickInSidebar(page, 'sidebar-profile')
    await page.getByRole('heading', { level: 1, name: 'Profile' }).waitFor()
    await expectNoSidewaysScroll(page)
  })
})

test('every cell of the folded week is in view as the keyboard walks it', async ({ page }) => {
  await openApp(page)
  // The skip link lands on Today's first mark (K432).
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  const today = page.locator('[data-planner-screen][data-tracker=":today"]')
  await expect(today.locator('[data-slot="day-mark-button"]').first()).toBeFocused()
  // From today's first mark in the week, the grid keys (gridNav) walk it.
  await page
    .getByTestId('exercise-grid')
    .locator('[data-slot="day-mark-button"][tabindex="0"]')
    .focus()
  const keys = ['Home', ...Array<string>(8).fill('ArrowRight'), 'ArrowDown', 'End', 'ArrowUp']
  // The heading row's day names (K223): Up from the first row, along them, and back down.
  keys.push('ArrowUp', 'Home', ...Array<string>(7).fill('ArrowRight'), 'End', 'ArrowDown')
  keys.push('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Home')
  keys.push('ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp')

  const steps: string[] = []
  for (const key of ['(start)', ...keys]) {
    if (key !== '(start)') await page.keyboard.press(key)
    await page.evaluate(() => new Promise(requestAnimationFrame))
    const at = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement
      if (!el.closest('[data-testid$="-grid"]'))
        return { label: `not in a grid: ${el.tagName}`, ok: false }
      const r = el.getBoundingClientRect()
      const label = el.getAttribute('aria-label') ?? el.textContent!.trim().replace(/\s+/g, ' ')
      const ok = r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.width > 0
      return { label: `${label} left=${Math.round(r.left)} right=${Math.round(r.right)}`, ok }
    })
    steps.push(`${key}: ${at.label}${at.ok ? '' : '  <-- off the screen'}`)
  }
  expect(
    steps.filter((s) => s.includes('<--')),
    steps.join('\n'),
  ).toEqual([])
  // The walk reached the day names, Monday's first and Sunday's last.
  expect(steps.some((s) => s.startsWith('Home: Mon 19 October, rest day'))).toBe(true)
  expect(steps.some((s) => s.startsWith('End: Sun 25 October, rest day'))).toBe(true)
  // Up from a row name lands on Monday's name: the walk ends there.
  expect(steps.at(-1)).toMatch(/^ArrowUp: Mon 19 October, rest day/)
})

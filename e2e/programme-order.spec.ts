// The Order tab on the Programmes page (docs/specs/2027-01-01-programme-order.md §4, mockup
// 270101-programme-order, 1 A): a place moved with a mouse, a finger or the keyboard, and picked by
// its name, each saved once; the order offered; one changed on another device; and accounts with
// nothing to put in order.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { THEMES, expectNoAxeViolations, expectNoSidewaysScroll, settle } from './support'
import { openOrder } from './order-support'

const tab = (page: Page) => page.getByTestId('programmes-order')
const names = (page: Page) => tab(page).locator('[data-slot="order-name"]')
const grip = (page: Page, place: number) =>
  tab(page)
    .locator('[data-slot="row-grip"]')
    .nth(place - 1)
const message = (page: Page) => page.getByTestId('order-message')
const CLUBS = 'Heavy Clubs: two-hand basics'
const USUAL = ['Kettlebells', CLUBS, 'Bodyweight', 'Rest', 'Kettlebells', CLUBS, 'Bodyweight']
const SWAPPED = [CLUBS, 'Kettlebells', ...USUAL.slice(2)]
const SWAP = { places: ['h', 'k', 'b', null, 'k', 'h', 'b'], rev: 'o1' }

async function middle(l: Locator): Promise<{ x: number; y: number }> {
  const b = (await l.boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
/** Drags the first place over the second with the mouse; the caller lets go. */
async function dragFirstDown(page: Page): Promise<void> {
  const [from, to] = [await middle(grip(page, 1)), await middle(grip(page, 2))]
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x, to.y, { steps: 8 })
}

test.describe('a laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('a drag moves a place, saved once as it is let go', async ({ page }) => {
    const { sent } = await openOrder(page)
    await expect(names(page)).toHaveText(USUAL)
    await expect(page.getByTestId('order-when')).toHaveText([
      'Today',
      'Tomorrow',
      'Done Thu 31 Dec',
      'Sun 3 Jan',
      'Mon 4 Jan',
      'Tue 5 Jan',
      'Wed 6 Jan',
    ])
    await dragFirstDown(page)
    await expect(tab(page).locator('[data-held]')).toHaveCount(1)
    expect(sent).toEqual([])
    await page.mouse.up()
    await expect(names(page)).toHaveText(SWAPPED)
    await settle(page)
    expect(sent).toEqual([SWAP])
  })

  test('the keys move a place, saved once as it is put down; Escape puts it back and stays', async ({
    page,
  }) => {
    const { sent } = await openOrder(page)
    await grip(page, 1).focus()
    await page.keyboard.press('Space')
    await page.keyboard.press('ArrowDown')
    await expect(names(page)).toHaveText(SWAPPED)
    await expect(page.getByTestId('order-said')).toHaveText('Kettlebells, 2 of 7.')
    await page.keyboard.press('Escape')
    await expect(names(page)).toHaveText(USUAL)
    await expect(page).toHaveURL(/#\/programmes$/)
    expect(sent).toEqual([])
    await page.keyboard.press('Space')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Space')
    await settle(page)
    await expect(names(page)).toHaveText(SWAPPED)
    expect(sent).toEqual([SWAP])
    await expect(grip(page, 2)).toBeFocused()
  })

  test('a pick puts another programme or Rest in a place, saved once', async ({ page }) => {
    const { sent } = await openOrder(page)
    const pick = page.getByRole('combobox', { name: 'Place 2' })
    await expect(pick.locator('option')).toHaveText(['Kettlebells', CLUBS, 'Bodyweight', 'Rest'])
    await pick.selectOption('Rest')
    await expect(names(page).nth(1)).toHaveText('Rest')
    await expect(page.getByTestId('order-note')).toHaveText([
      `${CLUBS} has one session here. Its goal is two a week.`,
    ])
    await settle(page)
    expect(sent).toEqual([{ places: ['k', null, 'b', null, 'k', 'h', 'b'], rev: 'o1' }])
  })

  test('a letter pressed on a name picks by it, and opens nothing else', async ({ page }) => {
    await openOrder(page)
    await page.getByRole('combobox', { name: 'Place 1' }).focus()
    await page.keyboard.press('r')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).toHaveURL(/#\/programmes$/)
  })

  test('shows an order changed on another device, and says so', async ({ page }) => {
    const { sent, elsewhere } = await openOrder(page)
    elsewhere(['b', 'k', null, 'b', 'k', 'h', 'h'])
    await dragFirstDown(page)
    await page.mouse.up()
    await expect(message(page)).toHaveText(
      'The order changed on another device. This is the newest one.',
    )
    await expect(names(page)).toHaveText([
      'Bodyweight',
      'Kettlebells',
      'Rest',
      'Bodyweight',
      'Kettlebells',
      CLUBS,
      CLUBS,
    ])
    expect(sent).toHaveLength(1)
  })

  test('goes back to the saved order when a move can’t be saved, and says why', async ({
    page,
  }) => {
    const { fail } = await openOrder(page)
    fail(true)
    await dragFirstDown(page)
    await page.mouse.up()
    await expect(message(page)).toHaveText(
      'The server had a problem, so nothing changed. Try again in a while.',
    )
    await expect(names(page)).toHaveText(USUAL)
    fail(false)
    await dragFirstDown(page)
    await page.mouse.up()
    await expect(names(page)).toHaveText(SWAPPED)
    await expect(message(page)).toHaveCount(0)
  })

  test('offers an order, which Use this order starts from Monday', async ({ page }) => {
    const { sent } = await openOrder(page, { has: 'offer' })
    await expect(names(page)).toHaveText(USUAL)
    await page.getByRole('button', { name: 'Use this order' }).click()
    await expect(grip(page, 1)).toBeFocused()
    await expect(page.getByTestId('order-use')).toHaveCount(0)
    expect(sent).toEqual([{ places: ['k', 'h', 'b', 'k', 'h', 'b', null], rev: null }])
  })
})

test.describe('a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  for (const has of ['order', 'offer'] as const)
    test(`${has}: a finger drags a place by its grip, and the page stays where it is`, async ({
      page,
    }) => {
      const { sent } = await openOrder(page, { has })
      await expect(grip(page, 1)).toBeInViewport()
      // Scrolled a little, so a finger going down could bring the page back.
      await page.setViewportSize({ width: 390, height: 640 })
      await page.evaluate(() => window.scrollTo(0, 40))
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(40)
      const [from, to] = [await middle(grip(page, 1)), await middle(grip(page, 2))]
      const cdp = await page.context().newCDPSession(page)
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: y === undefined ? [] : [{ x: from.x, y }],
        })
      await touch('touchStart', from.y)
      for (let i = 1; i <= 8; i++) await touch('touchMove', from.y + ((to.y - from.y) * i) / 8)
      await expect(tab(page).locator('[data-held]')).toHaveCount(1)
      await touch('touchEnd')
      await expect(names(page)).toHaveText(SWAPPED)
      await settle(page)
      // The offer is started first, from Monday, and the move is made on it.
      const starts = { places: ['k', 'h', 'b', 'k', 'h', 'b', null], rev: null }
      expect(sent).toEqual(has === 'order' ? [SWAP] : [starts, { ...SWAP, rev: 'o2' }])
      expect(await page.evaluate(() => window.scrollY)).toBe(40)
    })
})

for (const has of ['order', 'offer'] as const)
  test(`${has}: a press held on a row selects none of its words`, async ({ page }) => {
    await openOrder(page, { has })
    await expect(names(page)).toHaveCount(7)
    const selects = await tab(page)
      .getByTestId('order-row')
      .locator('span')
      .evaluateAll((all) => all.map((el) => getComputedStyle(el).userSelect))
    expect(new Set(selects)).toEqual(new Set(['none']))
  })

for (const has of ['order', 'offer', 'nothing'] as const)
  for (const theme of THEMES)
    test(`${has}, ${theme}: axe finds nothing, on a laptop and a phone, and nothing scrolls sideways at 375px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await openOrder(page, { has, theme })
      if (has === 'nothing') {
        await expect(tab(page)).toHaveText('No programme is running. Start one from the Library.')
        await expect(tab(page).locator('button, select, a')).toHaveCount(0)
        await expect(page.getByRole('alert')).toHaveCount(0)
      } else {
        // A name too long for its column and a goal line, as well as the usual ones.
        if (has === 'order')
          await page.getByRole('combobox', { name: 'Place 2' }).selectOption('Rest')
        await expect(names(page)).toHaveCount(7)
      }
      await settle(page)
      await expectNoAxeViolations(page)
      await page.setViewportSize({ width: 375, height: 812 })
      await settle(page)
      await expectNoSidewaysScroll(page)
      await expectNoAxeViolations(page)
    })

test('the five tabs are on one line on a phone, and a finger has 44px of each grip and name', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await openOrder(page)
  await expect(page.getByRole('tab')).toHaveText([
    'Started',
    'Order',
    'Library',
    'Reference',
    'Add',
  ])
  const tops = await page
    .getByRole('tab')
    .evaluateAll((all) => all.map((t) => t.getBoundingClientRect().top))
  expect(new Set(tops).size).toBe(1)
  for (const target of [grip(page, 1), page.getByTestId('order-pick').first()]) {
    const box = (await target.boundingBox())!
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
  }
})

for (const has of ['order', 'offer'] as const)
  test(`${has}: on a phone a row has its name, the day at the end of that line, and the activities under it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await openOrder(page, { has })
    const rows = await page.getByTestId('order-row').evaluateAll((all) =>
      all.map((row) => {
        const box = (at: string) => row.querySelector(at)?.getBoundingClientRect()
        const end = row.getBoundingClientRect().right
        const name = box('[data-slot="order-name"]')!
        const when = box('[data-testid="order-when"]')!
        const acts = box('[data-testid="order-activities"]')!
        const grip = box('[data-slot="row-grip"]')
        return {
          grip: !grip || grip.right <= name.left + 1,
          day: when.left >= name.right && Math.abs(when.right - end) < 1,
          line: when.top < name.bottom && when.bottom > name.top,
          under: !acts.height || (acts.top >= name.bottom && Math.abs(acts.left - name.left) < 1),
        }
      }),
    )
    expect(rows).toEqual(rows.map(() => ({ grip: true, day: true, line: true, under: true })))
  })

test('a programme is in bold and a rest day isn’t; today is in ink', async ({ page }) => {
  await openOrder(page)
  const weight = (l: Locator) => l.evaluate((el) => getComputedStyle(el).fontWeight)
  const colour = (l: Locator) => l.evaluate((el) => getComputedStyle(el).color)
  expect(await weight(names(page).nth(0))).toBe('600')
  expect(await weight(names(page).nth(3))).toBe('400')
  const when = page.getByTestId('order-when')
  expect(await colour(when.nth(0))).toBe(await colour(names(page).nth(0)))
  expect(await colour(when.nth(1))).not.toBe(await colour(names(page).nth(0)))
})

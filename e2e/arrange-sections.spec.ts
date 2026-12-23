// Arranging an activity's page by its tiles (K334, mockup 261218-activity-modal, Q2 A): the
// modal's own tiles keep their columns and size, each heading line a grip and Show. A drag by the
// mouse and the keyboard's Space, arrows and Space each move Notes to the left column, every step
// said, and the order holds through a reload. Under reduced motion nothing slides; without it the
// tiles do. On a phone, a finger drags a tile by its grip in the one column.
//
// Drags step the pointer and wait on the page's state (the slot's column and place), never on
// time.
import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { expectNoSidewaysScroll, openApp, settle } from './support'

/** Each column's headings, in the page's order. */
const columns = (page: Page) =>
  page
    .locator('[data-slot="item-column"]')
    .evaluateAll((cols) =>
      cols.map((c) =>
        [...c.querySelectorAll(':scope > section h2')].map((h) => h.textContent!.trim()),
      ),
    )
const said = (page: Page) => page.getByTestId('item-arrange-said')
const grip = (page: Page, name: string) => page.getByRole('button', { name: `Move ${name}` })
const slot = (page: Page) => page.locator('[data-slot="item-drop-slot"]')
const tile = (page: Page, id: string) => page.getByTestId(id)

async function openPushUps(page: Page): Promise<void> {
  await page
    .getByTestId('exercise-grid')
    .getByRole('link', { name: 'Push-ups', exact: true })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Push-ups' })).toBeVisible()
}

async function startArranging(page: Page): Promise<void> {
  await page.getByTestId('item-arrange').click()
  await expect(page.getByTestId('item-arrange')).toHaveText('Done')
  await settle(page)
}

/** The centre of an element's box. */
async function centre(page: Page, name: string): Promise<{ x: number; y: number }> {
  const b = (await grip(page, name).boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

/** The account's Notes-in-the-left-column arrangement, as the server keeps it. */
// Group, which the name-line layout doesn't draw, keeps its place before Notes (K407, K408).
const NOTES_LEFT = {
  strength: {
    order: ['plan', 'group', 'notes', 'details', 'history'],
    hidden: [],
    left: ['plan', 'notes'],
  },
}

/** After a reload: Notes under the plan in the left column, Details and Recent weeks at the right. */
async function expectNotesLeftAfterReload(page: Page): Promise<void> {
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Push-ups' })).toBeVisible()
  await settle(page)
  const [plan, notes, details] = await Promise.all(
    ['item-plan', 'item-notes', 'item-details'].map(async (id) => tile(page, id).boundingBox()),
  )
  expect(Math.abs(notes!.x - plan!.x)).toBeLessThan(2)
  expect(notes!.y).toBeGreaterThan(plan!.y + plan!.height - 1)
  expect(details!.x).toBeGreaterThan(plan!.x + plan!.width)
}

test.describe('on a laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('the tiles stay at full size, each with a grip and Show, the content inert (K334)', async ({
    page,
  }) => {
    await openApp(page)
    await openPushUps(page)
    const before = (await tile(page, 'item-plan').boundingBox())!
    await startArranging(page)
    expect(await columns(page)).toEqual([
      ['This week’s plan'],
      ['Notes', 'Details', 'Recent weeks'],
    ])
    // The plan's tile keeps its width and its content's height (its heading line is no taller).
    const after = (await tile(page, 'item-plan').boundingBox())!
    expect(Math.abs(after.width - before.width)).toBeLessThan(2)
    expect(Math.abs(after.height - before.height)).toBeLessThan(6)
    // The grip leads the heading line, Show ends it.
    const g = (await grip(page, 'Notes').boundingBox())!
    const h = (await tile(page, 'item-notes').getByRole('heading', { level: 2 }).boundingBox())!
    const sw = (await page.getByRole('switch', { name: 'Show Notes' }).boundingBox())!
    expect(g.x + g.width).toBeLessThanOrEqual(h.x + 1)
    expect(sw.x).toBeGreaterThan(h.x)
    expect(Math.abs(g.y + g.height / 2 - (h.y + h.height / 2))).toBeLessThan(4)
    expect(g.width).toBeGreaterThanOrEqual(24)
    expect(g.height).toBeGreaterThanOrEqual(24)
    // The content can't be used: Tab goes from Notes' grip to its Show, then Details' grip.
    await grip(page, 'Notes').focus()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('switch', { name: 'Show Notes' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(grip(page, 'Details')).toBeFocused()
    // A hidden section shows faded.
    await page.getByRole('switch', { name: 'Show Details' }).click()
    await expect(tile(page, 'item-details')).toHaveAttribute('data-hidden', '')
    await expect(tile(page, 'item-details')).toHaveCSS('border-top-style', 'dashed')
    await expectNoSidewaysScroll(page)
  })

  test('a drag by the mouse moves Notes to the left column, and it holds through a reload', async ({
    page,
  }) => {
    const server = await openApp(page)
    await openPushUps(page)
    await startArranging(page)
    const from = await centre(page, 'Notes')
    const plan = (await tile(page, 'item-plan').boundingBox())!
    const notes = (await tile(page, 'item-notes').boundingBox())!
    // Below the plan's middle, in the left column: Notes lands under it.
    const to = { x: plan.x + 60, y: plan.y + plan.height / 2 + 40 }
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 12 })
    await expect(tile(page, 'item-notes')).toHaveAttribute('data-lifted', '')
    await expect(slot(page)).toHaveAttribute('data-slot-column', 'left')
    await expect(slot(page)).toHaveAttribute('data-slot-index', '1')
    // The tile follows the pointer; the slot is Notes' height, under the plan.
    const lifted = (await tile(page, 'item-notes').boundingBox())!
    const s = (await slot(page).boundingBox())!
    expect(Math.abs(lifted.x - (notes.x + to.x - from.x))).toBeLessThan(2)
    expect(Math.abs(lifted.y - (notes.y + to.y - from.y))).toBeLessThan(2)
    expect(s.y).toBeGreaterThan(plan.y + plan.height - 1)
    expect(Math.abs(s.height - lifted.height)).toBeLessThan(2)
    await page.mouse.up()
    await expect(said(page)).toHaveText('Notes, 2 of 2 in the left column.')
    await expect
      .poll(() => columns(page))
      .toEqual([
        ['This week’s plan', 'Notes'],
        ['Details', 'Recent weeks'],
      ])
    await expect(slot(page)).toHaveCount(0)
    await expect.poll(() => server.settings?.itemSections).toEqual(NOTES_LEFT)
    await page.getByTestId('item-arrange').click()
    await expectNotesLeftAfterReload(page)
  })

  test('the keyboard moves Notes to the left column, each step said, and it holds through a reload', async ({
    page,
  }) => {
    const server = await openApp(page)
    await openPushUps(page)
    await startArranging(page)
    await grip(page, 'Notes').focus()
    await page.keyboard.press('Space')
    await expect(said(page)).toHaveText(
      'Notes picked up, 1 of 3 in the right column. The arrow keys move it.',
    )
    await expect(grip(page, 'Notes')).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('ArrowDown')
    await expect(said(page)).toHaveText('Notes, 2 of 3 in the right column.')
    await page.keyboard.press('ArrowUp')
    await expect(said(page)).toHaveText('Notes, 1 of 3 in the right column.')
    await page.keyboard.press('ArrowLeft')
    await expect(said(page)).toHaveText('Notes, 1 of 2 in the left column.')
    await page.keyboard.press('ArrowDown')
    await expect(said(page)).toHaveText('Notes, 2 of 2 in the left column.')
    await expect(grip(page, 'Notes')).toBeFocused()
    // Not saved while it is carried.
    expect(server.settings?.itemSections ?? {}).toEqual({})
    await page.keyboard.press('Space')
    await expect(said(page)).toHaveText('Notes put down.')
    await expect(grip(page, 'Notes')).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(() => server.settings?.itemSections).toEqual(NOTES_LEFT)
    // Escape puts a carried tile back, and arranging stays on.
    await grip(page, 'Recent weeks').focus()
    await page.keyboard.press('Space')
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Escape')
    await expect(said(page)).toHaveText('Recent weeks put back.')
    await expect(page.getByTestId('item-arrange')).toHaveText('Done')
    await expect.poll(async () => (await columns(page))[1]).toEqual(['Details', 'Recent weeks'])
    // Escape again leaves arranging.
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('item-arrange')).toHaveText('Options')
    await expectNotesLeftAfterReload(page)
  })
})

/**
 * Counts the slides the tiles play (`Element.animate` on anything in the columns), from before the
 * app loads.
 */
async function countSlides(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const play = Element.prototype.animate
    const w = window as unknown as { slides: number }
    w.slides = 0
    Element.prototype.animate = function (this: Element, ...args: Parameters<typeof play>) {
      if (this.closest('[data-slot="item-columns"]')) w.slides++
      return play.apply(this, args)
    }
  })
}
const slides = (page: Page) => page.evaluate(() => (window as unknown as { slides: number }).slides)
/** Animations running on the tiles now: CSS transitions and Web Animations both. */
const running = (page: Page) =>
  page.evaluate(
    () =>
      document
        .getAnimations()
        .filter((a) =>
          ((a.effect as KeyframeEffect | null)?.target as Element | null)?.closest(
            '[data-slot="item-columns"]',
          ),
        ).length,
  )

/** Notes dragged over the left column and held there, the tiles at the right closing its gap. */
async function holdNotesLeft(page: Page): Promise<void> {
  const from = await centre(page, 'Notes')
  const plan = (await tile(page, 'item-plan').boundingBox())!
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(plan.x + 60, plan.y + plan.height / 2 + 40, { steps: 12 })
  await expect(slot(page)).toHaveAttribute('data-slot-column', 'left')
}

test.describe('reduced motion', () => {
  test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })

  test('nothing slides: no transition on the tiles, and no animation on a drop or a key', async ({
    page,
  }) => {
    await countSlides(page)
    await openApp(page)
    await openPushUps(page)
    await startArranging(page)
    await holdNotesLeft(page)
    // Details has moved up into Notes' place, with no transition to get there.
    await expect(tile(page, 'item-details')).toHaveAttribute('style', /translate/)
    await expect(tile(page, 'item-details')).toHaveCSS('transition-duration', '0s')
    expect(await running(page)).toBe(0)
    await page.mouse.up()
    await expect(said(page)).toHaveText('Notes, 2 of 2 in the left column.')
    // The keyboard: a move and a put back.
    await grip(page, 'Details').focus()
    await page.keyboard.press('Space')
    await page.keyboard.press('ArrowDown')
    await expect(said(page)).toHaveText('Details, 2 of 2 in the right column.')
    await page.keyboard.press('Escape')
    await expect(said(page)).toHaveText('Details put back.')
    expect(await running(page)).toBe(0)
    expect(await slides(page)).toBe(0)
  })
})

test.describe('motion allowed', () => {
  test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' })

  test('the tiles slide: a 160ms transition while dragging, and a slide on a drop and a key', async ({
    page,
  }) => {
    await countSlides(page)
    await openApp(page)
    await openPushUps(page)
    await startArranging(page)
    await holdNotesLeft(page)
    await expect(tile(page, 'item-details')).toHaveCSS('transition-duration', '0.16s')
    await expect(tile(page, 'item-details')).toHaveCSS('transition-property', 'translate')
    await page.mouse.up()
    await expect(said(page)).toHaveText('Notes, 2 of 2 in the left column.')
    await expect.poll(() => slides(page)).toBeGreaterThan(0)
    const afterDrop = await slides(page)
    await grip(page, 'Details').focus()
    await page.keyboard.press('Space')
    await page.keyboard.press('ArrowDown')
    await expect(said(page)).toHaveText('Details, 2 of 2 in the right column.')
    await expect.poll(() => slides(page)).toBeGreaterThan(afterDrop)
  })
})

test.describe('on a phone, by touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  /** A finger pressing at `from`, moving to `to` in steps, and holding there. */
  async function touchTo(
    cdp: CDPSession,
    from: { x: number; y: number },
    to: { x: number; y: number },
  ): Promise<void> {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
    for (let i = 1; i <= 10; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x: from.x + ((to.x - from.x) * i) / 10, y: from.y + ((to.y - from.y) * i) / 10 },
        ],
      })
    }
  }

  test('a finger drags Details above Notes by its grip, in the one column, and the body stays put', async ({
    page,
  }) => {
    const server = await openApp(page)
    const cdp = await page.context().newCDPSession(page)
    await openPushUps(page)
    await startArranging(page)
    expect(await columns(page)).toEqual([['This week’s plan', 'Notes', 'Details', 'Recent weeks']])
    // Notes' top 200px under the body's top, so both tiles show and neither is near an edge.
    const body = page.locator('[data-slot="page-dialog-body"]')
    await body.evaluate((el) => {
      const notes = el.querySelector('[data-testid="item-notes"]')!.getBoundingClientRect()
      el.scrollTop += notes.top - el.getBoundingClientRect().top - 200
    })
    const scrolled = await body.evaluate((el) => el.scrollTop)
    const pageAt = await page.evaluate(() => window.scrollY)
    const from = await centre(page, 'Details')
    const notes = (await tile(page, 'item-notes').boundingBox())!
    await touchTo(cdp, from, { x: from.x, y: notes.y + 12 })
    await expect(tile(page, 'item-details')).toHaveAttribute('data-lifted', '')
    await expect(slot(page)).toHaveAttribute('data-slot-column', 'one')
    await expect(slot(page)).toHaveAttribute('data-slot-index', '1')
    // The finger moved the tile, not the body or the page.
    expect(await body.evaluate((el) => el.scrollTop)).toBe(scrolled)
    expect(await page.evaluate(() => window.scrollY)).toBe(pageAt)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(said(page)).toHaveText('Details, 2 of 4.')
    await expect
      .poll(() => columns(page))
      .toEqual([['This week’s plan', 'Details', 'Notes', 'Recent weeks']])
    await expect
      .poll(() => server.settings?.itemSections)
      .toEqual({
        strength: { order: ['plan', 'details', 'group', 'notes', 'history'], hidden: [] },
      })
    await expectNoSidewaysScroll(page)
  })

  test('a finger on a tile’s content still scrolls the body', async ({ page }) => {
    await openApp(page)
    const cdp = await page.context().newCDPSession(page)
    await openPushUps(page)
    await startArranging(page)
    const body = page.locator('[data-slot="page-dialog-body"]')
    const before = await body.evaluate((el) => el.scrollTop)
    const plan = (await tile(page, 'item-plan').boundingBox())!
    const at = { x: plan.x + plan.width / 2, y: Math.min(plan.y + plan.height / 2, 600) }
    await touchTo(cdp, at, { x: at.x, y: at.y - 200 })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBeGreaterThan(before)
    await expect(tile(page, 'item-plan')).not.toHaveAttribute('data-lifted')
  })
})

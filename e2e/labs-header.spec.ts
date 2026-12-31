// The tracker's name as the title (K350, mockup 261219-name-title), everyone's header since K373,
// with the sidebar (K366–K372, mockups 261221-edit-menu and 261221-sidebar). The band's title is
// the tracker on show's name, centred; there is no week line, and "View current week" follows the
// name; the screen's title line goes. Menu starts the band and nothing ends it. Menu opens the
// sidebar with Add, Edit plan and every action; in Edit plan the bar holds Menu, the name as its
// field, centred in the gap, and the green Save. The name slides between its two places; the bar
// and the page don't move. A long name drops to the section title's size, then is cut. A phone on
// its side keeps each title line, Menu alone at its start and Save at its end in Edit plan, and
// its sidebar is a column per group (K374, mockup 261222-landscape-sidebar). Measured in a real
// layout.
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  type MockState,
  callUpBar,
  namesOn,
  openApp,
  openSidebar,
  settle,
  sidebarSettled,
  toTracker,
} from './support'

const band = (page: Page) => page.locator('[data-slot="week-band"]')
const bar = (page: Page) => page.locator('[data-slot="bar"]')
const bandName = (page: Page) => page.getByTestId('band-name')
const barName = (page: Page) =>
  bar(page).locator('[data-slot="bar-name"] [data-slot="title-field"]')
/** The sidebar, open. */
const sidebar = (page: Page) => page.locator('[data-slot="sidebar"]')

/** Tracker `id`'s screen, not its inert copy beyond an end (K100). */
const screenOf = (page: Page, id: string) =>
  page.locator(`section[data-tracker="${id}"]:not([inert], [inert] *)`)

const LONG = 'Morning mobility and the long hip routine before work, daily' // 60 characters
const MEDIUM = 'Morning mobility and the long hip routine'

/** The first tracker named `name` when given, and Names under the icons on with `named`. */
function seed(name?: string, named = false): (s: MockState) => void {
  return (s) => {
    if (named) namesOn(s)
    if (name) s.trackers[0]!.name = name
  }
}

/** A box, rounded to a tenth of a pixel, for comparing places. */
type Box = { x: number; y: number; width: number; height: number }
async function boxOf(el: Locator): Promise<Box> {
  const b = (await el.boundingBox())!
  const r = (n: number) => Math.round(n * 10) / 10
  return { x: r(b.x), y: r(b.y), width: r(b.width), height: r(b.height) }
}

/**
 * The name as drawn: its words' box (a Range over them, so a field's padding doesn't count) and
 * their middle, its size, where it is cut off on the right, and whether it is cut.
 */
async function nameLook(el: Locator) {
  return el.evaluate((node) => {
    const range = document.createRange()
    range.selectNodeContents(node)
    const words = range.getBoundingClientRect()
    const box = node.getBoundingClientRect()
    const css = getComputedStyle(node)
    const r = (n: number) => Math.round(n * 10) / 10
    return {
      left: r(words.left),
      centre: r(words.left + words.width / 2),
      top: r(words.top),
      height: r(words.height),
      size: r(parseFloat(css.fontSize)),
      clipRight: r(box.right - parseFloat(css.paddingRight)),
      cut:
        words.width > box.width - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) + 0.5,
    }
  })
}

/** The px value of a size custom property, as an element drawing text at it would. */
function sizeOf(page: Page, prop: string): Promise<number> {
  return page.evaluate((p) => {
    const probe = document.createElement('span')
    probe.style.fontSize = `var(${p})`
    document.body.append(probe)
    const size = parseFloat(getComputedStyle(probe).fontSize)
    probe.remove()
    return Math.round(size * 10) / 10
  }, prop)
}

/** Presses the bar's Save, as a pointer does, and waits for the week. */
async function leaveEditPlan(page: Page): Promise<void> {
  const box = (await bar(page).getByTestId('bar-done').boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.locator('html.planner-screens').waitFor()
  await settle(page)
}

/** The middle of the gap between Edit plan's Menu and Save, where its name is centred (K370). */
async function gapCentre(page: Page): Promise<number> {
  const menu = (await bar(page).getByTestId('bar-sidebar-toggle').boundingBox())!
  const done = (await bar(page).getByTestId('bar-done').boundingBox())!
  return (menu.x + menu.width + done.x) / 2
}

/** The band's empty end: as wide as Menu's start, mirrored (--band-side, K368). */
async function bandEndX(page: Page, width: number): Promise<number> {
  const start = (await band(page).locator('[data-slot="band-start"]').boundingBox())!
  return width - (start.x + start.width)
}

for (const { width, height } of [
  { width: 1440, height: 900 },
  { width: 1288, height: 645 },
]) {
  test.describe(`a laptop, ${width}×${height}`, () => {
    test.use({ viewport: { width, height } })

    test('the band’s title is the tracker on show’s name, centred; the h1 stays the week; no title line', async ({
      page,
    }) => {
      await openApp(page, { ask: true, seed: seed() })
      await expect(band(page)).toHaveAttribute('data-name-title', '')
      await expect(bandName(page)).toHaveText('Strength')
      const h1 = page.locator('h1[data-slot="week-band-title"]')
      await expect(h1).toContainText('19–25 October')
      expect((await h1.boundingBox())!.width, 'the h1 is for a screen reader').toBeLessThanOrEqual(
        1,
      )
      // In the week's type, at the title's size, centred in the band as the week is with the
      // switch off, clear of Menu.
      const look = await nameLook(bandName(page))
      expect(look.size).toBe(await sizeOf(page, '--fs-title'))
      expect(Math.abs(look.centre - width / 2), 'centred').toBeLessThanOrEqual(1)
      const menu = (await page.getByTestId('band-sidebar-toggle').boundingBox())!
      const u = Math.min(width / 1280, height / 800)
      expect(look.left).toBeGreaterThan(menu.x + menu.width)
      // Menu's icon on the margin, on the names' line, alone at the start; nothing at the end
      // (K368, K381).
      const icon = (await page.getByTestId('band-sidebar-toggle').locator('svg').boundingBox())!
      expect(icon.x).toBeCloseTo(24 * u, 0)
      await expect(band(page).locator('[data-slot="band-start"] :is(a, button)')).toHaveCount(1)
      await expect(band(page).locator('[data-slot="band-end"]')).toHaveCount(0)
      await expect(page.locator('[data-testid^="work-link-"]:visible')).toHaveCount(0)
      // The title line has gone: its h2 is for a screen reader, and the day names start under the
      // band.
      const screen = screenOf(page, 'exercise')
      expect((await screen.locator('h2').boundingBox())!.width).toBeLessThanOrEqual(1)
      const bandBox = (await band(page).boundingBox())!
      const head = (await screen.getByTestId('day-head').first().boundingBox())!
      // Under a pixel off: the page scrolls in whole ones, and Today above it isn't one (K432).
      expect(Math.abs(head.y - (bandBox.y + bandBox.height) - 12 * u)).toBeLessThan(1)
      await expect(page.getByTestId('back-to-exercise')).toHaveCount(0)
      // The name follows the tracker on show.
      await page.getByTestId('to-cardio').click()
      await settle(page)
      await expect(bandName(page)).toHaveText('Cardio')
    })

    test('Menu opens the sidebar; its Edit plan: Menu stays put, Save at the end, the name in the gap, nothing moves', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await openApp(page, { ask: true, seed: seed() })
      const grid = screenOf(page, 'exercise').getByTestId('day-head').first()
      const before = {
        menu: await boxOf(page.getByTestId('band-sidebar-toggle')),
        name: await nameLook(bandName(page)),
        days: await boxOf(grid),
        band: await boxOf(band(page)),
      }
      // The bar out of sight is the band's height already, so Edit plan's screens, sized from it
      // (--bar-height), are right as it opens (the E key's bug, K350).
      const outOfSight = (await bar(page).boundingBox())!.height
      expect(Math.abs(outOfSight - before.band.height), 'bar out of sight').toBeLessThanOrEqual(0.5)
      // The sidebar (K369): from the left edge, full height, over the scrim; three groups.
      await openSidebar(page)
      await expect(sidebar(page)).toBeVisible()
      await expect(page.getByTestId('band-sidebar-toggle')).toHaveAttribute('aria-expanded', 'true')
      // The foot's group has no heading on screen (K372).
      await expect(sidebar(page).locator('[data-slot="sidebar-heading"]')).toHaveText([
        'Strength',
        'Manage trackers',
      ])
      await expect(sidebar(page).locator('[data-slot="sidebar-item"]')).toHaveText([
        /^Add exercise/,
        /^Edit tracker/,
        /^Ask/,
        'Progress',
        /^New tracker/,
        /^Customise trackers/,
        /^Programmes library/,
        /^Delete tracker/,
        /^Print…/,
        /^Settings/,
        /^Profile/,
      ])
      await expect(page.locator('[data-slot="sidebar-scrim"]')).toBeVisible()
      await page.waitForTimeout(300)
      const side = (await sidebar(page).boundingBox())!
      expect(side.x).toBe(0)
      expect(side.y).toBe(0)
      expect(side.height).toBe(height)
      expect(side.width).toBeCloseTo(Math.max(280, 300 * Math.min(width / 1280, height / 800)), 0)
      // You at the foot: Profile's bottom on the sidebar's, less its padding.
      const profile = (await page.getByTestId('sidebar-profile').boundingBox())!
      expect(side.y + side.height - (profile.y + profile.height)).toBeLessThanOrEqual(12)
      // Close at the top left, level with Menu, its icon on the items' icons' line (K372).
      const close = await boxOf(page.getByTestId('sidebar-close'))
      expect(close.y).toBe(before.menu.y)
      const icons = await page.evaluate(() =>
        ['sidebar-close', 'sidebar-add', 'sidebar-new-tracker'].map((id) =>
          Math.round(
            document.querySelector(`[data-testid="${id}"] svg`)!.getBoundingClientRect().left,
          ),
        ),
      )
      expect(icons[0]).toBe(icons[1])
      expect(icons[1]).toBe(icons[2])
      // Clear of Close and of the group above: the sidebar's space over each heading.
      // 40px and 56px (K375); a window too short for them takes from both, down to 16px, before
      // the items scroll.
      const { gaps, over } = await headingSpace(page)
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(16)
      expect(gaps[0]).toBeLessThanOrEqual(40)
      expect(gaps[1]).toBeLessThanOrEqual(56)
      if (height >= 800) expect(over).toBe(0)
      // The press on Edit plan, and in the same frame the bar and the page: neither moves. Menu
      // and Save are near the same width, so the name stays near the page's middle.
      const playing = await page.evaluate(async () => {
        document.querySelector<HTMLElement>('[data-testid="sidebar-edit-plan"]')!.click()
        await new Promise((resolve) => requestAnimationFrame(resolve))
        const bar = document.querySelector<HTMLElement>('[data-slot="bar"]')!
        const main = document.querySelector('main')!
        return [...bar.getAnimations(), ...main.getAnimations()].length
      })
      expect(playing, 'nothing moves (K210 off under the switch)').toBe(0)
      await page.locator('[data-slot="bar"].sticky').waitFor()
      await expect(sidebar(page)).toHaveCount(0)
      await settle(page)
      await page.waitForTimeout(300)
      const after = {
        menu: await boxOf(bar(page).getByTestId('bar-sidebar-toggle')),
        done: await boxOf(bar(page).getByTestId('bar-done')),
        name: await nameLook(barName(page)),
        days: await boxOf(grid),
        band: await boxOf(bar(page)),
      }
      test.info().annotations.push({
        type: 'measured',
        description: `${width}×${height}: ${JSON.stringify({ before, after })}`,
      })
      expect(after.menu).toEqual(before.menu)
      // Save at the end, its right edge as far in as Menu's left, in its pale green (K371, K377, K381).
      expect(width - (after.done.x + after.done.width)).toBeCloseTo(after.menu.x, 0)
      const green = await bar(page)
        .getByTestId('bar-done')
        .evaluate((el) => {
          const probe = document.createElement('span')
          probe.style.color = 'var(--save-fill)'
          document.body.append(probe)
          const fill = getComputedStyle(probe).color
          probe.remove()
          return getComputedStyle(el).backgroundColor === fill
        })
      expect(green, 'Save is the pale green').toBe(true)
      expect(after.name.size).toBe(before.name.size)
      // Centred on the page on the week (K365), in the gap between Menu and Save in Edit plan.
      expect(Math.abs(before.name.centre - width / 2), 'centred on the week').toBeLessThanOrEqual(1)
      const gap = await gapCentre(page)
      expect(Math.abs(after.name.centre - gap), 'centred in the gap').toBeLessThanOrEqual(1)
      // Where the page rests a tracker after Today is within a pixel: it scrolls by whole ones (K432).
      expect({ ...after.days, y: 0 }).toEqual({ ...before.days, y: 0 })
      expect(Math.abs(after.days.y - before.days.y)).toBeLessThan(1)
      expect(after.band).toEqual(before.band)
      await expect(barName(page)).toHaveText('Strength')
      // Edit plan's day names stick under the bar, which is the band's height.
      const stick = await page.evaluate(() =>
        parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar-height')),
      )
      // --bar-height is the bar's offsetHeight, a whole pixel.
      expect(Math.abs(stick - before.band.height)).toBeLessThanOrEqual(0.5)
      // No groups: the sidebar holds them.
      await expect(bar(page).locator('[data-slot="bar-action"]')).toHaveCount(0)
      await expect(page.locator('[data-testid^="work-link-"]:visible')).toHaveCount(0)
      // And back, by Save: the band as it was.
      await leaveEditPlan(page)
      await page.waitForTimeout(300)
      expect(await boxOf(page.getByTestId('band-sidebar-toggle'))).toEqual(before.menu)
      expect(await nameLook(bandName(page))).toEqual(before.name)
    })

    test('the sidebar closes by Close, Escape and the scrim, and an item goes to its page', async ({
      page,
    }) => {
      await openApp(page, { ask: true, seed: seed() })
      await openSidebar(page)
      await page.getByTestId('sidebar-close').click()
      await expect(sidebar(page)).toHaveCount(0)
      await openSidebar(page)
      await page.keyboard.press('Escape')
      await expect(sidebar(page)).toHaveCount(0)
      // Escape left Edit plan as it was.
      await expect(page.locator('html.planner-screens')).toHaveCount(1)
      await openSidebar(page)
      await page.mouse.click(width - 40, height / 2)
      await expect(sidebar(page)).toHaveCount(0)
      await openSidebar(page)
      await page.getByTestId('sidebar-progress').click()
      await expect(page).toHaveURL(/#\/work\/exercise/)
      await expect(sidebar(page)).toHaveCount(0)
    })

    test('with names under the icons the name is centred on the week, and in the gap in Edit plan', async ({
      page,
    }) => {
      // John's laptop (K365, K370): "Strength & Mobility" with the icons' names on.
      await openApp(page, { ask: true, seed: seed('Strength & Mobility', true) })
      const week = await nameLook(bandName(page))
      expect(week.cut).toBe(false)
      expect(Math.abs(week.centre - width / 2), 'centred on the week').toBeLessThanOrEqual(1)
      await callUpBar(page)
      await page.waitForTimeout(300)
      const edit = await nameLook(barName(page))
      const gap = await gapCentre(page)
      test.info().annotations.push({
        type: 'measured',
        description: `${width}×${height} names: week centre ${week.centre}, Edit plan ${edit.centre} (gap centre ${gap})`,
      })
      expect(edit.cut).toBe(false)
      expect(Math.abs(edit.centre - gap), 'centred in the gap').toBeLessThanOrEqual(1)
      await leaveEditPlan(page)
      await page.waitForTimeout(300)
      expect(await nameLook(bandName(page))).toEqual(week)
    })

    test('by the keyboard: Menu opens the sidebar and Escape goes back to it; M and Q open and close it, focus back where it was; Edit plan’s tab order is Menu, the name, Save; Save takes focus to the week’s Menu', async ({
      page,
    }) => {
      await openApp(page, { ask: true, seed: seed() })
      // As Tab lands on it, scrolling nothing (a script's focus scrolls a sticky line's page).
      await page
        .getByTestId('band-sidebar-toggle')
        .evaluate((el: HTMLElement) => el.focus({ preventScroll: true }))
      await page.keyboard.press('Enter')
      await expect(sidebar(page)).toBeVisible()
      // The panel has the focus, with no ring; Tab's first stop is Close (K376).
      await expect(sidebar(page)).toBeFocused()
      expect(await sidebar(page).evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none')
      await page.keyboard.press('Tab')
      await expect(page.getByTestId('sidebar-close')).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(sidebar(page)).toHaveCount(0)
      await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
      // M or Q opens it and closes it, focus back on Menu, which had it (K372, K376).
      for (const key of ['m', 'q']) {
        await page.keyboard.press(key)
        await expect(sidebar(page)).toBeFocused()
        await page.keyboard.press(key)
        await expect(sidebar(page)).toHaveCount(0)
      }
      await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
      // Edit plan from the sidebar by the keyboard: focus on the line's Menu, where the band's stood.
      await page.keyboard.press('Enter')
      await page.getByTestId('sidebar-edit-plan').focus()
      await page.keyboard.press('Enter')
      await page.locator('html.edit-screens').waitFor()
      await expect(bar(page).getByTestId('bar-sidebar-toggle')).toBeFocused()
      // In Edit plan the item reads Finish editing (K372).
      await page.keyboard.press('m')
      await expect(page.getByTestId('sidebar-edit-plan')).toHaveText(/^Finish editing/)
      await page.keyboard.press('Escape')
      await expect(bar(page).getByTestId('bar-sidebar-toggle')).toBeFocused()
      for (const next of ['name-field-exercise', 'bar-done']) {
        await page.keyboard.press('Tab')
        await expect(page.getByTestId(next), next).toBeFocused()
      }
      // Save by the keyboard: the week, focus on the band's Menu.
      await page.keyboard.press('Enter')
      await page.locator('html.planner-screens').waitFor()
      await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
    })

    test('M leaves no ring on the page, and A works with the sidebar open, which closes first (K376)', async ({
      page,
    }) => {
      await openApp(page, { ask: true, seed: seed() })
      await page.keyboard.press('m')
      await expect(sidebar(page)).toBeFocused()
      await page.keyboard.press('m')
      await expect(sidebar(page)).toHaveCount(0)
      await expect(page.locator(':focus-visible')).toHaveCount(0)
      await page.keyboard.press('q')
      await expect(sidebar(page)).toBeVisible()
      await page.keyboard.press('a')
      await expect(sidebar(page)).toHaveCount(0)
      const modal = page.getByTestId('new-item-page')
      await expect(modal).toBeVisible()
      // Focus is the new item's name field's, not Menu's.
      await expect(
        modal.getByTestId('item-name-field').or(page.getByTestId('item-name-field')),
      ).toBeFocused()
    })

    test('the name’s tails are in sight, on the week and in Edit plan', async ({ page }) => {
      await openApp(page, { seed: seed() })
      // The room under the baseline before the box clips, against the face's own descent.
      const clear = (selector: string) =>
        page
          .locator(selector)
          .first()
          .evaluate((el) => {
            const css = getComputedStyle(el)
            const size = parseFloat(css.fontSize)
            const ctx = document.createElement('canvas').getContext('2d')!
            ctx.font = `${css.fontWeight} ${size}px ${css.fontFamily}`
            const m = ctx.measureText('gy')
            const line = parseFloat(css.lineHeight)
            const below =
              (line - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 +
              m.fontBoundingBoxDescent +
              parseFloat(css.paddingBottom)
            return below - m.actualBoundingBoxDescent
          })
      expect(await clear('[data-testid="band-name"]')).toBeGreaterThan(0)
      await page.keyboard.press('e')
      await page.locator('html.edit-screens').waitFor()
      expect(await clear('[data-slot="bar-name"] [data-slot="title-field"]')).toBeGreaterThan(0)
    })

    test('a long name slides from its place on the week to the gap’s middle, and back (K370)', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await openApp(page, { seed: seed(LONG) })
      /** The centre of a name's box: what the slide plays from and to. */
      const centreOf = async (el: Locator) => {
        const b = (await el.boundingBox())!
        return b.x + b.width / 2
      }
      const from = await centreOf(bandName(page))
      await openSidebar(page)
      const slide = await page.evaluate(async () => {
        document.querySelector<HTMLElement>('[data-testid="sidebar-edit-plan"]')!.click()
        await new Promise((resolve) => requestAnimationFrame(resolve))
        const name = document.querySelector<HTMLElement>('[data-slot="bar-name-text"]')!
        return name.getAnimations().map((a) => {
          const effect = a.effect as KeyframeEffect
          return {
            from: String(effect.getKeyframes()[0]!.translate),
            ms: effect.getTiming().duration,
          }
        })
      })
      await page.locator('[data-slot="bar"].sticky').waitFor()
      await settle(page)
      await page.waitForTimeout(300)
      const to = await centreOf(bar(page).locator('[data-slot="bar-name-text"]'))
      test.info().annotations.push({
        type: 'measured',
        description: `${width}×${height}: from ${from} to ${to}, ${JSON.stringify(slide)}`,
      })
      expect(Math.abs(to - (await gapCentre(page))), 'centred in the gap').toBeLessThanOrEqual(1)
      // From where the week's name stood, along the line, 240ms; a name already there stays.
      if (Math.abs(from - to) < 0.5) expect(slide).toHaveLength(0)
      else {
        expect(slide).toHaveLength(1)
        expect(slide[0]!.ms).toBe(240)
        expect(parseFloat(slide[0]!.from)).toBeCloseTo(from - to, 0)
      }
      // Under reduced motion it goes straight there.
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const reduced = await page.evaluate(async () => {
        document.querySelector<HTMLElement>('[data-testid="bar-done"]')!.click()
        await new Promise((resolve) => requestAnimationFrame(resolve))
        return document.querySelector('[data-testid="band-name"]')!.getAnimations().length
      })
      expect(reduced).toBe(0)
    })

    for (const named of [false, true])
      test(`a long name on another week overlaps nothing, in both modes${named ? ', with names under the icons' : ''}`, async ({
        page,
      }) => {
        await openApp(page, { ask: true, seed: seed(LONG, named) })
        await page.keyboard.press('ArrowLeft')
        await settle(page)
        const floor = await sizeOf(page, '--fs-section')
        const link = page.getByTestId('band-this-week-button')
        await expect(link).toBeVisible()
        await expect(link).toHaveText('View current week')
        const menu = (await page.getByTestId('band-sidebar-toggle').boundingBox())!
        const week = await nameLook(bandName(page))
        const linkBox = (await link.boundingBox())!
        // Smaller as it must be, and cut only at the section title's size.
        expect(week.size).toBeGreaterThanOrEqual(floor)
        if (week.cut) expect(week.size, 'cut at the section title’s size').toBe(floor)
        expect(week.left).toBeGreaterThan(menu.x + menu.width)
        expect(week.clipRight).toBeLessThanOrEqual(linkBox.x)
        expect(linkBox.x + linkBox.width).toBeLessThanOrEqual((await bandEndX(page, width)) + 0.5)
        // The name and the link, one unit, centred in the band: its ends are equal (K365, K368).
        const unit = (week.left + linkBox.x + linkBox.width) / 2
        test.info().annotations.push({
          type: 'measured',
          description: `${width}×${height}${named ? ' names' : ''}: unit centre ${unit.toFixed(1)} (band centre ${width / 2})`,
        })
        expect(Math.abs(unit - width / 2)).toBeLessThanOrEqual(2)
        await expect(bandName(page)).toHaveAttribute('title', LONG)
        await callUpBar(page)
        const edit = await nameLook(barName(page))
        expect(edit.size).toBeGreaterThanOrEqual(floor)
        if (edit.cut) expect(edit.size).toBe(floor)
        const barLink = (await bar(page).getByTestId('this-week-button').boundingBox())!
        const barDone = (await bar(page).getByTestId('bar-done').boundingBox())!
        expect(barLink.x + barLink.width).toBeLessThanOrEqual(barDone.x)
        expect(barDone.x + barDone.width).toBeLessThanOrEqual(width)
        const barMenu = (await bar(page).getByTestId('bar-sidebar-toggle').boundingBox())!
        expect(edit.left).toBeGreaterThan(barMenu.x + barMenu.width)
      })

    test('a name drops a size at a time to the section title’s, then is cut', async ({ page }) => {
      await openApp(page, { seed: seed(MEDIUM) })
      const title = await sizeOf(page, '--fs-title')
      const floor = await sizeOf(page, '--fs-section')
      const look = await nameLook(bandName(page))
      expect(look.size).toBeLessThanOrEqual(title)
      expect(look.size).toBeGreaterThanOrEqual(floor)
      // Cut only once it can drop no further.
      if (look.cut) expect(look.size).toBe(floor)
      test.info().annotations.push({
        type: 'measured',
        description: `${width}×${height} "${MEDIUM}": ${look.size}px (title ${title}, floor ${floor}), ${look.cut ? 'cut' : 'whole'}`,
      })
    })

    test('Edit plan’s daily target sits in the grid’s empty corner', async ({ page }) => {
      await openApp(page, { seed: seed() })
      await callUpBar(page)
      const screen = screenOf(page, 'exercise')
      const target = screen.getByTestId('exercise-a-day')
      await expect(target).toBeVisible()
      const corner = (await screen.getByRole('columnheader').first().boundingBox())!
      const box = (await target.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(corner.x)
      expect(box.x + box.width).toBeLessThanOrEqual(corner.x + corner.width)
      expect(box.y).toBeGreaterThanOrEqual(corner.y)
      expect(box.y + box.height).toBeLessThanOrEqual(corner.y + corner.height)
      await expect(screen.getByRole('columnheader').first()).toHaveAccessibleName('Exercise')
    })
  })
}

for (const [name, press, close] of [
  ['M opens it again', 'm', 'm'],
  ['? lists the shortcuts', '?', 'Escape'],
  ['D asks to delete', 'd', 'Escape'],
] as const)
  test(`focus goes back where it was when, as the sidebar slides out, ${name} (K389)`, async ({
    page,
  }) => {
    await openApp(page, { ask: true, seed: seed() })
    const box = screenOf(page, 'exercise').locator('[data-slot="day-mark-button"]').first()
    await box.focus()
    await page.keyboard.press('m')
    await expect(sidebar(page)).toBeFocused()
    await sidebarSettled(page)
    // Pressed in the page, at once: closed, and still sliding out as the next key comes.
    await page.evaluate(async (next) => {
      const key = (k: string) =>
        (document.activeElement ?? document.body).dispatchEvent(
          new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }),
        )
      key('m')
      await new Promise((resolve) => requestAnimationFrame(resolve))
      key(next)
    }, press)
    const opened = page.locator('[role="dialog"][data-state="open"], [role="alertdialog"]')
    await expect(opened).toHaveCount(1)
    await settle(page)
    await page.keyboard.press(close)
    await expect(page.locator('[role="dialog"], [role="alertdialog"]')).toHaveCount(0)
    await expect(box).toBeFocused()
  })

test.describe('a phone upright, 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the band is one line: Menu and the name; Edit plan’s is Menu, the name and Save', async ({
    page,
  }) => {
    await openApp(page, { ask: true, seed: seed() })
    await expect(bandName(page)).toHaveText('Strength')
    const middle = async (el: Locator) => {
      const b = (await el.boundingBox())!
      return Math.round(b.y + b.height / 2)
    }
    const line = await middle(bandName(page))
    expect(
      Math.abs((await middle(page.getByTestId('band-sidebar-toggle'))) - line),
    ).toBeLessThanOrEqual(1)
    // Centred in the band, as on a laptop.
    const centre = (await nameLook(bandName(page))).centre
    expect(Math.abs(centre - 390 / 2), 'centred').toBeLessThanOrEqual(1)
    const before = {
      menu: await boxOf(page.getByTestId('band-sidebar-toggle')),
      name: await nameLook(bandName(page)),
    }
    await callUpBar(page)
    await page.waitForTimeout(300)
    expect(await boxOf(bar(page).getByTestId('bar-sidebar-toggle'))).toEqual(before.menu)
    const edit = await nameLook(barName(page))
    test.info().annotations.push({
      type: 'measured',
      description: `390×844 name centre ${before.name.centre} (band centre 195), Edit plan ${edit.centre} (gap centre ${await gapCentre(page)})`,
    })
    // Whole, centred in the gap between Menu and Save (K370), on the band's line: no other row.
    expect(edit.cut).toBe(false)
    expect(Math.abs(edit.centre - (await gapCentre(page)))).toBeLessThanOrEqual(1)
    expect(Math.abs((await middle(bar(page).getByTestId('bar-done'))) - line)).toBeLessThanOrEqual(
      1,
    )
    await expect(bar(page).locator('[data-slot="bar-action"]')).toHaveCount(0)
    // The daily target keeps a short line of its own under the bar.
    const target = screenOf(page, 'exercise').getByTestId('exercise-a-day')
    await expect(target).toBeVisible()
    const barBox = (await bar(page).boundingBox())!
    expect((await target.boundingBox())!.y).toBeGreaterThanOrEqual(barBox.y + barBox.height)
    // The sidebar: 56px clear of the far edge at most, the window's height, every item in it.
    await bar(page).getByTestId('bar-sidebar-toggle').click()
    await page.waitForTimeout(300)
    const side = (await sidebar(page).boundingBox())!
    expect(side.x).toBe(0)
    expect(side.width).toBe(320)
    expect(side.height).toBe(844)
    const profile = (await page.getByTestId('sidebar-profile').boundingBox())!
    expect(profile.y + profile.height).toBeLessThanOrEqual(844)
  })

  test('on another week the link follows the name, which drops, is cut and fills the room between the ends, and the band keeps its height', async ({
    page,
  }) => {
    await openApp(page, { seed: seed('Strength & Mobility') })
    const tall = (await band(page).boundingBox())!.height
    await page.keyboard.press('ArrowLeft')
    await settle(page)
    const link = page.getByTestId('band-this-week-button')
    await expect(link).toBeVisible()
    expect((await band(page).boundingBox())!.height).toBe(tall)
    const look = await nameLook(bandName(page))
    const linkBox = (await link.boundingBox())!
    expect(look.clipRight).toBeLessThanOrEqual(linkBox.x)
    expect(
      Math.abs(linkBox.y + linkBox.height / 2 - (look.top + look.height / 2)),
    ).toBeLessThanOrEqual(2)
    // The name and the link, one unit, between Menu and the empty end as wide as Menu (K368).
    const start = (await band(page).locator('[data-slot="band-start"]').boundingBox())!
    const end = await bandEndX(page, 390)
    expect(look.left).toBeGreaterThanOrEqual(start.x + start.width)
    expect(linkBox.x + linkBox.width).toBeLessThanOrEqual(end + 0.5)
    const room = end - (start.x + start.width)
    // The room less the two gaps between the columns.
    expect(linkBox.x + linkBox.width - look.left, 'fills the room').toBeGreaterThanOrEqual(
      room - 8 - 2,
    )
    expect(look.size).toBeGreaterThanOrEqual(await sizeOf(page, '--fs-section'))
  })
})

test.describe('a short screen, 844×390', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

  test('keeps each title line: Menu alone, the name and the week; in Edit plan the week, then Save (K374)', async ({
    page,
  }) => {
    await openApp(page, { seed: seed() })
    await expect(bandName(page)).toBeHidden()
    const screen = screenOf(page, 'exercise')
    const h2 = screen.locator('h2')
    await expect(h2).toBeVisible()
    const menu = screen.getByTestId('line-sidebar-toggle-exercise')
    await expect(menu).toBeVisible()
    expect(await hitAtCentre(menu)).toBe(true)
    const name = await textBox(h2)
    expect(name.left).toBeGreaterThanOrEqual((await menu.boundingBox())!.x + 44 - 0.5)
    for (const gone of ['edit-toggle-exercise', 'line-add-exercise', 'line-work-exercise'])
      await expect(page.getByTestId(gone)).toHaveCount(0)
    await expect(bar(page)).not.toHaveAttribute('data-name-title', '')
    await callUpBar(page)
    const pull = screen.getByTestId('bar-pull-exercise')
    const done = screen.getByTestId('line-done-exercise')
    await expect(done).toBeVisible()
    expect(await hitAtCentre(done)).toBe(true)
    const [p, d] = [(await pull.boundingBox())!, (await done.boundingBox())!]
    // Save after the week, at the line's end, level with it; whole in the window.
    expect(d.x).toBeGreaterThanOrEqual(p.x + p.width - 0.5)
    expect(Math.abs(d.y + d.height / 2 - (p.y + p.height / 2))).toBeLessThan(1)
    expect(d.x + d.width).toBeLessThanOrEqual(844)
    // Save's pale green (K377).
    const fill = await done.evaluate((el) => getComputedStyle(el).backgroundColor)
    const pale = await page.evaluate(() => {
      const probe = document.createElement('div')
      probe.style.background = 'var(--save-fill)'
      document.body.append(probe)
      const value = getComputedStyle(probe).backgroundColor
      probe.remove()
      return value
    })
    expect(fill).toBe(pale)
    await done.click()
    await expect(page.locator('html.edit-screens')).toHaveCount(0)
  })

  test('opens the sidebar from a line’s Menu, a column per group with every item in sight (K374)', async ({
    page,
  }) => {
    await openApp(page, { seed: seed(), ask: true })
    await screenOf(page, 'exercise').getByTestId('line-sidebar-toggle-exercise').click()
    await sidebarSettled(page)
    const side = await sidebar(page).boundingBox()
    expect(side!.width).toBeCloseTo(700, 0)
    expect(side!.height).toBeCloseTo(390, 0)
    // The tracker's group under its name, Trackers, then the person's, side by side.
    const groups = sidebar(page).locator('[data-slot="sidebar-group"]')
    await expect(groups).toHaveCount(3)
    await expect(groups.first().locator('[data-slot="sidebar-heading"]')).toHaveText('Strength')
    const boxes = await groups.evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect()
        return { x: r.x, y: r.y, right: r.right }
      }),
    )
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i]!.x, `group ${i}`).toBeGreaterThan(boxes[i - 1]!.right)
      expect(Math.abs(boxes[i]!.y - boxes[0]!.y), `group ${i}`).toBeLessThan(1)
    }
    // Every item whole in the window, 44px tall, and the one at its centre.
    const items = sidebar(page).locator('[data-slot="sidebar-item"]')
    expect(await items.count()).toBe(11)
    for (const one of await items.all()) {
      const box = (await one.boundingBox())!
      const name = (await one.textContent())!.trim()
      expect(box.height, name).toBeCloseTo(44, 0)
      expect(box.y + box.height, name).toBeLessThanOrEqual(390)
      expect(box.x + box.width, name).toBeLessThanOrEqual(700)
      expect(await hitAtCentre(one), name).toBe(true)
    }
    // Close at the top left, on the title line's height, its X on the items' icons' line.
    const close = sidebar(page).getByTestId('sidebar-close')
    const x = await close.locator('svg').boundingBox()
    const icon = await sidebar(page).getByTestId('sidebar-add').locator('svg').boundingBox()
    expect(Math.abs(x!.x - icon!.x)).toBeLessThan(1)
    expect((await close.boundingBox())!.y + 22).toBeLessThanOrEqual(52)
  })
})

// E keeps the tracker on show both ways (K115, K350): the page rests where it
// was, the tracker's top under the band or the bar, on every tracker, the last one included, and
// on a tracker taller than the window scrolled partway. Edit plan's screens are sized from the
// bar's height (--bar-height), so the bar out of sight on the week is the band's height too:
// a taller one left them short as Edit plan opened, and the sprint then carried the page to the
// tracker before (John, 2026-12-20).
const TALL = (s: MockState) => {
  const plans = (s as unknown as { cardio: { plans: Record<string, Record<string, unknown>[]> } })
    .cardio.plans
  const week = Object.keys(plans)[0]!
  for (let i = 0; i < 24; i++)
    plans[week]!.push({ id: `ride${i}`, name: `Ride ${i}`, duration: 1200, target: 1 })
}

/** The tracker on show and its screen's top against the sticky band's or bar's foot. */
function onShowNow(page: Page) {
  return page.evaluate(() => {
    const head = [
      ...document.querySelectorAll<HTMLElement>('[data-slot="week-band"], [data-slot="bar"]'),
    ].find((el) => getComputedStyle(el).position === 'sticky')!
    const foot = head.getBoundingClientRect().bottom
    const screens = [
      ...document.querySelectorAll<HTMLElement>('[data-planner-screen]:not([inert], [inert] *)'),
    ]
    const shown = screens
      .map((s) => {
        const box = s.getBoundingClientRect()
        return {
          id: s.dataset.tracker!,
          top: box.top - foot,
          seen: Math.min(box.bottom, innerHeight) - Math.max(box.top, foot),
        }
      })
      .sort((a, b) => b.seen - a.seen)[0]!
    // Within a pixel is resting on it (the band's height has a fraction).
    return { id: shown.id, top: Math.abs(shown.top) <= 1 ? 0 : Math.round(shown.top) }
  })
}

/** Rests the page on tracker `id`'s screen, `into` px past its top, and lets it settle. */
async function restOn(page: Page, id: string, into = 0): Promise<void> {
  await page.evaluate(
    ([id, into]) => {
      const screen = document.querySelector<HTMLElement>(
        `section[data-tracker="${id}"]:not([inert], [inert] *)`,
      )!
      const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect()
      scrollTo({
        top: screen.getBoundingClientRect().top + scrollY - band.height + Number(into),
        behavior: 'instant',
      })
    },
    [id, into] as const,
  )
  await settle(page)
  await page.waitForTimeout(300)
}

async function pressE(page: Page, edit: boolean): Promise<void> {
  await page.keyboard.press('e')
  await page.locator(edit ? 'html.edit-screens' : 'html.planner-screens').waitFor()
  await settle(page)
  await page.waitForTimeout(400)
}

for (const { name, viewport, touch } of [
  { name: 'a laptop, 1288×645', viewport: { width: 1288, height: 645 }, touch: false },
  { name: 'a laptop, 1440×900', viewport: { width: 1440, height: 900 }, touch: false },
  { name: 'a phone upright, 390×844', viewport: { width: 390, height: 844 }, touch: true },
])
  test.describe(`${name}: E keeps the tracker on show`, () => {
    test.use({ viewport, hasTouch: touch, isMobile: touch })

    test('on every tracker, into Edit plan and back, resting where it was', async ({ page }) => {
      await openApp(page, { seed: seed() })
      await page.mouse.move(viewport.width / 2, viewport.height / 2)
      for (const id of ['exercise', 'cardio', 'diet']) {
        await restOn(page, id)
        expect(await onShowNow(page), `${id} on the week`).toEqual({ id, top: 0 })
        await pressE(page, true)
        expect(await onShowNow(page), `${id} in Edit plan`).toEqual({ id, top: 0 })
        await pressE(page, false)
        expect(await onShowNow(page), `${id} back on the week`).toEqual({ id, top: 0 })
      }
    })

    test('on a tracker taller than the window, scrolled partway, it stays on show', async ({
      page,
    }) => {
      // A touch screen's snap rests a scroll on a screen's top, so partway is a laptop's.
      test.skip(touch, 'a scroll partway snaps to a screen’s top on a touch screen')
      await openApp(page, { seed: TALL })
      await page.mouse.move(viewport.width / 2, viewport.height / 2)
      await restOn(page, 'cardio', 150)
      expect((await onShowNow(page)).id).toBe('cardio')
      await pressE(page, true)
      expect((await onShowNow(page)).id, 'in Edit plan').toBe('cardio')
      await pressE(page, false)
      expect((await onShowNow(page)).id, 'back on the week').toBe('cardio')
    })

    test('scrolled down in Edit plan, it is back on the week at its top, Today over it (K115, K432)', async ({
      page,
    }) => {
      test.skip(touch, 'a scroll partway snaps to a screen’s top on a touch screen')
      await openApp(page, { seed: TALL })
      await page.mouse.move(viewport.width / 2, viewport.height / 2)
      await restOn(page, 'cardio')
      await pressE(page, true)
      await page.mouse.wheel(0, 120)
      await settle(page)
      await page.waitForTimeout(400)
      const inEdit = await onShowNow(page)
      expect(inEdit.id).toBe('cardio')
      expect(inEdit.top, 'scrolled in Edit plan').not.toBe(0)
      await pressE(page, false)
      await page.waitForTimeout(600)
      expect(await onShowNow(page), 'back on the week').toEqual({ id: 'cardio', top: 0 })
    })
  })

// On a phone Menu at the band's start, and Save at its end in Edit plan, stay whole and pressable
// however long the name: the name gives way first, to the section title's size, then cut. On the
// week and in Edit plan; on its side the title line has its own (K284).
const PHONE_NAMES = ['Beginner 5x5', 'Beginner 5x5 strength and conditioning']

/** Whether the element at `control`'s centre is `control` or inside it. */
function hitAtCentre(control: Locator): Promise<boolean> {
  return control.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
    return !!hit && (hit === el || el.contains(hit))
  })
}

/** The name's text box: its border box less its padding (the field's reaches past its words). */
function textBox(name: Locator) {
  return name.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const css = getComputedStyle(el)
    return {
      left: box.left + parseFloat(css.paddingLeft),
      right: box.right - parseFloat(css.paddingRight),
    }
  })
}

for (const { width, height } of [
  { width: 320, height: 640 },
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
])
  test.describe(`a phone upright, ${width}×${height}, a long name`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

    for (const long of PHONE_NAMES)
      test(`"${long}" leaves Menu and Save whole and pressable, on the week and in Edit plan`, async ({
        page,
      }) => {
        await openApp(page, { seed: seed(long) })
        for (const edit of [false, true]) {
          if (edit) await callUpBar(page)
          const where = edit ? bar(page) : band(page)
          const menu = where.getByTestId(edit ? 'bar-sidebar-toggle' : 'band-sidebar-toggle')
          const controls: [string, Locator][] = [['Menu', menu]]
          if (edit) controls.push(['Save', bar(page).getByTestId('bar-done')])
          const name = edit ? barName(page) : bandName(page)
          await expect(name).toHaveText(long)
          const text = await textBox(name)
          const shown = { width, long, edit, text }
          for (const [what, control] of controls) {
            const box = (await control.boundingBox())!
            expect(await hitAtCentre(control), `${what} pressable ${JSON.stringify(shown)}`).toBe(
              true,
            )
            expect(box.x, `${what} in the window`).toBeGreaterThanOrEqual(0)
            expect(
              text.left >= box.x + box.width - 0.5 || text.right <= box.x + 0.5,
              `the name clear of ${what}: ${JSON.stringify({ ...shown, box })}`,
            ).toBe(true)
          }
          // The name gives way: at least the section title's size, cut once it can drop no more.
          const look = await nameLook(name)
          expect(look.size).toBeGreaterThanOrEqual(await sizeOf(page, '--fs-section'))
          // A press on Menu opens the sidebar, whose Add exercise opens the new item page.
          const box = (await menu.boundingBox())!
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
          await page.getByTestId('sidebar-add').click()
          await expect(page.getByTestId('item-type')).toHaveText('New exercise')
          await page.goBack()
          await expect(page.getByTestId('item-type')).toHaveCount(0)
          await settle(page)
        }
      })
  })

test.describe('a phone on its side, 844×390, a long name', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

  test('the title line’s Menu, and in Edit plan its week and Save, stay whole and pressable (K374)', async ({
    page,
  }) => {
    await openApp(page, { seed: seed(PHONE_NAMES[1]) })
    const screen = screenOf(page, 'exercise')
    const whole = async (ids: string[]) => {
      for (const id of ids) {
        const control = screen.getByTestId(id)
        await expect(control).toBeVisible()
        expect(await hitAtCentre(control), id).toBe(true)
        const box = (await control.boundingBox())!
        const h2 = await textBox(screen.locator('h2'))
        expect(h2.left >= box.x + box.width - 0.5 || h2.right <= box.x + 0.5, id).toBe(true)
      }
    }
    await whole(['line-sidebar-toggle-exercise'])
    await callUpBar(page)
    await whole(['line-sidebar-toggle-exercise', 'bar-pull-exercise', 'line-done-exercise'])
  })
})
/** The space over the sidebar's first two headings, and how far its items are over their room. */
function headingSpace(page: Page): Promise<{ gaps: number[]; over: number }> {
  return page.evaluate(() => {
    // Close's line ends where the groups start; the button reaches 2px past it as it grows.
    const body = document.querySelector('[data-slot="sidebar-body"]')!
    const last = document.querySelector('[data-testid="sidebar-progress"]')!
    const [first, second] = document.querySelectorAll('[data-slot="sidebar-heading"]')
    return {
      gaps: [
        first!.getBoundingClientRect().top - body.getBoundingClientRect().top,
        second!.getBoundingClientRect().top - last.getBoundingClientRect().bottom,
      ].map(Math.round),
      over: body.scrollHeight - body.clientHeight,
    }
  })
}

test('the sidebar’s headings have 40px and 56px over them where the window is tall enough (K375)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1080 })
  await openApp(page, { seed: seed(), ask: true })
  await openSidebar(page)
  await sidebarSettled(page)
  expect(await headingSpace(page)).toEqual({ gaps: [40, 56], over: 0 })
})

/**
 * Manage trackers stays put (K441): its heading, and Ask's item, on Today, on a tracker that takes
 * exercises, on one that has an item fewer, and on another page.
 */
for (const { name, width, height, short = false } of [
  { name: 'a small laptop', width: 1280, height: 720 },
  { name: 'a laptop', width: 1280, height: 800 },
  { name: 'a wide desktop', width: 1920, height: 1080 },
  { name: 'a phone', width: 390, height: 844 },
  { name: 'a low phone', width: 375, height: 667 },
  { name: 'a phone on its side', width: 844, height: 390, short: true },
])
  for (const ask of [true, false])
    test(`Manage trackers is in one place on every screen, on ${name}, Ask ${ask ? 'on' : 'off'} (K441)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await openApp(page, { seed: seed(), ask, today: true })
      const at = async () => {
        await page.keyboard.press('m')
        await sidebarSettled(page)
        const found = await sidebar(page).evaluate((side) => {
          const heading = [...side.querySelectorAll('[data-slot="sidebar-heading"]')].find(
            (h) => h.textContent!.trim() === 'Manage trackers',
          )!
          const { left, top } = heading.getBoundingClientRect()
          return { left, top, items: side.querySelectorAll('[data-slot="sidebar-item"]').length }
        })
        await page.keyboard.press('Escape')
        await expect(sidebar(page)).toHaveCount(0)
        return found
      }
      const places = [await at()]
      for (const id of ['exercise', 'diet']) {
        await toTracker(page, id)
        places.push(await at())
      }
      await page.keyboard.press('p')
      await expect(page).toHaveURL(/#\/programmes$/)
      await settle(page)
      places.push(await at())
      // The screens do differ in what they hold, or this would show nothing.
      expect(new Set(places.map((p) => p.items)).size).toBeGreaterThan(1)
      for (const place of places) {
        expect(Math.abs(place.left - places[0]!.left)).toBeLessThanOrEqual(1)
        // On its side a page's Menu, and so Close over the columns, is a few px lower than the week's.
        expect(Math.abs(place.top - places[0]!.top)).toBeLessThanOrEqual(short ? 6 : 1)
      }
      // Under the first group, or beside it where the groups are columns.
      if (short) expect(places[0]!.left).toBeGreaterThan(200)
      else expect(places[0]!.top).toBeGreaterThan(250)
    })

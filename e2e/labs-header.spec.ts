// Settings › Labs › Tracker name as the title (K350, mockup 261219-name-title) and Edit plan's
// actions in three groups (K351). With the switch on, the band's title is the tracker on show's
// name, centred; there is no week line, and "View current week" follows the name; the screen's
// title line goes. The gear toggles Edit plan, and only the right-hand groups change on screen:
// [Add tracker, Delete tracker] [Programmes, Ask] [Settings, Print…, Full screen, Profile], with
// Work on the week only, and nothing slides. A long name drops to the section title's size, then is
// cut. Folded, the groups take a line of their own. Measured in a real layout.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { type MockState, callUpBar, labsOn, namesOn, openApp, settle } from './support'

const band = (page: Page) => page.locator('[data-slot="week-band"]')
const bar = (page: Page) => page.locator('[data-slot="bar"]')
const bandName = (page: Page) => page.getByTestId('band-name')
const barName = (page: Page) =>
  bar(page).locator('[data-slot="bar-name"] [data-slot="title-field"]')
const groups = (page: Page) => bar(page).locator('[data-slot="bar-group"]:visible')
/** Tracker `id`'s screen, not its inert copy beyond an end (K100). */
const screenOf = (page: Page, id: string) =>
  page.locator(`section[data-tracker="${id}"]:not([inert], [inert] *)`)

const LONG = 'Morning mobility and the long hip routine before work, daily' // 60 characters
const MEDIUM = 'Morning mobility and the long hip routine'

/** Tracker name as the title on, with the first tracker named `name` when given. */
function seed(name?: string, named = false): (s: MockState) => void {
  return (s) => {
    if (named) namesOn(s)
    labsOn({ nameTitle: true })(s)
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

/** Presses the bar's pressed gear, as a pointer does, and waits for the week. */
async function leaveEditPlan(page: Page): Promise<void> {
  const box = (await bar(page).getByTestId('bar-edit-toggle').boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.locator('html.planner-screens').waitFor()
  await settle(page)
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
      // switch off, clear of +.
      const look = await nameLook(bandName(page))
      expect(look.size).toBe(await sizeOf(page, '--fs-title'))
      expect(Math.abs(look.centre - width / 2), 'centred').toBeLessThanOrEqual(1)
      const plus = (await page.getByTestId('band-add-exercise').boundingBox())!
      const u = Math.min(width / 1280, height / 800)
      expect(look.left).toBeGreaterThan(plus.x + plus.width)
      // The title line has gone: its h2 is for a screen reader, and the day names start under the
      // band.
      const screen = screenOf(page, 'exercise')
      expect((await screen.locator('h2').boundingBox())!.width).toBeLessThanOrEqual(1)
      const bandBox = (await band(page).boundingBox())!
      const head = (await screen.getByTestId('day-head').first().boundingBox())!
      expect(head.y - (bandBox.y + bandBox.height)).toBeCloseTo(12 * u, 0)
      await expect(page.getByTestId('back-to-exercise')).toHaveCount(0)
      // Work at the band's right end, its right edge on the margin less 10px.
      const work = (await page.getByTestId('work-link-exercise').boundingBox())!
      expect(width - (work.x + work.width)).toBeCloseTo(48 * u - 10, 0)
      // The name follows the tracker on show.
      await page.getByTestId('to-cardio').click()
      await settle(page)
      await expect(bandName(page)).toHaveText('Cardio')
    })

    test('the gear toggles Edit plan, and only the right-hand groups change on screen; nothing slides', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await openApp(page, { ask: true, seed: seed() })
      const grid = screenOf(page, 'exercise').getByTestId('day-head').first()
      const before = {
        gear: await boxOf(page.getByTestId('band-edit-toggle')),
        add: await boxOf(page.getByTestId('band-add-exercise')),
        name: await nameLook(bandName(page)),
        days: await boxOf(grid),
        band: await boxOf(band(page)),
      }
      await expect(page.getByTestId('work-link-exercise')).toBeVisible()
      // The bar out of sight is the band's height already, so Edit plan's screens, sized from it
      // (--bar-height), are right as it opens (the E key's bug, K350).
      const outOfSight = (await bar(page).boundingBox())!.height
      expect(Math.abs(outOfSight - before.band.height), 'bar out of sight').toBeLessThanOrEqual(0.5)
      // The press, and in the same frame the bar and the page: neither plays any motion.
      const playing = await page.evaluate(async () => {
        document.querySelector<HTMLElement>('[data-testid="band-edit-toggle"]')!.click()
        await new Promise((resolve) => requestAnimationFrame(resolve))
        const bar = document.querySelector<HTMLElement>('[data-slot="bar"]')!
        const main = document.querySelector('main')!
        return [...bar.getAnimations(), ...main.getAnimations()].length
      })
      expect(playing, 'no slide (K210 off under the switch)').toBe(0)
      await page.locator('[data-slot="bar"].sticky').waitFor()
      await settle(page)
      const after = {
        gear: await boxOf(bar(page).getByTestId('bar-edit-toggle')),
        add: await boxOf(bar(page).getByTestId('bar-add-exercise')),
        name: await nameLook(barName(page)),
        days: await boxOf(grid),
        band: await boxOf(bar(page)),
      }
      test.info().annotations.push({
        type: 'measured',
        description: `${width}×${height}: ${JSON.stringify({ before, after })}`,
      })
      expect(after.gear).toEqual(before.gear)
      expect(after.add).toEqual(before.add)
      expect(after.name).toEqual(before.name)
      // Centred in the band in both modes.
      expect(Math.abs(before.name.centre - width / 2), 'centred on the week').toBeLessThanOrEqual(1)
      expect(Math.abs(after.name.centre - width / 2), 'centred in Edit plan').toBeLessThanOrEqual(1)
      expect(after.days).toEqual(before.days)
      expect(after.band).toEqual(before.band)
      await expect(bar(page).getByTestId('bar-edit-toggle')).toHaveAttribute('aria-pressed', 'true')
      await expect(barName(page)).toHaveText('Strength')
      // Edit plan's day names stick under the bar, which is the band's height.
      const stick = await page.evaluate(() =>
        parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar-height')),
      )
      // --bar-height is the bar's offsetHeight, a whole pixel.
      expect(Math.abs(stick - before.band.height)).toBeLessThanOrEqual(0.5)
      // The groups appear, Work goes.
      await expect(groups(page)).toHaveCount(3)
      await expect(page.locator('[data-testid^="work-link-"]:visible')).toHaveCount(0)
      const names = await groups(page).evaluateAll((els) =>
        els.map((g) =>
          [...g.querySelectorAll('[data-slot="bar-action"]')].map((a) => a.textContent!.trim()),
        ),
      )
      expect(names).toEqual([
        ['Add tracker', 'Delete tracker'],
        ['Programmes', 'Ask'],
        ['Settings', 'Print…', 'Full screen', 'Profile'],
      ])
      // The groups 32u apart, at the band's right end, on the name's line.
      const u = Math.min(width / 1280, height / 800)
      const boxes = await groups(page).evaluateAll((els) =>
        els.map((g) => g.getBoundingClientRect().toJSON() as DOMRect),
      )
      for (let i = 1; i < boxes.length; i++)
        expect(boxes[i]!.left - boxes[i - 1]!.right).toBeCloseTo(Math.max(24, 32 * u), 0)
      expect(width - boxes.at(-1)!.right).toBeCloseTo(48 * u - 10, 0)
      // And back: the band as it was, Work at its end again.
      await leaveEditPlan(page)
      expect(await boxOf(page.getByTestId('band-edit-toggle'))).toEqual(before.gear)
      expect(await nameLook(bandName(page))).toEqual(before.name)
      await expect(page.getByTestId('work-link-exercise')).toBeVisible()
    })

    test('with names under the icons the name is centred on the week, and steps clear of Edit plan’s groups', async ({
      page,
    }) => {
      // John's laptop (K365): "Strength & Mobility" with the icons' names on, where Edit plan's
      // groups are too wide to centre the name beside them.
      await openApp(page, { ask: true, seed: seed('Strength & Mobility', true) })
      const week = await nameLook(bandName(page))
      expect(week.cut).toBe(false)
      expect(Math.abs(week.centre - width / 2), 'centred on the week').toBeLessThanOrEqual(1)
      await page.getByTestId('band-edit-toggle').click()
      await page.locator('[data-slot="bar"].sticky').waitFor()
      await settle(page)
      const edit = await nameLook(barName(page))
      const first = (await groups(page).first().boundingBox())!
      const plus = (await bar(page).getByTestId('bar-add-exercise').boundingBox())!
      test.info().annotations.push({
        type: 'measured',
        description: `${width}×${height} names: week centre ${week.centre}, Edit plan ${edit.centre} (band centre ${width / 2}), groups from ${first.x}`,
      })
      // Centred while the groups leave room, else over towards the start, clear of both ends.
      if (Math.abs(edit.centre - width / 2) > 1) expect(edit.centre).toBeLessThan(width / 2)
      expect(edit.clipRight).toBeLessThanOrEqual(first.x)
      expect(edit.left).toBeGreaterThan(plus.x + plus.width)
      await leaveEditPlan(page)
      expect(await nameLook(bandName(page))).toEqual(week)
    })

    test('the tab order in Edit plan follows the groups, after the gear, + and the name', async ({
      page,
    }) => {
      await openApp(page, { ask: true, seed: seed() })
      await callUpBar(page)
      await bar(page).getByTestId('bar-edit-toggle').focus()
      for (const next of [
        'bar-add-exercise',
        'name-field-exercise',
        'add-tracker-button',
        'bar-delete-exercise',
        'programmes-button',
        'ask-button',
        'settings-button',
      ]) {
        await page.keyboard.press('Tab')
        await expect(page.getByTestId(next), next).toBeFocused()
      }
      await page.keyboard.press('Tab')
      await expect(bar(page).getByRole('button', { name: 'Print…' })).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(page.getByTestId('fullscreen-button')).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(page.getByTestId('profile-button')).toBeFocused()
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
        const plus = (await page.getByTestId('band-add-exercise').boundingBox())!
        const week = await nameLook(bandName(page))
        const linkBox = (await link.boundingBox())!
        const end = (await band(page).locator('[data-slot="band-end"]').boundingBox())!
        // Smaller as it must be, and cut only at the section title's size.
        expect(week.size).toBeGreaterThanOrEqual(floor)
        if (week.cut) expect(week.size, 'cut at the section title’s size').toBe(floor)
        expect(week.left).toBeGreaterThan(plus.x + plus.width)
        expect(week.clipRight).toBeLessThanOrEqual(linkBox.x)
        expect(linkBox.x + linkBox.width).toBeLessThanOrEqual(end.x)
        // The name and the link, one unit, centred in the band while it fits between equal ends;
        // longer, it keeps clear of both, as near the centre as it can be: towards Work, the
        // narrower end on the week (K358, K365).
        const unit = (week.left + linkBox.x + linkBox.width) / 2
        test.info().annotations.push({
          type: 'measured',
          description: `${width}×${height}${named ? ' names' : ''}: unit centre ${unit.toFixed(1)} (band centre ${width / 2})`,
        })
        if (Math.abs(unit - width / 2) > 1) expect(unit).toBeGreaterThan(width / 2)
        await expect(bandName(page)).toHaveAttribute('title', LONG)
        await callUpBar(page)
        // Edit plan's line keeps the groups' room as well as Work's, so its name has no more room
        // than the week's, and gives way at least as far (K365).
        const edit = await nameLook(barName(page))
        expect(edit.size).toBeLessThanOrEqual(week.size)
        expect(edit.size).toBeGreaterThanOrEqual(floor)
        if (edit.cut) expect(edit.size).toBe(floor)
        if (week.cut) expect(edit.cut).toBe(true)
        const barLink = (await bar(page).getByTestId('this-week-button').boundingBox())!
        const first = (await groups(page).first().boundingBox())!
        expect(barLink.x + barLink.width).toBeLessThanOrEqual(first.x)
        const barPlus = (await bar(page).getByTestId('bar-add-exercise').boundingBox())!
        expect(edit.left).toBeGreaterThan(barPlus.x + barPlus.width)
        for (const action of await bar(page).locator('[data-slot="bar-action"]').all()) {
          const box = (await action.boundingBox())!
          expect(box.x + box.width).toBeLessThanOrEqual(width)
        }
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

test.describe('a phone upright, 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the band is one line: gear, +, the name and Work; Edit plan adds the groups on a line under it', async ({
    page,
  }) => {
    await openApp(page, { ask: true, seed: seed() })
    await expect(bandName(page)).toHaveText('Strength')
    const middle = async (el: Locator) => {
      const b = (await el.boundingBox())!
      return Math.round(b.y + b.height / 2)
    }
    const line = await middle(bandName(page))
    for (const id of ['band-edit-toggle', 'band-add-exercise', 'work-link-exercise'])
      expect(Math.abs((await middle(page.getByTestId(id))) - line), id).toBeLessThanOrEqual(1)
    // Centred in the band, as on a laptop.
    const centre = (await nameLook(bandName(page))).centre
    expect(Math.abs(centre - 390 / 2), 'centred').toBeLessThanOrEqual(1)
    const before = {
      gear: await boxOf(page.getByTestId('band-edit-toggle')),
      add: await boxOf(page.getByTestId('band-add-exercise')),
      name: await nameLook(bandName(page)),
    }
    await callUpBar(page)
    expect(await boxOf(bar(page).getByTestId('bar-edit-toggle'))).toEqual(before.gear)
    expect(await boxOf(bar(page).getByTestId('bar-add-exercise'))).toEqual(before.add)
    expect(await nameLook(barName(page))).toEqual(before.name)
    test.info().annotations.push({
      type: 'measured',
      description: `390×844 name centre ${before.name.centre} (band centre 195), Edit plan ${(await nameLook(barName(page))).centre}`,
    })
    // Six icons on one row, under the name's line: no Print or Full screen.
    const actions = bar(page).locator('[data-slot="bar-action"]:visible')
    await expect(actions).toHaveText([
      'Add tracker',
      'Delete tracker',
      'Programmes',
      'Ask',
      'Settings',
      'Profile',
    ])
    const boxes = await actions.evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect),
    )
    expect(new Set(boxes.map((b) => Math.round(b.top))).size, 'one row').toBe(1)
    expect(boxes[0]!.top).toBeGreaterThan(before.name.top + before.name.height)
    const gap = (i: number) => boxes[i + 1]!.left - boxes[i]!.right
    // Gaps between the groups, after Delete tracker and after Ask, wider than inside them.
    for (const inside of [0, 2, 4])
      for (const between of [1, 3]) expect(gap(between)).toBeGreaterThan(gap(inside) + 12)
    for (const b of boxes) {
      expect(b.left).toBeGreaterThanOrEqual(0)
      expect(b.right).toBeLessThanOrEqual(390)
    }
    // The daily target keeps a short line of its own under the bar.
    const target = screenOf(page, 'exercise').getByTestId('exercise-a-day')
    await expect(target).toBeVisible()
    const barBox = (await bar(page).boundingBox())!
    expect((await target.boundingBox())!.y).toBeGreaterThanOrEqual(barBox.y + barBox.height)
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
    // The name and the link, one unit, too wide to centre between equal ends: it takes the room
    // the narrower end leaves spare (Work, here), clear of + and of Work, as near the centre as it
    // can be (K350, K358).
    const start = (await band(page).locator('[data-slot="band-start"]').boundingBox())!
    const end = (await band(page).locator('[data-slot="band-end"]').boundingBox())!
    expect(look.left).toBeGreaterThanOrEqual(start.x + start.width)
    expect(linkBox.x + linkBox.width).toBeLessThanOrEqual(end.x)
    const room = end.x - (start.x + start.width)
    // The room less the two 4px gaps between the columns.
    expect(linkBox.x + linkBox.width - look.left, 'fills the room').toBeGreaterThanOrEqual(
      room - 8 - 2,
    )
    expect(look.size).toBeGreaterThanOrEqual(await sizeOf(page, '--fs-section'))
  })
})

test.describe('a short screen, 844×390', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

  test('keeps today’s title line and bar: the experiment leaves short screens as they are (K284)', async ({
    page,
  }) => {
    await openApp(page, { seed: seed() })
    await expect(bandName(page)).toBeHidden()
    const h2 = screenOf(page, 'exercise').locator('h2')
    await expect(h2).toBeVisible()
    expect((await h2.boundingBox())!.width).toBeGreaterThan(1)
    await expect(bar(page)).not.toHaveAttribute('data-name-title', '')
  })
})

// E keeps the tracker on show both ways with the switch on (K115, K350): the page rests where it
// was, the tracker's top under the band or the bar, on every tracker, the last one included, and
// on a tracker taller than the window scrolled partway. Edit plan's screens are sized from the
// bar's height (--bar-height), so the bar out of sight on the week is the band's height too:
// a taller one left them short as Edit plan opened, and the sprint then carried the page to the
// tracker before (John, 2026-12-20).
const TALL = (s: MockState) => {
  labsOn({ nameTitle: true })(s)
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
  })

// On a phone the gear and + at the band's start stay whole and pressable however long the name:
// the name gives way first, to the section title's size, then cut, off centre if it must. On the
// week and in Edit plan; on its side the title line has them (K284). (A programme tracker has no
// +: its programme writes its plan, so a "Beginner 5×5" run shows the gear alone.)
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
      test(`"${long}" leaves the gear and + whole and pressable, on the week and in Edit plan`, async ({
        page,
      }) => {
        await openApp(page, { seed: seed(long) })
        for (const edit of [false, true]) {
          if (edit) await callUpBar(page)
          const where = edit ? bar(page) : band(page)
          const gear = where.getByTestId(edit ? 'bar-edit-toggle' : 'band-edit-toggle')
          const plus = where.getByTestId(edit ? 'bar-add-exercise' : 'band-add-exercise')
          const name = edit ? barName(page) : bandName(page)
          await expect(name).toHaveText(long)
          const text = await textBox(name)
          const shown = { width, long, edit, text }
          for (const [what, control] of [
            ['gear', gear],
            ['+', plus],
          ] as const) {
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
          // A press on + opens the new item page for the tracker.
          const box = (await plus.boundingBox())!
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
          await expect(page.getByTestId('item-type')).toHaveText('New exercise')
          await page.goBack()
          await expect(page.getByTestId('item-type')).toHaveCount(0)
          await settle(page)
        }
      })
  })

test.describe('a phone on its side, 844×390, a long name', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

  test('the title line’s gear and + stay whole and pressable (K284: no band here)', async ({
    page,
  }) => {
    await openApp(page, { seed: seed(PHONE_NAMES[1]) })
    const screen = screenOf(page, 'exercise')
    for (const id of ['edit-toggle-exercise', 'line-add-exercise']) {
      const control = screen.getByTestId(id)
      await expect(control).toBeVisible()
      expect(await hitAtCentre(control), id).toBe(true)
      const box = (await control.boundingBox())!
      const h2 = await textBox(screen.locator('h2'))
      expect(h2.left >= box.x + box.width - 0.5 || h2.right <= box.x + 0.5, id).toBe(true)
    }
  })
})

// The top line of every page but the week, its sidebar and its keys (K397 to K402, mockup
// 261223-ask-and-page-heads): Menu and the title where the week has them, the way back resting the
// week on the tracker it names, H the first tracker, M the sidebar on every page, Ask's centred
// column and wider answers, the ? list's greyed groups, and Programmes at the tracker's sizes.
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  expectNoAxeViolations,
  openApp,
  pickInSidebar,
  PLAIN_PUSH_UPS,
  servePlainWork,
  settle,
  THEMES,
} from './support'

const box = async (l: Locator) => (await l.boundingBox())!
const menu = (page: Page) => page.getByRole('button', { name: 'Menu' })
const title = (page: Page) => page.locator('[data-slot="page-head"] h1')
const wayBack = (page: Page) => page.locator('[data-page-back]')
const sidebar = (page: Page) => page.locator('[data-slot="sidebar"]')
const band = (page: Page) => page.locator('[data-slot="band-name"]')

/** The week resting on Cardio, the second tracker. */
async function restOnCardio(page: Page): Promise<void> {
  await page
    .locator('[data-planner-screen][data-tracker="cardio"]')
    .evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'start' }))
  await settle(page)
  await expect(band(page)).toHaveText('Cardio')
}

/** What an element's text is drawn at. */
const fontSize = (l: Locator) => l.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))

const LAPTOPS = [
  [1288, 645],
  [1440, 900],
  [2576, 1281],
] as const

for (const [width, height] of LAPTOPS) {
  test.describe(`a window of ${width}×${height}`, () => {
    test.use({ viewport: { width, height } })

    test('Menu and the title stand where the week has them, at its sizes (K397)', async ({
      page,
    }) => {
      await openApp(page)
      const was = await box(menu(page).locator('svg'))
      const name = await box(band(page))
      const size = await fontSize(band(page))
      await page.keyboard.press('p')
      await expect(title(page)).toHaveText('Programmes')
      await settle(page)
      const is = await box(menu(page).locator('svg'))
      for (const side of ['x', 'y', 'width', 'height'] as const)
        expect(Math.abs(is[side] - was[side]), side).toBeLessThan(1)
      expect(await fontSize(title(page))).toBeCloseTo(size, 1)
      const head = await box(title(page))
      expect(Math.abs(head.y + head.height / 2 - (name.y + name.height / 2))).toBeLessThan(2)
      expect(Math.abs(head.x + head.width / 2 - width / 2)).toBeLessThan(1.5)
    })

    test('Ask is one centred column, its answers up to 95 characters a line, the question box as wide (K401)', async ({
      page,
    }) => {
      await openApp(page, { ask: true })
      await page.keyboard.press('c')
      await page.locator('[data-ask-start]').first().click()
      const answer = page.locator('[data-slot="transcript"] p', { hasText: 'Mostly, yes.' })
      await expect(answer).toBeVisible()
      await expect(page.getByTestId('ask-view')).toHaveCount(0)
      await settle(page)
      const column = await box(page.getByTestId('ask-column'))
      const form = await box(page.getByTestId('ask-form'))
      const head = await box(title(page))
      expect(form.width).toBeCloseTo(column.width, 0)
      expect(Math.abs(head.x + head.width / 2 - (column.x + column.width / 2))).toBeLessThan(1.5)
      // As much room at its right as between it and the history.
      const panel = await box(page.locator('[data-slot="side-panel-panel"]'))
      const left = column.x - (panel.x + panel.width)
      expect(Math.abs(left - (width - column.x - column.width))).toBeLessThan(2)
      const measure = await answer.evaluate((el) => {
        const probe = el.appendChild(document.createElement('span'))
        probe.style.cssText = 'display:block;width:1ch'
        const ch = probe.getBoundingClientRect().width
        probe.remove()
        return parseFloat(getComputedStyle(el).maxWidth) / ch
      })
      expect(measure).toBeCloseTo(95, 0)
    })
  })
}

test.describe('on a laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('the way back names the tracker the page was opened from, and rests the week on it (K397)', async ({
    page,
  }) => {
    await openApp(page, { ask: true })
    for (const key of ['p', 'c']) {
      await restOnCardio(page)
      await page.keyboard.press(key)
      await expect(wayBack(page)).toHaveText('Cardio')
      await wayBack(page).click()
      await settle(page)
      await expect(band(page)).toHaveText('Cardio')
      await expect(menu(page)).toBeFocused()
      // The way back went through history, so the week's entry isn't doubled.
      expect(await page.evaluate(() => (navigation.currentEntry?.index ?? 0) as number)).toBe(0)
    }
  })

  test('H goes to the first tracker, from another tracker and from another page (K399)', async ({
    page,
  }) => {
    await openApp(page)
    await restOnCardio(page)
    await page.keyboard.press('h')
    await expect(band(page)).toHaveText('Strength')
    await settle(page)
    await restOnCardio(page)
    await page.keyboard.press('p')
    await expect(title(page)).toHaveText('Programmes')
    await page.keyboard.press('h')
    await settle(page)
    await expect(page).toHaveURL(/\/#\/$/)
    await expect(band(page)).toHaveText('Strength')
    // The same from the sidebar.
    await restOnCardio(page)
    await page.keyboard.press('p')
    await expect(title(page)).toHaveText('Programmes')
    await page.keyboard.press('m')
    await sidebar(page).getByTestId('sidebar-home').click()
    await settle(page)
    await expect(band(page)).toHaveText('Strength')
  })

  test('M opens and closes the sidebar on another page, and its items work there (K398)', async ({
    page,
  }) => {
    await openApp(page, { ask: true })
    await page.keyboard.press('p')
    await expect(title(page)).toHaveText('Programmes')
    await page.keyboard.press('m')
    await expect(sidebar(page)).toBeVisible()
    await expect(sidebar(page).locator('[aria-current="page"]')).toHaveText(/Programmes library/)
    await settle(page)
    await page.keyboard.press('m')
    await expect(sidebar(page)).toHaveCount(0)
    await page.keyboard.press('q')
    await sidebar(page).getByTestId('sidebar-ask').click()
    await expect(title(page)).toHaveText('Ask')
    await expect(sidebar(page)).toHaveCount(0)
  })

  test('a tracker added over another page is on the week as the page goes (K399)', async ({
    page,
  }) => {
    await openApp(page)
    await page.keyboard.press('p')
    await expect(title(page)).toHaveText('Programmes')
    await page.keyboard.press('t')
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Swimming')
    await dialog.getByTestId('new-tracker-add').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await settle(page)
    await expect(band(page)).toHaveText('Swimming')
  })

  test('the way back stays in the app after H and B, on an entry the week never opened (K397, K399)', async ({
    page,
  }) => {
    await openApp(page, { ask: true })
    // Opened by its address, with another site before it in the tab.
    await page.goto('about:blank')
    await page.goto('/#/programmes')
    await expect(title(page)).toHaveText('Programmes')
    await page.keyboard.press('h')
    await expect(band(page)).toHaveText('Strength')
    await settle(page)
    await page.keyboard.press('b')
    await expect(title(page)).toHaveText('Programmes')
    await wayBack(page).click()
    await expect(page).toHaveURL(/\/#\/$/)
    await expect(band(page)).toHaveText('Strength')
  })

  test('the way back goes to the week it names after H and B, not to the page before (K397, K399)', async ({
    page,
  }) => {
    await openApp(page, { ask: true })
    await page.keyboard.press('c')
    await expect(title(page)).toHaveText('Ask')
    await page.keyboard.press('p')
    await expect(title(page)).toHaveText('Programmes')
    await page.keyboard.press('h')
    await expect(band(page)).toHaveText('Strength')
    await settle(page)
    await page.keyboard.press('b')
    await expect(title(page)).toHaveText('Programmes')
    await expect(wayBack(page)).toHaveText('Strength')
    await wayBack(page).click()
    await expect(page).toHaveURL(/\/#\/$/)
    await expect(band(page)).toHaveText('Strength')
  })

  test('picking the page on screen in the sidebar puts focus back on Menu (K398)', async ({
    page,
  }) => {
    await openApp(page)
    await page.keyboard.press('p')
    await expect(title(page)).toHaveText('Programmes')
    await menu(page).focus()
    await page.keyboard.press('Enter')
    await sidebar(page).getByTestId('sidebar-programmes').focus()
    await page.keyboard.press('Enter')
    await expect(sidebar(page)).toHaveCount(0)
    await expect(menu(page)).toBeFocused()
  })

  test('the browser’s Back between two pages closes the sidebar (K398)', async ({ page }) => {
    await openApp(page, { ask: true })
    await page.keyboard.press('p')
    await expect(title(page)).toHaveText('Programmes')
    await page.keyboard.press('c')
    await expect(title(page)).toHaveText('Ask')
    await page.keyboard.press('m')
    await expect(sidebar(page)).toBeVisible()
    await page.evaluate(() => history.back())
    await expect(title(page)).toHaveText('Programmes')
    await expect(sidebar(page)).toHaveCount(0)
  })

  test('a page prints at the paper’s width (K397)', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 })
    await openApp(page, { exercises: [PLAIN_PUSH_UPS] })
    await servePlainWork(page)
    await pickInSidebar(page, 'sidebar-progress')
    await page.getByTestId('work-total').waitFor()
    await page.emulateMedia({ media: 'print' })
    const [column, whole] = await page.locator('[data-page-column]').evaluate((el) => {
      const below = [...el.children].find((c) => !c.matches('[data-slot="page-head"]'))!
      return [below.getBoundingClientRect().width, el.getBoundingClientRect().width]
    })
    expect(whole).toBeGreaterThan(1200)
    expect(column).toBeCloseTo(whole!, 0)
  })

  test('a long tracker name is cut before the title (K397)', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 700 })
    const name = 'Strength, mobility and a little bit of everything else'
    await openApp(page, {
      seed: (s) => {
        s.trackers[0]!.name = name
      },
    })
    await page.keyboard.press('p')
    await expect(wayBack(page)).toHaveAccessibleName(`Back to ${name}`)
    await settle(page)
    const link = await box(wayBack(page))
    expect(link.x + link.width).toBeLessThan((await box(title(page))).x)
    const words = wayBack(page).locator('span')
    expect(await words.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  })

  for (const theme of THEMES) {
    test(`off the week, ? greys what acts on a tracker, and the page and its sidebar pass axe, ${theme}`, async ({
      page,
    }) => {
      await openApp(page, { ask: true, theme })
      await page.keyboard.press('p')
      await expect(title(page)).toHaveText('Programmes')
      await settle(page)
      await expectNoAxeViolations(page)
      await page.keyboard.press('?')
      const list = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
      await expect(list.locator('[data-off]')).toHaveCount(2)
      await expect(list.getByRole('heading', { name: /on a tracker only/ })).toHaveCount(2)
      await settle(page)
      await expectNoAxeViolations(page)
      await page.keyboard.press('?')
      await expect(list).toHaveCount(0)
      await settle(page)
      await page.keyboard.press('m')
      await expect(sidebar(page)).toBeVisible()
      await settle(page)
      await expectNoAxeViolations(page)
    })
  }
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('Ask: Menu, the way back and the history on one line, the title under them, nothing sideways (K397)', async ({
    page,
  }) => {
    await openApp(page, { ask: true })
    await page.evaluate(() => {
      location.hash = '#/ask'
    })
    await expect(title(page)).toHaveText('Ask')
    await settle(page)
    const line = await box(menu(page))
    const middle = line.y + line.height / 2
    for (const l of [wayBack(page), page.getByTestId('ask-panel-toggle')]) {
      const b = await box(l)
      expect(Math.abs(b.y + b.height / 2 - middle)).toBeLessThan(1)
    }
    const head = await box(title(page))
    expect(head.y).toBeGreaterThanOrEqual(line.y + line.height - 1)
    expect(Math.abs(head.x + head.width / 2 - 195)).toBeLessThan(1.5)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })

  test('Programmes keeps a phone’s control sizes (K402)', async ({ page }) => {
    await openApp(page)
    await page.evaluate(() => {
      location.hash = '#/programmes'
    })
    await expect(title(page)).toHaveText('Programmes')
    const [own, around] = await page.locator('[data-page-sizes]').evaluate((el) => {
      const size = (e: Element) => getComputedStyle(e).getPropertyValue('--set-control')
      return [size(el), size(el.parentElement!)]
    })
    expect(own).toBe(around)
  })

  test('Esc with the sidebar open on New tracker closes the sidebar and keeps the name (K398)', async ({
    page,
  }) => {
    await openApp(page)
    await page.evaluate(() => {
      location.hash = '#/new-tracker'
    })
    await expect(title(page)).toHaveText('New tracker')
    const name = page.getByRole('textbox', { name: 'Name' })
    await name.fill('Swimming')
    await menu(page).click()
    await expect(sidebar(page)).toBeVisible()
    await settle(page)
    await page.keyboard.press('Escape')
    await expect(sidebar(page)).toHaveCount(0)
    await expect(title(page)).toHaveText('New tracker')
    await expect(name).toHaveValue('Swimming')
    // The next Esc is the page's: back to the week.
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL(/\/(#\/)?$/)
  })
})

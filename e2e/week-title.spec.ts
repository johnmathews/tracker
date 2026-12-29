// The week title and "View current week" (K130, K131): the link after the tracker's name, in the
// week band and in Edit plan's bar, only while another week is on screen (K350, everyone's since
// K373); and Settings' Week title, which titles the week by its number and saves with the account
// (K132). The band's h1 is the week, for a screen reader; the bar out of sight on the week keeps
// the week's label between its arrows.
import { expect, test, type Page } from '@playwright/test'
import { callUpBar, expectNoSidewaysScroll, leaveSettings, openApp, settle } from './support'

const band = (page: Page) => page.locator('[data-slot="week-band"]')
const bandTitle = (page: Page) => band(page).locator('h1')
const bandName = (page: Page) => page.getByTestId('band-name')
const bandButton = (page: Page) => page.getByTestId('band-this-week-button')
const barButton = (page: Page) => page.getByTestId('this-week-button')

/** On the week: `n` weeks on (back when negative) by → and ← (K133). */
async function moveWeeks(page: Page, n: number): Promise<void> {
  for (let i = 0; i < Math.abs(n); i++)
    await page.keyboard.press(n < 0 ? 'ArrowLeft' : 'ArrowRight')
  await settle(page)
}

test.describe('desktop, 1280 wide', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('View current week follows the name in Edit plan’s bar, on its line (K130, K370)', async ({
    page,
  }) => {
    await openApp(page)
    await callUpBar(page)
    await expect(barButton(page)).toHaveCount(0)
    // Edit plan's bar has no arrows: → moves the week.
    await page.keyboard.press('ArrowRight')
    await expect(barButton(page)).toBeVisible()
    await settle(page)
    // Right after the name, on its line.
    const name = (await page.locator('[data-slot="bar-name-text"]').boundingBox())!
    const button = (await barButton(page).boundingBox())!
    expect(button.x).toBeGreaterThanOrEqual(name.x + name.width)
    expect(button.x - (name.x + name.width)).toBeLessThan(24)
    expect(Math.abs(button.y + button.height / 2 - (name.y + name.height / 2))).toBeLessThan(2)
    await barButton(page).click()
    await expect(bandTitle(page)).toHaveText('19–25 October')
    await expect(barButton(page)).toHaveCount(0)
  })

  test('View current week follows the band’s name in the week view, the two centred together', async ({
    page,
  }) => {
    await openApp(page)
    await expect(bandButton(page)).toHaveCount(0)
    const height = (await band(page).boundingBox())!.height
    await moveWeeks(page, 1)
    await expect(bandTitle(page)).toHaveText('26 Oct – 1 Nov')
    await expect(bandButton(page)).toBeVisible()
    const name = (await bandName(page).boundingBox())!
    const button = (await bandButton(page).boundingBox())!
    expect(button.x).toBeGreaterThan(name.x + name.width)
    const middle = (name.x + button.x + button.width) / 2
    expect(Math.abs(middle - 640)).toBeLessThan(2)
    // The band keeps its height, so nothing under it moves.
    expect((await band(page).boundingBox())!.height).toBeCloseTo(height, 0)
    await bandButton(page).click()
    await expect(bandTitle(page)).toHaveText('19–25 October')
    await expect(bandButton(page)).toHaveCount(0)
  })

  test('← and → go to the previous and the next week, and leave a grid’s cells alone (K133)', async ({
    page,
  }) => {
    await openApp(page)
    await page.keyboard.press('ArrowRight')
    await expect(bandTitle(page)).toHaveText('26 Oct – 1 Nov')
    await expect(bandButton(page)).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowLeft')
    await expect(bandTitle(page)).toHaveText('12–18 October')
    // In a grid the arrows move between the cells.
    await page.getByTestId('exercise-grid').locator('[data-slot="day-mark-button"]').first().focus()
    await page.keyboard.press('ArrowRight')
    await expect(bandTitle(page)).toHaveText('12–18 October')
  })

  test('Week title in Settings titles the bar and the band by the number, and saves it', async ({
    page,
  }) => {
    await openApp(page)
    await page.goto('/#/settings/appearance')
    const control = page.getByTestId('week-title-control')
    await expect(control.getByRole('button')).toHaveText(['Date', 'Week number'])
    const put = page.waitForRequest(
      (r) => r.method() === 'PUT' && r.url().endsWith('/api/settings'),
    )
    await control.getByRole('button', { name: 'Week number' }).click()
    expect((await put).postDataJSON()).toMatchObject({ weekTitle: 'number' })
    await leaveSettings(page)
    await settle(page)
    // The band's h1, for a screen reader, says the number and the dates.
    await expect(bandTitle(page)).toHaveText('Week 43, 19–25 October')
    // The bar's label, the number for the eye, and the dates for a screen reader.
    const label = page.getByTestId('week-label')
    await expect(label).toHaveText('Week 43, 19–25 October')
    await expect(label.locator('.sr-only')).toHaveText(', 19–25 October')
    await moveWeeks(page, -1)
    await expect(bandTitle(page)).toHaveText('Week 42, 12–18 October')
    await expect(bandButton(page)).toBeVisible()
  })
})

test.describe('phone, 390 wide', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('the band’s quiet link follows the name, the band keeping its height, and Edit plan’s bar shows the button (K130, K235)', async ({
    page,
  }) => {
    await openApp(page)
    const height = (await band(page).boundingBox())!.height
    // 21–27 September: the longest week within this year.
    await moveWeeks(page, -4)
    await expect(bandTitle(page)).toHaveText('21–27 September')
    await expect(bandButton(page)).toBeVisible()
    await expectNoSidewaysScroll(page)
    // After the name, on its line, the name at its own size.
    const name = (await bandName(page).boundingBox())!
    const button = (await bandButton(page).boundingBox())!
    expect(button.x).toBeGreaterThanOrEqual(name.x + name.width)
    expect(Math.abs(button.y + button.height / 2 - (name.y + name.height / 2))).toBeLessThan(2)
    expect(await bandName(page).evaluate((h) => getComputedStyle(h).fontSize)).toBe('30px')
    // A quiet link (K235): 15px in ink-secondary, underlined, no frame, with a 44px target.
    const look = await bandButton(page).evaluate((el) => {
      const s = getComputedStyle(el)
      const probe = document.createElement('span')
      probe.style.color = 'var(--ink-secondary)'
      document.body.append(probe)
      const secondary = getComputedStyle(probe).color
      probe.remove()
      return {
        size: s.fontSize,
        ink: s.color === secondary,
        underline: s.textDecorationLine,
        border: s.borderTopColor,
        target: parseFloat(getComputedStyle(el, '::before').height),
      }
    })
    expect(look).toEqual({
      size: '15px',
      ink: true,
      underline: 'underline',
      border: 'rgba(0, 0, 0, 0)',
      target: 44,
    })
    // The band keeps its height, and the first screen starts under it.
    const now = (await band(page).boundingBox())!
    expect(now.height).toBeCloseTo(height, 0)
    expect(button.y + button.height).toBeLessThanOrEqual(now.y + now.height)
    // A week last year, as wide as a week gets: nothing sticks out.
    await moveWeeks(page, -48)
    await expect(bandTitle(page)).toHaveText('20–26 October 2025')
    await expect(bandButton(page)).toBeVisible()
    await expectNoSidewaysScroll(page)
    // In Edit plan the bar shows the button too, and nothing sticks out.
    await callUpBar(page)
    await expect(barButton(page)).toBeVisible()
    await expectNoSidewaysScroll(page)
    // Back on this week, the band is its own height.
    await barButton(page).click()
    await page.keyboard.press('Escape')
    await expect(page.locator('html.edit-screens')).toHaveCount(0)
    await settle(page)
    await expect(bandButton(page)).toHaveCount(0)
    expect((await band(page).boundingBox())!.height).toBeCloseTo(height, 0)
  })
})

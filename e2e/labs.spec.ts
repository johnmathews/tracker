// Settings › Labs (W17): the Activity sections look, Names under the icons (K336) and Today's
// highlight (K352, K363) are chosen there and saved with the account. Tracker name as the title
// (K350) left Labs as everyone's header (K373): an account that holds it shows no switch for it,
// and nothing sends it.
import { expect, test } from '@playwright/test'
import {
  callUpBar,
  keyboardFocus,
  labsOn,
  openApp,
  openSidebar,
  settle,
  type MockState,
} from './support'

test('Labs saves the picked Activity sections look, and it is still there after a reload', async ({
  page,
}) => {
  await openApp(page)
  await page.goto('/#/settings/labs')
  await expect(page.getByRole('tab', { name: 'Labs', selected: true })).toBeVisible()
  const control = page.getByTestId('section-look-control')
  const segment = (name: string) => control.getByRole('button', { name })
  await expect(segment('Tiles')).toHaveAttribute('aria-pressed', 'true')

  const saved = page.waitForResponse(
    (r) =>
      r.url().endsWith('/api/settings') &&
      r.request().method() === 'PUT' &&
      r.request().postDataJSON().sectionLook === 'dividers',
  )
  await segment('Dividers').click()
  await expect(segment('Dividers')).toHaveAttribute('aria-pressed', 'true')
  expect((await saved).ok()).toBe(true)

  await page.reload()
  await settle(page)
  await expect(page).toHaveURL(/#\/settings\/labs$/)
  await expect(segment('Dividers')).toHaveAttribute('aria-pressed', 'true')

  // Put it back, so the account the suite shares reads as it began.
  await segment('Tiles').click()
  await expect(segment('Tiles')).toHaveAttribute('aria-pressed', 'true')
})

// Names under the icons (K336): a switch in Labs, saved with the account, so a second device on
// the same account shows every name in the band and the bar once it reads the account again: Menu
// on the week, the sidebar's Close, Menu and Save in Edit plan (K369, K371, K373).
test('Names under the icons, turned on, shows every name in the band and the bar on a second device (K336)', async ({
  page,
  browser,
}) => {
  const s = (await openApp(page)) as MockState
  // Another device on the same account: its own browser storage, the same server's settings.
  const other = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const second = await other.newPage()
  await openApp(second, {
    seed: (s2) =>
      Object.defineProperty(s2, 'settings', {
        get: () => s.settings,
        set: (v: MockState['settings']) => (s.settings = v),
        configurable: true,
      }),
  })
  const menu = second.getByTestId('band-sidebar-toggle')
  await expect(menu).toHaveText('')

  await page.goto('/#/settings/labs')
  const names = page.getByRole('switch', { name: 'Names under the icons' })
  await expect(names).toHaveAttribute('aria-checked', 'false')
  await expect(names).toHaveAccessibleDescription(
    'Shows each icon’s name under it: Menu, Close and Save. Off, an icon shows its name when you point at it.',
  )
  const saved = page.waitForResponse(
    (r) =>
      r.url().endsWith('/api/settings') &&
      r.request().method() === 'PUT' &&
      r.request().postDataJSON().iconNames === true,
  )
  await names.click()
  await expect(names).toHaveAttribute('aria-checked', 'true')
  expect((await saved).ok()).toBe(true)

  await second.reload()
  await second.waitForSelector('[data-testid="exercise-grid"]')
  await settle(second)
  // The band: Menu alone, with its name.
  await expect(menu).toHaveText('Menu')
  // The bar out of sight on the week holds only the week's arrows, bare.
  const bar = second.locator('[data-slot="bar"]')
  await expect(bar.getByRole('button', { name: 'Previous week' })).toHaveText('')
  await expect(bar.getByRole('button', { name: 'Next week' })).toHaveText('')
  // The sidebar's Close, with its name.
  await openSidebar(second)
  await expect(second.getByTestId('sidebar-close')).toHaveText('Close')
  await second.keyboard.press('Escape')
  await expect(second.locator('[data-slot="sidebar"]')).toHaveCount(0)
  // In Edit plan: Menu and Save with their names.
  await callUpBar(second)
  await expect(bar.getByTestId('bar-sidebar-toggle')).toHaveText('Menu')
  const done = bar.getByTestId('bar-done')
  await expect(done).toHaveText('Save')
  // A name on show needs no Tooltip.
  await keyboardFocus(second, done)
  await second.waitForTimeout(100)
  await expect(second.getByRole('tooltip')).toHaveCount(0)
  await other.close()
})

// Today's highlight (K363) follows Names under the icons. It lists None, then the five colours,
// Orange first, and saves under K352's key, `todayBorder`, on its own. Fill today's name is gone
// (K363), and Tracker name as the title (K373).
test('Labs saves Today’s highlight on its own, and a reload keeps it', async ({ page }) => {
  const s = (await openApp(page)) as MockState
  await page.goto('/#/settings/labs')
  await expect(page.getByRole('tab', { name: 'Labs', selected: true })).toBeVisible()
  const highlight = page.getByRole('radiogroup', { name: 'Today’s highlight' })
  const put = (check: (body: Record<string, unknown>) => boolean) =>
    page.waitForResponse(
      (r) =>
        r.url().endsWith('/api/settings') &&
        r.request().method() === 'PUT' &&
        check(r.request().postDataJSON()),
    )

  // Each row's name; a colour's row ends in its swatch, "Sat" filled, hidden from screen readers.
  await expect(highlight.locator('[data-slot="radio-card-name"]')).toHaveText([
    'None',
    'Orange',
    'Pale red',
    'Ink',
    'Violet',
    'Sand',
  ])
  await expect(highlight.getByRole('radio', { name: 'None' })).toBeChecked()
  await expect(page.getByTestId('today-border-hint')).toHaveText(
    'Fills today’s day name with the colour. None keeps the week as it is.',
  )
  // The old names are gone (K363), and Tracker name as the title (K373).
  await expect(page.getByRole('switch', { name: 'Fill today’s name' })).toHaveCount(0)
  await expect(page.getByRole('radiogroup', { name: 'Today’s border' })).toHaveCount(0)
  await expect(page.getByRole('switch', { name: 'Tracker name as the title' })).toHaveCount(0)
  await expect(page.getByTestId('name-title')).toHaveCount(0)
  // In the page's order, after Names under the icons.
  const order = await page
    .getByTestId('settings-page')
    .locator('[data-testid="icon-names"], [data-testid="today-border-control"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
  expect(order).toEqual(['icon-names', 'today-border-control'])

  // A colour saves under todayBorder, and no todayFill or nameTitle goes with it.
  const saved = put((b) => b.todayBorder === 'orange')
  await highlight.getByRole('radio', { name: 'Orange' }).click()
  const colourBody = (await saved).request().postDataJSON()
  expect('todayFill' in colourBody || 'nameTitle' in colourBody).toBe(false)
  expect(s.settings).toMatchObject({ todayBorder: 'orange' })
  await expect(page.getByRole('switch', { name: 'Fill today’s name' })).toHaveCount(0)

  await page.reload()
  await settle(page)
  await expect(page).toHaveURL(/#\/settings\/labs$/)
  await expect(highlight.getByRole('radio', { name: 'Orange' })).toBeChecked()
})

test('Labs shows the account’s Today’s highlight, and sends nothing for the old header picks', async ({
  page,
}) => {
  // An account from before K363 still holds todayFill, and one from before K373 nameTitle: nothing
  // shows or sends either.
  await openApp(page, { seed: labsOn({ nameTitle: true, todayBorder: 'ink', todayFill: true }) })
  const puts: unknown[] = []
  page.on('request', (r) => {
    if (r.url().endsWith('/api/settings') && r.method() === 'PUT') puts.push(r.postDataJSON())
  })
  await page.goto('/#/settings/labs')
  await expect(page.getByRole('switch', { name: 'Tracker name as the title' })).toHaveCount(0)
  await expect(
    page.getByRole('radiogroup', { name: 'Today’s highlight' }).getByRole('radio', { name: 'Ink' }),
  ).toBeChecked()
  await expect(page.getByRole('switch', { name: 'Fill today’s name' })).toHaveCount(0)
  await settle(page)
  expect(puts).toEqual([])
})

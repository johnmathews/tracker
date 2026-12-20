// Settings › Labs (W17): the Activity sections look, Names under the icons (K336) and the header
// experiment's three settings (K350, K352, K353) are chosen there and saved with the account.
import { expect, test } from '@playwright/test'
import { callUpBar, keyboardFocus, labsOn, openApp, settle, type MockState } from './support'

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
// the same account shows every name in the band and the bar once it reads the account again.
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
  const toggle = second.getByTestId('band-edit-toggle')
  await expect(toggle).toHaveText('')

  await page.goto('/#/settings/labs')
  const names = page.getByRole('switch', { name: 'Names under the icons' })
  await expect(names).toHaveAttribute('aria-checked', 'false')
  await expect(names).toHaveAccessibleDescription(
    'Shows each icon’s name under it, in the bar and beside the week. Off, an icon shows its name when you point at it.',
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
  // The band: the toggle, Add and Work with their names.
  const band = second.locator('[data-slot="week-band"]')
  await expect(toggle).toHaveText('Edit plan')
  await expect(band.locator('[data-slot="band-add"]')).toHaveText('Add exercise')
  await expect(band.locator('[data-slot="band-work"]')).toHaveText('Work')
  // The bar, on the week and in Edit plan: every action named, none hidden; the arrows bare.
  const bar = second.locator('[data-slot="bar"]')
  const hidden = bar.locator('[data-slot="bar-action"] > span.sr-only')
  await expect(bar.locator('[data-slot="bar-action"]')).toHaveText([
    'Programmes',
    'Settings',
    'Print…',
    'Full screen',
    'Profile',
  ])
  await expect(hidden).toHaveCount(0)
  await callUpBar(second)
  await expect(bar.getByRole('button', { name: 'Edit plan', pressed: true })).toHaveText(
    'Edit plan',
  )
  await expect(bar.locator('[data-slot="bar-action"]:visible > span:visible')).toHaveText([
    'Add tracker',
    'Delete tracker',
    'Programmes',
    'Settings',
    'Print…',
    'Full screen',
    'Profile',
  ])
  await expect(hidden).toHaveCount(0)
  await expect(bar.getByRole('button', { name: 'Previous week' })).toHaveText('')
  // A name on show needs no Tooltip.
  await keyboardFocus(second, bar.getByTestId('settings-button'))
  await second.waitForTimeout(100)
  await expect(second.getByRole('tooltip')).toHaveCount(0)
  await other.close()
})

// The header experiment (K350, K363): two settings of their own after Names under the icons.
// Today's highlight lists None, then the five colours, Orange first, and saves under K352's key,
// `todayBorder`. Fill today's name is gone (K363). Each is saved with the account on its own.
test('Labs saves Tracker name as the title and Today’s highlight, each on its own, and a reload keeps them', async ({
  page,
}) => {
  const s = (await openApp(page)) as MockState
  await page.goto('/#/settings/labs')
  await expect(page.getByRole('tab', { name: 'Labs', selected: true })).toBeVisible()
  const title = page.getByRole('switch', { name: 'Tracker name as the title' })
  const highlight = page.getByRole('radiogroup', { name: 'Today’s highlight' })
  const put = (check: (body: Record<string, unknown>) => boolean) =>
    page.waitForResponse(
      (r) =>
        r.url().endsWith('/api/settings') &&
        r.request().method() === 'PUT' &&
        check(r.request().postDataJSON()),
    )

  await expect(title).toHaveAttribute('aria-checked', 'false')
  await expect(title).toHaveAccessibleDescription(
    'Shows the tracker’s name at the top in place of the week. Edit plan then adds only the icons on the right.',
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
  // The old names are gone (K363).
  await expect(page.getByRole('switch', { name: 'Fill today’s name' })).toHaveCount(0)
  await expect(page.getByRole('radiogroup', { name: 'Today’s border' })).toHaveCount(0)
  // In the page's order, after Names under the icons.
  const order = await page
    .getByTestId('settings-page')
    .locator(
      '[data-testid="icon-names"], [data-testid="name-title"], [data-testid="today-border-control"]',
    )
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
  expect(order).toEqual(['icon-names', 'name-title', 'today-border-control'])

  // The title alone: the highlight stays None, and the PUT carries the title only.
  let saved = put((b) => b.nameTitle === true)
  await title.click()
  const titleBody = (await saved).request().postDataJSON()
  expect('todayBorder' in titleBody || 'todayFill' in titleBody).toBe(false)

  // A colour saves under todayBorder, and no todayFill goes with it.
  saved = put((b) => b.todayBorder === 'orange')
  await highlight.getByRole('radio', { name: 'Orange' }).click()
  const colourBody = (await saved).request().postDataJSON()
  expect('todayFill' in colourBody).toBe(false)
  expect(s.settings).toMatchObject({ nameTitle: true, todayBorder: 'orange' })
  await expect(page.getByRole('switch', { name: 'Fill today’s name' })).toHaveCount(0)

  await page.reload()
  await settle(page)
  await expect(page).toHaveURL(/#\/settings\/labs$/)
  await expect(title).toHaveAttribute('aria-checked', 'true')
  await expect(highlight.getByRole('radio', { name: 'Orange' })).toBeChecked()
})

test('Labs shows the account’s header experiment picks, and sends nothing for them', async ({
  page,
}) => {
  // An account from before K363 still holds todayFill: nothing shows or sends it.
  await openApp(page, { seed: labsOn({ nameTitle: true, todayBorder: 'ink', todayFill: true }) })
  const puts: unknown[] = []
  page.on('request', (r) => {
    if (r.url().endsWith('/api/settings') && r.method() === 'PUT') puts.push(r.postDataJSON())
  })
  await page.goto('/#/settings/labs')
  await expect(page.getByRole('switch', { name: 'Tracker name as the title' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await expect(
    page.getByRole('radiogroup', { name: 'Today’s highlight' }).getByRole('radio', { name: 'Ink' }),
  ).toBeChecked()
  await expect(page.getByRole('switch', { name: 'Fill today’s name' })).toHaveCount(0)
  await settle(page)
  expect(puts).toEqual([])
})

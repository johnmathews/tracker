// Settings › Labs (W17): the Activity sections look and Names under the icons (K336) are chosen
// there and saved with the account.
import { expect, test } from '@playwright/test'
import { callUpBar, keyboardFocus, openApp, settle, type MockState } from './support'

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
    'Settings',
    'Programmes',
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
    'Settings',
    'Programmes',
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

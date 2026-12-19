// Settings and Profile as dialogs on a laptop (K339, mockup 261218-settings-profile-modals):
// Settings is a wide dialog over the page it opened from, its tabs down the left and one height on
// every tab; Profile a narrow one, as tall as its content. Esc, × and the browser's Back close
// them, focus goes back to what opened them, and a reload of their address shows the week under
// them. Settings opens before the account has loaded. Folded they stay pages.
import { expect, test, type Page } from '@playwright/test'
import { callUpBar, keyboardFocus, openApp, settle } from './support'

/** The week is on screen again, at its own address. */
async function expectWeek(page: Page): Promise<void> {
  await settle(page)
  await expect(page).toHaveURL(/\/(#\/)?$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('exercise-grid').first()).toBeVisible()
}

/** The dialog's box, to the pixel's fraction. */
async function boxOf(page: Page, name: string) {
  return (await page.getByRole('dialog', { name }).boundingBox())!
}

test.describe('a laptop, 1440×900', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('S opens Settings as a dialog over the week; Esc closes it, focus back where it was', async ({
    page,
  }) => {
    await openApp(page)
    const box = page.locator('button[aria-label^="Push-ups,"]').first()
    await keyboardFocus(page, box)
    await page.keyboard.press('s')
    const dialog = page.getByRole('dialog', { name: 'Settings' })
    await expect(dialog).toBeVisible()
    await expect(page).toHaveURL(/#\/settings$/)
    // The week stays under the dimmed scrim.
    await expect(page.getByTestId('exercise-grid').first()).toBeVisible()
    await expect(page.locator('[data-slot="page-dialog-scrim"]')).toBeVisible()
    // The open tab has focus, upright down the left.
    const tabs = dialog.getByRole('tablist', { name: 'Settings' })
    await expect(tabs).toHaveAttribute('aria-orientation', 'vertical')
    await expect(dialog.getByRole('tab', { name: 'Appearance' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expectWeek(page)
    await expect(box).toBeFocused()
  })

  test('S with nothing focused: Esc puts focus on the bar’s Settings', async ({ page }) => {
    await openApp(page)
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.keyboard.press('s')
    await page.getByRole('dialog', { name: 'Settings' }).waitFor()
    await page.keyboard.press('Escape')
    await expectWeek(page)
    await expect(page.getByTestId('settings-button')).toBeFocused()
  })

  test('the browser’s Back closes it, and focus goes back to the bar’s Settings', async ({
    page,
  }) => {
    await openApp(page)
    await callUpBar(page)
    await page.getByTestId('settings-button').click()
    await page.getByRole('dialog', { name: 'Settings' }).waitFor()
    await page.getByRole('tab', { name: 'Labs' }).click()
    await expect(page).toHaveURL(/#\/settings\/labs$/)
    await page.goBack()
    await expectWeek(page)
    // Edit plan stays, under the dialog and after it.
    await expect(page.locator('html.edit-screens')).toHaveCount(1)
    await expect(page.getByTestId('settings-button')).toBeFocused()
  })

  test('a reload of #/settings/labs shows the week under the dialog, on Labs', async ({ page }) => {
    await openApp(page)
    await page.goto('/#/settings/labs')
    await page.getByRole('dialog', { name: 'Settings' }).waitFor()
    await page.reload()
    const dialog = page.getByRole('dialog', { name: 'Settings' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('tab', { name: 'Labs' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('exercise-grid').first()).toBeVisible()
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expectWeek(page)
  })

  test('its edges stay put on every tab, at 1120u wide and the window’s height less 48u at each end', async ({
    page,
  }) => {
    await openApp(page)
    await page.goto('/#/settings')
    await page.getByRole('dialog', { name: 'Settings' }).waitFor()
    await settle(page)
    const first = await boxOf(page, 'Settings')
    // u is 1.125 at 1440 × 900: 1260 wide, and 54px above and below.
    expect(Math.abs(first.width - 1260)).toBeLessThanOrEqual(1)
    expect(Math.abs(first.y - 54)).toBeLessThanOrEqual(1)
    expect(Math.abs(first.height - (900 - 108))).toBeLessThanOrEqual(1)
    for (const name of ['Daily goal', 'Your data', 'Connections', 'Labs', 'Appearance']) {
      await page.getByRole('tab', { name }).click()
      await page.getByTestId('settings-page').getByRole('heading', { level: 2, name }).waitFor()
      await settle(page)
      const box = await boxOf(page, 'Settings')
      for (const edge of ['x', 'y', 'width', 'height'] as const)
        expect(Math.abs(box[edge] - first[edge]), `${name} ${edge}`).toBeLessThanOrEqual(0.5)
    }
    // The list stays put while the open tab's part scrolls on its own.
    const part = page.locator('[data-slot="page-dialog-part"]')
    const list = page.getByRole('tablist', { name: 'Settings' })
    const before = (await list.boundingBox())!
    await part.evaluate((el) => (el.scrollTop = 300))
    expect(await part.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
    expect((await list.boundingBox())!.y).toBe(before.y)
    // A tab opens at its part's top.
    await page.getByRole('tab', { name: 'Daily goal' }).click()
    expect(await part.evaluate((el) => el.scrollTop)).toBe(0)
  })

  test('a Tooltip on the bar’s Settings leaves Escape to the dialog it opens', async ({ page }) => {
    await openApp(page)
    await callUpBar(page)
    const settings = page.getByTestId('settings-button')
    await keyboardFocus(page, settings, true)
    await expect(page.getByRole('tooltip')).toHaveText('Settings')
    await page.keyboard.press('Enter')
    await page.getByRole('dialog', { name: 'Settings' }).waitFor()
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expectWeek(page)
    await expect(page.locator('html.edit-screens')).toHaveCount(1)
    await expect(settings).toBeFocused()
  })

  test('Profile is a narrow dialog as tall as its content, focus in Your goals', async ({
    page,
  }) => {
    await openApp(page)
    await callUpBar(page)
    await page.getByRole('button', { name: 'Profile' }).click()
    await page.getByRole('menuitem', { name: 'Profile' }).click()
    const dialog = page.getByRole('dialog', { name: 'Profile' })
    await expect(dialog).toBeVisible()
    await settle(page)
    const box = (await dialog.boundingBox())!
    // 720u at u = 1.125, and shorter than the most it can be.
    expect(Math.abs(box.width - 810)).toBeLessThanOrEqual(1)
    expect(box.height).toBeLessThan(900 - 108)
    await expect(dialog.getByRole('link', { name: 'Back to the week' })).toHaveCount(0)
    await expect(page.getByTestId('goals')).toBeFocused()
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expectWeek(page)
    await expect(page.getByTestId('profile-button')).toBeFocused()
  })

  test('Sign out’s question opens over Profile, and Esc closes the question first', async ({
    page,
  }) => {
    await openApp(page)
    // Writes don't reach the server, so a mark waits on this device and Sign out asks first.
    await page.route('**/api/**', (route) =>
      route.request().method() === 'GET' ? route.fallback() : route.abort(),
    )
    await page.locator('button[aria-label^="Push-ups,"]').first().click()
    await callUpBar(page)
    await page.getByRole('button', { name: 'Profile' }).click()
    await page.getByRole('menuitem', { name: 'Profile' }).click()
    const profile = page.getByRole('dialog', { name: 'Profile' })
    await profile.getByRole('button', { name: 'Sign out' }).click()
    const question = page.getByRole('alertdialog', { name: 'Sign out now?' })
    await expect(question).toBeVisible()
    // Profile stays under it, hidden from the accessibility tree while the question is up.
    await expect(page.locator('[data-slot="page-dialog"]')).toBeVisible()
    // Two scrims: the question's over Profile's, and the question over both.
    const scrims = await page.evaluate(() =>
      ['page-dialog-scrim', 'confirm-dialog-scrim', 'confirm-dialog'].map((slot) => {
        const el = document.querySelector(`[data-slot="${slot}"]`)
        return el ? Number(getComputedStyle(el).zIndex) || 0 : null
      }),
    )
    expect(scrims.every((z) => z !== null)).toBe(true)
    const order = await page.evaluate(() => {
      const [a, b, c] = ['page-dialog-scrim', 'confirm-dialog-scrim', 'confirm-dialog'].map(
        (slot) => document.querySelector(`[data-slot="${slot}"]`)!,
      )
      return [
        a!.compareDocumentPosition(b!) & Node.DOCUMENT_POSITION_FOLLOWING,
        b!.compareDocumentPosition(c!) & Node.DOCUMENT_POSITION_FOLLOWING,
      ]
    })
    expect(order.every((o) => o !== 0)).toBe(true)
    await page.keyboard.press('Escape')
    await expect(question).toHaveCount(0)
    await expect(profile).toBeVisible()
    await expect(profile.getByRole('button', { name: 'Sign out' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expectWeek(page)
  })

  test('Ask’s “Add your goals” opens Profile over Ask, and × goes back to Ask', async ({
    page,
  }) => {
    await openApp(page, { ask: true })
    await callUpBar(page)
    await page.getByRole('button', { name: 'Ask', exact: true }).click()
    const link = page.getByRole('link', { name: 'Add your goals' })
    await link.click()
    const profile = page.getByRole('dialog', { name: 'Profile' })
    await expect(profile).toBeVisible()
    await expect(page).toHaveURL(/#\/profile$/)
    // Ask stays under the dialog, hidden from the accessibility tree while it is up.
    await expect(page.locator('h1', { hasText: 'Ask' })).toBeVisible()
    await profile.getByRole('button', { name: 'Close' }).click()
    await expect(profile).toHaveCount(0)
    await expect(page).toHaveURL(/#\/ask$/)
    await expect(link).toBeFocused()
  })

  test('Settings opens offline with nothing cached, before the account has loaded (F17)', async ({
    page,
  }) => {
    await page.route('**/api/**', (route) => route.abort())
    await page.addInitScript(() =>
      localStorage.setItem('tracker-session-v1', JSON.stringify({ user: 'alice' })),
    )
    await page.goto('/#/settings/daily-goal')
    const dialog = page.getByRole('dialog', { name: 'Settings' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('tab', { name: 'Daily goal' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(page.getByTestId('exercise-grid')).toHaveCount(0)
    // The S key opens it too, from the week that hasn't loaded.
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await page.keyboard.press('s')
    await expect(dialog).toBeVisible()
  })
})

test.describe('a phone, 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('Settings and Profile stay pages, with the arrow back and the heading (K339)', async ({
    page,
  }) => {
    await openApp(page)
    for (const [address, name, view] of [
      ['/#/settings', 'Settings', 'settings-page'],
      ['/#/profile', 'Profile', 'profile-page'],
    ] as const) {
      await page.goto(address)
      await expect(page.getByTestId(view)).toBeVisible()
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.getByRole('link', { name: 'Back to the week' }).click()
      await expectWeek(page)
    }
    await page.goto('/#/settings')
    await expect(page.getByRole('tablist')).toHaveAttribute('aria-orientation', 'horizontal')
  })
})

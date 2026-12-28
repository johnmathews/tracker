// Settings › Connections and the consent screen (ConnectionsSection and ConnectPage cards, W6): a
// token created, shown once and removed in a real browser, and the screen Claude opens walked
// through to its callback. The API is mocked here, on top of support.ts's.
import { expect, test, type Page, type Route } from '@playwright/test'
import {
  expectNoAxeViolations,
  expectNoSidewaysScroll,
  leaveSettings,
  openApp,
  pickInSidebar,
  settle,
  type Theme,
  THEMES,
  TODAY,
} from './support'

const NOON = Math.floor(new Date('2026-10-21T12:00:00').getTime() / 1000)
const PLAIN = 'trk_Hn3vY8sE4dKqLw0ZpRt6Uj1Xb5MfNaGc2VyOiTe7Ws'

type Token = { name: string; prefix: string; scope: string; createdAt: number; lastUsedAt: null }

/**
 * Alice's Settings page on its Connections tab (K119), with one app connected an hour ago and the
 * tokens the test makes.
 */
async function openConnections(page: Page, theme: Theme = 'light'): Promise<Token[]> {
  const tokens: Token[] = []
  await openApp(page, { theme })
  await page.route('**/api/**', async (route: Route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace(/^\/api/, '')
    if (path === '/tokens' && req.method() === 'GET') return route.fulfill({ json: { tokens } })
    if (path === '/tokens' && req.method() === 'POST') {
      const body = req.postDataJSON() as { name: string; scope: string }
      const info = { ...body, prefix: 'Hn3vY8sE', createdAt: NOON, lastUsedAt: null }
      tokens.unshift(info)
      return route.fulfill({ status: 201, json: { token: PLAIN, info } })
    }
    if (path.startsWith('/tokens/') && req.method() === 'DELETE') {
      tokens.splice(0, tokens.length, ...tokens.filter((t) => !path.endsWith(t.prefix)))
      return route.fulfill({ status: 204 })
    }
    if (path === '/connections') {
      return route.fulfill({
        json: {
          connections: [
            {
              id: 'g1',
              clientName: 'Claude',
              clientHost: 'claude.ai',
              scope: 'write',
              createdAt: NOON - 3600,
              lastUsedAt: NOON - 600,
              expiresAt: NOON + 90 * 24 * 3600,
              isNew: true,
            },
          ],
        },
      })
    }
    return route.fallback()
  })
  // Settings is in the sidebar (K369): a dialog over the week on a laptop, a page on a phone (K339).
  await pickInSidebar(page, 'sidebar-settings')
  await page.getByTestId('settings-page').waitFor()
  await page.getByRole('tab', { name: 'Connections' }).click()
  await expect(page).toHaveURL(/#\/settings\/connections$/)
  await page.getByTestId('apps-list').waitFor()
  await settle(page)
  return tokens
}

/** The consent screen for request `req1` from claude.ai, signed out. A good password goes back to
 * a callback on this site, so the browser never leaves for the real claude.ai. */
async function openConsent(page: Page, theme: Theme = 'light'): Promise<string[]> {
  const sent: string[] = []
  await page.route('**/api/**', async (route: Route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace(/^\/api/, '')
    if (path === '/auth/options') return route.fulfill({ json: { mail: false } })
    if (path === '/oauth/requests/req1') {
      return route.fulfill({
        json: {
          clientName: 'Claude',
          clientHost: 'claude.ai',
          redirectHost: 'claude.ai',
          scope: null,
          expiresAt: NOON + 600,
        },
      })
    }
    if (path === '/oauth/requests/req1/approve') {
      sent.push(req.postData() ?? '')
      const body = req.postDataJSON() as { password: string }
      if (body.password !== 'correct horse battery') {
        return route.fulfill({ status: 401, json: { error: 'invalid' } })
      }
      // Absolute, as the API answers: the app leaves only for https or http to this computer.
      const redirectTo = new URL('/callback?code=abc&state=st', route.request().url()).href
      return route.fulfill({ json: { redirectTo } })
    }
    return route.fulfill({ status: 401, json: {} })
  })
  await page.addInitScript((theme) => {
    localStorage.setItem('tracker-settings-v1', JSON.stringify({ theme }))
  }, theme)
  await page.goto('/#/connect/req1')
  await page.getByRole('heading', { level: 1, name: 'Connect Claude' }).waitFor()
  await settle(page)
  return sent
}

test.describe('Settings › Connections', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('creates a token, shows it once with Copy, and removes it', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await openConnections(page)
    const section = page.getByTestId('connections-section')
    await expect(section.getByTestId('connection-banner')).toContainText(
      'Claude was connected just now, with read and change.',
    )
    await expect(section.getByTestId('mcp-address')).toHaveText(/\/api\/mcp$/)
    // The address and the token are in the monospace face, and nothing else is.
    const mono = await section
      .getByTestId('mcp-address')
      .evaluate((el) => getComputedStyle(el).fontFamily)
    expect(mono).toContain('monospace')

    await section.getByRole('button', { name: 'Create token' }).click()
    await section.getByLabel('Name').fill('Desktop')
    await section.getByRole('button', { name: 'Read and change' }).click()
    await section.getByTestId('token-form').getByRole('button', { name: 'Create token' }).click()
    const shown = section.getByTestId('token-shown')
    await expect(shown.getByTestId('token-plain')).toHaveText(PLAIN)
    await expect(shown).toBeFocused()
    await shown.getByRole('button', { name: 'Copy' }).click()
    await expect(shown.getByRole('button', { name: 'Copied' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(PLAIN)
    await expect(section.getByTestId('tokens-list')).toContainText(
      'trk_Hn3vY8sE… · Read and change · created today · never used',
    )
    await shown.getByRole('button', { name: 'Done' }).click()
    await expect(section.getByTestId('token-shown')).toHaveCount(0)
    await expect(page.getByText(PLAIN)).toHaveCount(0)

    await section.getByRole('button', { name: 'Remove Desktop' }).click()
    const dialog = page.getByRole('alertdialog', { name: 'Remove Desktop?' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Remove' }).click()
    await expect(dialog).toBeHidden()
    await expect(section).toContainText('No tokens yet.')
    // Focus lands on the list's heading, not the page.
    await expect(section.getByRole('heading', { level: 3, name: 'Tokens' })).toBeFocused()
  })

  for (const theme of THEMES) {
    test(`passes axe with the banner and a token shown once, ${theme}`, async ({ page }) => {
      await openConnections(page, theme)
      const section = page.getByTestId('connections-section')
      await section.getByRole('button', { name: 'Create token' }).click()
      await section.getByLabel('Name').fill('Desktop')
      await section.getByTestId('token-form').getByRole('button', { name: 'Create token' }).click()
      await section.getByTestId('token-shown').waitFor()
      await settle(page)
      await expectNoAxeViolations(page)
    })
  }

  // Apps and Tokens stand over the names in their lists, and under the tab's own heading (K422).
  for (const [name, width, height] of [
    ['a laptop', 1280, 900],
    ['a phone', 375, 812],
  ] as const) {
    test(`sizes the list headings between the tab’s and the names on ${name}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await openConnections(page)
      const size = (el: Element) => parseFloat(getComputedStyle(el).fontSize)
      const section = page.getByTestId('connections-section')
      const tab = await page.getByRole('heading', { level: 2, name: 'Connections' }).evaluate(size)
      const row = await section.locator('[data-slot="connection-name"]').first().evaluate(size)
      for (const list of ['Apps', 'Tokens']) {
        const heading = await section.getByRole('heading', { level: 3, name: list }).evaluate(size)
        expect(heading).toBeGreaterThan(row)
        expect(heading).toBeLessThan(tab)
      }
    })
  }

  test('folds to a phone without sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await openConnections(page)
    await expectNoSidewaysScroll(page)
  })

  test('its address opens the tab, and a reload keeps it (K119)', async ({ page }) => {
    await openApp(page)
    await page.evaluate(() => (location.hash = '#/settings/connections'))
    await page.getByRole('dialog', { name: 'Settings' }).waitFor()
    const tab = page.getByRole('tab', { name: 'Connections' })
    await expect(tab).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('settings-page').getByRole('heading', { level: 2 })).toHaveText([
      'Connections',
    ])
    await page.getByTestId('connections-section').waitFor()
    // The arrow keys move along the tabs, up and down the upright list (K339), each writing its
    // address in place. A tab opens as focus reaches it. Vue skips a focus handler on an event
    // stamped no later than the handler was attached, which the frozen clock makes every event
    // inside the dialog (its layer listens for focus on the way down): a second on, it isn't.
    await page.clock.setFixedTime(TODAY.getTime() + 1000)
    await tab.focus()
    await page.keyboard.press('ArrowUp')
    await expect(page.getByRole('tab', { name: 'Your data' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(page).toHaveURL(/#\/settings\/data$/)
    await page.reload()
    await expect(page.getByRole('tab', { name: 'Your data' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    // × from a tab closes Settings on the week.
    await leaveSettings(page)
    await page.getByTestId('exercise-grid').waitFor()
  })
})

test.describe('the consent screen', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('a wrong password shows on both fields, then Connect goes back to the app', async ({
    page,
  }) => {
    const sent = await openConsent(page)
    await expect(page.getByTestId('exercise-grid')).toHaveCount(0)
    await expect(page.getByRole('radio', { name: 'Read only' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await page.getByLabel('Email').fill('sam@example.com')
    await page.getByLabel('Password').fill('wrong one')
    await page.getByRole('button', { name: 'Connect' }).click()
    await expect(page.getByRole('alert')).toHaveText(
      'Wrong email or password. Check them and try again.',
    )
    await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByLabel('Password')).toBeFocused()

    await page.getByRole('radio', { name: 'Read and change' }).click()
    await page.getByLabel('Password').fill('correct horse battery')
    await page.getByRole('button', { name: 'Connect' }).click()
    await page.waitForURL(/\/callback\?code=abc&state=st$/)
    expect(JSON.parse(sent.at(-1)!)).toEqual({
      email: 'sam@example.com',
      password: 'correct horse battery',
      write: true,
    })
  })

  for (const theme of THEMES) {
    test(`passes axe, signed out and with a wrong password, ${theme}`, async ({ page }) => {
      await openConsent(page, theme)
      await expectNoAxeViolations(page)
      await page.getByLabel('Email').fill('sam@example.com')
      await page.getByLabel('Password').fill('wrong one')
      await page.getByRole('button', { name: 'Connect' }).click()
      await page.getByRole('alert').waitFor()
      await settle(page)
      await expectNoAxeViolations(page)
    })
  }

  test('fits a phone without sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await openConsent(page)
    await expectNoSidewaysScroll(page)
  })
})

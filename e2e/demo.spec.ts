// The visitor demo at phone width (375px), with the API mocked (support.ts, openDemo): Try the demo
// from sign-in, the demo notice over the week, keeping the account, and the sign-in card once a
// demo has ended (mockups/261205-visitor-demo, 1A, 2B, 3A, 4A).
import { expect, test } from '@playwright/test'
import {
  DEMO_GUEST,
  THEMES,
  expectNoAxeViolations,
  expectNoSidewaysScroll,
  openDemo,
  settle,
} from './support'

test.use({ viewport: { width: 375, height: 800 } })

const CAPTION = 'Sample weeks in an account of your own. No email needed. It’s deleted after a day.'

test('Try the demo lands in the week as a demo account, which can then be kept', async ({
  page,
}) => {
  const { calls } = await openDemo(page)
  await expect(page.locator('#login-demo-caption')).toHaveText(CAPTION)
  await page.getByRole('button', { name: 'Try the demo' }).click()

  // The week, with its marks, and the demo notice under the header.
  await expect(page.getByRole('heading', { level: 1, name: '19–25 October' })).toBeVisible()
  await page.waitForSelector('[data-testid="exercise-grid"]')
  const notice = page.getByTestId('demo-notice')
  // TODAY is noon, and the mocked demo lasts 24 hours.
  await expect(notice).toHaveText('Demo account, deleted tomorrow at 12:00. Keep this account')
  await expect(notice).toBeInViewport()
  // The made-up name never shows.
  await expect(page.getByText(DEMO_GUEST)).toHaveCount(0)
  await settle(page)
  await expectNoSidewaysScroll(page)

  await page.getByRole('button', { name: 'Keep this account' }).click()
  const dialog = page.getByRole('dialog', { name: 'Keep this account' })
  await expect(dialog).toBeVisible()
  await expect(page.getByLabel('Email')).toBeFocused()
  await page.getByLabel('Email').fill('sam@example.com')
  await page.getByLabel('Password', { exact: true }).fill('a long new password')
  await page.getByLabel('Repeat password').fill('a long new password')
  await settle(page)
  await expectNoAxeViolations(page)
  await expectNoSidewaysScroll(page)
  await dialog.getByRole('button', { name: 'Keep account' }).click()

  await expect(dialog).toBeHidden()
  await expect(notice).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: '19–25 October' })).toBeVisible()
  expect(calls.filter((c) => c === 'POST /auth/keep')).toHaveLength(1)
})

test('the sign-in card says a demo has ended once its account is gone', async ({ page }) => {
  await openDemo(page, { ended: true })
  await expect(page.getByTestId('login-intro')).toHaveText(
    'Your demo has ended, and its account was deleted. Try it again, or create an account to keep your weeks.',
  )
  await expect(page.getByRole('button', { name: 'Try the demo' })).toBeVisible()
  // The device forgot the demo's data.
  const keys = await page.evaluate(() => Object.keys(localStorage))
  expect(keys.filter((k) => k.includes(DEMO_GUEST))).toEqual([])
})

for (const theme of THEMES) {
  test(`sign-in with Try the demo, and the week with the notice, pass axe (${theme})`, async ({
    page,
  }) => {
    await openDemo(page, { theme })
    await expectNoAxeViolations(page)
    await expectNoSidewaysScroll(page)
    await page.getByRole('button', { name: 'Try the demo' }).click()
    await page.waitForSelector('[data-testid="demo-notice"]')
    await settle(page)
    await expectNoAxeViolations(page)
  })
}

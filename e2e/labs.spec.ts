// Settings › Labs (W17): the Activity sections look is chosen there and saved with the account.
import { expect, test } from '@playwright/test'
import { openApp, settle } from './support'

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

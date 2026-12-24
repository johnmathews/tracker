// The focus ring is for moving by the keyboard (Tab, the arrows): a shortcut never brings one up,
// nor the Tooltip that comes with it (K409).
import { expect, test, type Page } from '@playwright/test'
import { openApp, settle } from './support'

const menu = (page: Page) => page.getByTestId('band-sidebar-toggle')

/** What is drawn with a ring, but for a field, whose ring says where the letters go. */
const ringed = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(':focus-visible')]
      .filter((el) => !el.matches('input, textarea, [contenteditable]'))
      .filter((el) => getComputedStyle(el).outlineStyle !== 'none')
      .map((el) => el.dataset.testid ?? el.dataset.slot ?? el.tagName),
  )

async function press(page: Page, keys: string): Promise<void> {
  for (const key of keys.split(' ')) {
    await page.keyboard.press(key)
    await settle(page)
  }
}

async function expectNoRing(page: Page, after: string): Promise<void> {
  // Once focus has gone where the key puts it: a dialog hands it back in a later task.
  await page.waitForTimeout(100)
  expect(await ringed(page), `ring after ${after}`).toEqual([])
  await expect(page.locator('[data-slot="tooltip-content"]'), `tooltip after ${after}`).toHaveCount(
    0,
  )
}

test.describe('no ring after a shortcut (K409)', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  for (const keys of [
    's',
    's Escape',
    's Escape q q',
    's q m m',
    's ArrowDown Escape',
    's Tab Tab Escape q q',
    'l q',
    't Escape',
    'a Escape',
    'p b',
    'p Escape',
    'c b',
    'p h',
    'd',
    'd q',
    'q s q',
    'e e',
    'Tab Tab Tab q q',
  ])
    test(keys, async ({ page }) => {
      await openApp(page, { ask: true })
      await settle(page)
      await press(page, keys)
      await expectNoRing(page, keys)
    })

  test('focus is still where it was: Menu holds it, and Tab goes on from there with the ring', async ({
    page,
  }) => {
    await openApp(page)
    await press(page, 's Escape')
    await expect(menu(page)).toBeFocused()
    await expectNoRing(page, 's Escape')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    await expect(menu(page)).toBeFocused()
    expect(await ringed(page)).toEqual(['band-sidebar-toggle'])
  })

  test('a dialog opened by the mouse and closed by Escape leaves no ring', async ({ page }) => {
    await openApp(page)
    await menu(page).click()
    await page.getByTestId('sidebar-settings').click()
    await expect(page.getByTestId('settings-page')).toBeVisible()
    await press(page, 'Escape')
    await expect(page.getByTestId('settings-page')).toHaveCount(0)
    await expectNoRing(page, 'Escape')
  })

  test('by Tab, Enter and Escape alone the ring stays, back on Menu too', async ({ page }) => {
    await openApp(page)
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press('Tab')
      if (await menu(page).evaluate((el) => el === document.activeElement)) break
    }
    await expect(menu(page)).toBeFocused()
    expect(await ringed(page)).toEqual(['band-sidebar-toggle'])
    await press(page, 'Enter')
    await expect(page.locator('[data-slot="sidebar"]')).toBeVisible()
    await press(page, 'Tab Escape')
    await expect(menu(page)).toBeFocused()
    expect(await ringed(page)).toEqual(['band-sidebar-toggle'])
  })
})

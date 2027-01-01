// Programmes (docs/specs/2026-11-17-programmes.md): start one from the Library, pause an activity
// from its item page, then see the pause in the overview and the week; a locked day at phone
// width; Re-open and Restart on a run ended early (K168); the shared library (K171): a second
// account copies from it, and the admin publishes to it; the work charts (K180) on the overview's
// Work tab and an activity's page; axe on the Programmes page, the overview, its Work tab, the
// shared section, Publish and the Re-open sheet in both themes.
//
// /api is mocked with replies saved from the real API (e2e/fixtures/programmes/generate.py): the
// story runs on Thu 12 Nov 2026, so Monday and Tuesday of its week are locked (spec §8).
import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page, type Request } from '@playwright/test'
import {
  THEMES,
  expectNoAxeViolations,
  expectNoSidewaysScroll,
  fakeKeyboard,
  keyboard,
  keyboardFocus,
  openSidebar,
  pickInSidebar,
  rowPitch,
  rowsOnScreen,
  settle,
  sidebarSettled,
  type Theme,
  toTracker,
} from './support'

/** A reply saved by generate.py, as the API sent it. */
function reply(name: string): Record<string, unknown> {
  const url = new URL(`./fixtures/programmes/${name}.json`, import.meta.url)
  return JSON.parse(readFileSync(url, 'utf8')) as Record<string, unknown>
}

const STARTED = reply('started') as { tracker: { id: string; name: string } }
const TRACKER = STARTED.tracker.id
const PROGRAMME = (reply('library') as { programmes: { id: string }[] }).programmes[0]!.id
const SHARED = (reply('shared') as { programmes: { id: string; name: string }[] }).programmes[0]!
const COPY = reply('bob-copied') as { id: string; name: string }
const TODAY = new Date('2026-11-12T12:00:00')

/**
 * Where the story is: before the start, started, with the back squat paused, or ended early by
 * End programme.
 */
type Phase = 'before' | 'started' | 'paused' | 'ended'

/**
 * Who is signed in: alice, who has no admin flag; alice once she has it, who publishes to the
 * shared library; or bob, a second account with an empty library and no flag.
 */
type Account = 'alice' | 'admin' | 'bob'

/** Each account's `GET /api/auth/me`, the run-wide replies, and its library before a write. */
const ACCOUNTS = {
  alice: { me: 'me', library: 'library', state: null },
  admin: { me: 'me-admin', library: 'library-admin', state: null },
  bob: { me: 'bob-me', library: 'bob-library', state: 'bob-state' },
} as const

/** The methods the API refuses without a JSON Content-Type (app.py's `rest_refusal`). */
const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * Opens the app signed in as `account` on Thu 12 Nov 2026, at `hash`, with /api answering from
 * the saved replies for `phase`. Starting, confirming the pause, re-opening, publishing and
 * copying move the story on, as the server would. A write without a JSON Content-Type gets 415,
 * as the server answers it. Returns the programme, run, shared library and tick requests the app
 * sent, in order.
 */
async function openStory(
  page: Page,
  {
    phase = 'started',
    theme = 'light',
    hash = '',
    account = 'alice',
    programmeFirst = false,
  }: {
    phase?: Phase
    theme?: Theme
    hash?: string
    account?: Account
    /** The programme tracker moved to the top of the week, before Strength (K123). */
    programmeFirst?: boolean
  },
): Promise<Request[]> {
  const sent: Request[] = []
  const who = ACCOUNTS[account]
  const me = reply(who.me) as { username: string }
  let now = phase
  let reopened = false
  let published = false
  let copied = false
  await page.clock.setFixedTime(TODAY)
  await page.route('**/api/**', async (route) => {
    const req = route.request()
    const method = req.method()
    const path = new URL(req.url()).pathname.replace(/^\/api/, '')
    const json = (body: unknown, status = 200) => route.fulfill({ json: body, status })
    if (/^\/(programmes|runs|ticks|shared-programmes)\b/.test(path)) sent.push(req)
    if (WRITES.has(method) && req.headers()['content-type']?.split(';')[0] !== 'application/json')
      return json({ error: 'content-type' }, 415)
    if (method === 'GET' && path === '/auth/me') return json(me)
    if (method === 'GET' && path === '/auth/options') return json({ mail: false, ask: false })
    if (method === 'GET' && path === '/state') {
      const state = reply(who.state ?? `state-${now}`) as {
        trackers: { id: string; position: number }[]
      }
      if (programmeFirst) {
        for (const t of state.trackers) t.position = t.id === TRACKER ? 0 : t.position + 1
      }
      return json(state)
    }
    if (method === 'GET' && path === '/programmes') {
      if (copied) return json(reply('bob-library-copied'))
      return json(reply(published ? 'library-published' : who.library))
    }
    if (method === 'GET' && path === '/shared-programmes') {
      // The story's shared library is empty until the admin publishes; bob comes after that.
      const shared = account === 'bob' || published
      return json(reply(shared ? 'shared' : 'shared-before'))
    }
    if (method === 'GET' && path === `/shared-programmes/${SHARED.id}/preview`)
      return json(reply('bob-shared-preview'))
    if (method === 'POST' && path === `/shared-programmes/${SHARED.id}/copy`) {
      copied = true
      return json(COPY, 201)
    }
    if (method === 'POST' && path === `/programmes/${PROGRAMME}/publish`) {
      if (account !== 'admin') return json({ error: 'not-admin' }, 403)
      const body = req.postDataJSON() as { preview?: boolean }
      if (body.preview !== false) return json(reply('publish-preview'))
      published = true
      return json(reply('published'))
    }
    if (method === 'GET' && path === `/programmes/${PROGRAMME}`) return json(reply('programme'))
    if (method === 'POST' && path === `/programmes/${PROGRAMME}/preview`)
      return json(reply('start-preview'))
    if (method === 'POST' && path === `/programmes/${PROGRAMME}/start`) {
      now = 'started'
      return json(STARTED, 201)
    }
    if (method === 'GET' && path === `/runs/${TRACKER}`) {
      if (reopened) return json((reply('reopened') as { run: unknown }).run)
      return json(reply(`run-${now === 'before' ? 'started' : now}`))
    }
    if (method === 'POST' && path === `/runs/${TRACKER}/reopen`) {
      const body = req.postDataJSON() as { preview?: boolean }
      if (body.preview !== false) return json(reply('reopen-preview'))
      reopened = true
      return json(reply('reopened'))
    }
    if (method === 'POST' && path === `/runs/${TRACKER}/restart`) {
      const body = req.postDataJSON() as { preview?: boolean }
      return json(reply(body.preview !== false ? 'restart-preview' : 'restarted'))
    }
    if (method === 'POST' && path === `/runs/${TRACKER}/changes`) {
      const body = req.postDataJSON() as { change: { type: string }; preview?: boolean }
      if (body.change.type === 'set-value') {
        const preview = reply('value-preview') as {
          grid: { weeks: { cells: Record<string, { values: { weight: number } }> }[] }
          change: object
        }
        // The reply was saved for week 3 on. From today, weeks 1 and 2 have the weight too.
        if ((body as { from?: string }).from === '2026-11-12')
          for (const w of preview.grid.weeks.slice(0, 2)) w.cells.bench!.values.weight = 45
        if (body.preview !== false) return json(preview)
        // Applied: the run with the preview's plan, and the change in its log.
        const run = reply('run-started')
        const { grid, change } = preview
        const entry = { ...change, madeAt: 0, source: 'app', undoneBy: null, undoable: true }
        return json({ change, run: { ...run, rev: 'set', grid, log: [entry] } })
      }
      if (body.change.type === 'undo') {
        if (body.preview !== false) return json({ ...reply('value-preview'), rev: 'set' })
        return json({ run: reply('run-started') })
      }
      if (body.preview !== false) return json(reply('pause-preview'))
      now = 'paused'
      return json(reply('pause-applied'))
    }
    if (method === 'GET' && path === '/tokens') return json({ tokens: [] })
    if (method === 'GET' && path === '/connections') return json({ connections: [] })
    if (method === 'PUT') return json({ rev: 1 })
    return json({})
  })
  await page.addInitScript(
    ({ theme, user }) => {
      localStorage.setItem('tracker-session-v1', JSON.stringify({ user }))
      localStorage.setItem('tracker-settings-v1', JSON.stringify({ theme }))
    },
    { theme, user: me.username },
  )
  await page.goto(`/${hash}`)
  await page.waitForSelector(
    hash
      ? '[data-testid$="-page"], [data-testid="programme-overview"]'
      : '[data-testid="exercise-grid"]',
  )
  await settle(page)
  // The week opens on Today (K432); these stories are about the trackers.
  if (!hash) await toTracker(page)
  return sent
}

/** The programme tracker's week: its grid, which the planner shows after the first three. */
const week = (page: Page) => page.getByTestId(`${TRACKER}-grid`)

test('starts a programme from the Library, and its overview opens', async ({ page }) => {
  const sent = await openStory(page, { phase: 'before', hash: '#/programmes' })
  await page.getByTestId('programmes-tab-library').click()
  const programme = page.locator(`[data-testid="library-programme"][data-programme="${PROGRAMME}"]`)
  await expect(programme).toContainText('Beginner 5×5')
  await programme.getByTestId('library-start').click()
  const start = page.getByTestId('programme-start')
  await expect(start.getByTestId('start-name')).toHaveValue('Beginner 5×5')
  await expect(start.getByTestId('start-date')).toHaveValue('2026-11-12')
  // The plan the start would write, from the server (P4).
  await expect(start.getByTestId('start-preview').getByTestId('programme-grid')).toBeVisible()
  await start.getByTestId('start-confirm').click()
  await expect(page).toHaveURL(new RegExp(`#/programme/${TRACKER}$`))
  await expect(page.getByTestId('programme-meta')).toContainText('Week 1 of 8')
  const starts = sent.filter((r) => r.url().endsWith(`/programmes/${PROGRAMME}/start`))
  expect(starts.map((r) => r.postDataJSON())).toEqual([
    { name: 'Beginner 5×5', start: '2026-11-12', params: { squat: 40, rate: 5 } },
  ])
  // Opened from the Programmes page, the overview goes back there (K161), and the page's Back
  // goes on to the week, where the sidebar's Programme for the new tracker is named "Week 1 of 8"
  // (W2, K372).
  await expect(page.getByTestId('back-to-week')).toHaveCount(0)
  await page.getByTestId('back-to-programmes').click()
  await expect(page).toHaveURL(/#\/programmes$/)
  await expect(page.getByTestId('programmes-page')).toBeVisible()
  await page.getByTestId('back-to-week').click()
  await expectProgrammeWork(page)
})

test('back from the overview the sidebar’s Programme opened, focus is on Menu, the week on the programme (K291, W5, K373)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openStory(page, { programmeFirst: true })
  const menu = page.getByTestId('band-sidebar-toggle')
  // By the keyboard: Menu, then the sidebar's Programme, "Week 1 of 8. Open the programme".
  await keyboardFocus(page, menu, true)
  await page.keyboard.press('Enter')
  await sidebarSettled(page)
  const programme = page.getByTestId('sidebar-progress')
  await expect(programme).toHaveAccessibleName('Week 1 of 8. Open the programme')
  await programme.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`#/programme/${TRACKER}$`))
  await page.getByTestId('back-to-week').focus()
  await page.keyboard.press('Enter')
  await settle(page)
  await expect(page.getByTestId('programme-overview')).toHaveCount(0)
  await expect(menu).toBeFocused()
  await expect(page.getByTestId('band-name')).toHaveText(STARTED.tracker.name)
})

for (const by of ['the sidebar', 'A'] as const)
  test(`Add activity on a programme, by ${by}, opens its overview with the form; Back goes to the week (K511)`, async ({
    page,
  }) => {
    await page.setViewportSize(
      by === 'A' ? { width: 1280, height: 800 } : { width: 390, height: 844 },
    )
    await openStory(page, { programmeFirst: true })
    if (by === 'A') {
      await expect(page.getByTestId('band-name')).toHaveText(STARTED.tracker.name)
      await page.keyboard.press('a')
    } else await pickInSidebar(page, 'sidebar-add')
    await expect(page).toHaveURL(new RegExp(`#/programme/${TRACKER}$`))
    const sheet = page.getByTestId('change-sheet')
    await expect(sheet.getByTestId('change-kind')).toContainText('Add activity')
    // The form is the dialog in front: it has the keyboard, and closing it leaves the overview.
    await expect.poll(() => sheet.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    await sheet.getByTestId('change-cancel').click()
    await expect(sheet).toHaveCount(0)
    await expect(page.getByTestId('programme-overview')).toBeVisible()
    // What asked for the form went with the week, so the page's own Add activity takes focus.
    await expect(page.getByTestId('programme-add-activity')).toBeFocused()
    await page.getByTestId('back-to-week').click()
    await settle(page)
    await expect(page.getByTestId('programme-overview')).toHaveCount(0)
    await expect(page.getByTestId('band-name')).toHaveText(STARTED.tracker.name)
  })

test('back from an overview opened by its address puts focus on Menu (K373)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openStory(page, { hash: `#/programme/${TRACKER}` })
  await page.getByTestId('back-to-week').focus()
  await page.keyboard.press('Enter')
  await settle(page)
  await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
})

test('Esc on an overview the sidebar’s Programme opened goes back to the week, focus on Menu (K323, K373)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openStory(page, { programmeFirst: true })
  await pickInSidebar(page, 'sidebar-progress')
  await expect(page).toHaveURL(new RegExp(`#/programme/${TRACKER}$`))
  await page.getByTestId('programme-overview').waitFor()
  await page.keyboard.press('Escape')
  await settle(page)
  await expect(page.getByTestId('programme-overview')).toHaveCount(0)
  await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
  await expect(page.getByTestId('band-name')).toHaveText(STARTED.tracker.name)
})

test('an open menu takes the Esc first; the next Esc goes back to the week (K323)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openStory(page, { account: 'admin', hash: '#/programmes' })
  await page.getByTestId('programmes-tab-library').click()
  await page
    .locator(`[data-testid="library-programme"][data-programme="${PROGRAMME}"]`)
    .getByTestId('library-more')
    .click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await settle(page)
  await expect(page).toHaveURL(/#\/programmes$/)
  await page.keyboard.press('Escape')
  await settle(page)
  await expect(page).toHaveURL(/\/(#\/)?$/)
  await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
})

test('Esc steps back one page at a time: an overview to Programmes, then to the week (K323)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openStory(page, {})
  await pickInSidebar(page, 'sidebar-programmes')
  await expect(page.getByTestId('programmes-page')).toBeVisible()
  await page.getByTestId('programme-run').getByRole('link').first().click()
  await expect(page).toHaveURL(new RegExp(`#/programme/${TRACKER}$`))
  await page.getByTestId('programme-overview').waitFor()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/#\/programmes$/)
  await expect(page.getByTestId('programmes-page')).toBeVisible()
  await settle(page)
  await page.keyboard.press('Escape')
  await settle(page)
  await expect(page).toHaveURL(/\/(#\/)?$/)
  await expect(page.getByTestId('band-sidebar-toggle')).toBeFocused()
})

test('pauses an activity from its page, then the overview and the week show the pause', async ({
  page,
}) => {
  const sent = await openStory(page, { hash: `#/item/${TRACKER}/squat` })
  const changes = () => sent.filter((r) => r.url().endsWith(`/runs/${TRACKER}/changes`))
  await page.getByTestId('activity-pause').click()
  const sheet = page.getByTestId('change-sheet')
  await expect(sheet).toHaveAttribute('data-step', '1')
  await sheet.getByTestId('change-weeks').fill('2')
  await sheet.getByTestId('change-reason').fill('Knee')
  await sheet.getByTestId('change-preview-button').click()
  // The preview first: nothing is applied before Confirm change (P2).
  await expect(sheet).toHaveAttribute('data-step', '2')
  await expect(sheet.getByTestId('change-preview-week').first()).toBeVisible()
  expect(changes().map((r) => r.postDataJSON())).toEqual([
    {
      change: { type: 'pause-activity', activity: 'squat', weeks: 2 },
      from: '2026-11-12',
      reason: 'Knee',
      preview: true,
    },
  ])
  await sheet.getByTestId('change-confirm').click()
  await expect(sheet).toBeHidden()
  const rev = (reply('pause-preview') as { rev: string }).rev
  expect(changes()[1]!.postDataJSON()).toMatchObject({ preview: false, rev })

  // The overview: the squat's cells in weeks 1 and 2 are paused, and the Changes tab has the pause.
  await page.goto(`/#/programme/${TRACKER}`)
  const cell = (w: number) => page.locator(`td[data-activity="squat"][data-week="${w}"]`)
  await expect(cell(1)).toHaveAttribute('data-cell', 'paused')
  await expect(cell(2)).toHaveAttribute('data-cell', 'paused')
  await page.getByTestId('programme-tab-changes').click()
  await expect(page.getByTestId('programme-change').first()).toContainText('Knee')

  // The week: the paused row's sentence in place of its boxes, and "Week 1 of 8".
  await page.getByTestId('back-to-week').click()
  await expectProgrammeWork(page)
  await expect(week(page).getByTestId('paused-row')).toHaveText('Paused until Thu 26 Nov. Knee.')
})

test('keeps focus on the preview bar after Show it in the programme', async ({ page }) => {
  await openStory(page, { hash: `#/programme/${TRACKER}` })
  await page.locator('td[data-activity="bench"][data-week="3"] button').click()
  await page.getByRole('menuitem', { name: 'Change from here' }).click()
  const sheet = page.getByTestId('change-sheet')
  await sheet.getByTestId('change-value').fill('45')
  await sheet.getByTestId('change-preview-button').click()
  await expect(sheet).toHaveAttribute('data-step', '2')
  await sheet.getByTestId('change-show-in-plan').click()
  await expect(sheet).toBeHidden()
  const bar = page.getByTestId('change-preview-bar')
  await expect(bar).toContainText('Previewing a change.')
  await expect(page.locator('td[data-activity="bench"][data-week="3"]')).toHaveAttribute(
    'data-cell',
    'changed',
  )
  // Once the sheet has gone and its focus scope has handed focus back, the bar still has it.
  await expect(sheet).toHaveCount(0)
  await settle(page)
  expect(await bar.evaluate((el) => el === document.activeElement)).toBe(true)
})

/** The Programmes page's Library tab, as `account` sees it. */
async function openLibrary(page: Page, account: Account, theme: Theme = 'light') {
  const sent = await openStory(page, { phase: 'started', account, theme, hash: '#/programmes' })
  await page.getByTestId('programmes-tab-library').click()
  return sent
}

/** A row of the account's own library. */
const libraryRow = (page: Page, id: string) =>
  page.locator(`[data-testid="library-programme"][data-programme="${id}"]`)

test('a second account copies from the shared library, and sees no publishing', async ({
  page,
}) => {
  const sent = await openLibrary(page, 'bob')
  const library = page.getByTestId('programmes-library')
  await expect(library).toContainText('The library is empty.')
  // The shared programmes have a tab of their own, Reference (K177).
  await expect(library.getByTestId('shared-library')).toHaveCount(0)
  await page.getByTestId('programmes-tab-reference').click()
  const section = page.getByTestId('shared-library')
  await expect(section.getByRole('list', { name: 'Reference' })).toBeVisible()
  const shared = section.locator(`[data-testid="shared-programme"][data-shared="${SHARED.id}"]`)
  await expect(shared).toContainText(SHARED.name)
  await expect(shared).toContainText('Strength · 8 weeks · 5 activities')

  // Copy to library asks first (K172); Cancel copies nothing.
  const copyButton = shared.getByTestId('shared-copy')
  await copyButton.click()
  const question = page.getByRole('alertdialog', { name: `Copy ${SHARED.name} to your library?` })
  await expect(question).toContainText('You can change it before you start it.')
  await question.getByRole('button', { name: 'Cancel' }).click()
  await expect(question).toBeHidden()
  await copyButton.click()
  await question.getByRole('button', { name: 'Copy', exact: true }).click()
  // The copy lands in Library, so that tab opens (K177).
  await expect(page.getByTestId('programmes-tab-library')).toHaveAttribute('aria-selected', 'true')
  const copy = libraryRow(page, COPY.id)
  await expect(copy).toContainText(COPY.name)
  // It lands (K174): the page scrolls to the copy, focus is on its name, and its tile lets go.
  await expect(copy).toBeInViewport()
  await expect(copy.getByRole('heading', { name: COPY.name })).toBeFocused()
  await expect(copy).toHaveAttribute('data-landing', '')
  await expect(copy).not.toHaveAttribute('data-landing', /.*/, { timeout: 4000 })
  const copies = sent.filter((r) => r.url().endsWith(`/shared-programmes/${SHARED.id}/copy`))
  expect(copies).toHaveLength(1)
  await page.getByTestId('programmes-tab-reference').click()
  await expect(copyButton).toHaveText('Added to library')
  await page.getByTestId('programmes-tab-library').click()
  // Publishing is the admin's: no More menu, no Shared chip, no Publish anywhere.
  await expect(copy.getByTestId('library-start')).toBeVisible()
  await expect(page.getByTestId('library-more')).toHaveCount(0)
  await expect(page.getByTestId('library-shared')).toHaveCount(0)
  await expect(page.getByRole('menuitem', { name: /Publish/ })).toHaveCount(0)
  expect(sent.filter((r) => r.url().includes('/publish'))).toEqual([])
})

test('the page sits in a centred column on a wide screen (K176)', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await openLibrary(page, 'bob')
  // The top line runs the window's width (K397); the tabs show the column under it.
  const box = (await page.getByRole('tablist').boundingBox())!
  const left = box.x
  const right = 1920 - (box.x + box.width)
  expect(Math.abs(left - right)).toBeLessThan(2)
  // u is min(1920 / 1280, 1080 / 800) = 1.35, so the column is 960 × 1.35 = 1296 wide.
  expect(Math.abs(box.width - 1296)).toBeLessThan(2)
})

test('Preview opens a shared programme in a Dialog, and copies from there (K173)', async ({
  page,
}) => {
  const sent = await openLibrary(page, 'bob')
  await page.getByTestId('programmes-tab-reference').click()
  const shared = page.locator(`[data-testid="shared-programme"][data-shared="${SHARED.id}"]`)
  await shared.getByTestId('shared-preview-open').click()
  const dialog = page.getByRole('dialog', { name: SHARED.name })
  await expect(dialog).toBeVisible()
  // On a wide screen it takes the width less 48px each side (K175).
  const box = (await dialog.boundingBox())!
  expect(box.width).toBeGreaterThan(page.viewportSize()!.width - 96 - 2)
  await expect(dialog).toContainText('Strength · 8 weeks · 5 activities')
  await expect(dialog.getByTestId('shared-preview-line')).toContainText(
    'Eight weeks, at the default values.',
  )
  // The plan by programme week, with no dates: a copy takes its own start day.
  const grid = dialog.getByTestId('programme-grid')
  await expect(grid.locator('th[data-week="1"]')).toContainText('Week 1')
  await expect(grid.locator('th[data-week="1"]')).not.toContainText('Nov')
  await expect(dialog.getByTestId('shared-activity')).toHaveCount(5)
  // Nothing is written until Copy to library, which copies without the row's question.
  expect(sent.filter((r) => r.method() !== 'GET')).toEqual([])
  await dialog.getByTestId('shared-preview-copy').click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page.getByTestId('programmes-tab-library')).toHaveAttribute('aria-selected', 'true')
  await expect(libraryRow(page, COPY.id)).toBeInViewport()
  await expect(libraryRow(page, COPY.id).getByRole('heading', { name: COPY.name })).toBeFocused()
  // Opened again, it says the library already has one.
  await page.getByTestId('programmes-tab-reference').click()
  await expect(shared.getByTestId('shared-copy')).toHaveText('Added to library')
  await shared.getByTestId('shared-preview-open').click()
  await expect(dialog.getByTestId('shared-preview-warning')).toContainText(
    `Your library already has a programme called ${SHARED.name}.`,
  )
})

test('the admin publishes a programme from its More menu, after the preview', async ({ page }) => {
  const sent = await openLibrary(page, 'admin')
  const row = libraryRow(page, PROGRAMME)
  await expect(row.getByTestId('library-shared')).toHaveCount(0)
  await row.getByTestId('library-more').click()
  await expect(page.getByRole('menuitem', { name: 'Unpublish' })).toHaveCount(0)
  await page.getByRole('menuitem', { name: 'Publish' }).click()

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Publish Beginner 5×5' })).toBeVisible()
  const preview = dialog.getByTestId('publish-preview')
  await expect(preview.getByRole('heading', { name: 'What everyone will see' })).toBeVisible()
  await expect(preview).toContainText('Strength · 8 weeks · 5 activities')
  await expect(preview.getByTestId('shared-activity')).toHaveCount(5)
  await expect(dialog.getByTestId('publish-who')).toHaveText(
    'Everyone with an account can see and copy it. Your name is not shown.',
  )
  await expect(dialog.getByTestId('publish-replaces')).toHaveCount(0)
  const publishes = () => sent.filter((r) => r.url().endsWith(`/programmes/${PROGRAMME}/publish`))
  // The preview first: nothing is shared before Publish programme (P2).
  expect(publishes().map((r) => r.postDataJSON())).toEqual([{ preview: true }])

  await dialog.getByRole('button', { name: 'Publish programme' }).click()
  await expect(dialog).toBeHidden()
  const rev = (reply('publish-preview') as { rev: string }).rev
  expect(publishes()[1]!.postDataJSON()).toEqual({ preview: false, rev })
  await expect(row.getByTestId('library-shared')).toHaveText('Published')
  await expect(page.getByText('Beginner 5×5 is in Reference.')).toBeVisible()
  // The shared library is read again, so Reference shows the new snapshot.
  await page.getByTestId('programmes-tab-reference').click()
  await expect(page.getByTestId('shared-programme')).toContainText(SHARED.name)
  await page.getByTestId('programmes-tab-library').click()
  // A shared row's menu offers Publish again and Unpublish instead.
  await row.getByTestId('library-more').click()
  await expect(page.getByRole('menuitem', { name: 'Publish again' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Unpublish' })).toBeVisible()
})

test('a run ended early offers Re-open and Restart, and Re-open previews first', async ({
  page,
}) => {
  const sent = await openStory(page, { phase: 'ended', hash: `#/programme/${TRACKER}` })
  const controls = page.getByTestId('programme-controls')
  await expect(controls.getByTestId('programme-reopen')).toHaveText('Re-open programme')
  await expect(controls.getByTestId('programme-restart')).toHaveText('Restart from week 1')
  await expect(controls.getByTestId('programme-end')).toHaveCount(0)

  await controls.getByTestId('programme-reopen').click()
  const sheet = page.getByTestId('run-sheet')
  await expect(sheet).toHaveAttribute('data-action', 'reopen')
  await expect(sheet).toHaveAttribute('data-step', '1')
  await expect(sheet.getByTestId('run-step')).toHaveText('Step 1 of 2')
  await expect(sheet.getByTestId('run-from')).toHaveValue('2026-11-12')
  await sheet.getByTestId('run-reason').fill('Back at it')
  await sheet.getByTestId('run-preview-button').click()
  await expect(sheet).toHaveAttribute('data-step', '2')
  await expect(sheet.getByTestId('run-summary')).toBeFocused()
  await expect(sheet.getByTestId('run-preview-row').first()).toBeVisible()
  const reopens = () => sent.filter((r) => r.url().endsWith(`/runs/${TRACKER}/reopen`))
  expect(reopens().map((r) => r.postDataJSON())).toEqual([
    { from: '2026-11-12', reason: 'Back at it', preview: true },
  ])

  await sheet.getByTestId('run-confirm').click()
  await expect(sheet).toBeHidden()
  const rev = (reply('reopen-preview') as { rev: string }).rev
  expect(reopens()[1]!.postDataJSON()).toEqual({
    from: '2026-11-12',
    reason: 'Back at it',
    preview: false,
    rev,
  })
  // Running again: End programme is back, and Re-open has gone.
  await expect(controls.getByTestId('programme-end')).toBeVisible()
  await expect(controls.getByTestId('programme-reopen')).toHaveCount(0)
})

test('Restart from week 1 previews the new tracker before it starts', async ({ page }) => {
  const sent = await openStory(page, { phase: 'ended', hash: `#/programme/${TRACKER}` })
  await page.getByTestId('programme-restart').click()
  const sheet = page.getByTestId('run-sheet')
  await expect(sheet).toHaveAttribute('data-action', 'restart')
  await expect(sheet.getByTestId('run-name')).toHaveValue('Beginner 5×5')
  await expect(sheet.getByTestId('run-start')).toHaveValue('2026-11-12')
  await sheet.getByTestId('run-preview-button').click()
  await expect(sheet).toHaveAttribute('data-step', '2')
  await expect(sheet.getByTestId('run-summary')).toContainText('A new Beginner 5×5, from week 1')
  const restarts = sent.filter((r) => r.url().endsWith(`/runs/${TRACKER}/restart`))
  expect(restarts.map((r) => r.postDataJSON())).toEqual([
    { name: 'Beginner 5×5', start: '2026-11-12', preview: true },
  ])
})

test('the Work tab shows the whole programme, then a chart per activity (K180)', async ({
  page,
}) => {
  await openStory(page, { hash: `#/programme/${TRACKER}` })
  await expect(page.getByRole('tab')).toHaveText(['Plan', 'Work', 'Changes'])
  await page.getByTestId('programme-tab-work').click()
  const work = page.getByTestId('programme-work')
  await expect(work.getByRole('heading', { level: 2 })).toHaveText([
    'The whole programme',
    'By activity',
  ])
  await expect(work.getByTestId('work-total-line')).toHaveText(
    /^Week 1: [\d,]+ kg of [\d,]+ kg planned\. [\d,]+ kg done so far\.$/,
  )
  await expect(work.getByTestId('work-left-out')).toHaveText(
    'Plank has no weight, so it is not in the total.',
  )
  const total = work.getByTestId('work-total')
  const chart = total.getByTestId('work-chart')
  await expect(chart).toHaveAttribute('height', '300')
  await expect(chart.locator('rect[data-planned]')).toHaveCount(8)
  await expect(chart.locator('text[data-current]')).toHaveText('Wk 1')
  await expect(chart.locator('rect[data-band]')).toHaveCount(1)
  await expect(work.getByTestId('work-activity').locator('h3')).toHaveText([
    'Back squat',
    'Bench press',
    'Barbell row',
    'Deadlift',
    'Plank, seconds held',
  ])
  await expect(work.getByTestId('work-activity-line').last()).toHaveText(
    /^Week 1: [\d,]+ s of [\d,]+ s planned\.$/,
  )
  // Two to a row on a wide screen.
  const tops = await work
    .getByTestId('work-activity')
    .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))
  expect(tops[1]).toBe(tops[0])
  expect(tops[2]).toBeGreaterThan(tops[0]!)
  // Pointing at a week shows its numbers.
  await chart.locator('rect[data-hit]').first().hover()
  await expect(total.getByTestId('work-chart-tip')).toBeVisible()
  await expect(total.getByTestId('work-chart-tip')).toContainText('Week 1 ·')
})

test('an activity’s page has its work beside its plan’s chart, at the end (K180, K507)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openStory(page, { hash: `#/item/${TRACKER}/plank` })
  const section = page.getByTestId('activity-work')
  await expect(section.getByRole('heading', { name: 'Work' })).toBeVisible()
  await expect(section.getByTestId('activity-work-line')).toHaveText(
    /^Week 1: [\d,]+ s of [\d,]+ s planned\.$/,
  )
  await expect(section.getByTestId('work-chart')).toHaveAttribute('height', '200')
  await expect(section.locator('text[data-unit]')).toHaveText('s')
  const at = async (id: string) => (await page.getByTestId(id).boundingBox())!
  const [plan, notes, charts] = [
    await at('item-plan'),
    await at('item-notes'),
    await at('item-charts'),
  ]
  expect(Math.abs(plan.y - notes.y)).toBeLessThan(1)
  expect(charts.y).toBeGreaterThan(plan.y + plan.height - 1)
  expect(Math.abs(charts.width - (notes.x + notes.width - plan.x))).toBeLessThan(2)
  const [step, work] = [await at('activity-plan'), await at('activity-work')]
  expect(Math.abs(step.y - work.y)).toBeLessThan(1)
  expect(work.x).toBeGreaterThan(step.x + step.width)
})

test('a weight typed on an activity’s page saves as the box is left, says its weeks, and Undo takes it back (K506)', async ({
  page,
}) => {
  const sent = await openStory(page, { hash: `#/item/${TRACKER}/bench` })
  const changes = () => sent.filter((r) => r.url().endsWith(`/runs/${TRACKER}/changes`))
  const { change } = reply('value-preview') as { change: { change: { value: number } } }
  const weight = page.getByRole('textbox', { name: 'Weight in kg' })
  const was = await weight.inputValue()
  await weight.fill(String(change.change.value))
  await page.keyboard.press('Tab')
  const line = page.getByTestId('plan-saved')
  await expect(line).toContainText(
    `Weight ${was} kg → ${change.change.value} kg from today. Weeks 1 to 8: 45, 45, 45, 42.5, 50`,
  )
  expect(changes().at(-1)!.postDataJSON()).toMatchObject({
    change: { type: 'set-value', activity: 'bench', field: 'weight', value: change.change.value },
    preview: false,
  })
  await line.getByRole('button', { name: 'Undo' }).click()
  await expect(line).toHaveCount(0)
  await expect(weight).toHaveValue(was)
  await expect(page.locator('#item-from-day-change')).toBeFocused()
})

for (const theme of THEMES) {
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ] as const) {
    test(`an activity’s page with a number just saved passes axe, and its foot is one line, ${width}px, ${theme}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await openStory(page, { theme, hash: `#/item/${TRACKER}/bench` })
      const { change } = reply('value-preview') as { change: { change: { value: number } } }
      await page.getByRole('textbox', { name: 'Weight in kg' }).fill(String(change.change.value))
      await page.keyboard.press('Tab')
      await expect(page.getByTestId('plan-saved')).toBeVisible()
      await settle(page)
      await expectNoAxeViolations(page)
      await expectNoSidewaysScroll(page)
      const tops = await page
        .getByTestId('item-foot')
        .getByRole('button')
        .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)))
      expect(tops).toHaveLength(4)
      expect(new Set(tops).size).toBe(1)
    })
  }
}

/** An opaque `rgb(r, g, b)` colour's relative luminance (WCAG 2.2). */
function luminance(colour: string): number {
  const [r, g, b] = colour
    .match(/[\d.]+/g)!
    .slice(0, 3)
    .map((c) => Number(c) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

/** The WCAG contrast ratio between two opaque colours. */
function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light! + 0.05) / (dark! + 0.05)
}

/** A token's `#rrggbb` as the browser computes it, `rgb(r, g, b)`. */
const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`

// A rest day over a paused row (K224): the row is one cell across the week, so it carries the band
// in its rest days' columns as a gradient with hard stops (`--rest-stops`). axe-core files text
// over a gradient as incomplete (`bgGradient`), so no axe run measures the row's inks on the band.
// This measures them itself: the cell's `ink-secondary` and the lead's `paused-ink` against the
// band's solid stop, which must be the heading's band, at 4.5:1 in each theme and colour.
for (const theme of THEMES) {
  test(`a paused row's inks reach 4.5:1 on a rest day's band, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await openStory(page, { phase: 'paused', theme })
    const grid = week(page)
    // Today, Thursday, is open (yesterday and today are), and the sentence runs across it.
    const thursday = grid.getByRole('button', { name: /^Thu 12 November, today, / })
    await thursday.click()
    await expect(thursday).toHaveAttribute('aria-pressed', 'true')
    await page.mouse.move(4, 450)
    const cell = grid.getByTestId('paused-row')
    const lead = cell.getByTestId('paused-lead')
    const head = grid.locator('th[data-rest]')
    await expect(head).toHaveCount(1)
    await expect(cell).toHaveAttribute('data-rest', '')

    // The lead sits over Thursday's band (the heading's content box, in from the column's edges),
    // so the ratios below are of text that really is on the band.
    const band = await head.evaluate((th) => {
      const box = th.getBoundingClientRect()
      const style = getComputedStyle(th)
      return {
        left: box.left + parseFloat(style.paddingLeft),
        right: box.right - parseFloat(style.paddingRight),
      }
    })
    const words = (await lead.boundingBox())!
    expect(words.x).toBeLessThan(band.right)
    expect(words.x + words.width).toBeGreaterThan(band.left)

    for (const colour of ['green', 'blue', 'violet', 'sand']) {
      await page.evaluate(
        (c) => document.documentElement.setAttribute('data-rest-colour', c),
        colour,
      )
      const seen = await cell.evaluate((td, c) => {
        const th = td.closest('table')!.querySelector('th[data-rest]')!
        const root = getComputedStyle(document.documentElement)
        return {
          secondary: getComputedStyle(td).color,
          paused: getComputedStyle(td.querySelector('[data-testid="paused-lead"]')!).color,
          image: getComputedStyle(td).backgroundImage,
          head: getComputedStyle(th).backgroundColor,
          token: root.getPropertyValue(`--rest-band-${c}`).trim(),
        }
      }, colour)
      const where = `${colour}, ${theme}`
      // The gradient's one solid stop is the band; its clear stops are `rgba(0, 0, 0, 0)`.
      const stop = seen.image.match(/\brgb\(\d+, \d+, \d+\)/)?.[0]
      expect(stop, `the paused cell's band, ${where}: ${seen.image}`).toBe(seen.head)
      expect(stop, `the band is rest-band-${where}`).toBe(rgb(seen.token))
      for (const [role, ink] of [
        ['ink-secondary', seen.secondary],
        ['paused-ink', seen.paused],
      ] as const) {
        expect(ink, `${role} is opaque, ${where}`).toMatch(/^rgb\(/)
        const ratio = contrast(ink, stop!)
        expect(
          ratio,
          `${role} ${ink} on ${stop}, ${where}: ${ratio.toFixed(2)}:1`,
        ).toBeGreaterThanOrEqual(4.5)
      }
    }
  })
}

test.describe('at phone width', () => {
  test.use({ viewport: { width: 375, height: 800 } })

  test('a locked day doesn’t press, and nothing scrolls sideways', async ({ page }) => {
    const sent = await openStory(page, { phase: 'paused' })
    const monday = week(page).locator('button[data-slot="day-mark-button"][aria-disabled="true"]')
    await expect(monday.first()).toBeVisible()
    // Monday and Tuesday are before yesterday: each row's two boxes are locked.
    const unpaused = 4
    await expect(monday).toHaveCount(2 * unpaused)
    const box = monday.first()
    const pressed = await box.getAttribute('aria-pressed')
    await box.scrollIntoViewIfNeeded()
    // A real press: `force`, since Playwright waits for an aria-disabled button to enable.
    await box.click({ force: true })
    await settle(page)
    await expect(box).toHaveAttribute('aria-pressed', pressed ?? 'false')
    expect(sent.filter((r) => r.url().includes('/ticks/'))).toEqual([])
    await expectNoSidewaysScroll(page)
  })

  test('the overview scrolls sideways inside its table, not the page', async ({ page }) => {
    await openStory(page, { phase: 'paused', hash: `#/programme/${TRACKER}` })
    await expect(page.getByTestId('programme-grid')).toBeVisible()
    await expectNoSidewaysScroll(page)
  })

  test('the Work tab has one chart to a row, and nothing scrolls sideways', async ({ page }) => {
    await openStory(page, { hash: `#/programme/${TRACKER}` })
    await page.getByTestId('programme-tab-work').click()
    await expect(page.getByTestId('work-total')).toBeVisible()
    const tops = await page
      .getByTestId('work-activity')
      .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))
    expect(tops[1]).toBeGreaterThan(tops[0]!)
    await expectNoSidewaysScroll(page)
  })
})

// A phone on its side (K284): Edit programme keeps the view's screen. With the programme tracker first,
// its first row stands where the view's does, as many rows wholly in view, and its chips ("5 × 5",
// "60 kg") and notes are hidden in both.
for (const viewport of [
  { width: 844, height: 390 },
  { width: 750, height: 340 },
  { width: 667, height: 375 },
]) {
  test.describe(`a phone on its side, ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })

    test('Edit programme keeps a programme tracker’s rows where the view has them', async ({
      page,
    }) => {
      await openStory(page, { phase: 'paused', programmeFirst: true })
      // The screen itself, not the copy the screens wrap round to.
      const grid = page.locator(`[data-planner-screen] [data-testid="${TRACKER}-grid"]`)
      // First of the trackers, after Today (K432).
      await expect(page.locator('[data-planner-screen]').nth(1)).toHaveAttribute(
        'data-tracker',
        TRACKER,
      )
      expect(await grid.getByTestId('item-detail').count()).toBeGreaterThan(0)
      expect(await grid.getByTestId('item-note').count()).toBeGreaterThan(0)
      await expect(grid.getByTestId('item-detail').first()).toBeHidden()
      const view = await rowsOnScreen(page, TRACKER)
      const viewPitch = await rowPitch(grid)
      await page.keyboard.press('e')
      await settle(page)
      await expect(page.locator('html.edit-screens')).toHaveCount(1)
      await expect(grid.getByTestId('item-detail').first()).toBeHidden()
      for (const note of await grid.getByTestId('item-note').all()) await expect(note).toBeHidden()
      const edit = await rowsOnScreen(page, TRACKER)
      // Within a pixel: the page scrolls by whole ones, and a tracker after Today starts at a part of one.
      expect(Math.abs(edit.top - view.top)).toBeLessThan(1)
      expect(edit.whole).toBe(view.whole)
      const editPitch = await rowPitch(grid)
      expect(editPitch).toHaveLength(viewPitch.length)
      for (const [i, v] of viewPitch.entries())
        expect(editPitch[i], `row ${i + 1}`).toBeCloseTo(v, 0)
      // The page's title is on the first tracker's line, whatever its kind (K285).
      if (viewport.width < 760) {
        await expect(
          page.locator(`[aria-labelledby="tracker-${TRACKER}-heading"] [data-slot="section-page"]`),
        ).toBeVisible()
      }
    })
  })
}

test.describe('axe', () => {
  for (const theme of THEMES) {
    test(`the Programmes page, opened to start, ${theme}`, async ({ page }) => {
      await openStory(page, { phase: 'before', theme, hash: '#/programmes' })
      await page.getByTestId('programmes-tab-library').click()
      await page.getByTestId('library-start').click()
      await expect(page.getByTestId('start-preview').getByTestId('programme-grid')).toBeVisible()
      await settle(page)
      await expectNoAxeViolations(page)
    })

    test(`the overview, with a paused activity, ${theme}`, async ({ page }) => {
      await openStory(page, { phase: 'paused', theme, hash: `#/programme/${TRACKER}` })
      await expect(page.getByTestId('programme-grid')).toBeVisible()
      await expectNoAxeViolations(page)
    })

    test(`the overview's Work tab, ${theme}`, async ({ page }) => {
      await openStory(page, { theme, hash: `#/programme/${TRACKER}` })
      await page.getByTestId('programme-tab-work').click()
      await expect(page.getByTestId('work-total')).toBeVisible()
      await settle(page)
      await expectNoAxeViolations(page)
    })

    test(`the Reference tab, ${theme}`, async ({ page }) => {
      await openLibrary(page, 'bob', theme)
      await page.getByTestId('programmes-tab-reference').click()
      await expect(page.getByTestId('shared-programme')).toBeVisible()
      await settle(page)
      await expectNoAxeViolations(page)
    })

    test(`a shared programme's Preview, ${theme}`, async ({ page }) => {
      await openLibrary(page, 'bob', theme)
      await page.getByTestId('programmes-tab-reference').click()
      await page.getByTestId('shared-preview-open').first().click()
      await expect(page.getByTestId('shared-preview')).toBeVisible()
      await settle(page)
      await expectNoAxeViolations(page)
    })

    test(`Publish, on its preview, ${theme}`, async ({ page }) => {
      await openLibrary(page, 'admin', theme)
      await page.getByTestId('library-more').click()
      await page.getByRole('menuitem', { name: 'Publish' }).click()
      await expect(page.getByTestId('publish-preview')).toBeVisible()
      await settle(page)
      await expectNoAxeViolations(page)
    })

    test(`the Re-open sheet, at each step, ${theme}`, async ({ page }) => {
      await openStory(page, { phase: 'ended', theme, hash: `#/programme/${TRACKER}` })
      await page.getByTestId('programme-reopen').click()
      const sheet = page.getByTestId('run-sheet')
      await expect(sheet.getByTestId('run-from')).toBeVisible()
      await settle(page)
      await expectNoAxeViolations(page)
      await sheet.getByTestId('run-preview-button').click()
      await expect(sheet).toHaveAttribute('data-step', '2')
      await settle(page)
      await expectNoAxeViolations(page)
    })
  }
})

/**
 * The programme tracker's Work (W2) in the sidebar, the week resting on the tracker: Programme
 * (K372), named for its programme week, "Week 1 of 8", opening its overview, and Add activity
 * first (K511).
 */
async function expectProgrammeWork(page: Page): Promise<void> {
  // The page rests on the tracker's screen, under the band (K111), so the sidebar is its.
  await page.locator(`section[data-planner-screen][data-tracker="${TRACKER}"]`).first().waitFor()
  await page.locator('[data-slot="week-band"]').waitFor()
  await page.evaluate((id) => {
    const screen = document.querySelector<HTMLElement>(
      `section[data-planner-screen][data-tracker="${id}"]`,
    )!
    const band = document.querySelector('[data-slot="week-band"]')!.getBoundingClientRect()
    window.scrollTo({
      top: screen.getBoundingClientRect().top + scrollY - band.height,
      behavior: 'instant',
    })
  }, TRACKER)
  await expect(page.getByTestId('band-name')).toHaveText(STARTED.tracker.name)
  await openSidebar(page)
  const sidebar = page.locator('[data-slot="sidebar"]')
  const work = sidebar.getByTestId('sidebar-progress')
  await expect(work).toHaveText('Programme')
  await expect(work).toHaveAccessibleName('Week 1 of 8. Open the programme')
  await expect(work).toHaveAttribute('href', `#/programme/${TRACKER}`)
  await expect(sidebar.getByTestId('sidebar-add')).toHaveText(/^Add activity/)
  await expect(sidebar.getByTestId('sidebar-edit-plan')).toHaveText(/^Edit programme/)
  await page.keyboard.press('Escape')
  await expect(sidebar).toHaveCount(0)
}

test('an activity opened from the overview opens in the modal over it; Escape returns there, focus on its name (K319)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openStory(page, { hash: `#/programme/${TRACKER}` })
  const link = page.locator(`a[href="#/item/${TRACKER}/squat"]`).first()
  await link.click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`#/item/${TRACKER}/squat$`))
  // The overview stays under it, not the week.
  await expect(page.getByTestId('programme-overview')).toHaveCount(1)
  await expect(page.locator('[data-slot="week-band"]')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  await expect(page).toHaveURL(new RegExp(`#/programme/${TRACKER}$`))
  await expect(link).toBeFocused()
})

test.describe('on a phone, 390 × 844, with the keyboard up (K355)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('Pause activity’s card stays in the part that shows: the reason and the buttons above the keyboard', async ({
    page,
  }) => {
    await fakeKeyboard(page)
    await openStory(page, { hash: `#/item/${TRACKER}/squat` })
    // The activity's page settled first, so its own focus on arriving can't close the card.
    await expect(page.getByTestId('item-page')).toBeVisible()
    await settle(page)
    await page.getByTestId('activity-pause').click()
    const sheet = page.getByTestId('change-sheet')
    await expect(sheet).toHaveAttribute('data-step', '1')
    await settle(page)
    const reason = sheet.getByTestId('change-reason')
    await reason.click()
    await reason.fill('Knee')
    // Safari pans the part that shows a little as the keyboard comes up: here by 80px.
    const shows = await keyboard(page, 80)
    await expect(reason).toBeFocused()
    const inside = async (what: string, box: { y: number; height: number } | null) => {
      expect(box, what).not.toBeNull()
      expect(box!.y, `${what} top`).toBeGreaterThanOrEqual(shows.top)
      expect(box!.y + box!.height, `${what} bottom`).toBeLessThanOrEqual(shows.bottom)
    }
    await inside('the card', await sheet.boundingBox())
    await inside('the reason', await reason.boundingBox())
    // The buttons end the card, which scrolls: they come into view by scrolling it, never under
    // the keyboard.
    const preview = sheet.getByTestId('change-preview-button')
    await preview.evaluate((el) => el.scrollIntoView({ block: 'nearest' }))
    await inside('Preview change', await preview.boundingBox())
    await inside('Cancel', await sheet.getByTestId('change-cancel').boundingBox())
    // Down again, the card is centred on the screen as before.
    await keyboard(page, 'down')
    const card = (await sheet.boundingBox())!
    expect(Math.abs(card.y - (844 - card.y - card.height))).toBeLessThan(2)
  })
})

test('an overview the week opened still goes back to the week after P and B (K161, K397)', async ({
  page,
}) => {
  await openStory(page, {})
  await page.evaluate((id) => {
    location.hash = `#/programme/${id}`
  }, TRACKER)
  const back = page.locator('[data-page-back]')
  await expect(back).toHaveText(STARTED.tracker.name)
  await page.keyboard.press('p')
  await expect(page.getByTestId('programmes-page')).toBeVisible()
  await page.keyboard.press('b')
  await expect(page.getByTestId('programmes-page')).toHaveCount(0)
  await expect(back).toHaveText(STARTED.tracker.name)
})

test('the Library is at the tracker’s sizes, every button on a line as tall as the next (K402)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openStory(page, { account: 'admin' })
  const name = page.getByTestId('item-name').first()
  await expect(name).toBeVisible()
  const size = (l: Locator) => l.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  const week = await size(name)
  await pickInSidebar(page, 'sidebar-programmes')
  await page.getByTestId('programmes-tab-library').click()
  const row = page.locator(`[data-testid="library-programme"][data-programme="${PROGRAMME}"]`)
  await settle(page)
  expect(await size(row.getByRole('heading').first())).toBeCloseTo(week, 1)
  const start = (await row.getByTestId('library-start').boundingBox())!
  // u is 1.125 here: the activity modal's 36u.
  expect(start.height).toBeCloseTo(40.5, 0)
  for (const id of ['library-edit', 'library-duplicate', 'library-delete', 'library-more']) {
    const b = (await row.getByTestId(id).boundingBox())!
    expect(b.height, id).toBeCloseTo(start.height, 0)
    expect(b.y, id).toBeCloseTo(start.y, 0)
  }
  await page.getByTestId('programmes-tab-add').click()
  await settle(page)
  const build = (await page.getByTestId('add-build').boundingBox())!
  expect(build.height).toBeCloseTo(start.height, 0)
  expect(build.width).toBeLessThan(300)
})

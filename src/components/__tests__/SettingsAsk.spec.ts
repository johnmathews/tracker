import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { SETTINGS_KEY, type PortableSettings } from '@/lib/storage'
import type { SettingsTab } from '@/lib/routes'
import type { FakeApi } from '@/lib/__tests__/fakeApi'
import { CACHE_PREFIX } from '@/stores/sync'
import { USER, emptyState, signedIn } from '@/lib/__tests__/signedIn'

/**
 * The whole document: Settings and Profile open in the PageDialog on a laptop (K339), which Reka
 * teleports to <body>, out of the wrapper.
 */
function doc(): DOMWrapper<Element> {
  return new DOMWrapper(document.body)
}

const NOW = new Date(2026, 10, 1, 9, 0)
const PICKS = { accent: '#30d158', dailyPick: 3, foodPick: 2 }
/** A settings write: the arrangement always goes, `{}` for the default (K66). */
const SENT = { ...PICKS, itemSections: {} }

let wrapper: VueWrapper
let api: FakeApi

async function settle(): Promise<void> {
  await flushPromises()
  await vi.advanceTimersByTimeAsync(0)
  await flushPromises()
}

/**
 * The Settings page on a tab, by its address (K119; Your data unless `tab` says otherwise), signed
 * in as alice. `saved` is what the server holds (null: never saved), and the cache holds it too
 * unless `cache` says otherwise.
 */
async function openSettings({
  saved = { ...PICKS, goals: 'Ten pull-ups by March.' } as PortableSettings | null,
  cache = saved as unknown,
  offline = false,
  tab = 'data' as SettingsTab,
} = {}): Promise<void> {
  history.replaceState(null, '', `/#/settings/${tab}`)
  api = signedIn({ ...emptyState(), settings: cache as PortableSettings | null })
  api.accounts.get(USER)!.settings = saved
  api.offline = offline
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  await settle()
}

function puts(): unknown[] {
  return api.calls.filter((c) => c.method === 'PUT' && c.path === '/settings').map((c) => c.body)
}

function button(name: string) {
  return doc()
    .findAll('button')
    .find((b) => b.text() === name)!
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
})

afterEach(() => {
  wrapper?.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  history.replaceState(null, '', '/')
})

describe('Settings without goals and account (K107)', () => {
  it('has Appearance, Daily goal, Your data, Connections and Labs; goals and Sign out are on Profile', async () => {
    await openSettings()
    const page = doc().get('[data-testid="settings-page"]')
    expect(page.findAll('[role="tab"]').map((t) => t.text())).toEqual([
      'Appearance',
      'Daily goal',
      'Your data',
      'Connections',
      'Labs',
    ])
    for (const tab of ['appearance', 'daily-goal', 'data', 'connections', 'labs'] as const) {
      await page.get(`[data-testid="settings-tab-${tab}"]`).trigger('mousedown')
      await settle()
      expect(page.find('[data-testid="goals"]').exists()).toBe(false)
      expect(page.find('[data-testid="signed-in-as"]').exists()).toBe(false)
      expect(page.findAll('button').some((b) => b.text() === 'Sign out')).toBe(false)
    }
  })
})

describe('export and import with Ask’s history', () => {
  const turn = { question: 'Is my diet good enough?', answer: 'Mostly.', stop: 'end_turn' }
  const conversation = { id: 'c1', title: 'Is my diet good enough?', createdAt: 1, updatedAt: 2 }

  function captureDownload(): () => Promise<Record<string, unknown>> {
    let blob: Blob | undefined
    URL.createObjectURL = vi.fn<(b: Blob) => string>((b) => {
      blob = b
      return 'blob:x'
    })
    URL.revokeObjectURL = vi.fn<(url: string) => void>()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    return async () => JSON.parse(await blob!.text()) as Record<string, unknown>
  }

  it('exports the server’s conversations with this device’s plans and marks', async () => {
    const file = captureDownload()
    await openSettings()
    api.addConversation(USER, { ...conversation, turns: [{ ...turn, askedAt: 1 }] as never })
    await button('Export').trigger('click')
    await settle()
    expect(api.paths('GET /export')).toHaveLength(1)
    const data = await file()
    expect(data.conversations).toEqual([{ ...conversation, turns: [{ ...turn, askedAt: 1 }] }])
    expect(data.settings).toEqual({ ...PICKS, goals: 'Ten pull-ups by March.', limits: '' })
    expect(doc().find('[data-testid="import-notice"]').exists()).toBe(false)
  })

  it('leaves the list out when there are no conversations', async () => {
    const file = captureDownload()
    await openSettings()
    await button('Export').trigger('click')
    await settle()
    expect('conversations' in (await file())).toBe(false)
  })

  it('exports without them, and says so, when the server can’t be reached', async () => {
    const file = captureDownload()
    await openSettings()
    api.offline = true
    await button('Export').trigger('click')
    await settle()
    expect('conversations' in (await file())).toBe(false)
    expect(doc().get('[data-testid="import-notice"]').text()).toBe(
      'Exported without your Ask conversations, because the server couldn’t be reached.',
    )
  })

  async function choose(data: unknown): Promise<void> {
    const input = doc().get('[data-testid="import-file"]')
    const file = new File([JSON.stringify(data)], 'export.json', { type: 'application/json' })
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await settle()
  }

  const EMPTY = {
    format: 'tracker-export',
    version: 4,
    exercise: { plans: {}, log: {} },
    diet: { plans: {}, log: {} },
  }

  it('counts goals that fill empty ones as a change, names them, and imports them', async () => {
    await openSettings({ saved: { ...PICKS, goals: '', limits: '' } })
    await choose({ ...EMPTY, settings: { ...PICKS, dailyPick: 5, goals: 'Run 5 km.' } })
    expect(doc().get('[data-testid="import-summary"]').text()).toBe(
      'Adds zero weekly plans and zero marked days, plus your goals. Existing plans and marks stay as they are.',
    )
    await button('Import').trigger('click')
    await settle()
    expect(api.accounts.get(USER)!.settings).toEqual({ ...PICKS, goals: 'Run 5 km.', limits: '' })
    expect(usePlannerStore().goals).toBe('Run 5 km.')
  })

  it('counts limits that fill empty ones as a change, names them, and imports them (K107)', async () => {
    await openSettings({ saved: { ...PICKS, goals: '', limits: '' } })
    await choose({ ...EMPTY, settings: { ...PICKS, goals: 'Run 5 km.', limits: 'Vegetarian.' } })
    expect(doc().get('[data-testid="import-summary"]').text()).toBe(
      'Adds zero weekly plans and zero marked days, plus your goals and your limits. Existing plans and marks stay as they are.',
    )
    await button('Import').trigger('click')
    await settle()
    expect(usePlannerStore().limits).toBe('Vegetarian.')
  })

  it('counts the conversations it would add, leaving out the ones already here', async () => {
    await openSettings()
    api.addConversation(USER, { ...conversation, turns: [] })
    const second = { ...conversation, id: 'c2', title: 'How steady was October?', turns: [] }
    const third = { ...conversation, id: 'c3', title: 'Fish?', turns: [] }
    await choose({ ...EMPTY, conversations: [{ ...conversation, turns: [] }, second, third] })
    expect(doc().get('[data-testid="import-summary"]').text()).toBe(
      'Adds zero weekly plans and zero marked days, plus two conversations from Ask. Existing plans and marks stay as they are.',
    )
    await button('Import').trigger('click')
    await settle()
    expect(api.accounts.get(USER)!.conversations.map((c) => c.id)).toEqual(['c1', 'c2', 'c3'])
  })

  it('names everything a file brings to an account with no settings', async () => {
    await openSettings({ saved: null })
    const one = { ...conversation, turns: [] }
    await choose({ ...EMPTY, settings: { ...PICKS, goals: 'Run.' }, conversations: [one] })
    expect(doc().get('[data-testid="import-summary"]').text()).toBe(
      'Adds zero weekly plans and zero marked days, plus the exercises and foods a day, your goals and one conversation from Ask. Existing plans and marks stay as they are.',
    )
  })

  it('says nothing is new when every conversation is already here', async () => {
    await openSettings()
    api.addConversation(USER, { ...conversation, turns: [] })
    await choose({ ...EMPTY, conversations: [{ ...conversation, turns: [] }] })
    expect(doc().get('[data-testid="import-notice"]').text()).toBe(
      'Nothing new: everything in that file is already here.',
    )
  })
})

describe('Daily goal in Settings (K85)', () => {
  const dailyGoal = () => doc().get('[data-testid="daily-goal"]')
  async function toWeek(): Promise<void> {
    location.hash = '#/'
    await settle()
  }
  /** Marks Monday for the first `n` exercises, enough to reach a daily pick of `n`. */
  async function markMonday(n: number): Promise<void> {
    const cells = doc().findAll('[data-testid="exercise-grid"] [data-slot="day-mark-button"]')
    for (let i = 0; i < n; i++) await cells[i * 7]!.trigger('click')
  }
  const monday = () =>
    doc().get('[data-testid="exercise-grid"]').findAll('[data-testid="day-head"]')[0]!

  it('is a section of its own, on by default, with what it does (K107)', async () => {
    await openSettings({ tab: 'daily-goal' })
    const section = doc()
      .findAll('[data-testid="settings-page"] section')
      .find((s) => s.get('h2').text() === 'Daily goal')!
    expect(section.get('[data-slot="switch"]').element).toBe(dailyGoal().element)
    expect(dailyGoal().text()).toBe('Daily goal')
    expect(dailyGoal().attributes('aria-checked')).toBe('true')
    const hint = document.getElementById(dailyGoal().attributes('aria-describedby')!)!
    expect(hint.textContent).toContain(
      'How many exercises and foods to mark each day. A day that reaches it turns green.',
    )
    // Unknown until the server says or the person sets it: nothing is sent for it (K85).
    expect(usePlannerStore().dailyGoalKnown).toBe(false)
  })

  it('turned off, saves with the account, hides the steppers and every met day, keeping the numbers', async () => {
    await openSettings({ tab: 'daily-goal' })
    await dailyGoal().trigger('click')
    await settle()
    expect(dailyGoal().attributes('aria-checked')).toBe('false')
    expect(puts()).toEqual([{ ...SENT, dailyGoal: false, goals: 'Ten pull-ups by March.' }])
    expect(api.accounts.get(USER)!.settings!.dailyGoal).toBe(false)
    await toWeek()
    await markMonday(3)
    expect(monday().attributes('data-met')).toBeUndefined()
    // Food too: two foods on Monday reach foods a day (2), and still no day is met.
    const foods = doc().findAll('[data-testid="diet-grid"] [data-slot="day-mark-button"]')
    await foods[0]!.trigger('click')
    await foods[7]!.trigger('click')
    const foodMonday = doc()
      .get('[data-testid="diet-grid"]')
      .findAll('[data-testid="day-head"]')[0]!
    expect(foodMonday.attributes('data-met')).toBeUndefined()
    usePlannerStore().setDailyGoal(true)
    await settle()
    expect(foodMonday.attributes('data-met')).toBe('true')
    usePlannerStore().setDailyGoal(false)
    await settle()
    usePlannerStore().setConfigMode(true)
    await settle()
    expect(doc().find('[data-testid="exercise-a-day"]').exists()).toBe(false)
    expect(doc().find('[data-testid="diet-a-day"]').exists()).toBe(false)
    // Back on: the same numbers, and Monday is met.
    usePlannerStore().setConfigMode(false)
    usePlannerStore().setDailyGoal(true)
    await settle()
    expect(monday().attributes('data-met')).toBe('true')
    usePlannerStore().setConfigMode(true)
    await settle()
    expect(doc().find('[data-testid="exercise-a-day"]').exists()).toBe(true)
    expect(useTrackersStore().dailyTarget('exercise')).toBe(3)
  })

  it('reads an off from the account, and sends it with its next settings write', async () => {
    await openSettings({
      saved: { ...PICKS, dailyGoal: false, goals: '', limits: '' },
      tab: 'daily-goal',
    })
    expect(dailyGoal().attributes('aria-checked')).toBe('false')
    await toWeek()
    await markMonday(3)
    expect(monday().attributes('data-met')).toBeUndefined()
    usePlannerStore().setGoals('Run 5 km.')
    await settle()
    expect(puts().at(-1)).toEqual({
      ...SENT,
      dailyGoal: false,
      goals: 'Run 5 km.',
      limits: '',
    })
  })
})

describe('Shade even weeks in Settings', () => {
  const shade = () => doc().get('[data-testid="shade-weeks"]')

  it('is a switch under Appearance, off by default, with what it does', async () => {
    await openSettings({ tab: 'appearance' })
    expect(shade().attributes('data-slot')).toBe('switch')
    expect(shade().text()).toBe('Shade even weeks')
    expect(shade().attributes('aria-checked')).toBe('false')
    const hint = document.getElementById(shade().attributes('aria-describedby')!)!
    expect(hint.textContent).toContain(
      'In Last 7 days and Last 14 days, even weeks get a darker background, so you can see where a week starts.',
    )
    expect(usePlannerStore().shadeWeeksKnown).toBe(false)
    expect(puts()).toEqual([])
  })

  it('turned on, saves with the account and survives a reload from the server', async () => {
    await openSettings({ tab: 'appearance' })
    await shade().trigger('click')
    await settle()
    expect(shade().attributes('aria-checked')).toBe('true')
    expect(puts()).toEqual([{ ...SENT, shadeWeeks: true, goals: 'Ten pull-ups by March.' }])
    expect(api.accounts.get(USER)!.settings).toMatchObject({ shadeWeeks: true })
    expect(localStorage.getItem(SETTINGS_KEY)).toBeNull()

    wrapper.unmount()
    localStorage.removeItem(CACHE_PREFIX + USER)
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
    await settle()
    expect(shade().attributes('aria-checked')).toBe('true')
    expect(usePlannerStore().shadeWeeks).toBe(true)
  })

  it('reads an on from the cache when the server is out of reach', async () => {
    await openSettings({
      saved: { ...PICKS, goals: '', limits: '', shadeWeeks: true },
      offline: true,
      tab: 'appearance',
    })
    expect(shade().attributes('aria-checked')).toBe('true')
  })
})

describe('Labs in Settings', () => {
  const control = () => doc().get('[data-testid="section-look-control"]')
  const segment = (name: string) =>
    control()
      .findAll('button')
      .find((b) => b.text() === name)!

  it('is the last tab, at #/settings/labs, with its heading and the Activity sections row', async () => {
    await openSettings({ tab: 'labs' })
    const page = doc().get('[data-testid="settings-page"]')
    expect(page.get('[aria-selected="true"]').text()).toBe('Labs')
    expect(page.findAll('[role="tab"]').at(-1)!.text()).toBe('Labs')
    expect(page.findAll('h2').map((h) => h.text())).toEqual(['Labs'])
    expect(page.get('[data-slot="segmented-control-label"]').text()).toBe('Activity sections')
    expect(
      control()
        .findAll('button')
        .map((b) => b.text()),
    ).toEqual(['Tiles', 'Dividers', 'Bands'])
    expect(segment('Tiles').attributes('aria-pressed')).toBe('true')
    expect(page.get('[data-testid="section-look-hint"]').text()).toBe(
      'How the activity page sets its sections apart. Try each one on an activity.',
    )
    // Unknown until the server says or the person picks: nothing is sent for it.
    expect(usePlannerStore().sectionLookKnown).toBe(false)
    expect(puts()).toEqual([])
  })

  it('opens by its tab and moves the address with it', async () => {
    await openSettings({ tab: 'appearance' })
    await doc().get('[data-testid="settings-tab-labs"]').trigger('mousedown')
    await settle()
    expect(location.hash).toBe('#/settings/labs')
    expect(doc().find('[data-testid="section-look-control"]').exists()).toBe(true)
  })

  it('picked, saves with the account; a reload from the server keeps it', async () => {
    await openSettings({ tab: 'labs' })
    await segment('Dividers').trigger('click')
    await settle()
    expect(segment('Dividers').attributes('aria-pressed')).toBe('true')
    expect(usePlannerStore().sectionLook).toBe('dividers')
    expect(puts()).toEqual([{ ...SENT, sectionLook: 'dividers', goals: 'Ten pull-ups by March.' }])
    expect(api.accounts.get(USER)!.settings!.sectionLook).toBe('dividers')
    expect(localStorage.getItem(SETTINGS_KEY)).toBeNull()

    wrapper.unmount()
    localStorage.removeItem(CACHE_PREFIX + USER)
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
    await settle()
    expect(segment('Dividers').attributes('aria-pressed')).toBe('true')
    expect(usePlannerStore().sectionLook).toBe('dividers')
  })

  it('reads the account’s look from the cache when the server is out of reach', async () => {
    await openSettings({
      saved: { ...PICKS, goals: '', limits: '', sectionLook: 'bands' },
      offline: true,
      tab: 'labs',
    })
    expect(segment('Bands').attributes('aria-pressed')).toBe('true')
  })
})

describe('Names under the icons in Settings › Labs (K336)', () => {
  const names = () => doc().get('[data-testid="icon-names"]')
  const barActions = () => doc().findAll('[data-slot="bar"] [data-slot="bar-action"]')

  it('is a switch under Activity sections, off by default, with what it does', async () => {
    await openSettings({ tab: 'labs' })
    expect(names().attributes('data-slot')).toBe('switch')
    expect(names().text()).toBe('Names under the icons')
    expect(names().attributes('aria-checked')).toBe('false')
    const hint = document.getElementById(names().attributes('aria-describedby')!)!
    expect(hint.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'Shows each icon’s name under it, in the bar and beside the week. Off, an icon shows its name when you point at it.',
    )
    // After Activity sections, in the page's order.
    const control = doc().get('[data-testid="section-look-control"]').element
    expect(
      control.compareDocumentPosition(names().element) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(usePlannerStore().iconNamesKnown).toBe(false)
    expect(puts()).toEqual([])
  })

  it('turned on, saves with the account, and the week’s bar and band show their names', async () => {
    await openSettings({ tab: 'labs' })
    await names().trigger('click')
    await settle()
    expect(names().attributes('aria-checked')).toBe('true')
    expect(puts()).toEqual([{ ...SENT, iconNames: true, goals: 'Ten pull-ups by March.' }])
    expect(api.accounts.get(USER)!.settings).toMatchObject({ iconNames: true })

    // A reload from the server, on the week.
    wrapper.unmount()
    localStorage.removeItem(CACHE_PREFIX + USER)
    history.replaceState(null, '', '/#/')
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
    await settle()
    expect(usePlannerStore().iconNames).toBe(true)
    expect(barActions().length).toBeGreaterThan(0)
    for (const action of barActions()) {
      expect(action.attributes('data-named')).toBe('true')
      expect(action.get('span').classes()).not.toContain('sr-only')
    }
    const toggle = doc().get('[data-testid="band-edit-toggle"]')
    expect(toggle.text()).toBe('Edit plan')
    expect(toggle.attributes('aria-label')).toBe('Edit plan')
  })

  it('off, the bar’s actions are icons alone, each name for a screen reader', async () => {
    await openSettings({ tab: 'labs' })
    history.replaceState(null, '', '/#/')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    await settle()
    expect(barActions().length).toBeGreaterThan(0)
    for (const action of barActions()) {
      expect(action.attributes('data-named')).toBeUndefined()
      expect(action.get('span').classes()).toContain('sr-only')
    }
    expect(doc().get('[data-testid="band-edit-toggle"]').text()).toBe('')
  })
})

describe('The header experiment in Settings › Labs (K350, K352, K353)', () => {
  const nameTitle = () => doc().get('[data-testid="name-title"]')
  const border = () => doc().get('[data-testid="today-border-control"]')
  const fill = () => doc().find('[data-testid="today-fill"]')
  /** A row by its option's name: the swatch's "Sat" is hidden from screen readers. */
  const row = (name: string) =>
    border()
      .findAll('[role="radio"]')
      .find((r) => r.get('[data-slot="radio-card-name"]').text() === name)!
  const swatches = () => border().findAll('[data-slot="radio-card-today-swatch"]')
  /** What the root carries for the week (App): the border's colour, and the fill while it paints. */
  const root = () => [
    document.documentElement.getAttribute('data-today-border'),
    document.documentElement.getAttribute('data-today-fill'),
  ]
  const hintOf = (el: { attributes: (name: string) => string | undefined }) =>
    document
      .getElementById(el.attributes('aria-describedby')!)!
      .textContent!.replace(/\s+/g, ' ')
      .trim()
  const after = (a: Element, b: Element) =>
    !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  afterEach(() => {
    document.documentElement.removeAttribute('data-today-border')
    document.documentElement.removeAttribute('data-today-fill')
  })

  it('adds three settings after Names under the icons, each off or None, Fill hidden while None', async () => {
    await openSettings({ tab: 'labs' })
    expect(nameTitle().attributes('data-slot')).toBe('switch')
    expect(nameTitle().text()).toBe('Tracker name as the title')
    expect(nameTitle().attributes('aria-checked')).toBe('false')
    expect(hintOf(nameTitle())).toBe(
      'Shows the tracker’s name at the top in place of the week. Edit plan then adds only the icons on the right.',
    )
    expect(border().get('[data-slot="radio-card-label"]').text()).toBe('Today’s border')
    expect(
      border()
        .findAll('[data-slot="radio-card-name"]')
        .map((r) => r.text()),
    ).toEqual(['None', 'Orange', 'Pale red', 'Ink', 'Violet', 'Sand'])
    expect(row('None').attributes('aria-checked')).toBe('true')
    expect(border().attributes('data-columns')).toBe('')
    // Each colour's row ends in its swatch (K352), "Sat" in its border, hidden from screen
    // readers; None has none. Unfilled while Fill today's name is off.
    expect(border().attributes('data-swatches')).toBe('')
    expect(row('None').find('[data-slot="radio-card-today-swatch"]').exists()).toBe(false)
    expect(swatches().map((w) => w.attributes('data-today-border'))).toEqual([
      'orange',
      'pale-red',
      'ink',
      'violet',
      'sand',
    ])
    for (const w of swatches()) {
      expect(w.text()).toBe('Sat')
      expect(w.attributes('aria-hidden')).toBe('true')
      expect(w.attributes('data-fill')).toBeUndefined()
    }
    // The root says None, with no fill, from the start.
    expect(root()).toEqual(['none', null])
    expect(doc().get('[data-testid="today-border-hint"]').text()).toBe(
      'A line round today’s column. None keeps the week as it is.',
    )
    expect(fill().exists()).toBe(false)
    // In the page's order: Activity sections, Names under the icons, then the three.
    const names = doc().get('[data-testid="icon-names"]').element
    expect(after(doc().get('[data-testid="section-look-control"]').element, names)).toBe(true)
    expect(after(names, nameTitle().element)).toBe(true)
    expect(after(nameTitle().element, border().element)).toBe(true)
    const store = usePlannerStore()
    expect([store.nameTitleKnown, store.todayBorderKnown, store.todayFillKnown]).toEqual([
      false,
      false,
      false,
    ])
    expect(puts()).toEqual([])
  })

  it('each saves with the account on its own; a colour shows Fill today’s name; a reload keeps all three', async () => {
    await openSettings({ tab: 'labs' })
    await nameTitle().trigger('click')
    await settle()
    expect(nameTitle().attributes('aria-checked')).toBe('true')
    expect(puts()).toEqual([{ ...SENT, nameTitle: true, goals: 'Ten pull-ups by March.' }])
    // Turning the title on leaves the border None: the three are independent.
    expect(row('None').attributes('aria-checked')).toBe('true')
    expect(fill().exists()).toBe(false)

    await row('Orange').trigger('click')
    await settle()
    expect(row('Orange').attributes('aria-checked')).toBe('true')
    expect(puts().at(-1)).toEqual({
      ...SENT,
      nameTitle: true,
      todayBorder: 'orange',
      goals: 'Ten pull-ups by March.',
    })
    expect(root()).toEqual(['orange', null])
    expect(fill().exists()).toBe(true)
    expect(fill().text()).toBe('Fill today’s name')
    expect(fill().attributes('aria-checked')).toBe('false')
    expect(hintOf(fill())).toBe('Fills the day’s name in the border’s colour, out to the border.')
    expect(after(border().element, fill().element)).toBe(true)

    await fill().trigger('click')
    await settle()
    expect(puts().at(-1)).toMatchObject({ todayFill: true })
    // The root paints the fill, and every swatch shows it filled.
    expect(root()).toEqual(['orange', ''])
    for (const w of swatches()) expect(w.attributes('data-fill')).toBe('')
    expect(api.accounts.get(USER)!.settings).toMatchObject({
      nameTitle: true,
      todayBorder: 'orange',
      todayFill: true,
    })

    // A reload with nothing cached on this device: the server's word only.
    wrapper.unmount()
    localStorage.removeItem(CACHE_PREFIX + USER)
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
    await settle()
    expect(nameTitle().attributes('aria-checked')).toBe('true')
    expect(row('Orange').attributes('aria-checked')).toBe('true')
    expect(fill().attributes('aria-checked')).toBe('true')
  })

  it('None again hides Fill today’s name and keeps its saved value', async () => {
    await openSettings({
      saved: {
        ...PICKS,
        goals: '',
        limits: '',
        nameTitle: false,
        todayBorder: 'ink',
        todayFill: true,
      },
      tab: 'labs',
    })
    expect(row('Ink').attributes('aria-checked')).toBe('true')
    expect(fill().attributes('aria-checked')).toBe('true')
    expect(root()).toEqual(['ink', ''])
    expect(puts()).toEqual([])
    await row('None').trigger('click')
    await settle()
    expect(fill().exists()).toBe(false)
    // None paints nothing, the fill included, which keeps its saved value.
    expect(root()).toEqual(['none', null])
    expect(puts().at(-1)).toMatchObject({ todayBorder: 'none', todayFill: true })
    expect(api.accounts.get(USER)!.settings).toMatchObject({ todayBorder: 'none', todayFill: true })
  })
})

describe('Press animation in Settings (K205, K206)', () => {
  const control = () => doc().get('[data-testid="press-animation-control"]')
  const row = (name: string) =>
    control()
      .findAll('[role="radio"]')
      .find((r) => r.text() === name)!
  const sample = () => doc().get('[data-slot="press-animation-sample"]')

  afterEach(() => {
    delete (Element.prototype as { animate?: unknown }).animate
  })

  it('sits between Marks and Theme: the nine, Random and None in columns, Pop unpicked', async () => {
    await openSettings({ tab: 'appearance' })
    const text = control().element.closest('section')!.textContent!
    const at = (label: string): number => text.indexOf(label)
    expect(at('Marks')).toBeLessThan(at('Press animation'))
    expect(at('Press animation')).toBeLessThan(at('Theme'))
    expect(control().attributes('data-columns')).toBe('')
    expect(
      control()
        .findAll('[role="radio"]')
        .map((r) => r.text()),
    ).toEqual([
      'Pop',
      'Wiggle',
      'Stardust',
      'Explosion',
      'Fireworks',
      'Whirlpool',
      'Stamp',
      'Splat',
      'Ripple',
      'Random',
      'None',
    ])
    expect(row('Pop').attributes('aria-checked')).toBe('true')
    // Its name is its caption; the drawing, with its count, is hidden from screen readers.
    expect(sample().get('.caption').text()).toBe('Press to try it')
    expect(sample().get('[aria-hidden="true"]').find('svg').exists()).toBe(true)
    expect(sample().attributes('aria-label')).toBeUndefined()
  })

  it('picked, saves the pick with the account and plays it on the box; a press there plays it again', async () => {
    let plays = 0
    Element.prototype.animate = function () {
      plays++
      return { onfinish: null } as unknown as Animation
    }
    await openSettings({ tab: 'appearance' })
    expect(puts()).toEqual([])
    await row('Wiggle').trigger('click')
    await settle()
    expect(row('Wiggle').attributes('aria-checked')).toBe('true')
    expect(usePlannerStore().pressAnimation).toBe('wiggle')
    expect(puts()).toEqual([{ ...SENT, pressAnimation: 'wiggle', goals: 'Ten pull-ups by March.' }])
    expect(api.accounts.get(USER)!.settings!.pressAnimation).toBe('wiggle')
    // The account's now, not the device's (K206).
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}').pressAnimation).toBeUndefined()
    expect(plays).toBe(1)
    await sample().trigger('click')
    expect(plays).toBe(2)
    await row('None').trigger('click')
    await sample().trigger('click')
    expect(plays).toBe(2)
  })

  it('plays on its mark, not the middle of the button with its caption (F3)', async () => {
    Element.prototype.animate = function () {
      return { onfinish: null } as unknown as Animation
    }
    await openSettings({ tab: 'appearance' })
    await row('Stardust').trigger('click')
    const layer = sample().element.querySelector('[data-slot="press-animation"]')!
    const mark = sample().get('[aria-hidden="true"]').element as HTMLElement
    expect(layer.parentElement).toBe(mark)
    expect(mark.className).toContain('relative')
  })

  it('reads the pick from the account, over this device’s from before K206', async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ pressAnimation: 'fireworks' }))
    await openSettings({
      saved: { ...PICKS, pressAnimation: 'ripple', goals: '', limits: '' },
      tab: 'appearance',
    })
    expect(row('Ripple').attributes('aria-checked')).toBe('true')
    expect(puts()).toEqual([])
  })

  it('sends this device’s pick from before K206 once to an account without one', async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ pressAnimation: 'fireworks' }))
    await openSettings({ tab: 'appearance' })
    expect(row('Fireworks').attributes('aria-checked')).toBe('true')
    expect(puts()).toEqual([
      { ...SENT, pressAnimation: 'fireworks', goals: 'Ten pull-ups by March.' },
    ])
    expect(api.accounts.get(USER)!.settings!.pressAnimation).toBe('fireworks')
  })
})

describe('Rest days and Rest day colour in Settings (K218)', () => {
  const look = () => doc().get('[data-testid="rest-look-control"]')
  const colour = () => doc().get('[data-testid="rest-colour-control"]')
  const rowOf = (control: () => ReturnType<typeof look>, name: string) =>
    control()
      .findAll('[role="radio"]')
      .find((r) => r.text().startsWith(name))!
  const root = () => [
    document.documentElement.getAttribute('data-rest-look'),
    document.documentElement.getAttribute('data-rest-colour'),
  ]
  /** A row's name as a screen reader hears it: its words outside what is hidden from it. */
  function spoken(row: ReturnType<typeof look>): string {
    const copy = row.element.cloneNode(true) as HTMLElement
    for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove()
    return copy.textContent!.trim()
  }

  afterEach(() => {
    document.documentElement.removeAttribute('data-rest-look')
    document.documentElement.removeAttribute('data-rest-colour')
  })

  it('sit between Marks and Press animation, Band and Green until picked', async () => {
    await openSettings({ tab: 'appearance' })
    const labels = doc()
      .get('[data-testid="settings-page"]')
      .findAll('[data-slot="radio-card-label"], [data-slot="segmented-control-label"]')
      .map((l) => l.text())
    expect(labels).toEqual([
      'Week title',
      'Week view',
      'Marks',
      'Rest days',
      'Rest day colour',
      'Press animation',
      'Theme',
    ])
    // Rest days: tiles like Marks', each named by its option alone, its small week hidden.
    expect(look().findAll('[role="radio"]').map(spoken)).toEqual(['Band', 'Name only'])
    expect(rowOf(look, 'Band').attributes('aria-checked')).toBe('true')
    expect(look().attributes('data-columns')).toBeUndefined()
    for (const row of look().findAll('[role="radio"]')) {
      const picture = row.get('[data-testid="rest-look-sample"]')
      expect(picture.element.closest('[aria-hidden="true"]')).not.toBeNull()
      expect(picture.findAll('[data-day]').map((d) => d.attributes('data-day'))).toEqual([
        'Tue',
        'Wed',
        'Thu',
      ])
      expect(picture.get('[data-rest]').text()).toBe('Wedrest')
    }
    // The band shows only in Band's picture; both say "rest" in the chosen colour's ink.
    expect(rowOf(look, 'Band').get('[data-rest]').classes()).toContain('bg-rest-band')
    expect(rowOf(look, 'Name only').get('[data-rest]').classes()).not.toContain('bg-rest-band')
    expect(doc().get('[data-testid="rest-look-hint"]').text()).toBe(
      'Press a day’s name in the week to mark it as a rest day.',
    )
    // Rest day colour: short rows in columns, each with its swatch, hidden from screen readers.
    expect(colour().findAll('[role="radio"]').map(spoken)).toEqual([
      'Green',
      'Blue',
      'Violet',
      'Sand',
    ])
    expect(rowOf(colour, 'Green').attributes('aria-checked')).toBe('true')
    expect(colour().attributes('data-columns')).toBe('')
    expect(colour().attributes('data-swatches')).toBe('')
    const swatches = colour().findAll('[data-slot="radio-card-swatch"]')
    expect(swatches.map((s) => s.attributes('data-rest-colour'))).toEqual([
      'green',
      'blue',
      'violet',
      'sand',
    ])
    for (const s of swatches) {
      expect(s.text()).toBe('Wedrest')
      expect(s.element.closest('[aria-hidden="true"]')).not.toBeNull()
    }
    // The root carries both from the start, the stand-ins until the account's are known.
    expect(root()).toEqual(['band', 'green'])
    expect(puts()).toEqual([])
  })

  it('picking Blue colours the root and saves it with the account; a reload from the server keeps it', async () => {
    await openSettings({ tab: 'appearance' })
    await rowOf(colour, 'Blue').trigger('click')
    await settle()
    expect(rowOf(colour, 'Blue').attributes('aria-checked')).toBe('true')
    expect(root()).toEqual(['band', 'blue'])
    expect(puts()).toEqual([{ ...SENT, restColour: 'blue', goals: 'Ten pull-ups by March.' }])
    expect(api.accounts.get(USER)!.settings).toMatchObject({ restColour: 'blue' })
    // Neither is the device's.
    expect(localStorage.getItem(SETTINGS_KEY)).toBeNull()

    // A reload with nothing cached on this device: the server's word only.
    wrapper.unmount()
    document.documentElement.removeAttribute('data-rest-colour')
    localStorage.removeItem(CACHE_PREFIX + USER)
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
    await settle()
    expect(root()).toEqual(['band', 'blue'])
    expect(rowOf(colour, 'Blue').attributes('aria-checked')).toBe('true')
  })

  it('picking Name only sets the root’s look and saves it', async () => {
    await openSettings({ tab: 'appearance' })
    await rowOf(look, 'Name only').trigger('click')
    await settle()
    expect(root()).toEqual(['name', 'green'])
    expect(puts()).toEqual([{ ...SENT, restLook: 'name', goals: 'Ten pull-ups by March.' }])
  })

  it('shows the account’s picks, and sends nothing for them', async () => {
    await openSettings({
      saved: { ...PICKS, goals: '', limits: '', restLook: 'name', restColour: 'sand' },
      tab: 'appearance',
    })
    expect(rowOf(look, 'Name only').attributes('aria-checked')).toBe('true')
    expect(rowOf(colour, 'Sand').attributes('aria-checked')).toBe('true')
    expect(root()).toEqual(['name', 'sand'])
    expect(puts()).toEqual([])
  })
})

describe('Week title in Settings (K131, K132)', () => {
  const control = () => doc().get('[data-testid="week-title-control"]')
  const segment = (name: string) =>
    control()
      .findAll('button')
      .find((b) => b.text() === name)!
  const band = () => doc().get('[data-slot="week-band"]')
  const bandButton = () => doc().find('[data-testid="band-this-week-button"]')
  async function toWeek(): Promise<void> {
    location.hash = '#/'
    await settle()
  }

  it('comes first in Appearance, Date or Week number, Date chosen and nothing sent', async () => {
    await openSettings({ tab: 'appearance' })
    // Week title, then Marks, then Theme (K136).
    const text = control().element.closest('section')!.textContent!
    const at = (label: string): number => text.indexOf(label)
    expect(at('Week title')).toBeGreaterThan(-1)
    expect(at('Week title')).toBeLessThan(at('Marks'))
    expect(at('Marks')).toBeLessThan(at('Theme'))
    expect(
      control()
        .findAll('button')
        .map((b) => b.text()),
    ).toEqual(['Date', 'Week number'])
    expect(segment('Date').attributes('aria-pressed')).toBe('true')
    expect(segment('Week number').attributes('aria-pressed')).toBe('false')
    // Unknown until the server says or the person picks: nothing is sent for it (K132).
    expect(usePlannerStore().weekTitleKnown).toBe(false)
    expect(puts()).toEqual([])
  })

  it('picked, saves with the account and titles the bar and the band by the number', async () => {
    await openSettings({ tab: 'appearance' })
    await segment('Week number').trigger('click')
    await settle()
    expect(segment('Week number').attributes('aria-pressed')).toBe('true')
    expect(puts()).toEqual([{ ...SENT, weekTitle: 'number', goals: 'Ten pull-ups by March.' }])
    expect(api.accounts.get(USER)!.settings!.weekTitle).toBe('number')
    await toWeek()
    // The number for the eye; a screen reader hears the dates after it.
    const h1 = band().get('h1')
    expect(h1.text()).toBe('Week 44, 26 Oct – 1 Nov')
    expect(h1.get('.sr-only').text()).toBe(', 26 Oct – 1 Nov')
    expect(doc().get('[data-testid="week-label"]').text()).toBe('Week 44, 26 Oct – 1 Nov')
    await doc().get('button[aria-label="Previous week"]').trigger('click')
    expect(h1.text()).toBe('Week 43, 19–25 October')
  })

  it('reads the number from the account', async () => {
    await openSettings({
      saved: { ...PICKS, weekTitle: 'number', goals: '', limits: '' },
      tab: 'appearance',
    })
    expect(segment('Week number').attributes('aria-pressed')).toBe('true')
    await toWeek()
    expect(band().get('h1').text()).toBe('Week 44, 26 Oct – 1 Nov')
    usePlannerStore().setGoals('Run 5 km.')
    await settle()
    expect(puts().at(-1)).toEqual({ ...SENT, weekTitle: 'number', goals: 'Run 5 km.', limits: '' })
  })

  it('puts "View current week" after the band’s title on another week, in the week view only (K130)', async () => {
    await openSettings({ tab: 'appearance' })
    await toWeek()
    expect(bandButton().exists()).toBe(false)
    await doc().get('button[aria-label="Next week"]').trigger('click')
    expect(bandButton().text()).toBe('View current week')
    expect(band().element.lastElementChild).toBe(bandButton().element)
    // Edit plan has the bar's own; the band there is for a screen reader only.
    usePlannerStore().setConfigMode(true)
    await settle()
    expect(bandButton().exists()).toBe(false)
    usePlannerStore().setConfigMode(false)
    await settle()
    await bandButton().trigger('click')
    expect(band().get('h1').text()).toBe('26 Oct – 1 Nov')
    expect(bandButton().exists()).toBe(false)
  })
})

describe('Week view in Settings', () => {
  const control = () => doc().get('[data-testid="week-view-control"]')
  const segment = (name: string) =>
    control()
      .findAll('button')
      .find((b) => b.text() === name)!

  it('sits under Week title, Mon–Sun, Last 7 days or Last 14 days, Mon–Sun chosen and nothing sent', async () => {
    await openSettings({ tab: 'appearance' })
    const labels = doc()
      .get('[data-testid="settings-page"]')
      .findAll('[data-slot="segmented-control-label"]')
      .map((l) => l.text())
    expect(labels.slice(0, 2)).toEqual(['Week title', 'Week view'])
    expect(
      control()
        .findAll('button')
        .map((b) => b.text()),
    ).toEqual(['Mon–Sun', 'Last 7 days', 'Last 14 days'])
    expect(segment('Mon–Sun').attributes('aria-pressed')).toBe('true')
    expect(segment('Last 7 days').attributes('aria-pressed')).toBe('false')
    expect(segment('Last 14 days').attributes('aria-pressed')).toBe('false')
    // Unknown until the server says or the person picks: nothing is sent for it.
    expect(usePlannerStore().weekViewKnown).toBe(false)
    expect(puts()).toEqual([])
  })

  it('picked, saves with the account; a reload from the server keeps it', async () => {
    await openSettings({ tab: 'appearance' })
    await segment('Last 14 days').trigger('click')
    await settle()
    expect(segment('Last 14 days').attributes('aria-pressed')).toBe('true')
    expect(usePlannerStore().weekView).toBe('last14')
    expect(puts()).toEqual([{ ...SENT, weekView: 'last14', goals: 'Ten pull-ups by March.' }])
    expect(api.accounts.get(USER)!.settings!.weekView).toBe('last14')
    // It isn't the device's.
    expect(localStorage.getItem(SETTINGS_KEY)).toBeNull()

    // A reload with nothing cached on this device: the server's word only.
    wrapper.unmount()
    localStorage.removeItem(CACHE_PREFIX + USER)
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
    await settle()
    expect(segment('Last 14 days').attributes('aria-pressed')).toBe('true')
    expect(usePlannerStore().weekView).toBe('last14')
  })

  it('shows the account’s view, sends nothing for it, and sends it back with the next write', async () => {
    await openSettings({
      saved: { ...PICKS, weekView: 'last7', goals: '', limits: '' },
      tab: 'appearance',
    })
    expect(segment('Last 7 days').attributes('aria-pressed')).toBe('true')
    expect(puts()).toEqual([])
    await segment('Mon–Sun').trigger('click')
    await settle()
    expect(puts().at(-1)).toEqual({ ...SENT, weekView: 'week', goals: '', limits: '' })
  })
})

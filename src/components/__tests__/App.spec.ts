import { openSidebar, pickInSidebar, sidebarItem } from '@/lib/__tests__/sidebarKit'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { trackerView } from '@/lib/__tests__/trackerView'
import { showScreen, startOnTracker } from '@/lib/__tests__/showScreen'
import { SESSION_KEY, useSessionStore } from '@/stores/session'
import { CACHE_PREFIX, OLD_CACHE_PREFIXES, type SyncState } from '@/stores/sync'
import {
  MARKS,
  defaultExercises,
  markDrawing,
  markKind,
  type DetailsByItem,
  type Log,
} from '@/lib/storage'
import type { PortableSettings } from '@/lib/accountSettings'
import type { Plans } from '@/lib/plans'
import { detailsAtWeek, firstWeek } from '@/lib/weekDetails'
import { readFixture } from '@/lib/__tests__/fixtures'
import type { FakeApi } from '@/lib/__tests__/fakeApi'
import { USER, cached, emptyState, signedIn, signedInGuest } from '@/lib/__tests__/signedIn'
import { typeNotes, typeTitle } from '@/components/ui/__tests__/notesKit'
import type { SettingsTab } from '@/lib/routes'

/** A row's week as the stores hold it, "N of M": the grid shows no total since K33. */
function exTotal(i: number): string {
  const store = trackerView('exercise')
  const e = store.items.at(i)!
  return `${store.totalFor(e.id)} of ${e.target}`
}
function foodTotal(i: number): string {
  const store = trackerView('diet')
  const f = store.items.at(i)!
  return `${store.totalFor(f.id)} of ${f.target}`
}

const NOW = new Date(2026, 9, 23, 18, 0)

let wrapper: VueWrapper
let api: FakeApi

afterEach(() => {
  vi.unstubAllGlobals()
  // The Settings page lives at #/settings; each test starts on the week.
  history.replaceState(null, '', '/')
})

/** Mount the app signed in as alice, with `cache` as her data on this device. */
function mountApp(cache?: SyncState): VueWrapper {
  api = signedIn(cache)
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  startOnTracker()
  return wrapper
}

/** Mount with config mode on, where the plan-editing controls are. */
async function mountConfig(): Promise<VueWrapper> {
  mountApp()
  await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
  return wrapper
}

/** The exercise grid only; the diet grid below reuses the same markup. */
function ex() {
  return wrapper.get('[data-testid="exercise-grid"]')
}
function diet() {
  return wrapper.get('[data-testid="diet-grid"]')
}

function rowCells(name: string) {
  return wrapper.findAll(`[role="grid"] button[aria-label^="${name},"]`)
}

/** Lets Reka's queued work (focus-outside checks, presence, nextTick chains) settle. */
async function settle(): Promise<void> {
  for (let i = 0; i < 4; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

/** The open ConfirmDialog, by role; Reka renders it in a portal on document.body. */
function confirmation(): DOMWrapper<HTMLElement> | null {
  const el = document.querySelector<HTMLElement>('[role="alertdialog"]')
  return el ? new DOMWrapper(el) : null
}

/** Answer the open ConfirmDialog with the button of this name ("Cancel", "Remove"…). */
async function answer(name: string): Promise<void> {
  await confirmation()!
    .findAll('button')
    .find((b) => b.text() === name)!
    .trigger('click')
  await settle()
}

/** The week band's Menu, which opens the sidebar and takes focus back from its pages (K369). */
function bandMenu() {
  return wrapper.get('[data-testid="band-sidebar-toggle"]')
}
/**
 * The whole document: an item's page and the new item page are in the PageDialog (K319), which
 * Reka teleports to <body>, out of the wrapper.
 */
function doc(): DOMWrapper<Element> {
  return new DOMWrapper(document.body)
}

/**
 * Closes the PageDialog as a person does: its × where it has one, else Escape, since an item's page
 * and the new item page have no × on a laptop (K319, K404).
 */
async function closeSheet(): Promise<void> {
  const close = doc().find('[data-slot="page-dialog"] button[aria-label="Close"]')
  if (close.exists()) await close.trigger('click')
  else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await settle()
}

/** Back from the Settings page to the week, as its link goes. */
async function backToWeek(): Promise<void> {
  location.hash = '#/'
  await settle()
}

/**
 * Opens the Settings page from the bar, coming back to the week first if it is already open, then
 * presses the tab named, if any (K119): the page opens on Appearance.
 */
async function openSettings(tab?: SettingsTab): Promise<void> {
  if (location.hash.startsWith('#/settings')) await backToWeek()
  await pickInSidebar('sidebar-settings')
  await settle()
  if (!tab) return
  await doc().get(`[data-testid="settings-tab-${tab}"]`).trigger('mousedown')
  await settle()
}

/** The Settings page (#/settings). */
const PANEL = '[data-testid="settings-page"]'

/**
 * Saves settings without changing them, as one more exercise a day and then one fewer in Edit plan
 * would. Through the store, so a page that is open (Settings, with an import waiting) stays open.
 */
async function saveSettings(): Promise<void> {
  // A tick apart, as two presses are: the sync store sees the change, not just its net result.
  usePlannerStore().setDailyGoal(false)
  await nextTick()
  usePlannerStore().setDailyGoal(true)
  await nextTick()
}

/** A daily target as Edit plan's Stepper on its section's title line shows it (K56). */
function target(testid: 'exercise-a-day' | 'diet-a-day'): string | undefined {
  return wrapper.get(`[data-testid="${testid}"] [role="spinbutton"]`).attributes('aria-valuenow')
}

/**
 * Opens an item's page and presses its foot's Remove (K120, K332: the one way off the week), leaving the
 * question open.
 */
async function askRemove(section: string, id: string): Promise<void> {
  location.hash = `#/item/${section}/${id}`
  await settle()
  await doc().get('[data-testid="item-remove-button"]').trigger('click')
  await settle()
}

/** Add for `tracker`: its screen on show and the A key, as the sidebar's Add does (K318, K369). */
async function openAdd(tracker = 'exercise') {
  showScreen(tracker)
  await flushPromises()
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }))
  await settle()
  doc().get('[data-testid="new-item-page"]')
  // The page's PageDialog: on a laptop its kind and name are in the modal's head (K330).
  return doc().get('[data-slot="page-dialog"]')
}

/** Adds the item on the new item page, as Enter in its name does, and goes back to the week. */
async function submit(page: Omit<DOMWrapper<Element>, 'exists'>): Promise<void> {
  await page.get('[data-testid="item-name-field"]').trigger('keydown', { key: 'Enter' })
  await settle()
  await closeSheet()
}

describe('App', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('renders the week label, the default rows and the reps chips', () => {
    mountApp()
    expect(wrapper.find('h1').text()).toBe('19–25 October')
    expect(
      ex()
        .findAll('[data-testid="item-name"]')
        .map((n) => n.text()),
    ).toEqual(['Push-ups', 'Pull-ups', 'Squats', 'Back extensions', 'Kettlebell halos'])
    const chips = wrapper.findAll('[data-testid="item-detail"]').map((c) => c.text())
    expect(chips[0]).toBe('10 reps a set')
    expect(chips[4]).toBe('8 each side')
  })

  it('marks today’s column in the header and the cells', () => {
    mountApp()
    const heads = ex().findAll('[data-testid="day-head"]')
    expect(heads.map((h) => h.attributes('data-today') === 'true')).toEqual([
      false,
      false,
      false,
      false,
      true,
      false,
      false,
    ])
    expect(rowCells('Squats')[4]!.element.parentElement!.getAttribute('data-today')).toBe('true')
  })

  it('steps a cell through its marks with aria-pressed, every mark counting in the totals', async () => {
    mountApp()
    const cell = rowCells('Push-ups')[1]!
    expect(cell.attributes('aria-pressed')).toBe('false')
    for (const mark of MARKS.filter((m) => markDrawing(m) !== 'solid')) {
      await cell.trigger('click')
      expect(cell.attributes('aria-pressed')).toBe('true')
      expect(cell.find(`[data-mark="${markKind(mark)}"]`).exists()).toBe(true)
      expect(cell.find(`[data-drawing="${markDrawing(mark)}"]`).exists()).toBe(true)
      expect(exTotal(0)).toBe('1 of 4')
    }
    await cell.trigger('click')
    expect(cell.attributes('aria-pressed')).toBe('false')
    expect(exTotal(0)).toBe('0 of 4')
  })

  it('marks a food yes, then no, then clears it (K424)', async () => {
    mountApp()
    const cell = rowCells('Fish')[0]!
    for (const [mark, word] of [
      ['great', 'yes'],
      ['missed', 'no'],
    ]) {
      await cell.trigger('click')
      expect(cell.find(`[data-mark="${mark}"]`).exists()).toBe(true)
      expect(cell.find('[data-slot="day-mark-symbol"]').attributes('data-stamped')).toBe('true')
      expect(cell.attributes('aria-label')).toMatch(new RegExp(`, ${word}$`))
    }
    await cell.trigger('click')
    expect(cell.attributes('aria-pressed')).toBe('false')
  })

  it('reaches a food’s goal once it is set lower on its page', async () => {
    await mountConfig()
    await rowCells('Nuts')[0]!.trigger('click')
    expect(foodTotal(3)).toBe('1 of 3')
    location.hash = '#/item/diet/nuts'
    await settle()
    await doc().get('[data-testid="item-page"]').get('input[data-field="target"]').setValue('1')
    await backToWeek()
    expect(foodTotal(3)).toBe('1 of 1')
  })

  it('gives Edit plan rows no Stepper and no Edit button: the name opens the page (K104)', async () => {
    await mountConfig()
    expect(
      wrapper.find('[data-testid="exercise-grid"] [role="rowheader"] [role="spinbutton"]').exists(),
    ).toBe(false)
    expect(
      wrapper.find('[data-testid="diet-grid"] [role="rowheader"] [role="spinbutton"]').exists(),
    ).toBe(false)
    // The grid's one Stepper is the daily target, in its corner (K350).
    expect(wrapper.findAll('[data-testid="exercise-grid"] [role="spinbutton"]')).toHaveLength(1)
    wrapper.get('[data-testid="exercise-grid"] [data-testid="exercise-a-day"]')
    expect(wrapper.find('button[aria-label^="Edit "]').exists()).toBe(false)
  })

  it('draws the marks in the set chosen in Settings, and the device remembers it', async () => {
    mountApp()
    const cell = () => rowCells('Squats')[0]!
    await cell().trigger('click')
    expect(cell().find('[data-slot="day-mark-stroke"]').attributes('data-drawing')).toBe('zigzag')
    await openSettings()
    const rows = () => doc().get(PANEL).get('[role="radiogroup"]').findAll('[role="radio"]')
    expect(rows().map((r) => r.text())).toEqual([
      'Squiggles',
      'Filled in',
      'Ticks',
      'Stamped ticks',
      'Faces',
      'Stamped faces',
    ])
    expect(rows().map((r) => r.attributes('aria-checked'))[0]).toBe('true')
    // Each row shows its set's three marks, as pictures rather than buttons.
    expect(rows()[4]!.findAll('[data-testid="mark-set-sample"]')).toHaveLength(3)
    expect(rows()[4]!.find('button').exists()).toBe(false)
    // Filled in draws the same stored mark solid (K141).
    await rows()[1]!.trigger('click')
    expect(JSON.parse(localStorage.getItem('tracker-settings-v1')!)).toMatchObject({
      markSet: 'filled',
    })
    await backToWeek()
    expect(cell().get('[data-slot="day-mark-stroke"]').attributes('data-drawing')).toBe('solid')
    await openSettings()
    await rows()[4]!.trigger('click')
    expect(JSON.parse(localStorage.getItem('tracker-settings-v1')!)).toMatchObject({
      markSet: 'faces',
    })
    await backToWeek()
    expect(cell().get('[data-slot="day-mark-symbol"]').attributes('data-set')).toBe('faces')
    // The stored mark is unchanged; a press steps the kinds once (K21).
    expect(cell().attributes('aria-label')).not.toContain('partly done')
    await cell().trigger('click')
    expect(cell().attributes('aria-label')).toContain('partly done')
  })

  it('navigates weeks and returns to this week', async () => {
    mountApp()
    const thisWeek = () => wrapper.findAll('button').find((b) => b.text() === 'View current week')
    // "View current week" shows only while another week is on screen (Header card, K130).
    expect(thisWeek()).toBeUndefined()
    expect(wrapper.get('[data-testid="week-label"]').text()).toBe('19–25 October')
    await wrapper.get('button[aria-label="Previous week"]').trigger('click')
    expect(wrapper.find('h1').text()).toBe('12–18 October')
    expect(wrapper.get('[data-testid="week-label"]').text()).toBe('12–18 October')
    await wrapper.get('button[aria-label="Next week"]').trigger('click')
    await wrapper.get('button[aria-label="Next week"]').trigger('click')
    expect(wrapper.find('h1').text()).toBe('26 Oct – 1 Nov')
    expect(wrapper.get('[data-testid="week-label"]').text()).toBe('26 Oct – 1 Nov')
    await thisWeek()!.trigger('click')
    expect(wrapper.find('h1').text()).toBe('19–25 October')
    expect(thisWeek()).toBeUndefined()
  })

  it('goes to the next week on a swipe left and the previous on a swipe right (K231)', async () => {
    mountApp()
    const label = () => wrapper.get('[data-testid="week-label"]').text()
    const swipe = async (x0: number, x1: number) => {
      for (const [type, x, touches] of [
        ['touchstart', x0, 1],
        ['touchend', x1, 0],
      ] as const) {
        const event = new Event(type, { bubbles: true })
        const point = { clientX: x, clientY: 400 }
        Object.defineProperty(event, 'touches', { value: touches ? [point] : [] })
        Object.defineProperty(event, 'changedTouches', { value: [point] })
        wrapper.get('main').element.dispatchEvent(event)
      }
      await nextTick()
    }
    await swipe(300, 100)
    expect(label()).toBe('26 Oct – 1 Nov')
    await swipe(100, 300)
    await swipe(100, 300)
    expect(label()).toBe('12–18 October')
  })

  it('on a phone, scrolls the strip of days for the arrows and does nothing on a swipe (K252)', async () => {
    Element.prototype.scrollTo = (() => {}) as Element['scrollTo']
    try {
      mountApp()
      const store = usePlannerStore()
      store.stripScreen = true
      await nextTick()
      const grid = wrapper.get('table[role="grid"]')
      expect(grid.attributes('data-strip')).toBe('')
      expect(grid.attributes('data-days')).toBe(String(store.days.length))
      const label = () => wrapper.get('[data-testid="week-label"]').text()
      expect(label()).toBe('19–25 October')
      const swipe = (x0: number, x1: number) => {
        for (const [type, x, touches] of [
          ['touchstart', x0, 1],
          ['touchend', x1, 0],
        ] as const) {
          const event = new Event(type, { bubbles: true })
          const point = { clientX: x, clientY: 400 }
          Object.defineProperty(event, 'touches', { value: touches ? [point] : [] })
          Object.defineProperty(event, 'changedTouches', { value: [point] })
          wrapper.get('main').element.dispatchEvent(event)
        }
      }
      swipe(300, 100)
      swipe(100, 300)
      expect(store.stripMove.n).toBe(0)
      await wrapper.get('button[aria-label="Previous week"]').trigger('click')
      expect(store.stripMove).toEqual({ by: -7, n: 1 })
      expect(store.weekOffset).toBe(0)
      // The strip says where it rests, and the title follows.
      grid.element.dispatchEvent(new Event('scroll'))
      store.setStripRest(store.days.at(-8)!.key)
      await nextTick()
      expect(label()).toBe('12–18 October')
    } finally {
      delete (Element.prototype as Partial<Element>).scrollTo
    }
  })

  it('removes an exercise from its page only after confirmation, outside Edit plan too (K120)', async () => {
    mountApp()
    await askRemove('exercise', 'sq')
    expect(confirmation()!.get('h2').text()).toBe('Remove Squats?')
    expect(confirmation()!.text()).toContain(
      'This removes it from this week on. Earlier weeks keep it.',
    )
    await answer('Cancel')
    expect(confirmation()).toBeNull()
    expect(doc().find('[data-testid="item-page"]').exists()).toBe(true)
    expect(trackerView('exercise').items.map((e) => e.name)).toContain('Squats')
    await doc().get('[data-testid="item-remove-button"]').trigger('click')
    await settle()
    await answer('Remove')
    await settle()
    // Back on the week, without the row.
    expect(doc().find('[data-testid="item-page"]').exists()).toBe(false)
    expect(rowCells('Pull-ups')).toHaveLength(7)
    expect(rowCells('Squats')).toHaveLength(0)
  })

  it('prints via window.print from the sidebar’s Print…', async () => {
    mountApp()
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    await pickInSidebar('sidebar-print')
    expect(print).toHaveBeenCalledOnce()
  })

  it('refreshes today when the tab becomes visible again', () => {
    mountApp()
    const store = usePlannerStore()
    vi.setSystemTime(new Date(2026, 9, 24, 0, 5))
    document.dispatchEvent(new Event('visibilitychange'))
    expect(store.days.findIndex((d) => d.isToday)).toBe(5)
  })

  it('moves today at midnight in a tab that stays visible', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(NOW)
    mountApp()
    const store = usePlannerStore()
    vi.setSystemTime(new Date(2026, 9, 24, 0, 0, 30))
    vi.advanceTimersByTime(60_000)
    expect(store.days.findIndex((d) => d.isToday)).toBe(5)
  })

  it('adopts changes another tab writes to the cache', async () => {
    mountApp()
    const other = emptyState()
    other.sections.exercise.plans = {
      '2026-10-19': [{ id: 'a', name: 'From other tab', reps: 5, target: 2 }],
    }
    other.sections.exercise.log = {
      '2026-10-19': { a: ['great', null, null, null, null, null, null] },
    }
    otherTabWrites(other)
    await wrapper.vm.$nextTick()
    expect(
      ex()
        .findAll('[data-testid="item-name"]')
        .map((n) => n.text()),
    ).toEqual(['From other tab'])
    expect(exTotal(0)).toMatch(/^1 of \d+$/)
  })
})

/** Another tab saved `state` to alice's cache. */
function otherTabWrites(state: SyncState): void {
  const key = CACHE_PREFIX + USER
  localStorage.setItem(key, JSON.stringify(state))
  window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }))
}

describe('the addresses that name a tracker (K123, K124)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
  })
  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
    history.replaceState(null, '', '/')
  })

  /** A cache with one tracker of the account's own beside the first three. */
  function withUpperBody(): SyncState {
    const state = emptyState()
    state.trackers.push({
      id: 'xup',
      name: 'Upper body',
      kind: 'strength',
      position: 3,
      dailyTarget: 3,
      startWeek: null,
      endWeek: null,
      rev: 1,
    })
    state.sections.xup = {
      plans: { '2026-10-19': [{ id: 'dips', name: 'Dips', reps: 8, target: 3 }] },
      log: {},
      details: {},
      revs: { '2026-10-19': 1 },
      detailRevs: {},
    }
    return state
  }

  it('opens the week for a new item address naming no tracker the account has', async () => {
    history.replaceState(null, '', '/#/new/xnope')
    mountApp()
    await settle()
    expect(doc().find('[data-testid="new-item-page"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="exercise-grid"]').exists()).toBe(true)
    expect(location.hash).toBe('')
  })

  it('opens an item’s page and the new item page of a tracker the account made', async () => {
    history.replaceState(null, '', '/#/item/xup/dips')
    const cache = withUpperBody()
    mountApp(cache)
    // The server has it too, as the cache says.
    const a = api.accounts.get(USER)!
    a.trackers.push(cache.trackers[3]!)
    a.plans.xup = { '2026-10-19': { items: cache.sections.xup!.plans['2026-10-19']!, rev: 1 } }
    await settle()
    expect(doc().get('[data-slot="page-dialog"]').get('h1').text()).toBe('Dips')
    location.hash = '#/new/xup'
    await settle()
    doc().get('[data-testid="new-item-page"]')
    const page = doc().get('[data-slot="page-dialog"]')
    expect(page.get('[data-testid="item-type"]').text()).toBe('New exercise')
    await typeTitle(page.get('[data-testid="item-name-field"]'), 'Rows')
    await submit(page)
    // Back on the week, outside Edit plan: there is no Add button to take focus.
    expect(location.hash).toBe('#/')
    expect(doc().find('[data-testid="new-item-page"]').exists()).toBe(false)
    expect(
      useTrackersStore()
        .itemsOf('xup')
        .map((it) => it.name),
    ).toEqual(['Rows', 'Dips'])
  })

  it('goes back once, however often a dialog is closed before the address changes', async () => {
    mountApp()
    await settle()
    location.hash = '#/new-tracker'
    await settle()
    const back = vi.spyOn(history, 'back').mockImplementation(() => {})
    const close = doc().get('[data-slot="page-dialog"] [aria-label="Close"]')
    await close.trigger('click')
    await close.trigger('click')
    expect(back).toHaveBeenCalledTimes(1)
    back.mockRestore()
  })

  it('opens New tracker at its address as a modal over the week on a laptop (K124, K322)', async () => {
    history.replaceState(null, '', '/#/new-tracker')
    mountApp()
    await settle()
    expect(location.hash).toBe('#/new-tracker')
    const modal = doc().get('[data-slot="page-dialog"]')
    expect(modal.find('[data-testid="new-tracker-page"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="exercise-grid"]').exists()).toBe(true)
    // × goes to the week, the address with it.
    await closeSheet()
    expect(doc().find('[data-testid="new-tracker-page"]').exists()).toBe(false)
    expect(location.hash).not.toContain('new-tracker')
  })
})

describe('an item’s page (#/item/<section>/<id>, F7)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
  })
  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const PAGE = '[data-testid="item-page"]'
  /** The page's PageDialog: on a laptop, its name is in the modal's head (K330). */
  const DIALOG = '[data-slot="page-dialog"]'
  /** A row's name link, in the exercise or food grid. */
  function nameLink(name: string, grid = ex()) {
    return grid.findAll('[data-testid="item-name"]').find((n) => n.text() === name)!
  }
  /** Press a name, as a person does: the browser follows its link. */
  async function openItem(name: string, grid = ex()): Promise<void> {
    const a = nameLink(name, grid).element as HTMLAnchorElement
    a.focus()
    location.hash = a.getAttribute('href')!
    await settle()
  }
  /** Press the modal's × (K319). */
  async function back(): Promise<void> {
    await closeSheet()
  }

  it('makes each name a link to its item’s page, in both grids and in Edit plan', async () => {
    mountApp()
    const link = nameLink('Squats')
    expect(link.element.tagName).toBe('A')
    expect(link.attributes('href')).toBe('#/item/exercise/sq')
    expect(nameLink('Fish', diet()).attributes('href')).toBe('#/item/diet/fish')
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    // Edit plan keeps the link, the one way to the page: there is no pencil (K104).
    expect(nameLink('Squats').attributes('href')).toBe('#/item/exercise/sq')
    expect(ex().find('button[aria-label="Edit Squats"]').exists()).toBe(false)
  })

  it('opens in the PageDialog over the week, which stays with its screens, focus on its name (K319)', async () => {
    mountApp()
    expect(document.documentElement.classList.contains('planner-screens')).toBe(true)
    await openItem('Squats')
    expect(location.hash).toBe('#/item/exercise/sq')
    const sheet = doc().get('[data-slot="page-dialog"]')
    expect(sheet.attributes('role')).toBe('dialog')
    expect(sheet.attributes('aria-modal')).toBe('true')
    // Named by its kind, the small title in its head; the scrim dims the week behind.
    expect(document.getElementById(sheet.attributes('aria-labelledby')!)!.textContent!.trim()).toBe(
      'Exercise',
    )
    expect(doc().find('[data-slot="page-dialog-scrim"]').exists()).toBe(true)
    sheet.get(PAGE)
    // The compact modal (K330): the name in its head, under the kind, the group after it (K407).
    const head = sheet.get('[data-slot="page-dialog-head"]')
    expect(sheet.attributes('data-compact')).toBe('')
    expect(sheet.attributes('data-section-look')).toBe('tiles')
    expect(head.get('h1').text()).toBe('Squats')
    expect(
      head
        .find('[data-slot="item-name-line"] [data-slot="group-field"][data-place="name"]')
        .exists(),
    ).toBe(true)
    expect(document.activeElement).toBe(head.get('h1').element)
    // No × in the dialog's head on a laptop (K404); Options starts its foot (K385).
    expect(
      sheet
        .get('[data-slot="page-dialog-head"]')
        .findAll('button')
        .map((b) => b.attributes('aria-label') ?? b.text()),
    ).toEqual([])
    expect(sheet.get('[data-slot="page-dialog-foot"] button').text()).toBe('Options')
    expect(wrapper.find('[data-testid="exercise-grid"]').exists()).toBe(true)
    expect(document.documentElement.classList.contains('planner-screens')).toBe(true)
  })

  it('goes back through history to the week, with focus on the item’s name', async () => {
    mountApp()
    const before = history.length
    await openItem('Squats')
    expect(history.length).toBe(before + 1)
    await back()
    expect(doc().find(PAGE).exists()).toBe(false)
    expect(history.length).toBe(before + 1)
    expect(location.hash).toBe('')
    expect(document.activeElement).toBe(nameLink('Squats').element)
    // The browser's own Back from a food's page does the same.
    await openItem('Fish', diet())
    history.back()
    await settle()
    expect(document.activeElement).toBe(nameLink('Fish', diet()).element)
  })

  it('opens straight from its address, and Back replaces it with the week', async () => {
    history.replaceState(null, '', '/#/item/exercise/pl')
    mountApp()
    await settle()
    expect(doc().get(DIALOG).get('h1').text()).toBe('Pull-ups')
    const back = vi.spyOn(history, 'back')
    await closeSheet()
    expect(back).not.toHaveBeenCalled()
    expect(location.hash).toBe('#/')
    expect(document.activeElement).toBe(nameLink('Pull-ups').element)
  })

  it('opens the week for an address that names no item, dropping it', async () => {
    for (const hash of ['#/item/exercise/nope', '#/item/food/sq', '#/item/exercise/%E0%A4%A']) {
      history.replaceState(null, '', `/${hash}`)
      mountApp()
      await settle()
      expect(doc().find(PAGE).exists()).toBe(false)
      expect(wrapper.find('[data-testid="exercise-grid"]').exists()).toBe(true)
      expect(location.hash).toBe('')
      wrapper.unmount()
    }
    // Typed into a running tab, too.
    mountApp()
    location.hash = '#/item/diet/nope'
    await settle()
    expect(location.hash).toBe('')
    location.hash = '#/item/nope'
    await settle()
    expect(location.hash).toBe('')
    expect(wrapper.find('[data-testid="exercise-grid"]').exists()).toBe(true)
  })

  it('opens an old address for an item no longer in the week, with its latest plan', async () => {
    const state = emptyState()
    state.sections.exercise.plans = {
      '2026-10-12': [{ id: 'ks', name: 'Kettlebell swings', reps: 15, target: 3, perSide: false }],
      '2026-10-19': [],
    }
    history.replaceState(null, '', '/#/item/exercise/ks')
    mountApp(state)
    // The server holds the same plans, so its reply keeps them.
    for (const [week, items] of Object.entries(state.sections.exercise.plans))
      api.accounts.get(USER)!.plans.exercise[week] = { items, rev: 1 }
    await settle()
    expect(doc().get(DIALOG).get('h1').text()).toBe('Kettlebell swings')
    expect(doc().get(PAGE).text()).toContain('Latest plan')
  })

  it('waits for the data before saying an item isn’t there', async () => {
    api = signedIn()
    localStorage.removeItem(CACHE_PREFIX + USER)
    history.replaceState(null, '', '/#/item/exercise/sq')
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
    expect(doc().find(PAGE).exists()).toBe(false)
    expect(location.hash).toBe('#/item/exercise/sq')
    await flushPromises()
    await settle()
    expect(doc().get(DIALOG).get('h1').text()).toBe('Squats')
  })

  it('drops the address when signing out on the page', async () => {
    mountApp()
    await openItem('Squats')
    await useSessionStore().logout()
    await flushPromises()
    expect(location.hash).toBe('')
    expect(doc().find(PAGE).exists()).toBe(false)
  })

  it('goes back to the week when another tab removes the item from every plan', async () => {
    mountApp()
    await openItem('Squats')
    trackerView('exercise').plans = { '2026-10-19': [] }
    await settle()
    expect(location.hash).toBe('')
    expect(doc().find(PAGE).exists()).toBe(false)
  })

  /**
   * Mount with Squats noted "Old", with "Rack" for its equipment, since a plan from 5 October:
   * every week shows them (D3) until an edit gives a week its own.
   */
  function mountNoted(): void {
    const state = emptyState()
    state.sections.exercise.plans = { '2026-10-05': defaultExercises() }
    const old = { notes: 'Old', fields: { equipment: 'Rack' } }
    state.sections.exercise.details = { sq: { '2026-10-05': old } }
    mountApp(state)
    const account = api.accounts.get(USER)!
    account.plans.exercise['2026-10-05'] = { items: defaultExercises(), rev: 1 }
    account.details.exercise.sq = { '2026-10-05': { doc: old, rev: 1 } }
  }
  const note = () =>
    ex()
      .findAll('[role="rowheader"]')
      .find((r) => r.text().startsWith('Squats'))!
      .get('[data-testid="item-note"]')
  const prev = () => wrapper.get('button[aria-label="Previous week"]').trigger('click')
  const next = () => wrapper.get('button[aria-label="Next week"]').trigger('click')

  it('shows a note typed on this week’s page on the weeks after it, not the week before', async () => {
    mountNoted()
    await settle()
    expect(note().text()).toBe('Old')
    await openItem('Squats')
    await settle()
    typeNotes(doc().get('[data-testid="item-notes-field"]').element, 'Knees **out**')
    await back()
    expect(note().html()).toContain('<strong>out</strong>')
    await next()
    expect(note().text()).toBe('Knees out')
    await prev()
    await prev()
    expect(note().text()).toBe('Old')
  })

  it('shows a note typed on a week two weeks back on that week only', async () => {
    mountNoted()
    await settle()
    await prev()
    await prev()
    await openItem('Squats')
    expect(doc().get(PAGE).text()).toContain('Plan for the week of 5 October')
    await settle()
    typeNotes(doc().get('[data-testid="item-notes-field"]').element, 'Two weeks back')
    await back()
    expect(note().text()).toBe('Two weeks back')
    await prev()
    expect(note().text()).toBe('Old')
    await next()
    await next()
    expect(note().text()).toBe('Old')
    await next()
    expect(note().text()).toBe('Old')
  })

  it('shows a field typed on this week’s page from later weeks’ pages, not an earlier one’s', async () => {
    mountNoted()
    await settle()
    await openItem('Squats')
    await doc().get('input[data-field="equipment"]').setValue('Barbell')
    await back()
    await next()
    await openItem('Squats')
    expect(doc().get<HTMLInputElement>('input[data-field="equipment"]').element.value).toBe(
      'Barbell',
    )
    expect(doc().get(PAGE).text()).toContain('Plan for the week of 26 October')
    await back()
    await prev()
    await prev()
    await openItem('Squats')
    expect(doc().get<HTMLInputElement>('input[data-field="equipment"]').element.value).toBe('Rack')
  })

  it('shows a plan change in this week’s row', async () => {
    mountApp()
    await openItem('Squats')
    await doc().get('input[data-field="sets"]').setValue('4')
    await back()
    const row = ex()
      .findAll('[role="rowheader"]')
      .find((r) => r.text().startsWith('Squats'))!
    // The change counts from today, Friday, so the chip says it (K287); Squats had no sets before.
    const chips = row.findAll('[data-testid="item-detail"]')
    expect(chips.map((c) => c.get('[aria-hidden="true"]').text())).toEqual([
      '15 reps a set → 4 × 15 from Fri',
    ])
    expect(chips[0]!.get('.sr-only').text()).toBe('15 reps a set, then 4 × 15 from Friday')
  })
})

describe('the Settings page', () => {
  beforeEach(() => {
    localStorage.clear()
  })
  afterEach(() => wrapper?.unmount())

  /** The PageDialog Settings opens in on a laptop (K339). */
  function dialog() {
    return doc().get('[data-slot="page-dialog"]')
  }

  /** A folded screen (a phone, an iPad held upright): Settings and Profile stay pages (K339). */
  const FOLDED =
    'screen and (orientation: portrait) and (width < 1000px), screen and (width < 760px)'
  function fold(): void {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === FOLDED,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  }

  it('opens as a wide dialog over the week, its tabs down the left, and × goes back (K339)', async () => {
    mountApp()
    expect(doc().find(PANEL).exists()).toBe(false)
    await openSettings()
    expect(location.hash).toBe('#/settings')
    // The dialog's head is the title, an h2, and ×; the page's arrow back and h1 are gone.
    expect(dialog().attributes('role')).toBe('dialog')
    expect(dialog().get('h2[data-slot="page-dialog-title"]').text()).toBe('Settings')
    expect(doc().get(PANEL).find('h1').exists()).toBe(false)
    expect(doc().get(PANEL).find('a[aria-label="Back to the week"]').exists()).toBe(false)
    expect(dialog().classes().join(' ')).toContain('calc(var(--u)*1120)')
    expect(dialog().get('[data-slot="page-dialog-body"]').attributes('data-split')).toBe('')
    // A tab per section (K119), upright and named Settings, Appearance open and focused.
    const list = doc().get(PANEL).get('[role="tablist"]')
    expect(list.attributes('aria-orientation')).toBe('vertical')
    expect(list.attributes('aria-label')).toBe('Settings')
    expect(list.findAll('[role="tab"]').map((t) => t.text())).toEqual([
      'Appearance',
      'Daily goal',
      'Your data',
      'Connections',
      'Labs',
    ])
    expect(document.activeElement).toBe(list.get('[aria-selected="true"]').element)
    expect(
      doc()
        .get(PANEL)
        .findAll('h2')
        .map((h) => h.text()),
    ).toEqual(['Appearance'])
    // The open tab's section scrolls on its own, beside the list.
    expect(doc().get(PANEL).get('[data-slot="page-dialog-part"]').find('section').exists()).toBe(
      true,
    )
    // Week title, Week view, Marks, Rest days and its colour (K218), Press animation, then Theme
    // (K136); the daily targets are set in Edit plan (K56).
    expect(
      doc()
        .get(PANEL)
        .findAll('[data-slot="radio-card-label"], [data-slot="segmented-control-label"]')
        .map((l) => l.text()),
    ).toEqual([
      'Week title',
      'Week view',
      'Marks',
      'Rest days',
      'Rest day colour',
      'Press animation',
      'Theme',
    ])
    expect(doc().get(PANEL).find('[data-slot="stepper"]').exists()).toBe(false)
    // The week stays under the dialog.
    expect(wrapper.find('[data-testid="exercise-grid"]').exists()).toBe(true)
    // The marks' pens are fixed, so there is no ink to choose.
    expect(doc().get(PANEL).find('[role="radiogroup"][aria-label="Ink"]').exists()).toBe(false)
    expect(doc().get(PANEL).text()).not.toContain('Ink')

    await closeSheet()
    expect(doc().find(PANEL).exists()).toBe(false)
    expect(location.hash).toBe('')
    // The sidebar that opened it has gone, so focus goes to Menu.
    expect(document.activeElement).toBe(bandMenu().element)
  })

  it('opens before the account has loaded, offline with nothing cached (F17)', async () => {
    history.replaceState(null, '', '/#/settings/labs')
    api = signedIn()
    localStorage.removeItem(CACHE_PREFIX + USER)
    api.offline = true
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
    await settle()
    expect(wrapper.find('[data-testid="exercise-grid"]').exists()).toBe(false)
    expect(dialog().get('[data-slot="page-dialog-title"]').text()).toBe('Settings')
    expect(doc().get(PANEL).get('[role="tab"][aria-selected="true"]').text()).toBe('Labs')
  })

  it('stays a page when folded: the way back by name, the heading, the tabs in a row (K339, K397)', async () => {
    fold()
    mountApp()
    await openSettings()
    expect(doc().find('[data-slot="page-dialog"]').exists()).toBe(false)
    const heading = wrapper.get(PANEL).get('h1')
    expect(heading.text()).toBe('Settings')
    expect(document.activeElement).toBe(heading.element)
    const list = wrapper.get(PANEL).get('[role="tablist"]')
    expect(list.attributes('aria-orientation')).toBe('horizontal')
    expect(list.attributes('aria-labelledby')).toBe(heading.attributes('id'))
    // The week is off screen, and the bar with it.
    expect(wrapper.find('[data-testid="exercise-grid"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="edit-plan-button"]').exists()).toBe(false)
    expect(wrapper.get(PANEL).get('a[href="#/"]').attributes('aria-label')).toBe('Back to Strength')
    await backToWeek()
    expect(wrapper.find(PANEL).exists()).toBe(false)
    expect(document.activeElement).toBe(bandMenu().element)
  })

  it('opens straight from a #/settings address, over the week', async () => {
    history.replaceState(null, '', '/#/settings')
    mountApp()
    await settle()
    expect(dialog().get('[data-slot="page-dialog-title"]').text()).toBe('Settings')
    expect(doc().get(PANEL).get('[role="tab"][aria-selected="true"]').text()).toBe('Appearance')
    expect(wrapper.find('[data-testid="exercise-grid"]').exists()).toBe(true)
  })

  it('returns focus after S to what had it, and Esc closes the dialog', async () => {
    mountApp()
    await settle()
    const box = wrapper.get('button[aria-label^="Push-ups,"]')
    ;(box.element as HTMLElement).focus()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }))
    await settle()
    expect(location.hash).toBe('#/settings')
    expect(doc().find('[data-slot="page-dialog"]').exists()).toBe(true)
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
    await settle()
    expect(doc().find(PANEL).exists()).toBe(false)
    expect(document.activeElement).toBe(box.element)
  })

  /** The open tab's name, and the headings of the sections on screen. */
  function shownTab(): [string, string[]] {
    const page = doc().get(PANEL)
    return [
      page.get('[role="tab"][aria-selected="true"]').text(),
      page.findAll('h2').map((h) => h.text()),
    ]
  }

  it.each([
    ['appearance', 'Appearance'],
    ['daily-goal', 'Daily goal'],
    ['data', 'Your data'],
    ['connections', 'Connections'],
  ])('opens the %s tab straight from its address (K119)', async (tab, name) => {
    history.replaceState(null, '', `/#/settings/${tab}`)
    mountApp()
    await settle()
    expect(shownTab()).toEqual([name, [name]])
    expect(location.hash).toBe(`#/settings/${tab}`)
  })

  it('writes the chosen tab’s address in place, so a reload keeps it (K119)', async () => {
    mountApp()
    await openSettings()
    const entries = history.length
    const page = doc().get(PANEL)
    for (const [tab, name] of [
      ['daily-goal', 'Daily goal'],
      ['data', 'Your data'],
      ['connections', 'Connections'],
      ['appearance', 'Appearance'],
    ] as const) {
      await page.get(`[data-testid="settings-tab-${tab}"]`).trigger('mousedown')
      await settle()
      expect(shownTab()).toEqual([name, [name]])
      expect(location.hash).toBe(`#/settings/${tab}`)
    }
    // Replaced, never pushed: the browser's Back still leaves the dialog.
    expect(history.length).toBe(entries)
    // Focus stays on the tab pressed: the dialog isn't opened again.
    expect(document.activeElement).toBe(page.get('[role="tab"][aria-selected="true"]').element)

    await page.get('[data-testid="settings-tab-connections"]').trigger('mousedown')
    await settle()
    wrapper.unmount()
    mountApp()
    await settle()
    expect(shownTab()).toEqual(['Connections', ['Connections']])
  })

  it('follows the address from one tab to another, and back to the first', async () => {
    mountApp()
    await openSettings()
    location.hash = '#/settings/data'
    await settle()
    expect(shownTab()).toEqual(['Your data', ['Your data']])
    location.hash = '#/settings'
    await settle()
    expect(shownTab()).toEqual(['Appearance', ['Appearance']])
  })

  it('returns focus to Menu from any tab', async () => {
    mountApp()
    await openSettings('connections')
    expect(location.hash).toBe('#/settings/connections')
    await backToWeek()
    expect(doc().find(PANEL).exists()).toBe(false)
    expect(document.activeElement).toBe(bandMenu().element)
    // The sidebar opens Settings on its first tab again.
    await openSettings()
    expect(location.hash).toBe('#/settings')
    expect(shownTab()).toEqual(['Appearance', ['Appearance']])
  })

  /** Mount signed in to the visitor demo, as a guest. */
  function mountGuest(): void {
    api = signedInGuest().api
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  }

  it('has no Connections tab and no Import for a guest, who gets no tokens or import', async () => {
    mountGuest()
    await settle()
    await openSettings()
    expect(
      doc()
        .get(PANEL)
        .findAll('[role="tab"]')
        .map((t) => t.text()),
    ).toEqual(['Appearance', 'Daily goal', 'Your data', 'Labs'])
    await openSettings('data')
    const page = doc().get(PANEL)
    expect(page.findAll('button').map((b) => b.text())).toContain('Export')
    expect(page.findAll('button').map((b) => b.text())).not.toContain('Import…')
    expect(page.find('[data-testid="import-file"]').exists()).toBe(false)
    expect(page.text()).not.toContain('Import adds')
  })

  it('opens the first tab for a guest at the Connections address', async () => {
    history.replaceState(null, '', '/#/settings/connections')
    mountGuest()
    await settle()
    expect(shownTab()).toEqual(['Appearance', ['Appearance']])
    expect(wrapper.find('[data-testid="settings-tab-connections"]').exists()).toBe(false)
  })

  it('opens the week for a tab Settings doesn’t have', async () => {
    history.replaceState(null, '', '/#/settings/goals')
    mountApp()
    await settle()
    expect(doc().find(PANEL).exists()).toBe(false)
    expect(wrapper.find('[data-testid="exercise-grid"]').exists()).toBe(true)
  })

  /** Mount with these settings saved on the server as well as cached, so loading keeps them. */
  function mountWithSettings(settings: PortableSettings): void {
    api = signedIn({ ...emptyState(), settings })
    api.accounts.get(USER)!.settings = settings
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  }

  it('keeps a saved accent as it is, though nothing shows it any more', async () => {
    mountWithSettings({ accent: '#ff9f0a', dailyPick: 3, foodPick: 2, goals: '', limits: '' })
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    await wrapper.get('button[aria-label="More exercises a day"]').trigger('click')
    await settle()
    expect(usePlannerStore().accent).toBe('#ff9f0a')
    expect(api.accounts.get(USER)!.settings).toEqual({
      accent: '#ff9f0a',
      dailyPick: 4,
      foodPick: 2,
      goals: '',
      limits: '',
    })
    expect(document.documentElement.style.getPropertyValue('--user-pen-light')).toBe('')
  })
})

describe('the connect link (#/connect/<id>), a link route', () => {
  beforeEach(() => {
    localStorage.clear()
  })
  afterEach(() => wrapper?.unmount())

  /** As a link opened in a running tab: one hashchange. */
  async function go(hash: string): Promise<void> {
    history.replaceState(null, '', `/${hash}`)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    await settle()
  }

  it('shows the consent screen over the week while signed in, and leads back to it', async () => {
    mountApp()
    api.addRequest('req1')
    await settle()
    expect(wrapper.find('[data-testid="exercise-grid"]').exists()).toBe(true)
    await go('#/connect/req1')
    expect(wrapper.get('h1').text()).toBe('Connect Claude')
    expect(wrapper.find('[data-testid="exercise-grid"]').exists()).toBe(false)
    expect(wrapper.find('[data-slot="bar"]').exists()).toBe(false)
    expect(document.documentElement.classList.contains('planner-screens')).toBe(false)
    await go('#/connect/used')
    expect(wrapper.get('h1').text()).toBe('This link has expired')
    await wrapper
      .findAll('a')
      .find((a) => a.text() === 'Go to the week')!
      .trigger('click')
    await settle()
    expect(wrapper.find('[data-testid="exercise-grid"]').exists()).toBe(true)
  })

  it('takes only an id the API could have made', async () => {
    mountApp()
    await go('#/connect/a%20b')
    expect(wrapper.find('[data-testid="connect-page"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="exercise-grid"]').exists()).toBe(true)
  })
})

describe('export and import', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
  })
  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const EXPORT = {
    format: 'fitness-planner-export',
    version: 1,
    exercise: {
      plans: {
        '2026-10-12': [{ id: 'sq', name: 'Squats', reps: 15, target: 4 }],
        '2026-10-19': [{ id: 'sq', name: 'Squats', reps: 15, target: 4 }],
      },
      // A version 1 file, as an export from before marks had kinds: a done day is `true`.
      log: { '2026-10-19': { sq: [true, true, false, false, false, false, false] } },
    },
    diet: {
      plans: { '2026-10-19': [{ id: 'eggs', name: 'Eggs', target: 2 }] },
      log: { '2026-10-19': { eggs: [false, false, true, false, false, false, false] } },
    },
    settings: { accent: '#bf5af2', dailyPick: 2, foodPick: 4 },
  }

  function button(name: string) {
    return doc()
      .findAll('button')
      .find((b) => b.text() === name)!
  }

  /** jsdom cannot open a file picker; hand the input a file and fire `change`. */
  async function choose(file: File): Promise<void> {
    const input = doc().get('[data-testid="import-file"]')
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await flushPromises()
  }

  function jsonFile(data: unknown): File {
    return new File([JSON.stringify(data)], 'export.json', { type: 'application/json' })
  }

  it('exports the plans, ticks and settings as a dated JSON file', async () => {
    let blob: Blob | undefined
    URL.createObjectURL = vi.fn<(b: Blob) => string>((b) => {
      blob = b
      return 'blob:x'
    })
    URL.revokeObjectURL = vi.fn<(url: string) => void>()
    mountApp()
    await rowCells('Squats')[2]!.trigger('click')
    await rowCells('Squats')[3]!.trigger('click')
    await rowCells('Squats')[3]!.trigger('click')
    await openSettings('data')
    // Once Settings is open: the sidebar's Settings is a link, which a press follows.
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await button('Export').trigger('click')
    // Export reads Ask's conversations from the server first.
    await flushPromises()
    expect(click).toHaveBeenCalledOnce()
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('tracker-2026-10-23.json')
    const file = JSON.parse(await blob!.text())
    expect(file).toMatchObject({
      format: 'tracker-export',
      version: 7,
      trackers: [{ id: 'exercise' }, { id: 'cardio' }, { id: 'diet' }],
      settings: { accent: '#30d158', dailyPick: 3, foodPick: 2 },
    })
    expect(file.settings).not.toHaveProperty('theme')
    expect(file.sections.exercise.log['2026-10-19'].sq).toEqual([
      null,
      null,
      'great',
      'partial',
      null,
      null,
      null,
    ])
    expect(file.sections.diet).toEqual({ plans: {}, log: {} })
    expect(file.details.diet).toEqual({})
  })

  it('exports the item pages’ arrangement with the settings (K66)', async () => {
    let blob: Blob | undefined
    URL.createObjectURL = vi.fn<(b: Blob) => string>((b) => {
      blob = b
      return 'blob:x'
    })
    URL.revokeObjectURL = vi.fn<(url: string) => void>()
    mountApp()
    const arranged = {
      order: ['history', 'group', 'notes', 'details', 'plan'],
      hidden: ['details'],
    }
    usePlannerStore().setArrangement('strength', {
      order: ['history', 'group', 'notes', 'details', 'plan'],
      hidden: ['details'],
    })
    await openSettings('data')
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await button('Export').trigger('click')
    // Export reads the server's export for Ask's history first.
    await flushPromises()
    const file = JSON.parse(await blob!.text())
    expect(file.settings).toEqual({
      accent: '#30d158',
      dailyPick: 3,
      foodPick: 2,
      goals: '',
      limits: '',
      itemSections: { strength: arranged },
    })
  })

  it('opens the file picker from Import…', async () => {
    mountApp()
    await openSettings('data')
    const picker = vi.spyOn(
      doc().get('[data-testid="import-file"]').element as HTMLInputElement,
      'click',
    )
    await button('Import…').trigger('click')
    expect(picker).toHaveBeenCalledOnce()
  })

  it('summarises what a file adds, then merges it on Import', async () => {
    mountApp()
    await rowCells('Push-ups')[4]!.trigger('click')
    await openSettings('data')
    await saveSettings()
    await choose(jsonFile(EXPORT))
    // The tick gave this week its own plan, so only last week's exercise plan and this week's food
    // plan are new. Settings are saved here, so the file's accent and daily pick don't apply.
    expect(doc().get('[data-testid="import-summary"]').text()).toBe(
      'Adds two weekly plans and three marked days. Existing plans and marks stay as they are.',
    )
    expect(trackerView('exercise').isDone('sq', 0)).toBe(false)

    await button('Import').trigger('click')
    await flushPromises()
    expect(doc().get('[role="status"]').text()).toBe('Imported.')
    expect(doc().find('[data-testid="import-summary"]').exists()).toBe(false)
    await backToWeek()
    expect(rowCells('Squats')[0]!.attributes('aria-pressed')).toBe('true')
    expect(rowCells('Push-ups')[4]!.attributes('aria-pressed')).toBe('true')
    expect(rowCells('Eggs')[2]!.attributes('aria-pressed')).toBe('true')
    expect(useTrackersStore().dailyTarget('exercise')).toBe(3)
  })

  it('applies the file’s settings when this browser has none saved', async () => {
    mountApp()
    await openSettings('data')
    await choose(jsonFile(EXPORT))
    expect(doc().get('[data-testid="import-summary"]').text()).toBe(
      'Adds three weekly plans and three marked days, plus the exercises and foods a day. Existing plans and marks stay as they are.',
    )
    await button('Import').trigger('click')
    await flushPromises()
    expect(usePlannerStore().accent).toBe(EXPORT.settings.accent)
    await backToWeek()
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(target('exercise-a-day')).toBe('2')
    expect(target('diet-a-day')).toBe('4')
  })

  it('uses the singular for one plan and one tick', async () => {
    mountApp()
    await openSettings('data')
    await saveSettings()
    await choose(
      jsonFile({
        format: 'fitness-planner-export',
        version: 1,
        exercise: {
          plans: { '2026-10-12': [] },
          // A version 1 file: a done day is `true`.
          log: { '2026-10-19': { pu: [true, false, false, false, false, false, false] } },
        },
      }),
    )
    expect(doc().get('[data-testid="import-summary"]').text()).toBe(
      'Adds one weekly plan and one marked day. Existing plans and marks stay as they are.',
    )
  })

  it('keeps the summary true when settings change while it is open', async () => {
    mountApp()
    await openSettings('data')
    await choose(jsonFile(EXPORT))
    expect(doc().get('[data-testid="import-summary"]').text()).toContain('plus the exercises')
    await saveSettings()
    expect(doc().get('[data-testid="import-summary"]').text()).not.toContain('plus the exercises')
    await button('Import').trigger('click')
    await flushPromises()
    expect(useTrackersStore().dailyTarget('exercise')).toBe(3)
  })

  it('says so, and keeps the file, when the server cannot be reached', async () => {
    mountApp()
    await openSettings('data')
    await choose(jsonFile(EXPORT))
    api.offline = true
    await button('Import').trigger('click')
    await flushPromises()
    expect(doc().get('[role="alert"]').text()).toBe(
      'Can’t reach the server, so nothing was imported. Try again when you’re online.',
    )
    expect(doc().find('[data-testid="import-summary"]').exists()).toBe(true)
    api.offline = false
    const before = api.paths('POST /import').length // the attempt made while offline
    const release = api.hold()
    await button('Import').trigger('click')
    await button('Import').trigger('click') // a second press while the first is under way
    release()
    await flushPromises()
    expect(api.paths('POST /import')).toHaveLength(before + 1)
    expect(doc().get('[role="status"]').text()).toBe('Imported.')
  })

  it('says when the account is full', async () => {
    mountApp()
    await openSettings('data')
    await choose(jsonFile(EXPORT))
    api.failNext('POST', '/import', 413, { error: 'quota' })
    await button('Import').trigger('click')
    await flushPromises()
    expect(doc().get('[role="alert"]').text()).toBe(
      'Your account is full, so nothing was imported.',
    )
  })

  it('says when the file is too large', async () => {
    mountApp()
    await openSettings('data')
    await choose(jsonFile(EXPORT))
    api.failNext('POST', '/import', 413, { error: 'too-large' })
    await button('Import').trigger('click')
    await flushPromises()
    expect(doc().get('[role="alert"]').text()).toBe(
      'That file is larger than 6 MB, the most an import can be, so nothing was imported.',
    )
  })

  it('discards the file on Cancel', async () => {
    mountApp()
    await openSettings('data')
    await choose(jsonFile(EXPORT))
    await button('Cancel').trigger('click')
    expect(doc().find('[data-testid="import-summary"]').exists()).toBe(false)
    await backToWeek()
    expect(rowCells('Squats')[0]!.attributes('aria-pressed')).toBe('false')
    expect(localStorage.getItem('tracker-v2')).toBeNull()
  })

  it('says so when the file adds nothing', async () => {
    mountApp()
    await openSettings('data')
    await choose(jsonFile({ format: 'fitness-planner-export', version: 1 }))
    expect(doc().get('[role="status"]').text()).toBe(
      'Nothing new: everything in that file is already here.',
    )
    expect(doc().find('[data-testid="import-summary"]').exists()).toBe(false)
  })

  it('offers a file whose only news is rest days, and imports them (K218)', async () => {
    mountApp()
    await openSettings('data')
    await choose(
      jsonFile({
        format: 'tracker-export',
        version: 7,
        trackers: [],
        sections: { exercise: { plans: {}, log: {}, rest: { '2026-10-19': 0b100 } } },
      }),
    )
    expect(doc().find('[role="status"]').exists()).toBe(false)
    expect(doc().get('[data-testid="import-summary"]').text()).toBe(
      'Adds zero weekly plans and zero marked days, plus one rest day. Existing plans and marks stay as they are.',
    )
    await button('Import').trigger('click')
    await flushPromises()
    expect(doc().get('[data-testid="import-notice"]').text()).toBe('Imported.')
    expect(api.accounts.get(USER)!.rest.exercise).toEqual({ '2026-10-19': 0b100 })
  })

  it.each([
    ['not JSON', new File(['{oops'], 'x.json'), 'That file isn’t a Tracker export.'],
    ['another format', jsonFile({ plans: {} }), 'That file isn’t a Tracker export.'],
    [
      'a newer version',
      jsonFile({ format: 'fitness-planner-export', version: 8 }),
      'That export comes from a newer version of the app. Reload this page, then import it again.',
    ],
  ])('rejects %s with an inline error and changes nothing', async (_, file, message) => {
    mountApp()
    await flushPromises()
    const before = { ...localStorage }
    await openSettings('data')
    await choose(file)
    const alert = doc().get('[role="alert"]')
    expect(alert.text()).toBe(message)
    expect(alert.attributes('data-tone')).toBe('error')
    expect({ ...localStorage }).toEqual(before)
  })

  it('reports a file that cannot be read', async () => {
    mountApp()
    await openSettings('data')
    const file = jsonFile(EXPORT)
    vi.spyOn(file, 'text').mockRejectedValue(new Error('gone'))
    await choose(file)
    expect(doc().get('[role="alert"]').text()).toBe('That file couldn’t be read.')
  })

  it('ignores a change with no file, and clears the outcome when reopened', async () => {
    mountApp()
    await openSettings('data')
    await doc().get('[data-testid="import-file"]').trigger('change')
    await flushPromises()
    expect(doc().find('[role="alert"], [role="status"]').exists()).toBe(false)
    await choose(new File(['{oops'], 'x.json'))
    expect(doc().find('[role="alert"]').exists()).toBe(true)
    await openSettings('data')
    await openSettings('data')
    expect(doc().find('[role="alert"]').exists()).toBe(false)
  })
})

describe('export and import with the sample data', () => {
  // Four weeks of edited plans, ticks and diet over a five-week span, items' details, two trackers
  // of the account's own (one ended), plus non-default settings (fixtures/transfer/sample/).
  // `storage-v7.json` is alice's `-v7` cache, its details by item and week, which moves to the
  // current key at sign-in as it is (no day there has a count, K198), and `export-v7.json` the file
  // it exports. The `-v6` pair is from before details had weeks, one
  // document per item: the cache moves to the current key at sign-in and the file imports, each
  // document at its tracker's first week (D3). `storage.json` and `export.json` are the version 5
  // pair: the file still imports, onto the first three trackers.
  const storage = readFixture<Record<string, unknown>>('sample/storage-v6.json')
  const sample = readFixture<Record<string, unknown>>('sample/export-v6.json')
  const v7Storage = readFixture<Record<string, unknown>>('sample/storage-v7.json')
  const v7Sample = readFixture<Record<string, unknown>>('sample/export-v7.json')
  const v5Storage = readFixture<Record<string, unknown>>('sample/storage.json')
  const v5Sample = readFixture<Record<string, unknown>>('sample/export.json')

  const V6_KEY = OLD_CACHE_PREFIXES.find((p) => p.endsWith('-v6:'))! + USER
  type Section = { plans: unknown; log: unknown; details: unknown }
  type Cache = { trackers: { id: string }[]; sections: Record<string, Section> }
  const cache = storage[V6_KEY] as Cache
  // The version 7 sample is a `-v7` cache, from before counted sets (K198): it moves to the
  // current key at sign-in as it is.
  const V7_KEY = OLD_CACHE_PREFIXES.find((p) => p.endsWith('-v7:'))! + USER
  const v7Cache = v7Storage[V7_KEY] as Cache
  const v5Cache = v5Storage['tracker-cache-v5:alice'] as Record<string, Section>
  const strip = ({ plans, log, details }: Section) => ({ plans, log, details })
  /** A section from before details had weeks, each document at its tracker's first week (D3). */
  const dated = ({ plans, log, details }: Section) => ({
    plans,
    log,
    details: detailsAtWeek(
      details as DetailsByItem,
      firstWeek(plans as Plans<unknown>, log as Log) ?? '2026-10-19',
    ),
  })
  const [exercise, cardio, diet] = (['exercise', 'cardio', 'diet'] as const).map((id) =>
    strip(v5Cache[id]!),
  )
  const { accent, dailyPick, foodPick } = v5Cache.settings as unknown as PortableSettings
  // The cache and the file carry the same goals.
  const { goals, limits } = v5Sample.settings as PortableSettings

  /** A browser signed in as alice whose cache is the sample, under its `-v6` key. */
  function signedInWithSample(): FakeApi {
    const fake = signedIn()
    localStorage.removeItem(CACHE_PREFIX + USER)
    localStorage.setItem(V6_KEY, JSON.stringify(cache))
    return fake
  }

  /** A browser signed in as alice whose cache is the version 7 sample, under its `-v7` key. */
  function signedInWithV7Sample(): FakeApi {
    const fake = signedIn()
    localStorage.removeItem(CACHE_PREFIX + USER)
    localStorage.setItem(V7_KEY, JSON.stringify(v7Cache))
    return fake
  }

  it('holds the caches under the -v6 key and the -v7 key', () => {
    expect(cache, `fixtures/transfer/sample/storage-v6.json needs ${V6_KEY}`).toBeDefined()
    expect(v7Cache, `fixtures/transfer/sample/storage-v7.json needs ${V7_KEY}`).toBeDefined()
  })

  it('moves the -v7 sample cache to the current key as it is (K198)', () => {
    api = signedInWithV7Sample()
    api.stall('GET', '/state')
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
    expect(localStorage.getItem(V7_KEY)).toBeNull()
    for (const t of v7Cache.trackers) {
      expect(strip(cached().sections[t.id]!)).toEqual(strip(v7Cache.sections[t.id]!))
    }
  })

  it('moves the sample cache to the current key, each document at its tracker’s first week', () => {
    api = signedInWithSample()
    api.stall('GET', '/state') // show the moved cache, as the browser does before the server answers
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
    expect(localStorage.getItem(V6_KEY)).toBeNull()
    for (const t of cache.trackers) {
      expect(strip(cached().sections[t.id]!)).toEqual(dated(cache.sections[t.id]!))
    }
  })

  function button(name: string) {
    return doc()
      .findAll('button')
      .find((b) => b.text() === name)!
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
  })
  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  /** Mount the app on the seeded cache, click Export, and give the file it downloads. */
  async function exported(): Promise<unknown> {
    let blob: Blob | undefined
    URL.createObjectURL = vi.fn<(b: Blob) => string>((b) => {
      blob = b
      return 'blob:sample'
    })
    URL.revokeObjectURL = vi.fn<(url: string) => void>()
    api.stall('GET', '/state') // show the cache, as the browser does before the server answers
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
    // The seeded week shows its edited plan, so the app really loaded the sample.
    expect(
      ex()
        .findAll('[data-testid="item-name"]')
        .map((n) => n.text()),
    ).toEqual(['Push-ups', 'Pull-ups', 'Squats', 'Kettlebell halos', 'Plank'])
    await openSettings('data')
    // Once Settings is open: the sidebar's Settings is a link, which a press follows.
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await button('Export').trigger('click')
    await flushPromises()
    return JSON.parse(await blob!.text())
  }

  it('exports the sample storage as the sample export file, every row by week', async () => {
    api = signedInWithV7Sample()
    // The account has no Ask conversations, so the file is the sample as it was, without the list.
    const { conversations: _, ...file } = v7Sample
    expect(await exported()).toEqual({ ...file, exportedAt: NOW.toISOString() })
  })

  it('exports a moved -v6 cache at version 7, each document at its tracker’s first week', async () => {
    api = signedInWithSample()
    const { conversations: _, ...file } = sample
    const details = Object.fromEntries(
      cache.trackers.map((t) => [t.id, dated(cache.sections[t.id]!).details]),
    )
    expect(await exported()).toEqual({
      ...file,
      version: 7,
      details,
      exportedAt: NOW.toISOString(),
    })
  })

  it('imports the version 5 sample export into an empty account and syncs all of it', async () => {
    mountApp()
    await flushPromises()
    await openSettings('data')
    const input = doc().get('[data-testid="import-file"]')
    const file = new File([JSON.stringify(v5Sample)], 'sample.json', { type: 'application/json' })
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await flushPromises()
    expect(doc().get('[data-testid="import-summary"]').text()).toBe(
      'Adds seven weekly plans and 108 marked days, plus the notes and details of three items, the exercises and foods a day, your goals and your limits. Existing plans and marks stay as they are.',
    )
    await button('Import').trigger('click')
    await flushPromises()
    // The cache keeps each item's details by week: the file's document, at the first week.
    expect(strip(cached().sections.exercise)).toEqual(dated(exercise!))
    expect(strip(cached().sections.cardio)).toEqual(dated(cardio!))
    expect(strip(cached().sections.diet)).toEqual(dated(diet!))
    expect(cached().settings).toEqual({ accent, dailyPick, foodPick, goals, limits })
    // Every plan, tick and item's details reached the server too, under the first three ids, which
    // the state's version 5 keys word as the current week shows them.
    const server = api.state(USER) as Record<'exercise' | 'cardio' | 'diet', Section> & {
      settings: unknown
    }
    expect(strip(server.exercise)).toEqual(exercise)
    expect(strip(server.cardio)).toEqual(cardio)
    expect(strip(server.diet)).toEqual(diet)
    expect(server.settings).toEqual({ accent, dailyPick, foodPick, goals, limits })
    // The theme is per device, so it never left this browser.
    expect(localStorage.getItem('tracker-settings-v1')).toBeNull()
  })

  it('imports the version 6 sample into an empty account, its own trackers too (K123)', async () => {
    mountApp()
    await flushPromises()
    await openSettings('data')
    const input = doc().get('[data-testid="import-file"]')
    const file = new File([JSON.stringify(sample)], 'sample.json', { type: 'application/json' })
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await flushPromises()
    expect(doc().get('[data-testid="import-summary"]').text()).toMatch(/^Adds .*two trackers/)
    await button('Import').trigger('click')
    await flushPromises()
    expect(cached().trackers.map((t) => t.id)).toEqual(
      (sample.trackers as { id: string }[]).map((t) => t.id),
    )
    for (const t of cache.trackers) {
      expect(strip(cached().sections[t.id]!)).toEqual(dated(cache.sections[t.id]!))
    }
  })

  it('imports the version 7 sample into an empty account, each row at its week', async () => {
    mountApp()
    await flushPromises()
    await openSettings('data')
    const input = doc().get('[data-testid="import-file"]')
    const file = new File([JSON.stringify(v7Sample)], 'sample.json', { type: 'application/json' })
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await flushPromises()
    // Four items gain notes or details, however many weeks each brings.
    expect(doc().get('[data-testid="import-summary"]').text()).toBe(
      'Adds nine weekly plans and 111 marked days, plus two trackers, the notes and details of four items, the exercises and foods a day, your goals and your limits. Existing plans and marks stay as they are.',
    )
    await button('Import').trigger('click')
    await flushPromises()
    // The cache and the server hold every row, Push-ups' two and the overhead press's cleared week.
    for (const t of v7Cache.trackers) {
      expect(strip(cached().sections[t.id]!)).toEqual(strip(v7Cache.sections[t.id]!))
    }
    const server = api.state(USER) as { detailsByWeek: Record<string, unknown> }
    expect(server.detailsByWeek).toEqual(
      Object.fromEntries(v7Cache.trackers.map((t) => [t.id, v7Cache.sections[t.id]!.details])),
    )
  })
})

describe('theme', () => {
  let listeners: ((ev: MediaQueryListEvent) => void)[]

  /** jsdom has no matchMedia, so stand in for the OS colour-scheme query. */
  function fakeColorScheme(dark: boolean): void {
    listeners = []
    vi.stubGlobal('matchMedia', (query: string) => ({
      // Not the phone's query (K252): these tests are on a laptop.
      matches: dark && !query.includes('pointer'),
      media: query,
      addEventListener: (_: string, fn: (ev: MediaQueryListEvent) => void) => listeners.push(fn),
      removeEventListener: (_: string, fn: (ev: MediaQueryListEvent) => void) =>
        (listeners = listeners.filter((l) => l !== fn)),
    }))
  }

  function isDarkClass(): boolean {
    return document.documentElement.classList.contains('dark')
  }

  beforeEach(() => localStorage.clear())
  afterEach(() => {
    wrapper?.unmount()
    vi.unstubAllGlobals()
    document.documentElement.classList.remove('dark')
  })

  it('tells the store when the device asks for reduced motion, so Pop unpicked plays nothing (K205)', async () => {
    fakeColorScheme(true)
    mountApp()
    expect(usePlannerStore().reducedMotion).toBe(true)
    expect(usePlannerStore().pressAnimation).toBe('none')
    listeners.forEach((fn) => fn({ matches: false } as MediaQueryListEvent))
    await wrapper.vm.$nextTick()
    expect(usePlannerStore().pressAnimation).toBe('pop')
  })

  it('follows the OS setting by default, including later changes', async () => {
    fakeColorScheme(true)
    mountApp()
    expect(isDarkClass()).toBe(true)
    listeners.forEach((fn) => fn({ matches: false } as MediaQueryListEvent))
    await wrapper.vm.$nextTick()
    expect(isDarkClass()).toBe(false)
    wrapper.unmount()
    expect(listeners).toHaveLength(0)
  })

  it('switches theme from the settings panel and remembers it', async () => {
    fakeColorScheme(false)
    mountApp()
    expect(isDarkClass()).toBe(false)
    await openSettings()
    const themeButton = (name: string) =>
      doc()
        .get(PANEL)
        .findAll('[role="group"] button[aria-pressed]')
        .find((b) => b.text() === name)!

    expect(themeButton('System').attributes('aria-pressed')).toBe('true')
    await themeButton('Dark').trigger('click')
    expect(isDarkClass()).toBe(true)
    expect(themeButton('Dark').attributes('aria-pressed')).toBe('true')
    expect(JSON.parse(localStorage.getItem('tracker-settings-v1')!).theme).toBe('dark')

    await themeButton('Light').trigger('click')
    expect(isDarkClass()).toBe(false)
  })

  it('treats System as light where matchMedia is unavailable', () => {
    mountApp()
    expect(isDarkClass()).toBe(false)
  })
})

describe('config mode and weekly plans', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
  })
  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const button = (text: string) =>
    doc()
      .findAll('button')
      .find((b) => b.text() === text)

  function chips(name: string): string {
    const row = ex()
      .findAll('[role="rowheader"]')
      .find((r) => r.get('[data-testid="item-name"]').text() === name)!
    return row
      .findAll('[data-testid="item-detail"]')
      .map((c) => c.text())
      .join(' · ')
  }

  it('holds Edit plan’s rows at the view’s height, until the window changes width (K281)', async () => {
    mountApp()
    await flushPromises()
    expect(document.documentElement.style.getPropertyValue('--view-days')).toBe('7')
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return { top: 0, height: this.tagName === 'TD' ? 77 : 0 } as DOMRect
    })
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(ex().attributes('style')).toContain('--grid-row-min: 77px')
    expect(ex().attributes('style')).toContain('--grid-row-max: 77px')
    // A new width: main.css sizes them again.
    const width = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { value: width + 100, configurable: true })
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(ex().attributes('style')).not.toContain('--grid-row-min:')
    // A new height alone moves nothing, and leaving Edit plan forgets them too.
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(ex().attributes('style')).toContain('--grid-row-min: 77px')
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(ex().attributes('style')).toContain('--grid-row-min: 77px')
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(ex().attributes('style')).not.toContain('--grid-row-min:')
    Object.defineProperty(window, 'innerWidth', { value: width, configurable: true })
  })

  it('hides every editing control in normal mode but still ticks cells', async () => {
    mountApp()
    // Off Edit plan, the bar's Edit plan is the keyboard's hidden button (K82, K91).
    const toggle = wrapper.get('[data-testid="edit-plan-button"]')
    expect(toggle.text()).toBe('Edit tracker')
    expect(toggle.classes()).toContain('sr-only')
    expect(toggle.attributes('aria-pressed')).toBeUndefined()
    expect(wrapper.find('button[aria-label^="Edit Squats"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-label^="Remove"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-label^="Raise"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="add-exercise"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="add-diet"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid^="bar-add-"]').exists()).toBe(false)
    expect(button('Copy plan to next week')).toBeUndefined()
    expect(wrapper.find('[data-testid="exercise-a-day"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="diet-a-day"]').exists()).toBe(false)

    await rowCells('Squats')[0]!.trigger('click')
    expect(rowCells('Squats')[0]!.attributes('aria-pressed')).toBe('true')

    await toggle.trigger('click')
    // In Edit plan the same hidden button reads "Save" (K91).
    const done = wrapper.get('[data-testid="edit-plan-button"]')
    expect(done.text()).toBe('Save')
    expect(done.classes()).toContain('sr-only')
    expect(wrapper.find('button[aria-label="Edit Squats"]').exists()).toBe(false)
    // No Remove on the rows either: an item comes off the week on its page (K120).
    expect(wrapper.find('button[aria-label^="Remove"]').exists()).toBe(false)
    // The bar is one line: Menu, the tracker's name and the green Save, with no actions (K370,
    // K371).
    const bar = wrapper.get('[data-slot="bar"]')
    bar.get('[data-testid="bar-sidebar-toggle"]')
    bar.get('[data-testid="name-field-exercise"]')
    expect(bar.get('[data-testid="bar-done"]').attributes('aria-label')).toBe(
      'Save, finish editing',
    )
    expect(bar.find('[data-testid^="bar-delete-"]').exists()).toBe(false)
    expect(bar.find('[data-testid^="bar-add-"]').exists()).toBe(false)
    // Delete tracker and Add are the sidebar's, for the tracker on show (K369).
    await openSidebar()
    expect(sidebarItem('sidebar-delete-exercise')).not.toBeNull()
    expect(sidebarItem('sidebar-add')).not.toBeNull()
    expect(sidebarItem('sidebar-edit-plan')!.textContent).toContain('Finish editing')
  })

  it('fixes the week band above the screens once, the week its h1 for a screen reader, with a hairline under it once scrolled (K88)', async () => {
    mountApp()
    const band = wrapper.get('[data-slot="week-band"]')
    expect(wrapper.findAll('h1').map((h) => h.text())).toEqual(['19–25 October'])
    const title = band.get('h1')
    expect(title.text()).toBe('19–25 October')
    expect(title.attributes('data-slot')).toBe('week-band-title')
    expect(title.classes()).toContain('sr-only')
    // On screen the band names the tracker on show, after Menu (K350, K373).
    await nextTick()
    band.get('[data-testid="band-sidebar-toggle"]')
    expect(band.get('[data-testid="band-name"]').text()).toBe('Strength')
    // Before the screens, so it is not bound inside the first one.
    expect(band.element.nextElementSibling?.getAttribute('aria-labelledby')).toBe('today-heading')
    expect(band.classes()).toEqual(
      expect.arrayContaining([
        'full:sticky',
        'full:top-0',
        'full:bg-canvas',
        'full:h-(--week-band)',
        'full:data-under:border-line',
        'short:sr-only',
      ]),
    )
    expect(band.attributes('data-under')).toBeUndefined()
    document.documentElement.scrollTop = 200
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 200 })
    window.dispatchEvent(new Event('scroll'))
    await vi.waitFor(() => expect(band.attributes('data-under')).toBe('true'))
    document.documentElement.scrollTop = 0
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
    window.dispatchEvent(new Event('scroll'))
    await vi.waitFor(() => expect(band.attributes('data-under')).toBeUndefined())
  })

  it('sets the daily targets in each grid’s corner on a laptop, without the week beside them (K56, K350)', async () => {
    mountApp()
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(button('Copy plan to next week')).toBeUndefined()
    // The title line is for a screen reader only, so the Stepper is in the grid's empty corner.
    wrapper.get('[data-testid="exercise-grid"] [data-testid="exercise-a-day"]')
    wrapper.get('[data-testid="diet-grid"] [data-testid="diet-a-day"]')
    const header = (id: string) => wrapper.get(`#${id}`).element.closest('header')!
    expect(header('tracker-diet-heading').querySelector('[data-testid="diet-a-day"]')).toBeNull()
    expect([target('exercise-a-day'), target('diet-a-day')]).toEqual(['3', '2'])
    // The Stepper alone, reading "2 per day" (K63), its label kept for a screen reader.
    const foods = wrapper.get('[data-testid="diet-a-day"]')
    expect(foods.get('label').text()).toBe('Foods a day')
    expect(foods.get('label').classes()).toContain('sr-only')
    expect(foods.get('[data-slot="stepper-suffix"]').text()).toBe('per day')
  })

  it('keeps each daily target to 1–8 and saves it', async () => {
    await mountConfig()
    const fewer = wrapper.get('button[aria-label="Fewer exercises a day"]')
    for (let i = 0; i < 3; i++) await fewer.trigger('click')
    expect(fewer.attributes('aria-disabled')).toBe('true')
    expect(target('exercise-a-day')).toBe('1')
    const more = wrapper.get('button[aria-label="More foods a day"]')
    for (let i = 0; i < 8; i++) await more.trigger('click')
    expect(more.attributes('aria-disabled')).toBe('true')
    expect(target('diet-a-day')).toBe('8')
    await settle()
    // The targets are the trackers' (K123); no settings are saved for them.
    expect(api.tracker(USER, 'exercise')!.dailyTarget).toBe(1)
    expect(api.tracker(USER, 'diet')!.dailyTarget).toBe(8)
    expect(api.accounts.get(USER)!.settings).toBeNull()
  })

  it('turns a food day green when its marks reach foods a day (K57)', async () => {
    await mountConfig()
    const monday = () =>
      wrapper.get('[data-testid="diet-grid"]').findAll('[data-testid="day-head"]')[0]!
    await rowCells('Vegetables')[0]!.trigger('click')
    expect(monday().attributes('data-met')).toBeUndefined()
    await rowCells('Fruit')[0]!.trigger('click')
    expect(monday().attributes('data-met')).toBe('true')
    await wrapper.get('button[aria-label="More foods a day"]').trigger('click')
    expect(monday().attributes('data-met')).toBeUndefined()
  })

  it('closes an open question when another tab signs in as someone else', async () => {
    await mountConfig()
    await askRemove('exercise', 'sq')
    expect(confirmation()).not.toBeNull()

    // Bob has a copy on this device, so his data shows at once, with no reload in between.
    api.addUser('bob')
    api.signedIn = 'bob'
    localStorage.setItem(CACHE_PREFIX + 'bob', JSON.stringify(emptyState()))
    localStorage.setItem(SESSION_KEY, JSON.stringify({ user: 'bob' }))
    window.dispatchEvent(
      new StorageEvent('storage', { key: SESSION_KEY, storageArea: localStorage }),
    )
    await flushPromises()
    await settle()
    expect(confirmation()).toBeNull()
    // Bob's week (his default plan) shows, and nothing came off it.
    expect(api.signedIn).toBe('bob')
    expect(trackerView('exercise').items.map((e) => e.name)).toContain('Squats')
  })

  it('does not remove an item if the week changed while it asked', async () => {
    await mountConfig()
    await askRemove('exercise', 'sq')
    vi.setSystemTime(new Date(2026, 9, 26, 0, 5))
    usePlannerStore().refreshNow()
    await flushPromises()
    await answer('Remove')
    // Neither the week it asked about nor the new one loses Squats.
    expect(usePlannerStore().weekKey).toBe('2026-10-26')
    expect(trackerView('exercise').items.map((e) => e.name)).toContain('Squats')
    usePlannerStore().weekOffset = -1
    expect(trackerView('exercise').items.map((e) => e.name)).toContain('Squats')
  })

  it('opens Add in the PageDialog over Edit plan, and comes back with focus on Menu (K104, K319, K318, K369)', async () => {
    await mountConfig()
    const add = await openAdd('diet')
    expect(location.hash).toBe('#/new/diet')
    // Edit plan stays behind it, its bar too.
    expect(wrapper.find('[data-slot="bar"]').exists()).toBe(true)
    expect(doc().get('[data-slot="page-dialog"]').attributes('role')).toBe('dialog')
    expect(add.get('[data-testid="item-type"]').text()).toBe('New food')
    await typeTitle(add.get('[data-testid="item-name-field"]'), 'Beans')
    await submit(add)
    expect(location.hash).toBe('')
    // Edit plan's line's Menu, the line naming the tracker added to.
    expect(document.activeElement).toBe(wrapper.get('[data-testid="bar-sidebar-toggle"]').element)
    expect(wrapper.find('[data-testid="name-field-diet"]').exists()).toBe(true)
    // Signing out from the page lands on the sign-in screen, and the address forgets it.
    await openAdd()
    await useSessionStore().logout()
    await settle()
    expect(location.hash).toBe('')
    expect(doc().find('[data-testid="new-item-page"]').exists()).toBe(false)
    // Signed out, B, H and L are the page's, not the app's (K105).
    const back = vi.spyOn(history, 'back')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', cancelable: true }))
    expect(back).not.toHaveBeenCalled()
  })

  it('adds two activities with Enter, Enter, a name and Enter, through Add another (K332)', async () => {
    await mountConfig()
    const add = await openAdd()
    await typeTitle(add.get('[data-testid="item-name-field"]'), 'Goblet squats')
    await add.get('[data-testid="item-name-field"]').trigger('keydown', { key: 'Enter' })
    await settle()
    // Added: the modal's foot holds Options, Add another, Remove, then Save, and Add another has focus.
    const foot = doc().get('[data-slot="page-dialog-foot"]')
    expect(foot.findAll('button').map((b) => b.text())).toEqual([
      'Options',
      'Add another',
      'Remove',
      'Save',
    ])
    expect(document.activeElement).toBe(foot.get('[data-testid="item-another"]').element)
    expect(location.hash).toMatch(/^#\/item\/exercise\//)
    // A second Enter presses it: a fresh new item page in the same modal, at the new item's
    // address, its name empty and focused, with no Remove until it has one.
    const before = doc().get('[data-testid="new-item-page"], [data-testid="item-page"]').element
    ;(document.activeElement as HTMLElement).click()
    await settle()
    const fresh = doc().get('[data-testid="new-item-page"]')
    expect(fresh.element).not.toBe(before)
    expect(location.hash).toBe('#/new/exercise')
    // On a laptop the name is in the modal's head (K330).
    const name = doc().get('[data-slot="page-dialog"] [data-testid="item-name-field"]')
    expect(name.text()).toBe('')
    expect(document.activeElement).toBe(name.element)
    // Options and Save alone in the foot until the name adds it (K377, K385).
    expect(
      doc()
        .get('[data-slot="page-dialog-foot"]')
        .findAll('button')
        .map((b) => b.text()),
    ).toEqual(['Options', 'Save'])
    await typeTitle(name, 'Lunges')
    await name.trigger('keydown', { key: 'Enter' })
    await settle()
    expect(trackerView('exercise').items.map((e) => e.name)).toEqual(
      expect.arrayContaining(['Goblet squats', 'Lunges']),
    )
    // Closing goes back to Edit plan, as from one new item.
    await closeSheet()
    expect(location.hash).toBe('')
    expect(document.activeElement).toBe(wrapper.get('[data-testid="bar-sidebar-toggle"]').element)
  })

  it('adds an exercise with sets from the new item page (K104)', async () => {
    await mountConfig()
    const add = await openAdd()
    await typeTitle(add.get('[data-testid="item-name-field"]'), 'Swings')
    await add.get('input[data-field="sets"]').setValue('4x')
    await add.get('input[data-field="reps"]').setValue('20')
    await submit(add)
    expect(chips('Swings')).toBe('4 × 20')
  })
})

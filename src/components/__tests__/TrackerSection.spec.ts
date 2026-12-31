/**
 * One TrackerSection per tracker the week shows (K123): its heading, grid, daily target and Add
 * by kind; the arrows between trackers; a short screen's title line, with Menu, the title as its
 * field in Edit plan (W7) and Save (K374); Delete tracker from the sidebar (K122, K369); and the
 * new tracker page that the sidebar's New tracker opens (K124).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import NewTrackerPage from '@/components/NewTrackerPage.vue'
import { useDetailsStore } from '@/stores/details'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { CACHE_PREFIX, useSyncStore, type SyncState } from '@/stores/sync'
import type { RunSummary } from '@/lib/programmes'
import type { Weekday } from '@/lib/storage'
import { MAX_TRACKERS, type Tracker } from '@/lib/trackers'
import { trackerView } from '@/lib/__tests__/trackerView'
import { TRACKER_SCREENS, showScreen, startOnTracker } from '@/lib/__tests__/showScreen'
import type { FakeApi } from '@/lib/__tests__/fakeApi'
import { openSidebar, pickInSidebar, sidebarItem, sidebarToggle } from '@/lib/__tests__/sidebarKit'
import { sidebarOpen } from '@/composables/sidebar'
import { typeNotes, typeTitle } from '@/components/ui/__tests__/notesKit'
import {
  USER,
  emptySection,
  emptyState,
  signedIn,
  type CachedState,
} from '@/lib/__tests__/signedIn'

// Friday 23 Oct 2026: the visible week is Mon 19 – Sun 25.
const NOW = new Date(2026, 9, 23, 18, 0)
/** A phone on its side (K284): no band, and each tracker keeps its title line (K374). */
const SHORT = '(orientation: landscape) and (max-height: 540px)'
const WEEK = '2026-10-19'
/** An empty day in a week's log. */
const _ = null
const CYCLING = { id: 'cy', name: 'Cycling', duration: 1800, target: 2 }
const RUNNING = { id: 'ru', name: 'Running', distance: 5, target: 3 }
/** A fourth tracker of the account's own, after the first three. */
const UPPER: Tracker = {
  id: 'xup',
  name: 'Upper body',
  kind: 'strength',
  position: 3,
  dailyTarget: 2,
  startWeek: null,
  endWeek: null,
  rev: 1,
}

let wrapper: VueWrapper
let api: FakeApi

/** A cache with this week's cardio plan: Cycling (30 min) and Running (5 km). */
function withCardio(): CachedState {
  const state = emptyState()
  state.sections.cardio.plans = { [WEEK]: [CYCLING, RUNNING] }
  return state
}

/** A cache with four trackers: the first three and Upper body, on the server too once mounted. */
function withFour(): CachedState {
  const state = withCardio()
  state.trackers.push({ ...UPPER })
  state.sections.xup = {
    ...emptySection(),
    plans: { [WEEK]: [{ id: 'dips', name: 'Dips', reps: 8, target: 3 }] },
    revs: { [WEEK]: 1 },
  }
  return state
}

/** The media queries that match, for useMediaQuery (jsdom has no matchMedia of its own). */
function screenIs(...matching: string[]): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matching.includes(query),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }))
}

/** Mount the app signed in as alice, with `cache` on the device as her account. */
function mountApp(cache: SyncState = emptyState()): VueWrapper {
  api = signedIn(cache)
  api.stall('GET', '/state') // the cache is the account here
  const a = api.accounts.get(USER)!
  for (const t of cache.trackers.slice(3)) a.trackers.push({ ...t })
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  startOnTracker()
  return wrapper
}

async function mountConfig(cache?: SyncState): Promise<VueWrapper> {
  mountApp(cache)
  await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
  return wrapper
}

const byId = (testid: string) => wrapper.get(`[data-testid="${testid}"]`)
const has = (testid: string) => wrapper.find(`[data-testid="${testid}"]`).exists()
/** Menu at the start of the band, or of Edit plan's bar in Edit plan (K369). */
const menu = (place: 'band' | 'bar') => wrapper.get(`[data-testid="${place}-sidebar-toggle"]`)
/** Edit plan's bar's name, the tracker on show's, as its field (K370). */
const barName = () => wrapper.get('[data-slot="bar"] [data-slot="bar-name"]')
/**
 * The A key, with tracker `id` on show: it opens the new item page for that tracker, as the
 * sidebar's Add does (K346).
 */
async function pressAdd(id: string): Promise<void> {
  await onShow(id)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }))
  await flushPromises()
}
/**
 * Lays Menu `el` out (jsdom lays nothing out), so the sidebar's Delete tracker finds it as the Menu
 * in sight, where focus goes back to.
 */
function laidOut(el: Element): void {
  ;(el as HTMLElement).getClientRects = () => [{ width: 44, height: 44 }] as unknown as DOMRectList
}
/** Opens the sidebar from the Menu in place and presses Delete tracker for tracker `id`. */
async function deleteFromSidebar(id: string): Promise<void> {
  laidOut(sidebarToggle())
  await pickInSidebar(`sidebar-delete-${id}`)
}
/** Puts tracker `id`'s screen on show (showScreen) and lets the bar follow it. */
async function onShow(id: string): Promise<void> {
  showScreen(id)
  await flushPromises()
}

function grid(id: string) {
  return byId(`${id}-grid`)
}

function names(id: string): string[] {
  return grid(id)
    .findAll('[data-testid="item-name"]')
    .map((n) => n.text())
}

function cells(id: string, name: string) {
  return grid(id).findAll(`button[aria-label^="${name},"]`)
}

/** The screens' headings, in the week's order. */
function headings(): string[] {
  return wrapper.findAll(`${TRACKER_SCREENS} h2`).map((h) => h.text())
}

/** Lets the hash change and the page it opens settle. */
async function settle(): Promise<void> {
  for (let i = 0; i < 4; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

/** The new item page, in the PageDialog that Reka teleports to <body> (K319). */
/**
 * The new item page's PageDialog: the page, and on a laptop its kind and name in the modal's head
 * (K330).
 */
const newItemPage = () => {
  const body = new DOMWrapper(document.body)
  body.get('[data-testid="new-item-page"]')
  return body.get('[data-slot="page-dialog"]')
}

/**
 * Names the new item on its page, which adds it (Enter, K259), then closes the PageDialog it is in
 * by Escape, since it has no × on a laptop (K319, K404).
 */
async function addNamed(page: Omit<DOMWrapper<Element>, 'exists'>, name: string): Promise<void> {
  const field = page.get('[data-testid="item-name-field"]')
  await typeTitle(field, name)
  await field.trigger('keydown', { key: 'Enter' })
  await settle()
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await settle()
}

/** The open ConfirmDialog, which Reka renders in a portal on document.body. */
function dialog(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="alertdialog"]')
}

async function answer(label: string): Promise<void> {
  ;[...dialog()!.querySelectorAll('button')].find((b) => b.textContent === label)!.click()
  await flushPromises()
  await settle()
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
})

afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
  history.replaceState(null, '', '/')
})

describe('TrackerSection: the week (K123)', () => {
  it('shows each row’s note for the week on screen', async () => {
    mountApp(withCardio())
    const details = useDetailsStore()
    details.adoptItem('cardio', 'ru', '2026-10-12', { notes: 'The week before' })
    details.adoptItem('cardio', 'ru', WEEK, { notes: 'This week' })
    await settle()
    const note = () => grid('cardio').get('[data-testid="item-note"]').text()
    expect(note()).toBe('This week')
    await wrapper.get('button[aria-label="Previous week"]').trigger('click')
    expect(note()).toBe('The week before')
  })

  it('shows a hidden note as a NoteMark, not a line, from the week it was hidden on (K335)', async () => {
    mountApp(withCardio())
    const details = useDetailsStore()
    details.adoptItem('cardio', 'ru', '2026-10-12', { notes: 'Easy pace' })
    details.adoptItem('cardio', 'ru', WEEK, { notes: 'Easy pace', notesHidden: true })
    await settle()
    const cardio = () => grid('cardio')
    expect(cardio().find('[data-testid="item-note"]').exists()).toBe(false)
    const mark = cardio().get('[data-testid="item-hidden-note"]')
    expect(mark.attributes('aria-label')).toBe('Running: a hidden note')
    // No note on show in the tracker: its rows keep one line.
    expect(cardio().attributes('data-two-lines')).toBeUndefined()
    // The week before still shows the note as its line.
    await wrapper.get('button[aria-label="Previous week"]').trigger('click')
    expect(cardio().get('[data-testid="item-note"]').text()).toBe('Easy pace')
    expect(cardio().find('[data-testid="item-hidden-note"]').exists()).toBe(false)
    expect(cardio().attributes('data-two-lines')).toBe('')
  })

  it('gives rows two lines only while a note shows, whatever the notes kept (K335, K340)', async () => {
    mountApp(withCardio())
    const details = useDetailsStore()
    details.adoptItem('cardio', 'ru', WEEK, { notes: 'Easy pace' })
    details.adoptItem('cardio', 'cy', WEEK, { notes: 'Hills', notesHidden: true })
    await settle()
    expect(grid('cardio').attributes('data-two-lines')).toBe('')
    details.setNotesHidden('cardio', 'ru', WEEK, true)
    await settle()
    expect(grid('cardio').attributes('data-two-lines')).toBeUndefined()
    expect(grid('cardio').findAll('[data-testid="item-hidden-note"]')).toHaveLength(2)
    details.setNotesHidden('cardio', 'cy', WEEK, false)
    await settle()
    expect(grid('cardio').attributes('data-two-lines')).toBe('')
    expect(grid('cardio').get('[data-testid="item-note"]').text()).toBe('Hills')
  })

  describe('Recommended days (K415)', () => {
    /** The days of a row whose empty box is in the colour, by their short names. */
    const left = (name = 'Running') =>
      cells('cardio', name).flatMap((c, i) =>
        c.find('[data-recommended]').exists()
          ? [['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]]
          : [],
      )
    async function mountWith(days: Weekday[]): Promise<void> {
      mountApp(withCardio())
      useDetailsStore().adoptItem('cardio', 'ru', '2026-10-12', { recommendedDays: days })
      await settle()
    }

    it('colours the recommended days from today on, and never a day that has passed', async () => {
      // Friday: Wednesday has passed, and today and Sunday are still to do.
      await mountWith(['wed', 'fri', 'sun'])
      expect(left()).toEqual(['Fri', 'Sun'])
      expect(left('Cycling')).toEqual([])
      expect(cells('cardio', 'Running')[6]!.attributes('aria-label')).toBe(
        'Running, Sunday 25 October, recommended',
      )
    })

    it('takes the colour from a day once it is marked, and from them all once the goal is met', async () => {
      await mountWith(['fri', 'sat', 'sun'])
      const press = (i: number) => cells('cardio', 'Running')[i]!.trigger('click')
      await press(4)
      expect(left()).toEqual(['Sat', 'Sun'])
      // Two more on other days meet the goal of 3: the days ahead are plain too.
      await press(0)
      expect(left()).toEqual(['Sat', 'Sun'])
      await press(1)
      expect(left()).toEqual([])
      expect(cells('cardio', 'Running')[6]!.attributes('aria-label')).toBe(
        'Running, Sunday 25 October',
      )
    })

    it('leaves out a rest day', async () => {
      await mountWith(['sat', 'sun'])
      useTrackersStore().toggleRest('cardio', 5)
      await settle()
      expect(left()).toEqual(['Sun'])
    })

    it('reads each week’s own marks and days: the week ahead has them all, a past week none', async () => {
      await mountWith(['wed', 'sun'])
      await wrapper.get('button[aria-label="Next week"]').trigger('click')
      await settle()
      expect(left()).toEqual(['Wed', 'Sun'])
      await wrapper.get('button[aria-label="Previous week"]').trigger('click')
      await wrapper.get('button[aria-label="Previous week"]').trigger('click')
      await settle()
      expect(left()).toEqual([])
    })

    it('shows none while Labs has the colour on None, and says the colour on the root', async () => {
      await mountWith(['sun'])
      const root = document.documentElement
      expect(root.getAttribute('data-recommended-colour')).toBe('violet')
      usePlannerStore().setRecommendedColour('none')
      await settle()
      expect(root.getAttribute('data-recommended-colour')).toBe('none')
      expect(left()).toEqual([])
    })
  })

  it('shows each tracker by its name, in position order, with its heading id', () => {
    mountApp()
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food'])
    const ids = wrapper.findAll(TRACKER_SCREENS).map((s) => s.attributes())
    expect(ids.map((a) => a['aria-labelledby'])).toEqual([
      'tracker-exercise-heading',
      'tracker-cardio-heading',
      'tracker-diet-heading',
    ])
    expect(ids.map((a) => a['data-kind'])).toEqual(['strength', 'cardio', 'food'])
    expect(names('cardio')).toEqual([])
    expect(grid('cardio').get('[data-slot="grid-label"]').text()).toBe('Cardio')
    expect(grid('cardio').attributes('aria-label')).toBe('Cardio, week of 19 October')
    expect(grid('exercise').attributes('aria-label')).toBe('Strength, week of 19 October')
  })

  it('shows a cardio item’s time and distance as chips, and no cardio day turns green', async () => {
    mountApp(withCardio())
    expect(names('cardio')).toEqual(['Cycling', 'Running'])
    const chips = grid('cardio')
      .findAll('[role="rowheader"]')
      .map((r) => r.findAll('[data-testid="item-detail"]').map((c) => c.text()))
    expect(chips).toEqual([['30 min'], ['5 km']])
    for (const cell of cells('cardio', 'Cycling')) await cell.trigger('click')
    for (const cell of cells('cardio', 'Running')) await cell.trigger('click')
    const heads = grid('cardio').findAll('[data-testid="day-head"]')
    expect(heads.some((h) => h.attributes('data-met') === 'true')).toBe(false)
  })

  it('marks a cardio day like an exercise: great, partial, missed, then empty', async () => {
    mountApp(withCardio())
    const cardio = trackerView('cardio')
    for (const mark of ['great', 'partial', 'missed']) {
      await cells('cardio', 'Running')[1]!.trigger('click')
      expect(cardio.markOf('ru', 1)).toBe(mark)
    }
    expect(cells('cardio', 'Running')[1]!.attributes('aria-pressed')).toBe('true')
    expect(trackerView('exercise').totalFor(trackerView('exercise').items[0]!.id)).toBe(0)
  })

  it('counts a run’s days of recovery on its box, and steps lunges in steps (K238–K240)', async () => {
    const state = emptyState()
    state.sections.exercise.plans = {
      [WEEK]: [
        { id: 'rn', name: 'Run', measure: 'run', reps: 0, target: 3 },
        { id: 'wl', name: 'Walking lunges', measure: 'steps', sets: 3, reps: 20, target: 2 },
      ],
    }
    mountApp(state)
    const chips = grid('exercise')
      .findAll('[role="rowheader"]')
      .map((r) => r.findAll('[data-testid="item-detail"]').map((c) => c.text()))
    expect(chips).toEqual([[], ['3 × 20 steps']])
    const box = () => cells('exercise', 'Run')[1]!
    const number = () => box().find('[data-slot="day-mark-count"]')
    const seen: (string | null)[] = []
    for (let i = 0; i < 5; i++) {
      await box().trigger('click')
      seen.push(number().exists() ? number().text() : null)
    }
    expect(seen).toEqual(['0', '1', '2', '3', null])
    await box().trigger('click')
    await box().trigger('click')
    expect(box().attributes('aria-label')).toBe('Run, Tuesday 20 October, 1 day of recovery')
    expect(box().get('[data-slot="day-mark-stroke"]').classes()).toContain('text-pen')
    await cells('exercise', 'Walking lunges')[1]!.trigger('click')
    expect(cells('exercise', 'Walking lunges')[1]!.attributes('aria-label')).toBe(
      'Walking lunges, Tuesday 20 October, 1 of 3 sets',
    )
  })

  it('counts each day against that day’s own sets, after a change from Wednesday (F13)', async () => {
    const state = emptyState()
    // Push-ups 5 × 15 from Wednesday, 3 × 12 on Monday and Tuesday.
    state.sections.exercise.plans = {
      [WEEK]: [{ id: 'pu', name: 'Push-ups', sets: 5, reps: 15, target: 4 }],
    }
    state.sections.exercise.days = {
      [WEEK]: { '0': { pu: { sets: 3, reps: 12 } }, '1': { pu: { sets: 3, reps: 12 } } },
    }
    state.sections.exercise.log = {
      [WEEK]: { pu: ['partial-solid', _, 'partial-solid', _, _, _, _] },
    }
    state.sections.exercise.counts = { [WEEK]: { pu: [1, 0, 1, 0, 0, 0, 0] } }
    mountApp(state)
    const box = (day: number) => cells('exercise', 'Push-ups')[day]!.attributes('aria-label')
    // Reps changed too, so each counted day also says its own amount (K287).
    expect(box(0)).toBe('Push-ups, Monday 19 October, 1 of 3 sets of 12 reps')
    expect(box(2)).toBe('Push-ups, Wednesday 21 October, 1 of 5 sets of 15 reps')
  })

  it('says a change from Wednesday in the chip, and each counted day’s own amount (K287)', async () => {
    const state = emptyState()
    // Push Ups 2 × 12 on Monday and Tuesday, 15 reps from Wednesday; next week has no plan of its own.
    state.sections.exercise.plans = {
      [WEEK]: [{ id: 'pu', name: 'Push Ups', sets: 2, reps: 15, target: 3 }],
    }
    state.sections.exercise.days = {
      [WEEK]: { '0': { pu: { reps: 12 } }, '1': { pu: { reps: 12 } } },
    }
    state.sections.exercise.log = {
      [WEEK]: { pu: ['great-solid', 'great-solid', 'partial-solid', _, _, _, _] },
    }
    state.sections.exercise.counts = { [WEEK]: { pu: [2, 2, 1, 0, 0, 0, 0] } }
    mountApp(state)
    const chip = () => grid('exercise').get('[role="rowheader"]').get('[data-testid="item-detail"]')
    expect(chip().get('[aria-hidden="true"]').text()).toBe('2 × 12 → 15 from Wed')
    expect(chip().get('[data-tone="old"]').text()).toBe('12')
    expect(chip().get('[data-tone="new"]').text()).toBe('15')
    expect(chip().get('.sr-only').text()).toBe('2 × 12, then 2 × 15 from Wednesday')
    const box = (day: number) => cells('exercise', 'Push Ups')[day]!.attributes('aria-label')
    expect(box(1)).toBe('Push Ups, Tuesday 20 October, 2 of 2 sets of 12 reps')
    expect(box(2)).toBe('Push Ups, Wednesday 21 October, 1 of 2 sets of 15 reps')
    // Next week carries Sunday's plan with no change of its own: the plain chip again.
    usePlannerStore().nextWeek()
    await settle()
    expect(chip().text()).toBe('2 × 15')
    expect(chip().find('[aria-hidden="true"]').exists()).toBe(false)
  })

  it('shows the default foods with no chips, and ticks one', async () => {
    mountApp()
    expect(names('diet')).toEqual(['Vegetables', 'Fruit', 'Fish', 'Nuts'])
    expect(grid('diet').findAll('[data-testid="item-detail"]')).toHaveLength(0)
    expect(grid('diet').findAll('[data-testid="day-head"]')[4]!.attributes('data-today')).toBe(
      'true',
    )
    await cells('diet', 'Fish')[0]!.trigger('click')
    await cells('diet', 'Fish')[2]!.trigger('click')
    expect(cells('diet', 'Fish')[2]!.attributes('aria-pressed')).toBe('true')
    const diet = trackerView('diet')
    expect(diet.totalFor(diet.items[2]!.id)).toBe(2)
  })

  it('moves with the shared week navigation', async () => {
    mountApp()
    await cells('diet', 'Fruit')[0]!.trigger('click')
    await wrapper.get('button[aria-label="Previous week"]').trigger('click')
    expect(cells('diet', 'Fruit')[0]!.attributes('aria-pressed')).toBe('false')
    await wrapper.get('button[aria-label="Next week"]').trigger('click')
    expect(cells('diet', 'Fruit')[0]!.attributes('aria-pressed')).toBe('true')
  })

  it('adopts another tab’s changes, a new tracker included', async () => {
    mountApp()
    const other = withFour()
    other.sections.diet.plans = { [WEEK]: [{ id: 'q', name: 'Quinoa', target: 2 }] }
    const key = CACHE_PREFIX + USER
    localStorage.setItem(key, JSON.stringify(other))
    window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }))
    await wrapper.vm.$nextTick()
    expect(names('diet')).toEqual(['Quinoa'])
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food', 'Upper body'])
  })

  it('shows the messages alone in a week with no tracker', async () => {
    const cache = emptyState()
    for (const t of cache.trackers) t.endWeek = WEEK
    mountApp(cache)
    expect(wrapper.findAll('section[data-planner-screen]')).toHaveLength(0)
    expect(wrapper.get('[data-testid="skip-to-today"]').attributes('href')).toBe('#')
    // The week before still shows them.
    await wrapper.get('button[aria-label="Previous week"]').trigger('click')
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food'])
  })
})

describe('TrackerSection: four trackers', () => {
  it('goes from each tracker to the next, named for where the arrow goes (K42)', () => {
    mountApp(withFour())
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food', 'Upper body'])
    const screens = () => wrapper.findAll(TRACKER_SCREENS)
    const arrows = () =>
      screens().map((s) =>
        s
          .findAll('button[aria-label^="Go to"], button[aria-label^="Back to"]')
          .map((b) => [b.attributes('data-testid'), b.attributes('aria-label')]),
      )
    const onward = [
      [['to-cardio', 'Go to Cardio']],
      [['to-diet', 'Go to Food']],
      [['to-xup', 'Go to Upper body']],
      [],
    ]
    // Nothing goes back up: the screen's top is the day names (K350).
    expect(arrows()).toEqual(onward)
    // Each tracker after the first starts a page of its own on paper (K97).
    expect(screens().map((s) => s.classes().includes('print:break-before-page'))).toEqual([
      false,
      true,
      true,
      true,
    ])
    // Nor on a short screen, which keeps the title line.
    wrapper.unmount()
    screenIs(SHORT)
    mountApp(withFour())
    expect(arrows()).toEqual(onward)
  })

  // A test for each, and the daily target apart: the four pages in one took 5s on a slow runner.
  it.each([
    ['exercise', 'New exercise'],
    ['cardio', 'New cardio'],
    ['diet', 'New food'],
    ['xup', 'New exercise'],
  ])('takes the Add words from the kind, not the tracker: %s, %s (K318)', async (id, type) => {
    await mountConfig(withFour())
    await pressAdd(id)
    expect(location.hash).toBe(`#/new/${id}`)
    expect(newItemPage().get('[data-testid="item-type"]').text()).toBe(type)
  })

  it('takes the daily target from the kind, not the tracker', async () => {
    await mountConfig(withFour())
    // A strength tracker of the account's own has its own daily target, 2 a day.
    const target = byId('xup-a-day')
    expect(target.get('[role="spinbutton"]').attributes('aria-valuenow')).toBe('2')
    expect(target.find('button[aria-label="More exercises a day"]').exists()).toBe(true)
    expect(byId('diet-a-day').find('button[aria-label="Fewer foods a day"]').exists()).toBe(true)
    // Cardio has none (K90).
    expect(wrapper.find('section[data-tracker="cardio"] [data-slot="day-target"]').exists()).toBe(
      false,
    )
    // Upper body's days turn green at 2 marked exercises (K30).
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    await cells('xup', 'Dips')[4]!.trigger('click')
    expect(
      grid('xup')
        .findAll('[data-testid="day-head"]')
        .map((h) => h.attributes('data-met')),
    ).not.toContain('true')
    useTrackersStore().setDailyTarget('xup', 1)
    await wrapper.vm.$nextTick()
    expect(grid('xup').findAll('[data-testid="day-head"]')[4]!.attributes('data-met')).toBe('true')
  })

  it('opens the new item page of the tracker on show with A, focus back on Edit plan’s Menu (K318, K369)', async () => {
    await mountConfig(withFour())
    await pressAdd('xup')
    await settle()
    expect(location.hash).toBe('#/new/xup')
    const page = newItemPage()
    expect(page.get('[data-testid="item-type"]').text()).toBe('New exercise')
    await addNamed(page, 'Rows')
    expect(names('xup')).toEqual(['Rows', 'Dips'])
    expect(document.activeElement).toBe(menu('bar').element)
    expect(barName().get('[data-testid="name-field-xup"]').text()).toBe('Upper body')
  })
})

/** The week band, at the top of the planner's screens (K88). */
const band = () => wrapper.get('[data-slot="week-band"]')

describe('TrackerSection: the sidebar’s Add and Progress, for the tracker on show (K369)', () => {
  it('names the tracker on show’s Add and Progress, which follow it to the next screen', async () => {
    mountApp(withCardio())
    await flushPromises()
    await openSidebar()
    expect(sidebarItem('sidebar-add')!.textContent).toContain('Add exercise')
    const progress = () => sidebarItem('sidebar-progress')!
    expect(progress().tagName).toBe('A')
    expect(progress().getAttribute('href')).toBe('#/work/exercise')
    expect(progress().getAttribute('aria-label')).toBe('Progress of Strength')
    sidebarOpen.value = false
    await flushPromises()
    await onShow('cardio')
    await openSidebar()
    expect(sidebarItem('sidebar-add')!.textContent).toContain('Add cardio')
    expect(progress().getAttribute('href')).toBe('#/work/cardio')
    expect(progress().getAttribute('aria-label')).toBe('Progress of Cardio')
    sidebarItem('sidebar-add')!.click()
    await settle()
    expect(location.hash).toBe('#/new/cardio')
  })

  it('has Add and no Progress on a food tracker', async () => {
    mountApp(withCardio())
    await flushPromises()
    await onShow('diet')
    await openSidebar()
    expect(sidebarItem('sidebar-progress')).toBeNull()
    expect(sidebarItem('sidebar-add')!.textContent).toContain('Add food')
  })

  it('comes back from the new item page with focus on the band’s Menu, the page on its tracker (K104)', async () => {
    mountApp(withFour())
    await flushPromises()
    await onShow('xup')
    await pickInSidebar('sidebar-add')
    await settle()
    expect(location.hash).toBe('#/new/xup')
    await addNamed(newItemPage(), 'Rows')
    expect(names('xup')).toEqual(['Rows', 'Dips'])
    expect(band().get('[data-testid="band-name"]').text()).toBe('Upper body')
    expect(document.activeElement).toBe(menu('band').element)
  })

  it('shows nothing under the last row on a press there (K236 retired)', async () => {
    mountApp(withFour())
    await flushPromises()
    const section = wrapper.get('section[data-tracker="xup"]').element
    section.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, clientY: 700 }),
    )
    await flushPromises()
    expect(wrapper.find('[data-slot="blank-space"]').exists()).toBe(false)
    expect(section.querySelectorAll('[data-add]')).toHaveLength(0)
  })
})

describe('TrackerSection: an empty tracker’s Add (K338)', () => {
  /** A cache with Upper body (strength), Mobility and Snacks (food) added, none of them planned. */
  function withEmpty(): CachedState {
    const state = emptyState()
    state.trackers.push(
      { ...UPPER },
      { ...UPPER, id: 'xmo', name: 'Stretches', kind: 'mobility', position: 4 },
      { ...UPPER, id: 'xfo', name: 'Snacks', kind: 'food', position: 5 },
    )
    for (const id of ['xup', 'xmo', 'xfo']) state.sections[id] = emptySection()
    return state
  }
  const row = (id: string) => grid(id).find('[data-slot="empty-row"]')
  const addIn = (id: string) => grid(id).find('[data-testid="empty-add"]')

  it('shows one Add row under the day names of a tracker with no rows, in the kind’s words', async () => {
    mountApp(withEmpty())
    await flushPromises()
    for (const [id, text, name] of [
      ['xup', 'Add exercise', 'Upper body'],
      ['xmo', 'Add exercise', 'Stretches'],
      ['xfo', 'Add food', 'Snacks'],
    ] as const) {
      const add = addIn(id)
      expect(add.text()).toBe(text)
      expect(add.attributes('aria-label')).toBe(`${text} to ${name}`)
      expect(add.attributes('data-add')).toBeDefined()
      expect(add.classes()).toContain('text-ink-secondary')
      // Under the day names: in the body, after the heading row, and the grid's one widget.
      expect(row(id).element.parentElement!.tagName).toBe('TBODY')
      expect(grid(id).findAll('[data-testid="item-name"]')).toHaveLength(0)
    }
  })

  it('says "Add cardio" on an empty cardio tracker', async () => {
    mountApp(emptyState())
    await flushPromises()
    expect(addIn('cardio').text()).toBe('Add cardio')
    expect(addIn('cardio').attributes('aria-label')).toBe('Add cardio to Cardio')
  })

  it('shows the row in Edit plan too, and opens the new item page on one press', async () => {
    mountApp(withEmpty())
    await flushPromises()
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    await flushPromises()
    expect(addIn('xup').exists()).toBe(true)
    await addIn('xup').trigger('click')
    expect(location.hash).toBe('#/new/xup')
    history.replaceState(null, '', '/')
  })

  it('shows no row on a tracker that has rows', async () => {
    mountApp(withFour())
    await flushPromises()
    expect(row('xup').exists()).toBe(false)
    expect(row('cardio').exists()).toBe(false)
  })

  it('takes the row away once an item is added', async () => {
    mountApp(withEmpty())
    await flushPromises()
    expect(row('xup').exists()).toBe(true)
    useTrackersStore().addItem('xup', { name: 'Rows', reps: 8, target: 3 })
    await flushPromises()
    expect(row('xup').exists()).toBe(false)
  })

  it('shows nothing on a programme tracker, whose plan is its programme’s', async () => {
    mountApp(withEmpty())
    await flushPromises()
    expect(row('xup').exists()).toBe(true)
    useTrackersStore().setProgrammes(['xup'])
    await flushPromises()
    expect(row('xup').exists()).toBe(false)
    expect(addIn('xup').exists()).toBe(false)
  })
})

describe('TrackerSection: adding items by kind', () => {
  it('adds a cardio item with a time and a distance, and syncs it', async () => {
    await mountConfig(withCardio())
    await pressAdd('cardio')
    await settle()
    const add = newItemPage()
    expect(add.get('[data-testid="item-type"]').text()).toBe('New cardio')
    // A plan number is named by the label over its box (K406), a detail by its label.
    const labels = add
      .findAll('input')
      .map((i) => add.get(`label[for="${i.attributes('id')}"]`).text())
    expect(labels).toEqual(['Minutes', 'Distance in km', 'Times a week', 'Route', 'Link'])
    // The name is the page's title field (K258), named by its aria-label.
    expect(add.get('[data-testid="item-name-field"]').attributes('aria-label')).toBe('Name')
    await add.get('input[data-field="minutes"]').setValue('45x')
    await add.get('input[data-field="distance"]').setValue('1,5')
    typeNotes(add.get('[data-testid="item-notes-field"]').element, 'Front crawl')
    await addNamed(add, 'Swimming')
    const swim = trackerView('cardio').items[0]!
    expect(swim).toEqual({
      id: swim.id,
      name: 'Swimming',
      duration: 2700,
      distance: 1.5,
      target: 3,
    })
    expect(useDetailsStore().notesOf('cardio', swim.id, WEEK)).toBe('Front crawl')
    await flushPromises()
    const plan = api.accounts.get(USER)!.plans.cardio[WEEK]!.items as { name: string }[]
    expect(plan.map((c) => c.name)).toEqual(['Swimming', 'Cycling', 'Running'])
  })

  it('adds a food with the food’s goal, and syncs it', async () => {
    await mountConfig()
    await pressAdd('diet')
    await settle()
    const add = newItemPage()
    expect(add.get('[data-testid="item-type"]').text()).toBe('New food')
    await addNamed(add, 'Beans')
    expect(names('diet')[0]).toBe('Beans')
    expect(trackerView('diet').items[0]!.target).toBe(3)
    await flushPromises()
    const plan = api.accounts.get(USER)!.plans.diet[WEEK]!.items as { name: string }[]
    expect(plan[0]!.name).toBe('Beans')
  })
})

describe('TrackerSection: a short screen’s title renames the tracker in Edit plan (W7, Q3 A, TitleField)', () => {
  // A short screen keeps each tracker's title line (K284, K374); elsewhere Edit plan's bar has the
  // name as its field (AppNavbar).
  beforeEach(() => screenIs(SHORT))

  /** Cardio's title as its field, in Edit plan. */
  function titleField() {
    return wrapper.get<HTMLElement>(
      'section[data-tracker="cardio"] [data-testid="name-field-cardio"]',
    )
  }
  /** Puts focus in the field, as a press on the title does. */
  async function startRename() {
    const field = titleField()
    field.element.focus()
    await wrapper.vm.$nextTick()
    return field
  }

  it('is plain text outside Edit plan; in Edit plan the title is its field, with no pen', async () => {
    mountApp()
    expect(has('name-field-cardio')).toBe(false)
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(has('rename-cardio')).toBe(false)
    // The bar has no field of its own here: each line has its tracker's.
    expect(wrapper.find('[data-slot="bar"] [data-slot="title-field"]').exists()).toBe(false)
    const field = titleField()
    expect(field.attributes('role')).toBe('textbox')
    expect(field.attributes('aria-label')).toBe('Tracker name, Cardio')
    expect(field.attributes('data-slot')).toBe('title-field')
    // The field is inside the heading, so the heading still reads as the name.
    expect(field.element.closest('h2')!.id).toBe('tracker-cardio-heading')
    expect(field.text()).toBe('Cardio')
  })

  it('is left to Edit plan’s bar off a short screen, which names the tracker on show', async () => {
    screenIs()
    await mountConfig()
    expect(wrapper.find('section[data-planner-screen] [data-slot="title-field"]').exists()).toBe(
      false,
    )
    await onShow('cardio')
    expect(barName().get('[data-testid="name-field-cardio"]').text()).toBe('Cardio')
  })

  it('Enter saves the trimmed name, syncs it, and leaves the field', async () => {
    await mountConfig()
    const field = await startRename()
    expect(document.activeElement).toBe(field.element)
    await typeTitle(field, '  Running  ')
    await field.trigger('keydown', { key: 'Enter' })
    await wrapper.vm.$nextTick()
    expect(document.activeElement).not.toBe(field.element)
    expect(headings()).toEqual(['Strength', 'Running', 'Food'])
    expect(byId('to-cardio').attributes('aria-label')).toBe('Go to Running')
    await flushPromises()
    expect(api.tracker(USER, 'cardio')!.name).toBe('Running')
  })

  it('saves on a click away, cuts a long name, and leaves an unchanged name alone', async () => {
    await mountConfig()
    const rename = vi.spyOn(useTrackersStore(), 'renameTracker')
    let field = await startRename()
    await field.trigger('blur')
    expect(rename).not.toHaveBeenCalled()
    field = await startRename()
    await typeTitle(field, 'R'.repeat(80))
    await field.trigger('blur')
    await wrapper.vm.$nextTick()
    expect(useTrackersStore().get('cardio')!.name).toBe('R'.repeat(60))
  })

  it('puts the old name back on Escape, and keeps Edit plan on', async () => {
    await mountConfig()
    const field = await startRename()
    await typeTitle(field, 'Rides')
    await field.trigger('keydown', { key: 'Escape' })
    await wrapper.vm.$nextTick()
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food'])
    expect(field.text()).toBe('Cardio')
    expect(usePlannerStore().configMode).toBe(true)
    expect(useTrackersStore().get('cardio')!.name).toBe('Cardio')
  })

  it('waits on an empty name with a message on Enter; a click away puts the old name back', async () => {
    await mountConfig()
    const field = await startRename()
    await typeTitle(field, '   ')
    await field.trigger('keydown', { key: 'Enter' })
    await wrapper.vm.$nextTick()
    expect(field.attributes('aria-invalid')).toBe('true')
    const message = wrapper.get(`#${field.attributes('aria-describedby')}`)
    expect(message.text()).toBe('Enter a name.')
    expect(useTrackersStore().get('cardio')!.name).toBe('Cardio')
    await typeTitle(field, 'Rides')
    await wrapper.vm.$nextTick()
    expect(field.attributes('aria-invalid')).toBeUndefined()
    await typeTitle(field, '')
    await field.trigger('blur')
    await wrapper.vm.$nextTick()
    expect(field.text()).toBe('Cardio')
    expect(field.attributes('aria-invalid')).toBeUndefined()
    expect(useTrackersStore().get('cardio')!.name).toBe('Cardio')
  })

  it('follows a rename from elsewhere while the draft is untouched, and keeps a typed one', async () => {
    await mountConfig()
    const field = await startRename()
    useTrackersStore().renameTracker('cardio', 'Rides')
    await wrapper.vm.$nextTick()
    expect(field.text()).toBe('Rides')
    await typeTitle(field, 'Laps')
    useTrackersStore().renameTracker('cardio', 'Swims')
    await wrapper.vm.$nextTick()
    expect(field.text()).toBe('Laps')
  })

  it('is the plain title again when Edit plan closes, with the name as it was', async () => {
    await mountConfig()
    const field = await startRename()
    await typeTitle(field, 'Laps')
    usePlannerStore().setConfigMode(false)
    await wrapper.vm.$nextTick()
    expect(has('name-field-cardio')).toBe(false)
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food'])
    usePlannerStore().setConfigMode(true)
    await wrapper.vm.$nextTick()
    expect(titleField().text()).toBe('Cardio')
  })
})

describe('TrackerSection: the sidebar holds Delete tracker for the tracker on show, and the bar none (K316, K369)', () => {
  it('names it for the tracker on show, last in Manage trackers, and follows it to the next screen', async () => {
    await mountConfig(withFour())
    for (const [id, del] of [
      ['exercise', 'Delete tracker Strength'],
      ['cardio', 'Delete tracker Cardio'],
      ['diet', 'Delete tracker Food'],
      ['xup', 'Delete tracker Upper body'],
    ]) {
      await onShow(id!)
      await openSidebar()
      const bin = sidebarItem(`sidebar-delete-${id}`)!
      expect(bin.querySelector('span')!.textContent!.trim()).toBe(del)
      expect(
        document.querySelectorAll('[data-slot="sidebar"] [data-testid^="sidebar-delete-"]'),
      ).toHaveLength(1)
      // Last in Manage trackers, after New tracker, Customise trackers and Programmes library (K375, K431).
      const group = [...bin.closest('ul')!.querySelectorAll('[data-testid]')].map((el) =>
        el.getAttribute('data-testid'),
      )
      expect(group).toEqual([
        'sidebar-new-tracker',
        'sidebar-customise-trackers',
        'sidebar-programmes',
        `sidebar-delete-${id}`,
      ])
      sidebarOpen.value = false
      await flushPromises()
      // The bar holds no action, and the line neither Add nor Delete tracker.
      expect(wrapper.findAll('[data-slot="bar"] [data-slot="bar-action"]')).toHaveLength(0)
      const line = wrapper.get(`section[data-tracker="${id}"] [data-slot="section-header"]`)
      expect(line.find(`[data-testid="add-${id}"]`).exists()).toBe(false)
      expect(line.find(`[data-testid="delete-${id}"]`).exists()).toBe(false)
    }
  })

  it('has neither Add nor Delete tracker while no tracker is on show, only New tracker', async () => {
    const cache = emptyState()
    cache.trackers = []
    await mountConfig(cache)
    expect(headings()).toEqual([])
    await openSidebar()
    expect(sidebarItem('sidebar-add')).toBeNull()
    expect(
      document.querySelector('[data-slot="sidebar"] [data-testid^="sidebar-delete-"]'),
    ).toBeNull()
    expect(sidebarItem('sidebar-new-tracker')).not.toBeNull()
  })
})

describe('TrackerSection: Delete tracker (K122)', () => {
  it('asks first in the ConfirmDialog, and Cancel keeps the tracker, focus on Menu', async () => {
    await mountConfig(withCardio())
    await onShow('cardio')
    await openSidebar()
    expect(sidebarItem('sidebar-delete-cardio')!.querySelector('span')!.textContent!.trim()).toBe(
      'Delete tracker Cardio',
    )
    sidebarOpen.value = false
    await flushPromises()
    await deleteFromSidebar('cardio')
    expect(dialog()!.querySelector('h2')!.textContent).toBe('Remove Cardio?')
    expect(dialog()!.textContent).toContain(
      'This removes it from this week on. Earlier weeks keep it.',
    )
    // Each sentence on a line of its own (K129).
    expect(dialog()!.querySelector('[data-slot="confirm-message"]')!.className).toContain(
      'whitespace-pre-line',
    )
    await answer('Cancel')
    expect(dialog()).toBeNull()
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food'])
    expect(useTrackersStore().get('cardio')!.endWeek).toBeNull()
    expect(document.activeElement).toBe(menu('bar').element)
  })

  it('ends the tracker from the week on screen; earlier weeks keep it with its marks', async () => {
    const cache = withCardio()
    cache.sections.cardio.plans['2026-10-12'] = [CYCLING]
    cache.sections.cardio.log = {
      '2026-10-12': { cy: ['great', null, null, null, null, null, null] },
    }
    await mountConfig(cache)
    await onShow('cardio')
    await deleteFromSidebar('cardio')
    await answer('Remove')
    expect(headings()).toEqual(['Strength', 'Food'])
    // The tracker that takes its screen is on show, the bar naming it, and focus is on Menu.
    expect(barName().get('[data-testid="name-field-diet"]').text()).toBe('Food')
    expect(document.activeElement).toBe(menu('bar').element)
    expect(byId('to-diet').attributes('aria-label')).toBe('Go to Food')
    expect(useTrackersStore().get('cardio')!.endWeek).toBe(WEEK)
    await flushPromises()
    expect(api.tracker(USER, 'cardio')!.endWeek).toBe(WEEK)
    // The week before still shows Cardio, with its marks. Edit plan's bar has no week arrows: ←
    // moves the week.
    usePlannerStore().prevWeek()
    await settle()
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food'])
    expect(cells('cardio', 'Cycling')[0]!.attributes('aria-pressed')).toBe('true')
  })

  it('rests on the tracker before when the last goes, focus on Menu each time', async () => {
    const cache = emptyState()
    cache.trackers = cache.trackers.filter((t) => t.id !== 'cardio')
    await mountConfig(cache)
    await onShow('diet')
    await deleteFromSidebar('diet')
    await answer('Remove')
    expect(barName().get('[data-testid="name-field-exercise"]').text()).toBe('Strength')
    expect(document.activeElement).toBe(menu('bar').element)
    expect(has('to-diet')).toBe(false)
    await deleteFromSidebar('exercise')
    await answer('Remove')
    expect(headings()).toEqual([])
    expect(document.activeElement).toBe(menu('bar').element)
  })

  it('ends nothing when the week changes while it asks', async () => {
    await mountConfig()
    await onShow('cardio')
    await deleteFromSidebar('cardio')
    usePlannerStore().prevWeek()
    await answer('Remove')
    expect(useTrackersStore().get('cardio')!.endWeek).toBeNull()
  })
})

describe('the skip link (F15)', () => {
  it('points at Today, and at the first tracker of a week without it (K432)', async () => {
    const cache = emptyState()
    cache.trackers[0]!.endWeek = WEEK
    mountApp(cache)
    expect(byId('skip-to-today').attributes('href')).toBe('#today-heading')
    await wrapper.get('button[aria-label="Next week"]').trigger('click')
    expect(byId('skip-to-today').attributes('href')).toBe('#tracker-cardio-heading')
    await wrapper.get('button[aria-label="Previous week"]').trigger('click')
    await wrapper.get('button[aria-label="Previous week"]').trigger('click')
    expect(byId('skip-to-today').attributes('href')).toBe('#tracker-exercise-heading')
  })
})

describe('New tracker, from the sidebar, a modal over Edit plan on a laptop (K124, K322, K369)', () => {
  /** The whole document: Reka teleports the modal to <body>. */
  const doc = () => new DOMWrapper(document.body)
  const modal = () => doc().get('[role="dialog"]')
  const inModal = (testid: string) => modal().get(`[data-testid="${testid}"]`)
  async function openNewTracker() {
    await pickInSidebar('sidebar-new-tracker')
    await settle()
    return modal()
  }
  /** The list's entries: each tracker's name and its line. */
  const listed = () =>
    modal()
      .findAll('[data-testid="new-tracker-list"] li')
      .map((li) => li.findAll('span').map((s) => s.text()))

  it('is the sidebar’s Manage trackers group’s first item, on the week and in Edit plan, a link to #/new-tracker', async () => {
    mountApp()
    await flushPromises()
    for (const edit of [false, true]) {
      if (edit) await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
      await openSidebar()
      const item = sidebarItem('sidebar-new-tracker')!
      expect(item.tagName).toBe('A')
      expect(item.getAttribute('href')).toBe('#/new-tracker')
      expect(item.textContent!.trim()).toBe('New trackerT')
      const group = item.closest('ul')!
      expect(document.getElementById(group.getAttribute('aria-labelledby')!)!.textContent).toBe(
        'Manage trackers',
      )
      expect(group.querySelector('[data-testid]')).toBe(item)
      sidebarOpen.value = false
      await flushPromises()
    }
    // The bar has no Add tracker of its own.
    expect(has('add-tracker-button')).toBe(false)
  })

  it('draws Lucide’s layers-plus, a stack of screens with one more, not a bare + (K362)', async () => {
    mountApp()
    await flushPromises()
    await openSidebar()
    const add = sidebarItem('sidebar-new-tracker')!
    expect(add.querySelector('svg.lucide-layers-plus')).not.toBeNull()
    expect(add.querySelector('svg.lucide-plus')).toBeNull()
  })

  it('opens at #/new-tracker as a modal over Edit plan, headed New tracker, Cancel and Add tracker at its foot', async () => {
    await mountConfig()
    const page = await openNewTracker()
    expect(location.hash).toBe('#/new-tracker')
    // Edit plan stays behind it, the bar too.
    expect(wrapper.find('[data-slot="bar"]').exists()).toBe(true)
    expect(page.attributes('aria-modal')).toBe('true')
    const title = document.getElementById(page.attributes('aria-labelledby')!)!
    expect(title.tagName).toBe('H2')
    expect(title.textContent!.trim()).toBe('New tracker')
    // K128: no Starts row, no line over the control, and the row's heading is its only label.
    expect(page.findAll('[data-testid="new-tracker-page"] h2').map((h) => h.text())).toEqual([
      'Kind',
      'Your trackers',
    ])
    expect(page.find('[data-testid="new-tracker-starts"]').exists()).toBe(false)
    expect(page.find('[data-slot="segmented-control-label"]').exists()).toBe(false)
    expect(page.find('[data-slot="segmented-control"] [aria-label="Kind"]').exists()).toBe(true)
    // No arrow back: × closes it.
    expect(page.find('[data-testid="back-to-week"]').exists()).toBe(false)
    const foot = page.get('[data-slot="page-dialog-foot"]')
    expect(foot.findAll('button').map((b) => b.text())).toEqual(['Cancel', 'Add tracker'])
    const name = inModal('new-tracker-name')
    expect(document.activeElement).toBe(name.element)
    expect((name.element as HTMLInputElement).maxLength).toBe(60)
  })

  it('lists your trackers, each with its kind and size, and the new one at the end as it is named (Q3 A)', async () => {
    await mountConfig()
    await openNewTracker()
    expect(modal().get('[data-testid="new-tracker-list"]').text()).toContain('Your trackers')
    const before = listed()
    expect(before.slice(0, 3).map(([name]) => name)).toEqual(['Strength', 'Cardio', 'Food'])
    for (const [, line] of before.slice(0, 3)) expect(line).toMatch(/^(Strength|Cardio|Food) · /)
    expect(before.at(-1)).toEqual(['New tracker', 'Strength · new'])
    await inModal('new-tracker-name').setValue('Climbing')
    await modal().findAll('[data-slot="segmented-control"] button')[3]!.trigger('click')
    expect(listed().at(-1)).toEqual(['Climbing', 'Mobility · new'])
    expect(modal().get('[data-testid="new-tracker-fresh"]').attributes('aria-hidden')).toBe('true')
  })

  it('offers the registry’s kinds and shows what the chosen one logs (K128)', async () => {
    await mountConfig()
    const page = await openNewTracker()
    const kinds = page.findAll('[data-slot="segmented-control"] button')
    expect(kinds.map((k) => k.text())).toEqual(['Strength', 'Cardio', 'Food', 'Mobility', 'Habits'])
    const lines = () =>
      inModal('new-tracker-kind-line')
        .findAll('p')
        .map((p) => p.text())
    expect(lines()).toEqual(['Log sets, reps, steps, time, runs and weight.'])
    await kinds[2]!.trigger('click')
    expect(lines()).toEqual(['Log yes or no, a traffic light or a count.'])
    await kinds[3]!.trigger('click')
    expect(lines()).toEqual(['Log sets, reps, steps or hold time, each side, and runs.'])
  })

  it('asks for a name before adding anything', async () => {
    await mountConfig()
    const page = await openNewTracker()
    await page.get('form').trigger('submit')
    await flushPromises()
    const name = inModal('new-tracker-name')
    expect(name.attributes('aria-invalid')).toBe('true')
    expect(page.text()).toContain('Enter a name.')
    expect(document.activeElement).toBe(name.element)
    expect(useTrackersStore().list).toHaveLength(3)
    await name.setValue('Mobility')
    expect(name.attributes('aria-invalid')).toBeUndefined()
  })

  it('adds one tracker, however often Add tracker is pressed', async () => {
    await mountConfig()
    const page = await openNewTracker()
    await inModal('new-tracker-name').setValue('Rides')
    const form = page.get('form').element as HTMLFormElement
    form.requestSubmit()
    form.requestSubmit()
    await flushPromises()
    expect(useTrackersStore().list.filter((t) => t.name === 'Rides')).toHaveLength(1)
  })

  it('adds the tracker last, from the week on screen, and comes back to Menu, the bar naming the new one (K318)', async () => {
    await mountConfig()
    usePlannerStore().prevWeek()
    const page = await openNewTracker()
    await inModal('new-tracker-name').setValue('  Rides ')
    await page.findAll('[data-slot="segmented-control"] button')[1]!.trigger('click')
    // The foot's Add tracker submits the form.
    expect(inModal('new-tracker-add').attributes('form')).toBe(page.get('form').attributes('id'))
    await page.get('form').trigger('submit')
    await settle()
    expect(doc().find('[role="dialog"]').exists()).toBe(false)
    expect(usePlannerStore().configMode).toBe(true)
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food', 'Rides'])
    const added = useTrackersStore().ordered.at(-1)!
    expect(added).toMatchObject({ name: 'Rides', kind: 'cardio', startWeek: '2026-10-12' })
    expect(document.activeElement).toBe(menu('bar').element)
    expect(barName().get(`[data-testid="name-field-${added.id}"]`).text()).toBe('Rides')
    await flushPromises()
    expect(api.tracker(USER, added.id)!.name).toBe('Rides')
    // The week before it doesn't show it.
    usePlannerStore().prevWeek()
    await settle()
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food'])
  })

  it('adds one tracker when Add tracker is pressed twice before the week opens', async () => {
    await mountConfig()
    const page = await openNewTracker()
    await inModal('new-tracker-name').setValue('Rides')
    const form = page.get('form')
    await form.trigger('submit')
    await form.trigger('submit')
    await settle()
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food', 'Rides'])
    expect(useTrackersStore().list).toHaveLength(4)
  })

  it('goes back on Cancel with focus on Menu, adding nothing', async () => {
    await mountConfig()
    await openNewTracker()
    await inModal('new-tracker-name').setValue('Rides')
    await inModal('new-tracker-cancel').trigger('click')
    await settle()
    expect(doc().find('[role="dialog"]').exists()).toBe(false)
    expect(location.hash).toBe('')
    expect(useTrackersStore().list).toHaveLength(3)
    expect(document.activeElement).toBe(menu('bar').element)
  })

  it('goes back on Escape with focus on Menu, Edit plan still on (note 5)', async () => {
    await mountConfig()
    await openNewTracker()
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
    await settle()
    expect(doc().find('[role="dialog"]').exists()).toBe(false)
    expect(usePlannerStore().configMode).toBe(true)
    expect(document.activeElement).toBe(menu('bar').element)
  })

  it('says so when the account holds the most trackers it can', async () => {
    const cache = emptyState()
    for (let i = 3; i < MAX_TRACKERS; i++)
      cache.trackers.push({ ...UPPER, id: `x${i}`, position: i, endWeek: '2026-10-12' })
    await mountConfig(cache)
    const page = await openNewTracker()
    await inModal('new-tracker-name').setValue('Rides')
    await page.get('form').trigger('submit')
    await flushPromises()
    expect(page.text()).toContain('An account holds at most 100 trackers, deleted ones included.')
    expect(doc().find('[role="dialog"]').exists()).toBe(true)
  })

  it('takes no focus as a style-guide example', () => {
    setActivePinia(createPinia())
    const page = mount(NewTrackerPage, { props: { example: true }, attachTo: document.body })
    expect(document.activeElement).toBe(document.body)
    page.unmount()
  })

  it('says where a programme tracker’s run is, and counts each tracker’s activities (K322)', () => {
    setActivePinia(createPinia())
    const trackers = useTrackersStore()
    const id = trackers.createTracker({ name: 'Beginner 5×5', kind: 'strength' })!
    trackers.setProgrammes([id])
    useSyncStore().runs = {
      [id]: { status: 'running', week: 3, weeks: 12 } as RunSummary,
    }
    const page = mount(NewTrackerPage, { props: { example: true }, attachTo: document.body })
    const lines = page
      .get('[data-testid="new-tracker-list"]')
      .findAll('li')
      .map((li) => li.findAll('span').map((s) => s.text()))
    expect(lines).toContainEqual(['Beginner 5×5', 'Strength · a programme, week 3 of 12'])
    for (const [, line] of lines.slice(0, -2))
      expect(line).toMatch(
        /^(Strength|Cardio|Food|Mobility) · (no activities|1 activity|\d+ activities)$/,
      )
    page.unmount()
  })
})

describe('a rest day, from the day’s name (K218, K223)', () => {
  const names = (id: string) => grid(id).findAll('[data-slot="rest-day-button"]')
  const heads = (id: string) => grid(id).findAll('[data-testid="day-head"]')

  it('pressing “Wed” marks the column with the band and “rest”, and pressing again clears it', async () => {
    mountApp()
    await flushPromises()
    const wed = () => names('exercise')[2]!
    expect(wed().get('[data-slot="day-name"]').text()).toBe('Wed')
    expect(wed().text()).toBe('Wed 21 October, rest day')
    expect(wed().attributes('aria-pressed')).toBe('false')

    await wed().trigger('click')
    await flushPromises()
    expect(wed().attributes('aria-pressed')).toBe('true')
    expect(wed().get('[data-slot="rest-word"]').text()).toBe('rest')
    expect(heads('exercise')[2]!.attributes('data-rest')).toBe('')
    const column = grid('exercise')
      .findAll('tbody tr')
      .map((r) => r.findAll('td')[2]!.attributes('data-rest'))
    expect(column.length).toBeGreaterThan(0)
    expect(column.every((r) => r === '')).toBe(true)
    expect(useTrackersStore().restDays('exercise')).toEqual([
      false,
      false,
      true,
      false,
      false,
      false,
      false,
    ])
    // A rest day is the tracker's own: the Food week stays as it was.
    expect(names('diet')[2]!.attributes('aria-pressed')).toBe('false')
    expect(api.paths('PUT /rest')).toEqual(['PUT /rest/exercise/2026-10-19/2'])
    expect(api.calls.at(-1)!.body).toEqual({ rest: true })

    await wed().trigger('click')
    await flushPromises()
    expect(wed().attributes('aria-pressed')).toBe('false')
    expect(wed().find('[data-slot="rest-word"]').exists()).toBe(false)
    expect(heads('exercise')[2]!.attributes('data-rest')).toBeUndefined()
    expect(useTrackersStore().restDays('exercise')[2]).toBe(false)
    expect(api.calls.filter((c) => c.path.startsWith('/rest')).at(-1)!.body).toEqual({
      rest: false,
    })
  })

  it('leaves the marks of a rest day pressable, and counted', async () => {
    mountApp()
    await names('exercise')[0]!.trigger('click')
    const box = grid('exercise').findAll('[data-slot="day-mark-button"]')[0]!
    await box.trigger('click')
    expect(box.attributes('aria-pressed')).toBe('true')
    expect(names('exercise')[0]!.attributes('aria-pressed')).toBe('true')
  })
})

describe('a rolling window (K243, K244)', () => {
  const LAST = '2026-10-12'
  /** Upper body: Dips this week; Dips and Pull-ups the week before. */
  function withWindow(): CachedState {
    const state = withFour()
    state.sections.xup!.plans[LAST] = [
      { id: 'dips', name: 'Dips', reps: 8, target: 3 },
      { id: 'pu', name: 'Pull-ups', reps: 5, target: 2 },
    ]
    return state
  }

  it('ends on today, with every item the window’s weeks plan, and no box where a week doesn’t', async () => {
    mountApp(withWindow())
    usePlannerStore().setWeekView('last7')
    await settle()
    // Saturday 17 to Friday 23 October.
    expect(grid('xup').attributes('aria-label')).toBe('Upper body, Last 7 days')
    const heads = grid('xup').findAll('[data-testid="day-head"] [data-slot="day-name"]')
    expect(heads.map((h) => h.text())).toEqual(['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
    expect(names('xup')).toEqual(['Dips', 'Pull-ups'])
    expect(cells('xup', 'Dips')).toHaveLength(7)
    // Pull-ups left the plan this week: boxes on Saturday and Sunday only.
    expect(cells('xup', 'Pull-ups').map((c) => c.attributes('aria-label'))).toEqual([
      'Pull-ups, Saturday 17 October',
      'Pull-ups, Sunday 18 October',
    ])
    const off = grid('xup').findAll('[data-testid="day-off"]')
    expect(off).toHaveLength(5)
    expect(off[0]!.text()).toBe('Monday 19 October, not in this week’s plan')
  })

  it('counts each column against its own week’s sets, and a run’s days only where it is one (F13)', async () => {
    const state = withFour()
    // Last week Dips had 2 sets and Jog was a run; this week Dips have 3 and Jog 2 sets.
    state.sections.xup!.plans = {
      [LAST]: [
        { id: 'dips', name: 'Dips', sets: 2, reps: 8, target: 3 },
        { id: 'jog', name: 'Jog', measure: 'run', reps: 0, target: 2 },
      ],
      [WEEK]: [
        { id: 'dips', name: 'Dips', sets: 3, reps: 8, target: 3 },
        { id: 'jog', name: 'Jog', sets: 2, reps: 10, target: 2 },
      ],
    }
    state.sections.xup!.log = {
      [LAST]: { dips: [_, _, _, _, _, 'partial-solid', _], jog: [_, _, _, _, _, 'great-solid', _] },
      [WEEK]: {
        dips: ['partial-solid', _, _, _, _, _, _],
        jog: ['partial-solid', _, _, _, _, _, _],
      },
    }
    state.sections.xup!.counts = {
      [LAST]: { dips: [0, 0, 0, 0, 0, 1, 0], jog: [0, 0, 0, 0, 0, 2, 0] },
      [WEEK]: { dips: [1, 0, 0, 0, 0, 0, 0], jog: [1, 0, 0, 0, 0, 0, 0] },
    }
    mountApp(state)
    usePlannerStore().setWeekView('last7')
    await settle()
    // Saturday 17 is last week's; Monday 19 this week's.
    const label = (name: string, column: number) =>
      cells('xup', name)[column]!.attributes('aria-label')
    expect(label('Dips', 0)).toBe('Dips, Saturday 17 October, 1 of 2 sets')
    expect(label('Dips', 2)).toBe('Dips, Monday 19 October, 1 of 3 sets')
    expect(label('Jog', 0)).toBe('Jog, Saturday 17 October, 1 day of recovery')
    expect(label('Jog', 2)).toBe('Jog, Monday 19 October, 1 of 2 sets')
  })

  it('saves a press and a rest day to the day’s own week', async () => {
    mountApp(withWindow())
    usePlannerStore().setWeekView('last7')
    await settle()
    const trackers = useTrackersStore()
    await cells('xup', 'Dips')[0]!.trigger('click')
    await settle()
    // Saturday is the week before's sixth day.
    expect(trackers.markOf('xup', 'dips', 5, LAST)).not.toBeNull()
    expect(trackers.markOf('xup', 'dips', 5, WEEK)).toBeNull()
    await grid('xup').findAll('[data-slot="rest-day-button"]')[1]!.trigger('click')
    await settle()
    expect(trackers.restDays('xup', LAST)[6]).toBe(true)
    expect(trackers.restDays('xup', WEEK).some(Boolean)).toBe(false)
  })
})

describe('a phone’s strip of days, whose rows are the weeks on show’s (K252, K386, K389)', () => {
  const LAST = '2026-10-12'
  // jsdom scrolls nothing, and has no scrollTo.
  beforeEach(() => {
    Element.prototype.scrollTo = (() => {}) as Element['scrollTo']
  })
  afterEach(() => {
    delete (Element.prototype as Partial<Element>).scrollTo
  })
  /** The app on a phone in Mon–Sun: the strip holds four weeks, this one on show. */
  async function onPhone(state: CachedState): Promise<ReturnType<typeof usePlannerStore>> {
    mountApp(state)
    const planner = usePlannerStore()
    planner.stripScreen = true
    await settle()
    return planner
  }
  const emptyAdd = (id: string) => grid(id).find('[data-testid="empty-add"]').exists()

  it('has no screen for a removed tracker this week, and has it back in the weeks it had (K510)', async () => {
    const state = withFour()
    state.sections.xup!.plans = { [LAST]: state.sections.xup!.plans[WEEK]! }
    state.trackers.find((t) => t.id === 'xup')!.endWeek = WEEK
    const planner = await onPhone(state)
    const screen = () => wrapper.find('section[data-tracker="xup"]').exists()
    expect(planner.weeks).toContain(LAST)
    expect(screen()).toBe(false)
    planner.setStripRest('2026-10-18')
    await settle()
    expect(screen()).toBe(true)
    expect(names('xup')).toEqual(['Dips'])
    expect(
      cells('xup', 'Dips').some((c) => / 1[2-8] October/.test(c.attributes('aria-label')!)),
    ).toBe(true)
    planner.setStripRest(null)
    await settle()
    expect(screen()).toBe(false)
  })

  it('reaches earlier weeks by the arrows once every tracker has been removed (K510)', async () => {
    const state = withFour()
    for (const t of state.trackers) t.endWeek = WEEK
    const planner = await onPhone(state)
    expect(useTrackersStore().shown).toEqual([])
    planner.prevWeek()
    await settle()
    expect(planner.rowWeeks).toEqual([LAST])
    expect(useTrackersStore().shown).toHaveLength(state.trackers.length)
    planner.setStripRest(null)
    await settle()
    planner.nextWeek()
    await settle()
    expect(planner.stripLast).toBeNull()
  })

  it('keeps the rows of a tracker made this week as the strip goes back before it', async () => {
    const state = withFour()
    state.trackers.find((t) => t.id === 'xup')!.startWeek = WEEK
    const planner = await onPhone(state)
    expect(names('xup')).toEqual(['Dips'])
    planner.setStripRest('2026-10-18')
    await settle()
    expect(planner.rowWeeks).toEqual([LAST])
    expect(names('xup')).toEqual(['Dips'])
  })

  it('offers no Add on a tracker with nothing in it, but in a week it has', async () => {
    const state = withFour()
    state.trackers.find((t) => t.id === 'xup')!.startWeek = WEEK
    state.sections.xup!.plans = {}
    const planner = await onPhone(state)
    expect(emptyAdd('xup')).toBe(true)
    planner.setStripRest('2026-10-18')
    await settle()
    expect(emptyAdd('xup')).toBe(false)
  })

  it('reads a row’s plan and its change from the weeks on show, not a later one', async () => {
    const state = emptyState()
    // 2 × 10 last week; this week 2 × 12, then 2 × 15 from Wednesday.
    const pushUps = (reps: number) => ({ id: 'pu', name: 'Push Ups', sets: 2, reps, target: 3 })
    state.sections.exercise.plans = { [LAST]: [pushUps(10)], [WEEK]: [pushUps(15)] }
    state.sections.exercise.days = {
      [WEEK]: { '0': { pu: { reps: 12 } }, '1': { pu: { reps: 12 } } },
    }
    const planner = await onPhone(state)
    const chips = () =>
      grid('exercise')
        .findAll('[data-slot="chip"]')
        .map((c) => c.text())
        .join(' ')
    expect(chips()).toContain('from Wed')
    planner.setStripRest('2026-10-18')
    await settle()
    expect(chips()).not.toContain('from Wed')
    expect(chips()).toContain('2 × 10')
  })
})

describe('moving rows in Edit plan (K276)', () => {
  it('gives each row a grip there and nowhere else, and saves a move as the week’s plan', async () => {
    mountApp(withCardio())
    expect(grid('cardio').find('[data-slot="row-grip"]').exists()).toBe(false)
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    await settle()
    const grip = () => grid('cardio').findAll('[data-slot="row-grip"]')[1]!
    expect(grip().attributes('aria-label')).toBe('Move Running')
    await grip().trigger('keydown', { key: ' ' })
    await settle()
    expect(byId('arrange-said-cardio').text()).toBe(
      'Running picked up, 2 of 2. Up and Down move it.',
    )
    await grip().trigger('keydown', { key: 'ArrowUp' })
    await settle()
    await grid('cardio').findAll('[data-slot="row-grip"]')[0]!.trigger('keydown', { key: ' ' })
    await settle()
    expect(names('cardio')).toEqual(['Running', 'Cycling'])
    expect(
      useTrackersStore()
        .plansOf('cardio')
        [WEEK]!.map((it) => it.id),
    ).toEqual(['ru', 'cy'])
    expect(byId('arrange-said-cardio').text()).toBe('Running put down.')
  })

  it('refuses a move on a programme tracker, whose plan is its programme’s', async () => {
    mountApp(withCardio())
    useTrackersStore().setProgrammes(['cardio'])
    expect(useTrackersStore().arrange('cardio', [RUNNING, CYCLING])).toBe(false)
  })
})

describe('TrackerSection: a short screen’s title line (K284, K374)', () => {
  beforeEach(() => screenIs(SHORT))

  const line = (id: string) =>
    wrapper.get(`section[data-tracker="${id}"] [data-slot="section-header"]`)
  const lineMenu = (id: string) => byId(`line-sidebar-toggle-${id}`)

  it('starts each line with Menu, then the name, the first ending with the week; Menu opens the sidebar for its tracker', async () => {
    mountApp(withCardio())
    await flushPromises()
    for (const [id, name] of [
      ['exercise', 'Strength'],
      ['cardio', 'Cardio'],
      ['diet', 'Food'],
    ] as const) {
      // The line is everyone's here, not a screen reader's only.
      expect(line(id).classes()).not.toContain('full:sr-only')
      const toggle = lineMenu(id)
      expect(toggle.attributes('aria-label')).toBe('Menu')
      expect(toggle.attributes('data-place')).toBe('line')
      expect(toggle.attributes('data-tracker')).toBe(id)
      expect(toggle.attributes('aria-haspopup')).toBe('dialog')
      // Only on a short screen, which has no band.
      const box = toggle.element.closest('div.hidden')!
      expect(box.className).toContain('short:flex')
      const title = line(id).get('h2')
      expect(title.text()).toBe(name)
      expect(toggle.element.compareDocumentPosition(title.element)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
      // Edit plan's week and Save are Edit plan's only.
      expect(has(`bar-pull-${id}`)).toBe(false)
      expect(has(`line-done-${id}`)).toBe(false)
    }
    // The first line ends with the page's title, the week, since the bar is out of sight (K285).
    expect(line('exercise').get('[data-slot="section-page"]').text()).toBe(
      usePlannerStore().barLabel,
    )
    expect(line('cardio').find('[data-slot="section-page"]').exists()).toBe(false)
    // Cardio's Menu opens the sidebar for Cardio, whatever is on show.
    await lineMenu('cardio').trigger('click')
    await flushPromises()
    const add = sidebarItem('sidebar-add')!
    const group = add.closest('ul')!
    expect(document.getElementById(group.getAttribute('aria-labelledby')!)!.textContent).toBe(
      'Cardio',
    )
    expect(add.textContent).toContain('Add cardio')
    expect(sidebarItem('sidebar-delete-cardio')).not.toBeNull()
    add.click()
    await settle()
    expect(location.hash).toBe('#/new/cardio')
  })

  it('ends each line in Edit plan with its week, which brings the bar down, and the green Save', async () => {
    await mountConfig(withCardio())
    const label = usePlannerStore().barLabel
    for (const id of ['exercise', 'cardio', 'diet']) {
      const week = byId(`bar-pull-${id}`)
      expect(week.text()).toBe(label)
      expect(week.attributes('aria-label')).toBe(`${label}: week and actions`)
      expect(week.attributes('aria-expanded')).toBe('false')
      const done = byId(`line-done-${id}`)
      expect(done.attributes('aria-label')).toBe('Save, leave Edit plan')
      expect(done.attributes('data-variant')).toBe('save')
      expect(done.attributes('aria-keyshortcuts')).toBe('E')
      expect(week.element.compareDocumentPosition(done.element)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
      // Menu stays at the line's start.
      expect(has(`line-sidebar-toggle-${id}`)).toBe(true)
    }
    await byId('bar-pull-cardio').trigger('click')
    expect(byId('bar-pull-cardio').attributes('aria-expanded')).toBe('true')
    await byId('bar-pull-cardio').trigger('click')
    expect(byId('bar-pull-cardio').attributes('aria-expanded')).toBe('false')
    // Save leaves Edit plan, and the week and Save go with it.
    await byId('line-done-cardio').trigger('click')
    await flushPromises()
    expect(usePlannerStore().configMode).toBe(false)
    expect(has('line-done-cardio')).toBe(false)
    expect(has('bar-pull-cardio')).toBe(false)
  })

  it('puts focus on the line’s Menu when Save leaves Edit plan with focus on it', async () => {
    await mountConfig(withCardio())
    const done = byId('line-done-cardio')
    ;(done.element as HTMLElement).focus()
    await done.trigger('click')
    await flushPromises()
    expect(usePlannerStore().configMode).toBe(false)
    expect(document.activeElement).toBe(lineMenu('cardio').element)
  })

  it('steps the daily target right after the title, and holds it between 1 and 8', async () => {
    await mountConfig()
    const target = line('exercise').get('[data-testid="exercise-a-day"]')
    // On the line, not in the grid's corner.
    expect(wrapper.find('[data-testid="exercise-grid"] th [data-slot="day-target"]').exists()).toBe(
      false,
    )
    expect(
      line('exercise').get('h2').element.compareDocumentPosition(target.element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    const up = () => target.get('button[aria-label="More exercises a day"]')
    const down = () => target.get('button[aria-label="Fewer exercises a day"]')
    await up().trigger('click')
    expect(useTrackersStore().dailyTarget('exercise')).toBe(4)
    expect(target.get('[role="spinbutton"]').attributes('aria-valuenow')).toBe('4')
    for (let i = 0; i < 6; i++) await down().trigger('click')
    expect(useTrackersStore().dailyTarget('exercise')).toBe(1)
    expect(down().attributes('aria-disabled')).toBe('true')
  })

  it('has no daily target on a kind without one', async () => {
    await mountConfig(withCardio())
    expect(has('cardio-a-day')).toBe(false)
    expect(line('cardio').find('[data-slot="day-target"]').exists()).toBe(false)
  })

  it('deletes the tracker from the sidebar its line’s Menu opens, asking first, focus back on that Menu after Cancel', async () => {
    await mountConfig(withCardio())
    async function deleteCardio(): Promise<void> {
      laidOut(lineMenu('cardio').element)
      await lineMenu('cardio').trigger('click')
      await flushPromises()
      sidebarItem('sidebar-delete-cardio')!.click()
      await flushPromises()
    }
    await deleteCardio()
    expect(dialog()!.querySelector('h2')!.textContent).toBe('Remove Cardio?')
    await answer('Cancel')
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food'])
    expect(document.activeElement).toBe(lineMenu('cardio').element)
    await deleteCardio()
    await answer('Remove')
    expect(headings()).toEqual(['Strength', 'Food'])
  })
})

describe('TrackerSection: a plain tracker’s Work page (K289, K291)', () => {
  it('opens the Work page from the sidebar’s Progress, and comes back to Menu, the page on its tracker', async () => {
    mountApp(withCardio())
    await flushPromises()
    await onShow('cardio')
    await pickInSidebar('sidebar-progress')
    await settle()
    expect(location.hash).toBe('#/work/cardio')
    const page = byId('tracker-work-page')
    expect(page.get('h1').text()).toBe('Cardio')
    await page.get('[data-testid="back-to-week"]').trigger('click')
    await settle()
    expect(band().get('[data-testid="band-name"]').text()).toBe('Cardio')
    expect(document.activeElement).toBe(menu('band').element)
  })

  it('has no Work link left on the title line outside a short screen (K291 retired)', async () => {
    mountApp(withCardio())
    await flushPromises()
    const header = wrapper.get('section[data-tracker="exercise"] [data-slot="section-header"]')
    expect(header.find('a[aria-label="Work for Strength"]').exists()).toBe(false)
    expect(header.text()).not.toContain('Work')
  })

  it('opens the week for a Work address naming a food tracker or one the account lacks', async () => {
    mountApp()
    location.hash = '#/work/diet'
    await settle()
    expect(has('tracker-work-page')).toBe(false)
    expect(location.hash).toBe('')
    location.hash = '#/work/xnone'
    await settle()
    expect(has('tracker-work-page')).toBe(false)
  })
})

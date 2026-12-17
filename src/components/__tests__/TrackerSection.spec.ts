/**
 * One TrackerSection per tracker the week shows (K123): its heading, grid, daily target and Add
 * by kind; the arrows between trackers; Edit plan's pen (K124) and Delete tracker (K122); and the
 * new tracker page that Add tracker opens (K124).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import NewTrackerPage from '@/components/NewTrackerPage.vue'
import { useDetailsStore } from '@/stores/details'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { CACHE_PREFIX, type SyncState } from '@/stores/sync'
import { MAX_TRACKERS, type Tracker } from '@/lib/trackers'
import { trackerView } from '@/lib/__tests__/trackerView'
import type { FakeApi } from '@/lib/__tests__/fakeApi'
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

/** Mount the app signed in as alice, with `cache` on the device as her account. */
function mountApp(cache: SyncState = emptyState()): VueWrapper {
  api = signedIn(cache)
  api.stall('GET', '/state') // the cache is the account here
  const a = api.accounts.get(USER)!
  for (const t of cache.trackers.slice(3)) a.trackers.push({ ...t })
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  return wrapper
}

async function mountConfig(cache?: SyncState): Promise<VueWrapper> {
  mountApp(cache)
  await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
  return wrapper
}

const byId = (testid: string) => wrapper.get(`[data-testid="${testid}"]`)
const has = (testid: string) => wrapper.find(`[data-testid="${testid}"]`).exists()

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
  return wrapper.findAll('section[data-planner-screen] h2').map((h) => h.text())
}

/** Lets the hash change and the page it opens settle. */
async function settle(): Promise<void> {
  for (let i = 0; i < 4; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

/**
 * Names the new item on its page, which adds it (Enter, K259), then goes Back to the week as the
 * page's link does.
 */
async function addNamed(page: Omit<DOMWrapper<Element>, 'exists'>, name: string): Promise<void> {
  const field = page.get('[data-testid="item-name-field"]')
  await typeTitle(field, name)
  await field.trigger('keydown', { key: 'Enter' })
  await settle()
  await page.get('[data-testid="back-to-week"]').trigger('click')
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

  it('shows each tracker by its name, in position order, with its heading id', () => {
    mountApp()
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food'])
    const ids = wrapper.findAll('section[data-planner-screen]').map((s) => s.attributes())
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
    expect(chips).toEqual([['Run'], ['3 × 20 steps']])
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
  it('goes from each tracker to the next and back, named for where the arrow goes (K42)', () => {
    mountApp(withFour())
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food', 'Upper body'])
    const screens = wrapper.findAll('section[data-planner-screen]')
    const arrows = screens.map((s) =>
      s
        .findAll('button[aria-label^="Go to"], button[aria-label^="Back to"]')
        .map((b) => [b.attributes('data-testid'), b.attributes('aria-label')]),
    )
    expect(arrows).toEqual([
      [['to-cardio', 'Go to Cardio']],
      [
        ['back-to-exercise', 'Back to Strength'],
        ['to-diet', 'Go to Food'],
      ],
      [
        ['back-to-cardio', 'Back to Cardio'],
        ['to-xup', 'Go to Upper body'],
      ],
      [['back-to-diet', 'Back to Food']],
    ])
    // Each tracker after the first starts a page of its own on paper (K97).
    expect(screens.map((s) => s.classes().includes('print:break-before-page'))).toEqual([
      false,
      true,
      true,
      true,
    ])
  })

  it('takes the Add words and the daily target from the kind, not the tracker', async () => {
    await mountConfig(withFour())
    expect(byId('add-exercise').text()).toBe('Add exercise')
    expect(byId('add-cardio').text()).toBe('Add cardio')
    expect(byId('add-diet').text()).toBe('Add food')
    expect(byId('add-xup').text()).toBe('Add exercise')
    // A strength tracker of the account's own has its own daily target, 2 a day.
    const target = byId('xup-a-day')
    expect(target.get('[role="spinbutton"]').attributes('aria-valuenow')).toBe('2')
    expect(target.find('button[aria-label="More exercises a day"]').exists()).toBe(true)
    expect(byId('diet-a-day').find('button[aria-label="Fewer foods a day"]').exists()).toBe(true)
    // Cardio has none (K90).
    const cardio = wrapper.get('#tracker-cardio-heading').element.closest('header')!
    expect(cardio.querySelector('[data-slot="day-target"]')).toBeNull()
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

  it('opens the new item page of the tracker whose Add was pressed', async () => {
    await mountConfig(withFour())
    await byId('add-xup').trigger('click')
    await settle()
    expect(location.hash).toBe('#/new/xup')
    const page = byId('new-item-page')
    expect(page.get('[data-testid="item-type"]').text()).toBe('New exercise')
    await addNamed(page, 'Rows')
    expect(names('xup')).toEqual(['Rows', 'Dips'])
    expect(document.activeElement).toBe(byId('add-xup').element)
  })
})

describe('TrackerSection: Add from the blank space (K236)', () => {
  /** A press at `y` in the window, as a mouse or a finger lands it, on `el`. */
  function press(el: Element, y = 500): void {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientY: y }))
  }
  /** The tracker's grid ends at `bottom` in the window (jsdom lays nothing out). */
  function gridEndsAt(id: string, bottom: number): void {
    const table = grid(id).element
    vi.spyOn(table, 'getBoundingClientRect').mockReturnValue({ bottom } as DOMRect)
  }
  /** The tracker's screen: a press at y 500 is under its grid, whose foot jsdom puts at 0. */
  const blank = (id: string) => wrapper.get(`section[data-tracker="${id}"]`).element

  it('shows nothing under the list until the blank space is pressed, then the kind’s Add', async () => {
    mountApp(withFour())
    await flushPromises()
    expect(has('blank-add-xup')).toBe(false)
    press(blank('xup'))
    await flushPromises()
    expect(byId('blank-add-xup').text()).toBe('Add exercise')
    // Cardio takes its own words, as Edit plan's Add does.
    press(blank('cardio'))
    await flushPromises()
    expect(byId('blank-add-cardio').text()).toBe('Add cardio')
    // One at a time: the press on Cardio's space was a press elsewhere for Upper body.
    expect(has('blank-add-xup')).toBe(false)
  })

  it('takes a press anywhere under the grid that is not a control, and none above its foot', async () => {
    mountApp(withFour())
    await flushPromises()
    const section = wrapper.get('section[data-tracker="xup"]').element
    gridEndsAt('xup', 400)
    // A press in the grid's own space, between its cells, is above its foot.
    press(grid('xup').element, 300)
    await flushPromises()
    expect(has('blank-add-xup')).toBe(false)
    // An arrow is a control: it sprints and shows nothing.
    press(byId('back-to-diet').element, 700)
    await flushPromises()
    expect(has('blank-add-xup')).toBe(false)
    // The screen's own space below the grid counts, beside the arrow too.
    press(section, 700)
    await flushPromises()
    expect(has('blank-add-xup')).toBe(true)
  })

  it('opens the new item page, and comes back with Add showing and focus on it', async () => {
    mountApp(withFour())
    await flushPromises()
    press(blank('xup'))
    await flushPromises()
    await byId('blank-add-xup').trigger('click')
    await settle()
    expect(location.hash).toBe('#/new/xup')
    expect(byId('new-item-page').get('[data-testid="item-type"]').text()).toBe('New exercise')
    await addNamed(byId('new-item-page'), 'Rows')
    expect(names('xup')).toEqual(['Rows', 'Dips'])
    expect(document.activeElement).toBe(byId('blank-add-xup').element)
    // Once only: the next visit to the week starts with the space blank again.
    await byId('blank-add-xup').trigger('click')
    await settle()
    await byId('back-to-week').trigger('click')
    await settle()
    expect(has('blank-add-xup')).toBe(true)
  })

  it('hides on a press elsewhere, a wheel, a finger scrolling or Esc', async () => {
    mountApp(withFour())
    await flushPromises()
    const shown = async (): Promise<boolean> => {
      await flushPromises()
      return has('blank-add-xup')
    }
    for (const away of [
      () => press(document.body),
      () => window.dispatchEvent(new Event('wheel')),
      () => window.dispatchEvent(Object.assign(new Event('touchmove'), { touches: [] })),
      () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })),
    ]) {
      press(blank('xup'))
      expect(await shown()).toBe(true)
      away()
      expect(await shown()).toBe(false)
    }
    // A second press on the space keeps it, and so does a key other than Esc.
    press(blank('xup'))
    expect(await shown()).toBe(true)
    press(blank('xup'))
    expect(await shown()).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
    expect(await shown()).toBe(true)
  })

  it('hides when the week changes, and has no blank space in Edit plan', async () => {
    mountApp(withFour())
    await flushPromises()
    press(blank('xup'))
    await flushPromises()
    usePlannerStore().nextWeek()
    await flushPromises()
    expect(has('blank-add-xup')).toBe(false)
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    press(blank('xup'))
    await flushPromises()
    expect(has('blank-space-xup')).toBe(false)
  })

  it('keeps a row of space at the foot of a screen taller than the window, and none otherwise', async () => {
    // Each element's ResizeObserver callback, so the test can say when it changed size.
    const callbacks = new Map<Element, () => void>()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private callback: () => void) {}
        observe(el: Element): void {
          callbacks.set(el, this.callback)
        }
        unobserve(): void {}
        disconnect(): void {}
      },
    )
    mountApp(withFour())
    await flushPromises()
    // The first screen's: Strength, with its least height the window under the band.
    const section = blank('exercise') as HTMLElement
    const real = window.getComputedStyle
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) =>
      el === section ? ({ minHeight: '700px' } as CSSStyleDeclaration) : real(el, pseudo),
    )
    let height = 700
    Object.defineProperty(section, 'offsetHeight', { get: () => height })
    const space = () => wrapper.find('[data-testid="blank-space-exercise"]')
    const observed = () => callbacks.get(section)!()
    observed()
    await flushPromises()
    expect(space().exists()).toBe(false)
    height = 760
    observed()
    await flushPromises()
    expect(space().classes()).toContain('min-h-(--grid-row-max)')
    expect(has('blank-add-exercise')).toBe(false)
    // Measured without its own row, so the row never keeps a screen tall.
    Object.defineProperty(space().element, 'offsetHeight', { get: () => 82 })
    height = 782
    observed()
    await flushPromises()
    expect(space().exists()).toBe(false)
  })
})

describe('TrackerSection: adding items by kind', () => {
  it('adds a cardio item with a time and a distance, and syncs it', async () => {
    await mountConfig(withCardio())
    await byId('add-cardio').trigger('click')
    await settle()
    const add = byId('new-item-page')
    expect(add.get('[data-testid="item-type"]').text()).toBe('New cardio')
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
    await byId('add-diet').trigger('click')
    await settle()
    const add = byId('new-item-page')
    expect(add.get('[data-testid="item-type"]').text()).toBe('New food')
    await addNamed(add, 'Beans')
    expect(names('diet')[0]).toBe('Beans')
    expect(trackerView('diet').items[0]!.target).toBe(3)
    await flushPromises()
    const plan = api.accounts.get(USER)!.plans.diet[WEEK]!.items as { name: string }[]
    expect(plan[0]!.name).toBe('Beans')
  })
})

describe('TrackerSection: renaming with the pen (K121, K124)', () => {
  /** Presses Cardio's pen and gives its field. */
  async function startRename() {
    await byId('rename-cardio').trigger('click')
    await wrapper.vm.$nextTick()
    return wrapper.get<HTMLInputElement>('[data-testid="name-field-cardio"]')
  }

  it('has a pen in Edit plan only, named for the tracker', async () => {
    mountApp()
    expect(has('rename-cardio')).toBe(false)
    expect(has('delete-cardio')).toBe(false)
    expect(has('add-cardio')).toBe(false)
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(byId('rename-cardio').attributes('aria-label')).toBe('Rename Cardio')
  })

  it('turns the title into a field with the name selected; Enter saves and syncs it', async () => {
    await mountConfig()
    const field = await startRename()
    expect(document.activeElement).toBe(field.element)
    expect(field.element.value).toBe('Cardio')
    expect([field.element.selectionStart, field.element.selectionEnd]).toEqual([0, 6])
    expect(field.element.maxLength).toBe(60)
    // The h2 stays for a screen reader.
    expect(wrapper.get('#tracker-cardio-heading').classes()).toContain('sr-only')
    await field.setValue('  Running  ')
    await field.trigger('keydown', { key: 'Enter' })
    await wrapper.vm.$nextTick()
    expect(has('name-field-cardio')).toBe(false)
    expect(headings()).toEqual(['Strength', 'Running', 'Food'])
    expect(document.activeElement).toBe(byId('rename-cardio').element)
    expect(byId('to-cardio').attributes('aria-label')).toBe('Go to Running')
    await flushPromises()
    expect(api.tracker(USER, 'cardio')!.name).toBe('Running')
  })

  it('saves with Done, and leaves an unchanged name alone', async () => {
    await mountConfig()
    const rename = vi.spyOn(useTrackersStore(), 'renameTracker')
    let field = await startRename()
    await byId('rename-done-cardio').trigger('click')
    expect(rename).not.toHaveBeenCalled()
    field = await startRename()
    await field.setValue('Rides')
    await byId('rename-done-cardio').trigger('click')
    await wrapper.vm.$nextTick()
    expect(headings()).toEqual(['Strength', 'Rides', 'Food'])
  })

  it('puts the old name back on Escape, and keeps Edit plan on', async () => {
    await mountConfig()
    const field = await startRename()
    await field.setValue('Rides')
    await field.trigger('keydown', { key: 'Escape' })
    await wrapper.vm.$nextTick()
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food'])
    expect(usePlannerStore().configMode).toBe(true)
    expect(document.activeElement).toBe(byId('rename-cardio').element)
  })

  it('waits on an empty name with a message, and ignores Enter while composing', async () => {
    await mountConfig()
    const field = await startRename()
    await field.setValue('   ')
    await field.trigger('keydown', { key: 'Enter', isComposing: true })
    expect(wrapper.find('[role="alert"], [data-slot="inline-message"]').exists()).toBe(false)
    await field.trigger('keydown', { key: 'Enter' })
    await wrapper.vm.$nextTick()
    expect(field.attributes('aria-invalid')).toBe('true')
    const message = wrapper.get(`#${field.attributes('aria-describedby')}`)
    expect(message.text()).toBe('Enter a name.')
    expect(useTrackersStore().get('cardio')!.name).toBe('Cardio')
    await field.setValue('Rides')
    await field.trigger('keydown', { key: 'Enter' })
    await wrapper.vm.$nextTick()
    expect(headings()).toEqual(['Strength', 'Rides', 'Food'])
  })

  it('follows a rename from elsewhere while the draft is untouched, and keeps a typed one', async () => {
    await mountConfig()
    const field = await startRename()
    useTrackersStore().renameTracker('cardio', 'Rides')
    await wrapper.vm.$nextTick()
    expect(field.element.value).toBe('Rides')
    await field.setValue('Laps')
    useTrackersStore().renameTracker('cardio', 'Swims')
    await wrapper.vm.$nextTick()
    expect(field.element.value).toBe('Laps')
  })

  it('stops renaming when Edit plan closes', async () => {
    await mountConfig()
    await startRename()
    usePlannerStore().setConfigMode(false)
    await wrapper.vm.$nextTick()
    usePlannerStore().setConfigMode(true)
    await wrapper.vm.$nextTick()
    expect(has('name-field-cardio')).toBe(false)
    expect(has('rename-cardio')).toBe(true)
  })
})

describe('TrackerSection: Delete tracker (K122)', () => {
  it('asks first in the ConfirmDialog, and Cancel keeps the tracker', async () => {
    await mountConfig(withCardio())
    const button = byId('delete-cardio')
    expect(button.text()).toBe('Delete tracker')
    await button.trigger('click')
    await flushPromises()
    expect(dialog()!.querySelector('h2')!.textContent).toBe('Delete Cardio?')
    expect(dialog()!.textContent).toContain(
      'It comes off this week and the weeks after. Earlier weeks keep it.',
    )
    // Each sentence on a line of its own (K129).
    expect(dialog()!.querySelector('[data-slot="confirm-message"]')!.className).toContain(
      'whitespace-pre-line',
    )
    await answer('Cancel')
    expect(dialog()).toBeNull()
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food'])
    expect(useTrackersStore().get('cardio')!.endWeek).toBeNull()
    expect(document.activeElement).toBe(byId('delete-cardio').element)
  })

  it('ends the tracker from the week on screen; earlier weeks keep it with its marks', async () => {
    const cache = withCardio()
    cache.sections.cardio.plans['2026-10-12'] = [CYCLING]
    cache.sections.cardio.log = {
      '2026-10-12': { cy: ['great', null, null, null, null, null, null] },
    }
    await mountConfig(cache)
    await byId('delete-cardio').trigger('click')
    await flushPromises()
    await answer('Delete')
    expect(headings()).toEqual(['Strength', 'Food'])
    // Focus goes to the Add of the tracker that takes its screen.
    expect(document.activeElement).toBe(byId('add-diet').element)
    expect(byId('to-diet').attributes('aria-label')).toBe('Go to Food')
    expect(useTrackersStore().get('cardio')!.endWeek).toBe(WEEK)
    await flushPromises()
    expect(api.tracker(USER, 'cardio')!.endWeek).toBe(WEEK)
    // The week before still shows Cardio, with its marks.
    await wrapper.get('button[aria-label="Previous week"]').trigger('click')
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food'])
    expect(cells('cardio', 'Cycling')[0]!.attributes('aria-pressed')).toBe('true')
  })

  it('puts focus on the tracker before when the last goes, then on Add tracker', async () => {
    const cache = emptyState()
    cache.trackers = cache.trackers.filter((t) => t.id !== 'cardio')
    await mountConfig(cache)
    await byId('delete-diet').trigger('click')
    await flushPromises()
    await answer('Delete')
    expect(document.activeElement).toBe(byId('add-exercise').element)
    expect(has('to-diet')).toBe(false)
    await byId('delete-exercise').trigger('click')
    await flushPromises()
    await answer('Delete')
    expect(headings()).toEqual([])
    expect(document.activeElement).toBe(byId('add-tracker-button').element)
  })

  it('ends nothing when the week changes while it asks', async () => {
    await mountConfig()
    await byId('delete-cardio').trigger('click')
    await flushPromises()
    usePlannerStore().prevWeek()
    await answer('Delete')
    expect(useTrackersStore().get('cardio')!.endWeek).toBeNull()
  })
})

describe('the skip link (F15)', () => {
  it('points at the first tracker the week shows', async () => {
    const cache = emptyState()
    cache.trackers[0]!.endWeek = WEEK
    mountApp(cache)
    expect(byId('skip-to-today').attributes('href')).toBe('#tracker-cardio-heading')
    await wrapper.get('button[aria-label="Previous week"]').trigger('click')
    expect(byId('skip-to-today').attributes('href')).toBe('#tracker-exercise-heading')
  })
})

describe('Add tracker and the new tracker page (K124)', () => {
  async function openNewTracker() {
    await byId('add-tracker-button').trigger('click')
    await settle()
    return byId('new-tracker-page')
  }

  it('is a bar action before Settings, in Edit plan only', async () => {
    mountApp()
    expect(has('add-tracker-button')).toBe(false)
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    const actions = wrapper.findAll('[data-slot="bar-action"]').map((b) => b.text())
    expect(actions.indexOf('Add tracker')).toBe(actions.indexOf('Settings') - 1)
  })

  it('opens the page at #/new-tracker, framed like the new item page', async () => {
    await mountConfig()
    const page = await openNewTracker()
    expect(location.hash).toBe('#/new-tracker')
    expect(has('bar')).toBe(false)
    expect(wrapper.find('[data-slot="bar"]').exists()).toBe(false)
    expect(page.get('h1').text()).toBe('New tracker')
    // K128: no Starts row, no line over the control, and the row's heading is its only label.
    expect(page.findAll('h2').map((h) => h.text())).toEqual(['Kind'])
    expect(page.find('[data-testid="new-tracker-starts"]').exists()).toBe(false)
    expect(page.find('[data-slot="segmented-control-label"]').exists()).toBe(false)
    expect(page.find('[data-slot="segmented-control"] [aria-label="Kind"]').exists()).toBe(true)
    expect(page.text()).not.toContain('The kind is set once')
    expect(page.get('[data-testid="back-to-week"]').text()).toBe('Back to the week')
    expect(page.get('[data-testid="new-tracker-add"]').text()).toBe('Add tracker')
    const name = page.get<HTMLInputElement>('[data-testid="new-tracker-name"]')
    expect(document.activeElement).toBe(name.element)
    expect(name.element.maxLength).toBe(60)
  })

  it('offers the registry’s kinds and shows what the chosen one logs (K128)', async () => {
    await mountConfig()
    const page = await openNewTracker()
    const kinds = page.findAll('[data-slot="segmented-control"] button')
    expect(kinds.map((k) => k.text())).toEqual(['Strength', 'Cardio', 'Food', 'Mobility'])
    const lines = () =>
      page
        .get('[data-testid="new-tracker-kind-line"]')
        .findAll('p')
        .map((p) => p.text())
    expect(lines()).toEqual(['Log sets, reps, steps, time, runs and weight.'])
    await kinds[2]!.trigger('click')
    expect(lines()).toEqual(['Log portions.'])
    await kinds[3]!.trigger('click')
    expect(lines()).toEqual(['Log sets, reps, steps or hold time, each side, and runs.'])
  })

  it('asks for a name before adding anything', async () => {
    await mountConfig()
    const page = await openNewTracker()
    await page.get('form').trigger('submit')
    await flushPromises()
    const name = page.get<HTMLInputElement>('[data-testid="new-tracker-name"]')
    expect(name.attributes('aria-invalid')).toBe('true')
    expect(page.text()).toContain('Enter a name.')
    expect(document.activeElement).toBe(name.element)
    expect(useTrackersStore().list).toHaveLength(3)
    await name.setValue('Mobility')
    expect(name.attributes('aria-invalid')).toBeUndefined()
  })

  it('adds the tracker last, from the week on screen, and comes back to its Add', async () => {
    await mountConfig()
    usePlannerStore().prevWeek()
    const page = await openNewTracker()
    await page.get('[data-testid="new-tracker-name"]').setValue('  Rides ')
    await page.findAll('[data-slot="segmented-control"] button')[1]!.trigger('click')
    await page.get('form').trigger('submit')
    await settle()
    expect(has('new-tracker-page')).toBe(false)
    expect(usePlannerStore().configMode).toBe(true)
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food', 'Rides'])
    const added = useTrackersStore().ordered.at(-1)!
    expect(added).toMatchObject({ name: 'Rides', kind: 'cardio', startWeek: '2026-10-12' })
    expect(document.activeElement).toBe(byId(`add-${added.id}`).element)
    expect(byId(`add-${added.id}`).text()).toBe('Add cardio')
    await flushPromises()
    expect(api.tracker(USER, added.id)!.name).toBe('Rides')
    // The week before it doesn't show it.
    await wrapper.get('button[aria-label="Previous week"]').trigger('click')
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food'])
  })

  it('adds one tracker when Add tracker is pressed twice before the week opens', async () => {
    await mountConfig()
    const page = await openNewTracker()
    await page.get('[data-testid="new-tracker-name"]').setValue('Rides')
    const form = page.get('form')
    await form.trigger('submit')
    await form.trigger('submit')
    await settle()
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food', 'Rides'])
    expect(useTrackersStore().list).toHaveLength(4)
  })

  it('goes back on Cancel with focus on Add tracker, adding nothing', async () => {
    await mountConfig()
    const page = await openNewTracker()
    await page.get('[data-testid="new-tracker-name"]').setValue('Rides')
    await page.get('[data-testid="new-tracker-cancel"]').trigger('click')
    await settle()
    expect(has('new-tracker-page')).toBe(false)
    expect(useTrackersStore().list).toHaveLength(3)
    expect(document.activeElement).toBe(byId('add-tracker-button').element)
  })

  it('says so when the account holds the most trackers it can', async () => {
    const cache = emptyState()
    for (let i = 3; i < MAX_TRACKERS; i++)
      cache.trackers.push({ ...UPPER, id: `x${i}`, position: i, endWeek: '2026-10-12' })
    await mountConfig(cache)
    const page = await openNewTracker()
    await page.get('[data-testid="new-tracker-name"]').setValue('Rides')
    await page.get('form').trigger('submit')
    await flushPromises()
    expect(page.text()).toContain('An account holds at most 100 trackers, deleted ones included.')
    expect(has('new-tracker-page')).toBe(true)
  })

  it('takes no focus as a style-guide example', () => {
    setActivePinia(createPinia())
    const page = mount(NewTrackerPage, { props: { example: true }, attachTo: document.body })
    expect(document.activeElement).toBe(document.body)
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

describe('TrackerSection: Edit plan’s title line on a short screen (K284)', () => {
  /** Opens a tracker's More menu, as Enter on its button does. */
  async function openMore(id: string): Promise<void> {
    await byId(`more-${id}`).trigger('keydown', { key: 'Enter' })
    await flushPromises()
  }
  const menuText = () => document.querySelector('[role="menu"]')?.textContent ?? ''

  it('has Add as an icon after the pen, named for its tracker, and A’s key', async () => {
    await mountConfig()
    const add = byId('add-icon-exercise')
    expect(add.attributes('aria-label')).toBe('Add exercise to Strength')
    expect(add.attributes('title')).toBe('Add exercise')
    expect(add.attributes('aria-keyshortcuts')).toBe('A')
    expect(add.attributes('data-add')).toBeDefined()
    expect(add.element.parentElement!.className).toContain('edit:short:flex')
    await add.trigger('click')
    expect(location.hash).toBe('#/new/exercise')
  })

  it('steps the daily target from More, kept open, and holds it between 1 and 8', async () => {
    await mountConfig()
    expect(byId('more-exercise').attributes('aria-label')).toBe('More for Strength')
    await openMore('exercise')
    expect(menuText()).toContain('Exercises a day')
    expect(menuText()).toContain('3 per day')
    const up = () => document.querySelector<HTMLElement>('[data-testid="more-a-day-exercise"]')!
    const down = () => document.querySelector<HTMLElement>('[data-testid="fewer-a-day-exercise"]')!
    up().click()
    await flushPromises()
    expect(useTrackersStore().dailyTarget('exercise')).toBe(4)
    expect(menuText()).toContain('4 per day')
    // The pointerup after a press is marked handled, so Reka doesn't press the item again.
    const lift = new MouseEvent('pointerup', { bubbles: true, cancelable: true })
    up().dispatchEvent(lift)
    expect(lift.defaultPrevented).toBe(true)
    down().click()
    await flushPromises()
    expect(useTrackersStore().dailyTarget('exercise')).toBe(3)
    for (let i = 0; i < 6; i++) {
      down().click()
      await flushPromises()
    }
    expect(useTrackersStore().dailyTarget('exercise')).toBe(1)
    expect(down().hasAttribute('data-disabled')).toBe(true)
  })

  it('has no daily target in More for a kind without one, only Delete tracker', async () => {
    await mountConfig(withCardio())
    await openMore('cardio')
    expect(menuText()).not.toContain('a day')
    expect(document.querySelector('[data-testid="more-a-day-cardio"]')).toBeNull()
    expect(menuText()).toContain('Delete tracker')
  })

  it('deletes the tracker from More, asking first, focus back on More after Cancel', async () => {
    await mountConfig(withCardio())
    await openMore('cardio')
    document.querySelector<HTMLElement>('[data-testid="delete-menu-cardio"]')!.click()
    await flushPromises()
    expect(dialog()!.querySelector('h2')!.textContent).toBe('Delete Cardio?')
    await answer('Cancel')
    expect(headings()).toEqual(['Strength', 'Cardio', 'Food'])
    expect(document.activeElement).toBe(byId('more-cardio').element)
    await openMore('cardio')
    document.querySelector<HTMLElement>('[data-testid="delete-menu-cardio"]')!.click()
    await flushPromises()
    await answer('Delete')
    expect(headings()).toEqual(['Strength', 'Food'])
  })
})

describe('TrackerSection: a plain tracker’s Work page (K289, K291)', () => {
  it('ends a plain tracker’s title line with Work, which opens its Work page and comes back to it', async () => {
    mountApp(withCardio())
    const link = byId('work-link-exercise')
    expect(link.text()).toBe('Work')
    expect(link.attributes('href')).toBe('#/work/exercise')
    expect(link.attributes('aria-label')).toBe('Work for Strength')
    expect(link.get('svg').attributes('aria-hidden')).toBe('true')
    expect(has('work-link-cardio')).toBe(true)
    // A food tracker has no amounts, so no Work.
    expect(has('work-link-diet')).toBe(false)
    location.hash = '#/work/exercise'
    await settle()
    const page = byId('tracker-work-page')
    expect(page.get('h1').text()).toBe('Strength')
    await page.get('[data-testid="back-to-week"]').trigger('click')
    await settle()
    expect(document.activeElement).toBe(byId('work-link-exercise').element)
  })

  it('has no Work in Edit plan, where the title line holds Add and Delete tracker', async () => {
    await mountConfig(withCardio())
    expect(has('work-link-exercise')).toBe(false)
    expect(has('add-exercise')).toBe(true)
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

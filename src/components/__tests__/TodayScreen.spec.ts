/**
 * The Today screen (K432, K433), mounted in the real app: its two lists by tracker, the shared
 * DayMark, when it shows, what the band, the sidebar and the keys do on it, and Home.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import { useDetailsStore } from '@/stores/details'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { currentTracker } from '@/composables/screenSprint'
import { TODAY_SCREEN } from '@/lib/screens'
import { showScreen } from '@/lib/__tests__/showScreen'
import { openSidebar, sidebarItem } from '@/lib/__tests__/sidebarKit'
import { emptyState, signedIn, type CachedState } from '@/lib/__tests__/signedIn'
import type { Weekday } from '@/lib/storage'

// Friday 23 Oct 2026: the visible week is Mon 19 – Sun 25.
const NOW = new Date(2026, 9, 23, 18, 0)
const WEEK = '2026-10-19'
const FRI = 4
const _ = null

let wrapper: VueWrapper

/** Strength has Push-ups, Squats and Rows; Cardio Cycling; Food is empty. */
function account(): CachedState {
  const state = emptyState()
  state.sections.exercise.plans = {
    [WEEK]: [
      { id: 'pu', name: 'Push-ups', sets: 2, reps: 12, target: 2, group: 'Upper' },
      { id: 'sq', name: 'Squats', reps: 15, target: 3 },
      { id: 'ro', name: 'Rows', reps: 8, target: 0 },
    ],
  }
  state.sections.exercise.log = { [WEEK]: { sq: ['great', _, _, _, _, _, _] } }
  state.sections.cardio.plans = {
    [WEEK]: [{ id: 'cy', name: 'Cycling', duration: 1800, target: 2 }],
  }
  state.sections.diet.plans = { [WEEK]: [] }
  return state
}

/** The same with Push-ups in no group, so its row in the tracker isn't folded away. */
function ungrouped(): CachedState {
  const state = account()
  delete (state.sections.exercise.plans[WEEK]![0] as { group?: string }).group
  return state
}

async function mountApp(
  days: Record<string, Weekday[]> = { pu: ['fri'], cy: ['mon'] },
  state = account(),
): Promise<void> {
  signedIn(state).stall('GET', '/state') // the cache is the account here
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  for (const [item, recommendedDays] of Object.entries(days))
    useDetailsStore().adoptItem(item === 'cy' ? 'cardio' : 'exercise', item, WEEK, {
      recommendedDays,
    })
  await flushPromises()
}

const byId = (id: string) => wrapper.get(`[data-testid="${id}"]`)
const has = (id: string) => wrapper.find(`[data-testid="${id}"]`).exists()
/** A list's rows as "Tracker: name, its plan, a day that went by". */
function rows(list: 'today-planned' | 'today-any-day'): string[] {
  return byId(list)
    .findAll('section')
    .flatMap((group) =>
      group.findAll('[data-testid="today-row"]').map((row) => {
        const says = ['today-name', 'today-detail', 'today-missed'].flatMap((id) =>
          row.findAll(`[data-testid="${id}"]`).map((el) => el.text()),
        )
        return `${group.get('h4').text()}: ${says.join(', ')}`
      }),
    )
}
const mark = (from: Omit<DOMWrapper<Element>, 'exists'>, name: string) =>
  from
    .findAll('[data-slot="day-mark-button"]')
    .find((b) => b.attributes('aria-label')!.startsWith(`${name}, Friday`))!
const screens = () =>
  wrapper.findAll('section[data-planner-screen]').map((s) => s.attributes('data-tracker'))
async function press(key: string): Promise<KeyboardEvent> {
  const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  window.dispatchEvent(ev)
  await flushPromises()
  return ev
}

describe('the Today screen (K432, K433)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
  })
  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    history.replaceState(null, '', location.pathname)
  })

  it('reads the goal as the week’s day values have it today', async () => {
    const state = ungrouped()
    const items = state.sections.exercise.plans[WEEK]!
    // Squats' target went from 1 to 5 on Friday, so the week's goal is 3: 19 over 7, rounded up.
    Object.assign(items[1]!, { target: 5 })
    const before = { sq: { target: 1 } }
    state.sections.exercise.days = {
      [WEEK]: { 0: before, 1: before, 2: before, 3: before },
    }
    await mountApp({ pu: ['fri'] }, state)
    expect(rows('today-any-day')).toContain('Strength: Squats, 15 reps a set')
  })

  it('says the plan as it stands today, in a week that changed on a day (K502)', async () => {
    const state = ungrouped()
    // Two sets until today, and four from tomorrow.
    Object.assign(state.sections.exercise.plans[WEEK]![0]!, { sets: 4 })
    const two = { pu: { sets: 2 } }
    state.sections.exercise.days = { [WEEK]: { 0: two, 1: two, 2: two, 3: two, 4: two } }
    await mountApp({ pu: ['fri'] }, state)
    expect(rows('today-planned')).toEqual(['Strength: Push-ups, 2 sets of 12'])
  })

  it('leaves out a tracker that ended before this week, as the planner does (K510)', async () => {
    const state = account()
    state.trackers.find((t) => t.id === 'cardio')!.endWeek = WEEK
    state.settings = { ...state.settings!, weekView: 'last7' }
    await mountApp({}, state)
    expect(screens()).not.toContain('cardio')
    expect(rows('today-any-day').filter((r) => r.startsWith('Cardio'))).toEqual([])
  })

  it('comes first, with today’s plan and what can be done any day, by tracker', async () => {
    await mountApp()
    expect(screens()).toEqual([TODAY_SCREEN, 'exercise', 'cardio', 'diet'])
    expect(byId('band-name').text()).toBe('Today')
    // Its heading is for a screen reader alone, with no date and no count (K508).
    const heading = byId('today-planned').get('h3')
    expect(heading.text()).toBe('Planned for today')
    expect(heading.classes()).toContain('sr-only')
    expect(byId('today-any-day').get('h3').classes()).not.toContain('sr-only')
    expect(rows('today-planned')).toEqual(['Strength: Push-ups, 2 sets of 12'])
    expect(rows('today-any-day')).toEqual([
      'Strength: Squats, 15 reps a set',
      'Cardio: Cycling, 30 minutes, Planned for Mon',
    ])
  })

  it('shows a mark made here in the tracker, and one made there here', async () => {
    await mountApp(undefined, ungrouped())
    const today = byId('today-screen')
    await mark(today, 'Push-ups').trigger('click')
    expect(mark(byId('exercise-grid'), 'Push-ups').attributes('aria-label')).toContain('1 of 2')
    await mark(byId('exercise-grid'), 'Push-ups').trigger('click')
    expect(mark(today, 'Push-ups').attributes('aria-label')).toContain('2 of 2')
    // The row stays, and says the same: no count of the week (K502).
    expect(rows('today-planned')).toEqual(['Strength: Push-ups, 2 sets of 12'])
    await mark(today, 'Push-ups').trigger('keydown', { key: 'Delete' })
    expect(useTrackersStore().markOf('exercise', 'pu', FRI)).toBeNull()
  })

  it('names its mark as the tracker does, its recommended day included', async () => {
    await mountApp(undefined, ungrouped())
    for (const name of ['Push-ups', 'Squats'])
      expect(mark(byId('today-screen'), name).attributes('aria-label')).toBe(
        mark(byId('exercise-grid'), name).attributes('aria-label'),
      )
    expect(mark(byId('today-screen'), 'Push-ups').attributes('aria-label')).toContain('recommended')
  })

  it('lists the same whatever the recommended days’ colour (K416)', async () => {
    await mountApp()
    usePlannerStore().setRecommendedColour('none')
    await flushPromises()
    expect(rows('today-planned')).toHaveLength(1)
    expect(mark(byId('today-screen'), 'Push-ups').attributes('aria-label')).not.toContain(
      'recommended',
    )
  })

  it('says nothing is planned, and leaves out an empty Any day', async () => {
    await mountApp({ pu: ['sat', 'sun'], sq: ['sat', 'sun'], cy: ['sat', 'sun'] })
    expect(byId('today-planned').text()).toContain('Nothing planned for today.')
    expect(has('today-any-day')).toBe(false)
  })

  it('lists under Any day what its days still to come can’t finish (K478)', async () => {
    // Push-ups needs two days, and Saturday is one.
    await mountApp({ pu: ['sat'], sq: ['sat', 'sun'], cy: ['sat', 'sun'] })
    expect(rows('today-any-day')).toEqual(['Strength: Push-ups, 2 sets of 12'])
  })

  it('leaves out a tracker on its rest day', async () => {
    await mountApp()
    useTrackersStore().toggleRest('exercise', FRI)
    await flushPromises()
    expect(byId('today-planned').text()).toContain('Nothing planned for today.')
    expect(rows('today-any-day')).toEqual(['Cardio: Cycling, 30 minutes, Planned for Mon'])
  })

  it('goes with another week and Edit plan, and comes back with today', async () => {
    await mountApp()
    const planner = usePlannerStore()
    planner.prevWeek()
    await flushPromises()
    expect(screens()).toEqual(['exercise', 'cardio', 'diet'])
    planner.thisWeek()
    await flushPromises()
    expect(screens()[0]).toBe(TODAY_SCREEN)
    planner.setConfigMode(true)
    await flushPromises()
    expect(screens()).toEqual(['exercise', 'cardio', 'diet'])
  })

  it('hands focus to the first tracker’s heading as it goes, and leaves focus elsewhere alone', async () => {
    await mountApp()
    for (const [go, back] of [
      ['ArrowRight', 'ArrowLeft'],
      ['e', 'e'],
    ] as const) {
      ;(mark(byId('today-screen'), 'Push-ups').element as HTMLElement).focus()
      await press(go)
      expect(has('today-screen')).toBe(false)
      expect(document.activeElement?.id).toBe('tracker-exercise-heading')
      await press(back)
      expect(has('today-screen')).toBe(true)
      expect(document.activeElement?.id).toBe('tracker-exercise-heading')
    }
  })

  it('has no place in a week with no tracker', async () => {
    const state = account()
    for (const t of state.trackers) t.endWeek = WEEK
    await mountApp({}, state)
    expect(screens()).toEqual([])
  })

  it('has the messages while it shows, and hands them to the first tracker', async () => {
    await mountApp()
    const holder = () =>
      document.querySelector('[data-slot="banner"]')?.closest<HTMLElement>('[data-planner-screen]')
        ?.dataset.tracker
    const { useSyncStore } = await import('@/stores/sync')
    useSyncStore().status = 'offline'
    await flushPromises()
    expect(holder()).toBe(TODAY_SCREEN)
    usePlannerStore().prevWeek()
    await flushPromises()
    // The new week is read again, which says the server is back.
    useSyncStore().status = 'offline'
    await flushPromises()
    expect(holder()).toBe('exercise')
  })

  it('has no tracker’s group in the sidebar, and A and D do nothing; E opens the first tracker', async () => {
    await mountApp()
    await openSidebar()
    for (const id of [
      'sidebar-add',
      'sidebar-edit-plan',
      'sidebar-progress',
      'sidebar-delete-exercise',
    ])
      expect(sidebarItem(id)).toBeNull()
    expect(sidebarItem('sidebar-new-tracker')).not.toBeNull()
    await press('Escape')
    expect((await press('a')).defaultPrevented).toBe(false)
    expect((await press('d')).defaultPrevented).toBe(false)
    expect(location.hash).toBe('')
    await press('e')
    expect(usePlannerStore().configMode).toBe(true)
    expect(has('name-field-exercise')).toBe(true)
  })

  it('H comes back to it from another week, a tracker and Edit plan', async () => {
    await mountApp()
    usePlannerStore().prevWeek()
    await flushPromises()
    await press('h')
    await flushPromises()
    expect(usePlannerStore().otherWeek).toBe(false)
    expect(screens()[0]).toBe(TODAY_SCREEN)
    await press('e')
    await press('h')
    await flushPromises()
    expect(usePlannerStore().configMode).toBe(false)
    expect(currentTracker.value).toBe(TODAY_SCREEN)
  })

  it('is where a page opened from it goes back to, and a page from a tracker to the tracker', async () => {
    await mountApp()
    const open = async (hash: string) => {
      location.hash = hash
      window.dispatchEvent(new HashChangeEvent('hashchange'))
      await flushPromises()
    }
    await open('#/programmes')
    expect(byId('back-to-week').text()).toBe('Today')
    await open('#/')
    expect(currentTracker.value).toBe(TODAY_SCREEN)
    showScreen('cardio')
    await flushPromises()
    await open('#/programmes')
    expect(byId('back-to-week').text()).toBe('Cardio')
    await open('#/')
    expect(currentTracker.value).toBe('cardio')
  })

  it('asks for two columns with four planned or more, once Labs has them (K509)', async () => {
    const state = ungrouped()
    const plan = state.sections.exercise.plans[WEEK]!
    for (const id of ['ab', 'cd', 'ef']) plan.push({ id, name: id, reps: 8, target: 3 })
    await mountApp({ pu: ['fri'], ab: ['fri'], cd: ['fri'], ef: ['fri'], sq: ['fri'] }, state)
    const tile = () => byId('today-planned').get('[data-testid="today-tile"]')
    const places = () =>
      tile()
        .findAll('[data-testid="today-row"]')
        .map((row) => (row.element as HTMLElement).style.getPropertyValue('--row'))
    expect(tile().attributes('data-two')).toBeUndefined()
    expect(places()).toEqual(['', '', '', '', ''])
    usePlannerStore().setTodayColumns(2)
    await flushPromises()
    // Down the first column, then the second, in one list.
    expect(tile().attributes('data-two')).toBe('')
    expect(places()).toEqual(['1', '2', '3', '1', '2'])
    expect(tile().findAll('ul')).toHaveLength(1)
    // Any day's tiles keep one.
    for (const other of byId('today-any-day').findAll('[data-testid="today-tile"]'))
      expect(other.attributes('data-two')).toBeUndefined()
    // Three are short as they are.
    for (const id of ['ab', 'cd'])
      useDetailsStore().adoptItem('exercise', id, WEEK, { recommendedDays: ['mon'] })
    await flushPromises()
    expect(rows('today-planned')).toHaveLength(3)
    expect(tile().attributes('data-two')).toBeUndefined()
  })

  it('names its headings in order, and a tracker’s name is a button to its screen', async () => {
    await mountApp()
    const today = byId('today-screen')
    expect(today.get('h2').text()).toBe('Today')
    expect(today.attributes('aria-labelledby')).toBe(today.get('h2').attributes('id'))
    expect(today.get('h4 button').text()).toBe('Strength')
    // No line without a colour; the tracker's colour with one (K434).
    expect(today.get('h4 button').attributes('style') ?? '').not.toContain('--tracker')
    useTrackersStore().get('exercise')!.colour = 'teal'
    await flushPromises()
    expect(today.get('h4 button').attributes('style')).toContain('var(--tracker-teal)')
  })

  it('follows the app’s own today at midnight', async () => {
    await mountApp({ pu: ['sat'] })
    expect(byId('today-planned').text()).toContain('Nothing planned for today.')
    vi.setSystemTime(new Date(2026, 9, 24, 0, 1))
    usePlannerStore().refreshNow()
    await flushPromises()
    expect(rows('today-planned')).toEqual(['Strength: Push-ups, 2 sets of 12'])
  })
})

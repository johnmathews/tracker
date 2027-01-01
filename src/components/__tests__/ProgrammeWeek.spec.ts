/**
 * A programme tracker in the week (PlannerScreen card's programme screen, K146, spec §9.5): its
 * Work icon, by the week or on a short screen's title line, is named for "Week 4 of 8" and opens
 * the overview, and Add activity opens it with its form open (K511); a locked day has a lock by its name
 * and boxes that don't press, by the server's today; a paused activity's row reads its sentence in
 * place of its boxes; and Edit programme leaves its items alone.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { useDetailsStore } from '@/stores/details'
import { useSyncStore } from '@/stores/sync'
import type { Run } from '@/lib/programmes'
import type { Weekday } from '@/lib/storage'
import type { Tracker } from '@/lib/trackers'
import { USER, emptySection, emptyState, signedIn } from '@/lib/__tests__/signedIn'
import { showScreen, startOnTracker } from '@/lib/__tests__/showScreen'
import { openSidebar, pickInSidebar, sidebarItem } from '@/lib/__tests__/sidebarKit'
import type { FakeApi } from '@/lib/__tests__/fakeApi'
import { withProgrammes, type Call } from './programmesApi'
import RUN_JSON from '@/lib/__tests__/programmes/run.json'
import PAUSED_JSON from '@/lib/__tests__/programmes/run-paused.json'

const RUN = RUN_JSON as unknown as Run
const PAUSED = PAUSED_JSON as unknown as Run
// Thursday 12 Nov 2026 on the device, in programme week 4.
const NOW = new Date(2026, 10, 12, 9, 0)
const WEEK = '2026-11-09'
const NEXT = '2026-11-16'
const PROGRAMME: Tracker = {
  id: 't1',
  name: 'Beginner 5×5',
  kind: 'strength',
  position: 3,
  dailyTarget: 2,
  startWeek: '2026-10-19',
  endWeek: '2026-12-14',
  rev: 1,
}
const SUMMARY = {
  programmeId: RUN.programmeId,
  name: 'Beginner 5×5',
  status: 'running',
  week: 4,
  weeks: 8,
  start: RUN.start,
  end: RUN.end,
  pausedUntil: null,
  pausedSince: null,
  pauseReason: null,
  rev: RUN.rev,
}

/** The run's activities as a week's items, with each one's values that week. */
function items(run: Run, monday: string) {
  const week = run.grid.weeks.find((w) => w.monday === monday)!
  return run.grid.activities.map((a) => ({
    id: a.key,
    name: a.name,
    ...week.cells[a.key]!.values,
    target: week.cells[a.key]!.target,
  }))
}

let wrapper: VueWrapper
let api: FakeApi
let calls: Call[]
let extra: { today?: string; runs: Record<string, unknown> }

async function settle(): Promise<void> {
  for (let i = 0; i < 4; i++) {
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

/**
 * The app signed in as alice, with the programme tracker t1 running `run`, the server's today
 * `today`, and the state's summary of the run changed by `summary`. `hold` keeps the run's own
 * read from answering.
 */
async function mountWeek(
  run: Run = RUN,
  today = '2026-11-12',
  { summary = {}, hold = false }: { summary?: object; hold?: boolean } = {},
): Promise<void> {
  const cache = emptyState()
  cache.trackers.push({ ...PROGRAMME })
  const plans = { [WEEK]: items(run, WEEK), [NEXT]: items(run, NEXT) }
  cache.sections.t1 = { ...emptySection(), plans, revs: { [WEEK]: 1, [NEXT]: 1 } }
  api = signedIn(cache)
  const account = api.accounts.get(USER)!
  account.trackers.push({ ...PROGRAMME })
  account.plans.t1 = {
    [WEEK]: { items: plans[WEEK], rev: 1 },
    [NEXT]: { items: plans[NEXT], rev: 1 },
  }
  const listed = { ...SUMMARY, rev: run.rev, status: run.status, ...summary }
  const read = hold ? () => new Promise<never>(() => {}) : { body: run }
  ;({ calls, extra } = withProgrammes(
    api,
    { 'GET /runs/t1': read },
    { today, runs: { t1: listed } },
  ))
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  startOnTracker()
  await settle()
}

const screen = (id: string) => wrapper.get(`section[data-tracker="${id}"]`)
const heads = (id: string) => screen(id).findAll('[data-testid="day-head"]')
const marks = (id: string, item: string) =>
  screen(id)
    .findAll('[data-slot="day-mark-button"]')
    .filter((b) => b.attributes('aria-label')!.startsWith(`${item},`))

/** The sidebar's Progress item for the tracker on show, read from an opened sidebar, then closed. */
async function progress(id: string): Promise<HTMLElement | null> {
  showScreen(id)
  await openSidebar()
  const item = sidebarItem('sidebar-progress')
  const found = item ? (item.cloneNode(true) as HTMLElement) : null
  const hasAdd = sidebarItem('sidebar-add') !== null
  document.querySelector<HTMLElement>('[data-testid="sidebar-close"]')!.click()
  await flushPromises()
  found?.setAttribute('data-has-add', String(hasAdd))
  return found
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  sessionStorage.clear()
})

afterEach(() => {
  wrapper?.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  history.replaceState(null, '', '/')
})

describe('a programme tracker’s screen (K146)', () => {
  it('has Programme in the sidebar, named for the programme week, opening the overview, and an Add', async () => {
    await mountWeek()
    const item = (await progress('t1'))!
    expect(item.tagName).toBe('A')
    expect(item.getAttribute('href')).toBe('#/programme/t1')
    expect(item.textContent).toContain('Programme')
    expect(item.getAttribute('aria-label')).toBe('Week 4 of 8. Open the programme')
    expect(item.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true')
    expect(item.dataset.hasAdd).toBe('true')
    // An ordinary tracker's is Progress, which opens its Work page, and takes an Add.
    const other = (await progress('exercise'))!
    expect(other.getAttribute('href')).toBe('#/work/exercise')
    expect(other.textContent).toContain('Progress')
    expect(other.dataset.hasAdd).toBe('true')
  })

  it('has Add activity first and Edit programme next, and Add opens the overview with its form (K511)', async () => {
    await mountWeek()
    showScreen('t1')
    await openSidebar()
    expect(sidebarItem('sidebar-add')!.textContent).toBe('Add activityA')
    expect(sidebarItem('sidebar-edit-plan')!.textContent).toBe('Edit programmeE')
    sidebarItem('sidebar-add')!.click()
    await settle()
    expect(location.hash).toBe('#/programme/t1')
    expect(wrapper.find('[data-testid="programme-overview"]').exists()).toBe(true)
    const kind = () => document.querySelector('[data-testid="change-kind"]')
    expect(kind()!.textContent).toContain('Add activity')
    // Asked for once: the overview opened again by its own item has no form open.
    document.querySelector<HTMLElement>('[data-testid="change-cancel"]')!.click()
    await settle()
    location.hash = ''
    await settle()
    location.hash = '#/programme/t1'
    await settle()
    expect(wrapper.find('[data-testid="programme-overview"]').exists()).toBe(true)
    expect(kind()).toBeNull()
    history.replaceState(null, '', location.pathname)
  })

  it('has no worded Add in a week with no rows (K511)', async () => {
    const run: Run = structuredClone(RUN)
    run.grid.activities = []
    await mountWeek(run)
    showScreen('t1')
    await settle()
    expect(screen('t1').findAll('[data-testid="item-name"]')).toHaveLength(0)
    expect(screen('t1').find('[data-testid="empty-add"]').exists()).toBe(false)
    // An ordinary tracker's empty week has one.
    showScreen('cardio')
    await settle()
    expect(screen('cardio').find('[data-testid="empty-add"]').exists()).toBe(true)
  })

  it('opens the overview with its form by A too (K511)', async () => {
    await mountWeek()
    showScreen('t1')
    await settle()
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }),
    )
    await settle()
    expect(location.hash).toBe('#/programme/t1')
    expect(document.querySelector('[data-testid="change-kind"]')!.textContent).toContain(
      'Add activity',
    )
  })

  it('names the keyboard’s hidden edit button as the sidebar’s item, by the tracker on show (K512)', async () => {
    await mountWeek()
    const words = () => wrapper.get('[data-testid="edit-plan-button"]').text()
    showScreen('t1')
    await settle()
    expect(words()).toBe('Edit programme')
    showScreen('exercise')
    await settle()
    expect(words()).toBe('Edit tracker')
  })

  it('says Edit tracker on an ordinary tracker (K512)', async () => {
    await mountWeek()
    showScreen('exercise')
    await openSidebar()
    expect(sidebarItem('sidebar-edit-plan')!.textContent).toBe('Edit trackerE')
  })

  it('has no Add on a programme that has ended', async () => {
    await mountWeek(RUN, '2026-11-12', { summary: { status: 'ended' } })
    expect((await progress('t1'))!.dataset.hasAdd).toBe('false')
  })

  it('names the programme week of the week on screen, and a week a change split', async () => {
    await mountWeek()
    const label = async () => (await progress('t1'))!.getAttribute('aria-label')
    usePlannerStore().nextWeek()
    await settle()
    expect(await label()).toBe('Week 5 of 8. Open the programme')
    const split = structuredClone(RUN)
    split.grid.weeks[3]!.programmeWeeks = [4, 5]
    wrapper.unmount()
    await mountWeek(split)
    expect(await label()).toBe('Weeks 4 and 5 of 8. Open the programme')
  })

  it.each([
    ['running', undefined, 'Week 4 of 8. Open the programme'],
    ['upcoming', { status: 'upcoming', week: null }, 'Starts Fri 23 Oct. Open the programme'],
    ['ended', { status: 'ended', week: null }, 'The programme. Open the programme'],
  ] as const)(
    'words the state’s summary until the run has loaded: %s',
    async (_, summary, label) => {
      await mountWeek(RUN, '2026-11-12', { hold: true, ...(summary && { summary }) })
      expect((await progress('t1'))!.getAttribute('aria-label')).toBe(label)
    },
  )
})

describe('locked days (spec §8)', () => {
  it('locks each day before yesterday, by the server’s today, with no lock drawn (K232)', async () => {
    await mountWeek()
    const locked = heads('t1').map((h) => h.attributes('data-locked') !== undefined)
    expect(locked).toEqual([true, true, false, false, false, false, false])
    expect(heads('t1')[0]!.text()).toContain(', locked')
    expect(heads('t1')[0]!.find('svg').exists()).toBe(false)
    // An ordinary tracker has no locked day.
    expect(heads('exercise').some((h) => h.attributes('data-locked') !== undefined)).toBe(false)
  })

  it('leaves a locked day’s boxes as they are: they don’t press', async () => {
    await mountWeek()
    const [monday, , wednesday] = marks('t1', 'Back squat')
    expect(monday!.attributes('aria-disabled')).toBe('true')
    expect(monday!.attributes('aria-label')).toBe('Back squat, Monday 9 November, locked')
    await monday!.trigger('click')
    await settle()
    expect(useTrackersStore().markOf('t1', 'squat', 0)).toBeNull()
    expect(api.paths().some((p) => p.startsWith('PUT /ticks/t1'))).toBe(false)
    // Yesterday stays open for one day.
    expect(wednesday!.attributes('aria-disabled')).toBeUndefined()
    await wednesday!.trigger('click')
    await settle()
    // The squat has sets, so the press counts the first (K198).
    expect(useTrackersStore().markOf('t1', 'squat', 2)).toBe('partial-solid')
    expect(useTrackersStore().countOf('t1', 'squat', 2)).toBe(1)
  })

  it('leaves a locked day’s name as it is: a press marks no rest day (K220, K223)', async () => {
    await mountWeek()
    const names = () => screen('t1').findAll('[data-slot="rest-day-button"]')
    const monday = names()[0]!
    expect(monday.attributes('aria-disabled')).toBe('true')
    expect(monday.text()).toBe('Mon 9 November, locked, rest day')
    await monday.trigger('click')
    await settle()
    expect(useTrackersStore().restDays('t1')[0]).toBe(false)
    expect(names()[0]!.attributes('aria-pressed')).toBe('false')
    expect(api.paths().some((p) => p.startsWith('PUT /rest/t1'))).toBe(false)
    // Yesterday stays open, and so does a day still to come (a rest day planned ahead).
    for (const day of [2, 6]) {
      await names()[day]!.trigger('click')
      await settle()
      expect(names()[day]!.attributes('aria-pressed')).toBe('true')
    }
    expect(api.paths('PUT /rest/t1')).toEqual([`PUT /rest/t1/${WEEK}/2`, `PUT /rest/t1/${WEEK}/6`])
  })

  it('follows the server’s today, not the device’s clock', async () => {
    await mountWeek(RUN, '2026-11-13')
    const locked = heads('t1').map((h) => h.attributes('data-locked') !== undefined)
    expect(locked).toEqual([true, true, true, false, false, false, false])
  })
})

describe('Recommended days on a programme (K415, K419)', () => {
  const coloured = () =>
    marks('t1', 'Deadlift')
      .filter((b) => b.find('[data-recommended]').exists())
      .map((b) => b.attributes('aria-label')!.split(' ')[1])

  /** The week with the deadlift recommended every day, and not running on `off` this week. */
  async function mountWith(off?: Weekday[]): Promise<void> {
    const run = structuredClone(RUN)
    const cell = run.grid.weeks.find((w) => w.monday === WEEK)!.cells.deadlift!
    if (off) cell.off = off
    else delete cell.off
    await mountWeek(run)
    useDetailsStore().adoptItem('t1', 'deadlift', WEEK, {
      recommendedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
    })
    await settle()
  }

  it('colours every day in a week it runs all through', async () => {
    await mountWith()
    expect(coloured()).toHaveLength(7)
  })

  it('leaves out the days the activity isn’t running', async () => {
    await mountWith(['fri', 'sat', 'sun'])
    expect(coloured()).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday'])
    expect(marks('t1', 'Deadlift')[4]!.attributes('aria-label')).not.toContain('recommended')
  })
})

describe('Today, with a programme (K433)', () => {
  it('leaves out an activity on a day its programme isn’t running it', async () => {
    const run = structuredClone(RUN)
    const cells = run.grid.weeks.find((w) => w.monday === WEEK)!.cells
    cells.deadlift = { ...cells.deadlift!, off: ['thu'] }
    await mountWeek(run)
    const names = wrapper.findAll('[data-testid="today-name"]').map((n) => n.text())
    expect(names).toContain('Back squat')
    expect(names).not.toContain('Deadlift')
  })

  it('says today’s numbers when a change counts from a later day this week', async () => {
    const run = structuredClone(RUN)
    const row = run.grid.weeks.find((w) => w.monday === WEEK)!.cells.row!
    // The plan row holds the week's last value, as the server sends it.
    row.values!.weight = 40
    row.splits.weight = [
      { from: WEEK, value: 35 },
      { from: '2026-11-14', value: 40 },
    ]
    await mountWeek(run)
    const text = wrapper.get('[data-testid="today-screen"]').text()
    expect(text).toContain('35 kg')
    expect(text).not.toContain('40 kg')
  })
})

describe('a paused activity (spec §9.5)', () => {
  it('reads its sentence in place of its boxes, its name and chips staying', async () => {
    await mountWeek()
    // This week the deadlift ran until Thursday: its boxes show.
    expect(screen('t1').find('[data-testid="paused-row"]').exists()).toBe(false)
    usePlannerStore().nextWeek()
    await settle()
    const row = screen('t1').get('[data-testid="paused-row"]')
    expect(row.text()).toBe('Paused until Thu 26 Nov. Knee.')
    expect(row.attributes('colspan')).toBe('7')
    expect(row.find('svg').attributes('aria-hidden')).toBe('true')
    expect(marks('t1', 'Deadlift')).toHaveLength(0)
    expect(marks('t1', 'Back squat')).toHaveLength(7)
    expect(
      screen('t1')
        .findAll('[data-testid="item-name"]')
        .map((n) => n.text()),
    ).toContain('Deadlift')
  })

  it('carries a rest day’s band across a paused row, so the column never breaks (K224)', async () => {
    await mountWeek()
    usePlannerStore().nextWeek()
    await settle()
    // Next week is still to come: a rest day can be planned on it.
    await screen('t1').findAll('[data-slot="rest-day-button"]')[3]!.trigger('click')
    await settle()
    const row = screen('t1').get('[data-testid="paused-row"]')
    expect(row.attributes('data-rest')).toBe('')
    expect((row.element as HTMLElement).style.getPropertyValue('--rest-stops')).toContain(
      'calc(42.8571% + var(--rest-inset))',
    )
    // Back squat's boxes carry it in their own cells.
    const squat = row.element.closest('tbody')!.querySelectorAll('tr')[0]!
    expect(squat.querySelectorAll('td')[3]!.hasAttribute('data-rest')).toBe(true)
  })

  it('says only why when the pause has no end', async () => {
    await mountWeek(PAUSED)
    usePlannerStore().nextWeek()
    await settle()
    const rows = screen('t1').findAll('[data-testid="paused-row"]')
    expect(rows.map((r) => r.text())).toEqual([
      'Paused. A cold.',
      'Paused. A cold.',
      'Paused. A cold.',
      'Paused until Thu 26 Nov. Knee.',
      'Paused. A cold.',
    ])
  })

  it('leads with “Paused until …” in paused-ink at 600; the reason and icon stay quiet (K169)', async () => {
    await mountWeek()
    usePlannerStore().nextWeek()
    await settle()
    const row = screen('t1').get('[data-testid="paused-row"]')
    // The cell keeps ink-secondary at 400 for the reason and the icon.
    expect(row.classes()).toContain('text-ink-secondary')
    expect(row.classes()).not.toContain('font-semibold')
    const lead = row.get('[data-testid="paused-lead"]')
    expect(lead.text()).toBe('Paused until Thu 26 Nov.')
    expect(lead.classes()).toEqual(expect.arrayContaining(['text-paused-ink', 'font-semibold']))
    expect(row.findAll('.text-paused-ink')).toHaveLength(1)
    expect(row.find('svg').classes()).not.toContain('text-paused-ink')
    // Read aloud, the row is one sentence: the lead, a space, the reason.
    expect(row.element.textContent!.trim()).toBe('Paused until Thu 26 Nov. Knee.')
  })

  it('leads with “Paused.” alone in paused-ink when the pause has no end (K169)', async () => {
    await mountWeek(PAUSED)
    usePlannerStore().nextWeek()
    await settle()
    const row = screen('t1').findAll('[data-testid="paused-row"]')[0]!
    const lead = row.get('[data-testid="paused-lead"]')
    expect(lead.text()).toBe('Paused.')
    expect(lead.classes()).toEqual(expect.arrayContaining(['text-paused-ink', 'font-semibold']))
    expect(row.element.textContent!.trim()).toBe('Paused. A cold.')
  })

  it('reads the lead alone when the pause has no reason', async () => {
    const run: Run = structuredClone(RUN)
    const next = run.grid.weeks.find((w) => w.monday === NEXT)!
    next.cells.deadlift = { ...next.cells.deadlift!, reason: null }
    await mountWeek(run)
    usePlannerStore().nextWeek()
    await settle()
    const row = screen('t1').get('[data-testid="paused-row"]')
    expect(row.element.textContent!.trim()).toBe('Paused until Thu 26 Nov.')
    expect(row.get('[data-testid="paused-lead"]').text()).toBe('Paused until Thu 26 Nov.')
  })

  it('reads the run once, and again when the state says it changed', async () => {
    await mountWeek()
    const reads = () => calls.filter((c) => c.path === '/runs/t1').length
    expect(reads()).toBe(1)
    usePlannerStore().nextWeek()
    await useSyncStore().refresh()
    await settle()
    expect(reads()).toBe(1)
    ;(extra.runs.t1 as { rev: string }).rev = 'changed'
    await useSyncStore().refresh()
    await settle()
    expect(reads()).toBe(2)
  })
})

describe('Edit programme on a programme tracker (spec §9.5)', () => {
  it('leaves its rows alone: each links to its activity’s own page, and Add is the programme’s', async () => {
    await mountWeek()
    await pickInSidebar('sidebar-edit-plan')
    await settle()
    // On show, the sidebar has Delete tracker for it, as the line had (K122), and Add activity
    // (K511); the page's rows have no Add icon.
    showScreen('t1')
    await flushPromises()
    await openSidebar()
    expect(sidebarItem('sidebar-add')!.textContent).toContain('Add activity')
    expect(sidebarItem('sidebar-delete-t1')!.querySelector('span')!.textContent!.trim()).toBe(
      `Delete tracker ${screen('t1').get('h2').text()}`,
    )
    document.querySelector<HTMLElement>('[data-testid="sidebar-close"]')!.click()
    await flushPromises()
    expect(screen('t1').find('[data-testid="add-icon-t1"]').exists()).toBe(false)
    expect(screen('t1').get('[data-testid="item-name"]').attributes('href')).toBe('#/item/t1/squat')
    // The A key opens an ordinary tracker's new item page; a programme's is below.
    const key = () =>
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }),
      )
    showScreen('exercise')
    await flushPromises()
    key()
    await flushPromises()
    expect(location.hash).toBe('#/new/exercise')
    history.replaceState(null, '', location.pathname)
  })
})

describe('a paused activity in a rolling window (K243)', () => {
  it('reads its sentence across the paused week’s days only, its boxes on the others', async () => {
    await mountWeek()
    const planner = usePlannerStore()
    planner.setWeekView('last7')
    // Friday 13 to Thursday 19 November: this week's last three days, then next week's first four,
    // where the deadlift is paused.
    planner.nextWeek()
    await settle()
    const row = screen('t1').get('[data-testid="paused-row"]')
    expect(row.text()).toBe('Paused until Thu 26 Nov. Knee.')
    expect(row.attributes('colspan')).toBe('4')
    expect(marks('t1', 'Deadlift').map((b) => b.attributes('aria-label'))).toEqual([
      'Deadlift, Friday 13 November',
      'Deadlift, Saturday 14 November',
      'Deadlift, Sunday 15 November',
    ])
  })
})

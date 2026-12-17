import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import {
  CACHE_PREFIX,
  CONFLICT_NOTICE,
  OLD_CACHE_PREFIXES,
  OLD_OUTBOX_PREFIXES,
  OUTBOX_PREFIX,
  diff,
  normaliseState,
  stateFromApi,
  useSyncStore,
  type SyncState,
} from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { FakeApi } from '@/lib/__tests__/fakeApi'
import { USER, cached, emptyState } from '@/lib/__tests__/signedIn'
import type { PlanDaysByWeek } from '@/lib/plans'
import { parseExport, type ExportData } from '@/lib/transfer'

/**
 * A plan's day values through the sync store (docs/architecture.md §2, §7): a change from a day
 * goes out as the week's plan write with its `days`, `{}` to clear them; a conflict brings the
 * server's in; the cache keeps them; and the `-v10` names move to `-v11` whole (K14).
 */

// Friday 23 Oct 2026: the week is Mon 19 – Sun 25 and today is index 4.
const NOW = new Date(2026, 9, 23, 18, 0)
const WEEK = '2026-10-19'
const EX = 'exercise'
const PUSHUPS = { id: 'pu', name: 'Push-ups', reps: 12, target: 4 }
const SQUATS = { id: 'sq', name: 'Squats', reps: 15, target: 4 }
const V10_CACHE = OLD_CACHE_PREFIXES.find((p) => p.endsWith('-v10:'))!
const V10_OUTBOX = OLD_OUTBOX_PREFIXES.find((p) => p.endsWith('-v10:'))!

let api: FakeApi

function outbox(): unknown[] {
  return JSON.parse(localStorage.getItem(OUTBOX_PREFIX + USER) ?? '[]') as unknown[]
}

async function start(cache?: SyncState) {
  if (cache) localStorage.setItem(CACHE_PREFIX + USER, JSON.stringify(cache))
  const sync = useSyncStore()
  sync.start(USER, vi.fn<() => void>())
  await flushPromises()
  return { sync, trackers: useTrackersStore() }
}

/** A reload: a new page on the same storage, the last page's store stopped. */
async function reload() {
  useSyncStore().stop()
  setActivePinia(createPinia())
  return start()
}

async function settle(): Promise<void> {
  await nextTick()
  await flushPromises()
}

/** The plan writes sent, as `[path, body]`, in order. */
function planPuts(): [string, unknown][] {
  return api.calls
    .filter((c) => c.method === 'PUT' && c.path.startsWith('/plans/'))
    .map((c) => [c.path, c.body])
}

/** The server's copy of the week's plan. */
function saved() {
  return api.accounts.get(USER)!.plans.exercise[WEEK]
}

/** A cache with Push-ups and Squats planned this week at rev 1, as the server holds them. */
function planned(): ReturnType<typeof emptyState> {
  const s = emptyState()
  s.sections.exercise.plans = { [WEEK]: [PUSHUPS, SQUATS] }
  s.sections.exercise.revs = { [WEEK]: 1 }
  api.accounts.get(USER)!.plans.exercise[WEEK] = { items: [PUSHUPS, SQUATS], rev: 1 }
  return s
}

/** Push-ups as an edit stores them: the form gives each side, `false` here. */
const RAISED = { ...PUSHUPS, reps: 15, perSide: false }
/** Push-ups 12 → 15 from Wednesday: Monday and Tuesday keep 12. */
const FROM_WEDNESDAY = { '0': { pu: { reps: 12 } }, '1': { pu: { reps: 12 } } }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  setActivePinia(createPinia())
  api = new FakeApi()
  api.addUser(USER)
  api.signedIn = USER
  vi.stubGlobal('fetch', api.fetch)
})

afterEach(() => {
  useSyncStore().stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('a plan’s day values through sync', () => {
  it('sends a change from a day as the week’s plan write, with its day values', async () => {
    const { trackers } = await start(planned())
    trackers.updateItem(EX, 'pu', { name: 'Push-ups', reps: 15, perSide: false }, 2)
    await settle()
    expect(planPuts()).toEqual([
      [`/plans/exercise/${WEEK}`, { items: [RAISED, SQUATS], days: FROM_WEDNESDAY, rev: 1 }],
    ])
    expect(saved()).toEqual({ items: [RAISED, SQUATS], days: FROM_WEDNESDAY, rev: 2 })
    expect(cached().sections.exercise.days).toEqual({ [WEEK]: FROM_WEDNESDAY })
  })

  it('sends `{}` to clear them, never leaving the key out', async () => {
    const { trackers } = await start(planned())
    trackers.updateItem(EX, 'pu', { name: 'Push-ups', reps: 15, perSide: false }, 2)
    await settle()
    // The same change from Monday is the whole week's.
    trackers.updateItem(EX, 'pu', { name: 'Push-ups', reps: 15, perSide: false }, 0)
    await settle()
    expect(planPuts().at(-1)).toEqual([
      `/plans/exercise/${WEEK}`,
      { items: [RAISED, SQUATS], days: {}, rev: 2 },
    ])
    // The server keeps no day values for the week.
    expect(saved()).toEqual({ items: [RAISED, SQUATS], rev: 3 })
    expect(cached().sections.exercise).not.toHaveProperty('days')
    // A plan write with no day values to send still says so.
    trackers.changeTarget(EX, 'sq', 1, 0)
    await settle()
    expect(planPuts().at(-1)![1]).toEqual({
      items: [RAISED, { ...SQUATS, target: 5 }],
      days: {},
      rev: 3,
    })
  })

  it('queues an offline change with its day values, keeps it through a reload, and sends it once back', async () => {
    const { sync, trackers } = await start(planned())
    api.offline = true
    trackers.updateItem(EX, 'pu', { name: 'Push-ups', reps: 15, perSide: false }, 2)
    await settle()
    expect(sync.status).toBe('offline')
    expect(outbox()).toMatchObject([{ kind: 'plan', section: EX, week: WEEK }])
    expect(cached().sections.exercise.days).toEqual({ [WEEK]: FROM_WEDNESDAY })
    const again = await reload()
    expect(again.trackers.daysOf(EX, WEEK)).toEqual(FROM_WEDNESDAY)
    expect(again.trackers.setsOf(EX, 'pu', 0)).toBe(0)
    expect(again.trackers.dayItemsOf(EX, 1, WEEK)[0]).toEqual({ ...RAISED, reps: 12 })
    api.offline = false
    await again.sync.flush()
    expect(again.sync.pending).toBe(0)
    expect(planPuts().at(-1)).toEqual([
      `/plans/exercise/${WEEK}`,
      { items: [RAISED, SQUATS], days: FROM_WEDNESDAY, rev: 1 },
    ])
    expect(saved()).toEqual({ items: [RAISED, SQUATS], days: FROM_WEDNESDAY, rev: 2 })
  })

  it('takes the server’s day values with its plan on a conflict, and says so', async () => {
    const cache = planned()
    const theirs = { '0': { sq: { reps: 10 } } }
    api.accounts.get(USER)!.plans.exercise[WEEK] = {
      items: [PUSHUPS, SQUATS],
      days: theirs,
      rev: 2,
    }
    api.stall('GET', '/state') // the start-up read must not bring the server's copy in first
    const { sync, trackers } = await start(cache)
    trackers.updateItem(EX, 'pu', { name: 'Push-ups', reps: 15, perSide: false }, 2)
    await settle()
    // The same items at a stale rev are no match while the day values differ (F10).
    expect(planPuts()).toHaveLength(1)
    expect(sync.notice).toBe(CONFLICT_NOTICE)
    expect(trackers.itemsOf(EX)).toEqual([PUSHUPS, SQUATS])
    expect(trackers.daysOf(EX)).toEqual(theirs)
    expect(cached().sections.exercise.days).toEqual({ [WEEK]: theirs })
    expect(cached().sections.exercise.revs).toEqual({ [WEEK]: 2 })
    await settle()
    expect(planPuts()).toHaveLength(1) // adopting their copy queues nothing
  })

  it('takes a conflict’s plan with no day values as clearing the week’s', async () => {
    const cache = planned()
    cache.sections.exercise.days = { [WEEK]: { '0': { sq: { reps: 10 } } } }
    api.accounts.get(USER)!.plans.exercise[WEEK] = { items: [PUSHUPS], rev: 2 }
    api.stall('GET', '/state')
    const { trackers } = await start(cache)
    expect(trackers.daysOf(EX)).toEqual({ '0': { sq: { reps: 10 } } })
    trackers.changeTarget(EX, 'pu', 1, 0)
    await settle()
    expect(trackers.itemsOf(EX)).toEqual([PUSHUPS])
    expect(trackers.planDaysOf(EX)).toEqual({})
    expect(cached().sections.exercise).not.toHaveProperty('days')
  })

  it('reads each week’s day values from the state, against that week’s own plan', async () => {
    api.accounts.get(USER)!.plans.exercise = {
      [WEEK]: { items: [RAISED, SQUATS], days: FROM_WEDNESDAY, rev: 1 },
      '2026-10-12': { items: [PUSHUPS], rev: 1 },
    }
    const { trackers } = await start()
    expect(trackers.planDaysOf(EX)).toEqual({ [WEEK]: FROM_WEDNESDAY })
    expect(trackers.dayItemsOf(EX, 0)[0]).toEqual({ ...RAISED, reps: 12 })
    expect(cached().sections.exercise.days).toEqual({ [WEEK]: FROM_WEDNESDAY })
  })

  it('reads a state’s day values by the tracker’s kind, dropping what doesn’t fit', () => {
    const state = stateFromApi(
      {
        trackers: emptyState().trackers,
        detailsByWeek: {},
        sections: {
          exercise: {
            plans: { [WEEK]: [PUSHUPS], '2026-10-12': [PUSHUPS] },
            log: {},
            days: {
              [WEEK]: { '0': { pu: { reps: 10, distance: 3 }, nope: { reps: 1 } } },
              '2026-10-12': { '2': { pu: { reps: 12 } } },
              '2026-10-26': { '0': { pu: { reps: 1 } } },
            },
          },
          diet: { plans: { [WEEK]: [{ id: 'veg', name: 'Veg', target: 7 }] }, log: {}, days: 'x' },
        },
      },
      WEEK,
    )
    expect(state!.sections.exercise!.days).toEqual({ [WEEK]: { '0': { pu: { reps: 10 } } } })
    expect(state!.sections.diet).not.toHaveProperty('days')
  })

  it('keeps a cache’s day values, and reads a cache without them as none', () => {
    // A cache another tab wrote, with a value of the wrong type in it.
    const s = planned()
    s.sections.exercise.days = { [WEEK]: { '1': { sq: { reps: 10, sets: 'x' as never } } } }
    const state = normaliseState(JSON.parse(JSON.stringify(s)))
    expect(state!.sections.exercise!.days).toEqual({ [WEEK]: { '1': { sq: { reps: 10 } } } })
    expect(normaliseState(planned())!.sections.exercise).not.toHaveProperty('days')
  })

  it('queues a plan write when only the week’s day values differ', () => {
    /** A snapshot with this week's plan, and its day values when given. */
    const snapshot = (days?: PlanDaysByWeek): Parameters<typeof diff>[0] => ({
      trackers: Object.fromEntries(emptyState().trackers.map((t) => [t.id, t])),
      sections: {
        exercise: { plans: { [WEEK]: [RAISED] }, log: {}, details: {}, ...(days && { days }) },
        cardio: { plans: {}, log: {}, details: {} },
        diet: { plans: {}, log: {}, details: {} },
      },
      settings: { accent: '#30d158', goals: '', limits: '' } as Parameters<
        typeof diff
      >[0]['settings'],
    })
    const plan = [{ kind: 'plan', section: EX, week: WEEK }]
    expect(diff(snapshot(), snapshot({ [WEEK]: FROM_WEDNESDAY }))).toEqual(plan)
    expect(diff(snapshot({ [WEEK]: FROM_WEDNESDAY }), snapshot())).toEqual(plan)
    expect(
      diff(snapshot({ [WEEK]: FROM_WEDNESDAY }), snapshot({ [WEEK]: FROM_WEDNESDAY })),
    ).toEqual([])
  })

  it('exports the day values as planDays, and imports them with the weeks it adds', async () => {
    const { sync, trackers } = await start(planned())
    trackers.updateItem(EX, 'pu', { name: 'Push-ups', reps: 15, perSide: false }, 2)
    await settle()
    const file = sync.exportFile()
    expect(file.sections.exercise!.planDays).toEqual({ [WEEK]: FROM_WEDNESDAY })
    expect(file.sections.cardio).not.toHaveProperty('planDays')
    // Into an account without the week: the import brings it in with its day values.
    api.accounts.get(USER)!.plans.exercise = {}
    const parsed = parseExport(JSON.stringify(file))
    expect(parsed.ok).toBe(true)
    const result = await sync.importFile((parsed as { data: ExportData }).data)
    expect(result).toMatchObject({ ok: true })
    expect(saved()).toMatchObject({ items: [RAISED, SQUATS], days: FROM_WEDNESDAY })
    expect(trackers.planDaysOf(EX)).toEqual({ [WEEK]: FROM_WEDNESDAY })
  })
})

describe('the cache and outbox names (K14)', () => {
  it('are -v11 now, with -v10 the newest old name', () => {
    expect(CACHE_PREFIX).toBe('tracker-cache-v11:')
    expect(OUTBOX_PREFIX).toBe('tracker-outbox-v11:')
    expect(OLD_CACHE_PREFIXES[0]).toBe('tracker-cache-v10:')
    expect(OLD_OUTBOX_PREFIXES[0]).toBe('tracker-outbox-v10:')
  })
})

describe('moving a -v10 cache and outbox (K14)', () => {
  it('moves them whole, reads them as having no day values, and sends the queued plan without days', async () => {
    // Found in review: the -v10 code dropped the server's day values from its cache, so sending
    // `days: {}` with its queued plan would wipe a change made elsewhere. Left out, the server
    // keeps its own (D4).
    const s = planned()
    s.sections.exercise.plans = { [WEEK]: [RAISED, SQUATS] }
    localStorage.setItem(V10_CACHE + USER, JSON.stringify(s))
    localStorage.setItem(
      V10_OUTBOX + USER,
      JSON.stringify([{ kind: 'plan', section: EX, week: WEEK, id: 'a' }]),
    )
    const { sync, trackers } = await start()
    await settle()
    expect(localStorage.getItem(V10_CACHE + USER)).toBeNull()
    expect(localStorage.getItem(V10_OUTBOX + USER)).toBeNull()
    expect(planPuts()).toEqual([[`/plans/exercise/${WEEK}`, { items: [RAISED, SQUATS], rev: 1 }]])
    expect(sync.pending).toBe(0)
    expect(trackers.planDaysOf(EX)).toEqual({})
  })

  it('sends days again once the moved write is replaced by an edit on this code', async () => {
    const s = planned()
    s.sections.exercise.plans = { [WEEK]: [RAISED, SQUATS] }
    localStorage.setItem(V10_CACHE + USER, JSON.stringify(s))
    localStorage.setItem(
      V10_OUTBOX + USER,
      JSON.stringify([{ kind: 'plan', section: EX, week: WEEK, id: 'a' }]),
    )
    api.offline = true
    const { trackers } = await start()
    await settle()
    trackers.renameItem(EX, 'sq', 'Back squats')
    await settle()
    const queued = outbox() as { kind: string; keepDays?: boolean }[]
    expect(queued.filter((op) => op.kind === 'plan')).toHaveLength(1)
    expect(queued.find((op) => op.kind === 'plan')!.keepDays).toBeUndefined()
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import {
  CACHE_PREFIX,
  OLD_CACHE_PREFIXES,
  OLD_OUTBOX_PREFIXES,
  OUTBOX_PREFIX,
  QUOTA_NOTICE,
  REFUSED_NOTICE,
  diff,
  lateRestNotice,
  normaliseState,
  stateFromApi,
  useSyncStore,
  type SyncState,
} from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { usePlannerStore } from '@/stores/planner'
import type { ExportData } from '@/lib/transfer'
import { useDetailsStore } from '@/stores/details'
import { FakeApi } from '@/lib/__tests__/fakeApi'
import { USER, cached, emptyState } from '@/lib/__tests__/signedIn'

/**
 * Rest days (K218) through the sync store, and the move from the `-v8` names (K14, F1): a `-v8`
 * cache is the current format without rest days, so it moves whole, with its queued writes.
 */

const NOW = new Date(2026, 9, 23, 18, 0)
const WEEK = '2026-10-19'
const PUSHUPS = { id: 'pu', name: 'Push-ups', reps: 10, target: 4 }
const SQUATS = { id: 'sq', name: 'Squats', reps: 15, target: 4 }
const V8_CACHE = OLD_CACHE_PREFIXES.find((p) => p.endsWith('-v8:'))!
const V8_OUTBOX = OLD_OUTBOX_PREFIXES.find((p) => p.endsWith('-v8:'))!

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

async function settle(): Promise<void> {
  await nextTick()
  await flushPromises()
}

/** The writes sent, as `[path, body]`, in order. */
function puts(): [string, unknown][] {
  return api.calls.filter((c) => c.method === 'PUT').map((c) => [c.path, c.body])
}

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

describe('moving a -v8 cache and outbox (F1)', () => {
  /** A -v8 cache: Push-ups planned this week at rev 1 on the server, with a note at the week. */
  function v8(): ReturnType<typeof emptyState> {
    const s = emptyState()
    s.sections.exercise.plans = { [WEEK]: [PUSHUPS, SQUATS] }
    s.sections.exercise.revs = { [WEEK]: 1 }
    s.sections.exercise.details = { sq: { [WEEK]: { notes: 'Edited offline' } } }
    s.sections.exercise.detailRevs = { sq: { [WEEK]: 1 } }
    api.accounts.get(USER)!.plans.exercise[WEEK] = { items: [PUSHUPS], rev: 1 }
    api.accounts.get(USER)!.details.exercise = {
      sq: { [WEEK]: { doc: { notes: 'Before' }, rev: 1 } },
    }
    return s
  }

  it('keeps the cache and sends the plan and details writes it queued offline', async () => {
    localStorage.setItem(V8_CACHE + USER, JSON.stringify(v8()))
    localStorage.setItem(
      V8_OUTBOX + USER,
      JSON.stringify([
        { kind: 'plan', section: 'exercise', week: WEEK, id: 'a' },
        { kind: 'details', section: 'exercise', item: 'sq', week: WEEK, id: 'b' },
      ]),
    )
    const { sync, trackers } = await start()
    await settle()
    expect(localStorage.getItem(V8_CACHE + USER)).toBeNull()
    expect(localStorage.getItem(V8_OUTBOX + USER)).toBeNull()
    // The two writes as they were queued, and nothing lifted from plan notes: -v8 has details.
    expect(puts()).toEqual([
      [`/plans/exercise/${WEEK}`, { items: [PUSHUPS, SQUATS], rev: 1 }],
      [`/details/exercise/sq/${WEEK}`, { details: { notes: 'Edited offline' }, rev: 1 }],
    ])
    expect(sync.pending).toBe(0)
    expect(api.accounts.get(USER)!.plans.exercise[WEEK]).toEqual({
      items: [PUSHUPS, SQUATS],
      rev: 2,
    })
    expect(trackers.itemsOf('exercise')).toEqual([PUSHUPS, SQUATS])
    expect(useDetailsStore().rowsOf('exercise', 'sq')[WEEK]).toEqual({ notes: 'Edited offline' })
    expect(cached().sections.exercise.revs).toEqual({ [WEEK]: 2 })
  })

  it('keeps the current cache over a -v8 one, and still sends the -v8 outbox', async () => {
    const newer = v8()
    newer.sections.exercise.plans = { [WEEK]: [SQUATS] }
    localStorage.setItem(CACHE_PREFIX + USER, JSON.stringify(newer))
    localStorage.setItem(V8_CACHE + USER, JSON.stringify(v8()))
    localStorage.setItem(
      V8_OUTBOX + USER,
      JSON.stringify([{ kind: 'plan', section: 'exercise', week: WEEK, id: 'a' }]),
    )
    await start()
    await settle()
    expect(localStorage.getItem(V8_CACHE + USER)).toBeNull()
    expect(puts()).toEqual([[`/plans/exercise/${WEEK}`, { items: [SQUATS], rev: 1 }]])
    expect(outbox()).toEqual([])
  })
})

const NONE = [false, false, false, false, false, false, false]
const WED = [false, false, true, false, false, false, false]

/** A cache with Push-ups planned this week, at rev 1 on the server too. */
function planned(): ReturnType<typeof emptyState> {
  const s = emptyState()
  s.sections.exercise.plans = { [WEEK]: [PUSHUPS] }
  s.sections.exercise.revs = { [WEEK]: 1 }
  api.accounts.get(USER)!.plans.exercise[WEEK] = { items: [PUSHUPS], rev: 1 }
  return s
}

const restOp = (day: number, rest: boolean) => ({
  kind: 'rest',
  section: 'exercise',
  week: WEEK,
  day,
  rest,
})

describe('rest days in sync (K218)', () => {
  it('sends a rest day and its clearing, one day each, and keeps it in the cache', async () => {
    const { sync, trackers } = await start(planned())
    trackers.toggleRest('exercise', 2)
    await settle()
    expect(puts()).toEqual([[`/rest/exercise/${WEEK}/2`, { rest: true }]])
    expect(api.accounts.get(USER)!.rest.exercise).toEqual({ [WEEK]: 4 })
    expect(cached().sections.exercise.rest).toEqual({ [WEEK]: WED })
    expect(sync.pending).toBe(0)
    trackers.toggleRest('exercise', 2)
    await settle()
    expect(puts().at(-1)).toEqual([`/rest/exercise/${WEEK}/2`, { rest: false }])
    expect(api.accounts.get(USER)!.rest.exercise).toEqual({})
    expect(cached().sections.exercise).not.toHaveProperty('rest')
    // A rest day is the tracker's: the week was never given a plan of its own to send (F9).
    expect(api.paths().some((p) => p.startsWith('PUT /plans'))).toBe(false)
  })

  it('sends the newer of two presses on a day, once', async () => {
    const { trackers } = await start(planned())
    api.offline = true
    trackers.toggleRest('exercise', 2)
    await settle()
    trackers.toggleRest('exercise', 2)
    await settle()
    // Set then cleared offline: the clearing replaced the set in the outbox (`rest/…/2`).
    expect(outbox()).toEqual([{ ...restOp(2, false), id: expect.any(String) }])
  })

  it('reads the server’s rest days into the week, which is no change to send back', async () => {
    api.accounts.get(USER)!.rest.exercise = { [WEEK]: 0b1000001 }
    const { trackers } = await start(planned())
    await settle()
    expect(trackers.restDays('exercise')).toEqual([true, false, false, false, false, false, true])
    expect(puts()).toEqual([])
  })

  it('keeps a rest day queued when the API has no rest route yet (404)', async () => {
    const { sync, trackers } = await start(planned())
    api.failNext('PUT', '/rest/', 404, { error: 'not-found' })
    trackers.toggleRest('exercise', 2)
    await settle()
    expect(sync.pending).toBe(1)
    expect(outbox()).toEqual([{ ...restOp(2, true), id: expect.any(String) }])
    expect(sync.status).toBe('offline')
    expect(sync.notice).toBeNull()
    expect(trackers.restDays('exercise')).toEqual(WED)
    // Once the API has the route, the retry sends it.
    await sync.refresh()
    await settle()
    expect(sync.pending).toBe(0)
    expect(api.accounts.get(USER)!.rest.exercise).toEqual({ [WEEK]: 4 })
  })

  it('drops a rest day refused as too late, says so, and shows the server’s days', async () => {
    const { sync, trackers } = await start(planned())
    api.failNext('PUT', '/rest/exercise', 409, { error: 'locked-day', date: '2026-10-21' })
    trackers.toggleRest('exercise', 2)
    await settle()
    expect(sync.pending).toBe(0)
    expect(localStorage.getItem(OUTBOX_PREFIX + USER)).toBeNull()
    expect(sync.notice).toBe(
      'Your change to Strength’s rest day on Wed 21 Oct reached the server too late: that day is locked, so it was undone here.',
    )
    // The state is read again: the refused rest day goes.
    expect(api.paths('GET /state')).toHaveLength(2)
    expect(trackers.restDays('exercise')).toEqual(NONE)
    expect(cached().sections.exercise).not.toHaveProperty('rest')
  })

  it('names the first and counts the rest when several rest days are refused at once', async () => {
    const { sync, trackers } = await start(planned())
    api.offline = true
    trackers.toggleRest('exercise', 0)
    trackers.toggleRest('exercise', 1)
    await settle()
    api.offline = false
    api.failNext('PUT', '/rest/exercise', 409, { error: 'locked-day', date: '2026-10-19' })
    api.failNext('PUT', '/rest/exercise', 409, { error: 'locked-day', date: '2026-10-20' })
    await sync.refresh()
    await settle()
    expect(sync.notice).toBe(
      'Your changes to Strength’s rest day on Mon 19 Oct and one more reached the server too late: those days are locked, so they were undone here.',
    )
    expect(trackers.restDays('exercise')).toEqual(NONE)
  })

  it('words a tracker it no longer holds', () => {
    expect(lateRestNotice([{ tracker: 'a tracker', day: 'Mon 19 Oct' }])).toBe(
      'Your change to a tracker’s rest day on Mon 19 Oct reached the server too late: that day is locked, so it was undone here.',
    )
  })

  it('names a tracker the store no longer holds as “a tracker”', async () => {
    localStorage.setItem(
      OUTBOX_PREFIX + USER,
      JSON.stringify([{ ...restOp(0, true), section: 'xgone', id: 'a' }]),
    )
    api.failNext('PUT', '/rest/xgone', 409, { error: 'locked-day', date: '2026-10-19' })
    const { sync } = await start(planned())
    await settle()
    expect(sync.notice).toBe(lateRestNotice([{ tracker: 'a tracker', day: 'Mon 19 Oct' }]))
  })

  it('ignores a reply that lands after signing out, keeping the rest day queued', async () => {
    const { sync, trackers } = await start(planned())
    const release = api.holdNext('PUT', '/rest/')
    trackers.toggleRest('exercise', 2)
    await settle()
    sync.stop()
    release()
    await flushPromises()
    expect(sync.notice).toBeNull()
    expect(outbox()).toEqual([{ ...restOp(2, true), id: expect.any(String) }])
  })

  it('drops a rest day refused for good with the general notice, and one over quota with its own', async () => {
    const { sync, trackers } = await start(planned())
    api.failNext('PUT', '/rest/exercise', 400, { error: 'invalid' })
    trackers.toggleRest('exercise', 3)
    await settle()
    expect(sync.pending).toBe(0)
    expect(sync.notice).toBe(REFUSED_NOTICE)
    api.failNext('PUT', '/rest/exercise', 413, { error: 'quota' })
    trackers.toggleRest('exercise', 4)
    await settle()
    expect(sync.pending).toBe(0)
    expect(sync.notice).toBe(QUOTA_NOTICE)
  })

  it('sends a queued rest day, and skips one it can’t send', async () => {
    const op = restOp(0, true)
    localStorage.setItem(
      OUTBOX_PREFIX + USER,
      JSON.stringify([
        { ...op, id: 'a' },
        { ...op, week: '2026-10-21', id: 'b' }, // not a Monday
        { ...op, week: '2026-02-30', id: 'c' }, // not a date
        { ...op, day: 7, id: 'd' },
        { ...op, day: 1.5, id: 'e' },
        { ...op, rest: 'yes', id: 'f' },
        { ...op, section: '../x', id: 'g' },
        { ...op, day: 6, rest: false, id: 'h' },
      ]),
    )
    api.accounts.get(USER)!.rest.exercise = { [WEEK]: 64 }
    const { sync } = await start(planned())
    await settle()
    expect(sync.pending).toBe(0)
    expect(puts()).toEqual([
      [`/rest/exercise/${WEEK}/0`, { rest: true }],
      [`/rest/exercise/${WEEK}/6`, { rest: false }],
    ])
    expect(api.accounts.get(USER)!.rest.exercise).toEqual({ [WEEK]: 1 })
  })

  it('creates a tracker before sending its rest day, and drops the rest day with a refused create', async () => {
    const { sync, trackers } = await start(planned())
    api.failNext('POST', '/trackers', 400, { error: 'invalid' })
    const id = trackers.createTracker({ name: 'Yoga', kind: 'mobility' })!
    trackers.toggleRest(id, 0)
    await settle()
    expect(sync.pending).toBe(0)
    expect(sync.notice).toBe(REFUSED_NOTICE)
    expect(api.paths('PUT /rest')).toEqual([])
  })

  it('exports rest days as masks, and leaves the key out of a tracker with none', async () => {
    const cache = planned()
    cache.sections.exercise.rest = { [WEEK]: WED, '2026-10-26': [true, ...NONE.slice(1)] }
    api.stall('GET', '/state') // export what the device holds
    const { sync } = await start(cache)
    const file = sync.exportFile(NOW)
    expect(file.sections.exercise!.rest).toEqual({ [WEEK]: 4, '2026-10-26': 1 })
    expect(Object.keys(file.sections.diet!)).toEqual(['plans', 'log'])
  })

  it('imports a file’s rest days, and reports the days added', async () => {
    api.accounts.get(USER)!.rest.exercise = { '2026-10-12': 1 }
    const { sync, trackers } = await start(planned())
    const data: ExportData = {
      trackers: [],
      sections: {
        exercise: { plans: {}, log: {}, details: {}, rest: { '2026-10-12': 3, [WEEK]: 4 } },
        diet: { plans: {}, log: {}, details: {} },
      },
      settings: null,
    }
    const outcome = await sync.importFile(data)
    expect(outcome).toEqual({ ok: true, added: expect.objectContaining({ rest: 2 }) })
    const sent = api.calls.find((c) => c.path === '/import')!.body as {
      sections: Record<string, object>
    }
    expect(sent.sections.exercise).toEqual({
      plans: {},
      log: {},
      rest: { '2026-10-12': 3, [WEEK]: 4 },
    })
    expect(Object.keys(sent.sections.diet!)).toEqual(['plans', 'log'])
    expect(api.accounts.get(USER)!.rest.exercise).toEqual({ '2026-10-12': 3, [WEEK]: 4 })
    // The import reads the state again: the week shows the file's rest day.
    expect(trackers.restDays('exercise')).toEqual(WED)
    usePlannerStore().prevWeek()
    expect(trackers.restDays('exercise')).toEqual([true, true, false, false, false, false, false])
  })

  it('reports no rest days for a file with none', async () => {
    const { sync } = await start(planned())
    const outcome = await sync.importFile({
      trackers: [],
      sections: { exercise: { plans: {}, log: {}, details: {} } },
      settings: null,
    })
    expect(outcome.ok && outcome.added).not.toHaveProperty('rest')
  })
})

describe('diff with rest days (K218)', () => {
  const snapshot = (rest?: Record<string, boolean[]>) => ({
    trackers: {},
    sections: { exercise: { plans: {}, log: {}, ...(rest ? { rest } : {}), details: {} } },
    settings: { accent: '#30d158', goals: '', limits: '' },
  })

  it('sends each changed day, set or cleared, and nothing for the same days', () => {
    const base = snapshot({ [WEEK]: [true, false, true, false, false, false, false] })
    const local = snapshot({
      [WEEK]: [false, false, true, true, false, false, false],
      '2026-10-26': [false, false, false, false, false, false, true],
    })
    expect(diff(base, local)).toEqual([
      restOp(0, false),
      restOp(3, true),
      { ...restOp(6, true), week: '2026-10-26' },
    ])
    expect(diff(local, local)).toEqual([])
  })

  it('reads no map as no rest days, either way', () => {
    expect(diff(snapshot(), snapshot({ [WEEK]: WED }))).toEqual([restOp(2, true)])
    expect(diff(snapshot({ [WEEK]: WED }), snapshot())).toEqual([restOp(2, false)])
    expect(diff(snapshot(), snapshot())).toEqual([])
  })
})

describe('reading rest days (K218)', () => {
  const tracker = { id: 'exercise', name: 'Strength', kind: 'strength', rev: 1 }

  it('keeps seven flags per real Monday from the cache, and leaves out a tracker with none', () => {
    const state = normaliseState({
      trackers: [tracker, { ...tracker, id: 'diet', kind: 'food' }],
      sections: {
        exercise: {
          rest: {
            [WEEK]: [false, false, true, 'yes', 1],
            '2026-10-21': WED, // not a Monday
            '2026-10-26': NONE, // no rest day
            '2026-11-02': 'not a list',
          },
        },
        diet: { rest: 'not an object' },
      },
    })!
    expect(state.sections.exercise!.rest).toEqual({ [WEEK]: WED })
    expect(state.sections.diet).not.toHaveProperty('rest')
  })

  it('reads the API’s masks as the stores keep them', () => {
    const state = stateFromApi(
      {
        trackers: [tracker],
        sections: { exercise: { rest: { [WEEK]: 4, '2026-10-26': 128, '2026-11-02': 0 } } },
        detailsByWeek: {},
      },
      WEEK,
    )!
    expect(state.sections.exercise!.rest).toEqual({ [WEEK]: WED })
  })

  it('reads an API from before rest days as none', () => {
    const state = stateFromApi(
      { trackers: [tracker], sections: { exercise: {} }, detailsByWeek: {} },
      WEEK,
    )!
    expect(state.sections.exercise).not.toHaveProperty('rest')
  })
})

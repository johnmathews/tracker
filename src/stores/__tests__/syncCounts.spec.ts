import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import {
  CACHE_PREFIX,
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
import type { Mark } from '@/lib/storage'
import type { ExportData } from '@/lib/transfer'
import { FakeApi } from '@/lib/__tests__/fakeApi'
import { USER, cached, emptyState } from '@/lib/__tests__/signedIn'

/** Counted sets (K198) through the sync store: the outbox, the API's ticks, the cache and files. */

const NOW = new Date(2026, 9, 23, 18, 0)
const WEEK = '2026-10-19'
const DIPS = { id: 'dp', name: 'Dips', sets: 2, reps: 8, target: 3 }
const V7_CACHE = OLD_CACHE_PREFIXES.find((p) => p.endsWith('-v7:'))!
const V7_OUTBOX = OLD_OUTBOX_PREFIXES.find((p) => p.endsWith('-v7:'))!

let api: FakeApi
const days = (...marks: (Mark | null)[]) => [...marks, ...Array(7 - marks.length).fill(null)]
const counts = (...n: number[]) => [...n, ...Array(7 - n.length).fill(0)]

function outbox(): unknown[] {
  return JSON.parse(localStorage.getItem(OUTBOX_PREFIX + USER) ?? '[]') as unknown[]
}

/** A cache whose exercise tracker plans Dips (2 sets) this week, with `revs` 1 on the server too. */
function withDips(): ReturnType<typeof emptyState> {
  const s = emptyState()
  s.sections.exercise.plans = { [WEEK]: [DIPS] }
  s.sections.exercise.revs = { [WEEK]: 1 }
  api.accounts.get(USER)!.plans.exercise[WEEK] = { items: [DIPS], rev: 1 }
  return s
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

/** The bodies of the tick writes sent, in order. */
function tickBodies(): unknown[] {
  return api.calls.filter((c) => c.path.startsWith('/ticks/')).map((c) => c.body)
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

describe('counted sets in sync (K198)', () => {
  it('keeps the sets counted offline when the week’s plan is edited again after them', async () => {
    const { sync, trackers } = await start(emptyState())
    api.offline = true
    const id = trackers.addItem('exercise', { name: 'Dips', sets: 3, reps: 8 })!
    await settle()
    trackers.toggle('exercise', id, 2, 'add')
    await settle()
    trackers.toggle('exercise', id, 2, 'add')
    await settle()
    trackers.changeTarget('exercise', id, 1)
    await settle()
    api.offline = false
    await sync.refresh()
    expect(api.accounts.get(USER)!.counts.exercise[WEEK]).toEqual({ [id]: counts(0, 0, 2) })
    expect(trackers.countOf('exercise', id, 2)).toBe(2)
  })

  it('sends each press with its count, past the sets too, and the empty day without one', async () => {
    const { trackers } = await start(withDips())
    // Three presses, a long press and a triple press's last (K201).
    for (const press of ['add', 'add', 'add', 'back', 'empty'] as const) {
      trackers.toggle('exercise', 'dp', 2, press)
      await settle()
    }
    expect(tickBodies()).toEqual([
      { mark: 'partial-solid', done: true, sets: 1 },
      { mark: 'great-solid', done: true, sets: 2 },
      { mark: 'great-solid', done: true, sets: 3 },
      { mark: 'great-solid', done: true, sets: 2 },
      { mark: null, done: false },
    ])
    expect(outbox()).toEqual([])
    expect(api.accounts.get(USER)!.counts.exercise).toEqual({})
  })

  it('keeps the count in the cache and on the server', async () => {
    const { trackers } = await start(withDips())
    trackers.toggle('exercise', 'dp', 0)
    trackers.toggle('exercise', 'dp', 0)
    await settle()
    // Two presses before the flush: the second replaces the first in the outbox.
    expect(tickBodies()).toEqual([{ mark: 'great-solid', done: true, sets: 2 }])
    expect(cached().sections.exercise.counts).toEqual({ [WEEK]: { dp: counts(2) } })
    expect(api.accounts.get(USER)!.counts.exercise).toEqual({ [WEEK]: { dp: counts(2) } })
    expect((api.state(USER) as SyncState).sections.exercise!.counts).toEqual({
      [WEEK]: { dp: counts(2) },
    })
  })

  it('reads the server’s counts into the week', async () => {
    api.accounts.get(USER)!.plans.exercise[WEEK] = { items: [DIPS], rev: 1 }
    // The server has Monday great with both sets, as another device counted them.
    await api.fetch(`/api/ticks/exercise/${WEEK}/dp/0`, {
      method: 'PUT',
      body: JSON.stringify({ mark: 'great-solid', done: true, sets: 2 }),
      headers: { 'X-Expected-User': USER },
    })
    api.calls = []
    const { trackers: t } = await start(emptyState())
    await settle()
    expect(t.markOf('exercise', 'dp', 0)).toBe('great-solid')
    expect(t.countOf('exercise', 'dp', 0)).toBe(2)
    // Reading it in is no change to send back.
    expect(tickBodies()).toEqual([])
  })

  it('sends a queued tick’s count, and skips one whose count it can’t send', async () => {
    const tick = { kind: 'tick', section: 'exercise', week: WEEK, item: 'dp' }
    localStorage.setItem(
      OUTBOX_PREFIX + USER,
      JSON.stringify([
        { ...tick, day: 0, mark: 'partial-solid', sets: 1, id: 'a' },
        { ...tick, day: 1, mark: 'great-solid', sets: 0, id: 'b' },
        { ...tick, day: 2, mark: 'great-solid', sets: 21, id: 'c' },
        { ...tick, day: 3, mark: 'great-solid', sets: '2', id: 'd' },
        { ...tick, day: 4, mark: null, sets: 1, id: 'e' },
        { ...tick, day: 5, mark: 'great-solid', sets: 1.5, id: 'f' },
        { ...tick, day: 6, mark: 'great', id: 'g' },
      ]),
    )
    const { sync } = await start(withDips())
    await settle()
    expect(sync.pending).toBe(0)
    expect(api.calls.filter((c) => c.method === 'PUT').map((c) => [c.path, c.body])).toEqual([
      [`/ticks/exercise/${WEEK}/dp/0`, { mark: 'partial-solid', done: true, sets: 1 }],
      [`/ticks/exercise/${WEEK}/dp/6`, { mark: 'great', done: true }],
    ])
  })

  it('moves a -v7 cache and outbox to the current names, sending what was queued', async () => {
    const cache = withDips()
    cache.sections.exercise.log = { [WEEK]: { dp: days('great') } }
    localStorage.setItem(V7_CACHE + USER, JSON.stringify(cache))
    const op = { kind: 'tick', section: 'exercise', week: WEEK, item: 'dp', day: 0, mark: 'great' }
    localStorage.setItem(V7_OUTBOX + USER, JSON.stringify([{ ...op, id: 'a' }]))
    const { trackers } = await start()
    await settle()
    expect(localStorage.getItem(V7_CACHE + USER)).toBeNull()
    expect(localStorage.getItem(V7_OUTBOX + USER)).toBeNull()
    expect(tickBodies()).toEqual([{ mark: 'great', done: true }])
    // A day marked before counting, with no count: the next press empties it, the one after counts.
    expect(trackers.countOf('exercise', 'dp', 0)).toBe(0)
    trackers.toggle('exercise', 'dp', 0)
    expect(trackers.markOf('exercise', 'dp', 0)).toBeNull()
    trackers.toggle('exercise', 'dp', 0)
    expect(trackers.markOf('exercise', 'dp', 0)).toBe('partial-solid')
    expect(trackers.countOf('exercise', 'dp', 0)).toBe(1)
  })

  it('exports the counts beside the log, and leaves the key out of a tracker with none', async () => {
    const cache = withDips()
    cache.sections.exercise.log = { [WEEK]: { dp: days('partial-solid') } }
    cache.sections.exercise.counts = { [WEEK]: { dp: counts(1) } }
    api.stall('GET', '/state') // export what the device holds
    const { sync } = await start(cache)
    const file = sync.exportFile(NOW)
    expect(file.sections.exercise).toEqual({
      plans: { [WEEK]: [DIPS] },
      log: { [WEEK]: { dp: days('partial-solid') } },
      counts: { [WEEK]: { dp: counts(1) } },
    })
    expect(Object.keys(file.sections.diet!)).toEqual(['plans', 'log'])
  })

  it('imports a file’s counts', async () => {
    const { sync } = await start(withDips())
    const data: ExportData = {
      trackers: [],
      sections: {
        exercise: {
          plans: {},
          log: { '2026-10-12': { dp: days('great-solid') } },
          counts: { '2026-10-12': { dp: counts(2) } },
          details: {},
        },
        diet: { plans: {}, log: {}, details: {} },
      },
      settings: null,
    }
    const outcome = await sync.importFile(data)
    expect(outcome.ok).toBe(true)
    const sent = api.calls.find((c) => c.path === '/import')!.body as {
      sections: Record<string, object>
    }
    expect(sent.sections.exercise).toEqual({
      plans: {},
      log: { '2026-10-12': { dp: days('great-solid') } },
      counts: { '2026-10-12': { dp: counts(2) } },
    })
    expect(Object.keys(sent.sections.diet!)).toEqual(['plans', 'log'])
    expect(api.accounts.get(USER)!.counts.exercise['2026-10-12']).toEqual({ dp: counts(2) })
  })
})

describe('diff with counts (K198)', () => {
  const section = (log: object, c?: object) => ({
    plans: {},
    log: log as never,
    ...(c ? { counts: c as never } : {}),
    details: {},
  })
  const snapshot = (log: object, c?: object) => ({
    trackers: {},
    sections: { exercise: section(log, c) },
    settings: { accent: '#30d158', goals: '', limits: '' },
  })
  const tick = { kind: 'tick', section: 'exercise', week: WEEK, item: 'dp', day: 0 }

  it('sends a changed count on a day whose mark is the same', () => {
    const base = snapshot({ [WEEK]: { dp: days('partial-solid') } }, { [WEEK]: { dp: counts(1) } })
    const local = snapshot({ [WEEK]: { dp: days('partial-solid') } }, { [WEEK]: { dp: counts(2) } })
    expect(diff(base, local)).toEqual([{ ...tick, mark: 'partial-solid', sets: 2 }])
    expect(diff(local, local)).toEqual([])
  })

  it('sends a cleared count without one, and a first count with it', () => {
    const marked = { [WEEK]: { dp: days('great-solid') } }
    const counted = snapshot(marked, { [WEEK]: { dp: counts(2) } })
    expect(diff(counted, snapshot(marked))).toEqual([{ ...tick, mark: 'great-solid' }])
    expect(diff(snapshot(marked), counted)).toEqual([{ ...tick, mark: 'great-solid', sets: 2 }])
  })

  it('never sends a count on an empty day', () => {
    const base = snapshot({ [WEEK]: { dp: days('great-solid') } }, { [WEEK]: { dp: counts(2) } })
    const local = snapshot({}, { [WEEK]: { dp: counts(2) } })
    expect(diff(base, local)).toEqual([{ ...tick, mark: null }])
  })
})

describe('reading counts (K198)', () => {
  const tracker = { id: 'exercise', name: 'Strength', kind: 'strength', rev: 1 }
  const log = { [WEEK]: { dp: days('partial-solid', null, 'great-solid') } }

  it('keeps a count only on a marked day, from 1 to 20, and leaves out a tracker with none', () => {
    const state = normaliseState({
      trackers: [tracker, { ...tracker, id: 'xmob', kind: 'mobility' }],
      sections: {
        exercise: { log, counts: { [WEEK]: { dp: [1, 3, 25, 0, 0, 0, 0] } } },
        xmob: { log: {}, counts: { [WEEK]: { dp: counts(1) } } },
      },
    })!
    expect(state.sections.exercise!.counts).toEqual({ [WEEK]: { dp: counts(1) } })
    expect(state.sections.xmob).not.toHaveProperty('counts')
  })

  it('reads the API’s counts beside its log', () => {
    const state = stateFromApi(
      {
        trackers: [tracker],
        sections: { exercise: { log, counts: { [WEEK]: { dp: counts(1, 0, 2) } } } },
        detailsByWeek: {},
      },
      WEEK,
    )!
    expect(state.sections.exercise!.counts).toEqual({ [WEEK]: { dp: counts(1, 0, 2) } })
  })
})

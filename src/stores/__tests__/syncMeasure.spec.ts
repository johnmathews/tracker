import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import {
  CACHE_PREFIX,
  OLD_CACHE_PREFIXES,
  OLD_OUTBOX_PREFIXES,
  OUTBOX_PREFIX,
  useSyncStore,
  type SyncState,
} from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { FakeApi } from '@/lib/__tests__/fakeApi'
import { USER, cached, emptyState } from '@/lib/__tests__/signedIn'

/**
 * Steps and Run (K238–K240) through the sync store: the cache and outbox move from `-v9` to `-v10`
 * (K14), a `-v9` cache moving whole with its queued writes, and an item's `measure` and a run's
 * count go to the server as any other plan and tick do.
 */

const NOW = new Date(2026, 9, 23, 18, 0)
const WEEK = '2026-10-19'
const LUNGES = { id: 'wl', name: 'Walking lunges', measure: 'steps', sets: 3, reps: 20, target: 2 }
const RUN = { id: 'rn', name: 'Run', measure: 'run', reps: 0, target: 3 }
const V9_CACHE = OLD_CACHE_PREFIXES.find((p) => p.endsWith('-v9:'))!
const V9_OUTBOX = OLD_OUTBOX_PREFIXES.find((p) => p.endsWith('-v9:'))!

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

/** A cache with this week's plan holding `items`, at rev 1 on the server too. */
function planned(...items: object[]): ReturnType<typeof emptyState> {
  const s = emptyState()
  s.sections.exercise.plans = { [WEEK]: items as never }
  s.sections.exercise.revs = { [WEEK]: 1 }
  api.accounts.get(USER)!.plans.exercise[WEEK] = { items, rev: 1 }
  return s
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

describe('the cache and outbox names (K14)', () => {
  it('are -v10 now, with -v9 the newest old name', () => {
    expect(CACHE_PREFIX).toBe('tracker-cache-v10:')
    expect(OUTBOX_PREFIX).toBe('tracker-outbox-v10:')
    expect(OLD_CACHE_PREFIXES[0]).toBe('tracker-cache-v9:')
    expect(OLD_OUTBOX_PREFIXES[0]).toBe('tracker-outbox-v9:')
  })
})

describe('moving a -v9 cache and outbox (K14)', () => {
  it('keeps the cache whole, and sends the plan write it queued offline', async () => {
    const old = planned({ id: 'pu', name: 'Push-ups', reps: 10, target: 4 }, LUNGES)
    localStorage.setItem(V9_CACHE + USER, JSON.stringify(old))
    localStorage.setItem(
      V9_OUTBOX + USER,
      JSON.stringify([{ kind: 'plan', section: 'exercise', week: WEEK, id: 'a' }]),
    )
    const { trackers } = await start()
    await settle()
    expect(localStorage.getItem(V9_CACHE + USER)).toBeNull()
    expect(localStorage.getItem(V9_OUTBOX + USER)).toBeNull()
    expect(puts()).toEqual([
      [
        `/plans/exercise/${WEEK}`,
        { items: [{ id: 'pu', name: 'Push-ups', reps: 10, target: 4 }, LUNGES], rev: 1 },
      ],
    ])
    expect(outbox()).toEqual([])
    expect(trackers.itemsOf('exercise').map((it) => it.name)).toEqual([
      'Push-ups',
      'Walking lunges',
    ])
    // The steps item keeps its measure in the new cache.
    expect(cached().sections.exercise.plans[WEEK]![1]).toEqual(LUNGES)
  })
})

describe('Steps and Run on the server', () => {
  it('sends an added run and steps item with their measure', async () => {
    const { trackers } = await start(planned())
    trackers.addItem('exercise', { name: 'Run', measure: 'run', weight: 8 })
    trackers.addItem('exercise', {
      name: 'Walking lunges',
      measure: 'steps',
      sets: 3,
      reps: 20,
      perSide: false,
    })
    await settle()
    const [path, body] = puts().at(-1)!
    expect(path).toBe(`/plans/exercise/${WEEK}`)
    const items = (body as { items: Record<string, unknown>[] }).items
    expect(items.map((it) => [it.name, it.measure])).toEqual([
      ['Run', 'run'],
      ['Walking lunges', 'steps'],
    ])
    expect(items[0]).not.toHaveProperty('sets')
    expect(items[0]).not.toHaveProperty('perSide')
  })

  it('sends a run’s day as its days of recovery plus one, and clears it after 3 days', async () => {
    const { trackers } = await start(planned(RUN))
    const ticks = () =>
      puts()
        .filter(([path]) => path.startsWith('/ticks/'))
        .map(([, body]) => body)
    for (let i = 0; i < 4; i++) {
      trackers.toggle('exercise', 'rn', 1)
      await settle()
    }
    expect(ticks().at(-1)).toMatchObject({ mark: 'great-solid', sets: 4 })
    expect(api.accounts.get(USER)!.counts.exercise?.[WEEK]?.rn?.[1]).toBe(4)
    trackers.toggle('exercise', 'rn', 1)
    await settle()
    expect(trackers.markOf('exercise', 'rn', 1)).toBeNull()
    expect(api.accounts.get(USER)!.counts.exercise?.[WEEK]?.rn?.[1] ?? 0).toBe(0)
  })
})

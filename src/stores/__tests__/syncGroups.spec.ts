import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { CACHE_PREFIX, useSyncStore, type SyncState } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { FakeApi } from '@/lib/__tests__/fakeApi'
import { USER, cached, emptyState } from '@/lib/__tests__/signedIn'

/**
 * Groups (K277, K280) through the sync store: an exercise's `group` goes to the server with the
 * week's plan like any other field, comes back from it, and stays in the cache.
 */

const NOW = new Date(2026, 9, 23, 18, 0)
const WEEK = '2026-10-19'
const PUSH = { id: 'pu', name: 'Push Ups', reps: 10, target: 3, group: 'Push Ups' }
const SIDE = { id: 'sw', name: 'Sideways', reps: 8, target: 3, group: 'Push Ups' }
const SQUAT = { id: 'sq', name: 'Squats', reps: 15, target: 3 }

let api: FakeApi

async function start(cache?: SyncState) {
  if (cache) localStorage.setItem(CACHE_PREFIX + USER, JSON.stringify(cache))
  const sync = useSyncStore()
  sync.start(USER, vi.fn<() => void>())
  await flushPromises()
  return useTrackersStore()
}

async function settle(): Promise<void> {
  await nextTick()
  await flushPromises()
}

function planned(...items: object[]): SyncState {
  const s = emptyState()
  s.sections.exercise.plans = { [WEEK]: items as never }
  s.sections.exercise.revs = { [WEEK]: 1 }
  api.accounts.get(USER)!.plans.exercise[WEEK] = { items, rev: 1 }
  return s
}

const sent = () =>
  api.calls
    .filter((c) => c.method === 'PUT' && c.path === `/plans/exercise/${WEEK}`)
    .map((c) => (c.body as { items: Record<string, unknown>[] }).items)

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

describe('groups on the server (K277, K280)', () => {
  it('reads a group from the server and keeps it in the cache', async () => {
    const trackers = await start(planned(PUSH, SIDE, SQUAT))
    expect(trackers.itemsOf('exercise').map((it) => (it as { group?: string }).group)).toEqual([
      'Push Ups',
      'Push Ups',
      undefined,
    ])
    expect(cached().sections.exercise.plans[WEEK]![0]).toEqual(PUSH)
  })

  it('sends a join and a leave as the week’s plan, in its new order', async () => {
    const trackers = await start(planned(PUSH, SIDE, SQUAT))
    expect(trackers.setGroup('exercise', 'sq', 'push ups')).toBe(true)
    await settle()
    expect(sent().at(-1)).toEqual([{ ...SQUAT, group: 'Push Ups' }, PUSH, SIDE])
    expect(trackers.setGroup('exercise', 'pu', '')).toBe(true)
    await settle()
    const { group: _out, ...alone } = PUSH
    expect(sent().at(-1)).toEqual([{ ...SQUAT, group: 'Push Ups' }, SIDE, alone])
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { PLAIN_WEEKS, useTrackerWork, useWorkStore } from '@/stores/work'
import { usePlannerStore } from '@/stores/planner'
import { useSessionStore } from '@/stores/session'
import { useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import type { Work } from '@/lib/programmes'

/**
 * A plain tracker's work (K289, work-charts spec §7): read from the server once the tracker's
 * changes have reached it (the chart shows after sync, as a programme's does), read again when the
 * tracker's plan or marks change, and kept, with why, when a read fails.
 */

// Wednesday 16 December 2026: this week starts on Monday 14 December.
const NOW = new Date(2026, 11, 16, 12)
const WEEK = '2026-12-14'
const WORK: Work = {
  total: {
    unit: 'reps',
    leftOut: [],
    weeks: [{ monday: WEEK, programmeWeeks: [], planned: 127, done: 105 }],
  },
  activities: [
    {
      key: 'pu',
      name: 'Push Ups',
      measure: 'reps',
      unit: 'reps',
      weeks: [{ monday: WEEK, programmeWeeks: [], planned: 127, done: 105 }],
    },
  ],
}

type Reply = { status?: number; body?: unknown } | 'offline'
let calls: { path: string; user: string | null }[]
let reply: Reply

function serve(next: Reply): void {
  reply = next
}

beforeEach(() => {
  calls = []
  reply = { body: WORK }
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init = {}) => {
      calls.push({
        path: String(input).replace(/^\/api/, ''),
        user: new Headers(init.headers).get('X-Expected-User'),
      })
      if (reply === 'offline') throw new TypeError('Failed to fetch')
      return Response.json(reply.body ?? {}, { status: reply.status ?? 200 })
    }),
  )
  setActivePinia(createPinia())
  usePlannerStore().now = NOW
  useSessionStore().user = 'alice'
  const trackers = useTrackersStore()
  trackers.data.exercise = {
    plans: { [WEEK]: [{ id: 'pu', name: 'Push Ups', sets: 3, reps: 15, target: 3 }] },
    log: {},
  }
  const sync = useSyncStore()
  sync.loaded = true
  sync.pending = 0
})

afterEach(() => vi.unstubAllGlobals())

describe('reading a plain tracker’s work', () => {
  it('reads the last eight weeks as the signed-in user, and keeps them by tracker', async () => {
    const work = useWorkStore()
    await work.ensure('exercise')
    expect(PLAIN_WEEKS).toBe(8)
    expect(calls).toEqual([{ path: '/trackers/exercise/work?weeks=8', user: 'alice' }])
    expect(work.byTracker.exercise).toEqual(WORK)
    expect(work.failures.exercise).toBeUndefined()
  })

  it('waits for the tracker’s changes to reach the server', async () => {
    const work = useWorkStore()
    const sync = useSyncStore()
    sync.loaded = false
    await work.ensure('exercise')
    sync.loaded = true
    sync.pending = 1
    await work.ensure('exercise')
    expect(calls).toHaveLength(0)
    sync.pending = 0
    await work.ensure('exercise')
    expect(calls).toHaveLength(1)
  })

  it('reads again when the plan or the marks change, and not otherwise', async () => {
    const work = useWorkStore()
    const trackers = useTrackersStore()
    await work.ensure('exercise')
    await work.ensure('exercise')
    expect(calls).toHaveLength(1)
    trackers.updateItem('exercise', 'pu', { name: 'Push Ups', sets: 3, reps: 18 }, 2)
    await work.ensure('exercise')
    expect(calls).toHaveLength(2)
    trackers.data.exercise!.log = { [WEEK]: { pu: ['great', null, null, null, null, null, null] } }
    await work.ensure('exercise')
    expect(calls).toHaveLength(3)
    // A day's counted sets alone (found in review): 1 → 2 of 4 keeps the mark, and changes the work.
    trackers.data.exercise!.counts = { [WEEK]: { pu: [2, 0, 0, 0, 0, 0, 0] } }
    await work.ensure('exercise')
    expect(calls).toHaveLength(4)
  })

  it('keeps what it read when a read fails, says why, and tries again next time', async () => {
    const work = useWorkStore()
    const trackers = useTrackersStore()
    await work.ensure('exercise')
    serve('offline')
    trackers.updateItem('exercise', 'pu', { name: 'Push Ups', sets: 3, reps: 18 }, 2)
    await work.ensure('exercise')
    expect(work.failures.exercise).toBe('offline')
    expect(work.byTracker.exercise).toEqual(WORK)
    // Nothing changed since, but the last read failed: the next ask reads again.
    serve({ status: 500 })
    await work.ensure('exercise')
    expect(calls).toHaveLength(3)
    expect(work.failures.exercise).toBe('server')
    serve({ body: WORK })
    await work.ensure('exercise')
    expect(work.failures.exercise).toBeUndefined()
  })

  it('takes a refusal as no work at all, with nothing to say', async () => {
    const work = useWorkStore()
    serve({ status: 404, body: { error: 'not-found' } })
    await work.ensure('exercise')
    expect(work.byTracker.exercise).toBeNull()
    expect(work.failures.exercise).toBeUndefined()
  })

  it('reads nothing for a programme tracker or a food tracker', async () => {
    const work = useWorkStore()
    const trackers = useTrackersStore()
    trackers.setProgrammes(['exercise'])
    await work.ensure('exercise')
    await work.ensure('diet')
    expect(calls).toHaveLength(0)
  })

  it('forgets every tracker’s work when another user signs in', async () => {
    const work = useWorkStore()
    await work.ensure('exercise')
    useSessionStore().user = 'bob'
    await nextTick()
    expect(work.byTracker).toEqual({})
    await work.ensure('exercise')
    expect(calls.at(-1)).toEqual({ path: '/trackers/exercise/work?weeks=8', user: 'bob' })
  })
})

describe('useTrackerWork', () => {
  it('reads as soon as it can, and again once a change has synced', async () => {
    const sync = useSyncStore()
    const trackers = useTrackersStore()
    const scope = effectScope()
    const read = scope.run(() => useTrackerWork(() => 'exercise'))!
    await flushPromises()
    expect(read.work.value).toEqual(WORK)
    expect(calls).toHaveLength(1)
    // An edit queues a write: the read waits for it to land, then reads the new plan.
    sync.pending = 1
    trackers.updateItem('exercise', 'pu', { name: 'Push Ups', sets: 3, reps: 18 }, 2)
    await flushPromises()
    expect(calls).toHaveLength(1)
    sync.pending = 0
    await flushPromises()
    expect(calls).toHaveLength(2)
    serve('offline')
    sync.status = 'offline'
    trackers.updateItem('exercise', 'pu', { name: 'Push Ups', sets: 3, reps: 20 }, 2)
    await flushPromises()
    expect(read.failure.value).toBe('offline')
    // Back online, it reads again.
    serve({ body: WORK })
    sync.status = 'idle'
    await flushPromises()
    expect(read.failure.value).toBeNull()
    scope.stop()
  })
})

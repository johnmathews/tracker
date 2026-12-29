import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { CACHE_PREFIX, CONFLICT_NOTICE, DETAILS_DELAY, useSyncStore } from '@/stores/sync'
import { useDetailsStore } from '@/stores/details'
import { useTrackersStore } from '@/stores/trackers'
import type { Exercise } from '@/lib/storage'
import { FakeApi } from '@/lib/__tests__/fakeApi'
import { USER, emptyState } from '@/lib/__tests__/signedIn'

/**
 * A write the server saved whose reply never arrived. The next write of the same thing goes with
 * the revision from before it and gets a 409, whose copy is this device's own earlier write.
 */

const NOW = new Date(2026, 9, 23, 18, 0)
const WEEK = '2026-10-19'
const PUSHUPS = { id: 'pu', name: 'Push-ups', reps: 10, target: 4 }

let api: FakeApi

/** Start syncing alice on this page's stores. */
async function start() {
  const sync = useSyncStore()
  sync.start(USER, vi.fn<() => void>())
  await flushPromises()
  return { sync, trackers: useTrackersStore(), details: useDetailsStore() }
}

/** Start with this week's plan of push-ups, at rev 1 here and on the server. */
async function startWithPlan() {
  const cache = emptyState()
  cache.sections.exercise.plans = { [WEEK]: [PUSHUPS] }
  cache.sections.exercise.revs = { [WEEK]: 1 }
  api.accounts.get(USER)!.plans.exercise[WEEK] = { items: [PUSHUPS], rev: 1 }
  localStorage.setItem(CACHE_PREFIX + USER, JSON.stringify(cache))
  return start()
}

/** A reload: a new page on the same storage. */
async function reload() {
  useSyncStore().stop()
  setActivePinia(createPinia())
  return start()
}

/** Let a change be queued and sent, held details included. */
async function settle(): Promise<void> {
  await nextTick()
  await flushPromises()
  await vi.advanceTimersByTimeAsync(DETAILS_DELAY)
  await flushPromises()
}

const goalHere = () =>
  (useTrackersStore().plansOf('exercise')[WEEK]![0] as unknown as Exercise).target
const planThere = () => api.accounts.get(USER)!.plans.exercise[WEEK]!

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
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

describe('an edit after a write whose reply was lost', () => {
  it('keeps a plan edit', async () => {
    const { sync, trackers } = await startWithPlan()
    api.loseNext('PUT', '/plans')
    trackers.changeTarget('exercise', 'pu', 1)
    await settle()
    expect(planThere()).toMatchObject({ items: [{ target: 5 }], rev: 2 })
    trackers.changeTarget('exercise', 'pu', 1)
    await settle()
    expect(goalHere()).toBe(6)
    expect(planThere()).toMatchObject({ items: [{ target: 6 }], rev: 3 })
    expect(sync.notice).toBeNull()
    expect(sync.pending).toBe(0)
  })

  it('keeps a plan edit made after a reload', async () => {
    const { trackers } = await startWithPlan()
    api.loseNext('PUT', '/plans')
    trackers.changeTarget('exercise', 'pu', 1)
    await settle()
    api.offline = true
    const next = await reload()
    next.trackers.changeTarget('exercise', 'pu', 1)
    await settle()
    api.offline = false
    await next.sync.refresh()
    expect(goalHere()).toBe(6)
    expect(planThere()).toMatchObject({ items: [{ target: 6 }], rev: 3 })
    expect(next.sync.notice).toBeNull()
  })

  it('keeps the edit when later writes never reached the server', async () => {
    const { sync, trackers } = await startWithPlan()
    api.loseNext('PUT', '/plans')
    trackers.changeTarget('exercise', 'pu', 1)
    await settle()
    api.offline = true
    trackers.changeTarget('exercise', 'pu', 1)
    await settle()
    api.offline = false
    trackers.changeTarget('exercise', 'pu', 1)
    await settle()
    expect(goalHere()).toBe(7)
    expect(planThere()).toMatchObject({ items: [{ target: 7 }] })
    expect(sync.notice).toBeNull()
  })

  it('still takes another device’s plan, with the notice', async () => {
    const { sync, trackers } = await startWithPlan()
    api.loseNext('PUT', '/plans')
    trackers.changeTarget('exercise', 'pu', 1)
    await settle()
    api.accounts.get(USER)!.plans.exercise[WEEK] = { items: [{ ...PUSHUPS, target: 2 }], rev: 3 }
    trackers.changeTarget('exercise', 'pu', 1)
    await settle()
    expect(goalHere()).toBe(2)
    expect(planThere()).toMatchObject({ items: [{ target: 2 }], rev: 3 })
    expect(sync.notice).toBe(CONFLICT_NOTICE)
  })

  it('keeps an edit to an item’s notes', async () => {
    const { sync, details } = await startWithPlan()
    api.loseNext('PUT', '/details')
    details.setNotes('exercise', 'pu', WEEK, 'Elbows in')
    await settle()
    const there = () => api.accounts.get(USER)!.details.exercise.pu![WEEK]!
    expect(there().doc).toEqual({ notes: 'Elbows in' })
    details.setNotes('exercise', 'pu', WEEK, 'Elbows in, slowly')
    await settle()
    expect(there().doc).toEqual({ notes: 'Elbows in, slowly' })
    expect(details.rowsOf('exercise', 'pu')[WEEK]).toEqual({ notes: 'Elbows in, slowly' })
    expect(sync.notice).toBeNull()
  })

  it('keeps a tracker’s new name', async () => {
    const { sync, trackers } = await startWithPlan()
    api.loseNext('PATCH', '/trackers/exercise')
    trackers.renameTracker('exercise', 'Lifting')
    await settle()
    expect(api.tracker(USER, 'exercise')!.name).toBe('Lifting')
    trackers.renameTracker('exercise', 'Weights')
    await settle()
    expect(api.tracker(USER, 'exercise')!.name).toBe('Weights')
    expect(trackers.get('exercise')!.name).toBe('Weights')
    expect(sync.notice).toBeNull()
  })
})

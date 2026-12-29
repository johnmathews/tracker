import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { OUTBOX_PREFIX, useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { FakeApi } from '@/lib/__tests__/fakeApi'
import { USER, emptyState, signedIn } from '@/lib/__tests__/signedIn'

/** Edits in a browser whose storage is full or blocked: they wait in memory and are still sent. */

const NOW = new Date(2026, 9, 23, 18, 0)
const WEEK = '2026-10-19'

let api: FakeApi

async function start() {
  const sync = useSyncStore()
  sync.start(USER, vi.fn<() => void>())
  await flushPromises()
  return { sync, trackers: useTrackersStore() }
}

async function settle(): Promise<void> {
  await nextTick()
  await flushPromises()
}

/** Every write to storage fails from now on, as in a browser whose storage is full. */
function fillStorage() {
  return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError')
  })
}

const marksThere = () => api.accounts.get(USER)!.ticks.exercise[WEEK]

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  setActivePinia(createPinia())
  api = signedIn(emptyState())
})

afterEach(() => {
  useSyncStore().stop()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('sync with storage full or blocked', () => {
  it('sends a mark', async () => {
    const { sync, trackers } = await start()
    fillStorage()
    trackers.toggle('exercise', 'pu', 0)
    await settle()
    expect(marksThere()).toEqual({ pu: 1 })
    expect(sync.pending).toBe(0)
  })

  it('keeps every mark made offline, says they aren’t saved here, and sends them once back', async () => {
    const { sync, trackers } = await start()
    fillStorage()
    api.offline = true
    trackers.toggle('exercise', 'pu', 0)
    await settle()
    trackers.toggle('exercise', 'pu', 1)
    await settle()
    expect(sync.pending).toBe(3) // the week's plan and two marks
    expect(sync.saveFailed).toBe(true)
    await sync.refresh()
    api.offline = false
    await sync.refresh()
    expect(marksThere()).toEqual({ pu: 0b11 })
    expect(trackers.markOf('exercise', 'pu', 1)).toBe('great')
    expect(sync.pending).toBe(0)
  })

  it('saves the waiting edits once storage has room again', async () => {
    const { sync, trackers } = await start()
    const full = fillStorage()
    api.offline = true
    trackers.toggle('exercise', 'pu', 0)
    await settle()
    full.mockRestore()
    trackers.toggle('exercise', 'pu', 1)
    await settle()
    expect(sync.saveFailed).toBe(false)
    expect(JSON.parse(localStorage.getItem(OUTBOX_PREFIX + USER)!)).toHaveLength(3)
  })

  it('carries nothing over to the next person', async () => {
    const { sync, trackers } = await start()
    fillStorage()
    api.offline = true
    trackers.toggle('exercise', 'pu', 0)
    await settle()
    api.addUser('bob')
    api.signedIn = 'bob'
    api.offline = false
    sync.start('bob', vi.fn<() => void>())
    await flushPromises()
    expect(sync.pending).toBe(0)
    expect(api.accounts.get('bob')!.ticks.exercise).toEqual({})
  })
})

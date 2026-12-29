import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import {
  CACHE_PREFIX,
  OLD_CACHE_PREFIXES,
  OLD_OUTBOX_PREFIXES,
  OUTBOX_PREFIX,
  useSyncStore,
} from '@/stores/sync'
import { useDetailsStore } from '@/stores/details'
import { useTrackersStore } from '@/stores/trackers'
import type { FakeApi } from '@/lib/__tests__/fakeApi'
import { USER, signedIn } from '@/lib/__tests__/signedIn'

/**
 * Edits made offline just before the app updates to a new storage version. The version before
 * the current one differs from it by one change, so nothing queued there may be lost, whichever
 * version is current.
 */

const NOW = new Date(2026, 9, 23, 18, 0)
const WEEK = '2026-10-19'

let api: FakeApi

async function start(): Promise<void> {
  setActivePinia(createPinia())
  useSyncStore().start(USER, vi.fn<() => void>())
  await flushPromises()
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  api = signedIn()
})
afterEach(() => {
  useSyncStore().stop()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('sends what the version before this one had queued', async () => {
  await start()
  api.offline = true
  const trackers = useTrackersStore()
  trackers.renameTracker('exercise', 'Offline rename')
  trackers.toggle('exercise', 'pu', 0)
  trackers.updateItem('exercise', 'pu', { name: 'Offline item', reps: 9 })
  useDetailsStore().setNotes('exercise', 'pu', WEEK, 'Offline note')
  await flushPromises()
  useSyncStore().stop()

  for (const [now, before] of [
    [CACHE_PREFIX, OLD_CACHE_PREFIXES[0]!],
    [OUTBOX_PREFIX, OLD_OUTBOX_PREFIXES[0]!],
  ] as const) {
    localStorage.setItem(before + USER, localStorage.getItem(now + USER)!)
    localStorage.removeItem(now + USER)
  }
  api.offline = false
  await start()
  await useSyncStore().flush(true)
  await flushPromises()

  expect(useSyncStore().pending).toBe(0)
  expect(api.tracker(USER, 'exercise')!.name).toBe('Offline rename')
  const account = api.accounts.get(USER)!
  expect(account.plans.exercise![WEEK]!.items).toContainEqual(
    expect.objectContaining({ id: 'pu', name: 'Offline item', reps: 9 }),
  )
  expect(useTrackersStore().logOf('exercise')[WEEK]!.pu![0]).not.toBeNull()
  expect(useDetailsStore().notesOf('exercise', 'pu', WEEK)).toBe('Offline note')
})

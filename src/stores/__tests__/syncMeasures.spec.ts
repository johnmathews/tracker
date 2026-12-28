import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { OLD_CACHE_PREFIXES, OLD_OUTBOX_PREFIXES, OUTBOX_PREFIX, useSyncStore } from '@/stores/sync'
import { useTrackersStore, type NewItem } from '@/stores/trackers'
import { FakeApi } from '@/lib/__tests__/fakeApi'
import { USER, emptyState } from '@/lib/__tests__/signedIn'

/**
 * A food's measure through the sync store (K424, K427): every plan write of a food or habit
 * tracker says each item's measure, `yes` included, since the API reads one that says nothing as an
 * older tab's and keeps the saved one. A write moved from an older outbox says nothing.
 */

const NOW = new Date(2026, 9, 23, 18, 0)
const WEEK = '2026-10-19'
const FISH = { id: 'fish', name: 'Fish', target: 2 }
const WATER = { id: 'w', name: 'Water', target: 7 }
const CUPS = { ...WATER, measure: 'count', perDay: 5, unit: 'cups' } as const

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
const puts = () =>
  api.calls
    .filter((c) => c.method === 'PUT' && c.path === `/plans/diet/${WEEK}`)
    .map((c) => c.body as { items: object[]; days?: object })
const saved = () => api.accounts.get(USER)!.plans.diet[WEEK]!.items

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  setActivePinia(createPinia())
  api = new FakeApi()
  api.addUser(USER)
  api.signedIn = USER
  vi.stubGlobal('fetch', api.fetch)
  api.accounts.get(USER)!.plans.diet[WEEK] = { items: [{ ...CUPS }, { ...FISH }], rev: 1 }
})
afterEach(() => {
  useSyncStore().stop()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('a food’s measure (K424, K427)', () => {
  it('is said on every food of a plan write, yes or no too', async () => {
    const { trackers } = await start()
    expect(trackers.itemsOf('diet')[0]).toEqual(CUPS)
    trackers.updateItem('diet', 'w', { ...CUPS, perDay: 6 } as NewItem)
    await settle()
    expect(puts().at(-1)!.items).toEqual([
      { ...CUPS, perDay: 6 },
      { ...FISH, measure: 'yes' },
    ])
    expect(saved()).toEqual([{ ...CUPS, perDay: 6 }, FISH])
  })

  it('goes back to yes or no on the server', async () => {
    const { trackers } = await start()
    trackers.updateItem('diet', 'w', { name: 'Water' })
    await settle()
    expect(saved()).toEqual([WATER, FISH])
  })

  it('says nothing about an exercise, whose items go as they are', async () => {
    const { trackers } = await start()
    trackers.addItem('exercise', { name: 'Rows', reps: 5 })
    await settle()
    const body = api.calls.filter((c) => c.path === `/plans/exercise/${WEEK}`).at(-1)!.body as {
      items: object[]
    }
    expect(body.items.some((it) => 'measure' in it)).toBe(false)
  })

  it('stays when a plan write queued by older code goes out: that code knew no measures', async () => {
    const old = emptyState()
    // The older code dropped the measure from its copy.
    old.sections.diet.plans = { [WEEK]: [WATER, { ...FISH, target: 3 }] }
    old.sections.diet.revs = { [WEEK]: 1 }
    localStorage.setItem(
      OLD_CACHE_PREFIXES.find((p) => p.endsWith('-v11:'))! + USER,
      JSON.stringify(old),
    )
    localStorage.setItem(
      OLD_OUTBOX_PREFIXES.find((p) => p.endsWith('-v11:'))! + USER,
      JSON.stringify([{ kind: 'plan', section: 'diet', week: WEEK, id: 'a' }]),
    )
    const { trackers } = await start()
    await settle()
    // Sent with its day values, which `-v11` had, and without a measure.
    expect(puts()).toEqual([{ items: [WATER, { ...FISH, target: 3 }], days: {}, rev: 1 }])
    expect(saved()).toEqual([CUPS, { ...FISH, target: 3 }])
    expect(JSON.parse(localStorage.getItem(OUTBOX_PREFIX + USER) ?? '[]')).toEqual([])
    expect(trackers.itemsOf('diet')[0]).toEqual(CUPS)
  })
})

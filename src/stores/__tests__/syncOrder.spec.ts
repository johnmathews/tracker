import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useProgrammesStore } from '@/stores/programmes'
import { useSessionStore } from '@/stores/session'
import { ORDER_DELAY, RUNS_PREFIX, useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { useImportSummary } from '@/composables/importSummary'
import { parseExport } from '@/lib/transfer'
import type { ProgrammeOrder } from '@/lib/programmeOrder'
import type { Tracker } from '@/lib/trackers'
import { FakeApi } from '@/lib/__tests__/fakeApi'
import { fridayOrder } from '@/lib/__tests__/orderCase'
import { USER } from '@/lib/__tests__/signedIn'
import { withProgrammes } from '@/components/__tests__/programmesApi'

/**
 * The order of the programmes in the app's data (docs/specs/2027-01-01-programme-order.md §8): read
 * with the state, kept for a start offline, read again once a programme's marks are sent, and
 * saved online.
 */

const NOW = new Date(2027, 0, 1, 9, 0)
const WEEK = '2026-12-28'
const RUN = {
  programmeId: 'p1',
  name: 'Kettlebells',
  status: 'running',
  week: 1,
  weeks: 8,
  start: WEEK,
  end: '2027-02-21',
  pausedUntil: null,
  pausedSince: null,
  pauseReason: null,
  rev: 'r1',
}
const KETTLEBELLS: Tracker = {
  id: 'k',
  name: 'Kettlebells',
  kind: 'strength',
  position: 3,
  dailyTarget: 2,
  startWeek: WEEK,
  endWeek: '2027-02-22',
  rev: 1,
}
const SWING = { id: 'swing', name: 'Swing', sets: 5, reps: 10, weight: 16, target: 2 }
const OFFER = { places: Array(7).fill(null), rows: fridayOrder().rows, goals: { k: 2 } }

let api: FakeApi

function changed(rev: string): ProgrammeOrder {
  return { ...fridayOrder(), rev }
}

function serve(extra: { order?: unknown; orderOffer?: unknown }) {
  return withProgrammes(api, {}, { today: '2027-01-01', runs: { k: RUN }, ...extra })
}

async function start() {
  const sync = useSyncStore()
  sync.start(USER, () => {})
  await flushPromises()
  return sync
}

const reads = () => api.paths().filter((p) => p === 'GET /state').length

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  setActivePinia(createPinia())
  api = new FakeApi()
  api.addUser(USER)
  api.signedIn = USER
  const account = api.accounts.get(USER)!
  account.trackers.push({ ...KETTLEBELLS })
  account.plans.k = { [WEEK]: { items: [SWING], rev: 1 } }
  vi.stubGlobal('fetch', api.fetch)
})

afterEach(() => {
  useSyncStore().stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the order in the state', () => {
  it('reads the order, or the offer of one', async () => {
    const { extra } = serve({ orderOffer: OFFER })
    const sync = await start()
    expect([sync.order, sync.orderOffer]).toEqual([null, OFFER])
    extra.orderOffer = undefined
    extra.order = fridayOrder()
    await sync.refresh()
    expect([sync.order, sync.orderOffer]).toEqual([fridayOrder(), null])
  })

  it('keeps it for a start offline, until signing out', async () => {
    serve({ order: fridayOrder() })
    await start()
    useSyncStore().stop()
    expect(useSyncStore().order).toBeNull()
    setActivePinia(createPinia())
    api.offline = true
    const sync = await start()
    expect(sync.order).toEqual(fridayOrder())
    sync.stop()
    sync.forget(USER)
    expect(localStorage.getItem(RUNS_PREFIX + USER)).toBeNull()
  })

  it('reads a damaged one as none', async () => {
    serve({ order: { rev: 1 } })
    expect((await start()).order).toBeNull()
  })
})

describe('a programme’s marks', () => {
  async function mark(tracker: string, item: string, day: number) {
    useTrackersStore().toggle(tracker, item, day)
    await nextTick()
    await flushPromises()
  }

  it('reads the order again once, when the marking pauses', async () => {
    const { extra } = serve({ order: fridayOrder() })
    const sync = await start()
    const before = reads()
    extra.order = changed('o2')
    await mark('k', 'swing', 4)
    await vi.advanceTimersByTimeAsync(ORDER_DELAY / 2)
    await mark('k', 'swing', 3)
    await vi.advanceTimersByTimeAsync(ORDER_DELAY / 2)
    expect(reads()).toBe(before)
    await vi.advanceTimersByTimeAsync(ORDER_DELAY / 2)
    expect(reads()).toBe(before + 1)
    expect(sync.order?.rev).toBe('o2')
  })

  /** The next read waits until what this returns is called, and has the order as it was asked. */
  function slowly(extra: { order?: unknown }, routes: Record<string, unknown>): () => void {
    let answer = () => {}
    const wait = new Promise<void>((resolve) => (answer = resolve))
    const held = { today: '2027-01-01', runs: { k: RUN }, order: extra.order }
    routes['GET /state'] = async () => {
      delete routes['GET /state']
      await wait
      return { body: held }
    }
    return answer
  }

  it('reads the order again after a read that began before the mark', async () => {
    const { extra, routes } = serve({ order: fridayOrder() })
    const sync = await start()
    const answer = slowly(extra, routes)
    void sync.refresh()
    await flushPromises()
    extra.order = changed('o2')
    await mark('k', 'swing', 4)
    await vi.advanceTimersByTimeAsync(ORDER_DELAY * 2)
    expect(sync.order?.rev).toBe('o1')
    answer()
    await flushPromises()
    expect(sync.order?.rev).toBe('o2')
  })

  it('reads nothing after signing out, while an old read is still out', async () => {
    const { extra, routes } = serve({ order: fridayOrder() })
    const sync = await start()
    const answer = slowly(extra, routes)
    void sync.refresh()
    await flushPromises()
    await mark('k', 'swing', 4)
    await vi.advanceTimersByTimeAsync(ORDER_DELAY * 2)
    const before = reads()
    sync.stop()
    answer()
    await flushPromises()
    expect(reads()).toBe(before)
  })

  it('reads the order a mark may have moved before one is saved on it', async () => {
    const { extra, routes, calls } = serve({ order: fridayOrder() })
    const sync = await start()
    useSessionStore().user = { username: USER } as never
    const store = useProgrammesStore()
    routes['PUT /order'] = { body: { order: changed('o3') } }
    extra.order = changed('o2')
    await mark('k', 'swing', 4)
    expect(await store.saveOrder(['k', null, 'k', null, null, null, null])).toEqual({ ok: true })
    expect(calls.map((c) => (c.body as { rev: string }).rev)).toEqual(['o2'])
    // The mark moved the places on: the change was made on others.
    const moved = changed('o4')
    moved.rows = [...moved.rows.slice(1), moved.rows[0]!]
    await flushPromises()
    extra.order = moved
    await mark('k', 'swing', 3)
    expect(await store.saveOrder(['k', null, 'k', null, null, null, null])).toEqual({
      ok: false,
      moved: true,
      message: 'The order has moved on. Make your change again.',
    })
    expect(calls).toHaveLength(1)
    expect(sync.order?.rev).toBe('o4')
  })

  it('reads the offer again too, once a programme’s mark is sent', async () => {
    serve({ orderOffer: OFFER })
    await start()
    const before = reads()
    await mark('k', 'swing', 4)
    await vi.advanceTimersByTimeAsync(ORDER_DELAY * 2)
    expect(reads()).toBe(before + 1)
  })

  it('reads nothing more for a tracker that isn’t a programme, or without an order', async () => {
    const { extra } = serve({ order: fridayOrder() })
    const sync = await start()
    const before = reads()
    await mark('exercise', 'squat', 4)
    await vi.advanceTimersByTimeAsync(ORDER_DELAY * 2)
    expect(reads()).toBe(before)
    extra.order = undefined
    await sync.refresh()
    await mark('k', 'swing', 4)
    await vi.advanceTimersByTimeAsync(ORDER_DELAY * 2)
    expect(reads()).toBe(before + 1)
  })
})

describe('saving an order', () => {
  async function signedIn(extra: { order?: unknown; orderOffer?: unknown }) {
    const served = serve(extra)
    const sync = await start()
    useSessionStore().user = { username: USER } as never
    return { ...served, sync, store: useProgrammesStore() }
  }
  const PLACES = ['k', null, 'k', null, null, null, null]

  it('sends the places with the order it was made on, and shows the answer', async () => {
    const { calls, routes, extra, sync, store } = await signedIn({ orderOffer: OFFER })
    routes['PUT /order'] = { body: { order: changed('o2') } }
    extra.order = changed('o2')
    extra.orderOffer = undefined
    expect(await store.saveOrder(PLACES)).toEqual({ ok: true })
    expect([sync.order?.rev, sync.orderOffer]).toEqual(['o2', null])
    await flushPromises()
    await store.saveOrder(PLACES)
    expect(calls.map((c) => c.body)).toEqual([
      { places: PLACES, rev: null },
      { places: PLACES, rev: 'o2' },
    ])
  })

  it('takes another device’s newer order, and says so', async () => {
    const { routes, sync, store } = await signedIn({ order: fridayOrder() })
    routes['PUT /order'] = { status: 409, body: { error: 'conflict', order: changed('o9') } }
    expect(await store.saveOrder(PLACES)).toEqual({
      ok: false,
      moved: true,
      message: 'The order changed on another device. This is the newest one.',
    })
    expect(sync.order?.rev).toBe('o9')
  })

  it('says the day changed, not another device, just after midnight', async () => {
    const { routes, sync, store } = await signedIn({ order: fridayOrder() })
    const saturday = { ...changed('o9'), today: '2027-01-02' }
    routes['PUT /order'] = { status: 409, body: { error: 'conflict', order: saturday } }
    expect(await store.saveOrder(PLACES)).toEqual({
      ok: false,
      moved: true,
      message: 'A new day has started, so the order has moved on. Make your change again.',
    })
    expect(sync.order?.today).toBe('2027-01-02')
  })

  it('changes nothing offline', async () => {
    const { routes, sync, store } = await signedIn({ order: fridayOrder() })
    routes['PUT /order'] = 'offline'
    expect(await store.saveOrder(PLACES)).toMatchObject({ ok: false, moved: false })
    expect(sync.order?.rev).toBe('o1')
  })

  it('reads the order again when a save had no answer: it may have been saved', async () => {
    const { routes, extra, sync, store } = await signedIn({ orderOffer: OFFER })
    routes['PUT /order'] = () => {
      extra.order = changed('o2')
      extra.orderOffer = undefined
      return 'offline'
    }
    expect(await store.saveOrder(PLACES)).toMatchObject({ ok: false, moved: false })
    await flushPromises()
    expect([sync.order?.rev, sync.orderOffer]).toEqual(['o2', null])
  })

  it('isn’t undone by a read sent before the save', async () => {
    const { sync, routes } = await signedIn({ order: fridayOrder() })
    let answer = () => {}
    routes['GET /state'] = async () => {
      await new Promise<void>((resolve) => (answer = resolve))
      return { body: { today: '2027-01-01', runs: { k: RUN }, order: changed('o1b') } }
    }
    const reading = sync.refresh()
    await flushPromises()
    sync.takeOrder(changed('o2'))
    answer()
    await reading
    expect(sync.order?.rev).toBe('o2')
  })
})

describe('the order in a file', () => {
  const FILE = JSON.stringify({
    format: 'fitness-planner-export',
    version: 7,
    trackers: [],
    sections: {},
    details: {},
    order: { first: WEEK },
  })

  it('is passed to the server as the file has it, and told of when the account has none', async () => {
    const { extra, routes, calls } = serve({ orderOffer: OFFER })
    routes['POST /import'] = { body: {} }
    const sync = await start()
    const parsed = parseExport(FILE, WEEK)
    if (!parsed.ok) throw new Error('the file reads')
    const { describe: told, addsAnything } = useImportSummary()
    expect(told(parsed.data)).toContain('plus the order of your programmes')
    await sync.importFile(parsed.data)
    expect(calls[0]!.body).toMatchObject({ order: { first: WEEK } })
    extra.order = fridayOrder()
    await sync.refresh()
    expect(addsAnything(parsed.data)).toBe(false)
  })
})

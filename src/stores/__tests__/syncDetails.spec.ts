import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { useDetailsStore } from '@/stores/details'
import {
  CACHE_PREFIX,
  DETAILS_CONFLICT_NOTICE,
  DETAILS_DELAY,
  OLD_CACHE_PREFIXES,
  OLD_OUTBOX_PREFIXES,
  OUTBOX_PREFIX,
  QUOTA_NOTICE,
  REFUSED_NOTICE,
  diff,
  legacyState,
  normaliseState,
  useSyncStore,
  type SyncState,
} from '@/stores/sync'
import { FakeApi } from '@/lib/__tests__/fakeApi'
import { USER, cached, emptySection, emptyState } from '@/lib/__tests__/signedIn'

/**
 * Item details in sync (D2, docs/architecture.md §7): one `details` operation per item and week,
 * sent after the item's edits pause, with that week's revision last seen; an edit's pins go as
 * `pin: true` on its own write, and the server writes them from its own rows (JOH-9); a conflict
 * adopts the server's copy of that week alone; a 404 keeps the write queued (D6); a `-v3` cache's
 * plan notes lift into details, and a `-v6` cache's documents move to their tracker's first week
 * (D3).
 */

const NOW = new Date(2026, 9, 23, 18, 0)
/** The current week, and the weeks around it. */
const WEEK = '2026-10-19'
const EARLY = '2026-10-05'
const LAST = '2026-10-12'
const NEXT = '2026-10-26'
const SQUATS = { id: 'sq', name: 'Squats', reps: 15, target: 4 }

let api: FakeApi
let lost: ReturnType<typeof vi.fn<() => void>>

function outbox(): Record<string, unknown>[] {
  return JSON.parse(localStorage.getItem(OUTBOX_PREFIX + USER) ?? '[]') as Record<string, unknown>[]
}

function detailsPuts(): { path: string; body: unknown }[] {
  return api.calls
    .filter((c) => c.method === 'PUT' && c.path.startsWith('/details/'))
    .map(({ path, body }) => ({ path, body }))
}

/**
 * Give the fake account an earlier row for `sq`, so an edit on WEEK pins nothing: any edit with no
 * row before its week also pins the week before it (`editWeek`, and the server's pins).
 */
function seedEarlier(item = 'sq'): void {
  const rows = (api.accounts.get(USER)!.details.exercise[item] ??= {})
  rows[EARLY] = { doc: { notes: 'Earlier' }, rev: 1 }
}

/** The fake account's rows of one item, by week: `{doc, rev}` each. */
function rowsOn(section: 'exercise' | 'cardio' | 'diet', item: string) {
  return api.accounts.get(USER)!.details[section][item]
}

async function start(cache?: SyncState) {
  if (cache) localStorage.setItem(CACHE_PREFIX + USER, JSON.stringify(cache))
  const sync = useSyncStore()
  sync.start(USER, lost)
  await flushPromises()
  return {
    sync,
    details: useDetailsStore(),
    planner: usePlannerStore(),
    trackers: useTrackersStore(),
  }
}

/** Let a change reach the watcher, wait out the details delay, then let the writes finish. */
async function settle(): Promise<void> {
  await nextTick()
  await flushPromises()
  await vi.advanceTimersByTimeAsync(DETAILS_DELAY)
  await flushPromises()
}

/** A reload: a new page on the same storage, the last page's store stopped. */
async function reload() {
  useSyncStore().stop()
  setActivePinia(createPinia())
  return start()
}

describe('sync of item details', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
    setActivePinia(createPinia())
    api = new FakeApi()
    api.addUser(USER)
    api.signedIn = USER
    vi.stubGlobal('fetch', api.fetch)
    lost = vi.fn<() => void>()
  })

  afterEach(() => {
    useSyncStore().stop()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('takes the server’s details by week and their revisions, a cleared week kept', async () => {
    const a = api.accounts.get(USER)!
    a.details.exercise.sq = {
      [LAST]: { doc: { notes: 'October' }, rev: 2 },
      [WEEK]: { doc: { notes: 'Knees out' }, rev: 1 },
    }
    a.details.diet.veg = { [WEEK]: { doc: {}, rev: 3 } }
    const { details } = await start()
    expect(details.notesOf('exercise', 'sq', LAST)).toBe('October')
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('Knees out')
    expect(cached().sections.exercise.details).toEqual({
      sq: { [LAST]: { notes: 'October' }, [WEEK]: { notes: 'Knees out' } },
    })
    expect(cached().sections.exercise.detailRevs).toEqual({ sq: { [LAST]: 2, [WEEK]: 1 } })
    expect(cached().sections.diet.details).toEqual({ veg: { [WEEK]: {} } })
    expect(cached().sections.diet.detailRevs).toEqual({ veg: { [WEEK]: 3 } })
  })

  it('reads an API from before details had weeks, each document at its tracker’s first week', async () => {
    const a = api.accounts.get(USER)!
    a.plans.exercise[EARLY] = { items: [SQUATS], rev: 1 }
    a.details.exercise.sq = { [WEEK]: { doc: { notes: 'Old' }, rev: 4 } }
    const real = api.state.bind(api)
    api.state = (name: string) => {
      const older = { ...(real(name) as Record<string, unknown>) }
      delete older.detailsByWeek
      delete older.detailRevsByWeek
      return older
    }
    const { details } = await start()
    for (const week of ['2026-09-28', EARLY, LAST, WEEK, NEXT]) {
      expect(details.notesOf('exercise', 'sq', week)).toBe('Old')
    }
    expect(cached().sections.exercise.details).toEqual({ sq: { [EARLY]: { notes: 'Old' } } })
    expect(cached().sections.exercise.detailRevs).toEqual({ sq: { [EARLY]: 4 } })
  })

  it('sends a note as that week’s row, with the row’s revision last seen', async () => {
    const { details } = await start(emptyState())
    details.setNotes('exercise', 'sq', WEEK, '  Knees **out** ')
    await settle()
    // No row is earlier than this week, so the week before is pinned as it showed, cleared: by
    // the server, asked with `pin`, not by a write of its own (JOH-9).
    expect(detailsPuts()).toEqual([
      {
        path: `/details/exercise/sq/${WEEK}`,
        body: { details: { notes: 'Knees **out**' }, rev: 0, pin: true, current: WEEK },
      },
    ])
    expect(rowsOn('exercise', 'sq')).toEqual({
      [LAST]: { doc: {}, rev: 1 },
      [WEEK]: { doc: { notes: 'Knees **out**' }, rev: 1 },
    })
    expect(cached().sections.exercise.detailRevs).toEqual({ sq: { [LAST]: 1, [WEEK]: 1 } })
    details.setField('exercise', 'sq', WEEK, 'equipment', 'Kettlebell')
    await settle()
    expect(detailsPuts().at(-1)!.body).toEqual({
      details: { notes: 'Knees **out**', fields: { equipment: 'Kettlebell' } },
      rev: 1,
      pin: true,
      current: WEEK,
    })
    expect(outbox()).toEqual([])
    // The server's pin matched this device's, so nothing called for a read.
    expect(api.paths().at(-1)).toBe(`PUT /details/exercise/sq/${WEEK}`)
  })

  describe('the recommended days in a write (K419)', () => {
    const sent = () => (detailsPuts().at(-1)!.body as { details: unknown }).details

    it('go as `[]` only when they were cleared here', async () => {
      seedEarlier()
      const { details } = await start()
      details.setRecommendedDays('exercise', 'sq', WEEK, ['wed'])
      await settle()
      expect(sent()).toEqual({ notes: 'Earlier', recommendedDays: ['wed'] })
      details.setRecommendedDays('exercise', 'sq', WEEK, [])
      await settle()
      expect(sent()).toEqual({ notes: 'Earlier', recommendedDays: [] })
      expect(rowsOn('exercise', 'sq')![WEEK]!.doc).toEqual({ notes: 'Earlier' })
      details.setNotes('exercise', 'sq', WEEK, 'Slow')
      await settle()
      expect(sent()).toEqual({ notes: 'Slow' })
    })

    it('clear the days a week shows from an earlier week’s row', async () => {
      const rows = (api.accounts.get(USER)!.details.exercise.sq = {})
      Object.assign(rows, { [EARLY]: { doc: { recommendedDays: ['sat'] }, rev: 1 } })
      const { details } = await start()
      details.setRecommendedDays('exercise', 'sq', WEEK, [])
      await settle()
      expect(sent()).toEqual({ recommendedDays: [] })
      expect(rowsOn('exercise', 'sq')![WEEK]!.doc).toEqual({})
      expect(rowsOn('exercise', 'sq')![EARLY]!.doc).toEqual({ recommendedDays: ['sat'] })
    })

    it('stay cleared through a later edit queued in the same write', async () => {
      seedEarlier()
      const { details } = await start()
      details.setRecommendedDays('exercise', 'sq', WEEK, ['wed'])
      await settle()
      api.offline = true
      details.setRecommendedDays('exercise', 'sq', WEEK, [])
      await settle()
      details.setNotes('exercise', 'sq', WEEK, 'Slow')
      await settle()
      expect(outbox()).toMatchObject([{ kind: 'details', week: WEEK, daysCleared: true }])
      api.offline = false
      await reload()
      await settle()
      expect(rowsOn('exercise', 'sq')![WEEK]!.doc).toEqual({ notes: 'Slow' })
    })

    it('are kept by the server when a cache from older code never held them', async () => {
      const cache = emptyState()
      cache.sections.exercise.details = { sq: { [WEEK]: { notes: 'Edited offline' } } }
      cache.sections.exercise.detailRevs = { sq: { [WEEK]: 1 } }
      api.accounts.get(USER)!.details.exercise.sq = {
        [WEEK]: { doc: { notes: 'Before', recommendedDays: ['wed', 'sat'] }, rev: 1 },
      }
      localStorage.setItem(
        OUTBOX_PREFIX + USER,
        JSON.stringify([{ kind: 'details', section: 'exercise', item: 'sq', week: WEEK, id: 'a' }]),
      )
      const { details } = await start(cache)
      await settle()
      expect(sent()).toEqual({ notes: 'Edited offline' })
      const kept = { notes: 'Edited offline', recommendedDays: ['wed', 'sat'] }
      expect(rowsOn('exercise', 'sq')![WEEK]!.doc).toEqual(kept)
      expect(details.recommendedDaysOf('exercise', 'sq', WEEK)).toEqual(['wed', 'sat'])
    })
  })

  it('sends a food’s details under the diet section, and an id as a path segment', async () => {
    const { details } = await start(emptyState())
    details.setField('diet', 'a b?#', WEEK, 'serving', 'A handful')
    await settle()
    // The path carries the id as one encoded segment; the server pins the week before.
    expect(detailsPuts().map((c) => c.path)).toEqual([`/details/diet/a%20b%3F%23/${WEEK}`])
    expect(Object.keys(rowsOn('diet', 'a b?#')!)).toEqual([LAST, WEEK])
  })

  it('drops a queued details write for an id the path can’t name, and sends the rest', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    localStorage.setItem(
      OUTBOX_PREFIX + USER,
      JSON.stringify([
        { kind: 'details', section: 'exercise', item: 'a/b', week: WEEK, id: 'a' },
        { kind: 'details', section: 'exercise', item: '..', week: WEEK, id: 'b' },
        { kind: 'details', section: 'exercise', item: 'sq', week: WEEK, id: 'c' },
      ]),
    )
    const cache = emptyState()
    cache.sections.exercise.details = {
      'a/b': { [WEEK]: { notes: 'Slash' } },
      '..': { [WEEK]: { notes: 'Dots' } },
      sq: { [WEEK]: { notes: 'Fine' } },
    }
    const { sync } = await start(cache)
    expect(detailsPuts().map((c) => c.path)).toEqual([`/details/exercise/sq/${WEEK}`])
    expect(sync.pending).toBe(0)
    expect(sync.notice).toBe(REFUSED_NOTICE)
  })

  it('clears a week’s details by sending an empty document, which stays a row', async () => {
    api.accounts.get(USER)!.details.exercise.sq = { [WEEK]: { doc: { notes: 'Old' }, rev: 1 } }
    seedEarlier()
    const { details } = await start()
    details.setNotes('exercise', 'sq', WEEK, '')
    await settle()
    expect(detailsPuts()).toEqual([
      {
        path: `/details/exercise/sq/${WEEK}`,
        body: { details: {}, rev: 1, pin: true, current: WEEK },
      },
    ])
    expect(cached().sections.exercise.details).toEqual({
      sq: { [EARLY]: { notes: 'Earlier' }, [WEEK]: {} },
    })
    expect(cached().sections.exercise.detailRevs).toEqual({ sq: { [EARLY]: 1, [WEEK]: 2 } })
  })

  it('sends the notes switch with its week’s row, and a reload and a second device keep it (K335)', async () => {
    seedEarlier()
    const { details } = await start()
    expect(details.setNotesHidden('exercise', 'sq', WEEK, true)).toBe(true)
    await settle()
    const hidden = { notes: 'Earlier', notesHidden: true }
    expect(detailsPuts()).toEqual([
      {
        path: `/details/exercise/sq/${WEEK}`,
        body: { details: hidden, rev: 0, pin: true, current: WEEK },
      },
    ])
    expect(rowsOn('exercise', 'sq')).toEqual({
      [EARLY]: { doc: { notes: 'Earlier' }, rev: 1 },
      [WEEK]: { doc: hidden, rev: 1 },
    })
    expect(cached().sections.exercise.details).toEqual({
      sq: { [EARLY]: { notes: 'Earlier' }, [WEEK]: hidden },
    })
    // A reload on this device: from its cache, then the server's state.
    const again = await reload()
    expect(again.details.notesHiddenOf('exercise', 'sq', WEEK)).toBe(true)
    expect(again.details.notesHiddenOf('exercise', 'sq', NEXT)).toBe(true)
    expect(again.details.notesHiddenOf('exercise', 'sq', LAST)).toBe(false)
    // A second device, with nothing cached: from the server's state alone.
    useSyncStore().stop()
    localStorage.clear()
    setActivePinia(createPinia())
    const other = await start()
    expect(other.details.notesHiddenOf('exercise', 'sq', WEEK)).toBe(true)
    expect(other.details.notesHiddenOf('exercise', 'sq', EARLY)).toBe(false)
    expect(other.details.notesOf('exercise', 'sq', WEEK)).toBe('Earlier')
    // Its copy is the server's, key for key, so it has nothing to send back.
    await settle()
    expect(detailsPuts()).toHaveLength(1)
    expect(outbox()).toEqual([])
    // Shown again there, the row goes back without the switch.
    other.details.setNotesHidden('exercise', 'sq', WEEK, false)
    await settle()
    expect(detailsPuts().at(-1)!.body).toEqual({
      details: { notes: 'Earlier' },
      rev: 1,
      pin: true,
      current: WEEK,
    })
    expect(rowsOn('exercise', 'sq')![WEEK]).toEqual({ doc: { notes: 'Earlier' }, rev: 2 })
  })

  it('waits for typing to pause, then sends the latest text once', async () => {
    seedEarlier()
    const { details } = await start(emptyState())
    for (const text of ['K', 'Kn', 'Kne', 'Knee', 'Knees']) {
      details.setNotes('exercise', 'sq', WEEK, text)
      await nextTick()
      await vi.advanceTimersByTimeAsync(DETAILS_DELAY / 2)
    }
    expect(detailsPuts()).toEqual([])
    // Queued at once, so a reload in the pause loses nothing; one operation for the item's week.
    expect(outbox()).toMatchObject([
      { kind: 'details', section: 'exercise', item: 'sq', week: WEEK },
    ])
    await settle()
    expect(detailsPuts()).toHaveLength(1)
    expect(detailsPuts()[0]!.body).toEqual({
      details: { notes: 'Knees' },
      rev: 0,
      pin: true,
      current: WEEK,
    })
  })

  it('runs a read skipped while details were held once they are sent', async () => {
    const { sync, details } = await start(emptyState())
    details.setNotes('exercise', 'sq', WEEK, 'Knees out')
    await nextTick()
    // Another device changes a note meanwhile; this tab refreshes (focus) within the second.
    api.accounts.get(USER)!.details.exercise.pu = {
      [WEEK]: { doc: { notes: 'From the phone' }, rev: 1 },
    }
    const reads = api.paths('GET /state').length
    await sync.refresh()
    expect(api.paths('GET /state')).toHaveLength(reads) // the held note keeps the outbox busy
    await vi.advanceTimersByTimeAsync(DETAILS_DELAY)
    await flushPromises()
    expect(api.paths().slice(-2)).toEqual([`PUT /details/exercise/sq/${WEEK}`, 'GET /state'])
    expect(details.notesOf('exercise', 'pu', WEEK)).toBe('From the phone')
  })

  it('reads nothing extra after held details when no read was skipped', async () => {
    const { details } = await start(emptyState())
    details.setNotes('exercise', 'sq', WEEK, 'Knees out')
    await settle()
    expect(api.paths().at(-1)).toBe(`PUT /details/exercise/sq/${WEEK}`)
  })

  it('sends a tick at once, whatever details wait behind it', async () => {
    const { details, trackers } = await start(emptyState())
    details.setNotes('exercise', 'sq', WEEK, 'Knees out')
    await nextTick()
    trackers.toggle('exercise', 'pu', 0)
    await nextTick()
    await flushPromises()
    // The plan and the tick queued after the note go first; the note waits for its pause.
    expect(api.paths('PUT')).toEqual([
      `PUT /plans/exercise/${WEEK}`,
      `PUT /ticks/exercise/${WEEK}/pu/0`,
    ])
    await settle()
    expect(api.paths('PUT').at(-1)).toBe(`PUT /details/exercise/sq/${WEEK}`)
  })

  it('keeps an edit made offline through a reload, and sends it once back', async () => {
    seedEarlier()
    const { sync, details } = await start(emptyState())
    api.offline = true
    details.setNotes('exercise', 'sq', WEEK, 'Written offline')
    await settle()
    expect(sync.status).toBe('offline')
    expect(outbox()).toMatchObject([
      { kind: 'details', section: 'exercise', item: 'sq', week: WEEK },
    ])
    const again = await reload()
    expect(again.details.notesOf('exercise', 'sq', WEEK)).toBe('Written offline')
    api.offline = false
    await again.sync.flush()
    expect(rowsOn('exercise', 'sq')![WEEK]!.doc).toEqual({ notes: 'Written offline' })
    expect(again.sync.pending).toBe(0)
  })

  it('queues a past week’s edit offline with its pin as a flag, keeps it through a reload, and sends it once', async () => {
    api.accounts.get(USER)!.details.exercise.sq = { [EARLY]: { doc: { notes: 'Old' }, rev: 1 } }
    const { sync, details } = await start()
    api.offline = true
    // Last week is before the current one: the edit changes it alone, so this week is pinned.
    details.setNotes('exercise', 'sq', LAST, 'Last week only')
    await settle()
    expect(sync.status).toBe('offline')
    // The pin is no write of its own: the edit's write asks the server for it.
    const queued = [{ kind: 'details', section: 'exercise', item: 'sq', week: LAST, pins: [WEEK] }]
    expect(outbox()).toMatchObject(queued)
    expect(outbox()).toHaveLength(1)
    const again = await reload()
    expect(outbox()).toMatchObject(queued)
    expect(again.sync.pending).toBe(1)
    expect(again.details.notesOf('exercise', 'sq', EARLY)).toBe('Old')
    expect(again.details.notesOf('exercise', 'sq', LAST)).toBe('Last week only')
    expect(again.details.notesOf('exercise', 'sq', WEEK)).toBe('Old')
    api.offline = false
    // The fake records the tries made offline too: look at the ones after it is back.
    const tried = detailsPuts().length
    await again.sync.flush()
    expect(detailsPuts().slice(tried)).toEqual([
      {
        path: `/details/exercise/sq/${LAST}`,
        body: { details: { notes: 'Last week only' }, rev: 0, pin: true, current: WEEK },
      },
    ])
    expect(rowsOn('exercise', 'sq')).toEqual({
      [EARLY]: { doc: { notes: 'Old' }, rev: 1 },
      [LAST]: { doc: { notes: 'Last week only' }, rev: 1 },
      [WEEK]: { doc: { notes: 'Old' }, rev: 1 },
    })
    expect(again.sync.pending).toBe(0)
    // The server's pin is this device's row now, with its revision.
    expect(cached().sections.exercise.detailRevs).toEqual({
      sq: { [EARLY]: 1, [LAST]: 1, [WEEK]: 1 },
    })
  })

  it('keeps an edit’s pins when a later edit of the week replaces its queued write', async () => {
    api.accounts.get(USER)!.details.exercise.sq = { [EARLY]: { doc: { notes: 'Old' }, rev: 1 } }
    const { sync, details } = await start()
    api.offline = true
    details.setNotes('exercise', 'sq', LAST, 'Last')
    await settle()
    // The second edit pins nothing here (this week has its pin already), but the write it
    // replaces still asks the server for one.
    details.setNotes('exercise', 'sq', LAST, 'Last, again')
    await settle()
    expect(outbox()).toMatchObject([{ kind: 'details', item: 'sq', week: LAST, pins: [WEEK] }])
    expect(outbox()).toHaveLength(1)
    api.offline = false
    await sync.flush()
    expect(detailsPuts().at(-1)!.body).toEqual({
      details: { notes: 'Last, again' },
      rev: 0,
      pin: true,
      current: WEEK,
    })
    expect(rowsOn('exercise', 'sq')![WEEK]).toEqual({ doc: { notes: 'Old' }, rev: 1 })
  })

  it('sends an edit and a direct edit of its pinned week, both in one change, as two writes', async () => {
    api.accounts.get(USER)!.details.exercise.sq = { [EARLY]: { doc: { notes: 'Old' }, rev: 1 } }
    const { sync, details } = await start()
    api.offline = true
    details.setNotes('exercise', 'sq', LAST, 'Last')
    details.setNotes('exercise', 'sq', WEEK, 'This week')
    await settle()
    // An edit wins over a pin: this week's write goes, and last week's asks for no pin there.
    expect(outbox()).toMatchObject([
      { kind: 'details', item: 'sq', week: LAST, pins: [], current: WEEK },
      { kind: 'details', item: 'sq', week: WEEK, pins: [], current: WEEK },
    ])
    api.offline = false
    await sync.flush()
    // The server still pins this week from its own rows; the edit queued for it then replaces it.
    expect(rowsOn('exercise', 'sq')).toEqual({
      [EARLY]: { doc: { notes: 'Old' }, rev: 1 },
      [LAST]: { doc: { notes: 'Last' }, rev: 1 },
      [WEEK]: { doc: { notes: 'This week' }, rev: 2 },
    })
  })

  it('sends a pin as a write of its own when its edit came back to what the server holds', async () => {
    api.accounts.get(USER)!.details.exercise.sq = {
      [EARLY]: { doc: { notes: 'Old' }, rev: 1 },
      [LAST]: { doc: { notes: 'Last' }, rev: 1 },
    }
    const { sync, details } = await start()
    api.offline = true
    details.setNotes('exercise', 'sq', LAST, 'Changed')
    details.setNotes('exercise', 'sq', LAST, 'Last')
    await settle()
    // Last week is as the server holds it, so no write asks for the pin: it goes as before.
    expect(outbox()).toHaveLength(1)
    expect(outbox()[0]).toMatchObject({ kind: 'details', item: 'sq', week: WEEK })
    expect(outbox()[0]).not.toHaveProperty('pins')
    api.offline = false
    await sync.flush()
    expect(detailsPuts().at(-1)).toEqual({
      path: `/details/exercise/sq/${WEEK}`,
      body: { details: { notes: 'Last' }, rev: 0 },
    })
  })

  it('keeps a newer note another device wrote two weeks ago when a stale phone edits last week (JOH-9)', async () => {
    // The server holds note A. Two weeks ago, another device wrote note B for its current week.
    const old = '2026-09-28'
    api.accounts.get(USER)!.details.exercise.sq = {
      [old]: { doc: { notes: 'A' }, rev: 1 },
      [EARLY]: { doc: { notes: 'B' }, rev: 1 },
    }
    // The phone has been offline since before then: its cache knows only A.
    const cache = emptyState()
    cache.sections.exercise.details = { sq: { [old]: { notes: 'A' } } }
    cache.sections.exercise.detailRevs = { sq: { [old]: 1 } }
    api.offline = true
    const { sync, details } = await start(cache)
    details.setNotes('exercise', 'sq', LAST, 'A, edited')
    await settle()
    // Until the server answers, the phone shows its own pin: this week keeps A, as it showed.
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('A')
    api.offline = false
    await sync.flush()
    await flushPromises()
    // One write, asking for the pins; the server pinned this week with B, what it showed there.
    expect(detailsPuts().at(-1)).toEqual({
      path: `/details/exercise/sq/${LAST}`,
      body: { details: { notes: 'A, edited' }, rev: 0, pin: true, current: WEEK },
    })
    expect(detailsPuts().filter((c) => c.path.endsWith(WEEK))).toEqual([])
    expect(rowsOn('exercise', 'sq')).toEqual({
      [old]: { doc: { notes: 'A' }, rev: 1 },
      [EARLY]: { doc: { notes: 'B' }, rev: 1 },
      [LAST]: { doc: { notes: 'A, edited' }, rev: 1 },
      [WEEK]: { doc: { notes: 'B' }, rev: 1 },
    })
    // Its pin differed from the phone's, so the phone read the state, and shows B as the server does.
    expect(api.paths().at(-1)).toBe('GET /state')
    expect(['A', 'B', 'A, edited', 'B', 'B']).toEqual(
      [old, EARLY, LAST, WEEK, NEXT].map((w) => details.notesOf('exercise', 'sq', w)),
    )
    expect(cached().sections.exercise.detailRevs.sq![WEEK]).toBe(1)
    expect(sync.notice).toBeNull()
  })

  it('carries an edit of this week into the next when it reaches the server after the week changed (K195)', async () => {
    api.accounts.get(USER)!.details.exercise.sq = { [EARLY]: { doc: { notes: 'Old' }, rev: 1 } }
    const { sync, details } = await start()
    api.offline = true
    // Sunday evening, offline: an edit of this week, which the screen says carries on.
    details.setNotes('exercise', 'sq', WEEK, 'Sunday night')
    await settle()
    expect(details.notesOf('exercise', 'sq', NEXT)).toBe('Sunday night')
    // It reaches the server on Monday, when the server's week is already the next one.
    vi.setSystemTime(new Date(2026, 9, 26, 9, 0))
    api.offline = false
    await sync.flush()
    await flushPromises()
    // The write names the week it was made in, so the server pins nothing after it.
    expect(detailsPuts().at(-1)).toEqual({
      path: `/details/exercise/sq/${WEEK}`,
      body: { details: { notes: 'Sunday night' }, rev: 0, pin: true, current: WEEK },
    })
    expect(Object.keys(rowsOn('exercise', 'sq')!).sort()).toEqual([EARLY, WEEK])
    expect(details.notesOf('exercise', 'sq', NEXT)).toBe('Sunday night')
  })

  it('sends the pins as writes of their own to an API from before the server wrote them', async () => {
    api.serverPins = false
    api.accounts.get(USER)!.details.exercise.sq = { [EARLY]: { doc: { notes: 'Old' }, rev: 1 } }
    const { details } = await start()
    details.setNotes('exercise', 'sq', LAST, 'Last week only')
    await settle()
    // Mid-deploy: the reply has no `pins`, so this week's pin goes as it did before.
    expect(detailsPuts()).toEqual([
      {
        path: `/details/exercise/sq/${LAST}`,
        body: { details: { notes: 'Last week only' }, rev: 0, pin: true, current: WEEK },
      },
      { path: `/details/exercise/sq/${WEEK}`, body: { details: { notes: 'Old' }, rev: 0 } },
    ])
    expect(rowsOn('exercise', 'sq')![WEEK]).toEqual({ doc: { notes: 'Old' }, rev: 1 })
    expect(outbox()).toEqual([])
  })

  it('gives a pinned week with a write of its own queued only the server’s revision', async () => {
    api.accounts.get(USER)!.details.exercise.sq = { [EARLY]: { doc: { notes: 'Old' }, rev: 1 } }
    const { sync, details } = await start()
    api.offline = true
    details.setNotes('exercise', 'sq', LAST, 'Last')
    await settle()
    details.setNotes('exercise', 'sq', WEEK, 'This week')
    await settle()
    api.offline = false
    const tried = detailsPuts().length
    await sync.flush()
    // The server pinned this week first; the edit queued for it then goes at the pin's revision.
    expect(detailsPuts().slice(tried)).toEqual([
      {
        path: `/details/exercise/sq/${LAST}`,
        body: { details: { notes: 'Last' }, rev: 0, pin: true, current: WEEK },
      },
      {
        path: `/details/exercise/sq/${WEEK}`,
        body: { details: { notes: 'This week' }, rev: 1, pin: true, current: WEEK },
      },
    ])
    expect(rowsOn('exercise', 'sq')![WEEK]).toEqual({ doc: { notes: 'This week' }, rev: 2 })
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('This week')
    expect(sync.notice).toBeNull()
  })

  it('reads the state after a conflict on a pinned edit, so a pin the server never wrote goes', async () => {
    api.accounts.get(USER)!.details.exercise.sq = {
      [EARLY]: { doc: { notes: 'Old' }, rev: 1 },
      [LAST]: { doc: { notes: 'Theirs' }, rev: 2 },
    }
    const cache = emptyState()
    cache.sections.exercise.details = { sq: { [EARLY]: { notes: 'Old' } } }
    cache.sections.exercise.detailRevs = { sq: { [EARLY]: 1 } }
    api.offline = true
    const { sync, details } = await start(cache)
    details.setNotes('exercise', 'sq', LAST, 'Mine')
    await settle()
    expect(details.rowsOf('exercise', 'sq')).toHaveProperty(WEEK) // this device's pin
    api.offline = false
    await sync.flush()
    await flushPromises()
    expect(sync.notice).toBe(DETAILS_CONFLICT_NOTICE)
    expect(api.paths().at(-1)).toBe('GET /state')
    expect(details.rowsOf('exercise', 'sq')).toEqual({
      [EARLY]: { notes: 'Old' },
      [LAST]: { notes: 'Theirs' },
    })
  })

  it('takes only the well-formed pins of a reply, and reads the state for the rest', async () => {
    seedEarlier()
    const { details } = await start(emptyState())
    api.stall('GET', '/state')
    api.failNext('PUT', '/details', 200, {
      rev: 1,
      pins: {
        '2026-10-20': { details: {}, rev: 1 },
        [NEXT]: { details: {}, rev: 0 },
        [EARLY]: 7,
        [LAST]: { details: 'damaged', rev: 1 },
      },
    })
    details.setNotes('exercise', 'sq', WEEK, 'Mine')
    await settle()
    // Only the Monday with a revision and a document counts; a damaged document is a cleared one.
    expect(details.rowsOf('exercise', 'sq')).toEqual({
      [EARLY]: { notes: 'Earlier' },
      [LAST]: {},
      [WEEK]: { notes: 'Mine' },
    })
    expect(cached().sections.exercise.detailRevs).toEqual({
      sq: { [EARLY]: 1, [LAST]: 1, [WEEK]: 1 },
    })
    expect(api.paths().at(-1)).toBe('GET /state')
  })

  it('takes a reply whose pins aren’t a map as no pins', async () => {
    seedEarlier()
    const cache = emptyState()
    cache.sections.exercise.details = { sq: { [EARLY]: { notes: 'Earlier' } } }
    cache.sections.exercise.detailRevs = { sq: { [EARLY]: 1 } }
    const { details } = await start(cache)
    const reads = api.paths('GET /state').length
    api.failNext('PUT', '/details', 200, { rev: 1, pins: null })
    details.setNotes('exercise', 'sq', WEEK, 'Mine')
    await settle()
    // This device pinned nothing either, so there is nothing to read.
    expect(api.paths('GET /state')).toHaveLength(reads)
    expect(cached().sections.exercise.detailRevs).toEqual({ sq: { [EARLY]: 1, [WEEK]: 1 } })
  })

  it('keeps a queued write’s pins when a change from elsewhere replaces it', async () => {
    localStorage.setItem(
      OUTBOX_PREFIX + USER,
      JSON.stringify([
        { kind: 'details', section: 'exercise', item: 'kh', week: LAST, pins: [WEEK], id: 'a' },
      ]),
    )
    const cache = emptyState()
    cache.sections.exercise.details = {
      kh: { [LAST]: { notes: 'Mine' }, [WEEK]: { notes: 'Pin' } },
    }
    api.offline = true
    const { sync, details } = await start(cache)
    // A row changed with no edit behind it (as another tab's state brings) queues a plain write.
    details.adoptItem('exercise', 'kh', LAST, { notes: 'Changed' })
    await settle()
    expect(outbox()).toMatchObject([{ kind: 'details', item: 'kh', week: LAST, pins: [WEEK] }])
    api.offline = false
    await sync.flush()
    expect(detailsPuts().at(-1)!.body).toEqual({
      details: { notes: 'Changed' },
      rev: 0,
      pin: true,
    })
  })

  it('sends two weeks of one item queued at once, neither replacing the other', async () => {
    seedEarlier()
    const { sync, details } = await start(emptyState())
    api.offline = true
    details.setNotes('exercise', 'sq', WEEK, 'This week')
    await settle()
    details.setNotes('exercise', 'sq', NEXT, 'Next week')
    await settle()
    expect(outbox()).toMatchObject([
      { kind: 'details', item: 'sq', week: WEEK },
      { kind: 'details', item: 'sq', week: NEXT },
    ])
    api.offline = false
    await sync.flush()
    expect(
      detailsPuts()
        .slice(-2)
        .map((c) => c.path),
    ).toEqual([`/details/exercise/sq/${WEEK}`, `/details/exercise/sq/${NEXT}`])
    expect(rowsOn('exercise', 'sq')).toEqual({
      [EARLY]: { doc: { notes: 'Earlier' }, rev: 1 },
      [WEEK]: { doc: { notes: 'This week' }, rev: 1 },
      [NEXT]: { doc: { notes: 'Next week' }, rev: 1 },
    })
    expect(sync.pending).toBe(0)
  })

  it('takes the server’s copy of a week’s details changed elsewhere, and says so', async () => {
    api.accounts.get(USER)!.details.exercise.sq = { [WEEK]: { doc: { notes: 'Theirs' }, rev: 2 } }
    seedEarlier() // an earlier row, so the edit pins nothing
    api.stall('GET', '/state')
    const cache = emptyState()
    cache.sections.exercise.details = {
      sq: { [EARLY]: { notes: 'Earlier' }, [WEEK]: { notes: 'Mine' } },
    }
    cache.sections.exercise.detailRevs = { sq: { [EARLY]: 1, [WEEK]: 1 } }
    const { sync, details } = await start(cache)
    details.setNotes('exercise', 'sq', WEEK, 'Mine, edited')
    await settle()
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('Theirs')
    expect(sync.notice).toBe(DETAILS_CONFLICT_NOTICE)
    expect(cached().sections.exercise.details).toEqual({
      sq: { [EARLY]: { notes: 'Earlier' }, [WEEK]: { notes: 'Theirs' } },
    })
    expect(cached().sections.exercise.detailRevs).toEqual({ sq: { [EARLY]: 1, [WEEK]: 2 } })
    await settle()
    expect(detailsPuts()).toHaveLength(1) // adopting their copy queues nothing
  })

  it('adopts a conflict on one week into that week alone', async () => {
    const rows = {
      [EARLY]: { notes: 'Early' },
      [LAST]: { notes: 'October' },
      [WEEK]: { notes: 'Mine' },
    }
    api.accounts.get(USER)!.details.exercise.sq = {
      [EARLY]: { doc: rows[EARLY], rev: 1 },
      [LAST]: { doc: rows[LAST], rev: 1 },
      [WEEK]: { doc: { notes: 'Theirs' }, rev: 2 },
    }
    api.stall('GET', '/state')
    const cache = emptyState()
    cache.sections.exercise.details = { sq: rows }
    cache.sections.exercise.detailRevs = { sq: { [EARLY]: 1, [LAST]: 1, [WEEK]: 1 } }
    const { sync, details } = await start(cache)
    details.setNotes('exercise', 'sq', LAST, 'October, edited')
    details.setNotes('exercise', 'sq', WEEK, 'Mine, edited')
    await settle()
    expect(sync.notice).toBe(DETAILS_CONFLICT_NOTICE)
    expect(details.notesOf('exercise', 'sq', EARLY)).toBe('Early')
    expect(details.notesOf('exercise', 'sq', LAST)).toBe('October, edited')
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('Theirs')
    expect(rowsOn('exercise', 'sq')![LAST]).toEqual({ doc: { notes: 'October, edited' }, rev: 2 })
    expect(cached().sections.exercise.details).toEqual({
      sq: { ...rows, [LAST]: { notes: 'October, edited' }, [WEEK]: { notes: 'Theirs' } },
    })
    expect(cached().sections.exercise.detailRevs).toEqual({
      sq: { [EARLY]: 1, [LAST]: 2, [WEEK]: 2 },
    })
  })

  it('takes a conflict’s copy that lands after a tab that hasn’t read the tracker wrote the cache', async () => {
    const a = api.accounts.get(USER)!
    const swim = { ...a.trackers[1]!, id: 'xswim', name: 'Swim', position: 3, rev: 1 }
    a.trackers.push(swim)
    a.details.xswim = {
      le: {
        [EARLY]: { doc: { notes: 'Earlier' }, rev: 1 }, // an earlier row, so the edit pins nothing
        [WEEK]: { doc: { notes: 'Theirs' }, rev: 2 },
      },
    }
    api.stall('GET', '/state')
    const cache = emptyState()
    cache.trackers.push(swim)
    cache.sections.xswim = {
      ...emptySection(),
      details: { le: { [EARLY]: { notes: 'Earlier' }, [WEEK]: { notes: 'Mine' } } },
      detailRevs: { le: { [EARLY]: 1, [WEEK]: 1 } },
    }
    const { sync, details } = await start(cache)
    const release = api.hold()
    details.setNotes('xswim', 'le', WEEK, 'Mine, edited')
    await settle()
    // Another tab, which hasn't read the new tracker yet, writes its state while the write is out.
    localStorage.setItem(CACHE_PREFIX + USER, JSON.stringify(emptyState()))
    sync.onStorage(CACHE_PREFIX + USER)
    release()
    await flushPromises()
    expect(details.notesOf('xswim', 'le', WEEK)).toBe('Theirs')
    expect(sync.notice).toBe(DETAILS_CONFLICT_NOTICE)
    expect(sync.pending).toBe(0)
  })

  it('takes a cleared copy from a conflict as a cleared week', async () => {
    api.accounts.get(USER)!.details.exercise.sq = { [WEEK]: { doc: {}, rev: 3 } }
    api.stall('GET', '/state')
    const cache = emptyState()
    cache.sections.exercise.details = {
      sq: { [EARLY]: { notes: 'Earlier' }, [WEEK]: { notes: 'Mine' } },
    }
    cache.sections.exercise.detailRevs = { sq: { [WEEK]: 1 } }
    const { details } = await start(cache)
    details.setField('exercise', 'sq', WEEK, 'works', 'Legs')
    await settle()
    expect(details.get('exercise', 'sq', WEEK)).toEqual({})
    expect(details.rowsOf('exercise', 'sq')).toEqual({ [EARLY]: { notes: 'Earlier' }, [WEEK]: {} })
  })

  it('reads a server copy that is not an object as no details', async () => {
    api.stall('GET', '/state')
    const cache = emptyState()
    cache.sections.exercise.details = {
      sq: { [EARLY]: { notes: 'Earlier' }, [WEEK]: { notes: 'Mine' } },
    }
    cache.sections.exercise.detailRevs = { sq: { [EARLY]: 1, [WEEK]: 1 } }
    const { details } = await start(cache)
    api.failNext('PUT', '/details', 409, { error: 'conflict', details: 'damaged', rev: 2 })
    details.setNotes('exercise', 'sq', WEEK, 'Mine, edited')
    await settle()
    expect(details.get('exercise', 'sq', WEEK)).toEqual({})
    expect(cached().sections.exercise.detailRevs).toEqual({ sq: { [EARLY]: 1, [WEEK]: 2 } })
  })

  it('lets the reply to a details write that lands after sign-out touch nothing', async () => {
    seedEarlier()
    const { sync, details } = await start(emptyState())
    const release = api.hold()
    details.setNotes('exercise', 'sq', WEEK, 'Sent, then signed out')
    await settle()
    sync.stop()
    release()
    await flushPromises()
    expect(sync.status).toBe('idle')
    expect(sync.notice).toBeNull()
    // Still queued for the next sign-in: the reply was ignored, not taken as sent.
    expect(outbox()).toMatchObject([{ kind: 'details', item: 'sq', week: WEEK }])
  })

  it('sends a week again as a create when the server has no row for it', async () => {
    // The server has the item's details on another week only.
    api.accounts.get(USER)!.details.exercise.sq = { [EARLY]: { doc: { notes: 'Early' }, rev: 2 } }
    api.stall('GET', '/state')
    const cache = emptyState()
    cache.sections.exercise.details = {
      sq: { [EARLY]: { notes: 'Early' }, [WEEK]: { notes: 'Mine' } },
    }
    cache.sections.exercise.detailRevs = { sq: { [EARLY]: 2, [WEEK]: 4 } }
    const { sync, details } = await start(cache)
    details.setNotes('exercise', 'sq', WEEK, 'Mine, edited')
    await settle()
    expect(detailsPuts().map((c) => (c.body as { rev: number }).rev)).toEqual([4, 0])
    expect(rowsOn('exercise', 'sq')).toEqual({
      [EARLY]: { doc: { notes: 'Early' }, rev: 2 },
      [WEEK]: { doc: { notes: 'Mine, edited' }, rev: 1 },
    })
    expect(sync.notice).toBeNull()
  })

  it('raises no notice when the server already holds the same details', async () => {
    api.accounts.get(USER)!.details.exercise.sq = { [WEEK]: { doc: { notes: 'Same' }, rev: 5 } }
    seedEarlier() // an earlier row, so the edit pins nothing
    api.stall('GET', '/state')
    const cache = emptyState()
    cache.sections.exercise.details = { sq: { [EARLY]: { notes: 'Earlier' } } }
    cache.sections.exercise.detailRevs = { sq: { [EARLY]: 1 } }
    const { sync, details } = await start(cache)
    details.setNotes('exercise', 'sq', WEEK, 'Same')
    await settle()
    expect(sync.notice).toBeNull()
    expect(cached().sections.exercise.detailRevs).toEqual({ sq: { [EARLY]: 1, [WEEK]: 5 } })
  })

  it('keeps a details write on a 404, as an API without its route answers, and retries', async () => {
    seedEarlier()
    const { sync, details } = await start(emptyState())
    api.failNext('PUT', '/details', 404, { detail: 'Not Found' })
    details.setNotes('exercise', 'sq', WEEK, 'Kept')
    await settle()
    expect(sync.status).toBe('offline')
    expect(sync.notice).toBeNull()
    expect(outbox()).toMatchObject([{ kind: 'details', item: 'sq', week: WEEK }])
    await vi.advanceTimersByTimeAsync(5_000) // the first retry
    await flushPromises()
    expect(rowsOn('exercise', 'sq')![WEEK]!.doc).toEqual({ notes: 'Kept' })
    expect(sync.pending).toBe(0)
  })

  it('still drops a tick write the server answers with a 404', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { sync, trackers } = await start(emptyState())
    api.failNext('PUT', '/ticks', 404, { error: 'not-found' })
    trackers.toggle('exercise', 'sq', 0)
    await settle()
    expect(sync.pending).toBe(0)
    expect(sync.notice).toBe(REFUSED_NOTICE)
  })

  it('drops details the server refuses as too large or over quota, and says so', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { sync, details } = await start(emptyState())
    api.failNext('PUT', '/details', 413, { error: 'too-large' })
    details.setNotes('exercise', 'sq', WEEK, 'Big')
    await settle()
    expect(sync.pending).toBe(0)
    expect(sync.notice).toBe(REFUSED_NOTICE)
    api.failNext('PUT', '/details', 413, { error: 'quota' })
    details.setNotes('exercise', 'sq', WEEK, 'Bigger')
    await settle()
    expect(sync.notice).toBe(QUOTA_NOTICE)
  })

  it('reads a queued details operation back from the outbox, and skips a damaged one', async () => {
    localStorage.setItem(
      OUTBOX_PREFIX + USER,
      JSON.stringify([
        { kind: 'details', section: 'exercise', item: 'sq', week: LAST, id: 'a' },
        {
          kind: 'details',
          section: 'exercise',
          item: 'kh',
          week: LAST,
          pins: [WEEK],
          current: WEEK,
          id: 'p',
        },
        // Pins that aren't a list of Mondays, and a current week that isn't a Monday.
        { kind: 'details', section: 'exercise', item: 'kh', week: WEEK, pins: WEEK, id: 'q' },
        { kind: 'details', section: 'exercise', item: 'kh', week: NEXT, pins: ['x'], id: 'r' },
        {
          kind: 'details',
          section: 'exercise',
          item: 'pu',
          week: WEEK,
          pins: [],
          current: '2026-10-20',
          id: 's',
        },
        { kind: 'details', section: 'nope', item: 'sq', week: WEEK, id: 'b' },
        { kind: 'details', section: 'exercise', item: '', week: WEEK, id: 'c' },
        { kind: 'details', section: 'diet', item: 7, week: WEEK, id: 'd' },
        // A week that isn't a Monday, or none at all, as a -v7 outbox never holds.
        { kind: 'details', section: 'exercise', item: 'pu', week: '2026-10-20', id: 'e' },
        { kind: 'details', section: 'exercise', item: 'pu', week: '2026-02-30', id: 'f' },
        { kind: 'details', section: 'exercise', item: 'pu', id: 'g' },
      ]),
    )
    const cache = emptyState()
    cache.sections.exercise.details = {
      sq: { [LAST]: { notes: 'Queued before the reload' } },
      pu: { [WEEK]: { notes: 'Not sent' } },
      kh: { [LAST]: { notes: 'Pinned' }, [WEEK]: { notes: 'Its pin' }, [NEXT]: {} },
    }
    const { sync } = await start(cache)
    expect(detailsPuts()).toEqual([
      { path: `/details/exercise/sq/${LAST}`, body: { details: expect.anything(), rev: 0 } },
      {
        path: `/details/exercise/kh/${LAST}`,
        body: { details: { notes: 'Pinned' }, rev: 0, pin: true, current: WEEK },
      },
    ])
    expect(rowsOn('exercise', 'sq')![LAST]!.doc).toEqual({ notes: 'Queued before the reload' })
    expect(sync.pending).toBe(0)
  })

  it('sends nothing for a queued week the store holds no row for', async () => {
    localStorage.setItem(
      OUTBOX_PREFIX + USER,
      JSON.stringify([{ kind: 'details', section: 'exercise', item: 'sq', week: LAST, id: 'a' }]),
    )
    const cache = emptyState()
    cache.sections.exercise.details = { sq: { [WEEK]: { notes: 'This week' } } }
    const { sync } = await start(cache)
    expect(detailsPuts()).toEqual([])
    expect(sync.pending).toBe(0)
  })

  it('sends queued details before an import, without waiting for the pause', async () => {
    const { sync, details } = await start(emptyState())
    details.setNotes('exercise', 'sq', WEEK, 'Before the import')
    const outcome = await sync.importFile({
      trackers: [],
      sections: {
        exercise: {
          plans: {},
          log: {},
          details: { pl: { [LAST]: { notes: 'October' }, [WEEK]: { notes: 'From the file' } } },
        },
        cardio: { plans: {}, log: {}, details: {} },
        diet: { plans: {}, log: {}, details: {} },
      },
      settings: null,
    })
    expect(outcome).toEqual({
      ok: true,
      added: { trackers: 0, weeks: 0, ticks: 0, details: 1, settings: false, conversations: 0 },
    })
    const imported = api.calls.find((c) => c.path === '/import')!.body as {
      details: Record<string, unknown>
    }
    // Version 7: the file's rows by week, which the server stores as they come.
    expect(imported).toMatchObject({ version: 7 })
    expect(imported.details.exercise).toEqual({
      pl: { [LAST]: { notes: 'October' }, [WEEK]: { notes: 'From the file' } },
    })
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('Before the import')
    expect(details.notesOf('exercise', 'pl', LAST)).toBe('October')
    expect(details.notesOf('exercise', 'pl', WEEK)).toBe('From the file')
  })

  it('exports every row of each item’s details, cleared ones too, at version 7', async () => {
    const a = api.accounts.get(USER)!
    a.details.exercise.sq = {
      [LAST]: { doc: { notes: 'October' }, rev: 1 },
      [WEEK]: { doc: { notes: 'Now' }, rev: 1 },
    }
    a.details.exercise.pu = { [LAST]: { doc: { notes: 'Carried' }, rev: 1 } }
    a.details.exercise.kh = { [WEEK]: { doc: {}, rev: 2 } }
    const { sync } = await start()
    const file = sync.exportFile(NOW)
    expect(file.version).toBe(7)
    expect(file.details.exercise).toEqual({
      sq: { [LAST]: { notes: 'October' }, [WEEK]: { notes: 'Now' } },
      pu: { [LAST]: { notes: 'Carried' } },
      kh: { [WEEK]: {} },
    })
  })

  it('forgets the details on sign-out with the rest of the user’s data', async () => {
    api.accounts.get(USER)!.details.exercise.sq = { [WEEK]: { doc: { notes: 'Private' }, rev: 1 } }
    const { details, planner } = await start()
    planner.clear()
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('')
  })
})

describe('moving a -v3 cache and outbox', () => {
  const V3_CACHE = OLD_CACHE_PREFIXES.find((p) => p.endsWith('-v3:'))!
  const V3_OUTBOX = OLD_OUTBOX_PREFIXES.find((p) => p.endsWith('-v3:'))!
  const v3 = {
    exercise: {
      plans: {
        '2026-10-12': [
          { ...SQUATS, notes: 'Older note' },
          { id: 'pu', name: 'Push-ups', reps: 10, target: 4, notes: 'Push' },
        ],
        [WEEK]: [
          { ...SQUATS, notes: 'Latest note' },
          { id: 'pu', name: 'Push-ups', reps: 10, target: 4 },
        ],
      },
      log: {},
      revs: { [WEEK]: 1 },
    },
    diet: {
      plans: { [WEEK]: [{ id: 'veg', name: 'Vegetables', target: 7, notes: 'Not juice' }] },
      log: {},
      revs: {},
    },
    settings: null,
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
    setActivePinia(createPinia())
    api = new FakeApi()
    api.addUser(USER)
    api.signedIn = USER
    vi.stubGlobal('fetch', api.fetch)
    lost = vi.fn<() => void>()
  })

  afterEach(() => {
    useSyncStore().stop()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('lifts its plan notes into details, the latest week’s winning, and plans keep none', async () => {
    localStorage.setItem(V3_CACHE + USER, JSON.stringify(v3))
    api.stall('GET', '/state') // show the moved cache, as the browser does before the server answers
    const sync = useSyncStore()
    sync.start(USER, lost)
    const details = useDetailsStore()
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('Latest note')
    expect(details.notesOf('exercise', 'pu', WEEK)).toBe('Push')
    expect(details.notesOf('diet', 'veg', WEEK)).toBe('Not juice')
    expect(cached().sections.exercise.plans[WEEK]).toEqual([
      SQUATS,
      { id: 'pu', name: 'Push-ups', reps: 10, target: 4 },
    ])
    // At the tracker's first week, so every week shows them (D3).
    expect(cached().sections.exercise.details).toEqual({
      sq: { [LAST]: { notes: 'Latest note' } },
      pu: { [LAST]: { notes: 'Push' } },
    })
    expect(details.notesOf('exercise', 'sq', EARLY)).toBe('Latest note')
    expect(localStorage.getItem(V3_CACHE + USER)).toBeNull()
    await flushPromises()
    // Nothing was queued in the -v3 outbox, so nothing of the notes is sent: the server has them.
    expect(detailsPuts()).toEqual([])
  })

  it('sends the lifted notes of a section whose plan writes were still queued', async () => {
    localStorage.setItem(V3_CACHE + USER, JSON.stringify(v3))
    localStorage.setItem(
      V3_OUTBOX + USER,
      JSON.stringify([{ kind: 'plan', section: 'exercise', week: WEEK, id: 'old' }]),
    )
    await start()
    expect(
      detailsPuts()
        .map((c) => c.path)
        .sort(),
    ).toEqual([`/details/exercise/pu/${LAST}`, `/details/exercise/sq/${LAST}`])
    expect(rowsOn('exercise', 'sq')![LAST]!.doc).toEqual({ notes: 'Latest note' })
    expect(localStorage.getItem(V3_OUTBOX + USER)).toBeNull()
  })

  it('lifts nothing for a queued plan write of a section the old cache doesn’t hold', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    localStorage.setItem(V3_CACHE + USER, JSON.stringify(v3))
    localStorage.setItem(
      V3_OUTBOX + USER,
      JSON.stringify([{ kind: 'plan', section: 'xother', week: WEEK, id: 'old' }]),
    )
    await start()
    expect(detailsPuts()).toEqual([])
  })

  /**
   * The server as migration 7 left it: each item's old note, lifted from its plans, at rev 1. The
   * old app's plan for WEEK, at rev 1, still had them. The week migration then put each one at
   * the tracker's first week, WEEK.
   */
  function migrated(notes: Record<string, string>): void {
    const a = api.accounts.get(USER)!
    a.plans.exercise[WEEK] = { items: [SQUATS, { id: 'pu', name: 'Push-ups', reps: 10 }], rev: 1 }
    for (const [id, text] of Object.entries(notes)) {
      a.details.exercise[id] = { [WEEK]: { doc: { notes: text }, rev: 1 } }
    }
  }

  /** A -v3 cache whose WEEK was edited offline under the old app, its plan write still queued. */
  function editedOffline(): void {
    const plans = {
      [WEEK]: [
        { ...SQUATS, notes: 'Edited offline' },
        // Its note was cleared offline: no week of the cache has one.
        { id: 'kh', name: 'Kettlebell halos', reps: 8, target: 3 },
      ],
    }
    localStorage.setItem(
      V3_CACHE + USER,
      JSON.stringify({ ...v3, exercise: { plans, log: {}, revs: { [WEEK]: 1 } } }),
    )
    localStorage.setItem(
      V3_OUTBOX + USER,
      JSON.stringify([{ kind: 'plan', section: 'exercise', week: WEEK, id: 'old' }]),
    )
  }

  it('keeps a note edited offline under the old app over the migrated one, and says nothing', async () => {
    migrated({ sq: 'Old note', kh: 'Cleared offline' })
    editedOffline()
    const { sync, details } = await start()
    expect(rowsOn('exercise', 'sq')).toEqual({
      [WEEK]: { doc: { notes: 'Edited offline' }, rev: 2 },
    })
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('Edited offline')
    expect(sync.notice).toBeNull()
    expect(sync.pending).toBe(0)
  })

  it('sends a note cleared offline under the old app as a cleared document', async () => {
    migrated({ sq: 'Old note', kh: 'Cleared offline' })
    editedOffline()
    const { details } = await start()
    expect(rowsOn('exercise', 'kh')).toEqual({ [WEEK]: { doc: {}, rev: 2 } })
    expect(details.notesOf('exercise', 'kh', WEEK)).toBe('')
    expect(details.rowsOf('exercise', 'kh')).toEqual({ [WEEK]: {} })
  })

  it('keeps the lifted note when it is edited again before it is sent', async () => {
    migrated({ sq: 'Old note' })
    editedOffline()
    api.offline = true
    const { sync, details } = await start()
    details.setNotes('exercise', 'sq', WEEK, 'Edited again')
    await settle()
    // No row is earlier, so the edit pins the week before: its write asks the server to.
    expect(outbox()).toMatchObject([
      { kind: 'plan' },
      { kind: 'details', item: 'kh', week: WEEK, lifted: true },
      { kind: 'details', item: 'sq', week: WEEK, lifted: true, pins: [LAST] },
    ])
    api.offline = false
    await sync.refresh()
    expect(rowsOn('exercise', 'sq')![WEEK]!.doc).toEqual({ notes: 'Edited again' })
    expect(sync.notice).toBeNull()
  })

  it('lifts no write for an id the details path can’t name', async () => {
    const plans = {
      [WEEK]: [
        { id: 'a/b', name: 'Slash', target: 3, notes: 'Kept here only' },
        { id: '.', name: 'Dot', target: 3 },
        { ...SQUATS, notes: 'Sent' },
      ],
    }
    localStorage.setItem(
      V3_CACHE + USER,
      JSON.stringify({ ...v3, exercise: { plans, log: {}, revs: {} } }),
    )
    localStorage.setItem(
      V3_OUTBOX + USER,
      JSON.stringify([
        { kind: 'plan', section: 'exercise', week: WEEK, id: 'old' },
        // A week the cache no longer holds lifts nothing.
        { kind: 'plan', section: 'exercise', week: '2026-10-05', id: 'gone' },
      ]),
    )
    const { sync } = await start()
    expect(detailsPuts().map((c) => c.path)).toEqual([`/details/exercise/sq/${WEEK}`])
    expect(sync.notice).toBeNull()
  })

  it('still takes the server’s copy when a lifted note was changed after the migration', async () => {
    migrated({ sq: 'Old note' })
    api.accounts.get(USER)!.details.exercise.sq = {
      [WEEK]: { doc: { notes: 'Changed since' }, rev: 2 },
    }
    editedOffline()
    const { sync, details } = await start()
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('Changed since')
    expect(sync.notice).toBe(DETAILS_CONFLICT_NOTICE)
  })

  it('sends a lifted note again only once, then takes the server’s copy', async () => {
    migrated({ sq: 'Theirs' })
    editedOffline()
    for (let i = 0; i < 2; i++)
      api.failNext('PUT', '/details/exercise/sq', 409, {
        error: 'conflict',
        rev: 1,
        details: { notes: 'Theirs' },
      })
    const { sync, details } = await start()
    expect(api.paths('PUT /details/exercise/sq')).toHaveLength(2)
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('Theirs')
    expect(sync.notice).toBe(DETAILS_CONFLICT_NOTICE)
  })

  it('takes the server’s rev-1 copy over a write that was not lifted', async () => {
    migrated({ sq: 'Old note' })
    api.stall('GET', '/state')
    const { sync, details } = await start(emptyState())
    details.setNotes('exercise', 'sq', WEEK, 'Mine')
    await settle()
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('Old note')
    expect(sync.notice).toBe(DETAILS_CONFLICT_NOTICE)
  })

  it('ignores a tab still open on the code from before details', async () => {
    api.accounts.get(USER)!.details.exercise.sq = {
      [WEEK]: { doc: { notes: 'Knees out' }, rev: 1 },
    }
    const { sync, details } = await start()
    // That tab knows no details: it writes its plans, notes and all, under the -v3 names.
    localStorage.setItem(V3_CACHE + USER, JSON.stringify(v3))
    sync.onStorage(V3_CACHE + USER)
    localStorage.setItem(V3_OUTBOX + USER, '[]')
    sync.onStorage(V3_OUTBOX + USER)
    await settle()
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('Knees out')
    expect(cached().sections.exercise.details).toEqual({ sq: { [WEEK]: { notes: 'Knees out' } } })
    expect(api.paths('PUT')).toEqual([])
  })
})

describe('moving a -v6 cache and outbox', () => {
  const V6_CACHE = OLD_CACHE_PREFIXES.find((p) => p.endsWith('-v6:'))!
  const V6_OUTBOX = OLD_OUTBOX_PREFIXES.find((p) => p.endsWith('-v6:'))!
  /** A -v6 cache: one document per item, and its revision by item. */
  function v6(plans: object, details: object, detailRevs: object = {}): unknown {
    const state = emptyState() as unknown as { sections: Record<string, unknown> }
    state.sections.exercise = { plans, log: {}, revs: {}, details, detailRevs }
    return state
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
    setActivePinia(createPinia())
    api = new FakeApi()
    api.addUser(USER)
    api.signedIn = USER
    vi.stubGlobal('fetch', api.fetch)
    lost = vi.fn<() => void>()
  })

  afterEach(() => {
    useSyncStore().stop()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('moves a -v6 cache’s notes to its tracker’s first week, so every week shows them', async () => {
    const cache = v6({ [EARLY]: [SQUATS] }, { sq: { notes: 'A' } }, { sq: 3, kh: 1 })
    localStorage.setItem(V6_CACHE + USER, JSON.stringify(cache))
    api.stall('GET', '/state') // show the moved cache, as the browser does before the server answers
    const sync = useSyncStore()
    sync.start(USER, lost)
    const details = useDetailsStore()
    for (const week of ['2026-09-28', EARLY, LAST, WEEK, NEXT, '2027-03-01']) {
      expect(details.notesOf('exercise', 'sq', week)).toBe('A')
    }
    expect(cached().sections.exercise.details).toEqual({ sq: { [EARLY]: { notes: 'A' } } })
    expect(cached().sections.exercise.detailRevs).toEqual({
      sq: { [EARLY]: 3 },
      kh: { [EARLY]: 1 },
    })
    expect(localStorage.getItem(V6_CACHE + USER)).toBeNull()
    await flushPromises()
    expect(detailsPuts()).toEqual([])
  })

  it('puts a -v6 cache’s documents at the current week when its tracker has no plan or mark', async () => {
    localStorage.setItem(V6_CACHE + USER, JSON.stringify(v6({}, { sq: { notes: 'A' } })))
    api.stall('GET', '/state')
    useSyncStore().start(USER, lost)
    expect(cached().sections.exercise.details).toEqual({ sq: { [WEEK]: { notes: 'A' } } })
    expect(useDetailsStore().notesOf('exercise', 'sq', LAST)).toBe('A')
  })

  it('keeps a -v7 cache over a -v6 one', async () => {
    const mine = emptyState()
    mine.sections.exercise.details = { sq: { [WEEK]: { notes: 'Newer' } } }
    localStorage.setItem(CACHE_PREFIX + USER, JSON.stringify(mine))
    localStorage.setItem(V6_CACHE + USER, JSON.stringify(v6({}, { sq: { notes: 'Older' } })))
    api.stall('GET', '/state')
    useSyncStore().start(USER, lost)
    expect(useDetailsStore().notesOf('exercise', 'sq', WEEK)).toBe('Newer')
    expect(localStorage.getItem(V6_CACHE + USER)).toBeNull()
  })

  it('moves a queued -v6 details write to the current week, and sends it there', async () => {
    // The server as the week migration left it: the old note at the tracker's first week.
    const a = api.accounts.get(USER)!
    a.plans.exercise[EARLY] = { items: [SQUATS], rev: 1 }
    a.details.exercise.sq = { [EARLY]: { doc: { notes: 'Old' }, rev: 1 } }
    const cache = v6({ [EARLY]: [SQUATS] }, { sq: { notes: 'Edited offline' } }, { sq: 1 })
    localStorage.setItem(V6_CACHE + USER, JSON.stringify(cache))
    localStorage.setItem(
      V6_OUTBOX + USER,
      JSON.stringify([{ kind: 'details', section: 'exercise', item: 'sq', id: 'old' }]),
    )
    const { sync, details } = await start()
    expect(localStorage.getItem(V6_OUTBOX + USER)).toBeNull()
    expect(detailsPuts()).toEqual([
      {
        path: `/details/exercise/sq/${WEEK}`,
        body: { details: { notes: 'Edited offline' }, rev: 0 },
      },
    ])
    expect(rowsOn('exercise', 'sq')).toEqual({
      [EARLY]: { doc: { notes: 'Old' }, rev: 1 },
      [WEEK]: { doc: { notes: 'Edited offline' }, rev: 1 },
    })
    expect(sync.pending).toBe(0)
    expect(sync.notice).toBeNull()
    expect(details.notesOf('exercise', 'sq', WEEK)).toBe('Edited offline')
    expect(details.notesOf('exercise', 'sq', LAST)).toBe('Old')
  })

  it('moves a lifted -v6 details write to its tracker’s first week, replacing the old note', async () => {
    const a = api.accounts.get(USER)!
    a.plans.exercise[EARLY] = { items: [SQUATS], rev: 1 }
    a.details.exercise.sq = { [EARLY]: { doc: { notes: 'Old' }, rev: 1 } }
    const cache = v6({ [EARLY]: [SQUATS] }, { sq: { notes: 'Lifted' } })
    localStorage.setItem(V6_CACHE + USER, JSON.stringify(cache))
    localStorage.setItem(
      V6_OUTBOX + USER,
      JSON.stringify([{ kind: 'details', section: 'exercise', item: 'sq', lifted: true, id: 'o' }]),
    )
    const { sync } = await start()
    expect(rowsOn('exercise', 'sq')).toEqual({ [EARLY]: { doc: { notes: 'Lifted' }, rev: 2 } })
    expect(sync.notice).toBeNull()
  })
})

describe('details in diff and normaliseState', () => {
  const empty = () => ({ plans: {}, log: {}, details: {} })
  const tracker = (id: string, kind: 'strength' | 'cardio' | 'food', position: number) => ({
    id,
    name: id,
    kind,
    position,
    dailyTarget: null,
    startWeek: null,
    endWeek: null,
  })
  const trackers = {
    exercise: tracker('exercise', 'strength', 0),
    cardio: tracker('cardio', 'cardio', 1),
    diet: tracker('diet', 'food', 2),
  }
  const snapshot = (exercise = empty(), diet = empty(), cardio = empty()) => ({
    trackers,
    sections: { exercise, cardio, diet },
    settings: { accent: '#30d158', goals: '', limits: '' },
  })

  it('finds each week of an item whose details changed, were added, or were cleared', () => {
    const base = snapshot({
      ...empty(),
      details: {
        sq: { [WEEK]: { notes: 'A' } },
        pu: { [WEEK]: { notes: 'B' } },
        be: { [LAST]: { notes: 'Gone here' } },
      },
    })
    const local = snapshot(
      {
        ...empty(),
        details: {
          // A pin on the week before is a row of its own, so a write of its own.
          sq: { [LAST]: { notes: 'A' }, [WEEK]: { notes: 'A' } },
          pu: { [WEEK]: {} },
          kh: { [NEXT]: { notes: 'C' } },
        },
      },
      { ...empty(), details: { veg: { [WEEK]: { fields: { serving: '80 g' } } } } },
      { ...empty(), details: { ru: { [WEEK]: { fields: { route: 'The park' } } } } },
    )
    // A row gone from the stores sends nothing: no route removes one.
    expect(diff(base, local)).toEqual([
      { kind: 'details', section: 'exercise', item: 'sq', week: LAST },
      { kind: 'details', section: 'exercise', item: 'pu', week: WEEK },
      { kind: 'details', section: 'exercise', item: 'kh', week: NEXT },
      { kind: 'details', section: 'cardio', item: 'ru', week: WEEK },
      { kind: 'details', section: 'diet', item: 'veg', week: WEEK },
    ])
  })

  it('validates details by week like stored data, keeping a cleared week', () => {
    const exercise = {
      plans: { [WEEK]: [{ ...SQUATS, notes: 'In the plan' }] },
      log: {},
      details: {
        pu: {
          [WEEK]: { notes: '  Trimmed  ', other: 'dropped' },
          '2026-10-20': { notes: 'Not a Monday' },
          '2026-02-30': { notes: 'No such day' },
          later: { notes: 'Not a week' },
          [LAST]: 'x',
        },
        kh: { [WEEK]: {} },
        bad: 'x',
        none: {},
        // A -v6 document, which a -v7 cache never holds: none of its keys is a week.
        flat: { notes: 'One copy' },
      },
      revs: {},
      detailRevs: {
        pu: { [WEEK]: 2, '2026-10-20': 3, [LAST]: 0 },
        kh: { [WEEK]: 3 },
        bad: 'x',
        flat: 2,
      },
    }
    const raw = {
      trackers: [
        { ...trackers.exercise, name: 'Strength', rev: 1 },
        { ...trackers.diet, name: 'Food', rev: 1 },
      ],
      sections: { exercise, diet: { plans: {}, log: {} } },
    }
    const state = normaliseState(raw)!
    expect(state.sections.exercise!.plans[WEEK]).toEqual([SQUATS])
    expect(state.sections.exercise!.details).toEqual({
      pu: { [WEEK]: { notes: 'Trimmed' } },
      kh: { [WEEK]: {} },
    })
    expect(state.sections.exercise!.detailRevs).toEqual({ pu: { [WEEK]: 2 }, kh: { [WEEK]: 3 } })
    expect(state.sections.diet!.details).toEqual({})
    expect(state.sections.diet!.detailRevs).toEqual({})
  })

  it('lifts plan notes only from a cache from before details, at the tracker’s first week', () => {
    const old = {
      exercise: {
        plans: { [WEEK]: [{ ...SQUATS, notes: 'In the plan' }] },
        log: {},
        details: { pu: { notes: '  Trimmed  ' }, kh: {} },
        detailRevs: { pu: 2 },
      },
      diet: { plans: {}, log: {} },
    }
    expect(legacyState(old, NEXT, true)!.sections.exercise!.details).toEqual({
      sq: { [WEEK]: { notes: 'In the plan' } },
    })
    expect(legacyState(old, NEXT)!.sections.exercise).toMatchObject({
      details: { pu: { [WEEK]: { notes: 'Trimmed' } } },
      detailRevs: { pu: { [WEEK]: 2 } },
    })
  })
})

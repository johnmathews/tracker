import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { DATA_KEY, DIET_KEY, LEGACY_DATA_KEY, MARKS, type Exercise } from '@/lib/storage'
import { EXERCISE_CYCLE, EXERCISE_KIND_CYCLE } from '@/lib/tracker'
import { firstTrackers, type TrackerInfo } from '@/lib/trackers'

// Friday 23 Oct 2026: the week is Mon 19 – Sun 25 and today is index 4.
const NOW = new Date(2026, 9, 23, 18, 0)
const WEEK = '2026-10-19'
const CYCLING = { id: 'cy', name: 'Cycling', duration: 1800, target: 2 }
const RUNNING = { id: 'ru', name: 'Running', distance: 5, target: 3 }
const EX = 'exercise'

function stored(key: string): unknown {
  const raw = localStorage.getItem(key)
  return raw === null ? null : JSON.parse(raw)
}

/** The trackers store with the account's first three trackers, each empty. */
function store() {
  const t = useTrackersStore()
  t.adopt(firstTrackers(null), {})
  return t
}

/** The visible week's items of a tracker, as plain data. */
function items(id: string): Exercise[] {
  return useTrackersStore().itemsOf(id) as Exercise[]
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the trackers (K123)', () => {
  const swim: TrackerInfo = {
    id: 'xswim',
    name: 'Swimming',
    kind: 'cardio',
    position: 1,
    dailyTarget: null,
    startWeek: '2026-10-12',
    endWeek: '2026-10-26',
  }

  it('starts with none, and holds the account’s in the week’s order', () => {
    const t = useTrackersStore()
    expect(t.list).toEqual([])
    expect(t.shown).toEqual([])
    t.adopt([...firstTrackers(null), swim], {})
    expect(t.ordered.map((x) => x.id)).toEqual(['exercise', 'cardio', 'xswim', 'diet'])
    expect(t.has('xswim')).toBe(true)
    expect(t.has('nope')).toBe(false)
    expect(t.get('diet')!.name).toBe('Food')
  })

  it('shows a tracker from its start week, up to but not in its end week (spec §2)', () => {
    const t = useTrackersStore()
    const planner = usePlannerStore()
    t.adopt([...firstTrackers(null), swim], {})
    expect(t.shown.map((x) => x.id)).toEqual(['exercise', 'cardio', 'xswim', 'diet'])
    planner.prevWeek()
    expect(t.shown.map((x) => x.id)).toContain('xswim')
    planner.prevWeek()
    expect(t.shown.map((x) => x.id)).not.toContain('xswim')
    planner.thisWeek()
    planner.nextWeek()
    expect(t.shown.map((x) => x.id)).toEqual(['exercise', 'cardio', 'diet'])
  })

  it('shows a tracker in a rolling window when any of the window’s weeks shows it (K243)', () => {
    const t = useTrackersStore()
    const planner = usePlannerStore()
    t.adopt([...firstTrackers(null), swim], {})
    planner.setWeekView('last7')
    // Saturday 24 to Friday 30 October: the swim's last week, then the week it ended.
    planner.nextWeek()
    expect(t.shown.map((x) => x.id)).toContain('xswim')
    // 31 October to 6 November: neither week shows it.
    planner.nextWeek()
    expect(t.shown.map((x) => x.id)).not.toContain('xswim')
    // 10 to 16 October: the week before it started, then its first.
    planner.thisWeek()
    planner.prevWeek()
    expect(t.shown.map((x) => x.id)).toContain('xswim')
    planner.prevWeek()
    expect(t.shown.map((x) => x.id)).not.toContain('xswim')
  })

  it('leaves a removed tracker out while today is on show, whichever view it is (K510)', () => {
    const t = useTrackersStore()
    const planner = usePlannerStore()
    const ids = () => t.shown.map((x) => x.id)
    t.adopt([...firstTrackers(null), { ...swim, endWeek: WEEK }], {})
    expect(ids()).not.toContain('xswim')
    // The windows that end today hold days of last week too.
    planner.setWeekView('last7')
    expect(planner.weeks).toContain('2026-10-12')
    expect(ids()).not.toContain('xswim')
    planner.setWeekView('last14')
    expect(ids()).not.toContain('xswim')
    // Back a window, today is off it, and the weeks it had show it.
    planner.prevWeek()
    expect(ids()).toContain('xswim')
  })

  it('leaves a removed tracker off a phone’s strip but in the weeks it had (K510)', () => {
    const t = useTrackersStore()
    const planner = usePlannerStore()
    const ids = () => t.shown.map((x) => x.id)
    const later = { ...swim, id: 'xnew', startWeek: WEEK, endWeek: null }
    t.adopt([...firstTrackers(null), { ...swim, endWeek: WEEK }, later], {})
    planner.stripScreen = true
    // The strip holds four weeks, and shows this one.
    expect(planner.weeks).toContain('2026-10-12')
    expect(ids()).toEqual(['exercise', 'cardio', 'xnew', 'diet'])
    // Last week on show: it is back, and the tracker made since stays put under the finger.
    planner.setStripRest('2026-10-18')
    expect(ids()).toEqual(['exercise', 'cardio', 'xnew', 'xswim', 'diet'])
    // The week before it began.
    planner.setStripRest('2026-10-11')
    expect(ids()).toEqual(['exercise', 'cardio', 'xnew', 'diet'])
    planner.setStripRest(null)
    expect(ids()).not.toContain('xswim')
  })

  it('takes a tracker off a phone at once when it is removed (K510)', () => {
    const t = store()
    usePlannerStore().stripScreen = true
    t.toggle('cardio', 'x', 0)
    t.endTracker('cardio')
    expect(t.shown.map((x) => x.id)).toEqual(['exercise', 'diet'])
    expect(t.markOf('cardio', 'x', 0)).toBe('great')
  })

  it('knows each tracker’s kind and its registry entry', () => {
    const t = useTrackersStore()
    t.adopt([...firstTrackers(null), swim], {})
    expect(t.kindOf('xswim')).toBe('cardio')
    expect(t.typeOf('diet').id).toBe('food')
    // One of the first three reads as its kind before the trackers load.
    t.clear()
    expect(t.kindOf('diet')).toBe('food')
    expect(t.kindOf('cardio')).toBe('cardio')
    expect(t.kindOf('nope')).toBe('strength')
  })

  it('creates a tracker last, empty, starting in the week on screen (K124)', () => {
    const t = store()
    usePlannerStore().nextWeek()
    const id = t.createTracker({ name: '  Upper body ', kind: 'strength' })!
    expect(id).toMatch(/^x/)
    expect(t.get(id)).toEqual({
      id,
      name: 'Upper body',
      kind: 'strength',
      position: 3,
      dailyTarget: 3,
      startWeek: '2026-10-26',
      endWeek: null,
    })
    // A new tracker starts empty: no default items (spec §4).
    expect(t.itemsOf(id)).toEqual([])
    expect(t.plansOf(id)).toEqual({})
    const food = t.createTracker({ name: 'Snacks', kind: 'food' })!
    expect(t.get(food)).toMatchObject({ position: 4, dailyTarget: 2 })
    const ride = t.createTracker({ name: 'Rides', kind: 'cardio' })!
    expect(t.get(ride)!.dailyTarget).toBeNull()
    expect(t.shown.map((x) => x.id)).toEqual(['exercise', 'cardio', 'diet', id, food, ride])
    usePlannerStore().prevWeek()
    expect(t.shown.map((x) => x.id)).toEqual(['exercise', 'cardio', 'diet'])
  })

  it('refuses a blank name, cuts a long one, and stops at 100 trackers', () => {
    const t = store()
    expect(t.createTracker({ name: ' \n ', kind: 'food' })).toBeNull()
    const id = t.createTracker({ name: 'N'.repeat(70), kind: 'food' })!
    expect(t.get(id)!.name).toHaveLength(60)
    for (let i = t.list.length; i < 100; i++) t.createTracker({ name: `T${i}`, kind: 'food' })
    expect(t.list).toHaveLength(100)
    expect(t.createTracker({ name: 'One more', kind: 'food' })).toBeNull()
  })

  it('renames a tracker, refusing a blank name or one it doesn’t have', () => {
    const t = store()
    expect(t.renameTracker(EX, '  Lifting ')).toBe(true)
    expect(t.get(EX)!.name).toBe('Lifting')
    expect(t.renameTracker(EX, '   ')).toBe(false)
    expect(t.renameTracker('nope', 'X')).toBe(false)
    expect(t.get(EX)!.name).toBe('Lifting')
  })

  it('gives a tracker a colour and takes it away, a programme’s too (K434)', () => {
    const t = store()
    t.setProgrammes([EX])
    expect(t.setColour(EX, 'violet')).toBe(true)
    expect(t.get(EX)!.colour).toBe('violet')
    expect(t.setColour(EX, 'violet')).toBe(false)
    // A new order keeps it.
    t.arrangeTrackers(['cardio', EX, 'diet'])
    expect(t.get(EX)!.colour).toBe('violet')
    expect(t.setColour(EX, null)).toBe(true)
    expect(t.get(EX)).not.toHaveProperty('colour')
    expect(t.setColour(EX, null)).toBe(false)
    expect(t.setColour('nope', 'blue')).toBe(false)
  })

  it('ends a tracker from the week on screen, keeping an earlier end (K122)', () => {
    const t = store()
    const planner = usePlannerStore()
    planner.nextWeek()
    expect(t.endTracker('cardio')).toBe(true)
    expect(t.get('cardio')!.endWeek).toBe('2026-10-26')
    expect(t.shown.map((x) => x.id)).toEqual(['exercise', 'diet'])
    planner.thisWeek()
    expect(t.shown.map((x) => x.id)).toEqual(['exercise', 'cardio', 'diet'])
    planner.prevWeek()
    t.endTracker('cardio')
    expect(t.get('cardio')!.endWeek).toBe('2026-10-12')
    planner.nextWeek()
    planner.nextWeek()
    planner.nextWeek()
    t.endTracker('cardio')
    expect(t.get('cardio')!.endWeek).toBe('2026-10-12')
    expect(t.endTracker('nope')).toBe(false)
  })

  it('keeps a tracker’s plans and marks when it ends: earlier weeks still show them', () => {
    const t = store()
    t.toggle(EX, 'pu', 0)
    usePlannerStore().nextWeek()
    t.endTracker(EX)
    expect(t.shown.map((x) => x.id)).not.toContain(EX)
    usePlannerStore().prevWeek()
    expect(t.shown.map((x) => x.id)).toContain(EX)
    expect(t.markOf(EX, 'pu', 0)).toBe('great')
  })

  it('sets a daily target within 1–8, and none for cardio (K30, K57, K90)', () => {
    const t = store()
    expect(t.dailyTarget(EX)).toBe(3)
    expect(t.dailyTarget('diet')).toBe(2)
    expect(t.dailyTarget('cardio')).toBeNull()
    expect(t.setDailyTarget(EX, 12)).toBe(true)
    expect(t.dailyTarget(EX)).toBe(8)
    expect(t.changeDailyTarget(EX, -10)).toBe(true)
    expect(t.dailyTarget(EX)).toBe(1)
    expect(t.changeDailyTarget('diet', 1)).toBe(true)
    expect(t.dailyTarget('diet')).toBe(3)
    expect(t.setDailyTarget('cardio', 2)).toBe(false)
    expect(t.changeDailyTarget('cardio', 1)).toBe(false)
    expect(t.setDailyTarget('nope', 2)).toBe(false)
    expect(t.dailyTarget('cardio')).toBeNull()
  })

  it('reads a daily target as its kind’s default until the trackers load', () => {
    const t = useTrackersStore()
    expect([t.dailyTarget('exercise'), t.dailyTarget('cardio'), t.dailyTarget('diet')]).toEqual([
      3,
      null,
      2,
    ])
    expect(t.changeDailyTarget('exercise', 1)).toBe(false)
  })

  it('adopts the trackers and their data wholesale, one tracker or one week, and clears', () => {
    const t = useTrackersStore()
    const plan = [{ id: 'a', name: 'A', reps: 5, target: 2 }]
    t.adopt(firstTrackers({ dailyPick: 5, foodPick: 4 }), {
      exercise: {
        plans: { [WEEK]: plan },
        log: { [WEEK]: { a: ['great', null, null, null, null, null, null] } },
      },
    })
    expect(t.itemsOf(EX)).toEqual(plan)
    expect(t.grandTotal(EX)).toBe(1)
    expect([t.dailyTarget(EX), t.dailyTarget('diet')]).toEqual([5, 4])
    t.adoptWeek(EX, WEEK, [])
    expect(t.itemsOf(EX)).toEqual([])
    t.adoptWeek('xnew', WEEK, plan)
    expect(t.plansOf('xnew')).toEqual({ [WEEK]: plan })
    t.adoptTracker({ ...t.get('diet')!, name: 'Meals' })
    expect(t.get('diet')!.name).toBe('Meals')
    const swim: TrackerInfo = { ...firstTrackers(null)[1]!, id: 'xswim', position: 3 }
    t.adoptTracker(swim)
    expect(t.list.map((x) => x.id)).toEqual(['exercise', 'cardio', 'diet', 'xswim'])
    t.clear()
    expect(t.list).toEqual([])
    expect(t.itemsOf(EX)).toHaveLength(5)
    expect(t.logOf(EX)).toEqual({})
  })
})

describe('the exercise tracker', () => {
  it('starts with the five default exercises', () => {
    expect(items(EX).map((e) => e.name)).toEqual([
      'Push-ups',
      'Pull-ups',
      'Squats',
      'Back extensions',
      'Kettlebell halos',
    ])
  })

  it('never reads or writes the keys from before accounts', async () => {
    const legacy = JSON.stringify({ exercises: [{ id: 'a', name: 'A', reps: 1, target: 2 }] })
    const v2 = JSON.stringify({ plans: { [WEEK]: [] }, log: {} })
    localStorage.setItem(LEGACY_DATA_KEY, legacy)
    localStorage.setItem(DATA_KEY, v2)
    setActivePinia(createPinia())
    const t = store()
    expect(t.itemsOf(EX)).toHaveLength(5)
    t.toggle(EX, 'pu', 0)
    t.addItem(EX, { name: 'Lunges', reps: 12, perSide: true })
    await nextTick()
    expect(localStorage.getItem(LEGACY_DATA_KEY)).toBe(legacy)
    expect(localStorage.getItem(DATA_KEY)).toBe(v2)
  })

  it('steps a cell through every kind in each squiggle, each counting, then back to empty', () => {
    const t = store()
    for (const mark of MARKS.filter((m) => !m.endsWith('-solid'))) {
      t.toggle(EX, 'pu', 0)
      expect(t.markOf(EX, 'pu', 0)).toBe(mark)
      expect(t.isDone(EX, 'pu', 0)).toBe(true)
      expect(t.totalFor(EX, 'pu')).toBe(1)
    }
    t.toggle(EX, 'pu', 0)
    expect(t.markOf(EX, 'pu', 0)).toBeNull()
    expect(t.isDone(EX, 'pu', 0)).toBe(false)
    expect(t.logOf(EX)[WEEK]!.pu).toEqual([null, null, null, null, null, null, null])
  })

  it('steps a cell through the solid fill’s three kinds once in Filled in (K141)', () => {
    const t = store()
    usePlannerStore().markSet = 'filled'
    for (const mark of ['great-solid', 'partial-solid', 'missed-solid', null]) {
      t.toggle(EX, 'pu', 0)
      expect(t.markOf(EX, 'pu', 0)).toBe(mark)
    }
  })

  it('steps a cell through the three kinds once in a tick or face set (K21)', () => {
    const t = store()
    usePlannerStore().markSet = 'faces'
    for (const mark of ['great', 'partial', 'missed', null]) {
      t.toggle(EX, 'pu', 0)
      expect(t.markOf(EX, 'pu', 0)).toBe(mark)
    }
  })

  it('counts picks per day and the grand total, ignoring removed exercises', () => {
    const t = store()
    t.toggle(EX, 'pu', 2)
    t.toggle(EX, 'sq', 2)
    t.toggle(EX, 'kh', 2)
    t.toggle(EX, 'kh', 3)
    expect(t.dayCounts(EX)).toEqual([0, 0, 3, 1, 0, 0, 0])
    expect(t.grandTotal(EX)).toBe(4)
    t.removeItem(EX, 'pu')
    expect(t.dayCounts(EX)[2]).toBe(2)
    expect(t.grandTotal(EX)).toBe(3)
    expect(t.logOf(EX)[WEEK]?.pu?.[2]).toBe('great')
  })

  it('keeps each week separate when navigating', () => {
    const t = store()
    const planner = usePlannerStore()
    t.toggle(EX, 'pu', 0)
    planner.prevWeek()
    expect(t.isDone(EX, 'pu', 0)).toBe(false)
    planner.thisWeek()
    expect(t.isDone(EX, 'pu', 0)).toBe(true)
  })

  it('clamps the goal to 0–7', () => {
    const t = store()
    for (let i = 0; i < 10; i++) t.changeTarget(EX, 'pu', 1)
    expect(items(EX)[0]!.target).toBe(7)
    for (let i = 0; i < 10; i++) t.changeTarget(EX, 'pu', -1)
    expect(items(EX)[0]!.target).toBe(0)
    t.changeTarget(EX, 'missing', 1)
  })

  it('keeps a duration over reps, and takes a goal from the form', () => {
    const t = store()
    t.addItem(EX, { name: 'Wall sit', reps: 12, duration: 60.7, perSide: false, target: 5 })
    const added = items(EX)[0]!
    expect(added).toMatchObject({ name: 'Wall sit', reps: 0, duration: 60, target: 5 })
    expect(t.updateItem(EX, added.id, { name: 'Wall sit', reps: 12, perSide: false })).toBe(true)
    expect(items(EX)[0]).toMatchObject({ reps: 12, target: 5 })
    expect(items(EX)[0]).not.toHaveProperty('duration')
  })

  it('adds an exercise with goal 3 and ignores an empty name', () => {
    const t = store()
    expect(t.addItem(EX, { name: '   ', reps: 5, perSide: false })).toBeNull()
    expect(items(EX)).toHaveLength(5)
    const id = t.addItem(EX, { name: '  Lunges ', reps: 12, perSide: true })
    // The new item goes to the top of the list (K275).
    expect(items(EX)[0]!.id).toBe(id)
    expect(items(EX)[0]).toEqual({ id, name: 'Lunges', reps: 12, perSide: true, target: 3 })
    expect(t.plansOf(EX)[WEEK]).toHaveLength(6)
  })

  it('puts a new item at the top of the week’s list (K275)', () => {
    const t = store()
    const before = items(EX).map((e) => e.id)
    const first = t.addItem(EX, { name: 'First', reps: 5, perSide: false })!
    const second = t.addItem(EX, { name: 'Second', reps: 5, perSide: false })!
    expect(items(EX).map((e) => e.id)).toEqual([second, first, ...before])
  })

  it('stores non-positive or non-numeric reps as 0, and no reps as 0', () => {
    const t = store()
    t.addItem(EX, { name: 'A', reps: Number.NaN, perSide: false })
    t.addItem(EX, { name: 'B', reps: -3, perSide: false })
    t.addItem(EX, { name: 'C' })
    expect(
      items(EX)
        .slice(0, 3)
        .map((e) => [e.reps, e.perSide]),
    ).toEqual([
      [0, false],
      [0, false],
      [0, false],
    ])
  })

  it('stores sets as a whole number capped at 20, and drops 0', () => {
    const t = store()
    t.addItem(EX, { name: 'A', sets: 3.7, reps: 10, perSide: false })
    t.addItem(EX, { name: 'B', sets: 99, reps: 10, perSide: false })
    t.addItem(EX, { name: 'C', sets: 0, reps: 10, perSide: false })
    const [c, b, a] = items(EX).slice(0, 3)
    expect([a!.sets, b!.sets]).toEqual([3, 20])
    expect(c).not.toHaveProperty('sets')
  })

  it('replaces the fields but keeps the id, goal and history', () => {
    const t = store()
    t.toggle(EX, 'sq', 0)
    t.changeTarget(EX, 'sq', 1)
    const input = { name: ' Goblet squats ', reps: 12, perSide: false, weight: 12 }
    expect(t.updateItem(EX, 'sq', input)).toBe(true)
    expect(items(EX).find((e) => e.id === 'sq')).toEqual({
      id: 'sq',
      name: 'Goblet squats',
      reps: 12,
      perSide: false,
      weight: 12,
      target: 5,
    })
    expect(t.totalFor(EX, 'sq')).toBe(1)
  })

  it('drops the weight when cleared and rejects bad input', () => {
    const t = store()
    t.updateItem(EX, 'sq', { name: 'Squats', reps: 15, perSide: false, weight: 12 })
    t.updateItem(EX, 'sq', { name: 'Squats', reps: 15, perSide: false })
    expect(items(EX).find((e) => e.id === 'sq')).not.toHaveProperty('weight')
    expect(t.updateItem(EX, 'sq', { name: '  ', reps: 1, perSide: false })).toBe(false)
    expect(t.updateItem(EX, 'nope', { name: 'X', reps: 1, perSide: false })).toBe(false)
    expect(items(EX).find((e) => e.id === 'sq')!.name).toBe('Squats')
  })

  it('keeps no note in the week: an item’s notes are its details, for every week (D3)', () => {
    const t = store()
    const input = { name: 'Squats', reps: 15, perSide: false, notes: 'Knees out' }
    t.updateItem(EX, 'sq', input as never)
    expect(items(EX).find((e) => e.id === 'sq')).not.toHaveProperty('notes')
    t.addItem(EX, { ...input, name: 'Swings' } as never)
    expect(items(EX)[0]).not.toHaveProperty('notes')
  })

  it('stores a weight given when adding', () => {
    const t = store()
    t.addItem(EX, { name: 'Swings', reps: 20, perSide: false, weight: 16 })
    expect(items(EX)[0]).toMatchObject({ name: 'Swings', reps: 20, weight: 16, target: 3 })
    t.addItem(EX, { name: 'Plank', reps: 0, perSide: false, weight: -4 })
    expect(items(EX)[0]).not.toHaveProperty('weight')
  })
})

describe('weekly plans', () => {
  const names = () => items(EX).map((e) => e.name)

  it('shows the defaults until something changes, then plans only the changed week', () => {
    const t = store()
    expect(names()).toHaveLength(5)
    expect(t.plansOf(EX)).toEqual({})
    t.changeTarget(EX, 'pu', 1)
    expect(Object.keys(t.plansOf(EX))).toEqual([WEEK])
  })

  it('carries the latest earlier plan forward to unplanned weeks', () => {
    const t = store()
    t.addItem(EX, { name: 'Swings', reps: 20, perSide: false, weight: 16 })
    usePlannerStore().nextWeek()
    usePlannerStore().nextWeek()
    expect(names()).toContain('Swings')
    expect(t.plansOf(EX)).not.toHaveProperty('2026-11-02')
  })

  it('lets an unplanned week follow later edits until it is changed itself', () => {
    const t = store()
    const p = usePlannerStore()
    t.changeTarget(EX, 'pu', 1)
    p.nextWeek()
    p.prevWeek()
    t.updateItem(EX, 'sq', { name: 'Squats', reps: 15, perSide: false, weight: 12 })
    p.nextWeek()
    expect(items(EX).find((e) => e.id === 'sq')!.weight).toBe(12)
    // A tick gives the week its own plan, so edits to the earlier week no longer reach it.
    t.toggle(EX, 'sq', 0)
    expect(t.plansOf(EX)).toHaveProperty('2026-10-26')
    p.prevWeek()
    t.updateItem(EX, 'sq', { name: 'Squats', reps: 15, perSide: false, weight: 16 })
    p.nextWeek()
    expect(items(EX).find((e) => e.id === 'sq')!.weight).toBe(12)
  })

  it('edits, adds and removes in the visible week only', () => {
    const t = store()
    const p = usePlannerStore()
    t.changeTarget(EX, 'pu', 1)
    p.nextWeek()
    t.removeItem(EX, 'pu')
    t.addItem(EX, { name: 'Swings', reps: 20, perSide: false })
    t.changeTarget(EX, 'sq', -1)
    expect(names()).not.toContain('Push-ups')
    p.prevWeek()
    expect(names()).toContain('Push-ups')
    expect(names()).not.toContain('Swings')
    expect(items(EX).find((e) => e.id === 'sq')!.target).toBe(4)
  })

  it('removes an item from this week on: later weeks follow, earlier ones keep it (K127)', () => {
    const t = store()
    const p = usePlannerStore()
    // Last week has a plan of its own, so it isn't this week's carried back.
    p.prevWeek()
    t.changeTarget(EX, 'sq', 1)
    p.nextWeek()
    t.removeItem(EX, 'pu')
    expect(names()).not.toContain('Push-ups')
    p.nextWeek()
    p.nextWeek()
    expect(names()).not.toContain('Push-ups')
    p.prevWeek()
    p.prevWeek()
    p.prevWeek()
    expect(names()).toContain('Push-ups')
  })

  it('keeps each tracker’s plans apart, a new one’s too', () => {
    const t = store()
    const id = t.createTracker({ name: 'Upper body', kind: 'strength' })!
    const added = t.addItem(id, { name: 'Dips', sets: 3, reps: 8, perSide: false })!
    expect(t.itemsOf(id)).toEqual([
      { id: added, name: 'Dips', sets: 3, reps: 8, perSide: false, target: 3 },
    ])
    // Dips have three sets, so the press counts the first (K198).
    t.toggle(id, added, 1)
    expect(t.markOf(id, added, 1)).toBe('partial-solid')
    expect(t.countOf(id, added, 1)).toBe(1)
    expect(t.markOf(EX, added, 1)).toBeNull()
    expect(items(EX)).toHaveLength(5)
    usePlannerStore().nextWeek()
    expect(t.itemsOf(id).map((it) => it.name)).toEqual(['Dips'])
  })
})

describe('a change counted from a day (mid-week changes, D5)', () => {
  const pu = (day: number) =>
    useTrackersStore()
      .dayItemsOf(EX, day)
      .find((it) => it.id === 'pu')!
  const reps = () => [0, 1, 2, 3, 4, 5, 6].map((d) => (pu(d) as Exercise).reps)

  it('counts Push-ups 12 → 15 from Wednesday: Monday and Tuesday 12, Wednesday to Sunday 15', () => {
    const t = store()
    expect(t.updateItem(EX, 'pu', { name: 'Push-ups', sets: 3, reps: 12, perSide: false }, 0)).toBe(
      true,
    )
    expect(t.updateItem(EX, 'pu', { name: 'Push-ups', sets: 4, reps: 15, perSide: false }, 2)).toBe(
      true,
    )
    expect(reps()).toEqual([12, 12, 15, 15, 15, 15, 15])
    // The week's items are Sunday's; the earlier days hold only what differs.
    expect(items(EX).find((it) => it.id === 'pu')).toMatchObject({ sets: 4, reps: 15 })
    expect(t.daysOf(EX)).toEqual({
      '0': { pu: { sets: 3, reps: 12 } },
      '1': { pu: { sets: 3, reps: 12 } },
    })
    expect(t.planDaysOf(EX)).toEqual({ [WEEK]: t.daysOf(EX) })
    // A press counts against the pressed day's own sets.
    expect(t.setsOf(EX, 'pu', 0)).toBe(3)
    expect(t.setsOf(EX, 'pu', 2)).toBe(4)
    for (let i = 0; i < 3; i++) {
      t.toggle(EX, 'pu', 0)
      t.toggle(EX, 'pu', 2)
    }
    expect([t.markOf(EX, 'pu', 0), t.countOf(EX, 'pu', 0)]).toEqual(['great-solid', 3])
    expect([t.markOf(EX, 'pu', 2), t.countOf(EX, 'pu', 2)]).toEqual(['partial-solid', 3])
  })

  it('changes the whole week from Monday, clearing only that field’s day values', () => {
    const t = store()
    t.updateItem(EX, 'pu', { name: 'Push-ups', sets: 3, reps: 12, perSide: false }, 0)
    t.updateItem(EX, 'pu', { name: 'Push-ups', sets: 4, reps: 15, perSide: false }, 2)
    // Monday's item is 3 × 12: raising its reps to 20 from Monday leaves its sets split.
    t.updateItem(EX, 'pu', { name: 'Push-ups', sets: 3, reps: 20, perSide: false }, 0)
    expect(reps()).toEqual([20, 20, 20, 20, 20, 20, 20])
    expect(t.daysOf(EX)).toEqual({ '0': { pu: { sets: 3 } }, '1': { pu: { sets: 3 } } })
    t.updateItem(EX, 'pu', { name: 'Push-ups', sets: 4, reps: 20, perSide: false })
    expect(t.daysOf(EX)).toEqual({})
    expect(t.planDaysOf(EX)).toEqual({})
  })

  it('counts a goal from a day, relative to that day’s goal, and the week’s goal is the days’', () => {
    const t = store()
    t.changeTarget(EX, 'pu', 1, 4)
    expect([0, 3, 4, 6].map((d) => pu(d).target)).toEqual([4, 4, 5, 5])
    // (4 × 4 + 5 × 3) / 7 is 4.4, so 5: five marks meet it, four don't.
    for (const day of [0, 1, 2, 3]) t.toggle(EX, 'pu', day)
    expect(t.goalsMet(EX)).toBe(0)
    t.toggle(EX, 'pu', 4)
    expect(t.goalsMet(EX)).toBe(1)
    // From Monday, the step is on Monday's goal and reaches the whole week.
    t.changeTarget(EX, 'pu', -1, 0)
    expect([0, 6].map((d) => pu(d).target)).toEqual([3, 3])
    expect(t.daysOf(EX)).toEqual({})
  })

  it('renames for the whole week, and a change of group never splits', () => {
    const t = store()
    t.updateItem(EX, 'pu', { name: 'Push-ups', reps: 12, perSide: false }, 0)
    t.updateItem(EX, 'pu', { name: 'Push-ups', reps: 15, perSide: false }, 3)
    const days = t.daysOf(EX)
    expect(t.renameItem(EX, 'pu', 'Press-ups')).toBe(true)
    expect([0, 6].map((d) => pu(d).name)).toEqual(['Press-ups', 'Press-ups'])
    expect(t.daysOf(EX)).toEqual(days)
    // The name in an edit from a day is the whole week's; 12 reps from Friday leaves Thursday 15.
    t.updateItem(EX, 'pu', { name: 'Push-ups', reps: 12, perSide: false }, 4)
    expect([0, 6].map((d) => pu(d).name)).toEqual(['Push-ups', 'Push-ups'])
    expect(reps()).toEqual([12, 12, 12, 15, 12, 12, 12])
    expect(t.setGroup(EX, 'pu', 'Upper')).toBe(true)
    expect(t.daysOf(EX)).toEqual({ '3': { pu: { reps: 15 } } })
    expect(pu(0)).toMatchObject({ group: 'Upper', reps: 12 })
    expect(t.renameItem(EX, 'pu', '  ')).toBe(false)
    expect(t.renameItem(EX, 'nope', 'X')).toBe(false)
  })

  it('keeps the day values through a new order, and drops an item’s with the item', () => {
    const t = store()
    t.updateItem(EX, 'pu', { name: 'Push-ups', reps: 12, perSide: false }, 0)
    t.updateItem(EX, 'pu', { name: 'Push-ups', reps: 15, perSide: false }, 2)
    t.updateItem(EX, 'sq', { name: 'Squats', reps: 10, perSide: false }, 0)
    t.updateItem(EX, 'sq', { name: 'Squats', reps: 12, perSide: false }, 1)
    expect(t.arrange(EX, [...items(EX)].reverse())).toBe(true)
    expect(reps()).toEqual([12, 12, 15, 15, 15, 15, 15])
    t.removeItem(EX, 'pu')
    expect(t.daysOf(EX)).toEqual({ '0': { sq: { reps: 10 } } })
    t.removeItem(EX, 'sq')
    expect(t.planDaysOf(EX)).toEqual({})
  })

  it('gives a carried week Sunday’s values all week, and none of its own when it is changed', () => {
    const t = store()
    const p = usePlannerStore()
    t.updateItem(EX, 'pu', { name: 'Push-ups', reps: 12, perSide: false }, 0)
    t.updateItem(EX, 'pu', { name: 'Push-ups', reps: 15, perSide: false }, 2)
    p.nextWeek()
    expect(reps()).toEqual([15, 15, 15, 15, 15, 15, 15])
    expect(t.daysOf(EX)).toEqual({})
    // A press gives the week its own plan, Sunday's values all week (D1: own() doesn't change).
    t.toggle(EX, 'pu', 0)
    expect(t.plansOf(EX)).toHaveProperty('2026-10-26')
    expect(reps()).toEqual([15, 15, 15, 15, 15, 15, 15])
    expect(Object.keys(t.planDaysOf(EX))).toEqual([WEEK])
    // A change in the new week stays in it.
    t.updateItem(EX, 'pu', { name: 'Push-ups', reps: 20, perSide: false }, 1)
    p.prevWeek()
    expect(reps()).toEqual([12, 12, 15, 15, 15, 15, 15])
  })

  it('keeps its own copy of the day values it adopts, so the caller’s stay apart (F14)', () => {
    const t = store()
    const plan = [{ id: 'pu', name: 'Push-ups', reps: 15, target: 4 }]
    const days = { '0': { pu: { reps: 12 } } }
    t.adoptWeek(EX, WEEK, plan, days)
    days['0'].pu.reps = 99
    expect(t.daysOf(EX)).toEqual({ '0': { pu: { reps: 12 } } })
    // A change makes new day values: the ones read before it are left as they were.
    const before = t.daysOf(EX)
    t.updateItem(EX, 'pu', { name: 'Push-ups', reps: 15, perSide: false }, 0)
    expect(before).toEqual({ '0': { pu: { reps: 12 } } })
    expect(t.daysOf(EX)).toEqual({})
  })

  it('reads the day an edit counts from: today in the current week, Monday in any other', () => {
    const t = store()
    const p = usePlannerStore()
    // Friday 23 October.
    expect(t.fromDayOf()).toBe(4)
    expect(t.fromDayOf('2026-10-12')).toBe(0)
    p.nextWeek()
    expect(t.fromDayOf()).toBe(0)
  })

  it('adopts a week’s plan with its day values, and without them clears the week’s', () => {
    const t = store()
    const plan = [{ id: 'pu', name: 'Push-ups', reps: 15, target: 4 }]
    t.adoptWeek(EX, WEEK, plan, { '0': { pu: { reps: 12 } }, '4': { nope: { reps: 1 } } })
    expect(t.daysOf(EX)).toEqual({ '0': { pu: { reps: 12 } } })
    t.adoptWeek(EX, WEEK, plan)
    expect(t.planDaysOf(EX)).toEqual({})
  })

  it('changes no day of a programme tracker', () => {
    const t = store()
    t.setProgrammes([EX])
    t.updateItem(EX, 'pu', { name: 'Push-ups', reps: 12, perSide: false }, 2)
    expect(t.planDaysOf(EX)).toEqual({})
  })
})

describe('counting sets (K198, K207)', () => {
  /** A strength tracker this week holding Dips with `sets` sets, and its item id. */
  function dips(sets?: number) {
    const t = store()
    const id = t.addItem(EX, { name: 'Dips', sets, reps: 8, perSide: false })!
    return { t, id }
  }
  const state = (t: ReturnType<typeof store>, id: string, day = 0) => [
    t.markOf(EX, id, day),
    t.countOf(EX, id, day),
  ]

  it('counts one set a press on 2 sets, amber then green, and on past them, in any mark set (K201)', () => {
    for (const set of ['squiggles', 'ticks', 'stamped-faces'] as const) {
      setActivePinia(createPinia())
      usePlannerStore().markSet = set
      const { t, id } = dips(2)
      expect(t.setsOf(EX, id, 0)).toBe(2)
      t.toggle(EX, id, 0)
      expect(state(t, id)).toEqual(['partial-solid', 1])
      t.toggle(EX, id, 0)
      expect(state(t, id)).toEqual(['great-solid', 2])
      t.toggle(EX, id, 0)
      expect(state(t, id)).toEqual(['great-solid', 3])
    }
  })

  it('takes one set off with a long press and empties the day with a triple press (K201)', () => {
    const { t, id } = dips(2)
    t.toggle(EX, id, 0)
    t.toggle(EX, id, 0)
    t.toggle(EX, id, 0, 'back')
    expect(state(t, id)).toEqual(['partial-solid', 1])
    t.toggle(EX, id, 0, 'back')
    expect(state(t, id)).toEqual([null, 0])
    t.toggle(EX, id, 0, 'back')
    expect(state(t, id)).toEqual([null, 0])
    for (let i = 0; i < 4; i++) t.toggle(EX, id, 0)
    t.toggle(EX, id, 0, 'empty')
    expect(state(t, id)).toEqual([null, 0])
    expect(t.countsOf(EX)).toEqual({})
  })

  it('stops counting at 20 sets', () => {
    const { t, id } = dips(3)
    for (let i = 0; i < 25; i++) t.toggle(EX, id, 0)
    expect(state(t, id)).toEqual(['great-solid', 20])
  })

  it('never reaches red on an item with sets', () => {
    const { t, id } = dips(3)
    const seen = new Set<string | null>()
    for (const press of [
      'add',
      'add',
      'add',
      'add',
      'back',
      'back',
      'back',
      'back',
      'empty',
    ] as const) {
      t.toggle(EX, id, 0, press)
      seen.add(t.markOf(EX, id, 0))
    }
    expect([...seen].sort()).toEqual(['great-solid', 'partial-solid', null].sort())
  })

  it('empties a day marked before counting, then counts from 1', () => {
    const { t, id } = dips(2)
    t.data[EX]!.log[WEEK] = { [id]: ['great', null, null, null, null, null, null] }
    t.toggle(EX, id, 0)
    expect(state(t, id)).toEqual([null, 0])
    t.toggle(EX, id, 0)
    expect(state(t, id)).toEqual(['partial-solid', 1])
  })

  it('follows a change to the item’s sets', () => {
    const { t, id } = dips(3)
    t.toggle(EX, id, 0)
    t.toggle(EX, id, 0)
    expect(state(t, id)).toEqual(['partial-solid', 2])
    t.updateItem(EX, id, { name: 'Dips', sets: 2, reps: 8, perSide: false })
    t.toggle(EX, id, 0)
    expect(state(t, id)).toEqual(['great-solid', 3])
    t.updateItem(EX, id, { name: 'Dips', sets: 5, reps: 8, perSide: false })
    t.toggle(EX, id, 0, 'back')
    expect(state(t, id)).toEqual(['partial-solid', 2])
  })

  it('steps an item without sets back a mark with a long press, and empties it with a triple press (K201)', () => {
    const { t, id } = dips()
    t.toggle(EX, id, 0)
    t.toggle(EX, id, 0)
    expect(state(t, id)).toEqual(['partial', 0])
    t.toggle(EX, id, 0, 'back')
    expect(state(t, id)).toEqual(['great', 0])
    t.toggle(EX, id, 0, 'back')
    expect(state(t, id)).toEqual([null, 0])
    t.toggle(EX, id, 0, 'back')
    expect(state(t, id)).toEqual([null, 0])
    t.toggle(EX, id, 0)
    t.toggle(EX, id, 0, 'empty')
    expect(state(t, id)).toEqual([null, 0])
  })

  it('counts an exercise of 1 set, timed too: green from the first press, and on past it (K207)', () => {
    const { t, id } = dips(1)
    const squats = t.addItem(EX, { name: 'Deep Squats', sets: 1, reps: 0, duration: 120 })!
    for (const item of [id, squats]) {
      expect(t.setsOf(EX, item, 0)).toBe(1)
      t.toggle(EX, item, 0)
      expect(state(t, item)).toEqual(['great-solid', 1])
      t.toggle(EX, item, 0)
      expect(state(t, item)).toEqual(['great-solid', 2])
      t.toggle(EX, item, 0, 'back')
      t.toggle(EX, item, 0, 'back')
      expect(state(t, item)).toEqual([null, 0])
    }
  })

  it('empties a 1-set day marked before K207, then counts from 1', () => {
    const { t, id } = dips(1)
    t.data[EX]!.log[WEEK] = { [id]: ['great', null, null, null, null, null, null] }
    t.toggle(EX, id, 0)
    expect(state(t, id)).toEqual([null, 0])
    t.toggle(EX, id, 0)
    expect(state(t, id)).toEqual(['great-solid', 1])
  })

  it('keeps the ordinary cycle for 0 sets, and clears a count left from more', () => {
    for (const sets of [undefined, 0]) {
      setActivePinia(createPinia())
      const { t, id } = dips(sets)
      expect(t.setsOf(EX, id, 0)).toBe(0)
      t.toggle(EX, id, 0)
      expect(state(t, id)).toEqual(['great', 0])
    }
    const { t, id } = dips(2)
    t.toggle(EX, id, 1)
    t.toggle(EX, id, 1)
    t.updateItem(EX, id, { name: 'Dips', reps: 8, perSide: false })
    t.toggle(EX, id, 1)
    // great-solid steps on in the squiggles as the zigzag's next kind, and the count goes.
    expect(state(t, id, 1)).toEqual(['partial', 0])
  })

  it('leaves foods and cardio to their cycles', () => {
    const t = store()
    t.toggle('diet', 'veg', 0)
    expect(t.markOf('diet', 'veg', 0)).toBe('great-solid')
    expect(t.countOf('diet', 'veg', 0)).toBe(0)
    const run = t.addItem('cardio', { name: 'Run', distance: 5, sets: 3 })!
    t.toggle('cardio', run, 0)
    expect(t.markOf('cardio', run, 0)).toBe('great')
    expect(t.countOf('cardio', run, 0)).toBe(0)
  })
})

describe('Steps and Run (K238–K240)', () => {
  const state = (t: ReturnType<typeof store>, tracker: string, id: string, day = 0) => [
    t.markOf(tracker, id, day),
    t.countOf(tracker, id, day),
  ]

  it('stores steps as reps with their measure, and no time', () => {
    const t = store()
    const id = t.addItem(EX, {
      name: 'Walking lunges',
      measure: 'steps',
      sets: 3,
      reps: 20,
      duration: 30,
      perSide: true,
      weight: 10,
    })!
    expect(items(EX).find((it) => it.id === id)).toEqual({
      id,
      name: 'Walking lunges',
      measure: 'steps',
      sets: 3,
      reps: 20,
      perSide: true,
      weight: 10,
      target: 3,
    })
    // Steps count sets as reps do.
    expect(t.setsOf(EX, id, 0)).toBe(3)
    expect(t.recoveryOf(EX, id, 0)).toBe(false)
    t.toggle(EX, id, 0)
    expect(state(t, EX, id)).toEqual(['partial-solid', 1])
  })

  it('stores a run with its weight and goal alone', () => {
    const t = store()
    const id = t.addItem(EX, {
      name: 'Run',
      measure: 'run',
      sets: 3,
      reps: 10,
      duration: 60,
      perSide: true,
      weight: 8,
      target: 2,
    })!
    expect(items(EX).find((it) => it.id === id)).toEqual({
      id,
      name: 'Run',
      measure: 'run',
      reps: 0,
      weight: 8,
      target: 2,
    })
  })

  it('counts a run’s days of recovery: empty → 0 → 1 → 2 → 3 → empty, all green', () => {
    const t = store()
    const id = t.addItem(EX, { name: 'Run', measure: 'run' })!
    expect(t.setsOf(EX, id, 2)).toBe(1)
    expect(t.recoveryOf(EX, id, 2)).toBe(true)
    const seen = []
    for (let i = 0; i < 5; i++) {
      t.toggle(EX, id, 2)
      seen.push(state(t, EX, id, 2))
    }
    expect(seen).toEqual([
      ['great-solid', 1],
      ['great-solid', 2],
      ['great-solid', 3],
      ['great-solid', 4],
      [null, 0],
    ])
  })

  it('steps a run one fewer with a long press, and empties it with a triple press (K201)', () => {
    const t = store()
    const id = t.addItem(EX, { name: 'Run', measure: 'run' })!
    t.toggle(EX, id, 0)
    t.toggle(EX, id, 0)
    t.toggle(EX, id, 0, 'back')
    expect(state(t, EX, id)).toEqual(['great-solid', 1])
    t.toggle(EX, id, 0, 'back')
    expect(state(t, EX, id)).toEqual([null, 0])
    t.toggle(EX, id, 0)
    t.toggle(EX, id, 0, 'empty')
    expect(state(t, EX, id)).toEqual([null, 0])
  })

  it('keeps a mobility run without weight, and counts its recovery the same way', () => {
    const t = store()
    const mob = t.createTracker({ name: 'Mobility', kind: 'mobility' })!
    const id = t.addItem(mob, { name: 'Easy jog', measure: 'run', weight: 5 })!
    expect(items(mob)).toEqual([{ id, name: 'Easy jog', measure: 'run', reps: 0, target: 3 }])
    t.toggle(mob, id, 0)
    expect(state(t, mob, id)).toEqual(['great-solid', 1])
  })

  it('turns a run back to reps on an edit, with its sets', () => {
    const t = store()
    const id = t.addItem(EX, { name: 'Run', measure: 'run' })!
    t.updateItem(EX, id, { name: 'Run drills', sets: 2, reps: 10, perSide: false })
    expect(items(EX).find((it) => it.id === id)).not.toHaveProperty('measure')
    expect(t.recoveryOf(EX, id, 0)).toBe(false)
    expect(t.setsOf(EX, id, 0)).toBe(2)
  })
})

describe('a mobility tracker (W8)', () => {
  it('plans by hold time or by reps, each side, and keeps no weight', () => {
    const t = store()
    const id = t.createTracker({ name: 'Mobility', kind: 'mobility' })!
    expect(t.dailyTarget(id)).toBe(3)
    const hold = t.addItem(id, {
      name: 'Hip hold',
      sets: 2,
      duration: 45,
      perSide: true,
      weight: 8,
    })!
    const reps = t.addItem(id, { name: 'Cat-cow', sets: 3, reps: 10, perSide: false, weight: 4 })!
    expect(t.itemsOf(id)).toEqual([
      { id: reps, name: 'Cat-cow', sets: 3, reps: 10, perSide: false, target: 3 },
      { id: hold, name: 'Hip hold', sets: 2, reps: 0, duration: 45, perSide: true, target: 3 },
    ])
    t.updateItem(id, reps, { name: 'Cat-cow', reps: 12, perSide: false, weight: 6 })
    expect(t.itemsOf(id)[0]).toEqual({
      id: reps,
      name: 'Cat-cow',
      reps: 12,
      perSide: false,
      target: 3,
    })
    // A press counts a set, as on a strength tracker (K198): two of the hold's two is great.
    t.toggle(id, hold, 0)
    t.toggle(id, hold, 0)
    expect(t.markOf(id, hold, 0)).toBe('great-solid')
    expect(t.countOf(id, hold, 0)).toBe(2)
    // Cat-cow has no sets now, so a press marks it as an exercise: great, then partial.
    t.toggle(id, reps, 0)
    t.toggle(id, reps, 0)
    expect(t.markOf(id, reps, 0)).toBe('partial')
    expect(t.countOf(id, reps, 0)).toBe(0)
  })
})

describe('the cardio tracker (K90)', () => {
  it('shows no cardio until some is planned, unlike the other two first trackers', () => {
    const t = store()
    expect(t.itemsOf('cardio')).toEqual([])
    expect(t.dayCounts('cardio')).toEqual([0, 0, 0, 0, 0, 0, 0])
    expect(t.goalsMet('cardio')).toBe(0)
  })

  it('marks a day like an exercise: great, partial and missed in each drawing, then empty', () => {
    const t = useTrackersStore()
    t.adopt(firstTrackers(null), { cardio: { plans: { [WEEK]: [CYCLING, RUNNING] }, log: {} } })
    for (const mark of EXERCISE_CYCLE) {
      t.toggle('cardio', 'cy', 1)
      expect(t.markOf('cardio', 'cy', 1)).toBe(mark)
    }
    t.toggle('cardio', 'cy', 1)
    expect(t.markOf('cardio', 'cy', 1)).toBeNull()
    // In a symbol set, one press per kind.
    usePlannerStore().markSet = 'ticks'
    for (const mark of EXERCISE_KIND_CYCLE) {
      t.toggle('cardio', 'ru', 4)
      expect(t.markOf('cardio', 'ru', 4)).toBe(mark)
    }
  })

  it('counts every kind of mark towards the weekly goal', () => {
    const t = useTrackersStore()
    t.adopt(firstTrackers(null), {
      cardio: {
        plans: { [WEEK]: [CYCLING, RUNNING] },
        log: { [WEEK]: { cy: ['great', null, 'missed', null, null, null, null] } },
      },
    })
    expect(t.totalFor('cardio', 'cy')).toBe(2)
    expect(t.totalFor('cardio', 'ru')).toBe(0)
    expect(t.dayCounts('cardio')).toEqual([1, 0, 1, 0, 0, 0, 0])
    expect(t.goalsMet('cardio')).toBe(1)
  })

  it('adds an item with a time, a distance, both or neither, and a goal of 3 by default', () => {
    const t = store()
    expect(t.addItem('cardio', { name: '  ' })).toBeNull()
    const ride = t.addItem('cardio', { name: ' Cycling ', duration: 1800.4, target: 9 })!
    const run = t.addItem('cardio', { name: 'Running', distance: 5.004 })!
    const swim = t.addItem('cardio', { name: 'Swim', duration: 0, distance: -1 })!
    const far = t.addItem('cardio', {
      name: 'Tour',
      duration: 999_999,
      distance: 5000,
      target: 2,
    })!
    // A strength field means nothing to cardio.
    const odd = t.addItem('cardio', { name: 'Odd', reps: 5, sets: 2, perSide: true, weight: 4 })!
    expect(t.itemsOf('cardio')).toEqual([
      { id: odd, name: 'Odd', target: 3 },
      { id: far, name: 'Tour', duration: 86_400, distance: 1000, target: 2 },
      { id: swim, name: 'Swim', target: 3 },
      { id: run, name: 'Running', distance: 5, target: 3 },
      { id: ride, name: 'Cycling', duration: 1800, target: 7 },
    ])
    expect(t.plansOf('cardio')[WEEK]).toHaveLength(5)
  })

  it('changes an item this week, keeping its goal when none is given', () => {
    const t = useTrackersStore()
    t.adopt(firstTrackers(null), {
      cardio: { plans: { '2026-10-12': [CYCLING, RUNNING] }, log: {} },
    })
    expect(t.updateItem('cardio', 'cy', { name: '', duration: 60 })).toBe(false)
    expect(t.updateItem('cardio', 'nope', { name: 'Nope' })).toBe(false)
    expect(t.updateItem('cardio', 'cy', { name: 'Long ride', distance: 40 })).toBe(true)
    expect(t.itemsOf('cardio')[0]).toEqual({ id: 'cy', name: 'Long ride', distance: 40, target: 2 })
    expect(t.updateItem('cardio', 'ru', { name: 'Running', duration: 1500, target: 4 })).toBe(true)
    expect(t.itemsOf('cardio')[1]).toEqual({ id: 'ru', name: 'Running', duration: 1500, target: 4 })
    // The earlier week it carried forward from is left as it was.
    expect(t.plansOf('cardio')['2026-10-12']).toEqual([CYCLING, RUNNING])
  })

  it('follows the planner’s week: a week before the first plan shows the earliest one', () => {
    const t = useTrackersStore()
    t.adopt(firstTrackers(null), { cardio: { plans: { [WEEK]: [CYCLING] }, log: {} } })
    usePlannerStore().prevWeek()
    expect(t.itemsOf('cardio')).toEqual([CYCLING])
  })
})

describe('the food tracker', () => {
  const D = 'diet'

  it('starts with the default foods', () => {
    const t = store()
    expect(t.itemsOf(D).map((f) => [f.name, f.target])).toEqual([
      ['Vegetables', 7],
      ['Fruit', 5],
      ['Fish', 2],
      ['Nuts', 3],
    ])
    expect(t.grandTotal(D)).toBe(0)
    expect(t.goalsMet(D)).toBe(0)
  })

  it('marks a food yes, then no, then clears it, the same in every mark set (K424, K425)', () => {
    const t = store()
    t.toggle(D, 'fish', 0)
    t.toggle(D, 'fish', 3)
    t.toggle(D, 'veg', 3)
    expect(t.markOf(D, 'fish', 3)).toBe('great-solid')
    expect(t.totalFor(D, 'fish')).toBe(2)
    expect(t.dayCounts(D)).toEqual([1, 0, 0, 2, 0, 0, 0])
    expect(t.goalsMet(D)).toBe(1)
    t.toggle(D, 'fish', 3)
    expect(t.markOf(D, 'fish', 3)).toBe('missed-solid')
    // A no is an answer, but it doesn't count.
    expect(t.isDone(D, 'fish', 3)).toBe(true)
    expect(t.totalFor(D, 'fish')).toBe(1)
    expect(t.dayCounts(D)).toEqual([1, 0, 0, 1, 0, 0, 0])
    expect(t.goalsMet(D)).toBe(0)
    t.toggle(D, 'fish', 3)
    expect(t.markOf(D, 'fish', 3)).toBeNull()
    usePlannerStore().markSet = 'ticks'
    t.toggle(D, 'nuts', 0)
    expect(t.markOf(D, 'nuts', 0)).toBe('great-solid')
  })

  it('counts to a target for the day, and past it, each day by its own (K424)', () => {
    const t = store()
    const water = t.addItem(D, {
      name: 'Water',
      measure: 'count',
      perDay: 2,
      unit: ' cups ',
      target: 7,
    })!
    expect(t.itemsOf(D)[0]).toEqual({
      id: water,
      name: 'Water',
      target: 7,
      measure: 'count',
      perDay: 2,
      unit: 'cups',
    })
    const day = (d: number) => [t.markOf(D, water, d), t.countOf(D, water, d)]
    t.toggle(D, water, 0)
    expect(day(0)).toEqual(['partial-solid', 1])
    expect(t.totalFor(D, water)).toBe(0)
    t.toggle(D, water, 0)
    expect(day(0)).toEqual(['great-solid', 2])
    expect(t.totalFor(D, water)).toBe(1)
    t.toggle(D, water, 0)
    expect(day(0)).toEqual(['great-solid', 3])
    t.toggle(D, water, 0, 'back')
    t.toggle(D, water, 0, 'back')
    expect(day(0)).toEqual(['partial-solid', 1])
    // Three a day from Friday: Friday's count reads against 3, Monday's still against 2.
    t.updateItem(D, water, { ...t.itemsOf(D)[0]!, perDay: 3 } as never, 4)
    expect([t.setsOf(D, water, 0), t.setsOf(D, water, 4)]).toEqual([2, 3])
  })

  it('keeps the marks when the measure changes, and a rename keeps the measure (K424)', () => {
    const t = store()
    t.toggle(D, 'veg', 0)
    t.updateItem(D, 'veg', { name: 'Vegetables', measure: 'light' })
    expect(t.markOf(D, 'veg', 0)).toBe('great-solid')
    t.toggle(D, 'veg', 0)
    expect(t.markOf(D, 'veg', 0)).toBe('partial-solid')
    t.renameItem(D, 'veg', 'Greens')
    expect(t.itemsOf(D).find((f) => f.id === 'veg')).toMatchObject({
      name: 'Greens',
      measure: 'light',
    })
    // A count given a day's mark from before it counted: the next press empties it.
    t.updateItem(D, 'veg', { name: 'Greens', measure: 'count', perDay: 5 })
    t.toggle(D, 'veg', 0)
    expect(t.markOf(D, 'veg', 0)).toBeNull()
  })

  it('holds habits by the same rules (K426)', () => {
    const t = store()
    const id = t.createTracker({ name: 'Evenings', kind: 'habit' })!
    expect(t.dailyTarget(id)).toBe(2)
    const read = t.addItem(id, { name: 'Reading' })!
    expect(t.itemsOf(id)).toEqual([{ id: read, name: 'Reading', target: 7 }])
    t.toggle(id, read, 0)
    t.toggle(id, read, 1)
    t.toggle(id, read, 1)
    expect(t.dayCounts(id)).toEqual([1, 0, 0, 0, 0, 0, 0])
  })

  it('renames a food and sets its goal, clamped, keeping its id and marks', () => {
    const t = store()
    t.toggle(D, 'fish', 0)
    expect(t.updateItem(D, 'fish', { name: ' Salmon ', target: 9 })).toBe(true)
    expect(t.itemsOf(D)[2]).toEqual({ id: 'fish', name: 'Salmon', target: 7 })
    expect(t.isDone(D, 'fish', 0)).toBe(true)
    // A food keeps no exercise fields.
    t.updateItem(D, 'fish', { name: 'Salmon', reps: 3, distance: 4 })
    expect(t.itemsOf(D)[2]).toEqual({ id: 'fish', name: 'Salmon', target: 7 })
  })

  it('adds a food with goal 3, or its own clamped, and removes one from this week', () => {
    const t = store()
    const id = t.addItem(D, { name: ' Beans ' })
    expect(t.itemsOf(D)[0]).toEqual({ id, name: 'Beans', target: 3 })
    const lentils = t.addItem(D, { name: 'Lentils', target: 9 })
    expect(t.itemsOf(D)[0]).toEqual({ id: lentils, name: 'Lentils', target: 7 })
    t.toggle(D, 'nuts', 0)
    t.removeItem(D, 'nuts')
    expect(t.itemsOf(D).map((f) => f.id)).not.toContain('nuts')
    expect(t.logOf(D)[WEEK]?.nuts?.[0]).toBe('great-solid')
  })

  it('never reads or writes the diet keys from before accounts', async () => {
    const legacy = JSON.stringify({ foods: [{ id: 'z', name: 'Z', target: 2 }], log: {} })
    localStorage.setItem('tracker-diet-v1', legacy)
    setActivePinia(createPinia())
    const t = store()
    expect(t.itemsOf(D)).toHaveLength(4)
    t.toggle(D, 'veg', 0)
    await nextTick()
    expect(localStorage.getItem('tracker-diet-v1')).toBe(legacy)
    expect(stored(DIET_KEY)).toBeNull()
  })
})

describe('a programme tracker (programmes spec §11.1)', () => {
  const programme: TrackerInfo = {
    id: 't1',
    name: 'Beginner 5×5',
    kind: 'strength',
    position: 3,
    dailyTarget: 2,
    startWeek: '2026-10-12',
    endWeek: null,
  }
  const squat = { id: 'squat', name: 'Back squat', sets: 5, reps: 5, weight: 40, target: 3 }

  function withProgramme() {
    const t = useTrackersStore()
    t.adopt([...firstTrackers(null), programme], {
      t1: { plans: { '2026-10-12': [{ ...squat }] }, log: {} },
    })
    t.setProgrammes(['t1'])
    return t
  }

  it('knows which trackers are programmes', () => {
    const t = withProgramme()
    expect(t.isProgramme('t1')).toBe(true)
    expect(t.isProgramme(EX)).toBe(false)
    t.setProgrammes([])
    expect(t.isProgramme('t1')).toBe(false)
  })

  it('marks a day without giving the week a plan of its own', () => {
    const t = withProgramme()
    t.toggle('t1', 'squat', 0)
    // The squat's five sets: the press counts one (K198).
    expect(t.markOf('t1', 'squat', 0)).toBe('partial-solid')
    expect(t.countOf('t1', 'squat', 0)).toBe(1)
    expect(Object.keys(t.plansOf('t1'))).toEqual(['2026-10-12'])
  })

  it('never edits its plan: its programme alone changes it', () => {
    const t = withProgramme()
    expect(t.addItem('t1', { name: 'Dips' })).toBeNull()
    expect(t.updateItem('t1', 'squat', { name: 'Front squat' })).toBe(false)
    t.removeItem('t1', 'squat')
    t.changeTarget('t1', 'squat', 1)
    expect(t.plansOf('t1')).toEqual({ '2026-10-12': [squat] })
  })
})

describe('rest days (K218)', () => {
  const NONE = [false, false, false, false, false, false, false]
  const WED = [false, false, true, false, false, false, false]

  it('makes a day of the visible week a rest day, and clears it', () => {
    const t = store()
    expect(t.restDays(EX)).toEqual(NONE)
    t.toggleRest(EX, 2)
    expect(t.restDays(EX)).toEqual(WED)
    expect(t.restOf(EX)).toEqual({ [WEEK]: WED })
    t.toggleRest(EX, 2)
    expect(t.restDays(EX)).toEqual(NONE)
    // A week left with none drops, and a tracker left with none loses its map.
    expect(t.data[EX]).not.toHaveProperty('rest')
  })

  it('never gives the week its own plan, so it goes on following the week it carries (F9)', () => {
    const t = store()
    const p = usePlannerStore()
    t.changeTarget(EX, 'pu', 1)
    p.nextWeek()
    t.toggleRest(EX, 0)
    expect(t.plansOf(EX)).toEqual({ [WEEK]: expect.any(Array) })
    p.prevWeek()
    t.changeTarget(EX, 'pu', 1)
    p.nextWeek()
    expect(items(EX).find((e) => e.id === 'pu')!.target).toBe(6)
  })

  it('keeps each week’s rest days apart, and leaves the marks alone', () => {
    const t = store()
    t.toggle(EX, 'pu', 2)
    t.toggleRest(EX, 2)
    usePlannerStore().nextWeek()
    expect(t.restDays(EX)).toEqual(NONE)
    t.toggleRest(EX, 6)
    expect(Object.keys(t.restOf(EX))).toEqual([WEEK, '2026-10-26'])
    usePlannerStore().prevWeek()
    expect(t.restDays(EX)).toEqual(WED)
    expect(t.markOf(EX, 'pu', 2)).not.toBeNull()
  })

  it('works on a programme tracker too, without a plan of its own', () => {
    const t = store()
    t.adopt([...firstTrackers(null)], { t1: { plans: { '2026-10-12': [] }, log: {} } })
    t.setProgrammes(['t1'])
    t.toggleRest('t1', 1)
    expect(t.restDays('t1')[1]).toBe(true)
    expect(t.plansOf('t1')).toEqual({ '2026-10-12': [] })
  })

  it('ignores a day that isn’t 0 to 6, and reads none for a tracker it doesn’t hold', () => {
    const t = store()
    for (const day of [-1, 7, 1.5, Number.NaN]) t.toggleRest(EX, day)
    expect(t.data[EX]).toBeUndefined()
    expect(t.restOf('nope')).toEqual({})
    expect(t.restDays('nope')).toEqual(NONE)
  })

  it('hands out a copy of the week, so changing it changes nothing stored', () => {
    const t = store()
    t.toggleRest(EX, 2)
    t.restDays(EX)[2] = false
    expect(t.restDays(EX)).toEqual(WED)
  })
})

describe('any week, for a rolling window (K243, K244)', () => {
  const LAST = '2026-10-12'

  it('reads and writes the week it is given, leaving the week on screen alone', () => {
    const t = store()
    t.toggle(EX, 'pu', 5, 'add', LAST)
    expect(t.isDone(EX, 'pu', 5, LAST)).toBe(true)
    expect(t.markOf(EX, 'pu', 5, LAST)).not.toBeNull()
    expect(t.isDone(EX, 'pu', 5)).toBe(false)
    // The press gave last week its own plan, as a press on last week always has.
    expect(Object.keys(t.plansOf(EX))).toEqual([LAST])
    expect(t.dayCounts(EX, LAST)[5]).toBe(1)
    expect(t.dayCounts(EX)[5]).toBe(0)
  })

  it('counts sets and marks rest days in the week it is given', () => {
    const t = store()
    const dips = t.addItem(EX, { name: 'Dips', sets: 3, reps: 8, perSide: false })!
    t.toggle(EX, dips, 2, 'add', LAST)
    expect(t.countOf(EX, dips, 2, LAST)).toBe(1)
    expect(t.countOf(EX, dips, 2)).toBe(0)
    t.toggleRest(EX, 6, LAST)
    expect(t.restDays(EX, LAST)[6]).toBe(true)
    expect(t.restDays(EX)[6]).toBe(false)
  })

  it('lists every item of the weeks given: the latest week’s in its order, then the dropped', () => {
    const t = store()
    const p = usePlannerStore()
    p.prevWeek()
    const lunges = t.addItem(EX, { name: 'Lunges', reps: 20, perSide: false })!
    p.thisWeek()
    t.removeItem(EX, lunges)
    const bear = t.addItem(EX, { name: 'Bear crawl', reps: 20, perSide: false })!
    const rows = t.windowItems(EX, [LAST, WEEK]).map((e) => e.name)
    // The latest week's list first, its new item on top (K275); the dropped Lunges last.
    expect([rows[0], rows.at(-1)]).toEqual(['Bear crawl', 'Lunges'])
    expect(rows).toHaveLength(7)
    expect(t.plannedIn(EX, lunges, LAST)).toBe(true)
    expect(t.plannedIn(EX, lunges, WEEK)).toBe(false)
    expect(t.plannedIn(EX, bear, LAST)).toBe(false)
    expect(t.plannedIn(EX, bear, WEEK)).toBe(true)
  })

  it('plans nothing in a week the tracker doesn’t show in (spec §2)', () => {
    const t = useTrackersStore()
    const late = { ...firstTrackers(null)[0]!, startWeek: WEEK }
    t.adopt([late], {})
    expect(t.plannedIn(late.id, 'pu', LAST)).toBe(false)
    expect(t.plannedIn(late.id, 'pu', WEEK)).toBe(true)
    expect(t.plannedIn('nope', 'pu', WEEK)).toBe(false)
  })
})

describe('arranging a week’s rows (K276)', () => {
  it('saves the week’s plan in the new order, and later weeks carry it (K127)', () => {
    const t = store()
    const all = items(EX)
    const next = [all[2]!, ...all.filter((_, i) => i !== 2)]
    expect(t.arrange(EX, next)).toBe(true)
    expect(items(EX).map((it) => it.id)).toEqual(next.map((it) => it.id))
    usePlannerStore().nextWeek()
    expect(items(EX).map((it) => it.id)).toEqual(next.map((it) => it.id))
  })

  it('refuses a list that isn’t the week’s items, the same order, and a programme', () => {
    const t = store()
    const all = items(EX)
    const ids = all.map((it) => it.id)
    expect(t.arrange(EX, all.slice(1))).toBe(false)
    expect(t.arrange(EX, [all[0]!, ...all.slice(0, -1)])).toBe(false)
    expect(t.arrange(EX, [...all.slice(0, -1), { ...all.at(-1)!, id: 'other' }])).toBe(false)
    expect(t.arrange(EX, all)).toBe(false)
    t.setProgrammes([EX])
    expect(t.arrange(EX, [...all].reverse())).toBe(false)
    expect(items(EX).map((it) => it.id)).toEqual(ids)
  })

  it('takes only the order and the groups from the list: every other field is the week’s', () => {
    const t = store()
    // A list read before another device changed the first item's weight and name.
    const stale = items(EX).map((it) => ({ ...it }))
    const first = stale[0]!
    expect(
      t.updateItem(EX, first.id, { name: 'Newer', reps: first.reps, perSide: false, weight: 42 }),
    ).toBe(true)
    const next = [...stale].reverse()
    next[0] = { ...next[0]!, group: 'Upper' }
    expect(t.arrange(EX, next)).toBe(true)
    const saved = items(EX)
    expect(saved.map((it) => it.id)).toEqual(next.map((it) => it.id))
    expect(saved.find((it) => it.id === first.id)).toMatchObject({ name: 'Newer', weight: 42 })
    expect(saved[0]!.group).toBe('Upper')
    // A group the list leaves off is taken away.
    expect(t.arrange(EX, saved.map((it) => ({ id: it.id, name: it.name })).reverse())).toBe(true)
    expect(items(EX).every((it) => it.group === undefined)).toBe(true)
    expect(items(EX).find((it) => it.id === first.id)).toMatchObject({ name: 'Newer', weight: 42 })
  })

  it('copies the items, so the list it was given stays the caller’s', () => {
    const t = store()
    const next = [...items(EX)].reverse()
    t.arrange(EX, next)
    expect(items(EX)[0]).not.toBe(next[0])
    expect(items(EX)[0]).toEqual(next[0])
  })
})

describe('groups (K277, K280)', () => {
  it('puts an item in a group at its top, out of it after it, and lists the groups', () => {
    const t = store()
    const [a, b, c] = items(EX)
    expect(t.setGroup(EX, b!.id, ' Upper ')).toBe(true)
    expect(t.setGroup(EX, c!.id, 'upper')).toBe(true)
    expect(
      items(EX)
        .slice(0, 3)
        .map((it) => [it.id, (it as { group?: string }).group]),
    ).toEqual([
      [a!.id, undefined],
      [c!.id, 'Upper'],
      [b!.id, 'Upper'],
    ])
    expect(t.groupsOf(EX)).toEqual([{ name: 'Upper', size: 2 }])
    // Already there: nothing changes.
    expect(t.setGroup(EX, c!.id, 'UPPER')).toBe(false)
    expect(t.setGroup(EX, c!.id, '')).toBe(true)
    expect(items(EX)[2]!.id).toBe(c!.id)
    expect(items(EX)[2]).not.toHaveProperty('group')
  })

  it('keeps an item’s group through an edit of its plan', () => {
    const t = store()
    const id = items(EX)[0]!.id
    t.setGroup(EX, id, 'Upper')
    expect(t.updateItem(EX, id, { name: 'Renamed', reps: 9, perSide: false })).toBe(true)
    expect(items(EX)[0]).toMatchObject({ name: 'Renamed', group: 'Upper' })
  })

  it('has no groups on a food tracker, nor on a programme tracker', () => {
    const t = store()
    expect(t.setGroup('diet', items('diet')[0]?.id ?? 'veg', 'Greens')).toBe(false)
    expect(t.renameGroup('diet', 'g:greens', 'Leaves')).toBe(false)
    t.setProgrammes([EX])
    expect(t.setGroup(EX, items(EX)[0]!.id, 'Upper')).toBe(false)
    expect(t.renameGroup(EX, 'g:upper', 'Lower')).toBe(false)
  })

  it('renames a group on every item of it, saved like the plan, and joins one by its name (K282)', () => {
    const t = store()
    const [a, b, c] = items(EX)
    t.setGroup(EX, a!.id, 'Upper')
    t.setGroup(EX, b!.id, 'Upper')
    t.setGroup(EX, c!.id, 'Legs')
    expect(t.renameGroup(EX, 'g:upper', ' Pushes ')).toBe(true)
    expect(t.groupsOf(EX)).toEqual([
      { name: 'Pushes', size: 2 },
      { name: 'Legs', size: 1 },
    ])
    // Unchanged, or empty: nothing changes.
    expect(t.renameGroup(EX, 'g:pushes', 'Pushes')).toBe(false)
    expect(t.renameGroup(EX, 'g:pushes', '  ')).toBe(false)
    // Another group's name, case aside: one group, spelled as it is.
    expect(t.renameGroup(EX, 'g:legs', 'pushes')).toBe(true)
    expect(t.groupsOf(EX)).toEqual([{ name: 'Pushes', size: 3 }])
    expect(items(EX)[0]).toMatchObject({ id: c!.id, group: 'Pushes' })
  })
})

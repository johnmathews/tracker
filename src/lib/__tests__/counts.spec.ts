import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { reactive, watch } from 'vue'
import {
  countDay,
  countOf,
  countedSets,
  cycleDay,
  fewerCount,
  isRecovery,
  isRecoveryItem,
  nextCount,
  prevMark,
  recoveryDays,
  shownCount,
  setCount,
  type CountedDay,
} from '@/lib/tracker'
import {
  RECOVERY_MAX,
  normaliseCount,
  normaliseCounts,
  withCounts,
  type Counts,
  type Log,
  type Mark,
} from '@/lib/storage'
import type { Item, TrackerTypeId } from '@/lib/trackerTypes'

/** Counted sets (K198, K207): the cycle on an item with sets, and the counts beside the log. */

const WEEK = '2026-10-19'
const days = (...marks: (Mark | null)[]) => [...marks, ...Array(7 - marks.length).fill(null)]
const counts = (...n: number[]) => [...n, ...Array(7 - n.length).fill(0)]

/** The cases the API's `counted_sets` must agree on: api/tests/test_parity.py reads the file too. */
type CountedSetsCase = { name: string; kind: TrackerTypeId; item: Item | null; sets: number }
const COUNTED_SETS: { cases: CountedSetsCase[] } = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../../fixtures/counted-sets.json'), 'utf8'),
)

describe('countedSets', () => {
  it.each(COUNTED_SETS.cases.map((c) => [c.name, c] as const))('%s (K207)', (_, c) => {
    expect(countedSets(c.kind, c.item ?? undefined)).toBe(c.sets)
  })

  it('counts an exercise with 1 set or more on strength and mobility, timed too (K207)', () => {
    expect(countedSets('strength', { id: 'a', name: 'Dips', sets: 2, reps: 8, target: 3 })).toBe(2)
    expect(countedSets('mobility', { id: 'a', name: 'Hold', sets: 4, reps: 0, target: 3 })).toBe(4)
    expect(countedSets('strength', { id: 'a', name: 'Dips', sets: 1, reps: 8, target: 3 })).toBe(1)
    const deepSquats = { id: 'a', name: 'Deep Squats', sets: 1, reps: 0, duration: 120, target: 3 }
    expect(countedSets('strength', deepSquats)).toBe(1)
  })

  it('leaves 0 sets, cardio, food and a missing item to the ordinary cycle', () => {
    expect(countedSets('strength', { id: 'a', name: 'Plank', reps: 0, target: 3 })).toBe(0)
    expect(countedSets('strength', { id: 'a', name: 'Plank', sets: 0, reps: 0, target: 3 })).toBe(0)
    expect(countedSets('cardio', { id: 'a', name: 'Run', target: 3 })).toBe(0)
    expect(countedSets('food', { id: 'a', name: 'Fish', target: 3 })).toBe(0)
    expect(countedSets('strength', undefined)).toBe(0)
  })
})

describe('nextCount', () => {
  const empty: CountedDay = { mark: null, count: 0 }

  it('goes empty → 1 → 2 → 3 on 2 sets: amber below them, green at them and past them (K201)', () => {
    const one = nextCount(empty, 2)
    expect(one).toEqual({ mark: 'partial-solid', count: 1 })
    const two = nextCount(one, 2)
    expect(two).toEqual({ mark: 'great-solid', count: 2 })
    expect(nextCount(two, 2)).toEqual({ mark: 'great-solid', count: 3 })
  })

  it('counts every set of 3 before green', () => {
    let day = empty
    const seen: CountedDay[] = []
    for (let i = 0; i < 3; i++) seen.push((day = nextCount(day, 3)))
    expect(seen).toEqual([
      { mark: 'partial-solid', count: 1 },
      { mark: 'partial-solid', count: 2 },
      { mark: 'great-solid', count: 3 },
    ])
  })

  it('stops at 20, where a press changes nothing', () => {
    expect(nextCount({ mark: 'great-solid', count: 19 }, 3)).toEqual({
      mark: 'great-solid',
      count: 20,
    })
    expect(nextCount({ mark: 'great-solid', count: 20 }, 3)).toEqual({
      mark: 'great-solid',
      count: 20,
    })
  })

  it('empties a day marked without a count, whatever its mark', () => {
    for (const mark of ['great', 'missed-hatch', 'partial-solid'] as Mark[]) {
      expect(nextCount({ mark, count: 0 }, 2)).toEqual(empty)
    }
  })

  it('follows the item’s sets as they are now', () => {
    // Fewer sets since: the count goes on, green.
    expect(nextCount({ mark: 'partial-solid', count: 2 }, 2)).toEqual({
      mark: 'great-solid',
      count: 3,
    })
    // More sets since: a full count goes on, below the new goal.
    expect(nextCount({ mark: 'great-solid', count: 2 }, 4)).toEqual({
      mark: 'partial-solid',
      count: 3,
    })
  })
})

describe('a run’s day (K240)', () => {
  const empty: CountedDay = { mark: null, count: 0 }
  const run: Item = { id: 'rn', name: 'Run', measure: 'run', reps: 0, target: 3 }

  it('counts as one set on strength and mobility, whatever else it holds', () => {
    expect(countedSets('strength', run)).toBe(1)
    expect(countedSets('mobility', run)).toBe(1)
    // A run stored with sets (by hand, or an older client) still counts one.
    expect(countedSets('strength', { ...run, sets: 3 } as Item)).toBe(1)
    expect(countedSets('cardio', run)).toBe(0)
  })

  it('is a run only on a strength or mobility tracker', () => {
    expect(isRecovery('strength', run)).toBe(true)
    expect(isRecovery('mobility', run)).toBe(true)
    expect(isRecovery('cardio', run)).toBe(false)
    expect(isRecovery('strength', undefined)).toBe(false)
    expect(isRecovery('strength', { ...run, measure: 'steps' } as Item)).toBe(false)
    expect(isRecoveryItem({ measure: 'run' })).toBe(true)
    expect(isRecoveryItem(null)).toBe(false)
    expect(isRecoveryItem({ id: 'pu' })).toBe(false)
  })

  it('steps empty → 1 → 2 → 3 → 4 → empty, every count green', () => {
    let day = empty
    const seen: CountedDay[] = []
    for (let i = 0; i < 5; i++) seen.push((day = nextCount(day, 1, true)))
    expect(seen).toEqual([
      { mark: 'great-solid', count: 1 },
      { mark: 'great-solid', count: 2 },
      { mark: 'great-solid', count: 3 },
      { mark: 'great-solid', count: RECOVERY_MAX + 1 },
      empty,
    ])
  })

  it('empties a run’s day marked without a count, or past its most, on a press', () => {
    expect(nextCount({ mark: 'great', count: 0 }, 1, true)).toEqual(empty)
    expect(nextCount({ mark: 'great-solid', count: 9 }, 1, true)).toEqual(empty)
  })

  it('steps one fewer on a long press, and to empty below 1, as a set does (K201)', () => {
    expect(fewerCount({ mark: 'great-solid', count: 4 }, 1)).toEqual({
      mark: 'great-solid',
      count: 3,
    })
    expect(fewerCount({ mark: 'great-solid', count: 1 }, 1)).toEqual(empty)
  })

  it('counts a run’s day in place with countDay, and wraps to empty', () => {
    const log: Log = {}
    const c: Counts = {}
    for (let i = 0; i < 4; i++) countDay(log, c, WEEK, 'rn', 2, 1, 'add', true)
    expect(log[WEEK]!.rn![2]).toBe('great-solid')
    expect(countOf(c[WEEK], 'rn', 2)).toBe(4)
    countDay(log, c, WEEK, 'rn', 2, 1, 'back', true)
    expect(countOf(c[WEEK], 'rn', 2)).toBe(3)
    countDay(log, c, WEEK, 'rn', 2, 1, 'add', true)
    countDay(log, c, WEEK, 'rn', 2, 1, 'add', true)
    expect(log[WEEK]!.rn![2]).toBeNull()
    expect(c).toEqual({})
    countDay(log, c, WEEK, 'rn', 2, 1, 'add', true)
    countDay(log, c, WEEK, 'rn', 2, 1, 'empty', true)
    expect(log[WEEK]!.rn![2]).toBeNull()
    expect(c).toEqual({})
  })

  it('shows its count less one as days of recovery, 0 for an empty day', () => {
    expect([0, 1, 2, 3, 4].map(recoveryDays)).toEqual([0, 0, 1, 2, 3])
  })

  it('shows a run’s count above 3 days as none, as the API drops it, and any other count as is', () => {
    expect([0, 1, 4, 5, 9].map((n) => shownCount(n, true))).toEqual([0, 1, 4, 0, 0])
    expect([0, 1, 4, 5, 9].map((n) => shownCount(n, false))).toEqual([0, 1, 4, 5, 9])
  })
})

describe('fewerCount', () => {
  const empty: CountedDay = { mark: null, count: 0 }

  it('takes one set off, back to amber below the sets, and empties below 1 (K201)', () => {
    expect(fewerCount({ mark: 'great-solid', count: 3 }, 2)).toEqual({
      mark: 'great-solid',
      count: 2,
    })
    expect(fewerCount({ mark: 'great-solid', count: 2 }, 2)).toEqual({
      mark: 'partial-solid',
      count: 1,
    })
    expect(fewerCount({ mark: 'partial-solid', count: 1 }, 2)).toEqual(empty)
    expect(fewerCount(empty, 2)).toEqual(empty)
  })

  it('empties a day marked without a count', () => {
    expect(fewerCount({ mark: 'great', count: 0 }, 2)).toEqual(empty)
  })
})

describe('prevMark', () => {
  const cycle: Mark[] = ['great', 'partial', 'missed', 'great-hatch']

  it('steps back one mark, and from the first to empty (K201)', () => {
    expect(prevMark('partial', cycle)).toBe('great')
    expect(prevMark('great-hatch', cycle)).toBe('missed')
    expect(prevMark('great', cycle)).toBeNull()
    expect(prevMark(null, cycle)).toBeNull()
  })

  it('steps back from the first of its kind for a mark the cycle doesn’t hold', () => {
    expect(prevMark('missed-solid', cycle)).toBe('partial')
    expect(prevMark('great-solid', ['partial', 'great'])).toBe('partial')
    expect(prevMark('missed-solid', ['great', 'partial'])).toBeNull()
  })
})

describe('setCount and countDay', () => {
  it('counts a day in place, creating its week and row, and clears them when it empties', () => {
    const log: Log = {}
    const c: Counts = {}
    countDay(log, c, WEEK, 'dp', 3, 2)
    expect(log).toEqual({ [WEEK]: { dp: days(null, null, null, 'partial-solid') } })
    expect(c).toEqual({ [WEEK]: { dp: counts(0, 0, 0, 1) } })
    countDay(log, c, WEEK, 'dp', 3, 2)
    expect(log[WEEK]!.dp![3]).toBe('great-solid')
    expect(countOf(c[WEEK], 'dp', 3)).toBe(2)
    countDay(log, c, WEEK, 'dp', 3, 2, 'back')
    expect(log[WEEK]!.dp![3]).toBe('partial-solid')
    expect(countOf(c[WEEK], 'dp', 3)).toBe(1)
    countDay(log, c, WEEK, 'dp', 3, 2, 'back')
    expect(log[WEEK]!.dp![3]).toBeNull()
    expect(c).toEqual({})
    countDay(log, c, WEEK, 'dp', 3, 2)
    countDay(log, c, WEEK, 'dp', 3, 2)
    countDay(log, c, WEEK, 'dp', 3, 2)
    countDay(log, c, WEEK, 'dp', 3, 2, 'empty')
    expect(log[WEEK]!.dp![3]).toBeNull()
    expect(c).toEqual({})
  })

  it('steps a mark on, back or to empty with cycleDay (K201)', () => {
    const log: Log = {}
    const cycle: Mark[] = ['great', 'partial', 'missed']
    cycleDay(log, WEEK, 'pl', 0, cycle)
    cycleDay(log, WEEK, 'pl', 0, cycle)
    expect(log[WEEK]!.pl![0]).toBe('partial')
    cycleDay(log, WEEK, 'pl', 0, cycle, 'back')
    expect(log[WEEK]!.pl![0]).toBe('great')
    cycleDay(log, WEEK, 'pl', 0, cycle, 'empty')
    expect(log[WEEK]!.pl![0]).toBeNull()
  })

  it('keeps a row while another day has a count, and does nothing for one without', () => {
    const c: Counts = { [WEEK]: { dp: counts(1, 2) } }
    setCount(c, WEEK, 'dp', 0, 0)
    expect(c).toEqual({ [WEEK]: { dp: counts(0, 2) } })
    setCount(c, WEEK, 'sq', 0, 0)
    setCount(c, '2026-10-12', 'dp', 0, 0)
    expect(c).toEqual({ [WEEK]: { dp: counts(0, 2) } })
    expect(countOf(undefined, 'dp', 0)).toBe(0)
  })

  it('notifies a watcher of a reactive log and counts', async () => {
    const data = reactive<{ log: Log; counts: Counts }>({ log: {}, counts: {} })
    let changes = 0
    watch(data, () => changes++, { deep: true })
    countDay(data.log, data.counts, WEEK, 'dp', 0, 2)
    await Promise.resolve()
    expect(changes).toBe(1)
    expect(data.counts[WEEK]!.dp![0]).toBe(1)
  })
})

describe('normaliseCounts', () => {
  const log: Log = { [WEEK]: { dp: days('partial-solid', 'great-solid', null) } }

  it('keeps whole counts from 0 to 20, only on a marked day', () => {
    expect(normaliseCounts({ [WEEK]: { dp: [1, 2, 3, 0, 0, 0, 0] } }, log)).toEqual({
      [WEEK]: { dp: counts(1, 2) },
    })
    expect(normaliseCount(20)).toBe(20)
    for (const bad of [21, -1, 1.5, '2', true, null, NaN]) expect(normaliseCount(bad)).toBe(0)
  })

  it('drops a row with no count, an item or week the log lacks, and anything not a list', () => {
    expect(normaliseCounts({ [WEEK]: { dp: [0, 0, 0, 0, 0, 0, 0] } }, log)).toEqual({})
    expect(normaliseCounts({ [WEEK]: { sq: counts(1) } }, log)).toEqual({})
    expect(normaliseCounts({ '2026-10-12': { dp: counts(1) } }, log)).toEqual({})
    expect(normaliseCounts({ [WEEK]: { dp: '1' } }, log)).toEqual({})
    expect(normaliseCounts({ [WEEK]: [] }, log)).toEqual({})
    expect(normaliseCounts([], log)).toEqual({})
    // A short row reads its missing days as none.
    expect(normaliseCounts({ [WEEK]: { dp: [2] } }, log)).toEqual({ [WEEK]: { dp: counts(2) } })
  })

  it('names the counts only when there are any', () => {
    expect(withCounts({})).toEqual({})
    expect(withCounts(undefined)).toEqual({})
    const some = { [WEEK]: { dp: counts(1) } }
    expect(withCounts(some)).toEqual({ counts: some })
  })
})

import { describe, expect, it } from 'vitest'
import { reactive, watch } from 'vue'
import { countDay, countOf, countedSets, nextCount, setCount, type CountedDay } from '@/lib/tracker'
import {
  normaliseCount,
  normaliseCounts,
  withCounts,
  type Counts,
  type Log,
  type Mark,
} from '@/lib/storage'

/** Counted sets (K198): the cycle on an item with sets, and the counts beside the log. */

const WEEK = '2026-10-19'
const days = (...marks: (Mark | null)[]) => [...marks, ...Array(7 - marks.length).fill(null)]
const counts = (...n: number[]) => [...n, ...Array(7 - n.length).fill(0)]

describe('countedSets', () => {
  it('counts an exercise with 2 sets or more on strength and mobility', () => {
    expect(countedSets('strength', { id: 'a', name: 'Dips', sets: 2, reps: 8, target: 3 })).toBe(2)
    expect(countedSets('mobility', { id: 'a', name: 'Hold', sets: 4, reps: 0, target: 3 })).toBe(4)
  })

  it('leaves 0 and 1 set, cardio, food and a missing item to the ordinary cycle', () => {
    expect(countedSets('strength', { id: 'a', name: 'Plank', reps: 0, target: 3 })).toBe(0)
    expect(countedSets('strength', { id: 'a', name: 'Dips', sets: 1, reps: 8, target: 3 })).toBe(0)
    expect(countedSets('cardio', { id: 'a', name: 'Run', target: 3 })).toBe(0)
    expect(countedSets('food', { id: 'a', name: 'Fish', target: 3 })).toBe(0)
    expect(countedSets('strength', undefined)).toBe(0)
  })
})

describe('nextCount', () => {
  const empty: CountedDay = { mark: null, count: 0 }

  it('goes empty → 1 → 2 → empty on 2 sets: amber below them, green at them', () => {
    const one = nextCount(empty, 2)
    expect(one).toEqual({ mark: 'partial-solid', count: 1 })
    const two = nextCount(one, 2)
    expect(two).toEqual({ mark: 'great-solid', count: 2 })
    expect(nextCount(two, 2)).toEqual(empty)
  })

  it('counts every set of 3 before green', () => {
    let day = empty
    const seen: CountedDay[] = []
    for (let i = 0; i < 4; i++) seen.push((day = nextCount(day, 3)))
    expect(seen).toEqual([
      { mark: 'partial-solid', count: 1 },
      { mark: 'partial-solid', count: 2 },
      { mark: 'great-solid', count: 3 },
      empty,
    ])
  })

  it('empties a day marked without a count, whatever its mark', () => {
    for (const mark of ['great', 'missed-hatch', 'partial-solid'] as Mark[]) {
      expect(nextCount({ mark, count: 0 }, 2)).toEqual(empty)
    }
  })

  it('follows the item’s sets as they are now', () => {
    // Fewer sets since: a count at or above them empties.
    expect(nextCount({ mark: 'partial-solid', count: 2 }, 2)).toEqual(empty)
    expect(nextCount({ mark: 'great-solid', count: 3 }, 2)).toEqual(empty)
    // More sets since: a full count goes on, below the new goal.
    expect(nextCount({ mark: 'great-solid', count: 2 }, 4)).toEqual({
      mark: 'partial-solid',
      count: 3,
    })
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
    countDay(log, c, WEEK, 'dp', 3, 2)
    expect(log[WEEK]!.dp![3]).toBeNull()
    expect(c).toEqual({})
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

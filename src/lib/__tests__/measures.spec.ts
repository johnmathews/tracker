import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { changeFrom, planChanges } from '@/lib/plans'
import { MARKS, type Food, type Mark } from '@/lib/storage'
import {
  countedSets,
  cycleFor,
  dayCounts,
  goalsMet,
  markCounts,
  nextMark,
  prevMark,
  recommendedLeft,
  totalFor,
} from '@/lib/tracker'
import {
  TRACKER_TYPES,
  changedDetails,
  chipText,
  foodDetails,
  type Item,
  type TrackerTypeId,
} from '@/lib/trackerTypes'
import { CROSS, MARK_SYMBOLS, dayMarkLabel, markLook } from '@/components/ui/day-mark'
import { itemHistory, weekCount, weekMet } from '@/lib/history'

// Measures (docs/specs/2026-12-28-measures.md): what a day of a food or a habit records, and which
// days count. fixtures/measures.json holds the API to the same cases.

type Cases = {
  normalise: { name: string; item: object; stored: object }[]
  counted: { name: string; kind: TrackerTypeId; item: Item; sets: number }[]
  counts: {
    name: string
    kind: TrackerTypeId
    marks: (Mark | null)[]
    total: number
    days: boolean[]
  }[]
}
const CASES = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../../fixtures/measures.json'), 'utf8'),
) as Cases

const WATER: Food = {
  id: 'w',
  name: 'Water',
  target: 7,
  measure: 'count',
  perDay: 5,
  unit: 'cups',
}
const VEG: Food = { id: 'w', name: 'Vegetables', target: 2, measure: 'light' }
const FISH: Food = { id: 'w', name: 'Fish', target: 2 }
const _ = null

describe('the shared cases', () => {
  it('starts a habit at every day and a food at three times a week', () => {
    const bare = { id: 's', name: 'Sleep' }
    expect(TRACKER_TYPES.habit.normalise(bare)).toEqual({ ...bare, target: 7 })
    expect(TRACKER_TYPES.food.normalise(bare)).toEqual({ ...bare, target: 3 })
  })

  it.each(CASES.normalise)('stores $name', ({ item, stored }) => {
    for (const kind of ['food', 'habit'] as const) {
      expect(TRACKER_TYPES[kind].normalise(item)).toEqual(stored)
    }
  })

  it.each(CASES.counted)('counts $name', ({ kind, item, sets }) => {
    expect(countedSets(kind, item)).toBe(sets)
  })

  it.each(CASES.counts)('$name', ({ kind, marks, total, days }) => {
    expect(marks.map((m) => markCounts(kind, m))).toEqual(days)
    expect(totalFor(kind, { w: marks }, 'w')).toBe(total)
    expect(dayCounts(kind, [FISH], { w: marks })).toEqual(days.map(Number))
  })
})

describe('what counts (K425)', () => {
  it('meets a food’s goal on green days alone', () => {
    const week = { w: ['great-solid', 'partial-solid', 'missed-solid', _, _, _, _] as Mark[] }
    expect(goalsMet('food', [FISH], week)).toBe(0)
    expect(goalsMet('strength', [FISH], week)).toBe(1)
  })

  it('leaves an answered day out of the days still to do, green or not', () => {
    const left = (marks: (Mark | null)[]) =>
      recommendedLeft('food', VEG, { w: marks }, {}, ['mon', 'wed', 'sat'])
    // Bad on Monday: answered, but it doesn't count, so the others are still to do.
    expect(left(['missed-solid', _, _, _, _, _, _])).toEqual([
      false,
      false,
      true,
      false,
      false,
      true,
      false,
    ])
    expect(left(['great-solid', 'partial-solid', _, _, _, _, _]).some(Boolean)).toBe(true)
    expect(left(['great-solid', 'great-solid', _, _, _, _, _]).some(Boolean)).toBe(false)
  })
})

describe('a press (K424)', () => {
  const steps = (item: Food, from: Mark | null = null) => {
    const cycle = cycleFor('food', 'squiggles', item)
    const seen: (Mark | null)[] = []
    let mark = from
    for (let i = 0; i < 4; i++) seen.push((mark = nextMark(mark, cycle)))
    return seen
  }

  it('steps yes or no: yes, no, empty', () => {
    expect(steps(FISH)).toEqual(['great-solid', 'missed-solid', null, 'great-solid'])
    expect(prevMark('missed-solid', cycleFor('food', 'filled', FISH))).toBe('great-solid')
  })

  it('steps a traffic light: good, in between, bad, empty', () => {
    expect(steps(VEG)).toEqual(['great-solid', 'partial-solid', 'missed-solid', null])
  })

  it('steps a food marked before measures on from its kind', () => {
    expect(steps(FISH, 'great-hatch')[0]).toBe('missed-solid')
    expect(steps(VEG, 'great')[0]).toBe('partial-solid')
    // In between isn't an answer to yes or no: it empties.
    expect(steps(FISH, 'partial-solid')[0]).toBeNull()
  })
})

describe('the box (K424)', () => {
  it('draws yes and no with a tick and a cross, in every mark set', () => {
    for (const set of ['squiggles', 'filled', 'ticks', 'stamped-faces'] as const) {
      expect(markLook(set, 'great', 'yes')).toMatchObject({
        type: 'symbol',
        stamped: true,
        symbol: MARK_SYMBOLS.ticks.great,
      })
      expect(markLook(set, 'missed-solid', 'yes')).toMatchObject({ stamped: true, symbol: CROSS })
    }
  })

  it('draws a traffic light and a count as the colour alone', () => {
    for (const measure of ['light', 'count'] as const) {
      for (const mark of MARKS) {
        expect(markLook('stamped-ticks', mark, measure)).toMatchObject({
          type: 'drawing',
          drawing: 'solid',
        })
      }
    }
  })

  it('never draws the cross on an exercise', () => {
    for (const set of ['ticks', 'stamped-ticks'] as const) {
      const look = markLook(set, 'missed')
      expect(look.type === 'symbol' && look.symbol).toBe(MARK_SYMBOLS.ticks.missed)
    }
  })

  it('says its answer', () => {
    const say = (rest: object) =>
      dayMarkLabel({ name: 'Water', date: 'Monday 28 December', ...rest })
    const base = 'Water, Monday 28 December'
    expect(say({ measure: 'yes', mark: 'great-solid' })).toBe(`${base}, yes`)
    expect(say({ measure: 'yes', mark: 'missed-solid' })).toBe(`${base}, no`)
    expect(say({ measure: 'light', mark: 'great-solid' })).toBe(`${base}, good`)
    expect(say({ measure: 'light', mark: 'partial-solid' })).toBe(`${base}, in between`)
    expect(say({ measure: 'light', mark: 'missed-solid' })).toBe(`${base}, bad`)
    const counted = { measure: 'count', mark: 'partial-solid', count: 3, sets: 5 }
    expect(say({ ...counted, unit: 'cups' })).toBe(`${base}, 3 of 5 cups`)
    expect(say(counted)).toBe(`${base}, 3 of 5`)
    expect(say({ measure: 'count', mark: null })).toBe(base)
  })
})

describe('a count’s target (K424)', () => {
  it('is the chip under the name, with or without a unit', () => {
    expect(foodDetails(WATER)).toEqual(['5 cups a day'])
    expect(foodDetails({ ...WATER, unit: undefined })).toEqual(['5 a day'])
    expect(foodDetails(VEG)).toEqual([])
    expect(foodDetails(FISH)).toEqual([])
  })

  it('can change from a day, which the chip says', () => {
    const { items, days } = changeFrom('food', [WATER], {}, { ...WATER, perDay: 6 }, 2)
    expect(items[0]).toEqual({ ...WATER, perDay: 6 })
    expect(days).toEqual({ '0': { w: { perDay: 5 } }, '1': { w: { perDay: 5 } } })
    expect(planChanges(items, days).w).toEqual([{ from: 2, field: 'perDay', before: 5, after: 6 }])
    const chips = changedDetails('food', WATER, items[0]!, 2)
    expect(chips.map(chipText)).toEqual(['5 → 6 cups a day from Wed'])
  })

  it('is the whole week’s when the measure changes: no earlier day keeps a target of 1', () => {
    for (const kind of ['food', 'habit'] as const) {
      const { items, days } = changeFrom(kind, [FISH], {}, { ...WATER, target: 2 }, 2)
      expect(items[0]).toMatchObject({ measure: 'count', perDay: 5 })
      expect(days).toEqual({})
    }
    // Back to yes or no in a week whose target had changed: the day values go too.
    const split = { '0': { w: { perDay: 4 } } }
    const back = changeFrom('food', [WATER], split, { id: 'w', name: 'Water', target: 7 }, 3)
    expect(back).toEqual({ items: [{ id: 'w', name: 'Water', target: 7 }], days: {} })
  })

  it('keeps a goal changed the same day on its own days', () => {
    const { days } = changeFrom('food', [FISH], {}, { ...WATER, target: 5 }, 2)
    expect(days).toEqual({ '0': { w: { target: 2 } }, '1': { w: { target: 2 } } })
  })
})

describe('Recent weeks (K424, K425)', () => {
  const WEEK = '2026-12-21'
  const history = (item: Food, marks: (Mark | null)[], counts?: number[]) =>
    itemHistory({
      kind: 'food',
      plans: { [WEEK]: [item] },
      log: { [WEEK]: { w: marks } },
      counts: counts ? { [WEEK]: { w: counts } } : {},
      id: 'w',
      week: WEEK,
      currentWeek: WEEK,
      fallback: [],
    })[0]!

  it('counts only green days towards the goal', () => {
    const week = history(FISH, ['great', 'missed-solid', 'partial', _, _, _, _])
    expect(week.measure).toBe('yes')
    expect(weekCount(week)).toBe(1)
    expect(weekMet(week)).toBe(false)
    expect(weekMet(history(FISH, ['great', 'great-solid', _, _, _, _, _]))).toBe(true)
  })

  it('reads a count against each day’s target, with its unit', () => {
    const week = history(
      WATER,
      ['great-solid', 'partial-solid', _, _, _, _, _],
      [5, 2, 0, 0, 0, 0, 0],
    )
    expect(week).toMatchObject({
      measure: 'count',
      unit: 'cups',
      sets: [5, 5, 5, 5, 5, 5, 5],
      counts: [5, 2, 0, 0, 0, 0, 0],
    })
    expect(weekCount(week)).toBe(1)
  })
})

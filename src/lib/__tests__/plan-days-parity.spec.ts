import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { dayItems, type PlanDays } from '@/lib/plans'
import type { Mark } from '@/lib/storage'
import { countedSets, nextCount, weekGoal, type CountedDay } from '@/lib/tracker'
import type { Item, TrackerTypeId } from '@/lib/trackerTypes'

// A week's day values (docs/api.md §3, Day values): the items as they stand on each day, each
// item's week goal, and the sets a day's count is judged by. api/tests/test_parity.py runs the
// same files through `day_items`, `week_goal_of`, `counted_sets`, `counted_mark`, `keep_counted`,
// `set_tick` and `mark_day`.
const FIXTURES = join(import.meta.dirname, '../../../fixtures/plan-days')

type ExpectedItem = {
  goal: number
  countedSets: number[]
  /** The mark each day's count gives; null for no count, or a day that counts no sets. */
  marks: (Mark | null)[]
  /** The counts a write keeps: only on a day whose own item counts sets. */
  kept: number[]
}

type PlanDaysCase = {
  description: string
  kind: TrackerTypeId
  week: string
  /** The week's items: Sunday's values. */
  items: Item[]
  /** Monday's to Saturday's values where they differ; none when left out. */
  days?: PlanDays
  /** Each item's counted sets, Monday first; none when left out. */
  counts: Record<string, number[]>
  expected: { dayItems: Item[][]; items: Record<string, ExpectedItem> }
}

const CASES: [string, PlanDaysCase][] = readdirSync(FIXTURES)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => [f, JSON.parse(readFileSync(join(FIXTURES, f), 'utf8')) as PlanDaysCase])

/** The day after `count` presses from empty on an item with `sets` sets: the app's path. */
function pressed(count: number, sets: number): CountedDay {
  let day: CountedDay = { mark: null, count: 0 }
  for (let i = 0; i < count; i++) day = nextCount(day, sets)
  return day
}

describe('plan-days fixtures', () => {
  it('finds the fixture files', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(10)
    expect(CASES.map(([name]) => name)).toEqual(
      expect.arrayContaining([
        'goal-raised-mid-week.json',
        'goal-lowered-to-zero.json',
        'goal-four-then-two-food.json',
        'sets-raised-mid-week.json',
        'sets-lowered-mid-week.json',
        'change-from-monday.json',
        'none.json',
      ]),
    )
  })

  it.each(CASES)('%s: the items on each day', (_, c) => {
    const days = c.days ?? {}
    expect([0, 1, 2, 3, 4, 5, 6].map((day) => dayItems(c.items, days, day))).toEqual(
      c.expected.dayItems,
    )
  })

  it.each(CASES)('%s: goals and counted sets by the day', (_, c) => {
    const days = c.days ?? {}
    for (const [id, want] of Object.entries(c.expected.items)) {
      const item = c.items.find((it) => it.id === id)!
      expect(weekGoal(item, days)).toBe(want.goal)
      const onDay = [0, 1, 2, 3, 4, 5, 6].map((day) =>
        dayItems(c.items, days, day).find((it) => it.id === id)!,
      )
      const sets = onDay.map((it) => countedSets(c.kind, it))
      expect(sets).toEqual(want.countedSets)
      const counts = c.counts[id] ?? Array<number>(7).fill(0)
      // A day that counts no sets takes no count: its press steps the ordinary marks.
      expect(counts.map((n, day) => (n && sets[day] ? pressed(n, sets[day]!).mark : null))).toEqual(
        want.marks,
      )
      expect(counts.map((n, day) => (sets[day] ? n : 0))).toEqual(want.kept)
    }
  })
})

describe('dayItems', () => {
  const pu: Item = { id: 'pu', name: 'Push Ups', sets: 3, reps: 15, target: 4 }

  it('gives the items themselves on Sunday and in a week with none', () => {
    const items = [pu]
    expect(dayItems(items, { '0': { pu: { reps: 12 } } }, 6)[0]).toBe(pu)
    expect(dayItems(items, {}, 0)[0]).toBe(pu)
  })

  it('never changes the items it is given', () => {
    const items = [pu]
    const monday = dayItems(items, { '0': { pu: { reps: 12 } } }, 0)
    expect(monday[0]).toEqual({ ...pu, reps: 12 })
    expect(pu.reps).toBe(15)
  })
})

describe('weekGoal', () => {
  const sq: Item = { id: 'sq', name: 'Squats', reps: 5, target: 3 }

  it.each([
    [{}, 3],
    [{ '0': { sq: { target: 1 } } }, 3],
    [{ '0': { sq: { target: 0 } }, '1': { sq: { target: 0 } } }, 3],
    [{ '0': { sq: { target: 7 } } }, 4],
  ] as [PlanDays, number][])('counts its days, rounded up: %j gives %i', (days, goal) => {
    expect(weekGoal(sq, days)).toBe(goal)
  })
})

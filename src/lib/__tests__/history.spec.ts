import { describe, expect, it } from 'vitest'
import {
  RECENT_WEEKS,
  itemHistory,
  latestPlanWith,
  metPhrase,
  weekCount,
  weekMet,
  weekMonday,
  type RecentWeek,
} from '@/lib/history'
import type { Plans } from '@/lib/plans'
import type { Log } from '@/lib/storage'
import type { Tracked } from '@/lib/tracker'

const G = 'great'
const P = 'partial'
const M = 'missed'
const _ = null

/** Kettlebell swings, planned from 7 September with a goal of 3; not in the 21 September plan. */
const KS: Tracked = { id: 'ks', name: 'Kettlebell swings', target: 3 }
const PU: Tracked = { id: 'pu', name: 'Push-ups', target: 4 }
const PLANS: Plans<Tracked> = {
  '2026-09-07': [KS, PU],
  '2026-09-21': [PU],
  '2026-09-28': [{ ...KS, target: 2 }, PU],
  '2026-10-12': [{ ...KS, target: 0 }, PU],
  '2026-10-19': [KS, PU],
}
const LOG: Log = {
  '2026-10-26': { ks: [G, _, G, _, _, _, _] },
  '2026-10-19': { ks: [G, _, P, _, G, _, _] },
  '2026-10-12': { ks: [_, G, _, _, M, _, _] },
  '2026-10-05': { ks: [G, _, _, M, _, _, _] },
  '2026-09-28': { ks: [_, G, _, G, _, G, _] },
  // Marks in a week whose plan didn't hold it: the week reads "Not planned", seven empty boxes.
  '2026-09-21': { ks: [G, G, _, _, _, _, _] },
  '2026-09-14': { ks: [G, _, G, _, _, G, _] },
  '2026-09-07': { ks: [_, P, _, _, G, _, _] },
}

function history(id = 'ks', week = '2026-10-26', fallback: Tracked[] = []): RecentWeek[] {
  return itemHistory({
    kind: 'strength',
    plans: PLANS,
    log: LOG,
    id,
    week,
    currentWeek: '2026-10-26',
    fallback,
  })
}

describe('weekMonday', () => {
  it('reads a week key as its local Monday', () => {
    const d = weekMonday('2026-10-19')
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 9, 19, 0])
  })
})

describe('latestPlanWith', () => {
  it('finds the plan of the week itself when it holds the item', () => {
    expect(latestPlanWith(PLANS, 'ks', '2026-09-28')).toEqual({
      week: '2026-09-28',
      item: { ...KS, target: 2 },
    })
    expect(latestPlanWith(PLANS, 'ks', '2026-10-19')).toEqual({ week: '2026-10-19', item: KS })
  })

  it('finds the closest earlier plan holding the item, with earlier and later ones both there', () => {
    // 21 September's plan lacks it; 7 September is the closest before, 28 September is after.
    expect(latestPlanWith(PLANS, 'ks', '2026-09-21')).toEqual({ week: '2026-09-07', item: KS })
    // A week after the last plan: the latest plan before it.
    const removed = { ...PLANS, '2026-10-26': [PU] }
    expect(latestPlanWith(removed, 'ks', '2026-10-26')).toEqual({ week: '2026-10-19', item: KS })
  })

  it('finds the earliest later plan when none at or before the week holds the item', () => {
    expect(latestPlanWith(PLANS, 'ks', '2026-08-31')).toEqual({ week: '2026-09-07', item: KS })
    const late = { '2026-10-05': [PU], '2026-10-12': [KS], '2026-10-19': [KS] }
    expect(latestPlanWith(late, 'ks', '2026-09-28')).toEqual({ week: '2026-10-12', item: KS })
  })

  it('is null for an item no plan holds', () => {
    expect(latestPlanWith(PLANS, 'nope', '2026-10-26')).toBeNull()
    expect(latestPlanWith({}, 'ks', '2026-10-26')).toBeNull()
  })
})

describe('itemHistory', () => {
  it('gives eight weeks ending with the opened week, newest first', () => {
    const weeks = history()
    expect(RECENT_WEEKS).toBe(8)
    expect(weeks.map((w) => w.week)).toEqual([
      '2026-10-26',
      '2026-10-19',
      '2026-10-12',
      '2026-10-05',
      '2026-09-28',
      '2026-09-21',
      '2026-09-14',
      '2026-09-07',
    ])
    expect(weeks.map((w) => w.current)).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
    ])
    expect(weeks[1]!.monday.getDate()).toBe(19)
  })

  it('takes each week’s marks from the log and its goal from the plan it shows', () => {
    const weeks = history()
    // 26 October carries 19 October's plan forward; 5 October carries 28 September's.
    expect(weeks.map((w) => w.goal)).toEqual([3, 3, 0, 2, 2, null, 3, 3])
    expect(weeks[0]!.marks).toEqual([G, _, G, _, _, _, _])
    expect(weeks[2]!.marks).toEqual([_, G, _, _, M, _, _])
    // Not in that week's plan: no goal and seven empty boxes, whatever the log holds.
    expect(weeks[5]!.marks).toEqual([_, _, _, _, _, _, _])
  })

  it('carries a week’s counted sets and the sets they read against, from its plan (K198)', () => {
    const plans: Plans<Tracked> = {
      '2026-10-12': [{ ...PU, sets: 2 } as Tracked],
      '2026-10-19': [{ ...PU, sets: 3 } as Tracked],
    }
    const log: Log = {
      '2026-10-26': { pu: ['great-solid', _, _, _, _, _, _] },
      '2026-10-19': { pu: ['partial-solid', _, 'great', _, _, _, _] },
      '2026-10-12': { pu: [G, _, _, _, _, _, _] },
    }
    const weeks = itemHistory({
      kind: 'strength',
      plans,
      log,
      // A count on an empty day (Tuesday) is not drawn.
      counts: {
        '2026-10-26': { pu: [3, 0, 0, 0, 0, 0, 0] },
        '2026-10-19': { pu: [2, 1, 0, 0, 0, 0, 0], ks: [1, 0, 0, 0, 0, 0, 0] },
      },
      id: 'pu',
      week: '2026-10-26',
      currentWeek: '2026-10-26',
      fallback: [],
    })
    // 26 October carries 19 October's plan forward, so its count reads against 3 sets.
    expect(weeks[0]).toMatchObject({ counts: [3, 0, 0, 0, 0, 0, 0], sets: [3, 3, 3, 3, 3, 3, 3] })
    expect(weeks[1]).toMatchObject({ counts: [2, 0, 0, 0, 0, 0, 0], sets: [3, 3, 3, 3, 3, 3, 3] })
    // A week with no count carries neither.
    expect(weeks[2]).not.toHaveProperty('counts')
    expect(weeks[2]).not.toHaveProperty('sets')
  })

  it('takes a week’s goal from its days’ goals, and a carried week’s from its item (D3)', () => {
    const plans: Plans<Tracked> = { '2026-10-19': [{ ...PU, target: 5 }] }
    // No goal on Monday and Tuesday, 5 from Wednesday: (0 + 0 + 5 × 5) / 7 is 3.6, so 4.
    const days = { '2026-10-19': { '0': { pu: { target: 0 } }, '1': { pu: { target: 0 } } } }
    const log: Log = {
      '2026-10-26': { pu: [G, G, G, G, _, _, _] },
      '2026-10-19': { pu: [_, _, G, G, G, G, _] },
    }
    const weeks = itemHistory({
      kind: 'strength',
      plans,
      log,
      days,
      id: 'pu',
      week: '2026-10-26',
      currentWeek: '2026-10-26',
      fallback: [],
    })
    // 26 October carries 19 October's plan with Sunday's goal all week; 19 October counts its days.
    expect(weeks.map((w) => w.goal)).toEqual([5, 4])
    expect(weeks.map(weekMet)).toEqual([false, true])
  })

  it('reads each day’s count against that day’s sets, from its week’s own day values (D6)', () => {
    const plans: Plans<Tracked> = { '2026-10-19': [{ ...PU, sets: 3 } as Tracked] }
    // 2 sets on Monday and Tuesday, 3 from Wednesday.
    const days = { '2026-10-19': { '0': { pu: { sets: 2 } }, '1': { pu: { sets: 2 } } } }
    const weeks = itemHistory({
      kind: 'strength',
      plans,
      log: {
        '2026-10-26': { pu: ['partial-solid', _, _, _, _, _, _] },
        '2026-10-19': { pu: ['great-solid', _, 'great-solid', _, _, _, _] },
      },
      counts: {
        '2026-10-26': { pu: [2, 0, 0, 0, 0, 0, 0] },
        '2026-10-19': { pu: [2, 0, 3, 0, 0, 0, 0] },
      },
      days,
      id: 'pu',
      week: '2026-10-26',
      currentWeek: '2026-10-26',
      fallback: [],
    })
    // 26 October carries Sunday's 3 sets all week.
    expect(weeks[0]!.sets).toEqual([3, 3, 3, 3, 3, 3, 3])
    expect(weeks[1]!.sets).toEqual([2, 2, 3, 3, 3, 3, 3])
  })

  it('marks a run’s counted week as days of recovery, and a week of reps not (K240)', () => {
    const run = { id: 'rn', name: 'Run', measure: 'run', reps: 0, target: 3 } as Tracked
    const weeks = itemHistory({
      kind: 'strength',
      plans: { '2026-10-19': [run] },
      log: { '2026-10-19': { rn: ['great-solid', _, 'great-solid', 'great-solid', _, _, _] } },
      counts: { '2026-10-19': { rn: [1, 0, 4, 9, 0, 0, 0] } },
      id: 'rn',
      week: '2026-10-19',
      currentWeek: '2026-10-19',
      fallback: [],
    })
    expect(weeks[0]).toMatchObject({
      counts: [1, 0, 4, 0, 0, 0, 0],
      sets: [0, 0, 0, 0, 0, 0, 0],
      recovery: true,
    })
    const reps = itemHistory({
      kind: 'strength',
      plans: { '2026-10-19': [{ ...PU, sets: 2 } as Tracked] },
      log: { '2026-10-19': { pu: ['great-solid', _, _, _, _, _, _] } },
      counts: { '2026-10-19': { pu: [2, 0, 0, 0, 0, 0, 0] } },
      id: 'pu',
      week: '2026-10-19',
      currentWeek: '2026-10-19',
      fallback: [],
    })
    expect(reps[0]).not.toHaveProperty('recovery')
  })

  it('shows a week with no log as seven empty boxes', () => {
    const weeks = itemHistory({
      kind: 'strength',
      plans: PLANS,
      log: {},
      id: 'pu',
      week: '2026-10-19',
      currentWeek: '2026-10-26',
      fallback: [],
    })
    expect(weeks[0]!.marks).toEqual([_, _, _, _, _, _, _])
    expect(weeks[0]!.current).toBe(false)
  })

  it('shows only the weeks since the item first appeared in a plan', () => {
    const plans = { '2026-10-12': [PU], '2026-10-19': [KS, PU] }
    const weeks = itemHistory({
      kind: 'strength',
      plans,
      log: LOG,
      id: 'ks',
      week: '2026-10-26',
      currentWeek: '2026-10-26',
      fallback: [],
    })
    expect(weeks.map((w) => w.week)).toEqual(['2026-10-26', '2026-10-19'])
  })

  it('reads the default plan when no week has a plan of its own', () => {
    const weeks = itemHistory({
      kind: 'strength',
      plans: {},
      log: {},
      id: 'pu',
      week: '2026-10-26',
      currentWeek: '2026-10-26',
      fallback: [PU],
    })
    expect(weeks).toHaveLength(8)
    expect(weeks.every((w) => w.goal === 4)).toBe(true)
  })
})

describe('a week’s count and whether it met its goal', () => {
  it('counts every kind of mark, and meets a goal above 0 that the count reaches', () => {
    const [now, w19, w12, w05, , w21] = history()
    expect([now, w19, w12, w05, w21].map((w) => weekCount(w!))).toEqual([2, 3, 2, 2, 0])
    expect(weekMet(now!)).toBe(false)
    expect(weekMet(w19!)).toBe(true)
    // A goal of 0 is never met; a week not planned isn't either.
    expect(weekMet(w12!)).toBe(false)
    expect(weekMet(w05!)).toBe(true)
    expect(weekMet(w21!)).toBe(false)
  })
})

describe('metPhrase', () => {
  it('says how many of the weeks shown met their goal, in words', () => {
    expect(metPhrase(history())).toBe('four of the last eight weeks')
  })

  it('is null when no week met its goal, or only one week shows', () => {
    const weeks = history()
    expect(metPhrase(weeks.filter((w) => !weekMet(w)))).toBeNull()
    expect(metPhrase(weeks.slice(1, 2))).toBeNull()
    expect(metPhrase(weeks.slice(0, 2))).toBe('one of the last two weeks')
  })
})

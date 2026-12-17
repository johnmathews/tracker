import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  changeFrom,
  copyPlan,
  dayItems,
  detailsSource,
  normalisePlanDays,
  normalisePlanDaysByWeek,
  planChanges,
  planSource,
  type PlanDays,
} from '@/lib/plans'
import type { Item, TrackerTypeId } from '@/lib/trackerTypes'

/** The shared plan-days cases (fixtures/plan-days/), whose day values are as the API stores them. */
type PlanDaysCase = { kind: TrackerTypeId; items: Item[]; days?: PlanDays }
const PLAN_DAYS_DIR = join(import.meta.dirname, '../../../fixtures/plan-days')
const PLAN_DAYS: [string, PlanDaysCase][] = readdirSync(PLAN_DAYS_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => [f, JSON.parse(readFileSync(join(PLAN_DAYS_DIR, f), 'utf8')) as PlanDaysCase])

describe('planSource', () => {
  const plans = { '2026-10-05': [], '2026-10-19': [] }

  it('uses the week’s own plan when it has one', () => {
    expect(planSource(plans, '2026-10-19')).toBe('2026-10-19')
  })

  it('carries the latest earlier plan forward', () => {
    expect(planSource(plans, '2026-10-12')).toBe('2026-10-05')
    expect(planSource(plans, '2026-11-30')).toBe('2026-10-19')
  })

  it('uses the earliest plan for weeks before any plan, and null with none', () => {
    expect(planSource(plans, '2026-09-28')).toBe('2026-10-05')
    expect(planSource({}, '2026-10-19')).toBeNull()
  })
})

describe('detailsSource (D2)', () => {
  const rows = { '2026-10-05': { notes: 'A' }, '2026-10-19': {} }

  it('uses the week’s own row, a cleared one included', () => {
    expect(detailsSource(rows, '2026-10-05')).toBe('2026-10-05')
    // `{}` is a week cleared on purpose: it doesn't fall through to 5 October.
    expect(detailsSource(rows, '2026-10-19')).toBe('2026-10-19')
  })

  it('carries the latest earlier row forward, never a later one', () => {
    expect(detailsSource(rows, '2026-10-12')).toBe('2026-10-05')
    expect(detailsSource(rows, '2026-11-30')).toBe('2026-10-19')
  })

  it('uses the earliest row for weeks before every row, and null with none', () => {
    expect(detailsSource(rows, '2026-09-28')).toBe('2026-10-05')
    expect(detailsSource({}, '2026-10-19')).toBeNull()
  })
})

describe('copyPlan', () => {
  it('copies each item so edits stay in the copy', () => {
    const items = [{ id: 'a', target: 3 }]
    const copy = copyPlan(items)
    copy[0]!.target = 5
    expect(items[0]!.target).toBe(3)
  })
})

// Day values (docs/api.md §3, Day values; docs/architecture.md §2): Push Ups as the plan-days
// fixtures have it, 3 × 15 on Sunday.
const PU = { id: 'pu', name: 'Push Ups', sets: 3, reps: 15, target: 4 }
const SQ = { id: 'sq', name: 'Squats', sets: 3, reps: 5, weight: 60, target: 3 }

describe('normalisePlanDays', () => {
  it('reads each day’s values against the week’s items, as the API’s normalise_plan_days', () => {
    const raw = {
      '1': { pu: { reps: 12 } },
      '0': { sq: { weight: 62.345, name: 'Back squat' }, pu: { reps: 12 }, bench: { reps: 3 } },
      '2': { pu: { reps: 15, perSide: false } },
      '5': { pu: { reps: '12', perSide: 1, sets: 11.5, weight: true } },
      '6': { pu: { reps: 12 } },
      x: { pu: { reps: 12 } },
    }
    // Monday first, each day's items in the plan's order; a value equal to the item's drops, and
    // so does a day left with none; a name, an unknown item, Sunday and a wrong type drop too.
    expect(normalisePlanDays('strength', [PU, SQ], raw)).toEqual({
      '0': { pu: { reps: 12 }, sq: { weight: 62.35 } },
      '1': { pu: { reps: 12 } },
      '5': { pu: { sets: 12 } },
    })
    expect(Object.keys(normalisePlanDays('strength', [PU, SQ], raw)['0']!)).toEqual(['pu', 'sq'])
  })

  it('reads a day by the kind’s fields and rules: no weight on mobility, no reps on a run', () => {
    const hold = { id: 'hs', name: 'Hamstring', sets: 2, reps: 0, duration: 30, target: 3 }
    expect(
      normalisePlanDays('mobility', [hold], { '0': { hs: { weight: 10, duration: 45 } } }),
    ).toEqual({ '0': { hs: { duration: 45 } } })
    const run = { id: 'rn', name: 'Run', measure: 'run', reps: 0, target: 2 }
    expect(normalisePlanDays('strength', [run], { '2': { rn: { reps: 10, target: 1 } } })).toEqual({
      '2': { rn: { target: 1 } },
    })
    const veg = { id: 'veg', name: 'Vegetables', target: 7 }
    expect(normalisePlanDays('food', [veg], { '0': { veg: { target: 5.4, reps: 2 } } })).toEqual({
      '0': { veg: { target: 5 } },
    })
  })

  it('reads anything but an object as none, and never names the prototype', () => {
    expect(normalisePlanDays('strength', [PU], null)).toEqual({})
    expect(normalisePlanDays('strength', [PU], [{ '0': {} }])).toEqual({})
    expect(normalisePlanDays('strength', [PU], { '0': 'no' })).toEqual({})
    const proto = JSON.parse('{"0": {"__proto__": {"reps": 1}, "pu": {"__proto__": 1}}}') as unknown
    const evil = { id: '__proto__', name: 'Evil', reps: 3, target: 1 }
    expect(normalisePlanDays('strength', [PU, evil], proto)).toEqual({})
  })

  it.each(PLAN_DAYS)('%s: keeps the shared cases’ day values as they are', (_, c) => {
    const days = c.days ?? {}
    expect(normalisePlanDays(c.kind, c.items, days)).toEqual(days)
  })
})

describe('normalisePlanDaysByWeek', () => {
  it('reads each week against its own plan, and drops a week without one or with none', () => {
    const plans = { '2026-12-14': [PU], '2026-12-21': [PU] }
    const raw = {
      '2026-12-14': { '0': { pu: { reps: 12 } } },
      '2026-12-21': { '0': { pu: { reps: 15 } } },
      '2026-12-28': { '0': { pu: { reps: 12 } } },
    }
    expect(normalisePlanDaysByWeek('strength', plans, raw)).toEqual({
      '2026-12-14': { '0': { pu: { reps: 12 } } },
    })
    expect(normalisePlanDaysByWeek('strength', plans, 'no')).toEqual({})
  })
})

describe('changeFrom (D5)', () => {
  it('counts 12 → 15 from Wednesday: Monday and Tuesday keep 12, Wednesday to Sunday get 15', () => {
    expect(changeFrom('strength', [{ ...PU, reps: 12 }], {}, PU, 2)).toEqual({
      items: [PU],
      days: { '0': { pu: { reps: 12 } }, '1': { pu: { reps: 12 } } },
    })
    // The same values again change nothing.
    expect(changeFrom('strength', [PU], {}, { ...PU }, 2)).toEqual({ items: [PU], days: {} })
  })

  it('changes the whole week from Monday, clearing that field’s day values', () => {
    const days = { '0': { pu: { reps: 12 } }, '1': { pu: { reps: 12 } } }
    expect(changeFrom('strength', [PU], days, { ...PU, reps: 20 }, 0)).toEqual({
      items: [{ ...PU, reps: 20 }],
      days: {},
    })
  })

  it('moves only the fields that changed: a field split on other days stays split', () => {
    const days = { '0': { pu: { reps: 12 } }, '1': { pu: { reps: 12 } } }
    // The item as it stands on Monday, its sets raised: Monday's reps are still 12.
    const monday = { ...PU, sets: 4, reps: 12 }
    expect(changeFrom('strength', [PU], days, monday, 0)).toEqual({
      items: [{ ...PU, sets: 4 }],
      days,
    })
    // From Thursday: Monday to Wednesday keep 3 sets, Monday and Tuesday their 12 reps.
    expect(changeFrom('strength', [PU], days, { ...PU, sets: 4 }, 3)).toEqual({
      items: [{ ...PU, sets: 4 }],
      days: {
        '0': { pu: { sets: 3, reps: 12 } },
        '1': { pu: { sets: 3, reps: 12 } },
        '2': { pu: { sets: 3 } },
      },
    })
  })

  it('sets every day from its own on: a change from Tuesday replaces Wednesday’s too', () => {
    const days = { '0': { pu: { reps: 12 } }, '1': { pu: { reps: 12 } } }
    // Tuesday's item reads 12 reps; 13 from Tuesday reaches Sunday, so Monday alone keeps 12.
    expect(changeFrom('strength', [PU], days, { ...PU, reps: 13 }, 1)).toEqual({
      items: [{ ...PU, reps: 13 }],
      days: { '0': { pu: { reps: 12 } } },
    })
  })

  it('changes only Sunday from Sunday, and the name, group and measure for the whole week', () => {
    expect(changeFrom('strength', [PU], {}, { ...PU, reps: 20 }, 6).days).toEqual(
      Object.fromEntries(['0', '1', '2', '3', '4', '5'].map((d) => [d, { pu: { reps: 15 } }])),
    )
    const renamed = changeFrom('strength', [PU], {}, { ...PU, name: 'Press-ups' }, 2)
    expect(renamed).toEqual({ items: [{ ...PU, name: 'Press-ups' }], days: {} })
    const steps = { ...PU, measure: 'steps' as const }
    expect(changeFrom('strength', [PU], {}, steps, 3)).toEqual({ items: [steps], days: {} })
  })

  it('keeps reps or time on each day, never both, when an exercise turns timed', () => {
    const timed = { id: 'pu', name: 'Push Ups', sets: 3, reps: 0, duration: 30, target: 4 }
    const { items, days } = changeFrom('strength', [PU], {}, timed, 2)
    expect(items).toEqual([timed])
    expect(days['0']).toEqual({ pu: { reps: 15, duration: 0 } })
    const monday = dayItems(items, days, 0)[0]!
    expect(monday).toEqual(PU)
  })

  it('moves reps and time together: more reps from Wednesday on a week timed from Friday is never both', () => {
    // Found by W6: 12 reps to Thursday, held 30 s from Friday, then 15 reps from Wednesday.
    const timed = { id: 'pu', name: 'Push Ups', sets: 3, reps: 0, duration: 30, target: 4 }
    const toThursday = Object.fromEntries(
      ['0', '1', '2', '3'].map((d) => [d, { pu: { reps: 12, duration: 0 } }]),
    )
    const wednesday = { ...dayItems([timed], toThursday, 2)[0]!, reps: 15 }
    const { items, days } = changeFrom('strength', [timed], toThursday, wednesday, 2)
    const week = [0, 1, 2, 3, 4, 5, 6].map((d) => {
      const it = dayItems(items, days, d)[0]! as { reps?: number; duration?: number }
      return [it.reps ?? 0, it.duration ?? 0]
    })
    expect(week).toEqual([
      [12, 0],
      [12, 0],
      [15, 0],
      [15, 0],
      [15, 0],
      [15, 0],
      [15, 0],
    ])
  })

  it('counts a goal from a day, and leaves the other items’ day values alone', () => {
    const days = { '0': { sq: { weight: 55 } } }
    expect(changeFrom('strength', [PU, SQ], days, { ...PU, target: 6 }, 3)).toEqual({
      items: [{ ...PU, target: 6 }, SQ],
      days: {
        '0': { pu: { target: 4 }, sq: { weight: 55 } },
        '1': { pu: { target: 4 } },
        '2': { pu: { target: 4 } },
      },
    })
  })

  it('changes neither the items nor the day values it is given', () => {
    const items = [PU]
    const days = { '0': { pu: { reps: 12 } } }
    const out = changeFrom('strength', items, days, { ...PU, reps: 20 }, 3)
    out.items[0]!.reps = 99
    out.days['0']!.pu!.reps = 99
    expect(items).toEqual([PU])
    expect(days).toEqual({ '0': { pu: { reps: 12 } } })
  })

  it('leaves the week as it is for an item it doesn’t have', () => {
    expect(changeFrom('strength', [PU], {}, { ...SQ }, 2)).toEqual({ items: [PU], days: {} })
  })
})

describe('planChanges (K287, K288)', () => {
  it('lists each change in the week: the day it counts from, the field, before and after', () => {
    const days = { '0': { pu: { sets: 2, reps: 12 } }, '1': { pu: { sets: 2, reps: 12 } } }
    expect(planChanges([PU], days)).toEqual({
      pu: [
        { from: 2, field: 'sets', before: 2, after: 3 },
        { from: 2, field: 'reps', before: 12, after: 15 },
      ],
    })
  })

  it('lists changes on different days in day order, and a goal and each side too', () => {
    const days = {
      '0': { pu: { reps: 10, target: 3 } },
      '1': { pu: { reps: 12, target: 3 } },
      '2': { pu: { reps: 12, perSide: true } },
    }
    expect(planChanges([PU, SQ], days)).toEqual({
      pu: [
        { from: 1, field: 'reps', before: 10, after: 12 },
        { from: 2, field: 'perSide', before: false, after: true },
        { from: 2, field: 'target', before: 3, after: 4 },
        { from: 3, field: 'reps', before: 12, after: 15 },
        { from: 3, field: 'perSide', before: true, after: false },
      ],
    })
  })

  it('lists nothing for a week with no day values', () => {
    expect(planChanges([PU, SQ], {})).toEqual({})
  })
})

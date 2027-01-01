import { describe, expect, it } from 'vitest'
import { addDays, dateKey, fromKey } from '@/lib/dates'
import { listsOn, type ProgrammeOrder } from '@/lib/programmeOrder'
import {
  missedText,
  plannedDay,
  todayStanding,
  type Activity,
  type ActivityWeek,
} from '@/lib/today'
import type { Mark, Weekday } from '@/lib/storage'
import { fridayOrder } from './orderCase'

/*
 * The days around John's Friday (orderCase.ts): Mon 21 to Sun 27 Dec, Mon 28 Dec to Sun 3 Jan, and
 * the week after.
 */
const MON = '2026-12-28'
const TUE = '2026-12-29'
const WED = '2026-12-30'
const THU = '2026-12-31'
const FRI = '2027-01-01'
const SAT = '2027-01-02'
const SUN = '2027-01-03'
const NEXT_MON = '2027-01-04'
const LAST_WED = '2026-12-23'
const LAST_FRI = '2026-12-25'
const LAST_SAT = '2026-12-26'

type Options = {
  tracker?: string
  id?: string
  kind?: Activity['kind']
  days?: Weekday[]
  target?: number
  /** The days with a mark: great, or the one given. */
  marks?: (string | [string, Mark])[]
  rest?: string[]
  off?: string[]
  order?: ProgrammeOrder | null
  /** Changes to one week, by its Monday; null for one that doesn't plan it. */
  weeks?: Record<string, Partial<ActivityWeek> | null>
}

/** An activity outside the order, twice a week, on no days, unless the options say otherwise. */
function activity(o: Options = {}): Activity {
  const id = o.id ?? 'pu'
  const onDays = (monday: string, keys: string[]) =>
    Array.from({ length: 7 }, (_, i) => keys.includes(dateKey(addDays(fromKey(monday), i))))
  const marks = new Map((o.marks ?? []).map((m) => (Array.isArray(m) ? m : [m, 'great' as Mark])))
  return {
    tracker: o.tracker ?? 's',
    id,
    kind: o.kind ?? 'strength',
    order: o.order ?? null,
    weekOf: (monday) => {
      if (o.weeks?.[monday] === null) return null
      const keys = Array.from({ length: 7 }, (_, i) => dateKey(addDays(fromKey(monday), i)))
      return {
        item: { id, name: 'Push-ups', target: o.target ?? 2 },
        days: {},
        log: { [id]: keys.map((key) => marks.get(key) ?? null) },
        rest: onDays(monday, o.rest ?? []),
        recommended: o.days ?? [],
        off: (['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const).filter(
          (_, i) => onDays(monday, o.off ?? [])[i],
        ),
        ...o.weeks?.[monday],
      }
    },
  }
}

const standing = (o: Options = {}, today = FRI) =>
  todayStanding(activity(o), today, o.order ? listsOn(o.order, today) : null)
const PLANNED = { list: 'planned' }
const TOMORROW = { list: 'tomorrow' }
const missed = (day: string) => ({ list: 'missed', day })

describe('a planned day (K518)', () => {
  it('is a recommended weekday: past, marked or after the goal is met', () => {
    const a = activity({ days: ['mon', 'fri', 'sat'], marks: [MON, TUE, WED] })
    expect([MON, FRI, SAT].map((day) => plannedDay(a, day))).toEqual([true, true, true])
    expect([TUE, SUN].map((day) => plannedDay(a, day))).toEqual([false, false])
  })

  it('is none on a rest day, a day the programme isn’t running, or in a week without a goal', () => {
    const a = activity({ days: ['mon', 'fri', 'sat'], rest: [FRI], off: [SAT] })
    expect([MON, FRI, SAT].map((day) => plannedDay(a, day))).toEqual([true, false, false])
    expect(plannedDay(activity({ days: ['fri'], target: 0 }), FRI)).toBe(false)
    expect(plannedDay(activity({ days: ['fri'], weeks: { [MON]: null } }), FRI)).toBe(false)
  })

  it('is the order’s day for an activity in it, whatever its recommended days', () => {
    const order = fridayOrder()
    const squat = activity({ order, tracker: 'k', id: 'squat', days: ['thu'], marks: [TUE] })
    expect([THU, FRI].map((day) => plannedDay(squat, day))).toEqual([false, true])
    const swing = activity({ order, tracker: 'k', id: 'swing', days: ['mon', 'thu'] })
    expect([MON, TUE, WED, FRI, NEXT_MON].map((day) => plannedDay(swing, day))).toEqual([
      true,
      true,
      false,
      true,
      true,
    ])
  })

  it('is none on the order’s day either when that day is a rest day or off', () => {
    const swing = { order: fridayOrder(), tracker: 'k', id: 'swing' }
    expect(plannedDay(activity({ ...swing, rest: [TUE] }), TUE)).toBe(false)
    expect(plannedDay(activity({ ...swing, off: [FRI] }), FRI)).toBe(false)
  })

  it('is a recommended weekday before the order began, and outside it', () => {
    const order = fridayOrder()
    const swing = activity({ order, tracker: 'k', id: 'swing', days: ['wed'] })
    expect([LAST_WED, WED].map((day) => plannedDay(swing, day))).toEqual([true, false])
    const run = activity({ order, tracker: 'b', id: 'run', days: ['thu', 'sat'] })
    expect([THU, FRI, SAT].map((day) => plannedDay(run, day))).toEqual([true, false, true])
  })
})

describe('the first list (K517)', () => {
  it('has a recommended day whose goal the other days don’t meet', () => {
    expect(standing({ days: ['fri'] })).toEqual(PLANNED)
    expect(standing({ days: ['fri'], marks: [MON] })).toEqual(PLANNED)
    expect(standing({ days: ['fri'], marks: [MON, TUE] })).toBeNull()
  })

  it('has an activity with no days until the other days meet its goal', () => {
    expect(standing()).toEqual(PLANNED)
    expect(standing({ marks: [MON, TUE] })).toBeNull()
  })

  it('has a food and a habit with no days every day, its goal met or not', () => {
    for (const kind of ['food', 'habit'] as const)
      expect([kind, standing({ kind, marks: [MON, TUE, WED] })]).toEqual([kind, PLANNED])
    // One with days keeps to them.
    expect(standing({ kind: 'food', days: ['mon'], marks: [MON] })).toBeNull()
  })

  it('has the order’s session of the day, without what was done before it', () => {
    const order = fridayOrder()
    for (const id of ['swing', 'clean'])
      expect([id, standing({ order, tracker: 'k', id, days: ['mon'] })]).toEqual([id, PLANNED])
    expect(standing({ order, tracker: 'k', id: 'squat', days: ['fri'], marks: [TUE] })).toBeNull()
    // Recommended today, and the order has it on another day.
    expect(standing({ order, tracker: 'b', id: 'push', days: ['fri'], marks: [THU] })).toBeNull()
  })

  it('has nothing with a goal of 0, on a rest day or on a day it isn’t running', () => {
    for (const days of [[], ['fri']] as Weekday[][]) {
      expect(standing({ days, target: 0 })).toBeNull()
      expect(standing({ days, rest: [FRI] })).toBeNull()
      expect(standing({ days, off: [FRI] })).toBeNull()
    }
    expect(standing({ kind: 'food', rest: [FRI] })).toBeNull()
    const swing = { order: fridayOrder(), tracker: 'k', id: 'swing' }
    expect(standing({ ...swing, rest: [FRI] })).toBeNull()
    expect(standing({ ...swing, off: [FRI] })).toBeNull()
  })

  it('reads the week’s goal from its days when the plan changed on one (D3)', () => {
    // Three until Wednesday, then none: 6 over 7 days is a goal of 1.
    const item = { id: 'pu', name: 'Push-ups', target: 0 }
    const days = { '0': { pu: { target: 3 } }, '1': { pu: { target: 3 } } }
    expect(standing({ weeks: { [MON]: { item, days } } })).toEqual(PLANNED)
  })
})

describe('missed in the last 7 days (K517)', () => {
  it('is a recommended day that went by with the week’s goal not met', () => {
    expect(standing({ days: ['wed'] })).toEqual(missed(WED))
    expect(standing({ days: ['wed'], marks: [MON] })).toEqual(missed(WED))
    expect(standing({ days: ['wed'], marks: [MON, TUE] })).toBeNull()
  })

  it('names the last one, and any later mark up to yesterday clears it', () => {
    expect(standing({ days: ['mon', 'wed'] })).toEqual(missed(WED))
    for (const mark of ['great', 'partial', 'missed'] as const)
      expect([mark, standing({ days: ['mon'], marks: [[THU, mark]] })]).toEqual([mark, null])
    // Done on the day itself, so an earlier miss is cleared too.
    expect(standing({ days: ['mon', 'wed'], marks: [WED], target: 3 })).toBeNull()
    // Missed again after the mark.
    expect(standing({ days: ['mon', 'wed'], marks: [TUE], target: 3 })).toEqual(missed(WED))
  })

  it('still has Saturday on Monday, by last week’s goal and marks', () => {
    expect(standing({ days: ['sat'] }, NEXT_MON)).toEqual(missed(SAT))
    expect(standing({ days: ['sat'], marks: [MON, TUE] }, NEXT_MON)).toBeNull()
    expect(standing({ days: ['sat'], marks: [SUN] }, NEXT_MON)).toBeNull()
  })

  it('goes back 7 days and no more', () => {
    // Saturday 2 January isn't recommended in the week on show, so only the week before's counts.
    const only = { weeks: { [MON]: { recommended: ['sun' as const] } } }
    expect(standing({ ...only, days: ['fri'] })).toEqual(missed(LAST_FRI))
    expect(standing({ ...only, days: ['wed'] })).toBeNull()
    expect(standing({ ...only, days: ['sat'] })).toEqual(missed(LAST_SAT))
  })

  it('leaves out a rest day, a day it wasn’t running and a week that didn’t plan it', () => {
    expect(standing({ days: ['wed'], rest: [WED] })).toBeNull()
    expect(standing({ days: ['wed'], off: [WED] })).toBeNull()
    expect(standing({ days: ['sat'], weeks: { [MON]: null } }, NEXT_MON)).toBeNull()
  })

  it('has what the order says was left out, with its day, until a mark since clears it', () => {
    const order = fridayOrder()
    expect(standing({ order, tracker: 'k', id: 'getup', marks: [MON] })).toEqual(missed(TUE))
    expect(standing({ order, tracker: 'b', id: 'shin' })).toEqual(missed(THU))
    // Marked on this device, and the server hasn't worked the order out again.
    expect(standing({ order, tracker: 'k', id: 'getup', marks: [WED] })).toBeNull()
  })

  it('takes no miss from the recommended days of an activity the order plans', () => {
    const order = fridayOrder()
    expect(standing({ order, tracker: 'k', id: 'squat', days: ['thu'] })).toBeNull()
    expect(standing({ order, tracker: 'b', id: 'push', days: ['wed'] })).toBeNull()
  })

  it('is never an activity in the first list', () => {
    expect(standing({ days: ['wed', 'fri'] })).toEqual(PLANNED)
  })
})

describe('tomorrow (K517)', () => {
  it('is the order’s next session, and what is recommended that day', () => {
    const order = fridayOrder()
    expect(standing({ order, tracker: 'h', id: 'in', marks: [THU] })).toEqual(TOMORROW)
    expect(standing({ days: ['sat'], marks: [MON] })).toEqual(TOMORROW)
    expect(standing({ days: ['sun'], marks: [MON] })).toBeNull()
  })

  it('reads next week on a Sunday', () => {
    expect(standing({ days: ['mon'], marks: [MON] }, SUN)).toEqual(TOMORROW)
    const gone = { [NEXT_MON]: null }
    expect(standing({ days: ['mon'], marks: [MON], weeks: gone }, SUN)).toBeNull()
  })

  it('leaves out a goal met before then, a rest day and a day it isn’t running', () => {
    expect(standing({ days: ['sat'], marks: [MON, TUE] })).toBeNull()
    expect(standing({ days: ['sat'], marks: [MON], rest: [SAT] })).toBeNull()
    expect(standing({ days: ['sat'], marks: [MON], off: [SAT] })).toBeNull()
  })
})

describe('a mark made today', () => {
  it('moves no activity to another list, or off one', () => {
    const order = fridayOrder()
    const cases: Options[] = [
      { days: ['fri'], marks: [MON] },
      { marks: [MON] },
      { kind: 'food' },
      { days: ['wed'], marks: [MON] },
      { days: ['sat'], marks: [MON] },
      { order, tracker: 'k', id: 'swing' },
      { order, tracker: 'k', id: 'getup' },
      { order, tracker: 'h', id: 'in' },
    ]
    for (const o of cases) {
      const before = standing(o)
      expect(before).not.toBeNull()
      for (const mark of ['great', 'missed'] as const)
        expect(standing({ ...o, marks: [...(o.marks ?? []), [FRI, mark]] })).toEqual(before)
    }
  })
})

describe('offline past midnight', () => {
  it('lists the new day’s session from the days ahead', () => {
    const order = fridayOrder()
    expect(standing({ order, tracker: 'h', id: 'in' }, SAT)).toEqual(PLANNED)
    expect(standing({ order, tracker: 'k', id: 'getup' }, SAT)).toEqual(missed(TUE))
    // The swing was Friday's, and Sunday is a rest day.
    expect(standing({ order, tracker: 'k', id: 'swing', marks: [FRI] }, SAT)).toBeNull()
  })
})

describe('the words (voice)', () => {
  it('names the day that was missed, and says nothing in another list', () => {
    expect(missedText({ list: 'missed', day: TUE }, '2027-01-04')).toBe('Planned for Tue')
    // Seven days ago has today's name.
    expect(missedText({ list: 'missed', day: TUE }, '2027-01-05')).toBe('Planned for last Tue')
    expect(missedText({ list: 'planned' }, TUE)).toBe('')
    expect(missedText({ list: 'tomorrow' }, TUE)).toBe('')
  })
})

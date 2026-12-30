import type { PlanDays } from '@/lib/plans'
import { WEEKDAYS, type Weekday } from '@/lib/storage'
import { DAY_NAMES } from '@/lib/dates'
import {
  goalMet,
  recommendedLeft,
  totalFor,
  weekGoal,
  type Tracked,
  type WeekLog,
} from '@/lib/tracker'
import type { TrackerTypeId } from '@/lib/trackerTypes'

/** An activity in today's week, as the Today screen's lists read it (K433). */
export type TodayActivity = {
  kind: TrackerTypeId
  /** The activity as the week's plan has it, with the week's day values (`days`). */
  item: Tracked
  days: Readonly<PlanDays>
  /** The tracker's marks and rest days this week. */
  week: WeekLog
  rest: readonly boolean[]
  /** Its recommended days this week, and the days its programme isn't running it (`offDays`). */
  recommended: readonly Weekday[]
  off: readonly Weekday[]
  /** Today, 0 for Monday to 6 for Sunday. */
  today: number
}

/** An activity on the Today screen: its list, and a day of it that was missed. */
export type TodayStanding = {
  list: 'planned' | 'any'
  /** In Any day: the last recommended day that has gone by without a mark; null with none. */
  passed: Weekday | null
}

/**
 * Where an activity goes on the Today screen (K433), or null for neither list. "The other days"
 * leave today out, so marking a row never takes it off its list. A goal of 0, a rest day and a day
 * a programme isn't running it list nothing.
 *
 * - `planned`: today is a recommended day, and the other days don't meet the goal.
 * - `any`: the other days don't meet the goal, and it has no recommended days, or fewer are left
 *   after today than the goal still needs, whether or not one has gone by (K478).
 */
export function todayStanding(a: TodayActivity): TodayStanding | null {
  const { kind, item, days, week, rest, off, today } = a
  const goal = weekGoal(item, days)
  if (goal <= 0 || rest[today] || off.includes(WEEKDAYS[today]!)) return null
  const others: WeekLog = {
    ...week,
    [item.id]: (week[item.id] ?? []).map((mark, day) => (day === today ? null : mark)),
  }
  const before = totalFor(kind, others, item.id)
  if (goalMet(before, goal)) return null
  // A programme has no recommended day on a day it isn't running (K419).
  const recommended = a.recommended.filter((day) => !off.includes(day))
  const left = recommendedLeft(kind, item, others, days, recommended, rest)
  if (left[today]) return { list: 'planned', passed: null }
  if (!recommended.length) return { list: 'any', passed: null }
  const gone = WEEKDAYS.slice(0, today).filter((day) => recommended.includes(day))
  const later = left.filter((on, day) => on && day > today).length
  if (later >= goal - before) return null
  const missed = gone.filter((day) => (week[item.id]?.[WEEKDAYS.indexOf(day)] ?? null) === null)
  return { list: 'any', passed: missed.at(-1) ?? null }
}

/** The day a row in Any day was planned for, once it went by: "Planned for Mon"; "" for none. */
export function missedText({ passed }: TodayStanding): string {
  return passed === null ? '' : `Planned for ${DAY_NAMES[WEEKDAYS.indexOf(passed)]}`
}

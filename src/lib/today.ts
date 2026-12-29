import type { PlanDays } from '@/lib/plans'
import { WEEKDAYS, markKind, type Mark, type Weekday } from '@/lib/storage'
import { DAY_NAMES } from '@/lib/dates'
import {
  countedSets,
  goalMet,
  isRecovery,
  recommendedLeft,
  totalFor,
  weekGoal,
  type Tracked,
  type WeekLog,
} from '@/lib/tracker'
import { TRACKER_TYPES, type Item, type TrackerTypeId } from '@/lib/trackerTypes'
import { numberWord } from '@/lib/words'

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

/** An activity on the Today screen: its list, and how its week stands. */
export type TodayStanding = {
  list: 'planned' | 'any'
  /** The days that count this week, today's too, and the week's goal. */
  total: number
  goal: number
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
  const stands = { total: totalFor(kind, week, item.id), goal }
  if (left[today]) return { list: 'planned', ...stands, passed: null }
  if (!recommended.length) return { list: 'any', ...stands, passed: null }
  const gone = WEEKDAYS.slice(0, today).filter((day) => recommended.includes(day))
  const later = left.filter((on, day) => on && day > today).length
  if (later >= goal - before) return null
  const missed = gone.filter((day) => (week[item.id]?.[WEEKDAYS.indexOf(day)] ?? null) === null)
  return { list: 'any', ...stands, passed: missed.at(-1) ?? null }
}

/**
 * Whether today is done (K433): every set of a counted activity, a food's or a habit's great day,
 * or any mark on the rest, a run's days of recovery among them. `item` is the activity as it stands
 * today, whose sets the count reads against.
 */
export function doneToday(
  kind: TrackerTypeId,
  item: Item | undefined,
  mark: Mark | null,
  count: number,
): boolean {
  if (mark === null) return false
  if (TRACKER_TYPES[kind].greatOnly) return markKind(mark) === 'great'
  const sets = isRecovery(kind, item) ? 0 : countedSets(kind, item)
  // A day marked before its sets were counted (K198) has a mark and no count.
  return count > 0 && sets > 0 ? count >= sets : !sets || markKind(mark) === 'great'
}

/** The Planned heading's end: "Four to do", "Two of four done", "All four done"; "" for none. */
export function plannedText(done: number, planned: number): string {
  if (!planned) return ''
  if (!done) return `${numberWord(planned, true)} to do`
  if (done < planned) return `${numberWord(done, true)} of ${numberWord(planned)} done`
  return planned === 1 ? 'Done' : `All ${numberWord(planned)} done`
}

/** How a row's week stands: "1 of 3 this week", or "0 of 2, planned for Mon". */
export function standingText({ total, goal, passed }: TodayStanding): string {
  const of = `${total} of ${goal}`
  return passed === null
    ? `${of} this week`
    : `${of}, planned for ${DAY_NAMES[WEEKDAYS.indexOf(passed)]}`
}

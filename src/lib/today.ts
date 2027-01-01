import { addDays, dateKey, dayName, daysBetween, fromKey, mondayOf } from '@/lib/dates'
import type { PlanDays } from '@/lib/plans'
import {
  MISSED_DAYS,
  plannedOn,
  type OrderLists,
  type ProgrammeOrder,
  type Session,
} from '@/lib/programmeOrder'
import { WEEKDAYS, type Weekday } from '@/lib/storage'
import { goalMet, isDone, totalFor, weekGoal, type Tracked, type WeekLog } from '@/lib/tracker'
import { TRACKER_TYPES, type TrackerTypeId } from '@/lib/trackerTypes'

/*
 * Which days an activity is planned on, and where it goes on the Today screen
 * (docs/specs/2027-01-01-programme-order.md §5, §6; K517, K518). Days are `YYYY-MM-DD` keys.
 */

/** An activity in one week, Monday to Sunday. */
export type ActivityWeek = {
  /** The activity as the week's plan has it, with the week's day values (`days`). */
  item: Tracked
  days: Readonly<PlanDays>
  /** The tracker's marks and rest days that week. */
  log: WeekLog
  rest: readonly boolean[]
  /** Its recommended days that week, and the days its programme isn't running it (`offDays`). */
  recommended: readonly Weekday[]
  off: readonly Weekday[]
}

export type Activity = {
  tracker: string
  id: string
  kind: TrackerTypeId
  order: ProgrammeOrder | null
  /** The week that starts on `monday`, or null for one that doesn't plan the activity. */
  weekOf: (monday: string) => ActivityWeek | null
}

/** Where an activity stands on the Today screen: its list, and the day it was missed on. */
export type TodayStanding =
  { list: 'planned' } | { list: 'missed'; day: string } | { list: 'tomorrow' }

/** A day as the activity's own week has it: that week, and the day's place in it. */
type DayIn = ActivityWeek & { at: number }

/** The day, or null when it can't be planned: no plan that week, a rest day, or not running. */
function open(a: Activity, day: string): DayIn | null {
  const monday = mondayOf(fromKey(day))
  const week = a.weekOf(dateKey(monday))
  const at = daysBetween(monday, fromKey(day))
  if (!week || week.rest[at] || week.off.includes(WEEKDAYS[at]!)) return null
  return { ...week, at }
}

/** Whether a day is one of the activity's recommended days, in a week with a goal. */
const recommendedOn = (day: DayIn): boolean =>
  day.recommended.includes(WEEKDAYS[day.at]!) && weekGoal(day.item, day.days) > 0

/** Whether the days of a week meet its goal without the marks of `without`, days of any week. */
function metWithout(a: Activity, day: DayIn, key: string, without: readonly string[]): boolean {
  const left = without.map((k) => day.at + daysBetween(fromKey(key), fromKey(k)))
  const marks = (day.log[a.id] ?? []).map((mark, i) => (left.includes(i) ? null : mark))
  return goalMet(totalFor(a.kind, { [a.id]: marks }, a.id), weekGoal(day.item, day.days))
}

/**
 * Whether an activity is planned on a day, past, to come or marked: the days whose border takes the
 * colour (K518). The order says it for an activity it plans; any other has its recommended days.
 */
export function plannedDay(a: Activity, day: string): boolean {
  const on = open(a, day)
  return on !== null && (plannedOn(a.order, a.tracker, a.id, day) ?? recommendedOn(on))
}

const has = (session: Session | null | undefined, a: Activity): boolean =>
  session?.tracker === a.tracker && session.items.includes(a.id)

const keyFrom = (day: string, n: number): string => dateKey(addDays(fromKey(day), n))

/**
 * Where an activity goes on the Today screen (K517), or null for neither list. `lists` is the
 * order's part (`listsOn`), null without an order. The lists are as the day began: today's own mark
 * is never read, so marking a row moves none.
 */
export function todayStanding(
  a: Activity,
  today: string,
  lists: OrderLists | null,
): TodayStanding | null {
  const on = open(a, today)
  if (!on || weekGoal(on.item, on.days) <= 0) return null
  if (inFirstList(a, today, on, lists)) return { list: 'planned' }
  const day = missedDay(a, today, lists)
  if (day) return { list: 'missed', day }
  return isTomorrows(a, today, lists) ? { list: 'tomorrow' } : null
}

function inFirstList(a: Activity, today: string, on: DayIn, lists: OrderLists | null): boolean {
  if (plannedOn(a.order, a.tracker, a.id, today) !== null) return has(lists?.today, a)
  // A food or a habit with no days is for every day, whatever its goal.
  if (!on.recommended.length && TRACKER_TYPES[a.kind].plan === 'food') return true
  if (on.recommended.length && !recommendedOn(on)) return false
  return !metWithout(a, on, today, [today])
}

/**
 * The last day in the 7 before today that the activity was missed on, or null. The order says it
 * for what it plans. A recommended day is missed when it went by with its week's goal not met. Any
 * later mark clears it, which this device may have before the server has worked the order out again.
 */
function missedDay(a: Activity, today: string, lists: OrderLists | null): string | null {
  const ordered = lists?.missed.find((m) => m.tracker === a.tracker && m.item === a.id)?.date
  for (let ago = 1; ago <= MISSED_DAYS; ago++) {
    const day = keyFrom(today, -ago)
    const monday = mondayOf(fromKey(day))
    const log = a.weekOf(dateKey(monday))?.log
    if (log && isDone(log, a.id, daysBetween(monday, fromKey(day)))) return null
    if (day === ordered) return day
    if (plannedOn(a.order, a.tracker, a.id, day) !== null) continue
    const on = open(a, day)
    if (on && recommendedOn(on) && !metWithout(a, on, day, [today])) return day
  }
  return null
}

function isTomorrows(a: Activity, today: string, lists: OrderLists | null): boolean {
  const tomorrow = keyFrom(today, 1)
  const on = open(a, tomorrow)
  if (!on) return false
  if (plannedOn(a.order, a.tracker, a.id, tomorrow) !== null) return has(lists?.tomorrow, a)
  return recommendedOn(on) && !metWithout(a, on, tomorrow, [today, tomorrow])
}

/**
 * The day a missed row was planned for: "Planned for Mon"; "" in another list. Seven days ago has
 * today's name, so it is "last Mon".
 */
export function missedText(standing: TodayStanding, today: string): string {
  if (standing.list !== 'missed') return ''
  const day = fromKey(standing.day)
  const last = daysBetween(day, fromKey(today)) === MISSED_DAYS ? 'last ' : ''
  return `Planned for ${last}${dayName(day)}`
}

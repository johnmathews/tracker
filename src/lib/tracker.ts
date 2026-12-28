import { DAY_NAMES } from '@/lib/dates'
import {
  MAX_SETS,
  RECOVERY_MAX,
  WEEKDAYS,
  markKind,
  type Counts,
  type Days,
  type Food,
  type Log,
  type Mark,
  type MarkSet,
  type Weekday,
} from '@/lib/storage'
import { TRACKER_TYPES, logMeasureOf, type Item, type TrackerTypeId } from '@/lib/trackerTypes'
import type { PlanDays } from '@/lib/plans'

/**
 * Anything tracked as a tick per day against a weekly goal: exercises and foods. Its notes are its
 * details for the week on show (src/stores/details.ts), not part of a week's plan.
 */
export type Tracked = { id: string; name: string; target: number }

/** One week of a log: item id → its days Mon–Sun. */
export type WeekLog = Record<string, Days>

/** One week of counts (K198): item id → its seven counts, Mon–Sun; 0 is none. */
export type WeekCounts = Record<string, number[]>

export function markOf(week: WeekLog, id: string, day: number): Mark | null {
  return week[id]?.[day] ?? null
}

/**
 * Whether a day has an answer, of any kind: a recommended day is still to do until it has one. It
 * is not whether the day counts towards a goal, which `markCounts` says.
 */
export function isDone(week: WeekLog, id: string, day: number): boolean {
  return markOf(week, id, day) !== null
}

/**
 * Whether a mark counts towards the goals (K425): any mark of an exercise, a partial day and one
 * that was too difficult too; only a great one, in any drawing, of a food or a habit. As the API's
 * rule; `fixtures/measures.json` holds the two to the same cases.
 */
export function markCounts(kind: TrackerTypeId, mark: Mark | null): boolean {
  if (mark === null) return false
  return !TRACKER_TYPES[kind].greatOnly || markKind(mark) === 'great'
}

/** The days of the week that count for an item. */
export function totalFor(kind: TrackerTypeId, week: WeekLog, id: string): number {
  return (week[id] ?? []).filter((m) => markCounts(kind, m)).length
}

/** How many of `items` count on each day. Log entries for removed items don't. */
export function dayCounts(kind: TrackerTypeId, items: Tracked[], week: WeekLog): number[] {
  return DAY_NAMES.map(
    (_, i) => items.filter((it) => markCounts(kind, markOf(week, it.id, i))).length,
  )
}

export function grandTotal(kind: TrackerTypeId, items: Tracked[], week: WeekLog): number {
  return items.reduce((sum, it) => sum + totalFor(kind, week, it.id), 0)
}

export function goalMet(total: number, target: number): boolean {
  return target > 0 && total >= target
}

/**
 * The items whose week's goal is met: each one's goal counts its days (`weekGoal`, D3) when the
 * week has day values `days`, its own; else it is the item's target.
 */
export function goalsMet(
  kind: TrackerTypeId,
  items: Tracked[],
  week: WeekLog,
  days: Readonly<PlanDays> = {},
): number {
  return items.filter((it) => goalMet(totalFor(kind, week, it.id), weekGoal(it, days))).length
}

/**
 * A week's goal from its days' targets (D3, the programmes' rule, K163): their sum over 7, rounded
 * up. A day not given counts 0. Targets are whole numbers, so the sum is exact and a whole multiple
 * of 7 divides exactly: a week with one target all week keeps it. As the API's `week_goal_from`.
 */
export function weekGoalFrom(targets: readonly number[]): number {
  return Math.ceil(targets.reduce((sum, t) => sum + t, 0) / 7)
}

/**
 * An item's goal for a week with day values `days` (D3): its seven days' targets, Monday's to
 * Saturday's from `days` where they differ and Sunday's its own, by `weekGoalFrom`. A goal of 3
 * changed to 5 from Wednesday is 5, and to 0 from Wednesday is 1. A week with none keeps the item's
 * own target. As the API's `week_goal_of`; fixtures/plan-days/ holds the two to the same cases.
 */
export function weekGoal(item: Tracked, days: Readonly<PlanDays>): number {
  const targets = [0, 1, 2, 3, 4, 5].map((day) => {
    const values = days[String(day)]
    const target = values && Object.hasOwn(values, item.id) ? values[item.id]!.target : undefined
    return typeof target === 'number' ? target : item.target
  })
  return weekGoalFrom([...targets, item.target])
}

/**
 * The days of a week an item is still to be done on (K415), Monday first: its recommended days
 * without a mark, that aren't rest days, while the week's goal isn't met. Other days that count
 * towards the goal (`markCounts`) clear a recommended day too. A goal of 0 has none. The caller leaves
 * out the days that have passed.
 */
export function recommendedLeft(
  kind: TrackerTypeId,
  item: Tracked,
  week: WeekLog,
  days: Readonly<PlanDays>,
  recommended: readonly Weekday[],
  rest: readonly boolean[] = [],
): boolean[] {
  const open = recommended.length > 0 && totalFor(kind, week, item.id) < weekGoal(item, days)
  return WEEKDAYS.map(
    (day, i) => open && recommended.includes(day) && !rest[i] && !isDone(week, item.id, i),
  )
}

/**
 * The days whose marked items reach the day's target: exercises a day (K30) or foods a day (K57).
 * A met day's name turns green, underlined (K60). The API's insights module counts the same way.
 */
export function metDays(counts: number[], target: number): boolean[] {
  return counts.map((n) => n >= target)
}

// The cycles live with their types; they are named here too, where the week's logic reads them.
export {
  EXERCISE_CYCLE,
  EXERCISE_FILLED_CYCLE,
  EXERCISE_KIND_CYCLE,
  LIGHT_CYCLE,
  YES_CYCLE,
} from '@/lib/trackerTypes'

/** The cycle a press steps through for `item`, of a type, in the device's mark set. */
export function cycleFor(type: TrackerTypeId, set: MarkSet, item?: Tracked): readonly Mark[] {
  return TRACKER_TYPES[type].cycle(set, item)
}

/**
 * The mark after `mark` in `cycle`, and empty after the last. A mark the cycle doesn't hold (a
 * drawing another set chose) steps on from the first of its kind there, so in the ticks
 * `great-solid` goes to `partial`, and in Filled in `partial` goes to `missed-solid`; one whose
 * kind isn't there either goes to empty.
 */
export function nextMark(mark: Mark | null, cycle: readonly Mark[]): Mark | null {
  if (mark === null) return cycle[0]!
  const at = cycle.indexOf(mark)
  const i = at >= 0 ? at : cycle.findIndex((m) => markKind(m) === markKind(mark))
  return i >= 0 && i < cycle.length - 1 ? cycle[i + 1]! : null
}

/**
 * The mark before `mark` in `cycle`: a long press (K201). The first mark steps back to empty, and
 * empty stays empty. A mark the cycle doesn't hold steps back from the first of its kind there,
 * as `nextMark` steps on from it; one whose kind isn't there either goes to empty.
 */
export function prevMark(mark: Mark | null, cycle: readonly Mark[]): Mark | null {
  if (mark === null) return null
  const at = cycle.indexOf(mark)
  const i = at >= 0 ? at : cycle.findIndex((m) => markKind(m) === markKind(mark))
  return i > 0 ? cycle[i - 1]! : null
}

/**
 * What a press on a day does (K201): `add` is a press (the next mark, or one set more), `back` a
 * long press (the mark before, or one set fewer) and `empty` a triple press.
 */
export type Press = 'add' | 'back' | 'empty'

/**
 * Step one day's mark in place, as `press` says (K201): to the next mark, the one before, or
 * empty. Creates the week and the item's days on first use.
 */
export function cycleDay(
  log: Log,
  weekKey: string,
  id: string,
  day: number,
  cycle: readonly Mark[],
  press: Press = 'add',
): void {
  // Read each level back through `log` rather than keeping the `??=` result: on a reactive log
  // that result is the raw object, and a change made to it would notify no watcher.
  log[weekKey] ??= {}
  const week = log[weekKey]!
  week[id] ??= Array<Mark | null>(7).fill(null)
  const days = week[id]!
  const mark = days[day] ?? null
  days[day] =
    press === 'add' ? nextMark(mark, cycle) : press === 'back' ? prevMark(mark, cycle) : null
}

/** Whether a plan item is a run (K239): `measure: "run"`, whatever else it holds. */
export function isRecoveryItem(item: unknown): boolean {
  return (item as { measure?: unknown } | null | undefined)?.measure === 'run'
}

/**
 * Whether a press on an item counts days of recovery (K240): a run on a strength or mobility
 * tracker. Its day is a counted day of one set, so every number is green.
 */
export function isRecovery(type: TrackerTypeId, item: Item | undefined): boolean {
  return TRACKER_TYPES[type].plan === 'exercise' && isRecoveryItem(item)
}

/**
 * The days of recovery a run's day shows (K240): its stored count less one, since a count of 0 is
 * none. 0 for an empty day. The one place the count becomes days: the box, its name, Recent weeks
 * and print all read it here.
 */
export function recoveryDays(count: number): number {
  return Math.max(0, count - 1)
}

/**
 * The count a day shows: a run keeps only 1 to `RECOVERY_MAX + 1` (K240), so a larger one, left
 * from when the item counted sets, shows as no count, as the API's `keeps_count` drops it.
 */
export function shownCount(count: number, recovery: boolean): number {
  return recovery && count > RECOVERY_MAX + 1 ? 0 : count
}

/**
 * The sets a press counts on an item (K198, K207): its sets, when it has 1 or more on a strength
 * or mobility tracker, timed or by reps; 1 for a run (K240), whose day is always met; 0 otherwise,
 * where a press steps the marks as it always has (cardio, an exercise with no sets). A food or a
 * habit that is a count counts to its target for the day, `perDay` (K424), and the others 0.
 * `fixtures/counted-sets.json` and `fixtures/measures.json` hold the API's `counted_sets` to the
 * same cases.
 */
export function countedSets(type: TrackerTypeId, item: Item | undefined): number {
  if (!item) return 0
  if (TRACKER_TYPES[type].plan === 'food') {
    return logMeasureOf(item) === 'count' ? ((item as Food).perDay ?? 1) : 0
  }
  if (TRACKER_TYPES[type].plan !== 'exercise') return 0
  if (isRecoveryItem(item)) return 1
  const sets: unknown = (item as { sets?: unknown }).sets
  return typeof sets === 'number' && Number.isInteger(sets) && sets >= 1 ? sets : 0
}

/** A day of an item with sets: its mark, and the sets counted on it (0 for none). */
export type CountedDay = { mark: Mark | null; count: number }

const EMPTY_DAY: CountedDay = { mark: null, count: 0 }

/**
 * A counted day's mark (K198): the solid fill, partial below the item's sets and great at them
 * and past them.
 */
function counted(count: number, sets: number): CountedDay {
  if (count <= 0) return EMPTY_DAY
  return { mark: count >= sets ? 'great-solid' : 'partial-solid', count }
}

/**
 * The day after a press on an item with `sets` sets (K198, K201): empty → 1 → … → `sets` and on
 * past them, up to `MAX_SETS`, where a press changes nothing. The mark is set at the press, from
 * the item's sets as they are now. A day marked without a count (before counting, or by another
 * set's press) empties, so the next press counts 1. A run's day (`recovery`, K240) steps empty →
 * 1 → … → `RECOVERY_MAX + 1` (0 to 3 days of recovery) and back to empty.
 */
export function nextCount(day: CountedDay, sets: number, recovery = false): CountedDay {
  if (day.mark === null) return counted(1, sets)
  if (day.count <= 0) return EMPTY_DAY
  if (recovery) return day.count > RECOVERY_MAX ? EMPTY_DAY : counted(day.count + 1, sets)
  return counted(Math.min(day.count + 1, MAX_SETS), sets)
}

/**
 * The day after a long press on an item with `sets` sets (K201): one set fewer, and empty below
 * 1. A day marked without a count empties; an empty day stays empty.
 */
export function fewerCount(day: CountedDay, sets: number): CountedDay {
  if (day.mark === null || day.count <= 0) return EMPTY_DAY
  return counted(day.count - 1, sets)
}

/** A day's count, 0 for none. */
export function countOf(week: WeekCounts | undefined, id: string, day: number): number {
  return week?.[id]?.[day] ?? 0
}

/**
 * Set one day's count in place: a count creates the week and the row on first use, and 0 clears
 * it, dropping a row left with no count and a week left with no row.
 */
export function setCount(
  counts: Counts,
  weekKey: string,
  id: string,
  day: number,
  count: number,
): void {
  if (count > 0) {
    // Read each level back through `counts`, as `cycleDay` does through the log.
    counts[weekKey] ??= {}
    const week = counts[weekKey]!
    week[id] ??= Array<number>(7).fill(0)
    week[id]![day] = count
    return
  }
  const week = counts[weekKey]
  const row = week?.[id]
  if (!week || !row || !row[day]) return
  row[day] = 0
  if (row.every((n) => n === 0)) delete week[id]
  if (!Object.keys(week).length) delete counts[weekKey]
}

/**
 * Change the sets counted on a day of an item with `sets` sets in place, as `press` says (K201):
 * one more (`nextCount`), one fewer (`fewerCount`) or none. Its mark goes in the log and its count
 * beside it. A run's day (`recovery`, K240) wraps to empty after its most days of recovery.
 */
export function countDay(
  log: Log,
  counts: Counts,
  weekKey: string,
  id: string,
  day: number,
  sets: number,
  press: Press = 'add',
  recovery = false,
): void {
  log[weekKey] ??= {}
  const week = log[weekKey]!
  week[id] ??= Array<Mark | null>(7).fill(null)
  const days = week[id]!
  const now: CountedDay = { mark: days[day] ?? null, count: countOf(counts[weekKey], id, day) }
  const next =
    press === 'add'
      ? nextCount(now, sets, recovery)
      : press === 'back'
        ? fewerCount(now, sets)
        : EMPTY_DAY
  days[day] = next.mark
  setCount(counts, weekKey, id, day, next.count)
}

export function newId(): string {
  return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

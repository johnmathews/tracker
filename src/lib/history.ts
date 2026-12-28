import { addDays, dateKey } from '@/lib/dates'
import { dayItems, planSource, type PlanDaysByWeek, type Plans } from '@/lib/plans'
import type { Counts, Log, Mark } from '@/lib/storage'
import {
  TRACKER_TYPES,
  dayLogOf,
  type Item,
  type LogChoice,
  type TrackerTypeId,
} from '@/lib/trackerTypes'
import {
  countOf,
  countedSets,
  goalMet,
  markCounts,
  isRecoveryItem,
  markOf,
  shownCount,
  weekGoal,
  type Tracked,
} from '@/lib/tracker'
import { numberWord } from '@/lib/words'

/**
 * An item's recent weeks (RecentWeeks card): what the ItemPage shows of how it has gone, from the
 * log and each week's plan. Pure, so the page and its tests read the same thing.
 */

/** How many weeks the item page shows, ending with the week it was opened from. */
export const RECENT_WEEKS = 8

/** One week of an item: its Monday, its seven marks, and its goal (null when not planned). */
export type RecentWeek = {
  /** The week's Monday, `YYYY-MM-DD`. */
  week: string
  monday: Date
  /** Whether it is the real current week. */
  current: boolean
  /** Monday to Sunday; seven empty days when the week's plan didn't hold the item. */
  marks: (Mark | null)[]
  /**
   * That week's goal, from the plan it shows; null when that plan didn't hold the item. A week whose
   * own plan changes the goal from a day counts each day's (D3, `weekGoal`).
   */
  goal: number | null
  /** The sets counted on each day, Monday first (K198); absent when no day has a count. */
  counts?: number[]
  /**
   * The item's sets on each day of that week's plan, Monday first, which that day's count reads
   * against (D6): a change from a day of the week leaves the days before at theirs. Absent with
   * `counts`.
   */
  sets?: number[]
  /**
   * Whether that week's plan holds the item as a run (K240), whose counts are days of recovery
   * plus one; absent with `counts`, and for an item that isn't one.
   */
  recovery?: true
  /**
   * What a food's or a habit's days record that week (K424), which says how they are drawn and
   * named; only a great one counts (K425). Absent for exercise, whose every mark counts.
   */
  measure?: LogChoice
  /** A count's unit that week, "cups". */
  unit?: string
}

/** A week key as its local Monday at midnight. */
export function weekMonday(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y!, m! - 1, d!)
}

/**
 * The plan closest to `week` that holds the item, and the item as that plan has it: what the item
 * page shows, read-only, for an item not in the week it was opened from. That is the latest plan
 * at or before `week`; when none is, the earliest plan after it. Null when no plan holds it.
 */
export function latestPlanWith<T extends Tracked>(
  plans: Plans<T>,
  id: string,
  week: string,
): { week: string; item: T } | null {
  // `YYYY-MM-DD` keys sort chronologically as strings.
  const weeks = Object.keys(plans).sort()
  const holding = (w: string): { week: string; item: T } | null => {
    const item = plans[w]!.find((it) => it.id === id)
    return item ? { week: w, item } : null
  }
  for (const w of weeks.filter((w) => w <= week).reverse()) {
    const found = holding(w)
    if (found) return found
  }
  for (const w of weeks.filter((w) => w > week)) {
    const found = holding(w)
    if (found) return found
  }
  return null
}

/**
 * The item's weeks, newest first: up to RECENT_WEEKS ending with `week`, and none before the first
 * plan that holds it (a newer item shows only the weeks since it appeared). Each week's goal comes
 * from the plan it shows (`planSource`), or `fallback` (the default items) when nothing is planned,
 * by `weekGoal`: a week's own day values count each day's goal, and a carried week has none (D5).
 * A week with a counted day (K198) carries its counts and each day's sets they read against, from
 * the same plan and its day values, so the page draws the number as the week does, and a run's
 * days of recovery (K240).
 */
export function itemHistory<T extends Tracked>({
  kind,
  plans,
  log,
  id,
  week,
  currentWeek,
  fallback,
  counts = {},
  days = {},
}: {
  /** The tracker's kind, which says what its days record and which count. */
  kind: TrackerTypeId
  plans: Plans<T>
  log: Log
  /** The tracker's counted sets (K198), by week and item. */
  counts?: Counts
  /** The tracker's day values (docs/architecture.md §2), by week: only weeks with any. */
  days?: PlanDaysByWeek
  id: string
  week: string
  currentWeek: string
  fallback: readonly T[]
}): RecentWeek[] {
  const first = Object.keys(plans)
    .sort()
    .find((k) => plans[k]!.some((it) => it.id === id))
  const opened = weekMonday(week)
  const weeks: RecentWeek[] = []
  for (let i = 0; i < RECENT_WEEKS; i++) {
    const monday = addDays(opened, -7 * i)
    const key = dateKey(monday)
    if (first !== undefined && key < first) break
    const source = planSource(plans, key)
    const planned = source ? plans[source]! : fallback
    const item = planned.find((it) => it.id === id)
    // Only a week's own plan has day values: a carried week reads its item all week.
    const ownDays = source === key ? (days[key] ?? {}) : {}
    const logged = log[key] ?? {}
    const marks = Array.from({ length: 7 }, (_, d) => (item ? markOf(logged, id, d) : null))
    const recovery = isRecoveryItem(item)
    const counted = marks.map((m, d) =>
      m === null ? 0 : shownCount(countOf(counts[key], id, d), recovery),
    )
    weeks.push({
      week: key,
      monday,
      current: key === currentWeek,
      marks,
      goal: item ? weekGoal(item, ownDays) : null,
      ...(TRACKER_TYPES[kind].plan === 'food' ? dayLogOf(item) : {}),
      ...(counted.some((n) => n > 0)
        ? {
            counts: counted,
            sets: Array.from({ length: 7 }, (_, d) => {
              const onDay = dayItems(planned, ownDays, d).find((it) => it.id === id)
              return recovery
                ? ((onDay as { sets?: number } | undefined)?.sets ?? 0)
                : countedSets(kind, onDay as Item | undefined)
            }),
            ...(recovery ? { recovery: true as const } : {}),
          }
        : {}),
    })
  }
  return weeks
}

/** The days that count in a week, as the week counts them (K425). */
export function weekCount(week: RecentWeek): number {
  const kind = week.measure ? 'food' : 'strength'
  return week.marks.filter((m) => markCounts(kind, m)).length
}

/** Whether a week met its goal: a goal above 0 that its count reaches. */
export function weekMet(week: RecentWeek): boolean {
  return week.goal !== null && goalMet(weekCount(week), week.goal)
}

/**
 * The words of the line over the weeks, "three of the last eight weeks", counting the weeks shown.
 * Null when no week met its goal, or only one week shows: the counts already say it.
 */
export function metPhrase(weeks: readonly RecentWeek[]): string | null {
  const met = weeks.filter(weekMet).length
  if (met === 0 || weeks.length < 2) return null
  return `${numberWord(met)} of the last ${numberWord(weeks.length)} weeks`
}

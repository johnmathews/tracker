import { computed } from 'vue'
import { usePlannerStore, type Day } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { useDetailsStore } from '@/stores/details'
import { useProgrammesStore } from '@/stores/programmes'
import { countedSets, isRecovery, recommendedLeft, type Press, type Tracked } from '@/lib/tracker'
import { WEEKDAYS, type Exercise, type Mark } from '@/lib/storage'
import {
  TRACKER_TYPES,
  changedDetails,
  dayLogOf,
  type ChipText,
  type DayLog,
  type Item,
} from '@/lib/trackerTypes'
import { planChanges } from '@/lib/plans'
import { offDays } from '@/lib/programmes'
import { durationText } from '@/lib/words'

/**
 * What a tracker's DayMarks show and do on `days`, one entry a day: the week's columns
 * (TrackerSection), or today alone (the Today screen, K432), so a mark is the same in both. Each day
 * is read from its own week (`Day.week`, `Day.index`): a rolling window's 7 or 14 cross two or three
 * (K243), and a press on last Saturday marks last week.
 */
export function useDayMarks(id: () => string, days: () => readonly Day[]) {
  const planner = usePlannerStore()
  const trackers = useTrackersStore()
  const details = useDetailsStore()
  const programmes = useProgrammesStore()

  const kind = computed(() => trackers.kindOf(id()))
  const food = computed(() => trackers.typeOf(id()).plan === 'food')
  /** The weeks the days fall in. */
  const weeks = computed(() => [...new Set(days().map((d) => d.week))])

  function marksFor(item: string): (Mark | null)[] {
    return days().map((d) => trackers.markOf(id(), item, d.index, d.week))
  }

  /** The sets counted on each day of an item (K198); 0 for none. */
  function countsFor(item: string): number[] {
    return days().map((d) => trackers.countOf(id(), item, d.index, d.week))
  }

  /**
   * Each day's items as they stand on it, by id: the day's own week and its day values, so a change
   * from a day of the week, and each week of a rolling window, read right (F13).
   */
  const dayItems = computed(() =>
    days().map((d) => new Map(trackers.dayItemsOf(id(), d.index, d.week).map((it) => [it.id, it]))),
  )

  /**
   * An item's sets on each day, which that day's count reads against: "1 of 2 sets" (K198), or a
   * food's or a habit's target for the day, "3 of 5 cups" (K424).
   */
  function setsFor(item: Tracked): number[] {
    return dayItems.value.map((on) => {
      const it = on.get(item.id) as Item | undefined
      return food.value ? countedSets(kind.value, it) : ((it as Exercise | undefined)?.sets ?? 0)
    })
  }

  /** What an item of a food or habit tracker records on each day (K424), as its week has it. */
  function logsFor(item: Tracked): (DayLog | undefined)[] | undefined {
    if (!food.value) return undefined
    return dayItems.value.map((on) => dayLogOf(on.get(item.id) ?? item))
  }

  /** Whether an item is a run on each day, whose counted days are days of recovery (K240). */
  function recoveryFor(item: Tracked): boolean[] {
    return dayItems.value.map((on) => isRecovery(kind.value, on.get(item.id) as Item | undefined))
  }

  /**
   * The recommended days an item is still to be done on (K415), by day: today or later, in a week
   * whose goal isn't met, each week by its own plan, marks and days. A programme's activity has none
   * on a day it isn't running: before the start, paused, ended (K419). None while Settings › Labs ›
   * Recommended days is None (K416).
   */
  function recommendedFor(item: Tracked): boolean[] {
    if (planner.recommendedColour === 'none') return days().map(() => false)
    const left = new Map(
      weeks.value.map((w) => {
        const planned = trackers.itemsOf(id(), w).find((it) => it.id === item.id)
        return [
          w,
          planned &&
            recommendedLeft(
              kind.value,
              planned,
              trackers.weekOf(id(), w),
              trackers.daysOf(id(), w),
              details.recommendedDaysOf(id(), item.id, w),
              trackers.restDays(id(), w),
            ),
        ]
      }),
    )
    const run = programmes.byTracker[id()]
    return days().map((d) => {
      if (!(d.isToday || d.isFuture) || !left.get(d.week)?.[d.index]) return false
      return !run || !offDays(run.grid, item.id, d.key).includes(WEEKDAYS[d.index]!)
    })
  }

  /** Each week's changes in its plan (K287), by item: none for a week the same every day. */
  const weekChanges = computed(
    () =>
      new Map(
        weeks.value.map((w) => [
          w,
          planChanges(trackers.itemsOf(id(), w), trackers.daysOf(id(), w)),
        ]),
      ),
  )

  /**
   * The chips under an activity's name as `week` has it: the kind's, or in a week whose plan changed
   * on a day, the change (K287), "2 × 12 → 15 from Wed", against the day before the last change of a
   * chip's field.
   */
  function chipsFor(item: Tracked, week: string): ChipText[] {
    const type = TRACKER_TYPES[kind.value]
    const changes = (weekChanges.value.get(week)?.[item.id] ?? []).filter(
      (c) => c.field !== 'target',
    )
    if (!changes.length) return type.details(item)
    const from = Math.max(...changes.map((c) => c.from))
    const find = (items: readonly Tracked[]) => items.find((it) => it.id === item.id)
    const before = find(trackers.dayItemsOf(id(), from - 1, week))
    const after = find(trackers.itemsOf(id(), week))
    if (!before || !after) return type.details(item)
    return changedDetails(type.id, before, after, from)
  }

  /**
   * An item's amount on each day, in a week whose reps, steps or time changed on a day (K287):
   * "12 reps", which a counted day's name says after its sets. None otherwise.
   */
  function amountsFor(item: Tracked): (string | undefined)[] | undefined {
    const amounts = days().map((d, i) => {
      const changed = weekChanges.value.get(d.week)?.[item.id] ?? []
      if (!changed.some((c) => c.field === 'reps' || c.field === 'duration')) return undefined
      const it = dayItems.value[i]!.get(item.id) as Exercise | undefined
      if (!it || it.measure === 'run') return undefined
      if (it.duration) return durationText(it.duration)
      return it.reps ? `${it.reps} ${it.measure === 'steps' ? 'steps' : 'reps'}` : undefined
    })
    return amounts.some((a) => a !== undefined) ? amounts : undefined
  }

  /** A press on a day, by its place in `days`: the day's own week, at its place in that week. */
  function toggle(item: string, at: number, press: Press = 'add'): void {
    const d = days()[at]!
    trackers.toggle(id(), item, d.index, press, d.week)
  }

  return {
    marksFor,
    countsFor,
    setsFor,
    logsFor,
    recoveryFor,
    recommendedFor,
    chipsFor,
    amountsFor,
    toggle,
  }
}

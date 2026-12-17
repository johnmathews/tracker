import { useTrackersStore } from '@/stores/trackers'
import type { Counts, Log } from '@/lib/storage'
import type { PlanDaysByWeek, Plans } from '@/lib/plans'
import type { Tracked } from '@/lib/tracker'
import { defaultItems } from '@/lib/trackerTypes'

/** What the item page reads and changes of one tracker, from the trackers store. */
export type ItemSource = {
  plans: Plans<Tracked>
  /** The visible week's items: its own plan, the one it carries forward, or the defaults. */
  items: Tracked[]
  log: Log
  /** The sets counted on its days (K198), by week and item. */
  counts: Counts
  /** The items a week shows while nothing is planned. */
  fallback: Tracked[]
  /** The plans' day values (docs/architecture.md §2), by week: only weeks with any. */
  days: Readonly<PlanDaysByWeek>
  /**
   * The day an edit of the visible week counts from, until the Change day picker (K286): today in
   * the current week, Monday (0) in any other.
   */
  fromDay: number
  /** The visible week's items as they stand on a day, 0 (Monday) to 6 (Sunday). */
  dayItems: (day: number) => Tracked[]
  /** The Edit dialog's goal action, for the visible week, counted from `fromDay`. */
  changeTarget: (id: string, delta: number, fromDay: number) => void
}

/** Each tracker's data from the trackers store, by tracker id, for the item page and its route. */
export function useItemSource(): (section: string) => ItemSource {
  const trackers = useTrackersStore()
  return (section) => ({
    plans: trackers.plansOf(section),
    items: trackers.itemsOf(section),
    log: trackers.logOf(section),
    counts: trackers.countsOf(section),
    fallback: defaultItems(section),
    days: trackers.planDaysOf(section),
    fromDay: trackers.fromDayOf(),
    dayItems: (day) => trackers.dayItemsOf(section, day),
    changeTarget: (id, delta, fromDay) => trackers.changeTarget(section, id, delta, fromDay),
  })
}

/** Whether an item has a page: it is in the visible week, or in some week's plan. */
export function itemExists(source: ItemSource, id: string): boolean {
  return (
    source.items.some((it) => it.id === id) ||
    Object.values(source.plans).some((items) => items.some((it) => it.id === id))
  )
}

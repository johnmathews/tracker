import { useDetailsStore } from '@/stores/details'
import { useProgrammesStore } from '@/stores/programmes'
import { useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { offDays } from '@/lib/programmes'
import type { Activity, ActivityWeek } from '@/lib/today'

/**
 * An activity's weeks as the account has them, for `plannedDay` and `todayStanding`: the week's
 * borders and the Today screen's lists read the same days, so they can't disagree.
 */
export function useActivityDays() {
  const trackers = useTrackersStore()
  const details = useDetailsStore()
  const programmes = useProgrammesStore()
  const sync = useSyncStore()

  function weekOf(tracker: string, id: string, monday: string): ActivityWeek | null {
    if (!trackers.plannedIn(tracker, id, monday)) return null
    const run = programmes.byTracker[tracker]
    return {
      item: trackers.itemsOf(tracker, monday).find((it) => it.id === id)!,
      days: trackers.daysOf(tracker, monday),
      log: trackers.weekOf(tracker, monday),
      rest: trackers.restDays(tracker, monday),
      recommended: details.recommendedDaysOf(tracker, id, monday),
      // A programme's activity isn't planned before its start, paused or ended (K419).
      off: run ? offDays(run.grid, id, monday) : [],
    }
  }

  function activity(tracker: string, id: string): Activity {
    const weeks = new Map<string, ActivityWeek | null>()
    return {
      tracker,
      id,
      kind: trackers.kindOf(tracker),
      order: sync.order,
      weekOf: (monday) => {
        if (!weeks.has(monday)) weeks.set(monday, weekOf(tracker, id, monday))
        return weeks.get(monday)!
      },
    }
  }

  return { activity }
}

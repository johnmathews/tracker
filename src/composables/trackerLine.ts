import { useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { TRACKER_TYPES } from '@/lib/trackerTypes'
import type { TrackerInfo } from '@/lib/trackers'

/** "1 activity", "7 activities", "no activities". */
function activities(n: number): string {
  return n === 0 ? 'no activities' : n === 1 ? '1 activity' : `${n} activities`
}

/**
 * The line under a tracker's name where the trackers are listed (New tracker, K322; Customise
 * trackers, K431): its kind, then its size in the week on show ("Food · 5 activities"), or for a
 * programme's tracker where its run is ("Strength · a programme, week 3 of 12").
 */
export function useTrackerLine(): (t: Pick<TrackerInfo, 'id' | 'kind'>) => string {
  const trackers = useTrackersStore()
  const sync = useSyncStore()
  return (t) => {
    const kind = TRACKER_TYPES[t.kind].label
    if (!trackers.isProgramme(t.id)) return `${kind} · ${activities(trackers.itemsOf(t.id).length)}`
    const run = sync.runs[t.id]
    const where =
      run?.week != null
        ? `, week ${run.week} of ${run.weeks}`
        : run?.status === 'ended'
          ? ', ended'
          : run?.status === 'upcoming'
            ? ', not started'
            : ''
    return `${kind} · a programme${where}`
  }
}

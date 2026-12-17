import { nextTick } from 'vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { useConfirm } from '@/composables/useConfirm'
import type { TrackerInfo } from '@/lib/trackers'

/**
 * Delete tracker (K122): asks first in the ConfirmDialog, then ends the tracker from the week on
 * screen. It comes off this week and the weeks after, and earlier weeks keep it with its marks and
 * notes. The week is pinned when asking: past midnight on Sunday the question no longer applies,
 * and nothing ends.
 *
 * Edit plan's bar (K316) and a short screen's More menu (K284) ask it. Focus goes back to `button`
 * if it is still there (the bar's Delete tracker, which then names the next tracker on show), else
 * to what `after` gives, once the tracker has gone from the week. True when the tracker ended.
 */
export function useDeleteTracker(): (
  tracker: TrackerInfo,
  button: HTMLElement,
  after: () => HTMLElement | null,
) => Promise<boolean> {
  const planner = usePlannerStore()
  const trackers = useTrackersStore()
  const { confirm } = useConfirm()

  return async (tracker, button, after) => {
    const week = planner.weekKey
    let next: HTMLElement | null = null
    const yes = await confirm({
      title: `Delete ${tracker.name}?`,
      message: 'It comes off this week and the weeks after. Earlier weeks keep it.',
      confirmLabel: 'Delete',
      returnFocus: () => (button.isConnected ? button : next),
    })
    if (!yes || planner.weekKey !== week) return false
    trackers.endTracker(tracker.id)
    await nextTick()
    next = after()
    return true
  }
}

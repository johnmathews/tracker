import { computed, type ComputedRef } from 'vue'
import { usePlannerStore } from '@/stores/planner'
import { useProgrammesStore } from '@/stores/programmes'
import { useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { dayText, weekName, weekOf } from '@/lib/programmes'
import { newItemHref, programmeHref, workHref } from '@/lib/routes'
import { TRACKER_TYPES } from '@/lib/trackerTypes'

/**
 * Work by the week (W2): where its up-trend icon goes, its accessible name, and the short name
 * its Tooltip and Names under the icons show (K336), held in the label.
 */
export type WorkLink = { href: string; label: string; name: string }

/**
 * A tracker's Work and Add (W2, mockup 261217-week-header-icons, 1A): the sidebar's Add exercise
 * and Progress for the tracker on show (AppSidebar, K373), Edit plan's line (AppNavbar) and an
 * empty tracker's own Add (TrackerSection). One source, so all three say the same.
 *
 * - `work`: a plain tracker's Work page, "Work for Strength" (K289); a programme tracker's
 *   overview, named for its week, "Week 4 of 8. Open the programme" (K146); none for a food
 *   tracker, which has no amounts.
 * - `addLabel`: "Add exercise to Strength", Add opening the new item page (K104). On a programme
 *   tracker, "Add activity to Beginner 5×5": Add opens its overview with the Add activity form
 *   open (K511), since its items change through the programme. None once it has ended.
 * - `addWords`: the kind's words, "Add exercise", which start `addLabel` and an empty tracker's
 *   Add says (K338).
 * - `editWords`: "Edit programme" on a programme's tracker and "Edit tracker" on any other (K512), so the
 *   two kinds are told apart.
 * - `work.name`: "Work", or "Programme" on a programme's tracker ("…Open the programme").
 *
 * `id` is the tracker's, or null for none (no tracker on show): then Work and Add are null.
 */
export function useTrackerLinks(id: () => string | null): {
  work: ComputedRef<WorkLink | null>
  addLabel: ComputedRef<string | null>
  addWords: ComputedRef<string | null>
  editWords: ComputedRef<string>
  add: () => void
} {
  const planner = usePlannerStore()
  const trackers = useTrackersStore()
  const sync = useSyncStore()
  const programmes = useProgrammesStore()

  const tracker = computed(() => {
    const at = id()
    return at === null ? null : (trackers.shown.find((t) => t.id === at) ?? null)
  })
  /** The run as `/api/state` lists it, or null on an ordinary tracker. */
  const summary = computed(() => (tracker.value ? (sync.runs[tracker.value.id] ?? null) : null))

  /** "Week 4 of 8": the week on screen's, or the state's until the run has loaded. */
  const weekText = computed(() => {
    const run = summary.value
    if (!run) return null
    const loaded = programmes.byTracker[tracker.value!.id]
    const week = loaded ? weekOf(loaded.grid, planner.weekKey) : null
    if (week?.programmeWeeks.length) return `${weekName(week)} of ${run.weeks}`
    if (run.status === 'upcoming') return `Starts ${dayText(run.start)}`
    return run.week === null ? 'The programme' : `Week ${run.week} of ${run.weeks}`
  })

  const work = computed<WorkLink | null>(() => {
    const t = tracker.value
    if (!t) return null
    if (weekText.value)
      return {
        href: programmeHref(t.id),
        label: `${weekText.value}. Open the programme`,
        name: 'Programme',
      }
    if (trackers.isProgramme(t.id) || TRACKER_TYPES[t.kind].plan === 'food') return null
    return { href: workHref(t.id), label: `Work for ${t.name}`, name: 'Work' }
  })

  const isProgramme = computed(
    () => !!tracker.value && (!!summary.value || trackers.isProgramme(tracker.value.id)),
  )
  const editWords = computed(() => (isProgramme.value ? 'Edit programme' : 'Edit tracker'))

  /** The kind's words, "Add exercise", or a programme's "Add activity": Add's accessible name starts with them (K368). */
  const addWords = computed(() => {
    const t = tracker.value
    if (!t) return null
    if (isProgramme.value)
      return summary.value && summary.value.status !== 'ended' ? 'Add activity' : null
    return TRACKER_TYPES[t.kind].addLabel
  })
  const addLabel = computed(() =>
    addWords.value === null ? null : `${addWords.value} to ${tracker.value!.name}`,
  )

  /** Add: the new item page for the tracker (K104), or a programme's overview, its form open. */
  function add(): void {
    const at = id()
    if (at === null) return
    if (isProgramme.value) {
      programmes.adding = at
      location.hash = programmeHref(at)
    } else location.hash = newItemHref(at)
  }

  return { work, addLabel, addWords, editWords, add }
}

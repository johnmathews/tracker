import { ref, watch, type Ref } from 'vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { useSamePerson } from '@/composables/samePerson'
import { MAX_TRACKER_NAME } from '@/lib/trackers'

export interface NameFieldOptions {
  /** The tracker the field names; none while no tracker is on show. */
  tracker: () => { id: string; name: string } | null
  /** Takes focus out of the field (TitleField's `blur`). */
  leave: () => void
}

/**
 * A tracker's name as a field in Edit plan (TitleField card, K257, K262): on the bar's line, and on
 * a short screen on each tracker's own. Enter or a press away saves the name, and Escape puts the
 * old one back. An empty name is never saved: Enter says so and stays, a press away puts the old
 * name back.
 *
 * A name changed elsewhere replaces a draft nobody has typed in. Another tracker brings its own
 * name, and entering or leaving Edit plan starts again from the name as it is.
 */
export function useNameField(o: NameFieldOptions): {
  /** What the field says: the tracker's name, until it is typed in. */
  draft: Ref<string>
  error: Ref<string | undefined>
  /** Saves what the field says; false when there is nothing it can save. */
  save: () => boolean
  onEnter: () => void
  onEscape: () => void
  onBlur: () => void
} {
  const planner = usePlannerStore()
  const trackers = useTrackersStore()
  const samePerson = useSamePerson()
  const now = (): string => o.tracker()?.name ?? ''

  const draft = ref(now())
  const error = ref<string | undefined>()
  /** The name the field last showed: a draft still the same as it hasn't been typed in. */
  let shown = draft.value

  function putBack(): void {
    draft.value = shown
    error.value = undefined
  }

  // A name typed into an empty one clears "Enter a name.".
  watch(draft, (text) => {
    if (text.trim()) error.value = undefined
  })
  watch(
    () => [o.tracker()?.id, now()] as const,
    ([id, name], [was]) => {
      const typed = draft.value !== shown
      shown = name
      if (id !== was || !typed) putBack()
    },
  )
  watch(
    () => planner.configMode,
    () => {
      shown = now()
      putBack()
    },
  )

  /** The name is saved trimmed and cut to the longest it can be; the same name saves nothing. */
  function save(): boolean {
    const tracker = o.tracker()
    const name = draft.value.trim().slice(0, MAX_TRACKER_NAME)
    if (!tracker || !name || !samePerson()) return false
    draft.value = name
    error.value = undefined
    if (name !== tracker.name) trackers.renameTracker(tracker.id, name)
    return true
  }

  function onEnter(): void {
    if (save()) o.leave()
    else error.value = 'Enter a name.'
  }

  /** Edit plan stays on: the field keeps Escape. */
  function onEscape(): void {
    putBack()
    o.leave()
  }

  function onBlur(): void {
    if (!save()) putBack()
  }

  return { draft, error, save, onEnter, onEscape, onBlur }
}

import { computed, onBeforeUnmount, ref, watch, type ComputedRef, type Ref } from 'vue'
import { useSamePerson } from '@/composables/samePerson'
import { useSyncStore } from '@/stores/sync'

/** How long typing in a note rests before it is saved (F18). */
export const NOTE_PAUSE_MS = 600

/** What a Profile note (My goals, Your limits) reads and writes in the planner store. */
export type NoteBinding = {
  /** The saved text. */
  saved: () => string
  /** Whether the saved text is known: read, cached with it, or set by the person (F1). */
  known: () => boolean
  /** Save the text; the store normalises it, and the same text again is no change. */
  set: (text: string) => void
  /** The store's normaliser, so a draft that only differs in blank ends counts as the saved text. */
  normalise: (text: string) => string
}

export type NoteDraft = {
  draft: Ref<string>
  editable: ComputedRef<boolean>
  onInput: () => void
  commit: () => void
}

/**
 * A note's box on the Profile page: it keeps its own draft, saved when the person stops typing
 * for a moment or leaves the box, so one pause is one write (F18). The draft is never trimmed
 * while typing. Text saved elsewhere (another tab, the server) shows here unless the person is
 * mid-pause, and a draft still pending when the page closes, or the tab does, is saved then.
 *
 * Typing may replace the note only once it is known: read from the server or a cache that carried
 * it, or an account the server's last read found with no settings at all (a new one), whose notes
 * are empty (`sync.blank`, which saving the other note doesn't undo). Until then a stand-in would
 * erase the saved one (F1).
 */
export function useNoteDraft(note: NoteBinding): NoteDraft {
  const sync = useSyncStore()
  const samePerson = useSamePerson()
  const draft = ref(note.saved())
  let timer: ReturnType<typeof setTimeout> | undefined
  const editable = computed(() => note.known() || sync.blank)

  function commit(): void {
    clearTimeout(timer)
    timer = undefined
    if (editable.value && samePerson()) note.set(draft.value)
  }
  function onInput(): void {
    clearTimeout(timer)
    timer = setTimeout(commit, NOTE_PAUSE_MS)
  }
  watch(note.saved, (saved) => {
    if (timer === undefined && saved !== note.normalise(draft.value)) draft.value = saved
  })
  /** A reload or a closed tab ends the page with the pause still running. */
  const saveNow = (): void => {
    if (timer !== undefined) commit()
  }
  window.addEventListener('pagehide', saveNow)
  onBeforeUnmount(() => {
    window.removeEventListener('pagehide', saveNow)
    saveNow()
  })

  return { draft, editable, onInput, commit }
}

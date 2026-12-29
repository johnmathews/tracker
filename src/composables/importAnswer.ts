import { inject, reactive, shallowRef, type InjectionKey, type ShallowRef } from 'vue'
import { readImportMarker, type ImportMarker } from '@/lib/legacy'

/** Where the first-login import question stands (ImportPrompt), for one user. */
export interface ImportAnswer {
  /** The answer this device remembers for the user, read once. */
  marker: ImportMarker | null
  /** "Later": not asked again until the next load. */
  later: boolean
  busy: boolean
  problem: string | null
  added: boolean
}

/** App's, null again when the user changes: the prompt goes from screen to screen (K432). */
export const IMPORT_ANSWER: InjectionKey<ShallowRef<ImportAnswer | null>> = Symbol('import-answer')

/**
 * The user's answer so far, begun by the first prompt that asks. The planner's messages leave the
 * Today screen for the first tracker's with another week, and the prompt with them: what it says,
 * and an import still under way, go along.
 */
export function useImportAnswer(user: string): ImportAnswer {
  const kept = inject(IMPORT_ANSWER, () => shallowRef<ImportAnswer | null>(null), true)
  kept.value ??= reactive({
    marker: readImportMarker(user),
    later: false,
    busy: false,
    problem: null,
    added: false,
  })
  return kept.value
}

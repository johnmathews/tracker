import { computed, ref } from 'vue'
import { NEW_EXERCISE_TARGET, type Exercise } from '@/lib/storage'
import { MEASURE_OPTIONS, measureOf, type MeasureChoice } from '@/lib/trackerTypes'
import type { NewItem } from '@/stores/trackers'

/** Keeps the DOM in step even when the cleaned value didn't change (e.g. typing a letter). */
function clean(ev: Event, fn: (text: string) => string): string {
  const input = ev.target as HTMLInputElement
  input.value = fn(input.value)
  return input.value
}

/** Digits only. */
export function digitsOnly(text: string): string {
  return text.replace(/\D/g, '')
}

/**
 * A whole number's field as typed: digits, and a point or comma kept so "2.5" never turns into
 * "25" unseen; `wholeNumberError` then says to enter a whole number (K269). Letters and other
 * marks are dropped.
 */
export function wholeOnly(text: string): string {
  return text.replace(/[^\d.,]/g, '')
}

/** "Enter a whole number." for a value with a point or comma in it, else nothing (K269). */
export function wholeNumberError(text: string): string | undefined {
  return /[.,]/.test(text) ? 'Enter a whole number.' : undefined
}

/** Digits and one decimal point; a comma counts as the point. */
export function decimalOnly(text: string): string {
  const [whole = '', ...rest] = text
    .replace(/,/g, '.')
    .replace(/[^\d.]/g, '')
    .split('.')
  return rest.length ? `${whole}.${rest.join('')}` : whole
}

/** A new exercise's sets and reps (K104). */
export const NEW_EXERCISE_AMOUNT = 1

/** The amount field's label by measure (ItemPage card): a run's field is empty and disabled. */
const AMOUNT_LABELS: Record<MeasureChoice, string> = {
  reps: 'Reps',
  time: 'Seconds',
  steps: 'Steps',
  run: 'Reps',
}

function isMeasureChoice(v: string): v is MeasureChoice {
  return MEASURE_OPTIONS.some((o) => o.value === v)
}

/** What a run blanks (K239): the fields as they were, given back when the measure leaves Run. */
type Blanked = { sets: string; reps: string; perSide: boolean }

/**
 * State and input handling for the exercise's dialog, adding or editing (K54). `reps` holds the
 * amount field's digits whichever the measure: reps per set, steps per set (K238), or seconds per
 * set when timed. A run (K239) has none: choosing it empties Sets, the amount and Sides, which the
 * form shows disabled, and leaving it gives them back as they were, or one set of one (K104).
 * `notes` holds the Note field: the item's notes, from its details (every week), which the dialog
 * saves apart from this week's plan, so `value()` leaves them out.
 */
export function useExerciseForm() {
  const name = ref('')
  const sets = ref('')
  const reps = ref('')
  const weight = ref('')
  /** Weight's switch (K268): Bodyweight (false), or In kg (true) with the number in `weight`. */
  const inKg = ref(false)
  const perSide = ref(false)
  const measure = ref<MeasureChoice>('reps')
  const target = ref(NEW_EXERCISE_TARGET)
  const notes = ref('')
  /** A run (K239): Sets, the amount and Sides don't apply, and show disabled. */
  const run = computed(() => measure.value === 'run')
  /** The amount field's label. */
  const amountLabel = computed(() => AMOUNT_LABELS[measure.value])
  /** What choosing Run emptied, for leaving it; null when it emptied nothing. */
  let blanked: Blanked | null = null

  /**
   * Changes the measure. Run empties Sets, the amount and Sides; leaving Run gives back what it
   * emptied, and a field that was empty, or a run loaded as one, starts at one (K104), so the form
   * is never left without an amount.
   */
  function setMeasure(next: MeasureChoice): void {
    if (next === measure.value) return
    if (next === 'run') {
      blanked = { sets: sets.value, reps: reps.value, perSide: perSide.value }
      sets.value = reps.value = ''
      perSide.value = false
    } else if (measure.value === 'run') {
      sets.value = blanked?.sets || String(NEW_EXERCISE_AMOUNT)
      reps.value = blanked?.reps || String(NEW_EXERCISE_AMOUNT)
      perSide.value = blanked?.perSide ?? false
      blanked = null
    }
    measure.value = next
  }

  /** The SegmentedControl's v-model is a string; one it doesn't offer counts reps. */
  const measureChoice = computed({
    get: () => measure.value,
    set: (v: string) => setMeasure(isMeasureChoice(v) ? v : 'reps'),
  })

  function onSetsInput(ev: Event): void {
    sets.value = clean(ev, wholeOnly)
  }
  function onRepsInput(ev: Event): void {
    reps.value = clean(ev, wholeOnly)
  }
  /** Weight's switch: In kg keeps the number to type; Bodyweight clears it (K268). */
  function onWeightMode(kg: boolean): void {
    inKg.value = kg
    if (!kg) weight.value = ''
  }
  function onWeightInput(ev: Event): void {
    weight.value = clean(ev, decimalOnly)
  }
  /** The Measure SegmentedControl's choice. */
  function onMeasure(value: string): void {
    measureChoice.value = value
  }
  /** The Sides toggle: each side, or per set. */
  function onPerSide(value: boolean): void {
    perSide.value = value
  }

  /**
   * The plan as the store takes it. Steps and a run send their `measure` (K238, K239); reps and
   * time leave it out. A run sends no sets, reps or sides: its weight and goal alone.
   */
  function value(): NewItem {
    const weightValue = (inKg.value && parseFloat(weight.value)) || undefined
    if (run.value) {
      return { name: name.value, measure: 'run', weight: weightValue, target: target.value }
    }
    const amount = parseInt(reps.value, 10) || 0
    const timed = measure.value === 'time'
    return {
      name: name.value,
      ...(measure.value === 'steps' ? { measure: 'steps' as const } : {}),
      sets: parseInt(sets.value, 10) || undefined,
      reps: timed ? 0 : amount,
      ...(timed ? { duration: amount } : {}),
      perSide: perSide.value,
      weight: weightValue,
      target: target.value,
    }
  }

  /**
   * Fill the form from an exercise and its notes. Nothing given, a new exercise: the name empty,
   * one set of one rep (K104), so a quick add needs only the name. An exercise saved without sets
   * or reps loads them empty, as it has them, and so does a run, which has neither.
   */
  function load(e?: Exercise, itemNotes = ''): void {
    name.value = e?.name ?? ''
    measure.value = e ? measureOf(e) : 'reps'
    blanked = null
    const amount = e ? (e.duration ?? e.reps) : NEW_EXERCISE_AMOUNT
    sets.value = e ? (e.sets ? String(e.sets) : '') : String(NEW_EXERCISE_AMOUNT)
    reps.value = amount ? String(amount) : ''
    weight.value = e?.weight ? String(e.weight) : ''
    inKg.value = !!e?.weight
    perSide.value = e?.perSide ?? false
    target.value = e?.target ?? NEW_EXERCISE_TARGET
    notes.value = itemNotes
  }

  return {
    name,
    sets,
    reps,
    weight,
    inKg,
    perSide,
    measure,
    measureChoice,
    run,
    amountLabel,
    target,
    notes,
    onSetsInput,
    onRepsInput,
    onWeightInput,
    onWeightMode,
    onMeasure,
    onPerSide,
    value,
    load,
  }
}

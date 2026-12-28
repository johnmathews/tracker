import {
  MAX_CARDIO_DURATION,
  MAX_DISTANCE,
  MAX_DURATION,
  MAX_SETS,
  MAX_WEIGHT,
} from '@/lib/storage'
import { wholeNumberError, type useExerciseForm } from '@/composables/exerciseForm'
import type { useCardioForm } from '@/composables/cardioForm'
import type { useMeasureForm } from '@/composables/measureForm'
import type { PlanErrors } from '@/components/PlanFields.vue'

/** "This is 25 sets. Enter 20 or fewer.", or nothing when within the limit. */
function overLimit(value: number | undefined, max: number, unit: string): string | undefined {
  if (value === undefined || value <= max) return undefined
  const fmt = (n: number) => n.toLocaleString('en-US')
  return `This is ${fmt(value)} ${unit}. Enter ${fmt(max)} or fewer.`
}

/**
 * An exercise's plan fields over their limits (ItemPage card), each with its message. A run (K239)
 * sends no sets or amount, so only its weight can have one.
 */
export function exercisePlanErrors(form: ReturnType<typeof useExerciseForm>): PlanErrors {
  const input = form.value()
  return {
    sets: wholeNumberError(form.sets.value) ?? overLimit(input.sets, MAX_SETS, 'sets'),
    reps: wholeNumberError(form.reps.value) ?? overLimit(input.duration, MAX_DURATION, 'seconds'),
    weight: overLimit(input.weight, MAX_WEIGHT, 'kg'),
  }
}

/** A cardio item's plan fields over their limits (K90), each with its message. */
export function cardioPlanErrors(form: ReturnType<typeof useCardioForm>): PlanErrors {
  return {
    minutes: overLimit(form.minutesValue(), MAX_CARDIO_DURATION / 60, 'minutes'),
    distance: overLimit(form.distanceValue(), MAX_DISTANCE, 'km'),
  }
}

/**
 * A food's or a habit's plan fields with something wrong (K424, K428): a count's target
 * for a day, and its unit.
 */
export function measurePlanErrors(form: ReturnType<typeof useMeasureForm>): PlanErrors {
  return { perDay: form.perDayError(), unit: form.unitError() }
}

/** Whether any field has a message. */
export function hasPlanErrors(errors: PlanErrors): boolean {
  return Object.values(errors).some(Boolean)
}

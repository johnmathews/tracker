<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { MAX_TARGET } from '@/lib/storage'
import { wholeNumberError, wholeOnly, type useExerciseForm } from '@/composables/exerciseForm'
import type { useCardioForm } from '@/composables/cardioForm'
import { MEASURE_OPTIONS, type PlanKind } from '@/lib/trackerTypes'
import PerSideToggle from '@/components/PerSideToggle.vue'
import { InlineMessage } from '@/components/ui/inline-message'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { TextField, plainFieldClass } from '@/components/ui/text-field'

/** The plan's error messages, one per field that can be over its limit. */
export type PlanErrors = {
  sets?: string
  reps?: string
  weight?: string
  minutes?: string
  distance?: string
}

const props = withDefaults(
  defineProps<{
    /** What the item is: an exercise has sets, reps and weight; cardio time and distance; a food
     * only Times a week (the kind's `plan`, src/lib/trackerTypes.ts). */
    kind: PlanKind
    /** An exercise's Weight; false for a mobility item, which has none (W8). */
    weighted?: boolean
    form: ReturnType<typeof useExerciseForm>
    cardioForm: ReturnType<typeof useCardioForm>
    /** Times a week. */
    target: number
    errors: PlanErrors
    /** Prefix for the fields' ids, unique on the page. */
    idBase: string
  }>(),
  { weighted: true },
)
const emit = defineEmits<{
  /**
   * A field changed and is to be saved: a typed one when it loses focus (or on Enter), a choice
   * as it is pressed (K259). The form holds the new value as it is typed.
   */
  change: []
  'update:target': [value: number]
}>()

/** One row of the plan (K265): its fields side by side, wrapping on a narrow screen. */
const ROW =
  'flex flex-wrap items-start gap-x-[calc(var(--u)*48)] gap-y-[calc(var(--u)*24)] folded:gap-x-7 folded:gap-y-5'
/** A one- or two-digit number's field: Sets, Reps, Minutes. */
const NARROW = 'w-[max(4.5rem,calc(var(--u)*96))]'
/** A longer value's field: Distance in km. */
const MEDIUM = 'w-[max(11rem,calc(var(--u)*240))]'
function onMeasure(value: string): void {
  props.form.onMeasure(value)
  emit('change')
}
function onPerSide(value: boolean): void {
  props.form.onPerSide(value)
  emit('change')
}

/* ---- Times a week: a whole number from 0 to 7, typed like Sets (K266, K269). ---- */
const timesDraft = ref(String(props.target))
const timesError = ref<string | undefined>()
watch(
  () => props.target,
  (now) => {
    timesDraft.value = String(now)
    timesError.value = undefined
  },
)
function onTimesInput(ev: Event): void {
  const input = ev.target as HTMLInputElement
  input.value = timesDraft.value = wholeOnly(input.value)
}
/** Left or Enter: a good number is saved; an empty field takes the saved number back. */
function onTimesChange(): void {
  const text = timesDraft.value.trim()
  if (!text) {
    timesDraft.value = String(props.target)
    timesError.value = undefined
    return
  }
  const n = parseInt(text, 10)
  timesError.value =
    wholeNumberError(text) ?? (n > MAX_TARGET ? `Enter ${MAX_TARGET} or fewer.` : undefined)
  if (!timesError.value && n !== props.target) emit('update:target', n)
}

/* ---- Weight: Bodyweight, or In kg with the number beside the switch (K268). ---- */
const WEIGHT_OPTIONS = [
  { value: 'body', label: 'Bodyweight' },
  { value: 'kg', label: 'In kg' },
] as const
const kgInput = ref<HTMLInputElement | null>(null)
/** In kg, left with no number: says so; the plan keeps no weight until one is typed. */
const kgEmpty = ref(false)
function onWeightMode(value: string): void {
  const kg = value === 'kg'
  props.form.onWeightMode(kg)
  kgEmpty.value = false
  // In kg changes nothing saved until a number is typed; Bodyweight clears the weight.
  if (kg) void nextTick(() => kgInput.value?.focus())
  else emit('change')
}
function onKgInput(ev: Event): void {
  props.form.onWeightInput(ev)
  if (props.form.weight.value.trim()) kgEmpty.value = false
}
function onKgBlur(): void {
  kgEmpty.value = props.form.inKg.value && !props.form.weight.value.trim()
}
</script>

<!-- This week's plan's controls (ItemPage card), as the activity page shows them, new or not
     (K104, K259), in rows (K265). The first row is the numbers: an exercise's Sets and the amount,
     a cardio item's Minutes and Distance in km (K90), then Times a week, typed like them (K266);
     a food has Times a week alone. An exercise then has Measure (Reps, Time, Steps or Run, K238,
     K239) and Sides, then Weight: Bodyweight or In kg (K268), which a mobility item hasn't (W8).
     The typed fields are plain words (K262) that take whole numbers where a count is meant
     (K269). A run greys out Sets, the amount and Sides in place, empty (K239, K241), and keeps
     Weight and Times a week. -->
<template>
  <div class="flex flex-col gap-[calc(var(--u)*24)] folded:gap-5" data-slot="plan-fields">
    <div :class="ROW">
      <template v-if="kind === 'exercise'">
        <TextField
          :id="`${idBase}-sets`"
          :model-value="form.sets.value"
          label="Sets"
          maxlength="3"
          inputmode="numeric"
          plain
          :error="errors.sets"
          :disabled="form.run.value"
          :class="NARROW"
          data-field="sets"
          @input="form.onSetsInput"
          @change="emit('change')"
        />
        <TextField
          :id="`${idBase}-reps`"
          :model-value="form.reps.value"
          :label="form.amountLabel.value"
          inputmode="numeric"
          maxlength="5"
          plain
          :error="errors.reps"
          :disabled="form.run.value"
          :class="NARROW"
          data-field="reps"
          @input="form.onRepsInput"
          @change="emit('change')"
        />
      </template>
      <!-- A cardio item's time and distance (K90): either may stay blank. -->
      <template v-else-if="kind === 'cardio'">
        <TextField
          :id="`${idBase}-minutes`"
          :model-value="cardioForm.minutes.value"
          label="Minutes"
          inputmode="decimal"
          maxlength="7"
          placeholder="Add minutes"
          plain
          :error="errors.minutes"
          :class="NARROW"
          data-field="minutes"
          @input="cardioForm.onMinutesInput"
          @change="emit('change')"
        />
        <TextField
          :id="`${idBase}-distance`"
          :model-value="cardioForm.distance.value"
          label="Distance in km"
          inputmode="decimal"
          maxlength="7"
          placeholder="Add a distance"
          plain
          :error="errors.distance"
          :class="MEDIUM"
          data-field="distance"
          @input="cardioForm.onDistanceInput"
          @change="emit('change')"
        />
      </template>
      <TextField
        :id="`${idBase}-target`"
        :model-value="timesDraft"
        label="Times a week"
        inputmode="numeric"
        maxlength="3"
        plain
        :error="timesError"
        class="w-max min-w-[max(4.5rem,calc(var(--u)*96))]"
        data-field="target"
        @input="onTimesInput"
        @change="onTimesChange"
      />
    </div>
    <template v-if="kind === 'exercise'">
      <div :class="ROW">
        <SegmentedControl
          :model-value="form.measureChoice.value"
          label="Measure"
          :options="MEASURE_OPTIONS"
          data-field="measure"
          @update:model-value="onMeasure"
        />
        <PerSideToggle
          :model-value="form.perSide.value"
          :disabled="form.run.value"
          data-field="sides"
          @update:model-value="onPerSide"
        />
      </div>
      <div v-if="weighted" class="flex flex-col gap-1">
        <div class="flex flex-wrap items-end gap-x-4 gap-y-2">
          <SegmentedControl
            :model-value="form.inKg.value ? 'kg' : 'body'"
            label="Weight"
            :options="WEIGHT_OPTIONS"
            data-field="weight-mode"
            @update:model-value="onWeightMode"
          />
          <!-- In kg: the number beside the switch, plain like the other fields (K262). -->
          <span
            v-if="form.inKg.value"
            class="inline-flex h-(--set-control) items-center gap-1 text-(length:--set-text) text-ink"
          >
            <input
              :id="`${idBase}-weight`"
              ref="kgInput"
              :value="form.weight.value"
              :class="plainFieldClass"
              class="w-[4.5ch]"
              data-slot="text-field-input"
              data-plain
              data-field="weight"
              inputmode="decimal"
              maxlength="7"
              placeholder="0"
              aria-label="Weight in kg"
              :aria-invalid="errors.weight || kgEmpty ? 'true' : undefined"
              :aria-describedby="errors.weight || kgEmpty ? `${idBase}-weight-error` : undefined"
              @input="onKgInput"
              @change="emit('change')"
              @blur="onKgBlur"
            />
            <span aria-hidden="true">kg</span>
          </span>
        </div>
        <InlineMessage
          v-if="errors.weight || kgEmpty"
          :id="`${idBase}-weight-error`"
          tone="error"
          class="mt-1"
          >{{ errors.weight ?? 'Enter a weight.' }}</InlineMessage
        >
      </div>
    </template>
  </div>
</template>

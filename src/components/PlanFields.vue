<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { MAX_TARGET } from '@/lib/storage'
import { wholeNumberError, wholeOnly, type useExerciseForm } from '@/composables/exerciseForm'
import type { useCardioForm } from '@/composables/cardioForm'
import { MEASURE_OPTIONS, type PlanKind } from '@/lib/trackerTypes'
import PerSideToggle from '@/components/PerSideToggle.vue'
import { InlineMessage } from '@/components/ui/inline-message'
import { SegmentedControl } from '@/components/ui/segmented-control'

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

/**
 * The plan's numbers as one table (K328, mockup 261217-compact-activity-modal, Q2 A): the
 * kind's numbers as its headings over one row of boxes. An exercise's Sets, its amount (Reps,
 * Seconds or Steps, following Measure) and Times a week; a cardio item's Minutes, Distance in km
 * and Times a week; a food's Times a week alone. Each box is named by its heading.
 */
type Column = {
  key: 'sets' | 'reps' | 'minutes' | 'distance' | 'target'
  label: string
  value: string
  inputmode: 'numeric' | 'decimal'
  maxlength: string
  placeholder?: string
  error?: string
  disabled?: boolean
  /** The column's width: a short number's, or a heading longer than its number. */
  width: string
  onInput: (ev: Event) => void
  onChange: () => void
}
/** Sets, an amount, Minutes: 84u. */
const NUM = 'w-[max(84px,calc(var(--u)*84))]'
/** Minutes and Distance in km, whose words in an empty box are longer. */
const WIDE = 'w-[max(124px,calc(var(--u)*124))]'
/** Times a week: its heading's width. */
const TIMES = 'w-[max(124px,calc(var(--u)*124))]'
const columns = computed<Column[]>(() => {
  const change = () => emit('change')
  const times: Column = {
    key: 'target',
    label: 'Times a week',
    value: timesDraft.value,
    inputmode: 'numeric',
    maxlength: '3',
    error: timesError.value,
    width: TIMES,
    onInput: onTimesInput,
    onChange: onTimesChange,
  }
  if (props.kind === 'exercise') {
    const f = props.form
    return [
      {
        key: 'sets',
        label: 'Sets',
        value: f.sets.value,
        inputmode: 'numeric',
        maxlength: '3',
        error: props.errors.sets,
        disabled: f.run.value,
        width: NUM,
        onInput: f.onSetsInput,
        onChange: change,
      },
      {
        key: 'reps',
        label: f.amountLabel.value,
        value: f.reps.value,
        inputmode: 'numeric',
        maxlength: '5',
        error: props.errors.reps,
        disabled: f.run.value,
        width: NUM,
        onInput: f.onRepsInput,
        onChange: change,
      },
      times,
    ]
  }
  if (props.kind === 'cardio') {
    const c = props.cardioForm
    return [
      {
        key: 'minutes',
        label: 'Minutes',
        value: c.minutes.value,
        inputmode: 'decimal',
        maxlength: '7',
        placeholder: 'Add minutes',
        error: props.errors.minutes,
        width: WIDE,
        onInput: c.onMinutesInput,
        onChange: change,
      },
      {
        key: 'distance',
        label: 'Distance in km',
        value: c.distance.value,
        inputmode: 'decimal',
        maxlength: '7',
        placeholder: 'Add a distance',
        error: props.errors.distance,
        width: WIDE,
        onInput: c.onDistanceInput,
        onChange: change,
      },
      times,
    ]
  }
  return [times]
})
/** A line of the label column: a control's height. */
const LINE = 'min-h-(--set-control)'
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
     (K104, K259). The numbers are one table (K328): the kind's numbers as headings over one row of
     boxes. An exercise's Sets, the amount and Times a week; a cardio item's Minutes, Distance in
     km and Times a week (K90); a food's Times a week alone. Numbers get boxes, which take whole
     numbers where a count is meant (K269). An exercise then has Measure (Reps, Time, Steps or Run,
     K238, K239), Sides, and Weight: Bodyweight or In kg (K268), which a mobility item hasn't (W8),
     each label beside its choice in the label column (K321); folded, each label over it. In kg
     has its number in a box right after it, "kg" inside the box (K329). A run greys out Sets, the
     amount and Sides in place, empty (K239, K241), and keeps Weight and Times a week. -->
<template>
  <div class="flex flex-col gap-(--item-line-gap,8px)" data-slot="plan-fields">
    <table
      class="w-max border-separate border-spacing-0 overflow-hidden rounded-md border border-control-border bg-panel tabular-nums"
      data-slot="plan-table"
    >
      <thead>
        <tr>
          <th
            v-for="col in columns"
            :id="`${idBase}-${col.key}-label`"
            :key="col.key"
            scope="col"
            class="label border-b border-control-border px-2.5 pt-[5px] pb-1 text-left leading-[1.3] font-semibold whitespace-nowrap text-ink not-first:border-l"
            :class="[col.width, col.disabled && 'opacity-40']"
          >
            {{ col.label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td
            v-for="col in columns"
            :key="col.key"
            class="border-control-border p-0 not-first:border-l"
            :class="col.disabled && 'opacity-40'"
          >
            <input
              :id="`${idBase}-${col.key}`"
              :value="col.value"
              :inputmode="col.inputmode"
              :maxlength="col.maxlength"
              :placeholder="col.placeholder"
              :disabled="col.disabled"
              :aria-labelledby="`${idBase}-${col.key}-label`"
              :aria-invalid="col.error ? 'true' : undefined"
              :aria-describedby="col.error ? `${idBase}-${col.key}-error` : undefined"
              :data-field="col.key"
              data-slot="plan-table-input"
              class="block h-(--set-control) w-full min-w-0 border-0 bg-transparent px-2.5 font-sans text-(length:--set-text) text-ink tabular-nums -outline-offset-2 placeholder:text-ink-secondary disabled:cursor-not-allowed aria-invalid:underline aria-invalid:decoration-error-ink aria-invalid:decoration-2 aria-invalid:underline-offset-4"
              @input="col.onInput"
              @change="col.onChange"
            />
          </td>
        </tr>
      </tbody>
    </table>
    <template v-for="col in columns" :key="col.key">
      <InlineMessage v-if="col.error" :id="`${idBase}-${col.key}-error`" tone="error">{{
        col.error
      }}</InlineMessage>
    </template>
    <template v-if="kind === 'exercise'">
      <SegmentedControl
        :model-value="form.measureChoice.value"
        label="Measure"
        :options="MEASURE_OPTIONS"
        :class="LINE"
        data-field="measure"
        @update:model-value="onMeasure"
      />
      <PerSideToggle
        :model-value="form.perSide.value"
        :disabled="form.run.value"
        :class="LINE"
        data-field="sides"
        @update:model-value="onPerSide"
      />
      <div v-if="weighted" class="flex flex-col gap-1">
        <SegmentedControl
          :model-value="form.inKg.value ? 'kg' : 'body'"
          label="Weight"
          :options="WEIGHT_OPTIONS"
          :class="LINE"
          data-field="weight-mode"
          @update:model-value="onWeightMode"
        >
          <!-- In kg: its number in a box right after it, "kg" inside the box (K329). -->
          <span
            v-if="form.inKg.value"
            class="inline-flex h-(--set-control) w-[max(92px,calc(var(--u)*92))] flex-none items-center rounded-sm border border-control-border bg-panel px-2.5 text-(length:--set-text) focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus"
            data-slot="kg-field"
          >
            <input
              :id="`${idBase}-weight`"
              ref="kgInput"
              :value="form.weight.value"
              class="w-full min-w-0 border-0 bg-transparent p-0 font-sans text-ink tabular-nums outline-none placeholder:text-ink-secondary aria-invalid:underline aria-invalid:decoration-error-ink aria-invalid:decoration-2 aria-invalid:underline-offset-4"
              data-slot="kg-field-input"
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
            <span class="flex-none pl-1 text-ink-secondary" aria-hidden="true">kg</span>
          </span>
        </SegmentedControl>
        <InlineMessage
          v-if="errors.weight || kgEmpty"
          :id="`${idBase}-weight-error`"
          tone="error"
          class="mt-1 ml-[calc(var(--label-col)+var(--label-gap))] folded:ml-0"
          >{{ errors.weight ?? 'Enter a weight.' }}</InlineMessage
        >
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { MAX_TARGET } from '@/lib/storage'
import { wholeNumberError, wholeOnly, type useExerciseForm } from '@/composables/exerciseForm'
import type { useCardioForm } from '@/composables/cardioForm'
import type { useMeasureForm } from '@/composables/measureForm'
import { LOG_OPTIONS, MEASURE_OPTIONS, type PlanKind } from '@/lib/trackerTypes'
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
  perDay?: string
}

const props = withDefaults(
  defineProps<{
    /** What the item is: an exercise has sets, reps and weight; cardio time and distance; a
     * food or a habit its measure (the kind's `plan`, src/lib/trackerTypes.ts). */
    kind: PlanKind
    /** An exercise's Weight; false for a mobility item, which has none (W8). */
    weighted?: boolean
    form: ReturnType<typeof useExerciseForm>
    cardioForm: ReturnType<typeof useCardioForm>
    /** A food's or a habit's measure, with a count's target for a day and unit (K424). */
    measureForm: ReturnType<typeof useMeasureForm>
    /** Times a week. */
    target: number
    errors: PlanErrors
    /** Prefix for the fields' ids, unique on the page. */
    idBase: string
    /**
     * The page's content is under 440px wide (K348; ItemPage measures it): the numbers are rows,
     * each label beside a short box, in place of the row of boxes.
     */
    narrow?: boolean
  }>(),
  { weighted: true, narrow: false },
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
 * The plan's numbers (K406, mockup 261223-calm-activity-modal, Q2 B; it replaced K328's table):
 * the kind's numbers as separate boxes, each with its label over it. An exercise's Sets, its
 * amount (Reps, Seconds or Steps, following Measure) and Times a week; a cardio item's Minutes,
 * Distance in km and Times a week; a food's or a habit's Times a week, after A day and Unit when it
 * is a count (K424). Each box is named by its
 * `<label for>`, drawn at the modal's label size. On a narrow page (K348) the same columns are
 * rows: `rowLabel` in the label column, the box with `unit` inside, `unitWords` finishing the
 * label for a screen reader, and `rowPlaceholder` in an empty one.
 */
type Column = {
  key: 'sets' | 'reps' | 'minutes' | 'distance' | 'perDay' | 'unit' | 'target'
  label: string
  value: string
  inputmode: 'numeric' | 'decimal' | 'text'
  maxlength: string
  placeholder?: string
  error?: string
  disabled?: boolean
  /** The box's width: a short number's, or room for the words and unit of an empty one. */
  width: string
  /** A row's label, when it isn't the heading: cardio's Time and Distance. */
  rowLabel?: string
  /** The unit inside a row's box, drawn only ("min", "km"). */
  unit?: string
  /** The unit in words after a row's label, for a screen reader: "in minutes". */
  unitWords?: string
  /** A row's empty box, when not the heading's hint: "Add". */
  rowPlaceholder?: string
  onInput: (ev: Event) => void
  onChange: () => void
}
/** Sets and an amount: 92u, as In kg's box. */
const NUM = 'w-[max(92px,calc(var(--u)*92))]'
/** Minutes and Distance in km, whose words in an empty box are longer, and a unit sits inside. */
const WIDE = 'w-[max(164px,calc(var(--u)*164))]'
/** Times a week, and a count's unit: 120u. */
const TIMES = 'w-[max(120px,calc(var(--u)*120))]'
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
        rowLabel: 'Time',
        unit: 'min',
        unitWords: 'in minutes',
        rowPlaceholder: 'Add',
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
        rowLabel: 'Distance',
        unit: 'km',
        unitWords: 'in km',
        rowPlaceholder: 'Add',
        onInput: c.onDistanceInput,
        onChange: change,
      },
      times,
    ]
  }
  const m = props.measureForm
  if (m.measure.value !== 'count') return [times]
  const settle = () => {
    m.settle()
    change()
  }
  return [
    {
      key: 'perDay',
      label: 'A day',
      value: m.perDay.value,
      inputmode: 'numeric',
      maxlength: '3',
      error: props.errors.perDay,
      width: NUM,
      onInput: m.onPerDayInput,
      onChange: settle,
    },
    {
      key: 'unit',
      label: 'Unit',
      value: m.unit.value,
      inputmode: 'text',
      maxlength: String(m.maxUnit),
      placeholder: 'cups',
      width: TIMES,
      onInput: m.onUnitInput,
      onChange: settle,
    },
    times,
  ]
})
/** A line of the label column: a control's height. */
const LINE = 'min-h-(--set-control)'
function onMeasure(value: string): void {
  props.form.onMeasure(value)
  emit('change')
}
function onLogMeasure(value: string): void {
  props.measureForm.onMeasure(value)
  emit('change')
}
function onPerSide(value: boolean): void {
  props.form.onPerSide(value)
  emit('change')
}
/** A press on a box outside its number (its edge, its unit, its touch strip, K349) puts the cursor
 * in the number: a plan row's box, and In kg's. */
function focusBox(ev: MouseEvent): void {
  const input = (ev.currentTarget as HTMLElement).querySelector('input')
  if (input && ev.target !== input && !input.disabled) input.focus()
}
/** Weight on a narrow page: the switch keeps its width, and In kg's box gives way down to 64px,
 * so it stays on In kg's line (K329) rather than wrap under it. */
const WEIGHT_NARROW =
  '[&_[data-slot=segmented-control-value]]:flex-nowrap [&_[role=group]]:flex-none'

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
     (K104, K259). The numbers are separate boxes (K406), each with its label over it: an
     exercise's Sets, the amount and Times a week; a cardio item's Minutes, Distance in km and
     Times a week (K90); a food's or a habit's Times a week, with A day and Unit before it on a
     count, then Measure: Yes or no, Traffic light or Count (K424). On a narrow page (`narrow`: the page's
     content under 440px, K348; mockup 261219-phone-plan-fields, Q1 A) the same numbers are rows
     instead, each a `<label for>` in the label column beside a 96px box, its unit inside ("min",
     "km"): a cardio item's read Time and Distance there, an empty box "Add"; a food's one row.
     Numbers get boxes, which take whole numbers where a count is meant (K269). An exercise then has
     Measure (Reps, Time, Steps or Run, K238, K239), Sides, and Weight: Bodyweight or In kg (K268),
     which a mobility item hasn't (W8), each label beside its choice in the label column (K321);
     folded, each label over it. In kg has its number in a box right after it, "kg" inside the box
     (K329); on a narrow page the box gives way down to 64px rather than leave In kg's line. A run
     greys out Sets, the amount and Sides in place, empty (K239, K241), and keeps Weight and Times a
     week. Folded, every box and choice is drawn 36px with a 44px touch area (K349, main.css). -->
<template>
  <div
    class="flex flex-col gap-(--item-line-gap,8px)"
    data-slot="plan-fields"
    :data-narrow="narrow ? '' : undefined"
  >
    <!-- A narrow page (K348): a row to each number, its label in the label column, a 96px box
         beside it with its unit inside, 8px apart so the boxes' touch areas meet (K349). -->
    <div
      v-if="narrow"
      :id="`${idBase}-plan-rows`"
      class="flex flex-col gap-2"
      data-slot="plan-rows"
      data-testid="plan-rows"
    >
      <div
        v-for="col in columns"
        :key="col.key"
        class="grid grid-cols-[var(--label-col)_max(96px,calc(var(--u)*96))] items-center gap-x-(--label-gap)"
        :class="col.disabled && 'opacity-40'"
        data-slot="plan-row"
        :data-testid="`plan-row-${col.key}`"
      >
        <label
          :id="`${idBase}-${col.key}-label`"
          :for="`${idBase}-${col.key}`"
          class="label text-(length:--set-label) leading-[1.3] text-ink"
          data-slot="plan-row-label"
          >{{ col.rowLabel ?? col.label
          }}<span v-if="col.unitWords" class="sr-only">{{ ` ${col.unitWords}` }}</span></label
        >
        <!-- The box's edge, its unit and its touch strip (K349) are its number's: a press there
             puts the cursor in it. The number is the keyboard's stop, so the box needs no key. -->
        <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events, vuejs-accessibility/no-static-element-interactions -->
        <span
          class="relative flex h-(--set-control) min-w-0 cursor-text items-center rounded-sm border border-control-border bg-panel px-2.5 text-(length:--set-text) focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus has-[input:disabled]:cursor-not-allowed"
          data-slot="plan-row-box"
          @click="focusBox"
        >
          <input
            :id="`${idBase}-${col.key}`"
            :value="col.value"
            :inputmode="col.inputmode"
            :maxlength="col.maxlength"
            :placeholder="col.rowPlaceholder ?? col.placeholder"
            :disabled="col.disabled"
            :aria-invalid="col.error ? 'true' : undefined"
            :aria-describedby="col.error ? `${idBase}-${col.key}-error` : undefined"
            :data-field="col.key"
            data-slot="plan-row-input"
            class="relative z-1 h-full w-0 min-w-0 flex-1 border-0 bg-transparent p-0 font-sans text-ink tabular-nums outline-none placeholder:text-ink-secondary disabled:cursor-not-allowed aria-invalid:underline aria-invalid:decoration-error-ink aria-invalid:decoration-2 aria-invalid:underline-offset-4"
            @input="col.onInput"
            @change="col.onChange"
          />
          <span
            v-if="col.unit"
            class="flex-none pl-1 text-ink-secondary"
            aria-hidden="true"
            data-slot="plan-row-unit"
            >{{ col.unit }}</span
          >
        </span>
      </div>
    </div>
    <!-- A wide page (K406, mockup 261223-calm-activity-modal, Q2 B): each number its own box with
         its label over it, drawn as In kg's box is. -->
    <div
      v-else
      class="flex flex-wrap items-start gap-x-[max(16px,calc(var(--u)*16))] gap-y-2"
      data-slot="plan-boxes"
      data-testid="plan-boxes"
    >
      <div
        v-for="col in columns"
        :key="col.key"
        class="flex flex-col gap-1"
        :class="col.disabled && 'opacity-40'"
        data-slot="plan-box-field"
        :data-testid="`plan-box-${col.key}`"
      >
        <label
          :id="`${idBase}-${col.key}-label`"
          :for="`${idBase}-${col.key}`"
          class="label text-(length:--set-label) leading-[1.3] font-semibold whitespace-nowrap text-ink"
          data-slot="plan-box-label"
          >{{ col.label }}</label
        >
        <!-- The box's edge and its unit are its number's: a press there puts the cursor in it. -->
        <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events, vuejs-accessibility/no-static-element-interactions -->
        <span
          class="relative flex h-(--set-control) cursor-text items-center rounded-sm border border-control-border bg-panel px-2.5 text-(length:--set-text) focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus has-[input:disabled]:cursor-not-allowed"
          :class="col.width"
          data-slot="plan-box"
          @click="focusBox"
        >
          <input
            :id="`${idBase}-${col.key}`"
            :value="col.value"
            :inputmode="col.inputmode"
            :maxlength="col.maxlength"
            :placeholder="col.placeholder"
            :disabled="col.disabled"
            :aria-invalid="col.error ? 'true' : undefined"
            :aria-describedby="col.error ? `${idBase}-${col.key}-error` : undefined"
            :data-field="col.key"
            data-slot="plan-box-input"
            class="relative z-1 h-full w-0 min-w-0 flex-1 border-0 bg-transparent p-0 font-sans text-ink tabular-nums outline-none placeholder:text-ink-secondary disabled:cursor-not-allowed aria-invalid:underline aria-invalid:decoration-error-ink aria-invalid:decoration-2 aria-invalid:underline-offset-4"
            @input="col.onInput"
            @change="col.onChange"
          />
          <span
            v-if="col.unit"
            class="flex-none pl-1 text-ink-secondary"
            aria-hidden="true"
            data-slot="plan-box-unit"
            >{{ col.unit }}</span
          >
        </span>
      </div>
    </div>
    <template v-for="col in columns" :key="col.key">
      <InlineMessage v-if="col.error" :id="`${idBase}-${col.key}-error`" tone="error">{{
        col.error
      }}</InlineMessage>
    </template>
    <SegmentedControl
      v-if="kind === 'food'"
      :model-value="measureForm.measure.value"
      label="Measure"
      :options="LOG_OPTIONS"
      :class="LINE"
      data-field="measure"
      @update:model-value="onLogMeasure"
    />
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
          :class="[LINE, narrow && WEIGHT_NARROW]"
          data-field="weight-mode"
          @update:model-value="onWeightMode"
        >
          <!-- In kg: its number in a box right after it, "kg" inside the box (K329). A press on
               the box's edge, "kg" or its touch strip (K349) puts the cursor in it. -->
          <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events, vuejs-accessibility/no-static-element-interactions -->
          <span
            v-if="form.inKg.value"
            class="inline-flex h-(--set-control) items-center rounded-sm border border-control-border bg-panel px-2.5 text-(length:--set-text) focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus"
            :class="
              narrow
                ? 'min-w-16 flex-[0_1_max(92px,calc(var(--u)*92))]'
                : 'w-[max(92px,calc(var(--u)*92))] flex-none'
            "
            data-slot="kg-field"
            @click="focusBox"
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

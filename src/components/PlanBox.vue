<script lang="ts">
/** One of a plan's boxes: its value, how it is typed, and what it says when something is wrong. */
export type PlanBoxField = {
  key: 'sets' | 'reps' | 'minutes' | 'distance' | 'perDay' | 'unit' | 'target'
  /** Its label over the box, or its name where the words around it are its label (the goal). */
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
  /** The unit inside the box, drawn only ("min", "km"). */
  unit?: string
  /** The unit in words after a row's label, for a screen reader: "in minutes". */
  unitWords?: string
  /** A row's empty box, when not the heading's hint: "Add". */
  rowPlaceholder?: string
  onInput: (ev: Event) => void
  onChange: () => void
}

/** A press on a box outside its number (its edge, its unit, its touch strip, K349) puts the cursor
 * in the number: a plan's box, and In kg's. */
export function focusBox(ev: MouseEvent): void {
  const input = (ev.currentTarget as HTMLElement).querySelector('input')
  if (input && ev.target !== input && !input.disabled) input.focus()
}
</script>

<script setup lang="ts">
withDefaults(
  defineProps<{
    field: PlanBoxField
    /** The page's prefix: the input is `<idBase>-<key>`, its message `<idBase>-<key>-error`. */
    idBase: string
    /** A narrow page's row (K348): as wide as its column, and an empty box may say "Add". */
    row?: boolean
    /** Named by `field.label` itself, where no `<label for>` names it: a box in the goal. */
    named?: boolean
  }>(),
  { row: false, named: false },
)
</script>

<!-- One box of an activity's plan (ItemPage card): `--set-control` tall on `panel` with a 1px
     `control-border` edge, its value plain inside it and its unit after. PlanFields draws an
     exercise's and a cardio item's numbers in them, over (K406) or beside (K348) their labels, and a
     food's or a habit's goal, in a sentence (K428). -->
<template>
  <!-- The box's edge, its unit and its touch strip (K349) are its number's: a press there puts the
       cursor in it. The number is the keyboard's stop, so the box needs no key. -->
  <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events, vuejs-accessibility/no-static-element-interactions -->
  <span
    class="relative flex h-(--set-control) cursor-text items-center rounded-sm border border-control-border bg-panel px-2.5 text-(length:--set-text) focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-focus has-[input:disabled]:cursor-not-allowed"
    :class="row ? 'min-w-0' : field.width"
    :data-slot="row ? 'plan-row-box' : 'plan-box'"
    @click="focusBox"
  >
    <input
      :id="`${idBase}-${field.key}`"
      :value="field.value"
      :inputmode="field.inputmode"
      :autocapitalize="field.inputmode === 'text' ? 'none' : undefined"
      :maxlength="field.maxlength"
      :placeholder="(row && field.rowPlaceholder) || field.placeholder"
      :disabled="field.disabled"
      :aria-label="named ? field.label : undefined"
      :aria-invalid="field.error ? 'true' : undefined"
      :aria-describedby="field.error ? `${idBase}-${field.key}-error` : undefined"
      :data-field="field.key"
      :data-slot="row ? 'plan-row-input' : 'plan-box-input'"
      class="relative z-1 h-full w-0 min-w-0 flex-1 border-0 bg-transparent p-0 font-sans text-ink tabular-nums outline-none placeholder:text-ink-secondary disabled:cursor-not-allowed aria-invalid:underline aria-invalid:decoration-error-ink aria-invalid:decoration-2 aria-invalid:underline-offset-4"
      @input="field.onInput"
      @change="field.onChange"
    />
    <span
      v-if="field.unit"
      class="flex-none pl-1 text-ink-secondary"
      aria-hidden="true"
      :data-slot="row ? 'plan-row-unit' : 'plan-box-unit'"
      >{{ field.unit }}</span
    >
  </span>
</template>

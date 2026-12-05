<script setup lang="ts">
import { computed, useId, type HTMLAttributes } from 'vue'
import { RadioGroupIndicator, RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { cn } from '@/lib/utils'
import { radioCardVariants, radioDotVariants, radioPictureVariants } from '.'

/** `hint`: a line saying what the option means, in place of a picture ("See your plans…"). */
type Option = { value: string; label: string; hint?: string }

const props = defineProps<{
  /** The visible label above the list ("Marks"); it names the radiogroup. */
  label: string
  /** The choices, in sentence case, each short enough for one line. */
  options: Option[]
  /**
   * Short rows in columns (K205): for many choices that are a word each, with no line ("Press
   * animation"). Two to a row on a phone, as many as fit at 150px elsewhere. With a `picture`, each
   * row ends in a swatch (K218, RadioCardSwatch: "Rest day colour"): as many as fit at 170px, one
   * to a row on a phone, each on one line.
   */
  columns?: boolean
  /** Classes for the wrapper, for layout. */
  class?: HTMLAttributes['class']
}>()

const model = defineModel<string>({ required: true })

const slots = defineSlots<{
  /** What the option chooses, drawn on its row (the Marks setting: the set's three marks). */
  picture?: (props: { option: Option }) => unknown
}>()

const labelId = useId()
/** Short rows that each end in a swatch (K218): `columns` with a picture. */
const swatches = computed(() => !!props.columns && !!slots.picture)

// Single choice that never empties: anything but one of the options' values is ignored.
function onValue(value: unknown): void {
  if (typeof value === 'string' && props.options.some((o) => o.value === value)) {
    model.value = value
  }
}
</script>

<!--
  A list of choices, exactly one chosen (brand/design-system/project/components/RadioCard): the
  label, then a bordered row per option with a radio dot, its name and its picture (a swatch, on
  short rows in columns). Built on Reka UI's RadioGroup: a radiogroup labelled by the visible label,
  each row a role="radio" button; Tab reaches the chosen row and the arrow keys move between rows
  and choose them.
-->
<template>
  <div
    data-slot="radio-card"
    :data-columns="columns ? '' : undefined"
    :data-swatches="swatches ? '' : undefined"
    :class="cn('flex flex-col gap-2', props.class)"
  >
    <span :id="labelId" data-slot="radio-card-label" class="label text-ink">{{ label }}</span>
    <RadioGroupRoot
      :model-value="model"
      :aria-labelledby="labelId"
      orientation="vertical"
      :class="
        swatches
          ? 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,170px),1fr))] gap-2 max-sm:grid-cols-1'
          : columns
            ? 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,150px),1fr))] gap-2 max-sm:grid-cols-2'
            : 'flex flex-col gap-2'
      "
      @update:model-value="onValue"
    >
      <RadioGroupItem
        v-for="option in options"
        :key="option.value"
        :value="option.value"
        data-slot="radio-card-option"
        :class="radioCardVariants({ hint: !!option.hint, short: !!columns && !option.hint })"
        :aria-labelledby="option.hint ? `${labelId}-${option.value}` : undefined"
        :aria-describedby="option.hint ? `${labelId}-${option.value}-hint` : undefined"
      >
        <span
          data-slot="radio-card-dot"
          aria-hidden="true"
          :class="radioDotVariants({ hint: !!option.hint })"
        >
          <RadioGroupIndicator class="size-2.5 rounded-full bg-ink" />
        </span>
        <span v-if="option.hint" class="flex min-w-0 flex-1 flex-col gap-0.5">
          <span
            :id="`${labelId}-${option.value}`"
            data-slot="radio-card-name"
            class="body font-semibold"
            >{{ option.label }}</span
          >
          <span
            :id="`${labelId}-${option.value}-hint`"
            data-slot="radio-card-hint"
            class="caption text-ink-secondary"
            >{{ option.hint }}</span
          >
        </span>
        <span v-else data-slot="radio-card-name" class="body min-w-0 flex-1">{{
          option.label
        }}</span>
        <span
          v-if="$slots.picture"
          data-slot="radio-card-picture"
          aria-hidden="true"
          :class="radioPictureVariants({ swatch: swatches })"
        >
          <slot name="picture" :option="option" />
        </span>
      </RadioGroupItem>
    </RadioGroupRoot>
  </div>
</template>

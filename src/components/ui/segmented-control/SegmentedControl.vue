<script setup lang="ts">
import { useId, type HTMLAttributes } from 'vue'
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui'
import { cn } from '@/lib/utils'
import { useLabelColumn } from '@/lib/labelColumn'
import { segmentedControlVariants, segmentVariants } from '.'

/** A visible label ("Theme"), or, when the segment words name the choice themselves
 * (Today | Week), an aria-label ("View") instead. One of the two is required. */
type Naming = { label: string; ariaLabel?: undefined } | { ariaLabel: string; label?: undefined }

const props = defineProps<
  Naming & {
    /** Two or three short options, in sentence case; four or five one-word ones when the row
     * fits a 375px phone (Measure, K241). */
    options: readonly { value: string; label: string }[]
    /** Only when the setting cannot change or does not apply (a run's Sides, K239). The control
     * and its label fade to 40% (K241). */
    disabled?: boolean
    /** The id of a hint the caller draws under it: the group's description. */
    describedby?: string
    /** Classes for the wrapper, for layout. */
    class?: HTMLAttributes['class']
  }
>()

const model = defineModel<string>({ required: true })

defineSlots<{
  /** Content after the segments, beside them: Weight's number in kg (K268). */
  default?: () => unknown
}>()

/**
 * In a label column (the activity's page, K321): the label at the left and the segments to its
 * right, or under it when they don't fit beside it.
 */
const beside = useLabelColumn()

const labelId = useId()

if (!props.label && !props.ariaLabel) {
  console.warn('[SegmentedControl] needs a label or an ariaLabel; rendering nothing.')
}

// Single choice that never empties: Reka reports pressing the chosen segment as no value, which
// is ignored, so the pressed segment stays pressed.
function onValue(value: unknown): void {
  if (typeof value === 'string' && value !== '') model.value = value
}
</script>

<template>
  <div
    v-if="label || ariaLabel"
    data-slot="segmented-control"
    :data-beside="beside ? '' : undefined"
    :class="
      cn(
        'flex max-w-full',
        beside
          ? 'flex-row flex-wrap items-center gap-x-(--label-gap) gap-y-2'
          : 'flex-col items-start gap-1',
        disabled && 'opacity-40',
        props.class,
      )
    "
  >
    <span
      v-if="label"
      :id="labelId"
      data-slot="segmented-control-label"
      class="label text-ink"
      :class="beside && 'shrink-0 grow-0 basis-(--label-col)'"
    >
      {{ label }}
    </span>
    <div
      data-slot="segmented-control-value"
      class="flex max-w-full flex-wrap items-center gap-x-3 gap-y-2"
    >
      <ToggleGroupRoot
        type="single"
        :model-value="model"
        :disabled="disabled"
        :aria-labelledby="label ? labelId : undefined"
        :aria-label="label ? undefined : ariaLabel"
        :aria-disabled="disabled ? 'true' : undefined"
        :aria-describedby="describedby"
        :class="segmentedControlVariants()"
        @update:model-value="onValue"
      >
        <ToggleGroupItem
          v-for="option in options"
          :key="option.value"
          :value="option.value"
          :class="segmentVariants()"
        >
          {{ option.label }}
        </ToggleGroupItem>
      </ToggleGroupRoot>
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { cn } from '@/lib/utils'
import type { ColourOption } from '.'

const props = defineProps<{
  /** The group's accessible name, saying what the colour is for: "Colour for Kettlebells". */
  label: string
  /** The colours in order, None first; each label is its swatch's accessible name and tooltip. */
  options: readonly ColourOption[]
  /** Classes for the row, for layout. */
  class?: HTMLAttributes['class']
}>()

const model = defineModel<string>({ required: true })

// Single choice that never empties: anything but one of the options' values is ignored.
function onValue(value: unknown): void {
  if (typeof value === 'string' && props.options.some((o) => o.value === value)) {
    model.value = value
  }
}
</script>

<!--
  A row of colours, exactly one chosen (brand/design-system/project/components/ColourSwatches,
  K435): a 24px disc of each in a 40 by 44px target, None a ring struck through, the chosen one in a
  2px ink ring. Folded, the row is as wide as its place and its targets share it. Reka's RadioGroup
  gives the roles and the keys: one Tab stop, and the arrows move and pick.
-->
<template>
  <RadioGroupRoot
    :model-value="model"
    :aria-label="label"
    data-slot="colour-swatches"
    :class="cn('flex', props.class)"
    @update:model-value="onValue"
  >
    <RadioGroupItem
      v-for="option in options"
      :key="option.value"
      :value="option.value"
      :aria-label="option.label"
      :title="option.label"
      :data-colour="option.value"
      data-slot="colour-swatch"
      class="group grid h-[max(44px,calc(var(--u)*44))] w-[max(40px,calc(var(--u)*40))] flex-none cursor-pointer place-items-center rounded-md bg-transparent p-0 folded:w-auto folded:max-w-14 folded:flex-1"
    >
      <span
        aria-hidden="true"
        class="block size-[max(24px,calc(var(--u)*24))] rounded-full group-hover:outline-[1.5px] group-hover:outline-offset-2 group-hover:outline-control-border group-aria-checked:outline-2 group-aria-checked:outline-offset-3 group-aria-checked:outline-ink"
        :class="option.tint && 'bg-tracker'"
        :style="option.tint ? { '--tracker': option.tint } : undefined"
      >
        <svg
          v-if="!option.tint"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          class="block size-full text-control-border"
        >
          <circle cx="12" cy="12" r="11.25" />
          <path d="M4 20 20 4" />
        </svg>
      </span>
    </RadioGroupItem>
  </RadioGroupRoot>
</template>

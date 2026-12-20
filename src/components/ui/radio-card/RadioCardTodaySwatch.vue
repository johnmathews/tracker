<script setup lang="ts">
import type { TodayBorder } from '@/lib/storage'

defineProps<{
  /** The colour it shows: its own `data-today-border` points `--today-line` at it (main.css). */
  colour: Exclude<TodayBorder, 'none'>
  /** Fill today's name (K353): the swatch is filled with the colour, its word in the colour's -on. */
  fill?: boolean
}>()
</script>

<!--
  A today swatch in columns (brand/design-system/project/components/RadioCard, K352): a little day's
  name, "Sat", inside today's border in the colour, 52px square (44px on a phone) at 10px corners,
  for RadioCard's `picture` slot on a short row. With Fill today's name on it is filled with the
  colour and "Sat" takes the colour's -on, as today's name in the week. Hidden from screen readers:
  the row is named by its option alone. It keeps its colours in every state of the row.
-->
<template>
  <span
    data-slot="radio-card-today-swatch"
    :data-today-border="colour"
    :data-fill="fill ? '' : undefined"
    aria-hidden="true"
    class="inline-flex size-13 shrink-0 items-center justify-center rounded-[10px] border-[2.5px] border-today text-[15px] leading-[18px] font-semibold max-sm:size-11"
    :class="fill ? 'bg-today text-today-on' : 'text-ink'"
  >
    Sat
  </span>
</template>

<script setup lang="ts">
import type { TodayBorder } from '@/lib/accountSettings'

defineProps<{
  /** The colour it shows: its own `data-today-border` points `--today-line` at it (main.css). */
  colour: Exclude<TodayBorder, 'none'>
}>()
</script>

<!--
  A today swatch in columns (brand/design-system/project/components/RadioCard, K363): a little day's
  name, "Sat", filled with the colour and in the colour's -on, as today's name is in the week, 52px
  square (44px on a phone) at 10px corners, for RadioCard's `picture` slot on a short row. No line:
  today's highlight draws none. Hidden from screen readers: the row is named by its option alone.
  It keeps its colours in every state of the row.
-->
<template>
  <span
    data-slot="radio-card-today-swatch"
    :data-today-border="colour"
    aria-hidden="true"
    class="inline-flex size-13 shrink-0 items-center justify-center rounded-[10px] bg-today text-[15px] leading-[18px] font-semibold text-today-on max-sm:size-11"
  >
    Sat
  </span>
</template>

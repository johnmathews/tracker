<script setup lang="ts">
import type { RecommendedColour } from '@/lib/accountSettings'
import { DayMarkDrawing } from '@/components/ui/day-mark'

defineProps<{
  /** The colour it shows: its own `data-recommended-colour` points `--recommended` at it (main.css). */
  colour: Exclude<RecommendedColour, 'none'>
}>()
</script>

<!--
  A recommended day's swatch in columns (brand/design-system/project/components/RadioCard, K416): an
  empty day's box with its border in the colour, as the week draws it, 52px square (44px on a
  phone), for RadioCard's `picture` slot on a short row. Hidden from screen readers: the row is
  named by its option alone. It keeps its colour in every state of the row.
-->
<template>
  <span
    data-slot="radio-card-recommended-swatch"
    :data-recommended-colour="colour"
    aria-hidden="true"
    class="inline-flex size-13 shrink-0 items-center justify-center max-sm:size-11"
  >
    <DayMarkDrawing :mark="null" recommended class="size-full" />
  </span>
</template>

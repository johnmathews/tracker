<script setup lang="ts">
import type { RestColour } from '@/lib/accountSettings'

defineProps<{
  /** The colour it shows: its own `data-rest-colour` points the rest roles at that pair (K225). */
  colour: RestColour
}>()
</script>

<!--
  A swatch in columns (brand/design-system/project/components/RadioCard, K218): the colour's band,
  52px square (44px on a phone) at radius-lg, holding "Wed" over "rest" in the colour's ink, for
  RadioCard's `picture` slot on a short row. Hidden from screen readers: the row is named by its
  option alone. It keeps its colours in every state of the row.
-->
<template>
  <span
    data-slot="radio-card-swatch"
    :data-rest-colour="colour"
    aria-hidden="true"
    class="inline-flex size-13 shrink-0 flex-col items-center justify-center rounded-lg bg-rest-band text-rest max-sm:size-11"
  >
    <span class="text-[15px] leading-[18px] font-semibold">Wed</span>
    <span class="font-serif text-[14px] leading-4 italic">rest</span>
  </span>
</template>

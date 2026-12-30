<script setup lang="ts">
import { PAIRS } from '@/lib/itemPage'

defineProps<{
  /** Each label with its value, in order. */
  rows: readonly (readonly [string, string])[]
}>()
</script>

<!-- A plan that can't change, as words (ItemPage card): each label beside its value. -->
<template>
  <dl :class="PAIRS">
    <template v-for="[label, value] in rows" :key="label">
      <dt class="label text-(length:--set-label) leading-snug text-ink">{{ label }}</dt>
      <dd class="body text-(length:--set-text) leading-normal text-ink">{{ value }}</dd>
    </template>
  </dl>
</template>

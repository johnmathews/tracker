<script setup lang="ts">
defineProps<{
  /** How many items the groups and the foot are short of their fullest. */
  rows: number
}>()
</script>

<!--
  The height of the items a screen leaves out, at the end of the body (K441). A low window takes the
  space over the headings from what the body has, so a body with fewer items would put its groups
  lower. With this it has as much to hold on every screen, and they stand still. Once that space is
  at its least, this gives way before the body scrolls. A short screen's groups are columns: none.
-->
<template>
  <div
    aria-hidden="true"
    class="min-h-0 shrink grow-0 low:hidden"
    :style="{ flexBasis: `calc(${rows} * (var(--side-row) + 2px))` }"
  ></div>
</template>

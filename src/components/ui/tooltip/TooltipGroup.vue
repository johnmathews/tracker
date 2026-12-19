<script setup lang="ts">
import { TooltipProvider } from 'reka-ui'
import { TOOLTIP_TIMING } from '.'

defineSlots<{
  /** A row of icons, each in its own Tooltip (the bar's, the band's). */
  default: () => unknown
}>()
</script>

<!--
  One timer for a row of Tooltips (K336): the first bubble waits 400ms of hover, and moving to the
  next icon within 300ms shows its bubble at once. It renders no element.
-->
<template>
  <TooltipProvider v-bind="TOOLTIP_TIMING">
    <slot />
  </TooltipProvider>
</template>

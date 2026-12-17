<!-- eslint-disable vue/multi-word-component-names -- shadcn-vue's name; it lives in components/ui/ -->
<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { TooltipContent, TooltipProvider, TooltipRoot, TooltipTrigger } from 'reka-ui'
import { cn } from '@/lib/utils'
import { tooltipVariants } from '.'

const props = withDefaults(
  defineProps<{
    /** The words shown: the control's name, "Back to the week". It doesn't replace the name. */
    text: string
    side?: 'top' | 'bottom' | 'left' | 'right'
    class?: HTMLAttributes['class']
  }>(),
  { side: 'bottom', class: undefined },
)

defineSlots<{
  /** The control the tooltip names, one element (an IconButton); it keeps its own aria-label. */
  default: () => unknown
}>()
</script>

<!--
  The bubble renders in place, right after its control, not teleported to the end of <body>: out
  there it sits outside every landmark, which axe reports (region).
-->
<template>
  <TooltipProvider :delay-duration="400" :skip-delay-duration="300" disable-hoverable-content>
    <TooltipRoot>
      <TooltipTrigger as-child>
        <slot />
      </TooltipTrigger>
      <TooltipContent
        data-slot="tooltip-content"
        :side="side"
        :side-offset="6"
        :collision-padding="8"
        :class="cn(tooltipVariants(), props.class)"
      >
        {{ text }}
      </TooltipContent>
    </TooltipRoot>
  </TooltipProvider>
</template>

<!-- eslint-disable vue/multi-word-component-names -- shadcn-vue's name; it lives in components/ui/ -->
<script setup lang="ts">
import { ref, useTemplateRef, watch, type FunctionalComponent, type HTMLAttributes } from 'vue'
import {
  injectTooltipProviderContext,
  TooltipContent,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from 'reka-ui'
import { ringHeld, showsRing } from '@/composables/focusRing'
import { cn } from '@/lib/utils'
import { tooltipVariants, TOOLTIP_TIMING } from '.'

const props = withDefaults(
  defineProps<{
    /** The words shown: the control's name, "Back to the week". It doesn't replace the name. */
    text: string
    side?: 'top' | 'bottom' | 'left' | 'right'
    /**
     * No bubble: the control shows its own name (a BarAction or an IconButton with Names under
     * the icons on, K336). It closes if it was open.
     */
    disabled?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { side: 'bottom', disabled: false, class: undefined },
)

defineSlots<{
  /** The control the tooltip names, one element (an IconButton); it keeps its own aria-label. */
  default: () => unknown
}>()

/**
 * Inside a TooltipGroup (the bar's, the band's), the group's timer: moving from one icon to the
 * next shows the next bubble at once. Alone, a timer of its own.
 */
const grouped = injectTooltipProviderContext(null) !== null
/** In a group, the root goes straight in: no provider of its own, no element. */
const Passthrough: FunctionalComponent = (_, { slots }) => slots.default?.()

const open = ref(false)
const trigger = useTemplateRef<{ $el?: unknown }>('trigger')
/**
 * Focus opens the bubble only where the focus ring shows (`:focus-visible`), and a pointer over
 * the control opens it as before. Focus put back on a control after a mouse press (Back to the
 * week, a closed menu, a dialog's Cancel) or by a shortcut (K409) shows no bubble, as it shows no
 * ring (K336).
 */
function onOpenChange(next: boolean): void {
  if (next && !showsName(trigger.value?.$el)) return
  open.value = next
}
function showsName(el: unknown): boolean {
  if (!(el instanceof Element) || !el.contains(document.activeElement)) return true
  return el.matches(':hover') || showsRing(el)
}
/** A shortcut pressed while it is open on focus takes the bubble away with the ring (K409). */
watch(ringHeld, (held) => {
  const el = trigger.value?.$el
  if (held && !(el instanceof Element && el.matches(':hover'))) open.value = false
})
watch(
  () => props.disabled,
  (off) => {
    if (off) open.value = false
  },
)
</script>

<!--
  The bubble renders in place, right after its control, not teleported to the end of <body>: out
  there it sits outside every landmark, which axe reports (region).
-->
<template>
  <component :is="grouped ? Passthrough : TooltipProvider" v-bind="grouped ? {} : TOOLTIP_TIMING">
    <TooltipRoot :open="open" :disabled="disabled" @update:open="onOpenChange">
      <TooltipTrigger ref="trigger" as-child>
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
  </component>
</template>

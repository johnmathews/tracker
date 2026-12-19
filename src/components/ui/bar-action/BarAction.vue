<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { setLucideProps } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { Tooltip } from '@/components/ui/tooltip'
import { BAR_NAME, barActionVariants } from '.'

// The button takes the attributes (a test id, aria-keyshortcuts, a Menu trigger's), not the
// Tooltip around it.
defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    /** The action's name: its accessible name and its Tooltip's words, "Settings". */
    label: string
    /**
     * Names under the icons (Settings › Labs, K336): the name shows under the icon and there is no
     * Tooltip. Off, the icon is alone and the name is for a screen reader and the Tooltip.
     */
    named?: boolean
    /** A toggle sets this; an ordinary action leaves it out, so it has no aria-pressed. */
    pressed?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { named: false, pressed: undefined, class: undefined },
)

// The slotted Lucide icon keeps the system's 1.5 stroke (foundations: Icons); its size comes from
// the Header's --bar-icon, which CSS sets over Lucide's width and height.
setLucideProps({ strokeWidth: 1.5 })
</script>

<!-- The BarAction card: the slotted Lucide icon (aria-hidden by default) and the name, which names
     the button: under the icon with Names under the icons on, else visually hidden and in a
     Tooltip (K336). The Tooltip renders no element of its own, so the button is the Header's flex
     item, and a Menu's trigger still finds it. -->
<template>
  <Tooltip :text="label" :disabled="named">
    <button
      v-bind="$attrs"
      type="button"
      data-slot="bar-action"
      :data-named="named || undefined"
      :aria-pressed="pressed === undefined ? undefined : pressed"
      :class="cn(barActionVariants({ named }), props.class)"
    >
      <slot />
      <span :class="named ? BAR_NAME : 'sr-only'">{{ label }}</span>
    </button>
  </Tooltip>
</template>

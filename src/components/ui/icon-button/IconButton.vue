<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { setLucideProps } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { BAR_NAME, BAR_TILE } from '@/components/ui/bar-action'
import { iconButtonVariants, type IconButtonVariants } from '.'

const props = withDefaults(
  defineProps<{
    /** The accessible name, set as aria-label: "Previous week", "Settings", "Close". Required:
     * without one the button does not render. */
    label: string
    variant?: NonNullable<IconButtonVariants['variant']>
    /**
     * `base`, 44px; `week`, the week's icons (W7): the band's, Edit plan's bar's and a tracker's
     * title line's, 30px in 48px on a laptop and 26px in 44px on a phone or a short screen.
     */
    size?: NonNullable<IconButtonVariants['size']>
    type?: 'button' | 'submit' | 'reset'
    /**
     * A link in the same look (the week band's Work, W2): an <a> to this address, which a press
     * follows and a screen reader calls a link. `type` doesn't apply.
     */
    href?: string
    /**
     * Words under the icon (K336, Names under the icons): only at the week's size, while the Labs
     * switch is on. Drawn as a BarAction's tile, the words at the Header's name size. They are the
     * start of `label`, or all of it, so the accessible name holds them: "Add exercise" for "Add
     * exercise to Strength".
     */
    name?: string
    class?: HTMLAttributes['class']
  }>(),
  {
    variant: 'quiet',
    size: 'base',
    type: 'button',
    href: undefined,
    name: undefined,
    class: undefined,
  },
)

// The slotted Lucide icon draws at 20px with a 1.5 stroke (foundations: Icons); Lucide icons
// are aria-hidden by default, so the label is the only name.
setLucideProps({ size: 20, strokeWidth: 1.5 })
</script>

<template>
  <component
    :is="href === undefined ? 'button' : 'a'"
    v-if="label"
    data-slot="icon-button"
    :data-variant="variant"
    :data-size="size"
    :data-named="name ? true : undefined"
    :type="href === undefined ? type : undefined"
    :href="href"
    :aria-label="label"
    :class="
      cn(
        iconButtonVariants({ variant, size: name ? null : size }),
        name && ['[&_svg]:size-(--week-ib-icon)', BAR_TILE],
        props.class,
      )
    "
  >
    <slot />
    <span v-if="name" :class="BAR_NAME">{{ name }}</span>
  </component>
</template>

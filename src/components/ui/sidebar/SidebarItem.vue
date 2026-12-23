<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { setLucideProps } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { sidebarItemVariants } from '.'

// Attributes (aria-label, a test id) go to the link or button, not the list item round it.
defineOptions({ inheritAttrs: false })

const props = defineProps<{
  /** A link to this address (a page: Settings, Profile); otherwise a button. */
  href?: string
  /** The key that does the same, shown at the end and given as aria-keyshortcuts: "E". */
  keys?: string
  /** A detail at the end in place of a key: Profile's email. */
  detail?: string
  /** The page on screen is this item's (K398): on the tile, and `aria-current`. */
  current?: boolean
  /** Classes for the item. */
  class?: HTMLAttributes['class']
}>()

const emit = defineEmits<{
  /** Chosen: a press, Enter or Space (and a link's own Enter). The sidebar closes after it. */
  select: [event: MouseEvent]
}>()

defineSlots<{
  /** The item's Lucide icon, drawn at `--side-icon` and the system's 1.5 stroke, hidden from readers. */
  icon?: () => unknown
  /** The item's name: a verb and its object, or a place ("Add exercise", "Settings"). */
  default: () => unknown
}>()

setLucideProps({ strokeWidth: 1.5 })
</script>

<!-- One of the sidebar's items, in a list item: a link to a page, or a button for an action. A phone
     on its side has no keyboard and narrow columns, so its items leave their keys out. -->
<template>
  <li class="contents">
    <component
      :is="href === undefined ? 'button' : 'a'"
      v-bind="$attrs"
      data-slot="sidebar-item"
      :type="href === undefined ? 'button' : undefined"
      :href="href"
      :aria-keyshortcuts="keys"
      :aria-current="current ? 'page' : undefined"
      :class="cn(sidebarItemVariants(), current && 'bg-tile', props.class)"
      @click="emit('select', $event)"
    >
      <slot name="icon" />
      <span :class="detail ? 'flex-none' : 'min-w-0 truncate'"><slot /></span>
      <kbd
        v-if="keys"
        aria-hidden="true"
        class="caption ml-auto text-(length:--side-caption) leading-snug text-ink-secondary short:pointer-coarse:hidden"
        >{{ keys }}</kbd
      >
      <span
        v-else-if="detail"
        class="caption ml-auto min-w-0 truncate text-(length:--side-caption) leading-snug text-ink-secondary"
        >{{ detail }}</span
      >
    </component>
  </li>
</template>

<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { GripVertical } from '@lucide/vue'
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<{
    /** The accessible name: "Move Push-ups", "Move Push Ups" for a group. */
    label: string
    /** The row it moves, by its key; the grid finds the row by it. */
    row: string
    /** The id of the element that says the keys (`GRIP_HELP`). */
    help?: string
    /** The row is carried by the keyboard: the grip shows pressed. */
    carried?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { help: undefined, carried: false, class: undefined },
)
</script>

<!--
  A row's grip (brand/design-system/project/components/RowGrip, K276): a 44px button holding
  Lucide's grip, six dots, in ink-secondary at 24px and a 1.5 stroke; ink and a tile under the
  pointer and while its row is carried. It takes the drag itself, so `touch-action: none` lets a
  finger drag from it at once while the rest of the row still scrolls the page. Grab cursors say it
  moves. The grid places it (a laptop's left margin, a phone's name line) and listens to it:
  Space picks the row up, ↑ and ↓ move it, Space puts it down and Escape puts it back.
-->
<template>
  <button
    type="button"
    data-slot="row-grip"
    :data-row="row"
    :aria-label="label"
    :aria-describedby="help"
    :aria-pressed="carried"
    :class="
      cn(
        'grid size-11 flex-none cursor-grab touch-none place-items-center rounded-sm border-0 bg-transparent p-0 text-ink-secondary select-none [-webkit-touch-callout:none] hover:bg-tile hover:text-ink active:cursor-grabbing aria-pressed:bg-tile aria-pressed:text-ink motion-safe:transition-[color,background-color] motion-safe:duration-120 motion-safe:ease-out [&_svg]:pointer-events-none',
        props.class,
      )
    "
  >
    <GripVertical :size="24" :stroke-width="1.5" aria-hidden="true" />
  </button>
</template>

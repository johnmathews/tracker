<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { GripVertical } from '@lucide/vue'
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<{
    /** The accessible name: "Move Push-ups", "Move Push Ups" for a group, "Move Notes" for a tile. */
    label: string
    /** What it moves, by its key: a row's, or a tile's section; its owner finds it by it. */
    row: string
    /** The id of the element that says the keys (`GRIP_HELP`, `TILE_GRIP_HELP`). */
    help?: string
    /** What it moves is carried by the keyboard: the grip shows pressed. */
    carried?: boolean
    /**
     * A tile's grip (K334): it leads a section's heading line on an activity's page while it is
     * arranged, 32 by 36px with a 20px icon (40 by 44px and 22px folded), its edge in the tile's
     * padding, on `panel` under the pointer since the tile is `tile`.
     */
    tile?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { help: undefined, carried: false, tile: false, class: undefined },
)
</script>

<!--
  A grip (brand/design-system/project/components/RowGrip, K276, K334): a button holding Lucide's
  grip, six dots, in ink-secondary at a 1.5 stroke; ink and a fill under the pointer and while its
  row or tile is carried. A row's is `--grip-box` with a `--grip-icon` icon (44px and 24px, growing
  with the window), its fill `tile`, none on a phone, where it would cover the name beside it (K379). A tile's is smaller,
  leading a heading line, its fill `panel`. It takes the drag itself, so `touch-action: none` lets
  a finger drag from it at once while the rest of the row or tile still scrolls. Grab cursors say
  it moves. Its owner places it and listens to it: Space picks up, the arrows move, Space puts
  down and Escape puts back.
-->
<template>
  <button
    type="button"
    data-slot="row-grip"
    :data-row="row"
    :data-tile="tile || undefined"
    :aria-label="label"
    :aria-describedby="help"
    :aria-pressed="carried"
    :class="
      cn(
        'grid flex-none cursor-grab touch-none place-items-center rounded-sm border-0 bg-transparent p-0 text-ink-secondary select-none [-webkit-touch-callout:none] hover:text-ink active:cursor-grabbing aria-pressed:text-ink motion-safe:transition-[color,background-color] motion-safe:duration-120 motion-safe:ease-out [&_svg]:pointer-events-none',
        tile
          ? '-my-[7px] -ml-2 h-9 w-8 hover:bg-panel aria-pressed:bg-panel folded:-my-[11px] folded:-ml-2.5 folded:h-11 folded:w-10 [&_svg]:size-5 folded:[&_svg]:size-[22px]'
          : 'size-(--grip-box) hover:bg-tile aria-pressed:bg-tile folded:hover:bg-transparent folded:aria-pressed:bg-transparent [&_svg]:size-(--grip-icon)',
        props.class,
      )
    "
  >
    <GripVertical :size="24" :stroke-width="1.5" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@/lib/utils'
import { Tooltip, TooltipGroup } from '@/components/ui/tooltip'
import type { PositionDot } from '.'

const props = withDefaults(
  defineProps<{
    /** The places, in order. */
    items: readonly PositionDot[]
    /** The id of the one on show, whose dot is filled. */
    current: string | null
    /** What the places are, for a screen reader: "Trackers". */
    label: string
    /** A row, or a column down a margin. */
    direction?: 'row' | 'column'
    /**
     * Each dot goes to its place and shows its name. Off, the dots only show the position, and a
     * screen reader skips them: the page's headings already say where it is.
     */
    pressable?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { direction: 'row', pressable: false, class: undefined },
)
const emit = defineEmits<{ go: [id: string] }>()

/** The ring, filled for the place on show. In `ink`: never `pen`, never a tracker's colour (K443). */
const DOT =
  'block size-(--position-dot) rounded-full border-(length:--position-dot-line) border-ink motion-safe:transition-[background-color] motion-safe:duration-150'
const CELL = {
  row: 'h-(--position-dot-target) w-(--position-dot-step)',
  column: 'h-(--position-dot-step) w-full',
} as const
/** Forced colours drop the background and keep the line, so there the line fills the ring. */
const FILLED = 'bg-ink forced-colors:border-[length:calc(var(--position-dot)/2)]'
const fill = (id: string) => (id === props.current ? FILLED : 'bg-canvas')
</script>

<!--
  Where you are in a list of screens (PositionDots card, K443): a ring for each, the one on show
  filled. It places itself nowhere: the page does.
-->
<template>
  <nav
    v-if="pressable"
    data-slot="position-dots"
    :data-direction="direction"
    :aria-label="label"
    :class="cn('flex', direction === 'column' && 'flex-col', props.class)"
    data-noprint
  >
    <TooltipGroup>
      <Tooltip
        v-for="item in items"
        :key="item.id"
        :text="item.label"
        :side="direction === 'column' ? 'right' : 'bottom'"
      >
        <button
          type="button"
          data-slot="position-dot"
          :data-id="item.id"
          :aria-label="item.label"
          :aria-current="item.id === current || undefined"
          class="group/dot grid flex-none cursor-pointer place-items-center rounded-sm"
          :class="CELL[direction]"
          @click="emit('go', item.id)"
        >
          <span
            :class="[
              DOT,
              fill(item.id),
              item.id !== current &&
                'outline-offset-2 outline-ink group-hover/dot:outline-(length:--position-dot-line)',
            ]"
          />
        </button>
      </Tooltip>
    </TooltipGroup>
  </nav>
  <div
    v-else
    aria-hidden="true"
    data-slot="position-dots"
    :data-direction="direction"
    :class="cn('pointer-events-none flex', direction === 'column' && 'flex-col', props.class)"
    data-noprint
  >
    <span
      v-for="item in items"
      :key="item.id"
      data-slot="position-dot"
      :data-id="item.id"
      :data-current="item.id === current || undefined"
      class="grid flex-none place-items-center"
      :class="CELL[direction]"
    >
      <span :class="[DOT, fill(item.id)]" />
    </span>
  </div>
</template>

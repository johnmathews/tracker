<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/lib/utils'
import { markKind, type Mark, type MarkSet } from '@/lib/storage'
import { recoveryDays } from '@/lib/tracker'
import type { LogChoice } from '@/lib/trackerTypes'
import { BOX_PATH, FACE_EYES, MARK_DRAWINGS, MARK_PENS, markLook, markVariation } from '.'

const STAMP_PATH = MARK_DRAWINGS.solid

// Its class and attributes go to the drawing, not to the count beside it (`chipCount`).
defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    /** The mark, or `null` for an empty box. */
    mark: Mark | null
    /** How the mark is drawn: the device's mark set (K20). The squiggles by default. */
    set?: MarkSet
    /** The sets counted on the day (K198); 0 for none. */
    count?: number
    /**
     * Drawn small, as Recent weeks draws it (24px): the count is three quarters of the drawing's
     * height, not half, so it still reads (K199).
     */
    small?: boolean
    /** What the drawing's turn and tilt follow (K203): the row and the day. None draws it upright. */
    seed?: string
    /** A run's day (K240): the count drawn is its days of recovery, one less than it stores. */
    recovery?: boolean
    /** What a food's or a habit's day records (K424), which decides its look in every set. */
    measure?: LogChoice
    /**
     * The count at the pill's size (K342): HTML text over the drawing at `--detail-text`, in place of
     * the drawing's own, which could only scale with the drawing. The parent is `relative`, with the
     * drawing centred in it (DayMark's button, a folded group's box).
     */
    chipCount?: boolean
    /** A planned day (K415), marked or not: the box's border takes the Labs colour. */
    recommended?: boolean
  }>(),
  {
    set: 'squiggles',
    count: 0,
    small: false,
    seed: undefined,
    recovery: false,
    measure: undefined,
    chipCount: false,
    recommended: false,
  },
)

/** The marker drawing's turn and tilt (K203); a tick or face symbol stays upright. */
const turned = computed(() => markVariation(props.seed))

/** A counted day is the solid fill in its pen whatever the set, with the count on it (K198). */
const counted = computed(() => props.mark !== null && props.count > 0)
/** The number on a counted day: its sets, or a run's days of recovery (K240), 0 for an easy run. */
const shown = computed(() => (props.recovery ? recoveryDays(props.count) : props.count))
const look = computed(() =>
  props.mark ? markLook(counted.value ? 'filled' : props.set, props.mark, props.measure) : null,
)
</script>

<!--
  A day's mark as a picture (brand/design-system/project/components/DayMark): the hand-drawn box,
  60px on a 36-unit square, and the mark in its pen as the mark set says. The squiggles fill the
  box with the marker drawing the mark names (zigzag or hatch; a solid one as the zigzag), Filled
  in with the solid fill (K141); a tick or face set strokes
  its symbol (tick, wave, wave; happy, so-so, so-so), or stamps it, the box filled solid with the
  symbol in paper. The ink runs a little past the box, and the box is drawn over it, as a pen line
  shows through marker. A counted day (K198) is the solid fill in its pen in any set, with the
  count on it in the serif at 700, half the drawing's height, in paper (canvas) on either pen, as
  a stamped set draws its symbol (K202). Drawn small (Recent weeks), the count is three quarters
  of the drawing's height (K199). With `chipCount` (DayMark, a folded group's box) the count is a
  span over the drawing at the pill's size, `--detail-text` (K342), not part of the drawing. A run's
  day draws its days of recovery the same way, 0 to 3 (K240). With a `seed`, the marker drawing
  turns and tilts as that box's own (K203). A food's or a habit's day (`measure`, K424) is the
  solid fill in any set, with a paper tick for yes and a paper cross for no. The box, the count and a tick, cross or face stay upright.
  The rest, being the drawing, scales with it. Not pressable: DayMark puts it in its button, and the Marks setting shows
  each set with it. An empty box darkens on hover of the enclosing `group`. A planned day's box has
  its border in the account's colour (K415, K416), marked or not. Folded, that border is 3.25 units:
  at a phone's size 1.75 was too thin to tell the colour by (K518, mockup
  270101-programme-order, 2A). Paper keeps the plain one.
-->
<template>
  <svg
    v-bind="$attrs"
    data-slot="day-mark-box"
    aria-hidden="true"
    viewBox="0 0 36 36"
    :data-mark="mark ? markKind(mark) : undefined"
    fill="none"
    stroke-linecap="round"
    stroke-linejoin="round"
    class="size-15 overflow-visible"
  >
    <template v-if="mark && look">
      <path
        v-if="look.type === 'drawing'"
        :d="look.path"
        data-slot="day-mark-stroke"
        :data-drawing="look.drawing"
        :transform="turned"
        fill="currentColor"
        fill-rule="evenodd"
        stroke="none"
        :class="MARK_PENS[markKind(mark)]"
      />
      <template v-else>
        <path
          v-if="look.stamped"
          :d="STAMP_PATH"
          data-slot="day-mark-stroke"
          data-drawing="solid"
          :transform="turned"
          fill="currentColor"
          fill-rule="evenodd"
          stroke="none"
          :class="MARK_PENS[markKind(mark)]"
        />
        <g
          data-slot="day-mark-symbol"
          :data-set="set"
          :data-stamped="look.stamped"
          :class="look.stamped ? 'text-canvas' : MARK_PENS[markKind(mark)]"
        >
          <path :d="look.symbol.path" stroke="currentColor" :stroke-width="look.width" />
          <template v-if="look.symbol.eyes">
            <circle
              v-for="[cx, cy] in FACE_EYES"
              :key="cx"
              :cx="cx"
              :cy="cy"
              :r="look.eye"
              fill="currentColor"
              stroke="none"
            />
          </template>
        </g>
      </template>
    </template>
    <path
      :d="BOX_PATH"
      data-slot="day-mark-outline"
      :data-recommended="recommended ? '' : undefined"
      stroke-width="1.75"
      :class="
        cn(
          'stroke-control-border motion-safe:transition-[stroke] motion-safe:duration-120 motion-safe:ease-out',
          recommended && 'stroke-recommended print:stroke-control-border folded:stroke-[3.25]',
          mark === null && 'group-hover:stroke-ink',
        )
      "
    />
    <text
      v-if="counted && !chipCount"
      data-slot="day-mark-count"
      x="18"
      y="18"
      text-anchor="middle"
      dominant-baseline="central"
      fill="currentColor"
      stroke="none"
      :font-size="small ? 27 : 18"
      class="font-serif font-bold text-canvas [font-variant-numeric:lining-nums]"
    >
      {{ shown }}
    </text>
  </svg>
  <span
    v-if="counted && chipCount"
    data-slot="day-mark-count"
    aria-hidden="true"
    class="pointer-events-none absolute inset-0 grid place-items-center font-serif text-(length:--detail-text) leading-none font-bold text-canvas [font-variant-numeric:lining-nums]"
    >{{ shown }}</span
  >
</template>

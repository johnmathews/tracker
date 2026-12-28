<script setup lang="ts">
import { computed, nextTick, ref, type HTMLAttributes } from 'vue'
import { cn } from '@/lib/utils'
import type { Mark, MarkSet } from '@/lib/storage'
import { pressHandlers } from '@/lib/presses'
import {
  animationPen,
  nextPressAnimation,
  playPressAnimation,
  type BoxState,
  type PressAnimation,
} from '@/lib/pressAnimation'
import { shownCount, type Press } from '@/lib/tracker'
import type { LogChoice } from '@/lib/trackerTypes'
import { FILL_BUTTON, FILL_DRAWING, dayMarkLabel } from '.'
import DayMarkDrawing from './DayMarkDrawing.vue'

const props = withDefaults(
  defineProps<{
    /** The row: "Push-ups", "Fish". */
    name: string
    /** The full date for the name: "Thursday 22 October". The visible header can stay "Thu 22". */
    date: string
    /** The day's mark, or `null` for an empty box. */
    mark: Mark | null
    /** Adds "today" to the name and aria-current="date". The band is the grid cell's to draw. */
    today?: boolean
    /** Draws the folded corner and adds "has a note" to the name. Only where a note exists. */
    note?: boolean
    /**
     * A locked day (programmes spec §8, PlannerScreen card): the mark stays as it is, the name
     * adds "locked", and a press does nothing. `aria-disabled` keeps it reachable and readable.
     */
    locked?: boolean
    /**
     * A recommended day still to do (K415): an empty box takes the Labs colour on its border, and
     * the name adds "recommended". The week works out which days are (`recommendedLeft`).
     */
    recommended?: boolean
    /** How the mark is drawn: the device's mark set (K20). The squiggles by default. */
    set?: MarkSet
    /**
     * The sets counted on a marked day of an item with sets (K198): drawn on the solid fill in its
     * pen, whatever the set, and said in the name; 0 for none, which draws the mark as the set does.
     */
    count?: number
    /** The item's sets that day, which the name counts against: "1 of 2 sets". */
    sets?: number
    /**
     * The day's amount in a week whose amount changed on a day (K287), which a counted day's name
     * says after its sets: "2 of 2 sets of 12 reps".
     */
    amount?: string
    /**
     * A run's day (K240): the count is days of recovery plus one, drawn and named as the days:
     * "0" and "Easy run, 0 days of recovery" for a count of 1.
     */
    recovery?: boolean
    /** What a food's or a habit's day records (K424): yes or no, a traffic light or a count. */
    measure?: LogChoice
    /** A count's unit, which the name says: "3 of 5 cups". */
    unit?: string
    /**
     * What the marker drawing's turn and tilt follow (K203): the row and the day, such as
     * "<item id>|<date>", so a box keeps its scribble. None draws it upright, as the card does.
     */
    seed?: string
    /**
     * Fills its cell on screen (K24, K341): the cell must be a size container (WeekGrid's day
     * cells are). The button is the cell's height less 8px, from 44px up to 86% of its width or
     * 144px, or `--mark-max` where an ancestor sets it (Edit plan keeps the view's box size,
     * K281), and the drawn square is the button less 12px (`FILL_BUTTON`, `FILL_DRAWING`); paper
     * keeps 64px.
     */
    fill?: boolean
    /**
     * What a press that adds a set plays (K204): the account's press animation (K206), from Settings.
     * None by default, so a box outside the week (the card, the style guide) stays still.
     */
    animation?: PressAnimation
    class?: HTMLAttributes['class']
  }>(),
  {
    today: false,
    note: false,
    locked: false,
    recommended: false,
    set: 'squiggles',
    count: 0,
    sets: 0,
    recovery: false,
    measure: undefined,
    unit: undefined,
    amount: undefined,
    seed: undefined,
    fill: false,
    animation: 'none',
    class: undefined,
  },
)

const emit = defineEmits<{ toggle: [press: Press] }>()

/** The count the box shows: a run's stray count above 3 days shows as none (K240). */
const count = computed(() => shownCount(props.count, props.recovery))

const label = computed(() => dayMarkLabel({ ...props, count: count.value }))

const button = ref<HTMLButtonElement | null>(null)

/**
 * After this box's own press has changed it, the press animation (K204): only for a press that
 * adds, and only when the box shows the change once Vue has applied it, so a press that changed
 * nothing, a step back and a change from another device play nothing. `before` is read before the
 * press is emitted; the emit queues the update that `nextTick` then waits for.
 */
async function animate(before: BoxState): Promise<void> {
  await nextTick()
  const pen = animationPen(before, { mark: props.mark, count: count.value }, props.sets)
  if (!pen || !button.value) return
  const kind = nextPressAnimation(props.animation)
  if (kind) playPressAnimation(button.value, kind, pen)
}

// A press, a long press and a triple press (K201); a locked day takes none.
const on = pressHandlers((press) => {
  if (props.locked) return
  const before = { mark: props.mark, count: count.value }
  emit('toggle', press)
  if (press === 'add' && props.animation !== 'none') void animate(before)
})
</script>

<!--
  One day of one row (brand/design-system/project/components/DayMark): a 64px button centred in a
  76px square cell, drawing a hand-drawn box about 45px across in control-border. A marked day is
  drawn in its pen (green great, yellow partial, red missed) as the device's mark set says: the
  squiggles fill it with the marker drawing its mark names (zigzag or hatch), Filled in with the
  solid fill (K141); a tick or face
  set strokes its symbol (tick, wave, wave; happy, so-so, so-so), or stamps it, the box filled
  solid with the symbol in paper. The ink runs a little past the box, and the box is drawn over it,
  as a pen line shows through marker, and each box turns and tilts its drawing by its `seed` (K203).
  A counted day (K198) is the solid fill in its pen in any set, with the count on it in paper at 700
  (K202), at the pill's size (`--detail-text`, K342) as text over the drawing; a run's day draws its days of recovery there, its count less one (K240). A press steps
  the day on, a long press steps it back and a triple press empties it; on
  the keyboard Enter or Space, Backspace and Delete (K201). A press that adds plays the device's
  press animation over the box, in its pen (K204). The rest of the cell is quiet space, so the 2px focus
  ring at 2px offset never touches a neighbour. With `fill`, on screen the whole thing scales to its cell
  (DayMark card, Filling a cell): the button the row less 8px, its drawn square the button less 12px.
-->
<template>
  <div
    data-slot="day-mark"
    :data-today="today"
    :data-locked="locked ? '' : undefined"
    :class="
      cn(
        'relative mx-auto grid size-19 place-items-center',
        fill && 'screen:size-full',
        props.class,
      )
    "
  >
    <button
      ref="button"
      type="button"
      data-slot="day-mark-button"
      class="relative grid size-16 touch-manipulation place-items-center rounded-md select-none [-webkit-touch-callout:none]"
      :class="[fill && FILL_BUTTON, locked ? 'cursor-default' : 'group']"
      :aria-pressed="mark !== null"
      :aria-label="label"
      :aria-current="today ? 'date' : undefined"
      :aria-disabled="locked ? 'true' : undefined"
      :aria-keyshortcuts="locked ? undefined : 'Backspace Delete'"
      @pointerdown="on.pointerdown"
      @pointermove="on.pointermove"
      @pointerup="on.pointerup"
      @pointercancel="on.pointercancel"
      @pointerleave="on.pointerleave"
      @click="on.click"
      @keydown="on.keydown"
      @contextmenu="on.contextmenu"
    >
      <DayMarkDrawing
        :mark="mark"
        :set="set"
        :count="count"
        :recovery="recovery"
        :measure="measure"
        :seed="seed"
        :recommended="recommended"
        chip-count
        :class="fill && FILL_DRAWING"
      />
    </button>
    <!-- NoteMark: a 10px folded corner in ink-secondary, flush in the cell's top-right corner. -->
    <span
      v-if="note"
      data-slot="note-mark"
      aria-hidden="true"
      class="pointer-events-none absolute top-0 right-0 size-2.5 bg-ink-secondary [clip-path:polygon(0_0,100%_0,100%_100%)]"
    />
  </div>
</template>

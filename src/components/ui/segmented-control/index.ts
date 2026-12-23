import { cva } from 'class-variance-authority'

export { default as SegmentedControl } from './SegmentedControl.vue'

/**
 * The control's outline (brand/design-system/project/components/SegmentedControl): a 1px control
 * border with radius-md on the panel, 44px tall overall with no inset, wrapping onto a second line on a
 * narrow phone rather than shrinking its type. Disabled fades the control with its label to 40%
 * (K241), on the wrapper (SegmentedControl.vue), as TextField's does. In the activity modal it
 * takes the page's control height, 36px, folded too, where each segment keeps a 44px touch area
 * (K349, main.css).
 */
export const segmentedControlVariants = cva([
  'inline-flex max-w-full flex-wrap rounded-md border border-control-border bg-panel',
])

/**
 * One segment: 42px tall, space-4 padding, radius-sm, `label` type (14/20 600) in ink whether
 * chosen or not, so the width never jumps. The chosen one is quiet (K405, mockup
 * 261223-calm-activity-modal, Q1 A): a tile-hover fill inside an inset 1.5px ink ring, with ink
 * words (never the pen). Unchosen ones take a tile on hover. Its focus outline (the global solid
 * 2px) is lifted above its neighbours.
 */
export const segmentVariants = cva([
  'relative h-[42px] rounded-sm bg-transparent px-4 label text-ink whitespace-nowrap',
  'aria-pressed:bg-tile-hover aria-pressed:shadow-[inset_0_0_0_1.5px_var(--ink)]',
  'hover:not-aria-pressed:not-disabled:bg-tile',
  'focus-visible:z-10 disabled:cursor-not-allowed',
  'motion-safe:transition-[color,background-color,border-color] motion-safe:duration-120 motion-safe:ease-out',
])

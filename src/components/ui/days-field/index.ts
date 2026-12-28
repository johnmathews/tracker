import { cva } from 'class-variance-authority'

export { default as DaysField } from './DaysField.vue'

/**
 * One day (brand/design-system/project/components/DaysField): a box of its own, 44u wide and 36u
 * tall, its day's three letters at 16u, each at least that many pixels (K330, K410). A chosen day is quiet, as a chosen segment is (K405): a
 * `tile-hover` fill inside an inset 1.5px ink ring, never the pen. Folded, an unseen strip above
 * and below makes each a 44px touch area (K349).
 */
export const dayButtonVariants = cva([
  'relative h-[max(36px,calc(var(--u)*36))] min-w-0 rounded-sm border border-control-border bg-panel p-0',
  'text-[length:max(16px,calc(var(--u)*16))] leading-none text-ink',
  "folded:before:absolute folded:before:inset-x-0 folded:before:-inset-y-[5px] folded:before:content-['']",
  'aria-pressed:border-transparent aria-pressed:bg-tile-hover aria-pressed:font-semibold aria-pressed:shadow-[inset_0_0_0_1.5px_var(--ink)]',
  'hover:not-aria-pressed:bg-tile focus-visible:z-10',
  'motion-safe:transition-[color,background-color,border-color] motion-safe:duration-120 motion-safe:ease-out',
])

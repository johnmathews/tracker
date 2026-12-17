import { cva } from 'class-variance-authority'

export { default as FromDay } from './FromDay.vue'

/**
 * The line (brand/design-system/project/components/FromDay): body at the page's text size in
 * ink-secondary; the day in it is a `strong` in ink at 600.
 */
export const fromDayLineVariants = cva(
  'body max-w-[60ch] text-(length:--set-text) leading-normal text-ink-secondary',
)

/**
 * Change day: a TextLink's look on a button, its underline 2px while the panel is open and under
 * the pointer. It doesn't wrap inside itself.
 */
export const fromDayChangeVariants = cva(
  'cursor-pointer whitespace-nowrap aria-expanded:decoration-2',
)

/**
 * A day's row in the panel: at least 48px tall, body type (18/24), the radio 12px before the
 * words, the whole row pressable. Focus is the global solid 2px outline, on radius-sm.
 */
export const fromDayRowVariants = cva(
  'group flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-sm bg-transparent text-left body text-[18px] leading-6 text-ink',
)

/**
 * The radio: a 22px ring, 1.5px control-border; chosen, filled ink with an 8px on-ink dot.
 */
export const fromDayDotVariants = cva(
  'grid size-[22px] shrink-0 place-items-center rounded-full border-[1.5px] border-control-border group-aria-checked:border-ink group-aria-checked:bg-ink',
)

import { cva } from 'class-variance-authority'

export { default as Tooltip } from './Tooltip.vue'
export { default as TooltipGroup } from './TooltipGroup.vue'

/**
 * When a bubble shows (the Tooltip card): after 400ms of hover, and at once when the pointer
 * moves from one Tooltip to the next of a group within 300ms. Keyboard focus shows it at once.
 * The bubble never keeps itself open under the pointer.
 */
export const TOOLTIP_TIMING = {
  delayDuration: 400,
  skipDelayDuration: 300,
  disableHoverableContent: true,
} as const

/**
 * The tooltip bubble (brand/design-system/project/components/Tooltip): an `ink` fill, the words in
 * `on-ink` at 14px semibold, `radius-sm`, 6px by 10px of padding, on one line. It names an icon
 * on hover and on keyboard focus, and doesn't take the pointer. It appears with at most a 120ms
 * fade, none under reduced motion, and doesn't print.
 */
export const tooltipVariants = cva([
  'pointer-events-none z-50 rounded-sm bg-ink px-2.5 py-1.5 text-[14px] leading-[1.2] font-semibold',
  'whitespace-nowrap text-on-ink print:hidden',
  'motion-safe:transition-opacity motion-safe:duration-120 motion-safe:ease-out starting:opacity-0',
])

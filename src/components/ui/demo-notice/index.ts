import { cva } from 'class-variance-authority'

export { default as DemoNotice } from './DemoNotice.vue'

/**
 * The visitor demo's line under the header (brand/design-system/project/components/DemoNotice):
 * one caption in ink-secondary on the canvas, a 1px line under it and space-2 above and below. No
 * box, fill or icon, since nothing is wrong. It doesn't print.
 */
export const demoNoticeVariants = cva(
  'caption border-b border-line py-2 text-ink-secondary print:hidden',
)

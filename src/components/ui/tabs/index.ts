import { cva } from 'class-variance-authority'

export { default as Tabs } from './Tabs.vue'
export { default as TabsList } from './TabsList.vue'
export { default as TabsTrigger } from './TabsTrigger.vue'
export { default as TabsContent } from './TabsContent.vue'

/** A row under a page's title, or upright, a list down the left (K339). */
export type TabsOrientation = 'horizontal' | 'vertical'

/**
 * The bar (brand/design-system/project/components/Tabs): the tabs in a row, space-8 apart, that
 * wraps onto a second line on a phone rather than shrinking or scrolling sideways, with a 1px line
 * rule under the whole bar. Upright (K339), a list down the left, each name on its own line 4u
 * apart, with the line rule down its right edge. Doesn't print.
 */
export const tabsListVariants = cva(['flex print:hidden'], {
  variants: {
    orientation: {
      horizontal: 'flex-wrap gap-x-8 border-b border-line',
      vertical: 'flex-col gap-y-[calc(var(--u)*4)] border-r border-line',
    },
  },
  defaultVariants: { orientation: 'horizontal' },
})

/**
 * One tab: its name alone, body size at 600 in ink-secondary, at least 44px tall with no side
 * padding. Hover turns the name ink. The open tab is ink with a 3px ink rule under its name, drawn
 * inside the tab so its height never changes. Its focus ring is the global solid 2px one. Upright
 * (K339), each tab is at least max(44px, 52u) tall with 16u after its name, and reaches 1px over
 * the list's rule, so the open tab's 3px rule, drawn inside its right edge, sits on that line.
 */
export const tabsTriggerVariants = cva(
  [
    'inline-flex items-center bg-transparent body font-semibold whitespace-nowrap text-ink-secondary',
    'hover:text-ink data-[state=active]:text-ink',
    'motion-safe:transition-[color] motion-safe:duration-120 motion-safe:ease-out',
  ],
  {
    variants: {
      orientation: {
        horizontal: 'min-h-11 py-2 data-[state=active]:shadow-[inset_0_-3px_0_var(--color-ink)]',
        vertical:
          '-mr-px min-h-[max(44px,calc(var(--u)*52))] justify-start pr-[calc(var(--u)*16)] text-left data-[state=active]:shadow-[inset_-3px_0_0_var(--color-ink)]',
      },
    },
    defaultVariants: { orientation: 'horizontal' },
  },
)

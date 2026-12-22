import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export { default as IconButton } from './IconButton.vue'

/**
 * The icon-only button (brand/design-system/project/components/IconButton): a 44px square on
 * every layout (`base`), or the week's size (`week`, W7): the band's icons, Edit plan's bar and a
 * tracker's title line, 30px icons in 48px targets on a laptop and 26px in 44px on a phone or a
 * short screen (main.css's --week-ib and --week-ib-icon). An ink icon, tile on hover and while
 * what it opens is open (aria-expanded). A toggle (aria-pressed, the edit toggle) looks the same
 * pressed or not: its state is for a screen reader, and the page shows it (K315). Quiet has no
 * border; outlined draws the control border; done is filled with the pen's green (K371). Only `disabled` fades, to 40%.
 * With `href` it is a link in the same look (the week band's Work, W2). With `name` (Names under
 * the icons, K336) its words sit under the icon in BarAction's tile, and the size gives way to it.
 */
export const iconButtonVariants = cva(
  [
    'inline-flex shrink-0 items-center justify-center rounded-md border border-transparent',
    'bg-transparent p-0 text-ink hover:not-disabled:not-aria-disabled:bg-tile aria-expanded:bg-tile',
    // At an end (the item page's first Move up, K66) it stays focusable: the icon fades instead.
    'aria-disabled:cursor-default aria-disabled:[&_svg]:opacity-40',
    'disabled:cursor-not-allowed disabled:opacity-40',
    'motion-safe:transition-[color,background-color,border-color] motion-safe:duration-120 motion-safe:ease-out',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        quiet: '',
        outlined: 'border-control-border',
        // Done in Edit plan (K371, mockup 261221-sidebar): the pen's green, a done day's colour,
        // the tick and its name in on-ink, darker by an eighth of ink on hover.
        done: 'bg-pen text-on-ink hover:not-disabled:not-aria-disabled:bg-[color-mix(in_oklab,var(--pen)_88%,var(--ink))] [&_svg]:stroke-[2.25]',
      },
      size: {
        base: 'size-11',
        week: 'size-(--week-ib) [&_svg]:size-(--week-ib-icon)',
      },
    },
    defaultVariants: {
      variant: 'quiet',
      size: 'base',
    },
  },
)

export type IconButtonVariants = VariantProps<typeof iconButtonVariants>

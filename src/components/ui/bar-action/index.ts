import { cva } from 'class-variance-authority'

export { default as BarAction } from './BarAction.vue'

/**
 * A tile: an icon over its name (K336, Names under the icons), sized from the Header's `--bar-*`
 * sizes so it follows the screen (K47): the name 2u under the icon, 4u above and below, 6u at the
 * sides (4px folded), at least the week's icon square wide (its name's width folded). A BarAction
 * with its name, and an IconButton with its `name` (the band's and the bar's edit toggle, the
 * band's + and Work), so the toggle is one width in the band and the bar.
 */
export const BAR_TILE = [
  'min-h-11 min-w-(--bar-tile-min) flex-col gap-(--bar-tile-gap)',
  'px-(--bar-tile-pad-x) py-(--bar-tile-pad-y)',
].join(' ')

/** A tile's name: `label` type at the Header's name size, on one line. */
export const BAR_NAME = 'text-(length:--bar-name) leading-[1.3] font-semibold whitespace-nowrap'

/**
 * One of the Header's actions (brand/design-system/project/components/BarAction). Icons only by
 * default (K336): the icon at the week's size in a square at least the week's icon target
 * (--bar-ib), its name in a Tooltip; `named`, a tile with the name under the icon. Quiet: tile
 * on hover; a toggle that is on (aria-pressed) takes the ink fill (K48). Never the pen.
 */
export const barActionVariants = cva(
  [
    'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md border-0',
    'bg-transparent text-ink hover:bg-tile aria-pressed:bg-ink aria-pressed:text-on-ink',
    'motion-safe:transition-[color,background-color] motion-safe:duration-120 motion-safe:ease-out',
    '[&_svg]:pointer-events-none [&_svg]:size-(--bar-icon) [&_svg]:shrink-0',
  ],
  {
    variants: {
      named: {
        false: 'h-(--bar-ib) min-w-(--bar-ib) p-0',
        true: BAR_TILE,
      },
    },
    defaultVariants: { named: false },
  },
)

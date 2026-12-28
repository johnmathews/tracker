import { cva } from 'class-variance-authority'

export { default as RadioCard } from './RadioCard.vue'
export { default as RadioCardSwatch } from './RadioCardSwatch.vue'
export { default as RadioCardRecommendedSwatch } from './RadioCardRecommendedSwatch.vue'
export { default as RadioCardTodaySwatch } from './RadioCardTodaySwatch.vue'

/**
 * One choice (brand/design-system/project/components/RadioCard): a row at least 76px tall with a
 * 1px control-border outline and radius-md, the dot, the name and the option's picture space-3
 * apart. The chosen row's outline is 2px ink, its padding a pixel less so nothing moves; an
 * unchosen row takes a tile on hover. Below 640px the picture wraps under the name. A row with a
 * line saying what it means (`hint`) is padded space-3 all round, its dot beside the name. A
 * short row (`columns`, K205) is a word with no picture: at least 44px tall, padded space-2 by
 * space-3, or a word and a swatch at its end (K218: a rest colour's; K352: today's border's; K416: recommended days', which
 * the None row goes without). The focus outline is the global solid 2px.
 */
export const radioCardVariants = cva(
  [
    'group flex w-full gap-3 rounded-md border border-control-border',
    'bg-transparent px-3 text-left text-ink',
    'aria-checked:border-2 aria-checked:border-ink aria-checked:px-[11px]',
    'hover:not-aria-checked:bg-tile',
    'max-sm:flex-wrap',
    'motion-safe:transition-[background-color] motion-safe:duration-120 motion-safe:ease-out',
  ],
  {
    variants: {
      hint: {
        false: 'items-center py-1 aria-checked:py-[3px] max-sm:py-2 max-sm:aria-checked:py-[7px]',
        true: 'items-start py-3 aria-checked:py-[11px]',
      },
      short: {
        false: 'min-h-19',
        true: 'min-h-11 max-sm:flex-nowrap',
      },
    },
    defaultVariants: { hint: false, short: false },
  },
)

/** The radio dot: a 20px ring in control-border, 2px ink when chosen, with a 10px ink dot. */
export const radioDotVariants = cva(
  [
    'grid size-5 shrink-0 place-items-center rounded-full border border-control-border',
    'group-aria-checked:border-2 group-aria-checked:border-ink',
  ],
  {
    // Beside a two-line row, the dot is centred on the name's 26px line.
    variants: { hint: { false: '', true: 'mt-[3px]' } },
    defaultVariants: { hint: false },
  },
)

/**
 * The picture: on the right, or under the name below 640px, lined up with it. A swatch on a short
 * row (K218) stays at the row's end on a phone too.
 */
export const radioPictureVariants = cva(['flex gap-3'], {
  variants: { swatch: { false: 'max-sm:w-full max-sm:pl-8', true: '' } },
  defaultVariants: { swatch: false },
})

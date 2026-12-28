import type { LogChoice } from '@/lib/trackerTypes'
import {
  markDrawing,
  markKind,
  type Drawing,
  type Mark,
  type MarkKind,
  type MarkSet,
} from '@/lib/storage'
import { recoveryDays } from '@/lib/tracker'

export { default as DayMark } from './DayMark.vue'
export { default as DayMarkDrawing } from './DayMarkDrawing.vue'

/**
 * A box that fills its week cell on screen (DayMark card, Filling a cell; K24, K341): the button is
 * the cell's height less 8px, from 44px up to 86% of the cell's width or 144px, and under
 * `--mark-max` where an ancestor sets it (Edit plan keeps the view's box, K281). The cell must be a
 * size container (the WeekGrid's day cells are): its height, `100cqh`, is the row less the 1px
 * rule under it, so the button is that less 7px. A folded group's box takes the same size. Its
 * one grid row is the button's height, so the drawing's height, a share of it, is square with its
 * width and centred on the button, as the count over it is (K342).
 */
export const FILL_BUTTON =
  'screen:size-[clamp(44px,calc(100cqh_-_7px),min(86cqw,var(--mark-max,144px),144px))] screen:grid-rows-[100%]'
/**
 * The drawing in a filling box (K341): its square, the outline's 28.75 of the drawing's 36 units,
 * is the button less 12px, so 6px of paper shows inside the button on each side, and never smaller
 * than before, when the drawing was 94% of the button (the square three quarters of it).
 */
export const FILL_DRAWING = 'screen:size-[max(94%,calc((100%_-_12px)*36/28.75))]'

/**
 * The mark's drawings on a 36-unit square (DayMark card): a box drawn by hand, a little uneven like
 * one on a whiteboard, and the three ways a marker fills it. Each drawing is the outline of the
 * owner's own marker ink, lifted from a photo, straightened onto the box and traced (K17), so it is
 * filled, not stroked, with `fill-rule: evenodd` for the paper between strokes. The ink runs past
 * the box, as a quick hand does. The card's previews draw the same paths.
 */
export const BOX_PATH =
  'M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z'

/** Each drawing's outline: an open zigzag, a solid fill and a dense hatch. */
export const MARK_DRAWINGS: Record<Drawing, string> = {
  zigzag:
    'M17 32.8C16.8 32.8 16.6 32.7 16.6 32.6C16.5 32.6 16.2 32.4 16 32.3C15.7 32.1 15.5 32 15.3 31.8C15.1 31.6 14.9 31.4 14.7 31.3C14.6 31.2 14.4 31.1 14.3 30.9C14.2 30.7 14 30.6 13.7 30.6C13.4 30.5 13.4 30.6 13.3 31C13.3 31.2 13.3 31.3 13.2 31.4C13.1 31.5 13.1 31.6 13 31.7C12.9 32 12.6 32.3 12.2 32.3C12.1 32.3 11.9 32.4 11.8 32.4C11.4 32.6 10.8 32.2 10.5 31.7C10.5 31.6 10.3 31.5 10.2 31.3C10.1 31.2 10 31 9.9 30.8C9.7 30.5 9.6 30.5 9.4 30.5C9.4 30.5 9.2 30.4 9 30.2C8.8 30 8.6 29.9 8.6 29.9C8.6 29.9 8.5 29.8 8.4 29.7C8.2 29.6 8.1 29.5 8 29.4C7.9 29.4 7.7 29.3 7.6 29.1C7.4 29 7.2 28.9 7 28.8C6.9 28.7 6.6 28.4 6.4 28.2C6.3 28 6 27.8 5.9 27.7C5.8 27.6 5.5 27.4 5.2 27.1C5 26.9 4.7 26.6 4.6 26.6C4.4 26.5 4.2 26.2 4.2 26.1C4.2 26.1 3.5 25.4 3.3 25.3C3.3 25.3 3.1 25.2 3.1 25.1C3 25 2.8 24.9 2.7 24.8C2.5 24.6 1.8 24 1.7 23.7C1.3 23 2.1 21.8 2.9 21.8C3.5 21.8 3.5 21.8 3.5 21.1C3.5 20.5 3.5 20.5 3.4 20.4C3.1 20.3 1.7 18.8 1.6 18.6C1.4 18.2 1.5 17.6 1.8 17.2C1.9 17.1 2 16.9 2 16.8C2.2 16.6 2.5 16.4 2.9 16.3C3.4 16.3 3.5 15.9 2.9 15.6C2.8 15.5 2.6 15.3 2.3 15.1C2.1 14.9 1.9 14.7 1.9 14.7C1.8 14.7 1.6 14.5 1.4 14.3C1.3 14.2 1 14 1 13.9C0.3 13.6 -0.3 12.7 -0.2 12.2C-0.1 11.2 0.7 10.7 1.4 10.9C1.5 11 1.7 11 1.8 11C1.9 11 2.1 11 2.2 11.1C2.5 11.1 2.8 11.2 3.1 11.3C3.2 11.3 3.4 11.3 3.4 11.4C3.5 11.4 3.7 11.4 3.8 11.4C4.1 11.4 4.1 11.4 4.3 11.6C4.5 11.8 4.6 11.8 4.8 11.9C5.1 11.9 5.6 12 5.8 12.1C5.9 12.2 6.1 12.3 6.3 12.3C6.5 12.4 6.8 12.5 7 12.6C7.2 12.7 7.4 12.8 7.6 12.8C7.7 12.9 8.1 13 8.3 13.2C9.2 13.6 9.7 13.7 9.8 13.4C9.8 13.2 9.6 13 9.1 12.7C8.7 12.5 8 12 7.7 11.8C7.6 11.8 7.4 11.6 7.2 11.6C7.1 11.5 6.9 11.4 6.8 11.3C6.7 11.2 6.5 11.1 6.4 11C6 10.9 5.1 10.4 4.6 9.9C4.5 9.8 4.3 9.7 4.2 9.7C4 9.7 3.8 9.6 3.8 9.5C3.7 9.4 3.5 9.4 3.3 9.3C3 9.2 2.6 8.9 2.6 8.7C2.6 8.3 3.3 7.1 3.5 7.1C3.5 7.1 3.6 7.1 3.7 7C4.1 6.8 5.2 7.1 5.6 7.4C5.9 7.6 6.7 8 7.7 8.3C8.2 8.5 8.7 8.7 9.2 8.9C9.4 9 9.7 9.1 9.9 9.2C10.1 9.2 10.4 9.4 10.6 9.5C10.9 9.6 11.4 9.8 11.7 9.9C12.8 10.3 12.9 10.4 13.4 10.6C13.7 10.7 13.9 10.8 14 10.8C14.1 10.9 14.8 11.2 15.5 11.5C16.2 11.9 16.9 12.2 17 12.2C17 12.2 17.4 12.4 17.8 12.6C18.2 12.7 18.6 12.9 18.7 12.9C18.9 13 19.5 13.2 19.6 13.4C19.8 13.5 20.3 13.7 20.5 13.8C20.6 13.8 21 14 21.4 14.2C22.2 14.6 22.5 14.7 22.6 14.6C22.9 14.5 22.7 14.1 22.3 13.9C22.1 13.7 21.7 13.3 21.5 13.1C21.4 13 21.1 12.7 20.8 12.4C20.5 12.1 20.1 11.7 20 11.6C19.8 11.5 19.7 11.4 19.6 11.3C19.5 11.3 19.1 10.9 18.7 10.5C18.3 10.1 17.9 9.8 17.8 9.7C17.7 9.7 17.5 9.5 17.4 9.4C17.3 9.3 17.1 9.2 17 9.1C16.9 9 16.4 8.7 16 8.3C15.6 7.9 15.2 7.5 15.1 7.4C15 7.4 14.7 7.2 14.5 6.9C14 6.5 13.8 6.4 13.6 6.4C13.5 6.4 13.5 6.3 13.4 6.3C13.2 6 13 5.9 12.8 5.8C12.2 5.4 12.2 4.1 12.8 3.6C12.9 3.5 13.1 3.4 13.2 3.3C13.6 2.9 14.5 2.9 15 3.3C15.2 3.4 17.1 4.3 17.2 4.3C17.2 4.3 17.5 4.4 17.7 4.5C18.2 4.7 18.4 4.8 19.3 5.1C19.8 5.3 20.4 5.6 20.6 5.8C20.9 5.9 21.4 6.1 21.7 6.1C21.9 6.1 22 6.1 22.2 6.3C22.4 6.4 22.6 6.6 22.8 6.6C22.8 6.6 23 6.7 23.1 6.7C23.3 6.8 23.5 6.9 23.6 6.9C23.6 6.9 23.8 7 23.9 7C24 7.1 24.1 7.2 24.2 7.2C24.3 7.2 24.5 7.3 24.7 7.4C24.9 7.5 25.1 7.6 25.3 7.6C25.4 7.6 26 7.9 26.5 8.1C27.8 8.7 27.9 8.8 28.3 8.8C28.5 8.8 28.5 8.8 28.6 8.9C28.7 9.1 28.7 9.1 28.9 9.2C29 9.2 29.6 9.5 30.3 9.8C30.9 10.1 31.6 10.4 31.7 10.4C31.8 10.5 32.1 10.6 32.3 10.7C32.6 10.8 32.8 10.9 33 10.9C33.1 11 33.4 11.1 33.6 11.2C33.9 11.3 34.2 11.4 34.5 11.5C34.7 11.6 34.9 11.7 35 11.7C35.1 11.7 35.2 11.8 35.4 11.8C35.6 11.8 35.8 11.8 35.9 11.9C36 11.9 36.2 11.9 36.3 11.9C36.4 11.9 36.7 12.2 36.9 12.5C37.2 13.2 36.6 14.1 35.5 14.3C35.4 14.3 35.2 14.4 35.1 14.4C34.9 14.5 34.4 14.5 34.2 14.4C34.1 14.4 34 14.4 33.9 14.4C33.9 14.4 33.7 14.3 33.6 14.3C33.4 14.3 33.2 14.2 33.1 14.2C32.7 14.1 32.4 14 32.3 13.9C32.3 13.9 32.1 13.8 32 13.8C31.9 13.7 31.8 13.7 31.7 13.6C31.6 13.5 31.5 13.5 31.4 13.5C31.3 13.4 31.1 13.4 31 13.3C31 13.3 30.7 13.1 30.5 13C30.2 12.9 29.9 12.7 29.8 12.6C29.7 12.5 29.5 12.4 29.4 12.4C29.3 12.4 29.2 12.3 28.9 12.1C28.8 12 28.6 11.8 28.5 11.8C28.4 11.8 28.2 11.7 28.1 11.6C27.9 11.5 27.8 11.5 27.7 11.5C27.5 11.5 27.2 11.3 27 11.2C26.8 11 26.1 10.7 25.7 10.6C25.3 10.4 24.5 10 24.4 10C24.4 9.9 24.3 9.9 24.2 9.9C24.1 9.8 23.9 9.8 23.8 9.7C23.8 9.6 23.6 9.6 23.5 9.6C23.5 9.5 23.1 9.4 22.7 9.2C20.8 8.3 20.4 8.6 21.7 9.7C22 10.1 22.3 10.4 22.3 10.4C22.3 10.4 22.3 10.5 22.4 10.5C22.7 10.7 22.9 10.9 23 11.1C23.1 11.2 23.5 11.6 23.9 12C24.3 12.4 25.2 13.2 25.9 13.9C26.6 14.6 27.3 15.2 27.4 15.3C27.7 15.4 28.1 15.8 28.2 15.9C28.2 16 28.4 16.1 28.5 16.2C28.7 16.3 28.9 16.5 29 16.6C29.1 16.7 29.3 16.8 29.4 16.8C29.5 16.9 29.6 17 29.8 17.1C29.9 17.2 30.1 17.4 30.1 17.4C30.2 17.5 30.5 17.7 30.7 17.8C30.9 18 31.1 18.2 31.2 18.3C31.3 18.3 31.5 18.5 31.7 18.6C31.9 18.8 32.1 19 32.2 19C32.3 19.1 32.5 19.3 32.7 19.4C32.9 19.6 33.1 19.8 33.2 19.8C33.3 19.9 33.5 20 33.7 20.2C33.8 20.4 34.1 20.6 34.2 20.6C34.3 20.7 34.4 20.7 34.4 20.8C34.4 20.8 34.5 20.9 34.6 20.9C34.7 21 35 21.1 35.2 21.3C35.4 21.6 35.6 21.7 36.1 21.9C36.4 22.1 36.7 22.3 36.8 22.4C36.9 22.5 37.1 22.6 37.2 22.6C37.5 22.9 37.4 23.8 37 24.2C36.5 24.6 35.8 24.8 35 24.7C34.8 24.6 33.7 24.1 33.6 24C33.6 24 33.4 23.9 33.3 23.8C33.1 23.7 32.8 23.6 32.7 23.5C32.6 23.5 32.4 23.3 32.3 23.2C32.1 23.1 31.9 23 31.8 22.9C31.3 22.6 31.1 22.4 31 22.4C31 22.4 30.9 22.3 30.8 22.3C30.7 22.2 30.5 22.1 30.4 22C30.2 21.9 30 21.8 29.9 21.7C29.8 21.6 29.5 21.4 29.2 21.3C28.9 21.1 28.7 21 28.6 20.8C28.4 20.7 28.3 20.6 28.2 20.5C28.1 20.5 28 20.4 28 20.4C28 20.4 27.8 20.3 27.7 20.3C27.2 20.1 27.1 20 26.8 19.8C26.7 19.7 26.5 19.6 26.4 19.6C26.2 19.5 25.7 19.3 25.3 19C25.2 18.9 24.8 18.7 24.4 18.5C24 18.3 23.4 18 23 17.8C22.5 17.6 22.1 17.4 21.8 17.1C21.7 17.1 21.6 17 21.5 17C21.4 17 21.2 16.9 21.1 16.8C20.6 16.4 20.4 16.3 20.3 16.3C20.3 16.3 20.2 16.3 20.1 16.2C20 16.1 19.8 16.1 19.8 16.1C19.7 16.1 19.3 15.9 19 15.7C18.9 15.6 18.7 15.5 18.6 15.5C18.4 15.4 18.2 15.3 18.1 15.3C18 15.2 17.6 15.1 16.9 14.9C16.7 14.8 16.7 14.8 16.6 14.8C16.6 14.9 17.2 15.5 17.5 15.7C17.6 15.8 17.8 15.9 17.9 16C18 16.1 18.1 16.2 18.2 16.2C18.3 16.3 18.5 16.4 18.6 16.5C18.7 16.5 18.9 16.7 19 16.7C19.2 16.8 19.4 17 19.5 17.1C19.6 17.1 20 17.4 20.3 17.6C21.4 18.3 21.8 18.5 22 18.7C22.2 18.8 22.4 19 22.5 19.1C22.6 19.2 22.8 19.3 22.9 19.3C23 19.4 23.1 19.5 23.2 19.5C23.4 19.7 23.7 19.9 24.3 20.3C24.5 20.4 24.7 20.5 24.8 20.6C24.9 20.7 25.2 20.9 25.3 21C25.5 21.1 25.8 21.3 26 21.5C26.2 21.7 26.5 21.9 26.7 22C26.9 22.1 27.1 22.3 27.2 22.4C27.3 22.5 27.5 22.6 27.6 22.6C27.7 22.6 27.8 22.7 27.8 22.8C27.8 23 27.9 23.1 28 23.2C28.1 23.2 28.2 23.2 28.3 23.2C28.6 23.2 29 23.4 29.2 23.7C29.4 23.8 29.5 23.9 29.5 23.9C29.5 23.9 29.7 24 29.8 24C29.9 24.1 30.1 24.3 30.2 24.3C30.4 24.4 30.6 24.5 30.6 24.6C30.7 24.6 30.9 24.7 31 24.8C31.1 24.8 31.3 24.9 31.4 25C31.5 25.1 31.6 25.2 31.7 25.2C31.8 25.2 31.9 25.4 32.1 25.5C32.3 25.6 32.5 25.7 32.6 25.8C33.6 26.4 32.3 28.3 31.1 27.8C31 27.8 30.8 27.8 30.7 27.8C30.5 27.8 29.3 27.2 28.9 27C28.6 26.7 28.2 26.5 28.2 26.5C28.1 26.5 28 26.4 28 26.3C27.9 26.2 27.8 26.1 27.6 26C27.3 25.9 26.9 25.6 26.5 25.4C26.1 25.1 25.8 24.9 25.6 24.8C25.4 24.7 25.2 24.6 25.1 24.5C24.8 24.3 24.4 24 24.1 23.8C24 23.8 23.8 23.7 23.8 23.6C23.7 23.6 23.4 23.4 23.2 23.3C23 23.2 22.7 23 22.5 22.9C22.4 22.8 22.2 22.7 22.2 22.7C22 22.6 21.6 22.4 21.3 22.1C21.1 22 21 21.9 20.8 21.9C20.7 21.8 20.6 21.8 20.6 21.7C20.5 21.7 20.2 21.5 19.7 21.3C19.3 21.1 18.9 20.8 18.8 20.8C18.7 20.7 18.6 20.6 18.4 20.6C18.3 20.5 18.1 20.4 18 20.3C17.9 20.3 17.7 20.1 17.5 20C17.2 19.9 17 19.7 16.9 19.7C16.8 19.6 16.7 19.6 16.6 19.6C16.6 19.6 16.4 19.5 16.3 19.4C16.1 19.3 15.9 19.1 15.5 19.1C15.5 19 15.3 18.9 15.1 18.8C14.8 18.6 13.3 17.9 13 17.8C12.6 17.7 12.5 17.6 12.3 17.4C12.1 17.3 10.1 16.3 9.9 16.2C9.7 16.2 9.3 16 8.9 15.8C7.2 15 7 15.4 8.6 16.4C8.7 16.5 8.8 16.6 8.9 16.6C9 16.8 9.1 16.8 9.5 17.1C9.6 17.1 9.7 17.2 9.9 17.3C10.1 17.5 10.4 17.7 10.6 17.9C10.7 17.9 10.8 18 11 18.1C11.1 18.2 11.3 18.4 11.4 18.4C11.7 18.6 11.9 18.7 12.2 19C12.4 19.2 12.7 19.4 12.9 19.6C13.1 19.7 13.4 19.9 13.5 20C13.6 20.1 13.8 20.2 14 20.3C14.2 20.5 14.4 20.6 14.5 20.7C14.6 20.8 14.8 20.9 14.9 21C15 21.1 15.2 21.2 15.3 21.3C15.5 21.5 15.8 21.7 16.1 21.9C16.3 22 16.5 22.1 16.6 22.2C16.7 22.3 16.9 22.5 17.1 22.6C17.3 22.7 17.5 22.9 17.6 23C17.8 23.1 17.9 23.2 18 23.3C18.4 23.5 18.6 23.6 18.8 23.8C18.9 23.9 19 24 19 24C19 24 19.2 24.1 19.3 24.2C19.5 24.4 19.8 24.6 20 24.7C20.2 24.8 20.4 25 20.6 25.2C20.8 25.3 21 25.5 21 25.5C21.1 25.6 21.6 26 22.1 26.4C22.5 26.9 23 27.3 23 27.3C23.1 27.3 23.1 27.4 23.2 27.5C23.2 27.6 23.4 27.7 23.4 27.7C23.5 27.8 23.8 28 24 28.2C24.2 28.4 24.4 28.6 24.5 28.6C24.6 28.7 24.7 28.8 24.8 28.9C24.8 28.9 25 29.1 25.1 29.2C25.3 29.5 25.3 29.6 25.3 29.9C25.2 30 25.2 30.2 25.2 30.2C25.2 30.4 25.2 30.4 25 30.5C24.9 30.5 24.9 30.6 24.7 30.8C24.4 31.3 24.4 31.3 23.9 31.3C23.3 31.3 22.8 31.1 22.8 30.8C22.8 30.6 22.6 30.5 22.4 30.5C22.1 30.5 21.8 30.2 20.7 29.2C20.3 28.8 20 28.4 19.9 28.4C19.9 28.4 19.6 28.2 19.3 27.9C19 27.6 18.7 27.4 18.6 27.3C18.6 27.3 18.4 27.1 18.2 27C18 26.8 17.9 26.7 17.9 26.7C17.8 26.7 17.7 26.6 17.6 26.5C17.5 26.4 17.3 26.3 17.2 26.2C16.9 26 16.6 25.8 16.3 25.5C16.2 25.4 15.9 25.2 15.7 25.1C15.2 24.9 14.7 24.6 14.5 24.4C14.2 24.2 14.1 24 13.7 23.8C13.4 23.7 12.9 23.3 12.6 23.1C12.5 23 12.3 22.9 12 22.8C11.8 22.6 11.6 22.5 11.5 22.4C11.4 22.4 11.2 22.2 11 22.1C10.7 22 10.5 21.9 10.4 21.8C10.4 21.8 9.9 21.6 9.5 21.3C9 21.1 8.6 20.9 8.5 20.8C8.2 20.6 7.7 20.5 7.6 20.6C7.5 20.8 7.7 21.1 8.4 21.5C8.5 21.6 8.6 21.7 8.7 21.8C8.8 21.8 8.9 21.9 9 22C9 22 9.2 22.2 9.3 22.2C9.5 22.4 9.6 22.5 10 22.7C10.1 22.8 10.3 22.9 10.4 23C10.5 23.1 10.7 23.2 10.7 23.2C10.7 23.2 10.8 23.3 10.9 23.4C11 23.5 11.3 23.7 11.5 23.9C11.8 24 12 24.2 12.1 24.3C12.3 24.4 12.4 24.5 12.4 24.5C12.5 24.5 13.3 25.3 13.9 25.9C14 26.1 14.3 26.3 14.5 26.4C14.7 26.5 17.5 29.3 18.1 30C18.3 30.2 18.5 30.4 18.6 30.5C18.8 30.6 19.2 31 19.3 31.2C19.5 31.6 19.2 32.5 18.6 32.9C18.5 33 17.4 33 17 32.8ZM4.7 22.1C4.8 22 4.8 21.8 4.6 21.7C4.6 21.6 4.4 21.5 4.3 21.4C3.9 21 3.9 21.1 3.8 21.6C3.8 21.9 3.8 22 3.9 22.1C4.2 22.2 4.6 22.3 4.7 22.1Z',
  solid:
    'M5.8 33.2C5.2 33 4.9 32.7 4.9 32.4C4.9 31.9 4.6 31.8 3.3 31.7C2 31.6 1.9 31.6 1.6 31.1C1.4 30.8 1.3 30.2 1.3 29.7C1.2 29.4 1.6 29.1 2.2 29C2.5 29 2.7 29 2.8 28.9C2.9 28.8 3.1 28.7 3.2 28.7C3.6 28.7 3.7 28.5 3.5 27.6C3.4 26.8 3.5 23.7 3.6 23.3C3.6 23.3 3.7 23 3.7 22.7C3.8 22.2 3.8 22 3.9 21.3C4 20.8 4.1 20.7 4.3 20.6C4.4 20.5 4.5 20.4 4.5 20.1C4.5 19.8 4.5 19.7 4.8 19.6C5.2 19.4 5.2 17.9 4.8 17.3C4.7 17.1 4.6 16.2 4.6 16C4.7 15.9 4.7 15.8 4.6 15.7C4.6 15.5 4.6 15.2 4.6 14C4.6 12.5 4.5 12.3 4.3 12.3C4 12.3 3.4 9.5 3.5 8.4C3.5 8.2 3.5 7.9 3.4 7.2C3.3 6.3 3.3 6 3.5 5.6C3.7 5 4.1 4.8 4.5 5C4.8 5.3 6 5.3 6.2 5C6.4 4.9 6.4 4.9 6.7 4.8C6.9 4.8 7 4.8 7.2 4.7C7.4 4.6 7.4 4.6 7.9 4.6C8.2 4.6 9 4.7 9.7 4.7C10.3 4.7 11 4.7 11.2 4.7C11.4 4.7 11.9 4.8 12.3 4.8C12.7 4.8 13.3 4.8 13.6 4.8C14 4.9 14.4 4.9 14.9 4.9C15.6 4.8 16.1 4.9 16.3 5.1C16.4 5.1 16.6 5.2 16.7 5.2C16.9 5.2 17 5.3 17.1 5.3C17.4 5.5 18.1 5.5 18.3 5.3C18.6 5.1 18.8 5.1 19.1 5.3C19.4 5.5 21.7 5.5 23.8 5.2C25.2 5.1 25.5 5.1 26.9 5.1C27.8 5.1 28.9 5.1 29.5 5.1C30.5 5.1 30.5 5.1 30.8 5.2C30.9 5.3 31.1 5.4 31.2 5.4C31.2 5.3 31.4 5.4 31.5 5.5C31.6 5.6 31.7 5.8 31.8 5.8C32.1 6 32.2 6.9 32.1 7.6C31.9 8.1 31.9 8.3 32 8.6C32.1 8.6 32.2 8.9 32.3 9.1C32.7 9.9 33.2 12.2 33.1 13.3C33.1 13.8 33 14.8 33 15.4C32.9 16.1 32.9 16.7 32.9 16.9C32.8 17 32.8 17.6 32.7 18.1C32.6 18.7 32.6 19.2 32.5 19.3C32.5 19.4 32.4 20.2 32.3 21C32.2 21.9 32.1 22.6 32.1 22.7C32.1 22.8 32 23.3 32 23.8C32 24.2 31.9 24.7 31.9 24.8C31.8 25 31.7 25.5 31.7 26.1C31.6 26.5 31.6 26.8 31.5 27C31.2 27.7 31.2 27.7 31 27.8C30.6 27.9 30.5 28.6 30.7 29.1C31.1 29.8 31 31.1 30.5 31.1C30.4 31.1 30.3 31.3 30.2 31.5C30.2 31.6 30 32.1 29.9 32.2C29.4 32.5 27.6 32.4 26.2 32.1C25.9 32 25.6 32 25.4 31.9C24.5 31.8 24.3 31.8 23.8 31.8C23.4 31.7 23 31.7 22.9 31.7C22.7 31.6 22.3 31.6 22 31.6C21.6 31.6 21.2 31.5 21.1 31.5C20.9 31.4 20.8 31.4 20.3 31.5C19.9 31.5 19.7 31.5 19.4 31.5C18.9 31.3 18.7 31.3 18.1 31.4C17.3 31.5 17.2 31.5 16.8 31.3C16.5 31.2 16.5 31.2 15.6 31.2C14.4 31.3 14.4 31.3 14.2 31.1C14 31 12.6 30.9 11.6 31.1C11.3 31.1 10.7 31.1 10.3 31.2C9.3 31.2 8.9 31.2 8.6 31.4C8.5 31.4 8.3 31.5 8.2 31.5C8 31.5 8 31.5 7.7 31.8C7.7 31.9 7.6 31.9 7.6 32C7.6 32 7.5 32.1 7.5 32.2C7.4 32.6 7.1 33 6.7 33.2C6.3 33.4 6.3 33.4 5.8 33.2Z',
  hatch:
    'M15.2 33C14 32.4 13.2 31.6 13.2 31C13.2 30.5 13 30.5 12 30.5C11.6 30.5 11.6 30.4 11.5 30.3C11.4 30.2 11.2 30 11.1 29.9C10.9 29.8 10.7 29.7 10.6 29.6C10.1 29.1 9.6 29.2 9.6 29.8C9.6 30.1 9.6 30.1 8.6 30.1C7.9 30.1 7.9 30.1 7.7 30C7.6 30 7.4 29.9 7.3 29.8C7.3 29.8 7.1 29.6 7.1 29.6C7 29.5 6.8 29.4 6.7 29.3C6.5 29.3 6.4 29.2 6.3 29.1C6.2 29 6.1 28.9 5.9 28.8C5.8 28.7 5.5 28.6 5.4 28.5C5.3 28.4 5.2 28.3 5.1 28.2C5 28.2 4.9 28.1 4.9 28.1C5 27.9 4.7 27.7 4.4 27.6C4.2 27.6 4.1 27.5 3.8 27.1C2.6 25.9 2.7 25 3.9 24.2C4.3 24 4.9 23.9 5.2 24C5.7 24.3 5.7 23.8 5.3 23.3C5.1 23.1 5.1 23.1 5 22.8C5 22.4 4.9 22.2 4.8 22.2C4.5 22.2 3.7 21.1 3.6 20.6C3.6 20 4.2 19.3 4.7 19.3C4.8 19.3 4.9 19.2 5 19.1C5.2 18.9 5.2 18.9 5.7 18.9C6.6 18.9 6.5 18.8 5.7 17.8C4.8 16.9 4.6 16.2 5.2 15.6C5.8 14.9 6.5 14.8 7.3 15.3C7.4 15.4 7.7 15.5 7.8 15.6C7.9 15.7 8.3 16 8.7 16.2C9.4 16.6 9.7 16.8 9.9 16.7C10.2 16.5 10 16.2 8.2 14.4C8.1 14.3 7.9 14.1 7.9 14.1C7.8 13.9 7.1 13.2 6.9 13C6.8 13 6.5 12.7 6.2 12.4C5.1 11.3 5.1 10.8 6 9.7C6.3 9.5 6.3 9.5 6.4 8.8C6.4 8.3 6.4 8.3 6.8 7.9C7.2 7.5 7.4 7.3 7.8 7.3C8.3 7.3 8.4 7.2 8.3 6.7C8 6.1 8.1 5.8 8.4 5.5C8.5 5.4 8.6 5.3 8.6 5.2C8.6 4.9 9 4.3 9.4 4.3C9.8 4.4 10.9 4.9 11.2 5.2C11.5 5.5 11.8 5.4 12.1 4.8C12.5 4.2 12.9 3.9 13.3 3.9C13.8 4 15.4 4.4 15.7 4.5C15.8 4.6 16.1 4.7 16.4 4.8C16.9 4.9 17.2 5.1 17.3 5.4C17.4 5.7 17.5 5.7 18.3 5.7C19.1 5.7 19.1 5.7 19.5 5.9C19.7 6 19.9 6.1 20.1 6.1C20.2 6.1 20.3 6.2 20.4 6.2C20.4 6.3 20.6 6.4 20.9 6.4C21.1 6.5 21.5 6.7 21.8 6.8C22.8 7.3 23 7.4 23.1 7.4C23.1 7.4 23.2 7.4 23.3 7.5C23.4 7.6 23.8 7.8 24.5 8C24.9 8.1 26.1 8.7 26.7 9C26.8 9 27 9.2 27.3 9.3C28 9.7 28.5 9.9 29 10.2C29.2 10.4 29.6 10.5 29.7 10.6C30.1 10.8 30.4 11 30.6 11.3C30.8 11.4 30.9 11.5 31 11.5C31.1 11.5 31.3 11.6 31.6 11.8C31.9 11.9 32.3 12.2 32.6 12.3C33.2 12.6 33.4 12.8 33.4 13.3C33.6 14.4 33.3 14.7 32.3 14.9C31.7 14.9 31.4 14.8 31.3 14.5C31.1 14.2 31.1 14.1 30.8 14.1C30.5 14.2 30.3 14.1 30.1 13.8C30 13.7 29.7 13.6 29.5 13.5C29.1 13.3 28.6 13 28.4 12.8C28.3 12.7 28.1 12.6 28 12.5C27.9 12.5 27.7 12.4 27.6 12.3C27.5 12.2 27.1 12 26.9 11.9C26.6 11.8 26.2 11.5 25.9 11.4C25.1 10.9 24.8 10.8 24.4 10.6C24.2 10.4 23.8 10.3 23.7 10.2C23.5 10.1 23.2 10 23.1 9.9C22.9 9.8 22.7 9.8 22.6 9.7C22.3 9.5 21 8.9 20.8 8.9C20.3 8.9 20.7 9.6 21.3 10C21.4 10.1 21.7 10.3 21.9 10.5C22 10.6 22.2 10.8 22.2 10.8C22.3 10.8 22.5 11 22.7 11.1C22.9 11.3 23 11.4 23.1 11.4C23.1 11.4 23.2 11.5 23.3 11.6C23.5 11.7 23.7 11.9 23.8 12C23.9 12 24.1 12.2 24.3 12.4C24.5 12.6 24.7 12.7 24.7 12.7C24.7 12.7 24.8 12.8 25 12.9C25.1 13 25.3 13.2 25.5 13.3C25.7 13.4 25.8 13.5 25.9 13.6C25.9 13.7 26.1 13.8 26.2 13.9C26.4 14 26.7 14.3 27.1 14.6C27.4 14.9 27.7 15.2 27.9 15.3C28 15.4 28.3 15.6 28.5 15.9C28.8 16.1 29.1 16.3 29.1 16.4C29.2 16.4 29.5 16.6 29.7 16.8C29.9 17 30.2 17.2 30.3 17.4C30.6 17.6 30.7 17.7 30.7 17.9C30.7 18.2 30.9 18.3 31.1 18.3C31.6 18.4 32.1 18.8 33.3 20.1C34.1 21 34.2 21.7 33.6 22.4C33.2 22.9 33 23.5 33.2 23.8C34 24.9 33.2 26.7 32 26.5C31.9 26.5 31.7 26.5 31.5 26.5C30.9 26.7 30.5 26.6 30.5 26.2C30.5 26.1 30.2 25.7 29.9 25.6C29.8 25.5 29.6 25.3 29.3 25.1C29.1 24.9 28.9 24.8 28.9 24.8C28.9 24.8 28.5 24.4 28.2 24.1C27.8 23.7 27.3 23.3 27.1 23.2C26.9 23 26.6 22.8 26.5 22.7C26.4 22.6 26.2 22.4 26 22.4C25.9 22.3 25.7 22.2 25.6 22.1C25.5 22 25.4 21.9 25.3 21.8C25.1 21.7 24.8 21.5 24.5 21.2C24 20.9 23.5 20.7 23.5 20.9C23.4 21.1 23.6 21.3 23.8 21.5C23.9 21.5 24.2 21.8 24.4 22.1C24.7 22.4 25 22.7 25.1 22.8C25.3 22.8 26.5 24.1 28 25.5C29.4 26.9 30.6 28.1 30.7 28.2C31.5 28.8 30.8 30.5 29.7 30.7C29 30.8 28.1 30.3 27.5 29.6C26.9 28.9 26.9 28.9 26.7 29C26.6 29 26.6 29 26.5 29.2C26.4 29.3 26.2 29.5 26.1 29.6C26.1 29.7 25.9 29.9 25.8 30C25.2 30.8 23.8 30.5 22.7 29.6C22.1 29 21.6 28.9 21.5 29.3C21.4 29.5 20.9 30.2 20.7 30.3C20.2 30.5 19.7 30.5 18.9 30.1C18.5 29.8 18.3 29.7 17.3 28.8C17.1 28.6 16.8 28.3 16.7 28.2C16.6 28.2 16.4 28 16.2 27.9C15.7 27.4 15.5 27.3 15.2 27.1C14.8 26.8 14.5 26.6 14.3 26.4C14.2 26.3 14 26.1 13.9 26.1C13.6 26 13.1 25.6 12.9 25.4C12.8 25.4 12.6 25.2 12.4 25.1C12 24.8 11.4 24.5 10.8 24.1C10.6 23.9 10.3 23.7 10.1 23.6C10 23.5 9.8 23.5 9.8 23.4C9.6 23.3 9 23.1 8.9 23.2C8.7 23.3 8.8 23.5 9.2 23.9C9.4 24.1 9.6 24.3 9.6 24.3C9.6 24.4 9.7 24.5 9.8 24.6C10 24.7 10.3 24.9 10.4 25C10.9 25.5 11.2 25.7 11.4 25.8C11.6 26 11.8 26.2 12.5 26.8C12.8 27 13.2 27.4 13.6 27.6C13.9 27.9 14.4 28.2 14.5 28.4C14.8 28.6 15.1 28.8 15.4 29C15.5 29.1 15.7 29.2 15.8 29.3C15.9 29.4 16.3 29.7 16.5 29.9C17.4 30.5 17.6 30.7 17.6 31.2C17.6 31.3 17.7 31.4 17.8 31.5C18.2 31.9 17.6 33.1 17 33.2C16.2 33.4 15.8 33.3 15.2 33Z',
}

/** The most a box tilts its drawing, either way, in degrees (K203). */
export const MAX_TILT = 7
/** The most a box shifts its drawing, either way, in units of the 36-unit square (K203). */
export const MAX_SHIFT = 1
/** The least and the most a box scales its drawing (K203). */
export const SCALE_RANGE = [0.95, 1.05] as const

/** FNV-1a: a seed's 32-bit hash. */
function hash(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Mulberry32: numbers from 0 up to 1, the same run for the same seed on every device. */
function seeded(seed: string): () => number {
  let a = hash(seed)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * How a box turns and tilts its marker drawing (K203), as an SVG transform about the square's
 * centre: one of eight ways round (quarter turns, flipped or not), then a tilt of up to
 * `MAX_TILT`°, a shift of up to `MAX_SHIFT` and a scale in `SCALE_RANGE`. It follows from `seed`
 * alone (the row and the day), so a box keeps its scribble on every load and device and as its
 * count changes. No seed draws the drawing as traced.
 */
export function markVariation(seed: string | undefined): string | undefined {
  if (!seed) return undefined
  const r = seeded(seed)
  const way = Math.floor(r() * 8)
  const turn = `rotate(${(way % 4) * 90} 18 18)` + (way >= 4 ? ' translate(36 0) scale(-1 1)' : '')
  const tilt = (r() * 2 - 1) * MAX_TILT
  const dx = (r() * 2 - 1) * MAX_SHIFT
  const dy = (r() * 2 - 1) * MAX_SHIFT
  const scale = SCALE_RANGE[0] + r() * (SCALE_RANGE[1] - SCALE_RANGE[0])
  const f = (n: number): string => String(Math.round(n * 1000) / 1000)
  return `translate(${f(18 + dx)} ${f(18 + dy)}) rotate(${f(tilt)}) scale(${f(scale)}) translate(-18 -18) ${turn}`
}

/**
 * The tick and face sets' symbols on the same 36-unit square (DayMark card, K20): a tick and a
 * wave, or a happy mouth and a so-so mouth under two eyes. Partial and too difficult share the wave
 * (K134, K137) or the so-so face (K135), told apart by the pen. A red day was too difficult, not
 * skipped, so it is never a cross or a sad face. Each is drawn as a marker stroke with round ends, a little uneven like the box; the tick's long stroke runs past the box's corner.
 */
export type MarkSymbol = { path: string; eyes: boolean }
export const MARK_SYMBOLS: Record<'ticks' | 'faces', Record<MarkKind, MarkSymbol>> = {
  ticks: {
    great: {
      path: 'M8.6 18.2C10.6 19.9 12.6 22.4 14.6 25.9C15 26.6 15.6 26.6 16 25.9C19.4 19.2 24.6 11.6 31.6 5.2',
      eyes: false,
    },
    partial: {
      path: 'M8.2 20.6C9.6 15.2 13.8 14.4 17.4 18C21 21.6 25.6 21.8 27.8 15.6',
      eyes: false,
    },
    missed: {
      path: 'M8.2 20.6C9.6 15.2 13.8 14.4 17.4 18C21 21.6 25.6 21.8 27.8 15.6',
      eyes: false,
    },
  },
  faces: {
    great: { path: 'M10.2 19.8C12.6 26.4 23 26.8 25.8 19.6', eyes: true },
    partial: { path: 'M11 23.2C15.4 22.6 20.4 23.6 25 22.8', eyes: true },
    missed: { path: 'M11 23.2C15.4 22.6 20.4 23.6 25 22.8', eyes: true },
  },
}
/** A no's cross (K424), on a food or a habit only: an exercise's red day is never one. */
export const CROSS: MarkSymbol = {
  path: 'M10.2 10.4C14.8 14.6 20.8 20.6 26 26.2M26.2 9.8C21 14.8 15 20.8 9.8 26',
  eyes: false,
}
/** The faces' eyes: centres on the 36-unit square. */
export const FACE_EYES = [
  [12.8, 13.4],
  [23.2, 13.2],
] as const

/**
 * How a set draws a mark: a squiggle set fills the mark's own drawing; a tick or face set strokes
 * its symbol in the pen at a marker's width, or, stamped, fills the box solid in the pen and draws
 * the symbol in paper a little thinner, so the paper between strokes stays open. A food's or a
 * habit's day (`measure`, K424) is the solid fill in any set: yes and no carry a paper tick and
 * cross, and a traffic light and a count are the colour alone (a count's number is drawn over it).
 */
export type MarkLook =
  | { type: 'drawing'; drawing: Drawing; path: string }
  | { type: 'symbol'; symbol: MarkSymbol; stamped: boolean; width: number; eye: number }

export function markLook(set: MarkSet, mark: Mark, measure?: LogChoice): MarkLook {
  if (measure) {
    const kind = markKind(mark)
    if (measure !== 'yes' || kind === 'partial') {
      return { type: 'drawing', drawing: 'solid', path: MARK_DRAWINGS.solid }
    }
    const symbol = kind === 'great' ? MARK_SYMBOLS.ticks.great : CROSS
    return { type: 'symbol', symbol, stamped: true, width: 3.25, eye: 0 }
  }
  // Each set decides the look (K141): the squiggles draw a solid fill as the zigzag, and Filled
  // in draws every mark solid.
  if (set === 'squiggles' || set === 'filled') {
    const stored = markDrawing(mark)
    const drawing: Drawing = set === 'filled' ? 'solid' : stored === 'solid' ? 'zigzag' : stored
    return { type: 'drawing', drawing, path: MARK_DRAWINGS[drawing] }
  }
  const stamped = set.startsWith('stamped-')
  const symbols = MARK_SYMBOLS[set.endsWith('ticks') ? 'ticks' : 'faces']
  return {
    type: 'symbol',
    symbol: symbols[markKind(mark)],
    stamped,
    width: stamped ? 3.25 : 4.5,
    eye: stamped ? 2.1 : 2.6,
  }
}

/** Each kind's pen, as the text colour its drawing fills with (DayMark card). */
export const MARK_PENS: Record<MarkKind, string> = {
  great: 'text-pen',
  partial: 'text-pen-partial',
  missed: 'text-pen-missed',
}

/** What a mark adds to the name; a great day says nothing more than aria-pressed does. */
export const MARK_WORDS: Record<MarkKind, string | null> = {
  great: null,
  partial: 'partly done',
  missed: 'too difficult',
}

/**
 * What a food's or a habit's mark adds to the name (K424), which says every answer: "yes", or a
 * traffic light's "good". A count says its number (`countWords`), and one with no number, marked
 * before it was a count, its colour's word.
 */
const LOG_WORDS: Record<LogChoice, Record<MarkKind, string>> = {
  yes: { great: 'yes', partial: 'in between', missed: 'no' },
  light: { great: 'good', partial: 'in between', missed: 'bad' },
  count: { great: 'good', partial: 'in between', missed: 'bad' },
}

/** The word for a day's mark: an exercise's, or by a food's or a habit's measure. */
export function markWord(mark: Mark, measure?: LogChoice): string | null {
  return measure ? LOG_WORDS[measure][markKind(mark)] : MARK_WORDS[markKind(mark)]
}

/** A food's or a habit's counted day (K424): "3 of 5 cups", or "3 of 5" with no unit. */
export function perDayWords(count: number, perDay: number, unit?: string): string {
  return `${count}${perDay ? ` of ${perDay}` : ''}${unit ? ` ${unit}` : ''}`
}

/** What a DayMark is told about its day; `name` is the row (an exercise or a food). */
export interface DayMarkDay {
  name: string
  /** The full date as the name says it: "Thursday 22 October" (see `fullDate` in lib/dates). */
  date: string
  today?: boolean
  note?: boolean
  /** A programme tracker's day before yesterday (programmes spec §8): its marks are evidence. */
  locked?: boolean
  /** A recommended day still to do (K415), said only while the day has no mark. */
  recommended?: boolean
  mark?: Mark | null
  /** The sets counted on a marked day (K198); 0 or absent for none. */
  count?: number
  /** The item's sets that day, which the name counts against: "1 of 2 sets". */
  sets?: number
  /** A run's day (K240): its count is days of recovery, said as such. */
  recovery?: boolean
  /** What a food's or a habit's day records (K424); absent for an exercise. */
  measure?: LogChoice
  /** A count's unit, "cups". */
  unit?: string
  /**
   * The day's amount in a week whose amount changed on a day (K287), said after a counted day's
   * sets: "2 of 2 sets of 12 reps". None in a week without such a change.
   */
  amount?: string
}

/**
 * A run's day in words (K240), from its stored count: "Easy run, 0 days of recovery", "1 day of
 * recovery", "3 days of recovery".
 */
export function recoveryWords(count: number): string {
  const days = recoveryDays(count)
  if (days === 0) return 'Easy run, 0 days of recovery'
  return `${days} ${days === 1 ? 'day' : 'days'} of recovery`
}

/**
 * A counted day's words (K198, K207): "1 of 2 sets", "1 of 1 set" and past it "2 of 1 set" (the
 * noun follows the item's sets), or "2 sets" against an item now without sets. A run's day
 * (`recovery`, K240) says its days of recovery (`recoveryWords`). In a week whose amount changed on
 * a day (K287), the day's `amount` follows: "2 of 2 sets of 12 reps".
 */
export function countWords(count: number, sets = 0, recovery = false, amount?: string): string {
  if (recovery) return recoveryWords(count)
  const of = amount ? ` of ${amount}` : ''
  if (sets >= 1) return `${count} of ${sets} ${sets === 1 ? 'set' : 'sets'}${of}`
  return `${count} ${count === 1 ? 'set' : 'sets'}${of}`
}

/**
 * The mark's accessible name (brand/design-system/project/components/DayMark): which row and
 * which day, then "today", "locked", "recommended" (K415) and "has a note" when they apply. Whether the day is marked is
 * aria-pressed's to say; the name adds only a partial or missed day's kind:
 * "Squats, Thursday 22 October, today, partly done". A counted day (K198) says its count in the
 * kind's place: "Push-ups, Thursday 22 October, today, 1 of 2 sets", and a run's its days of
 * recovery (K240): "Run, Thursday 22 October, 1 day of recovery". A food's or a habit's day always
 * says its answer (K424): "Fish, Thursday 22 October, yes", "Water, …, 3 of 5 cups".
 */
export function dayMarkLabel({
  name,
  date,
  today = false,
  note = false,
  locked = false,
  recommended = false,
  mark = null,
  count = 0,
  sets = 0,
  recovery = false,
  measure,
  unit,
  amount,
}: DayMarkDay): string {
  return [
    `${name}, ${date}`,
    today && 'today',
    locked && 'locked',
    recommended && !mark && 'recommended',
    note && 'has a note',
    mark &&
      (count <= 0
        ? markWord(mark, measure)
        : measure
          ? perDayWords(count, sets, unit)
          : countWords(count, sets, recovery, amount)),
  ]
    .filter(Boolean)
    .join(', ')
}

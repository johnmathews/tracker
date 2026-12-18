export { default as RowGrip } from './RowGrip.vue'

/**
 * What a grip's description says (RowGrip card, K276): the keys that move its row. One element per
 * grid carries it, and every grip points at it with `aria-describedby`.
 */
export const GRIP_HELP =
  'Space picks the row up. Up and Down move it. Space puts it down; Escape puts it back.'

/**
 * What a tile's grip says on an activity's page while it is arranged (K334): the arrow keys move
 * its tile, Left and Right to the other column. Folded, one column, `TILE_GRIP_HELP_FOLDED`.
 */
export const TILE_GRIP_HELP =
  'Space picks the section up. The arrow keys move it. Space puts it down; Escape puts it back.'
export const TILE_GRIP_HELP_FOLDED =
  'Space picks the section up. Up and Down move it. Space puts it down; Escape puts it back.'

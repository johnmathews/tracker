export { default as RowGrip } from './RowGrip.vue'

/**
 * What a grip's description says (RowGrip card, K276): the keys that move its row. One element per
 * grid carries it, and every grip points at it with `aria-describedby`.
 */
export const GRIP_HELP =
  'Space picks the row up. Up and Down move it. Space puts it down; Escape puts it back.'

/**
 * main.css's screen-size variants as media queries, for script. folded.spec.ts holds them equal to
 * the stylesheet's.
 */

/** `folded:`, a phone, or an iPad held upright. */
export const FOLDED =
  'screen and (orientation: portrait) and (width < 1000px), screen and (width < 760px)'

/** `short:` and `low:`, a phone on its side: landscape and 540px tall or less. */
export const SHORT = '(orientation: landscape) and (max-height: 540px)'

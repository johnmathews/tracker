/**
 * The Edit plan bar easing in and out (K210, mockup 261202-ripple-and-edit-bar, option A at John's
 * timing). Opening Edit plan puts the bar into the page's flow and the page drops under it, both
 * in one frame. Once Vue has applied the new layout, this plays both from where they were to where
 * they are now, so nothing jumps: the bar slides down from above the top edge while the page eases
 * down with it, 300ms; closing, both go back up, 200ms. Under reduced motion the bar fades and
 * nothing moves. Where `animate` is missing (jsdom, very old browsers) nothing plays.
 *
 * The bar is moved with `translate`, not `transform`: out of sight it is placed by Tailwind's
 * translate utility, which sets `translate`, and a transform would add to it rather than replace it.
 *
 * With Tracker name as the title on (K350, the bar's `data-name-title`), Edit plan's bar is the
 * week band's line in the band's place, so nothing plays: neither the bar nor the page moves, and
 * the bar's own out-of-sight slide is stopped where it would start. Folded, the page drops under
 * the groups' line at once.
 */

export const EDIT_BAR_MOTION = {
  /** Opening, in ms. */
  in: 300,
  /** Closing, in ms. */
  out: 200,
  /** The bar's fade under reduced motion, in ms. */
  fade: 150,
  /** Decelerates into place opening; accelerates away closing. */
  easeIn: 'cubic-bezier(.2,.8,.2,1)',
  easeOut: 'cubic-bezier(.4,0,.8,.4)',
} as const

export interface EditBarMotion {
  /** The bar (the Header, `data-slot="bar"`). */
  bar: HTMLElement
  /** What sits under the bar and moved with it: the page's `<main>`. */
  page: HTMLElement
  /** True opening Edit plan, false closing it. */
  entering: boolean
  /**
   * How far the page moved on screen when the layout switched, in px: its top before less its
   * top after (negative when it dropped). The page plays from there back to where it is.
   */
  moved: number
  /** The device asks for reduced motion. */
  reduced: boolean
  /** The bar stays out of sight on both sides of the switch (a short screen, K284): only the page moves. */
  barStays?: boolean
}

export function playEditBarMotion({
  bar,
  page,
  entering,
  moved,
  reduced,
  barStays = false,
}: EditBarMotion): void {
  if (typeof bar.animate !== 'function') return
  // A bar holding keyboard focus is already in view, floated by it (Header card, K359), and stays
  // there when Edit plan closes from its Done button: only the page moves. On a short screen it
  // stays out of sight (K284).
  const barMoves = !barStays && !bar.matches(':has(:focus-visible)')
  // The bar's own transition (its out-of-sight slide, Header card) starts on the same switch and,
  // being a transition, would win over this animation. Reading its style starts it now, so it
  // can be cancelled.
  void getComputedStyle(bar).translate
  for (const a of bar.getAnimations?.() ?? []) a.cancel()
  // Tracker name as the title (K350): the bar is the band's line in the band's place, so nothing
  // moves, and the slide just stopped stays stopped.
  if (bar.matches('[data-name-title]')) return
  if (reduced) {
    if (!barMoves) return
    bar.animate(
      entering
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { translate: '0 0', opacity: 1 },
            { translate: '0 0', opacity: 0 },
          ],
      { duration: EDIT_BAR_MOTION.fade },
    )
    return
  }
  const timing = {
    duration: entering ? EDIT_BAR_MOTION.in : EDIT_BAR_MOTION.out,
    easing: entering ? EDIT_BAR_MOTION.easeIn : EDIT_BAR_MOTION.easeOut,
  }
  if (barMoves) {
    bar.animate(
      entering
        ? [{ translate: '0 -100%' }, { translate: '0 0' }]
        : [{ translate: '0 0' }, { translate: '0 -110%' }],
      timing,
    )
  }
  if (Math.round(moved) !== 0 && typeof page.animate === 'function') {
    page.animate(
      [{ transform: `translateY(${Math.round(moved)}px)` }, { transform: 'none' }],
      timing,
    )
  }
}

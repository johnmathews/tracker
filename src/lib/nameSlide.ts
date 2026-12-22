/**
 * The tracker's name sliding into its place as Edit plan opens and closes (K370, mockup
 * 261221-edit-menu, point 5). With Tracker name as the title on, the week band draws the name
 * centred on the page while it fits (K365), and Edit plan's line centres it in the gap between
 * Add and Edit. They are two elements: the band's on the week, the bar's field in Edit plan. Once
 * Vue has drawn the new one, this plays it from where the old one's centre stood to its own, along
 * the line, 240ms. Under reduced motion, or where `animate` is missing (jsdom), nothing plays.
 *
 * `translate` moves it, not `transform`, as for the Edit plan bar (editBarMotion).
 */

export const NAME_SLIDE = {
  /** In ms. */
  ms: 240,
  /** Decelerates into place. */
  ease: 'cubic-bezier(0.2, 0, 0, 1)',
} as const

/**
 * Plays `el`, the name now on screen, from the centre of `from`, the old name's box, to where it
 * is. Returns the animation, or null when nothing plays: reduced motion, no `animate`, an
 * element out of sight, or a move under half a pixel.
 */
export function playNameSlide(from: DOMRect, el: HTMLElement, reduced: boolean): Animation | null {
  if (reduced || typeof el.animate !== 'function') return null
  const to = el.getBoundingClientRect()
  if (to.width === 0 || from.width === 0) return null
  const dx = from.left + from.width / 2 - (to.left + to.width / 2)
  if (Math.abs(dx) < 0.5) return null
  return el.animate([{ translate: `${dx}px 0` }, { translate: '0 0' }], {
    duration: NAME_SLIDE.ms,
    easing: NAME_SLIDE.ease,
  })
}

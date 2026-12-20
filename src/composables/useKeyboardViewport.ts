import { nextTick, ref, watch, type Ref } from 'vue'

/** The part of the screen that shows, from the layout viewport's top, and the part below it. */
export type VisiblePart = { top: number; height: number; bottom: number }

/**
 * The part of the screen the keyboard leaves, while `active` (a dialog open), for a dialog to sit
 * in (K355). On iOS Safari the keyboard shrinks only the visual viewport: the layout viewport,
 * which a fixed panel is placed and sized in, keeps the screen's height, so the panel's lower part
 * goes under the keyboard; and Safari pans the visual viewport down over the layout viewport to
 * show the field, taking a panel's top off the screen with it. `visualViewport.offsetTop` is from
 * the layout viewport's top, as a fixed `top` is, so a panel placed in this part pans with it.
 *
 * Null while nothing hides any of the screen (no keyboard, a laptop) and while zoomed in (a pinch,
 * scale over 1), where the panel stays the screen's. On the keyboard's coming and going (a
 * resize), the focused field inside `scroller` scrolls into its view; a pan only moves.
 */
export function useKeyboardViewport(
  active: () => boolean,
  scroller: () => HTMLElement | null | undefined,
): Readonly<Ref<VisiblePart | null>> {
  const shows = ref<VisiblePart | null>(null)

  /** The focused field into the scroller's view: its top at most at the scroller's top. */
  function reveal(): void {
    const field = document.activeElement
    const box = scroller()
    if (!box || !field || field === box || !box.contains(field)) return
    const f = field.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    if (f.bottom > b.bottom) box.scrollTop += Math.min(f.bottom - b.bottom, f.top - b.top)
    else if (f.top < b.top) box.scrollTop -= b.top - f.top
  }

  function fit(ev?: Event): void {
    const vv = window.visualViewport
    const layout = document.documentElement.clientHeight
    if (!vv || vv.scale > 1.01 || (vv.height >= layout - 1 && vv.offsetTop < 1)) {
      shows.value = null
      return
    }
    const bottom = Math.max(0, layout - vv.offsetTop - vv.height)
    shows.value = { top: vv.offsetTop, height: vv.height, bottom }
    if (ev?.type !== 'scroll') void nextTick(reveal)
  }

  watch(
    active,
    (on, _, onCleanup) => {
      shows.value = null
      const vv = window.visualViewport
      if (!on || !vv) return
      fit()
      vv.addEventListener('resize', fit)
      vv.addEventListener('scroll', fit)
      onCleanup(() => {
        vv.removeEventListener('resize', fit)
        vv.removeEventListener('scroll', fit)
      })
    },
    { immediate: true },
  )

  return shows
}

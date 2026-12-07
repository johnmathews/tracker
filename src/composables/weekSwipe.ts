import { onBeforeUnmount, onMounted } from 'vue'

/** How far a finger must travel sideways before a swipe changes the week (K231). */
export const SWIPE_PX = 60
/** How many times further sideways than up or down a swipe must travel to count. */
export const SIDEWAYS = 2

/**
 * Where a swipe from (x0, y0) to (x1, y1) takes the week: -1 to the previous week (the finger
 * moved right, bringing in what lies to the left), 1 to the next (the finger moved left), 0 for
 * neither (too short, or more up and down than sideways, which is the page's scroll).
 */
export function swipeWay(x0: number, y0: number, x1: number, y1: number): -1 | 0 | 1 {
  const dx = x1 - x0
  const dy = y1 - y0
  if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < SIDEWAYS * Math.abs(dy)) return 0
  return dx < 0 ? 1 : -1
}

/** What lies over the page, with its own gestures: while one is open, a swipe is never the week's. */
const OVER_THE_PAGE = '[role="dialog"], [role="alertdialog"], [data-slot="popover-content"]'
/** Where a touch is never a week swipe: what lies over the page, and a field. */
const NOT_A_SWIPE = [OVER_THE_PAGE, 'input', 'textarea', 'select', '[contenteditable]'].join(', ')

/** Whether an element, or one it sits in, scrolls sideways itself, so the swipe is its own. */
function inSidewaysScroller(el: Element | null): boolean {
  for (let at = el; at && at !== document.documentElement; at = at.parentElement) {
    const overflow = getComputedStyle(at).overflowX
    if ((overflow === 'auto' || overflow === 'scroll') && at.scrollWidth > at.clientWidth)
      return true
  }
  return false
}

/** Whether the page is pinch-zoomed in, so a sideways swipe pans the zoomed page. */
const zoomedIn = (): boolean => (window.visualViewport?.scale ?? 1) > 1.01

/**
 * A sideways swipe on a touch screen goes to the previous or the next week, as ← and → do on a
 * keyboard (K231, K133). One finger only, at least `SWIPE_PX` sideways and `SIDEWAYS` times more
 * sideways than up or down, judged when it lifts. The listeners are passive, so the browser's own
 * scroll and snap (K98) go on untouched. Nothing on the week scrolls sideways (architecture §5), so
 * the gesture is free there; a touch that starts in something that does, in a field, in a dialog
 * or popover, or while one is open, or on a pinch-zoomed page, is left alone. A cancelled touch
 * (the browser took it, as iOS does for its edge swipe back) changes nothing.
 */
export function useWeekSwipe(go: (way: -1 | 1) => void): void {
  let start: { x: number; y: number } | null = null

  function onTouchstart(event: TouchEvent): void {
    start = null
    if (event.touches.length !== 1) return
    const target = event.target instanceof Element ? event.target : null
    if (target?.closest(NOT_A_SWIPE) || inSidewaysScroller(target) || zoomedIn()) return
    const touch = event.touches[0]!
    start = { x: touch.clientX, y: touch.clientY }
  }

  function onTouchmove(event: TouchEvent): void {
    // A second finger makes it a pinch.
    if (event.touches.length > 1) start = null
  }

  function onTouchend(event: TouchEvent): void {
    const from = start
    start = null
    const touch = event.changedTouches[0]
    if (!from || !touch || event.touches.length > 0) return
    if (document.querySelector(OVER_THE_PAGE)) return
    const way = swipeWay(from.x, from.y, touch.clientX, touch.clientY)
    if (way !== 0) go(way)
  }

  function onTouchcancel(): void {
    start = null
  }

  const listeners = [
    ['touchstart', onTouchstart],
    ['touchmove', onTouchmove],
    ['touchend', onTouchend],
    ['touchcancel', onTouchcancel],
  ] as const
  onMounted(() => {
    for (const [type, fn] of listeners) window.addEventListener(type, fn, { passive: true })
  })
  onBeforeUnmount(() => {
    for (const [type, fn] of listeners) window.removeEventListener(type, fn)
  })
}

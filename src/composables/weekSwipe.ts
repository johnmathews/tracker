import { onBeforeUnmount, onMounted } from 'vue'
import { MomentumWatch, WHEEL_MS } from '@/composables/screenSprint'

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

/** How far a trackpad's sideways swipe must go before it changes the week (K272). */
export const WHEEL_SWIPE_PX = 40

/**
 * Turns a trackpad's sideways wheel steps into weeks (K272), one step at a time: 1 to the next
 * week (the fingers moved left, as `deltaX` > 0 says), -1 to the previous, 0 for neither. One
 * swipe is one week: a gesture (steps less than WHEEL_MS apart) counts once it has gone
 * WHEEL_SWIPE_PX sideways, and its momentum then counts for nothing, however long it runs, until
 * the wheel is still for WHEEL_MS or a new swipe starts inside it, which the page's own
 * MomentumWatch tells apart by speed (K95), as it does for the screens' sprint.
 */
export class SidewaysSwipe {
  private sum = 0
  private spent = false
  private at = -Infinity
  private readonly watch = new MomentumWatch(false)

  /** One sideways wheel step, in pixels, at `now` ms. */
  next(dx: number, now: number): -1 | 0 | 1 {
    const gap = now - this.at
    this.at = now
    if (gap > WHEEL_MS) {
      this.sum = 0
      this.spent = false
    }
    if (this.spent) {
      if (!this.watch.next(Math.abs(dx), gap)) return 0
      this.spent = false
      this.sum = 0
    }
    this.sum += dx
    if (Math.abs(this.sum) < WHEEL_SWIPE_PX) return 0
    const way = this.sum > 0 ? 1 : -1
    this.spent = true
    this.sum = 0
    this.watch.reset()
    return way
  }
}

/** A wheel step's sideways size in pixels: lines are 16px, pages the window (`deltaMode` 1, 2). */
function sidewaysPixels(event: WheelEvent): number {
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerWidth : 1
  return event.deltaX * unit
}

/** What lies over the page, with its own gestures: while one is open, a swipe is never the week's. */
const OVER_THE_PAGE = '[role="dialog"], [role="alertdialog"], [data-slot="popover-content"]'
/** Where a touch is never a week swipe: what lies over the page, and a field. */
// A row's grip in Edit plan carries its row up and down (K276), never the week.
const NOT_A_SWIPE = [
  OVER_THE_PAGE,
  'input',
  'textarea',
  'select',
  '[contenteditable]',
  '[data-slot="row-grip"]',
].join(', ')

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
 * A sideways swipe on a touch screen, or with two fingers on a trackpad, goes to the previous or
 * the next week, as ← and → do on a
 * keyboard (K231, K133). One finger only, at least `SWIPE_PX` sideways and `SIDEWAYS` times more
 * sideways than up or down, judged when it lifts. The listeners are passive, so the browser's own
 * scroll and snap (K98) go on untouched. Nothing on the week scrolls sideways (architecture §5), so
 * the gesture is free there; a touch that starts in something that does, in a field, in a dialog
 * or popover, or while one is open, or on a pinch-zoomed page, is left alone. A cancelled touch
 * (the browser took it, as iOS does for its edge swipe back) changes nothing.
 *
 * A trackpad's swipe comes as wheel steps more sideways than up or down (K272), one week a swipe
 * (SidewaysSwipe). The page takes those steps, so the browser's Back and Forward swipe stays off
 * while the week is on screen (and `overscroll-behavior-x: none` on the root says so to a browser
 * that decides before the script runs). Up and down stays the screens' (K94), a pinch (Ctrl) the
 * browser's, and a step over something that scrolls sideways itself, a field, a dialog or popover,
 * or on a pinch-zoomed page is left alone, as a touch is.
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

  const sideways = new SidewaysSwipe()
  function onWheel(event: WheelEvent): void {
    if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
    const target = event.target instanceof Element ? event.target : null
    if (target?.closest(NOT_A_SWIPE) || inSidewaysScroller(target) || zoomedIn()) return
    if (document.querySelector(OVER_THE_PAGE)) return
    event.preventDefault()
    const way = sideways.next(sidewaysPixels(event), event.timeStamp)
    if (way !== 0) go(way)
  }

  const listeners = [
    ['touchstart', onTouchstart],
    ['touchmove', onTouchmove],
    ['touchend', onTouchend],
    ['touchcancel', onTouchcancel],
  ] as const
  const root = document.documentElement
  let overscroll = ''
  onMounted(() => {
    for (const [type, fn] of listeners) window.addEventListener(type, fn, { passive: true })
    window.addEventListener('wheel', onWheel, { passive: false })
    overscroll = root.style.overscrollBehaviorX
    root.style.overscrollBehaviorX = 'none'
  })
  onBeforeUnmount(() => {
    for (const [type, fn] of listeners) window.removeEventListener(type, fn)
    window.removeEventListener('wheel', onWheel)
    root.style.overscrollBehaviorX = overscroll
  })
}

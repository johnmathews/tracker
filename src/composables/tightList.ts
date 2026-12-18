/**
 * A list taller than the window tightens (3A, mockup 261217-week-header-icons; K340): a tracker's
 * screen whose list, at today's sizes, ends below the window under the week band carries
 * `data-tight`, and main.css lowers its least row (the planner's sizes, "A tight list"): the floor
 * drops from 56px to 48px on a laptop, and a phone's lines are shorter. It never changes a box's
 * rule or makes the rows unequal: every row stays one height and every box the row less 8px. A
 * list that fits keeps today's sizes.
 *
 * The list is always measured untightened: the mark comes off for the measurement and goes back
 * before the browser paints. So tightening, which may make the list fit, never takes the mark away
 * again, and a resize or a row added or taken away decides it afresh from today's sizes.
 *
 * Only the planner's screens decide. Edit plan keeps the mark the view had as it opened, as it
 * keeps the view's rows (K281), so entering and leaving it moves no row.
 */
import { onBeforeUnmount, onMounted, type Ref } from 'vue'

/** The screen's mark. */
export const TIGHT = 'data-tight'

/** How far past the window a list may end and still fit: a pixel of rounding. */
const ROUNDING = 1

/**
 * Whether a list overflows its screen: from the screen's top to the list's foot is more than
 * `room`, the window's height under the band, which the screen is at least (PlannerScreen card).
 */
export function listOverflows(screenTop: number, listBottom: number, room: number): boolean {
  return listBottom - screenTop > room + ROUNDING
}

/**
 * Decide `screen`'s mark from its list untightened, and set it: true for tight, false for not,
 * or null, leaving the mark as it is, where nothing can be decided (Edit plan, another page, a
 * screen with no grid or no height to fill yet).
 */
export function measureTight(screen: HTMLElement): boolean | null {
  if (!document.documentElement.classList.contains('planner-screens')) return null
  const grid = screen.querySelector<HTMLElement>('[role="grid"]')
  const room = parseFloat(getComputedStyle(screen).minHeight)
  if (!grid || !(room > 0)) return null
  const was = screen.hasAttribute(TIGHT)
  if (was) screen.removeAttribute(TIGHT)
  const tight = listOverflows(
    screen.getBoundingClientRect().top,
    grid.getBoundingClientRect().bottom,
    room,
  )
  if (tight) screen.setAttribute(TIGHT, '')
  return tight
}

/**
 * Keep `screen`'s mark (TrackerSection): decided as it mounts, when the screen or its grid changes
 * size (the window, a font, a row's chips wrapping), when a row comes or goes, which a list that
 * fits the screen's height shows in no size, and when the window changes size: a laptop's screen
 * as tall as its list keeps its size and its grid's in a taller window, where the list may fit
 * now. Each decision runs before the browser paints.
 */
export function useTightList(screen: Ref<HTMLElement | null>): void {
  const decide = () => {
    if (screen.value) measureTight(screen.value)
  }
  const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(decide)
  const rows = new MutationObserver(decide)
  onMounted(() => {
    const el = screen.value
    if (!el) return
    sizes?.observe(el)
    const grid = el.querySelector('[role="grid"]')
    if (grid) {
      sizes?.observe(grid)
      const body = grid.querySelector('tbody')
      if (body) rows.observe(body, { childList: true })
    }
    window.addEventListener('resize', decide)
    decide()
  })
  onBeforeUnmount(() => {
    sizes?.disconnect()
    rows.disconnect()
    window.removeEventListener('resize', decide)
  })
}

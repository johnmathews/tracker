import { showTracker } from '@/composables/screenSprint'
import { TODAY_SCREEN } from '@/lib/screens'

/** The trackers' screens, without Today's before them (K432). */
export const TRACKER_SCREENS = `section[data-planner-screen]:not([data-tracker="${TODAY_SCREEN}"])`

/**
 * jsdom lays nothing out: puts tracker `id`'s screen in the window, the others out of it, and
 * scrolls, as the page does when it moves to that screen, so the band's icons and Edit plan's bar
 * (screenInView) follow it.
 */
export function showScreen(id: string): void {
  const sections = [...document.querySelectorAll<HTMLElement>('section[data-planner-screen]')]
  const at = sections.findIndex((s) => s.dataset.tracker === id)
  sections.forEach((s, i) => {
    const top = (i - at) * 800
    s.getBoundingClientRect = () =>
      ({
        top,
        bottom: top + 800,
        height: 800,
        left: 0,
        right: 0,
        width: 0,
        x: 0,
        y: top,
      }) as DOMRect
  })
  // As a browser does: the page's scroll fires at the document and bubbles to the window, so a
  // listener reading its target (an open Tooltip's, K336) finds an element tree.
  document.dispatchEvent(new Event('scroll', { bubbles: true }))
}

/**
 * The app just mounted is on tracker `id`, not on Today, where it opens (K432): jsdom lays nothing
 * out, so the tracker on show is the last one named. For specs about the trackers.
 */
export function startOnTracker(id = 'exercise'): void {
  showTracker(id)
}

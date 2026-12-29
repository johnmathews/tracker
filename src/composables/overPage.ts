/**
 * What the week's own gestures stop for: something over the page with gestures of its own, and a
 * page the person has zoomed into.
 */

/** A dialog, a question or a popover. While one is open a touch is never a pull or a week's swipe. */
export const OVER_THE_PAGE = '[role="dialog"], [role="alertdialog"], [data-slot="popover-content"]'

/** Whether the page is pinch-zoomed in, so a drag or a sideways swipe pans it. */
export const zoomedIn = (): boolean => (window.visualViewport?.scale ?? 1) > 1.01

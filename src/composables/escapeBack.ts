import { onBeforeUnmount, onMounted } from 'vue'
import { holdRing } from '@/composables/focusRing'

/**
 * Overlays that keep Esc for themselves while open: a dialog or a confirm (Reka's Dialog,
 * useConfirm's ConfirmDialog, KeepAccountDialog, the overview's ChangeSheet, the PageDialog, a
 * drawer), a menu, a list of options and a popover. Esc closes the one on top, and the page stays.
 * A tooltip is not one of them: it goes with the page.
 */
const OVERLAYS =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-slot="popover-content"]'

/** The page's own way back, on its arrow or link: one per page (K311). */
export const PAGE_BACK = '[data-page-back]'

/**
 * Whether an Esc press is the page's to go back with (K323): Escape alone, not held, not ending
 * an input method's composition, and not taken by a handler first (a field that puts a name back,
 * a row being moved, a grid's cell). An Esc in a plain field counts: it has no use for it there.
 */
export function escapeGoesBack(event: KeyboardEvent): boolean {
  if (event.key !== 'Escape') return false
  if (event.defaultPrevented || event.repeat || event.isComposing) return false
  return !(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
}

/**
 * Esc goes back, as the page's Back does (K323), while `active` says the page on screen is one
 * opened from the week: it presses the page's Back (`data-page-back`), so Esc and Back go to the
 * same place, through the same history, with focus landing in the same spot. A field with focus
 * loses it first, so it saves as a press on Back would leave it. While an overlay is open, Esc is
 * the overlay's. It is a shortcut, as B is, so no ring comes up where focus lands (K409).
 */
export function useEscapeBack(active: () => boolean): void {
  function onKeydown(event: KeyboardEvent): void {
    if (!active() || !escapeGoesBack(event)) return
    if (document.querySelector(OVERLAYS) !== null) return
    const back = document.querySelector<HTMLElement>(PAGE_BACK)
    if (!back) return
    event.preventDefault()
    const focused = document.activeElement
    if (focused instanceof HTMLElement && focused !== back) focused.blur()
    back.click()
    holdRing()
  }
  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}

/**
 * The sidebar's state (K369, mockup 261221-sidebar), shared by its Menu toggles (the week band's,
 * Edit plan's line's and, on a short screen, each tracker's title line's, SidebarToggle) and the
 * one sidebar (AppSidebar).
 */
import { ref } from 'vue'
import { currentTracker } from '@/composables/screenSprint'

/** The sidebar is open. */
export const sidebarOpen = ref(false)

/**
 * Menu was pressed by the keyboard (Enter or Space): focus then goes back to Menu as it
 * closes. Opened by a press, it goes nowhere, as the band's controls don't take a press's focus
 * (K100).
 */
export const sidebarByKeyboard = ref(false)

/** The Menu that opened it, if one did: focus goes back to it (a short screen has one a line). */
let opener: HTMLElement | null = null

/** Where focus was as M or Q opened it (K376), to go back there as it closes; null for nowhere. */
let before: HTMLElement | null = null

/**
 * Opens the sidebar; `keyboard` from the press that did it (a click's `detail` is 0 by key), and
 * `from` the Menu pressed.
 */
export function openSidebar(keyboard: boolean, from: HTMLElement | null = null): void {
  sidebarByKeyboard.value = keyboard
  opener = from
  before = null
  sidebarOpen.value = true
}

/** The keys that open the sidebar, and close it from inside: M for Menu, Q for the left hand. */
export const SIDEBAR_KEYS = ['m', 'q'] as const

/**
 * M or Q (K372, K376): opens the sidebar wherever there is a Menu toggle. Focus goes back to where
 * it was as it closes, not to Menu, so no focus ring comes up on a page that had none. The same
 * key inside the sidebar closes it (Sidebar's `toggleKeys`). Without a Menu (Settings, Profile, a
 * page with no week) it does nothing.
 */
export function openSidebarByKey(): boolean {
  if (document.querySelector('[data-slot="sidebar-toggle"]') === null) return false
  const focused = document.activeElement
  // Still sliding out, with the focus in it: it comes back, and the place to go back to stays.
  if (inSidebar(focused)) {
    sidebarOpen.value = true
    return true
  }
  openSidebar(false)
  before = focused instanceof HTMLElement && focused !== document.body ? focused : null
  return true
}

/**
 * Closes it for a page's shortcut (K376). Focus goes where a close by hand puts it, unless the
 * shortcut put it somewhere itself (a dialog, a page).
 */
export function closeSidebarForKey(): void {
  sidebarOpen.value = false
}

/** Whether `el` is in the sidebar, which keeps the focus while it slides out. */
function inSidebar(el: Element | null): boolean {
  return !!el?.closest('[data-slot="sidebar"]')
}

/** Whether the sidebar has the focus: open, or closed and still sliding out (K389). */
export function sidebarHasFocus(): boolean {
  return sidebarOpen.value || inSidebar(document.activeElement)
}

/**
 * Where focus goes back to from the sidebar, open or sliding out (`sidebarHasFocus`): Menu if the
 * keyboard pressed it, else where it was before M or Q, null for nowhere. A dialog a shortcut
 * opens from inside gives it back there.
 */
export function sidebarReturn(): HTMLElement | null {
  return sidebarByKeyboard.value ? sidebarToggle() : before
}

/** Focus back to where it was as M or Q opened the sidebar, if it was anywhere. */
export function focusBeforeSidebar(): void {
  if (before?.isConnected) before.focus({ preventScroll: true })
  before = null
}

/**
 * Focus on the Menu toggle in sight: the one that opened the sidebar while it is still laid out,
 * else the tracker on show's line's on a short screen (K374), else the first laid out (Edit
 * plan's line's in Edit plan, else the week band's). The one that opened it may have gone with
 * the mode it was in.
 */
export function focusSidebarToggle(): void {
  sidebarToggle()?.focus({ preventScroll: true })
}

/**
 * The Menu focus goes back to, as focusSidebarToggle picks it: the one that opened the sidebar,
 * else the tracker on show's, else the first laid out. Never one in an inert copy beyond an end
 * of the screens (K100), which is laid out on a touch screen and comes first in the page.
 */
export function sidebarToggle(): HTMLElement | null {
  const shown = (el: HTMLElement | null): el is HTMLElement =>
    !!el && el.isConnected && el.getClientRects().length > 0 && !el.closest('[inert]')
  const all = [...document.querySelectorAll<HTMLElement>('[data-slot="sidebar-toggle"]')]
  return (
    [opener].find(shown) ??
    all.find((el) => shown(el) && el.dataset.tracker === currentTracker.value) ??
    all.find(shown) ??
    null
  )
}

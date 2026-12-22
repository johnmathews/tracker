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
 * It was opened by the keyboard (Enter or Space on Menu): focus then goes back to Menu as it
 * closes. Opened by a press, it goes nowhere, as the band's controls don't take a press's focus
 * (K100).
 */
export const sidebarByKeyboard = ref(false)

/** The Menu that opened it, if one did: focus goes back to it (a short screen has one a line). */
let opener: HTMLElement | null = null

/**
 * Opens the sidebar; `keyboard` from the press that did it (a click's `detail` is 0 by key), and
 * `from` the Menu pressed.
 */
export function openSidebar(keyboard: boolean, from: HTMLElement | null = null): void {
  sidebarByKeyboard.value = keyboard
  opener = from
  sidebarOpen.value = true
}

/**
 * M (K372): opens the sidebar wherever there is a Menu toggle, as Menu pressed by a key does, so
 * focus goes back to Menu as it closes. M inside the sidebar closes it (Sidebar's `toggleKey`).
 * Without a Menu (Settings, Profile, a page with no week) it does nothing.
 */
export function openSidebarByKey(): boolean {
  if (document.querySelector('[data-slot="sidebar-toggle"]') === null) return false
  openSidebar(true)
  return true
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

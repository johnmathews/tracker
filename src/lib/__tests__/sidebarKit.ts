/**
 * The sidebar in a mounted app (K369, everyone's header since K373): Menu opens it, and every page
 * and action the bar's buttons used to open is one of its items. jsdom lays nothing out, so Menu is
 * found by its place: Edit plan's line's in Edit plan, else the week band's, else (a short screen,
 * K374) the first tracker line's.
 */
import { flushPromises } from '@vue/test-utils'

/** The Menu toggle in place: `bar-sidebar-toggle` in Edit plan, else `band-sidebar-toggle`. */
export function sidebarToggle(): HTMLElement {
  const toggle =
    document.querySelector<HTMLElement>('[data-testid="bar-sidebar-toggle"]') ??
    document.querySelector<HTMLElement>('[data-testid="band-sidebar-toggle"]') ??
    document.querySelector<HTMLElement>('[data-slot="sidebar-toggle"]')
  if (!toggle) throw new Error('No Menu toggle on the page')
  return toggle
}

/** Opens the sidebar from the Menu in place. */
export async function openSidebar(): Promise<void> {
  sidebarToggle().click()
  await flushPromises()
}

/** The open sidebar's item with this test id, or null. */
export function sidebarItem(testid: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-slot="sidebar"] [data-testid="${testid}"]`)
}

/**
 * Opens the sidebar and presses its item `testid` ("sidebar-settings", "sidebar-add",
 * "sidebar-edit-plan", "sidebar-delete-<tracker id>", "sidebar-new-tracker", "sidebar-programmes",
 * "sidebar-ask", "sidebar-progress", "sidebar-print", "sidebar-profile"), as a press does; the
 * sidebar closes.
 */
export async function pickInSidebar(testid: string): Promise<void> {
  await openSidebar()
  const item = sidebarItem(testid)
  if (!item) throw new Error(`No sidebar item ${testid}`)
  item.click()
  await flushPromises()
}

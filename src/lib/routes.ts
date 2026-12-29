import { isItemId, isRecord } from '@/lib/storage'
import { isTrackerId } from '@/lib/trackers'

/**
 * The item page's address, `#/item/<tracker>/<id>` (ItemPage card, D5), and the way back from it.
 * The tracker is a tracker id (`exercise`, `cardio`, `diet` for the first three, K123); the id is
 * encoded, so any id the API's paths can name fits in one segment. These functions check an
 * address's shape only: whether the account has the tracker is the app's to check, once the
 * trackers have loaded (App.vue).
 */

/** An item page's tracker id (`section`, as the API's paths name it) and item id. */
export type ItemRoute = { section: string; id: string }

const ITEM_PREFIX = '#/item/'
const ITEM = /^#\/item\/([^/]+)\/([^/]+)$/

/** The address of an item's page. */
export function itemHref(section: string, id: string): string {
  return `${ITEM_PREFIX}${section}/${encodeURIComponent(id)}`
}

/** Whether the hash is an item address at all, good or not. */
export function isItemHash(hash: string): boolean {
  return hash.startsWith(ITEM_PREFIX)
}

/** The item an address names, or null when it names no tracker id or item id the API could name. */
export function parseItemHash(hash: string): ItemRoute | null {
  const match = ITEM.exec(hash)
  if (!match) return null
  let id: string
  try {
    id = decodeURIComponent(match[2]!)
  } catch {
    return null
  }
  const section = match[1]
  return isTrackerId(section) && isItemId(id) ? { section, id } : null
}

/** The new item page's address, `#/new/<tracker>` (K104): Edit plan's Add opens it. */
const NEW = /^#\/new\/([^/]+)$/

/** The address of the page that adds an item to a tracker. */
export function newItemHref(section: string): string {
  return `#/new/${section}`
}

/** The tracker id a new-item address names, or null for any other address. */
export function parseNewHash(hash: string): string | null {
  const section = NEW.exec(hash)?.[1]
  return isTrackerId(section) ? section : null
}

/**
 * Home's address (K399): the week on its Today screen (K432). The sidebar's Home, on every page but the
 * week, and H open it; App writes the week's own address in its place.
 */
export const HOME_HREF = '#/home'

/** Ask's address (K52): the sidebar's Ask and C open it. */
export const ASK_HREF = '#/ask'

/** The new tracker page's address (K124): the sidebar's New tracker and T open it. */
export const NEW_TRACKER_HREF = '#/new-tracker'

/** Whether the address is the new tracker page's. */
export function isNewTrackerHash(hash: string): boolean {
  return hash === NEW_TRACKER_HREF
}

/** Customise trackers' address (K431): the sidebar's Customise trackers and R open it. */
export const CUSTOMISE_TRACKERS_HREF = '#/customise-trackers'
/** Its address while it was Arrange trackers, which still opens it (K442). */
const ARRANGE_TRACKERS_HREF = '#/arrange-trackers'

/** Whether the address is Customise trackers'. */
export function isCustomiseTrackersHash(hash: string): boolean {
  return hash === CUSTOMISE_TRACKERS_HREF || hash === ARRANGE_TRACKERS_HREF
}

/** The Programmes page's address (spec §9.1, K147): the bar's Programmes opens it. */
export const PROGRAMMES_HREF = '#/programmes'

/** Whether the address is the Programmes page's. */
export function isProgrammesHash(hash: string): boolean {
  return hash === PROGRAMMES_HREF
}

/** The programme builder's address for a new programme. */
export const NEW_PROGRAMME_HREF = '#/programmes/new'

/** Whether the address is the new programme builder's. */
export function isNewProgrammeHash(hash: string): boolean {
  return hash === NEW_PROGRAMME_HREF
}

/** The builder's address for a library programme, `#/programmes/<id>/edit`. */
const EDIT_PROGRAMME = /^#\/programmes\/([^/]+)\/edit$/

/** The address of the builder editing a library programme. */
export function editProgrammeHref(id: string): string {
  return `#/programmes/${id}/edit`
}

/**
 * The library programme id an edit address names, or null for any other address. Whether the
 * account has the programme is the server's to say.
 */
export function parseEditProgrammeHash(hash: string): string | null {
  const id = EDIT_PROGRAMME.exec(hash)?.[1]
  return isTrackerId(id) ? id : null
}

/** A programme's overview, `#/programme/<tracker>` (spec §9.2): its tracker's id names it. */
const PROGRAMME = /^#\/programme\/([^/]+)$/

/** The address of a programme tracker's overview. */
export function programmeHref(tracker: string): string {
  return `#/programme/${tracker}`
}

/**
 * The tracker an overview's address names, or null for any other address. Whether the tracker
 * has a run is the server's to say (`GET /api/runs/<tracker>`).
 */
export function parseProgrammeHash(hash: string): string | null {
  const tracker = PROGRAMME.exec(hash)?.[1]
  return isTrackerId(tracker) ? tracker : null
}

/** A plain tracker's Work page, `#/work/<tracker>` (K289, K291): its id names it. */
const WORK = /^#\/work\/([^/]+)$/

/** The address of a plain tracker's Work page. */
export function workHref(tracker: string): string {
  return `#/work/${tracker}`
}

/**
 * The tracker a Work page's address names, or null for any other address. Whether the account
 * has the tracker, and whether it is a plain one with amounts, is the app's to check (App.vue).
 */
export function parseWorkHash(hash: string): string | null {
  const tracker = WORK.exec(hash)?.[1]
  return isTrackerId(tracker) ? tracker : null
}

/**
 * The Settings page's tabs, in order (K119), each with its own address: `#/settings/<tab>`.
 * `#/settings` alone opens the first. Labs, last, holds designs still being tried.
 */
export const SETTINGS_TABS = ['appearance', 'daily-goal', 'data', 'connections', 'labs'] as const
export type SettingsTab = (typeof SETTINGS_TABS)[number]

/**
 * The tabs an account sees. A guest (the visitor demo) has no Connections, since the API gives it
 * no tokens; its address opens the first tab instead.
 */
export function settingsTabsFor(guest: boolean): readonly SettingsTab[] {
  return guest ? SETTINGS_TABS.filter((t) => t !== 'connections') : SETTINGS_TABS
}

const SETTINGS = /^#\/settings(?:\/([^/]+))?$/

/** The address of the Settings page, on a tab. With no tab, the page's own address. */
export function settingsHref(tab?: SettingsTab): string {
  return tab ? `#/settings/${tab}` : '#/settings'
}

/**
 * The Settings tab an address opens: the first for `#/settings`, the named one for
 * `#/settings/<tab>`, and null for any other address, a tab Settings doesn't have included.
 */
export function parseSettingsHash(hash: string): SettingsTab | null {
  const match = SETTINGS.exec(hash)
  if (!match) return null
  const tab = match[1] ?? SETTINGS_TABS[0]
  return (SETTINGS_TABS as readonly string[]).includes(tab) ? (tab as SettingsTab) : null
}

/** The Profile page's address (K106): the Profile menu's Profile and Ask's "Add your goals" open it. */
export const PROFILE_HREF = '#/profile'

/** Whether the address is Profile's. */
export function isProfileHash(hash: string): boolean {
  return hash === PROFILE_HREF
}

/** On every history entry the app has shown. */
const SEEN = 'trackerSeen'

/**
 * Whether the app has shown the current history entry before: Back or Forward onto it, or a reload.
 * How such an entry was opened is on it already (`markFromWeek`, `markFromProgrammes`,
 * `markPanelOver`), so the page that happened to be on screen before it says nothing about that.
 */
export function entrySeen(): boolean {
  const state: unknown = history.state
  return isRecord(state) && state[SEEN] === true
}

/** Note on the current history entry that the app has shown it. */
export function markSeen(): void {
  const state: unknown = history.state
  history.replaceState({ ...(isRecord(state) ? state : {}), [SEEN]: true }, '')
}

/** Give the current history entry another address and forget how it was opened: it stays seen. */
export function resetEntry(address: string): void {
  history.replaceState({ [SEEN]: true }, '', address)
}

/** On an item page's history entry: the entry before it is the week, in this tab. */
const FROM_WEEK = 'trackerFromWeek'

/** Mark the current history entry as an item page opened from the week. */
export function markFromWeek(): void {
  const state: unknown = history.state
  history.replaceState({ ...(isRecord(state) ? state : {}), [FROM_WEEK]: true }, '')
}

/**
 * The page under the PageDialog (K319): an item's page, the new item page and, on a laptop, New
 * tracker (K322), Customise trackers (K431), Settings and Profile (K339) open over the page they were
 * opened from, the week as a rule. Their history entry keeps that page's address, so Back and Forward onto it, and a reload, show the same page
 * under the dialog. An address arriving from outside has none: the week.
 */
const PANEL_OVER = 'trackerPanelOver'

/** Note on the current history entry the address of the page the dialog opened over. */
export function markPanelOver(hash: string): void {
  const state: unknown = history.state
  history.replaceState({ ...(isRecord(state) ? state : {}), [PANEL_OVER]: hash }, '')
}

/** The address of the page under the dialog on this entry, or null when none was noted. */
export function panelOver(): string | null {
  const state: unknown = history.state
  return isRecord(state) && typeof state[PANEL_OVER] === 'string' ? state[PANEL_OVER] : null
}

/** Whether an address opens the PageDialog: an item's page or the new item page, good or not.
 * New tracker, Customise trackers, Settings and Profile open it too on a laptop, which App decides
 * (K322, K339, K431). */
export function isPanelHash(hash: string): boolean {
  return isItemHash(hash) || parseNewHash(hash) !== null
}

/** On an overview's history entry: the entry before it is the Programmes page, in this tab. */
const FROM_PROGRAMMES = 'trackerFromProgrammes'

/** Mark the current history entry as an overview opened from the Programmes page. */
export function markFromProgrammes(): void {
  const state: unknown = history.state
  history.replaceState({ ...(isRecord(state) ? state : {}), [FROM_PROGRAMMES]: true }, '')
}

/** Whether the current entry was opened from the Programmes page in this tab. */
export function cameFromProgrammes(): boolean {
  const state: unknown = history.state
  return isRecord(state) && state[FROM_PROGRAMMES] === true
}

/** Whether the current entry was opened from the week in this tab (`markFromWeek`). */
export function cameFromWeek(): boolean {
  const state: unknown = history.state
  return isRecord(state) && state[FROM_WEEK] === true
}

/**
 * The page's "Back to the week" link, pressed. Opened from the week, it goes back through history,
 * so the page's Back and the browser's agree and the week's entry isn't doubled; opened some other
 * way (an address, a reload of an old one), the page's entry becomes the week. A press with a
 * modifier key is the browser's (a new tab or window at `#/`).
 */
export function backToWeek(ev: MouseEvent): void {
  if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return
  ev.preventDefault()
  leaveForWeek()
}

/**
 * Back to the week from a page, as its "Back to the week" does, or closing the PageDialog an item's
 * page or the new item page is in (W8): back through history when opened from the week (or the
 * page under the dialog) in this tab, else this entry becomes the week. Used after Remove too
 * (K104).
 */
export function leaveForWeek(): void {
  if (cameFromWeek()) history.back()
  else location.replace('#/')
}

/**
 * The site a web address names, without `www.` ("youtube.com"), for the Link field's "Open
 * youtube.com in a new tab". Null for anything but an http or https address, so a `javascript:`
 * value never becomes a link.
 */
export function webHost(text: string): string | null {
  let url: URL
  try {
    url = new URL(text.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  return url.hostname.replace(/^www\./, '')
}

/** The pages of the app, each at an address of its own (App.vue). */
export type Page =
  | 'planner'
  | 'settings'
  | 'profile'
  | 'ask'
  | 'new-tracker'
  | 'customise-trackers'
  | 'programmes'
  | 'programme'
  | 'builder'
  | 'work'

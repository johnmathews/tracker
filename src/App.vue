<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  ref,
  shallowRef,
  watch,
  watchEffect,
} from 'vue'
import { usePlannerStore } from '@/stores/planner'
import AppNavbar from '@/components/AppNavbar.vue'
import AppSidebar from '@/components/AppSidebar.vue'
import WeekHeader from '@/components/WeekHeader.vue'
import SettingsPage from '@/components/SettingsPage.vue'
import ProfilePage from '@/components/ProfilePage.vue'
import AskPage from '@/components/AskPage.vue'
import TodayScreen from '@/components/TodayScreen.vue'
import PlannerMessages from '@/components/PlannerMessages.vue'
import TrackerSection from '@/components/TrackerSection.vue'
import NewTrackerPage from '@/components/NewTrackerPage.vue'
import CustomiseTrackersPage from '@/components/CustomiseTrackersPage.vue'
import ProgrammesPage from '@/components/ProgrammesPage.vue'
import ProgrammeBuilder, { leaveGuard } from '@/components/ProgrammeBuilder.vue'
import ProgrammeOverview from '@/components/ProgrammeOverview.vue'
import TrackerWorkPage from '@/components/TrackerWorkPage.vue'
import LoginForm from '@/components/LoginForm.vue'
import PasswordForm from '@/components/PasswordForm.vue'
import SignupForm from '@/components/SignupForm.vue'
import ForgotForm from '@/components/ForgotForm.vue'
import ConfirmEmail from '@/components/ConfirmEmail.vue'
import ConnectPage from '@/components/ConnectPage.vue'
import EmailStatus from '@/components/EmailStatus.vue'
import DemoStatus from '@/components/DemoStatus.vue'
import KeepAccountDialog from '@/components/KeepAccountDialog.vue'
import SyncStatus from '@/components/SyncStatus.vue'
import { ConfirmHost } from '@/components/ui/confirm-dialog'
import { PageDialog } from '@/components/ui/dialog'
import { dismissConfirm } from '@/composables/useConfirm'
import { IMPORT_ANSWER, type ImportAnswer } from '@/composables/importAnswer'
import { OPEN_KEEP_ACCOUNT } from '@/composables/keepAccount'
import { useMediaQuery } from '@/composables/useMediaQuery'
import {
  currentTracker,
  focusHeading,
  focusOnScreen,
  restOnScreen,
  holdTracker,
  restOnTracker,
  screenInView,
  sprintToScreen,
  trackerInView,
  useScreenSprint,
} from '@/composables/screenSprint'
import { closeDialog, dialogForKey, dropPointerFocus, useShortcuts } from '@/composables/shortcuts'
import { FOLDED } from '@/lib/folded'
import { shortcutList } from '@/lib/shortcutList'
import { ShortcutsDialog } from '@/components/ui/shortcuts-dialog'
import { useEscapeBack } from '@/composables/escapeBack'
import { holdRing } from '@/composables/focusRing'
import {
  openSidebarByKey,
  sidebarHasFocus,
  sidebarReturn,
  sidebarToggle,
} from '@/composables/sidebar'
import { isDark } from '@/lib/theme'
import { playEditBarMotion } from '@/lib/editBarMotion'
import { forgetViewRows, rememberViewRows } from '@/lib/viewRows'
import { useAskStore } from '@/stores/ask'
import {
  CUSTOMISE_TRACKERS_HREF,
  ASK_HREF,
  HOME_HREF,
  NEW_TRACKER_HREF,
  PROGRAMMES_HREF,
  isCustomiseTrackersHash,
  isItemHash,
  isNewTrackerHash,
  isNewProgrammeHash,
  cameFromWeek,
  entrySeen,
  isPanelHash,
  isProfileHash,
  isProgrammesHash,
  itemHref,
  markFromProgrammes,
  markFromWeek,
  markPanelOver,
  markSeen,
  newItemHref,
  panelOver,
  parseItemHash,
  parseNewHash,
  parseEditProgrammeHash,
  parseProgrammeHash,
  parseSettingsHash,
  parseWorkHash,
  resetEntry,
  settingsHref,
  type ItemRoute,
} from '@/lib/routes'
import { itemExists, useItemSource } from '@/composables/itemSource'
import ItemPage from '@/components/ItemPage.vue'
import { useSessionStore } from '@/stores/session'
import { useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { EMPTY_ADD, TODAY_SCREEN, screenHeadingId } from '@/lib/screens'
import { SCROLLING_CLICKS, scrollingOf } from '@/lib/storage'

const store = usePlannerStore()
const trackers = useTrackersStore()
const session = useSessionStore()
const sync = useSyncStore()
// The keep dialog, opened from the demo notice on any page (DemoStatus) and mounted once, below.
const keeping = ref(false)
/** Where the import question stands, whichever screen has the messages (K432). */
const importAnswer = shallowRef<ImportAnswer | null>(null)
provide(IMPORT_ANSWER, importAnswer)
provide(OPEN_KEEP_ACCOUNT, () => (keeping.value = true))
// Made here, not on the Ask page, so it forgets its conversation on any sign-out or user change.
useAskStore()
// Started before the first render: a remembered user is signed in synchronously, so the app
// shows their cached data straight away instead of flashing the sign-in screen.
void session.init()

/** An invite or reset link (`#/invite/<token>`, `#/reset/<token>`): its token, else null. */
function linkToken(): string | null {
  return /^#\/(?:invite|reset)\/([A-Za-z0-9_-]+)$/.exec(location.hash)?.[1] ?? null
}
const link = ref(linkToken())
/** `#/signup`, the create-an-account form: shown only while nobody is signed in. */
function isSignup(): boolean {
  return location.hash === '#/signup'
}
const signup = ref(isSignup())
/** `#/forgot`, the ask-for-a-reset-link form: shown only while nobody is signed in. */
function isForgot(): boolean {
  return location.hash === '#/forgot'
}
const forgot = ref(isForgot())
/** A confirm-your-email link (`#/confirm/<token>`): its token, else null. Works signed in or out. */
function confirmToken(): string | null {
  return /^#\/confirm\/([A-Za-z0-9_-]+)$/.exec(location.hash)?.[1] ?? null
}
const confirmLink = ref(confirmToken())
/**
 * The connect screen's address (`#/connect/<id>`, from the API's `/api/oauth/authorize`): the
 * pending request's id, else null. A link route like the confirm link: it shows signed in or out,
 * and a sign-out doesn't drop it, so a person arriving from Claude never loses the request (F10).
 */
function connectRequest(): string | null {
  return /^#\/connect\/([A-Za-z0-9_-]+)$/.exec(location.hash)?.[1] ?? null
}
const connectId = ref(connectRequest())

/**
 * The page an address asks for: Settings at `#/settings` and its tabs' `#/settings/<tab>` (K119),
 * Profile at `#/profile` (K106), Ask at `#/ask`, the new tracker page at `#/new-tracker` (K124),
 * the Programmes page at `#/programmes` and a programme's overview at `#/programme/<tracker>` (spec
 * §9.1, §9.2), a plain tracker's Work page at `#/work/<tracker>` (K289, K291), otherwise the
 * planner. An item's page (`#/item/<tracker>/<id>`, ItemPage card, D5) and the new item page
 * (`#/new/<tracker>`, K104) are no pages of their own: they open in the PageDialog over the page
 * they were opened from, the week as a rule (K319), whose address is `base` below. So do New
 * tracker (K322), Customise trackers (`#/customise-trackers`, K431), Settings and Profile (K339) on a laptop; folded (a phone, an iPad held upright)
 * each stays a page.
 */
type Page =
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
function pageFor(hash: string): Page {
  if (parseSettingsHash(hash)) return 'settings'
  if (isProgrammesHash(hash)) return 'programmes'
  if (parseProgrammeHash(hash)) return 'programme'
  if (parseWorkHash(hash)) return 'work'
  if (isNewProgrammeHash(hash) || parseEditProgrammeHash(hash)) return 'builder'
  if (isProfileHash(hash)) return 'profile'
  if (hash === '#/ask') return 'ask'
  if (isNewTrackerHash(hash)) return 'new-tracker'
  if (isCustomiseTrackersHash(hash)) return 'customise-trackers'
  return 'planner'
}
/** Drop the hash from the address bar and history: the page it named doesn't apply. */
function dropHash(): void {
  resetEntry(location.pathname + location.search)
}
// An item address naming no section or no good id opens the week (ItemPage card).
if (isItemHash(location.hash) && !parseItemHash(location.hash)) dropHash()
/** The address was Home's (K399): the week opens on its first screen, at its own address. */
function takeHome(): boolean {
  if (location.hash !== HOME_HREF) return false
  history.replaceState(history.state, '', '#/')
  return true
}
takeHome()
markSeen()
/** Home was asked for from another page: the week rests on Today once it is drawn (K432). */
let homeward = false
/**
 * Folded (a phone, an iPad held upright; main.css's `folded:`): New tracker, Customise trackers,
 * Settings and Profile are pages there, and modals elsewhere (K322, K339, K431).
 */
const folded = useMediaQuery(FOLDED)
/** Settings or Profile, when an address opens it in the PageDialog: on a laptop only (K339). */
function pageSheetFor(hash: string): 'settings' | 'profile' | null {
  if (folded.value) return null
  if (parseSettingsHash(hash)) return 'settings'
  return isProfileHash(hash) ? 'profile' : null
}
/** Whether an address opens the PageDialog: an item's page, the new item page, or on a laptop New
 * tracker, Customise trackers, Settings or Profile. */
function inDialog(hash: string): boolean {
  return (
    isPanelHash(hash) ||
    ((isNewTrackerHash(hash) || isCustomiseTrackersHash(hash)) && !folded.value) ||
    pageSheetFor(hash) !== null
  )
}
/**
 * The address of the page the current address shows, before App has taken it in: the address
 * itself, or under the PageDialog the page noted on its entry, for a new entry the page on screen.
 * An item address naming no item opens no dialog: it is the week's.
 */
function pageAddress(): string {
  const hash = location.hash
  if (!inDialog(hash) || (isItemHash(hash) && !parseItemHash(hash))) return hash
  return panelOver() ?? (entrySeen() ? '#/' : base)
}
/**
 * The address of the page on screen: the address itself, or under the PageDialog the address of
 * the page it opened over (K319), noted on its history entry; the week when none was (an address
 * from outside).
 */
let base = inDialog(location.hash) ? (panelOver() ?? '#/') : location.hash
const page = ref<Page>(pageFor(base))
/** The page under the bar, which eases down with it as Edit plan opens (K210). */
const mainEl = ref<HTMLElement | null>(null)
/** The item whose page is open in the PageDialog. */
const item = ref<ItemRoute | null>(parseItemHash(location.hash))
/** The section the new item page adds to, open in the PageDialog. */
const newSection = ref(parseNewHash(location.hash))
/** New tracker, open in the PageDialog on a laptop (K322). */
const newTracker = ref(isNewTrackerHash(location.hash) && !folded.value)
/** Customise trackers, open in the PageDialog on a laptop (K431). */
const arranging = ref(isCustomiseTrackersHash(location.hash) && !folded.value)
/** Settings or Profile, open in the PageDialog on a laptop (K339). */
const pageSheet = ref(pageSheetFor(location.hash))
/** The programme tracker whose overview is open. */
const programmeTracker = ref(parseProgrammeHash(base))
/** The plain tracker whose Work page is open (K289). */
const workTracker = ref(parseWorkHash(base))
/** The tracker whose Work page was open last, so Back can put focus on its Work (K291, W2). */
let leftWork: string | null = null
/** The programme tracker whose overview was open last, so Back rests the week on it (K397). */
let leftProgramme: string | null = null
/** The library programme the builder edits, or null for a new one. */
const builderProgramme = ref(parseEditProgrammeHash(base))
/**
 * The open Settings tab (K119): the one the address names, then the one chosen on the page or in
 * the dialog, which writes its address there too. The address is the dialog's own on a laptop
 * (K339), and the page's folded.
 */
const settingsTab = ref(parseSettingsHash(location.hash) ?? 'appearance')
/** The item whose page was open last, so Back can put focus on its name. */
let leftItem: ItemRoute | null = null
/**
 * The page on screen: Ask only while the API answers questions (F10). Until the flag has loaded
 * the week shows and `#/ask` stays, so a remembered Ask page opens once the flag says yes.
 */
const shown = computed<Page>(() =>
  page.value === 'ask' && session.ask !== true ? 'planner' : page.value,
)
function onHash(): void {
  // The builder with unsaved changes keeps the page and asks first (spec F9), unless the address
  // only opens the PageDialog over it. The address is the builder's again, so a dialog that was
  // over it goes.
  if (page.value === 'builder' && leaveGuard.blocks?.(pageAddress())) {
    clearSheet()
    closing = false
    return markSeen()
  }
  // Back and Forward (B, the browser's) come to an entry shown before, which says itself how it was
  // opened: only a new one takes the marks below, from the page it was opened from.
  const fresh = !entrySeen()
  homeward = takeHome()
  link.value = linkToken()
  confirmLink.value = confirmToken()
  connectId.value = connectRequest()
  signup.value = isSignup()
  forgot.value = isForgot()
  if (isItemHash(location.hash) && !parseItemHash(location.hash)) dropHash()
  closing = false
  const before = page.value
  const sheetBefore = sheet.value
  leftItem = item.value ?? leftItem
  item.value = parseItemHash(location.hash)
  newSection.value = parseNewHash(location.hash)
  newTracker.value = isNewTrackerHash(location.hash) && !folded.value
  arranging.value = isCustomiseTrackersHash(location.hash) && !folded.value
  pageSheet.value = pageSheetFor(location.hash)
  // The PageDialog opens over the page on screen (K319). Its entry notes that page's address, so
  // Back, Forward and a reload show it there again; opened from that page, closing goes back
  // through history to it.
  if (sheet.value) {
    const over = panelOver()
    if (over !== null) base = over
    else if (fresh) {
      markPanelOver(base)
      if (!sheetBefore) markFromWeek()
    } else base = '#/'
  } else base = location.hash
  leftProgramme = programmeTracker.value ?? leftProgramme
  programmeTracker.value = parseProgrammeHash(base)
  leftWork = workTracker.value ?? leftWork
  workTracker.value = parseWorkHash(base)
  builderProgramme.value = parseEditProgrammeHash(base)
  settingsTab.value = parseSettingsHash(location.hash) ?? settingsTab.value
  page.value = pageFor(base)
  // Opened from the week in this tab: its Back goes back through history (lib/routes).
  if (fresh && page.value !== 'planner' && before === 'planner' && !sheetBefore) markFromWeek()
  // Opened from the Programmes page: the overview's Back goes back there (K161).
  if (fresh && page.value === 'programme' && before === 'programmes') markFromProgrammes()
  markSeen()
  // Home asked for on the week itself, by its address.
  if (homeward && before === 'planner' && page.value === 'planner') {
    homeward = false
    void homeOnWeek()
  }
}
/**
 * Home on the week (K399, K432): out of Edit plan, whose changes are saved as they are made, back
 * to today's week, and on to Today, the first screen, as the arrows go.
 */
async function homeOnWeek(): Promise<void> {
  const editing = store.configMode
  if (editing) store.setConfigMode(false)
  store.showToday()
  await nextTick()
  const first = trackers.screenIds[0]
  if (first === undefined) return
  if (editing) restOnTracker(first)
  else sprintToScreen(screenHeadingId(first))
}
/** H (K399): the Today screen, from any page. */
function goHome(): void {
  if (shown.value === 'planner') void homeOnWeek()
  else location.hash = HOME_HREF
}
/** Drop the page from the address bar, so a reload opens the week. */
function forgetPage(): void {
  dropHash()
  base = '#/'
  item.value = null
  newSection.value = null
  newTracker.value = false
  arranging.value = false
  pageSheet.value = null
  page.value = 'planner'
}
/**
 * What the PageDialog shows (K319, K322, K339): an item's page, the new item page, New tracker,
 * Customise trackers, Settings, Profile, or nothing. It opens over the page on screen, signed in, with no link's screen
 * in front, once the data is here. Settings and Profile open before it is, as their pages did, so
 * Settings opens offline with nothing cached (F17).
 */
type Sheet = 'item' | 'new' | 'tracker' | 'arrange' | 'settings' | 'profile'
const sheet = computed<Sheet | null>(() =>
  item.value
    ? 'item'
    : newSection.value
      ? 'new'
      : newTracker.value
        ? 'tracker'
        : arranging.value
          ? 'arrange'
          : pageSheet.value,
)
const sheetOpen = computed(
  () =>
    sheet.value !== null &&
    session.status === 'signed-in' &&
    !link.value &&
    !confirmLink.value &&
    !connectId.value &&
    (sync.loaded || pageSheet.value !== null),
)
/** An activity's page or the new one: the compact modal in the account's section look (K330). */
const activitySheet = computed(() => sheet.value === 'item' || sheet.value === 'new')
/** How an activity's sections are set apart (K326): the account's look, tiles until it is known. */
const sectionLook = computed(() => store.sectionLook)
/** The dialog's title: the item's kind ("Exercise"), "New exercise", "New tracker", "Customise
 * trackers", "Settings" or "Profile". */
const sheetLabel = computed(() => {
  if (sheet.value === 'tracker') return 'New tracker'
  if (sheet.value === 'arrange') return 'Customise trackers'
  if (sheet.value === 'settings') return 'Settings'
  if (sheet.value === 'profile') return 'Profile'
  const section = item.value?.section ?? newSection.value
  if (!section) return ''
  const kind = trackers.typeOf(section).itemLabel
  return sheet.value === 'new' ? `New ${kind.toLowerCase()}` : kind
})
/** Set while a close has gone to history and the address hasn't changed yet: one Back, not two. */
let closing = false
/**
 * Escape, × or a press on the scrim (K319): the dialog's entry goes, and the address change
 * closes it. Opened from the page under it in this tab, back through history to that page, so the
 * dialog's Close and the browser's Back agree; opened some other way (an address, another one),
 * the entry becomes that page's. A tracker added over the builder with unsaved changes asks before
 * the week opens, over the dialog; Cancel closes the dialog alone.
 */
async function closeSheet(): Promise<void> {
  if (closing) return
  closing = true
  // Added over a page that isn't the week (K399): the new tracker is on the week.
  if (addedTracker !== null && page.value !== 'planner') {
    if (page.value !== 'builder' || !leaveGuard.ask || (await leaveGuard.ask()))
      return location.replace('#/')
    addedTracker = null
    // The dialog went while the question was up (the browser's Back, a sign-out).
    if (!sheet.value) {
      closing = false
      return
    }
  }
  if (cameFromWeek()) history.back()
  else location.replace(base || '#/')
}
/**
 * The address under the dialog when its entry goes and none comes back through history: the
 * dialog's address dropped, the page it was over kept.
 */
function dropSheet(): void {
  resetEntry(location.pathname + location.search + (base === '#/' ? '' : base))
  clearSheet()
}
/** Nothing in the PageDialog: it closes, and the address is the caller's to set. */
function clearSheet(): void {
  item.value = null
  newSection.value = null
  newTracker.value = false
  arranging.value = false
  pageSheet.value = null
}
// Back from another page (Settings, Profile, Ask, Programmes, an overview, a Work page, the new
// tracker page), the week rests on the tracker its way back named (K397), and focus returns to
// Menu, which opened the sidebar (K369, K373): the week band's, Edit plan's line's, or on a short
// screen the tracker's own line's (K374). The
// PageDialog's own return is sheetClosed's.
/** A tracker's Add button on the week, found by its section's heading (TrackerSection). */
function addButton(id: string): HTMLElement | null {
  return document.querySelector(`[aria-labelledby="${screenHeadingId(id)}"] ${EMPTY_ADD}`)
}
/**
 * Menu for tracker `id`, or Today (K432), focus's place back from a page the sidebar opened: the
 * page rests on its screen and the band, or Edit plan's line, names it, so Menu is that tracker's. On a
 * short screen, the tracker's own line's Menu (TrackerSection, K374). With no tracker, the Menu in
 * sight, as on any other page (K397).
 */
async function menuFor(id: string | null): Promise<HTMLElement | null> {
  if (shown.value !== 'planner') return sidebarToggle()
  if (shortScreen.value) {
    const line = id
      ? document.querySelector<HTMLElement>(
          `[aria-labelledby="${screenHeadingId(id)}"] [data-slot="sidebar-toggle"]`,
        )
      : null
    return line ?? sidebarToggle()
  }
  if (id !== null && (screens.value || editScreens.value)) {
    restOnTracker(id)
    await nextTick()
  }
  return document.querySelector<HTMLElement>(
    `[data-slot="sidebar-toggle"][data-place="${store.configMode ? 'bar' : 'band'}"]`,
  )
}
/** The tracker the new item page last added to, so Back can put focus on its Add button. */
let leftNew: string | null = null
/** Counts Add another's presses (K332): each one mounts a fresh new item page. */
const newPage = ref(0)
/**
 * Add another, on an item the new item page just added (K332): the address turns back into the
 * new item's, with no new history entry, as adding turned it into the item's, so closing still goes
 * back to the week; and a fresh new item page mounts in the same modal, its name empty and focused.
 */
function addAnother(): void {
  const section = newSection.value
  if (!section) return
  history.replaceState(history.state, '', newItemHref(section))
  newPage.value++
}
watch(newSection, (now, before) => {
  if (before) leftNew = before
})
/** The tracker the new tracker page just added, so focus comes back to Menu naming it (K322). */
let addedTracker: string | null = null
function onTrackerAdded(id: string): void {
  addedTracker = id
}
// The page rests on the screen of what takes focus (K111): the browser's own scroll into view could
// leave it across two screens, and the sprint would move on to the next tracker.
watch(shown, async (now, before) => {
  if (now !== 'planner' || before === 'planner') return
  // Read before the week is drawn, whose first screen would take its place.
  const own = before === 'work' ? leftWork : before === 'programme' ? leftProgramme : null
  if (homeward) {
    if (store.configMode) store.setConfigMode(false)
    store.showToday()
  }
  const has = (id: string | null) => id !== null && trackers.screenIds.includes(id)
  const first = trackers.screenIds[0] ?? null
  const to = homeward ? first : ([addedTracker, own, currentTracker.value, first].find(has) ?? null)
  homeward = false
  await nextTick()
  const target = await menuFor(to)
  addedTracker = null
  // The band and the bar are pinned: focus there scrolls nothing, the page already resting on the
  // tracker.
  if (target?.closest('[data-slot="week-band"], [data-slot="bar"]'))
    target.focus({ preventScroll: true })
  else if (target) focusOnScreen(target)
})
/** What the dialog showed last, and what had focus as it opened (K319). */
let lastSheet: Sheet | null = null
let sheetOpener: HTMLElement | null = null
/** The tracker on show when Customise trackers, open over the week, last moved one (K431). */
let arrangedOn: string | null = null
watch(
  sheet,
  (now) => {
    if (now) lastSheet = now
  },
  { immediate: true },
)
watch(sheetOpen, (open) => {
  if (open) sheetOpener = document.activeElement as HTMLElement | null
})
/**
 * The dialog closed (K319): focus goes back to what opened it, as it did from the pages it
 * replaces (K104, K302): from the new item page to an empty tracker's own Add, else to Menu, the
 * band naming its tracker (on a short screen its line's Menu, K374); from an item's page to the
 * item's name in its row; from New tracker to Menu, the band or Edit plan's line naming the
 * tracker it just added (K322); from Customise trackers (K431) to Menu; from Settings or Profile (K339) to what had focus as it opened
 * (Ask's "Add your goals"), else Menu (the S key, the sidebar, which goes as the dialog opens).
 * Opened over another page (an overview's activity), or with none of those on the week, to what
 * had focus as it opened. Nothing scrolls: the page behind stays where it was.
 */
async function sheetClosed(event: Event): Promise<void> {
  event.preventDefault()
  await nextTick()
  let target: HTMLElement | null | undefined
  const opener = sheetOpener?.isConnected && sheetOpener !== document.body ? sheetOpener : null
  if (lastSheet === 'settings' || lastSheet === 'profile') target = opener ?? (await menuFor(null))
  else if (lastSheet === 'tracker' && addedTracker !== null) {
    target = (await menuFor(addedTracker)) ?? addButton(addedTracker)
    addedTracker = null
  } else if (lastSheet === 'arrange') {
    // Closing goes back through history, and the browser puts the page where it was before the
    // trackers moved: it rests on the tracker that was on show again.
    target = await menuFor(arrangedOn)
    arrangedOn = null
  } else if (lastSheet === 'tracker') target = await menuFor(null)
  else if (shown.value === 'planner' && lastSheet === 'new' && leftNew !== null)
    // An empty tracker's own Add (K338) first, when it opened the page and is still there.
    target =
      (sheetOpener?.isConnected && sheetOpener.matches(EMPTY_ADD) ? sheetOpener : null) ??
      (await menuFor(leftNew)) ??
      addButton(leftNew)
  else if (shown.value === 'planner' && lastSheet === 'item' && leftItem) {
    const href = itemHref(leftItem.section, leftItem.id)
    // In a screen: a copy beyond an end is inert, and on a touch screen the copy of the last
    // tracker comes before the first (K100), so it would take nothing. Today lists an activity the
    // tracker has too (K432): the screen on show's is the one that opened it.
    const links = [
      ...document.querySelectorAll<HTMLElement>('[data-planner-screen] [data-slot="item-link"]'),
    ].filter((a) => a.getAttribute('href') === href)
    target = links.find(
      (a) =>
        a.closest<HTMLElement>('[data-planner-screen]')?.dataset.tracker === currentTracker.value,
    )
    // Off Today's lists now (its goal went to 0, say): Today's Menu, not a row out of sight.
    // Elsewhere, its own tracker's, which comes after Today's.
    target ??= currentTracker.value === TODAY_SCREEN ? await menuFor(TODAY_SCREEN) : links.at(-1)
  }
  if (!target && opener) target = opener
  target?.focus({ preventScroll: true })
}
// Ask is off on this planner (no key, or turned off since): `#/ask` means the week.
watch(
  () => page.value === 'ask' && session.ask === false,
  (off) => {
    if (off) forgetPage()
  },
  { immediate: true },
)
// Signing out on Settings, Ask or an item's page lands on the sign-in screen, and the next sign-in
// on the week.
watch(
  () => session.status,
  (status) => {
    if (status === 'signed-out' && (page.value !== 'planner' || sheet.value)) forgetPage()
  },
)
// An address naming no item in any week's plan opens the week instead (ItemPage card), once the
// data is here to say so; so does an item's page whose item another tab removed from every plan,
// and an item's or new item's address naming a tracker the account doesn't have (K123).
const itemSource = useItemSource()
watchEffect(() => {
  if (!item.value || !sync.loaded) return
  const { section, id } = item.value
  if (trackers.has(section) && itemExists(itemSource(section), id)) return
  dropSheet()
})
// A Work address naming a tracker the account doesn't have, a programme's (whose work is on its
// overview) or a food tracker's (which has no amounts) opens the week (K291).
watchEffect(() => {
  if (page.value !== 'work' || !sync.loaded) return
  const id = workTracker.value!
  if (trackers.has(id) && !trackers.isProgramme(id) && trackers.typeOf(id).plan !== 'food') return
  dropHash()
  workTracker.value = null
  page.value = 'planner'
})
watchEffect(() => {
  if (!newSection.value || !sync.loaded) return
  // Nor on a programme's: its plan comes from its programme.
  if (trackers.has(newSection.value) && !trackers.isProgramme(newSection.value)) return
  dropSheet()
})
/** Drop the token from the address bar and history, where a used or dead one has no place. */
function forgetToken(): void {
  history.replaceState(null, '', location.pathname + location.search)
}
function closeLink(): void {
  forgetToken()
  link.value = null
}
function closeConfirm(): void {
  forgetToken()
  confirmLink.value = null
}
function closeConnect(): void {
  forgetToken()
  connectId.value = null
}
function closeSignup(): void {
  history.replaceState(null, '', location.pathname + location.search)
  signup.value = false
}
function closeForgot(): void {
  history.replaceState(null, '', location.pathname + location.search)
  forgot.value = false
}
// Signed in, by this form or otherwise, the address no longer names a screen that applies.
watch(
  () => session.status === 'signed-in' && (signup.value || forgot.value),
  (stale) => {
    if (!stale) return
    if (signup.value) closeSignup()
    if (forgot.value) closeForgot()
  },
  { immediate: true },
)

// Edit plan on or off keeps the tracker on show (K115): the bar docks or hides, so the same scroll
// position would land partway into the tracker before. The screen is noted the moment the mode
// flips, before anything re-renders, and the page rests on its top once the new layout is in.
// Opening Edit plan also notes each tracker's row height in the view, which Edit plan keeps
// (K281, src/lib/viewRows.ts).
let onShow: HTMLElement | null = null
// Where the tracker on show (or the page) sat on screen before the switch, for the bar's motion.
let shownTop: number | null = null
/** What the eye follows through the switch: the tracker on show's heading, or the page. */
function shownMark(): HTMLElement | null {
  const screen = onShow?.isConnected ? onShow : null
  return screen?.querySelector<HTMLElement>('h2') ?? screen ?? mainEl.value
}
watch(
  () => store.configMode,
  (entering) => {
    if (entering && document.documentElement.matches('.planner-screens')) rememberViewRows()
    else if (!entering) forgetViewRows()
    onShow = document.documentElement.matches('.planner-screens, .edit-screens')
      ? screenInView()
      : null
    shownTop = shownMark()?.getBoundingClientRect().top ?? null
  },
  { flush: 'sync' },
)
watch(
  () => store.configMode,
  (entering) => {
    // Opened from Today, which Edit plan leaves out: it opens on the first tracker (K432).
    if (entering && onShow && !onShow.isConnected)
      onShow = document.querySelector<HTMLElement>('[data-planner-screen]')
    if (onShow?.isConnected && screens.value !== editScreens.value) restOnScreen(onShow)
    // The bar eases in and out instead of jumping, and the page with it (K210): both play from
    // where they were before the switch to where the new layout and the rest above put them.
    const bar = document.querySelector<HTMLElement>('[data-slot="bar"]')
    const shown = shownMark()
    if (bar && mainEl.value && shown && shownTop !== null) {
      playEditBarMotion({
        bar,
        page: mainEl.value,
        entering,
        moved: shownTop - shown.getBoundingClientRect().top,
        reduced: reducedMotion.value,
        // On a short screen the bar stays out of sight in Edit plan too (K284).
        barStays: shortScreen.value,
      })
    }
    onShow = null
    shownTop = null
  },
  { flush: 'post' },
)

// The planner's screens (PlannerScreen card, K24–K27): outside Edit plan and the other pages each
// section fills the screen, the page sprints between them and the bar keeps out of sight. The
// class on <html> turns on main.css's `full:` variant.
const screens = computed(
  () =>
    session.status === 'signed-in' &&
    !link.value &&
    !confirmLink.value &&
    !connectId.value &&
    shown.value === 'planner' &&
    !store.configMode,
)
watchEffect(() => document.documentElement.classList.toggle('planner-screens', screens.value))
// Edit plan shows one tracker per screen too, under its sticky bar (K99). The class on <html> turns
// on main.css's `edit:` variant.
const editScreens = computed(
  () =>
    session.status === 'signed-in' &&
    !link.value &&
    !confirmLink.value &&
    !connectId.value &&
    shown.value === 'planner' &&
    store.configMode,
)
watchEffect(() => document.documentElement.classList.toggle('edit-screens', editScreens.value))
// The page never rests showing part of two screens: it sprints from one to the next (K38, K99),
// after as much scrolling as Settings › Labs › Scrolling says (K500).
useScreenSprint(
  computed(() => screens.value || editScreens.value),
  computed(() => SCROLLING_CLICKS[scrollingOf(store.wheelClicks)]),
)
/** Rest on the screen that was on show, or on the first tracker's once Today has gone (K432). */
function restOnShown(id: string): void {
  const gone = id === TODAY_SCREEN && !trackers.todayShows
  restOnTracker(gone ? (trackers.shown[0]?.id ?? id) : id)
}
// Today comes and goes with the days on show (K432), over the trackers: the tracker on show stays
// where it was in the window. Focus in Today goes on to the first tracker's heading, not lost.
// Edit plan, which leaves Today out, sees to its own place above: held here as well, the page would
// go back to where Edit plan was scrolled, on to the next tracker.
let heldScreen: HTMLElement | null = null
let heldTop = 0
let focusLeft = false
watch(
  [() => trackers.todayShows, () => store.configMode],
  ([shows, editing], [showed, edited]) => {
    if (shows === showed) return
    heldScreen = editing === edited && screens.value ? screenInView() : null
    heldTop = heldScreen?.getBoundingClientRect().top ?? 0
    const today = document.querySelector(`[data-planner-screen][data-tracker="${TODAY_SCREEN}"]`)
    focusLeft = today?.contains(document.activeElement) ?? false
  },
  { flush: 'sync' },
)
watch(
  () => trackers.todayShows,
  () => {
    // To a place, not by an amount: where the page snaps, a scroll by even a fraction of a pixel
    // goes on to the next snap point that way, a whole screen off.
    if (heldScreen?.isConnected)
      window.scrollTo({
        top: window.scrollY + heldScreen.getBoundingClientRect().top - heldTop,
        behavior: 'auto',
      })
    else if (heldScreen) restOnShown(TODAY_SCREEN)
    heldScreen = null
    const first = trackers.shown[0]
    const heading = focusLeft && first && document.getElementById(screenHeadingId(first.id))
    if (heading) focusHeading(heading)
    focusLeft = false
  },
  { flush: 'post' },
)
// Another week keeps the tracker on show, its top under the band (K234): the band changes height
// with "View current week" (K130) and the screens with the week's rows. Noted before the change,
// rested on once the new week is drawn.
let trackerOnShow: string | null = null
watch(
  () => store.monday.getTime(),
  () => {
    trackerOnShow = screens.value || editScreens.value ? trackerInView() : null
  },
  { flush: 'sync' },
)
watch(
  () => store.monday.getTime(),
  () => {
    if (trackerOnShow) restOnShown(trackerOnShow)
  },
  { flush: 'post' },
)
// Another order of the trackers (Customise trackers over the week, K431, or a sync from another
// device) keeps the tracker on show too, wherever it has moved to.
let trackerKept: string | null = null
watch(
  () => trackers.shown.map((t) => t.id),
  (now, before) => {
    const moved = now.length === before.length && now.some((id, i) => id !== before[i])
    if (!moved || !before.every((id) => now.includes(id))) return
    trackerKept ??= screens.value || editScreens.value ? trackerInView() : null
  },
  { flush: 'sync' },
)
watch(
  () => trackers.shown.map((t) => t.id).join(),
  () => {
    if (trackerKept) restOnTracker(trackerKept)
    if (sheet.value === 'arrange') arrangedOn = trackerKept
    trackerKept = null
  },
  { flush: 'post' },
)
// The same as a phone's strip rests on other weeks, whose rows can make a screen shorter (K389).
let trackerRead: string | null = null
const stripRows = () => (store.strip ? store.rowWeeks.join() : null)
watch(
  stripRows,
  (now, before) => {
    trackerRead = screens.value && now && before ? trackerInView() : null
  },
  { flush: 'sync' },
)
watch(
  stripRows,
  () => {
    if (trackerRead) holdTracker(trackerRead)
  },
  { flush: 'post' },
)

// The keys of every page, signed in (K105, K399): B back, as the browser's own button does; H the
// Today screen (K432); M and Q the sidebar; C Ask, T New tracker, R Customise trackers (K431), P
// Programmes, S Settings, and L its Labs tab (K396). The week's own keys are AppNavbar's.
function signedInHere(): boolean {
  return session.status === 'signed-in' && !link.value && !confirmLink.value && !connectId.value
}
/** Settings' Labs tab. */
const LABS = '#/settings/labs'
// ? lists every shortcut (K383), on every page too.
const shortcutsOpen = ref(false)
/** Pressed with the sidebar open: focus goes back where the sidebar would have put it (K376). */
let shortcutsReturn: HTMLElement | null = null
function onShortcutsClosed(event: Event): void {
  const to = shortcutsReturn
  shortcutsReturn = null
  if (!to?.isConnected) return
  event.preventDefault()
  to.focus({ preventScroll: true })
}
const shortcuts = computed(() =>
  shortcutList({
    ask: session.ask === true,
    fullscreen: document.fullscreenEnabled === true,
    week: shown.value === 'planner',
  }),
)
/** M and Q (K376): the sidebar, with focus off what a press left it on, so it never comes back. */
function menuByKey(): boolean {
  dropPointerFocus()
  return openSidebarByKey()
}
/** Ask (K383), once the API answers questions; until then C does nothing. */
function askByKey(): boolean {
  if (session.ask !== true) return false
  location.hash = ASK_HREF
  return true
}
function goTo(address: string): () => void {
  return () => {
    location.hash = address
  }
}
useShortcuts(() =>
  signedInHere()
    ? {
        b: () => history.back(),
        h: goHome,
        m: menuByKey,
        q: menuByKey,
        c: askByKey,
        t: goTo(NEW_TRACKER_HREF),
        r: goTo(CUSTOMISE_TRACKERS_HREF),
        p: goTo(PROGRAMMES_HREF),
        s: goTo(settingsHref()),
        l: goTo(LABS),
        '?': () => {
          shortcutsReturn = sidebarHasFocus() ? sidebarReturn() : null
          shortcutsOpen.value = true
        },
      }
    : {},
)
// In a dialog (K395): Q and X press its ×, as Esc closes it; L goes to Labs in the Settings dialog
// (K396). The page's own shortcuts leave every key alone while one is open (K91).
function onDialogKey(event: KeyboardEvent): void {
  const key = event.key.toLowerCase()
  if (key !== 'q' && key !== 'x' && key !== 'l') return
  const dialog = dialogForKey(event)
  if (!dialog) return
  if (key !== 'l') {
    if (!closeDialog(dialog)) return
    event.preventDefault()
    holdRing()
    return
  }
  const labs = dialog.querySelector<HTMLElement>('[data-testid="settings-tab-labs"]')
  if (!labs) return
  event.preventDefault()
  // As a press on the tab: its address takes the place of the open tab's (K119).
  settingsTab.value = 'labs'
  history.replaceState(history.state, '', LABS)
  labs.focus()
  holdRing()
}
onMounted(() => window.addEventListener('keydown', onDialogKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onDialogKey))
// Esc goes back, as each page's own Back does (K323): from Settings, Profile, Ask, New tracker,
// Customise trackers, Programmes, a programme's overview, the builder and a Work page, one step, with focus landing where that Back
// leaves it. A nested page steps back one level, as its Back does: the builder and an overview
// opened from Programmes go back there. The PageDialog closes on Esc itself (K319); the week and Edit plan keep their own Esc.
const ESCAPE_BACK: readonly Page[] = [
  'settings',
  'profile',
  'ask',
  'new-tracker',
  'customise-trackers',
  'programmes',
  'programme',
  'builder',
  'work',
]
useEscapeBack(() => signedInHere() && !sheetOpen.value && ESCAPE_BACK.includes(shown.value))

/**
 * A page of its own, over the week: it has its own sidebar (K398), and, but for Ask, the messages
 * over it in its column.
 */
const ownPage = computed(() => shown.value !== 'planner')
const pageMessages = computed(
  () =>
    ownPage.value &&
    shown.value !== 'ask' &&
    (sync.loaded || !['new-tracker', 'customise-trackers', 'work'].includes(shown.value)),
)

// matchMedia is missing in some environments (jsdom), so "System" falls back to light there.
const systemDark = useMediaQuery('(prefers-color-scheme: dark)')
watchEffect(() =>
  document.documentElement.classList.toggle('dark', isDark(store.theme, systemDark.value)),
)
// Rest days and Rest day colour (K218) on <html>, always there: Band and Green until the account's
// are known. main.css maps `data-rest-colour` to the rest roles; the week reads `data-rest-look`.
watchEffect(() => {
  document.documentElement.setAttribute('data-rest-look', store.restLook)
  document.documentElement.setAttribute('data-rest-colour', store.restColour)
})
// Settings › Labs › Today's highlight (K363; the setting's key is still `todayBorder`) on <html>,
// as the rest days' are: `data-today-border` always, None until the account's is known, and
// main.css fills today's day name with a colour, and draws nothing for None.
watchEffect(() => {
  document.documentElement.setAttribute('data-today-border', store.todayBorder)
})
// Settings › Labs › Recommended days (K416) on <html> the same way: main.css points a recommended
// box's border at the colour. None colours nothing, since the week then names no day (TrackerSection).
watchEffect(() => {
  document.documentElement.setAttribute('data-recommended-colour', store.recommendedColour)
})
// Settings › Labs › Activity names and Sidebar text (K391) on <html>, each as a share of the size
// the text had: main.css reads them on a laptop or desktop only.
watchEffect(() => {
  document.documentElement.style.setProperty('--name-share', String(store.nameSize / 100))
  document.documentElement.style.setProperty('--side-share', String(store.sidebarSize / 100))
})
// Settings › Labs › Interface size (K410) on <html>, a share too: main.css multiplies the page's
// unit, `--u`, by it on a laptop or desktop only.
watchEffect(() => {
  document.documentElement.style.setProperty('--ui-share', String(store.uiSize / 100))
})
// How many days the view's columns hold (K243): 7, or 14 for Last 14 days. main.css divides the
// width by it for the rows' tallest height and, in Edit plan, which shows the Mon–Sun week, for
// the rows' and boxes' size, so they keep the view's (K281).
watchEffect(() =>
  document.documentElement.style.setProperty('--view-days', String(store.windowLength ?? 7)),
)
// Whether the device asks for reduced motion: unpicked, the press animation is None then (K205).
const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
watchEffect(() => {
  store.reducedMotion = reducedMotion.value
})
// A phone (K252): a touch screen with the week folded, upright under 600px wide or on its side
// under 541px tall. Its days are one strip that scrolls sideways; a laptop, an iPad and a narrow
// window keep the week or the window. On its side Last 14 days shows all fourteen (K251).
const phone = useMediaQuery(
  '(pointer: coarse) and (orientation: portrait) and (width < 600px), (pointer: coarse) and (orientation: landscape) and (height <= 540px) and (width < 760px)',
)
const landscape = useMediaQuery('(orientation: landscape)')
// A short screen (a phone on its side, main.css's `short:`): the bar stays out of sight in Edit plan
// too, brought down by each tracker's week button, so Edit plan's rows have the view's screen
// (K284, K295).
const shortScreen = useMediaQuery('(orientation: landscape) and (max-height: 540px)')
watchEffect(() => {
  store.stripScreen = phone.value
  store.landscape = landscape.value
})

// An open question (useConfirm) was about the signed-in user's data. When another tab signs in as
// someone else, or out, the stores change under it, so it closes unanswered rather than letting
// its verb act on the new user's data. Synchronous, so a switch from one user straight to another
// (null for a moment between) is never missed.
watch(
  () => session.user,
  () => {
    dismissConfirm()
    shortcutsOpen.value = false
    importAnswer.value = null
  },
  { flush: 'sync' },
)

function onVisible(): void {
  if (document.visibilityState !== 'visible') return
  store.refreshNow()
  void sync.refresh()
}
function onFocus(): void {
  void sync.refresh()
}
function onOnline(): void {
  void sync.flush()
  // The flag may not have loaded yet (offline at start), and the key may have changed meanwhile.
  void session.loadOptions()
}
function onStorage(ev: StorageEvent): void {
  if (ev.storageArea !== localStorage) return
  void session.onStorage(ev.key)
  sync.onStorage(ev.key)
}
function onTick(): void {
  store.refreshNow()
  // Another device's changes arrive within a minute even in a tab that is never refocused.
  if (document.visibilityState === 'visible') void sync.refresh()
}

// A window that changes width in Edit plan lets main.css size its rows again (K281): the view's,
// measured as it opened, were for the old width. Its height alone changes as a phone's toolbar
// comes and goes, which moves no row.
let lastWidth = window.innerWidth
function onResize(): void {
  if (window.innerWidth === lastWidth) return
  lastWidth = window.innerWidth
  forgetViewRows()
}

// The minute tick catches midnight in a tab that stays visible (e.g. a wall display);
// visibilitychange catches it immediately when a backgrounded tab returns.
let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('focus', onFocus)
  window.addEventListener('online', onOnline)
  window.addEventListener('storage', onStorage)
  window.addEventListener('hashchange', onHash)
  window.addEventListener('resize', onResize)
  tick = setInterval(onTick, 60_000)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisible)
  window.removeEventListener('focus', onFocus)
  window.removeEventListener('online', onOnline)
  window.removeEventListener('storage', onStorage)
  window.removeEventListener('hashchange', onHash)
  window.removeEventListener('resize', onResize)
  clearInterval(tick)
  sync.stop()
})
</script>

<template>
  <ConnectPage
    v-if="connectId"
    :key="connectId"
    :request-id="connectId"
    @spent="forgetToken"
    @leave="closeConnect"
  />
  <ConfirmEmail
    v-else-if="confirmLink"
    :key="confirmLink"
    :token="confirmLink"
    @spent="forgetToken"
    @leave="closeConfirm"
  />
  <PasswordForm
    v-else-if="link"
    :key="link"
    :token="link"
    @done="closeLink"
    @spent="forgetToken"
    @leave="closeLink"
  />
  <template v-else-if="session.status === 'signed-in'">
    <!-- The bar, the page and its dialog are keyed by person: another tab can sign in as someone
         else with no sign-in page between. Each has its own key, since Vue drops one put on this
         template. -->
    <!-- The week's bar. Every other page has the tracker's top line instead, with Menu and the way
         back (AppPageHead, K397), and a sidebar of its own (K398). -->
    <AppNavbar
      v-if="shown === 'planner'"
      :key="`bar-${session.person}`"
      :overlay="screens || (editScreens && shortScreen)"
    />
    <AppSidebar v-if="ownPage" :page="shown" />
    <!-- Every page but the week sits in one centred column, 960u wide on the page's margins
         (K176): Settings, Profile, Programmes, an overview and the new pages. The programme
         builder's column is 1184u, its form and its weeks side by side (spec R4). A page's top line
         runs the window's width over it (K397), so the column is each page's own
         (`data-page-column`, main.css), at the `--page-col` set here. Edit
         plan is the week, full width on its margins (K54). Ask fills the screen beside its side
         panel and sets its own margins. -->
    <main
      :key="`page-${session.person}`"
      ref="mainEl"
      class="print:max-w-none print:p-0 full:max-w-none full:p-0 edit:pb-0"
      :class="[
        shown === 'ask'
          ? undefined
          : shown === 'builder'
            ? 'px-(--screen-pad-x) pb-[calc(var(--u)*64)] [--page-col:calc(var(--u)*1184)]'
            : shown !== 'planner'
              ? 'px-(--screen-pad-x) pb-[calc(var(--u)*64)] [--page-col:calc(var(--u)*960)]'
              : store.configMode
                ? 'px-(--screen-pad-x) pb-[calc(var(--u)*64)]'
                : 'mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:px-8',
      ]"
    >
      <div v-if="pageMessages" class="mx-auto w-full max-w-(--page-col)">
        <DemoStatus />
        <SyncStatus />
        <EmailStatus />
      </div>
      <AskPage v-if="shown === 'ask'" />
      <template v-else-if="shown === 'settings'">
        <SettingsPage v-model:tab="settingsTab" />
      </template>
      <template v-else-if="shown === 'new-tracker' && sync.loaded">
        <NewTrackerPage @added="onTrackerAdded" />
      </template>
      <template v-else-if="shown === 'customise-trackers' && sync.loaded">
        <CustomiseTrackersPage />
      </template>
      <template v-else-if="shown === 'programmes'">
        <ProgrammesPage />
      </template>
      <template v-else-if="shown === 'programme'">
        <ProgrammeOverview :key="programmeTracker!" :tracker="programmeTracker!" />
      </template>
      <template v-else-if="shown === 'work' && sync.loaded">
        <!-- A plain tracker's Work page (K289, K291). -->
        <TrackerWorkPage :key="workTracker!" :tracker="workTracker!" />
      </template>
      <template v-else-if="shown === 'builder'">
        <ProgrammeBuilder :key="builderProgramme ?? 'new'" :programme-id="builderProgramme" />
      </template>
      <template v-else-if="shown === 'profile'">
        <ProfilePage />
      </template>
      <!-- On the planner the messages sit at the top of the first screen, under the week
           (PlannerScreen card). -->
      <template v-else-if="sync.loaded">
        <!-- The week, the page's title: fixed above the screens as they move under it (K88). -->
        <WeekHeader />
        <!-- Today first, while the days on show include it (K432). -->
        <TodayScreen v-if="trackers.todayShows" :next="trackers.shown[0]!">
          <PlannerMessages />
        </TodayScreen>
        <!-- One screen per tracker shown in the week, in position order (K123): a deleted
             tracker still shows in the weeks before its end (K122). -->
        <TrackerSection
          v-for="(t, i) in trackers.shown"
          :key="t.id"
          :tracker="t"
          :prev="trackers.shown[i - 1] ?? null"
          :next="trackers.shown[i + 1] ?? null"
        >
          <template v-if="i === 0 && !trackers.todayShows">
            <PlannerMessages />
          </template>
        </TrackerSection>
        <!-- A week with no tracker shows the messages alone. -->
        <PlannerMessages v-if="trackers.shown.length === 0" />
      </template>
      <PlannerMessages v-else />
    </main>
    <!-- An item's page, the new item page and, on a laptop, New tracker, Customise trackers,
         Settings and Profile (K319, K322, K339, K431; mockups 261217-modals-and-fields, 261218-settings-profile-modals): a
         PageDialog over the page they opened from, the week, Edit plan or Ask, dimmed behind it, as
         tall as its content. An activity's is the compact one, in the account's section look (K326,
         K330), with its foot for Options, Add another, Remove and Save (K385), and no × on a laptop
         (K404). Settings is the wide one at the
         full height, its tabs down the left (split); Profile and Customise trackers the narrow one. Escape, × and a press
         on the scrim close it (an activity's, on a laptop, Escape, Save and the scrim), back through history to that page. The new item page's title
         ("New exercise") is for screen readers only, so its Name starts the head (K367). The activity page for an item
         not yet added is added once it has a name (K259). Folded the dialog covers the screen, as
         a page. -->
    <PageDialog
      :key="`dialog-${session.person}`"
      :open="sheetOpen"
      :title="sheetLabel"
      :kicker="activitySheet"
      :title-hidden="sheet === 'new'"
      :width="
        sheet === 'settings'
          ? 'wide'
          : sheet === 'profile' || sheet === 'arrange'
            ? 'narrow'
            : 'page'
      "
      :height="sheet === 'settings' ? 'full' : 'fit'"
      :split="sheet === 'settings'"
      foot
      :compact="activitySheet"
      :close-folded-only="activitySheet"
      :section-look="activitySheet ? sectionLook : undefined"
      @update:open="(open) => open || closeSheet()"
      @close-auto-focus="sheetClosed"
    >
      <ItemPage
        v-if="item"
        :key="`${item.section}/${item.id}`"
        :section="item.section"
        :item-id="item.id"
        @close="closeSheet"
      />
      <ItemPage
        v-else-if="newSection"
        :key="`new/${newSection}/${newPage}`"
        :section="newSection"
        @close="closeSheet"
        @another="addAnother"
      />
      <NewTrackerPage v-else-if="newTracker" @added="onTrackerAdded" @close="closeSheet" />
      <CustomiseTrackersPage v-else-if="arranging" />
      <SettingsPage v-else-if="pageSheet === 'settings'" v-model:tab="settingsTab" />
      <ProfilePage v-else-if="pageSheet === 'profile'" />
    </PageDialog>
    <!-- Outside the pages: keeping stops sync for its request, and the page shows "Loading"
         meanwhile, so a dialog inside it would go with it. -->
    <KeepAccountDialog :key="`keep-${session.person}`" v-model:open="keeping" />
    <ShortcutsDialog
      v-model:open="shortcutsOpen"
      :groups="shortcuts"
      @close-auto-focus="onShortcutsClosed"
    />
  </template>
  <SignupForm v-else-if="session.status === 'signed-out' && signup" @leave="closeSignup" />
  <ForgotForm v-else-if="session.status === 'signed-out' && forgot" @leave="closeForgot" />
  <LoginForm v-else-if="session.status === 'signed-out'" />
  <!-- The one host for useConfirm(): removing a row and copying over next week's plan ask here. -->
  <ConfirmHost />
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  ref,
  useTemplateRef,
  watch,
  watchEffect,
} from 'vue'
import { usePlannerStore } from '@/stores/planner'
import AppNavbar from '@/components/AppNavbar.vue'
import WeekHeader from '@/components/WeekHeader.vue'
import SettingsPage from '@/components/SettingsPage.vue'
import ProfilePage from '@/components/ProfilePage.vue'
import AskPage from '@/components/AskPage.vue'
import TrackerSection from '@/components/TrackerSection.vue'
import NewTrackerPage from '@/components/NewTrackerPage.vue'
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
import ImportPrompt from '@/components/ImportPrompt.vue'
import { ConfirmHost } from '@/components/ui/confirm-dialog'
import { PageDialog } from '@/components/ui/dialog'
import { dismissConfirm } from '@/composables/useConfirm'
import { OPEN_KEEP_ACCOUNT } from '@/composables/keepAccount'
import { useMediaQuery } from '@/composables/useMediaQuery'
import {
  focusOnScreen,
  restOnScreen,
  restOnTracker,
  screenInView,
  trackerInView,
  useScreenSprint,
} from '@/composables/screenSprint'
import { useShortcuts } from '@/composables/shortcuts'
import { useEscapeBack } from '@/composables/escapeBack'
import { isDark } from '@/lib/theme'
import { playEditBarMotion } from '@/lib/editBarMotion'
import { forgetViewRows, rememberViewRows } from '@/lib/viewRows'
import { useAskStore } from '@/stores/ask'
import {
  isItemHash,
  isNewTrackerHash,
  isNewProgrammeHash,
  cameFromWeek,
  isPanelHash,
  isProfileHash,
  isProgrammesHash,
  itemHref,
  markFromProgrammes,
  markFromWeek,
  markPanelOver,
  newItemHref,
  panelOver,
  parseItemHash,
  parseNewHash,
  parseEditProgrammeHash,
  parseProgrammeHash,
  parseSettingsHash,
  parseWorkHash,
  type ItemRoute,
} from '@/lib/routes'
import { itemExists, useItemSource } from '@/composables/itemSource'
import ItemPage from '@/components/ItemPage.vue'
import { useSessionStore } from '@/stores/session'
import { useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { EMPTY_ADD, addIn } from '@/lib/screens'

const store = usePlannerStore()
const trackers = useTrackersStore()
const session = useSessionStore()
const sync = useSyncStore()
// The keep dialog, opened from the demo notice on any page (DemoStatus) and mounted once, below.
const keeping = ref(false)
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
 * tracker (K322), Settings and Profile (K339) on a laptop; folded (a phone, an iPad held upright)
 * each stays a page.
 */
type Page =
  | 'planner'
  | 'settings'
  | 'profile'
  | 'ask'
  | 'new-tracker'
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
  return 'planner'
}
/** Drop the hash from the address bar and history: the page it named doesn't apply. */
function dropHash(): void {
  history.replaceState(null, '', location.pathname + location.search)
}
// An item address naming no section or no good id opens the week (ItemPage card).
if (isItemHash(location.hash) && !parseItemHash(location.hash)) dropHash()
/**
 * Folded (a phone, an iPad held upright; main.css's `folded:`): New tracker, Settings and Profile
 * are pages there, and modals elsewhere (K322, K339).
 */
const folded = useMediaQuery(
  'screen and (orientation: portrait) and (width < 1000px), screen and (width < 760px)',
)
/** Settings or Profile, when an address opens it in the PageDialog: on a laptop only (K339). */
function pageSheetFor(hash: string): 'settings' | 'profile' | null {
  if (folded.value) return null
  if (parseSettingsHash(hash)) return 'settings'
  return isProfileHash(hash) ? 'profile' : null
}
/** Whether an address opens the PageDialog: an item's page, the new item page, or on a laptop New
 * tracker, Settings or Profile. */
function inDialog(hash: string): boolean {
  return (
    isPanelHash(hash) || (isNewTrackerHash(hash) && !folded.value) || pageSheetFor(hash) !== null
  )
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
/** Settings or Profile, open in the PageDialog on a laptop (K339). */
const pageSheet = ref(pageSheetFor(location.hash))
/** The programme tracker whose overview is open. */
const programmeTracker = ref(parseProgrammeHash(base))
/** The plain tracker whose Work page is open (K289). */
const workTracker = ref(parseWorkHash(base))
/** The tracker whose Work page was open last, so Back can put focus on its Work (K291, W2). */
let leftWork: string | null = null
/**
 * The programme tracker whose overview was open last, and whether the week opened it (its Work
 * icon), so Back can put focus on that icon (W5). Opened from the Programmes page or by address,
 * Back goes to the bar's Programmes button.
 */
let leftProgramme: string | null = null
let programmeFromWeek = false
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
  // The builder with unsaved changes keeps the page and asks first (spec F9).
  if (page.value === 'builder' && leaveGuard.blocks?.(location.hash)) return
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
  pageSheet.value = pageSheetFor(location.hash)
  // The PageDialog opens over the page on screen (K319). Its entry notes that page's address, so
  // Back, Forward and a reload show it there again; opened from that page, closing goes back
  // through history to it.
  if (sheet.value) {
    const over = panelOver()
    if (over === null) {
      markPanelOver(base)
      if (!sheetBefore) markFromWeek()
    } else base = over
  } else base = location.hash
  leftProgramme = programmeTracker.value ?? leftProgramme
  programmeTracker.value = parseProgrammeHash(base)
  leftWork = workTracker.value ?? leftWork
  workTracker.value = parseWorkHash(base)
  builderProgramme.value = parseEditProgrammeHash(base)
  settingsTab.value = parseSettingsHash(location.hash) ?? settingsTab.value
  page.value = pageFor(base)
  // Opened from the week in this tab: its Back goes back through history (lib/routes).
  if (
    ['new-tracker', 'programmes', 'programme', 'builder', 'work'].includes(page.value) &&
    before === 'planner' &&
    !sheetBefore
  )
    markFromWeek()
  if (page.value === 'programme') programmeFromWeek = before === 'planner'
  // Opened from the Programmes page: the overview's Back goes back there (K161).
  if (page.value === 'programme' && before === 'programmes') markFromProgrammes()
}
/** Drop the page from the address bar, so a reload opens the week. */
function forgetPage(): void {
  dropHash()
  base = '#/'
  item.value = null
  newSection.value = null
  newTracker.value = false
  pageSheet.value = null
  page.value = 'planner'
}
/**
 * What the PageDialog shows (K319, K322, K339): an item's page, the new item page, New tracker,
 * Settings, Profile, or nothing. It opens over the page on screen, signed in, with no link's screen
 * in front, once the data is here. Settings and Profile open before it is, as their pages did, so
 * Settings opens offline with nothing cached (F17).
 */
type Sheet = 'item' | 'new' | 'tracker' | 'settings' | 'profile'
const sheet = computed<Sheet | null>(() =>
  item.value ? 'item' : newSection.value ? 'new' : newTracker.value ? 'tracker' : pageSheet.value,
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
/** The dialog's title: the item's kind ("Exercise"), "New exercise", "New tracker", "Settings" or
 * "Profile". */
const sheetLabel = computed(() => {
  if (sheet.value === 'tracker') return 'New tracker'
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
 * the entry becomes that page's.
 */
function closeSheet(): void {
  if (closing) return
  closing = true
  if (cameFromWeek()) history.back()
  else location.replace(base || '#/')
}
/**
 * The address under the dialog when its entry goes and none comes back through history: the
 * dialog's address dropped, the page it was over kept.
 */
function dropSheet(): void {
  history.replaceState(null, '', location.pathname + location.search + (base === '#/' ? '' : base))
  item.value = null
  newSection.value = null
  newTracker.value = false
  pageSheet.value = null
}
// Back from Settings, Profile or Ask, focus returns to the bar button that opened it (Profile's is
// the menu's trigger, K106); back from the new tracker page, to the new tracker's Add button, or to
// Add tracker when none was added (K124); back from the Programmes page or an overview, to the
// bar's Programmes, or from an overview the band's Work icon opened, to that icon (W5). The
// PageDialog's own return is sheetClosed's.
const OPENERS: Record<
  'settings' | 'profile' | 'ask' | 'new-tracker' | 'programmes' | 'programme' | 'builder',
  string
> = {
  settings: 'settings-button',
  profile: 'profile-button',
  ask: 'ask-button',
  'new-tracker': 'add-tracker-button',
  programmes: 'programmes-button',
  programme: 'programmes-button',
  builder: 'programmes-button',
}
/** A tracker's Add button on the week, found by its section's heading (TrackerSection). */
function addButton(id: string): HTMLElement | null {
  return addIn(document.querySelector(`[aria-labelledby="tracker-${id}-heading"]`))
}
const weekHeader = useTemplateRef<InstanceType<typeof WeekHeader>>('weekHeader')
/**
 * The band's Work or Add for tracker `id` (W2), focus's place back from its Work page (K291) or
 * the new item page (K104): the page rests on the tracker's screen and the band names it, so the
 * icon is that tracker's. None in Edit plan or on a short screen, which have no band's icons: the
 * title line's own then (TrackerSection).
 */
async function bandIcon(id: string, which: 'work' | 'add'): Promise<HTMLElement | null> {
  if (!screens.value || shortScreen.value || !weekHeader.value) return null
  restOnTracker(id)
  weekHeader.value.show(id)
  await nextTick()
  return document.querySelector<HTMLElement>(
    `[data-slot="week-band"] [data-testid="${which === 'work' ? 'work-link' : 'band-add'}-${id}"]`,
  )
}
const navbar = useTemplateRef<InstanceType<typeof AppNavbar>>('navbar')
/**
 * Edit plan's bar, for tracker `id` the new tracker page just added (K124, K318): the page rests
 * on the tracker's screen and the bar names it, and focus goes to Add tracker, the bar's action
 * that opened the page. None outside Edit plan, or on a short screen, whose bar is out of sight:
 * the tracker's own line's + then (TrackerSection).
 */
async function barFor(id: string): Promise<HTMLElement | null> {
  if (!editScreens.value || shortScreen.value || !navbar.value) return null
  restOnTracker(id)
  navbar.value.show(id)
  await nextTick()
  return document.querySelector<HTMLElement>(
    `[data-slot="bar"] [data-testid="${OPENERS['new-tracker']}"]`,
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
/** The tracker the new tracker page just added, so the week can put focus on its Add button. */
let addedTracker: string | null = null
function onTrackerAdded(id: string): void {
  addedTracker = id
}
// The page rests on the screen of what takes focus (K111): the browser's own scroll into view could
// leave it across two screens, and the sprint would move on to the next tracker.
watch(shown, async (now, before) => {
  if (now !== 'planner' || before === 'planner') return
  await nextTick()
  let target: HTMLElement | null | undefined
  if (before === 'work') {
    // Back from a Work page, to the tracker's Work in the week (K291): the band's, or on a short
    // screen its title line's.
    if (leftWork !== null)
      target =
        (await bandIcon(leftWork, 'work')) ??
        document.querySelector<HTMLElement>(
          `[aria-labelledby="tracker-${leftWork}-heading"] [data-slot="line-work"]`,
        )
  } else if (before === 'programme' && programmeFromWeek && leftProgramme !== null) {
    // Back from an overview the band's Work icon opened, to that icon (W5).
    target =
      (await bandIcon(leftProgramme, 'work')) ??
      document.querySelector<HTMLElement>(
        `[aria-labelledby="tracker-${leftProgramme}-heading"] [data-slot="line-work"]`,
      ) ??
      document.querySelector<HTMLElement>(`[data-testid="${OPENERS.programme}"]`)
    programmeFromWeek = false
  } else if (before === 'new-tracker' && addedTracker !== null) {
    target = (await barFor(addedTracker)) ?? addButton(addedTracker)
    addedTracker = null
  } else target = document.querySelector<HTMLElement>(`[data-testid="${OPENERS[before]}"]`)
  // The band and the bar are pinned: focus there scrolls nothing, the page already resting on the
  // tracker.
  if (target?.closest('[data-slot="week-band"], [data-slot="bar"]'))
    target.focus({ preventScroll: true })
  else if (target) focusOnScreen(target)
})
/** Edit plan's edit toggle in the bar, where the A key and the new item page leave focus (K318). None on a short screen, whose bar is out of sight. */
function editToggle(): HTMLElement | null {
  if (!editScreens.value || shortScreen.value) return null
  return document.querySelector<HTMLElement>('[data-slot="edit-toggle"][data-place="bar"]')
}
/** What the dialog showed last, and what had focus as it opened (K319). */
let lastSheet: Sheet | null = null
let sheetOpener: HTMLElement | null = null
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
 * replaces (K104, K302): from the new item page to the band's + for its tracker, in Edit plan to
 * the edit toggle in the bar (K318), and on a short screen to its line's +; from an item's page to
 * the item's name in its row; from New tracker to Add tracker, the bar naming the tracker it just
 * added (K322); from Settings or Profile (K339) to what had focus as it opened (the bar's Settings,
 * Ask's "Add your goals"), else the bar's Settings or Profile (the S key, Profile's menu, which goes
 * as the dialog opens). Opened over another page (an overview's activity), or with none of those on
 * the week, to what had focus as it opened. Nothing scrolls: the page behind stays where it was.
 */
async function sheetClosed(event: Event): Promise<void> {
  event.preventDefault()
  await nextTick()
  let target: HTMLElement | null | undefined
  const opener = sheetOpener?.isConnected && sheetOpener !== document.body ? sheetOpener : null
  if (lastSheet === 'settings' || lastSheet === 'profile')
    target = opener ?? document.querySelector<HTMLElement>(`[data-testid="${OPENERS[lastSheet]}"]`)
  else if (lastSheet === 'tracker' && addedTracker !== null) {
    target = (await barFor(addedTracker)) ?? addButton(addedTracker)
    addedTracker = null
  } else if (lastSheet === 'tracker')
    target = document.querySelector<HTMLElement>(`[data-testid="${OPENERS['new-tracker']}"]`)
  else if (shown.value === 'planner' && lastSheet === 'new' && leftNew !== null)
    // An empty tracker's own Add (K338) first, when it opened the page and is still there.
    target =
      (sheetOpener?.isConnected && sheetOpener.matches(EMPTY_ADD) ? sheetOpener : null) ??
      (await bandIcon(leftNew, 'add')) ??
      editToggle() ??
      addButton(leftNew)
  else if (shown.value === 'planner' && lastSheet === 'item' && leftItem) {
    const href = itemHref(leftItem.section, leftItem.id)
    // In a screen: a copy beyond an end is inert, and on a touch screen the copy of the last
    // tracker comes before the first (K100), so it would take nothing.
    target = [
      ...document.querySelectorAll<HTMLElement>('[data-planner-screen] [data-slot="item-link"]'),
    ].find((a) => a.getAttribute('href') === href)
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
  if (!newSection.value || !sync.loaded || trackers.has(newSection.value)) return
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
// The page never rests showing part of two screens: it sprints from one to the next (K38, K99).
useScreenSprint(computed(() => screens.value || editScreens.value))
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
    if (trackerOnShow) restOnTracker(trackerOnShow)
  },
  { flush: 'post' },
)

// Back and forward through the app's pages, signed in, on every page (K105): H or B goes back, L
// forward, as the browser's own buttons do. F stays Full screen on the week (K91).
function signedInHere(): boolean {
  return session.status === 'signed-in' && !link.value && !confirmLink.value && !connectId.value
}
useShortcuts(() =>
  signedInHere()
    ? { b: () => history.back(), h: () => history.back(), l: () => history.forward() }
    : {},
)
// Esc goes back, as each page's own Back does (K323): from Settings, Profile, Ask, Programmes, a
// programme's overview, the builder and a Work page, one step, with focus landing where that Back
// leaves it. A nested page steps back one level, as its Back does: the builder and an overview
// opened from Programmes go back there. The PageDialog and New tracker close on Esc themselves
// (K319, K322); the week and Edit plan keep their own Esc.
const ESCAPE_BACK: readonly Page[] = [
  'settings',
  'profile',
  'ask',
  'programmes',
  'programme',
  'builder',
  'work',
]
useEscapeBack(() => signedInHere() && !sheetOpen.value && ESCAPE_BACK.includes(shown.value))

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
// Settings › Labs › Today's border and Fill today's name (K352, K353) on <html>, as the rest
// days' are: `data-today-border` always, None until the account's is known, and main.css draws
// the line round today's column for a colour; `data-today-fill` only while a colour is chosen,
// so the fill keeps its saved value under None and paints nothing.
watchEffect(() => {
  const root = document.documentElement
  root.setAttribute('data-today-border', store.todayBorder)
  root.toggleAttribute('data-today-fill', store.todayBorder !== 'none' && store.todayFill)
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
  () => dismissConfirm(),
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
    <!-- Settings, Profile and Ask have no bar: each links back to the week (K52, K106). -->
    <AppNavbar
      v-if="shown === 'planner'"
      ref="navbar"
      :overlay="screens || (editScreens && shortScreen)"
    />
    <!-- Every page but the week sits in one centred column, 960u wide on the page's margins
         (K176): Settings, Profile, Programmes, an overview, an item's page and the new pages. The
         programme builder's column is 1184u, its form and its weeks side by side (spec R4). Edit
         plan is the week, full width on its margins (K54). Ask fills the screen beside its side
         panel and sets its own margins. -->
    <main
      ref="mainEl"
      class="print:max-w-none print:p-0 full:max-w-none full:p-0 edit:pb-0"
      :class="[
        shown === 'ask'
          ? undefined
          : shown === 'builder'
            ? 'mx-auto w-full max-w-[calc(var(--u)*1184_+_2*var(--screen-pad-x))] px-(--screen-pad-x) pb-[calc(var(--u)*64)]'
            : shown !== 'planner'
              ? 'mx-auto w-full max-w-[calc(var(--u)*960_+_2*var(--screen-pad-x))] px-(--screen-pad-x) pb-[calc(var(--u)*64)]'
              : store.configMode
                ? 'px-(--screen-pad-x) pb-[calc(var(--u)*64)]'
                : 'mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:px-8',
      ]"
    >
      <AskPage v-if="shown === 'ask'" />
      <template v-else-if="shown === 'settings'">
        <DemoStatus />
        <SyncStatus />
        <EmailStatus />
        <SettingsPage v-model:tab="settingsTab" />
      </template>
      <template v-else-if="shown === 'new-tracker' && sync.loaded">
        <DemoStatus />
        <SyncStatus />
        <EmailStatus />
        <NewTrackerPage @added="onTrackerAdded" />
      </template>
      <template v-else-if="shown === 'programmes'">
        <DemoStatus />
        <SyncStatus />
        <EmailStatus />
        <ProgrammesPage />
      </template>
      <template v-else-if="shown === 'programme'">
        <DemoStatus />
        <SyncStatus />
        <EmailStatus />
        <ProgrammeOverview :key="programmeTracker!" :tracker="programmeTracker!" />
      </template>
      <template v-else-if="shown === 'work' && sync.loaded">
        <DemoStatus />
        <SyncStatus />
        <EmailStatus />
        <!-- A plain tracker's Work page (K289, K291). -->
        <TrackerWorkPage :key="workTracker!" :tracker="workTracker!" />
      </template>
      <template v-else-if="shown === 'builder'">
        <DemoStatus />
        <SyncStatus />
        <EmailStatus />
        <ProgrammeBuilder :key="builderProgramme ?? 'new'" :programme-id="builderProgramme" />
      </template>
      <template v-else-if="shown === 'profile'">
        <DemoStatus />
        <SyncStatus />
        <EmailStatus />
        <ProfilePage />
      </template>
      <!-- On the planner the messages sit at the top of the first screen, under the week
           (PlannerScreen card). -->
      <template v-else-if="sync.loaded">
        <!-- The week, the page's title: fixed above the screens as they move under it (K88). -->
        <WeekHeader ref="weekHeader" />
        <!-- One screen per tracker shown in the week, in position order (K123): a deleted
             tracker still shows in the weeks before its end (K122). -->
        <TrackerSection
          v-for="(t, i) in trackers.shown"
          :key="t.id"
          :tracker="t"
          :prev="trackers.shown[i - 1] ?? null"
          :next="trackers.shown[i + 1] ?? null"
        >
          <template v-if="i === 0">
            <DemoStatus />
            <SyncStatus />
            <EmailStatus />
            <ImportPrompt
              v-if="session.user && !session.isGuest"
              :key="session.user"
              :user="session.user"
            />
          </template>
        </TrackerSection>
        <!-- A week with no tracker shows the messages alone. -->
        <template v-if="trackers.shown.length === 0">
          <DemoStatus />
          <SyncStatus />
          <EmailStatus />
          <ImportPrompt
            v-if="session.user && !session.isGuest"
            :key="session.user"
            :user="session.user"
          />
        </template>
      </template>
      <template v-else>
        <DemoStatus />
        <SyncStatus />
        <EmailStatus />
        <ImportPrompt
          v-if="session.user && !session.isGuest"
          :key="session.user"
          :user="session.user"
        />
      </template>
    </main>
    <!-- An item's page, the new item page and, on a laptop, New tracker, Settings and Profile
         (K319, K322, K339; mockups 261217-modals-and-fields, 261218-settings-profile-modals): a
         PageDialog over the page they opened from, the week, Edit plan or Ask, dimmed behind it, as
         tall as its content. An activity's is the compact one, in the account's section look (K326,
         K330), with its foot for Add another and Delete (K332). Settings is the wide one at the
         full height, its tabs down the left (split); Profile the narrow one. Escape, × and a press
         on the scrim close it, back through history to that page. The activity page for an item
         not yet added is added once it has a name (K259). Folded the dialog covers the screen, as
         a page. -->
    <PageDialog
      :open="sheetOpen"
      :title="sheetLabel"
      :kicker="activitySheet"
      :width="sheet === 'settings' ? 'wide' : sheet === 'profile' ? 'narrow' : 'page'"
      :height="sheet === 'settings' ? 'full' : 'fit'"
      :split="sheet === 'settings'"
      foot
      :compact="activitySheet"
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
      <SettingsPage v-else-if="pageSheet === 'settings'" v-model:tab="settingsTab" />
      <ProfilePage v-else-if="pageSheet === 'profile'" />
    </PageDialog>
    <!-- Outside the pages: keeping stops sync for its request, and the page shows "Loading"
         meanwhile, so a dialog inside it would go with it. -->
    <KeepAccountDialog v-model:open="keeping" />
  </template>
  <SignupForm v-else-if="session.status === 'signed-out' && signup" @leave="closeSignup" />
  <ForgotForm v-else-if="session.status === 'signed-out' && forgot" @leave="closeForgot" />
  <LoginForm v-else-if="session.status === 'signed-out'" />
  <!-- The one host for useConfirm(): removing a row and copying over next week's plan ask here. -->
  <ConfirmHost />
</template>

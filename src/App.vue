<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  ref,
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
import { isDark } from '@/lib/theme'
import { playEditBarMotion } from '@/lib/editBarMotion'
import { forgetViewRows, rememberViewRows } from '@/lib/viewRows'
import { useAskStore } from '@/stores/ask'
import {
  isItemHash,
  isNewTrackerHash,
  isNewProgrammeHash,
  isProgrammesHash,
  itemHref,
  markFromProgrammes,
  markFromWeek,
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
import { addIn } from '@/lib/screens'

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
 * The page the hash asks for: Settings at `#/settings` and its tabs' `#/settings/<tab>` (K119),
 * Profile at `#/profile` (K106), Ask at `#/ask`, an item's page at `#/item/<tracker>/<id>`
 * (ItemPage card, D5), the new item page at `#/new/<tracker>` (K104), the new tracker page at
 * `#/new-tracker` (K124), the Programmes page at `#/programmes` and a programme's overview at
 * `#/programme/<tracker>` (spec §9.1, §9.2), a plain tracker's Work page at `#/work/<tracker>`
 * (K289, K291), otherwise the planner.
 */
type Page =
  | 'planner'
  | 'settings'
  | 'profile'
  | 'ask'
  | 'item'
  | 'new'
  | 'new-tracker'
  | 'programmes'
  | 'programme'
  | 'builder'
  | 'work'
function pageFor(): Page {
  if (parseSettingsHash(location.hash)) return 'settings'
  if (isProgrammesHash(location.hash)) return 'programmes'
  if (parseProgrammeHash(location.hash)) return 'programme'
  if (parseWorkHash(location.hash)) return 'work'
  if (isNewProgrammeHash(location.hash) || parseEditProgrammeHash(location.hash)) return 'builder'
  if (location.hash === '#/profile') return 'profile'
  if (location.hash === '#/ask') return 'ask'
  if (isNewTrackerHash(location.hash)) return 'new-tracker'
  if (parseNewHash(location.hash)) return 'new'
  return parseItemHash(location.hash) ? 'item' : 'planner'
}
/** Drop the hash from the address bar and history: the page it named doesn't apply. */
function dropHash(): void {
  history.replaceState(null, '', location.pathname + location.search)
}
// An item address naming no section or no good id opens the week (ItemPage card).
if (isItemHash(location.hash) && !parseItemHash(location.hash)) dropHash()
const page = ref<Page>(pageFor())
/** The page under the bar, which eases down with it as Edit plan opens (K210). */
const mainEl = ref<HTMLElement | null>(null)
const item = ref<ItemRoute | null>(parseItemHash(location.hash))
/** The section the new item page adds to. */
const newSection = ref(parseNewHash(location.hash))
/** The programme tracker whose overview is open. */
const programmeTracker = ref(parseProgrammeHash(location.hash))
/** The plain tracker whose Work page is open (K289). */
const workTracker = ref(parseWorkHash(location.hash))
/** The tracker whose Work page was open last, so Back can put focus on its Work link (K291). */
let leftWork: string | null = null
/** The library programme the builder edits, or null for a new one. */
const builderProgramme = ref(parseEditProgrammeHash(location.hash))
/**
 * The open Settings tab (K119): the one the address names, then the one chosen on the page, which
 * writes its address there too.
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
  const before = page.value
  leftItem = item.value ?? leftItem
  item.value = parseItemHash(location.hash)
  newSection.value = parseNewHash(location.hash)
  programmeTracker.value = parseProgrammeHash(location.hash)
  leftWork = workTracker.value ?? leftWork
  workTracker.value = parseWorkHash(location.hash)
  builderProgramme.value = parseEditProgrammeHash(location.hash)
  settingsTab.value = parseSettingsHash(location.hash) ?? settingsTab.value
  page.value = pageFor()
  // Opened from the week in this tab: its Back goes back through history (lib/routes).
  if (
    ['item', 'new', 'new-tracker', 'programmes', 'programme', 'builder', 'work'].includes(
      page.value,
    ) &&
    before === 'planner'
  )
    markFromWeek()
  // Opened from the Programmes page: the overview's Back goes back there (K161).
  if (page.value === 'programme' && before === 'programmes') markFromProgrammes()
}
/** Drop the page from the address bar, so a reload opens the week. */
function forgetPage(): void {
  dropHash()
  item.value = null
  newSection.value = null
  page.value = 'planner'
}
// Back from Settings, Profile or Ask, focus returns to the bar button that opened it (Profile's is
// the menu's trigger, K106); back from an item's page, to that item's name in its row (WeekGrid
// card); back from the new item page, to its tracker's Add button, ready for the next (K104); back
// from the new tracker page, to the new tracker's Add button, or to Add tracker when none was added
// (K124); back from the Programmes page or an overview, to the bar's Programmes.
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
/** The tracker the new item page last added to, so Back can put focus on its Add button. */
let leftNew: string | null = null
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
  if (before === 'new') {
    if (leftNew !== null) target = addButton(leftNew)
  } else if (before === 'work') {
    // Back from a Work page, to the tracker's Work link in the week (K291).
    if (leftWork !== null)
      target = document.querySelector<HTMLElement>(`[data-testid="work-link-${leftWork}"]`)
  } else if (before === 'new-tracker' && addedTracker !== null) {
    target = addButton(addedTracker)
    addedTracker = null
  } else if (before !== 'item')
    target = document.querySelector<HTMLElement>(`[data-testid="${OPENERS[before]}"]`)
  else if (leftItem) {
    const href = itemHref(leftItem.section, leftItem.id)
    target = [...document.querySelectorAll<HTMLElement>('[data-slot="item-link"]')].find(
      (a) => a.getAttribute('href') === href,
    )
  }
  if (target) focusOnScreen(target)
})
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
    if (status === 'signed-out' && page.value !== 'planner') forgetPage()
  },
)
// An address naming no item in any week's plan opens the week instead (ItemPage card), once the
// data is here to say so; so does an item's page whose item another tab removed from every plan,
// and an item's or new item's address naming a tracker the account doesn't have (K123).
const itemSource = useItemSource()
watchEffect(() => {
  if (page.value !== 'item' || !sync.loaded) return
  const { section, id } = item.value!
  if (trackers.has(section) && itemExists(itemSource(section), id)) return
  dropHash()
  item.value = null
  page.value = 'planner'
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
  if (page.value !== 'new' || !sync.loaded || trackers.has(newSection.value!)) return
  dropHash()
  newSection.value = null
  page.value = 'planner'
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
// too, brought down by its handle, so Edit plan's rows have the view's screen (K284).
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
    <!-- Settings, Profile, Ask, an item's page and the new item page have no bar: each links back
         to the week (K52, K104, K106). -->
    <AppNavbar v-if="shown === 'planner'" :overlay="screens || (editScreens && shortScreen)" />
    <!-- Every page but the week sits in one centred column, 960u wide on the page's margins
         (K176): Settings, Profile, Programmes, an overview, an item's page and the new pages. The
         programme builder's column is 1184u, its form and its weeks side by side (spec R4). Edit
         plan is the week, full width on its margins (K54). Ask fills the screen beside its side
         panel and sets its own margins. -->
    <main
      ref="mainEl"
      class="print:max-w-none print:p-0 full:max-w-none full:p-0 edit:pb-0"
      :class="
        shown === 'ask'
          ? undefined
          : shown === 'builder'
            ? 'mx-auto w-full max-w-[calc(var(--u)*1184_+_2*var(--screen-pad-x))] px-(--screen-pad-x) pb-[calc(var(--u)*64)]'
            : shown !== 'planner'
              ? 'mx-auto w-full max-w-[calc(var(--u)*960_+_2*var(--screen-pad-x))] px-(--screen-pad-x) pb-[calc(var(--u)*64)]'
              : store.configMode
                ? 'px-(--screen-pad-x) pb-[calc(var(--u)*64)]'
                : 'mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:px-8'
      "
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
      <template v-else-if="shown === 'new' && sync.loaded">
        <DemoStatus />
        <SyncStatus />
        <EmailStatus />
        <!-- The activity page for an item not yet added (K259): added once it has a name. -->
        <ItemPage :key="`new/${newSection!}`" :section="newSection!" />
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
      <template v-else-if="shown === 'item' && sync.loaded">
        <DemoStatus />
        <SyncStatus />
        <EmailStatus />
        <ItemPage
          :key="`${item!.section}/${item!.id}`"
          :section="item!.section"
          :item-id="item!.id"
        />
      </template>
      <!-- On the planner the messages sit at the top of the first screen, under the week
           (PlannerScreen card). -->
      <template v-else-if="sync.loaded">
        <!-- The week, the page's title: fixed above the screens as they move under it (K88). -->
        <WeekHeader />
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
    <!-- Outside the pages: keeping stops sync for its request, and the page shows "Loading"
         meanwhile, so a dialog inside it would go with it. -->
    <KeepAccountDialog v-model:open="keeping" />
  </template>
  <SignupForm v-else-if="session.status === 'signed-out' && signup" @leave="closeSignup" />
  <ForgotForm v-else-if="session.status === 'signed-out' && forgot" @leave="closeForgot" />
  <LoginForm v-else-if="session.status === 'signed-out'" />
  <!-- Edit plan's frame (PlannerScreen card, K112, K273): a line of `edit` along the window's top
       only, `--edit-frame` thick (8px; 4px on a phone, K117, K162). Over the bar and under a
       dialog's scrim, so it is plain that Edit plan is on. Every press goes through. -->
  <Transition
    enter-from-class="opacity-0"
    enter-active-class="transition-opacity duration-300 motion-reduce:duration-150"
    leave-active-class="transition-opacity duration-200 motion-reduce:duration-150"
    leave-to-class="opacity-0"
  >
    <div
      v-if="editScreens"
      aria-hidden="true"
      class="pointer-events-none fixed inset-0 z-40 border-t-(length:--edit-frame) border-edit print:hidden"
      data-slot="edit-frame"
    />
  </Transition>
  <!-- The one host for useConfirm(): removing a row and copying over next week's plan ask here. -->
  <ConfirmHost />
</template>

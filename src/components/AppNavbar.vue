<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  toRef,
  useTemplateRef,
  watch,
  watchEffect,
} from 'vue'
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  LogOut,
  Maximize,
  MessageCircle,
  Minimize,
  Plus,
  Printer,
  Settings,
  UserRound,
} from '@lucide/vue'
import { usePlannerStore } from '@/stores/planner'
import { useSessionStore } from '@/stores/session'
import { useTrackersStore } from '@/stores/trackers'
import { weekRange } from '@/lib/dates'
import { NEW_TRACKER_HREF, PROGRAMMES_HREF, settingsHref } from '@/lib/routes'
import { addIn } from '@/lib/screens'
import { BarAction } from '@/components/ui/bar-action'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Menu, MenuItem } from '@/components/ui/menu'
import { IconButton } from '@/components/ui/icon-button'
import { bandHandle, useBarReveal } from '@/composables/barReveal'
import { useFullscreen } from '@/composables/fullscreen'
import { screenInView } from '@/composables/screenSprint'
import { useShortcuts } from '@/composables/shortcuts'
import { useWeekSwipe } from '@/composables/weekSwipe'
import { useSignOut } from '@/composables/signOut'

const props = defineProps<{
  /**
   * On the planner's screens the bar is out of sight (Header card, K25, K80): a long press or
   * the handle opens Edit plan, where it is in view, and focus floats it over the screen. On a
   * short screen it stays out of sight in Edit plan too, and the handle brings it down (K284).
   */
  overlay?: boolean
}>()

const store = usePlannerStore()
const header = ref<HTMLElement | null>(null)
const handle = ref<HTMLElement | null>(null)
/**
 * In Edit plan on a short screen (K284), the bar brought down by its handle over the screen, until
 * a press outside it or Esc puts it back. Down, it covers the handle.
 */
const pulled = ref(false)
const editHandle = computed(() => props.overlay && store.configMode)
watch(editHandle, () => {
  pulled.value = false
})
/** A press outside the bar and its handle puts a pulled bar back. */
function onOutsidePress(ev: PointerEvent): void {
  if (!pulled.value || !(ev.target instanceof Node)) return
  if (header.value?.contains(ev.target) || handle.value?.contains(ev.target)) return
  pulled.value = false
}
onMounted(() => document.addEventListener('pointerdown', onOutsidePress, true))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutsidePress, true))
/** The handle: Edit plan from the screens; in Edit plan on a short screen, the bar (K284). */
function onHandle(): void {
  if (store.configMode) pulled.value = true
  else store.setConfigMode(true)
}
// A long press, or a mouse's double-click on empty space, toggles Edit plan, on the screens and in
// Edit plan; the handle opens it (K80, K193).
const reveal = useBarReveal(header, {
  overlay: toRef(() => props.overlay),
  holdable: toRef(() => props.overlay || store.configMode),
  onLongPress: toggleEditPlan,
  onDoubleClick: toggleEditPlan,
  onHandle,
})
// The week band draws the handle while the bar is out of sight (K233).
watchEffect(() => {
  bandHandle.value = props.overlay ? reveal : null
})
onBeforeUnmount(() => {
  bandHandle.value = null
})
const fullscreen = useFullscreen()

// Edit plan's screens fill the window under the sticky bar (K99): main.css reads its height as
// `--bar-height`, which changes when the bar wraps (folded) or the window is resized.
let barSize: ResizeObserver | undefined
// Out of sight in Edit plan (a short screen, K284) the bar takes no room: 0, set as Edit plan
// turns on, before the page rests on its screen.
function measureBar(): void {
  if (header.value) {
    const height = editHandle.value ? 0 : header.value.offsetHeight
    document.documentElement.style.setProperty('--bar-height', `${height}px`)
  }
}
watch(editHandle, measureBar, { flush: 'sync' })
onMounted(() => {
  measureBar()
  if (typeof ResizeObserver === 'undefined' || !header.value) return
  barSize = new ResizeObserver(measureBar)
  barSize.observe(header.value)
})
onBeforeUnmount(() => {
  barSize?.disconnect()
  document.documentElement.style.removeProperty('--bar-height')
})

const session = useSessionStore()
const trackers = useTrackersStore()

function print(): void {
  window.print()
}

function toggleEditPlan(): void {
  store.setConfigMode(!store.configMode)
}

/** Settings is a page of its own (#/settings, its first tab); App shows it on the hash change. */
function openSettings(): void {
  location.hash = settingsHref()
}

/** Programmes (spec §9.1): a page of its own (#/programmes), like Settings. */
function openProgrammes(): void {
  location.hash = PROGRAMMES_HREF
}

/** Add tracker (K124): the new tracker page is a page of its own (#/new-tracker). */
function openNewTracker(): void {
  location.hash = NEW_TRACKER_HREF
}

/** The skip link's address: the first tracker the week shows (K123). */
const firstHeading = computed(() => {
  const first = trackers.shown[0]
  return first ? `#tracker-${first.id}-heading` : '#'
})

/** The profile menu (K106): Profile is a page of its own (#/profile), like Settings. */
function openProfile(): void {
  location.hash = '#/profile'
}
const profileButton = useTemplateRef<InstanceType<typeof BarAction>>('profileButton')
/** The Profile button, where focus returns once the sign-out question closes. */
function profileTarget(): HTMLElement | null {
  return (profileButton.value?.$el as HTMLElement | undefined) ?? null
}
/**
 * Sign out from the menu: at once, or after a question when changes haven't reached the server.
 * The bar has no room to say why a sign-out failed, so a failure opens the same question with the
 * reason, from which the person can try again.
 */
const signOut = useSignOut()
async function startSignOut(): Promise<void> {
  const problem = await signOut.start()
  if (problem) {
    signOut.error.value = problem
    signOut.asking.value = true
  }
}

/**
 * Edit plan's Add for the tracker on screen (K109): the screen showing most of itself in the
 * window, under the bar, presses its Add button, which opens the new item page.
 */
function addHere(): boolean {
  const add = addIn(screenInView())
  add?.click()
  return !!add
}

/**
 * ← and → move a week (K133), unless focus is in something that moves by the arrows itself: a
 * grid's cells, a SegmentedControl, tabs, a menu, a list or a slider.
 */
function weekBy(move: () => void): () => boolean {
  return () => {
    const owner = document.activeElement?.closest(
      '[role="grid"], [role="radiogroup"], [role="group"], [role="tablist"], [role="menu"], [role="menubar"], [role="listbox"], [role="slider"], [role="toolbar"]',
    )
    if (owner) return false
    move()
    return true
  }
}

// The week's keys (K91): E in and out of Edit plan, Esc out of full screen and then out of Edit
// plan, F full screen, P Programmes (K178) and S Settings, as their buttons do. Print has no key
// of its own: ⌘P or Ctrl+P is the browser's, and prints the same page. A opens Ask, or in Edit plan
// adds to the tracker on screen (K109). ← and → go to the previous and the next week (K133).
useShortcuts(() => ({
  arrowleft: weekBy(store.prevWeek),
  arrowright: weekBy(store.nextWeek),
  a: () => (store.configMode ? addHere() : session.ask === true && (openAsk(), true)),
  e: toggleEditPlan,
  escape: () => {
    if (fullscreen.active.value) void fullscreen.toggle()
    else if (pulled.value) pulled.value = false
    else if (store.configMode) store.setConfigMode(false)
    else return false
  },
  f: fullscreen.supported ? () => void fullscreen.toggle() : undefined,
  p: openProgrammes,
  s: openSettings,
}))

// On a touch screen, and with two fingers on a trackpad, a sideways swipe does what ← and → do
// (K231, K272): moving left brings in the next week, moving right the previous one. Not on a phone's strip of days (K252), which
// scrolls under the finger itself; a swipe off it does nothing there.
useWeekSwipe((way) => {
  if (store.strip) return
  if (way < 0) store.prevWeek()
  else store.nextWeek()
})

/** Ask is a page of its own too (#/ask). */
function openAsk(): void {
  location.hash = '#/ask'
}

/**
 * Today's cell in the first grid that shows today (the first tracker's, or the next one's when it
 * has no rows); in another week, the first day; with no rows anywhere, the first grid's tab stop.
 */
function skipToToday(): void {
  const grids = [...document.querySelectorAll<HTMLElement>('[role="grid"]')]
  const first = (selector: string) =>
    grids.map((g) => g.querySelector<HTMLElement>(selector)).find((el) => el !== null)
  ;(
    first('button[aria-current="date"]') ??
    first('[data-slot="day-mark-button"]') ??
    first('[tabindex="0"]')
  )?.focus()
}
</script>

<!--
  The Header card (brand/design-system/project/components/Header), full width and as big as the
  week below it (K47). The week navigation comes first, at the start, its label set as the page's
  title (K81), and the BarActions follow at the end: "This week" while another week is on screen,
  Ask (only while the API answers questions), Add tracker in Edit plan only (K124), Settings,
  Programmes (spec §9.1), Print and Full screen (K49). At phone width Print and Full screen hide,
  and Programmes stays (K160). There is no
  wordmark and no Edit plan or Done button: the bar showing and Edit plan are one thing (K80),
  and a long press, a double-click on empty space, E or Esc leave it (K91, K193). The Settings and Ask pages have no bar (K52). Every size is a `--bar-*`
  size from main.css, so the bar follows the screen. Folded, the week takes the first row and the
  actions share the second; the markup stays in the desktop order, which is the tab order.

  "Skip to today" comes first in the tab order (F15), and "Edit plan" second, reading "Done" in
  Edit plan (K82, K91): each hidden until it has focus, then shown over the start of the bar with
  the focus ring.

  With `overlay` (the planner's screens) the bar is fixed above the top edge (Header card, Out of
  sight). A long press anywhere but on a day box that presses (its own, K201), a mouse's
  double-click on empty space (K193), or the handle at the top centre wherever a finger may be, opens Edit plan (K80), where the bar is sticky and the page
  sits below it, so it covers nothing; a long press or double-click there, E or Esc closes it
  again. Focus inside the bar slides it down over the screen,
  so it stays reachable by Tab: it is moved out of view, never hidden.
-->
<template>
  <template v-if="overlay">
    <!-- The handle (Header card): a 40 × 5px pill in an 88 × 44px target. A raw button, since
         no primitive draws a handle; it is named for what it does, opening Edit plan (K80). It
         is for a finger, so it stays out of the Tab order: the keyboard has the bar's hidden
         "Edit plan" button (K82). The week band draws it (WeekHeader, K233); this one, pinned at
         the top, is for a phone on its side, which has no band. There the bar stays out of sight
         in Edit plan too, and the handle, "Week and actions", brings it down over the screen
         (K284). -->
    <button
      ref="handle"
      type="button"
      :aria-label="editHandle ? 'Week and actions' : 'Edit plan'"
      :aria-expanded="editHandle ? pulled : undefined"
      tabindex="-1"
      data-slot="bar-handle"
      class="fixed top-0 left-1/2 z-10 hidden h-11 w-22 -translate-x-1/2 touch-none [@media(any-pointer:coarse)]:short:block"
      data-noprint
      @pointerdown="reveal.onHandleDown"
      @pointermove="reveal.onHandleMove"
      @click="reveal.onHandleClick"
    >
      <span class="mx-auto mt-2 block h-1.25 w-10 rounded-full bg-control-border" />
    </button>
  </template>
  <header
    ref="header"
    data-slot="bar"
    class="top-0 z-20 border-b border-line bg-canvas"
    :class="
      overlay
        ? [
            'fixed inset-x-0 motion-safe:transition-transform motion-safe:duration-160 motion-safe:ease-out',
            pulled
              ? 'translate-y-0 shadow-overlay'
              : '-translate-y-[110%] focus-within:translate-y-0 focus-within:shadow-overlay',
          ]
        : 'sticky'
    "
    data-noprint
  >
    <!-- The first two Tab stops, out of sight until each has focus, then shown over the start
         of the bar with the focus ring: "Skip to today" (F15), and "Edit plan", "Done" in Edit
         plan (K82, K91), so the keyboard reaches Edit plan and leaves it without a long press. -->
    <div class="absolute top-1.5 left-2 z-30">
      <!-- not-sr-only zeroes the link's padding, so the span carries it. -->
      <a
        :href="firstHeading"
        class="sr-only rounded-md bg-panel text-base font-semibold text-ink underline underline-offset-4 shadow-overlay focus:not-sr-only focus:block"
        data-testid="skip-to-today"
        @click.prevent="skipToToday"
        ><span class="block px-3 py-2">Skip to today</span></a
      >
      <button
        type="button"
        class="sr-only cursor-pointer rounded-md bg-panel text-base font-semibold text-ink underline underline-offset-4 shadow-overlay focus:not-sr-only focus:block"
        aria-keyshortcuts="E"
        data-testid="edit-plan-button"
        @click="toggleEditPlan"
      >
        <span class="block px-3 py-2">{{ store.configMode ? 'Done' : 'Edit plan' }}</span>
      </button>
    </div>
    <!-- The week first, at the start, as the page's title (K81); the actions at the end. Folded,
         the week takes the whole first line, centred, and the actions share the second. -->
    <div
      class="flex items-center justify-between gap-x-4 px-(--screen-pad-x) py-(--bar-pad-y) folded:flex-wrap folded:gap-x-(--bar-gap) folded:gap-y-1.5 folded:px-3 folded:pt-2 folded:pb-2.5"
    >
      <nav
        class="flex items-center folded:basis-full folded:flex-wrap folded:justify-center folded:gap-y-1"
        aria-label="Week"
      >
        <IconButton
          label="Previous week"
          aria-keyshortcuts="ArrowLeft"
          class="size-(--bar-arrow-box) [&_svg]:size-(--bar-arrow)"
          @click="store.prevWeek"
          ><ChevronLeft
        /></IconButton>
        <!-- The week by its dates or its number (K131); with the number, a screen reader hears
             the dates too. -->
        <span
          class="title-1 min-w-[6.5em] px-2 text-center text-(length:--bar-week) leading-tight whitespace-nowrap tabular-nums"
          aria-live="polite"
          data-testid="week-label"
          >{{ store.barLabel
          }}<span v-if="store.numberedWeek" class="sr-only"
            >, {{ weekRange(store.numberedWeek) }}</span
          ></span
        >
        <IconButton
          label="Next week"
          aria-keyshortcuts="ArrowRight"
          class="size-(--bar-arrow-box) [&_svg]:size-(--bar-arrow)"
          @click="store.nextWeek"
          ><ChevronRight
        /></IconButton>
        <!-- "View current week" after the arrow while another week is on screen (K130). Folded, a long
             week leaves no room after the arrow, so it wraps under the week. -->
        <Button
          v-if="store.otherWeek"
          class="ml-(--this-week-gap) h-(--this-week-h) px-(--this-week-pad-x) text-(length:--this-week-text)"
          data-testid="this-week-button"
          @click="store.thisWeek"
          >{{ store.nowLabel }}</Button
        >
      </nav>
      <!-- The actions: Ask (only
           once the API has said it answers questions, so it never flashes in or out), Add tracker
           in Edit plan only (K124), Settings, Programmes, Print and Full screen, each naming its
           key (K91), and last Profile, which opens the profile menu (K106). Folded, they share the
           second row equally; at phone width without Print and Full screen (K160). -->
      <div class="flex items-stretch gap-(--bar-gap) folded:contents">
        <BarAction
          v-if="session.ask === true"
          label="Ask"
          aria-keyshortcuts="A"
          class="folded:flex-1 folded:basis-0"
          data-testid="ask-button"
          @click="openAsk"
          ><MessageCircle
        /></BarAction>
        <BarAction
          v-if="store.configMode"
          label="Add tracker"
          class="folded:flex-1 folded:basis-0"
          data-testid="add-tracker-button"
          @click="openNewTracker"
          ><Plus
        /></BarAction>
        <BarAction
          label="Settings"
          aria-keyshortcuts="S"
          class="folded:flex-1 folded:basis-0"
          data-testid="settings-button"
          @click="openSettings"
          ><Settings
        /></BarAction>
        <BarAction
          label="Programmes"
          aria-keyshortcuts="P"
          class="folded:flex-1 folded:basis-0"
          data-testid="programmes-button"
          @click="openProgrammes"
          ><CalendarRange
        /></BarAction>
        <!-- Printing from a phone is rare, and the bar has no room for it there. Below `sm`
             (the folded bar at phone width) Print and Full screen hide, so Ask, Settings,
             Programmes and Profile share the row (K160). -->
        <BarAction label="Print…" class="max-sm:hidden folded:flex-1 folded:basis-0" @click="print"
          ><Printer
        /></BarAction>
        <!-- Full screen (K34): left out where the browser has none, as on an iPhone, and hidden
             at phone width as Print is (K160). F still works there. -->
        <BarAction
          v-if="fullscreen.supported"
          :label="fullscreen.active.value ? 'Exit full screen' : 'Full screen'"
          aria-keyshortcuts="F"
          class="max-sm:hidden folded:flex-1 folded:basis-0"
          data-testid="fullscreen-button"
          @click="fullscreen.toggle"
          ><Minimize v-if="fullscreen.active.value" /><Maximize v-else
        /></BarAction>
        <!-- The bar shows only while someone is signed in (App.vue), so there is a user. -->
        <Menu header-caption="Signed in as" :header="session.user!">
          <template #trigger>
            <BarAction
              ref="profileButton"
              label="Profile"
              class="folded:flex-1 folded:basis-0"
              data-testid="profile-button"
              ><CircleUserRound
            /></BarAction>
          </template>
          <MenuItem @select="openProfile"
            ><template #icon><UserRound /></template>Profile</MenuItem
          >
          <MenuItem @select="startSignOut"
            ><template #icon><LogOut /></template>Sign out</MenuItem
          >
        </Menu>
      </div>
    </div>
  </header>
  <ConfirmDialog
    v-model:open="signOut.asking.value"
    :title="signOut.title.value"
    :message="signOut.message.value"
    :confirm-label="signOut.confirmLabel.value"
    :busy="signOut.busy.value"
    :error="signOut.error.value"
    :return-focus="profileTarget"
    @confirm="signOut.confirm"
  />
</template>

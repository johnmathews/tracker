<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRef, watch } from 'vue'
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
  SlidersHorizontal,
  Trash2,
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
import { Tooltip, TooltipGroup } from '@/components/ui/tooltip'
import { BAR_ID, barDown, focusEditToggle, useBarEscape } from '@/composables/barReveal'
import { useFullscreen } from '@/composables/fullscreen'
import { restOnTracker, screenInView } from '@/composables/screenSprint'
import { useDeleteTracker } from '@/composables/deleteTracker'
import { useTrackerLinks } from '@/composables/trackerLinks'
import { useTrackerOnShow } from '@/composables/trackerOnShow'
import { useShortcuts } from '@/composables/shortcuts'
import { useWeekSwipe } from '@/composables/weekSwipe'
import { useSignOut } from '@/composables/signOut'

const props = defineProps<{
  /**
   * On the planner's screens the bar is out of sight (Header card, K25): the edit toggle at the
   * week band's left end opens Edit plan, where it is in view (1A), and focus floats it over the
   * screen. On a short screen it stays out of sight in Edit plan too, and each tracker's week
   * brings it down (K284, 2A).
   */
  overlay?: boolean
}>()

const store = usePlannerStore()
const header = ref<HTMLElement | null>(null)
/**
 * Names under the icons (Settings › Labs, K336): each action and the edit toggle show their names
 * under their icons. Off, they are icons alone, each name in a Tooltip. The arrows never show one.
 */
const named = computed(() => store.iconNames)
/** In Edit plan on a short screen the bar stays out of sight (K284), until a week brings it down. */
const editOverlay = computed(() => props.overlay && store.configMode)
watch(editOverlay, () => {
  barDown.value = false
})
onBeforeUnmount(() => {
  barDown.value = false
})
/** A press outside the bar and the weeks that bring it down puts it back. */
function onOutsidePress(ev: PointerEvent): void {
  if (!barDown.value || !(ev.target instanceof Element)) return
  if (header.value?.contains(ev.target) || ev.target.closest('[data-slot="bar-pull"]')) return
  barDown.value = false
}
onMounted(() => document.addEventListener('pointerdown', onOutsidePress, true))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutsidePress, true))
// Escape takes focus out of the bar floating over the screens.
useBarEscape(
  header,
  toRef(() => !!props.overlay),
)
const fullscreen = useFullscreen()

// Edit plan's screens fill the window under the sticky bar (K99): main.css reads its height as
// `--bar-height`, which changes when the bar wraps (folded) or the window is resized.
let barSize: ResizeObserver | undefined
// Out of sight in Edit plan (a short screen, K284) the bar takes no room: 0, set as Edit plan
// turns on, before the page rests on its screen.
function measureBar(): void {
  if (header.value) {
    const height = editOverlay.value ? 0 : header.value.offsetHeight
    document.documentElement.style.setProperty('--bar-height', `${height}px`)
  }
}
watch(editOverlay, measureBar, { flush: 'sync' })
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

/**
 * The bar's pressed edit toggle (2A): Edit plan off. Focus, if it was on the toggle, goes to the
 * band's, in the same place.
 */
async function leaveEditPlan(ev: MouseEvent): Promise<void> {
  const focused = document.activeElement === ev.currentTarget
  store.setConfigMode(false)
  if (!focused) return
  await nextTick()
  focusEditToggle(false)
}

/*
 * Edit plan's Delete tracker, for the tracker on show (K316): the screen showing most of itself
 * under the bar, followed as the screens move, as the week band's icons follow it (W2). The bar
 * holds no Add: the week's + opens the add page (K318). While the one named has just gone from the
 * week, the first tracker stands in, so the bar's Delete tracker stays where it is and focus can
 * stay on it.
 */
const { onShow, show } = useTrackerOnShow()
const here = computed(
  () => trackers.shown.find((t) => t.id === onShow.value) ?? trackers.shown[0] ?? null,
)
const hereLinks = useTrackerLinks(() => here.value?.id ?? null)
const deleteTracker = useDeleteTracker()
/**
 * Delete tracker for the tracker on show, asked first (K122). Once it has gone the page rests on
 * the tracker that takes its screen, the next or else the one before, and the bar names it, so
 * focus stays on Delete tracker; with none left, focus goes to Add tracker.
 */
async function deleteHere(ev: MouseEvent): Promise<void> {
  const tracker = here.value
  if (!tracker) return
  const button = ev.currentTarget as HTMLElement
  const ids = trackers.shown.map((t) => t.id)
  const at = ids.indexOf(tracker.id)
  const near = ids[at + 1] ?? ids[at - 1] ?? null
  await deleteTracker(tracker, button, () => {
    if (near !== null && trackers.shown.some((t) => t.id === near)) {
      restOnTracker(near)
      show(near)
      return button
    }
    const add = document.querySelector<HTMLElement>('[data-testid="add-tracker-button"]')
    add?.focus()
    return add
  })
}

defineExpose({
  /**
   * Names tracker `id` as the one on show, where App has just rested the page on its screen, so
   * the bar's Delete tracker is its before the scroll event says so (back from the new tracker
   * page, K124).
   */
  show,
})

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
/**
 * The Profile button, where focus returns once the sign-out question closes. BarAction's root is
 * its Tooltip, which renders no element, so the button is found in the bar.
 */
function profileTarget(): HTMLElement | null {
  return header.value?.querySelector<HTMLElement>('[data-testid="profile-button"]') ?? null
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
 * Edit plan's A (K109): opens the new item page for the tracker on show, as the week's + does
 * (K318). Where the bar is in sight, that is the tracker the bar names (its Delete tracker is the
 * mark); a programme tracker has no Add (spec §9.5), so nothing opens. Where the bar is out of
 * sight (a short screen), the screen showing most of itself in the window presses its own Add
 * button.
 */
function addHere(): boolean {
  const bar = header.value?.querySelector<HTMLElement>('[data-testid^="bar-delete-"]')
  if (bar && bar.getClientRects().length > 0) {
    if (!hereLinks.addLabel.value) return false
    hereLinks.add()
    return true
  }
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
    else if (barDown.value) barDown.value = false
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
  week below it (K47): unfolded, the week band's height, its icons the week's 30px in 48px targets
  and its actions' names 14px under them (W7, Q2 A). In Edit plan the edit toggle starts it,
  pressed (2A) though drawn as the band's, ink-secondary with no ink square (K315), where the
  band's stood on the week; a press leaves Edit plan. The week navigation follows, its label set
  as the page's title (K81), and the BarActions follow at the end: "This week" while another week
  is on screen, Ask (only while the API answers questions), and in Edit plan only Add tracker
  (K124), then the tracker on show's Delete tracker (K316), Settings,
  Programmes (spec §9.1), Print and Full screen (K49). At phone width Print and Full screen hide,
  and Programmes stays (K160). There is no
  wordmark and no worded Edit plan or Done button: the bar showing and Edit plan are one thing,
  and the toggle, E or Esc leave it (K91). The Settings and Ask pages have no bar (K52). Every size is a `--bar-*`
  size from main.css, so the bar follows the screen. Folded, the week takes the first row and the
  actions share the second; the markup stays in the desktop order, which is the tab order.

  "Skip to today" comes first in the tab order (F15), and "Edit plan" second, reading "Done" in
  Edit plan (K82, K91): each hidden until it has focus, then shown over the start of the bar with
  the focus ring.

  With `overlay` (the planner's screens) the bar is fixed above the top edge (Header card, Out of
  sight). The edit toggle at the week band's left end (WeekHeader, 1A), or on a short screen at
  the start of each tracker's title line, opens Edit plan, where the bar is sticky and the page
  sits below it, so it covers nothing; the toggle, pressed, E or Esc closes it again. On a short
  screen the bar stays out of sight in Edit plan, and each tracker's week, "Week 51 ⌄" at the end of
  its line, brings it down over the screen (K284, 2A), 760px or wider too. On a short screen the
  bar is laid out as folded, whether the week folds or not: the toggle and the week on the first
  line, the actions sharing the second, so it fits the window's width (W2). Focus inside the bar
  slides it down over the screen, so it stays reachable by Tab: it is moved out of view, never
  hidden.
-->
<template>
  <header
    :id="BAR_ID"
    ref="header"
    data-slot="bar"
    class="top-0 z-20 border-b border-line bg-canvas"
    :class="
      overlay
        ? [
            'fixed inset-x-0 motion-safe:transition-transform motion-safe:duration-160 motion-safe:ease-out',
            barDown
              ? 'translate-y-0 shadow-overlay'
              : '-translate-y-[110%] focus-within:translate-y-0 focus-within:shadow-overlay',
          ]
        : 'sticky'
    "
    data-noprint
  >
    <!-- The first two Tab stops, out of sight until each has focus, then shown over the start
         of the bar with the focus ring: "Skip to today" (F15), and "Edit plan", "Done" in Edit
         plan (K82, K91), so the keyboard reaches Edit plan and leaves it from the bar. -->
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
    <!-- In Edit plan the pressed edit toggle, then the week, as the page's title (K81); the
         actions at the end. Unfolded, the bar is the week band's height and its line sits where
         the band's does (the band's top padding less its foot's above it), so the grid stays put
         as Edit plan opens and the toggle doesn't move (W7, Q2 A). Folded, and on any short
         screen (W2), the week takes the whole first line, centred, the toggle at its left end,
         and the actions share the second. With names on (K336), the toggle's tile takes its own
         room at the line's start and the week centres in the rest. The bar's tooltips share one
         timer. -->
    <TooltipGroup>
      <div
        class="flex min-h-[calc(var(--week-band)-1px)] items-center justify-between gap-x-4 px-(--screen-pad-x) pt-[calc(var(--screen-pad-top)-var(--week-pad-bottom))] folded:h-auto folded:min-h-0 folded:flex-wrap folded:gap-x-(--bar-gap) folded:gap-y-1.5 folded:px-3 folded:pt-2 folded:pb-2.5 short:h-auto short:min-h-0 short:flex-wrap short:gap-x-(--bar-gap) short:gap-y-1.5 short:px-3 short:pt-2 short:pb-2.5"
      >
        <div
          class="flex items-center gap-x-(--bar-gap) folded:relative folded:basis-full short:relative short:basis-full"
          :class="
            named
              ? 'folded:justify-start short:justify-start'
              : 'folded:justify-center short:justify-center'
          "
        >
          <!-- The edit toggle, pressed (2A), drawn as the band's (K315): ink-secondary, ink and the
             tile on hover, no ink square. At the week's size (W7, Q2 A), where the band's is on
             the week, on the margin less 10px, its middle level with the band's; folded, at the
             first line's left end, the week still centred. A press doesn't focus it, as the
             band's doesn't (WeekHeader). Its name in a Tooltip, or under it (K336). -->
          <Tooltip v-if="store.configMode" text="Edit plan" :disabled="named">
            <IconButton
              label="Edit plan"
              size="week"
              :name="named ? 'Edit plan' : undefined"
              aria-pressed="true"
              aria-keyshortcuts="E"
              class="-ml-2.5 text-ink-secondary hover:text-ink folded:ml-0 short:ml-0"
              :class="
                !named &&
                'folded:absolute folded:top-1/2 folded:left-0 folded:-translate-y-1/2 short:absolute short:top-1/2 short:left-0 short:-translate-y-1/2'
              "
              data-slot="edit-toggle"
              data-place="bar"
              data-testid="bar-edit-toggle"
              @mousedown.prevent
              @click="leaveEditPlan"
              ><Settings
            /></IconButton>
          </Tooltip>
          <nav
            class="flex items-center folded:flex-wrap folded:justify-center folded:gap-y-1"
            :class="named && 'folded:mx-auto short:mx-auto'"
            aria-label="Week"
          >
            <!-- The arrows keep their Tooltips, names or not: the week between them says what they
               move (K336). -->
            <Tooltip text="Previous week">
              <IconButton
                label="Previous week"
                aria-keyshortcuts="ArrowLeft"
                class="size-(--bar-arrow-box) [&_svg]:size-(--bar-arrow)"
                @click="store.prevWeek"
                ><ChevronLeft
              /></IconButton>
            </Tooltip>
            <!-- The week by its dates or its number (K131); with the number, a screen reader hears
             the dates too. -->
            <span
              class="title-1 min-w-[6.5em] px-2 text-center text-(length:--bar-week) leading-tight whitespace-nowrap tabular-nums"
              :class="named && 'folded:min-w-0 folded:px-1 short:min-w-0 short:px-1'"
              aria-live="polite"
              data-testid="week-label"
              >{{ store.barLabel
              }}<span v-if="store.numberedWeek" class="sr-only"
                >, {{ weekRange(store.numberedWeek) }}</span
              ></span
            >
            <Tooltip text="Next week">
              <IconButton
                label="Next week"
                aria-keyshortcuts="ArrowRight"
                class="size-(--bar-arrow-box) [&_svg]:size-(--bar-arrow)"
                @click="store.nextWeek"
                ><ChevronRight
              /></IconButton>
            </Tooltip>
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
        </div>
        <!-- The actions, icons only, each name in a Tooltip, or under it with Names under the icons
           on (K336): Add tracker in Edit plan only (K124) and the tracker on show's Delete tracker
           after it (K316, K318), Settings, Programmes, Ask (only once the API has said it answers
           questions, so it never flashes in or out), Print and Full screen, each naming its key
           (K91), and last Profile, which opens the profile menu (K106). Folded, they share the
           second row equally; at phone width without Print and Full screen (K160). Unfolded, where
           Edit plan's eight don't fit beside the week, they wrap onto a second row at the end
           rather than run past the window (K317; the widths are in docs/decisions.md). -->
        <div
          class="flex min-w-0 flex-wrap items-stretch justify-end gap-x-(--bar-gap) gap-y-1 folded:contents short:contents"
        >
          <BarAction
            v-if="store.configMode"
            :named="named"
            label="Add tracker"
            class="folded:flex-1 folded:basis-0 short:flex-1 short:basis-0"
            data-testid="add-tracker-button"
            @click="openNewTracker"
            ><Plus
          /></BarAction>
          <!-- The tracker on show's Delete tracker ("Delete tracker, Strength", asked first), in
             Edit plan only (K316): it follows the tracker as the screens move. Not on a short
             screen, whose bar is out of sight until a week brings it down: each tracker's line
             keeps its + and More (K284). The bar has no Add (K318). -->
          <BarAction
            v-if="store.configMode && here"
            :named="named"
            label="Delete tracker"
            :aria-label="`Delete tracker, ${here.name}`"
            class="folded:flex-1 folded:basis-0 short:hidden"
            :data-testid="`bar-delete-${here.id}`"
            @click="deleteHere"
            ><Trash2
          /></BarAction>
          <BarAction
            :named="named"
            label="Settings"
            aria-keyshortcuts="S"
            class="folded:flex-1 folded:basis-0 short:flex-1 short:basis-0"
            data-testid="settings-button"
            @click="openSettings"
            ><SlidersHorizontal
          /></BarAction>
          <BarAction
            :named="named"
            label="Programmes"
            aria-keyshortcuts="P"
            class="folded:flex-1 folded:basis-0 short:flex-1 short:basis-0"
            data-testid="programmes-button"
            @click="openProgrammes"
            ><CalendarRange
          /></BarAction>
          <!-- Ask, just before Print… (K336): its tab stop comes after Programmes. -->
          <BarAction
            v-if="session.ask === true"
            :named="named"
            label="Ask"
            aria-keyshortcuts="A"
            class="folded:flex-1 folded:basis-0 short:flex-1 short:basis-0"
            data-testid="ask-button"
            @click="openAsk"
            ><MessageCircle
          /></BarAction>
          <!-- Printing from a phone is rare, and the bar has no room for it there. Below `sm`
             (the folded bar at phone width) Print and Full screen hide, so Ask, Settings,
             Programmes and Profile share the row (K160). -->
          <BarAction
            :named="named"
            label="Print…"
            class="max-sm:hidden folded:flex-1 folded:basis-0 short:flex-1 short:basis-0"
            @click="print"
            ><Printer
          /></BarAction>
          <!-- Full screen (K34): left out where the browser has none, as on an iPhone, and hidden
             at phone width as Print is (K160). F still works there. -->
          <BarAction
            v-if="fullscreen.supported"
            :named="named"
            :label="fullscreen.active.value ? 'Exit full screen' : 'Full screen'"
            aria-keyshortcuts="F"
            class="max-sm:hidden folded:flex-1 folded:basis-0 short:flex-1 short:basis-0"
            data-testid="fullscreen-button"
            @click="fullscreen.toggle"
            ><Minimize v-if="fullscreen.active.value" /><Maximize v-else
          /></BarAction>
          <!-- The bar shows only while someone is signed in (App.vue), so there is a user. -->
          <Menu header-caption="Signed in as" :header="session.user!">
            <template #trigger>
              <BarAction
                :named="named"
                label="Profile"
                class="folded:flex-1 folded:basis-0 short:flex-1 short:basis-0"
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
    </TooltipGroup>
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

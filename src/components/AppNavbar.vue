<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRef, useId, watch } from 'vue'
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  LayersPlus,
  LogOut,
  Maximize,
  MessageCircle,
  Minimize,
  Plus,
  Printer,
  Settings,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  UserRound,
} from '@lucide/vue'
import { usePlannerStore } from '@/stores/planner'
import { useSessionStore } from '@/stores/session'
import { useTrackersStore } from '@/stores/trackers'
import { weekRange } from '@/lib/dates'
import { MAX_TRACKER_NAME } from '@/lib/trackers'
import { NEW_TRACKER_HREF, PROGRAMMES_HREF, settingsHref } from '@/lib/routes'
import { addIn } from '@/lib/screens'
import { BarAction } from '@/components/ui/bar-action'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { InlineMessage } from '@/components/ui/inline-message'
import { Menu, MenuItem } from '@/components/ui/menu'
import { IconButton } from '@/components/ui/icon-button'
import { TitleField } from '@/components/ui/title-field'
import { Tooltip, TooltipGroup } from '@/components/ui/tooltip'
import { FOLDED } from '@/components/ui/side-panel'
import {
  BAR_ID,
  barDown,
  fitBandName,
  focusEditToggle,
  useBarEscape,
} from '@/composables/barReveal'
import { useMediaQuery } from '@/composables/useMediaQuery'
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

/* ---- Tracker name as the title (Settings › Labs, K350, mockup 261219-name-title). ---- */

const folded = useMediaQuery(FOLDED)
/** A short screen keeps today's bar: it has no band to match (K284). */
const short = useMediaQuery('(orientation: landscape) and (max-height: 540px)')
/** The switch on: the bar is laid out as the week band's line, the groups at its end. */
const nameBand = computed(() => store.nameTitle && !short.value)
/** Edit plan's line with the switch on: the gear, +, and the tracker on show's name as its field. */
const nameLine = computed(() => nameBand.value && store.configMode)

/*
 * The groups' width, as --bar-groups-w on the root: Edit plan's line keeps that much clear at its
 * end, so its name stands clear of the groups. The week's band keeps only Work's room, so its name
 * is centred on the page, and steps over as Edit plan opens where the groups need the room (K365).
 * Folded the groups take a line of their own, so the line keeps none.
 */
const groupsEl = ref<HTMLElement | null>(null)
function measureGroups(): void {
  const root = document.documentElement.style
  if (!nameBand.value || folded.value || !groupsEl.value) root.removeProperty('--bar-groups-w')
  else root.setProperty('--bar-groups-w', `${groupsEl.value.getBoundingClientRect().width}px`)
}
let groupsSize: ResizeObserver | undefined
watch(
  groupsEl,
  (el, _, onCleanup) => {
    measureGroups()
    if (!el || typeof ResizeObserver === 'undefined') return
    groupsSize = new ResizeObserver(measureGroups)
    groupsSize.observe(el)
    onCleanup(() => groupsSize?.disconnect())
  },
  { flush: 'post' },
)
watch([nameBand, folded], measureGroups, { flush: 'post' })
onBeforeUnmount(() => document.documentElement.style.removeProperty('--bar-groups-w'))
/*
 * Edit plan's line's ends, measured as the band's are, each its own (K358): --band-start-w the
 * gear and +, --band-end-w Work's room. main.css takes the wider of Work's room and the groups as
 * the end's least width (--band-side), so the field stands where the band's name does while the
 * groups leave room to centre it, and clear of them where they don't (K365).
 */
const lineEl = ref<HTMLElement | null>(null)
const barStart = ref<HTMLElement | null>(null)
const workRoom = ref<HTMLElement | null>(null)
function measureEnds(): void {
  const line = lineEl.value
  if (!line) return
  if (!nameLine.value) return
  const start = barStart.value?.offsetWidth ?? 0
  const end = workRoom.value?.offsetWidth ?? 0
  if (start > 0) line.style.setProperty('--band-start-w', `${start}px`)
  if (end > 0) line.style.setProperty('--band-end-w', `${end}px`)
}
let endsSize: ResizeObserver | undefined
watch(
  [barStart, workRoom],
  (els, _, onCleanup) => {
    measureEnds()
    if (typeof ResizeObserver === 'undefined') return
    endsSize = new ResizeObserver(measureEnds)
    for (const el of els) if (el) endsSize.observe(el)
    onCleanup(() => endsSize?.disconnect())
  },
  { flush: 'post' },
)

/*
 * The name's field (TitleField, as the title line's was, W7): a press puts the cursor in the
 * name, Enter or a press away saves it, Escape puts the old name back. While it has focus it holds
 * the tracker it names, so a scroll under it can't move a draft onto another tracker.
 */
const nameId = useId()
const nameField = ref<InstanceType<typeof TitleField> | null>(null)
/** The tracker the field holds while it has focus; else the tracker on show. */
const naming = ref<string | null>(null)
const nameTracker = computed(
  () => trackers.shown.find((t) => t.id === (naming.value ?? here.value?.id)) ?? here.value,
)
/** What the field says: the tracker's name, until it is typed in. */
const nameDraft = ref(nameTracker.value?.name ?? '')
const nameError = ref<string | undefined>()
/** The name the field last showed: a change from elsewhere replaces a draft still the same. */
let nameFrom = nameDraft.value
watch(nameDraft, (now) => {
  if (now.trim()) nameError.value = undefined
})
watch(
  () => [nameTracker.value?.id, nameTracker.value?.name ?? ''] as const,
  ([id, name], [was]) => {
    // Another tracker on show: its own name. The same one renamed elsewhere: the new name, unless
    // a draft is typed.
    if (id !== was || nameDraft.value === nameFrom) {
      nameDraft.value = name
      nameError.value = undefined
    }
    nameFrom = name
  },
)
// Leaving Edit plan leaves the field, with the name as it was.
watch(
  () => store.configMode,
  () => {
    naming.value = null
    nameDraft.value = nameFrom = nameTracker.value?.name ?? ''
    nameError.value = undefined
  },
)
/**
 * Saves the name, trimmed and cut to the longest a tracker's name can be; an unchanged name saves
 * nothing. An empty name saves nothing either (false).
 */
function saveName(): boolean {
  const tracker = nameTracker.value
  const name = nameDraft.value.trim().slice(0, MAX_TRACKER_NAME)
  if (!tracker || !name) return false
  nameDraft.value = name
  nameError.value = undefined
  if (name !== tracker.name) trackers.renameTracker(tracker.id, name)
  return true
}
/** Enter saves and leaves the field; an empty name says so, and stays. */
function onNameEnter(): void {
  if (!saveName()) {
    nameError.value = 'Enter a name.'
    return
  }
  nameField.value?.blur()
}
/** Escape: the old name back, and out of the field. Edit plan stays on (the field keeps Escape). */
function onNameEscape(): void {
  nameDraft.value = nameFrom
  nameError.value = undefined
  nameField.value?.blur()
}
/** A press away saves; from an empty name, it puts the old name back. The field lets go. */
function onNameBlur(): void {
  if (!saveName()) {
    nameDraft.value = nameFrom
    nameError.value = undefined
  }
  naming.value = null
}
/** The name at the title's size while it fits, else smaller, to the section title's. */
function fitName(): void {
  const el = nameField.value?.el
  if (el) fitBandName(el)
}
let nameSize: ResizeObserver | undefined
watch(
  () => nameField.value?.el ?? null,
  (el, _, onCleanup) => {
    if (!el) return
    fitName()
    void document.fonts?.ready.then(fitName)
    if (typeof ResizeObserver === 'undefined') return
    nameSize = new ResizeObserver(fitName)
    nameSize.observe(el.closest('[data-slot="bar-name"]')!)
    onCleanup(() => nameSize?.disconnect())
  },
  { flush: 'post' },
)
watch([nameDraft, () => store.otherWeek, named], fitName, { flush: 'post' })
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
 * A (K109, K346): opens the new item page for the tracker on show, on the week and in Edit plan,
 * as the week's + does (K318). Where the week band or the bar is laid out, that is the tracker the
 * band or the bar names; a programme tracker has no Add (spec §9.5), so nothing opens. Where
 * neither is (a short screen, K284), the screen showing most of itself in the window presses its
 * own Add button. Ask has no key.
 */
function addHere(): boolean {
  const band = document.querySelector<HTMLElement>('[data-slot="week-band"]')
  const bar = header.value?.querySelector<HTMLElement>('[data-testid^="bar-delete-"]')
  // A short screen's band is screen-reader-only, a pixel across: laid out, but not in sight.
  const bandShown = !!band && band.getBoundingClientRect().height > 1
  const barShown = !!bar && bar.getClientRects().length > 0
  if (bandShown || barShown) {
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
// of its own: ⌘P or Ctrl+P is the browser's, and prints the same page. A adds to the tracker on
// show, on the week and in Edit plan (K346); Ask has no key. ← and → go to the previous and the
// next week (K133).
useShortcuts(() => ({
  arrowleft: weekBy(store.prevWeek),
  arrowright: weekBy(store.nextWeek),
  a: addHere,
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
  as the page's title (K81), with "This week" after it while another week is on screen, and the
  BarActions follow at the end: in Edit plan only Add tracker (K124) and the tracker on show's
  Delete tracker (K316), then Programmes (spec §9.1) and Ask (only while the API answers
  questions), then Settings, Print and Full screen (K49) and Profile (K351). At phone width Print
  and Full screen hide, and Programmes stays (K160). There is no
  wordmark and no worded Edit plan or Done button: the bar showing and Edit plan are one thing,
  and the toggle, E or Esc leave it (K91). The Settings and Ask pages have no bar (K52). Every size is a `--bar-*`
  size from main.css, so the bar follows the screen. Folded, the week takes the first row and the
  actions share the second; the markup stays in the desktop order, which is the tab order.

  The actions sit in three groups, --bar-group-gap apart (K351, request point 6): the tracker's,
  [Add tracker, Delete tracker], in Edit plan only; the pages', [Programmes, Ask]; and the page's
  own, [Settings, Print…, Full screen, Profile]. A group wraps whole, never inside itself (K317).
  Folded, the groups share their line, spread to its ends with the gaps between them, each icon
  beside the next. The markup is in that order, which is the tab order.

  With Settings › Labs › Tracker name as the title on (K350, mockup 261219-name-title), and not on
  a short screen, the bar is the week band's line (WeekHeader) with nothing in the week's place:
  in Edit plan the gear, pressed, and the tracker on show's + at its start, where the band's
  stood, then the tracker on show's name as its field (TitleField), which renames it, and "View
  current week" after it on another week, as on the band; the groups at the end. There are no
  week arrows and no week label: ← and → and the swipe still move the week. Work shows on the
  week only. The groups' width is published as --bar-groups-w, which the line keeps clear for the
  name, so the gear and + stay put as Edit plan opens and the groups appear; nothing slides
  (editBarMotion). The band keeps only Work's room, so the name is centred on the week and, where
  the groups leave no room to centre it, stands over towards the start in Edit plan (K365). On the week, out of sight, the tracker's group is laid out but
  unseen and inert, so the width is the same in both. Folded, the groups take a line of their own
  under the name's, which keeps Work's room, and the week's bar lays out no tracker's group, since
  nothing reads its width there: with names its two groups share one line (K360).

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
  line, the actions sharing the second, so it fits the window's width (W2). Keyboard focus inside
  the bar (`:focus-visible`) slides it down over the screen, so it stays reachable by Tab: it is
  moved out of view, never hidden. Focus a press leaves there (Back from Settings, then out of Edit
  plan by a press) doesn't, so the bar never stays over the band (K359).
-->
<template>
  <header
    :id="BAR_ID"
    ref="header"
    data-slot="bar"
    :data-name-title="nameBand ? '' : undefined"
    class="top-0 z-20 border-b border-line bg-canvas"
    :class="
      overlay
        ? [
            'fixed inset-x-0 motion-safe:transition-transform motion-safe:duration-160 motion-safe:ease-out',
            barDown
              ? 'translate-y-0 shadow-overlay'
              : '-translate-y-[110%] has-[:focus-visible]:translate-y-0 has-[:focus-visible]:shadow-overlay',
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
        ref="lineEl"
        :data-slot="nameBand ? 'bar-name-line' : undefined"
        :class="
          nameLine
            ? 'grid min-h-[calc(var(--week-band)-1px)] grid-cols-[minmax(var(--band-start-w,0px),1fr)_auto_minmax(var(--band-side),1fr)] items-start gap-x-(--band-name-gap) gap-y-1.5 px-[calc(var(--screen-pad-x)-10px)] pt-(--screen-pad-top) pb-(--week-pad-bottom)'
            : nameBand
              ? 'flex min-h-[calc(var(--week-band)-1px)] items-start gap-x-(--band-name-gap) px-[calc(var(--screen-pad-x)-10px)] pt-(--screen-pad-top) pb-(--week-pad-bottom) folded:flex-wrap folded:gap-y-1.5'
              : 'flex min-h-[calc(var(--week-band)-1px)] items-center justify-between gap-x-4 px-(--screen-pad-x) pt-[calc(var(--screen-pad-top)-var(--week-pad-bottom))] folded:h-auto folded:min-h-0 folded:flex-wrap folded:gap-x-(--bar-gap) folded:gap-y-1.5 folded:px-3 folded:pt-2 folded:pb-2.5 short:h-auto short:min-h-0 short:flex-wrap short:gap-x-(--bar-gap) short:gap-y-1.5 short:px-3 short:pt-2 short:pb-2.5'
        "
      >
        <!-- Tracker name as the title, in Edit plan (K350): the band's line, the gear pressed and
             the tracker on show's + where the band's stood, then its name as its field, which
             renames it, and "View current week" after it on another week, centred in the band's
             columns (WeekHeader). No week arrows: ← and → move the week. Work's room stays at the
             end, unseen, as the band's ends are measured with it. -->
        <template v-if="nameLine">
          <div
            ref="barStart"
            data-slot="bar-start"
            class="col-start-1 row-start-1 flex h-(--band-name-line) w-max items-center justify-self-start"
          >
            <Tooltip text="Edit plan" :disabled="named">
              <IconButton
                label="Edit plan"
                size="week"
                :name="named ? 'Edit plan' : undefined"
                aria-pressed="true"
                aria-keyshortcuts="E"
                class="text-ink-secondary hover:text-ink"
                data-slot="edit-toggle"
                data-place="bar"
                data-testid="bar-edit-toggle"
                @mousedown.prevent
                @click="leaveEditPlan"
                ><Settings
              /></IconButton>
            </Tooltip>
            <Tooltip
              v-if="here && hereLinks.addLabel.value"
              :text="hereLinks.addName.value!"
              :disabled="named"
            >
              <IconButton
                :label="hereLinks.addLabel.value"
                size="week"
                :name="named ? hereLinks.addName.value! : undefined"
                class="text-ink-secondary hover:text-ink"
                data-slot="bar-add"
                data-add
                aria-keyshortcuts="A"
                :data-testid="`bar-add-${here.id}`"
                @mousedown.prevent
                @click="hereLinks.add"
                ><Plus
              /></IconButton>
            </Tooltip>
          </div>
          <div
            v-if="nameTracker"
            data-slot="bar-name"
            class="relative col-start-2 row-start-1 flex h-(--band-name-line) min-w-0 items-center justify-center gap-x-(--band-name-link-gap)"
          >
            <!-- The name in the week's type, as the band's, cut with an ellipsis at the section
                 title's size (fitBandName). -->
            <div class="display min-w-0 text-(length:--fs-title) leading-[1.1] text-ink">
              <TitleField
                ref="nameField"
                v-model="nameDraft"
                :label="`Tracker name, ${nameTracker.name}`"
                :error="!!nameError"
                :describedby="nameError ? `${nameId}-error` : undefined"
                :title="nameTracker.name"
                :data-testid="`name-field-${nameTracker.id}`"
                @focus="naming = nameTracker.id"
                @enter="onNameEnter"
                @escape="onNameEscape"
                @blur="onNameBlur"
              />
            </div>
            <Button
              v-if="store.otherWeek"
              variant="quiet"
              class="relative h-auto shrink-0 px-0 py-2.5 text-(length:--band-name-link) leading-[1.3] font-normal text-ink-secondary underline underline-offset-[3px] before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:text-ink hover:not-disabled:bg-transparent"
              data-testid="this-week-button"
              @click="store.thisWeek"
              >{{ store.nowLabel }}</Button
            >
            <!-- An empty name's message, under the name. -->
            <InlineMessage
              v-if="nameError"
              :id="`${nameId}-error`"
              tone="error"
              class="absolute top-full left-1/2 -translate-x-1/2 text-(length:--set-caption) whitespace-nowrap"
              >{{ nameError }}</InlineMessage
            >
          </div>
          <!-- Work's room, as wide as the band's Work (its copy, unseen and inert). -->
          <div
            v-if="hereLinks.work.value"
            ref="workRoom"
            aria-hidden="true"
            inert
            data-slot="bar-work-room"
            class="invisible col-start-3 row-start-1 flex h-(--band-name-line) w-max items-center justify-self-end"
          >
            <IconButton
              :label="hereLinks.work.value.label"
              size="week"
              :name="named ? hereLinks.work.value.name : undefined"
              tabindex="-1"
              ><TrendingUp
            /></IconButton>
          </div>
        </template>
        <div
          v-else
          class="flex items-center gap-x-(--bar-gap) folded:relative folded:basis-full short:relative short:basis-full"
          :class="[
            named
              ? 'folded:justify-start short:justify-start'
              : 'folded:justify-center short:justify-center',
            // With the switch on, the week's line out of sight keeps the band's height, the
            // arrows reaching past it as the gear does: Edit plan's screens are sized from the
            // bar's height (--bar-height), which must be the band's as Edit plan opens (K350).
            nameBand && 'h-(--band-name-line) min-w-0 flex-1 flex-nowrap',
          ]"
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
           on (K336), in three groups, --bar-group-gap apart (K351): the tracker's, Add tracker
           (K124) and the tracker on show's Delete tracker (K316, K318), in Edit plan only; the
           pages', Programmes and Ask (only once the API has said it answers questions, so it
           never flashes in or out); the page's own, Settings, Print, Full screen, each naming its
           key (K91), and last Profile, which opens the profile menu (K106). Unfolded, where Edit
           plan's eight don't fit beside the week, a group wraps whole onto a second row at the
           end rather than run past the window (K317; the widths are in docs/decisions.md).
           Folded, the groups share the second row, spread to its ends; at phone width without
           Print and Full screen (K160). With Tracker name as the title on they sit at the end of
           the name's line, folded on a line of their own, and on the week the tracker's group is
           laid out unseen, so their width (--bar-groups-w) is Edit plan's from the first frame; folded it isn't laid
           out at all (K360). -->
        <div
          ref="groupsEl"
          data-slot="bar-actions"
          :class="
            nameLine
              ? 'col-start-3 row-start-1 flex h-(--band-name-line) w-max items-center gap-x-(--bar-group-gap) justify-self-end folded:col-span-3 folded:col-start-1 folded:row-start-2 folded:mx-1.5 folded:h-auto folded:w-auto folded:flex-wrap folded:justify-between folded:gap-y-1.5 folded:justify-self-stretch'
              : nameBand
                ? 'ml-auto flex h-(--band-name-line) shrink-0 items-center gap-x-(--bar-group-gap) folded:mx-1.5 folded:h-auto folded:basis-[calc(100%-12px)] folded:flex-wrap folded:justify-between folded:gap-y-1.5'
                : 'flex min-w-0 flex-wrap items-stretch justify-end gap-x-(--bar-group-gap) gap-y-1 folded:basis-full folded:justify-between folded:gap-y-1.5 short:basis-full short:justify-between short:gap-y-1.5'
          "
        >
          <div
            v-if="store.configMode || nameBand"
            data-slot="bar-group"
            data-group="tracker"
            class="flex items-stretch gap-x-(--bar-gap)"
            :class="!store.configMode && 'invisible folded:hidden'"
            :inert="!store.configMode || undefined"
            :aria-hidden="store.configMode ? undefined : 'true'"
          >
            <BarAction
              :named="named"
              label="Add tracker"
              data-testid="add-tracker-button"
              @click="openNewTracker"
              ><!-- A stack of screens with one more (K362), unlike the band's bare + (Add
               exercise) right above it on a phone. --><LayersPlus
            /></BarAction>
            <!-- The tracker on show's Delete tracker ("Delete tracker, Strength", asked first), in
               Edit plan only (K316): it follows the tracker as the screens move. Not on a short
               screen, whose bar is out of sight until a week brings it down: each tracker's line
               keeps its + and More (K284). The bar's own + is the name's line's (K350). -->
            <BarAction
              v-if="here"
              :named="named"
              label="Delete tracker"
              :aria-label="`Delete tracker, ${here.name}`"
              class="short:hidden"
              :data-testid="`bar-delete-${here.id}`"
              @click="deleteHere"
              ><Trash2
            /></BarAction>
          </div>
          <div
            data-slot="bar-group"
            data-group="pages"
            class="flex items-stretch gap-x-(--bar-gap)"
          >
            <BarAction
              :named="named"
              label="Programmes"
              aria-keyshortcuts="P"
              data-testid="programmes-button"
              @click="openProgrammes"
              ><CalendarRange
            /></BarAction>
            <BarAction
              v-if="session.ask === true"
              :named="named"
              label="Ask"
              data-testid="ask-button"
              @click="openAsk"
              ><MessageCircle
            /></BarAction>
          </div>
          <div data-slot="bar-group" data-group="page" class="flex items-stretch gap-x-(--bar-gap)">
            <BarAction
              :named="named"
              label="Settings"
              aria-keyshortcuts="S"
              data-testid="settings-button"
              @click="openSettings"
              ><SlidersHorizontal
            /></BarAction>
            <!-- Printing from a phone is rare, and the bar has no room for it there. Below `sm`
               (the folded bar at phone width) Print and Full screen hide, so the six share the
               row (K160). -->
            <BarAction :named="named" label="Print…" class="max-sm:hidden" @click="print"
              ><Printer
            /></BarAction>
            <!-- Full screen (K34): left out where the browser has none, as on an iPhone, and hidden
               at phone width as Print is (K160). F still works there. -->
            <BarAction
              v-if="fullscreen.supported"
              :named="named"
              :label="fullscreen.active.value ? 'Exit full screen' : 'Full screen'"
              aria-keyshortcuts="F"
              class="max-sm:hidden"
              data-testid="fullscreen-button"
              @click="fullscreen.toggle"
              ><Minimize v-if="fullscreen.active.value" /><Maximize v-else
            /></BarAction>
            <!-- The bar shows only while someone is signed in (App.vue), so there is a user. -->
            <Menu header-caption="Signed in as" :header="session.user!">
              <template #trigger>
                <BarAction :named="named" label="Profile" data-testid="profile-button"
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

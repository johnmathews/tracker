<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRef, useId, watch } from 'vue'
import { Check, ChevronLeft, ChevronRight } from '@lucide/vue'
import { usePlannerStore } from '@/stores/planner'
import { useSessionStore } from '@/stores/session'
import { useTrackersStore } from '@/stores/trackers'
import { weekRange } from '@/lib/dates'
import { FOLDED } from '@/components/ui/side-panel'
import { MAX_TRACKER_NAME } from '@/lib/trackers'
import { ASK_HREF, NEW_TRACKER_HREF, PROGRAMMES_HREF, settingsHref } from '@/lib/routes'
import { Button } from '@/components/ui/button'
import { InlineMessage } from '@/components/ui/inline-message'
import { IconButton } from '@/components/ui/icon-button'
import { TitleField } from '@/components/ui/title-field'
import { Tooltip, TooltipGroup } from '@/components/ui/tooltip'
import { BAR_ID, barDown, fitBandName, useBarEscape } from '@/composables/barReveal'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { useFullscreen } from '@/composables/fullscreen'
import { screenInView } from '@/composables/screenSprint'
import { useTrackerLinks } from '@/composables/trackerLinks'
import { useTrackerOnShow } from '@/composables/trackerOnShow'
import { dropPointerFocus, useShortcuts } from '@/composables/shortcuts'
import { useWeekSwipe } from '@/composables/weekSwipe'
import { playNameSlide } from '@/lib/nameSlide'
import SidebarToggle from '@/components/SidebarToggle.vue'
import { focusSidebarToggle, openSidebarByKey } from '@/composables/sidebar'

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
const session = useSessionStore()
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

const trackers = useTrackersStore()

function toggleEditPlan(): void {
  store.setConfigMode(!store.configMode)
}

/**
 * Save on the line (K371): Edit plan off. Focus, if it was on Save, goes to the band's Menu, which
 * the line's swaps for.
 */
async function leaveByDone(ev: MouseEvent): Promise<void> {
  const focused = document.activeElement === ev.currentTarget
  store.setConfigMode(false)
  if (!focused) return
  await nextTick()
  focusSidebarToggle()
}

/*
 * The tracker on show (K115): the screen showing most of itself under the band or the bar,
 * followed as the screens move. Edit plan's line names it, and A adds to it. While the one named
 * has just gone from the week, the first tracker stands in.
 */
const { onShow, show } = useTrackerOnShow()
const here = computed(
  () => trackers.shown.find((t) => t.id === onShow.value) ?? trackers.shown[0] ?? null,
)
const hereLinks = useTrackerLinks(() => here.value?.id ?? null)

/* ---- The tracker's name as the title (K350, mockup 261219-name-title; everyone's, K373). ---- */

/**
 * A short screen keeps its bar, brought down by a tracker's week: it has no band to match (K284,
 * K374).
 */
const short = useMediaQuery('(orientation: landscape) and (max-height: 540px)')
/** Elsewhere the bar is laid out as the week band's line, Menu at its start (K369). */
const nameBand = computed(() => !short.value)
/** A phone, or a tablet held upright: Edit plan's Save is its tick alone (K377). */
const folded = useMediaQuery(FOLDED)
/** Edit plan's line: Menu, the tracker on show's name as its field, and Save (K370, K371). */
const nameLine = computed(() => nameBand.value && store.configMode)

/*
 * The name slides into its place as Edit plan opens and closes (K370): the band's name on the week,
 * the line's field in Edit plan, each played from where the other stood (nameSlide).
 */
function nameBox(edit: boolean): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    edit ? '[data-slot="bar-name-text"]' : '[data-slot="week-band"] [data-slot="band-name"]',
  )
}
let slideFrom: DOMRect | null = null
watch(
  () => store.configMode,
  (on) => {
    slideFrom = nameBand.value ? (nameBox(!on)?.getBoundingClientRect() ?? null) : null
  },
  { flush: 'sync' },
)
watch(
  () => store.configMode,
  (on) => {
    const from = slideFrom
    slideFrom = null
    const el = from && nameBand.value ? nameBox(on) : null
    if (from && el) playNameSlide(from, el, reducedMotion())
  },
  { flush: 'post' },
)
function reducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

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
defineExpose({
  /**
   * Names tracker `id` as the one on show, where App has just rested the page on its screen, so
   * Edit plan's line names it before the scroll event says so (back from the new tracker page,
   * K124).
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

/** Ask (K383), once the API answers questions; until then C does nothing. */
function openAsk(): boolean {
  if (session.ask !== true) return false
  location.hash = ASK_HREF
  return true
}

/** The new tracker page (K383), as the sidebar's New tracker. */
function openNewTracker(): void {
  location.hash = NEW_TRACKER_HREF
}

/** The skip link's address: the first tracker the week shows (K123). */
const firstHeading = computed(() => {
  const first = trackers.shown[0]
  return first ? `#tracker-${first.id}-heading` : '#'
})

/**
 * A (K109, K346): opens the new item page for the tracker on show, on the week and in Edit plan,
 * as the sidebar's Add does. On a short screen, which has no band (K284), that is the screen
 * showing most of itself in the window. A programme tracker has no Add (spec §9.5), so nothing
 * opens.
 */
function addHere(): boolean {
  const inView = short.value ? screenInView()?.dataset.tracker : undefined
  if (inView) show(inView)
  if (!hereLinks.addLabel.value) return false
  hereLinks.add()
  return true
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

/** M and Q (K376): the sidebar, with focus off what a press left it on, so it never comes back. */
function openByKey(): boolean {
  dropPointerFocus()
  return openSidebarByKey()
}

// The week's keys (K91): E in and out of Edit plan, Esc out of full screen and then out of Edit
// plan, F full screen, P Programmes (K178) and S Settings, as their buttons do. Print has no key
// of its own: ⌘P or Ctrl+P is the browser's, and prints the same page. A adds to the tracker on
// show, on the week and in Edit plan (K346). C opens Ask and T the new tracker page; D, the
// sidebar's (AppSidebar), asks to remove the tracker on show, and ? lists them all (App; K383).
// ← and → go to the previous and the next week (K133). M and Q open and close the sidebar; every
// other key closes an open sidebar and does its work, but for Esc, which only closes it (K376).
useShortcuts(() => ({
  arrowleft: weekBy(store.prevWeek),
  arrowright: weekBy(store.nextWeek),
  a: addHere,
  c: openAsk,
  e: toggleEditPlan,
  escape: () => {
    if (fullscreen.active.value) void fullscreen.toggle()
    else if (barDown.value) barDown.value = false
    else if (store.configMode) store.setConfigMode(false)
    else return false
  },
  f: fullscreen.supported ? () => void fullscreen.toggle() : undefined,
  m: openByKey,
  q: openByKey,
  p: openProgrammes,
  s: openSettings,
  t: openNewTracker,
}))

// On a touch screen, and with two fingers on a trackpad, a sideways swipe does what ← and → do
// (K231, K272): moving left brings in the next week, moving right the previous one. Not on a phone's strip of days (K252), which
// scrolls under the finger itself; a swipe off it does nothing there.
useWeekSwipe((way) => {
  if (store.strip) return
  if (way < 0) store.prevWeek()
  else store.nextWeek()
})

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
  week below it (K47). Since K373 it has no actions of its own: the sidebar holds them (AppSidebar,
  K369, mockup 261221-sidebar), and the bar is the week band's line (WeekHeader, K350, mockup
  261219-name-title) with nothing in the week's place. In Edit plan it holds Menu at its start
  (SidebarToggle), where the band's stood, the tracker on show's name as its field (TitleField),
  which renames it, with "View current week" after it on another week, as on the band, and the
  green Save at its end (K371), which leaves Edit plan. The name is centred in the gap between Menu
  and Save, and slides there from the band's name as Edit plan opens, and back as it closes, 240ms
  (K370, nameSlide); the bar and the page themselves don't move (editBarMotion). There are no week
  arrows and no week label there: ← and → and the swipe still move the week. The Settings and Ask
  pages have no bar (K52). Every size is a `--bar-*` size from main.css.

  "Skip to today" comes first in the tab order (F15), and "Edit plan" second, reading "Done" in
  Edit plan (K82, K91): each hidden until it has focus, then shown over the start of the bar with
  the focus ring.

  With `overlay` (the planner's screens) the bar is fixed above the top edge (Header card, Out of
  sight), and Edit plan puts it in view, sticky, the page below it. On a short screen (a phone on
  its side, K284) there is no band: each tracker's title line has its own Menu and, in Edit plan,
  its own Save (TrackerSection, K374). The bar stays out of sight there in Edit plan too, and each
  tracker's week, "Week 51 ⌄" on its line, brings it down over the screen (2A), 760px or wider
  too: the week's arrows and its label, centred, and nothing else. Keyboard focus inside the bar
  (`:focus-visible`) slides it down over the screen, so it stays reachable by Tab: it is moved out
  of view, never hidden. Focus a press leaves there (Back from Settings, then out of Edit plan by a
  press) doesn't, so the bar never stays over the band (K359).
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
    <!-- Edit plan's line (K370, K371), or, out of sight on the week and on a short screen, the
         week's arrows and its label, as the page's title (K81), centred. Unfolded, the bar is the
         week band's height and its line sits where the band's does, so the grid stays put as
         Edit plan opens. The bar's tooltips share one timer. -->
    <TooltipGroup>
      <div
        :data-slot="nameBand ? 'bar-name-line' : undefined"
        :class="
          nameLine
            ? 'grid min-h-[calc(var(--week-band)-1px)] grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-(--band-name-gap) gap-y-1.5 px-(--band-pad-x) pt-(--screen-pad-top) pb-(--week-pad-bottom)'
            : nameBand
              ? 'flex min-h-[calc(var(--week-band)-1px)] items-start gap-x-(--band-name-gap) px-(--band-pad-x) pt-(--screen-pad-top) pb-(--week-pad-bottom) folded:flex-wrap folded:gap-y-1.5'
              : 'flex min-h-[calc(var(--week-band)-1px)] items-center justify-between gap-x-4 px-(--screen-pad-x) pt-[calc(var(--screen-pad-top)-var(--week-pad-bottom))] folded:h-auto folded:min-h-0 folded:flex-wrap folded:gap-x-(--bar-gap) folded:gap-y-1.5 folded:px-3 folded:pt-2 folded:pb-2.5 short:h-auto short:min-h-0 short:flex-wrap short:gap-x-(--bar-gap) short:gap-y-1.5 short:px-3 short:pt-2 short:pb-2.5'
        "
      >
        <!-- Tracker name as the title, in Edit plan (K350): Menu where the band's stood (K369),
             then the tracker on show's name as its field, which renames it, and "View current
             week" after it on another week, centred in the gap (K370), then the green Save
             (K371). No week arrows: ← and → move the week. -->
        <template v-if="nameLine">
          <div
            data-slot="bar-start"
            class="col-start-1 row-start-1 flex h-(--band-name-line) w-max items-center justify-self-start"
          >
            <SidebarToggle place="bar" :named="named" />
          </div>
          <div
            v-if="nameTracker"
            data-slot="bar-name"
            class="relative col-start-2 row-start-1 flex h-(--band-name-line) min-w-0 items-center justify-center gap-x-(--band-name-link-gap)"
          >
            <!-- The name in the week's type, as the band's, cut with an ellipsis at the section
                 title's size (fitBandName). -->
            <div
              data-slot="bar-name-text"
              class="display min-w-0 text-(length:--fs-title) leading-[1.1] text-ink"
            >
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
          <!-- Save (K371, K377): leaves Edit plan in one press, every change saved as it was made.
               The activity modal's Save, a word where there is room, growing with the window as the
               modal's does, and its tick on a phone. -->
          <div
            data-slot="bar-end"
            class="col-start-3 row-start-1 flex h-(--band-name-line) w-max items-center justify-self-end"
          >
            <Button
              v-if="!folded && !short"
              variant="save"
              class="h-[max(46px,calc(var(--u)*41))] gap-2.5 px-[max(20px,calc(var(--u)*18))] text-[max(20px,calc(var(--u)*18))] [&_svg]:size-[max(22px,calc(var(--u)*20))]"
              aria-label="Save, leave Edit plan"
              aria-keyshortcuts="E"
              data-slot="bar-done"
              data-testid="bar-done"
              @mousedown.prevent
              @click="leaveByDone"
              ><Check :stroke-width="2.25" />Save</Button
            >
            <Tooltip v-else text="Save" :disabled="named">
              <IconButton
                label="Save, leave Edit plan"
                variant="save"
                size="week"
                :name="named ? 'Save' : undefined"
                aria-keyshortcuts="E"
                data-slot="bar-done"
                data-testid="bar-done"
                @mousedown.prevent
                @click="leaveByDone"
                ><Check
              /></IconButton>
            </Tooltip>
          </div>
        </template>
        <div
          v-else
          class="flex items-center gap-x-(--bar-gap) folded:relative folded:basis-full short:relative short:basis-full"
          :class="[
            'folded:justify-center short:justify-center',
            // Off a short screen the week's line out of sight keeps the band's height, the
            // arrows reaching past it as Menu does: Edit plan's screens are sized from the
            // bar's height (--bar-height), which must be the band's as Edit plan opens (K350).
            nameBand && 'h-(--band-name-line) min-w-0 flex-1 flex-nowrap',
          ]"
        >
          <nav
            class="flex items-center folded:flex-wrap folded:justify-center folded:gap-y-1"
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
      </div>
    </TooltipGroup>
  </header>
</template>

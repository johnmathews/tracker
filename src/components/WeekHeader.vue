<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { useEventListener, useWindowScroll } from '@vueuse/core'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { weekTitle } from '@/lib/dates'
import { screenHeadingId } from '@/lib/screens'
import { trackerTint } from '@/lib/trackers'
import { Button } from '@/components/ui/button'
import { PositionDots } from '@/components/ui/position-dots'
import { TooltipGroup } from '@/components/ui/tooltip'
import { fitBandName } from '@/composables/barReveal'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { sprintToScreen } from '@/composables/screenSprint'
import { useTrackerOnShow } from '@/composables/trackerOnShow'
import AppSidebar from '@/components/AppSidebar.vue'
import SidebarToggle from '@/components/SidebarToggle.vue'

const store = usePlannerStore()
const { y } = useWindowScroll()
/** A screen has moved under the band: it shows its hairline (K88, F1). */
const under = computed(() => y.value > 0)
/** "View current week" shows in the band: another week, in the week view (K130). */
const showButton = computed(() => store.otherWeek && !store.configMode)

/** The screen on show (K115), a tracker's or Today's (K432), whose name is the band's title. */
const { screen, show } = useTrackerOnShow()
/**
 * Names under the icons (Settings › Labs, K336): Menu shows its name under it. Off, it is an icon
 * alone, its name in a Tooltip.
 */
const named = computed(() => store.iconNames)

/* ---- The tracker's name as the title (K350, everyone's since K373). ---- */

const trackers = useTrackersStore()
/**
 * A short screen has no band (K284): each tracker's title line has its Menu (TrackerSection,
 * K374), and the band keeps only the week's h1, for a screen reader.
 */
const short = useMediaQuery('(orientation: landscape) and (max-height: 540px)')
/** The band names the tracker on show; the week is its h1 for a screen reader. */
const nameBand = computed(() => !short.value)
/** The tracker on show's name, or "Today" (K432), the band's title. */
const bandName = computed(() => trackers.screenName(screen.value) ?? '')
/** The colour of the line under it (K434); undefined for none, and on Today. */
const bandTint = computed(() => {
  const tracker = trackers.shown.find((t) => t.id === screen.value)
  return tracker && trackerTint(tracker)
})

/* ---- Where you are in the trackers (K443). ---- */

/** A phone, a tablet held upright or a narrow window: the dots go down the margin. */
const folded = useMediaQuery(
  'screen and (orientation: portrait) and (width < 1000px), screen and (width < 760px)',
)
/** A mouse or trackpad: a dot can be pressed. A finger's target would be too small. */
const mouse = useMediaQuery('(hover: hover) and (pointer: fine)')
/** Today while it shows, then each tracker. */
const places = computed(() =>
  trackers.screenIds.map((id) => ({ id, label: trackers.screenName(id) ?? '' })),
)
/** None with one screen, where there is no list to be lost in, nor in Edit plan or on a short screen. */
const showDots = computed(() => nameBand.value && !store.configMode && places.value.length > 1)

/** The band's own: one line, sticky at the top on the planner's screens, the week's h1 in it. */
const BAND =
  'pb-8 print:sr-only screen:sr-only full:not-sr-only full:sticky full:top-0 full:z-[5] full:h-(--week-band) full:border-b full:border-transparent full:bg-canvas full:pt-(--screen-pad-top) full:pb-(--week-pad-bottom) full:data-under:border-line motion-safe:full:transition-colors short:sr-only'
/**
 * The name's line (K350): from Menu, its icon on the page's margin (K381), to the far margin, in three
 * columns. The two ends share the room the name leaves equally, so it is centred in the band, but
 * each is never narrower than Menu (--band-start-w, and --band-side for the empty end, K368). A
 * name too long for the room is cut (fitBandName). Edit plan's line centres it in the gap between
 * Menu and Save instead (K370, AppNavbar).
 */
const NAME_BAND =
  'full:grid full:grid-cols-[minmax(var(--band-start-w,0px),1fr)_auto_minmax(var(--band-side),1fr)] full:items-start full:gap-x-(--band-name-gap) full:px-(--band-pad-x)'

const nameEl = useTemplateRef<HTMLElement>('nameEl')
/** The name at the title's size while it fits, else smaller, to the section title's (fitBandName). */
function fitName(): void {
  if (nameEl.value) fitBandName(nameEl.value)
}
let nameSize: ResizeObserver | undefined
watch(
  nameEl,
  (el, _, onCleanup) => {
    if (!el) return
    fitName()
    void document.fonts?.ready.then(fitName)
    if (typeof ResizeObserver === 'undefined') return
    // The name's room changes with the window and the link.
    nameSize = new ResizeObserver(fitName)
    nameSize.observe(el.parentElement!)
    onCleanup(() => nameSize?.disconnect())
  },
  { flush: 'post' },
)
watch([bandName, () => store.otherWeek, named], fitName, { flush: 'post' })
/*
 * The start's room (K358): --band-start-w, Menu's width, which the empty end keeps too
 * (--band-side in main.css), so the name stays centred on the page while there is room (K365).
 */
const bandStart = useTemplateRef<HTMLElement>('bandStart')
function measureStart(): void {
  const band = bandEl.value
  const start = bandStart.value?.offsetWidth ?? 0
  if (band && start > 0) band.style.setProperty('--band-start-w', `${start}px`)
}
let startSize: ResizeObserver | undefined
watch(
  bandStart,
  (el, _, onCleanup) => {
    measureStart()
    if (!el || typeof ResizeObserver === 'undefined') return
    startSize = new ResizeObserver(measureStart)
    startSize.observe(el)
    onCleanup(() => startSize?.disconnect())
  },
  { flush: 'post' },
)

/**
 * Focus coming into the band by Tab: Chrome scrolls a pinned (sticky) box's control into view
 * where the box would be in the flow, before the focus event, which took the page back towards
 * the first screen. The band is always in view, so the page goes back to where it was as Tab was
 * pressed, before anything is drawn. Only a Tab's own move: the app's focus there scrolls nothing
 * (preventScroll), and may follow a scroll of its own (App, K104, K291).
 */
let tabFrom: number | null = null
useEventListener(
  document,
  'keydown',
  (ev: KeyboardEvent) => {
    if (ev.key !== 'Tab') return
    tabFrom = window.scrollY
    setTimeout(() => (tabFrom = null))
  },
  { capture: true },
)
function keepPlace(): void {
  if (tabFrom !== null && window.scrollY !== tabFrom)
    window.scrollTo({ top: tabFrom, behavior: 'instant' })
}

const bandEl = useTemplateRef<HTMLElement>('bandEl')

defineExpose({
  /**
   * Names tracker `id` as the one on show, where App has just rested the page on its screen, so
   * the band names it before the scroll event says so (focus back from the new item page and the
   * Work page, K104, K291).
   */
  show,
})
</script>

<!--
  The page's one h1: the week, as the Header writes it ("19–25 October"), or its number ("Week
  46"; K131), with the dates for a screen reader. On the planner's screens it is the page's title,
  fixed at the top centre while the trackers' screens move under it (K86, K88): the title serif at
  --fs-title in ink, on the canvas, with a hairline in `line` once a screen is under it. In Edit
  plan the bar has the week (K81) and on a short screen there is no room, so there it is only for
  a screen reader. On paper too: each section prints on a page of its own, with the week over it
  (SectionHeader, K97).

  While another week is on screen, "View current week" follows the title, the two centred together
  (K130); in a rolling window (K243) it says "View today" and the title is "Last 7 days" or "Last 14
  days" on today's window, the window's dates on another (K246). It shows only on the planner's screens, never on a short one or on paper, so it is
  never focusable out of sight. Folded, it sits under the title as a quiet link (K235): 15px in
  ink-secondary, underlined, no frame, on a 24px line, its target 44px tall; the band is a line
  taller while it shows (main.css, the week band).

  The band is one line (K350, mockup 261219-name-title, everyone's since K373): Menu alone at its
  start (K368, mockup 261221-sidebar), which opens the sidebar with Add, Edit plan and every action
  (AppSidebar, K369), and nothing at its end. The band's title is the tracker on show's name
  (`band-name`) in the week's type, centred in the band. There is no week line: the h1 stays the
  week, for a screen reader only, and "View current week" follows the name as a quiet link, the
  two centred together (K130), on a laptop too. The line is three columns: the ends share the
  room the name leaves, neither narrower than Menu (--band-side), so the name is centred on the
  page (K365). Edit plan's bar draws the same line with Menu, the name as its field, centred in
  the gap, and Save (K370, K371); the name slides between the two places (AppNavbar). A long
  name drops a size at a time to the section title's size (--fs-section), then is cut with an
  ellipsis (fitBandName), the whole name in its tooltip. Folded, the band keeps its height on
  another week. A short screen has no band (K284): each tracker's title line starts with its own
  Menu (TrackerSection, K374), and the band keeps the h1 alone, for a screen reader. Menu is
  positioned in the band, which keeps its height (--week-band). The band is the one thing pinned
  along the window's top edge (K233), so iOS Safari fills the status bar with its canvas. A press
  doesn't focus Menu: on a touch screen the band is the scroll's top padding, so a focused control
  in it scrolled the page (K100).
-->
<template>
  <div
    ref="bandEl"
    data-slot="week-band"
    :data-under="under || undefined"
    @focusin="keepPlace"
    :data-other-week="showButton || undefined"
    :data-name-title="nameBand ? '' : undefined"
    :class="[BAND, nameBand ? NAME_BAND : '']"
  >
    <!-- One line, Menu at its start, which opens the sidebar with Add, Edit plan and every action
         (K368, K369), then the tracker on show's name and, on another week, "View current week"
         after it. The week is the h1, for a screen reader. -->
    <h1 data-slot="week-band-title" class="sr-only">
      {{ store.label
      }}<span v-if="store.numberedWeek">, {{ weekTitle(store.numberedWeek, store.now) }}</span>
    </h1>
    <template v-if="nameBand">
      <TooltipGroup>
        <div
          v-if="!store.configMode"
          ref="bandStart"
          data-slot="band-start"
          class="col-start-1 row-start-1 hidden h-(--band-name-line) w-max items-center justify-self-start full:flex"
          data-noprint
        >
          <SidebarToggle place="band" :named="named" />
        </div>
        <div
          data-slot="band-title"
          class="col-start-2 row-start-1 flex h-(--band-name-line) min-w-0 items-center justify-center gap-x-(--band-name-link-gap)"
        >
          <!-- The name in the week's type, its padding keeping the tails of g and y in sight,
               above as below so its middle stays the line's; cut with an ellipsis at the section
               title's size, the whole name in its tooltip. Under it, the tracker's colour (K434).
               The h2 of its screen names it for a screen reader. -->
          <p
            ref="nameEl"
            aria-hidden="true"
            data-slot="band-name"
            data-testid="band-name"
            :title="bandName"
            :style="{ '--tracker': bandTint }"
            class="tint-line display -my-[0.2em] min-w-0 truncate py-[0.2em] text-(length:--fs-title) leading-[1.1] text-ink"
          >
            {{ bandName }}
          </p>
          <Button
            v-if="showButton"
            variant="quiet"
            class="relative h-auto shrink-0 px-0 py-2.5 text-(length:--band-name-link) leading-[1.3] font-normal text-ink-secondary underline underline-offset-[3px] before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-[''] hover:text-ink hover:not-disabled:bg-transparent short:hidden"
            data-testid="band-this-week-button"
            data-noprint
            @click="store.thisWeek"
            >{{ store.nowLabel }}</Button
          >
        </div>
        <!-- The end holds nothing: Work and Edit's menu went to the sidebar (K368, K369). Its
             column keeps Menu's width, so the name stays centred (main.css, --band-side). -->
      </TooltipGroup>
    </template>
    <!-- After the name, so the next Tab from it: under the name, or down the left margin folded. -->
    <PositionDots
      v-if="showDots"
      label="Trackers"
      :items="places"
      :current="screen"
      :direction="folded ? 'column' : 'row'"
      :pressable="mouse && !folded"
      :class="
        folded
          ? 'fixed top-1/2 left-0 w-(--screen-pad-x) -translate-y-1/2'
          : 'absolute top-[calc(100%+var(--week-dots-under))] left-1/2 -translate-1/2'
      "
      @go="sprintToScreen(screenHeadingId($event))"
    />
    <!-- The sidebar Menu opens, here, on Edit plan's line (K369) and on a short screen's title
         lines (K374). -->
    <AppSidebar />
  </div>
</template>

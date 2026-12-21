<script setup lang="ts">
import { computed, nextTick, onMounted, useTemplateRef, watch } from 'vue'
import { useEventListener, useWindowScroll } from '@vueuse/core'
import { Plus, Settings, TrendingUp } from '@lucide/vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { weekTitle } from '@/lib/dates'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip, TooltipGroup } from '@/components/ui/tooltip'
import { fitBandName, focusEditToggle } from '@/composables/barReveal'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { useTrackerOnShow } from '@/composables/trackerOnShow'
import { useTrackerLinks } from '@/composables/trackerLinks'

const store = usePlannerStore()
const { y } = useWindowScroll()
/** A screen has moved under the band: it shows its hairline (K88, F1). */
const under = computed(() => y.value > 0)
/** "View current week" shows in the band: another week, in the week view (K130). */
const showButton = computed(() => store.otherWeek && !store.configMode)

/**
 * The edit toggle (1A): Edit plan on. Focus, if it was on the toggle, goes to the bar's, pressed
 * in the same place (2A).
 */
async function openEditPlan(ev: MouseEvent): Promise<void> {
  const focused = document.activeElement === ev.currentTarget
  store.setConfigMode(true)
  if (!focused) return
  await nextTick()
  focusEditToggle(true)
}

/** The tracker on show (K115), whose Add and Work are on the band (W2, W7), followed as it moves. */
const { onShow, show } = useTrackerOnShow()
const links = useTrackerLinks(() => onShow.value)
/**
 * Names under the icons (Settings › Labs, K336): the toggle, Add and Work show their names under
 * them ("Edit plan", "Add exercise", "Work"). Off, each is an icon alone, its name in a Tooltip.
 */
const named = computed(() => store.iconNames)

/* ---- Tracker name as the title (Settings › Labs, K350, mockup 261219-name-title). ---- */

const trackers = useTrackersStore()
/** A short screen has no band (K284): the switch changes nothing there. */
const short = useMediaQuery('(orientation: landscape) and (max-height: 540px)')
/** The band names the tracker on show, after +; the week is its h1 for a screen reader. */
const nameBand = computed(() => store.nameTitle && !short.value)
/** The tracker on show's name, the band's title with the switch on. */
const bandName = computed(() => trackers.shown.find((t) => t.id === onShow.value)?.name ?? '')
/** The band's own: one line, sticky at the top on the planner's screens, the week's h1 in it. */
const BAND =
  'pb-8 print:sr-only screen:sr-only full:not-sr-only full:sticky full:top-0 full:z-[5] full:h-(--week-band) full:border-b full:border-transparent full:bg-canvas full:pt-(--screen-pad-top) full:pb-(--week-pad-bottom) full:data-under:border-line motion-safe:full:transition-colors short:sr-only'
/** The week centred (K86), or folded over "View current week" (K235). */
const WEEK_BAND =
  'full:flex full:items-center full:justify-center full:px-(--screen-pad-x) full:text-center folded:flex-col folded:gap-y-(--this-week-under)'
/**
 * The name's line (K350): from the toggle's edge, on the margin less 10px, to Work's, in three
 * columns. The two ends share the room the name leaves equally, so it is centred in the band, but
 * each is never narrower than what it holds: the start the toggle and + (--band-start-w), the end
 * Work (--band-side). A name too long to centre between equal ends takes the narrower end's spare
 * room, clear of both, as near the centre as it can be (K358). Edit plan's line keeps the groups'
 * room at its end, so there the name steps over towards the start where they need it (K365).
 */
const NAME_BAND =
  'full:grid full:grid-cols-[minmax(var(--band-start-w,0px),1fr)_auto_minmax(var(--band-side),1fr)] full:items-start full:gap-x-(--band-name-gap) full:px-[calc(var(--screen-pad-x)-10px)]'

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
 * The ends' room, each its own (K358): --band-start-w the toggle and +, --band-end-w Work, the
 * end's least width (--band-side in main.css), so the name stays centred on the page while there
 * is room (K365).
 */
const bandStart = useTemplateRef<HTMLElement>('bandStart')
const bandEnd = useTemplateRef<HTMLElement>('bandEnd')
function measureEnds(): void {
  const band = bandEl.value
  if (!band) return
  const start = bandStart.value?.offsetWidth ?? 0
  const end = bandEnd.value?.offsetWidth ?? 0
  if (start > 0) band.style.setProperty('--band-start-w', `${start}px`)
  if (end > 0) band.style.setProperty('--band-end-w', `${end}px`)
}
let endsSize: ResizeObserver | undefined
watch(
  [bandStart, bandEnd],
  (els, _, onCleanup) => {
    measureEnds()
    if (typeof ResizeObserver === 'undefined') return
    endsSize = new ResizeObserver(measureEnds)
    for (const el of els) if (el) endsSize.observe(el)
    onCleanup(() => endsSize?.disconnect())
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

const titleRow = useTemplateRef<HTMLElement>('titleRow')
const titleEl = useTemplateRef<HTMLElement>('titleEl')
const startEnd = useTemplateRef<HTMLElement>('startEnd')
const bandEl = useTemplateRef<HTMLElement>('bandEl')
/**
 * Folded, with names under the icons (K336), the ends are wider than main.css's room for them:
 * the room is measured, from the row's edges to the ends' far sides and 4px more, and set on the
 * row, which the title's grid and fitTitle read. Without names, main.css's room holds.
 */
function placeEnds(row: HTMLElement): void {
  row.style.removeProperty('--band-ends-start')
  row.style.removeProperty('--band-ends-end')
  if (!named.value) return
  const box = row.getBoundingClientRect()
  const start = startEnd.value?.getBoundingClientRect()
  const work = bandEl.value?.querySelector('[data-slot="band-work"]')?.getBoundingClientRect()
  if (start && start.width > 0)
    row.style.setProperty('--band-ends-start', `${Math.ceil(start.right - box.left) + 4}px`)
  if (work && work.width > 0)
    row.style.setProperty('--band-ends-end', `${Math.ceil(box.right - work.left) + 4}px`)
}
/**
 * Folded, a week too long for the room between the toggle and the icons (last year's, "22–28
 * September 2025", or the new year's, "28 Dec – 3 Jan 2027") a size smaller, just enough to fit:
 * the row's width less its two ends', over the title's own width, measured again until it fits.
 * A week that fits keeps the title's size (K130); elsewhere the row is the band's own and nothing
 * changes.
 */
function fitTitle(): void {
  const row = titleRow.value
  const h1 = titleEl.value
  if (!row || !h1) return
  h1.style.removeProperty('font-size')
  const css = getComputedStyle(row)
  if (css.display !== 'grid') {
    row.style.removeProperty('--band-ends-start')
    row.style.removeProperty('--band-ends-end')
    return
  }
  placeEnds(row)
  const room =
    row.clientWidth -
    parseFloat(css.getPropertyValue('--band-ends-start')) -
    parseFloat(css.getPropertyValue('--band-ends-end'))
  // Out of sight (Edit plan, a short screen), the band has no room to measure.
  if (room <= 0) return
  // Text doesn't always narrow in proportion to its size (Linux hints glyphs to whole pixels), so
  // the size is scaled by the room over the width, then measured again, until it fits.
  for (let pass = 0; pass < 4; pass++) {
    const width = h1.getBoundingClientRect().width
    if (width <= room) return
    const size = parseFloat(getComputedStyle(h1).fontSize)
    h1.style.fontSize = `${Math.floor(((size * room) / width) * 100) / 100}px`
  }
}
onMounted(() => {
  fitTitle()
  void document.fonts?.ready.then(fitTitle)
})
useEventListener(window, 'resize', fitTitle, { passive: true })
// A new week, the band back in sight from Edit plan, or names on the ends that came or went.
watch(
  [
    () => store.label,
    () => store.configMode,
    named,
    () => links.addName.value,
    () => links.work.value?.name,
  ],
  fitTitle,
  { flush: 'post' },
)

defineExpose({
  /**
   * Names tracker `id` as the one on show, where App has just rested the page on its screen, so
   * the band's icons are its before the scroll event says so (focus back from the new item page
   * and the Work page, K104, K291).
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

  The edit toggle (1A) sits at the band's left end, level with the title, which stays centred: an
  IconButton, "Edit plan", Lucide's settings (the gear, K337) at the week's size (W7, Q2 A: 30px in a 48px target
  on a laptop, 26px in 44px on a phone) in ink-secondary, its left edge on the margin less 10px so
  the icon lines up with the page. Add, a
  plus that opens the new item page for the tracker on show, sits beside it (W7, Q1 A: the two
  that change the plan together). They are positioned over the band, so the band keeps its height
  (--week-band). Only on the week: in Edit plan the bar starts with the toggle, pressed though drawn
  as here (AppNavbar, 2A, K315), and has Add for the tracker on show; on a short screen, which has no band, each
  tracker's title line starts with both (TrackerSection). The band is the one thing pinned along
  the window's top edge (K233), so iOS Safari fills the status bar with its canvas: anything pinned
  there on its own, narrower than the window, kept Safari from doing so, and the screens showed
  through behind the status bar. The icons lie inside the band, so that holds. A press doesn't
  focus them: on a touch screen the band is the scroll's top padding, so a focused control in it
  scrolled the page up, onto the copy of the last screen above the first and round to it (K100).

  At the right end, alone (W7, Q1 A): the tracker on show's Work, Lucide's trending-up, a link to
  its Work page or a programme's overview, the same size and colour as the toggle, its right edge
  on the margin less 10px. The icons follow the tracker as the screens move; a food tracker has no Work and a
  programme tracker no Add (useTrackerLinks). Tab to any of them leaves the page where it is. A
  short screen has no band: each tracker's title line has its own (TrackerSection).

  Each of the three has its name in a Tooltip, the band's tooltips on one timer (K336): "Edit
  plan", "Add exercise" (the kind's words), and "Work", or "Programme" on a programme's tracker.
  With Names under the icons on (Settings › Labs), each shows that name under its icon instead,
  in its ink-secondary, and has no Tooltip.

  With Settings › Labs › Tracker name as the title on (K350, mockup 261219-name-title, centred
  at John's word), the band is one line, the toggle and + at its start as above, Work at its end,
  and its title the tracker on show's name (`band-name`) in the week's type, centred in the band
  as the week is with the switch off. There is no week line: the h1 stays the week, for a screen
  reader only, and "View current week" follows the name as a quiet link, the two centred together
  (K130), on a laptop too. The line is three columns: the ends share the room the name leaves,
  never narrower than the toggle and + or, at the end, Work (--band-side), so the name is centred
  on the page (K365). Edit plan's bar draws the same line with the gear pressed and the name as
  its field, its end Edit plan's three groups of actions (K351); where they leave no room to
  centre the name, it steps over towards the start there, and back on the week. A long
  name drops a size at a time to the section title's size (--fs-section), then is cut with an
  ellipsis (fitBandName), the whole name in its tooltip; one too long to centre between equal
  ends keeps clear of both, as near the centre as it can be. Folded, the ends are the toggle and
  + and Work, since Edit plan's groups take a line of their own under it, and the band keeps its
  height on another week. On a short screen nothing changes: there is no band (K284).
-->
<template>
  <div
    ref="bandEl"
    data-slot="week-band"
    :data-under="under || undefined"
    @focusin="keepPlace"
    :data-other-week="showButton || undefined"
    :data-name-title="nameBand ? '' : undefined"
    :class="[BAND, nameBand ? NAME_BAND : WEEK_BAND]"
  >
    <!-- Tracker name as the title (K350): one line, the toggle and + at its start, then the
         tracker on show's name and, on another week, "View current week" after it; at its end
         Work, in the room Edit plan's groups take (--bar-groups-w), so Edit plan's bar, the same
         line with the gear pressed and the name its field, changes only that end. The week is
         the h1, for a screen reader. -->
    <template v-if="nameBand">
      <h1 data-slot="week-band-title" class="sr-only">
        {{ store.label
        }}<span v-if="store.numberedWeek">, {{ weekTitle(store.numberedWeek, store.now) }}</span>
      </h1>
      <TooltipGroup>
        <div
          v-if="!store.configMode"
          ref="bandStart"
          data-slot="band-start"
          class="col-start-1 row-start-1 hidden h-(--band-name-line) w-max items-center justify-self-start full:flex"
          data-noprint
        >
          <Tooltip text="Edit plan" :disabled="named">
            <IconButton
              label="Edit plan"
              size="week"
              :name="named ? 'Edit plan' : undefined"
              aria-pressed="false"
              aria-keyshortcuts="E"
              class="text-ink-secondary hover:text-ink"
              data-slot="edit-toggle"
              data-place="band"
              data-testid="band-edit-toggle"
              @mousedown.prevent
              @click="openEditPlan"
              ><Settings
            /></IconButton>
          </Tooltip>
          <Tooltip v-if="links.addLabel.value" :text="links.addName.value!" :disabled="named">
            <IconButton
              :label="links.addLabel.value"
              size="week"
              :name="named ? links.addName.value! : undefined"
              class="text-ink-secondary hover:text-ink"
              data-slot="band-add"
              data-add
              aria-keyshortcuts="A"
              :data-testid="`band-add-${onShow}`"
              @mousedown.prevent
              @click="links.add"
              ><Plus
            /></IconButton>
          </Tooltip>
        </div>
        <div
          data-slot="band-title"
          class="col-start-2 row-start-1 flex h-(--band-name-line) min-w-0 items-center justify-center gap-x-(--band-name-link-gap)"
        >
          <!-- The name in the week's type; cut with an ellipsis at the section title's size, the
               whole name in its tooltip. The h2 of its screen names it for a screen reader. -->
          <p
            ref="nameEl"
            aria-hidden="true"
            data-slot="band-name"
            data-testid="band-name"
            :title="bandName"
            class="display min-w-0 truncate text-(length:--fs-title) leading-[1.1] text-ink"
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
        <div
          v-if="!store.configMode"
          ref="bandEnd"
          data-slot="band-end"
          class="col-start-3 row-start-1 hidden h-(--band-name-line) w-max items-center justify-self-end full:flex"
          data-noprint
        >
          <Tooltip v-if="links.work.value" :text="links.work.value.name" :disabled="named">
            <IconButton
              :href="links.work.value.href"
              :label="links.work.value.label"
              size="week"
              :name="named ? links.work.value.name : undefined"
              class="text-ink-secondary hover:text-ink"
              data-slot="band-work"
              :data-testid="`work-link-${onShow}`"
              @mousedown.prevent
              ><TrendingUp
            /></IconButton>
          </Tooltip>
        </div>
      </TooltipGroup>
    </template>
    <template v-else>
      <!-- The edit toggle, then Add beside it, at the band's left end (W7, Q1 A), level with the
         title's line (its middle 0.55 of the title's size under the band's top padding), whether
         or not "View current week" adds a line under it. The toggle's left edge on the margin
         less 10px, so its icon lines up with the page. -->
      <TooltipGroup>
        <div
          v-if="!store.configMode"
          ref="startEnd"
          class="absolute top-[calc(var(--screen-pad-top)+var(--fs-title)*0.55)] left-[calc(var(--screen-pad-x)-10px)] hidden -translate-y-1/2 items-center full:flex short:hidden"
          data-noprint
        >
          <Tooltip text="Edit plan" :disabled="named">
            <IconButton
              label="Edit plan"
              size="week"
              :name="named ? 'Edit plan' : undefined"
              aria-pressed="false"
              aria-keyshortcuts="E"
              class="text-ink-secondary hover:text-ink"
              data-slot="edit-toggle"
              data-place="band"
              data-testid="band-edit-toggle"
              @mousedown.prevent
              @click="openEditPlan"
              ><Settings
            /></IconButton>
          </Tooltip>
          <Tooltip v-if="links.addLabel.value" :text="links.addName.value!" :disabled="named">
            <IconButton
              :label="links.addLabel.value"
              size="week"
              :name="named ? links.addName.value! : undefined"
              class="text-ink-secondary hover:text-ink"
              data-slot="band-add"
              data-add
              aria-keyshortcuts="A"
              :data-testid="`band-add-${onShow}`"
              @mousedown.prevent
              @click="links.add"
              ><Plus
            /></IconButton>
          </Tooltip>
        </div>
        <!-- Work for the tracker on show, alone at the right end, its right edge on the margin less
           10px (W7, Q1 A). -->
        <Tooltip
          v-if="!store.configMode && links.work.value"
          :text="links.work.value.name"
          :disabled="named"
        >
          <IconButton
            :href="links.work.value.href"
            :label="links.work.value.label"
            size="week"
            :name="named ? links.work.value.name : undefined"
            class="absolute top-[calc(var(--screen-pad-top)+var(--fs-title)*0.55)] right-[calc(var(--screen-pad-x)-10px)] hidden -translate-y-1/2 text-ink-secondary hover:text-ink full:inline-flex short:hidden"
            data-slot="band-work"
            :data-testid="`work-link-${onShow}`"
            data-noprint
            @mousedown.prevent
            ><TrendingUp
          /></IconButton>
        </Tooltip>
      </TooltipGroup>
      <!-- Folded, the title's row keeps clear of the toggle and the icons: centred while it fits
         between them, else moved over from the icons' side ("21–27 September"), and a week
         longer still a size smaller (fitTitle), so it never runs under them. Its line keeps the
         title's height, so nothing else moves. Elsewhere the row is the band's own. -->
      <div
        ref="titleRow"
        class="contents folded:grid folded:w-full folded:grid-cols-[minmax(var(--band-ends-start),1fr)_auto_minmax(var(--band-ends-end),1fr)]"
      >
        <h1
          ref="titleEl"
          data-slot="week-band-title"
          class="display whitespace-nowrap text-ink full:text-(length:--fs-title) full:leading-[1.1] folded:col-start-2 folded:leading-[calc(var(--fs-title)*1.1)]"
        >
          {{ store.label
          }}<span v-if="store.numberedWeek" class="sr-only"
            >, {{ weekTitle(store.numberedWeek, store.now) }}</span
          >
        </h1>
      </div>
      <Button
        v-if="showButton"
        class="relative hidden h-(--this-week-h) px-(--this-week-pad-x) text-(length:--this-week-text) full:ml-(--this-week-gap) full:inline-flex folded:ml-0 folded:h-(--band-link-h) folded:border-transparent folded:px-2 folded:text-(length:--band-link-text) folded:text-ink-secondary folded:underline folded:underline-offset-[3px] folded:before:absolute folded:before:inset-x-0 folded:before:top-1/2 folded:before:h-11 folded:before:-translate-y-1/2 folded:before:content-[''] short:hidden"
        data-testid="band-this-week-button"
        data-noprint
        @click="store.thisWeek"
        >{{ store.nowLabel }}</Button
      >
    </template>
  </div>
</template>

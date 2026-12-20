<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import {
  ChevronDown,
  ChevronUp,
  Ellipsis,
  Minus,
  Plus,
  Settings,
  Trash2,
  TrendingUp,
} from '@lucide/vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { useDetailsStore } from '@/stores/details'
import { useProgrammesStore } from '@/stores/programmes'
import { useSyncStore } from '@/stores/sync'
import { useDeleteTracker } from '@/composables/deleteTracker'
import { focusOnScreen, sprintToScreen } from '@/composables/screenSprint'
import { BAR_ID, barDown } from '@/composables/barReveal'
import { dayMonth } from '@/lib/dates'
import { isRecovery, metDays as daysMet } from '@/lib/tracker'
import { MAX_DAILY_PICK, MIN_DAILY_PICK, type Mark } from '@/lib/storage'
import { MAX_TRACKER_NAME, type TrackerInfo } from '@/lib/trackers'
import { TRACKER_TYPES, changedDetails, type ChipText, type Item } from '@/lib/trackerTypes'
import { planChanges } from '@/lib/plans'
import { durationText } from '@/lib/words'
import type { Exercise } from '@/lib/storage'
import { EMPTY_ADD, SCREEN, SCREEN_GRID, addIn } from '@/lib/screens'
import { viewRowStyle } from '@/lib/viewRows'
import { newItemHref } from '@/lib/routes'
import { useTrackerLinks } from '@/composables/trackerLinks'
import { useTightList } from '@/composables/tightList'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { FOLDED } from '@/components/ui/side-panel'
import { dayText, reasonText, weekOf } from '@/lib/programmes'
import type { Press, Tracked } from '@/lib/tracker'
import { SectionHeader } from '@/components/ui/section-header'
import { IconButton } from '@/components/ui/icon-button'
import { InlineMessage } from '@/components/ui/inline-message'
import { TitleField } from '@/components/ui/title-field'
import { Stepper } from '@/components/ui/stepper'
import { Menu, MenuItem } from '@/components/ui/menu'
import TrackerGrid from '@/components/TrackerGrid.vue'
import type { PausedLine } from '@/components/TrackerRow.vue'

const props = defineProps<{
  /** The tracker this screen shows (K123). */
  tracker: TrackerInfo
  /** The tracker shown before it in the week, for the arrow back; null on the first screen. */
  prev: TrackerInfo | null
  /** The tracker shown after it, for the arrow on; null on the last screen. */
  next: TrackerInfo | null
}>()

const planner = usePlannerStore()
const trackers = useTrackersStore()
const details = useDetailsStore()
const sync = useSyncStore()
const programmes = useProgrammesStore()

const id = computed(() => props.tracker.id)
/** The tracker's kind: its words, chips and marks (src/lib/trackerTypes.ts). */
const type = computed(() => TRACKER_TYPES[props.tracker.kind])
const first = computed(() => props.prev === null)

/** The heading's id, which the section, the arrows and the skip link point at. */
function headingId(t: TrackerInfo): string {
  return `tracker-${t.id}-heading`
}

/* ---- The week: marks, notes and the daily target (K30, K56, K57). ---- */

/** Items a day, set on the title line in Edit plan (K56); null for a kind with none (cardio). */
const dailyTarget = computed(() => trackers.dailyTarget(id.value))
const dayTarget = computed({
  get: () => dailyTarget.value!,
  set: (value: number) => trackers.setDailyTarget(id.value, value),
})
/*
 * Each column is a day of its own week (`Day.week`, `Day.index`): the week's seven, or a rolling
 * window's 7 or 14 across two or three weeks (K243). Every read and every press goes to the day's
 * own week, so a press on last Saturday marks last week.
 */

/** The grid's rows: every item the days' weeks plan (K244), the latest week's first. */
const items = computed(() => trackers.windowItems(id.value, planner.weeks))

/**
 * The days whose marked items reach the daily target (K30, K57): their names turn green,
 * underlined (K60). None for a kind without a target, or while Daily goal is off (K85). Each day
 * counts its own week's items.
 */
const metDays = computed(() => {
  const target = dailyTarget.value
  if (!planner.dailyGoal || target === null) return planner.days.map(() => false)
  const byWeek = new Map(
    planner.weeks.map((w) => [w, daysMet(trackers.dayCounts(id.value, w), target)]),
  )
  return planner.days.map((d) => byWeek.get(d.week)![d.index]!)
})

function marksFor(item: string): (Mark | null)[] {
  return planner.days.map((d) => trackers.markOf(id.value, item, d.index, d.week))
}

/** The sets counted on each day of an item (K198), Monday first; 0 for none. */
function countsFor(item: string): number[] {
  return planner.days.map((d) => trackers.countOf(id.value, item, d.index, d.week))
}

/** Whether each day's week plans the item (K244): a rolling window's only, else every day. */
function plannedFor(item: Tracked): boolean[] {
  return planner.days.map((d) => trackers.plannedIn(id.value, item.id, d.week))
}

/**
 * Each column's items as they stand on its day, by id: the day's own week and its day values, so a
 * change from a day of the week, and each week of a rolling window, read right (F13).
 */
const columnItems = computed(() =>
  planner.days.map(
    (d) => new Map(trackers.dayItemsOf(id.value, d.index, d.week).map((it) => [it.id, it])),
  ),
)

/** An item's sets on each column's day, which that day's count reads against: "1 of 2 sets" (K198). */
function setsFor(item: Tracked): number[] {
  return columnItems.value.map(
    (on) => (on.get(item.id) as { sets?: number } | undefined)?.sets ?? 0,
  )
}

/** Whether an item is a run on each column's day, whose counted days are days of recovery (K240). */
function recoveryFor(item: Tracked): boolean[] {
  return columnItems.value.map((on) =>
    isRecovery(type.value.id, on.get(item.id) as Item | undefined),
  )
}

/** Each week on show's changes in its plan (K287), by item: none for a week the same every day. */
const weekChanges = computed(
  () =>
    new Map(
      planner.weeks.map((w) => [
        w,
        planChanges(trackers.itemsOf(id.value, w), trackers.daysOf(id.value, w)),
      ]),
    ),
)

/** The week whose plan a row's chips read: the latest on show that plans the item. */
function rowWeek(item: Tracked): string {
  const weeks = [...planner.weeks].reverse()
  return weeks.find((w) => trackers.plannedIn(id.value, item.id, w)) ?? planner.weekKey
}

/**
 * The chips under a row's name: the kind's, or in a week whose plan changed on a day, the change
 * (K287), "2 × 12 → 15 from Wed", against the day before the last change of a chip's field.
 */
function detailsFor(item: Tracked): ChipText[] {
  const week = rowWeek(item)
  const changes = (weekChanges.value.get(week)?.[item.id] ?? []).filter((c) => c.field !== 'target')
  if (!changes.length) return type.value.details(item)
  const from = Math.max(...changes.map((c) => c.from))
  const find = (items: readonly Tracked[]) => items.find((it) => it.id === item.id)
  const before = find(trackers.dayItemsOf(id.value, from - 1, week))
  const after = find(trackers.itemsOf(id.value, week))
  if (!before || !after) return type.value.details(item)
  return changedDetails(type.value.id, before, after, from)
}

/**
 * An item's amount on each column's day, in a week whose reps, steps or time changed on a day
 * (K287): "12 reps", which a counted day's name says after its sets. None otherwise.
 */
function amountsFor(item: Tracked): (string | undefined)[] | undefined {
  const amounts = planner.days.map((d, i) => {
    const changed = weekChanges.value.get(d.week)?.[item.id] ?? []
    if (!changed.some((c) => c.field === 'reps' || c.field === 'duration')) return undefined
    const it = columnItems.value[i]!.get(item.id) as Exercise | undefined
    if (!it || it.measure === 'run') return undefined
    if (it.duration) return durationText(it.duration)
    return it.reps ? `${it.reps} ${it.measure === 'steps' ? 'steps' : 'reps'}` : undefined
  })
  return amounts.some((a) => a !== undefined) ? amounts : undefined
}

/** A press on a column: the day's own week, at its place in that week. */
function toggle(item: string, column: number, press: Press = 'add'): void {
  const d = planner.days[column]!
  trackers.toggle(id.value, item, d.index, press, d.week)
}

/** Each day's rest flag (K218), from its own week: the grid shows each as rest, with the band. */
const restDays = computed(() => {
  const byWeek = new Map(planner.weeks.map((w) => [w, trackers.restDays(id.value, w)]))
  return planner.days.map((d) => byWeek.get(d.week)![d.index]!)
})

/**
 * A press on a day's name: the day becomes a rest day, or stops being one (K218, K223). The grid
 * sends none for a programme's locked day (`lockedDays`), as its boxes send no press (K220); a
 * future day can be set.
 */
function toggleRest(column: number): void {
  const d = planner.days[column]!
  trackers.toggleRest(id.value, d.index, d.week)
}

/**
 * An item's notes on show in the week, from its details for the week on screen (D2): '' for notes
 * hidden from the week (K335), so they take no line.
 */
function noteFor(item: { id: string }): string {
  if (details.notesHiddenOf(id.value, item.id, planner.weekKey)) return ''
  return details.notesOf(id.value, item.id, planner.weekKey)
}

/** An item's notes when they are hidden from the week on screen (K335), '' while they show. */
function hiddenNoteFor(item: { id: string }): string {
  if (!details.notesHiddenOf(id.value, item.id, planner.weekKey)) return ''
  return details.notesOf(id.value, item.id, planner.weekKey)
}

/* ---- A programme tracker (PlannerScreen card's programme screen, K146, spec §9.5). ---- */

/** The run as `/api/state` lists it, or null on an ordinary tracker. */
const summary = computed(() => sync.runs[id.value] ?? null)
// The run's grid holds each week's paused activities and programme weeks (P4): read it, and again
// whenever the state lists a newer run.
watch(
  () => summary.value?.rev,
  (rev) => {
    if (rev !== undefined) void programmes.ensureRun(id.value)
  },
  { immediate: true },
)
/** The week on screen in the run's grid, once it has loaded. */
const runWeek = computed(() => {
  const run = programmes.byTracker[id.value]
  return run && summary.value ? weekOf(run.grid, planner.weekKey) : null
})
/**
 * Work and Add at the end of the title line on a short screen, which has no band (W2): the band's
 * own for this tracker (useTrackerLinks), a programme's Work named for its week and opening its
 * overview, no Work for a food tracker and no Add for a programme.
 */
const links = useTrackerLinks(() => id.value)
/**
 * A list taller than the window tightens (3A): the screen carries `data-tight` while its list, at
 * today's sizes, ends below the window under the band, and main.css shortens its rows.
 */
useTightList(useTemplateRef<HTMLElement>('screen'))
/** The days locked by the server's today (spec §8); none on an ordinary tracker. */
const lockedDays = computed(() =>
  summary.value ? planner.days.map((d) => sync.locked(id.value, d.key)) : undefined,
)

/**
 * A paused activity's sentence for a week of the run, in its parts (K169): the lead "Paused
 * until Mon 28 Dec." (or "Paused." with no end), then the reason, "Knee.".
 */
function pausedIn(week: ReturnType<typeof weekOf>, item: Tracked): PausedLine | null {
  const cell = week?.cells[item.id]
  if (cell?.state !== 'paused') return null
  const until = cell.until ? ` until ${dayText(cell.until)}` : ''
  return { lead: `Paused${until}.`, reason: reasonText(cell.reason) || null }
}

/**
 * The week on screen's sentence, or in a rolling window each day's, from its own week (K243), so
 * a paused week's days read its sentence and the others keep their boxes.
 */
function pausedFor(item: Tracked): PausedLine | null | (PausedLine | null)[] {
  if (!planner.manyWeeks) return pausedIn(runWeek.value, item)
  const run = programmes.byTracker[id.value]
  return planner.days.map((d) => (run ? pausedIn(weekOf(run.grid, d.key), item) : null))
}

/* ---- Moving rows in Edit plan (K276). ---- */

/** Whether the rows move: in Edit plan, on a tracker whose plan is its own (not a programme's). */
const arrangeable = computed(() => planner.configMode && !summary.value)
/** Groups fold a strength or mobility tracker's items together (K277); not a programme's. */
const groupable = computed(() => type.value.plan === 'exercise' && !summary.value)
/** The rows in their new order, saved as the week's plan; it carries forward (K127). */
function arrange(next: Tracked[]): void {
  trackers.arrange(id.value, next as Item[])
}
/** A group renamed in Edit plan (K282), saved as the Group field saves a group (K280). */
function renameGroup(key: string, name: string): void {
  trackers.renameGroup(id.value, key, name)
}
/** What the live region last said as a row moved: cleared first, so the same words say again. */
const said = ref('')
function announce(text: string): void {
  said.value = ''
  void nextTick(() => (said.value = text))
}

/* ---- A short screen's line: the edit toggle and Edit plan's week (1A, 2A, K284). ---- */

/** The edit toggle at the start of the line: Edit plan on, or off from Edit plan. */
function toggleEditPlan(): void {
  planner.setConfigMode(!planner.configMode)
}
/** Edit plan's week at the end of the line: brings the bar down over the screen, or puts it back. */
function pullBar(): void {
  barDown.value = !barDown.value
}

/** Edit plan's Add opens the new item page (K104), not a dialog. */
function add(): void {
  location.hash = newItemHref(id.value)
}
/**
 * An empty tracker's Add (K338): the new item page, with focus on the button first, so a browser
 * that doesn't focus a pressed button (Safari) still hands focus back to it when the page closes.
 */
function addFromEmpty(): void {
  document
    .querySelector<HTMLElement>(`[aria-labelledby="${headingId(props.tracker)}"] ${EMPTY_ADD}`)
    ?.focus({ preventScroll: true })
  add()
}
/**
 * The More menu's daily target (K284): one more or one fewer a day, the menu kept open so its
 * header shows the new count.
 */
function stepTarget(ev: Event, by: 1 | -1): void {
  ev.preventDefault()
  const next = dayTarget.value + by
  if (next >= MIN_DAILY_PICK && next <= MAX_DAILY_PICK) dayTarget.value = next
}
/**
 * A stepping item's pointerup, marked handled: Reka presses an item again on a pointerup after a
 * select that kept the menu open, which would step twice.
 */
function holdOpen(ev: PointerEvent): void {
  ev.preventDefault()
}
/** The daily target shows: Daily goal on, and a kind with one (not cardio). */
const targetShown = computed(() => planner.dailyGoal && dailyTarget.value !== null)

/* ---- Tracker name as the title (Settings › Labs, K350, mockup 261219-name-title). ---- */

const folded = useMediaQuery(FOLDED)
const short = useMediaQuery('(orientation: landscape) and (max-height: 540px)')
/**
 * The band names the tracker on show, so the title line goes, but on a short screen, which has no
 * band and keeps its line (K284). Edit plan's bar has the name as its field (AppNavbar).
 */
const lineGoes = computed(() => planner.nameTitle && !short.value)
/** Edit plan's daily target in the grid's empty corner: on a laptop, where the line has gone. */
const targetInCorner = computed(
  () => lineGoes.value && planner.configMode && !folded.value && targetShown.value,
)
/**
 * The title line with the switch on: for a screen reader only, its h2 the screen's heading; folded
 * in Edit plan a short line of the daily target's own, its h2 still for a screen reader.
 */
const lineClass = computed(() => {
  if (!lineGoes.value) return undefined
  return planner.configMode && folded.value && targetShown.value
    ? 'screen:[&_h2]:sr-only'
    : 'full:sr-only edit:sr-only'
})

/* ---- The title as its field in Edit plan (W7, Q3 A; TitleField card, K257, K262). ---- */

const nameId = useId()
const titleField = useTemplateRef<InstanceType<typeof TitleField>>('titleField')
/** What the title's field says: the tracker's name, until it is typed in. */
const nameDraft = ref(props.tracker.name)
const nameError = ref<string | undefined>()
// A name typed into an empty one clears "Enter a name.".
watch(nameDraft, (now) => {
  if (now.trim()) nameError.value = undefined
})
/** The name the field last showed: a change from elsewhere replaces a draft still the same. */
let nameFrom = nameDraft.value
watch(
  () => props.tracker.name,
  (now) => {
    if (nameDraft.value === nameFrom) nameDraft.value = now
    nameFrom = now
  },
)
// Leaving Edit plan leaves the field, with the name as it was.
watch(
  () => planner.configMode,
  () => {
    nameDraft.value = nameFrom = props.tracker.name
    nameError.value = undefined
  },
)

/**
 * Saves the name, trimmed and cut to the longest a tracker's name can be; an unchanged name saves
 * nothing. An empty name saves nothing either (false).
 */
function saveName(): boolean {
  const name = nameDraft.value.trim().slice(0, MAX_TRACKER_NAME)
  if (!name) return false
  nameDraft.value = name
  nameError.value = undefined
  if (name !== props.tracker.name) trackers.renameTracker(id.value, name)
  return true
}

/** Enter saves and leaves the field; an empty name says so, and stays. */
function onNameEnter(): void {
  if (!saveName()) {
    nameError.value = 'Enter a name.'
    return
  }
  titleField.value?.blur()
}

/** Escape: the old name back, and out of the field. Edit plan stays on (the field keeps Escape). */
function onNameEscape(): void {
  nameDraft.value = nameFrom
  nameError.value = undefined
  titleField.value?.blur()
}

/** A press away saves; from an empty name, it puts the old name back. */
function onNameBlur(): void {
  if (saveName()) return
  nameDraft.value = nameFrom
  nameError.value = undefined
}

/* ---- Delete tracker from a short screen's More menu (K122, K284). ---- */

const deleteTracker = useDeleteTracker()

/**
 * Where focus goes once the tracker has gone from the week: the Add button of the tracker that
 * takes its screen, the next or else the one before, or the bar's Add tracker when none is left.
 */
function focusAfterDelete(): HTMLElement | null {
  const near = props.next ?? props.prev
  const target = near
    ? addIn(document.querySelector(`[aria-labelledby="${headingId(near)}"]`))
    : document.querySelector<HTMLElement>('[data-testid="add-tracker-button"]')
  if (target) focusOnScreen(target)
  return target
}

/**
 * Delete tracker from the More menu (K284), asked first (useDeleteTracker): focus comes back to
 * More if it stays. Elsewhere Edit plan's bar has Delete tracker for the tracker on show (K316).
 */
function removeFromMenu(): void {
  const more = document.querySelector<HTMLElement>(
    `[aria-labelledby="${headingId(props.tracker)}"] [data-slot="section-more"]`,
  )
  if (more) void deleteTracker(props.tracker, more, focusAfterDelete)
}
</script>

<!--
  One tracker's screen (PlannerScreen card, K123): its SectionHeader over its WeekGrid, the same
  for every kind, which decides the grid's chips and marks, the daily target and the Add button's
  words. The week shows one per tracker shown in it, in position order (App.vue). The first screen
  holds the slot's messages at its top, under the fixed week (K88); each screen after it is set
  apart as Cardio and Food were (56u on screen, a rule elsewhere) and starts a page of its own on
  paper (K97). In Edit plan the title is its field, which renames the tracker (W7, Q3 A; TitleField
  card), and the daily target follows it while Daily goal is on (K56, K63). Add (K113) and Delete
  tracker (K122) are Edit plan's bar's, for the tracker on show (K316), not the line's.
  The arrows go to the trackers before and after it (K42). On a short screen, which has no band,
  the edit toggle starts the line (1A), pressed in Edit plan though drawn as in the view (K315),
  with the tracker's Add beside it
  outside Edit plan (W7, Q1 A); in Edit plan the line ends with the week, a button that brings the
  bar down over the screen (K284): on every tracker's line, so the bar is in reach from each
  screen; 760px or wider too, where the line is above the grid as on a narrower short screen.
  Outside Edit plan the line ends with the tracker's Work (W2, W7), the band's icon, since a short
  screen has no band. A screen whose list runs past the window at today's sizes carries
  `data-tight`, and its rows are a little shorter (3A, useTightList, main.css).

  With Settings › Labs › Tracker name as the title on (K350, mockup 261219-name-title) the band
  names the tracker on show, so the title line goes, but on a short screen, which has no band: its
  h2 stays for a screen reader, and the grid starts under the band. The bar names the tracker as
  its field in Edit plan (AppNavbar), so the line has none. The daily target moves into the
  grid's empty corner on a laptop (TrackerGrid's `corner`); folded, it keeps a short line of its
  own. The arrow back goes with the line: the screen's top is the day names.
-->
<template>
  <section
    ref="screen"
    class="relative"
    :class="[
      SCREEN,
      first
        ? 'pt-8 print:pt-0'
        : 'mt-8 border-t border-line pt-8 print:mt-0 print:break-before-page print:border-0 print:pt-0 screen:mt-[calc(var(--u)*56)] screen:border-0 screen:pt-0 full:mt-0 full:border-0',
    ]"
    :aria-labelledby="headingId(tracker)"
    :data-tracker="tracker.id"
    :data-kind="tracker.kind"
    data-planner-screen
  >
    <!-- The screen's top as a snap point of its own (K118): used on a touch screen only while the
         screen is freed for a swipe up onto it, so the swipe can't rest at its foot. -->
    <div
      aria-hidden="true"
      data-snap-top
      data-noprint
      class="pointer-events-none absolute top-0 left-0 size-px"
    />
    <slot />
    <!-- The way back (PlannerScreen card, K42): on the title's line just under the fixed week,
         sprinting to the top of the tracker before. In Edit plan in the same place (W7), so the
         title and the grid stay put as it opens; folded, above the line (--edit-arrow-top). -->
    <IconButton
      v-if="prev && !lineGoes"
      :label="`Back to ${prev.name}`"
      class="absolute top-(--screen-gap-top) left-1/2 hidden -translate-x-1/2 text-ink-secondary hover:text-ink full:inline-flex edit:top-(--edit-arrow-top) edit:inline-flex short:hidden"
      data-noprint
      :data-testid="`back-to-${prev.id}`"
      @click="sprintToScreen(headingId(prev))"
      ><ChevronUp :size="24"
    /></IconButton>
    <!-- The heading and its grid: after the first screen, kept on one page on paper (F20). -->
    <div
      class="full:flex full:min-h-0 full:flex-1 full:flex-col edit:flex edit:min-h-0 edit:flex-1 edit:flex-col folded:flex-none"
      :class="!first && 'print:break-inside-avoid'"
      :data-print-keep="first ? undefined : ''"
    >
      <SectionHeader
        :title="tracker.name"
        :heading-id="headingId(tracker)"
        :week="planner.label"
        :page="first ? planner.barLabel : undefined"
        :class="lineClass"
      >
        <!-- The edit toggle on a short screen (1A, 2A), pressed in Edit plan but drawn the same
             (K315), then outside Edit plan the tracker's Add beside it (W7, Q1 A), as the band has
             them: 44px targets reaching past the line, so the line stays the title's height. -->
        <template #start>
          <div class="-my-2.5 hidden flex-none items-center short:flex" data-noprint>
            <IconButton
              label="Edit plan"
              size="week"
              :aria-pressed="planner.configMode ? 'true' : 'false'"
              aria-keyshortcuts="E"
              class="text-ink-secondary hover:text-ink"
              data-slot="edit-toggle"
              data-place="line"
              :data-testid="`edit-toggle-${tracker.id}`"
              @click="toggleEditPlan"
              ><Settings
            /></IconButton>
            <IconButton
              v-if="!planner.configMode && links.addLabel.value"
              :label="links.addLabel.value"
              size="week"
              class="text-ink-secondary hover:text-ink"
              data-slot="line-add"
              data-add
              aria-keyshortcuts="A"
              :data-testid="`line-add-${tracker.id}`"
              @click="add"
              ><Plus
            /></IconButton>
          </div>
        </template>
        <!-- In Edit plan the title is its field (W7, Q3 A; TitleField card, K257, K262): a press
             puts the cursor in the name, Enter or a press away saves it, Escape puts the old name
             back. Inside the heading, so it still reads as the name. On a short screen it starts
             where the title does, clear of the toggle before it. -->
        <template v-if="planner.configMode && !lineGoes" #name>
          <TitleField
            ref="titleField"
            v-model="nameDraft"
            :label="`Tracker name, ${tracker.name}`"
            :error="!!nameError"
            :describedby="nameError ? `${nameId}-error` : undefined"
            class="short:ml-0"
            :data-testid="`name-field-${tracker.id}`"
            @enter="onNameEnter"
            @escape="onNameEscape"
            @blur="onNameBlur"
          />
        </template>
        <!-- Edit plan's week on a short screen (2A, K284): the bar's title, a button that brings
             the bar down over the screen, on every tracker's line. -->
        <template v-if="planner.configMode" #page>
          <button
            type="button"
            :aria-label="`${planner.barLabel}: week and actions`"
            :aria-expanded="barDown ? 'true' : 'false'"
            :aria-controls="BAR_ID"
            class="title-1 -my-2.5 inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-md px-2 text-(length:--fs-section) leading-tight whitespace-nowrap text-ink tabular-nums hover:bg-tile motion-safe:transition-[background-color] motion-safe:duration-120"
            data-slot="bar-pull"
            :data-testid="`bar-pull-${tracker.id}`"
            @click="pullBar"
          >
            {{ planner.barLabel
            }}<ChevronDown
              :stroke-width="1.5"
              aria-hidden="true"
              class="size-5 flex-none text-ink-secondary"
            />
          </button>
        </template>
        <template v-if="planner.configMode" #title>
          <!-- The daily target right after the title, clear of the title's focus ring (K56, K63;
               W7 moved it from the line's middle, K62, which the arrow back takes in Edit plan as
               in the view, so the days' row stays put): the Stepper alone, reading "− 3 per day +", its label, "Exercises a day", for
               a screen reader. On a short screen More has it (K284). -->
          <div
            v-if="targetShown && !targetInCorner"
            data-slot="day-target"
            class="-my-[calc((44px-var(--fs-section)*1.25)/2)] ml-[max(8px,calc(var(--u)*12))] short:hidden"
            data-noprint
          >
            <Stepper
              v-model="dayTarget"
              :label="`${type.itemsLabel} a day`"
              :lower-label="`Fewer ${type.itemsLabel.toLowerCase()} a day`"
              :raise-label="`More ${type.itemsLabel.toLowerCase()} a day`"
              :min="MIN_DAILY_PICK"
              :max="MAX_DAILY_PICK"
              hide-label
              suffix="per day"
              :data-testid="`${tracker.id}-a-day`"
            />
          </div>
          <!-- An empty name's message, under the title (W7). -->
          <InlineMessage
            v-if="nameError"
            :id="`${nameId}-error`"
            tone="error"
            class="basis-full text-(length:--set-caption) short:hidden"
            data-noprint
            >{{ nameError }}</InlineMessage
          >
          <!-- On a short screen, Edit plan's title line is the view's (K284): Add as an icon after
               the title, and the daily target and Delete tracker behind More, since the bar
               there is out of sight until a week brings it down, and holds neither (K316). Each a
               44px target that reaches past the line, so the line stays the title's height. -->
          <div class="-my-2.5 hidden flex-none items-center edit:short:flex" data-noprint>
            <IconButton
              v-if="!summary"
              :label="`${type.addLabel} to ${tracker.name}`"
              :title="type.addLabel"
              size="week"
              class="text-ink-secondary hover:text-ink"
              data-add
              aria-keyshortcuts="A"
              data-slot="section-add"
              :data-testid="`add-icon-${tracker.id}`"
              @click="add"
              ><Plus
            /></IconButton>
            <Menu
              align="start"
              :header-caption="targetShown ? `${type.itemsLabel} a day` : undefined"
              :header="targetShown ? `${dayTarget} per day` : undefined"
            >
              <template #trigger>
                <IconButton
                  :label="`More for ${tracker.name}`"
                  title="More"
                  size="week"
                  class="text-ink-secondary hover:text-ink"
                  data-slot="section-more"
                  :data-testid="`more-${tracker.id}`"
                  ><Ellipsis
                /></IconButton>
              </template>
              <template v-if="targetShown">
                <MenuItem
                  :disabled="dayTarget >= MAX_DAILY_PICK"
                  :data-testid="`more-a-day-${tracker.id}`"
                  @pointerup="holdOpen"
                  @select="stepTarget($event, 1)"
                  ><template #icon><Plus /></template>One more a day</MenuItem
                >
                <MenuItem
                  :disabled="dayTarget <= MIN_DAILY_PICK"
                  :data-testid="`fewer-a-day-${tracker.id}`"
                  @pointerup="holdOpen"
                  @select="stepTarget($event, -1)"
                  ><template #icon><Minus /></template>One fewer a day</MenuItem
                >
              </template>
              <MenuItem :data-testid="`delete-menu-${tracker.id}`" @select="removeFromMenu"
                ><template #icon><Trash2 /></template>Delete tracker</MenuItem
              >
            </Menu>
          </div>
        </template>
        <!-- The end of the line, outside Edit plan, on a short screen only, which has no band: the
             tracker's Work (W2, W7), after the week. It reaches past the line, so the line stays
             the title's height. In Edit plan the line ends with its title (or on a short screen
             with its week): Add and Delete tracker are the bar's, for the tracker on show (K316). -->
        <template v-if="!planner.configMode && links.work.value" #end>
          <div class="-my-2.5 hidden flex-none items-center short:flex" data-slot="line-icons">
            <IconButton
              :href="links.work.value.href"
              :label="links.work.value.label"
              size="week"
              class="text-ink-secondary hover:text-ink"
              data-slot="line-work"
              :data-testid="`line-work-${tracker.id}`"
              ><TrendingUp
            /></IconButton>
          </div>
        </template>
      </SectionHeader>
      <TrackerGrid
        :class="SCREEN_GRID"
        :style="viewRowStyle(tracker.id, planner.configMode)"
        :label="type.itemLabel"
        :mark-set="planner.markSet"
        :animation="planner.pressAnimation"
        :section="tracker.id"
        :table-label="
          planner.manyWeeks
            ? `${tracker.name}, ${planner.label}`
            : `${tracker.name}, week of ${dayMonth(planner.monday)}`
        "
        :items="items"
        :days="planner.days"
        :marks-for="marksFor"
        :counts-for="countsFor"
        :sets-for="setsFor"
        :recovery-for="recoveryFor"
        :details-for="detailsFor"
        :amounts-for="amountsFor"
        :note-for="noteFor"
        :hidden-note-for="hiddenNoteFor"
        :met-days="metDays"
        :locked-days="lockedDays"
        :paused-for="summary ? pausedFor : undefined"
        :planned-for="planner.manyWeeks ? plannedFor : undefined"
        :rest-days="restDays"
        :shift="planner.shift"
        :reduced="planner.reducedMotion"
        :strip="
          planner.strip
            ? { shown: planner.stripShown, last: planner.stripLast, move: planner.stripMove }
            : undefined
        "
        @strip-live="planner.setStripLive"
        @strip-rest="planner.setStripRest"
        @strip-more="planner.loadEarlier"
        :arrange="arrangeable"
        :groups="groupable"
        :add="
          links.addName.value
            ? { text: links.addName.value, label: links.addLabel.value! }
            : undefined
        "
        :data-testid="`${tracker.id}-grid`"
        @toggle="toggle"
        @add="addFromEmpty"
        @toggle-rest="toggleRest"
        @arrange="arrange"
        @rename-group="renameGroup"
        @announce="announce"
      >
        <!-- With Tracker name as the title on, Edit plan's daily target in the grid's empty
             corner, at its foot, on a laptop (K350): the line it followed has gone. -->
        <template v-if="targetInCorner" #corner>
          <div data-slot="day-target" class="mb-[calc(var(--u)*12+4px)] self-start" data-noprint>
            <Stepper
              v-model="dayTarget"
              :label="`${type.itemsLabel} a day`"
              :lower-label="`Fewer ${type.itemsLabel.toLowerCase()} a day`"
              :raise-label="`More ${type.itemsLabel.toLowerCase()} a day`"
              :min="MIN_DAILY_PICK"
              :max="MAX_DAILY_PICK"
              hide-label
              suffix="per day"
              :data-testid="`${tracker.id}-a-day`"
            />
          </div>
        </template>
      </TrackerGrid>
      <!-- A row's moves, said to a screen reader as they happen (K276). -->
      <p
        v-if="arrangeable"
        class="sr-only"
        aria-live="polite"
        :data-testid="`arrange-said-${tracker.id}`"
      >
        {{ said }}
      </p>
    </div>
    <!-- The way on (PlannerScreen card, K42): an arrow, no words, at the screen's foot (K114),
         sprinting to the next tracker. -->
    <div
      v-if="next"
      class="grid grid-cols-[1fr_auto_1fr] items-center full:mt-auto full:pt-[calc(var(--u)*10)] edit:mt-auto edit:pt-[calc(var(--u)*24)]"
      data-noprint
    >
      <IconButton
        :label="`Go to ${next.name}`"
        class="col-start-2 hidden text-ink-secondary hover:text-ink full:inline-flex edit:inline-flex short:hidden"
        :data-testid="`to-${next.id}`"
        @click="sprintToScreen(headingId(next))"
        ><ChevronDown :size="24"
      /></IconButton>
    </div>
  </section>
</template>

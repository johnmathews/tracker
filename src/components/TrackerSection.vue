<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Ellipsis,
  Minus,
  Pencil,
  Plus,
  Trash2,
} from '@lucide/vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { useDetailsStore } from '@/stores/details'
import { useProgrammesStore } from '@/stores/programmes'
import { useSyncStore } from '@/stores/sync'
import { useConfirm } from '@/composables/useConfirm'
import { focusOnScreen, sprintToScreen } from '@/composables/screenSprint'
import { rememberBlankAdd, useBlankSpaceAdd } from '@/composables/blankSpaceAdd'
import { dayMonth } from '@/lib/dates'
import { isRecovery, metDays as daysMet } from '@/lib/tracker'
import { MAX_DAILY_PICK, MIN_DAILY_PICK, type Mark } from '@/lib/storage'
import { MAX_TRACKER_NAME, type TrackerInfo } from '@/lib/trackers'
import { TRACKER_TYPES, changedDetails, type ChipText, type Item } from '@/lib/trackerTypes'
import { planChanges } from '@/lib/plans'
import { durationText } from '@/lib/words'
import type { Exercise } from '@/lib/storage'
import { SCREEN, SCREEN_GRID, addIn } from '@/lib/screens'
import { viewRowStyle } from '@/lib/viewRows'
import { newItemHref, programmeHref, workHref } from '@/lib/routes'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { dayText, reasonText, weekName, weekOf } from '@/lib/programmes'
import type { Press, Tracked } from '@/lib/tracker'
import { SectionHeader } from '@/components/ui/section-header'
import { IconButton } from '@/components/ui/icon-button'
import { InlineMessage } from '@/components/ui/inline-message'
import { Button } from '@/components/ui/button'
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

/** An item's notes, from its details for the week on screen (D2). */
function noteFor(item: { id: string }): string {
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
/** "Week 4 of 8" at the end of the title line: the week on screen's, or the state's until the
 * run has loaded. */
const weekLink = computed(() => {
  const run = summary.value
  if (!run) return null
  const week = runWeek.value
  if (week?.programmeWeeks.length) return `${weekName(week)} of ${run.weeks}`
  if (run.status === 'upcoming') return `Starts ${dayText(run.start)}`
  return run.week === null ? 'The programme' : `Week ${run.week} of ${run.weeks}`
})
// A short screen (a phone on its side, main.css's `short:`): the line keeps to the title and the
// first tracker's page title (K285), and in the grid's corner it is for a screen reader only.
const shortScreen = useMediaQuery('(orientation: landscape) and (max-height: 540px)')
/**
 * "Work" at the end of a plain tracker's title line, a link to its Work page (K291): not a
 * programme's, whose week links its overview, nor a food tracker's, which has no amounts. A short
 * screen leaves it out, as Edit plan there leaves out the end (K284).
 */
const workLink = computed(
  () =>
    !shortScreen.value &&
    !summary.value &&
    !trackers.isProgramme(id.value) &&
    type.value.plan !== 'food',
)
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

/** Edit plan's Add opens the new item page (K104), not a dialog. */
function add(): void {
  location.hash = newItemHref(id.value)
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

/* ---- Add from the blank space under the last row, on the week (K236). ---- */

const screen = useTemplateRef<HTMLElement>('screen')
/** The blank space takes presses on the week only, and a programme tracker has no Add (spec §9.5). */
const blankSpace = computed(() => !planner.configMode && !summary.value)
const blank = useBlankSpaceAdd(
  screen,
  () => id.value,
  () => blankSpace.value,
)
watch([() => planner.weekKey, () => planner.configMode], () => {
  blank.shown.value = false
})
/** The blank space's Add: the new item page, and Add again under the list on the way back. */
function addFromBlank(): void {
  rememberBlankAdd(id.value)
  add()
}

/* ---- The title's pen: renaming in the title's own type (K121, K124). ---- */

const nameId = useId()
const pen = useTemplateRef<InstanceType<typeof IconButton>>('pen')
const nameInput = useTemplateRef<HTMLInputElement>('nameInput')
const renaming = ref(false)
const nameDraft = ref('')
const nameError = ref<string | undefined>()
/** The name renaming started from: a change from elsewhere replaces a draft still the same. */
let nameFrom = ''
watch(
  () => props.tracker.name,
  (now) => {
    if (!renaming.value) return
    if (nameDraft.value === nameFrom) nameDraft.value = now
    nameFrom = now
  },
)
// Leaving Edit plan leaves renaming, with the name as it was.
watch(
  () => planner.configMode,
  (on) => {
    if (!on) {
      renaming.value = false
      nameError.value = undefined
    }
  },
)

/** The pen: the title becomes the field, with the name selected. */
async function rename(): Promise<void> {
  nameDraft.value = nameFrom = props.tracker.name
  nameError.value = undefined
  renaming.value = true
  await nextTick()
  nameInput.value!.focus()
  nameInput.value!.select()
}

/** Leaves renaming with focus back on the pen. */
async function stopRenaming(): Promise<void> {
  renaming.value = false
  nameError.value = undefined
  await nextTick()
  ;(pen.value?.$el as HTMLElement | undefined)?.focus()
}

/** Enter or Done: saves the name; an empty name shows an error and waits. */
function commitName(): void {
  const name = nameDraft.value.trim()
  if (!name) {
    nameError.value = 'Enter a name.'
    nameInput.value!.focus()
    return
  }
  if (name !== props.tracker.name) trackers.renameTracker(id.value, name)
  void stopRenaming()
}

/** Enter in the field saves, unless it ends an input method's composition. */
function onNameEnter(ev: KeyboardEvent): void {
  if (ev.isComposing) return
  ev.preventDefault()
  commitName()
}

/** Escape: the old name back, and the title again. Edit plan stays on (the bar's Escape). */
function cancelName(ev: KeyboardEvent): void {
  ev.preventDefault()
  ev.stopPropagation()
  void stopRenaming()
}

/* ---- Delete tracker (K122). ---- */

const { confirm } = useConfirm()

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
 * Delete tracker asks first, then ends the tracker from the week on screen: it comes off this
 * week and the weeks after, and earlier weeks keep it with its marks and notes (K122). The week is
 * pinned when asking: past midnight on Sunday the question no longer applies, and nothing ends.
 */
async function remove(ev: MouseEvent): Promise<void> {
  await removeFrom(ev.currentTarget as HTMLElement)
}
/** Delete tracker from the More menu (K284): focus comes back to More if it stays. */
function removeFromMenu(): void {
  const more = document.querySelector<HTMLElement>(
    `[aria-labelledby="${headingId(props.tracker)}"] [data-slot="section-more"]`,
  )
  if (more) void removeFrom(more)
}
/** Delete tracker, asked first, focus returning to `button` if it stays (K122). */
async function removeFrom(button: HTMLElement): Promise<void> {
  const week = planner.weekKey
  const name = props.tracker.name
  let after: HTMLElement | null = null
  const yes = await confirm({
    title: `Delete ${name}?`,
    message: 'It comes off this week and the weeks after. Earlier weeks keep it.',
    confirmLabel: 'Delete',
    returnFocus: () => (button.isConnected ? button : after),
  })
  if (!yes || planner.weekKey !== week) return
  trackers.endTracker(id.value)
  await nextTick()
  after = focusAfterDelete()
}
</script>

<!--
  One tracker's screen (PlannerScreen card, K123): its SectionHeader over its WeekGrid, the same
  for every kind, which decides the grid's chips and marks, the daily target and the Add button's
  words. The week shows one per tracker shown in it, in position order (App.vue). The first screen
  holds the slot's messages at its top, under the fixed week (K88); each screen after it is set
  apart as Cardio and Food were (56u on screen, a rule elsewhere) and starts a page of its own on
  paper (K97). In Edit plan the title line holds the pen that renames the tracker (K124), the daily
  target centred while Daily goal is on (K56, K62, K63), then Add (K113) and Delete tracker (K122)
  at its end. The arrows go to the trackers before and after it (K42).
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
         sprinting to the top of the tracker before. -->
    <IconButton
      v-if="prev"
      :label="`Back to ${prev.name}`"
      class="absolute top-(--screen-gap-top) left-1/2 hidden -translate-x-1/2 text-ink-secondary hover:text-ink full:inline-flex edit:top-0.5 edit:inline-flex short:hidden"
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
        :title-hidden="renaming"
        :page="first ? planner.barLabel : undefined"
      >
        <template v-if="planner.configMode" #title>
          <!-- Renaming (K121, K124): a field in the title's own type where the name was, with
               Done. The <h2> stays, visually hidden. -->
          <template v-if="renaming">
            <div
              class="flex w-[min(100%,max(16rem,calc(var(--u)*420)))] min-w-0 flex-col gap-1"
              data-noprint
            >
              <input
                :id="nameId"
                ref="nameInput"
                v-model="nameDraft"
                type="text"
                aria-label="Name"
                autocomplete="off"
                :maxlength="MAX_TRACKER_NAME"
                :aria-invalid="nameError ? 'true' : undefined"
                :aria-describedby="nameError ? `${nameId}-error` : undefined"
                class="title-1 w-full min-w-0 rounded-sm border border-control-border bg-panel px-[max(10px,calc(var(--u)*14))] py-[calc(var(--u)*6)] text-(length:--fs-section) leading-tight text-ink hover:not-aria-invalid:border-ink aria-invalid:border-error-ink motion-safe:transition-[border-color] motion-safe:duration-120 motion-safe:ease-out"
                :data-testid="`name-field-${tracker.id}`"
                @keydown.enter="onNameEnter"
                @keydown.esc="cancelName"
              />
              <InlineMessage
                v-if="nameError"
                :id="`${nameId}-error`"
                tone="error"
                class="mt-1 text-(length:--set-caption)"
                >{{ nameError }}</InlineMessage
              >
            </div>
            <Button
              class="h-(--set-control) px-(--set-control-pad) text-(length:--set-label) [&_svg]:size-(--set-icon)"
              data-noprint
              :data-testid="`rename-done-${tracker.id}`"
              @click="commitName"
              ><Check :stroke-width="1.5" />Done</Button
            >
          </template>
          <!-- The pen, right after the name, as an item's (K121). -->
          <IconButton
            v-else
            ref="pen"
            :label="`Rename ${tracker.name}`"
            class="size-(--edit-ib) text-ink-secondary hover:text-ink short:-my-2.5 [&_svg]:size-(--edit-ib-icon)"
            data-noprint
            :data-testid="`rename-${tracker.id}`"
            @click="rename"
            ><Pencil
          /></IconButton>
          <!-- On a short screen, Edit plan's title line is the view's (K284): Add as an icon after
               the pen, and the daily target and Delete tracker behind More. Each a 44px target that
               reaches past the line, so the line stays the title's height. -->
          <div
            v-if="!renaming"
            class="-my-2.5 hidden flex-none items-center edit:short:flex"
            data-noprint
          >
            <IconButton
              v-if="!summary"
              :label="`${type.addLabel} to ${tracker.name}`"
              :title="type.addLabel"
              class="size-11 text-ink-secondary hover:text-ink [&_svg]:size-(--edit-ib-icon)"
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
                  class="size-11 text-ink-secondary hover:text-ink [&_svg]:size-(--edit-ib-icon)"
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
        <template v-if="planner.configMode && targetShown" #actions>
          <!-- Centred on the title line (K62), the Stepper alone, reading "− 3 per day +" (K63): its
               label, "Exercises a day", is for a screen reader. -->
          <div data-slot="day-target" data-noprint>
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
        <!-- Add, at the end of the title line (K113), opens the new item page (K104); Delete
             tracker, bordered like it, follows (K122). Both at the page's control size. -->
        <template v-if="planner.configMode || weekLink || workLink" #end>
          <!-- A programme tracker's week, a link to its overview, where Edit plan puts Add
               (K146). -->
          <a
            v-if="!planner.configMode && weekLink"
            :href="programmeHref(tracker.id)"
            :aria-label="`${weekLink}. Open the programme`"
            class="body inline-flex items-center gap-1 rounded-[2px] text-[max(18px,calc(var(--u)*19))] leading-[1.4] font-semibold whitespace-nowrap text-ink underline decoration-1 underline-offset-4 hover:decoration-2"
            data-testid="programme-week-link"
            >{{ weekLink
            }}<ChevronRight :stroke-width="1.5" aria-hidden="true" class="size-5 flex-none"
          /></a>
          <!-- A plain tracker's Work page, in the programme week's place and look (K291). -->
          <a
            v-else-if="!planner.configMode"
            :href="workHref(tracker.id)"
            :aria-label="`Work for ${tracker.name}`"
            class="body inline-flex items-center gap-1 rounded-[2px] text-[max(18px,calc(var(--u)*19))] leading-[1.4] font-semibold whitespace-nowrap text-ink underline decoration-1 underline-offset-4 hover:decoration-2"
            :data-testid="`work-link-${tracker.id}`"
            >Work<ChevronRight :stroke-width="1.5" aria-hidden="true" class="size-5 flex-none"
          /></a>
          <div v-else class="flex flex-wrap items-center justify-end gap-[calc(var(--u)*12)]">
            <!-- A programme's items change through its own controls (spec §9.5): no Add. -->
            <Button
              v-if="!summary"
              class="h-(--set-control) px-(--set-control-pad) text-(length:--set-label) [&_svg]:size-(--set-icon)"
              data-add
              aria-keyshortcuts="A"
              :data-testid="`add-${tracker.id}`"
              @click="add"
              ><Plus :stroke-width="1.5" />{{ type.addLabel }}</Button
            >
            <Button
              class="h-(--set-control) px-(--set-control-pad) text-(length:--set-label) [&_svg]:size-(--set-icon)"
              :data-testid="`delete-${tracker.id}`"
              @click="remove"
              ><Trash2 :stroke-width="1.5" />Delete tracker</Button
            >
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
        :data-testid="`${tracker.id}-grid`"
        @toggle="toggle"
        @toggle-rest="toggleRest"
        @arrange="arrange"
        @rename-group="renameGroup"
        @announce="announce"
      >
        <template #corner>
          <span class="title-1 text-[24px] leading-7 text-ink">{{ tracker.name }}</span>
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
      <!-- The blank space under the last row (K236). A press anywhere under the grid that is not a
           control shows the tracker's Add here, Edit plan's own button, fading in (none under
           reduced motion); it takes room only while it shows, so a screen that fits stays as it
           is. A screen taller than the window keeps a row of space at its foot. The button carries
           data-add, so focus comes back to it from the new item page (K104). -->
      <div
        v-if="blankSpace && (blank.shown.value || blank.tall.value)"
        class="flex-none pt-[calc(var(--u)*16)] folded:pt-3"
        :class="blank.tall.value && 'min-h-(--grid-row-max) folded:min-h-24'"
        data-noprint
        data-slot="blank-space"
        :data-testid="`blank-space-${tracker.id}`"
      >
        <Button
          v-if="blank.shown.value"
          class="h-(--set-control) px-(--set-control-pad) text-(length:--set-label) motion-safe:transition-[color,background-color,border-color,opacity] starting:opacity-0 [&_svg]:size-(--set-icon)"
          data-add
          :data-testid="`blank-add-${tracker.id}`"
          @click="addFromBlank"
          ><Plus :stroke-width="1.5" />{{ type.addLabel }}</Button
        >
      </div>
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

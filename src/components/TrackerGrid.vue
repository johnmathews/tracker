<script setup lang="ts">
import type { Day } from '@/stores/planner'
import type { Mark, MarkSet } from '@/lib/storage'
import type { PressAnimation } from '@/lib/pressAnimation'
import type { Press, Tracked } from '@/lib/tracker'
import { useGridNav } from '@/composables/gridNav'
import { ref } from 'vue'
import { Lock } from '@lucide/vue'
import TrackerRow, { type PausedLine } from '@/components/TrackerRow.vue'
import { itemHref } from '@/lib/routes'

const props = defineProps<{
  /** The tracker id the rows belong to: each name links to its item's page in it. */
  section: string
  /** The rows' kind, for the name column's hidden header: "Exercise" or "Food". */
  label: string
  /** The table's name, repeating the section and week: "Exercises, week of 19 October". */
  tableLabel: string
  items: Tracked[]
  days: Day[]
  marksFor: (id: string) => (Mark | null)[]
  /** The sets counted on each day of an item (K198), Monday first; none when not given. */
  countsFor?: (id: string) => number[]
  /** An item's sets, which a counted day's name counts against (K198). */
  setsFor?: (item: Tracked) => number
  /** How the marks are drawn: the device's mark set. The squiggles when not given. */
  markSet?: MarkSet
  /** What a press that adds a set plays (K204): the account's press animation (K206). None when not given. */
  animation?: PressAnimation
  detailsFor?: (item: Tracked) => string[]
  /** Each item's notes, from its details (the same on every week); none when not given. */
  noteFor?: (item: Tracked) => string
  /**
   * Which days reach the section's daily pick (K30, K57). A met day's name turns pen and is
   * underlined (K60).
   */
  metDays?: boolean[]
  /**
   * A programme tracker's locked days (programmes spec §8, PlannerScreen card): a lock by the
   * day's name, and boxes that don't press. None on an ordinary tracker.
   */
  lockedDays?: boolean[]
  /** A programme tracker's paused activity's sentence, read in place of its boxes; else null. */
  pausedFor?: (item: Tracked) => PausedLine | null
  /**
   * The week's rest days (K218), Monday first; none when not given. A rest day's name and "rest"
   * take the rest ink, and its column the band (WeekGrid card); the look and colour come from the
   * nearest `data-rest-look` and `data-rest-colour` (main.css), <html>'s in the app.
   */
  restDays?: boolean[]
}>()

const emit = defineEmits<{
  toggle: [id: string, day: number, press: Press]
  /** A press on a day's name (K218, K223): mark the day as a rest day, or unmark it. */
  'toggle-rest': [day: number]
}>()

/** A day shows as met only when it isn't a rest day: rest beats met on screen (K218, K219). */
const shownMet = (i: number): boolean => Boolean(props.metDays?.[i]) && !props.restDays?.[i]

/**
 * What a day's name says after the name itself, for a screen reader (WeekGrid card,
 * Accessibility; K223): the date, then ", today", ", locked" and ", daily goal met" when they
 * apply, then ", rest day", whose pressed state says whether the day is one. The button's name
 * starts with the name on screen, "Mon 19 October, rest day", so a voice command that says what
 * it sees finds it (WCAG 2.5.3).
 */
function restWords(d: Day, i: number): string {
  const date = d.full.slice(d.full.indexOf(' ') + 1)
  const today = d.isToday ? ', today' : ''
  const locked = props.lockedDays?.[i] ? ', locked' : ''
  const met = shownMet(i) ? ', daily goal met' : ''
  return ` ${date}${today}${locked}${met}, rest day`
}

/** A locked day's name doesn't toggle (K220): it keeps its lock and stays reachable. */
function pressName(i: number): void {
  if (!props.lockedDays?.[i]) emit('toggle-rest', i)
}

defineSlots<{
  /** A short screen's title in the empty top-left cell (the SectionHeader is hidden there). */
  corner?: () => unknown
}>()

// One tab stop for the whole grid, on today's DayMark in the first row (see gridNav for the keys).
// The day names join it as the heading row (K223).
const table = ref<HTMLTableElement | null>(null)
useGridNav(table, {
  widget: '[data-slot="day-mark-button"], [data-slot="item-link"], [data-slot="rest-day-button"]',
  start: '[data-slot="day-mark-button"][aria-current="date"]',
})
</script>

<!--
  One week (brand/design-system/project/components/WeekGrid): the name column, seven day columns
  hairline rules between rows, an ink rule under the header, no boxes and no
  card around it. Today has no band (K36): only its name for a screen reader says it.

  On screen the table is a CSS grid (its row groups and rows `display: contents`, so the explicit
  roles carry the table's meaning). It fills the height its screen leaves (PlannerScreen): rows
  share it, at least --grid-row-min each, and the grid stops at --grid-row-max a row (main.css),
  so a tracker with few rows keeps its rows' height and space is left under it (K110, K114). Each
  day cell is a size
  container that its DayMark fills. Folded (held upright) the names leave their column: each row's
  name line spans the seven days above its boxes, placed by the row's --line-row and --box-row,
  Nothing scrolls sideways. On paper it is a
  table again, at the colgroup's widths and DayMark's fixed size.

  Edit plan has the week's columns: no Edit button (K104) and no Remove column (K120). Its rows are
  a fixed 100u (K54).

  Keyboard (F15): the WAI-ARIA grid, one tab stop per grid (useGridNav). A day cell's focus is its
  DayMark and a name cell's its name's link, each the cell's one widget (Enter on a name opens the
  item's page, F9). The day names are the heading row's widgets (K223): Up from the first row
  reaches them, and Space or Enter toggles the rest day.

  A rest day (K218, K224): the day's name is a button that marks it and unmarks it. Its name and
  "rest" take the rest ink, and rest beats met (no pen, no underline). In the Band look its heading
  cell and every row's cell carry `data-rest`, which main.css paints as the cell's own background,
  never a pseudo-element under text, so contrast checks can measure it. Folded, main.css draws a
  rounded box in each cell instead: the name's button's own background, and a box cell's ::before
  (K230).
-->
<template>
  <table
    ref="table"
    role="grid"
    :aria-label="tableLabel"
    class="w-full table-fixed border-collapse tabular-nums screen:grid screen:grid-cols-[var(--grid-name-w)_repeat(7,minmax(0,1fr))] screen:grid-rows-[auto_repeat(var(--rows),minmax(var(--grid-row-min),1fr))] screen:content-center full:max-h-[calc(var(--rows)*var(--grid-row-max)_+_var(--grid-head-h))] folded:max-h-none folded:grid-cols-7 folded:grid-rows-none folded:content-start"
    :style="{ '--rows': items.length }"
  >
    <!-- Paper's column widths; on screen the grid's template sets them, and a colgroup would be
         a grid item. -->
    <colgroup class="screen:hidden">
      <col class="w-50" />
      <col v-for="d in days" :key="d.key" />
    </colgroup>
    <thead class="screen:contents">
      <tr role="row" class="border-b border-ink screen:contents">
        <th
          scope="col"
          role="columnheader"
          class="p-0 screen:flex screen:flex-col screen:justify-end screen:border-b screen:border-ink folded:hidden"
        >
          <span class="sr-only" data-slot="grid-label">{{ label }}</span>
          <span aria-hidden="true" class="hidden flex-col pb-1 text-left short:flex">
            <slot name="corner" />
          </span>
        </th>
        <th
          v-for="(d, i) in days"
          :key="d.key"
          scope="col"
          role="columnheader"
          class="p-0 text-center align-bottom font-normal screen:flex screen:flex-col screen:items-center screen:justify-end screen:border-b screen:border-ink"
          :aria-current="d.isToday ? 'date' : undefined"
          :data-today="d.isToday"
          :data-met="shownMet(i) ? 'true' : undefined"
          :data-locked="lockedDays?.[i] ? '' : undefined"
          :data-rest="restDays?.[i] ? '' : undefined"
          data-testid="day-head"
        >
          <!-- The day's name alone on screen (the owner's call, K29), a button that marks the day
               as a rest day (K223). It is two lines tall, so "rest" fits under the name without
               moving the rows (--grid-head-btn). The date stays for a screen reader, after the
               name, with ", rest day". -->
          <button
            type="button"
            class="mx-auto my-2 inline-flex min-h-(--grid-head-btn) min-w-14 touch-manipulation flex-col items-center justify-start rounded-md px-2 py-1 select-none [-webkit-touch-callout:none] motion-safe:transition-[background-color] motion-safe:duration-120 screen:my-[calc(var(--u)*12)] folded:my-1.5 folded:w-full folded:min-w-0 folded:px-0 folded:py-1 short:my-1"
            :class="
              lockedDays?.[i]
                ? 'cursor-default'
                : restDays?.[i]
                  ? 'cursor-pointer hover:bg-(--rest-hover)'
                  : 'cursor-pointer hover:bg-tile'
            "
            :aria-pressed="Boolean(restDays?.[i])"
            :aria-disabled="lockedDays?.[i] ? 'true' : undefined"
            data-slot="rest-day-button"
            @click="pressName(i)"
          >
            <!-- A rest day: the name in the rest ink, never pen or underlined (K218). A met day: in
                 pen, underlined (K60). A locked day: a lock 4px after it, which an underline
                 doesn't reach (PlannerScreen card, K146). -->
            <span
              class="label text-(length:--fs-day) leading-tight whitespace-nowrap"
              :class="
                restDays?.[i]
                  ? 'text-rest'
                  : metDays?.[i]
                    ? 'text-pen underline decoration-[max(2px,calc(var(--u)*3))] underline-offset-[0.22em]'
                    : 'text-ink'
              "
              data-slot="day-name"
              >{{ d.name
              }}<Lock
                v-if="lockedDays?.[i]"
                :stroke-width="1.5"
                aria-hidden="true"
                data-slot="lock"
                class="ml-1 inline size-4 align-[-0.125em] text-ink-secondary folded:size-3.5"
            /></span>
            <!-- "rest" under the name, in serif italic and the rest ink (K225); the pressed state
                 says it for a screen reader. -->
            <span
              v-if="restDays?.[i]"
              aria-hidden="true"
              class="font-serif text-[18px] leading-[22px] text-rest italic folded:text-[15px] folded:leading-[18px]"
              data-slot="rest-word"
              >rest</span
            >
            <span class="sr-only">{{ restWords(d, i) }}</span>
          </button>
        </th>
      </tr>
    </thead>

    <tbody class="screen:contents">
      <TrackerRow
        v-for="(it, i) in items"
        :key="it.id"
        :index="i"
        :item="it"
        :href="itemHref(section, it.id)"
        :details="detailsFor?.(it)"
        :note="noteFor?.(it)"
        :days="days"
        :marks="marksFor(it.id)"
        :counts="countsFor?.(it.id)"
        :sets="setsFor?.(it)"
        :mark-set="markSet"
        :animation="animation"
        :locked="lockedDays"
        :paused="pausedFor?.(it) ?? null"
        :rest="restDays"
        @toggle="(day: number, press: Press) => $emit('toggle', it.id, day, press)"
      />
    </tbody>
  </table>
</template>

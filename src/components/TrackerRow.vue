<script lang="ts">
/**
 * Class lists the grid's cells share (WeekGrid card). On screen every cell draws its own row rule,
 * since a row is `display: contents` there and can't; folded, a row's name line has none.
 */
export const CELL = {
  /** A row's rule, on screen and on paper alike. */
  rule: 'screen:border-b screen:border-line',
}

/**
 * A paused activity's sentence (spec §9.5) in its two parts (K169): the lead, "Paused until Mon 28
 * Dec." or "Paused.", in paused-ink at 600, then the reason, "Knee.", in the row's ink-secondary.
 */
export type PausedLine = { lead: string; reason: string | null }

/**
 * The colour stops that carry a rest day's band across a paused row's single cell (K224): for each
 * rest day, the band between its column's edges, `--rest-inset` in from each, and nothing between.
 * main.css paints them as the cell's own background. `rest` is the cell's columns, seven for a
 * week, or fewer for a paused stretch of a rolling window (K243). Empty without a rest day.
 */
/**
 * A paused stretch's week shade (K248): `tile` across its shaded days' columns, in the same form
 * as `restStops`, for a gradient under the rest band; empty with no shaded day.
 */
export function shadeStops(shade: readonly boolean[]): string {
  const at = (day: number) => `${((day * 100) / shade.length).toFixed(4)}%`
  return shade
    .flatMap((on, i) =>
      on
        ? [`transparent ${at(i)}`, 'var(--tile) 0', `var(--tile) ${at(i + 1)}`, 'transparent 0']
        : [],
    )
    .join(', ')
}

/**
 * Where today's column sits inside a cell that spans several days (K352): a paused stretch, an
 * empty tracker's row or an open group's heading. `--today-from` is how far in its left edge is
 * and `--today-span` how wide it is, each a share of the cell, which main.css draws today's border
 * at. Null when today isn't one of the cell's days.
 */
export function todayAt(days: readonly { isToday: boolean }[]): Record<string, string> | null {
  const at = days.findIndex((d) => d.isToday)
  if (at < 0) return null
  const share = (n: number) => `${((n * 100) / days.length).toFixed(4)}%`
  return { '--today-from': share(at), '--today-span': share(1) }
}

export function restStops(rest: readonly boolean[] | undefined): string {
  const at = (day: number) => `${((day * 100) / (rest?.length || 7)).toFixed(4)}%`
  return (rest ?? [])
    .flatMap((on, i) =>
      on
        ? [
            `transparent calc(${at(i)} + var(--rest-inset))`,
            'var(--rest-paint) 0',
            `var(--rest-paint) calc(${at(i + 1)} - var(--rest-inset))`,
            'transparent 0',
          ]
        : [],
    )
    .join(', ')
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Pause } from '@lucide/vue'
import type { Day } from '@/stores/planner'
import type { Mark, MarkSet } from '@/lib/storage'
import type { PressAnimation } from '@/lib/pressAnimation'
import type { Tracked } from '@/lib/tracker'
import { Chip } from '@/components/ui/chip'
import { DayMark } from '@/components/ui/day-mark'
import type { Press } from '@/lib/tracker'
import { chipText, type ChipText } from '@/lib/trackerTypes'
import { Popover } from '@/components/ui/popover'
import { RowGrip } from '@/components/ui/row-grip'
import { renderNote, renderNoteLine } from '@/lib/markdown'

const props = defineProps<{
  /** The row's place in the grid, 0 first: folded, it says which lines the row takes. */
  index: number
  item: Tracked
  /** The item's page (`itemHref`), which its name links to. */
  href: string
  /**
   * The chips under the name, already in the Chip card's words ("3 × 12", "16 kg"); a changed
   * week's chip says its change, "2 × 12 → 15 from Wed" (K287).
   */
  details?: ChipText[]
  /** The item's notes in markdown (K43), from its details: the same on every week. */
  note?: string
  /**
   * The item's notes in markdown when they are hidden from the week (K335): no note line, but a
   * NoteMark after the chips that opens them (NoteMark card). None while the notes show.
   */
  hiddenNote?: string
  days: Day[]
  /** Each day's mark, Monday first; `null` is an empty box. */
  marks: (Mark | null)[]
  /** The sets counted on each day (K198), Monday first; 0 or none for a day without a count. */
  counts?: number[]
  /**
   * The item's sets on each day, Monday first, which that day's count reads against: "1 of 2
   * sets". Each day's own, so a change from a day of the week reads right.
   */
  sets?: readonly number[]
  /**
   * The item's amount on each day, Monday first, in a week whose amount changed on a day (K287):
   * a counted day's name says it after its sets, "2 of 2 sets of 12 reps".
   */
  amounts?: readonly (string | undefined)[]
  /** Whether the item is a run on each day (K240): its counted days are days of recovery. */
  recovery?: readonly boolean[]
  /** How the marks are drawn: the device's mark set. The squiggles when not given. */
  markSet?: MarkSet
  /** What a press that adds a set plays (K204): the account's press animation (K206). None when not given. */
  animation?: PressAnimation
  /** Which days are locked (a programme tracker's, programmes spec §8): they don't press. */
  locked?: boolean[]
  /**
   * A paused activity's sentence (spec §9.5), read in place of its boxes: one for the whole week,
   * or one per day in a rolling window (K243), where each paused week's days read its own.
   */
  paused?: PausedLine | null | (PausedLine | null)[]
  /** The days' rest flags (K218), Monday first: their cells carry the band (main.css, K224). */
  rest?: boolean[]
  /**
   * Whether each day's week plans the item (K244); a day that doesn't has no box. Every day when
   * not given.
   */
  planned?: boolean[]
  /**
   * The row's grip in Edit plan (K276, RowGrip card): its key, the id of the words that say its
   * keys, and whether the keyboard carries it. None outside Edit plan and on a programme tracker.
   */
  grip?: { row: string; help?: string; carried?: boolean }
  /** An item of an open group (K279): in from the heading, with a rule down its left. */
  member?: boolean
}>()
const emit = defineEmits<{
  /** A press on a day (K201): a press, a long press or a triple press. */
  toggle: [day: number, press: Press]
}>()

/**
 * The note (K43): one line in the row, the whole of it in the popover, which scrolls when the
 * notes are longer than the screen. Raw HTML never renders.
 */
const noteLine = computed(() => renderNoteLine(props.note ?? ''))
const noteHtml = computed(() => renderNote(props.note ?? ''))
const hiddenNoteHtml = computed(() => renderNote(props.hiddenNote ?? ''))

/** Folded, the row's name line and box line (TrackerGrid's header is line 1). */
const lines = computed(() => ({
  '--line-row': 2 + 2 * props.index,
  '--box-row': 3 + 2 * props.index,
}))

/**
 * The row's cells, in order: a day's, or a paused stretch's, which takes the columns of the days
 * that read the same sentence, one after another. A week's paused row is one stretch (K146).
 */
type Segment =
  | { kind: 'day'; i: number }
  | {
      kind: 'paused'
      from: number
      span: number
      line: PausedLine
      stops: string
      shade: string
      today: Record<string, string> | null
    }

const sameLine = (a: PausedLine | null, b: PausedLine | null): boolean =>
  a !== null && b !== null && a.lead === b.lead && a.reason === b.reason

const segments = computed<Segment[]>(() => {
  const paused = props.paused ?? null
  const at = Array.isArray(paused) ? paused : props.days.map(() => paused)
  const out: Segment[] = []
  props.days.forEach((_, i) => {
    const line = at[i] ?? null
    const last = out.at(-1)
    if (line === null) out.push({ kind: 'day', i })
    else if (last?.kind === 'paused' && sameLine(last.line, line)) last.span += 1
    else out.push({ kind: 'paused', from: i, span: 1, line, stops: '', shade: '', today: null })
  })
  // A paused stretch's band, across its rest days' columns only (K224); empty without one.
  for (const seg of out) {
    if (seg.kind !== 'paused') continue
    seg.stops = restStops(props.rest?.slice(seg.from, seg.from + seg.span))
    seg.shade = shadeStops(props.days.slice(seg.from, seg.from + seg.span).map((d) => d.shade))
    seg.today = todayAt(props.days.slice(seg.from, seg.from + seg.span))
  }
  return out
})

/** A day whose week doesn't plan the item (K244): no box. */
const off = (i: number): boolean => props.planned?.[i] === false
</script>

<!--
  One row of the WeekGrid card: the name in body-large 600, a link to the item's page, then the
  chips on its baseline (K342), on one line, which sets the name column's width (K343); under it
  the note's line (K340), and a DayMark per day. No week total (K33): the goal shows on the item's
  page. The row is the same in Edit plan: the name, a link to the item's page in both modes, is
  the way to edit or remove the item (K104, K120). The header is at least 44px tall (an
  IconButton's target), so the row keeps its height (F25).
  The name's link is its cell's widget (Enter opens the page, F9); the note's button stays out of
  the Tab order until F2 on its cell lets it in, and Escape leaves it (gridNav), so each grid stays
  one tab stop.

  Folded, the name spans the days on the row's first line; the days take the second line. In a
  rolling window (K243) a day whose week doesn't plan the item has no box (K244), and a paused
  stretch takes only its own week's days.

  A rest day (K218, K224): its cell carries `data-rest`, and main.css paints the band as the cell's
  own background. A paused row is one cell across the week, so it carries the band in its rest
  days' columns only (`--rest-stops`), and the column never breaks. The boxes press as on any day.

  Today (K352): today's cell carries `data-today`, whatever its kind, and main.css draws today's
  border round it when Settings › Labs › Today's border has a colour. A paused stretch that holds
  today carries it too, with today's place in it (`todayAt`), so the border never breaks.
-->
<template>
  <tr
    role="row"
    class="border-b border-line screen:contents"
    :style="lines"
    :data-member="member ? '' : undefined"
  >
    <th
      scope="row"
      role="rowheader"
      class="pt-(--grid-name-y) pr-1.5 pb-[calc(var(--grid-name-y)-1px)] pl-1.5 text-left align-middle font-normal focus-visible:-outline-offset-2 screen:flex screen:min-w-(--grid-name-w) screen:items-center screen:pr-[calc(var(--u)*12)] screen:pl-0 short:py-0"
      :class="[
        CELL.rule,
        grip && 'relative',
        'folded:col-[1/-1] folded:row-(--line-row) folded:min-w-0 folded:border-0 folded:pt-(--grid-name-top) folded:pr-0 folded:pb-0.5',
      ]"
    >
      <!-- Folded, held at the left edge while a 14-day window's days scroll under it (K247).
           Sticky makes it a stacking context that paints under the day cells after it (each a
           size container, so a stacking context too). While a note's panel is open in it, it
           stands above them and the sticky day names (z-4), so the panel covers what it
           overlaps. Unfolded it isn't sticky, and the panel's own z-50 does that. -->
      <div
        class="flex min-h-11 min-w-0 items-center gap-2 screen:grow folded:sticky folded:left-0 folded:min-h-0 folded:max-w-[calc(100vw-2*var(--screen-pad-x))] folded:has-[[data-slot=popover-content]]:z-5"
        :class="grip && 'folded:w-full'"
      >
        <!-- The row's lines (K340): as tall as the grid's lines (`--row-lines`), so every row is one
             height. A row without a note centres its name line in them (K354), level with the
             grip; a row with a note fills both lines. They take the column's width, which the
             name line alone sets (K343). -->
        <div
          class="flex min-w-0 flex-col gap-1 screen:min-h-(--row-lines) screen:grow screen:justify-center screen:gap-0"
          data-slot="row-lines"
        >
          <!-- The name and its chips share one line on screen (K43, K340), the chips on the name's
               baseline with no fill (K342): a name too long for it is cut with an ellipsis, and
               the chips stay whole. On paper they wrap as before. -->
          <span
            class="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 screen:h-(--row-name-lh) screen:flex-nowrap screen:gap-x-[calc(var(--u)*12)] folded:gap-x-2"
            data-slot="name-line"
          >
            <span class="flex min-w-0 items-center gap-1">
              <!-- The name is a link to the item's page (WeekGrid card, K64): it looks as it always
                   has, underlines under the pointer, and prints as plain text. -->
              <a
                :href="href"
                class="relative z-1 block min-w-0 rounded-[2px] text-(length:--fs-name) leading-tight font-semibold break-words text-ink no-underline decoration-2 underline-offset-3 hover:underline print:no-underline screen:truncate screen:leading-[1.2]"
                data-slot="item-link"
                data-testid="item-name"
                >{{ item.name }}</a
              >
            </span>
            <Chip
              v-for="d in details"
              :key="chipText(d)"
              :parts="typeof d === 'string' ? undefined : d.parts"
              :said="typeof d === 'string' ? undefined : d.said"
              in-week
              class="flex-none text-(length:--fs-chip) short:hidden"
              data-testid="item-detail"
              >{{ d }}</Chip
            >
            <!-- A note hidden from the week (K335, NoteMark card): no note line, but the folded
                 corner after the chips, 0.3 of the name's line down, which opens the note. It
                 counts in the name line's width (K343) as the corner alone: its 44px target is a
                 ::before, which takes no room. The name's link (z-1) and the day cells, which
                 paint after it, keep their own presses where the target reaches them, so it never
                 takes a box's press. While the panel is open the cell stands above the day cells,
                 so the target goes and the corner alone closes it. -->
            <Popover v-if="hiddenNote" :title="item.name" align="start">
              <template #trigger>
                <button
                  type="button"
                  class="group relative mt-[calc(var(--row-name-lh)*0.3)] size-[max(10px,calc(var(--u)*10))] flex-none cursor-pointer self-start rounded-none before:absolute before:top-1/2 before:left-1/2 before:size-11 before:-translate-1/2 before:content-[''] aria-expanded:before:hidden print:hidden short:hidden"
                  :aria-label="`${item.name}: a hidden note`"
                  data-slot="note-mark"
                  data-testid="item-hidden-note"
                >
                  <span
                    class="absolute inset-0 bg-ink-secondary [clip-path:polygon(0_0,100%_0,100%_100%)] group-hover:bg-ink group-aria-expanded:bg-ink"
                    aria-hidden="true"
                  ></span>
                </button>
              </template>
              <!-- eslint-disable-next-line vue/no-v-html -- markdown-it with raw HTML off (lib/markdown) -->
              <div
                class="note-body font-serif text-ink italic"
                data-testid="item-hidden-note-body"
                v-html="hiddenNoteHtml"
              ></div>
              <p class="caption mt-2 text-ink-secondary">
                Hidden in the week. Show it again on its page.
              </p>
            </Popover>
          </span>
          <!-- The note on the next line, cut to one; a press opens the whole of it (K43). It takes
               no width in the name column's measure (K343), however long. -->
          <Popover v-if="note" :title="item.name" align="start">
            <template #trigger>
              <!-- eslint-disable-next-line vue/no-v-html -- markdown-it with raw HTML off (lib/markdown) -->
              <button
                type="button"
                class="note-line block max-w-full min-w-0 cursor-pointer truncate text-left font-serif text-(length:--fs-chip) leading-snug text-ink-secondary italic hover:text-ink screen:h-(--row-note-lh) screen:leading-[1.35] screen:[contain:inline-size] short:hidden"
                data-testid="item-note"
                v-html="noteLine"
              ></button>
            </template>
            <!-- eslint-disable-next-line vue/no-v-html -- markdown-it with raw HTML off (lib/markdown) -->
            <div
              class="note-body font-serif text-ink italic"
              data-testid="item-note-body"
              v-html="noteHtml"
            ></div>
          </Popover>
        </div>
        <!-- The grip (K276): in a laptop's left margin, clear of the name, so nothing moves; on a
             phone at the end of the name's line, level with the name: at the top beside a note,
             in the middle where a row without one centres its name (K354, K361). -->
        <RowGrip
          v-if="grip"
          :row="grip.row"
          :label="`Move ${item.name}`"
          :help="grip.help"
          :carried="grip.carried"
          class="absolute top-1/2 left-[max(calc(-1*var(--screen-pad-x)),calc(-44px-max(2px,(var(--screen-pad-x)-44px)/2)))] -mt-[22px] print:hidden folded:relative folded:top-auto folded:left-auto folded:my-[-12px] folded:mr-[-10px] folded:ml-auto"
          :class="note ? 'folded:self-start' : 'folded:self-center'"
        />
      </div>
    </th>
    <!-- A paused activity says so across its days (PlannerScreen card, K146): a week's seven, or in
         a rolling window each paused week's days (K243). Its lead is paused-ink at 600 (K169); the
         reason and the icon stay ink-secondary at 400. One span holds the sentence, so it reads as
         one line beside the icon. -->
    <template v-for="seg in segments" :key="seg.kind === 'day' ? days[seg.i]!.key : `p${seg.from}`">
      <td
        v-if="seg.kind === 'paused'"
        role="gridcell"
        :colspan="seg.span"
        class="px-2 text-center align-middle text-[max(18px,calc(var(--u)*19))] leading-[1.4] text-ink-secondary screen:flex screen:items-center screen:justify-center screen:gap-2 folded:row-(--box-row) folded:min-h-12 folded:text-[16px]"
        :class="CELL.rule"
        :style="{
          gridColumn: `span ${seg.span}`,
          ...(seg.stops ? { '--rest-stops': seg.stops } : {}),
          ...(seg.shade ? { '--shade-stops': seg.shade } : {}),
          ...seg.today,
        }"
        :data-rest="seg.stops ? '' : undefined"
        :data-shade="seg.shade ? '' : undefined"
        :data-today="seg.today ? 'true' : undefined"
        data-testid="paused-row"
      >
        <Pause :stroke-width="1.5" aria-hidden="true" class="inline size-[18px] flex-none" />
        <span
          ><span class="font-semibold text-paused-ink" data-testid="paused-lead">{{
            seg.line.lead
          }}</span
          >{{ seg.line.reason ? ` ${seg.line.reason}` : '' }}</span
        >
      </td>
      <!-- A day whose week doesn't plan the item (K244): no box, and its name says so. -->
      <td
        v-else-if="off(seg.i)"
        role="gridcell"
        class="p-0 align-middle folded:row-(--box-row) folded:h-(--grid-box-h)"
        :class="CELL.rule"
        :data-rest="rest?.[seg.i] ? '' : undefined"
        :data-shade="days[seg.i]!.shade ? '' : undefined"
        :data-today="days[seg.i]!.isToday ? 'true' : undefined"
        data-testid="day-off"
      >
        <span class="sr-only">{{ days[seg.i]!.full }}, not in this week’s plan</span>
      </td>
      <td
        v-else
        role="gridcell"
        class="p-0 align-middle screen:[container-type:size] folded:row-(--box-row) folded:h-(--grid-box-h)"
        :class="CELL.rule"
        :data-rest="rest?.[seg.i] ? '' : undefined"
        :data-shade="days[seg.i]!.shade ? '' : undefined"
        :data-today="days[seg.i]!.isToday ? 'true' : undefined"
      >
        <DayMark
          :name="item.name"
          :date="days[seg.i]!.full"
          :today="days[seg.i]!.isToday"
          :mark="marks[seg.i] ?? null"
          :count="counts?.[seg.i] ?? 0"
          :sets="sets?.[seg.i] ?? 0"
          :amount="amounts?.[seg.i]"
          :recovery="recovery?.[seg.i] ?? false"
          :set="markSet"
          :animation="animation"
          :locked="locked?.[seg.i] ?? false"
          :seed="`${item.id}|${days[seg.i]!.key}`"
          fill
          @toggle="emit('toggle', seg.i, $event)"
        />
      </td>
    </template>
  </tr>
</template>

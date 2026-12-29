<script setup lang="ts">
import type { Day, StripMove } from '@/stores/planner'
import type { Mark, MarkSet } from '@/lib/storage'
import type { PressAnimation } from '@/lib/pressAnimation'
import type { Press, Tracked } from '@/lib/tracker'
import type { ChipText, DayLog } from '@/lib/trackerTypes'
import { showsRing } from '@/composables/focusRing'
import { useGridNav } from '@/composables/gridNav'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { playDaySlide, takeDays } from '@/lib/daySlide'
import { STRIP_REST_MS, lastOnShow, leftFor, nearStart } from '@/lib/dayStrip'
import TrackerRow, { type PausedLine } from '@/components/TrackerRow.vue'
import { itemHref } from '@/lib/routes'
import {
  blocksOf,
  groupNameFrom,
  groupOf,
  groupRow,
  rowsOf,
  type Arranged,
  type Drop,
  type GroupBlock,
} from '@/lib/rowOrder'
import { groupDay, type GroupDay } from '@/lib/groupDay'
import { useOpenGroups } from '@/composables/openGroups'
import GroupRow from '@/components/GroupRow.vue'
import { GRIP, GROUP_NAME, useRowArrange } from '@/composables/rowArrange'
import { GRIP_HELP } from '@/components/ui/row-grip'
import { keepInView } from '@/composables/screenSprint'
import { Plus } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { EMPTY_ADD } from '@/lib/screens'

// The grid's own attributes (its class, style and test id) go on the table: the root is a box
// that lets a copy of the day names share the table's place (K344, below).
defineOptions({ inheritAttrs: false })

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
  /**
   * An item's sets on each day, which that day's count reads against (K198), Monday first: each
   * day's own, so a change from a day of the week and each week of a rolling window read right.
   */
  setsFor?: (item: Tracked) => readonly number[]
  /** The recommended days an item is still to be done on (K415), Monday first; none when not given. */
  recommendedFor?: (item: Tracked) => readonly boolean[]
  /** Whether an item is a run on each day, whose counted days are days of recovery (K240). */
  recoveryFor?: (item: Tracked) => readonly boolean[]
  /** What each day records on a food or a habit (K424); none on an exercise tracker. */
  logsFor?: (item: Tracked) => readonly (DayLog | undefined)[] | undefined
  /** How the marks are drawn: the device's mark set. The squiggles when not given. */
  markSet?: MarkSet
  /** What a press that adds a set plays (K204): the account's press animation (K206). None when not given. */
  animation?: PressAnimation
  /**
   * The chips under an item's name, in the Chip card's words; a changed week's chip says its change
   * (K287).
   */
  detailsFor?: (item: Tracked) => ChipText[]
  /**
   * An item's amount on each day, Monday first, in a week whose amount changed on a day (K287):
   * "12 reps", which a counted day's name says. None in a week without such a change.
   */
  amountsFor?: (item: Tracked) => readonly (string | undefined)[] | undefined
  /**
   * Each item's notes on show in the week, from its details; none when not given. A note hidden
   * from the week (K335) is '' here, so it takes no line (`twoLines`).
   */
  noteFor?: (item: Tracked) => string
  /**
   * Each item's notes when they are hidden from the week (K335), '' while they show: the row's
   * NoteMark opens them. None when not given.
   */
  hiddenNoteFor?: (item: Tracked) => string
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
  /**
   * A programme tracker's paused activity's sentence, read in place of its boxes; else null. In a
   * rolling window, one per day (K243).
   */
  pausedFor?: (item: Tracked) => PausedLine | null | (PausedLine | null)[]
  /** Whether each day's week plans an item (K244); every day when not given. */
  plannedFor?: (item: Tracked) => boolean[]
  /**
   * The week's rest days (K218), Monday first; none when not given. A rest day's name and "rest"
   * take the rest ink, and its column the band (WeekGrid card); the look and colour come from the
   * nearest `data-rest-look` and `data-rest-colour` (main.css), <html>'s in the app.
   */
  restDays?: boolean[]
  /**
   * The planner's last move (K249): the days slide by `by` each time `n` counts one more. None in
   * the style guide, where the days just change.
   */
  shift?: { by: number; n: number }
  /** The device asks for reduced motion: the new days fade in instead (K250). */
  reduced?: boolean
  /**
   * A phone's strip of days (K252): `shown` days on show, the day the strips rest on (null at the
   * end), and the arrows' last ask. None on a laptop, in Edit plan and in the style guide.
   */
  strip?: { shown: number; last: string | null; move: StripMove }
  /**
   * Edit plan on an ordinary tracker (K276): each row has a grip that moves it, by pointer or by
   * keyboard, and the grid emits the plan in its new order (`arrange`). None on a programme
   * tracker, whose plan comes from its programme.
   */
  arrange?: boolean
  /**
   * A strength or mobility tracker (K277): items with a group fold under its heading, and in Edit
   * plan a row let go over another row's middle groups with it (K280).
   */
  groups?: boolean
  /**
   * An empty tracker's Add (K338): the kind's words ("Add exercise") and the button's name ("Add
   * exercise to Strength"). With no rows, one quiet row under the day names holds it. None on a
   * programme tracker, whose plan comes from its programme.
   */
  add?: { text: string; label: string }
}>()

const emit = defineEmits<{
  toggle: [id: string, day: number, press: Press]
  /** A press on a day's name (K218, K223): mark the day as a rest day, or unmark it. */
  'toggle-rest': [day: number]
  /** The strip's last day on show as it scrolls (null at its end), for the title. */
  'strip-live': [key: string | null]
  /** The same once it rests: every tracker's strip follows it. */
  'strip-rest': [key: string | null]
  /** The strip rested near its start: load weeks before `first`, its first day. */
  'strip-more': [first: string]
  /** Edit plan's rows in a new order (K276), to save as the week's plan. */
  arrange: [items: Tracked[]]
  /** Words for a screen reader as a row moves: the screen's live region says them. */
  announce: [text: string]
  /** A group renamed in Edit plan (K282): its row key and its new name, to save. */
  'rename-group': [key: string, name: string]
  /** A press on an empty tracker's Add (K338). */
  add: []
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
  return ` ${dayWords(d, i)}, rest day`
}

/** A day's date and what is so of it, for a screen reader. */
function dayWords(d: Day, i: number): string {
  const date = d.full.slice(d.full.indexOf(' ') + 1)
  const today = d.isToday ? ', today' : ''
  const locked = props.lockedDays?.[i] ? ', locked' : ''
  const met = shownMet(i) ? ', daily goal met' : ''
  return `${date}${today}${locked}${met}`
}

/**
 * The column's own name, which a screen reader says before each box in it: "rest day" only when the
 * day is one. Without it the column takes its button's words, which every day has.
 */
function columnName(d: Day, i: number): string {
  return `${d.name} ${dayWords(d, i)}${props.restDays?.[i] ? ', rest day' : ''}`
}

/** A locked day's name doesn't toggle (K220): it keeps its lock and stays reachable. */
function pressName(i: number): void {
  if (!props.lockedDays?.[i]) emit('toggle-rest', i)
}

/** A press on a name in the copy of the day names (K344): the name's own button's press. */
function pressCopy(e: MouseEvent): void {
  const day = (e.target as Element).closest<HTMLElement>('[data-slot="day-head-copy"]')
  if (day) pressName(Number(day.dataset.day))
}

/** A day's name's button (K223), and the copy of it that stands in on a sideways grid (K344). */
function headButtonClass(i: number): string {
  return props.lockedDays?.[i]
    ? 'cursor-default'
    : props.restDays?.[i]
      ? 'cursor-pointer hover:bg-(--rest-hover)'
      : props.days[i]?.shade
        ? 'cursor-pointer hover:bg-tile-hover'
        : 'cursor-pointer hover:bg-tile'
}
/**
 * A day's name: in the rest ink on a rest day, never pen or underlined (K218); in pen, underlined,
 * on a met day (K60).
 */
function dayNameClass(i: number): string {
  return props.restDays?.[i]
    ? 'text-rest'
    : props.metDays?.[i]
      ? 'text-pen underline decoration-[max(2px,calc(var(--u)*3))] underline-offset-[0.22em]'
      : 'text-ink'
}

// One tab stop for the whole grid, on today's DayMark in the first row (see gridNav for the keys).
// The day names join it as the heading row (K223).
const table = ref<HTMLTableElement | null>(null)
useGridNav(table, {
  widget: `[data-slot="day-mark-button"], [data-slot="item-link"], [data-slot="rest-day-button"], [data-slot="group-toggle"], ${EMPTY_ADD}`,
  start: '[data-slot="day-mark-button"][aria-current="date"]',
  // Edit plan's grips and groups' names stay in the Tab order, one per row, and keep their own
  // keys (K276, K282).
  free: `${GRIP}, ${GROUP_NAME}`,
})

/* ---- Moving rows in Edit plan (K276, src/composables/rowArrange.ts). ---- */

const helpId = useId()
/** Which of the tracker's groups are open, on this device (K277, K279). */
const openGroups = useOpenGroups(() => props.section)
const arranger = useRowArrange({
  table,
  items: () => props.items,
  isOpen: openGroups.isOpen,
  grouping: () => props.groups ?? false,
  reduced: () => props.reduced ?? false,
  commit: (next: Arranged[], drop?: Drop) => {
    // A drop onto an item on its own makes a new group ("Group with Deep Squats"): its name opens
    // selected, ready to type (K282).
    if (drop?.kind === 'onto' && drop.target.startsWith('i:')) {
      const name = groupOf(next, drop.id)
      fresh.value = name ? groupRow(name) : null
    }
    emit('arrange', next as Tracked[])
  },
  announce: (text) => emit('announce', text),
})
// The grips' presses and keys, listened to on the table: its own are the strip's and gridNav's.
const onArrangePress = (e: PointerEvent) => props.arrange && arranger.onPointerDown(e)
const onArrangeKey = (e: KeyboardEvent) => props.arrange && arranger.onKeydown(e)
const onArrangeFocusout = (e: FocusEvent) => props.arrange && arranger.onFocusout(e)
/**
 * A box, a name or a day's name the keyboard moved to rests in sight, below the band and the
 * stuck day names (K344, WCAG 2.4.11): once the browser has scrolled it in as far as it will
 * (after `focus()` returns), the page rests on its screen where it must (`keepInView`). A press
 * leaves the page where it is: the pressed element is already in sight.
 */
function keepFocusInSight(e: FocusEvent): void {
  const el = e.target
  if (!(el instanceof HTMLElement)) return
  queueMicrotask(() => {
    if (document.activeElement === el && el.matches(':focus-visible')) keepInView(el)
  })
}
onMounted(() => {
  table.value?.addEventListener('pointerdown', onArrangePress, { capture: true })
  table.value?.addEventListener('keydown', onArrangeKey)
  table.value?.addEventListener('focusout', onArrangeFocusout)
  table.value?.addEventListener('focusin', keepFocusInSight)
})
onBeforeUnmount(() => {
  table.value?.removeEventListener('pointerdown', onArrangePress, { capture: true })
  table.value?.removeEventListener('keydown', onArrangeKey)
  table.value?.removeEventListener('focusout', onArrangeFocusout)
  table.value?.removeEventListener('focusin', keepFocusInSight)
})
// A row carried, by key or pointer, is put back unsaved when the plan it was taken from goes:
// Edit plan closed, another week on show, or the week's items changed from outside (a sync). Its
// order was the old plan's, so the rows draw the plan as it is now.
watch(
  () => props.arrange,
  (on) => {
    if (!on) arranger.cancel()
  },
)
watch(
  () => props.days[0]?.key,
  () => arranger.cancel(),
)
watch(
  () => props.items,
  (now, was) => {
    if (now.length !== was.length || now.some((it, i) => it !== was[i])) arranger.cancel()
  },
)
/* ---- A group's name in Edit plan (K282, GroupRow card). ---- */

/** The row key of a group a drop just made, whose name opens selected; null once shown. */
const fresh = ref<string | null>(null)
/** Focus on a control (by its `data-slot`) in the row with key `key`, once the rows are drawn. */
function focusIn(key: string, slot: string): void {
  void nextTick(() =>
    table.value
      ?.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(key)}"] [data-slot="${slot}"]`)
      ?.focus(),
  )
}
/**
 * A group renamed: saved by the section, open or folded as it was. Its row is drawn again under
 * its new key (the other group's, when the name joins one), so focus that was going to a control
 * in its row (`follow`: the heading's button after Enter, or what Tab reached) goes to that
 * control in the new row.
 */
function renameGroup(key: string, name: string, follow: string | null): void {
  const to = groupRow(groupNameFrom(name))
  openGroups.move(key, to)
  emit('rename-group', key, name)
  if (follow) focusIn(to, follow)
}
/** Out of a group's name by Escape, or Enter with no new name: focus on its heading's button. */
function focusHeading(key: string): void {
  focusIn(key, 'group-toggle')
}

/** The rows in their order: the plan's, or while a key carries a row, the order it shows. */
const rows = computed(() =>
  rowsOf(blocksOf((arranger.preview.value ?? props.items) as Tracked[]), openGroups.isOpen),
)

/** A folded group's box on each day (K277, K278); undefined where no item of it is planned. */
function summaries(group: GroupBlock<Tracked>): (GroupDay | null | undefined)[] {
  return props.days.map((_, i) => {
    const planned = group.members.filter((m) => props.plannedFor?.(m)?.[i] !== false)
    if (!planned.length) return undefined
    return groupDay(
      planned.map((m) => ({
        mark: props.marksFor(m.id)[i] ?? null,
        count: props.countsFor?.(m.id)[i] ?? 0,
        run: props.recoveryFor?.(m)[i] ?? false,
      })),
    )
  })
}

/** The days a folded group has an item still to do on a recommended day (K415). */
function groupRecommended(group: GroupBlock<Tracked>): boolean[] | undefined {
  if (!props.recommendedFor) return undefined
  const members = group.members.map((m) => props.recommendedFor!(m))
  return props.days.map((_, i) => members.some((on) => on[i]))
}

/** An empty tracker's Add (K338) takes the place of one row: `add` shows while there are none. */
const emptyAdd = computed(() => (rows.value.length === 0 ? (props.add ?? null) : null))
/** A row's track: the share of the grid, at least the least a row takes. */
const ROW_TRACK = 'minmax(var(--grid-row-min),1fr)'
/**
 * On screen, each row's track: an open group's heading is a shorter line (K279). The rest share the
 * grid (1fr each, at least `--grid-row-min`), so every row is one height (K340, main.css): no row's
 * content is taller than the least, since each row's lines are counted in it.
 */
const rowTracks = computed(() =>
  emptyAdd.value
    ? ROW_TRACK
    : rows.value
        .map((r) =>
          r.kind === 'group' && r.open ? 'minmax(var(--grid-open-head),auto)' : ROW_TRACK,
        )
        .join(' '),
)
/**
 * Whether any row on show has a second line (K340, WeekGrid card, Two lines a row): an item's note
 * or a folded group's activities' names. Then every row keeps the line, blank where it has none,
 * so every row is one height; else the rows are one line.
 */
const twoLines = computed(() =>
  rows.value.some((r) => (r.kind === 'group' ? !r.open : Boolean(props.noteFor?.(r.item)))),
)
/** The carried row's box, where it is now. */
const liftStyle = computed(() => {
  const l = arranger.lift.value
  return l
    ? {
        top: `${l.top}px`,
        left: `${l.left}px`,
        width: `${l.width}px`,
        height: `${l.height}px`,
        translate: `${l.dx}px ${l.dy}px`,
      }
    : {}
})
/** Its tag's box: it moves up and down with the row, and keeps its place across (K378). */
const tagStyle = computed(() => ({
  ...liftStyle.value,
  translate: `0 ${arranger.lift.value?.dy ?? 0}px`,
}))
/** A row's place while a pointer carries one: its shift, and whether it is the carried row. */
function dragAttrs(key: string, group: string | null): Record<string, unknown> {
  const dy = arranger.offsets.value[key]
  const lifted = arranger.lifted.value.has(key) || arranger.carried.value === key
  const dx = lifted ? arranger.lift.value?.dx : 0
  const onto = arranger.onto.value
  return {
    'data-lifted': lifted ? '' : undefined,
    // A group it would join shows whole, its open items too.
    'data-onto': !lifted && onto && (onto === key || onto === group) ? '' : undefined,
    'data-shift': dy || dx ? '' : undefined,
    style:
      dy || dx ? { '--row-dy': `${dy ?? 0}px`, '--row-dx': dx ? `${dx}px` : undefined } : undefined,
  }
}

/**
 * Folded with more than seven days (Last 14 days, K247), the days scroll sideways at a week's
 * width. They open at the last day, today, and again each time the window moves.
 */
function toEnd(): void {
  // Without overflow a browser holds scrollLeft at 0, so this needs no check for it. The strip
  // places itself (below).
  // The grid may be gone by the tick a day change queued this for.
  const el = table.value
  if (props.strip || !el) return
  el.scrollLeft = el.scrollWidth
}
onMounted(toEnd)
watch(
  () => props.days.at(-1)?.key,
  () => void nextTick(toEnd),
)

/**
 * On each move, a copy of the days before Vue draws the new ones, then the slide from it once
 * they are drawn and, folded, scrolled to the end (src/lib/daySlide.ts). A move before the last
 * lands stops it first, so the copy is of the grid as it stands.
 */
let stopSlide: (() => void) | null = null
watch(
  () => props.shift?.n,
  () => {
    stopSlide?.()
    const el = table.value!
    const before = takeDays(el)
    void nextTick(() => {
      stopSlide = playDaySlide(el, before, props.shift!.by, props.reduced ?? false)
    })
  },
)
onBeforeUnmount(() => stopSlide?.())

/*
 * A phone's strip of days (K252, src/lib/dayStrip.ts). It scrolls sideways and snaps to a day, a
 * day the grid's width over `shown`. It says the last day on show as it moves and once it rests;
 * the store keeps it, and every tracker's strip rests on the same day. It opens there, keeps it
 * when earlier weeks load or the screen turns, and scrolls 7 days for each arrow, or to its end
 * for View today.
 */
const col = ref(0)
const stripStyle = computed(() =>
  props.strip
    ? { '--strip-col': `${col.value}px`, '--strip-w': `${col.value * props.strip.shown}px` }
    : {},
)
/** The index of the last day on show now. */
function lastNow(): number {
  return lastOnShow(table.value!.scrollLeft, col.value, props.strip!.shown, props.days.length)
}
/** The index of a day by its key: the end for null or a day the strip doesn't hold. */
function indexOf(key: string | null): number {
  const i = key === null ? -1 : props.days.findIndex((d) => d.key === key)
  return i < 0 ? props.days.length - 1 : i
}
/** Scroll so day `index` is the last on show. */
function show(index: number, smooth = false): void {
  table.value!.scrollTo({
    left: leftFor(index, col.value, props.strip!.shown),
    behavior: smooth ? 'smooth' : 'auto',
  })
}
/**
 * Measure, then stand on the day the strips rest on, once Vue has drawn the days at the new
 * width: before that the browser holds the scroll inside the old one. An arrow's scroll still on
 * its way stops there: its target counted the days as they were, before earlier weeks loaded.
 */
function place(): void {
  if (!props.strip) return
  aim = null
  col.value = table.value!.clientWidth / props.strip.shown
  void nextTick(() => {
    if (props.strip && table.value) show(indexOf(props.strip.last))
  })
}
/** The grid's width when last measured: only a new width moves the strip (not iOS's toolbar). */
let width = -1
function onResize(): void {
  if (sideways.value) follow()
  if (table.value!.clientWidth === width) return
  width = table.value!.clientWidth
  place()
}
/** Where the arrows' smooth scroll is going, so a press before it lands adds to it. */
let aim: number | null = null
/** The key of the last day on show, null at the strip's end. */
function lastKey(): string | null {
  const i = lastNow()
  return i === props.days.length - 1 ? null : props.days[i]!.key
}
/**
 * The strip comes to rest: on the browser's `scrollend` where it has one, which waits for a smooth
 * scroll and its snap, else STRIP_REST_MS after the last scroll event (iOS Safari). Never while an
 * arrow's scroll is still on its way, however long a slow frame takes: earlier weeks loading then
 * would land it weeks out.
 */
const endsByItself = () => 'onscrollend' in window
let rest: ReturnType<typeof setTimeout> | undefined
function onScrollEnd(): void {
  endSlide()
  atRest()
}
function atRest(): void {
  if (!props.strip) return
  if (aim !== null && lastNow() !== aim) return
  aim = null
  emit('strip-rest', lastKey())
  if (nearStart(table.value!.scrollLeft, col.value, props.strip.shown))
    emit('strip-more', props.days[0]!.key)
}
function onScroll(): void {
  if (sideways.value) {
    follow()
    slide()
  }
  if (!props.strip) return
  emit('strip-live', lastKey())
  clearTimeout(rest)
  if (!endsByItself()) rest = setTimeout(atRest, STRIP_REST_MS)
}
/** A finger takes over from an arrow's scroll. */
function onPointerDown(): void {
  aim = null
}
/*
 * The day names stay (K344, WeekGrid card, Day names stay). The heading row sticks under the band
 * by CSS (main.css). A grid that scrolls sideways (a phone's strip, a 14-day window folded) is the
 * scroll container its row would stick in, and it never scrolls up or down, so the row can't
 * stick there. A copy of the names shares the grid's place instead (the root box is a one-cell
 * grid there) and sticks under the band. It moves sideways with the days, set straight from each
 * scroll. It is aria-hidden and holds no buttons: a press on a name in it marks the rest day, and
 * the grid's buttons stay the only ones a screen reader and the keyboard reach.
 *
 * The copy lies over the grid's own names (z-4 over the row's z-3): in their place, the same
 * names to the pixel, until they go above the band's foot, and at the band's foot from then on.
 * Where it stands is the browser's own sticky, so no frame of a scroll waits for the page to hear
 * of it. iOS Safari scrolls the page by itself and tells the page where it went frames later
 * (2026-12-20, John's recordings: first rows ran under the band until the scroll ended, then the
 * grid's own names stood 14px up under the band for 16 frames as Safari's toolbar folded away).
 * Only while the days move sideways (`sliding`) and the names haven't gone up (`stuck`) does the
 * copy lie under them (z-2): the grid's own names move with the days by themselves, where the copy
 * follows each scroll event. The keyboard's focus in the grid's own names puts the copy under
 * them too, so the focus ring shows. Until the names have gone up a press goes through the copy
 * to the name under it, and a sideways drag that starts on the names scrolls the days.
 */
const sideways = computed(() => Boolean(props.strip) || props.days.length > 7)
const copy = ref<HTMLElement | null>(null)
const copyTrack = ref<HTMLElement | null>(null)
/** The grid's own names have gone up past the copy's place: the copy stands in for them. */
const stuck = ref(false)
/**
 * The days moving sideways (K252, K247): from the first sideways move of a finger on the grid,
 * which comes before the browser scrolls them, and from each scroll of the grid, until the finger
 * is off and the grid has rested: its `scrollend`, or STRIP_REST_MS without a scroll (iOS Safari
 * has no `scrollend`; a finger that moved nothing).
 */
const sliding = ref(false)
/** The keyboard's focus is in the grid's own names. */
const headFocus = ref(false)
/** Whether the copy lies over the grid's own names (see above). */
const copyOver = computed(() => stuck.value || (!sliding.value && !headFocus.value))
let slideEnd: ReturnType<typeof setTimeout> | undefined
/** Where a finger came down on the grid, until its drag has gone one way or the other. */
let touchAt: { x: number; y: number } | null = null
/** A finger is on the grid, its drag gone sideways: the days move until it lifts. */
let fingerSideways = false
function slide(): void {
  sliding.value = true
  clearTimeout(slideEnd)
  slideEnd = setTimeout(endSlide, STRIP_REST_MS)
}
function endSlide(): void {
  clearTimeout(slideEnd)
  if (!sliding.value || fingerSideways) return
  // The copy takes over where the days came to rest.
  follow()
  sliding.value = false
}
function onTouchStart(e: TouchEvent): void {
  const p = e.touches?.[0]
  touchAt = p && e.touches.length === 1 ? { x: p.clientX, y: p.clientY } : null
  fingerSideways = false
}
/**
 * A finger's drag on the grid, by its first moves: leaning sideways it is the days' (iOS sends this
 * before it scrolls them), up or down the page's, a lean an earlier move read taken back. Decided
 * once it has gone 10px.
 */
function onTouchMove(e: TouchEvent): void {
  const p = e.touches?.[0]
  if (!sideways.value || !touchAt || !p) return
  const dx = Math.abs(p.clientX - touchAt.x)
  const dy = Math.abs(p.clientY - touchAt.y)
  if (Math.max(dx, dy) < 3) return
  fingerSideways = dx > dy
  if (fingerSideways) slide()
  else endSlide()
  if (Math.max(dx, dy) >= 10) touchAt = null
}
/** The finger lifts: the days still glide, or rest, from here. */
function onTouchEnd(): void {
  touchAt = null
  if (!fingerSideways) return
  fingerSideways = false
  slide()
}
function onHeadFocus(e: FocusEvent): void {
  const el = e.target as Element | null
  headFocus.value = Boolean(el?.closest('thead') && showsRing(el))
}
function onHeadBlur(e: FocusEvent): void {
  const to = e.relatedTarget as Element | null
  headFocus.value = Boolean(to?.closest('thead') && table.value?.contains(to) && showsRing(to))
}
function follow(): void {
  const el = table.value
  const names = copy.value
  if (!el || !names) return
  if (copyTrack.value) copyTrack.value.style.transform = `translateX(${-el.scrollLeft}px)`
  // Hidden where the grid doesn't fold, where its own names stick.
  stuck.value =
    names.getClientRects().length > 0 &&
    names.getBoundingClientRect().top > el.getBoundingClientRect().top + 0.5
}
watch(
  sideways,
  (on, was) => {
    if (on === was) return
    if (on) {
      window.addEventListener('scroll', follow, { passive: true })
      window.addEventListener('resize', follow, { passive: true })
      void nextTick(follow)
    } else {
      window.removeEventListener('scroll', follow)
      window.removeEventListener('resize', follow)
      stuck.value = false
    }
  },
  { immediate: true },
)
// New days, earlier weeks loaded or a strip placed again: the copy follows the grid's scroll.
watch([() => props.days.length, () => props.days[0]?.key, col], () => void nextTick(follow))
onBeforeUnmount(() => {
  window.removeEventListener('scroll', follow)
  window.removeEventListener('resize', follow)
  clearTimeout(slideEnd)
})

let observer: ResizeObserver | undefined
onMounted(() => {
  place()
  // jsdom has no ResizeObserver; every browser the app supports has.
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(onResize)
    observer.observe(table.value!)
  }
})
onBeforeUnmount(() => {
  clearTimeout(rest)
  observer?.disconnect()
})
// Earlier weeks, another view, a new day, the screen turned, Edit plan closed: stand on the day.
watch(
  [() => props.days[0]?.key, () => props.days.at(-1)?.key, () => props.strip?.shown],
  () => void nextTick(place),
)
// Another tracker's strip came to rest: follow it, unless already there.
watch(
  () => props.strip?.last,
  (key) => {
    if (props.strip && indexOf(key ?? null) !== lastNow()) show(indexOf(key ?? null))
  },
)
// An arrow: 7 days, held inside the strip; View today: the end.
watch(
  () => props.strip?.move.n,
  () => {
    const strip = props.strip
    if (!strip) return
    const to = strip.move.by === null ? props.days.length - 1 : (aim ?? lastNow()) + strip.move.by
    const held = Math.min(props.days.length - 1, Math.max(strip.shown - 1, to))
    aim = props.reduced ? null : held
    show(held, !props.reduced)
  },
)
</script>

<!--
  One week (brand/design-system/project/components/WeekGrid): the name column, seven day columns
  (or a rolling window's 7 or 14, the last today, K243)
  hairline rules between rows, an ink rule under the header, no boxes and no
  card around it. Today has no band (K36): only its name for a screen reader says it, unless
  Settings › Labs › Today's highlight has a colour (K363). Then main.css fills today's day name
  with it, from the root's `data-today-border`, even round the name and rounded at every corner
  (K364), and draws no line anywhere. Today's heading and its
  copy over a sideways grid carry `data-today` for it (the sliding copies clone the grid).

  On screen the table is a CSS grid (its row groups and body rows `display: contents`, so the
  explicit roles carry the table's meaning). Its heading row is a subgrid row across it, sticky
  under the band on `canvas` (K344); a sideways grid held upright has a copy of it instead. It fills the height its screen leaves (PlannerScreen): rows
  share it, each one height (K340), at least --grid-row-min, the least its lines need, and the grid
  stops at --grid-row-max a row (--grid-row-cap, 82g, or 74g on a mouse or trackpad, K347;
  main.css), so a tracker with few rows keeps its rows' height,
  from the grid's top, and space is left under it (K114). Every row has the same lines
  (`data-two-lines`): the name's, then the note's where any row shows a second line. Each day cell
  is a size container that its DayMark fills. Folded (held upright) the names leave their column: each row's
  name line spans the seven days above its boxes, placed by the row's --line-row and --box-row,
  Nothing scrolls sideways, but a 14-day window: folded, its days keep a week's width and scroll
  sideways, opening at today, with each name held at the left edge (K247). The grid is then the
  containing block of what sits absolute inside it (the names' screen-reader words), which would
  otherwise widen the page past the screen. On paper it is a
  table again, at the colgroup's widths and DayMark's fixed size.

  Edit plan has the week's columns: no Edit button (K104) and no Remove column (K120). Its rows are
  a fixed 100u (K54).

  The `corner` slot fills the heading row's empty corner, over the name column, at its foot: Edit
  plan's daily target with Tracker name as the title on, where the screen has no title line
  (K350). The corner keeps its name for a screen reader, the column's ("Exercise"), and is no
  stop of the grid's own: what the slot holds keeps its own place in the Tab order.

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
  <div
    class="contents"
    :class="sideways && 'folded:grid folded:flex-none folded:grid-cols-[minmax(0,1fr)]'"
    data-slot="week-grid-place"
  >
    <!-- The grid's place (K344) has no box of its own, so the table is its screen's flex item.
         On a sideways grid held upright it is a one-cell grid, which the copy of the day names
         shares with the table. The copy is aria-hidden and holds no buttons, each name a day
         wide, moved sideways with the days. It lies over the grid's own names, letting a press
         through to them until they have gone above its place (`stuck`), and under them while
         the days move sideways before then (`copyOver`). -->
    <div
      v-if="sideways"
      ref="copy"
      aria-hidden="true"
      data-slot="day-names-copy"
      data-noprint
      class="hidden folded:sticky folded:top-(--grid-stick) folded:block folded:self-start folded:overflow-hidden folded:bg-canvas folded:[grid-area:1/1]"
      :class="[copyOver ? 'folded:z-4' : 'folded:z-2', !stuck && 'folded:pointer-events-none']"
      @click="pressCopy"
    >
      <div
        ref="copyTrack"
        class="grid"
        :class="
          strip
            ? 'grid-cols-[repeat(var(--days),var(--strip-col))]'
            : 'grid-cols-[repeat(var(--days),var(--fold-day-w))]'
        "
        :style="{ '--days': days.length, ...stripStyle }"
      >
        <div
          v-for="(d, i) in days"
          :key="d.key"
          class="flex flex-col items-center justify-end border-b border-ink text-center"
          :data-rest="restDays?.[i] ? '' : undefined"
          :data-shade="d.shade ? '' : undefined"
          :data-today="d.isToday ? 'true' : undefined"
          :data-day="i"
          data-slot="day-head-copy"
        >
          <div
            class="my-1.5 inline-flex min-h-(--grid-head-btn) w-full touch-manipulation flex-col items-center justify-start rounded-md py-1 select-none [-webkit-touch-callout:none] motion-safe:transition-[background-color] motion-safe:duration-120 short:my-1"
            :class="headButtonClass(i)"
            :data-locked="lockedDays?.[i] ? '' : undefined"
            data-slot="rest-day-copy"
          >
            <span
              class="label text-(length:--fs-day) leading-tight whitespace-nowrap"
              :class="dayNameClass(i)"
              >{{ d.name }}</span
            >
            <span
              v-if="restDays?.[i]"
              class="font-serif text-[15px] leading-[18px] text-rest italic"
              data-slot="rest-word"
              >rest</span
            >
          </div>
        </div>
      </div>
    </div>
    <table
      ref="table"
      v-bind="$attrs"
      role="grid"
      :aria-label="tableLabel"
      class="w-full table-fixed border-collapse tabular-nums screen:grid screen:grid-cols-[var(--grid-name-track)_repeat(var(--days),minmax(0,1fr))] screen:grid-rows-[auto_var(--row-tracks)] screen:content-start full:max-h-[calc(var(--rows)*var(--grid-row-max)_+_var(--grid-head-h)_+_var(--grid-rule-lift,0px))] edit:max-h-[calc(var(--rows)*var(--grid-row-max)_+_var(--grid-head-h)_+_var(--grid-rule-lift,0px))] folded:max-h-none folded:grid-cols-[repeat(var(--days),minmax(0,1fr))] folded:grid-rows-none folded:content-start folded:[grid-area:1/1]"
      :class="
        strip
          ? 'folded:relative folded:snap-x folded:snap-mandatory folded:grid-cols-[repeat(var(--days),var(--strip-col))] folded:overflow-x-auto folded:overscroll-x-contain'
          : days.length > 7 &&
            'folded:relative folded:grid-cols-[repeat(var(--days),var(--fold-day-w))] folded:overflow-x-auto folded:overscroll-x-contain'
      "
      :style="{
        '--rows': emptyAdd ? 1 : rows.length,
        '--row-tracks': rowTracks || 'none',
        '--days': days.length,
        ...stripStyle,
      }"
      :data-days="days.length"
      data-week-grid
      :data-two-lines="twoLines ? '' : undefined"
      :data-strip="strip ? '' : undefined"
      :data-arranging="arrange ? '' : undefined"
      :data-dragging="arranger.dragging.value ? '' : undefined"
      @scroll.passive="onScroll"
      @scrollend="onScrollEnd"
      @pointerdown="onPointerDown"
      @touchstart.passive="onTouchStart"
      @touchmove.passive="onTouchMove"
      @touchend.passive="onTouchEnd"
      @touchcancel.passive="onTouchEnd"
      @focusin="onHeadFocus"
      @focusout="onHeadBlur"
    >
      <!-- Paper's column widths; on screen the grid's template sets them, and a colgroup would be
         a grid item. -->
      <colgroup class="screen:hidden">
        <col class="w-50" />
        <col v-for="d in days" :key="d.key" />
      </colgroup>
      <!-- The heading row (K344): on screen a row of its own across the grid (a subgrid), sticky
         under the band on the page's background, over a carried row and under the band; on paper
         a table row. A sideways grid's copy stands in for it held upright. -->
      <thead class="screen:contents">
        <tr
          role="row"
          class="border-b border-ink screen:sticky screen:top-(--grid-stick) screen:z-4 screen:col-span-full screen:row-start-1 screen:mb-[var(--grid-rule-lift,0px)] screen:grid screen:grid-cols-subgrid screen:border-b-0 screen:bg-canvas"
          :class="sideways && 'folded:relative folded:top-0 folded:z-3'"
        >
          <!-- The corner keeps the column's name when the `corner` slot fills it (K350): what
               the slot holds would otherwise name the heading. -->
          <th
            scope="col"
            role="columnheader"
            class="p-0 screen:flex screen:flex-col screen:justify-end screen:border-b screen:border-ink folded:hidden"
            :aria-label="$slots.corner ? label : undefined"
          >
            <!-- With the corner filled, a dialog over the week hides the page by aria-hidden
                 (Reka, the aria-hidden package), which keeps every `[aria-live]` element shown:
                 the daily target's announcement in the corner. It then hides the corner's
                 children one by one, and the header stays with no name. `aria-live="off"`, a
                 span's own default, keeps the name shown with it. -->
            <span
              class="sr-only"
              data-slot="grid-label"
              :aria-live="$slots.corner ? 'off' : undefined"
              >{{ label }}</span
            >
            <!-- What every grip's description says: its keys (K276). Hidden, it is still read. -->
            <span v-if="arrange" :id="helpId" hidden>{{ GRIP_HELP }}</span>
            <slot name="corner" />
          </th>
          <th
            v-for="(d, i) in days"
            :key="d.key"
            scope="col"
            role="columnheader"
            class="p-0 text-center align-bottom font-normal screen:flex screen:flex-col screen:items-center screen:justify-end screen:border-b screen:border-ink"
            :class="strip && 'folded:snap-start'"
            :aria-label="columnName(d, i)"
            :aria-current="d.isToday ? 'date' : undefined"
            :data-today="d.isToday"
            :data-met="shownMet(i) ? 'true' : undefined"
            :data-locked="lockedDays?.[i] ? '' : undefined"
            :data-rest="restDays?.[i] ? '' : undefined"
            :data-shade="d.shade ? '' : undefined"
            data-testid="day-head"
          >
            <!-- The day's name alone on screen (the owner's call, K29), a button that marks the day
               as a rest day (K223). It is two lines tall, so "rest" fits under the name without
               moving the rows (--grid-head-btn). The date stays for a screen reader, after the
               name, with ", rest day". -->
            <button
              type="button"
              class="mx-auto my-2 inline-flex min-h-(--grid-head-btn) min-w-14 touch-manipulation flex-col items-center justify-start rounded-md px-2 py-1 select-none [-webkit-touch-callout:none] motion-safe:transition-[background-color] motion-safe:duration-120 screen:my-[calc(var(--u)*12)] folded:my-1.5 folded:w-full folded:min-w-0 folded:px-0 folded:py-1 short:my-1"
              :class="headButtonClass(i)"
              :aria-pressed="Boolean(restDays?.[i])"
              :aria-disabled="lockedDays?.[i] ? 'true' : undefined"
              data-slot="rest-day-button"
              @click="pressName(i)"
            >
              <!-- A rest day: the name in the rest ink, never pen or underlined (K218). A met day: in
                 pen, underlined (K60). A locked day has no mark of its own (K232): its button is
                 aria-disabled, and its name says "locked" to a screen reader. -->
              <span
                class="label text-(length:--fs-day) leading-tight whitespace-nowrap"
                :class="dayNameClass(i)"
                data-slot="day-name"
                >{{ d.name }}</span
              >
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
        <template v-for="(row, i) in rows" :key="row.key">
          <TrackerRow
            v-if="row.kind !== 'group'"
            :index="i"
            :item="row.item"
            :href="itemHref(section, row.item.id)"
            :details="detailsFor?.(row.item)"
            :note="noteFor?.(row.item)"
            :hidden-note="hiddenNoteFor?.(row.item)"
            :days="days"
            :marks="marksFor(row.item.id)"
            :counts="countsFor?.(row.item.id)"
            :sets="setsFor?.(row.item)"
            :amounts="amountsFor?.(row.item)"
            :recovery="recoveryFor?.(row.item)"
            :logs="logsFor?.(row.item)"
            :recommended="recommendedFor?.(row.item)"
            :mark-set="markSet"
            :animation="animation"
            :locked="lockedDays"
            :paused="pausedFor?.(row.item) ?? null"
            :planned="plannedFor?.(row.item)"
            :rest="restDays"
            :grip="
              arrange
                ? { row: row.key, help: helpId, carried: arranger.carried.value === row.key }
                : undefined
            "
            :member="row.kind === 'member'"
            :data-row-key="row.key"
            :data-row-kind="row.kind"
            :data-row-group="row.kind === 'member' ? row.group.key : undefined"
            v-bind="dragAttrs(row.key, row.kind === 'member' ? row.group.key : null)"
            @toggle="(day: number, press: Press) => $emit('toggle', row.item.id, day, press)"
          />
          <GroupRow
            v-else
            :index="i"
            :group="row.group"
            :open="row.open"
            :days="days"
            :summaries="row.open ? [] : summaries(row.group)"
            :recommended="row.open ? undefined : groupRecommended(row.group)"
            :mark-set="markSet"
            :rest="restDays"
            :grip="
              arrange
                ? { row: row.key, help: helpId, carried: arranger.carried.value === row.key }
                : undefined
            "
            :naming="arrange"
            :fresh="fresh === row.key"
            :data-row-key="row.key"
            data-row-kind="group"
            :data-row-group="row.key"
            v-bind="dragAttrs(row.key, null)"
            @fold="openGroups.toggle(row.key)"
            @rename="(name: string, follow: string | null) => renameGroup(row.key, name, follow)"
            @named="focusHeading(row.key)"
            @shown="fresh = null"
          />
        </template>
        <!-- An empty tracker's Add (K338, WeekGrid card): a row of its own under the day names, one
           row high, with the name column's least width (the grid's one widget, so Tab reaches it)
           so its days stand where a short list's do. The button is `contain: inline-size`, so
           however long its words it never widens the column. Folded it is grid row 2 under the
           names, across the grid, and a 14-day window's days scroll under its button, held at the
           left edge as a name is. The second cell only carries the row's rule across the days. -->
        <tr
          v-if="emptyAdd"
          role="row"
          class="border-b border-line screen:contents"
          data-slot="empty-row"
        >
          <td
            role="gridcell"
            class="screen:col-start-1 screen:row-start-2 screen:flex screen:min-w-(--grid-name-w) screen:items-center screen:border-b screen:border-line screen:pr-[calc(var(--u)*12)] folded:col-[1/-1] folded:row-2 folded:min-h-16 folded:min-w-0 folded:pr-0"
          >
            <div
              class="min-w-0 screen:grow screen:[contain:inline-size] folded:sticky folded:left-0 folded:max-w-[calc(100vw-2*var(--screen-pad-x))]"
            >
              <Button
                variant="quiet"
                class="-ml-2.5 pr-3.5 pl-2.5 text-(length:--name-text) leading-[1.2] text-ink-secondary hover:not-disabled:text-ink"
                data-slot="empty-add"
                data-add
                data-testid="empty-add"
                :aria-label="emptyAdd.label"
                @click="$emit('add')"
              >
                <Plus aria-hidden="true" class="size-[max(20px,calc(var(--u)*24))]!" />{{
                  emptyAdd.text
                }}
              </Button>
            </div>
          </td>
          <td
            role="gridcell"
            aria-hidden="true"
            :colspan="days.length"
            class="screen:col-[2/-1] screen:row-start-2 screen:border-b screen:border-line folded:hidden"
          ></td>
        </tr>
        <!-- The carried row's lift (K276): its edge and shadow under its cells, which take the
           panel, and the tag that says where it will go. -->
        <template v-if="arranger.lift.value">
          <div
            aria-hidden="true"
            data-slot="row-lift"
            class="pointer-events-none absolute z-1 rounded-sm shadow-overlay outline outline-line"
            :style="liftStyle"
          />
          <div
            v-if="arranger.lift.value.tag"
            aria-hidden="true"
            data-slot="row-onto-tag"
            class="pointer-events-none absolute z-3 flex items-center justify-end p-px pr-2 folded:h-[calc(var(--grid-name-top)+var(--row-lines))]!"
            :style="tagStyle"
          >
            <span
              class="max-w-full truncate rounded-sm px-3 py-1.5 text-[16px] leading-tight font-semibold"
              :class="
                arranger.lift.value.hint
                  ? 'flex items-center self-stretch bg-panel text-ink-secondary'
                  : 'bg-ink text-on-ink'
              "
              >{{ arranger.lift.value.tag }}</span
            >
          </div>
        </template>
      </tbody>
    </table>
  </div>
</template>

import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { usePlannerStore } from '@/stores/planner'
import {
  MAX_CARDIO_DURATION,
  MAX_DAILY_PICK,
  MAX_DURATION,
  MAX_SETS,
  MAX_TARGET,
  MIN_DAILY_PICK,
  MIN_TARGET,
  clamp,
  normaliseDistance,
  normaliseFood,
  normaliseWeight,
  type Counts,
  type Exercise,
  type ExerciseMeasure,
  type Log,
  type LogMeasure,
  type Mark,
  type Rest,
} from '@/lib/storage'
import {
  changeFrom,
  copyPlan,
  dayItems,
  normalisePlanDays,
  planSource,
  type PlanDays,
  type PlanDaysByWeek,
  type Plans,
} from '@/lib/plans'
import {
  groupNames,
  joinGroup,
  renameGroup as renameGroupIn,
  sameOrder,
  type Arranged,
} from '@/lib/rowOrder'
import { TODAY_NAME, TODAY_SCREEN } from '@/lib/screens'
import * as tracker from '@/lib/tracker'
import {
  SECTIONS,
  TRACKER_TYPES,
  defaultItems,
  isSection,
  type Item,
  type TrackerType,
  type TrackerTypeId,
} from '@/lib/trackerTypes'
import {
  MAX_TRACKERS,
  arrangedPositions,
  inOrder,
  isLive,
  nextPosition,
  normaliseTrackerName,
  showsIn,
  type TrackerColour,
  type TrackerInfo,
} from '@/lib/trackers'

/**
 * One tracker's plans and log, as the sync store fills and saves them, the sets counted on its days
 * (K198), its rest days (K218) and its plans' day values (docs/architecture.md §2), each absent
 * while it has none. The day values sit beside the plans, never inside an item: the item
 * normalisers drop keys they don't know, and a plan copy is shallow.
 */
export type TrackerData = {
  plans: Plans<Item>
  log: Log
  counts?: Counts
  rest?: Rest
  days?: PlanDaysByWeek
}

/**
 * What an Add or Edit form gives, for an item of any kind: a name and a weekly goal, and the
 * fields its kind records. A strength item reads sets, reps or a time, each side and a weight; a
 * cardio item a time and a distance; a food or a habit its measure (K424). The rest are ignored.
 */
export type NewItem = {
  name: string
  /** The weekly goal; left out, an added item gets its kind's, and an edited one keeps its own. */
  target?: number
  /**
   * A strength or mobility item's Steps or Run (K238, K239); left out for reps, or time with a
   * `duration`. Steps keeps reps' fields; a run keeps only its weight and goal.
   */
  measure?: ExerciseMeasure | LogMeasure
  /** A food's or a habit's count (K424): its target for a day, and its unit. */
  perDay?: number
  unit?: string
  sets?: number
  /** Reps per set; ignored when `duration` is set. */
  reps?: number
  /** Seconds per set for a timed exercise; a cardio item's whole time. */
  duration?: number
  perSide?: boolean
  weight?: number
  /** A cardio item's kilometres. */
  distance?: number
}

/** What the cardio form gives: a name, a time and a distance, and a goal. */
export type NewCardio = Pick<NewItem, 'name' | 'duration' | 'distance' | 'target'>

/**
 * A strength item's stored fields from form input. An exercise counts reps or time, never both:
 * a duration keeps reps at 0. Steps (K238) counts reps under its own word, so it has no time. A
 * run (K239) has no sets, reps, time or sides: only its weight.
 */
function exerciseFields(input: NewItem, name: string): Omit<Exercise, 'id' | 'target'> {
  const weight = normaliseWeight(input.weight)
  if (input.measure === 'run') {
    return { name, measure: 'run', reps: 0, ...(weight !== undefined ? { weight } : {}) }
  }
  const steps = input.measure === 'steps'
  const duration =
    !steps && input.duration !== undefined && Number.isFinite(input.duration) && input.duration > 0
      ? Math.min(MAX_DURATION, Math.floor(input.duration))
      : 0
  const reps =
    !duration && input.reps !== undefined && Number.isFinite(input.reps) && input.reps > 0
      ? Math.floor(input.reps)
      : 0
  const sets = Math.min(MAX_SETS, Math.floor(input.sets ?? 0))
  return {
    name,
    ...(steps ? { measure: 'steps' as const } : {}),
    ...(sets > 0 ? { sets } : {}),
    reps,
    ...(duration ? { duration } : {}),
    perSide: input.perSide === true,
    ...(weight !== undefined ? { weight } : {}),
  }
}

/**
 * The item as stored for a tracker of `kind`, or null when the trimmed name is empty: a cardio
 * item's whole seconds and km within their limits, each left out when not set; a strength or
 * mobility item's fields as `exerciseFields` cleans them, a mobility item's without a weight; a
 * food's or a habit's measure, with a count's target and unit.
 */
function buildItem(kind: TrackerTypeId, id: string, input: NewItem, goal: number): Item | null {
  const name = input.name.trim()
  if (!name) return null
  const target = clamp(goal, MIN_TARGET, MAX_TARGET)
  const type = TRACKER_TYPES[kind]
  if (type.plan === 'exercise') {
    const fields = exerciseFields(type.weighted ? input : { ...input, weight: undefined }, name)
    return { id, ...fields, target }
  }
  if (type.plan === 'food') {
    const { measure, perDay, unit } = input
    return normaliseFood({ id, name, target, measure, perDay, unit })
  }
  const duration = Math.round(input.duration ?? 0)
  const distance = normaliseDistance(input.distance)
  return {
    id,
    name,
    ...(duration > 0 ? { duration: Math.min(MAX_CARDIO_DURATION, duration) } : {}),
    ...(distance !== undefined ? { distance } : {}),
    target,
  }
}

const NO_PLANS: Readonly<Plans<Item>> = Object.freeze({})
const NO_LOG: Readonly<Log> = Object.freeze({})
const NO_COUNTS: Readonly<Counts> = Object.freeze({})
const NO_REST: Readonly<Rest> = Object.freeze({})
const NO_DAYS: Readonly<PlanDaysByWeek> = Object.freeze({})
const NO_DAY_VALUES: Readonly<PlanDays> = Object.freeze({})

/**
 * The account's trackers (K123) and, per tracker, its plans and log, keyed by tracker id. The
 * visible week comes from the planner store, and each tracker's plans carry forward week to week
 * (`planSource`). The sync store fills it through `adopt` and saves its changes: a new tracker is a
 * `tracker-create` operation, a renamed or moved one, a new daily target or a new colour a
 * `tracker-patch`, and an ended one a `tracker-end` (docs/architecture.md §7).
 *
 * A tracker is never removed: Delete tracker ends it from the week on screen (K122), and earlier
 * weeks still show it, with its items. Items' notes and fields are the details store's.
 */
export const useTrackersStore = defineStore('trackers', () => {
  const planner = usePlannerStore()
  /** Every tracker of the account, ended ones included, as adopted. */
  const list = ref<TrackerInfo[]>([])
  /** Each tracker's plans and log by tracker id; a tracker with neither may have no entry. */
  const data = ref<Record<string, TrackerData>>({})
  /**
   * The programme trackers' ids (docs/specs/2026-11-17-programmes.md §4), from the runs the sync
   * store reads: their plans are the server's engine's alone (spec §11.1), so nothing here edits
   * them.
   */
  const programmes = ref<string[]>([])

  /** Every tracker in the week's order: by position, then by id. */
  const ordered = computed(() => inOrder(list.value))
  /**
   * The weeks that say which trackers show (K510). While today is on show it is this week alone, so
   * a removed tracker goes at once, though a rolling window (K243) or a phone's strip (K252) holds
   * days of weeks it had. Looking back, it is the weeks on show; a phone keeps this week's trackers
   * then too, so the one under the finger never goes as the strip passes its first week (K389).
   */
  const showingWeeks = computed(() => {
    if (planner.todayOnShow) return [planner.currentWeekKey]
    return planner.strip ? [...planner.rowWeeks, planner.currentWeekKey] : planner.rowWeeks
  })
  /** The trackers on the planner: those that show in any of `showingWeeks`, in the week's order. */
  const shown = computed(() =>
    ordered.value.filter((t) => showingWeeks.value.some((week) => showsIn(t, week))),
  )

  /**
   * Whether the Today screen comes before the trackers (K432): in the week, not Edit plan, while the
   * days on show include today and a tracker shows.
   */
  const todayShows = computed(() => planner.todayOnShow && shown.value.length > 0)
  /** The planner's screens in order, by id: Today while it shows, then the trackers. */
  const screenIds = computed(() => [
    ...(todayShows.value ? [TODAY_SCREEN] : []),
    ...shown.value.map((t) => t.id),
  ])
  /** What the band and the way back call a planner screen; undefined for one that isn't there. */
  function screenName(id: string | null | undefined): string | undefined {
    if (id === TODAY_SCREEN) return todayShows.value ? TODAY_NAME : undefined
    return shown.value.find((t) => t.id === id)?.name
  }

  /**
   * The trackers that aren't gone by today's week, in the week's order: what New tracker and Customise
   * trackers list. One that starts in a later week counts, and so does a programme still to end.
   */
  const live = computed(() => ordered.value.filter((t) => isLive(t, planner.currentWeekKey)))

  /** Whether the tracker is a programme tracker, whose plan only its programme changes. */
  function isProgramme(id: string): boolean {
    return programmes.value.includes(id)
  }

  /** The programme trackers, as the sync store last read the runs. */
  function setProgrammes(ids: string[]): void {
    programmes.value = ids
  }

  function get(id: string): TrackerInfo | undefined {
    return list.value.find((t) => t.id === id)
  }

  /** Whether the account has the tracker, ended or not. */
  function has(id: string): boolean {
    return get(id) !== undefined
  }

  /**
   * A tracker's kind. An id the store doesn't hold (only while a page that named it closes) reads
   * as its fixed kind when it is one of the first three, and as strength otherwise.
   */
  function kindOf(id: string): TrackerTypeId {
    return get(id)?.kind ?? (isSection(id) ? SECTIONS[id].id : 'strength')
  }

  /** A tracker's kind's registry entry: its labels, fields, chips and marks. */
  function typeOf(id: string): TrackerType {
    return TRACKER_TYPES[kindOf(id)]
  }

  function plansOf(id: string): Plans<Item> {
    return data.value[id]?.plans ?? NO_PLANS
  }

  function logOf(id: string): Log {
    return data.value[id]?.log ?? NO_LOG
  }

  /** A week's log: the visible week's, or `week`'s for a rolling window's column (K243). */
  function weekOf(id: string, week = planner.weekKey): tracker.WeekLog {
    return logOf(id)[week] ?? {}
  }

  /** The sets counted on the tracker's days (K198), by week and item. */
  function countsOf(id: string): Counts {
    return data.value[id]?.counts ?? NO_COUNTS
  }

  /** The tracker's rest days (K218), by week. */
  function restOf(id: string): Rest {
    return data.value[id]?.rest ?? NO_REST
  }

  /** The visible week's rest days (K218), or `week`'s: seven flags, Monday first. */
  function restDays(id: string, week = planner.weekKey): boolean[] {
    return restOf(id)[week]?.slice() ?? Array<boolean>(7).fill(false)
  }

  /** The sets counted on a day of the visible week (K198), or of `week`; 0 for none. */
  function countOf(id: string, item: string, day: number, week = planner.weekKey): number {
    return tracker.countOf(countsOf(id)[week], item, day)
  }

  /** The tracker's plans' day values (docs/architecture.md §2), by week: only weeks with any. */
  function planDaysOf(id: string): Readonly<PlanDaysByWeek> {
    return data.value[id]?.days ?? NO_DAYS
  }

  /**
   * The visible week's day values, or `week`'s: its own plan's, `{}` for none. A week carried
   * forward has none of its own: it shows the plan it carries with Sunday's values all week.
   */
  function daysOf(id: string, week = planner.weekKey): Readonly<PlanDays> {
    if (!(week in plansOf(id))) return NO_DAY_VALUES
    return planDaysOf(id)[week] ?? NO_DAY_VALUES
  }

  /** The visible week's items as they stand on `day`, 0 (Monday) to 6 (Sunday), or `week`'s. */
  function dayItemsOf(id: string, day: number, week = planner.weekKey): Item[] {
    return dayItems(itemsOf(id, week), daysOf(id, week), day)
  }

  /**
   * The day an edit of `week`'s plan counts from until the Change day picker (K286): today in the
   * current week, and Monday, the whole week, in any other (D5).
   */
  function fromDayOf(week = planner.weekKey): number {
    return week === planner.currentWeekKey ? (planner.now.getDay() + 6) % 7 : 0
  }

  /**
   * The sets a press on `day` counts on an item of the visible week (K198, K207), or of `week`: its
   * sets on that day when it has 1 or more on a strength or mobility tracker, else 0.
   */
  function setsOf(id: string, item: string, day: number, week = planner.weekKey): number {
    return tracker.countedSets(
      kindOf(id),
      dayItemsOf(id, day, week).find((it) => it.id === item),
    )
  }

  /**
   * Whether an item of the visible week, or `week`, is a run on `day`, whose day counts days of
   * recovery (K240).
   */
  function recoveryOf(id: string, item: string, day: number, week = planner.weekKey): boolean {
    return tracker.isRecovery(
      kindOf(id),
      dayItemsOf(id, day, week).find((it) => it.id === item),
    )
  }

  /**
   * The visible week's items: its own plan, the one it carries forward, or, with no plan at all,
   * the default items (on the `exercise` and `diet` trackers only, spec §4). `week` reads another
   * week's the same way, for a rolling window's column (K243).
   */
  function itemsOf(id: string, week = planner.weekKey): Item[] {
    const plans = plansOf(id)
    const source = planSource(plans, week)
    return source ? plans[source]! : defaultItems(id)
  }

  /**
   * Whether `week`'s plan has the item, in a week the tracker shows in (spec §2). A rolling window's
   * day whose week doesn't plan the item has no box (K244).
   */
  function plannedIn(id: string, item: string, week: string): boolean {
    const t = get(id)
    if (!t || !showsIn(t, week)) return false
    return itemsOf(id, week).some((it) => it.id === item)
  }

  /**
   * The rows of a rolling window across `weeks`, earliest first (K244): every item any of their
   * plans has, once. The latest week's come first, in its order, then the items only earlier weeks
   * plan, latest first. Each is its latest week's copy, so its chips are the newest.
   */
  function windowItems(id: string, weeks: readonly string[]): Item[] {
    const t = get(id)
    const seen = new Set<string>()
    const out: Item[] = []
    for (const week of [...weeks].reverse()) {
      if (t && !showsIn(t, week)) continue
      for (const it of itemsOf(id, week)) {
        if (seen.has(it.id)) continue
        seen.add(it.id)
        out.push(it)
      }
    }
    return out
  }

  function markOf(id: string, item: string, day: number, week = planner.weekKey): Mark | null {
    return tracker.markOf(weekOf(id, week), item, day)
  }

  function isDone(id: string, item: string, day: number, week = planner.weekKey): boolean {
    return tracker.isDone(weekOf(id, week), item, day)
  }

  function totalFor(id: string, item: string): number {
    return tracker.totalFor(kindOf(id), weekOf(id), item)
  }

  /** How many of the week's items count on each day (K425); `week`'s, for a window's column. */
  function dayCounts(id: string, week = planner.weekKey): number[] {
    return tracker.dayCounts(kindOf(id), itemsOf(id, week), weekOf(id, week))
  }

  function grandTotal(id: string): number {
    return tracker.grandTotal(kindOf(id), itemsOf(id), weekOf(id))
  }

  /** How many of the visible week's items met their goal, each the week's by its days' (D3). */
  function goalsMet(id: string): number {
    return tracker.goalsMet(kindOf(id), itemsOf(id), weekOf(id), daysOf(id))
  }

  /**
   * How many items a day make a met day; null for a kind with none (cardio). A tracker not loaded
   * yet reads as its kind's default (`kindOf`), so the first trackers' Steppers always have one.
   */
  function dailyTarget(id: string): number | null {
    const t = get(id)
    return t ? t.dailyTarget : typeOf(id).dailyTarget
  }

  /** The tracker's data, created on first use; read back through the reactive map. */
  function ensure(id: string): TrackerData {
    if (!data.value[id]) data.value[id] = { plans: {}, log: {} }
    return data.value[id]!
  }

  // Any change to a week, marks included, gives it its own plan, so later edits to the week it was
  // carried from no longer move it. Its first change copies the items only: a carried week shows
  // Sunday's values all week, so it starts with no day values of its own.
  /** The visible week's own plan, or `week`'s, copied from what it shows on its first change. */
  function own(id: string, week = planner.weekKey): Item[] {
    const plans = ensure(id).plans
    if (!plans[week]) plans[week] = copyPlan(itemsOf(id, week))
    return plans[week]!
  }

  /**
   * Steps the day to its next mark in the kind's cycle: great, partial and missed in each drawing
   * for strength and cardio, then empty; in a tick or face set, the kinds once (K21). A food or a
   * habit steps by its measure (K424): yes and no, a traffic light's three, or one more counted. On an item with 1 set or more on a strength or mobility tracker, a press
   * counts one set instead (K198, K207): empty → 1 → … → its sets and on past them, up to 20. A
   * run counts days of recovery (K240): empty → 0 → … → 3 days → empty, stored as the days plus
   * one. `press` says which press it was (K201): a press (`add`), a long press (`back`: the mark
   * before, or one set fewer) or a triple press (`empty`). `week` is the day's week, the visible
   * one unless a rolling window's column says otherwise (K243).
   */
  function toggle(
    id: string,
    item: string,
    day: number,
    press: tracker.Press = 'add',
    week = planner.weekKey,
  ): void {
    // A programme's week is written by the server already, and is never this device's to copy.
    if (!isProgramme(id)) own(id, week)
    // The pressed day's own sets: a change from Wednesday leaves Monday's as they were.
    const sets = setsOf(id, item, day, week)
    const section = ensure(id)
    if (sets) {
      section.counts ??= {}
      const recovery = recoveryOf(id, item, day, week)
      tracker.countDay(section.log, section.counts, week, item, day, sets, press, recovery)
      return
    }
    const onDay = dayItemsOf(id, day, week).find((it) => it.id === item)
    const cycle = tracker.cycleFor(kindOf(id), planner.markSet, onDay)
    tracker.cycleDay(section.log, week, item, day, cycle, press)
    // A count left from when the item had sets goes with the press that steps its mark.
    if (section.counts) tracker.setCount(section.counts, week, item, day, 0)
  }

  /**
   * Makes a day of the visible week (or `week`) a rest day, or clears it (K218). A rest day is the tracker's,
   * not an item's, so it never gives the week its own plan (F9): the week goes on carrying its
   * plan forward. Its marks stay as they are. A week left with no rest day drops from the map,
   * and a tracker left with none loses it.
   */
  function toggleRest(id: string, day: number, week = planner.weekKey): void {
    if (!Number.isInteger(day) || day < 0 || day > 6) return
    const section = ensure(id)
    const rest = (section.rest ??= {})
    const days = rest[week] ?? Array<boolean>(7).fill(false)
    days[day] = !days[day]
    if (days.some(Boolean)) rest[week] = days
    else delete rest[week]
    if (!Object.keys(rest).length) delete section.rest
  }

  /**
   * Sets a week's day values: `days` for the week, or none, dropping the week, and the map when no
   * week is left with any.
   */
  function setDays(id: string, week: string, days: PlanDays): void {
    const section = ensure(id)
    if (Object.keys(days).length) {
      section.days ??= {}
      section.days[week] = days
    } else if (section.days) {
      delete section.days[week]
      if (!Object.keys(section.days).length) delete section.days
    }
  }

  /**
   * Puts `next`, the item as it stands on `fromDay` with a change made, into the visible week's
   * plan, counted from that day (`changeFrom`, docs/architecture.md §2): the new values run from
   * `fromDay` to Sunday, and the days before keep theirs. The week gets its own plan first.
   */
  function changeWeek(id: string, next: Item, fromDay: number): void {
    const week = planner.weekKey
    const changed = changeFrom(kindOf(id), own(id, week), daysOf(id, week), next, fromDay)
    ensure(id).plans[week] = changed.items
    setDays(id, week, changed.days)
  }

  /**
   * Steps an item's goal by `delta` from its goal on `fromDay` (0 for Monday, the whole week, to 6
   * for Sunday), clamped to 0–7, counted from that day: the days before keep theirs.
   */
  function changeTarget(id: string, item: string, delta: number, fromDay = 0): void {
    if (isProgramme(id)) return
    const onDay = dayItemsOf(id, fromDay).find((x) => x.id === item)
    if (!onDay) return
    changeWeek(
      id,
      { ...onDay, target: clamp(onDay.target + delta, MIN_TARGET, MAX_TARGET) },
      fromDay,
    )
  }

  /**
   * Adds an item to the top of the tracker's list this week (K275), cleaned for its kind; returns
   * its id, or null (and adds
   * nothing) when the trimmed name is empty or the tracker is a programme's. Its notes are its
   * details (the details store), not the week's.
   */
  function addItem(id: string, input: NewItem): string | null {
    if (isProgramme(id)) return null
    const itemId = tracker.newId()
    const it = buildItem(kindOf(id), itemId, input, input.target ?? typeOf(id).newTarget)
    if (!it) return null
    own(id).unshift(it)
    return itemId
  }

  /**
   * Replaces the item's fields this week, keeping its id and history; the goal stays as it is
   * when the input leaves it out. The input is the item as it stands on `fromDay` (0 for Monday,
   * the whole week, to 6 for Sunday), and what it changes counts from that day: the days before
   * keep their values (docs/architecture.md §2). The name and measure are the whole week's. False
   * for an empty name, an item not in the week or a programme tracker.
   */
  function updateItem(id: string, item: string, input: NewItem, fromDay = 0): boolean {
    if (isProgramme(id)) return false
    const current = itemsOf(id).find((it) => it.id === item)
    const onDay = dayItemsOf(id, fromDay).find((it) => it.id === item)
    if (!current || !onDay) return false
    const next = buildItem(kindOf(id), item, input, input.target ?? onDay.target)
    if (!next) return false
    // Its group is the Group field's, which saves on its own (`setGroup`).
    if ('group' in current && current.group) (next as Exercise).group = current.group
    changeWeek(id, next, fromDay)
    return true
  }

  /**
   * Renames the item this week, for the whole week: a name never counts from a day, so nothing
   * splits. The item is Sunday's, rebuilt with the name as an edit stores it (`buildItem`), and
   * the week's day values stay, read again against it. False for an empty name, an item not in the
   * week or a programme tracker.
   */
  function renameItem(id: string, item: string, name: string): boolean {
    if (isProgramme(id)) return false
    const current = itemsOf(id).find((it) => it.id === item)
    if (!current) return false
    const next = buildItem(kindOf(id), item, { ...current, name }, current.target)
    if (!next) return false
    if ('group' in current && current.group) (next as Exercise).group = current.group
    const week = planner.weekKey
    const days = daysOf(id, week)
    const items = own(id, week)
    items[items.findIndex((it) => it.id === item)] = next
    setDays(id, week, normalisePlanDays(kindOf(id), items, days))
    return true
  }

  /**
   * The week on screen's plan in a new order, or with its groups changed (K276, K280): the same
   * items, in `next`'s order and with `next`'s groups. Every other field is the week's own, by id,
   * so a list read before a sync or an edit can't put an old name, weight or target back. It is
   * saved like any change to a plan, and carries forward (K127). False, and nothing changes, on a
   * programme tracker, for a list that isn't the week's items, or for the order it has already.
   */
  function arrange(id: string, next: readonly Arranged[]): boolean {
    if (isProgramme(id)) return false
    const current = itemsOf(id)
    const byId = new Map(current.map((it) => [it.id, it]))
    if (next.length !== byId.size || new Set(next.map((it) => it.id)).size !== byId.size)
      return false
    if (!next.every((it) => byId.has(it.id)) || sameOrder(current, next)) return false
    const week = planner.weekKey
    const days = daysOf(id, week)
    const items = next.map((it) => {
      const copy = { ...byId.get(it.id)! } as Item & { group?: string }
      if (it.group) copy.group = it.group
      else delete copy.group
      return copy
    })
    ensure(id).plans[week] = items
    // The day values stay, each day's items in the new order.
    setDays(id, week, normalisePlanDays(kindOf(id), items, days))
    return true
  }

  /**
   * Puts the item in the group called `name` this week (K280): at the top of it when the week has
   * it, spelled as the group is, or a new group where the item stands. An empty name takes it out
   * of its group, to just after it. Only a strength or mobility tracker's items have groups. False
   * when nothing changes, or on a programme tracker.
   */
  function setGroup(id: string, item: string, name: string): boolean {
    if (TRACKER_TYPES[kindOf(id)].plan !== 'exercise') return false
    return arrange(id, joinGroup(itemsOf(id), item, name))
  }

  /**
   * Renames the group with row key `key` this week (K282): every item of it takes the name, so the
   * change is saved like the plan and carries forward, as `setGroup` is. A name another group has
   * joins the two (`renameGroup` in rowOrder). False when nothing changes, or on a tracker without
   * groups.
   */
  function renameGroup(id: string, key: string, name: string): boolean {
    if (TRACKER_TYPES[kindOf(id)].plan !== 'exercise') return false
    return arrange(id, renameGroupIn(itemsOf(id), key, name))
  }

  /** The week's groups in a tracker, in plan order, with how many items each has (K280). */
  function groupsOf(id: string): { name: string; size: number }[] {
    return groupNames(itemsOf(id))
  }

  /**
   * Removes the item from this week's plan, and its day values with it; later weeks follow it, as
   * plans carry forward (K127). Earlier weeks keep it, and its marks and details stay in storage.
   */
  function removeItem(id: string, item: string): void {
    if (isProgramme(id)) return
    const week = planner.weekKey
    const kept = own(id, week).filter((it) => it.id !== item)
    ensure(id).plans[week] = kept
    setDays(id, week, normalisePlanDays(kindOf(id), kept, daysOf(id, week)))
  }

  /**
   * Sets a tracker's daily target, clamped to 1–8 (K30, K57). False for a kind with none (cardio)
   * or a tracker not here.
   */
  function setDailyTarget(id: string, target: number): boolean {
    const t = get(id)
    if (!t || TRACKER_TYPES[t.kind].dailyTarget === null) return false
    t.dailyTarget = clamp(Math.round(target), MIN_DAILY_PICK, MAX_DAILY_PICK)
    return true
  }

  function changeDailyTarget(id: string, delta: number): boolean {
    const current = dailyTarget(id)
    return current !== null && setDailyTarget(id, current + delta)
  }

  /**
   * Adds a tracker after every other, empty, with its kind's daily target, starting in the week
   * on screen (K124). Returns its id, made here (`newId`) so a create sent again is safe, or null
   * (and adds nothing) for a blank name or an account at MAX_TRACKERS.
   */
  function createTracker(input: { name: string; kind: TrackerTypeId }): string | null {
    const name = normaliseTrackerName(input.name)
    if (name === null || list.value.length >= MAX_TRACKERS) return null
    const id = tracker.newId()
    list.value.push({
      id,
      name,
      kind: input.kind,
      position: nextPosition(list.value),
      dailyTarget: TRACKER_TYPES[input.kind].dailyTarget,
      startWeek: planner.weekKey,
      endWeek: null,
    })
    data.value[id] = { plans: {}, log: {} }
    return id
  }

  /** Renames a tracker (trimmed, at most 60 characters). False for a blank name or no tracker. */
  function renameTracker(id: string, name: string): boolean {
    const t = get(id)
    const next = normaliseTrackerName(name)
    if (!t || next === null) return false
    t.name = next
    return true
  }

  /**
   * Gives a tracker a colour, or none (Customise trackers, K434, K435). A programme's tracker can have
   * one like any other. False, changing nothing, for the colour it has or a tracker not here.
   */
  function setColour(id: string, colour: TrackerColour | null): boolean {
    const t = get(id)
    if (!t || (t.colour ?? null) === colour) return false
    if (colour) t.colour = colour
    else delete t.colour
    return true
  }

  /**
   * Puts the live trackers in the order of `ids` (Customise trackers, K431), the ended ones after them:
   * the first comes right after Today (K432). A programme's tracker moves like any other, since its
   * place is no part of its plan. False, changing nothing, unless `ids` names each live tracker once
   * and in a new order.
   */
  function arrangeTrackers(ids: readonly string[]): boolean {
    const now = live.value.map((t) => t.id)
    if (ids.length !== now.length || new Set(ids).size !== now.length) return false
    if (!ids.every((id) => now.includes(id)) || ids.every((id, i) => id === now[i])) return false
    const positions = arrangedPositions(list.value, ids)
    list.value = list.value.map((t) => ({ ...t, position: positions.get(t.id)! }))
    return true
  }

  /**
   * Delete tracker (K122): ends the tracker from the week on screen, whichever it is. Its plans,
   * marks and notes stay, and earlier weeks still show it. An earlier end stays. False for a
   * tracker not here.
   */
  function endTracker(id: string): boolean {
    const t = get(id)
    if (!t) return false
    const week = planner.weekKey
    if (t.endWeek === null || week < t.endWeek) t.endWeek = week
    return true
  }

  /** Replace the trackers and their data wholesale: from the cache, the server, or another tab. */
  function adopt(trackers: TrackerInfo[], sections: Record<string, TrackerData>): void {
    list.value = trackers
    data.value = sections
  }

  /**
   * Replace one week of a tracker's plan and its day values, e.g. with the server's copy after a
   * conflict. The day values are read against the items (`normalisePlanDays`), so the store keeps
   * its own copy; none given clears the week's.
   */
  function adoptWeek(id: string, week: string, items: Item[], days: unknown = {}): void {
    ensure(id).plans[week] = items
    setDays(id, week, normalisePlanDays(kindOf(id), items, days))
  }

  /** Replace one tracker, or add it, e.g. with the server's copy after a write. */
  function adoptTracker(next: TrackerInfo): void {
    const i = list.value.findIndex((t) => t.id === next.id)
    if (i < 0) list.value.push(next)
    else list.value[i] = next
  }

  function clear(): void {
    adopt([], {})
  }

  return {
    list,
    data,
    programmes,
    ordered,
    shown,
    todayShows,
    screenIds,
    screenName,
    live,
    get,
    has,
    isProgramme,
    setProgrammes,
    kindOf,
    typeOf,
    plansOf,
    logOf,
    weekOf,
    countsOf,
    countOf,
    restOf,
    restDays,
    planDaysOf,
    daysOf,
    dayItemsOf,
    fromDayOf,
    setsOf,
    recoveryOf,
    itemsOf,
    plannedIn,
    windowItems,
    markOf,
    isDone,
    totalFor,
    dayCounts,
    grandTotal,
    goalsMet,
    dailyTarget,
    toggle,
    toggleRest,
    changeTarget,
    addItem,
    updateItem,
    renameItem,
    arrange,
    setGroup,
    renameGroup,
    groupsOf,
    removeItem,
    setDailyTarget,
    changeDailyTarget,
    createTracker,
    renameTracker,
    setColour,
    arrangeTrackers,
    endTracker,
    adopt,
    adoptWeek,
    adoptTracker,
    clear,
  }
})

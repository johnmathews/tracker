import { TRACKER_TYPES, type TrackerTypeId } from '@/lib/trackerTypes'

/** Week Monday `YYYY-MM-DD` → that week's items. A week without an entry follows another week's. */
export type Plans<T> = Record<string, T[]>

/** The key `week` reads in a map by week: its own; else the latest earlier; else the earliest. */
function sourceWeek(byWeek: Readonly<Record<string, unknown>>, week: string): string | null {
  // `in`, not Object.hasOwn: Vue tracks `in` on a reactive object, so callers' computeds update.
  if (week in byWeek) return week
  // `YYYY-MM-DD` keys sort chronologically as strings.
  const keys = Object.keys(byWeek).sort()
  return keys.filter((k) => k < week).at(-1) ?? keys[0] ?? null
}

/**
 * The week whose plan `week` shows: its own; else the latest earlier planned week (carry forward);
 * else, for weeks before the first plan, the earliest one. Null when nothing is planned yet.
 */
export function planSource(plans: Plans<unknown>, week: string): string | null {
  return sourceWeek(plans, week)
}

/**
 * The week whose row of an item's details `week` shows (D2), by `planSource`'s rule: its own, a
 * cleared `{}` included; else the latest earlier row; else, for weeks before every row, the
 * earliest one. Null when the item has no rows. As the API's `details_source`.
 */
export function detailsSource(rows: Readonly<Record<string, object>>, week: string): string | null {
  return sourceWeek(rows, week)
}

/** A copy whose items can be edited without touching the week it came from. */
export function copyPlan<T extends object>(items: T[]): T[] {
  return items.map((it) => ({ ...it }))
}

/**
 * One item's values on one day, by field, where they differ from the item's own (docs/api.md §3,
 * Day values): a number, or a boolean for `perSide`. A field the item leaves out is 0 here
 * (`false` for `perSide`). As the API's `DayValues`.
 */
export type DayValues = Record<string, number | boolean>

/**
 * A week's day values: for Monday (`"0"`) to Saturday (`"5"`), each item's values by item id
 * where they differ from its own in the week's items, which hold the values in force on Sunday.
 * `{ "2": { pu: { reps: 12 } } }`. `{}` is a week with none. As the API's `PlanDays`.
 */
export type PlanDays = Record<string, Record<string, DayValues>>

/** A tracker's day values by week Monday: only weeks with any. As the API's `PlanDaysByWeek`. */
export type PlanDaysByWeek = Record<string, PlanDays>

/** The fields that follow the day which every stored item keeps, at 0 too. */
const ALWAYS_KEPT: ReadonlySet<string> = new Set(['reps', 'target'])

/**
 * The week's items as they stand on `day`, 0 (Monday) to 6 (Sunday), given the week's own day
 * values. Each item's values for that day are laid over it, and a field at its none (0, or false
 * for `perSide`) is left out unless every item keeps it (`reps`, `target`), so a day's item reads
 * as a stored one does. Sunday's are the items themselves, and so is every day of a week with none,
 * such as a week carried forward. An item with day values is a new object; one without is the item
 * itself, so neither is changed in place. As the API's `day_items`; fixtures/plan-days/ holds the
 * two to the same cases.
 */
export function dayItems<T extends { id: string }>(
  items: readonly T[],
  days: Readonly<PlanDays>,
  day: number,
): T[] {
  const onDay = day >= 0 && day < 6 ? (days[String(day)] ?? {}) : {}
  return items.map((it) => {
    const values = Object.hasOwn(onDay, it.id) ? onDay[it.id] : undefined
    if (!values || !Object.keys(values).length) return it
    const item: Record<string, unknown> = { ...it }
    for (const [name, value] of Object.entries(values)) {
      if (!ALWAYS_KEPT.has(name) && (value === false || value === 0)) delete item[name]
      else item[name] = value
    }
    return item as T
  })
}

/**
 * The fields that follow the day (D2), by kind, in the order the stored form keeps them. An
 * item's name, group and measure, and which items the week has, stay the same all week. As the
 * API's `DAY_FIELDS`.
 */
export const DAY_FIELDS: Readonly<Record<TrackerTypeId, readonly string[]>> = {
  strength: ['sets', 'reps', 'duration', 'perSide', 'weight', 'target'],
  mobility: ['sets', 'reps', 'duration', 'perSide', 'target'],
  cardio: ['duration', 'distance', 'target'],
  food: ['perDay', 'target'],
  habit: ['perDay', 'target'],
}

/** Every field that follows the day, of any kind, in the stored order. */
const ALL_DAY_FIELDS = [
  'sets',
  'reps',
  'duration',
  'perSide',
  'weight',
  'distance',
  'perDay',
  'target',
]

/** The day keys a week's day values may hold: Monday (`"0"`) to Saturday (`"5"`). */
const DAY_KEYS = ['0', '1', '2', '3', '4', '5']

/**
 * An item's value of a field that follows the day, with a field it leaves out at its none: 0, or
 * false for `perSide`. A day's value and the item's own compare by it. As the API's `day_value`.
 */
export function dayValue(item: object, field: string): number | boolean {
  const value = (item as Record<string, unknown>)[field]
  if (field === 'perSide') return value === true
  return typeof value === 'number' ? value : 0
}

/** A plain object (not an array or null), as JSON's objects parse. */
function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/**
 * A week's day values read against its items (docs/api.md §3, Day values), anything that doesn't
 * fit dropped: a day other than "0" to "5", an item the week lacks, a field the kind doesn't change
 * by day, or a value of the wrong type (`perSide` a boolean, the others a finite number). Each
 * item's values are laid over the item and the result normalised by the kind's rules, so a value
 * is rounded and clamped as the item's own field is, and a measure's rules hold (a run keeps no
 * reps on any day). A field whose day value then equals the item's drops out, and so does an
 * item or a day left with none. Days Monday first, each day's items in the plan's order. Anything
 * but an object is none. As the API's `normalise_plan_days`; the result is always new objects.
 */
export function normalisePlanDays(
  kind: TrackerTypeId,
  items: readonly object[],
  raw: unknown,
): PlanDays {
  if (!isRecord(raw)) return {}
  const fields = DAY_FIELDS[kind]
  const normalise = TRACKER_TYPES[kind].normalise
  const byId = new Map<string, Record<string, unknown>>()
  for (const it of items) {
    const base = normalise(it) as (Record<string, unknown> & { id: string }) | null
    // `__proto__` would be the object's prototype, so no day value names it.
    if (base && base.id !== '__proto__' && !byId.has(base.id)) byId.set(base.id, base)
  }
  const found = new Map<string, Map<string, DayValues>>()
  for (const [day, entries] of Object.entries(raw)) {
    if (!DAY_KEYS.includes(day) || !isRecord(entries)) continue
    for (const [itemId, values] of Object.entries(entries)) {
      const item = byId.get(itemId)
      if (!item || !isRecord(values)) continue
      const given: Record<string, unknown> = {}
      for (const [name, value] of Object.entries(values)) {
        if (!fields.includes(name)) continue
        if (name === 'perSide' ? typeof value === 'boolean' : Number.isFinite(value)) {
          given[name] = value
        }
      }
      const onDay = normalise({ ...item, ...given })
      if (!onDay) continue
      const changed: DayValues = {}
      for (const f of fields) {
        const value = dayValue(onDay, f)
        if (value !== dayValue(item, f)) changed[f] = value
      }
      if (Object.keys(changed).length) {
        if (!found.has(day)) found.set(day, new Map())
        found.get(day)!.set(itemId, changed)
      }
    }
  }
  const days: PlanDays = {}
  for (const day of DAY_KEYS) {
    const onDay = found.get(day)
    if (!onDay) continue
    days[day] = {}
    for (const id of byId.keys()) if (onDay.has(id)) days[day][id] = onDay.get(id)!
  }
  return days
}

/** `{ planDays }` when a tracker has any day values, else nothing: a file leaves the key out. */
export function withPlanDays(days: PlanDaysByWeek | undefined): { planDays?: PlanDaysByWeek } {
  return days && Object.keys(days).length ? { planDays: days } : {}
}

/**
 * A tracker's day values by week, each week read against its own plan in `plans`
 * (`normalisePlanDays`). A week without a plan there, or left with none, drops out. As the API's
 * `normalise_plan_days_by_week`.
 */
export function normalisePlanDaysByWeek(
  kind: TrackerTypeId,
  plans: Readonly<Plans<object>>,
  raw: unknown,
): PlanDaysByWeek {
  const out: PlanDaysByWeek = {}
  if (!isRecord(raw)) return out
  for (const [week, days] of Object.entries(raw)) {
    if (!Object.hasOwn(plans, week)) continue
    const found = normalisePlanDays(kind, plans[week]!, days)
    if (Object.keys(found).length) out[week] = found
  }
  return out
}

/**
 * The week's items and day values after `next`, an item as it stands on `fromDay` (0 for Monday
 * to 6 for Sunday) with the change made, counts from that day (D5, docs/architecture.md §2). A
 * field that follows the day (`DAY_FIELDS`) and differs from the item's value on `fromDay` takes
 * the new value from `fromDay` to Sunday, so it goes into the item, which is Sunday's; the days
 * before keep the value they had. A field `next` leaves as it was on `fromDay` keeps every day's
 * value, so a split made on another day stays. From Monday a change is the whole week's, and
 * clears that field's day values. The name, group and measure are the week's: they come from
 * `next` and never split. A food's or a habit's target for a day belongs to its measure, so when
 * that changes it is the week's too (K424). Reps and seconds move together, so no day holds both. An item the week
 * lacks, or one the kind refuses, changes nothing.
 * Neither `items` nor `days` is changed: the result is new objects.
 */
export function changeFrom<T extends { id: string }>(
  kind: TrackerTypeId,
  items: readonly T[],
  days: Readonly<PlanDays>,
  next: T,
  fromDay: number,
): { items: T[]; days: PlanDays } {
  const index = items.findIndex((it) => it.id === next.id)
  const target = TRACKER_TYPES[kind].normalise(next) as T | null
  if (index < 0 || !target) {
    return { items: copyPlan([...items]), days: normalisePlanDays(kind, items, days) }
  }
  const from = Math.min(6, Math.max(0, Math.trunc(fromDay)))
  const fields = DAY_FIELDS[kind]
  const week = [0, 1, 2, 3, 4, 5, 6].map((d) => dayItems(items, days, d)[index]!)
  const sunday = items[index]! as Record<string, unknown>
  const changed = new Set(fields.filter((f) => dayValue(target, f) !== dayValue(week[from]!, f)))
  // Reps and seconds are one choice: when either moves, both do, so no day holds both.
  if (fields.includes('reps') && (changed.has('reps') || changed.has('duration'))) {
    changed.add('reps')
    changed.add('duration')
  }
  // Sunday's item: the change, with each field it left alone at Sunday's own value.
  const raw: Record<string, unknown> = { ...target }
  for (const f of fields) {
    if (changed.has(f) || dayValue(raw, f) === dayValue(sunday, f)) continue
    if (Object.hasOwn(sunday, f)) raw[f] = sunday[f]
    else delete raw[f]
  }
  const item = (TRACKER_TYPES[kind].normalise(raw) as T | null) ?? target
  // A new measure is the whole week's, and its target for a day with it (K424): no earlier day
  // keeps one from before it was a count.
  const wholeWeek =
    fields.includes('perDay') && (item as { measure?: unknown }).measure !== sunday.measure
  const nextItems = items.map((it, i) => (i === index ? item : { ...it }))
  const nextDays: PlanDays = {}
  for (const key of DAY_KEYS) {
    const d = Number(key)
    const onDay: Record<string, DayValues> = { ...days[key] }
    const values: DayValues = {}
    for (const f of fields) {
      if (f === 'perDay' && wholeWeek) continue
      const value = changed.has(f) && d >= from ? dayValue(item, f) : dayValue(week[d]!, f)
      if (value !== dayValue(item, f)) values[f] = value
    }
    // `__proto__` would set the object's prototype: normalisePlanDays drops it anyway.
    if (item.id !== '__proto__') onDay[item.id] = values
    nextDays[key] = onDay
  }
  return { items: nextItems, days: normalisePlanDays(kind, nextItems, nextDays) }
}

/** One change in a week's plan: from `from` (1 for Tuesday to 6 for Sunday) on, `field` went from `before` to `after`. */
export type PlanChange = {
  from: number
  field: string
  before: number | boolean
  after: number | boolean
}

/**
 * Each item's changes in the week (K287, K288): the day each counts from, the field, and its values
 * before and after, by item id, in day order and each day's in the stored field order. An item
 * whose values are the same all week is left out, so a week with no day values gives `{}`.
 */
export function planChanges(
  items: readonly { id: string }[],
  days: Readonly<PlanDays>,
): Record<string, PlanChange[]> {
  const out: Record<string, PlanChange[]> = {}
  const week = [0, 1, 2, 3, 4, 5, 6].map((d) => dayItems(items, days, d))
  items.forEach((it, i) => {
    const changes: PlanChange[] = []
    for (let d = 1; d < 7; d++) {
      for (const field of ALL_DAY_FIELDS) {
        const before = dayValue(week[d - 1]![i]!, field)
        const after = dayValue(week[d]![i]!, field)
        if (before !== after) changes.push({ from: d, field, before, after })
      }
    }
    if (changes.length) out[it.id] = changes
  })
  return out
}

import {
  isItemId,
  isMark,
  isMonday,
  isRecord,
  MAX_SETS,
  type Counts,
  type DetailsMap,
  type Log,
  type Mark,
  type Rest,
} from '@/lib/storage'
import type { PortableSettings } from '@/lib/accountSettings'
import { detailsSource, type PlanDaysByWeek, type Plans } from '@/lib/plans'
import { fingerprint } from '@/lib/fingerprint'
import { isTrackerId, type TrackerInfo } from '@/lib/trackers'
import type { PinnedEdit } from '@/stores/details'

/*
 * The changes waiting to be sent: what each says, how the stored ones are checked, and what changed
 * between two snapshots of the stores.
 */
/**
 * A change for the server. `section` is a tracker id (K123): the first three trackers keep the old
 * section names, so an outbox from before trackers were the account's own sends as it is.
 */
export type Op =
  /**
   * A week's plan. `keepDays` marks a write queued by code from before day values (K290): it goes
   * without `days`, so the server keeps its own (D4), since that code's cache had dropped them.
   * `keepMeasure` marks one from before measures (K427), whose foods go without theirs, so the
   * server keeps those too.
   */
  | { kind: 'plan'; section: string; week: string; keepDays?: true; keepMeasure?: true }
  /** One day's mark, and with `sets` the sets counted on it (K198); without, the day has none. */
  | {
      kind: 'tick'
      section: string
      week: string
      item: string
      day: number
      mark: Mark | null
      sets?: number
    }
  /**
   * One week's row of an item's details (D4): `week` is its Monday. `lifted`: queued by
   * `moveOldKeys` from a `-v3` cache whose plan writes were still queued. The server's rev 1 is
   * then migration 7's copy of the old note, which this one replaces. `pins`: an edit's write,
   * sent with `pin: true` so the server writes the edit's pins from its own rows (JOH-9); the
   * weeks it pinned here, none perhaps, whose rows the server's pins replace. `current`: this
   * device's current week when the edit was made, sent with it, so the server pins by the week
   * the screen showed, however late the write arrives (K195). `daysCleared`: the recommended days
   * were taken off here, sent as `[]`. The API keeps the days of a write that doesn't name them,
   * since code older than K415 drops the days it reads (K419).
   */
  | {
      kind: 'details'
      section: string
      item: string
      week: string
      lifted?: true
      pins?: string[]
      current?: string
      daysCleared?: true
    }
  | { kind: 'settings' }
  /** A tracker made here: sent with its id, so sending it again is safe. */
  | { kind: 'tracker-create'; section: string }
  /**
   * A tracker's name, position, daily target or colour, sent with the revision last seen. `colour`:
   * the colour changed here, so it is sent, null for none (K434). A write without it leaves the
   * server's alone, since a cache from before colours has none to send.
   */
  | { kind: 'tracker-patch'; section: string; colour?: true }
  /** Delete tracker (K122): the tracker ends from `week`, the week that was on screen. */
  | { kind: 'tracker-end'; section: string; week: string }
  /**
   * One day of a tracker's week made a rest day, or cleared (K218): `week` is its Monday, `day` 0
   * (Monday) to 6. Last write wins per day, as a mark's does.
   */
  | { kind: 'rest'; section: string; week: string; day: number; rest: boolean }

/**
 * An operation in the outbox. Plan, details, settings and tracker operations read their values
 * when sent, so two versions of one look alike; the id tells a newer one from the one already in
 * flight. `sent`: the fingerprints of what this device has sent for the same plan, details or
 * tracker since the outbox last emptied of it. A reply can be lost after the server saved the
 * write, and a later one then conflicts with this device's own copy (K445).
 */
export type Queued = Op & { id: string; sent?: string[] }
export type QueuedOf<K extends Op['kind']> = Extract<Queued, { kind: K }>

/**
 * One tracker's data as the diff compares it: its plans, log, counts (K198), rest days (K218) and
 * plans' day values (docs/architecture.md §2), none when absent, and its items' details by item
 * id, then by week.
 */
export type Tracked = {
  plans: Plans<unknown>
  log: Log
  counts?: Counts
  rest?: Rest
  days?: PlanDaysByWeek
  details: DetailsMap
}
/** The settings the diff compares: the daily picks are the trackers' (K123). */
export type SettingsSnapshot = Omit<PortableSettings, 'dailyPick' | 'foodPick'>
export type Snapshot = {
  trackers: Record<string, TrackerInfo>
  sections: Record<string, Tracked>
  settings: SettingsSnapshot
}

/**
 * The compile-time check that every operation kind is handled: `op` is `never` once they are, so
 * a kind without a branch fails to type-check. Never reached at run time: `isQueued` keeps any
 * other kind out of the outbox.
 */
/* v8 ignore next 3 */
export function unhandled(op: never): never {
  throw new Error(`sync: no handler for ${JSON.stringify(op)}`)
}

/**
 * What a queued operation replaces: one per plan, cell, item's details, settings, tracker change
 * and rest day.
 */
export function opKey(op: Op): string {
  switch (op.kind) {
    case 'plan':
      return `plan/${op.section}/${op.week}`
    case 'tick':
      return `tick/${op.section}/${op.week}/${op.item}/${op.day}`
    case 'details':
      return detailsKey(op.section, op.item, op.week)
    case 'settings':
      return 'settings'
    case 'tracker-create':
    case 'tracker-patch':
    case 'tracker-end':
      return `${op.kind}/${op.section}`
    case 'rest':
      return `rest/${op.section}/${op.week}/${op.day}`
    /* v8 ignore next 2 */
    default:
      return unhandled(op)
  }
}

export const WEEK_KEY = /^\d{4}-\d{2}-\d{2}$/

/** A tick queued before marks had kinds: `done: true` is a great day, `done: false` an empty one. */
export function upgradeQueued(v: unknown): unknown {
  if (!isRecord(v) || v.kind !== 'tick' || 'mark' in v || typeof v.done !== 'boolean') return v
  const { done, ...rest } = v
  return { ...rest, mark: done ? 'great' : null }
}

/**
 * A details write queued before details had weeks (`-v6` and older), with the week `weekOf` gives
 * it. Any other entry is left as it is.
 */
export function datedQueued(v: unknown, weekOf: (op: Record<string, unknown>) => string): unknown {
  if (!isRecord(v) || v.kind !== 'details' || 'week' in v) return v
  return { ...v, week: weekOf(v) }
}

/**
 * An outbox entry this version can send; a damaged or foreign one is skipped, not stuck on. A tick
 * queued before marks had kinds carries `done` instead of `mark`; `upgradeQueued` reads it. A
 * tick's `sets` (K198), when there, is a count from 1 to MAX_SETS on a marked day. A rest day's
 * (K218) week is a real Monday, as its route takes it.
 */
export function isQueued(v: unknown): v is Queued {
  if (!isRecord(v) || typeof v.id !== 'string') return false
  if (v.sent !== undefined && !isStrings(v.sent)) return false
  if (v.kind === 'settings') return true
  const sectionOk = isTrackerId(v.section)
  if (v.kind === 'tracker-create' || v.kind === 'tracker-patch') return sectionOk
  const dayOk = Number.isInteger(v.day) && (v.day as number) >= 0 && (v.day as number) <= 6
  if (v.kind === 'rest')
    return sectionOk && isMonday(v.week) && dayOk && typeof v.rest === 'boolean'
  if (v.kind === 'details') {
    const liftedOk = v.lifted === undefined || v.lifted === true
    const pinsOk = v.pins === undefined || (Array.isArray(v.pins) && v.pins.every(isMonday))
    const currentOk = v.current === undefined || isMonday(v.current)
    const clearedOk = v.daysCleared === undefined || v.daysCleared === true
    return (
      sectionOk &&
      liftedOk &&
      pinsOk &&
      currentOk &&
      clearedOk &&
      typeof v.item === 'string' &&
      isItemId(v.item) &&
      isMonday(v.week)
    )
  }
  const weekOk = typeof v.week === 'string' && WEEK_KEY.test(v.week)
  if (v.kind === 'plan')
    return (
      sectionOk &&
      weekOk &&
      (v.keepDays === undefined || v.keepDays === true) &&
      (v.keepMeasure === undefined || v.keepMeasure === true)
    )
  if (v.kind === 'tracker-end') return sectionOk && weekOk
  return (
    v.kind === 'tick' &&
    sectionOk &&
    weekOk &&
    typeof v.item === 'string' &&
    (v.mark === null || isMark(v.mark)) &&
    (v.sets === undefined ||
      (v.mark !== null &&
        Number.isInteger(v.sets) &&
        (v.sets as number) >= 1 &&
        (v.sets as number) <= MAX_SETS)) &&
    dayOk
  )
}

export function isStrings(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((s) => typeof s === 'string')
}

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

/** The fingerprint of what a tracker's patch sends: its name, place, daily target and colour. */
export function patchPrint({ name, position, dailyTarget, colour }: TrackerInfo): string {
  return fingerprint([name, position, dailyTarget, colour ?? null])
}

export const NO_TRACKED: Tracked = { plans: {}, log: {}, details: {} }

/**
 * The operations that take the server from `base` to `local`. Tracker operations come first, so a
 * new tracker exists on the server before its plans, marks and details are sent. A tracker is never
 * deleted: one gone from `local` sends nothing.
 */
export function diff(base: Snapshot, local: Snapshot): Op[] {
  const ops: Op[] = []
  for (const [section, l] of Object.entries(local.trackers)) {
    const b = Object.hasOwn(base.trackers, section) ? base.trackers[section] : undefined
    if (!b) {
      ops.push({ kind: 'tracker-create', section })
      continue
    }
    const colour = l.colour !== b.colour
    if (
      colour ||
      l.name !== b.name ||
      l.position !== b.position ||
      l.dailyTarget !== b.dailyTarget
    ) {
      ops.push({ kind: 'tracker-patch', section, ...(colour ? { colour } : {}) })
    }
    if (l.endWeek !== null && l.endWeek !== b.endWeek) {
      ops.push({ kind: 'tracker-end', section, week: l.endWeek })
    }
  }
  for (const section of new Set([...Object.keys(base.sections), ...Object.keys(local.sections)])) {
    const b = base.sections[section] ?? NO_TRACKED
    const l = local.sections[section] ?? NO_TRACKED
    // A week's plan and its day values go out together: a change to either sends both.
    for (const [week, items] of Object.entries(l.plans)) {
      if (
        JSON.stringify(items) !== JSON.stringify(b.plans[week]) ||
        JSON.stringify(l.days?.[week] ?? {}) !== JSON.stringify(b.days?.[week] ?? {})
      ) {
        ops.push({ kind: 'plan', section, week })
      }
    }
    // A day's mark and its count (K198) go out together: a change to either sends both.
    const bCounts = b.counts ?? {}
    const lCounts = l.counts ?? {}
    const weeks = [b.log, l.log, bCounts, lCounts].flatMap((m) => Object.keys(m))
    for (const week of new Set(weeks)) {
      const bw = b.log[week] ?? {}
      const lw = l.log[week] ?? {}
      const bc = bCounts[week] ?? {}
      const lc = lCounts[week] ?? {}
      const items = [bw, lw, bc, lc].flatMap((m) => Object.keys(m))
      for (const item of new Set(items)) {
        for (let day = 0; day < 7; day++) {
          const mark = lw[item]?.[day] ?? null
          const sets = mark === null ? 0 : (lc[item]?.[day] ?? 0)
          const before = bw[item]?.[day] ?? null
          const counted = before === null ? 0 : (bc[item]?.[day] ?? 0)
          if (mark !== before || sets !== counted) {
            ops.push({ kind: 'tick', section, week, item, day, mark, ...(sets ? { sets } : {}) })
          }
        }
      }
    }
    // Each day's rest on its own (K218), as a day's mark.
    const bRest = b.rest ?? {}
    const lRest = l.rest ?? {}
    for (const week of new Set([...Object.keys(bRest), ...Object.keys(lRest)])) {
      for (let day = 0; day < 7; day++) {
        const rest = lRest[week]?.[day] ?? false
        if (rest !== (bRest[week]?.[day] ?? false)) {
          ops.push({ kind: 'rest', section, week, day, rest })
        }
      }
    }
    // Each week's row on its own (D4): a pin `editWeek` adds is a row like any other here, and
    // `withPins` then hands it to its edit's write (JOH-9). Clearing a week sends `{}`. A row gone
    // from the stores sends nothing: the API has no route that removes one.
    for (const [item, rows] of Object.entries(l.details)) {
      const known = Object.hasOwn(b.details, item) ? b.details[item]! : {}
      for (const week of Object.keys(rows).sort()) {
        if (JSON.stringify(rows[week]) !== JSON.stringify(known[week])) {
          const source = detailsSource(known, week)
          const had = source !== null && known[source]!.recommendedDays !== undefined
          const daysCleared = had && rows[week]!.recommendedDays === undefined
          ops.push({
            kind: 'details',
            section,
            item,
            week,
            ...(daysCleared ? { daysCleared: true as const } : {}),
          })
        }
      }
    }
  }
  const { settings: bs } = base
  const { settings: ls } = local
  if (
    bs.accent !== ls.accent ||
    bs.dailyGoal !== ls.dailyGoal ||
    bs.weekTitle !== ls.weekTitle ||
    bs.pressAnimation !== ls.pressAnimation ||
    bs.restLook !== ls.restLook ||
    bs.restColour !== ls.restColour ||
    bs.weekView !== ls.weekView ||
    bs.shadeWeeks !== ls.shadeWeeks ||
    bs.sectionLook !== ls.sectionLook ||
    bs.groupLayout !== ls.groupLayout ||
    bs.todayWidth !== ls.todayWidth ||
    bs.iconNames !== ls.iconNames ||
    bs.todayBorder !== ls.todayBorder ||
    bs.recommendedColour !== ls.recommendedColour ||
    bs.nameSize !== ls.nameSize ||
    bs.sidebarSize !== ls.sidebarSize ||
    bs.uiSize !== ls.uiSize ||
    bs.wheelClicks !== ls.wheelClicks ||
    bs.goals !== ls.goals ||
    bs.limits !== ls.limits ||
    // No key and `{}` are both every page as it comes (K66).
    JSON.stringify(bs.itemSections ?? {}) !== JSON.stringify(ls.itemSections ?? {})
  ) {
    ops.push({ kind: 'settings' })
  }
  return ops
}

/** The key of an item's details operation for one week, as `opKey` gives it. */
export function detailsKey(section: string, item: string, week: string): string {
  return `details/${section}/${item}/${week}`
}

/** The weeks in `a` or `b`, in order, each once. */
export function union(a: readonly string[], b: readonly string[]): string[] {
  return [...new Set([...a, ...b])].sort()
}

/**
 * `ops` with the details edits' pins handed to the server (JOH-9). The server writes an edit's
 * pins from its own rows, since this device's may be stale: each edited week's operation carries
 * `pins`, the weeks its edit pinned here, and the pins' own operations go. A pinned week that was
 * also edited in this change keeps its operation (an edit wins) and is no pin. An edit whose week
 * has no operation (it came back to what the server holds) leaves its pins as writes of their
 * own, as before: no write would ask for them.
 */
export function withPins(ops: Op[], edits: readonly PinnedEdit[]): Op[] {
  const queued = new Set(ops.map(opKey))
  const edited = new Set(edits.map((e) => detailsKey(e.section, e.item, e.week)))
  const pins = new Map<string, { pins: string[]; current: string }>()
  const handed = new Set<string>()
  for (const e of edits) {
    const key = detailsKey(e.section, e.item, e.week)
    if (!queued.has(key)) continue
    const own = e.pins.filter((w) => !edited.has(detailsKey(e.section, e.item, w)))
    for (const w of own) handed.add(detailsKey(e.section, e.item, w))
    // The latest edit's week: edits are taken oldest first.
    pins.set(key, { pins: union(pins.get(key)?.pins ?? [], own), current: e.current })
  }
  return ops
    .filter((op) => !handed.has(opKey(op)))
    .map((op) => {
      const flagged = op.kind === 'details' ? pins.get(opKey(op)) : undefined
      return flagged ? { ...op, pins: flagged.pins, current: flagged.current } : op
    })
}

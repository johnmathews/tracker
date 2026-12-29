import { computed, ref, watch, type WatchStopHandle } from 'vue'
import { defineStore } from 'pinia'
import { request, type ApiError } from '@/lib/api'
import {
  isDetailsId,
  isItemId,
  isMark,
  isMonday,
  isRecord,
  liftNotes,
  MAX_SETS,
  normaliseDetails,
  normaliseDetailsByWeek,
  normaliseDetailsMap,
  normaliseCounts,
  normaliseLog,
  normalisePlans,
  normalisePortableSettings,
  normaliseRest,
  normaliseRestMasks,
  parseJson,
  restFromMasks,
  restToMasks,
  withCounts,
  withRest,
  readKey,
  removeKey,
  writeKey,
  type Counts,
  type DetailsMap,
  type KnownSettings,
  type Log,
  type Mark,
  type PortableSettings,
  type Rest,
  OPEN_GROUPS_KEY,
} from '@/lib/storage'
import {
  detailsSource,
  normalisePlanDays,
  normalisePlanDaysByWeek,
  withPlanDays,
  type PlanDaysByWeek,
  type Plans,
} from '@/lib/plans'
import { detailsAtWeek, firstWeek, sameDetails } from '@/lib/weekDetails'
import { addDays, dateKey } from '@/lib/dates'
import { dayText, runsFromState, type RunSummary } from '@/lib/programmes'
import { fingerprint } from '@/lib/fingerprint'
import { numberWord } from '@/lib/words'
import {
  SECTIONS,
  SECTION_NAMES,
  TRACKER_TYPES,
  logMeasureOf,
  type Item,
  type TrackerTypeId,
} from '@/lib/trackerTypes'
import {
  MAX_TRACKERS,
  firstTrackers,
  isTrackerId,
  normaliseTracker,
  type Tracker,
  type TrackerInfo,
} from '@/lib/trackers'
import {
  EXPORT_FORMAT,
  EXPORT_VERSION,
  buildExport,
  type ExportData,
  type ExportFile,
  type SectionData,
} from '@/lib/transfer'
import { useDetailsStore, type PinnedEdit } from '@/stores/details'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore, type TrackerData } from '@/stores/trackers'

/**
 * Keeps the stores and the API in step (docs/architecture.md §7).
 *
 * The stores change state optimistically; a deep watch diffs that state against `base`, the last
 * state the server is known to hold, and turns each difference into an operation in a persisted
 * outbox. Operations go out one at a time, in order. Reads replace local state only when nothing
 * is waiting to go out, so a refresh can never undo an edit that hasn't reached the server yet.
 */

/** The storage format's version: a new format takes the next number (K14), and nothing else here. */
const VERSION = 12
export const CACHE_PREFIX = `tracker-cache-v${VERSION}:`
export const OUTBOX_PREFIX = `tracker-outbox-v${VERSION}:`
/**
 * The server's today and the runs, as `/api/state` last gave them (programmes spec §8): kept
 * apart from the cache, so its format stays as it is, and read at start so a device offline still
 * knows which trackers are programmes. A stale today locks fewer days, never more: the server's
 * lock still holds.
 */
export const RUNS_PREFIX = 'tracker-runs-v1:'
/**
 * The names of earlier formats, newest first (K14): `-v11` from before measures (K427), whose foods
 * have none, and which an older tab would write back without them; `-v10` from before a plan's day values
 * (docs/architecture.md §2), whose sections have none, and which an older tab would write back
 * without them, so this tab's next plan write would clear them on the server; `-v9` from before
 * Steps and Run (K238, K239), whose exercises have no `measure`; `-v8` from before rest days
 * (K218), whose sections have none; `-v7` from before a day counted sets (K198),
 * whose ticks carry no count; `-v6` from before details belonged to weeks,
 * which holds one document per item; `-v5` from before trackers were the account's own (K123),
 * whose sections are the first three trackers' ids; `-v4` from before Cardio (K90), which holds
 * item details already; `-v3` from before item details (its plan items carry
 * their notes); `-v2` from before the solid and hatch drawings; `-v1` from before marks had kinds.
 * A tab still open on older code reads a mark it doesn't know as an empty day and writes its copy
 * back, which empties the boxes in every newer tab; it could also drop their queued marks. A new
 * format takes new names, so the two never read each other.
 * `src/lib/__tests__/format.spec.ts` fails a format change that keeps the old names. The app's
 * rename (K44) moved every `fitness-planner-…` key to `tracker-…` before the stores start
 * (`migrateKeyPrefix`), so the earlier versions are found under the new prefix.
 */
const OLD_VERSIONS = Array.from({ length: VERSION - 1 }, (_, i) => VERSION - 1 - i)
export const OLD_CACHE_PREFIXES = OLD_VERSIONS.map((v) => `tracker-cache-v${v}:`)
export const OLD_OUTBOX_PREFIXES = OLD_VERSIONS.map((v) => `tracker-outbox-v${v}:`)
/** An earlier name's version. */
const versionOf = (prefix: string) => Number(/-v(\d+):$/.exec(prefix)![1])
/**
 * What each version brought, by the number that brought it, so the versions after it have it too. A
 * version added later needs no change here to keep what is queued under the one before.
 */
const SINCE = {
  /** Item details of their own (D2): an earlier format's are lifted from plan notes. */
  details: 4,
  /** Trackers of the account's own (K123). */
  trackers: 6,
  /**
   * Details by week. The caches from here on are in the current format, short of what came after
   * them, which reads as none: counted sets (K198), rest days (K218), Steps and Run (K238, K239),
   * day values and measures (K427). The documents before it have no week, so each moves to its
   * tracker's first week (D3).
   */
  weeks: 7,
  /** Day values (K290): a plan write queued from here on says itself whether to keep them. */
  days: 11,
  /** A food's or a habit's measure (K427): an earlier plan write goes without one. */
  measures: 12,
} as const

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
type Queued = Op & { id: string; sent?: string[] }
type QueuedOf<K extends Op['kind']> = Extract<Queued, { kind: K }>

/**
 * One tracker's data as the diff compares it: its plans, log, counts (K198), rest days (K218) and
 * plans' day values (docs/architecture.md §2), none when absent, and its items' details by item
 * id, then by week.
 */
type Tracked = {
  plans: Plans<unknown>
  log: Log
  counts?: Counts
  rest?: Rest
  days?: PlanDaysByWeek
  details: DetailsMap
}
type Revs = Record<string, Record<string, number>>
/** One tracker's items' details' revisions, by item id, then by week Monday. */
type DetailRevs = Record<string, Record<string, number>>
/**
 * One tracker's part of the cache: its plans, log, counts (K198), rest days (K218) and plans' day
 * values by week (docs/architecture.md §2), each left out while it has none, and items' details by
 * week, the plans' revisions by week, and each details row's by item and week. A cleared week is a
 * row of `{}`, kept with its revision.
 */
type SectionState = {
  plans: Plans<Item>
  log: Log
  counts?: Counts
  rest?: Rest
  days?: PlanDaysByWeek
  details: DetailsMap
  revs: Record<string, number>
  detailRevs: DetailRevs
}
/**
 * The cache: the account's trackers with their revisions, each tracker's data by id, and the
 * settings. `GET /api/state` sends the same, with each tracker's details and their revisions under
 * keys of their own (`stateFromApi`).
 */
export type SyncState = {
  trackers: Tracker[]
  sections: Record<string, SectionState>
  settings: KnownSettings | null
}
/** The settings the diff compares: the daily picks are the trackers' (K123). */
type SettingsSnapshot = Omit<PortableSettings, 'dailyPick' | 'foodPick'>
type Snapshot = {
  trackers: Record<string, TrackerInfo>
  sections: Record<string, Tracked>
  settings: SettingsSnapshot
}
/**
 * What `POST /api/import` added; `conversations` counts Ask's and `trackers` the trackers the
 * account didn't have (docs/api.md §3).
 */
export type ImportAdded = {
  trackers?: number
  weeks: number
  ticks: number
  details: number
  /** The rest days the file added (K218), only when it carries any. */
  rest?: number
  settings: boolean
  conversations: number
}
export type ImportOutcome =
  | { ok: true; added: ImportAdded }
  | { ok: false; code: 'offline' | 'server' | 'auth' | 'quota' | 'too-large' | 'error' }

export const CONFLICT_NOTICE =
  'A plan was changed on another device, so this device now shows that version.'
export const DETAILS_CONFLICT_NOTICE =
  'An item’s notes or details were changed on another device, so this device now shows that version.'
export const TRACKER_CONFLICT_NOTICE =
  'A tracker was changed on another device, so this device now shows that version.'
/** A write refused because the account is at its quota (413 `quota`, docs/api.md §3). */
export const QUOTA_NOTICE = 'Your account is full, so a change was undone here.'
/** A new tracker refused because the account already holds the most it may (409 `too-many`). */
export const TRACKER_FULL_NOTICE =
  'The account already holds 100 trackers, deleted ones included, so the new tracker was removed here.'
export const REFUSED_NOTICE =
  'The server refused a change, so it was undone here. Reload to see what was saved.'
/** What a programme's plan write refused (409 `programme-tracker`) says, naming the tracker. */
export function programmeNotice(tracker: string): string {
  return `Your change to ${tracker}’s plan wasn’t saved: a programme’s plan changes only through its own controls, so it was undone here.`
}

/**
 * What marks refused as too late (409 `locked-day`, spec §8) say: the first by its item and day,
 * and how many more. The app never drops a mark silently.
 */
export function lateNotice(marks: { name: string; day: string }[]): string {
  const [first] = marks
  if (marks.length === 1) {
    return `Your mark for ${first!.name} on ${first!.day} reached the server too late: that day is locked, so it was undone here.`
  }
  return `Your marks for ${first!.name} on ${first!.day} and ${numberWord(marks.length - 1)} more reached the server too late: those days are locked, so they were undone here.`
}

/**
 * What rest days refused as too late (409 `locked-day`, K220) say: the first by its tracker and
 * day, and how many more. A rest day set or cleared alike: the change is undone either way.
 */
export function lateRestNotice(days: { tracker: string; day: string }[]): string {
  const [first] = days
  if (days.length === 1) {
    return `Your change to ${first!.tracker}’s rest day on ${first!.day} reached the server too late: that day is locked, so it was undone here.`
  }
  return `Your changes to ${first!.tracker}’s rest day on ${first!.day} and ${numberWord(days.length - 1)} more reached the server too late: those days are locked, so they were undone here.`
}

const FIRST_RETRY = 5_000
const MAX_RETRY = 60_000
/**
 * How long a details operation waits after its item's last change before it is sent. Notes save as
 * you type (ItemPage card): queued at once, an edit survives a reload, and waiting for the typing
 * to pause sends one write rather than one per key.
 */
export const DETAILS_DELAY = 1_000

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

/**
 * The compile-time check that every operation kind is handled: `op` is `never` once they are, so
 * a kind without a branch fails to type-check. Never reached at run time: `isQueued` keeps any
 * other kind out of the outbox.
 */
/* v8 ignore next 3 */
function unhandled(op: never): never {
  throw new Error(`sync: no handler for ${JSON.stringify(op)}`)
}

/**
 * What a queued operation replaces: one per plan, cell, item's details, settings, tracker change
 * and rest day.
 */
function opKey(op: Op): string {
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

const WEEK_KEY = /^\d{4}-\d{2}-\d{2}$/

/** A tick queued before marks had kinds: `done: true` is a great day, `done: false` an empty one. */
function upgradeQueued(v: unknown): unknown {
  if (!isRecord(v) || v.kind !== 'tick' || 'mark' in v || typeof v.done !== 'boolean') return v
  const { done, ...rest } = v
  return { ...rest, mark: done ? 'great' : null }
}

/**
 * A details write queued before details had weeks (`-v6` and older), with the week `weekOf` gives
 * it. Any other entry is left as it is.
 */
function datedQueued(v: unknown, weekOf: (op: Record<string, unknown>) => string): unknown {
  if (!isRecord(v) || v.kind !== 'details' || 'week' in v) return v
  return { ...v, week: weekOf(v) }
}

/**
 * An outbox entry this version can send; a damaged or foreign one is skipped, not stuck on. A tick
 * queued before marks had kinds carries `done` instead of `mark`; `upgradeQueued` reads it. A
 * tick's `sets` (K198), when there, is a count from 1 to MAX_SETS on a marked day. A rest day's
 * (K218) week is a real Monday, as its route takes it.
 */
function isQueued(v: unknown): v is Queued {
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

function isStrings(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((s) => typeof s === 'string')
}

function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

/** A revision: a whole number above 0; null for anything else. */
function revOf(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null
}

function revsOf(v: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (!isRecord(v)) return out
  for (const [key, raw] of Object.entries(v)) {
    const rev = revOf(raw)
    if (rev !== null) out[key] = rev
  }
  return out
}

/** `v[key]` when `v` is an object that has it as its own; undefined otherwise. */
function own(v: unknown, key: string): unknown {
  return isRecord(v) && Object.hasOwn(v, key) ? v[key] : undefined
}

/** A tracker without its revision: what the stores hold. */
function infoOf(t: Tracker): TrackerInfo {
  const { id, name, kind, position, dailyTarget, startWeek, endWeek, colour } = t
  return {
    id,
    name,
    kind,
    position,
    dailyTarget,
    startWeek,
    endWeek,
    ...(colour ? { colour } : {}),
  }
}

/** The fingerprint of what a tracker's patch sends: its name, place, daily target and colour. */
function patchPrint({ name, position, dailyTarget, colour }: TrackerInfo): string {
  return fingerprint([name, position, dailyTarget, colour ?? null])
}

/** A tracker from the API, validated as a file's is, with its revision (0 when it has none). */
function storedTracker(v: unknown, position: number): Tracker | null {
  const info = normaliseTracker(v, position)
  return info && { ...info, rev: revOf(own(v, 'rev')) ?? 0 }
}

/** A list of trackers from the cache or the API: the valid ones, the first of each id. */
function storedTrackers(v: unknown[]): Tracker[] {
  const out: Tracker[] = []
  const seen = new Set<string>()
  for (const [i, raw] of v.entries()) {
    const t = storedTracker(raw, i)
    if (!t || seen.has(t.id)) continue
    seen.add(t.id)
    out.push(t)
    if (out.length === MAX_TRACKERS) break
  }
  return out
}

/** A tracker's details' revisions by item and week: those that are revisions, of Monday weeks. */
function detailRevsOf(v: unknown): DetailRevs {
  const out: DetailRevs = {}
  if (!isRecord(v)) return out
  for (const [id, raw] of Object.entries(v)) {
    const weeks = Object.entries(revsOf(raw)).filter(([week]) => isMonday(week))
    if (isItemId(id) && weeks.length) out[id] = Object.fromEntries(weeks)
  }
  return out
}

/**
 * How `sectionState` reads a format from before details had weeks (`-v6` and older): one document
 * per item, and its revision by item. Each document moves to the tracker's first week with a plan
 * or a mark, or to `week`, the current one, with neither (D3), so every week shows it. With
 * `itemNotes` (a cache from before item details) the documents come from the plans' notes, as an
 * old export's do.
 */
type Undated = { week: string; itemNotes?: boolean }

/** `{ days }` when a tracker has any day values, else nothing: a section leaves the key out. */
function withDays(days: PlanDaysByWeek | undefined): { days?: PlanDaysByWeek } {
  return days && Object.keys(days).length ? { days } : {}
}

/**
 * One tracker's part of a state, validated with the stored data's rules for its kind, `kind`: each
 * week's day values are read against that week's own plan (`normalisePlanDaysByWeek`). `undated`
 * reads a format from before details had weeks, which had no day values either.
 */
function sectionState(v: unknown, kind: TrackerTypeId, undated?: Undated): SectionState {
  const { normalise } = TRACKER_TYPES[kind]
  const rawPlans = own(v, 'plans')
  const plans = normalisePlans(rawPlans, normalise)
  const log = normaliseLog(own(v, 'log'))
  const counts = withCounts(normaliseCounts(own(v, 'counts'), log))
  const rest = withRest(normaliseRest(own(v, 'rest')))
  const revs = revsOf(own(v, 'revs'))
  if (!undated) {
    const days = withDays(normalisePlanDaysByWeek(kind, plans, own(v, 'days')))
    const details = normaliseDetailsByWeek(own(v, 'details'))
    const detailRevs = detailRevsOf(own(v, 'detailRevs'))
    return { plans, log, ...counts, ...rest, ...days, details, revs, detailRevs }
  }
  const docs = undated.itemNotes
    ? liftNotes(rawPlans, normalise)
    : normaliseDetailsMap(own(v, 'details'))
  const week = firstWeek(plans, log) ?? undated.week
  const detailRevs: DetailRevs = {}
  for (const [id, rev] of Object.entries(revsOf(own(v, 'detailRevs')))) {
    if (isItemId(id)) detailRevs[id] = { [week]: rev }
  }
  return { plans, log, ...counts, details: detailsAtWeek(docs, week), revs, detailRevs }
}

/** A state of `{ trackers, sections, settings }`, each tracker's data read by its kind. */
function readState(v: unknown, undated?: Undated): SyncState | null {
  if (!isRecord(v) || !Array.isArray(v.trackers)) return null
  const trackers = storedTrackers(v.trackers)
  const sections: Record<string, SectionState> = {}
  for (const t of trackers) {
    sections[t.id] = sectionState(own(v.sections, t.id), t.kind, undated)
  }
  return { trackers, sections, settings: isRecord(v.settings) ? knownSettings(v.settings) : null }
}

/**
 * Validate the cache with the same rules as stored data: its trackers, then each tracker's data by
 * its kind. Data for an id with no tracker is dropped. Null for anything without a list of
 * trackers, such as a cache in an older format.
 */
export function normaliseState(v: unknown): SyncState | null {
  return readState(v)
}

/**
 * `GET /api/state` as a state (docs/api.md §3): `{trackers, sections, detailsByWeek,
 * detailRevsByWeek, settings}`, each tracker's details by week and their revisions moved into its
 * section, and its rest days (K218), a mask per week, read as the stores keep them. An API from
 * before details had weeks sends `details` and `detailRevs` instead, one document per item: each
 * moves to its tracker's first week, or to `currentWeek` (D3). The API still sends those keys for
 * older tabs, and the version 5 state's (`exercise`, `cardio`, `diet`); neither is read when
 * `detailsByWeek` is there. An API from before rest days sends none, which reads as none, and so
 * does one from before day values (`days`, each week read against its own plan). Null when the
 * reply has no list of trackers.
 */
export function stateFromApi(v: unknown, currentWeek: string): SyncState | null {
  if (!isRecord(v)) return null
  const byWeek = isRecord(v.detailsByWeek)
  const sections: Record<string, unknown> = {}
  if (Array.isArray(v.trackers)) {
    for (const raw of v.trackers) {
      const id = own(raw, 'id')
      if (!isTrackerId(id)) continue
      sections[id] = {
        plans: own(own(v.sections, id), 'plans'),
        log: own(own(v.sections, id), 'log'),
        counts: own(own(v.sections, id), 'counts'),
        rest: restFromMasks(normaliseRestMasks(own(own(v.sections, id), 'rest'))),
        days: own(own(v.sections, id), 'days'),
        revs: own(own(v.sections, id), 'revs'),
        details: own(byWeek ? v.detailsByWeek : v.details, id),
        detailRevs: own(byWeek ? v.detailRevsByWeek : v.detailRevs, id),
      }
    }
  }
  const state = { trackers: v.trackers, sections, settings: v.settings }
  return readState(state, byWeek ? undefined : { week: currentWeek })
}

/**
 * A cache from before trackers were the account's own (`-v5` and older) as a state: its fixed
 * sections become the first three trackers, named and with the daily targets its settings hold,
 * their revisions not known yet (0). Each item's document moves to its tracker's first week, or
 * to `currentWeek` (D3). `itemNotes` reads a cache from before item details (`-v3` and older),
 * lifting its plan notes into details. Cardio came later (K90) with no new format: a cache
 * without it reads as no cardio.
 */
export function legacyState(v: unknown, currentWeek: string, itemNotes = false): SyncState | null {
  if (!isRecord(v) || !isRecord(v.exercise) || !isRecord(v.diet)) return null
  const settings = isRecord(v.settings) ? knownSettings(v.settings) : null
  const sections: Record<string, SectionState> = {}
  for (const id of SECTION_NAMES) {
    sections[id] = sectionState(v[id], SECTIONS[id].id, { week: currentWeek, itemNotes })
  }
  return { trackers: firstTrackers(settings).map((t) => ({ ...t, rev: 0 })), sections, settings }
}

/**
 * Settings as a cache or the API words them. Goals are kept only when they are there: a tab from
 * before My goals writes none, and reading that as "no goals" would erase them (F1). Your limits
 * likewise, from a tab before them (K107). Daily goal is left out the same way by
 * `normalisePortableSettings` (K85).
 */
function knownSettings(v: Record<string, unknown>): KnownSettings {
  const { goals, limits, ...rest } = normalisePortableSettings(v)
  return {
    ...rest,
    ...(typeof v.goals === 'string' ? { goals } : {}),
    ...(typeof v.limits === 'string' ? { limits } : {}),
  }
}

const NO_TRACKED: Tracked = { plans: {}, log: {}, details: {} }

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
function detailsKey(section: string, item: string, week: string): string {
  return `details/${section}/${item}/${week}`
}

/** The weeks in `a` or `b`, in order, each once. */
function union(a: readonly string[], b: readonly string[]): string[] {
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

/** The earlier of two end weeks; null is no end. */
function earlier(a: string | null, b: string | null): string | null {
  if (a === null) return b
  if (b === null) return a
  return a < b ? a : b
}

/** A send's outcome: `done` drops the operation, `again` sends it again now, `stop` ends the flush. */
type Outcome = 'done' | 'again' | 'stop'

export const useSyncStore = defineStore('sync', () => {
  const planner = usePlannerStore()
  const trackers = useTrackersStore()
  const details = useDetailsStore()

  const user = ref<string | null>(null)
  /** True once there is data to show, from the cache or the server. */
  const loaded = ref(false)
  /** `offline` after a write or read failed to reach the API; cleared by the next success. */
  const status = ref<'idle' | 'syncing' | 'offline'>('idle')
  const pending = ref(0)
  /**
   * The queued operations while storage won't take them (full or blocked), or null while it holds
   * them. Storage may still hold an older outbox then, so these are the ones that count (K447).
   */
  let unsaved: Queued[] | null = null
  const outboxFailed = ref(false)
  const cacheFailed = ref(false)
  /** True while a change waiting to be sent would be lost by closing the page. */
  const saveFailed = computed(() => outboxFailed.value || cacheFailed.value)
  const notice = ref<string | null>(null)
  /** True once this session has read the account from the server, not only from the cache. */
  const fresh = ref(false)
  /**
   * Whether the last read from the server found the account with no settings at all (a new one),
   * so its notes are empty. It stays true after this tab saves settings, until the next read: the
   * Profile page's boxes go on taking typing once one note is saved (K107).
   */
  const blank = ref(false)
  /** The server's today (spec §8): what locks a programme's past days, never the device's clock. */
  const today = ref<string | null>(null)
  /** Each run's summary by its tracker's id, as `/api/state` last listed them. */
  const runs = ref<Record<string, RunSummary>>({})

  let base: Snapshot | null = null
  /** Each tracker's plans' revisions by week, and its items' details' by item id and week. */
  let revs: Revs = {}
  let detailRevs: Record<string, DetailRevs> = {}
  /** Each tracker's revision, by tracker id; one not seen yet is missing. */
  let trackerRevs: Record<string, number> = {}
  let stopWatch: WatchStopHandle | null = null
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let retryDelay = FIRST_RETRY
  /** Running while details changed less than DETAILS_DELAY ago: details operations wait for it. */
  let detailsTimer: ReturnType<typeof setTimeout> | undefined
  let flushing: Promise<void> | null = null
  let refreshing: Promise<void> | null = null
  /** A read skipped because the outbox still held something (held details): run it once empty. */
  let readPending = false
  /** Bumped on every start and stop, so replies to an older session are ignored. */
  let generation = 0
  /** On hold (`hold`): nothing is sent or read, and the stores keep showing what they have. */
  let onHold = false
  /** The marks refused as too late in this flush, for one notice that names them. */
  let late: { name: string; day: string }[] = []
  /** The rest days refused as too late in this flush (K220), likewise. */
  let lateRest: { tracker: string; day: string }[] = []
  /**
   * Read the server's state once the flush is done: a refusal undid a change here, or the
   * server's pins for an edit weren't this device's (JOH-9).
   */
  let reread = false
  /** Bumped on every local change, so a read that raced one is discarded. */
  let changes = 0
  /** True while `adopt` replaces the stores' state, which is not a local change. */
  let adopting = false
  let authLost: (() => void) | null = null

  const cacheKey = () => CACHE_PREFIX + user.value
  const outboxKey = () => OUTBOX_PREFIX + user.value
  const runsKey = () => RUNS_PREFIX + user.value

  /**
   * Take the server's today and runs, and tell the trackers store which trackers are programmes.
   * `persist` keeps them for the next start; an account with neither keeps nothing.
   */
  function adoptRuns(
    read: { today: string | null; runs: Record<string, RunSummary> },
    persist: boolean,
  ) {
    today.value = read.today
    runs.value = read.runs
    trackers.setProgrammes(Object.keys(read.runs))
    if (!persist) return
    if (read.today === null && !Object.keys(read.runs).length) removeKey(runsKey())
    else writeKey(runsKey(), read)
  }

  /**
   * Whether a day (`YYYY-MM-DD`) is locked on a tracker (spec §8): a programme tracker's days
   * before yesterday, by the server's today. Yesterday stays open for one day, and an ordinary
   * tracker is never locked. Nothing is locked before the server has said what today is.
   */
  function locked(tracker: string, day: string): boolean {
    if (today.value === null || !Object.hasOwn(runs.value, tracker)) return false
    const [y, m, d] = today.value.split('-').map(Number)
    return day < dateKey(addDays(new Date(y!, m! - 1, d!), -1))
  }

  /** One tracker's revisions in `map`, created on first use. */
  function revsFor(map: Revs, section: string): Record<string, number> {
    if (!Object.hasOwn(map, section)) map[section] = {}
    return map[section]!
  }

  /** The revisions of one item's details rows, by week, created on first use. */
  function rowRevs(section: string, item: string): Record<string, number> {
    if (!Object.hasOwn(detailRevs, section)) detailRevs[section] = {}
    const items = detailRevs[section]!
    if (!Object.hasOwn(items, item)) items[item] = {}
    return items[item]!
  }

  /** The base's copy of one tracker's data, created on first use. */
  function baseSection(section: string): Tracked {
    if (!Object.hasOwn(base!.sections, section)) {
      base!.sections[section] = { plans: {}, log: {}, details: {} }
    }
    return base!.sections[section]!
  }

  /** A week's plan and day values as the tracker's kind reads them; no day values reads as none. */
  function readPlan(section: string, week: string, items: unknown[], days: unknown) {
    const kind = trackers.kindOf(section)
    const read = normalisePlans({ [week]: items }, TRACKER_TYPES[kind].normalise)[week]!
    return { items: read, days: normalisePlanDays(kind, read, days) }
  }

  /**
   * Take the server's copy of a week's plan and its day values, from a conflict (`readPlan`). The base first: adopting their copy is then no
   * change to send back.
   */
  function adoptTheirs(section: string, week: string, items: unknown[], days: unknown): void {
    const { items: theirs, days: theirDays } = readPlan(section, week, items, days)
    const known = baseSection(section)
    known.plans[week] = clone(theirs)
    if (Object.keys(theirDays).length) {
      known.days = { ...known.days, [week]: clone(theirDays) }
    } else if (known.days) {
      delete known.days[week]
    }
    trackers.adoptWeek(section, week, theirs, theirDays)
  }

  /**
   * Take the server's copy of one week's row of an item's details, from a conflict; the base
   * first, as above. A cleared copy (`{}`) stays a cleared row. The item's other weeks keep theirs.
   */
  function adoptTheirDetails(section: string, item: string, week: string, raw: unknown): void {
    const theirs = normaliseDetails(raw) ?? {}
    const known = baseSection(section).details
    if (!Object.hasOwn(known, item)) known[item] = {}
    known[item]![week] = clone(theirs)
    details.adoptItem(section, item, week, theirs)
  }

  /**
   * Take the server's copy of a tracker, from a conflict; the base first, as above. An end this
   * device made stays when it is earlier: the diff then sends it again.
   */
  function adoptTheirTracker(theirs: TrackerInfo): void {
    base!.trackers[theirs.id] = clone(theirs)
    const mine = trackers.get(theirs.id)
    trackers.adoptTracker({ ...theirs, endWeek: earlier(mine?.endWeek ?? null, theirs.endWeek) })
  }

  /**
   * The daily picks the cached and exported settings carry, from the `exercise` and `diet`
   * trackers (K123). Each has a target whatever is loaded: the kind's default stands in until the
   * trackers are.
   */
  function picks(): Pick<KnownSettings, 'dailyPick' | 'foodPick'> {
    return { dailyPick: trackers.dailyTarget('exercise')!, foodPick: trackers.dailyTarget('diet')! }
  }

  /** The press animation to send and compare, once known and picked (K206). */
  function pressAnimation(): Pick<KnownSettings, 'pressAnimation'> {
    return planner.pressAnimationKnown && planner.pressAnimationPick
      ? { pressAnimation: planner.pressAnimationPick }
      : {}
  }

  /**
   * Rest days and Rest day colour to send and compare (K218), each once known: a tab that hasn't
   * read them never sends the stand-ins, so the account keeps its own (F3).
   */
  function restPicks(): Pick<KnownSettings, 'restLook' | 'restColour'> {
    return {
      ...(planner.restLookKnown ? { restLook: planner.restLook } : {}),
      ...(planner.restColourKnown ? { restColour: planner.restColour } : {}),
    }
  }

  /** The week view to send and compare, once known, as `restPicks`. */
  function weekView(): Pick<KnownSettings, 'weekView'> {
    return planner.weekViewKnown ? { weekView: planner.weekView } : {}
  }

  /** The section look to send and compare, once known, as `restPicks`. */
  function sectionLook(): Pick<KnownSettings, 'sectionLook'> {
    return planner.sectionLookKnown ? { sectionLook: planner.sectionLook } : {}
  }
  /** The group layout to send and compare (K407, K408), once known, as `restPicks`. */
  function groupLayout(): Pick<KnownSettings, 'groupLayout'> {
    return planner.groupLayoutKnown ? { groupLayout: planner.groupLayout } : {}
  }
  /** The width of Today to send and compare (K440), once known. */
  function todayWidth(): Pick<KnownSettings, 'todayWidth'> {
    return planner.todayWidthKnown ? { todayWidth: planner.todayWidth } : {}
  }
  /** Shade even weeks to send and compare, once known, as `restPicks`. */
  function shadeWeeks(): Pick<KnownSettings, 'shadeWeeks'> {
    return planner.shadeWeeksKnown ? { shadeWeeks: planner.shadeWeeks } : {}
  }
  /** Names under the icons to send and compare, once known, as `restPicks`. */
  function iconNames(): Pick<KnownSettings, 'iconNames'> {
    return planner.iconNamesKnown ? { iconNames: planner.iconNames } : {}
  }
  /**
   * The header experiment's Labs setting to send and compare, once known: Today's highlight. The
   * account's `todayFill` (K353) draws nothing since K363, and its `nameTitle` (K350) since K373,
   * when Tracker name as the title became the header for everyone: neither is sent nor compared,
   * and the server keeps what it holds.
   */
  function headerLabs(): Pick<KnownSettings, 'todayBorder'> {
    return planner.todayBorderKnown ? { todayBorder: planner.todayBorder } : {}
  }
  /** Recommended days' colour to send and compare (K416), once known, as `restPicks`. */
  function recommendedColour(): Pick<KnownSettings, 'recommendedColour'> {
    return planner.recommendedColourKnown ? { recommendedColour: planner.recommendedColour } : {}
  }
  /** The wheel clicks that change tracker to send and compare (K420), once known. */
  function wheelClicks(): Pick<KnownSettings, 'wheelClicks'> {
    return planner.wheelClicksKnown ? { wheelClicks: planner.wheelClicks } : {}
  }
  /** The text sizes (K391) and the interface's (K410) to send and compare, each once known. */
  function sizes(): Pick<KnownSettings, 'nameSize' | 'sidebarSize' | 'uiSize'> {
    return {
      ...(planner.nameSizeKnown ? { nameSize: planner.nameSize } : {}),
      ...(planner.sidebarSizeKnown ? { sidebarSize: planner.sidebarSize } : {}),
      ...(planner.uiSizeKnown ? { uiSize: planner.uiSize } : {}),
    }
  }

  /** The settings to cache, or null while the user has none of their own. */
  function savedSettings(): KnownSettings | null {
    const settings = planner.savedSettings()
    return settings && { ...settings, ...picks() }
  }

  function local(): Snapshot {
    const ids = new Set([
      ...trackers.list.map((t) => t.id),
      ...Object.keys(trackers.data),
      ...Object.keys(details.docs),
    ])
    const sections: Record<string, Tracked> = {}
    for (const id of ids) {
      sections[id] = {
        plans: trackers.plansOf(id),
        log: trackers.logOf(id),
        ...withCounts(trackers.countsOf(id)),
        ...withRest(trackers.restOf(id)),
        ...withDays(trackers.planDaysOf(id)),
        details: Object.hasOwn(details.docs, id) ? details.docs[id]! : {},
      }
    }
    return clone({
      trackers: Object.fromEntries(trackers.list.map((t) => [t.id, t])),
      sections,
      settings: {
        accent: planner.accent,
        ...(planner.dailyGoalKnown ? { dailyGoal: planner.dailyGoal } : {}),
        ...(planner.weekTitleKnown ? { weekTitle: planner.weekTitle } : {}),
        ...pressAnimation(),
        ...restPicks(),
        ...weekView(),
        ...shadeWeeks(),
        ...sectionLook(),
        ...groupLayout(),
        ...todayWidth(),
        ...iconNames(),
        ...headerLabs(),
        ...recommendedColour(),
        ...sizes(),
        ...wheelClicks(),
        goals: planner.goals,
        limits: planner.limits,
        itemSections: planner.itemSections,
      },
    })
  }

  function readOutbox(): Queued[] {
    if (unsaved) return unsaved
    const ops = parseJson(readKey(outboxKey()))
    return Array.isArray(ops) ? ops.map(upgradeQueued).filter(isQueued) : []
  }

  /** Save the outbox, or keep it in memory when storage won't take it. */
  function writeOutbox(ops: Queued[]): void {
    let saved = true
    if (ops.length) saved = writeKey(outboxKey(), ops)
    else removeKey(outboxKey())
    unsaved = saved ? null : ops
    outboxFailed.value = !saved
    pending.value = ops.length
  }

  /**
   * Add operations, each replacing any queued one for the same plan, cell, details, settings or
   * tracker change. A details write that replaces a lifted one is lifted too: it still has the old
   * note to replace. One that replaces a write asking for pins asks for them too, the weeks of
   * both (JOH-9): the server has yet to write them. It keeps the newer edit's `current` (K195),
   * and one that replaces a write clearing the days clears them too (K419), unless days are back.
   * A tracker change that replaces one with a new colour sends the colour too (K434).
   * Each keeps what the replaced one had sent (`sent`, K445).
   *
   * A plan takes the replaced one's place in the queue, and anything else goes last. The marks
   * queued after a plan need it on the server first: a count is kept only on an item that counts
   * sets in the plan the server holds (K446).
   */
  function enqueue(ops: Op[]): void {
    const keys = new Set(ops.map(opKey))
    const outbox = readOutbox()
    const lifted = new Set<string>()
    const cleared = new Set<string>()
    const pinned = new Map<string, { pins: string[]; current?: string }>()
    const coloured = new Set<string>()
    const sent = new Map<string, string[]>()
    for (const op of outbox) {
      if (op.sent) sent.set(opKey(op), op.sent)
      if (op.kind === 'tracker-patch' && op.colour) coloured.add(opKey(op))
      if (op.kind !== 'details') continue
      if (op.lifted) lifted.add(opKey(op))
      if (op.daysCleared) cleared.add(opKey(op))
      if (op.pins) pinned.set(opKey(op), { pins: op.pins, current: op.current })
    }
    const queued = ops.map((op): Queued => {
      const key = opKey(op)
      const own = { id: newId(), ...(sent.has(key) ? { sent: sent.get(key)! } : {}) }
      if (op.kind === 'tracker-patch' && coloured.has(key)) return { ...op, colour: true, ...own }
      if (op.kind !== 'details') return { ...op, ...own }
      const before = pinned.get(key)
      return {
        ...op,
        ...(lifted.has(key) ? { lifted: true as const } : {}),
        ...(cleared.has(key) ? { daysCleared: true as const } : {}),
        ...(before || op.pins ? { pins: union(before?.pins ?? [], op.pins ?? []) } : {}),
        ...((op.current ?? before?.current) ? { current: op.current ?? before?.current } : {}),
        ...own,
      }
    })
    const plans = new Map(queued.filter((op) => op.kind === 'plan').map((op) => [opKey(op), op]))
    const kept = outbox.flatMap((op) => {
      const key = opKey(op)
      const plan = plans.get(key)
      plans.delete(key)
      if (plan) return [plan]
      return keys.has(key) ? [] : [op]
    })
    writeOutbox([...kept, ...queued.filter((op) => op.kind !== 'plan' || plans.has(opKey(op)))])
  }

  /** Note what a queued operation is about to send, before it goes: its reply may never come. */
  function noteSent(op: Queued, print: string): void {
    if (op.sent?.includes(print)) return
    writeOutbox(
      readOutbox().map((q) => (q.id === op.id ? { ...q, sent: [...(q.sent ?? []), print] } : q)),
    )
  }

  /** Drop a sent operation, unless a newer one for the same key has replaced it meanwhile. */
  function dequeue(sent: Queued): void {
    writeOutbox(readOutbox().filter((op) => op.id !== sent.id))
  }

  function persistCache(): void {
    const snapshot = local()
    const sections: Record<string, SectionState> = {}
    for (const [id, section] of Object.entries(snapshot.sections)) {
      sections[id] = {
        ...(section as SectionState),
        revs: revs[id] ?? {},
        detailRevs: detailRevs[id] ?? {},
      }
    }
    const cache: SyncState = {
      trackers: trackers.list.map((t) => ({ ...clone(t), rev: trackerRevs[t.id] ?? 0 })),
      sections,
      settings: savedSettings(),
    }
    cacheFailed.value = !writeKey(cacheKey(), cache)
  }

  /**
   * Make `state` both what the stores show and what the server is known to hold. `persist` false
   * leaves the cache alone: another tab's state is already there, in that tab's words.
   */
  function adopt(state: SyncState, persist = true): void {
    revs = {}
    detailRevs = {}
    trackerRevs = {}
    for (const t of state.trackers) if (t.rev > 0) trackerRevs[t.id] = t.rev
    const data: Record<string, TrackerData> = {}
    const docs: Record<string, DetailsMap> = {}
    for (const [id, section] of Object.entries(state.sections)) {
      revs[id] = { ...section.revs }
      detailRevs[id] = clone(section.detailRevs)
      data[id] = {
        plans: section.plans,
        log: section.log,
        ...withCounts(section.counts),
        ...withRest(section.rest),
        ...withDays(section.days),
      }
      docs[id] = section.details
    }
    adopting = true
    try {
      planner.adopt(clone(state.settings))
      trackers.adopt(clone(state.trackers.map(infoOf)), clone(data))
      details.adopt(clone(docs))
    } finally {
      adopting = false
    }
    base = local()
    loaded.value = true
    if (persist) persistCache()
  }

  /**
   * Queue whatever the stores hold that `base` does not. The watcher calls it after each change,
   * but a reply can land before Vue runs the watcher, so reads and other tabs' writes call it
   * first too: comparing whole snapshots catches a change however it was made. The details
   * edits made since go with it, so their pins are asked of the server (`withPins`).
   */
  function capture(): void {
    if (!base || adopting) return
    const now = local()
    const ops = withPins(diff(base, now), details.takeEdits())
    if (!ops.length) return
    changes++
    base = now
    persistCache()
    enqueue(ops)
    if (ops.some((op) => op.kind === 'details')) holdDetails()
    void flush()
  }

  /**
   * Hold details operations until the edits pause for DETAILS_DELAY, then send them. A read that
   * was skipped meanwhile, since they kept the outbox busy, runs once they are sent.
   */
  function holdDetails(): void {
    clearTimeout(detailsTimer)
    detailsTimer = setTimeout(() => {
      detailsTimer = undefined
      const gen = generation
      void flush().then(() => {
        if (gen === generation && readPending && !readOutbox().length) void refresh()
      })
    }, DETAILS_DELAY)
  }

  function scheduleRetry(): void {
    status.value = 'offline'
    clearTimeout(retryTimer)
    retryTimer = setTimeout(() => void refresh(), retryDelay)
    retryDelay = Math.min(retryDelay * 2, MAX_RETRY)
  }

  /** A request on behalf of the signed-in user, which the API refuses for anyone else. */
  function call<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH', path: string, body?: unknown) {
    return request<T>(method, path, body, { 'X-Expected-User': user.value ?? '' })
  }

  /**
   * A week's items as they are sent (K427): on a food or habit tracker, one that is yes or no says
   * so. The API reads an item with no `measure` as an older tab's and keeps the saved one, so
   * leaving it out could never change a count back to yes or no.
   */
  function withMeasure(section: string, items: readonly Item[]): object[] {
    if (trackers.typeOf(section).plan !== 'food') return [...items]
    return items.map((it) => ({ ...it, measure: logMeasureOf(it) }))
  }

  /**
   * A week's plan and its day values as they are now, with the revision last seen; a 409 brings
   * the server's in, unless it is one this device sent (K445): the newer plan then goes again at
   * its revision. `days` always goes, `{}` for none: the API keeps the saved ones when the key
   * is missing, so leaving it out could never clear them (D4).
   */
  async function sendPlan(op: QueuedOf<'plan'>, gen: number): Promise<Outcome | ApiError> {
    const { section, week } = op
    const plans = trackers.plansOf(section)
    // Gone from the stores (another tab's state, a damaged cache): sending [] would wipe it.
    if (!Object.hasOwn(plans, week)) return 'done'
    noteSent(op, fingerprint(readPlan(section, week, plans[week]!, trackers.daysOf(section, week))))
    const res = await call<{ rev: number }>('PUT', `/plans/${section}/${week}`, {
      items: op.keepMeasure ? plans[week] : withMeasure(section, plans[week]!),
      ...(op.keepDays ? {} : { days: trackers.daysOf(section, week) }),
      rev: revsFor(revs, section)[week] ?? 0,
    })
    if (gen !== generation) return 'stop'
    if (res.ok) {
      revsFor(revs, section)[week] = res.data.rev
      return 'done'
    }
    if (res.error.kind !== 'conflict') return res.error
    const { body } = res.error
    revsFor(revs, section)[week] = body.rev
    // The server has no plan for the week: send ours again as a create.
    if (!Array.isArray(body.items)) return 'again'
    if (op.sent?.includes(fingerprint(readPlan(section, week, body.items, body.days)))) {
      return 'again'
    }
    adoptTheirs(section, week, body.items, body.days)
    notice.value = CONFLICT_NOTICE
    return 'done'
  }

  async function sendTick(op: QueuedOf<'tick'>, gen: number): Promise<Outcome | ApiError> {
    const { section, week, item, day, mark, sets } = op
    const path = `/ticks/${section}/${week}/${encodeURIComponent(item)}/${day}`
    // `done` too, for an API from before marks had kinds (mid-deploy): it saves the day as done,
    // and a current API reads `mark` and ignores it. `sets` only on a counted day (K198): without
    // it the API clears the day's count. The reply (`{days, counts}`, or `{days}` from an API
    // before counts) isn't read: the stores already hold the day.
    const res = await call('PUT', path, {
      mark,
      done: mark !== null,
      ...(sets !== undefined && mark !== null ? { sets } : {}),
    })
    if (gen !== generation) return 'stop'
    return res.ok ? 'done' : res.error
  }

  /**
   * One day of a tracker's week made a rest day, or cleared (K218). The reply (`{}`) has nothing to
   * read. A 404 comes from an API without the route (the web image can land first): the write stays
   * queued and is retried like a server failure, never dropped, as a details write's is.
   */
  async function sendRest(op: QueuedOf<'rest'>, gen: number): Promise<Outcome | ApiError> {
    const { section, week, day, rest } = op
    const res = await call('PUT', `/rest/${encodeURIComponent(section)}/${week}/${day}`, { rest })
    if (gen !== generation) return 'stop'
    if (res.ok) return 'done'
    if (res.error.kind === 'refused' && res.error.status === 404) {
      return { kind: 'server', status: 404 }
    }
    return res.error
  }

  /**
   * One week's row of an item's details as it is now, with that row's revision last seen (0 for a
   * week with no row yet); a 409 brings the server's copy of that week in, as a plan's does, or
   * sends again when that copy is one this device sent (K445). A row
   * gone from the store (another tab's state, a damaged cache) sends nothing: no route removes
   * one. A 404 comes from an API without the route (the web image can land first, F8): the write
   * stays queued and is retried like a server failure, never dropped (D6). So an id the path
   * can't name (`isDetailsId`), which would 404 for good, is never sent: one queued by older code
   * is refused here, as the server would refuse it.
   *
   * An edit's write (`pins`) goes with `pin: true`, and the server writes the edit's pins from
   * its own rows (JOH-9); `takePins` takes them. A conflict on it saves no pins, so the state is
   * read once the outbox is empty, and this device's pins give way to the server's rows.
   */
  async function sendDetails(op: QueuedOf<'details'>, gen: number): Promise<Outcome | ApiError> {
    const { section, item, week } = op
    if (!isDetailsId(item)) return { kind: 'refused', status: 400, code: 'invalid' }
    const rows = details.rowsOf(section, item)
    if (!Object.hasOwn(rows, week)) return 'done'
    const rev = rowRevs(section, item)[week] ?? 0
    noteSent(op, fingerprint(normaliseDetails(rows[week]) ?? {}))
    const res = await call<{ rev: number }>(
      'PUT',
      `/details/${section}/${encodeURIComponent(item)}/${week}`,
      {
        // Without the days' key the API keeps the saved ones (K419), so clearing them says so.
        details: op.daysCleared ? { recommendedDays: [], ...rows[week] } : rows[week],
        rev,
        ...(op.pins ? { pin: true, ...(op.current ? { current: op.current } : {}) } : {}),
      },
    )
    if (gen !== generation) return 'stop'
    if (res.ok) {
      rowRevs(section, item)[week] = res.data.rev
      if (op.pins) takePins(op, op.pins, res.data)
      return 'done'
    }
    const { error } = res
    if (error.kind === 'refused' && error.status === 404) return { kind: 'server', status: 404 }
    if (error.kind !== 'conflict') return error
    rowRevs(section, item)[week] = error.body.rev
    // The week has no row on the server: send ours again as a create.
    if (error.body.details === null || error.body.details === undefined) return 'again'
    // Rev 1 under a lifted write is migration 7's copy of the old note: ours is newer, as the
    // queued plan write it came with would have been. Sent again at rev 1, it replaces it.
    if (op.lifted && error.body.rev === 1 && rev !== 1) return 'again'
    if (op.sent?.includes(fingerprint(normaliseDetails(error.body.details) ?? {}))) return 'again'
    adoptTheirDetails(section, item, week, error.body.details)
    notice.value = DETAILS_CONFLICT_NOTICE
    if (op.pins) reread = true
    return 'done'
  }

  /**
   * Take the pins the server wrote with an edit (JOH-9): each one's row and revision, as this
   * device's. A pinned week with a write of its own queued here takes only the revision, so that
   * write replaces the pin rather than conflicting with it. When the server's pins aren't the ones
   * this device made (`local`, the weeks the edit pinned here), this device's rows were stale, so
   * the state is read once the outbox is empty: a pin the server never wrote goes, and a row
   * written elsewhere comes in. A reply without `pins` comes from an API from before it wrote
   * them (mid-deploy): the pins made here then go as writes of their own, as they did before.
   */
  function takePins(op: QueuedOf<'details'>, local: readonly string[], reply: unknown): void {
    const { section, item } = op
    // A change the watcher hasn't queued yet is newer than any pin: queue it first, so it stays.
    capture()
    const queued = new Set(readOutbox().map((q) => opKey(q)))
    if (!isRecord(reply) || !Object.hasOwn(reply, 'pins')) {
      const own = local.filter((w) => !queued.has(detailsKey(section, item, w)))
      enqueue(own.map((w) => ({ kind: 'details', section, item, week: w })))
      return
    }
    const theirs = isRecord(reply.pins) ? Object.entries(reply.pins) : []
    const mine = details.rowsOf(section, item)
    let same = theirs.length === local.length
    for (const [w, pin] of theirs) {
      const rev = isRecord(pin) ? revOf(pin.rev) : null
      if (!isMonday(w) || rev === null) {
        same = false
        continue
      }
      const doc = normaliseDetails((pin as Record<string, unknown>).details) ?? {}
      if (!local.includes(w) || !Object.hasOwn(mine, w) || !sameDetails(mine[w]!, doc)) {
        same = false
      }
      rowRevs(section, item)[w] = rev
      if (!queued.has(detailsKey(section, item, w))) adoptTheirDetails(section, item, w, doc)
    }
    if (!same) reread = true
  }

  async function sendSettings(gen: number): Promise<Outcome | ApiError> {
    // The arrangement always goes, `{}` for the default: the API keeps the saved one when the
    // key is missing (an older tab), so leaving it out could never reset it. Goals go only once
    // this tab has read them or the person set them: an absent key keeps the saved ones (F1).
    // Your limits (K107), Daily goal (K85), the week title (K132), the press animation (K206),
    // the rest look and colour (K218) and the week view the same way. The daily picks never go:
    // they are the `exercise` and `diet` trackers' targets, a change to one is a tracker write of
    // its own, and the API keeps the setting in step (K123). This tab's copy may be older than a
    // target set on another device or by Claude, and sent here it would replace that one.
    const res = await call('PUT', '/settings', {
      accent: planner.accent,
      itemSections: planner.itemSections,
      ...(planner.dailyGoalKnown ? { dailyGoal: planner.dailyGoal } : {}),
      ...(planner.weekTitleKnown ? { weekTitle: planner.weekTitle } : {}),
      ...pressAnimation(),
      ...restPicks(),
      ...weekView(),
      ...shadeWeeks(),
      ...sectionLook(),
      ...groupLayout(),
      ...todayWidth(),
      ...iconNames(),
      ...headerLabs(),
      ...recommendedColour(),
      ...sizes(),
      ...wheelClicks(),
      ...(planner.goalsKnown ? { goals: planner.goals } : {}),
      ...(planner.limitsKnown ? { limits: planner.limits } : {}),
    })
    if (gen !== generation) return 'stop'
    return res.ok ? 'done' : res.error
  }

  /**
   * A tracker made here, sent with its own id and the week it starts in (`POST /api/trackers`).
   * Sent again, the server returns the one it holds (200). The server places it last: its position
   * is taken here, unless Customise trackers has put it before a tracker the server had already
   * (K431). Anything changed since the create was queued (a name, a place, a daily target, an end)
   * is then queued as its own write.
   */
  async function sendCreate(
    op: QueuedOf<'tracker-create'>,
    gen: number,
  ): Promise<Outcome | ApiError> {
    const mine = trackers.get(op.section)
    // Gone from the stores (another tab's state): there is nothing to create.
    if (!mine) return 'done'
    const res = await call<unknown>('POST', '/trackers', {
      id: mine.id,
      name: mine.name,
      kind: mine.kind,
      week: mine.startWeek ?? planner.weekKey,
    })
    if (gen !== generation) return 'stop'
    if (!res.ok) return res.error
    const theirs = storedTracker(res.data, mine.position)
    if (!theirs) return 'done'
    /** The trackers the server had before this one. */
    const had = new Set(Object.keys(base?.trackers ?? {}))
    trackerRevs[theirs.id] = theirs.rev
    if (base) base.trackers[theirs.id] = infoOf(theirs)
    const now = trackers.get(op.section)
    const arranged = trackers.list.some(
      (t) => t.id !== op.section && had.has(t.id) && t.position > (now?.position ?? 0),
    )
    if (now && now.position !== theirs.position && !arranged) {
      trackers.adoptTracker({ ...now, position: theirs.position })
    }
    capture()
    return 'done'
  }

  /**
   * A tracker's name, position and daily target as they are now, and its colour when it changed
   * here (K434), with the revision last seen (`PATCH /api/trackers/{id}`). A 409 brings the
   * server's copy in, as a plan's does, unless this device never saw a revision of the tracker (a
   * cache from before trackers) or the copy is one it sent (K445): its change then goes again at
   * the server's revision.
   */
  async function sendPatch(
    op: QueuedOf<'tracker-patch'>,
    gen: number,
  ): Promise<Outcome | ApiError> {
    const mine = trackers.get(op.section)
    if (!mine) return 'done'
    const rev = trackerRevs[mine.id] ?? 0
    noteSent(op, patchPrint(mine))
    const res = await call<unknown>('PATCH', `/trackers/${encodeURIComponent(mine.id)}`, {
      rev,
      name: mine.name,
      position: mine.position,
      dailyTarget: mine.dailyTarget,
      ...(op.colour ? { colour: mine.colour ?? null } : {}),
    })
    if (gen !== generation) return 'stop'
    if (res.ok) {
      const saved = revOf(own(res.data, 'rev'))
      if (saved !== null) trackerRevs[mine.id] = saved
      return 'done'
    }
    if (res.error.kind !== 'conflict') return res.error
    const { body } = res.error
    trackerRevs[mine.id] = body.rev
    if (rev === 0) return 'again'
    const theirs = normaliseTracker(body.tracker, mine.position)
    if (theirs && op.sent?.includes(patchPrint(theirs))) return 'again'
    if (theirs) adoptTheirTracker(theirs)
    notice.value = TRACKER_CONFLICT_NOTICE
    return 'done'
  }

  /**
   * Delete tracker (K122): the tracker ends from the week that was on screen
   * (`POST /api/trackers/{id}/end`). The server keeps an earlier end, and so does this device.
   */
  async function sendEnd(op: QueuedOf<'tracker-end'>, gen: number): Promise<Outcome | ApiError> {
    const { section, week } = op
    const res = await call<unknown>('POST', `/trackers/${encodeURIComponent(section)}/end`, {
      week,
    })
    if (gen !== generation) return 'stop'
    if (!res.ok) return res.error
    const theirs = storedTracker(res.data, 0)
    if (!theirs) return 'done'
    trackerRevs[section] = theirs.rev
    const known = base?.trackers[section]
    if (known) known.endWeek = theirs.endWeek
    const mine = trackers.get(section)
    const end = earlier(mine?.endWeek ?? null, theirs.endWeek)
    if (mine && mine.endWeek !== end) trackers.adoptTracker({ ...mine, endWeek: end })
    return 'done'
  }

  /**
   * Send one operation. A reply that arrives after `stop()` (sign-out, or another user) is ignored
   * entirely. Each kind has its own branch, and a kind without one fails to compile (`unhandled`),
   * so a new kind can never be sent as another (F2).
   */
  async function send(op: Queued, gen: number): Promise<Outcome> {
    let result: Outcome | ApiError
    switch (op.kind) {
      case 'plan':
        result = await sendPlan(op, gen)
        break
      case 'tick':
        result = await sendTick(op, gen)
        break
      case 'details':
        result = await sendDetails(op, gen)
        break
      case 'settings':
        result = await sendSettings(gen)
        break
      case 'tracker-create':
        result = await sendCreate(op, gen)
        break
      case 'tracker-patch':
        result = await sendPatch(op, gen)
        break
      case 'tracker-end':
        result = await sendEnd(op, gen)
        break
      case 'rest':
        result = await sendRest(op, gen)
        break
      /* v8 ignore next 2 */
      default:
        return unhandled(op)
    }
    if (typeof result === 'string') return result
    const error = result
    if (error.kind === 'offline' || error.kind === 'server') {
      scheduleRetry()
      return 'stop'
    }
    if (error.kind === 'auth') {
      authLost?.()
      return 'stop'
    }
    // A programme's lock (spec §8): a mark or a rest day (K220) that arrives after its grace day,
    // or a plan write to a programme tracker. Dropped like any refusal, named in the notice, then
    // the state read again so the change is undone here.
    if (error.kind === 'refused' && error.status === 409) {
      if (error.code === 'locked-day' && op.kind === 'tick') {
        late.push(lateMark(op))
        notice.value = lateNotice(late)
        reread = true
        return 'done'
      }
      if (error.code === 'locked-day' && op.kind === 'rest') {
        lateRest.push(lateRestDay(op))
        notice.value = lateRestNotice(lateRest)
        reread = true
        return 'done'
      }
      if (error.code === 'programme-tracker' && op.kind === 'plan') {
        notice.value = programmeNotice(trackers.get(op.section)?.name ?? 'a programme')
        reread = true
        return 'done'
      }
    }
    // Refused for good (an invalid write, a misconfigured origin): retrying cannot help, and
    // keeping it would block every write behind it. Drop it, say so, and read the state again,
    // which shows the server's without this change.
    reread = true
    console.warn('sync: dropped a refused write', op, error)
    if (op.kind === 'tracker-create') {
      // The tracker doesn't exist on the server, so every write queued for it would be refused
      // too. Drop them with it, and say why once.
      writeOutbox(
        readOutbox().filter((q) => q.id === op.id || !('section' in q) || q.section !== op.section),
      )
      notice.value =
        error.kind === 'refused' && error.code === 'too-many' ? TRACKER_FULL_NOTICE : REFUSED_NOTICE
      return 'done'
    }
    notice.value =
      error.kind === 'refused' && error.code === 'quota' ? QUOTA_NOTICE : REFUSED_NOTICE
    return 'done'
  }

  /** A week's day as a notice names it: "Mon 9 Nov". */
  function dayOf(week: string, day: number): string {
    const [y, m, d] = week.split('-').map(Number)
    return dayText(dateKey(addDays(new Date(y!, m! - 1, d!), day)))
  }

  /** A refused mark's item, by its name in the week's plan, and its day: "Mon 9 Nov". */
  function lateMark(op: QueuedOf<'tick'>): { name: string; day: string } {
    const item = trackers.plansOf(op.section)[op.week]?.find((it) => it.id === op.item)
    return { name: item?.name ?? 'an item', day: dayOf(op.week, op.day) }
  }

  /** A refused rest day's tracker, by its name, and its day: "Mon 9 Nov". */
  function lateRestDay(op: QueuedOf<'rest'>): { tracker: string; day: string } {
    return { tracker: trackers.get(op.section)?.name ?? 'a tracker', day: dayOf(op.week, op.day) }
  }

  /**
   * Send queued operations in order until the outbox is empty or a send cannot finish. Details
   * wait while edits are still coming (DETAILS_DELAY), unless `now`; the rest go past them, since
   * nothing else depends on an item's details being sent first (a tick does on its week's plan,
   * and every write on its tracker's create).
   */
  function flush(now = false): Promise<void> {
    if (onHold) return Promise.resolve()
    if (flushing) return flushing
    const gen = generation
    flushing = (async () => {
      for (;;) {
        const held = detailsTimer !== undefined && !now
        const op = readOutbox().find((q) => !(held && q.kind === 'details'))
        if (!op || gen !== generation) break
        status.value = 'syncing'
        const outcome = await send(op, gen)
        if (gen !== generation || outcome === 'stop') return
        if (outcome === 'done') dequeue(op)
        retryDelay = FIRST_RETRY
        // A new revision, or the server's copy after a conflict, belongs in the cache. A mark, the
        // settings and a rest day bring neither.
        if (op.kind !== 'tick' && op.kind !== 'settings' && op.kind !== 'rest') persistCache()
      }
      if (gen === generation) status.value = 'idle'
    })().finally(() => {
      flushing = null
      late = []
      lateRest = []
      // A refusal undid a change here, or this device's pins were stale: the server's state
      // shows what it kept.
      if (reread && gen === generation) {
        reread = false
        void refresh()
      }
    })
    return flushing
  }

  /** Send what is queued, then take the server's state if nothing local is still waiting. */
  function refresh(): Promise<void> {
    if (onHold) return Promise.resolve()
    if (refreshing) return refreshing
    const gen = generation
    refreshing = (async () => {
      if (!user.value) return
      await flush()
      if (gen !== generation || status.value === 'offline') return
      if (readOutbox().length) {
        readPending = true
        return
      }
      readPending = false
      const before = changes
      const res = await call<unknown>('GET', '/state')
      if (gen !== generation) return
      if (!res.ok) {
        if (res.error.kind === 'auth') authLost?.()
        else if (res.error.kind === 'offline' || res.error.kind === 'server') scheduleRetry()
        return
      }
      status.value = 'idle'
      retryDelay = FIRST_RETRY
      fresh.value = true
      // The server's today and the runs are its own, whatever this device has queued.
      adoptRuns(runsFromState(res.data), true)
      const state = stateFromApi(res.data, planner.currentWeekKey)
      blank.value = state !== null && state.settings === null
      // A change made while the read was in flight is newer than the reply: keep it.
      capture()
      if (changes !== before || readOutbox().length) return
      if (state) adopt(state)
      // The account's settings, read now, have no press animation: this device's pick from
      // before K206 goes up once (K206). Only after a read: a cache can't say the account has none.
      if (
        state?.settings &&
        !state.settings.pressAnimation &&
        planner.offerDevicePressAnimation()
      ) {
        capture()
      }
    })().finally(() => {
      refreshing = null
    })
    return refreshing
  }

  /**
   * Merge `data` into the account on the server (`POST /api/import`), then show the result. Local
   * writes go first, so the server merges against everything this device has; the server's merge
   * never deletes (docs/architecture.md §4). One request, however much the data holds: a file of
   * any version goes as version 7, its data under the trackers' ids and its details by item and
   * week. `parseExport` gave an older file's documents their weeks, so the server stores the rows
   * as they come.
   */
  async function importFile(data: ExportData): Promise<ImportOutcome> {
    if (!user.value) return { ok: false, code: 'auth' }
    const gen = generation
    capture()
    // A flush already running stops at details still waiting for their pause: send them now.
    await flushing
    await flush(true)
    if (gen !== generation) return { ok: false, code: 'error' }
    // Queued writes must reach the server first, or the merge would not see them.
    if (readOutbox().length) {
      return { ok: false, code: status.value === 'offline' ? 'offline' : 'server' }
    }
    const sections: Record<string, Omit<SectionData, 'details'>> = {}
    const rows: Record<string, DetailsMap> = {}
    for (const [id, section] of Object.entries(data.sections)) {
      sections[id] = {
        plans: section.plans,
        log: section.log,
        ...withCounts(section.counts),
        ...withRest(section.rest),
        ...withPlanDays(section.planDays),
      }
      rows[id] = section.details
    }
    const file = {
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      trackers: data.trackers,
      sections,
      details: rows,
      ...(data.settings ? { settings: data.settings } : {}),
      // Ask's history: the server adds the ones it has no id for, and never changes the rest.
      ...(data.conversations ? { conversations: data.conversations } : {}),
      // The programme library and the runs, as the file has them: the server reads and checks
      // them (§8.6), so a run imported here keeps its log and its locked days.
      ...(data.programmes ? { programmes: data.programmes } : {}),
      ...(data.runs ? { runs: data.runs } : {}),
    }
    const res = await call<ImportAdded>('POST', '/import', file)
    if (gen !== generation) return { ok: false, code: 'error' }
    if (!res.ok) {
      if (res.error.kind === 'offline') return { ok: false, code: 'offline' }
      if (res.error.kind === 'server') return { ok: false, code: 'server' }
      if (res.error.kind === 'auth') {
        authLost?.()
        return { ok: false, code: 'auth' }
      }
      if (res.error.kind === 'refused' && res.error.code === 'quota') {
        return { ok: false, code: 'quota' }
      }
      if (res.error.kind === 'refused' && res.error.code === 'too-large') {
        return { ok: false, code: 'too-large' }
      }
      return { ok: false, code: 'error' }
    }
    // A read already in flight was sent before the import: wait for it, then read again.
    await refreshing
    await refresh()
    return { ok: true, added: res.data }
  }

  /**
   * Bring this user's cache and outbox over from the old names, once per sign-in, newest first. A
   * cache under a newer name wins; queued writes from all of them are kept, the newer for the same
   * cell. The old keys go, so an old tab still open finds nothing of this tab's to overwrite.
   *
   * A `-v9` cache is this format without Steps and Run (K238, K239), a `-v8` one without rest days
   * (K218) too, and a `-v7` one without counted sets (K198) as well: each moves as it is, reading
   * as none. A `-v6` cache holds the trackers already;
   * every older one holds the first three under fixed keys, and moves as their sections
   * (`legacyState`). Every old outbox's operations name those trackers' ids already, so they move
   * as they are and are sent as they were queued: offline changes made on older code still reach
   * the server.
   *
   * No cache before `-v7` has details by week. A `-v6`, `-v5` or `-v4` one holds one document per item:
   * each moves to its tracker's first week with a plan or a mark, or to the current week with
   * neither (D3), so every week shows it, as the API's migration places the same document. A
   * details write their outboxes queued has no week. It moves to the current week, the one the
   * older code's write changed on screen. A lifted one moves to its tracker's first week, where
   * the server keeps migration 7's copy of the note.
   *
   * Every older cache is from before item details, so its plan notes lift into details (D3). The
   * server lifted the same notes from its own plans (migration 7), so they are not sent, except in
   * a section whose plan writes were still queued: a note there may not have reached the server.
   * Those go as lifted writes, at the tracker's first week, which replace the migration's copy
   * (rev 1) of the old note. An item in a queued week's plan with no note in the cache gets a
   * cleared row there and sends it, since its note may have been cleared offline. A note changed
   * on the server since (rev 2 on) is a conflict, which brings the server's copy in. An id the
   * details path can't name (`isDetailsId`) queues nothing.
   */
  function moveOldKeys(name: string): void {
    const week = planner.currentWeekKey
    let old: SyncState | null = null
    for (const prefix of OLD_CACHE_PREFIXES) {
      const oldCache = readKey(prefix + name)
      if (oldCache === null) continue
      const version = versionOf(prefix)
      const lift = version < SINCE.details
      const raw = parseJson(oldCache)
      // `-v11` is this format without measures (K427), `-v10` without day values too, `-v9` without Steps and Run too, `-v8` without
      // rest days and `-v7` without counts too, which read as none; `-v6` has no weeks on details.
      const state =
        version >= SINCE.weeks
          ? readState(raw)
          : version >= SINCE.trackers
            ? readState(raw, { week })
            : legacyState(raw, week, lift)
      if (state && readKey(cacheKey()) === null) {
        writeKey(cacheKey(), state)
        if (lift) old = state
      }
      removeKey(prefix + name)
    }
    const cache = normaliseState(parseJson(readKey(cacheKey())))
    const weekOf = (op: Record<string, unknown>): string => {
      const id = op.section
      const kept =
        op.lifted === true && isTrackerId(id) && cache && Object.hasOwn(cache.sections, id)
          ? cache.sections[id]!
          : null
      return (kept && firstWeek(kept.plans, kept.log)) ?? week
    }
    const unsent = new Map<string, Set<string>>()
    const undated: Extract<Op, { kind: 'details' }>[] = []
    for (const prefix of OLD_OUTBOX_PREFIXES) {
      const version = versionOf(prefix)
      const oldOps = parseJson(readKey(prefix + name))
      if (Array.isArray(oldOps)) {
        const queued = readOutbox()
        const keys = new Set(queued.map(opKey))
        const moved: Queued[] = []
        for (const raw of oldOps.map(upgradeQueued)) {
          const dated = datedQueued(raw, weekOf)
          // A plan write from before day values (K290) or measures (K427) leaves the server's.
          const op =
            isRecord(dated) && dated.kind === 'plan'
              ? {
                  ...dated,
                  ...(version < SINCE.days ? { keepDays: true } : {}),
                  ...(version < SINCE.measures ? { keepMeasure: true } : {}),
                }
              : dated
          if (!isQueued(op)) continue
          moved.push(op)
          if (op !== raw && op.kind === 'details') undated.push(op)
        }
        for (const op of moved) {
          if (op.kind !== 'plan' || version >= SINCE.details) continue
          unsent.set(op.section, (unsent.get(op.section) ?? new Set()).add(op.week))
        }
        writeOutbox([...moved.filter((op) => !keys.has(opKey(op))), ...queued])
      }
      removeKey(prefix + name)
    }
    if (old) queueLifted(old, unsent, week)
    if (undated.length) giveRows(undated)
  }

  /**
   * Give each details write moved from an outbox before weeks a row of its own at its week in the
   * cache, holding what that week shows (`{}` for an item with none): that row is what it sends,
   * and the document the older code would have sent. Without it, a write for the current week
   * would find no row there and send nothing, and the edit would be lost.
   */
  function giveRows(ops: Extract<Op, { kind: 'details' }>[]): void {
    const state = normaliseState(parseJson(readKey(cacheKey())))
    if (!state) return
    let changed = false
    for (const { section, item, week } of ops) {
      if (!Object.hasOwn(state.sections, section)) continue
      const map = state.sections[section]!.details
      if (!Object.hasOwn(map, item)) map[item] = {}
      const rows = map[item]!
      if (Object.hasOwn(rows, week)) continue
      const source = detailsSource(rows, week)
      rows[week] = source === null ? {} : clone(rows[source]!)
      changed = true
    }
    if (changed) writeKey(cacheKey(), state)
  }

  /**
   * Queue the lifted notes of a cache from before item details (`old`) for each section whose plan
   * writes were still queued (`unsent`), at the tracker's first week (`moveOldKeys`).
   */
  function queueLifted(old: SyncState, unsent: Map<string, Set<string>>, week: string): void {
    const items = new Map<string, Op>()
    for (const [section, weeks] of unsent) {
      const kept = old.sections[section]
      if (!kept) continue
      // Where `sectionState` put the section's lifted notes.
      const first = firstWeek(kept.plans, kept.log) ?? week
      const ids = [
        ...Object.keys(kept.details),
        ...[...weeks].flatMap((w) => (kept.plans[w] ?? []).map((it) => it.id)),
      ]
      for (const item of ids) {
        if (!isDetailsId(item)) continue
        if (!Object.hasOwn(kept.details, item)) kept.details[item] = { [first]: {} }
        items.set(`${section}/${item}`, {
          kind: 'details',
          section,
          item,
          week: first,
          lifted: true,
        })
      }
    }
    if (!items.size) return
    writeKey(cacheKey(), old)
    enqueue([...items.values()])
  }

  /** Begin syncing for `name`: show the cache at once, then send and read in the background. */
  function start(name: string, onAuthLost: () => void): void {
    stop()
    generation++
    user.value = name
    authLost = onAuthLost
    moveOldKeys(name)
    const cached = normaliseState(parseJson(readKey(cacheKey())))
    if (cached) adopt(cached)
    adoptRuns(runsFromState(parseJson(readKey(runsKey()))), false)
    pending.value = readOutbox().length
    stopWatch = watch(
      () => [
        trackers.list,
        trackers.data,
        details.docs,
        planner.accent,
        planner.dailyGoal,
        planner.weekTitle,
        planner.pressAnimationPick,
        planner.pressAnimationKnown,
        planner.restLook,
        planner.restLookKnown,
        planner.restColour,
        planner.restColourKnown,
        planner.weekView,
        planner.weekViewKnown,
        planner.shadeWeeks,
        planner.shadeWeeksKnown,
        planner.sectionLook,
        planner.sectionLookKnown,
        planner.groupLayout,
        planner.groupLayoutKnown,
        planner.todayWidth,
        planner.todayWidthKnown,
        planner.iconNames,
        planner.iconNamesKnown,
        planner.todayBorder,
        planner.todayBorderKnown,
        planner.recommendedColour,
        planner.recommendedColourKnown,
        planner.nameSize,
        planner.nameSizeKnown,
        planner.sidebarSize,
        planner.sidebarSizeKnown,
        planner.uiSize,
        planner.uiSizeKnown,
        planner.wheelClicks,
        planner.wheelClicksKnown,
        planner.goals,
        planner.limits,
        planner.itemSections,
      ],
      capture,
      { deep: true },
    )
    void refresh()
  }

  /**
   * Send and read nothing until `start` or `stop`, ignoring replies already on their way, while
   * the stores keep showing what they have: keeping a demo renames the account under the session,
   * so a read under the old name would come back 401 (F4), and `stop` would blank the week.
   */
  function hold(): void {
    generation++
    onHold = true
    flushing = null
    refreshing = null
    clearTimeout(retryTimer)
  }

  /** Back from `hold` for the same user: send what waits and read the server again. */
  function release(): void {
    if (!onHold) return
    onHold = false
    void refresh()
  }

  /** Stop syncing; the cache and outbox stay, so signing in again carries on. */
  function stop(): void {
    generation++
    onHold = false
    // Replies to the old session are ignored; don't let its pending promises block the next one.
    flushing = null
    refreshing = null
    stopWatch?.()
    stopWatch = null
    clearTimeout(retryTimer)
    clearTimeout(detailsTimer)
    detailsTimer = undefined
    readPending = false
    retryDelay = FIRST_RETRY
    base = null
    revs = {}
    detailRevs = {}
    trackerRevs = {}
    user.value = null
    loaded.value = false
    fresh.value = false
    blank.value = false
    status.value = 'idle'
    pending.value = 0
    unsaved = null
    outboxFailed.value = false
    cacheFailed.value = false
    notice.value = null
    today.value = null
    runs.value = {}
    late = []
    lateRest = []
    reread = false
  }

  /**
   * Delete a user's cache and outbox: signing out on purpose leaves nothing behind. Which groups
   * are open is the device's, but it holds the groups' names, the person's own words.
   */
  function forget(name: string): void {
    removeKey(OPEN_GROUPS_KEY)
    for (const prefix of [
      CACHE_PREFIX,
      OUTBOX_PREFIX,
      RUNS_PREFIX,
      ...OLD_CACHE_PREFIXES,
      ...OLD_OUTBOX_PREFIXES,
    ]) {
      removeKey(prefix + name)
    }
  }

  /**
   * Move a user's cache, outbox and runs to a new name: a kept demo takes its email as its name
   * (F4). What was under the new name goes, since that name had no account until now. Call it
   * with sync stopped, so nothing writes under the old name meanwhile.
   */
  function rename(from: string, to: string): void {
    for (const prefix of [CACHE_PREFIX, OUTBOX_PREFIX, RUNS_PREFIX]) {
      const raw = readKey(prefix + from)
      if (raw === null) removeKey(prefix + to)
      else writeKey(prefix + to, parseJson(raw))
      removeKey(prefix + from)
    }
  }

  /** Another tab changed this user's cache or outbox (a `storage` event). */
  function onStorage(key: string | null): void {
    if (!user.value) return
    if (key === cacheKey()) {
      capture() // queue this tab's own unsent change before the other tab's state replaces it
      const state = normaliseState(parseJson(readKey(cacheKey())))
      // Its pending writes are in the shared outbox, so its state can count as the base. It is
      // newer than any read still in flight here, so that read must not overwrite it. Writing it
      // back would echo: a tab on older code words the cache differently (no `foodPick`), so each
      // tab would rewrite the other's copy forever, undoing marks as they were made.
      if (state) {
        changes++
        adopt(state, false)
      }
    } else if (key === outboxKey()) {
      pending.value = readOutbox().length
    }
  }

  function dismissNotice(): void {
    notice.value = null
  }

  /**
   * The export file of what this device holds, unsynced changes included: every tracker, ended ones
   * too, with its data, and the settings with the daily picks (Settings › Export).
   */
  function exportFile(now = new Date()): ExportFile {
    const { sections, settings } = local()
    // Version 7 holds every row the details store has, by week, cleared ones too.
    const data: Record<string, SectionData> = {}
    for (const [id, { plans, log, counts, rest, days, details: rows }] of Object.entries(
      sections,
    )) {
      data[id] = {
        plans: plans as Plans<Item>,
        log,
        ...withCounts(counts),
        ...withRest(rest && restToMasks(rest)),
        ...withPlanDays(days),
        details: rows,
      }
    }
    return buildExport({
      trackers: trackers.list,
      sections: data,
      settings: { ...settings, ...picks() },
      now,
    })
  }

  return {
    user,
    loaded,
    status,
    pending,
    saveFailed,
    notice,
    fresh,
    blank,
    today,
    runs,
    locked,
    start,
    stop,
    hold,
    release,
    forget,
    rename,
    flush,
    refresh,
    importFile,
    exportFile,
    onStorage,
    dismissNotice,
  }
})

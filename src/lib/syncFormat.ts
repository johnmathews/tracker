import {
  isItemId,
  isMonday,
  isRecord,
  liftNotes,
  normaliseDetailsByWeek,
  normaliseDetailsMap,
  normaliseCounts,
  normaliseLog,
  normalisePlans,
  normaliseRest,
  normaliseRestMasks,
  restFromMasks,
  withCounts,
  withRest,
  type Counts,
  type DetailsMap,
  type Log,
  type Rest,
} from '@/lib/storage'
import { normalisePortableSettings, type KnownSettings } from '@/lib/accountSettings'
import { normalisePlanDaysByWeek, type PlanDaysByWeek, type Plans } from '@/lib/plans'
import { detailsAtWeek, firstWeek } from '@/lib/weekDetails'
import {
  SECTIONS,
  SECTION_NAMES,
  TRACKER_TYPES,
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

/*
 * What this device keeps of an account, and how it is read back: the keys in the browser's storage,
 * their versions, and each older version's words turned into today's (docs/architecture.md §4).
 */
/** The storage format's version: a new format takes the next number (K14), and nothing else here. */
export const VERSION = 12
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
export const OLD_VERSIONS = Array.from({ length: VERSION - 1 }, (_, i) => VERSION - 1 - i)
export const OLD_CACHE_PREFIXES = OLD_VERSIONS.map((v) => `tracker-cache-v${v}:`)
export const OLD_OUTBOX_PREFIXES = OLD_VERSIONS.map((v) => `tracker-outbox-v${v}:`)
/** An earlier name's version. */
export const versionOf = (prefix: string) => Number(/-v(\d+):$/.exec(prefix)![1])
/**
 * What each version brought, by the number that brought it, so the versions after it have it too. A
 * version added later needs no change here to keep what is queued under the one before.
 */
export const SINCE = {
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
export type Revs = Record<string, Record<string, number>>
/** One tracker's items' details' revisions, by item id, then by week Monday. */
export type DetailRevs = Record<string, Record<string, number>>
/**
 * One tracker's part of the cache: its plans, log, counts (K198), rest days (K218) and plans' day
 * values by week (docs/architecture.md §2), each left out while it has none, and items' details by
 * week, the plans' revisions by week, and each details row's by item and week. A cleared week is a
 * row of `{}`, kept with its revision.
 */
export type SectionState = {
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

export function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

/** A revision: a whole number above 0; null for anything else. */
export function revOf(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null
}

export function revsOf(v: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (!isRecord(v)) return out
  for (const [key, raw] of Object.entries(v)) {
    const rev = revOf(raw)
    if (rev !== null) out[key] = rev
  }
  return out
}

/** `v[key]` when `v` is an object that has it as its own; undefined otherwise. */
export function own(v: unknown, key: string): unknown {
  return isRecord(v) && Object.hasOwn(v, key) ? v[key] : undefined
}

/** A tracker without its revision: what the stores hold. */
export function infoOf(t: Tracker): TrackerInfo {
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

/** A tracker from the API, validated as a file's is, with its revision (0 when it has none). */
export function storedTracker(v: unknown, position: number): Tracker | null {
  const info = normaliseTracker(v, position)
  return info && { ...info, rev: revOf(own(v, 'rev')) ?? 0 }
}

/** A list of trackers from the cache or the API: the valid ones, the first of each id. */
export function storedTrackers(v: unknown[]): Tracker[] {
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
export function detailRevsOf(v: unknown): DetailRevs {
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
export type Undated = { week: string; itemNotes?: boolean }

/** `{ days }` when a tracker has any day values, else nothing: a section leaves the key out. */
export function withDays(days: PlanDaysByWeek | undefined): { days?: PlanDaysByWeek } {
  return days && Object.keys(days).length ? { days } : {}
}

/**
 * One tracker's part of a state, validated with the stored data's rules for its kind, `kind`: each
 * week's day values are read against that week's own plan (`normalisePlanDaysByWeek`). `undated`
 * reads a format from before details had weeks, which had no day values either.
 */
export function sectionState(v: unknown, kind: TrackerTypeId, undated?: Undated): SectionState {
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
export function readState(v: unknown, undated?: Undated): SyncState | null {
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
export function knownSettings(v: Record<string, unknown>): KnownSettings {
  const { goals, limits, ...rest } = normalisePortableSettings(v)
  return {
    ...rest,
    ...(typeof v.goals === 'string' ? { goals } : {}),
    ...(typeof v.limits === 'string' ? { limits } : {}),
  }
}

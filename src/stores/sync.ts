import { computed, ref, toRaw, watch, type ComputedRef, type WatchStopHandle } from 'vue'
import { defineStore } from 'pinia'
import { request, type ApiError } from '@/lib/api'
import {
  isDetailsId,
  isMonday,
  isRecord,
  normaliseDetails,
  normalisePlans,
  parseJson,
  restToMasks,
  withCounts,
  withRest,
  readKey,
  removeKey,
  writeKey,
  type DetailsMap,
  OPEN_GROUPS_KEY,
} from '@/lib/storage'
import type { KnownSettings } from '@/lib/accountSettings'
import { normalisePlanDays, withPlanDays, type Plans } from '@/lib/plans'
import { sameDetails } from '@/lib/weekDetails'
import { addDays, dateKey } from '@/lib/dates'
import { offerFrom, orderFrom, type OrderOffer, type ProgrammeOrder } from '@/lib/programmeOrder'
import { dayText, runsFromState, type RunSummary } from '@/lib/programmes'
import { fingerprint } from '@/lib/fingerprint'
import { TRACKER_TYPES, logMeasureOf, type Item } from '@/lib/trackerTypes'
import { normaliseTracker, type TrackerInfo } from '@/lib/trackers'
import {
  EXPORT_FORMAT,
  EXPORT_VERSION,
  buildExport,
  type ExportData,
  type ExportFile,
  type SectionData,
} from '@/lib/transfer'
import { useDetailsStore } from '@/stores/details'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore, type TrackerData } from '@/stores/trackers'
import {
  CACHE_PREFIX,
  OUTBOX_PREFIX,
  RUNS_PREFIX,
  OLD_CACHE_PREFIXES,
  OLD_OUTBOX_PREFIXES,
  type Revs,
  type DetailRevs,
  type SectionState,
  type SyncState,
  clone,
  revOf,
  own,
  infoOf,
  storedTracker,
  withDays,
  normaliseState,
  stateFromApi,
} from '@/lib/syncFormat'
import {
  type Queued,
  type QueuedOf,
  type Tracked,
  type Snapshot,
  unhandled,
  opKey,
  patchPrint,
  diff,
  detailsKey,
  withPins,
} from '@/lib/syncOps'
import {
  CONFLICT_NOTICE,
  DETAILS_CONFLICT_NOTICE,
  TRACKER_CONFLICT_NOTICE,
  QUOTA_NOTICE,
  TRACKER_FULL_NOTICE,
  REFUSED_NOTICE,
  programmeNotice,
  lateNotice,
  lateRestNotice,
} from '@/lib/syncNotices'
import { createOutbox } from '@/lib/outbox'
import { moveOldKeys } from '@/lib/syncUpgrade'

/**
 * Keeps the stores and the API in step (docs/architecture.md §7).
 *
 * The stores change state optimistically. A watcher sees each change, and `capture` compares the
 * stores with `base`, the last state the server is known to hold, and turns each difference into an
 * operation in a persisted outbox. Operations go out one at a time, in order. Reads replace local state only when nothing
 * is waiting to go out, so a refresh can never undo an edit that hasn't reached the server yet.
 */

// The names the rest of the app and the tests read from here.
export {
  CACHE_PREFIX,
  OUTBOX_PREFIX,
  RUNS_PREFIX,
  OLD_CACHE_PREFIXES,
  OLD_OUTBOX_PREFIXES,
  type SyncState,
  normaliseState,
  stateFromApi,
  legacyState,
} from '@/lib/syncFormat'
export { type Op, diff, withPins } from '@/lib/syncOps'
export {
  CONFLICT_NOTICE,
  DETAILS_CONFLICT_NOTICE,
  TRACKER_CONFLICT_NOTICE,
  QUOTA_NOTICE,
  TRACKER_FULL_NOTICE,
  REFUSED_NOTICE,
  programmeNotice,
  lateNotice,
  lateRestNotice,
} from '@/lib/syncNotices'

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
  /** Whether the file's order of the programmes came in, only when it has one. */
  order?: boolean
}
export type ImportOutcome =
  | { ok: true; added: ImportAdded }
  | { ok: false; code: 'offline' | 'server' | 'auth' | 'quota' | 'too-large' | 'error' }

const FIRST_RETRY = 5_000
const MAX_RETRY = 60_000
/**
 * How long a details operation waits after its item's last change before it is sent. Notes save as
 * you type (ItemPage card): queued at once, an edit survives a reload, and waiting for the typing
 * to pause sends one write rather than one per key.
 */
export const DETAILS_DELAY = 1_000
/** How long after the last mark sent the order is read again: a session's marks come together. */
export const ORDER_DELAY = 1_000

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
  const cacheFailed = ref(false)
  /** True while a change waiting to be sent would be lost by closing the page. */
  const saveFailed = computed(() => outbox.failed.value || cacheFailed.value)
  const notice = ref<string | null>(null)
  /** True once this session has read the account from the server, not only from the cache. */
  const fresh = ref(false)
  /** The good reads of the state so far, those that brought nothing new included: the server
   *  answers, so what couldn't be read from it is worth asking for again. */
  const reads = ref(0)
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
  /** The order of the programmes, as the server last worked it out; null for none. */
  const order = ref<ProgrammeOrder | null>(null)
  /** An order to start from, for an account with programmes and none. */
  const orderOffer = ref<OrderOffer | null>(null)

  let base: Snapshot | null = null
  /**
   * The server's answer the stores and the cache hold, as text; null once anything here has changed
   * since, so the next read is taken whatever it says.
   */
  let shown: string | null = null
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
  /** Running while the order waits to be read again after a mark (ORDER_DELAY). */
  let orderTimer: ReturnType<typeof setTimeout> | undefined
  /** The writes sent that may have moved the order, and how many of them the last read had. */
  let orderWrites = 0
  let orderRead = 0
  /** Bumped when a saved order is taken, so a read from before it doesn't bring the old one back. */
  let orderSaves = 0
  /** Bumped on every local change, so a read that raced one is discarded. */
  let changes = 0
  /** True while `adopt` replaces the stores' state, which is not a local change. */
  let adopting = false
  let authLost: (() => void) | null = null

  const cacheKey = () => CACHE_PREFIX + user.value
  const outboxKey = () => OUTBOX_PREFIX + user.value
  const outbox = createOutbox(outboxKey)
  const { pending } = outbox
  const runsKey = () => RUNS_PREFIX + user.value

  /**
   * Take the server's today, runs and order from its state or this device's copy of them, and tell
   * the trackers store which trackers are programmes.
   */
  function adoptRuns(from: unknown) {
    const read = runsFromState(from)
    today.value = read.today
    runs.value = read.runs
    order.value = orderFrom(isRecord(from) ? from.order : null)
    orderOffer.value = offerFrom(isRecord(from) ? from.orderOffer : null)
    trackers.setProgrammes(Object.keys(read.runs))
  }

  /** Keep them for the next start; an account with none keeps nothing. */
  function keepRuns() {
    if (today.value === null && !Object.keys(runs.value).length) return removeKey(runsKey())
    writeKey(runsKey(), {
      today: today.value,
      runs: runs.value,
      ...(order.value && { order: order.value }),
      ...(orderOffer.value && { orderOffer: orderOffer.value }),
    })
  }

  /** Take an order the server just sent: a save's, or the newer one a save met. */
  function takeOrder(v: unknown): void {
    const taken = orderFrom(v)
    if (!taken) return
    orderSaves++
    shown = null
    order.value = taken
    orderOffer.value = null
    keepRuns()
  }

  /**
   * The server works the order out from the marks, rest days and recommended days it has, so a
   * programme's write sent to it may have moved the order, or its offer: read it again once the
   * marking pauses.
   */
  function orderMayMove(op: Queued): boolean {
    return (
      (order.value !== null || orderOffer.value !== null) &&
      (op.kind === 'tick' || op.kind === 'rest' || op.kind === 'details') &&
      Object.hasOwn(runs.value, op.section)
    )
  }

  function readOrderSoon(): void {
    orderWrites++
    clearTimeout(orderTimer)
    orderTimer = setTimeout(() => {
      orderTimer = undefined
      void settleOrder()
    }, ORDER_DELAY)
  }

  /** Read the order now when a write may have moved it. A read that began before the write hasn't
   * got it, so once that one is in, there is another. */
  async function settleOrder(): Promise<void> {
    const gen = generation
    if (orderRead !== orderWrites) await refreshing
    if (gen === generation && orderRead !== orderWrites) await refresh()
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

  /** The settings to cache, or null while the user has none of their own. */
  function savedSettings(): KnownSettings | null {
    const settings = planner.savedSettings()
    return settings && { ...settings, ...picks() }
  }

  /**
   * What the stores hold, as their own objects: to compare or write at once, never to keep or
   * change. Read past Vue's proxies, which make reading a whole account several times slower.
   */
  function current(): Snapshot {
    const list = toRaw(trackers.list).map((t) => toRaw(t))
    const data = toRaw(trackers.data)
    const docs = toRaw(details.docs)
    const sections: Record<string, Tracked> = {}
    for (const id of new Set([
      ...list.map((t) => t.id),
      ...Object.keys(data),
      ...Object.keys(docs),
    ])) {
      const { plans, log, counts, rest, days } = toRaw(data[id]) ?? { plans: {}, log: {} }
      sections[id] = {
        plans,
        log,
        ...withCounts(counts),
        ...withRest(rest),
        ...withDays(days),
        details: Object.hasOwn(docs, id) ? docs[id]! : {},
      }
    }
    return {
      trackers: Object.fromEntries(list.map((t) => [t.id, t])),
      sections,
      settings: planner.portableSettings(),
    }
  }

  /**
   * What the stores hold, as texts to watch. Each tracker has one of its own, so a mark reads
   * again the one tracker it is on, not years of all the others.
   */
  function contents(): () => string[] {
    const texts = new Map<string, ComputedRef<string>>()
    const rest = computed(() => JSON.stringify([trackers.list, planner.portableSettings()]))
    return () => {
      const ids = new Set([...Object.keys(trackers.data), ...Object.keys(details.docs)])
      for (const id of ids) {
        if (texts.has(id)) continue
        texts.set(
          id,
          computed(() => JSON.stringify([trackers.data[id], details.docs[id]])),
        )
      }
      return [rest.value, ...[...ids].map((id) => texts.get(id)!.value)]
    }
  }

  function persistCache(): void {
    shown = null
    const now = current()
    const sections: Record<string, SectionState> = {}
    for (const [id, section] of Object.entries(now.sections)) {
      sections[id] = {
        ...(section as SectionState),
        revs: revs[id] ?? {},
        detailRevs: detailRevs[id] ?? {},
      }
    }
    const cache: SyncState = {
      trackers: Object.values(now.trackers).map((t) => ({ ...t, rev: trackerRevs[t.id] ?? 0 })),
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
    shown = null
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
    base = clone(current())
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
    const now = current()
    const ops = withPins(diff(base, now), details.takeEdits())
    if (!ops.length) return
    changes++
    const touched = new Set(ops.map((op) => (op.kind === 'settings' ? '' : op.section)))
    base = {
      trackers: clone(now.trackers),
      sections: Object.fromEntries(
        Object.entries(now.sections).map(([id, section]) => [
          id,
          touched.has(id) || !Object.hasOwn(base!.sections, id)
            ? clone(section)
            : base!.sections[id]!,
        ]),
      ),
      settings: clone(now.settings),
    }
    persistCache()
    outbox.enqueue(ops)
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
        if (gen === generation && readPending && !outbox.read().length) void refresh()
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
    outbox.noteSent(
      op,
      fingerprint(readPlan(section, week, plans[week]!, trackers.daysOf(section, week))),
    )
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
    outbox.noteSent(op, fingerprint(normaliseDetails(rows[week]) ?? {}))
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
    const queued = new Set(outbox.read().map((q) => opKey(q)))
    if (!isRecord(reply) || !Object.hasOwn(reply, 'pins')) {
      const own = local.filter((w) => !queued.has(detailsKey(section, item, w)))
      outbox.enqueue(own.map((w) => ({ kind: 'details', section, item, week: w })))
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
    // Your limits (K107) and the picks (`PICKS`) the same way. The daily picks never go:
    // they are the `exercise` and `diet` trackers' targets, a change to one is a tracker write of
    // its own, and the API keeps the setting in step (K123). This tab's copy may be older than a
    // target set on another device or by Claude, and sent here it would replace that one.
    const res = await call('PUT', '/settings', {
      ...planner.portableSettings(),
      itemSections: planner.itemSections,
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
    outbox.noteSent(op, patchPrint(mine))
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
   * (`POST /api/trackers/{id}/end`). The server keeps an earlier end, and so does this device. For
   * a programme removed with an earlier week on screen it answers a later one, this week (K510):
   * this device takes that, or it would send its own again with every save.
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
    const end =
      mine?.endWeek === week ? theirs.endWeek : earlier(mine?.endWeek ?? null, theirs.endWeek)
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
      outbox.write(
        outbox
          .read()
          .filter((q) => q.id === op.id || !('section' in q) || q.section !== op.section),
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
        const op = outbox.read().find((q) => !(held && q.kind === 'details'))
        if (!op || gen !== generation) break
        status.value = 'syncing'
        const outcome = await send(op, gen)
        if (gen !== generation || outcome === 'stop') return
        if (outcome === 'done') {
          outbox.dequeue(op)
          if (orderMayMove(op)) readOrderSoon()
        }
        retryDelay = FIRST_RETRY
        // A new revision, or the server's copy after a conflict, belongs in the cache. A mark, the
        // settings and a rest day bring neither.
        if (op.kind !== 'tick' && op.kind !== 'settings' && op.kind !== 'rest') persistCache()
      }
      if (gen === generation) status.value = 'idle'
    })().finally(() => {
      // A send from before `stop` or `hold` ends here too: what follows is the next one's.
      if (gen !== generation) return
      flushing = null
      late = []
      lateRest = []
      // A refusal undid a change here, or this device's pins were stale: the server's state
      // shows what it kept.
      if (reread) {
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
      if (outbox.read().length) {
        readPending = true
        return
      }
      readPending = false
      // This read shows the order after everything sent so far.
      clearTimeout(orderTimer)
      orderTimer = undefined
      const before = changes
      const savesBefore = orderSaves
      const writesBefore = orderWrites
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
      reads.value++
      orderRead = writesBefore
      // Most reads bring the answer already on show. Taking it again would redraw the
      // page and compare the whole account for nothing, once a minute.
      const answer = JSON.stringify(res.data)
      if (answer === shown) {
        capture()
        return
      }
      // The server's today and the runs are its own, whatever this device has queued.
      const saved = orderSaves === savesBefore ? null : order.value
      adoptRuns(res.data)
      // An order saved while the read was in flight is newer than the reply's.
      if (saved) [order.value, orderOffer.value] = [saved, null]
      keepRuns()
      const state = stateFromApi(res.data, planner.currentWeekKey)
      blank.value = state !== null && state.settings === null
      // A change made while the read was in flight is newer than the reply: keep it.
      capture()
      if (changes !== before || outbox.read().length) return
      if (state) {
        adopt(state)
        if (!cacheFailed.value && !saved) shown = answer
      }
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
      if (gen === generation) refreshing = null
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
    if (outbox.read().length) {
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
      ...(data.order ? { order: data.order } : {}),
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

  /** Begin syncing for `name`: show the cache at once, then send and read in the background. */
  function start(name: string, onAuthLost: () => void): void {
    stop()
    generation++
    user.value = name
    authLost = onAuthLost
    moveOldKeys({ name, week: planner.currentWeekKey, cacheKey: cacheKey(), outbox })
    const cached = normaliseState(parseJson(readKey(cacheKey())))
    if (cached) adopt(cached)
    adoptRuns(parseJson(readKey(runsKey())))
    outbox.count()
    stopWatch = watch(contents(), capture)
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
    clearTimeout(orderTimer)
    orderTimer = undefined
    orderRead = orderWrites
    readPending = false
    retryDelay = FIRST_RETRY
    base = null
    shown = null
    revs = {}
    detailRevs = {}
    trackerRevs = {}
    user.value = null
    loaded.value = false
    fresh.value = false
    blank.value = false
    status.value = 'idle'
    outbox.reset()
    cacheFailed.value = false
    notice.value = null
    today.value = null
    runs.value = {}
    order.value = null
    orderOffer.value = null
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
    if (key === null) shown = null // storage cleared: the next read writes the cache again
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
      outbox.count()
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
    const { sections, settings } = clone(current())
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
      settings: { goals: '', limits: '', ...settings, ...picks() },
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
    reads,
    blank,
    today,
    runs,
    order,
    orderOffer,
    takeOrder,
    settleOrder,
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

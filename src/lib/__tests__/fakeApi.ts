/**
 * An in-memory stand-in for the API (docs/api.md), installed as `fetch` in tests. It keeps the
 * rules the client depends on: the account's trackers (K123) with their revisions, creates sent
 * again and ends; plan and details revisions with 409s, identical writes on a stale revision
 * succeeding, single-day ticks, settings, sessions, invite links, with `mail` on email
 * confirmation and reset requests, and with `ask` on Ask's questions, caps and conversation
 * history (§3.2). Controls let a test go offline, fail a request, hold replies back to provoke
 * races, and script or drive an answer's stream. It also keeps personal tokens, connected apps and
 * pending OAuth requests (Settings › Connections and the consent screen), and each tracker's rest
 * days (K218).
 */
import {
  normaliseDetails,
  normaliseFood,
  type Food,
  isRecord,
  withCounts,
  withRest,
  type Conversation,
  type Days,
  type ItemDetails,
} from '@/lib/storage'
import {
  normaliseGoals,
  normaliseLimits,
  isRestColour,
  isRestLook,
  isWeekTitle,
  isGroupLayout,
  isTodayWidth,
  isSectionLook,
  isTextSize,
  isWheelClicks,
  isRecommendedColour,
  isTodayBorder,
  isWeekView,
  normalisePortableSettings,
  type PortableSettings,
} from '@/lib/accountSettings'
import { EXPORT_FORMAT, EXPORT_VERSION, mergeSummary, parseExport } from '@/lib/transfer'
import { addDays, dateKey, mondayOf } from '@/lib/dates'
import { isPressAnimation } from '@/lib/pressAnimation'
import {
  dayItems,
  detailsSource,
  normalisePlanDays,
  planSource,
  withPlanDays,
  type PlanDays,
  type PlanDaysByWeek,
} from '@/lib/plans'
import { countedSets, isRecoveryItem } from '@/lib/tracker'
import {
  TRACKER_TYPES,
  isTrackerKind,
  type Item,
  type Section,
  type TrackerTypeId,
} from '@/lib/trackerTypes'
import {
  MAX_TRACKERS,
  firstTrackers,
  inOrder,
  isTrackerColour,
  isTrackerId,
  nextPosition,
  normaliseTrackerName,
  type Tracker,
  type TrackerInfo,
} from '@/lib/trackers'

/**
 * The account's conversations as they are, then the file's whose id isn't among them, in the
 * file's order and the first of each id: an import never changes a conversation it has. Returns
 * new objects; neither argument changes. As the API's `merge_conversations`, held to it by
 * `fixtures/transfer/merge-conversations.json`.
 */
export function mergeConversations(
  existing: Conversation[],
  incoming: Conversation[],
): Conversation[] {
  const out = structuredClone(existing)
  const seen = new Set(existing.map((c) => c.id))
  for (const conversation of incoming) {
    if (seen.has(conversation.id)) continue
    seen.add(conversation.id)
    out.push(structuredClone(conversation))
  }
  return out
}

/**
 * Saved settings win; the file's apply only where none are saved (`existing` null). The
 * exceptions are My goals and Your limits: the file's fill saved ones that are empty, and never
 * replace ones that aren't (F17, K107). As the API's `merge_settings`,
 * held to it by `fixtures/transfer/merge-settings.json`.
 */
export function mergeSettings(
  existing: PortableSettings | null,
  incoming: PortableSettings | null,
): PortableSettings | null {
  if (!existing) return incoming
  let merged = existing
  if (!existing.goals && incoming?.goals) merged = { ...merged, goals: incoming.goals }
  if (!existing.limits && incoming?.limits) merged = { ...merged, limits: incoming.limits }
  return merged
}

/** A week's plan: its items, its day values when it has any (docs/api.md §3), and its revision. */
type Plan = { items: unknown[]; days?: PlanDays; rev: number }
/** A map per tracker id: the first three are always there, any other once it has been used. */
type ByTracker<T> = Record<Section, T> & Partial<Record<string, T>>
/** One week's row of an item's details: `{}` once cleared, which still holds its revision. */
type Details = { doc: ItemDetails; rev: number }
/** An item's rows by week Monday, as the API's `item_details` keeps them. */
type DetailRows = Record<string, Details>
type Settings = PortableSettings

export type Account = {
  password: string
  /** The account's trackers, ended ones included; the first three as migration 16 makes them. */
  trackers: Tracker[]
  plans: ByTracker<Record<string, Plan>>
  /** Each tracker's items' details by item id, then by week Monday. */
  details: ByTracker<Record<string, DetailRows>>
  /** Week → item → a 7-bit mask of its marked days, Monday in bit 0, as the API's `days`. */
  ticks: ByTracker<Record<string, Record<string, number>>>
  /** The marked days that are partial, and those missed, as the API's `partial` and `missed`. */
  partial: ByTracker<Record<string, Record<string, number>>>
  missed: ByTracker<Record<string, Record<string, number>>>
  /** The marked days drawn solid, and those hatched, as the API's `solid` and `hatch`. */
  solid: ByTracker<Record<string, Record<string, number>>>
  hatch: ByTracker<Record<string, Record<string, number>>>
  /** Week → item → the sets counted on each day (K198), as the API's `day_sets`; 0 for none. */
  counts: ByTracker<Record<string, Record<string, number[]>>>
  /** Tracker → week → a 7-bit mask of its rest days (K218), Monday in bit 0, as `rest_days`. */
  rest: Record<string, Record<string, number>>
  settings: Settings | null
  /** Ask's history, the one updated last first, as `GET /api/ask/conversations` lists it. */
  conversations: Conversation[]
  /** Personal tokens, newest first, and the apps connected by OAuth (Settings › Connections). */
  tokens: FakeToken[]
  connections: FakeConnection[]
}

/** A personal token as `GET /api/tokens` lists it; the fake also keeps its plaintext. */
export type FakeToken = {
  name: string
  prefix: string
  scope: 'read' | 'write'
  createdAt: number
  lastUsedAt: number | null
}

/** An app connected by OAuth, as `GET /api/connections` lists it. */
export type FakeConnection = {
  id: string
  clientName: string
  clientHost: string
  scope: 'read' | 'write'
  createdAt: number
  lastUsedAt: number | null
  expiresAt: number
  isNew: boolean
}

/** A pending OAuth request, waiting on the consent screen (`#/connect/<id>`). */
export type FakeRequest = {
  clientName: string
  clientHost: string
  redirectHost: string
  scope: string | null
  expiresAt: number
  redirectUri: string
  state: string
}

export const PASSWORD = 'correct horse battery'

/** One server-sent event, as the API frames it (docs/api.md §3.2). */
export function sse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
}

/** The answer a question gets unless a test scripts another. */
export const ANSWER = 'Three of four this week.'

/** A stream a test writes to by hand: frames arrive when it pushes them. */
export type StreamControl = {
  push: (text: string) => void
  end: () => void
  /** The connection drops: the reader's next read fails. */
  fail: () => void
  /** True once the client cancelled its reader (Stop, a timeout, or a finished answer). */
  cancelled: () => boolean
}

const encoder = new TextEncoder()

function eventStream(body: ReadableStream<Uint8Array>): Response {
  return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
}

function chunks(texts: string[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(c) {
      for (const t of texts) c.enqueue(encoder.encode(t))
      c.close()
    },
  })
}

function emptyAccount(password: string): Account {
  return {
    password,
    trackers: firstTrackers(null).map((t) => ({ ...t, rev: 1 })),
    plans: { exercise: {}, cardio: {}, diet: {} },
    details: { exercise: {}, cardio: {}, diet: {} },
    ticks: { exercise: {}, cardio: {}, diet: {} },
    partial: { exercise: {}, cardio: {}, diet: {} },
    missed: { exercise: {}, cardio: {}, diet: {} },
    solid: { exercise: {}, cardio: {}, diet: {} },
    hatch: { exercise: {}, cardio: {}, diet: {} },
    counts: { exercise: {}, cardio: {}, diet: {} },
    rest: {},
    settings: null,
    conversations: [],
    tokens: [],
    connections: [],
  }
}

const bitOf = (mask: number | undefined, i: number) => (((mask ?? 0) >> i) & 1) === 1

/** A tracker's map in one of the account's tables, created on first use. */
function mapOf<T>(table: ByTracker<Record<string, T>>, s: string): Record<string, T> {
  return (table[s] ??= {})
}

/** An item's seven marks from the three masks, as the API reads them back. */
function marksOf(a: Account, s: string, week: string, id: string): Days {
  return Array.from({ length: 7 }, (_, i): Days[number] => {
    if (!bitOf(a.ticks[s]?.[week]?.[id], i)) return null
    const kind = bitOf(a.partial[s]?.[week]?.[id], i)
      ? 'partial'
      : bitOf(a.missed[s]?.[week]?.[id], i)
        ? 'missed'
        : 'great'
    if (bitOf(a.solid[s]?.[week]?.[id], i)) return `${kind}-solid`
    return bitOf(a.hatch[s]?.[week]?.[id], i) ? `${kind}-hatch` : kind
  })
}

/** Set an item's day in every mask, as the API stores a mark (`days_to_masks`). */
function setMark(a: Account, s: string, week: string, id: string, day: number, mark: unknown) {
  const bit = 1 << day
  const m = typeof mark === 'string' ? mark : ''
  setBit(mapOf(a.ticks, s), week, id, bit, mark != null)
  setBit(mapOf(a.partial, s), week, id, bit, m.startsWith('partial'))
  setBit(mapOf(a.missed, s), week, id, bit, m.startsWith('missed'))
  setBit(mapOf(a.solid, s), week, id, bit, m.endsWith('-solid'))
  setBit(mapOf(a.hatch, s), week, id, bit, m.endsWith('-hatch'))
}

/**
 * Set an item's day's count (K198), as the API stores `sets`: a whole number from 1 to 20 on a
 * marked day; anything else, or no mark, clears it.
 */
function setCount(a: Account, s: string, week: string, id: string, day: number, sets: unknown) {
  const ok = Number.isInteger(sets) && (sets as number) >= 1 && (sets as number) <= 20
  const n = ok && bitOf(a.ticks[s]?.[week]?.[id], day) ? (sets as number) : 0
  const weeks = mapOf(a.counts, s)
  const row = (weeks[week] ??= {})[id] ?? Array<number>(7).fill(0)
  row[day] = n
  if (row.some((c) => c > 0)) weeks[week]![id] = row
  else delete weeks[week]![id]
  if (!Object.keys(weeks[week]!).length) delete weeks[week]
}

/**
 * Whether a day keeps its count, as the API's `keeps_count`: the item counts sets on that day in
 * the plan the week shows, its own or the latest before it, and a run keeps 1 to 4.
 */
function keepsCount(
  a: Account,
  s: string,
  week: string,
  id: string,
  day: number,
  sets: unknown,
): boolean {
  const kind = a.trackers.find((t) => t.id === s)!.kind
  const plans = a.plans[s] ?? {}
  const weeks = Object.fromEntries(Object.keys(plans).map((w) => [w, []]))
  const source = planSource(weeks, week)
  const plan = source === null ? undefined : plans[source]
  if (!plan) return false
  const days = source === week ? (plan.days ?? {}) : {}
  const item = dayItems(plan.items as Item[], days, day).find((it) => it.id === id)
  if (!countedSets(kind, item)) return false
  return !isRecoveryItem(item!) || (typeof sets === 'number' && sets <= 4)
}

/** Whether `v` is a real Monday as `YYYY-MM-DD`, as the API's `monday_key` checks a week. */
function isMonday(v: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  if (!m) return false
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12)
  return dateKey(d) === v && d.getDay() === 1
}

/** The document `week` shows of an item: its source row's (`detailsSource`), or null. */
function shownIn(rows: DetailRows, week: string): ItemDetails | null {
  const docs = Object.fromEntries(Object.entries(rows).map(([w, d]) => [w, d.doc]))
  const source = detailsSource(docs, week)
  return source === null ? null : docs[source]!
}

/** The Monday `weeks` weeks from `week`'s, by the calendar. */
function weeksFrom(week: string, weeks: number): string {
  const [y, m, d] = week.split('-').map(Number)
  return dateKey(addDays(new Date(y!, m! - 1, d!, 12), weeks * 7))
}

/**
 * The pins an edit of `week` writes, as the API's `_pin_neighbours` (JOH-9): the week before when
 * no row is earlier, and the week after when `week` is before `current` and that week has no row,
 * each with what it showed (`{}` for none). Written into `rows` at rev 1; the pins, by week.
 */
function pinNeighbours(
  rows: DetailRows,
  week: string,
  current: string,
): Record<string, { details: ItemDetails; rev: number }> {
  const weeks: string[] = []
  if (Object.keys(rows).every((w) => w >= week)) weeks.push(weeksFrom(week, -1))
  const after = weeksFrom(week, 1)
  if (week < current && !(after in rows)) weeks.push(after)
  const shown = weeks.map((w) => [w, shownIn(rows, w) ?? {}] as const)
  const pins: Record<string, { details: ItemDetails; rev: number }> = {}
  for (const [w, doc] of shown) {
    rows[w] = { doc: { ...doc }, rev: 1 }
    pins[w] = { details: { ...doc }, rev: 1 }
  }
  return pins
}

/** The Monday of the week a `YYYY-MM-DD` date falls in, or of today's week; null for a bad date. */
function mondayKey(v: unknown): string | null {
  if (v === undefined || v === null) return dateKey(mondayOf(new Date()))
  const m = typeof v === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : null
  return m ? dateKey(mondayOf(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])))) : null
}

/** A tracker without its revision, as an export carries it. */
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

/** Set one mask's bit, creating the week on first use. */
function setBit(
  masks: Record<string, Record<string, number>>,
  week: string,
  id: string,
  bit: number,
  on: boolean,
): void {
  const w = (masks[week] ??= {})
  w[id] = on ? (w[id] ?? 0) | bit : (w[id] ?? 0) & ~bit
}

/**
 * A plan write's items as the API stores them (K427): a food or a habit with no `measure` key, from
 * an older tab, keeps the saved item's measure, target for a day and unit; `yes` stores none.
 */
function withKeptMeasures(
  kind: TrackerTypeId,
  items: object[],
  saved: readonly object[] | null | undefined,
): object[] {
  if (TRACKER_TYPES[kind].plan !== 'food') return items
  return items.map((it) => {
    const old = saved?.find((o) => (o as { id: string }).id === (it as { id: string }).id)
    const { measure, perDay, unit } = (old ?? {}) as Partial<Food>
    return normaliseFood(Object.hasOwn(it, 'measure') ? it : { ...it, measure, perDay, unit }) ?? it
  })
}

export class FakeApi {
  accounts = new Map<string, Account>()
  /** The user the browser's cookie belongs to, or null. */
  signedIn: string | null = null
  links = new Map<string, { kind: 'invite' | 'reset'; username: string }>()
  /** Whether the API sends email; off, as on a planner without a Resend key. */
  mail = false
  /** Email accounts whose address is confirmed. */
  confirmed = new Set<string>()
  /** Accounts with the admin flag (shared library spec §3): `admin: true`, else no field. */
  admins = new Set<string>()
  /** Guest accounts (the visitor demo): name → when it ends, in epoch seconds. */
  guests = new Map<string, number>()
  /** Whether the API makes guest accounts (`demo` in `/auth/options`; off at `MAX_GUESTS` 0). */
  demo = true
  /** Live confirmation links: token → username. */
  confirmLinks = new Map<string, string>()
  /** Every address a reset link was asked for, sent or not. */
  forgotten: string[] = []
  offline = false
  /**
   * Whether a details write's `pin` has the server write its pins (JOH-9); false answers as an
   * API from before that: no pins written, and no `pins` in the reply.
   */
  serverPins = true
  /** Whether Ask is on (an Anthropic key on the server); off, as on a planner without one. */
  ask = false
  /** Questions left today, and the per-account cap, as `GET /api/ask` says them. */
  askRemaining = 30
  askLimit = 30
  /** Seconds until a question is free again, sent with 429 `too-many`. */
  askRetryAfter = 3600
  /** Pending OAuth requests by id, as `/api/oauth/authorize` leaves them. */
  oauthRequests = new Map<string, FakeRequest>()
  /** The most personal tokens and live connections one account may hold (D6). */
  maxTokens = 20
  maxConnections = 10
  private askScripts: (string[] | ReadableStream<Uint8Array>)[] = []
  private ids = 0
  calls: { method: string; path: string; body: unknown; expectedUser?: string }[] = []
  private failures: { method: string; path: string; status: number; body?: unknown }[] = []
  private held: (() => void)[] | null = null
  private stalled: { method: string; path: string }[] = []
  private lost: { method: string; path: string }[] = []
  private delayed: { method: string; path: string; until: Promise<void> }[] = []
  /** Whether the request being routed said it was JSON, as the API's REST guard requires. */
  private json = false

  addUser(name: string, password = PASSWORD): Account {
    const account = emptyAccount(password)
    this.accounts.set(name, account)
    return account
  }

  /** The next matching request gets this reply instead. `path` matches as a prefix. */
  failNext(method: string, path: string, status: number, body?: unknown): void {
    this.failures.push({ method, path, status, body })
  }

  /** Matching requests never get a reply, like a read lost in a dead connection. */
  stall(method: string, path: string): void {
    this.stalled.push({ method, path })
  }

  /** Hold the next matching request's reply until the returned function is called. */
  holdNext(method: string, path: string): () => void {
    let go = () => {}
    const until = new Promise<void>((resolve) => (go = resolve))
    this.delayed.push({ method, path, until })
    return go
  }

  /** The next matching request is carried out, but its reply is lost: the app sees no answer. */
  loseNext(method: string, path: string): void {
    this.lost.push({ method, path })
  }

  /** Hold every reply until the returned function is called. */
  hold(): () => void {
    this.held = []
    return () => {
      const waiting = this.held ?? []
      this.held = null
      for (const go of waiting) go()
    }
  }

  /**
   * The next question is answered with these frames, as they are, and changes nothing on the
   * server beyond the claimed question: the test's frames are the whole answer.
   */
  answerNext(frames: string[]): void {
    this.askScripts.push(frames)
  }

  /** The next question's stream stays open, and the test writes to it by hand. */
  streamNext(): StreamControl {
    let ctl!: ReadableStreamDefaultController<Uint8Array>
    let cancelled = false
    this.askScripts.push(
      new ReadableStream<Uint8Array>({
        start(c) {
          ctl = c
        },
        cancel() {
          cancelled = true
        },
      }),
    )
    return {
      push: (text) => ctl.enqueue(encoder.encode(text)),
      end: () => ctl.close(),
      fail: () => ctl.error(new TypeError('network error')),
      cancelled: () => cancelled,
    }
  }

  /** A conversation as the API keeps it, added to `name`'s history at the top. */
  addConversation(name: string, c: Partial<Conversation> & { id: string }): Conversation {
    const conversation: Conversation = {
      title: c.turns?.[0]?.question ?? 'A question',
      createdAt: 1_700_000_000,
      updatedAt: 1_700_000_000,
      turns: [],
      ...c,
    }
    this.accounts.get(name)!.conversations.unshift(conversation)
    return conversation
  }

  /** A pending request from claude.ai, as the consent screen reads it, with these changes. */
  addRequest(id: string, r: Partial<FakeRequest> = {}): FakeRequest {
    const request: FakeRequest = {
      clientName: 'Claude',
      clientHost: 'claude.ai',
      redirectHost: 'claude.ai',
      scope: null,
      expiresAt: Math.floor(Date.now() / 1000) + 600,
      redirectUri: 'https://claude.ai/api/mcp/auth_callback',
      state: 'st',
      ...r,
    }
    this.oauthRequests.set(id, request)
    return request
  }

  /** The calls made, as `METHOD /path`, optionally only those starting with a prefix. */
  paths(prefix = ''): string[] {
    return this.calls.map((c) => `${c.method} ${c.path}`).filter((p) => p.includes(prefix))
  }

  /**
   * One tracker's data as the state words it: plans, log and revisions, its details by item and
   * week (`{}` rows kept) and theirs, and, for older tabs, `details` and `detailRevs` as the
   * current week shows them (D8).
   */
  private section(a: Account, s: string) {
    const week = dateKey(mondayOf(new Date()))
    const rows = Object.entries(a.details[s] ?? {})
    return {
      plans: Object.fromEntries(Object.entries(a.plans[s] ?? {}).map(([w, p]) => [w, p.items])),
      log: Object.fromEntries(
        Object.entries(a.ticks[s] ?? {}).map(([w, items]) => [
          w,
          Object.fromEntries(Object.keys(items).map((id) => [id, marksOf(a, s, w, id)])),
        ]),
      ),
      // As the API: an item showing none, or a cleared document, is left out of `details`, but
      // keeps the current week's own revision (0 with no row there).
      details: Object.fromEntries(
        rows.flatMap(([id, byWeek]) => {
          const doc = shownIn(byWeek, week)
          return doc && Object.keys(doc).length ? [[id, doc]] : []
        }),
      ),
      // As the API: the counts only when there are any (K198).
      ...withCounts(structuredClone(a.counts[s] ?? {})),
      // As the API's state: the rest days by week (K218), `{}` when none.
      rest: { ...a.rest[s] },
      revs: Object.fromEntries(Object.entries(a.plans[s] ?? {}).map(([w, p]) => [w, p.rev])),
      // As the API: each week's day values, only weeks with any, and the key only then.
      ...withPlanDays(
        Object.fromEntries(
          Object.entries(a.plans[s] ?? {}).flatMap(([w, p]) => (p.days ? [[w, p.days]] : [])),
        ) as PlanDaysByWeek,
      ),
      detailRevs: Object.fromEntries(rows.map(([id, byWeek]) => [id, byWeek[week]?.rev ?? 0])),
      detailsByWeek: Object.fromEntries(
        rows.map(([id, byWeek]) => [
          id,
          Object.fromEntries(Object.entries(byWeek).map(([w, d]) => [w, d.doc])),
        ]),
      ),
      detailRevsByWeek: Object.fromEntries(
        rows.map(([id, byWeek]) => [
          id,
          Object.fromEntries(Object.entries(byWeek).map(([w, d]) => [w, d.rev])),
        ]),
      ),
    }
  }

  /**
   * `GET /api/state` (docs/api.md §3): the trackers, each one's data under `sections`, its items'
   * details by week and their revisions under keys of their own, the older `details` and
   * `detailRevs`, and the settings; plus the version 5 state's `exercise`, `cardio` and `diet`, as
   * the API still sends them.
   */
  state(name: string): unknown {
    const a = this.accounts.get(name)!
    this.inStep(a)
    const trackers = inOrder(a.trackers)
    const each = Object.fromEntries(trackers.map((t) => [t.id, this.section(a, t.id)]))
    const by = <K extends keyof (typeof each)[string]>(key: K) =>
      Object.fromEntries(Object.entries(each).map(([id, sec]) => [id, sec[key]]))
    return {
      trackers,
      sections: Object.fromEntries(
        Object.entries(each).map(([id, { plans, log, counts, rest, revs, planDays }]) => [
          id,
          {
            plans,
            log,
            ...withCounts(counts),
            rest,
            revs,
            ...(planDays ? { days: planDays } : {}),
          },
        ]),
      ),
      detailsByWeek: by('detailsByWeek'),
      detailRevsByWeek: by('detailRevsByWeek'),
      details: by('details'),
      detailRevs: by('detailRevs'),
      exercise: this.old(a, 'exercise'),
      cardio: this.old(a, 'cardio'),
      diet: this.old(a, 'diet'),
      settings: a.settings,
    }
  }

  /** One of the first three trackers' data as the version 5 state words it. */
  private old(a: Account, s: string) {
    const { plans, log, details, revs, detailRevs } = this.section(a, s)
    return { plans, log, details, revs, detailRevs }
  }

  /**
   * As the API: with settings saved, the `exercise` and `diet` trackers' targets are the daily
   * picks (K123). A test that sets an account's settings directly gets its trackers in step here.
   */
  private inStep(a: Account): void {
    if (!a.settings) return
    for (const t of a.trackers) {
      if (t.id === 'exercise') t.dailyTarget = a.settings.dailyPick
      if (t.id === 'diet') t.dailyTarget = a.settings.foodPick
    }
  }

  /** A tracker of `name`'s, by id. */
  tracker(name: string, id: string): Tracker | undefined {
    return this.accounts.get(name)!.trackers.find((t) => t.id === id)
  }

  fetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const method = init.method ?? 'GET'
    const path = String(input).replace(/^\/api/, '')
    const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : undefined
    const headers = new Headers(init.headers)
    const expectedUser = headers.get('X-Expected-User') ?? undefined
    this.calls.push({ method, path, body, expectedUser })
    this.json = headers.get('Content-Type') === 'application/json'
    if (this.stalled.some((s) => s.method === method && path.startsWith(s.path))) {
      return new Promise<Response>(() => {})
    }
    const delay = this.delayed.findIndex((d) => d.method === method && path.startsWith(d.path))
    if (delay >= 0) {
      const [d] = this.delayed.splice(delay, 1)
      // Answer with the state as it was when the request arrived, as a slow reply would.
      const reply = this.route(method, path, body as Record<string, unknown>, expectedUser)
      await d!.until
      return reply
    }
    if (this.held) await new Promise<void>((go) => this.held!.push(go))
    if (this.offline) throw new TypeError('Failed to fetch')
    const failure = this.failures.findIndex((f) => f.method === method && path.startsWith(f.path))
    if (failure >= 0) {
      const [f] = this.failures.splice(failure, 1)
      return f!.body === undefined
        ? new Response('<html>Bad Gateway</html>', { status: f!.status })
        : Response.json(f!.body, { status: f!.status })
    }
    const reply = this.route(method, path, body as Record<string, unknown>, expectedUser)
    const gone = this.lost.findIndex((l) => l.method === method && path.startsWith(l.path))
    if (gone >= 0) {
      this.lost.splice(gone, 1)
      throw new TypeError('Failed to fetch')
    }
    return reply
  }

  /** What the API says about a signed-in account: the name, and each flag when it applies. */
  private account(name: string, status = 200): Response {
    const flag = this.mail && name.includes('@') ? { confirmed: this.confirmed.has(name) } : {}
    const admin = this.admins.has(name) ? { admin: true } : {}
    const until = this.guests.get(name)
    const guest = until === undefined ? {} : { guest: { until } }
    return Response.json({ username: name, ...flag, ...admin, ...guest }, { status })
  }

  /** A guest account, as `POST /api/auth/guest` makes one: a synthetic name, no password. */
  addGuest(until = Math.floor(Date.now() / 1000) + 24 * 3600): string {
    const name = `guest-demo${String(++this.ids).padStart(12, '0')}`
    this.addUser(name, '')
    this.guests.set(name, until)
    return name
  }

  private route(
    method: string,
    path: string,
    body: Record<string, unknown>,
    expectedUser?: string,
  ): Response {
    const error = (status: number, code: string, extra: object = {}) =>
      Response.json({ error: code, ...extra }, { status })
    if (method === 'GET' && path === '/auth/options') {
      // As the API: a guest never asks, whatever the flag.
      const guest = this.signedIn !== null && this.guests.has(this.signedIn)
      return Response.json({ mail: this.mail, ask: this.ask && !guest, demo: this.demo })
    }
    if (method === 'POST' && path === '/auth/guest') {
      if (!this.demo) return error(403, 'demo-off')
      this.signedIn = this.addGuest()
      return this.account(this.signedIn, 201)
    }
    if (method === 'POST' && path === '/auth/forgot') {
      if (!this.mail) return error(503, 'mail-off')
      const email = String(body.email).trim().toLowerCase()
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return error(400, 'email')
      this.forgotten.push(email)
      return Response.json({}, { status: 202 })
    }
    if (method === 'POST' && path === '/auth/confirm') {
      const name = this.confirmLinks.get(String(body.token))
      if (!name) return error(410, 'gone')
      this.confirmLinks.delete(String(body.token))
      this.confirmed.add(name)
      return this.account(name)
    }
    if (method === 'POST' && path === '/auth/login') {
      const a = this.accounts.get(String(body.username))
      if (!a || a.password !== body.password) return error(401, 'invalid')
      this.signedIn = String(body.username)
      return this.account(this.signedIn)
    }
    if (method === 'POST' && path === '/auth/signup') {
      const email = String(body.email).trim().toLowerCase()
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return error(400, 'email')
      const password = String(body.password)
      if (password.length < 10 || password.length > 256) return error(400, 'password')
      if (this.accounts.has(email)) return error(409, 'exists')
      this.addUser(email, password)
      this.signedIn = email
      return this.account(email)
    }
    if (method === 'POST' && path === '/invites/lookup') {
      const link = this.links.get(String(body.token))
      return link ? Response.json(link) : error(410, 'gone')
    }
    if (method === 'POST' && path === '/invites/redeem') {
      const link = this.links.get(String(body.token))
      if (!link) return error(410, 'gone')
      const password = String(body.password)
      if (password.length < 10 || password.length > 256) return error(400, 'password')
      this.links.delete(String(body.token))
      if (link.kind === 'invite') this.addUser(link.username, password)
      else this.accounts.get(link.username)!.password = password
      this.signedIn = link.username
      return this.account(link.username)
    }
    if (method === 'POST' && path === '/auth/logout') {
      // As the API: a guest's sign-out deletes the account.
      if (this.signedIn !== null && this.guests.delete(this.signedIn)) {
        this.accounts.delete(this.signedIn)
      }
      this.signedIn = null
      return new Response(null, { status: 204 })
    }
    if (path.startsWith('/oauth/')) return this.routeOAuth(method, path, body)
    const user = this.signedIn
    const a = user ? this.accounts.get(user) : undefined
    if (!a) return error(401, 'auth')
    // As the API does: a tab expecting another user must not see or change this one's data.
    if (expectedUser !== undefined && expectedUser.toLowerCase() !== user!.toLowerCase()) {
      return error(401, 'auth')
    }
    if (method === 'GET' && path === '/auth/me') return this.account(user!)
    const guest = this.guests.has(user!)
    if (method === 'POST' && path === '/auth/keep') {
      if (!guest) return error(403, 'not-guest')
      const email = String(body.email).trim().toLowerCase()
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return error(400, 'email')
      const password = String(body.password)
      if (password.length < 10 || password.length > 256) return error(400, 'password')
      if (this.accounts.has(email)) return error(409, 'exists')
      a.password = password
      this.accounts.set(email, a)
      this.accounts.delete(user!)
      this.guests.delete(user!)
      this.signedIn = email
      return this.account(email)
    }
    // As the API: a guest gets no tokens, import or email (403 `guest`).
    const memberOnly =
      path === '/tokens' ||
      path.startsWith('/tokens/') ||
      path === '/import' ||
      path.startsWith('/auth/confirm')
    if (guest && memberOnly) return error(403, 'guest')
    if (method === 'POST' && path === '/auth/confirm/resend') {
      if (!this.mail) return error(503, 'mail-off')
      if (!user!.includes('@')) return error(409, 'no-email')
      if (this.confirmed.has(user!)) return error(409, 'confirmed')
      return Response.json({}, { status: 202 })
    }
    if (method === 'GET' && path === '/state') return Response.json(this.state(user!))
    if (method === 'GET' && path === '/export') return Response.json(this.exportFile(a))
    if (method === 'POST' && path === '/import') return this.import(a, body)
    if (path === '/tokens' || path.startsWith('/tokens/'))
      return this.routeTokens(a, method, path, body)
    if (path === '/connections' || path.startsWith('/connections/')) {
      return this.routeConnections(a, method, path)
    }
    if (path === '/ask' || path.startsWith('/ask/')) return this.routeAsk(a, method, path, body)
    if (method === 'PUT' && path === '/settings') {
      const targetOf = (id: string) => a.trackers.find((t) => t.id === id)?.dailyTarget
      // As the API: a client that sends no Daily goal (K85) or itemSections (K66) keeps the saved
      // one; an arrangement is normalised, and left out when every page has the default.
      // As the API: the account's todayFill (K353) is kept, stored and returned, when a body
      // leaves it out, though the app reads it nowhere since K363 (normalisePortableSettings
      // drops it, so it is laid back on here).
      const saved = a.settings as { todayFill?: unknown; nameTitle?: unknown } | undefined
      const todayFill = typeof body.todayFill === 'boolean' ? body.todayFill : saved?.todayFill
      // Its nameTitle (K350) the same way, since K373 when the app stopped sending it.
      const nameTitle = typeof body.nameTitle === 'boolean' ? body.nameTitle : saved?.nameTitle
      a.settings = normalisePortableSettings({
        accent: String(body.accent),
        // A daily target left out stays as its tracker has it, with or without settings saved.
        dailyPick: Number(body.dailyPick ?? targetOf('exercise')),
        foodPick: Number(body.foodPick ?? targetOf('diet')),
        // As the API: a client that sends no Daily goal keeps the saved one (K85).
        dailyGoal: typeof body.dailyGoal === 'boolean' ? body.dailyGoal : a.settings?.dailyGoal,
        // The week title the same way (K132).
        weekTitle: isWeekTitle(body.weekTitle) ? body.weekTitle : a.settings?.weekTitle,
        // The press animation the same way, with no default: unpicked stays unpicked (K206).
        pressAnimation: isPressAnimation(body.pressAnimation)
          ? body.pressAnimation
          : a.settings?.pressAnimation,
        // Rest days and Rest day colour (K218) the same way, each on its own (K222). The API
        // gives them defaults on reading (`load_settings`); an account here has none unless set.
        restLook: isRestLook(body.restLook) ? body.restLook : a.settings?.restLook,
        restColour: isRestColour(body.restColour) ? body.restColour : a.settings?.restColour,
        // The week view the same way; the API reads it as Mon–Sun until it is set.
        weekView: isWeekView(body.weekView) ? body.weekView : a.settings?.weekView,
        // Shade even weeks the same way, with no default: unknown stays unknown.
        shadeWeeks: typeof body.shadeWeeks === 'boolean' ? body.shadeWeeks : a.settings?.shadeWeeks,
        // The section look the same way, with no default: unknown stays unknown.
        sectionLook: isSectionLook(body.sectionLook) ? body.sectionLook : a.settings?.sectionLook,
        // The group layout the same way (K407, K408), with no default: unknown stays unknown.
        groupLayout: isGroupLayout(body.groupLayout) ? body.groupLayout : a.settings?.groupLayout,
        // The width of Today the same way (K440).
        todayWidth: isTodayWidth(body.todayWidth) ? body.todayWidth : a.settings?.todayWidth,
        // Names under the icons the same way, with no default: unknown stays unknown.
        iconNames: typeof body.iconNames === 'boolean' ? body.iconNames : a.settings?.iconNames,
        // Today's highlight the same way, with no default.
        todayBorder: isTodayBorder(body.todayBorder) ? body.todayBorder : a.settings?.todayBorder,
        recommendedColour: isRecommendedColour(body.recommendedColour)
          ? body.recommendedColour
          : a.settings?.recommendedColour,
        // The text sizes the same way (K391), with no default.
        nameSize: isTextSize(body.nameSize) ? body.nameSize : a.settings?.nameSize,
        sidebarSize: isTextSize(body.sidebarSize) ? body.sidebarSize : a.settings?.sidebarSize,
        // The interface's size the same way (K410).
        uiSize: isTextSize(body.uiSize) ? body.uiSize : a.settings?.uiSize,
        // The wheel's clicks the same way (K420).
        wheelClicks: isWheelClicks(body.wheelClicks) ? body.wheelClicks : a.settings?.wheelClicks,
        // As the API: goals that aren't a string are not sent, so the saved ones stay (F1).
        goals:
          typeof body.goals === 'string' ? normaliseGoals(body.goals) : (a.settings?.goals ?? ''),
        // Your limits the same way (K107).
        limits:
          typeof body.limits === 'string'
            ? normaliseLimits(body.limits)
            : (a.settings?.limits ?? ''),
        itemSections: 'itemSections' in body ? body.itemSections : a.settings?.itemSections,
      })
      if (typeof todayFill === 'boolean') Object.assign(a.settings, { todayFill })
      if (typeof nameTitle === 'boolean') Object.assign(a.settings, { nameTitle })
      // As the API: the `exercise` and `diet` trackers hold the daily targets in step (K123).
      for (const [id, target] of [
        ['exercise', a.settings.dailyPick],
        ['diet', a.settings.foodPick],
      ] as const) {
        const t = a.trackers.find((x) => x.id === id)
        if (t && t.dailyTarget !== target) Object.assign(t, { dailyTarget: target, rev: t.rev + 1 })
      }
      return Response.json(a.settings)
    }
    const trackerRoute = this.routeTrackers(a, method, path, body)
    if (trackerRoute) return trackerRoute
    // As the API: a write to a tracker the account doesn't have is invalid.
    const named = /^\/(?:plans|details|ticks|rest)\/([^/]+)\//.exec(path)?.[1]
    if (method === 'PUT' && named !== undefined && !a.trackers.some((t) => t.id === named)) {
      return error(400, 'invalid')
    }
    let m = path.match(/^\/plans\/([^/]+)\/(\d{4}-\d{2}-\d{2})$/)
    if (method === 'PUT' && m) {
      const plans = mapOf(a.plans, m[1]!)
      const current = plans[m[2]!]
      const rev = current?.rev ?? 0
      const kind = a.trackers.find((t) => t.id === m![1])!.kind
      // The plan the week shows: its own, or the latest before it.
      const shownWeek = Object.keys(plans)
        .sort()
        .findLast((w) => w <= m![2]!)
      const items = withKeptMeasures(
        kind,
        body.items as object[],
        shownWeek === undefined ? null : (plans[shownWeek]!.items as object[]),
      )
      // As the API (D4): sent day values replace the saved ones; left out, the saved ones stay,
      // read again against the new items, so an item the write removes loses its own.
      const sent = body.days === undefined ? undefined : normalisePlanDays(kind, items, body.days)
      if (body.rev === rev) {
        const days = sent ?? normalisePlanDays(kind, items, current?.days ?? {})
        plans[m[2]!] = { items, ...(Object.keys(days).length ? { days } : {}), rev: rev + 1 }
        return Response.json({ rev: rev + 1 })
      }
      const stored = current?.days ?? {}
      // The same items at a stale rev are no conflict only with the same day values too (F10).
      if (
        current &&
        JSON.stringify(current.items) === JSON.stringify(items) &&
        (sent === undefined || JSON.stringify(sent) === JSON.stringify(stored))
      ) {
        return Response.json({ rev })
      }
      return error(409, 'conflict', { items: current?.items ?? null, rev, days: stored })
    }
    // One week's row; the route without a week writes the current week's (D8).
    m = path.match(/^\/details\/([^/]+)\/([^/]+)(?:\/([^/]+))?$/)
    if (method === 'PUT' && m) {
      const week = m[3] ?? dateKey(mondayOf(new Date()))
      const all = (mapOf(a.details, m[1]!)[decodeURIComponent(m[2]!)] ??= {})
      // As the API: a write without the days, from a tab on older code, keeps those the week shows.
      const sent = body.details
      const shown = shownIn(all, week)
      const doc = normaliseDetails(
        isRecord(sent) && !Object.hasOwn(sent, 'recommendedDays')
          ? { ...sent, recommendedDays: shown?.recommendedDays }
          : sent,
      )
      if (!doc || typeof body.rev !== 'number' || !isMonday(week)) return error(400, 'invalid')
      if (body.pin !== undefined && typeof body.pin !== 'boolean') return error(400, 'invalid')
      if (
        body.current !== undefined &&
        (typeof body.current !== 'string' || !isMonday(body.current))
      ) {
        return error(400, 'invalid')
      }
      // The week the edit was made in decides the pins; the server's week without one (K195).
      const today = typeof body.current === 'string' ? body.current : dateKey(mondayOf(new Date()))
      // As the API: with `pin`, a write that saves also writes its pins, from the server's rows.
      const pin = body.pin === true && this.serverPins
      const current = all[week]
      const rev = current?.rev ?? 0
      if (body.rev === rev) {
        const pins = pin ? pinNeighbours(all, week, today) : null
        all[week] = { doc, rev: rev + 1 }
        return Response.json(pins ? { rev: rev + 1, pins } : { rev: rev + 1 })
      }
      if (current && JSON.stringify(current.doc) === JSON.stringify(doc)) {
        return Response.json(pin ? { rev, pins: {} } : { rev })
      }
      return error(409, 'conflict', { details: current?.doc ?? null, rev })
    }
    m = path.match(/^\/ticks\/([^/]+)\/(\d{4}-\d{2}-\d{2})\/([^/]+)\/([0-6])$/)
    if (method === 'PUT' && m) {
      const [s, week] = [m[1]!, m[2]!]
      const id = decodeURIComponent(m[3]!)
      // `done` is the body from before marks had kinds, which the API still takes.
      const mark = 'mark' in body ? body.mark : body.done ? 'great' : null
      setMark(a, s, week, id, Number(m[4]), mark)
      // A count with a mark (K198); a body without `sets` clears it, and so does an item that
      // doesn't count on that day in the plan the server holds now (`keeps_count`).
      const sets = keepsCount(a, s, week, id, Number(m[4]), body.sets) ? body.sets : 0
      setCount(a, s, week, id, Number(m[4]), sets)
      const counts = a.counts[s]?.[week]?.[id] ?? Array<number>(7).fill(0)
      return Response.json({ days: marksOf(a, s, week, id), counts })
    }
    // As the API (K218): a real Monday, a day 0 to 6 and `{rest: bool}`; the reply is `{}`.
    m = path.match(/^\/rest\/([^/]+)\/([^/]+)\/(\d+)$/)
    if (method === 'PUT' && m) {
      const [s, week, day] = [decodeURIComponent(m[1]!), m[2]!, Number(m[3])]
      if (!isMonday(week) || day > 6 || typeof body.rest !== 'boolean') return error(400, 'invalid')
      const weeks = (a.rest[s] ??= {})
      const days = body.rest ? (weeks[week] ?? 0) | (1 << day) : (weeks[week] ?? 0) & ~(1 << day)
      if (days) weeks[week] = days
      else delete weeks[week]
      return Response.json({})
    }
    return error(404, 'not-found')
  }

  /**
   * The tracker routes (docs/api.md §3, Trackers), or null for any other path. A create sent again
   * with the same id and kind returns the stored tracker with 200; a stale revision conflicts
   * unless the tracker already reads as sent; an end keeps an earlier one.
   */
  private routeTrackers(
    a: Account,
    method: string,
    path: string,
    body: Record<string, unknown>,
  ): Response | null {
    const error = (status: number, code: string, extra: object = {}) =>
      Response.json({ error: code, ...extra }, { status })
    this.inStep(a)
    if (method === 'GET' && path === '/trackers') {
      return Response.json({ trackers: inOrder(a.trackers) })
    }
    if (method === 'POST' && path === '/trackers') {
      const name = normaliseTrackerName(body.name)
      const week = mondayKey(body.week)
      const id = body.id ?? `xs${(this.ids++).toString(36)}`
      if (name === null || !isTrackerKind(body.kind) || !week || !isTrackerId(id)) {
        return error(400, 'invalid')
      }
      const stored = a.trackers.find((t) => t.id === id)
      if (stored) return stored.kind === body.kind ? Response.json(stored) : error(409, 'exists')
      if (a.trackers.length >= MAX_TRACKERS) return error(409, 'too-many')
      const tracker: Tracker = {
        id,
        name,
        kind: body.kind,
        position: nextPosition(a.trackers),
        dailyTarget: TRACKER_TYPES[body.kind].dailyTarget,
        startWeek: week,
        endWeek: null,
        rev: 1,
      }
      a.trackers.push(tracker)
      return Response.json(tracker, { status: 201 })
    }
    let m = /^\/trackers\/([^/]+)\/end$/.exec(path)
    if (method === 'POST' && m) {
      const t = a.trackers.find((x) => x.id === m![1])
      if (!t) return error(404, 'not-found')
      const week = mondayKey(body.week)
      if (!week) return error(400, 'invalid')
      if (t.endWeek === null || week < t.endWeek) t.endWeek = week
      t.rev += 1
      return Response.json(t)
    }
    m = /^\/trackers\/([^/]+)$/.exec(path)
    if (method === 'PATCH' && m) {
      const t = a.trackers.find((x) => x.id === m![1])
      if (!t) return error(404, 'not-found')
      const changes: Partial<Tracker> = {}
      if ('name' in body) {
        const name = normaliseTrackerName(body.name)
        if (name === null) return error(400, 'invalid')
        changes.name = name
      }
      if ('position' in body) changes.position = Number(body.position)
      if ('dailyTarget' in body) {
        const target = body.dailyTarget as number | null
        if ((TRACKER_TYPES[t.kind].dailyTarget === null) !== (target === null)) {
          return error(400, 'invalid')
        }
        changes.dailyTarget = target
      }
      // As the API (K434): a colour or null for none, and anything else is refused.
      if ('colour' in body) {
        if (body.colour !== null && !isTrackerColour(body.colour)) return error(400, 'invalid')
        changes.colour = body.colour ?? undefined
      }
      if (!Object.keys(changes).length || typeof body.rev !== 'number') {
        return error(400, 'invalid')
      }
      const merged = { ...t, ...changes }
      if (body.rev !== t.rev) {
        if (JSON.stringify(merged) === JSON.stringify(t)) return Response.json(t)
        return error(409, 'conflict', { tracker: t, rev: t.rev })
      }
      Object.assign(t, changes, { rev: t.rev + 1 })
      if (t.colour === undefined) delete t.colour
      // As the API: the first trackers' targets write the settings kept in step with them.
      if (a.settings && changes.dailyTarget != null) {
        if (t.id === 'exercise') a.settings.dailyPick = changes.dailyTarget
        if (t.id === 'diet') a.settings.foodPick = changes.dailyTarget
      }
      return Response.json(t)
    }
    return null
  }

  /**
   * The consent screen's calls (docs/api.md): no session needed. A write without the JSON content
   * type is refused 415, as the REST guard refuses it, so a bodiless deny shows up in a test.
   */
  private routeOAuth(method: string, path: string, body: Record<string, unknown>): Response {
    const error = (status: number, code: string, extra: object = {}) =>
      Response.json({ error: code, ...extra }, { status })
    const m = /^\/oauth\/requests\/([A-Za-z0-9_-]+)(\/approve|\/deny)?$/.exec(path)
    if (!m) return error(404, 'not-found')
    if (method !== 'GET' && !this.json) return error(415, 'unsupported')
    const id = m[1]!
    const found = this.oauthRequests.get(id)
    const now = Math.floor(Date.now() / 1000)
    if (!found || found.expiresAt <= now) return error(404, 'no-request')
    const back = (params: Record<string, string>) =>
      `${found.redirectUri}?${new URLSearchParams({ ...params, state: found.state, iss: 'http://localhost:3000' })}`
    if (method === 'GET' && !m[2]) {
      const { clientName, clientHost, redirectHost, scope, expiresAt } = found
      return Response.json({ clientName, clientHost, redirectHost, scope, expiresAt })
    }
    if (method === 'POST' && m[2] === '/deny') {
      this.oauthRequests.delete(id)
      return Response.json({ redirectTo: back({ error: 'access_denied' }) })
    }
    if (method === 'POST' && m[2] === '/approve') {
      const { email, password, write = false } = body
      if (typeof email !== 'string' || typeof password !== 'string' || typeof write !== 'boolean') {
        return error(400, 'invalid')
      }
      const name = email.trim()
      const a = this.accounts.get(name)
      if (!a || a.password !== password) return error(401, 'invalid')
      if (a.connections.length >= this.maxConnections) return error(409, 'too-many')
      this.oauthRequests.delete(id)
      a.connections.unshift({
        id: `g${++this.ids}`,
        clientName: found.clientName,
        clientHost: found.clientHost,
        scope: write ? 'write' : 'read',
        createdAt: now,
        lastUsedAt: null,
        expiresAt: now + 90 * 24 * 3600,
        isNew: true,
      })
      return Response.json({ redirectTo: back({ code: `code${this.ids}` }) })
    }
    return error(405, 'method')
  }

  /** Personal tokens (W2): list, create (shown once), and remove by prefix. */
  private routeTokens(a: Account, method: string, path: string, body: Record<string, unknown>) {
    const error = (status: number, code: string) => Response.json({ error: code }, { status })
    if (path === '/tokens' && method === 'GET') return Response.json({ tokens: a.tokens })
    if (path === '/tokens' && method === 'POST') {
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      if (!name || name.length > 64) return error(400, 'token-name')
      if (body.scope !== 'read' && body.scope !== 'write') return error(400, 'invalid')
      if (a.tokens.length >= this.maxTokens) return error(409, 'too-many')
      const n = ++this.ids
      const prefix = `Tk${String(n).padStart(6, '0')}`
      const token = `trk_${prefix}${'x'.repeat(35)}`
      const info: FakeToken = {
        name,
        prefix,
        scope: body.scope,
        createdAt: Math.floor(Date.now() / 1000),
        lastUsedAt: null,
      }
      a.tokens.unshift(info)
      return Response.json({ token, info }, { status: 201 })
    }
    const m = /^\/tokens\/([^/]+)$/.exec(path)
    if (m && method === 'DELETE') {
      const prefix = decodeURIComponent(m[1]!)
      if (!a.tokens.some((t) => t.prefix === prefix)) return error(404, 'no-token')
      a.tokens = a.tokens.filter((t) => t.prefix !== prefix)
      return new Response(null, { status: 204 })
    }
    return error(404, 'not-found')
  }

  /** Apps connected by OAuth (W4): list, and remove one. */
  private routeConnections(a: Account, method: string, path: string) {
    const error = (status: number, code: string) => Response.json({ error: code }, { status })
    if (path === '/connections' && method === 'GET') {
      return Response.json({ connections: a.connections })
    }
    const m = /^\/connections\/([^/]+)$/.exec(path)
    if (m && method === 'DELETE') {
      const id = decodeURIComponent(m[1]!)
      if (!a.connections.some((c) => c.id === id)) return error(404, 'no-connection')
      a.connections = a.connections.filter((c) => c.id !== id)
      return new Response(null, { status: 204 })
    }
    return error(404, 'not-found')
  }

  /** Ask (docs/api.md §3.2): the questions left, a question's stream, and the history. */
  private routeAsk(a: Account, method: string, path: string, body: Record<string, unknown>) {
    const error = (status: number, code: string, extra: object = {}) =>
      Response.json({ error: code, ...extra }, { status })
    if (path === '/ask/conversations') {
      if (method === 'GET') {
        return Response.json({
          conversations: a.conversations.map((c) => ({
            id: c.id,
            title: c.title,
            updatedAt: c.updatedAt,
            turns: c.turns.length,
          })),
        })
      }
      a.conversations = []
      return new Response(null, { status: 204 })
    }
    const m = /^\/ask\/conversations\/([A-Za-z0-9_-]+)$/.exec(path)
    if (m) {
      const found = a.conversations.find((c) => c.id === m[1])
      if (!found) return error(404, 'not-found')
      if (method === 'GET') return Response.json(found)
      a.conversations = a.conversations.filter((c) => c !== found)
      return new Response(null, { status: 204 })
    }
    if (!this.ask) return error(503, 'ask-off')
    if (method === 'GET')
      return Response.json({ remaining: this.askRemaining, limit: this.askLimit })
    const id = body.conversation
    let conversation = a.conversations.find((c) => c.id === id)
    if (id !== undefined && !conversation) return error(404, 'not-found')
    if (this.askRemaining <= 0) {
      return error(429, 'too-many', { retryAfter: this.askRetryAfter })
    }
    this.askRemaining--
    const script = this.askScripts.shift()
    if (script instanceof ReadableStream) return eventStream(script)
    if (script) return eventStream(chunks(script))
    // The default answer, saved as the API saves it.
    const question = String(body.question)
    const now = Math.floor(Date.now() / 1000)
    conversation ??= {
      id: `c${++this.ids}`,
      title: question.slice(0, 80),
      createdAt: now,
      updatedAt: now,
      turns: [],
    }
    conversation.turns.push({ question, answer: ANSWER, stop: 'end_turn', askedAt: now })
    conversation.updatedAt = now
    const saved = conversation
    a.conversations = [saved, ...a.conversations.filter((c) => c !== saved)]
    return eventStream(
      chunks([
        sse('start', { remaining: this.askRemaining, conversation: saved.id }),
        ': keep-alive\n\n',
        sse('tool', { name: 'week_summary' }),
        sse('text', { delta: ANSWER.slice(0, 10) }),
        sse('text', { delta: ANSWER.slice(10) }),
        sse('done', { stop: 'end_turn', saved: true }),
      ]),
    )
  }

  /** `GET /api/export`: the account's trackers, their data and its Ask history (docs/api.md §3). */
  private exportFile(a: Account): object {
    const trackers = inOrder(a.trackers)
    return {
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      trackers: trackers.map(infoOf),
      sections: Object.fromEntries(
        trackers.map((t) => {
          const { plans, log, counts, rest, planDays } = this.section(a, t.id)
          return [
            t.id,
            { plans, log, ...withCounts(counts), ...withRest(rest), ...withPlanDays(planDays) },
          ]
        }),
      ),
      // Version 7: every row by week, cleared ones too.
      details: Object.fromEntries(trackers.map((t) => [t.id, this.section(a, t.id).detailsByWeek])),
      settings: a.settings,
      conversations: a.conversations,
    }
  }

  /**
   * The API's merge: existing weeks keep their plan and marks, items with any rows of details keep
   * them, and settings apply only if none (goals aside).
   */
  private import(a: Account, body: unknown): Response {
    // As the API: a file from before details had weeks puts a tracker's documents at this week
    // when the tracker has no plans or log (D3).
    const parsed = parseExport(JSON.stringify(body), dateKey(mondayOf(new Date())))
    if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 })
    // As the API: trackers the account lacks are added after its own, in the file's order.
    let trackers = 0
    for (const t of parsed.data.trackers) {
      if (a.trackers.some((x) => x.id === t.id) || a.trackers.length >= MAX_TRACKERS) continue
      a.trackers.push({ ...t, position: nextPosition(a.trackers), rev: 1 })
      trackers++
    }
    const kinds = new Map(parsed.data.trackers.map((t) => [t.id, t.kind]))
    let weeks = 0
    let ticks = 0
    let details = 0
    let rest = 0
    for (const [section, incoming] of Object.entries(parsed.data.sections)) {
      // Data for a tracker the account doesn't have, or has as another kind, is skipped.
      const mine = a.trackers.find((t) => t.id === section)
      const kind = kinds.get(section) ?? mine?.kind
      if (!mine || mine.kind !== kind) continue
      const held = this.section(a, section)
      const added = mergeSummary(
        { plans: held.plans, log: held.log, details: held.detailsByWeek, rest: held.rest },
        incoming,
      )
      weeks += added.weeks
      ticks += added.ticks
      details += added.details
      rest += added.rest ?? 0
      // As the API: rest days add up per week and day, and an import never clears one (K218).
      for (const [week, mask] of Object.entries(incoming.rest ?? {})) {
        const mine = (a.rest[section] ??= {})
        mine[week] = (mine[week] ?? 0) | mask
      }
      // As the API: a week it adds brings its day values; a week the account has keeps its own.
      for (const [week, items] of Object.entries(incoming.plans)) {
        const days = incoming.planDays?.[week]
        mapOf(a.plans, section)[week] ??= { items, ...(days ? { days } : {}), rev: 1 }
      }
      for (const [week, entries] of Object.entries(incoming.log)) {
        for (const [id, days] of Object.entries(entries)) {
          // A marked day keeps its mark and count; an empty one takes the file's (K198).
          const before = marksOf(a, section, week, id)
          const counted = a.counts[section]?.[week]?.[id] ?? []
          const theirs = incoming.counts?.[week]?.[id] ?? []
          days.forEach((mark, i) => {
            setMark(a, section, week, id, i, before[i] ?? mark)
            setCount(a, section, week, id, i, before[i] ? counted[i] : theirs[i])
          })
        }
      }
      // As the API: an item with any rows keeps them all, a cleared one too (F6); one with none
      // takes every row of the file's, each at revision 1.
      const rows = mapOf(a.details, section)
      for (const [id, theirs] of Object.entries(incoming.details)) {
        if (Object.hasOwn(rows, id)) continue
        rows[id] = Object.fromEntries(
          Object.entries(theirs).map(([week, doc]) => [week, { doc, rev: 1 }]),
        )
      }
    }
    // As the API: saved settings stay, but the file's goals and limits fill empty ones (F17, K107).
    const merged = mergeSettings(a.settings, parsed.data.settings)
    const settings = JSON.stringify(merged) !== JSON.stringify(a.settings)
    a.settings = merged
    // As the API: a conversation is added only when the account has none with its id.
    const before = a.conversations.length
    a.conversations = mergeConversations(a.conversations, parsed.data.conversations ?? [])
    return Response.json({
      trackers,
      weeks,
      ticks,
      details,
      settings,
      conversations: a.conversations.length - before,
      // As the API: the rest days added, only when the file carries any (K218).
      ...(Object.values(parsed.data.sections).some((sec) => sec.rest) ? { rest } : {}),
    })
  }
}

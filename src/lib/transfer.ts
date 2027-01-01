import { dateKey, mondayOf } from '@/lib/dates'
import { normalisePlanDaysByWeek, withPlanDays, type PlanDaysByWeek, type Plans } from '@/lib/plans'
import {
  cutText,
  isEmptyDetails,
  isRecord,
  liftNotes,
  normaliseDetailsByWeek,
  normaliseDetailsMap,
  normaliseCounts,
  normaliseLog,
  normalisePlans,
  normaliseRestMasks,
  parseJson,
  withCounts,
  withRest,
  type AskStop,
  type AskTurn,
  type Conversation,
  type Counts,
  type DetailsByItem,
  type DetailsMap,
  type Log,
  type Mark,
  type RestMasks,
  type TrackedData,
} from '@/lib/storage'
import { normalisePortableSettings, type PortableSettings } from '@/lib/accountSettings'
import {
  SECTIONS,
  SECTION_NAMES,
  TRACKER_TYPES,
  type Item,
  type TrackerTypeId,
} from '@/lib/trackerTypes'
import { inOrder, normaliseTrackers, type TrackerInfo } from '@/lib/trackers'
import { detailsAtWeek, firstWeek } from '@/lib/weekDetails'

/**
 * The export file: what Settings → Export downloads and Import… reads. It is also the contract for
 * the API's export and import, which is why the cases live in `fixtures/transfer/`.
 */
export const EXPORT_FORMAT = 'tracker-export'
/**
 * Files exported under the app's earlier names (Fitness Planner, and Exercise Planner before it)
 * carry these formats; they import as if current.
 */
export const OLD_EXPORT_FORMATS: readonly unknown[] = [
  'fitness-planner-export',
  'exercise-planner-export',
]
/**
 * Version 7 files keep each item's details by week: `details[tracker][item][monday]`, every row,
 * a cleared week's `{}` included. Version 6 files carry the account's trackers (K123), each
 * tracker's plans and log under `sections` and its items' details under `details`, both keyed by
 * tracker id, one document per item. A file of version 6 or older puts each document at its
 * tracker's first week (`firstWeek`, D3), so every week shows it. Version 5 files
 * carry the first three trackers under fixed keys (`exercise`, `cardio`, `diet`), each with its
 * items' details (notes and fields) beside its plans and log. Version 4 files may carry a note on
 * an exercise or a food in a week's plan (K43); it lifts into the item's details on import, the
 * latest week's winning. Version 3 files carry a mark per day with its drawing (`great`,
 * `partial-solid`, `missed-hatch` … or null). Version 2 files carry the kinds alone, which read as
 * the zigzag; version 1 files a `true` per done day, which reads as `great`. All seven import.
 * Settings may carry My goals (`goals`) with no new version, as `foodPick` came: a reader from
 * before them drops the key, and a file without them reads as none. Ask's conversations
 * (`conversations`), which only the API's export writes, came the same way, and so did the
 * `cardio` section (K90): a file without one reads as no cardio. A tracker's `counts` (K198), the
 * sets counted on its days beside its log, came likewise in version 7: a file without them reads as
 * no counts, and a reader from before them drops the key, keeping the days' marks. A tracker's rest
 * days (`rest`, K218) came the same way, in versions 6 and 7: a Monday to a mask of its rest days,
 * Monday in bit 0, left out while the tracker has none. A tracker's plans' day values (`planDays`,
 * docs/architecture.md §2) came the same way: each week with any, read against that week's own
 * plan, left out while the tracker has none. A reader from before them drops the key, and reads
 * each week as Sunday's values all week.
 */
export const EXPORT_VERSION = 7
/** The last version whose notes live in plan items. */
const LAST_ITEM_NOTES_VERSION = 4
/** The last version whose sections are the first three trackers' fixed keys. */
const LAST_FIXED_VERSION = 5
/** The last version with one details document per item, before they had weeks. */
const LAST_ONE_DOC_VERSION = 6
const READ_VERSIONS: readonly unknown[] = [
  1,
  2,
  3,
  LAST_ITEM_NOTES_VERSION,
  LAST_FIXED_VERSION,
  LAST_ONE_DOC_VERSION,
  EXPORT_VERSION,
]

/**
 * One tracker's data in a file: its plans and log, its items' details by item and week, the sets
 * counted on its days (K198), its rest days as masks (K218) and its plans' day values by week
 * (`planDays`), each left out when it has none.
 */
export type SectionData<T = Item> = TrackedData<T> & {
  details: DetailsMap
  counts?: Counts
  rest?: RestMasks
  planDays?: PlanDaysByWeek
}

/**
 * A tracker's section in a file: its plans and log, and its counts (K198), rest days (K218) and
 * plans' day values (`planDays`) when it has any.
 */
export type FileSection<T = Item> = TrackedData<T> & {
  counts?: Counts
  rest?: RestMasks
  planDays?: PlanDaysByWeek
}

/** Ask's history, in characters (code points, as Python counts them). */
export const MAX_TITLE = 80
export const MAX_QUESTION = 2000
export const MAX_ANSWER = 64_000
/** What one file may bring: conversations, and turns in each. The rest are dropped. */
export const MAX_CONVERSATIONS = 500
export const MAX_CONVERSATION_TURNS = 200
/** A conversation's id: URL-safe, as the API makes them, so it can sit in a path. */
const CONVERSATION_ID = /^[A-Za-z0-9_-]{1,64}$/
const STOPS: readonly unknown[] = ['end_turn', 'max_tokens', 'refused', 'error', 'cancelled']
/** The stops that keep their answer; any other turn's answer is ''. */
const ANSWERED: readonly AskStop[] = ['end_turn', 'max_tokens']

/**
 * A file as read, whatever its version: its trackers (none before version 6) and each tracker's
 * data by id. The first three ids are always there, so a file from before version 6 maps onto them.
 */
export type ExportData = {
  trackers: TrackerInfo[]
  sections: Record<string, SectionData>
  /** Null when the file carries no settings. */
  settings: PortableSettings | null
  /** Present only when the file carries a list of them (the API's export does). */
  conversations?: Conversation[]
  /**
   * The programme library and the runs (programmes spec §11.2), present only when the file
   * carries a list of each. Passed through as the file has them: the server checks them on
   * import, and the app never reads them.
   */
  programmes?: unknown[]
  runs?: unknown[]
  /** The order of the programmes, passed through likewise. */
  order?: Record<string, unknown>
}

export type ExportFile = {
  format: typeof EXPORT_FORMAT
  version: typeof EXPORT_VERSION
  exportedAt: string
  trackers: TrackerInfo[]
  sections: Record<string, FileSection>
  details: Record<string, DetailsMap>
  settings: PortableSettings
}

export type ParseError = 'json' | 'format' | 'version'

export type ParseResult = { ok: true; data: ExportData } | { ok: false; error: ParseError }

/** No plans, no log and no details. */
export function emptySection<T = Item>(): SectionData<T> {
  return { plans: {}, log: {}, details: {} }
}

/**
 * The file for the account's trackers, in the week's order, and each tracker's data. The theme is
 * left out on purpose: it belongs to the device, not the person.
 */
export function buildExport(input: {
  trackers: readonly TrackerInfo[]
  sections: Readonly<Record<string, SectionData>>
  settings: PortableSettings
  now?: Date
}): ExportFile {
  const trackers = inOrder(input.trackers).map(
    ({ id, name, kind, position, dailyTarget, startWeek, endWeek, colour }): TrackerInfo => ({
      id,
      name,
      kind,
      position,
      dailyTarget,
      startWeek,
      endWeek,
      ...(colour ? { colour } : {}),
    }),
  )
  const sections: Record<string, FileSection> = {}
  const details: Record<string, DetailsMap> = {}
  for (const { id } of trackers) {
    const data = Object.hasOwn(input.sections, id) ? input.sections[id]! : emptySection()
    sections[id] = {
      plans: data.plans,
      log: data.log,
      ...withCounts(data.counts),
      ...withRest(data.rest),
      ...withPlanDays(data.planDays),
    }
    details[id] = data.details
  }
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: (input.now ?? new Date()).toISOString(),
    trackers,
    sections,
    details,
    // Normalised as the API's export writes them: the item pages' arrangement only when a type
    // has one (K66).
    settings: normalisePortableSettings(input.settings),
  }
}

/** `v[key]` when `v` is an object that has it as its own; undefined otherwise. */
function own(v: unknown, key: string): unknown {
  return isRecord(v) && Object.hasOwn(v, key) ? v[key] : undefined
}

/**
 * A section whose details are one document per item: each goes at the section's first week, or at
 * `week`, the importing side's current week, with neither (D3).
 */
function dated(plans: Plans<Item>, log: Log, docs: DetailsByItem, week: string): SectionData {
  return { plans, log, details: detailsAtWeek(docs, firstWeek(plans, log) ?? week) }
}

/**
 * One of the first three trackers' sections in a file of version 5 or older. With `itemNotes` (a
 * file of version 4 or older) the details come from the plans' notes, and any `details` key is
 * not read. Each item's document goes at the section's first week, or at `week` with neither.
 */
function fixedSection(
  v: unknown,
  kind: TrackerTypeId,
  itemNotes: boolean,
  week: string,
): SectionData {
  if (!isRecord(v)) return emptySection()
  const { normalise } = TRACKER_TYPES[kind]
  const docs = itemNotes ? liftNotes(v.plans, normalise) : normaliseDetailsMap(v.details)
  return dated(normalisePlans(v.plans, normalise), normaliseLog(v.log), docs, week)
}

/**
 * One tracker's data in a file of version 6 or 7: its section and its details, read apart. A
 * version 7 file's details are rows by week (`undated` null). A version 6 file's are one document
 * per item, which goes at the tracker's first week, or at `undated` with neither (D3). Its counts
 * (K198) are kept only on days its log marks. Its rest days (K218) need no plan or mark. Its plans'
 * day values are read against each week's own plan, as the API's `normalise_plan_days_by_week`.
 */
function trackerSection(
  kind: TrackerTypeId,
  v: unknown,
  details: unknown,
  undated: string | null,
): SectionData {
  const plans = normalisePlans(own(v, 'plans'), TRACKER_TYPES[kind].normalise)
  const log = normaliseLog(own(v, 'log'))
  const extra = {
    ...withCounts(normaliseCounts(own(v, 'counts'), log)),
    ...withRest(normaliseRestMasks(own(v, 'rest'))),
    ...withPlanDays(normalisePlanDaysByWeek(kind, plans, own(v, 'planDays'))),
  }
  if (undated === null) return { plans, log, details: normaliseDetailsByWeek(details), ...extra }
  return { ...dated(plans, log, normaliseDetailsMap(details), undated), ...extra }
}

/**
 * Read an export file. Anything that is not an object with the right `format` and `version` is
 * rejected whole; inside a valid file, fields are normalised the way stored data is. A file from
 * before version 6 maps its fixed keys onto the first three trackers' ids. A file of version 6 or 7
 * is read for the first three ids and for each of its trackers, by that tracker's kind; data under
 * any other id is dropped. As the API's `parse_export`.
 *
 * Every version reads as rows by week. A file of version 6 or older holds one document per item,
 * which goes at its tracker's first week (`firstWeek`, D3), so every week shows it. `week`, a
 * Monday, is the importing side's current week: it takes the documents of a tracker with no plans
 * or log. Without one it is this week's Monday by the clock, as `planner.currentWeekKey` reads it.
 */
export function parseExport(text: string, week = dateKey(mondayOf(new Date()))): ParseResult {
  // parseJson maps a syntax error to null, and so does the literal `null`; both are "not JSON".
  const parsed = parseJson(text)
  if (parsed === null) return { ok: false, error: 'json' }
  if (
    !isRecord(parsed) ||
    (parsed.format !== EXPORT_FORMAT && !OLD_EXPORT_FORMATS.includes(parsed.format))
  ) {
    return { ok: false, error: 'format' }
  }
  if (!READ_VERSIONS.includes(parsed.version)) {
    return { ok: false, error: 'version' }
  }
  const version = parsed.version as number
  const data: ExportData = { trackers: [], sections: {}, settings: null }
  if (version <= LAST_FIXED_VERSION) {
    const itemNotes = version <= LAST_ITEM_NOTES_VERSION
    for (const id of SECTION_NAMES) {
      data.sections[id] = fixedSection(parsed[id], SECTIONS[id].id, itemNotes, week)
    }
  } else {
    data.trackers = normaliseTrackers(parsed.trackers)
    const kinds = new Map<string, TrackerTypeId>(SECTION_NAMES.map((id) => [id, SECTIONS[id].id]))
    for (const t of data.trackers) kinds.set(t.id, t.kind)
    const undated = version <= LAST_ONE_DOC_VERSION ? week : null
    for (const [id, kind] of kinds) {
      const details = own(parsed.details, id)
      data.sections[id] = trackerSection(kind, own(parsed.sections, id), details, undated)
    }
  }
  data.settings = isRecord(parsed.settings) ? normalisePortableSettings(parsed.settings) : null
  // Conversations that aren't a list read as none, as in a file from before them.
  if (Array.isArray(parsed.conversations)) {
    data.conversations = normaliseConversations(parsed.conversations)
  }
  // The library and the runs likewise, kept as they are: the server's import checks them.
  if (Array.isArray(parsed.programmes)) data.programmes = parsed.programmes
  if (Array.isArray(parsed.runs)) data.runs = parsed.runs
  if (isRecord(parsed.order)) data.order = parsed.order
  return { ok: true, data }
}

/** A time in Unix seconds: a whole number from 0 to the largest safe integer. */
function time(v: unknown): number | null {
  return Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : null
}

/**
 * A usable turn, or null: the question is trimmed and cut to MAX_QUESTION characters and must not
 * be blank; the answer must be a string, and is kept (trimmed, cut to MAX_ANSWER) only for a turn
 * that ended with one; the stop is one of the five; `askedAt` a time. Other keys are dropped, so
 * no tool call or thinking block is kept. The API's `normalise_turn` does the same.
 */
export function normaliseTurn(v: unknown): AskTurn | null {
  if (!isRecord(v)) return null
  const question = cutText(v.question, MAX_QUESTION)
  const askedAt = time(v.askedAt)
  if (!question || typeof v.answer !== 'string' || !STOPS.includes(v.stop) || askedAt === null) {
    return null
  }
  const stop = v.stop as AskStop
  const answer = ANSWERED.includes(stop) ? cutText(v.answer, MAX_ANSWER) : ''
  return { question, answer, stop, askedAt }
}

/**
 * A usable conversation, or null: a URL-safe id, a title that isn't blank (trimmed and cut to
 * MAX_TITLE), two times and a list of turns. Turns that fail drop out, and only the first
 * MAX_CONVERSATION_TURNS stay. The API's `normalise_conversation` does the same.
 */
export function normaliseConversation(v: unknown): Conversation | null {
  if (!isRecord(v) || typeof v.id !== 'string' || !CONVERSATION_ID.test(v.id)) return null
  const title = cutText(v.title, MAX_TITLE)
  const createdAt = time(v.createdAt)
  const updatedAt = time(v.updatedAt)
  if (!title || createdAt === null || updatedAt === null || !Array.isArray(v.turns)) return null
  const turns = v.turns
    .map(normaliseTurn)
    .filter((t): t is AskTurn => t !== null)
    .slice(0, MAX_CONVERSATION_TURNS)
  return { id: v.id, title, createdAt, updatedAt, turns }
}

/** A file's conversations: the valid ones, the first of each id, at most MAX_CONVERSATIONS. */
export function normaliseConversations(v: unknown[]): Conversation[] {
  const out: Conversation[] = []
  const seen = new Set<string>()
  for (const item of v) {
    const conversation = normaliseConversation(item)
    if (!conversation || seen.has(conversation.id)) continue
    seen.add(conversation.id)
    out.push(conversation)
    if (out.length === MAX_CONVERSATIONS) break
  }
  return out
}

const NO_DAYS: readonly (Mark | null)[] = Array<Mark | null>(7).fill(null)

/** How many days a rest mask holds. */
function restCount(mask: number): number {
  let n = 0
  for (let m = mask; m; m &= m - 1) n++
  return n
}

/**
 * What a merge would add: weeks that gain a plan, empty days that gain a mark, and items that gain
 * details, counted by item rather than by row. An item gains details when it has no rows and the
 * file brings a document for it: rows that are all cleared bring nothing to show. When the file
 * carries rest days (K218), `rest` counts the days it adds. As the API's `merge_summary`.
 */
export function mergeSummary<T>(
  existing: SectionData<T>,
  incoming: SectionData<T>,
): { weeks: number; ticks: number; details: number; rest?: number } {
  const weeks = Object.keys(incoming.plans).filter((w) => !(w in existing.plans)).length
  let ticks = 0
  for (const [week, entries] of Object.entries(incoming.log)) {
    for (const [id, days] of Object.entries(entries)) {
      const mine = existing.log[week]?.[id] ?? NO_DAYS
      ticks += days.filter((m, i) => m !== null && mine[i] === null).length
    }
  }
  const details = Object.entries(incoming.details).filter(
    ([id, rows]) =>
      !Object.hasOwn(existing.details, id) && Object.values(rows).some((d) => !isEmptyDetails(d)),
  ).length
  if (!incoming.rest) return { weeks, ticks, details }
  let rest = 0
  for (const [week, mask] of Object.entries(incoming.rest)) {
    rest += restCount(mask & ~(existing.rest?.[week] ?? 0))
  }
  return { weeks, ticks, details, rest }
}

export function exportFilename(now: Date): string {
  return `tracker-${dateKey(now)}.json`
}

/** Save the export through a temporary link; the browser names the file `exportFilename(now)`. */
export function downloadExport(file: ExportFile, now = new Date()): void {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = exportFilename(now)
  // Firefox ignores a click on a link that is not in the document.
  document.body.append(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

import { isTheme, type Theme } from '@/lib/theme'
import type { Plans } from '@/lib/plans'
import { normaliseItemSections, type ItemSections } from '@/lib/itemSections'
import { isPressAnimation, type PressAnimation } from '@/lib/pressAnimation'
import { normaliseGroup } from '@/lib/rowOrder'

/**
 * What an exercise counts when it isn't reps or time (K238, K239): `steps` is reps under its own
 * word ("3 × 20 steps"), and `run` counts the days of recovery a run needs, with no sets, reps,
 * time or sides. An item without one counts reps, or time when it has a `duration`.
 */
export type ExerciseMeasure = 'steps' | 'run'
export const EXERCISE_MEASURES: readonly ExerciseMeasure[] = ['steps', 'run']

export function isExerciseMeasure(v: unknown): v is ExerciseMeasure {
  return typeof v === 'string' && (EXERCISE_MEASURES as readonly string[]).includes(v)
}

export type Exercise = {
  id: string
  name: string
  /** Steps or a run (K238, K239); absent for reps, or time when it has a `duration`. */
  measure?: ExerciseMeasure
  /** Sets per session; absent when not set, and on a run. */
  sets?: number
  /** Reps per set (steps per set for steps); 0 for a timed exercise, which has a `duration`
   * instead, and for a run. */
  reps: number
  /** Seconds per set for a timed exercise (a plank); absent when it counts reps. */
  duration?: number
  perSide?: boolean
  /** Load in kg (e.g. a 12 kg kettlebell); absent for bodyweight exercises. */
  weight?: number
  /** Weekly goal in days, 0–7. */
  target: number
  /**
   * The group it folds under in the week (K277): trimmed, 1 to 40 characters, and absent when it
   * has none. Items with the same group, whatever its case, sit together under its name.
   */
  group?: string
}

/** What a day of a food or a habit records (K424) besides yes or no, which stores no measure. */
export type LogMeasure = 'light' | 'count'

/** An item that isn't exercise (K424): a food, or a habit (K426). */
export type Food = {
  id: string
  name: string
  /** Weekly goal in days, 0–7. */
  target: number
  /** A traffic light, or a count; absent for yes or no. */
  measure?: LogMeasure
  /** A count's target for a day, 1 to MAX_SETS; only with `measure: "count"`. */
  perDay?: number
  /** What a count counts, "cups": a word (K428) of 1 to MAX_UNIT characters, only with `measure: "count"`. */
  unit?: string
}

/**
 * A cardio item (K90): cycling, running and the like. It has a time, a distance, both or neither,
 * and a weekly goal; no daily target.
 */
export type Cardio = {
  id: string
  name: string
  /** Seconds in all, as an exercise's `duration`; absent when not set. */
  duration?: number
  /** Kilometres, to two decimals; absent when not set. */
  distance?: number
  /** Weekly goal in days, 0–7. */
  target: number
}

/**
 * The days of the week by code, Monday first: an activity's recommended days (K415), in its details
 * and in a programme's document. The API's WEEKDAYS.
 */
export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export type Weekday = (typeof WEEKDAYS)[number]

/**
 * An item's details for a week (D2): its notes in markdown (K43), its text fields by key,
 * `notesHidden` while its notes are hidden from the week (K335), and the days it is best done on
 * (K415), in week order. A key is left out when blank, and
 * `notesHidden` while the notes show, so `{}` is a document with none. The type's field list
 * (src/lib/trackerTypes.ts) names the fields the app shows; other keys are kept, so changing the
 * list never loses text.
 */
export type ItemDetails = {
  notes?: string
  fields?: Record<string, string>
  notesHidden?: true
  recommendedDays?: Weekday[]
}

/**
 * An item's details by week Monday `YYYY-MM-DD`. A week without a row reads another week's
 * (`detailsSource`); a row of `{}` is a week whose details were cleared, and is kept.
 */
export type DetailRows = Record<string, ItemDetails>

/** A section's details by item id, then by week; an item with none is left out. */
export type DetailsMap = Record<string, DetailRows>

/**
 * A section's details as one document per item id: the shape of an export of version 5 or 6, a
 * `-v6` cache and the API's older `details` key in `GET /state`, which is the current week's.
 */
export type DetailsByItem = Record<string, ItemDetails>

/**
 * How a marked day went (DayMark card): done well, done in part, or too difficult. Every kind
 * counts towards the week. Foods only ever take `great`.
 */
export type MarkKind = 'great' | 'partial' | 'missed'
export const MARK_KINDS: readonly MarkKind[] = ['great', 'partial', 'missed']

/** The three marker drawings a box can be filled with, traced from the owner's own (K17). */
export type Drawing = 'zigzag' | 'solid' | 'hatch'
export const DRAWINGS: readonly Drawing[] = ['zigzag', 'solid', 'hatch']

/**
 * A marked day: its kind, and the drawing a press chose for it. The zigzag is the plain kind
 * (`great`), as every mark stored before drawings reads; the others add theirs (`great-solid`,
 * `missed-hatch`). An empty day is `null`.
 */
export type Mark = MarkKind | `${MarkKind}-${Exclude<Drawing, 'zigzag'>}`
/** Every mark, drawing first: the zigzag's three kinds, then the solid's, then the hatch's. */
export const MARKS: readonly Mark[] = DRAWINGS.flatMap((drawing) =>
  MARK_KINDS.map((kind): Mark => (drawing === 'zigzag' ? kind : `${kind}-${drawing}`)),
)

export function markKind(mark: Mark): MarkKind {
  return mark.split('-')[0] as MarkKind
}

export function markDrawing(mark: Mark): Drawing {
  return (mark.split('-')[1] ?? 'zigzag') as Drawing
}

/**
 * How the marks are drawn (DayMark card, K20): the squiggles (the zigzag or the hatch), the solid
 * fill (`filled`, K141), or one symbol per kind, stroked or stamped: a tick, a wave and a wave, or
 * a happy, so-so and so-so face. The device's choice, like the theme; it never changes a stored
 * mark (K21).
 */
export const MARK_SETS = [
  'squiggles',
  'filled',
  'ticks',
  'stamped-ticks',
  'faces',
  'stamped-faces',
] as const
export type MarkSet = (typeof MARK_SETS)[number]

export function isMarkSet(value: unknown): value is MarkSet {
  return MARK_SETS.includes(value as MarkSet)
}

/** One item's week: a mark or `null` for each day, Monday first. */
export type Days = (Mark | null)[]

/** Week Monday `YYYY-MM-DD` → item id → its days Mon–Sun. */
export type Log = Record<string, Record<string, Days>>

/**
 * The sets counted on each day of an item with sets (K198), beside its marks: week Monday → item
 * id → seven counts, Monday first. A count is 1 to MAX_SETS, only on a marked day; 0 is none. A
 * row with no count at all is left out, and so is a week with no row.
 */
export type Counts = Record<string, Record<string, number[]>>

/**
 * A tracker's rest days (K218): week Monday → seven flags, Monday first, true on a rest day. A week
 * with no rest day is left out, and so is a tracker's whole map while it has none. Rest days are
 * the tracker's, not an item's: they never give the week a plan of its own.
 */
export type Rest = Record<string, boolean[]>

/**
 * Rest days as the API and export files word them (K218): week Monday → a 7-bit mask, Monday in
 * bit 0, from 1 to 127. A week with no rest day is left out.
 */
export type RestMasks = Record<string, number>

/** The widest rest mask: all seven days. */
export const ALL_DAYS = 0b1111111

export type PlannerData = { plans: Plans<Exercise>; log: Log }

export type DietData = { plans: Plans<Food>; log: Log }

/**
 * How an Ask turn ended (docs/api.md §3.2): with an answer (`end_turn`, or `max_tokens` cut
 * short), or without one, keeping only its question.
 */
export type AskStop = 'end_turn' | 'max_tokens' | 'refused' | 'error' | 'cancelled'

/** One question in an Ask conversation and its answer, text only. Times are Unix seconds. */
export type AskTurn = { question: string; answer: string; stop: AskStop; askedAt: number }

/** An Ask conversation as the API keeps it and exports it; keys camelCase, as the rest of the API's. */
export type Conversation = {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  turns: AskTurn[]
}

export type Settings = {
  accent: string
  dailyPick: number
  /** Foods a day (K57): a day whose food marks reach it turns green. */
  foodPick: number
  /**
   * Daily goal (K85): whether the daily picks apply at all. Off, Edit plan has no steppers, no
   * day turns green, and Ask and the AI connections get no daily target; the picks are kept.
   */
  dailyGoal: boolean
  /** My goals: the person's own words about what they are aiming for; Ask and the MCP read them. */
  goals: string
  /** Your limits (K107): what the person has to work around; read like the goals. */
  limits: string
  theme: Theme
  /** How marked days are drawn; the device's choice. */
  markSet: MarkSet
  /** The week's title (K131): its dates, or its number. Saved with the account (K132). */
  weekTitle: WeekTitle
}

/** The week titled by its dates ("9–15 November") or its number ("Week 46"; K131). */
export const WEEK_TITLES = ['dates', 'number'] as const
export type WeekTitle = (typeof WEEK_TITLES)[number]
export function isWeekTitle(v: unknown): v is WeekTitle {
  return (WEEK_TITLES as readonly unknown[]).includes(v)
}

/**
 * How a rest day looks in the week (K218): a band down its column, or its name only. Saved with
 * the account; the API's REST_LOOKS.
 */
export const REST_LOOKS = ['band', 'name'] as const
export type RestLook = (typeof REST_LOOKS)[number]
export function isRestLook(v: unknown): v is RestLook {
  return (REST_LOOKS as readonly unknown[]).includes(v)
}
/** Band until the account's look is known (K218), as the API's default. */
export const DEFAULT_REST_LOOK: RestLook = 'band'

/**
 * The days the week shows: Mon–Sun (`week`), or today and the 6 or 13 days before it (`last7`,
 * `last14`). Saved with the account; the API's WEEK_VIEWS.
 */
export const WEEK_VIEWS = ['week', 'last7', 'last14'] as const
export type WeekView = (typeof WEEK_VIEWS)[number]
export function isWeekView(v: unknown): v is WeekView {
  return (WEEK_VIEWS as readonly unknown[]).includes(v)
}
/** Mon–Sun until the account's view is known, as the API's default. */
export const DEFAULT_WEEK_VIEW: WeekView = 'week'

/**
 * How the activity page sets its sections apart (Settings › Labs): tiles, dividers or header
 * bands. Saved with the account; the API's SECTION_LOOKS.
 */
export const SECTION_LOOKS = ['tiles', 'dividers', 'bands'] as const
export type SectionLook = (typeof SECTION_LOOKS)[number]
export function isSectionLook(v: unknown): v is SectionLook {
  return (SECTION_LOOKS as readonly unknown[]).includes(v)
}
/** Tiles until the account's look is known, as the API's default. */
export const DEFAULT_SECTION_LOOK: SectionLook = 'tiles'

/**
 * Where the activity page shows an activity's group (Settings › Labs, Activity group): in
 * brackets after its name (`name`, K407) or as a Group section of its own (`section`, K408).
 * Saved with the account; the API's GROUP_LAYOUTS.
 */
export const GROUP_LAYOUTS = ['name', 'section'] as const
export type GroupLayout = (typeof GROUP_LAYOUTS)[number]
export function isGroupLayout(v: unknown): v is GroupLayout {
  return (GROUP_LAYOUTS as readonly unknown[]).includes(v)
}
/** The name line until the account's layout is known, as the API's default (K407). */
export const DEFAULT_GROUP_LAYOUT: GroupLayout = 'name'

/**
 * The most of the page Today's tiles take together, in percent (Settings › Labs, Width of Today,
 * K440). Folded they take all of it. Saved with the account; the API's TODAY_WIDTHS.
 */
export const TODAY_WIDTHS = [50, 75, 100] as const
export type TodayWidth = (typeof TODAY_WIDTHS)[number]
export function isTodayWidth(v: unknown): v is TodayWidth {
  return (TODAY_WIDTHS as readonly unknown[]).includes(v)
}
/** Until the account's width is known, as for one never set. */
export const DEFAULT_TODAY_WIDTH: TodayWidth = 75

/**
 * Today's highlight (Settings › Labs, K363; named Today's border at first, K352, hence the key):
 * None, or today's day name filled in one of five colours, Orange first. Saved with the account;
 * the API's TODAY_BORDERS.
 */
export const TODAY_BORDERS = ['none', 'orange', 'pale-red', 'ink', 'violet', 'sand'] as const
export type TodayBorder = (typeof TODAY_BORDERS)[number]
export function isTodayBorder(v: unknown): v is TodayBorder {
  return (TODAY_BORDERS as readonly unknown[]).includes(v)
}
/** None until the account's border is known, as the API reads a border never set. */
export const DEFAULT_TODAY_BORDER: TodayBorder = 'none'

/**
 * Recommended days' colour (Settings › Labs, K416): None, or the border of a box still to do on one
 * of its activity's recommended days, Violet first. Saved with the account; the API's
 * RECOMMENDED_COLOURS.
 */
export const RECOMMENDED_COLOURS = [
  'none',
  'violet',
  'orange',
  'amber',
  'ink',
  'blue',
  'dark-green',
  'light-green',
] as const
export type RecommendedColour = (typeof RECOMMENDED_COLOURS)[number]
export function isRecommendedColour(v: unknown): v is RecommendedColour {
  return (RECOMMENDED_COLOURS as readonly unknown[]).includes(v)
}
/** Violet until the account's colour is known, as an account that never set one reads. */
export const DEFAULT_RECOMMENDED_COLOUR: RecommendedColour = 'violet'

/**
 * The activity names' and the sidebar's text size on a laptop or desktop (Settings › Labs, K391):
 * a whole percent of the size the text had, changed in steps of 5. The range is the API's
 * MIN_TEXT_SIZE and MAX_TEXT_SIZE.
 */
export const MIN_TEXT_SIZE = 70
export const MAX_TEXT_SIZE = 110
export const TEXT_SIZE_STEP = 5
export const DEFAULT_NAME_SIZE = 90
export const DEFAULT_SIDEBAR_SIZE = 75
/**
 * The size of the whole interface on a laptop or desktop (Settings › Labs, K410): a percent in the
 * text sizes' range and steps. The names' and the sidebar's are shares of it.
 */
export const DEFAULT_UI_SIZE = 100
export function isTextSize(v: unknown): v is number {
  return Number.isInteger(v) && (v as number) >= MIN_TEXT_SIZE && (v as number) <= MAX_TEXT_SIZE
}

/**
 * How many clicks of a mouse wheel, at a tracker's edge, move on to the next (Settings › Labs ›
 * Scrolling, K420, K500): the edge push's size for a mouse (K345). The range is the API's
 * MIN_WHEEL_CLICKS and MAX_WHEEL_CLICKS. Two until the account's is known (K436); it was three from K420, four before.
 */
export const MIN_WHEEL_CLICKS = 1
export const MAX_WHEEL_CLICKS = 6
export const DEFAULT_WHEEL_CLICKS = 2
export function isWheelClicks(v: unknown): v is number {
  return (
    Number.isInteger(v) && (v as number) >= MIN_WHEEL_CLICKS && (v as number) <= MAX_WHEEL_CLICKS
  )
}
/**
 * Settings › Labs › Scrolling (K500): how much it takes to change tracker, saved as the wheel's
 * clicks. Sensitive also takes two small scrolls of a trackpad (K498); Normal wants a big one.
 */
export type Scrolling = 'normal' | 'sensitive'
export const SCROLLING_CLICKS: Record<Scrolling, number> = { sensitive: 2, normal: 3 }
/** The choice a saved count is: the setting was a number from 1 to 6 until K500. */
export function scrollingOf(clicks: number): Scrolling {
  return clicks < SCROLLING_CLICKS.normal ? 'sensitive' : 'normal'
}

/**
 * A rest day's colour (K218): one of the four measured pairs of ink and band (K225), each the
 * tokens `rest-<colour>` and `rest-band-<colour>`. Saved with the account; the API's REST_COLOURS.
 */
export const REST_COLOURS = ['green', 'blue', 'violet', 'sand'] as const
export type RestColour = (typeof REST_COLOURS)[number]
export function isRestColour(v: unknown): v is RestColour {
  return (REST_COLOURS as readonly unknown[]).includes(v)
}
/** Green until the account's colour is known (K218), as the API's default. */
export const DEFAULT_REST_COLOUR: RestColour = 'green'

/** Exercise plans per week plus the log: `{ plans, log }`. */
export const DATA_KEY = 'tracker-v2'
/** Food plans per week plus the diet log. */
export const DIET_KEY = 'tracker-diet-v2'
/** Which groups are open on this device (openGroups); signing out clears it. */
export const OPEN_GROUPS_KEY = 'tracker-open-groups-v1'
export const SETTINGS_KEY = 'tracker-settings-v1'
/**
 * The earlier single-list format (`{ exercises, log }` and `{ foods, log }`; the exercise one is the
 * design prototype's, under its old `exercise-planner-v1` name). Read to migrate when v2 data is
 * missing or unreadable; never written or deleted, apart from `migrateKeyPrefix` moving it.
 */
export const LEGACY_DATA_KEY = 'tracker-v1'
export const LEGACY_DIET_KEY = 'tracker-diet-v1'

export const MIN_TARGET = 0
export const MAX_TARGET = 7
export const MIN_DAILY_PICK = 1
export const MAX_DAILY_PICK = 8
export const NEW_EXERCISE_TARGET = 3
export const MAX_WEIGHT = 500
export const MAX_SETS = 20
/**
 * The most days of recovery a run's day counts (K240). Its stored count is the days plus one, 1 to
 * `RECOVERY_MAX + 1`, since a count of 0 is none.
 */
export const RECOVERY_MAX = 3
export const MAX_DURATION = 3600
export const NEW_FOOD_TARGET = 3
/** A habit's starting goal (K426): every day. */
export const NEW_HABIT_TARGET = 7
/** The longest unit a count takes (K424). */
export const MAX_UNIT = 20
export const NEW_CARDIO_TARGET = 3
/** A cardio item's time in seconds (a day) and its distance in km, as the API's. */
export const MAX_CARDIO_DURATION = 86_400
export const MAX_DISTANCE = 1000
/**
 * A plan item's note's length, in characters (code points, as Python counts them): the notes an
 * export of version 4 or a `-v3` cache carries in its plans (K43), which lift into details.
 */
export const MAX_NOTES = 500
/** My goals' length, in characters (code points, as Python counts them). */
export const MAX_GOALS = 1000
/** Your limits' length, in characters (code points, as Python counts them; K107). */
export const MAX_LIMITS = 1000
/** An item's details: its notes in code points, each field's text in code points, how many fields,
 * and the whole document as the API stores it (compact JSON, UTF-8) in bytes. As the API's. */
export const MAX_DETAILS_NOTES = 20_000
/** A notes field shows its count from here, near the limit (TextArea card; ItemPage card). */
export const NOTES_COUNT_FROM = 19_000
export const MAX_FIELD = 500
export const MAX_FIELDS = 32
export const MAX_DETAILS_BYTES = 32 * 1024
/** An item's id, in characters: the bounds of the API's ticks and details paths. */
export const MAX_ITEM_ID = 128
/** A details field's key: lower case, a letter first, at most 32 characters. */
const FIELD_KEY = /^[a-z][a-z0-9_]{0,31}$/
const WEEK_KEY = /^\d{4}-\d{2}-\d{2}$/

export const DEFAULT_SETTINGS: Settings = {
  accent: '#30d158',
  dailyPick: 3,
  foodPick: 2,
  dailyGoal: true,
  goals: '',
  limits: '',
  theme: 'system',
  markSet: 'squiggles',
  weekTitle: 'dates',
}

export function defaultExercises(): Exercise[] {
  return [
    { id: 'pu', name: 'Push-ups', reps: 10, target: 4 },
    { id: 'pl', name: 'Pull-ups', reps: 3, target: 4 },
    { id: 'sq', name: 'Squats', reps: 15, target: 4 },
    { id: 'be', name: 'Back extensions', reps: 12, target: 3 },
    { id: 'kh', name: 'Kettlebell halos', reps: 8, perSide: true, target: 3 },
  ]
}

export function defaultFoods(): Food[] {
  return [
    { id: 'veg', name: 'Vegetables', target: 7 },
    { id: 'fruit', name: 'Fruit', target: 5 },
    { id: 'fish', name: 'Fish', target: 2 },
    { id: 'nuts', name: 'Nuts', target: 3 },
  ]
}

/** No plan holds cardio until the person adds some: an account from before it shows none (K90). */
export function defaultCardio(): Cardio[] {
  return []
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function toInt(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback
}

export function parseJson(raw: string | null): unknown {
  if (raw === null) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** A positive number rounded to 2 decimals and capped at `max`; `undefined` for anything else. */
function twoPlaces(v: unknown, max: number): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined
  // Round before the sign check, so a tiny value like 0.004 can't come out as 0.
  const n = Math.round(v * 100) / 100
  return n > 0 ? Math.min(max, n) : undefined
}

/** A usable weight in kg, rounded to 2 decimals and capped; `undefined` means "no weight". */
export function normaliseWeight(v: unknown): number | undefined {
  return twoPlaces(v, MAX_WEIGHT)
}

/** A usable distance in km, rounded to 2 decimals and capped, as a weight; `undefined` for none. */
export function normaliseDistance(v: unknown): number | undefined {
  return twoPlaces(v, MAX_DISTANCE)
}

/** Spaces, tabs and line breaks off both ends, as Python's `strip(" \t\n\r")`. */
function trimBlank(s: string): string {
  return s.replace(/^[ \t\n\r]+|[ \t\n\r]+$/g, '')
}

/** A string's length in code points, as Python counts it. */
export function codePoints(s: string): number {
  let n = 0
  for (const _ of s) n++
  return n
}

/**
 * A usable text: a string with spaces, tabs and line breaks trimmed from its ends, cut to `limit`
 * code points and trimmed again; undefined for anything else or for nothing left. The API's
 * `normalise_text` does the same (the shared fixtures hold both to it).
 */
export function normaliseText(v: unknown, limit: number): string | undefined {
  if (typeof v !== 'string') return undefined
  return trimBlank(Array.from(trimBlank(v)).slice(0, limit).join('')) || undefined
}

/** A plan item's note from a version 4 export or a `-v3` cache (K43), cut to MAX_NOTES. */
export function normaliseNotes(v: unknown): string | undefined {
  return normaliseText(v, MAX_NOTES)
}

/**
 * My goals: text cut to MAX_GOALS characters; '' for anything that isn't a string or for nothing
 * left. The API's `normalise_goals` does the same.
 */
export function normaliseGoals(v: unknown): string {
  return cutText(v, MAX_GOALS)
}

/** Your limits (K107), as `normaliseGoals` reads the goals. The API's `normalise_limits` too. */
export function normaliseLimits(v: unknown): string {
  return cutText(v, MAX_LIMITS)
}

/** `normaliseText`, but '' rather than undefined for nothing usable: Ask's titles and turns. */
export function cutText(v: unknown, max: number): string {
  return normaliseText(v, max) ?? ''
}

/**
 * Text fields: keys matching FIELD_KEY, any of them (D2), with text cut to MAX_FIELD code points;
 * blanks drop out, and the first MAX_FIELDS that remain are kept. As the API's `normalise_fields`.
 */
export function normaliseFields(v: unknown): Record<string, string> {
  const fields: Record<string, string> = {}
  if (!isRecord(v)) return fields
  let kept = 0
  for (const [key, raw] of Object.entries(v)) {
    if (kept === MAX_FIELDS) break
    const text = normaliseText(raw, MAX_FIELD)
    if (text !== undefined && FIELD_KEY.test(key)) {
      fields[key] = text
      kept++
    }
  }
  return fields
}

/**
 * Recommended days (K415): the codes in WEEKDAYS that a list holds, in week order, each once;
 * anything else drops out. As the API's `normalise_weekdays`.
 */
export function normaliseWeekdays(v: unknown): Weekday[] {
  return Array.isArray(v) ? WEEKDAYS.filter((day) => v.includes(day)) : []
}

/**
 * An item's details document, or null when `v` is not an object. Blank notes and an empty `fields`
 * are left out, so an item with no details is `{}`. `notesHidden` stays only as `true` (K335):
 * anything else is notes on show, and leaves it out. Other keys are dropped. The keys come in one
 * order, notes, fields, notesHidden, then recommendedDays (K415, left out with no day), so two copies of a document compare as the same text.
 * The size cap is separate (`detailsFit`): normalising never refuses. As the API's
 * `normalise_details`.
 */
export function normaliseDetails(v: unknown): ItemDetails | null {
  if (!isRecord(v)) return null
  const out: ItemDetails = {}
  const notes = normaliseText(v.notes, MAX_DETAILS_NOTES)
  if (notes !== undefined) out.notes = notes
  const fields = normaliseFields(v.fields)
  if (Object.keys(fields).length) out.fields = fields
  if (v.notesHidden === true) out.notesHidden = true
  const days = normaliseWeekdays(v.recommendedDays)
  if (days.length) out.recommendedDays = days
  return out
}

/** Whether a document is within MAX_DETAILS_BYTES as the API stores it (compact UTF-8 JSON). */
export function detailsFit(details: ItemDetails): boolean {
  return new TextEncoder().encode(JSON.stringify(details)).length <= MAX_DETAILS_BYTES
}

/**
 * Whether a document holds nothing: no notes, no fields, no recommended days, and notes on show. A document that only
 * hides the notes (K335) is not empty: notes written into it later stay hidden.
 */
export function isEmptyDetails(details: ItemDetails | undefined): boolean {
  return (
    !details ||
    (details.notes === undefined &&
      details.fields === undefined &&
      details.notesHidden === undefined &&
      details.recommendedDays === undefined)
  )
}

/**
 * An id the API's ticks and details paths can name: 1 to MAX_ITEM_ID characters, and never
 * `__proto__` (assigning it would set an object's prototype instead).
 */
export function isItemId(id: string): boolean {
  const n = codePoints(id)
  return n >= 1 && n <= MAX_ITEM_ID && id !== '__proto__'
}

/**
 * An id the details path can name in one segment: an item id with no `/`, and not `.` or `..`.
 * The API decodes `%2F` before routing, and the browser folds dot segments out of a path, so a
 * write for such an id would never reach its item and would be retried for good (D6). The app
 * makes no such id (`newId` is `x` and base36), but an import or an old plan can carry one: its
 * plan and marks work, its notes and details can't be saved. The API's `check_details_id` agrees.
 */
export function isDetailsId(id: string): boolean {
  return isItemId(id) && !id.includes('/') && id !== '.' && id !== '..'
}

/**
 * A section's details from a file, the cache or the API: a usable document per usable item id.
 * Documents that are empty or over the size cap drop out. As the API's `normalise_details_map`.
 */
export function normaliseDetailsMap(v: unknown): DetailsByItem {
  const out: DetailsByItem = {}
  if (!isRecord(v)) return out
  for (const [id, raw] of Object.entries(v)) {
    const details = normaliseDetails(raw)
    if (isItemId(id) && details && !isEmptyDetails(details) && detailsFit(details)) {
      out[id] = details
    }
  }
  return out
}

/**
 * A week key's date, at noon local time so a clock change moves no day, or null when the key isn't
 * `YYYY-MM-DD` or isn't a real date (`2026-02-30`). A year before 100 is read as written, as
 * Python's `date.fromisoformat` reads it, not as 19xx.
 */
export function realDate(key: string): Date | null {
  if (!WEEK_KEY.test(key)) return null
  const [y, m, d] = key.split('-').map(Number)
  const day = new Date(2000, m! - 1, d!, 12)
  day.setFullYear(y!, m! - 1, d!)
  return day.getFullYear() === y && day.getMonth() === m! - 1 && day.getDate() === d ? day : null
}

/** A date as a week key, `YYYY-MM-DD`, its year in four digits as the API writes it. */
export function isoKey(d: Date): string {
  const pad = (n: number, width: number) => String(n).padStart(width, '0')
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`
}

/** A real Monday as `YYYY-MM-DD`: the week of a details row, as the API's `is_monday` checks it. */
export function isMonday(v: unknown): v is string {
  return typeof v === 'string' && realDate(v)?.getDay() === 1
}

/**
 * An item's rows from a file, the cache or the API: a usable document per Monday. A cleared week's
 * `{}` stays, since it is that week's own row (D2). Null when none is left.
 */
function detailRows(v: unknown): DetailRows | null {
  if (!isRecord(v)) return null
  const out: DetailRows = {}
  for (const [week, raw] of Object.entries(v)) {
    const doc = normaliseDetails(raw)
    if (isMonday(week) && doc && detailsFit(doc)) out[week] = doc
  }
  return Object.keys(out).length ? out : null
}

/**
 * A section's details by item and week, from a version 7 file, the cache or the API's
 * `detailsByWeek`: the rows of each usable item id, an item with none left out. As the API's
 * `normalise_details_by_week`.
 */
export function normaliseDetailsByWeek(v: unknown): DetailsMap {
  const out: DetailsMap = {}
  if (!isRecord(v)) return out
  for (const [id, raw] of Object.entries(v)) {
    const rows = detailRows(raw)
    if (isItemId(id) && rows) out[id] = rows
  }
  return out
}

/**
 * Plan notes as details (D3), from an export of version 4 or older or a `-v3` cache: per item, the
 * note from the latest week whose copy of the item has one, the first such copy in that week. Only
 * items the plan keeps count. As the API's `lift_notes`, and its migration 7.
 */
export function liftNotes(v: unknown, normalise: (item: unknown) => object | null): DetailsByItem {
  const out: DetailsByItem = {}
  if (!isRecord(v)) return out
  const weeks = Object.keys(v)
    .filter((week) => WEEK_KEY.test(week) && Array.isArray(v[week]))
    .sort()
    .reverse()
  for (const week of weeks) {
    for (const raw of v[week] as unknown[]) {
      if (normalise(raw) === null) continue
      const { id, notes: rawNotes } = raw as { id: string; notes?: unknown }
      const notes = normaliseNotes(rawNotes)
      if (notes !== undefined && isItemId(id) && !Object.hasOwn(out, id)) out[id] = { notes }
    }
  }
  return out
}

/**
 * An exercise as stored: a strength or mobility item. Steps (K238) keeps every field reps does,
 * and no time; a run (K239) keeps its weight and goal and drops its sets, time and sides, with
 * reps 0. Any of them keeps its group (K277). As the API's `normalise_exercise`.
 */
export function normaliseExercise(v: unknown): Exercise | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.name !== 'string') return null
  const weight = normaliseWeight(v.weight)
  const target = clamp(toInt(v.target, NEW_EXERCISE_TARGET), MIN_TARGET, MAX_TARGET)
  const measure = isExerciseMeasure(v.measure) ? v.measure : undefined
  if (measure === 'run') {
    return {
      id: v.id,
      name: v.name,
      measure,
      reps: 0,
      ...(weight !== undefined ? { weight } : {}),
      target,
      ...groupOf(v.group),
    }
  }
  const sets = toInt(v.sets, 0)
  // Steps counts reps under its own word, so it has no time.
  const duration = measure ? 0 : toInt(v.duration, 0)
  // An item keeps no `notes` (D3): they are the item's details, kept by week.
  return {
    id: v.id,
    name: v.name,
    ...(measure ? { measure } : {}),
    ...(sets > 0 ? { sets: Math.min(MAX_SETS, sets) } : {}),
    reps: Math.max(0, toInt(v.reps, 0)),
    ...(duration > 0 ? { duration: Math.min(MAX_DURATION, duration) } : {}),
    ...(typeof v.perSide === 'boolean' ? { perSide: v.perSide } : {}),
    ...(weight !== undefined ? { weight } : {}),
    target,
    ...groupOf(v.group),
  }
}

/** An item's group as stored (K277): `{ group }` when it has one, else nothing. */
function groupOf(v: unknown): { group?: string } {
  const group = normaliseGroup(v)
  return group === undefined ? {} : { group }
}

/**
 * A mobility item: an exercise's sets, reps or hold time and each side, with no weight (W8). As
 * the API's `normalise_mobility`.
 */
export function normaliseMobility(v: unknown): Exercise | null {
  const e = normaliseExercise(v)
  if (e) delete e.weight
  return e
}

/**
 * A count's unit as stored (K424): trimmed, at most MAX_UNIT characters; '' for none. It is a word
 * (K428), so text with no letter in it is none.
 */
export function normaliseUnit(v: unknown): string {
  if (typeof v !== 'string') return ''
  const unit = [...v.trim()].slice(0, MAX_UNIT).join('').trim()
  return /\p{L}/u.test(unit) ? unit : ''
}

/**
 * A food or a habit (K424, K426): `perDay` and `unit` only on a count, and yes or no as no
 * measure. As the API's normaliser; `fixtures/measures.json` holds the two to the same cases.
 */
export function normaliseFood(v: unknown): Food | null {
  return normaliseLogged(v, NEW_FOOD_TARGET)
}

/** A habit (K426): a food's rules, with every day as its goal when it has none. */
export function normaliseHabit(v: unknown): Food | null {
  return normaliseLogged(v, NEW_HABIT_TARGET)
}

function normaliseLogged(v: unknown, newTarget: number): Food | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.name !== 'string') return null
  const unit = v.measure === 'count' ? normaliseUnit(v.unit) : ''
  return {
    id: v.id,
    name: v.name,
    target: clamp(toInt(v.target, newTarget), MIN_TARGET, MAX_TARGET),
    ...(v.measure === 'light' ? { measure: 'light' as const } : {}),
    ...(v.measure === 'count'
      ? {
          measure: 'count' as const,
          perDay: clamp(Number.isInteger(v.perDay) ? Number(v.perDay) : 1, 1, MAX_SETS),
          ...(unit ? { unit } : {}),
        }
      : {}),
  }
}

/**
 * A cardio item: its time in whole seconds and its distance in km, each only when above zero, and
 * nothing of an exercise's. As the API's `normalise_cardio`.
 */
export function normaliseCardio(v: unknown): Cardio | null {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.name !== 'string') return null
  const duration = toInt(v.duration, 0)
  const distance = normaliseDistance(v.distance)
  return {
    id: v.id,
    name: v.name,
    ...(duration > 0 ? { duration: Math.min(MAX_CARDIO_DURATION, duration) } : {}),
    ...(distance !== undefined ? { distance } : {}),
    target: clamp(toInt(v.target, NEW_CARDIO_TARGET), MIN_TARGET, MAX_TARGET),
  }
}

export function isMark(v: unknown): v is Mark {
  return typeof v === 'string' && (MARKS as readonly string[]).includes(v)
}

/** One stored day: a mark as it is, a `true` from before marks had kinds as `great`, else empty. */
export function normaliseMark(v: unknown): Mark | null {
  if (v === true) return 'great'
  return isMark(v) ? v : null
}

export function normaliseLog(v: unknown): Log {
  const log: Log = {}
  if (!isRecord(v)) return log
  for (const [week, entries] of Object.entries(v)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(week) || !isRecord(entries)) continue
    const out: Record<string, Days> = {}
    for (const [id, days] of Object.entries(entries)) {
      if (!Array.isArray(days)) continue
      out[id] = Array.from({ length: 7 }, (_, i) => normaliseMark(days[i]))
    }
    log[week] = out
  }
  return log
}

/** `{ counts }` when there are any, else nothing: a section leaves the key out while it has none. */
export function withCounts(counts: Counts | undefined): { counts?: Counts } {
  return counts && Object.keys(counts).length ? { counts } : {}
}

/** One stored count (K198): a whole number from 0 to MAX_SETS, else 0 (none). */
export function normaliseCount(v: unknown): number {
  return Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAX_SETS ? (v as number) : 0
}

/**
 * Stored counts, read against the log they sit beside (K198): seven counts per row, each a whole
 * number from 0 to MAX_SETS, and kept only on a day `log` marks. A row left with no count is
 * dropped, and so is a week left with no row. As the API's `normalise_counts`.
 */
export function normaliseCounts(v: unknown, log: Log): Counts {
  const counts: Counts = {}
  if (!isRecord(v)) return counts
  for (const [week, entries] of Object.entries(v)) {
    if (!Object.hasOwn(log, week) || !isRecord(entries)) continue
    const out: Record<string, number[]> = {}
    for (const [id, days] of Object.entries(entries)) {
      const marks = log[week]![id]
      if (!Array.isArray(days) || !marks) continue
      const row = Array.from({ length: 7 }, (_, i) =>
        (marks[i] ?? null) === null ? 0 : normaliseCount(days[i]),
      )
      if (row.some((n) => n > 0)) out[id] = row
    }
    if (Object.keys(out).length) counts[week] = out
  }
  return counts
}

/** `{ rest }` when there are any, else nothing: a section leaves the key out while it has none. */
export function withRest<T extends Rest | RestMasks>(rest: T | undefined): { rest?: T } {
  return rest && Object.keys(rest).length ? { rest } : {}
}

/**
 * Cached rest days (K218): seven flags per real Monday, each true only when it is `true`. A week
 * left with no rest day drops, and so does anything that isn't a list.
 */
export function normaliseRest(v: unknown): Rest {
  const rest: Rest = {}
  if (!isRecord(v)) return rest
  for (const [week, days] of Object.entries(v)) {
    if (!isMonday(week) || !Array.isArray(days)) continue
    const row = Array.from({ length: 7 }, (_, i) => days[i] === true)
    if (row.some(Boolean)) rest[week] = row
  }
  return rest
}

/**
 * Rest days from the API or a file (K218), `{monday: mask}`: a key that isn't a real Monday drops,
 * as does a value that isn't a whole number from 1 to 127. As the API's `normalise_rest`.
 */
export function normaliseRestMasks(v: unknown): RestMasks {
  const out: RestMasks = {}
  if (!isRecord(v)) return out
  for (const [week, n] of Object.entries(v)) {
    if (isMonday(week) && Number.isInteger(n) && (n as number) >= 1 && (n as number) <= ALL_DAYS) {
      out[week] = n as number
    }
  }
  return out
}

/** Rest masks as the stores keep rest days: seven flags per week, Monday in bit 0. */
export function restFromMasks(masks: RestMasks): Rest {
  return Object.fromEntries(
    Object.entries(masks).map(([week, mask]) => [
      week,
      Array.from({ length: 7 }, (_, i) => ((mask >> i) & 1) === 1),
    ]),
  )
}

/** The stores' rest days as masks, as the API and files word them; a week with none drops. */
export function restToMasks(rest: Rest): RestMasks {
  const out: RestMasks = {}
  for (const [week, days] of Object.entries(rest)) {
    const mask = days.reduce((m, on, i) => (on && i < 7 ? m | (1 << i) : m), 0)
    if (mask) out[week] = mask
  }
  return out
}

export function normalisePlans<T>(v: unknown, normalise: (item: unknown) => T | null): Plans<T> {
  const plans: Plans<T> = {}
  if (!isRecord(v)) return plans
  for (const [week, items] of Object.entries(v)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(week) || !Array.isArray(items)) continue
    plans[week] = items.map(normalise).filter((it): it is T => it !== null)
  }
  return plans
}

export type TrackedData<T> = { plans: Plans<T>; log: Log }

/**
 * Coerce stored data into `{ plans, log }`, each field falling back on its own. Without v2 data, a
 * legacy single-list payload migrates: its list becomes the plan for every week it logged and for
 * `currentWeek`, so every week looks as it did before. With neither, plans start empty and the
 * stores show the defaults until something is changed.
 */
function parseTracked<T>(
  raw: string | null,
  legacyRaw: string | null,
  currentWeek: string,
  legacyListKey: 'exercises' | 'foods',
  normalise: (item: unknown) => T | null,
  defaults: () => T[],
): TrackedData<T> {
  const parsed = parseJson(raw)
  if (isRecord(parsed)) {
    return { plans: normalisePlans(parsed.plans, normalise), log: normaliseLog(parsed.log) }
  }
  if (legacyRaw === null) return { plans: {}, log: {} }
  const legacy = parseJson(legacyRaw)
  const list =
    isRecord(legacy) && Array.isArray(legacy[legacyListKey])
      ? (legacy[legacyListKey] as unknown[]).map(normalise).filter((it): it is T => it !== null)
      : defaults()
  const log = normaliseLog(isRecord(legacy) ? legacy.log : undefined)
  const plans: Plans<T> = {}
  for (const week of new Set([...Object.keys(log), currentWeek])) {
    plans[week] = list.map((it) => ({ ...it }))
  }
  return { plans, log }
}

export function parsePlannerData(
  raw: string | null,
  legacyRaw: string | null,
  currentWeek: string,
): PlannerData {
  return parseTracked(raw, legacyRaw, currentWeek, 'exercises', normaliseExercise, defaultExercises)
}

export function parseDietData(
  raw: string | null,
  legacyRaw: string | null,
  currentWeek: string,
): DietData {
  return parseTracked(raw, legacyRaw, currentWeek, 'foods', normaliseFood, defaultFoods)
}

/** The settings that belong to the person rather than the device: not the theme, totals or marks. */
export type PortableSettings = Pick<
  Settings,
  'accent' | 'dailyPick' | 'foodPick' | 'goals' | 'limits'
> & {
  /**
   * Daily goal (K85), left out where it isn't known (a cache, file or tab from before it), which
   * reads as on and, sent to the API, keeps the saved one.
   */
  dailyGoal?: boolean
  /** The week's title (K131), left out where it isn't known, as `dailyGoal`: it reads as dates. */
  weekTitle?: WeekTitle
  /**
   * The press animation (K204), saved with the account (K206). Left out while unpicked or not
   * known: it then plays Pop, or None under reduced motion, and a body without it keeps the
   * account's.
   */
  pressAnimation?: PressAnimation
  /**
   * Rest days, Band or Name only, and Rest day colour (K218), saved with the account. Each is left
   * out where it isn't known (a cache, file or tab from before them): it then shows Band in Green,
   * and a body without it keeps the account's (K222).
   */
  restLook?: RestLook
  restColour?: RestColour
  /**
   * The week view, Mon–Sun, Last 7 days or Last 14 days, saved with the account. Left out where it
   * isn't known (a cache, file or tab from before it): it then shows Mon–Sun, and a body without
   * it keeps the account's.
   */
  weekView?: WeekView
  /**
   * Shade even weeks, saved with the account: whether Last 7 days, Last 14 days and a phone's
   * strip give even-numbered weeks a darker background. Left out where it isn't known (a cache,
   * file or tab from before it): it then reads as off, and a body without it keeps the account's.
   */
  shadeWeeks?: boolean
  /**
   * How the activity page sets its sections apart (Labs), saved with the account. Left out where
   * it isn't known (a cache, file or tab from before it): it then reads as tiles, and a body
   * without it keeps the account's.
   */
  sectionLook?: SectionLook
  /**
   * Where the activity page shows an activity's group (Labs, K407, K408), saved with the account.
   * Left out where it isn't known (a cache, file or tab from before it): it then reads as the name
   * line, and a body without it keeps the account's.
   */
  groupLayout?: GroupLayout
  /**
   * Settings › Labs › Width of Today (K440), left out while unknown, which the app reads as
   * DEFAULT_TODAY_WIDTH.
   */
  todayWidth?: TodayWidth
  /**
   * Names under the icons (Labs, K336), saved with the account: whether the bar's and the week
   * band's icons show their names under them. Left out where it isn't known (a cache, file or tab
   * from before it): it then reads as off, icons only, and a body without it keeps the account's.
   */
  iconNames?: boolean
  /**
   * The header experiment's one Labs setting left, saved with the account: Today's highlight
   * (K363, still `todayBorder`, K352). Left out where it isn't known (a cache, file or tab from
   * before it): it then reads as None, and a body without it keeps the account's. The account's
   * `todayFill` (K353) draws nothing since K363, and its `nameTitle` (K350) nothing since K373,
   * when Tracker name as the title became everyone's header: the app reads neither and never
   * sends them, so the server keeps what it holds.
   */
  todayBorder?: TodayBorder
  /**
   * Recommended days' colour (Labs, K416), saved with the account. Left out where it isn't known (a
   * cache, file or tab from before it): it then reads as Violet, and a body without it keeps the
   * account's.
   */
  recommendedColour?: RecommendedColour
  /**
   * The activity names' and the sidebar's text size on a laptop or desktop (Labs, K391), saved with
   * the account: a percent of the size each had. Left out where it isn't known (a cache, file or
   * tab from before it): it then reads as DEFAULT_NAME_SIZE or DEFAULT_SIDEBAR_SIZE, and a
   * body without it keeps the account's.
   */
  nameSize?: number
  sidebarSize?: number
  /**
   * The size of the whole interface on a laptop or desktop (Labs, K410), saved with the account as
   * the text sizes are. Left out where it isn't known: it then reads as DEFAULT_UI_SIZE.
   */
  uiSize?: number
  /**
   * How many clicks of a mouse wheel move on to the next tracker (Labs, K420), saved with the
   * account as the sizes are. Left out where it isn't known: it then reads as
   * DEFAULT_WHEEL_CLICKS.
   */
  wheelClicks?: number
  /** Each type's item-page arrangement (K66, P29); left out while every page has the default. */
  itemSections?: ItemSections
}

/**
 * Portable settings as a tab or its cache knows them. `goals` is absent when the tab hasn't read
 * them from the server or had them from the person: a cache written by a tab from before My goals
 * has none, and sending a stand-in would erase the saved ones (F1). `limits` is absent the same
 * way (K107). (`dailyGoal` is optional in PortableSettings already, for the same reason.)
 */
export type KnownSettings = Omit<PortableSettings, 'goals' | 'limits'> & {
  goals?: string
  limits?: string
}

/**
 * Any `#rrggbb` accent, daily picks for exercises and foods clamped to 1–8, each falling back to
 * its default, Daily goal only when it is a boolean, the week title only when it is one of
 * WEEK_TITLES, the press animation only when it is one of its choices (K206), the rest look and
 * colour each only when it is one of REST_LOOKS and REST_COLOURS (K218), the week view only when
 * it is one of WEEK_VIEWS, Shade even weeks only when it is a boolean, the section look only when it is one of SECTION_LOOKS, the group layout only when it is one of GROUP_LAYOUTS (K407), the width of Today only when it is one of TODAY_WIDTHS (K440), Names under the icons only when it is a boolean, Today's highlight only when it is one of
 * TODAY_BORDERS, recommended days' colour only when it is one of RECOMMENDED_COLOURS (K416) (a `todayFill` is left out, K363, and a `nameTitle`, K373), My goals and Your limits as `normaliseGoals` and `normaliseLimits` read
 * them, the text sizes each only when `isTextSize` takes it (K391), and the item pages' arrangement as
 * `normaliseItemSections` reads it, left out when every page has the default.
 */
export function normalisePortableSettings(v: Record<string, unknown>): PortableSettings {
  const accent =
    typeof v.accent === 'string' && /^#[0-9a-f]{6}$/i.test(v.accent)
      ? v.accent
      : DEFAULT_SETTINGS.accent
  const dailyPick = clamp(
    toInt(v.dailyPick, DEFAULT_SETTINGS.dailyPick),
    MIN_DAILY_PICK,
    MAX_DAILY_PICK,
  )
  const foodPick = clamp(
    toInt(v.foodPick, DEFAULT_SETTINGS.foodPick),
    MIN_DAILY_PICK,
    MAX_DAILY_PICK,
  )
  const itemSections = normaliseItemSections(v.itemSections)
  return {
    accent,
    dailyPick,
    foodPick,
    ...(typeof v.dailyGoal === 'boolean' ? { dailyGoal: v.dailyGoal } : {}),
    ...(isWeekTitle(v.weekTitle) ? { weekTitle: v.weekTitle } : {}),
    ...(isPressAnimation(v.pressAnimation) ? { pressAnimation: v.pressAnimation } : {}),
    ...(isRestLook(v.restLook) ? { restLook: v.restLook } : {}),
    ...(isRestColour(v.restColour) ? { restColour: v.restColour } : {}),
    ...(isWeekView(v.weekView) ? { weekView: v.weekView } : {}),
    ...(typeof v.shadeWeeks === 'boolean' ? { shadeWeeks: v.shadeWeeks } : {}),
    ...(isSectionLook(v.sectionLook) ? { sectionLook: v.sectionLook } : {}),
    ...(isGroupLayout(v.groupLayout) ? { groupLayout: v.groupLayout } : {}),
    ...(isTodayWidth(v.todayWidth) ? { todayWidth: v.todayWidth } : {}),
    ...(typeof v.iconNames === 'boolean' ? { iconNames: v.iconNames } : {}),
    ...(isTodayBorder(v.todayBorder) ? { todayBorder: v.todayBorder } : {}),
    ...(isRecommendedColour(v.recommendedColour) ? { recommendedColour: v.recommendedColour } : {}),
    ...(isTextSize(v.nameSize) ? { nameSize: v.nameSize } : {}),
    ...(isTextSize(v.sidebarSize) ? { sidebarSize: v.sidebarSize } : {}),
    ...(isTextSize(v.uiSize) ? { uiSize: v.uiSize } : {}),
    ...(isWheelClicks(v.wheelClicks) ? { wheelClicks: v.wheelClicks } : {}),
    goals: normaliseGoals(v.goals),
    limits: normaliseLimits(v.limits),
    ...(Object.keys(itemSections).length ? { itemSections } : {}),
  }
}

export function parseSettings(raw: string | null): Settings {
  const parsed = parseJson(raw)
  if (!isRecord(parsed)) return { ...DEFAULT_SETTINGS }
  const theme = isTheme(parsed.theme) ? parsed.theme : DEFAULT_SETTINGS.theme
  const markSet = isMarkSet(parsed.markSet) ? parsed.markSet : DEFAULT_SETTINGS.markSet
  const portable = normalisePortableSettings(parsed)
  return {
    ...portable,
    dailyGoal: portable.dailyGoal ?? DEFAULT_SETTINGS.dailyGoal,
    weekTitle: portable.weekTitle ?? DEFAULT_SETTINGS.weekTitle,
    theme,
    markSet,
  }
}

/**
 * The press animation this device kept before it moved to the account (K205, K206), or null when
 * it has none. It is read only to send it once to an account that has no pick of its own.
 */
export function parsePressAnimation(raw: string | null): PressAnimation | null {
  const parsed = parseJson(raw)
  if (!isRecord(parsed)) return null
  return isPressAnimation(parsed.pressAnimation) ? parsed.pressAnimation : null
}

/** `localStorage` can throw (private mode, blocked site data); the app must still run. */
export function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/**
 * Skips unchanged values, so rewriting what is already stored fires no `storage` event. False when
 * storage is full or unavailable: the app keeps running with what it has in memory.
 */
export function writeKey(key: string, value: unknown): boolean {
  try {
    const json = JSON.stringify(value)
    if (localStorage.getItem(key) !== json) localStorage.setItem(key, json)
    return true
  } catch {
    return false
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    // Storage unavailable: nothing was stored.
  }
}

/**
 * Every key above began with one of these under the app's earlier names, newest first: Fitness
 * Planner until 2026-10-26 (K44), Exercise Planner until 2026-10-24.
 */
export const OLD_KEY_PREFIXES = ['fitness-planner-', 'exercise-planner-'] as const
export const KEY_PREFIX = 'tracker-'

/**
 * Move each key under an earlier name to the same name under `tracker-…`, newest name first. It
 * runs once per page load, before the stores read storage. A value already under the new name
 * wins, so a newer name's copy beats an older one's; the old key goes either way. When a copy
 * fails (storage full) the old key stays, so the next load retries.
 */
export function migrateKeyPrefix(): void {
  const keys: [key: string, prefix: string][] = []
  try {
    for (const prefix of OLD_KEY_PREFIXES) {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key?.startsWith(prefix)) keys.push([key, prefix])
      }
    }
  } catch {
    return // Storage unavailable: nothing to move.
  }
  for (const [key, prefix] of keys) {
    const next = KEY_PREFIX + key.slice(prefix.length)
    try {
      const value = localStorage.getItem(key)
      if (value !== null && localStorage.getItem(next) === null) localStorage.setItem(next, value)
      localStorage.removeItem(key)
    } catch {
      // Storage full: keep the old copy for the next load.
    }
  }
}

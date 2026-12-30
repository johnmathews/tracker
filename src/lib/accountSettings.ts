import { isTheme, type Theme } from '@/lib/theme'
import {
  MAX_DAILY_PICK,
  MIN_DAILY_PICK,
  clamp,
  cutText,
  isMarkSet,
  isRecord,
  parseJson,
  toInt,
  type MarkSet,
} from '@/lib/storage'
import { isPressAnimation, type PressAnimation } from '@/lib/pressAnimation'
import { normaliseItemSections, type ItemSections } from '@/lib/itemSections'

/*
 * The settings: the account's, which the API saves (`PortableSettings`), and the device's theme
 * and marks beside them.
 */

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
 * How many columns the tile of what is planned for today has (Settings › Labs, Columns of Today,
 * K509). Folded it has one. Saved with the account; the API's TodayColumns.
 */
export const TODAY_COLUMNS = [1, 2] as const

export type TodayColumns = (typeof TODAY_COLUMNS)[number]

export function isTodayColumns(v: unknown): v is TodayColumns {
  return (TODAY_COLUMNS as readonly unknown[]).includes(v)
}

/** Until the account's pick is known, as for one never set. */
export const DEFAULT_TODAY_COLUMNS: TodayColumns = 1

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

/** My goals' length, in characters (code points, as Python counts them). */
export const MAX_GOALS = 1000

/** Your limits' length, in characters (code points, as Python counts them; K107). */
export const MAX_LIMITS = 1000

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
   * Settings › Labs › Columns of Today (K509), left out while unknown, which the app reads as
   * DEFAULT_TODAY_COLUMNS.
   */
  todayColumns?: TodayColumns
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

/** The settings the account may not have yet: each is left out until something gives it. */
type AccountPicks = Required<
  Omit<PortableSettings, 'accent' | 'dailyPick' | 'foodPick' | 'goals' | 'limits' | 'itemSections'>
>
export type AccountPick = keyof AccountPicks
/** What the app shows for a pick; null for a press animation nobody picked (K206). */
type Shown<K extends AccountPick> = K extends 'pressAnimation'
  ? PressAnimation | null
  : AccountPicks[K]

const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean'

/**
 * Every pick: which values it takes, and what the app shows until the account's is known. Reading
 * a file, a cache or a reply, the planner's state and setters, what is sent and what counts as a
 * change all follow this table, so a new setting is a key in `PortableSettings` and a line here.
 * `fixtures/settings.json` holds it to the API's (api/src/tracker_api/settings.py).
 */
export const PICKS: {
  [K in AccountPick]: { takes: (v: unknown) => v is AccountPicks[K]; shown: Shown<K> }
} = {
  dailyGoal: { takes: isBoolean, shown: true },
  weekTitle: { takes: isWeekTitle, shown: 'dates' },
  pressAnimation: { takes: isPressAnimation, shown: null },
  restLook: { takes: isRestLook, shown: DEFAULT_REST_LOOK },
  restColour: { takes: isRestColour, shown: DEFAULT_REST_COLOUR },
  weekView: { takes: isWeekView, shown: DEFAULT_WEEK_VIEW },
  shadeWeeks: { takes: isBoolean, shown: false },
  sectionLook: { takes: isSectionLook, shown: DEFAULT_SECTION_LOOK },
  groupLayout: { takes: isGroupLayout, shown: DEFAULT_GROUP_LAYOUT },
  todayWidth: { takes: isTodayWidth, shown: DEFAULT_TODAY_WIDTH },
  todayColumns: { takes: isTodayColumns, shown: DEFAULT_TODAY_COLUMNS },
  iconNames: { takes: isBoolean, shown: false },
  todayBorder: { takes: isTodayBorder, shown: DEFAULT_TODAY_BORDER },
  recommendedColour: { takes: isRecommendedColour, shown: DEFAULT_RECOMMENDED_COLOUR },
  nameSize: { takes: isTextSize, shown: DEFAULT_NAME_SIZE },
  sidebarSize: { takes: isTextSize, shown: DEFAULT_SIDEBAR_SIZE },
  uiSize: { takes: isTextSize, shown: DEFAULT_UI_SIZE },
  wheelClicks: { takes: isWheelClicks, shown: DEFAULT_WHEEL_CLICKS },
}
export const PICK_KEYS = Object.keys(PICKS) as AccountPick[]

/** The picks `v` gives; one it gives a value the pick doesn't take is left out, as not known. */
export function givenPicks(v: Record<string, unknown>): Partial<AccountPicks> {
  return Object.fromEntries(
    PICK_KEYS.filter((key) => PICKS[key].takes(v[key])).map((key) => [key, v[key]]),
  )
}

/**
 * Any `#rrggbb` accent, daily picks for exercises and foods clamped to 1–8, each falling back to
 * its default, the picks as `givenPicks` reads them, My goals and Your limits as `normaliseGoals`
 * and `normaliseLimits` do, and the item pages' arrangement as `normaliseItemSections` reads it,
 * left out when every page has the default. The API's saved `todayFill` (K363) and `nameTitle`
 * (K373) are left out: the app no longer reads them.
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
    ...givenPicks(v),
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

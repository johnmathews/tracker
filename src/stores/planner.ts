import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import {
  addDays,
  dateKey,
  dayName,
  daysBetween,
  fromKey,
  fullDate,
  isoWeek,
  mondayOf,
  weekDates,
  weekNumber,
  weekRange,
  weekTitle as weekTitleOf,
  windowDates,
  windowTitle,
} from '@/lib/dates'
import { SETTINGS_KEY, isRecord, parseJson, readKey, writeKey, type MarkSet } from '@/lib/storage'
import {
  DEFAULT_REST_COLOUR,
  DEFAULT_REST_LOOK,
  DEFAULT_SETTINGS,
  DEFAULT_SECTION_LOOK,
  DEFAULT_GROUP_LAYOUT,
  DEFAULT_TODAY_WIDTH,
  DEFAULT_TODAY_BORDER,
  DEFAULT_RECOMMENDED_COLOUR,
  DEFAULT_WEEK_VIEW,
  normaliseGoals,
  normaliseLimits,
  parseSettings,
  type KnownSettings,
  type RestColour,
  type RestLook,
  type WeekTitle,
  type SectionLook,
  type GroupLayout,
  type TodayWidth,
  type TodayBorder,
  type RecommendedColour,
  DEFAULT_NAME_SIZE,
  DEFAULT_SIDEBAR_SIZE,
  DEFAULT_UI_SIZE,
  DEFAULT_WHEEL_CLICKS,
  isTextSize,
  isWheelClicks,
  type WeekView,
  parsePressAnimation,
} from '@/lib/accountSettings'
import { effectivePressAnimation, type PressAnimation } from '@/lib/pressAnimation'
import type { Theme } from '@/lib/theme'
import {
  arrangementOf,
  normaliseItemSections,
  withArrangement,
  type Arrangement,
  type ItemSections,
} from '@/lib/itemSections'
import type { TrackerTypeId } from '@/lib/trackerTypes'
import { useDetailsStore } from '@/stores/details'

/**
 * One column of the week: `name` "Thu" and `date` "22" for the header, `full` "Thursday 22
 * October" for the DayMarks' names, and whether it is today or still to come. `week` is the
 * Monday of the day's own week and `index` its place there, 0 for Monday: in a rolling window
 * (K243) the columns cross weeks, and every read and press goes to the day's own week.
 */
export type Day = {
  name: string
  date: string
  full: string
  key: string
  week: string
  index: number
  /**
   * Whether the day is shaded: Shade even weeks is on, a rolling window or a strip shows it, and
   * its week's number is even (K248).
   */
  shade: boolean
  isToday: boolean
  isFuture: boolean
}

/**
 * The settings the planner keeps: everything the person owns but the daily targets, which live on
 * their trackers (K123). The sync store adds `dailyPick` and `foodPick` from the `exercise` and
 * `diet` trackers wherever settings are sent or cached, so a tab on older code still reads them.
 */
export type { GroupLayout, SectionLook, TodayBorder }
export type PlannerSettings = Omit<KnownSettings, 'dailyPick' | 'foodPick'>

/** The chips under an exercise name: the strength kind's (src/lib/trackerTypes.ts). */
export { exerciseDetails } from '@/lib/trackerTypes'

/** How many weeks a phone's strip of days holds at first (K252), today's the last. */
export const STRIP_WEEKS = 4
/** How many more weeks it adds each time the person scrolls near its start. */
export const STRIP_MORE = 4

/** The arrows' asks of a phone's strip (K252): scroll `by` days, or to its end for null. */
export type StripMove = { by: number | null; n: number }

export const usePlannerStore = defineStore('planner', () => {
  /** "Now" as a ref so the today column moves when the tab is revisited after midnight. */
  const now = ref(new Date())
  /** Monday of the real current week, whichever week is on screen. */
  const currentWeekKey = computed(() => dateKey(mondayOf(now.value, 0)))

  // The accent and goals are the signed-in user's: the sync store fills them through `adopt` and
  // saves them. Each tracker's plans, log and daily target are the trackers store's. Only the
  // theme and the mark set belong to the device, and are stored here. The accent no longer draws
  // anything, since the marks' pens are fixed (DayMark card); it is kept as it was saved, so the
  // server and exports still agree. Nothing in the app changes it now.
  const weekOffset = ref(0)
  const accent = ref(DEFAULT_SETTINGS.accent)
  /** My goals, in the person's words; Ask and the MCP read them. */
  const goals = ref(DEFAULT_SETTINGS.goals)
  /**
   * Whether `goals` came from the server, a cache that carried them, or the person. Until then
   * they are a stand-in, and are never sent or cached: a tab that hasn't read them would erase the
   * saved ones (F1).
   */
  const goalsKnown = ref(false)
  /** Your limits (K107): what the person has to work around, read like the goals. */
  const limits = ref(DEFAULT_SETTINGS.limits)
  /** Whether `limits` are known, as `goalsKnown` (a tab from before them carries goals only). */
  const limitsKnown = ref(false)
  /** Daily goal (K85): on unless the person turned it off; the daily targets are kept either way. */
  const dailyGoal = ref(DEFAULT_SETTINGS.dailyGoal)
  /** Whether `dailyGoal` came from the server, a cache that carried it, or the person (as goals). */
  const dailyGoalKnown = ref(false)
  /** The week's title, its dates or its number (K131), saved with the account (K132). */
  const weekTitle = ref<WeekTitle>(DEFAULT_SETTINGS.weekTitle)
  /** Whether `weekTitle` came from the server, a cache that carried it, or the person. */
  const weekTitleKnown = ref(false)
  /** Rest days (K218): a band down a rest day's column, or its name only; the account's. */
  const restLook = ref<RestLook>(DEFAULT_REST_LOOK)
  /**
   * Whether `restLook` came from the server, a cache that carried it, or the person. Until then it
   * is a stand-in, never sent or cached: a tab that hasn't read it would reset the saved one (F3).
   */
  const restLookKnown = ref(false)
  /** Rest day colour (K218): one of the four measured pairs; the account's. */
  const restColour = ref<RestColour>(DEFAULT_REST_COLOUR)
  /** Whether `restColour` is known, as `restLookKnown`. */
  const restColourKnown = ref(false)
  /** The week view: Mon–Sun, Last 7 days or Last 14 days; the account's. */
  const weekView = ref<WeekView>(DEFAULT_WEEK_VIEW)
  /**
   * Whether `weekView` came from the server, a cache that carried it, or the person. Until then it
   * is a stand-in, never sent or cached: a tab that hasn't read it would reset the saved one.
   */
  const weekViewKnown = ref(false)
  /** Shade even weeks: even-numbered weeks get a darker background in a rolling window or a strip. */
  const shadeWeeks = ref(false)
  /** Whether `shadeWeeks` is known, as `weekViewKnown`: off until then, and not sent. */
  const shadeWeeksKnown = ref(false)
  /** How the activity page sets its sections apart (Settings › Labs); tiles until it is known. */
  const sectionLook = ref<SectionLook>(DEFAULT_SECTION_LOOK)
  /** Whether `sectionLook` is known, as `weekViewKnown`: tiles until then, and not sent. */
  const sectionLookKnown = ref(false)
  /**
   * Where the activity page shows an activity's group (Settings › Labs, Activity group): in
   * brackets after its name (K407) or as a Group section (K408); the name line until it is known.
   */
  const groupLayout = ref<GroupLayout>(DEFAULT_GROUP_LAYOUT)
  /** Whether `groupLayout` is known, as `sectionLookKnown`: the name line until then, and not sent. */
  const groupLayoutKnown = ref(false)
  /** The most of the page Today's tiles take, in percent (Settings › Labs, K440), the same way. */
  const todayWidth = ref<TodayWidth>(DEFAULT_TODAY_WIDTH)
  const todayWidthKnown = ref(false)
  /**
   * Names under the icons (Settings › Labs, K336): the bar's and the week band's icons show their
   * names under them. Off, each is an icon alone with its name in a Tooltip.
   */
  const iconNames = ref(false)
  /** Whether `iconNames` is known, as `weekViewKnown`: off until then, and not sent. */
  const iconNamesKnown = ref(false)
  /**
   * Today's highlight (Settings › Labs, K363; the key is still `todayBorder`, K352): None, or
   * today's day name filled in a colour. The account's `todayFill` (K353) no longer draws anything,
   * so the app neither reads nor sends it, and the server keeps whatever it holds.
   */
  const todayBorder = ref<TodayBorder>(DEFAULT_TODAY_BORDER)
  /** Whether `todayBorder` is known, as `weekViewKnown`: None until then, and not sent. */
  const todayBorderKnown = ref(false)
  /** Recommended days' colour (Settings › Labs, K416): Violet until the account's is known. */
  const recommendedColour = ref<RecommendedColour>(DEFAULT_RECOMMENDED_COLOUR)
  /** Whether `recommendedColour` is known, as `weekViewKnown`: Violet until then, and not sent. */
  const recommendedColourKnown = ref(false)
  /**
   * The activity names' and the sidebar's text size on a laptop or desktop (Settings › Labs,
   * K391), each a percent of the size it had: the default until the account's is known.
   */
  const nameSize = ref(DEFAULT_NAME_SIZE)
  const sidebarSize = ref(DEFAULT_SIDEBAR_SIZE)
  /** Whether each is known, as `weekViewKnown`: the default until then, and not sent. */
  const nameSizeKnown = ref(false)
  const sidebarSizeKnown = ref(false)
  /** The whole interface's size on a laptop or desktop (Settings › Labs, K410), the same way. */
  const uiSize = ref(DEFAULT_UI_SIZE)
  const uiSizeKnown = ref(false)
  /** The wheel clicks that move on to the next tracker (Settings › Labs, K420), the same way. */
  const wheelClicks = ref(DEFAULT_WHEEL_CLICKS)
  const wheelClicksKnown = ref(false)
  /** Each kind's item-page arrangement (K66); a kind left out shows every section in order. */
  const itemSections = ref<ItemSections>({})
  const theme = ref<Theme>(parseSettings(readKey(SETTINGS_KEY)).theme)
  const markSet = ref<MarkSet>(parseSettings(readKey(SETTINGS_KEY)).markSet)
  /**
   * The press animation picked (K205), the account's (K206), or null while unpicked. Until the
   * account's is known it is the pick this device kept before K206, if any.
   */
  const pressAnimationPick = ref<PressAnimation | null>(parsePressAnimation(readKey(SETTINGS_KEY)))
  /** Whether `pressAnimationPick` came from the server, a cache that carried it, or the person. */
  const pressAnimationKnown = ref(false)
  /** Whether the device asks for reduced motion; App keeps it current (useMediaQuery). */
  const reducedMotion = ref(false)
  /** What a press plays (K205): the pick, else Pop, or None under reduced motion. */
  const pressAnimation = computed<PressAnimation>(() =>
    effectivePressAnimation(pressAnimationPick.value, reducedMotion.value),
  )
  /** A pick from Settings: it is the account's and syncs (K206). */
  function setPressAnimation(next: PressAnimation): void {
    if (pressAnimationKnown.value && next === pressAnimationPick.value) return
    pressAnimationPick.value = next
    pressAnimationKnown.value = true
    settingsSaved.value = true
  }
  /**
   * The one-time upload (K206): after a read of an account whose saved settings carry no press
   * animation, the pick this device kept before K206 becomes known, so the next settings write
   * sends it. Returns whether it did. An account without settings is left alone, so the
   * first-login import prompt still offers it a log's settings (P9).
   */
  function offerDevicePressAnimation(): boolean {
    const device = parsePressAnimation(readKey(SETTINGS_KEY))
    if (pressAnimationKnown.value || !settingsSaved.value || !device) return false
    pressAnimationPick.value = device
    pressAnimationKnown.value = true
    // Sent once: the next account to sign in on this device doesn't receive it too. The sync
    // store's outbox and cache keep the pick until the server has it.
    const stored = parseJson(readKey(SETTINGS_KEY))
    if (isRecord(stored)) {
      const { pressAnimation: _sent, ...rest } = stored
      writeKey(SETTINGS_KEY, rest)
    }
    return true
  }
  /** Whether the user has settings of their own (from the server, a change, or an import). */
  const settingsSaved = ref(false)
  /** Config mode shows the plan-editing controls; normal mode only ticks cells. Not persisted. */
  const configMode = ref(false)

  /** How many days a rolling window shows (K243): 7 or 14; null for the week, Mon–Sun. */
  const windowLength = computed(() =>
    weekView.value === 'last7' ? 7 : weekView.value === 'last14' ? 14 : null,
  )
  /**
   * Whether the grid is a rolling window: Last 7 or 14 days, but not in Edit plan, which edits a
   * week's plan and so shows the week (K243).
   */
  const rolling = computed(() => windowLength.value !== null && !configMode.value)
  /**
   * A phone, upright or on its side with the week folded (App's media query, K252): there the days
   * are one strip that scrolls sideways, and the week swipe is gone. A laptop and an iPad keep the
   * week or the window.
   */
  const stripScreen = ref(false)
  /** The screen is on its side (App): Last 14 days then shows all fourteen on a phone (K251). */
  const landscape = ref(false)
  /** Whether the days are a strip: a phone, outside Edit plan, which edits a week's plan. */
  const strip = computed(() => stripScreen.value && !configMode.value)
  /** How many of the strip's days are on show: a week's, or on its side Last 14 days' fourteen. */
  const stripShown = computed(() => (weekView.value === 'last14' && landscape.value ? 14 : 7))
  /** How many weeks the strip holds; more load as the person scrolls back (`loadEarlier`). */
  const stripWeeks = ref(STRIP_WEEKS)
  /**
   * The last day on show once the strip rests, null at its end: every tracker's strip rests there,
   * and it comes back there after Edit plan or an item's page. `stripLive` follows the finger, for
   * the title; the strips follow `stripLast` only, since moving one mid-scroll would snap it.
   */
  const stripLast = ref<string | null>(null)
  const stripLive = ref<string | null>(null)
  /** The arrows' last ask (K252): each strip scrolls `by` days when `n` counts one more. */
  const stripMove = ref<StripMove>({ by: 0, n: 0 })
  /** The strip's last day: today, or in Mon–Sun this Sunday. */
  const stripEnd = computed(() =>
    windowLength.value === null ? addDays(mondayOf(now.value, 0), 6) : now.value,
  )
  /** The strip's dates: from a Monday `stripWeeks` weeks back to its end. */
  const stripDates = computed(() => {
    const first = addDays(mondayOf(stripEnd.value), -7 * (stripWeeks.value - 1))
    const count = daysBetween(first, stripEnd.value) + 1
    return Array.from({ length: count }, (_, i) => addDays(first, i))
  })
  /** The days on show in the strip: the first and the last, and whether the last is its end. */
  const onShow = computed(() => {
    const dates = stripDates.value
    const at = stripLive.value ? dates.findIndex((d) => dateKey(d) === stripLive.value) : -1
    const last = at < 0 ? dates.length - 1 : at
    const first = Math.max(0, last - stripShown.value + 1)
    return { first: dates[first]!, last: dates[last]!, atEnd: last === dates.length - 1 }
  })
  /** Whether the days on show are one week, Monday to Sunday: Mon–Sun's title is then the week's. */
  const wholeWeek = computed(
    () =>
      onShow.value.first.getDay() === 1 && daysBetween(onShow.value.first, onShow.value.last) === 6,
  )
  /** More weeks at the strip's start, as the person nears it; `first` is the asking strip's first day. */
  function loadEarlier(first?: string): void {
    // Every tracker's strip asks as it rests: the first ask from that start loads.
    if (first !== undefined && first !== dateKey(stripDates.value[0]!)) return
    stripWeeks.value += STRIP_MORE
  }
  /** The last day on show as the strip moves, for the title. */
  function setStripLive(key: string | null): void {
    stripLive.value = key
  }
  /** The last day on show once the strip rests: the strips all follow it. */
  function setStripRest(key: string | null): void {
    stripLive.value = key
    stripLast.value = key
  }
  /** Whole weeks from this week back to the one holding `d`, as `weekOffset` counts them. */
  const weeksTo = (d: Date): number => daysBetween(mondayOf(now.value, 0), mondayOf(d)) / 7

  /** A rolling window's last day: today, moved 7 days for each press back or on (K247). */
  const lastDay = computed(() => addDays(now.value, 7 * weekOffset.value))
  /**
   * Monday of the week on screen: the week, or in a rolling view the week holding the window's
   * last day, which Edit plan and the item pages show.
   */
  const monday = computed(() =>
    windowLength.value === null ? mondayOf(now.value, weekOffset.value) : mondayOf(lastDay.value),
  )
  const weekKey = computed(() => dateKey(monday.value))
  /**
   * Whether another week than this one is on screen: "View current week" shows (K130), on a phone's
   * strip once no day of this week is on show (K390). In a rolling window, any window but the one
   * ending today: "View today" (K246).
   */
  const otherWeek = computed(() => {
    if (strip.value) {
      if (rolling.value) return !onShow.value.atEnd
      // Mon–Sun's strip ends on this Sunday, so its last day on show tells (K390).
      return dateKey(onShow.value.last) < currentWeekKey.value
    }
    return rolling.value ? weekOffset.value !== 0 : weekKey.value !== currentWeekKey.value
  })
  /** What brings today back: "View current week", or "View today" in a rolling window (K246). */
  const nowLabel = computed(() => (rolling.value ? 'View today' : 'View current week'))
  /** The dates the columns show: the week's seven, or the window's 7 or 14 ending on its last day. */
  const columnDates = computed(() =>
    strip.value
      ? stripDates.value
      : rolling.value
        ? windowDates(lastDay.value, windowLength.value!)
        : weekDates(monday.value),
  )
  /**
   * A rolling window's title (K246): "Last 7 days" or "Last 14 days" on the window ending today,
   * else its dates, with the year when it ends in another; never the week's number.
   */
  const windowLabel = computed(() => {
    const dates = columnDates.value
    return weekOffset.value === 0
      ? `Last ${dates.length} days`
      : windowTitle(dates[0]!, dates.at(-1)!, now.value)
  })
  /** The week's dates, with the year when it isn't this one: "19–25 October". */
  const dates = computed(() => weekTitleOf(monday.value, now.value))
  /**
   * The Monday of the week a title of "Week 46" stands for, so a screen reader hears its dates too:
   * the week on screen, or on a phone's strip the whole week on show. Null when the title says its
   * dates, as a window's and the strip's between weeks do.
   */
  const numberedWeek = computed<Date | null>(() => {
    if (weekTitle.value !== 'number' || rolling.value) return null
    if (!strip.value) return monday.value
    return wholeWeek.value ? onShow.value.first : null
  })
  /** Whether the days on screen come from several weeks: a rolling window, or a phone's strip. */
  const manyWeeks = computed(() => rolling.value || strip.value)
  /**
   * The page heading, in the band and on paper: the dates, or "Week 46" (K131), each with its
   * year when it isn't this one.
   */
  const label = computed(() => {
    if (strip.value) return stripLabel(true)
    return rolling.value
      ? windowLabel.value
      : weekTitle.value === 'number'
        ? weekNumber(monday.value, now.value)
        : dates.value
  })
  /**
   * The strip's title (K252): a rolling view's name at its end, Mon–Sun's week on a whole week,
   * else the days on show. `withYear` gives the page heading's year where it isn't this one.
   */
  function stripLabel(withYear: boolean): string {
    const { first, last, atEnd } = onShow.value
    // At today the title counts the days on show (K274): upright, Last 14 days shows a week's.
    if (rolling.value)
      return atEnd ? `Last ${stripShown.value} days` : windowTitle(first, last, now.value)
    if (!wholeWeek.value) return windowTitle(first, last, now.value)
    if (weekTitle.value === 'number') return weekNumber(first, now.value, withYear)
    return withYear ? weekTitleOf(first, now.value) : weekRange(first)
  }
  /** The bar's label, without a year: "19–25 October" or "Week 46"; a rolling window's title. */
  const barLabel = computed(() => {
    if (strip.value) return stripLabel(false)
    return rolling.value
      ? windowLabel.value
      : weekTitle.value === 'number'
        ? weekNumber(monday.value, now.value, false)
        : weekRange(monday.value)
  })

  /** A date as a column of the week. */
  function dayOf(d: Date): Day {
    const [key, todayKey] = [dateKey(d), dateKey(now.value)]
    return {
      name: dayName(d),
      date: String(d.getDate()),
      full: fullDate(d),
      key,
      week: dateKey(mondayOf(d)),
      index: (d.getDay() + 6) % 7,
      shade:
        shadeWeeks.value && (rolling.value || strip.value) && isoWeek(mondayOf(d)).week % 2 === 0,
      isToday: key === todayKey,
      // Keys are YYYY-MM-DD, so they compare as dates.
      isFuture: key > todayKey,
    }
  }
  const days = computed<Day[]>(() => columnDates.value.map(dayOf))
  /** Today, whichever days are on show: the Today screen's one day (K432). */
  const today = computed<Day>(() => dayOf(now.value))
  /** The weeks the columns fall in, earliest first: one, or two or three for a window. */
  const weeks = computed(() => [...new Set(days.value.map((d) => d.week))])
  /** The days on show: the columns, or those a phone's strip rests on. */
  const daysOnShow = computed(() => {
    if (!strip.value) return days.value
    const at = days.value.findIndex((d) => d.key === stripLast.value)
    const end = at < 0 ? days.value.length : at + 1
    return days.value.slice(Math.max(0, end - stripShown.value), end)
  })
  /**
   * The weeks whose plans give the grid its rows (K244, K386), earliest first: those of the days on
   * show. A phone's strip holds weeks more than it shows, and an activity only one of those plans
   * would be a row with no box in sight; its row comes once the strip rests on a week that has it.
   */
  const rowWeeks = computed(() =>
    strip.value ? [...new Set(daysOnShow.value.map((d) => d.week))] : weeks.value,
  )
  /** Whether the week, not Edit plan, has today on show: the Today screen's place (K432). */
  const todayOnShow = computed(() => !configMode.value && daysOnShow.value.some((d) => d.isToday))

  /** Where the strip stood when Edit plan opened from it: the week, and the last day on show. */
  let editFrom: { offset: number; last: string | null } | null = null
  /**
   * Edit plan on or off. From a phone's strip it edits the week holding the last day on show (the
   * title's, even before the strip comes to rest), and the strip comes back there, or on the week
   * Edit plan moved to: its window's last day, or in Mon–Sun its Sunday (K252).
   */
  function setConfigMode(on: boolean): void {
    if (on && strip.value) {
      const last = stripLive.value
      editFrom = { offset: weeksTo(last ? fromKey(last) : stripEnd.value), last }
      weekOffset.value = editFrom.offset
    } else if (!on && configMode.value && editFrom) {
      const offset = weekOffset.value
      setStripRest(
        offset === editFrom.offset
          ? editFrom.last
          : offset === 0
            ? null
            : dateKey(
                // Edit plan is still on here, so `rolling` reads false: ask the view itself.
                windowLength.value !== null
                  ? addDays(now.value, 7 * offset)
                  : addDays(mondayOf(now.value, offset), 6),
              ),
      )
      editFrom = null
    }
    configMode.value = on
  }

  /**
   * The last move of the week or the window (K249): `by` days, back negative, and `n` counting the
   * moves, so the grid slides its days on each one. A view switch, Edit plan or signing out moves
   * nothing here, so the days just change.
   */
  const shift = ref({ by: 0, n: 0 })
  function moveTo(offset: number): void {
    if (offset === weekOffset.value) return
    shift.value = { by: (offset - weekOffset.value) * 7, n: shift.value.n + 1 }
    weekOffset.value = offset
  }
  /** On a phone's strip the arrows ask it to scroll (K252); else they move the week. */
  function ask(by: number | null): void {
    stripMove.value = { by, n: stripMove.value.n + 1 }
  }
  function prevWeek(): void {
    if (strip.value) ask(-7)
    else moveTo(weekOffset.value - 1)
  }
  function nextWeek(): void {
    if (strip.value) ask(7)
    else moveTo(weekOffset.value + 1)
  }
  function thisWeek(): void {
    if (strip.value) ask(null)
    else moveTo(0)
  }
  /** Today on show at once, whatever the week or the strip was on: Home's (K432). */
  function showToday(): void {
    if (strip.value) setStripRest(null)
    else moveTo(0)
  }
  /**
   * Moves "today" only when the calendar date has changed, so periodic calls are free. Weeks are
   * counted from this one, so when a new week starts, another week on screen is counted again and
   * stays where it is. This week moves on with today, and so does a rolling window, a day.
   */
  function refreshNow(): void {
    const next = new Date()
    if (dateKey(next) === dateKey(now.value)) return
    const passed = daysBetween(mondayOf(now.value, 0), mondayOf(next, 0)) / 7
    now.value = next
    if (!passed) return
    const byWeek = windowLength.value === null || configMode.value
    if (byWeek && weekOffset.value !== 0) weekOffset.value -= passed
    if (editFrom && editFrom.offset !== 0) editFrom.offset -= passed
  }

  /**
   * Replace the user's settings wholesale: from the cache, the server, or another tab. Settings
   * without goals (a tab from before My goals wrote them) keep the goals this tab has, those
   * without limits keep its limits (K107), and those without Daily goal its Daily goal (K85); the
   * week title, the press animation, the rest look and colour (K218) and the week view the same
   * way. The daily
   * picks they carry are the trackers' (K123), which the trackers store adopts.
   */
  function adopt(settings: KnownSettings | PlannerSettings | null): void {
    accent.value = settings?.accent ?? DEFAULT_SETTINGS.accent
    if (settings?.goals !== undefined) {
      goals.value = settings.goals
      goalsKnown.value = true
    }
    if (settings?.limits !== undefined) {
      limits.value = settings.limits
      limitsKnown.value = true
    }
    if (settings?.dailyGoal !== undefined) {
      dailyGoal.value = settings.dailyGoal
      dailyGoalKnown.value = true
    }
    if (settings?.weekTitle !== undefined) {
      weekTitle.value = settings.weekTitle
      weekTitleKnown.value = true
    }
    if (settings?.pressAnimation !== undefined) {
      pressAnimationPick.value = settings.pressAnimation
      pressAnimationKnown.value = true
    }
    if (settings?.restLook !== undefined) {
      restLook.value = settings.restLook
      restLookKnown.value = true
    }
    if (settings?.restColour !== undefined) {
      restColour.value = settings.restColour
      restColourKnown.value = true
    }
    if (settings?.weekView !== undefined) {
      weekView.value = settings.weekView
      weekViewKnown.value = true
    }
    if (settings?.shadeWeeks !== undefined) {
      shadeWeeks.value = settings.shadeWeeks
      shadeWeeksKnown.value = true
    }
    if (settings?.sectionLook !== undefined) {
      sectionLook.value = settings.sectionLook
      sectionLookKnown.value = true
    }
    if (settings?.groupLayout !== undefined) {
      groupLayout.value = settings.groupLayout
      groupLayoutKnown.value = true
    }
    if (settings?.todayWidth !== undefined) {
      todayWidth.value = settings.todayWidth
      todayWidthKnown.value = true
    }
    if (settings?.iconNames !== undefined) {
      iconNames.value = settings.iconNames
      iconNamesKnown.value = true
    }
    if (settings?.todayBorder !== undefined) {
      todayBorder.value = settings.todayBorder
      todayBorderKnown.value = true
    }
    if (settings?.recommendedColour !== undefined) {
      recommendedColour.value = settings.recommendedColour
      recommendedColourKnown.value = true
    }
    if (settings?.nameSize !== undefined) {
      nameSize.value = settings.nameSize
      nameSizeKnown.value = true
    }
    if (settings?.sidebarSize !== undefined) {
      sidebarSize.value = settings.sidebarSize
      sidebarSizeKnown.value = true
    }
    if (settings?.uiSize !== undefined) {
      uiSize.value = settings.uiSize
      uiSizeKnown.value = true
    }
    if (settings?.wheelClicks !== undefined) {
      wheelClicks.value = settings.wheelClicks
      wheelClicksKnown.value = true
    }
    itemSections.value = normaliseItemSections(settings?.itemSections)
    settingsSaved.value = settings !== null
  }

  /**
   * Forget the user's settings on sign-out, their items' details included (the session clears the
   * planner and the trackers store whenever it clears the user's data); the theme stays with the
   * device.
   */
  function clear(): void {
    adopt(null)
    goals.value = DEFAULT_SETTINGS.goals
    goalsKnown.value = false
    limits.value = DEFAULT_SETTINGS.limits
    limitsKnown.value = false
    dailyGoal.value = DEFAULT_SETTINGS.dailyGoal
    dailyGoalKnown.value = false
    weekTitle.value = DEFAULT_SETTINGS.weekTitle
    weekTitleKnown.value = false
    pressAnimationPick.value = parsePressAnimation(readKey(SETTINGS_KEY))
    pressAnimationKnown.value = false
    restLook.value = DEFAULT_REST_LOOK
    restLookKnown.value = false
    restColour.value = DEFAULT_REST_COLOUR
    restColourKnown.value = false
    weekView.value = DEFAULT_WEEK_VIEW
    weekViewKnown.value = false
    shadeWeeks.value = false
    shadeWeeksKnown.value = false
    sectionLook.value = DEFAULT_SECTION_LOOK
    sectionLookKnown.value = false
    groupLayout.value = DEFAULT_GROUP_LAYOUT
    groupLayoutKnown.value = false
    todayWidth.value = DEFAULT_TODAY_WIDTH
    todayWidthKnown.value = false
    iconNames.value = false
    iconNamesKnown.value = false
    todayBorder.value = DEFAULT_TODAY_BORDER
    todayBorderKnown.value = false
    recommendedColour.value = DEFAULT_RECOMMENDED_COLOUR
    recommendedColourKnown.value = false
    nameSize.value = DEFAULT_NAME_SIZE
    nameSizeKnown.value = false
    sidebarSize.value = DEFAULT_SIDEBAR_SIZE
    sidebarSizeKnown.value = false
    uiSize.value = DEFAULT_UI_SIZE
    uiSizeKnown.value = false
    wheelClicks.value = DEFAULT_WHEEL_CLICKS
    wheelClicksKnown.value = false
    useDetailsStore().clear()
    configMode.value = false
    weekOffset.value = 0
    editFrom = null
    stripWeeks.value = STRIP_WEEKS
    setStripRest(null)
  }

  /**
   * The person's goals, normalised as the API stores them. The same text again is no change, so it
   * sends nothing. The Profile page calls it when the person stops typing, not on each key (F18).
   */
  function setGoals(text: string): void {
    const next = normaliseGoals(text)
    if (next === goals.value) return
    goals.value = next
    goalsKnown.value = true
    settingsSaved.value = true
  }
  /** The person's limits (K107), as `setGoals` sets the goals. */
  function setLimits(text: string): void {
    const next = normaliseLimits(text)
    if (next === limits.value) return
    limits.value = next
    limitsKnown.value = true
    settingsSaved.value = true
  }
  /** Daily goal on or off (K85), from Settings. The daily targets stay as they are. */
  function setDailyGoal(on: boolean): void {
    if (dailyGoalKnown.value && on === dailyGoal.value) return
    dailyGoal.value = on
    dailyGoalKnown.value = true
    settingsSaved.value = true
  }
  /** The week titled by its dates or its number (K131), from Settings; it syncs (K132). */
  function setWeekTitle(next: WeekTitle): void {
    if (weekTitleKnown.value && next === weekTitle.value) return
    weekTitle.value = next
    weekTitleKnown.value = true
    settingsSaved.value = true
  }
  /** Rest days, Band or Name only (K218), from Settings; it syncs. */
  function setRestLook(next: RestLook): void {
    if (restLookKnown.value && next === restLook.value) return
    restLook.value = next
    restLookKnown.value = true
    settingsSaved.value = true
  }
  /** Rest day colour (K218), from Settings; it syncs. */
  function setRestColour(next: RestColour): void {
    if (restColourKnown.value && next === restColour.value) return
    restColour.value = next
    restColourKnown.value = true
    settingsSaved.value = true
  }
  /** The week view, Mon–Sun, Last 7 days or Last 14 days, from Settings; it syncs. */
  function setWeekView(next: WeekView): void {
    if (weekViewKnown.value && next === weekView.value) return
    if (next !== weekView.value) setStripRest(null)
    weekView.value = next
    weekViewKnown.value = true
    settingsSaved.value = true
  }
  /** How the activity page sets its sections apart, from Settings › Labs; it syncs. */
  function setSectionLook(next: SectionLook): void {
    if (sectionLookKnown.value && next === sectionLook.value) return
    sectionLook.value = next
    sectionLookKnown.value = true
    settingsSaved.value = true
  }
  /** Where the activity page shows an activity's group, from Settings › Labs; it syncs. */
  function setGroupLayout(next: GroupLayout): void {
    if (groupLayoutKnown.value && next === groupLayout.value) return
    groupLayout.value = next
    groupLayoutKnown.value = true
    settingsSaved.value = true
  }
  /** The most of the page Today's tiles take, from Settings › Labs; it syncs. */
  function setTodayWidth(next: TodayWidth): void {
    if (todayWidthKnown.value && next === todayWidth.value) return
    todayWidth.value = next
    todayWidthKnown.value = true
    settingsSaved.value = true
  }
  /** Shade even weeks, from Settings; it syncs. */
  function setShadeWeeks(next: boolean): void {
    if (shadeWeeksKnown.value && next === shadeWeeks.value) return
    shadeWeeks.value = next
    shadeWeeksKnown.value = true
    settingsSaved.value = true
  }
  /** Names under the icons, from Settings › Labs; it syncs. */
  function setIconNames(next: boolean): void {
    if (iconNamesKnown.value && next === iconNames.value) return
    iconNames.value = next
    iconNamesKnown.value = true
    settingsSaved.value = true
  }
  /** Today's highlight, from Settings › Labs; it syncs. */
  function setTodayBorder(next: TodayBorder): void {
    if (todayBorderKnown.value && next === todayBorder.value) return
    todayBorder.value = next
    todayBorderKnown.value = true
    settingsSaved.value = true
  }
  /** Recommended days' colour, from Settings › Labs (K416); it syncs. */
  function setRecommendedColour(next: RecommendedColour): void {
    if (recommendedColourKnown.value && next === recommendedColour.value) return
    recommendedColour.value = next
    recommendedColourKnown.value = true
    settingsSaved.value = true
  }
  /** The activity names' text size, from Settings › Labs (K391); it syncs. */
  function setNameSize(next: number): void {
    if (!isTextSize(next) || (nameSizeKnown.value && next === nameSize.value)) return
    nameSize.value = next
    nameSizeKnown.value = true
    settingsSaved.value = true
  }
  /** The sidebar's text size, from Settings › Labs (K391); it syncs. */
  function setSidebarSize(next: number): void {
    if (!isTextSize(next) || (sidebarSizeKnown.value && next === sidebarSize.value)) return
    sidebarSize.value = next
    sidebarSizeKnown.value = true
    settingsSaved.value = true
  }
  /** The whole interface's size, from Settings › Labs (K410); it syncs. */
  function setUiSize(next: number): void {
    if (!isTextSize(next) || (uiSizeKnown.value && next === uiSize.value)) return
    uiSize.value = next
    uiSizeKnown.value = true
    settingsSaved.value = true
  }
  /** The wheel clicks that move on to the next tracker, from Settings › Labs (K420); it syncs. */
  function setWheelClicks(next: number): void {
    if (!isWheelClicks(next) || (wheelClicksKnown.value && next === wheelClicks.value)) return
    wheelClicks.value = next
    wheelClicksKnown.value = true
    settingsSaved.value = true
  }
  function setTheme(next: Theme): void {
    theme.value = next
  }

  /** A type's item-page arrangement, as a copy: the default while it has none. */
  function arrangementFor(type: TrackerTypeId): Arrangement {
    return arrangementOf(itemSections.value, type)
  }
  /** Every page of `type` takes this arrangement at once, and it syncs like the other settings. */
  function setArrangement(type: TrackerTypeId, arrangement: Arrangement): void {
    itemSections.value = withArrangement(itemSections.value, type, arrangement)
    settingsSaved.value = true
  }

  /**
   * The settings to send and cache, but the daily picks: the accent, the goals, the limits and
   * the other picks only once each is known, and the item pages' arrangement (left out while
   * every page has the default).
   */
  function portableSettings(): PlannerSettings {
    return {
      accent: accent.value,
      ...(dailyGoalKnown.value ? { dailyGoal: dailyGoal.value } : {}),
      ...(weekTitleKnown.value ? { weekTitle: weekTitle.value } : {}),
      ...(pressAnimationKnown.value && pressAnimationPick.value
        ? { pressAnimation: pressAnimationPick.value }
        : {}),
      ...(restLookKnown.value ? { restLook: restLook.value } : {}),
      ...(restColourKnown.value ? { restColour: restColour.value } : {}),
      ...(weekViewKnown.value ? { weekView: weekView.value } : {}),
      ...(shadeWeeksKnown.value ? { shadeWeeks: shadeWeeks.value } : {}),
      ...(sectionLookKnown.value ? { sectionLook: sectionLook.value } : {}),
      ...(groupLayoutKnown.value ? { groupLayout: groupLayout.value } : {}),
      ...(todayWidthKnown.value ? { todayWidth: todayWidth.value } : {}),
      ...(iconNamesKnown.value ? { iconNames: iconNames.value } : {}),
      ...(todayBorderKnown.value ? { todayBorder: todayBorder.value } : {}),
      ...(recommendedColourKnown.value ? { recommendedColour: recommendedColour.value } : {}),
      ...(nameSizeKnown.value ? { nameSize: nameSize.value } : {}),
      ...(sidebarSizeKnown.value ? { sidebarSize: sidebarSize.value } : {}),
      ...(uiSizeKnown.value ? { uiSize: uiSize.value } : {}),
      ...(wheelClicksKnown.value ? { wheelClicks: wheelClicks.value } : {}),
      ...(goalsKnown.value ? { goals: goals.value } : {}),
      ...(limitsKnown.value ? { limits: limits.value } : {}),
      ...(Object.keys(itemSections.value).length
        ? { itemSections: normaliseItemSections(itemSections.value) }
        : {}),
    }
  }

  /** `portableSettings()`, or null while no settings have been stored, changed or imported. */
  function savedSettings(): PlannerSettings | null {
    return settingsSaved.value ? portableSettings() : null
  }

  // Only the theme is written to the device's settings key, merged into what is there: it is
  // what public/theme-init.js reads before first paint, and the accent and daily pick saved by
  // the app before accounts existed stay untouched for the first-login import.
  watch(theme, (next) => {
    const stored = parseJson(readKey(SETTINGS_KEY))
    writeKey(SETTINGS_KEY, { ...(isRecord(stored) ? stored : {}), theme: next })
  })
  watch(markSet, (next) => {
    const stored = parseJson(readKey(SETTINGS_KEY))
    writeKey(SETTINGS_KEY, { ...(isRecord(stored) ? stored : {}), markSet: next })
  })
  // The press animation is the account's (K206): the sync store saves it. A pick this device
  // kept before then stays in the key until `offerDevicePressAnimation` sends it, once.

  return {
    markSet,
    pressAnimation,
    pressAnimationPick,
    pressAnimationKnown,
    reducedMotion,
    setPressAnimation,
    offerDevicePressAnimation,
    weekOffset,
    numberedWeek,
    manyWeeks,
    stripScreen,
    landscape,
    strip,
    stripShown,
    stripLast,
    stripLive,
    stripMove,
    loadEarlier,
    setStripLive,
    setStripRest,
    accent,
    goals,
    goalsKnown,
    limits,
    limitsKnown,
    dailyGoal,
    dailyGoalKnown,
    weekTitle,
    weekTitleKnown,
    setWeekTitle,
    restLook,
    restLookKnown,
    setRestLook,
    restColour,
    restColourKnown,
    setRestColour,
    weekView,
    weekViewKnown,
    setWeekView,
    shadeWeeks,
    shadeWeeksKnown,
    setShadeWeeks,
    sectionLook,
    sectionLookKnown,
    setSectionLook,
    groupLayout,
    groupLayoutKnown,
    setGroupLayout,
    todayWidth,
    todayWidthKnown,
    setTodayWidth,
    iconNames,
    iconNamesKnown,
    setIconNames,
    todayBorder,
    todayBorderKnown,
    setTodayBorder,
    recommendedColour,
    recommendedColourKnown,
    setRecommendedColour,
    nameSize,
    nameSizeKnown,
    setNameSize,
    sidebarSize,
    sidebarSizeKnown,
    setSidebarSize,
    uiSize,
    uiSizeKnown,
    wheelClicks,
    wheelClicksKnown,
    setUiSize,
    setWheelClicks,
    otherWeek,
    windowLength,
    rolling,
    weeks,
    rowWeeks,
    today,
    todayOnShow,
    showToday,
    nowLabel,
    shift,
    dates,
    barLabel,
    itemSections,
    theme,
    now,
    monday,
    weekKey,
    currentWeekKey,
    label,
    days,
    configMode,
    setConfigMode,
    prevWeek,
    nextWeek,
    thisWeek,
    refreshNow,
    adopt,
    clear,
    setGoals,
    setLimits,
    setDailyGoal,
    setTheme,
    portableSettings,
    arrangementFor,
    setArrangement,
    savedSettings,
  }
})

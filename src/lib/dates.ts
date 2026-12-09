export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

/** Local-midnight Monday of the week containing `now`, shifted by `weekOffset` weeks. */
export function mondayOf(now: Date, weekOffset = 0): Date {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + weekOffset * 7)
  return d
}

/** `YYYY-MM-DD` in local time — the key format the prototype stores in `log`. */
export function dateKey(d: Date): string {
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

/** A `YYYY-MM-DD` key back as its local midnight. */
export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y!, m! - 1, d!)
}

/** Calendar days from `a` to `b`, negative when `b` is earlier, whatever the clocks did between. */
export function daysBetween(a: Date, b: Date): number {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  return Math.round((day(b) - day(a)) / 86_400_000)
}

export function addDays(d: Date, days: number): Date {
  const out = new Date(d)
  out.setDate(d.getDate() + days)
  return out
}

/** The seven dates Mon–Sun starting at `monday`. */
export function weekDates(monday: Date): Date[] {
  return DAY_NAMES.map((_, i) => addDays(monday, i))
}

/** "26 October": a date as the app's sentences write it (voice.md). */
export function dayMonth(d: Date): string {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
}

/**
 * The `length` days that end on `last`, earliest first, each at local midnight: a rolling window
 * (Week view, K243). Counted by the calendar, so a clock change moves no day.
 */
export function windowDates(last: Date, length: number): Date[] {
  const end = new Date(last)
  end.setHours(0, 0, 0, 0)
  return Array.from({ length }, (_, i) => addDays(end, i - length + 1))
}

/** A day's short name, "Mon" to "Sun", as a column heading shows it. */
export function dayName(d: Date): string {
  return DAY_NAMES[(d.getDay() + 6) % 7]!
}

/**
 * A run of days as the Header words a week: "3–9 December" within a month, and
 * "26 Nov – 2 Dec" across one, short enough for a 320px screen.
 */
export function dayRange(first: Date, last: Date): string {
  if (last.getMonth() === first.getMonth() && last.getFullYear() === first.getFullYear()) {
    return `${first.getDate()}–${dayMonth(last)}`
  }
  const short = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return `${short(first)} – ${short(last)}`
}

/**
 * The Header's week label (components/Header): "19–25 October" within a month, and
 * "28 Sep – 4 Oct" across one, short enough for a 320px screen.
 */
export function weekRange(monday: Date): string {
  return dayRange(monday, addDays(monday, 6))
}

/** The year, after a space, when `d` is not in `now`'s year; otherwise nothing. */
function otherYear(d: Date, now: Date): string {
  return d.getFullYear() === now.getFullYear() ? '' : ` ${d.getFullYear()}`
}

/**
 * The page heading: the Header's week label, plus the year when the week ends in another year
 * than today's ("19–25 October", "28 Dec – 3 Jan 2027"). The year is the Sunday's.
 */
export function weekTitle(monday: Date, now: Date): string {
  return windowTitle(monday, addDays(monday, 6), now)
}

/**
 * A run of days as the page heading words it: its range, plus the last day's year when that is
 * not `now`'s ("26 Nov – 2 Dec", "28 Dec – 3 Jan 2027"). A rolling window's title away from
 * today (K246), and a week's.
 */
export function windowTitle(first: Date, last: Date, now: Date): string {
  return dayRange(first, last) + otherYear(last, now)
}

/**
 * The ISO 8601 week of the week starting `monday`: the week holding the Thursday, numbered from
 * the year's first such week, and that Thursday's year (the week-year). Weeks start on Monday, as
 * the app's do.
 */
export function isoWeek(monday: Date): { week: number; year: number } {
  const thursday = addDays(mondayOf(monday), 3)
  const year = thursday.getFullYear()
  // 4 January is always in week 1, so week 1's Thursday is the Thursday of 4 January's week.
  const firstThursday = addDays(mondayOf(new Date(year, 0, 4)), 3)
  // Rounded, so a clock change between the two dates can't shift the count.
  const days = Math.round((thursday.getTime() - firstThursday.getTime()) / 86_400_000)
  return { week: days / 7 + 1, year }
}

/**
 * The week as its number (K131): "Week 46", with the week-year after a comma when it isn't the
 * one `now` is in ("Week 1, 2027"), unless `withYear` is false, as in the bar.
 */
export function weekNumber(monday: Date, now: Date, withYear = true): string {
  const { week, year } = isoWeek(monday)
  const other = withYear && year !== isoWeek(now).year
  return other ? `Week ${week}, ${year}` : `Week ${week}`
}

/** "Thursday 22 October": a day written in full, as DayMark's accessible name says it. */
export function fullDate(d: Date): string {
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

/** "09:14": a time of day in the browser's own zone, on the 24-hour clock the app uses. */
export function clockTime(d: Date): string {
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
}

/**
 * When a server time in epoch seconds falls, from `now`, in the visitor's own day: "today at
 * 09:15", "tomorrow at 21:40", or "on 8 December at 07:00" further off (DemoNotice card). Days are
 * counted by the calendar, so a minute past midnight is tomorrow.
 */
export function untilText(seconds: number, now: Date): string {
  const d = new Date(seconds * 1000)
  const at = `at ${clockTime(d)}`
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const then = new Date(d)
  then.setHours(0, 0, 0, 0)
  if (then.getTime() === today.getTime()) return `today ${at}`
  if (then.getTime() === addDays(today, 1).getTime()) return `tomorrow ${at}`
  return `on ${dayMonth(d)} ${at}`
}

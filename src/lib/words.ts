import { DAY_NAMES } from '@/lib/dates'
import { WEEKDAYS, type Weekday } from '@/lib/storage'

const WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
]

/** The days' full names, Monday first, for a control that shows three letters. */
export const FULL_DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const

/** Recommended days in words (K415): "Wed and Sat", "Tue, Thu and Sat", "Every day"; "" for none. */
export function daysText(days: readonly Weekday[]): string {
  if (days.length === WEEKDAYS.length) return 'Every day'
  const names = WEEKDAYS.flatMap((day, i) => (days.includes(day) ? [DAY_NAMES[i]!] : []))
  return names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

/**
 * What an activity's goal and its recommended days mean together (K429): "Any 5 of these 6 days." or
 * "These 3 days, and any 2 others."; "" when the two match, when no day is chosen, or with a goal of
 * 0. A goal of every day leaves no choice: "These 4 days, and the other 3." Figures, as the goal's
 * box has.
 */
export function goalDaysText(goal: number, days: number): string {
  if (!goal || !days || goal === days) return ''
  if (days > goal) return `Any ${goal} of these ${days} days.`
  const left = goal - days
  const these = days === 1 ? 'This day' : `These ${days} days`
  if (goal === WEEKDAYS.length) return `${these}, and the other ${left === 1 ? 'one' : left}.`
  return `${these}, and any ${left} ${left === 1 ? 'other' : 'others'}.`
}

/**
 * A count as the voice writes it in a sentence (voice.md): small numbers as words ("two") and
 * figures from 11 up ("12"). `start` capitalises it to open a sentence ("Two"). Grids and totals
 * keep their figures and don't use this.
 */
export function numberWord(n: number, start = false): string {
  const word = WORDS[n] ?? String(n)
  return start ? word.charAt(0).toUpperCase() + word.slice(1) : word
}

/** "one change", "two changes", "12 changes"; `start` gives "One change". */
export function countOf(n: number, singular: string, start = false): string {
  return `${numberWord(n, start)} ${n === 1 ? singular : `${singular}s`}`
}

/** A timed set in the Chip card's words: "45 s", "2 min", "1 min 30 s". */
export function durationText(seconds: number): string {
  const min = Math.floor(seconds / 60)
  const s = seconds % 60
  if (!min) return `${s} s`
  return s ? `${min} min ${s} s` : `${min} min`
}

/** A time in whole words, as Today says a plan (K502): "45 seconds", "1 minute 30 seconds". */
export function timeWords(seconds: number): string {
  const min = Math.floor(seconds / 60)
  const s = seconds % 60
  return [min && counted(min, 'minute', 'minutes'), s && counted(s, 'second', 'seconds')]
    .filter(Boolean)
    .join(' ')
}

/* ---- A plan change that counts from a day (K286, K288). ---- */

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** A line's words in order, some strong (the day, the goal): drawn as one line. */
export type Words = readonly { text: string; strong?: boolean }[]

/** The words as plain text, as a screen reader and a test read them. */
export function wordsText(words: Words): string {
  return words.map((w) => w.text).join('')
}

/** "Wed 16 Dec": a day as the plan's sentences write it. */
export function shortDate(d: Date): string {
  return `${DAYS[(d.getDay() + 6) % 7]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
}

/** The day `day` (0 for Monday) of the week starting `monday`, at local midnight. */
function dayOf(monday: Date, day: number): Date {
  return new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + day)
}

/** A row of FromDay's panel: the day (0 for Monday) and its words, ", the whole week" apart. */
export type FromDayOption = { value: number; label: string; sub?: string }

/**
 * The days a change can count from (K286): this week, today first and back to Monday (`today` is
 * its place, 0 for Monday), or with `today` null, every day of another week, Monday first. `also`
 * keeps a later day of this week in the list when a change already counts from it.
 */
export function fromDayOptions(monday: Date, today: number | null, also?: number): FromDayOption[] {
  const days =
    today === null
      ? [0, 1, 2, 3, 4, 5, 6]
      : Array.from(
          { length: Math.max(today, also ?? today) + 1 },
          (_, i) => Math.max(today, also ?? today) - i,
        )
  return dayRows(monday, days, today)
}

/** FromDay's rows for `days` of the week starting `monday` (0 for Monday), in their order. */
export function dayRows(
  monday: Date,
  days: readonly number[],
  today: number | null,
): FromDayOption[] {
  return days.map((d) => {
    const date = shortDate(dayOf(monday, d))
    return {
      value: d,
      label: d === today ? `Today, ${date}` : date,
      ...(d === 0 ? { sub: ', the whole week' } : {}),
    }
  })
}

/** "today, Wed 16 Dec" or "Tue 15 Dec", the date strong: where a change counts from. */
function fromWords(monday: Date, day: number, today: number | null): Words {
  return [
    ...(day === today ? [{ text: 'today, ' }] : []),
    { text: shortDate(dayOf(monday, day)), strong: true },
  ]
}

/**
 * FromDay's line (K286): "Changes count from today, Wed 16 Dec.", "Changes count from Tue 15
 * Dec.", or for a Monday "Changes count from Mon 14 Dec, the whole week.", the date strong.
 */
export function fromDayLine(monday: Date, day: number, today: number | null): Words {
  return [
    { text: 'Changes count from ' },
    ...fromWords(monday, day, today),
    { text: day === 0 ? ', the whole week.' : '.' },
  ]
}

/** One day's values of the fields that follow the day (`DAY_FIELDS`), by field. */
export type DayPlan = Readonly<Record<string, number | boolean>>

/** How an item's amount reads: steps under their own word (K238). */
export type PlanWords = {
  steps?: boolean
  /** A count's unit (K424), "cups". */
  unit?: string
}

/** `n` and its noun, singular for one: "1 set", "3 sets". */
function counted(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

/**
 * A field that follows the day, in the plan's words (K288): "3 sets", "15 reps" or "20 steps",
 * "2 min", "each side" or "per set", "16 kg" or "bodyweight", "5 km", "5 times a week".
 */
export function planValue(field: string, value: number | boolean, how: PlanWords = {}): string {
  const n = typeof value === 'number' ? value : 0
  switch (field) {
    case 'sets':
      return counted(n, 'set', 'sets')
    case 'reps':
      return how.steps ? counted(n, 'step', 'steps') : counted(n, 'rep', 'reps')
    case 'duration':
      return n ? durationText(n) : 'no time'
    case 'perSide':
      return value === true ? 'each side' : 'per set'
    case 'weight':
      return n ? `${n} kg` : 'bodyweight'
    case 'distance':
      return n ? `${n} km` : 'no distance'
    case 'perDay':
      return `${n}${how.unit ? ` ${how.unit}` : ''} a day`
    case 'target':
      return n === 1 ? 'once a week' : `${n} times a week`
    default:
      return String(value)
  }
}

/** A run of days with the same values: from `start` to `end`, 0 for Monday. */
type Stretch = { start: number; end: number; plan: DayPlan }

/** The week's days in runs of the same values of `fields`. */
function stretches(days: readonly DayPlan[], fields: readonly string[]): Stretch[] {
  const out: Stretch[] = []
  days.forEach((plan, d) => {
    const last = out.at(-1)
    if (last && fields.every((f) => last.plan[f] === plan[f])) last.end = d
    else out.push({ start: d, end: d, plan })
  })
  return out
}

/** "Mon", "Mon and Tue", "Mon to Thu": a stretch's days. */
function daysWords(s: Stretch): string {
  if (s.start === s.end) return DAYS[s.start]!
  return `${DAYS[s.start]} ${s.end === s.start + 1 ? 'and' : 'to'} ${DAYS[s.end]}`
}

/** The fields whose value isn't the same every day of the week, in the order given. */
function changing(days: readonly DayPlan[], fields: readonly string[]): string[] {
  return fields.filter((f) => days.some((d) => d[f] !== days[0]![f]))
}

/**
 * The change in force on an item's plan page (K288), from its seven days' values, Monday first:
 * "From today, Wed 16 Dec: 15 reps. Mon and Tue keep 12." The last stretch of days says its values
 * from its first day (the date strong); the stretches before say what they kept, one day in the
 * singular ("Mon keeps 12"), and each after the first after a semicolon ("; Wed and Thu, 15").
 * With one field changed, reps and steps before the change say the number alone, as the mockup
 * does; with more, every value is in full. Null when no value changes in the week.
 */
export function changeSentence(
  days: readonly DayPlan[],
  monday: Date,
  today: number | null,
  how: PlanWords = {},
): Words | null {
  const fields = changing(days, Object.keys(days[0] ?? {}))
  if (!fields.length) return null
  const runs = stretches(days, fields)
  const last = runs.at(-1)!
  const full = (plan: DayPlan) => fields.map((f) => planValue(f, plan[f]!, how)).join(', ')
  const bare = fields.length === 1 && fields[0] === 'reps'
  const kept = (plan: DayPlan) => (bare ? String(plan.reps) : full(plan))
  const before = runs.slice(0, -1).map((s, i) => {
    if (i) return `${daysWords(s)}, ${kept(s.plan)}`
    return `${daysWords(s)} ${s.start === s.end ? 'keeps' : 'keep'} ${kept(s.plan)}`
  })
  return [
    { text: 'From ' },
    ...fromWords(monday, last.start, today),
    { text: `: ${full(last.plan)}.${before.length ? ` ${before.join('; ')}.` : ''}` },
  ]
}

/**
 * The week's goal on a week whose Times a week changed (K288): "This week’s goal is 5. Mon and
 * Tue count at 3 a week, the other days at 5.", the goal strong. `targets` are each day's, Monday
 * first; `goal` is the week's (each day's added up, over 7, rounded up: `weekGoal`). The last
 * stretch is "the other days", or its day's name when it is one day. Null when the goal is the
 * same every day.
 */
export function goalSentence(targets: readonly number[], goal: number): Words | null {
  const days = targets.map((target) => ({ target }))
  if (!changing(days, ['target']).length) return null
  const runs = stretches(days, ['target'])
  const parts = runs.map((s, i) => {
    const at = `at ${s.plan.target}`
    if (i === runs.length - 1)
      return `${s.start === s.end ? DAYS[s.start] : 'the other days'} ${at}`
    if (i) return `${daysWords(s)} ${at}`
    return `${daysWords(s)} ${s.start === s.end ? 'counts' : 'count'} ${at} a week`
  })
  return [
    { text: 'This week’s goal is ' },
    { text: String(goal), strong: true },
    { text: `. ${parts.join(', ')}.` },
  ]
}

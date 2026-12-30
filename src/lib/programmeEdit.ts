import {
  FIELD_WORDS,
  activityMeasure,
  dayText,
  docActivity,
  increaseOn,
  resolved,
  weekOf,
  type Field,
  type Grid,
  type ProgrammeKind,
  type Run,
} from '@/lib/programmes'
import { isRecord, type ExerciseMeasure } from '@/lib/storage'

/**
 * A programme activity's numbers as its page's boxes hold them (K505, K506): what each is on a day,
 * how it goes up, and what a saved change did, in words. Every value is the server's (P4): nothing
 * here computes a plan.
 */

/** The fields that can have a box or an increase, in the order the page shows them. */
const ORDER: Field[] = ['sets', 'reps', 'duration', 'distance', 'weight', 'target']

/** A field's value on `day`: a week that a change split has one from each of its days. */
export function valueOn(grid: Grid, key: string, field: Field, day: string): number | undefined {
  const cell = weekOf(grid, day)?.cells[key]
  return cell?.splits[field]?.filter((s) => s.from <= day).at(-1)?.value ?? cell?.values?.[field]
}

/** How a field goes up: by an amount or a percentage, each week or every few, up to a most. */
export type Rise = {
  field: Field
  how: 'add' | 'rate'
  by: number
  every: number
  max: number | null
}

/**
 * Every increase of the activity in force on `day`: the latest Set increase that counts by then,
 * else the document's rule. A Set increase keeps the rule's `every` and `max` (§8.1).
 */
export function risesOf(run: Run, key: string, day: string): Rise[] {
  const doc = docActivity(run, key)
  return ORDER.flatMap((field): Rise[] => {
    const written = doc?.[field]
    const rule = isRecord(written) ? written : {}
    const set = increaseOn(run, key, field, day)?.change
    const now = set ?? rule
    const how = now.rate !== undefined ? 'rate' : now.add !== undefined ? 'add' : null
    if (!how) return []
    return [
      {
        field,
        how,
        by: resolved(run, now[how]),
        every: Number(rule.every ?? 1),
        max: rule.max === undefined ? null : resolved(run, rule.max),
      },
    ]
  })
}

/** How the activity's fields read on the page: a cardio session's time in minutes, steps as steps. */
export type FieldStyle = { kind: ProgrammeKind; measure?: ExerciseMeasure }

export function styleOf(run: Run, key: string): FieldStyle {
  return { kind: run.kind, measure: activityMeasure(docActivity(run, key)) }
}

/** The field's label over its box: "Sets", "Steps", "Seconds", "Minutes", "Times a week". */
export function fieldLabel(field: Field, { kind, measure }: FieldStyle): string {
  if (field === 'reps' && measure === 'steps') return 'Steps'
  if (field === 'duration') return kind === 'cardio' ? 'Minutes' : 'Seconds'
  if (field === 'target') return 'Times a week'
  return FIELD_WORDS[field].noun
}

/** Whether the field's box is in minutes, over the seconds the plan keeps. */
export function inMinutes(field: Field, { kind }: FieldStyle): boolean {
  return field === 'duration' && kind === 'cardio'
}

/** A stored value as its box shows it, to two decimals at most. */
export function boxValue(field: Field, n: number, style: FieldStyle): number {
  return inMinutes(field, style) ? Math.round((n / 60) * 100) / 100 : n
}

/** The unit after a number whose label doesn't say it: " kg", " km". */
export function unitAfter(field: Field): string {
  return field === 'weight' ? ' kg' : field === 'distance' ? ' km' : ''
}

/** How often an increase comes: "a week", "every 4 weeks". */
export function oftenText(every: number): string {
  return every > 1 ? `every ${every} weeks` : 'a week'
}

/** At most this many weeks' numbers in a line; a longer plan says its first ones and its last. */
const MOST_WEEKS = 12

/**
 * The field's values from the week of `day` to the end, in words: "14 every week.",
 * "Weeks 3 to 8: 17, 19, 20." or "Week 8: 17.". Weeks that don't follow on from one another, as
 * round a pause, are "The weeks ahead". "" when the activity runs in none.
 */
export function weeksAhead(
  grid: Grid,
  key: string,
  field: Field,
  day: string,
  style: FieldStyle,
): string {
  const first = weekOf(grid, day)?.monday ?? day
  const weeks = [
    ...grid.weeks
      .filter((w) => w.monday >= first && w.cells[key]?.state === 'running')
      .map((w) => ({ n: w.programmeWeeks.at(-1)!, value: valueOn(grid, key, field, lastDay(w))! })),
    ...grid.whenResumed.map((w) => ({
      n: w.programmeWeek,
      value: w.cells[key]?.values?.[field] as number,
    })),
  ]
    .filter((w) => w.value !== undefined)
    .map((w) => ({ ...w, value: boxValue(field, w.value, style) }))
  if (!weeks.length) return ''
  const unit = unitAfter(field)
  const values = weeks.map((w) => w.value)
  if (weeks.length === 1) return `Week ${weeks[0]!.n}: ${values[0]}${unit}.`
  if (new Set(values).size === 1) return `${values[0]}${unit} every week.`
  const runsOn = weeks.every((w, i) => i === 0 || w.n === weeks[i - 1]!.n + 1)
  const which = runsOn ? `Weeks ${weeks[0]!.n} to ${weeks.at(-1)!.n}` : 'The weeks ahead'
  const said =
    values.length > MOST_WEEKS
      ? `${values.slice(0, MOST_WEEKS / 2).join(', ')} … ${values.at(-1)}`
      : values.join(', ')
  return `${which}: ${said}${unit}.`
}

function lastDay(week: { days: { date: string }[] }): string {
  return week.days.at(-1)!.date
}

/** Where a change counts from: "from today", "from Thu 31 Dec". */
function fromText(day: string, today: string): string {
  return day === today ? 'from today' : `from ${dayText(day)}`
}

/** What saving a number did: "Reps 15 → 17 from today.", or for one week "… in week 4 only.". */
export function setText(
  field: Field,
  was: number,
  now: number,
  style: FieldStyle,
  at: { day: string; today: string; onlyWeek: number | null },
): string {
  const unit = unitAfter(field)
  const say = (n: number) => `${boxValue(field, n, style)}${unit}`
  const when = at.onlyWeek === null ? fromText(at.day, at.today) : `in week ${at.onlyWeek} only`
  return `${fieldLabel(field, style)} ${say(was)} → ${say(now)} ${when}.`
}

/** What saving an increase did: "Reps now go up 3 a week.", "Weight now goes up 5% a week.". */
export function riseText(rise: Rise, style: FieldStyle): string {
  const one = ['weight', 'distance', 'target'].includes(rise.field)
  const label = fieldLabel(rise.field, style)
  if (rise.by === 0) return `${label} now ${one ? 'stays' : 'stay'} the same.`
  const size = Math.abs(rise.by)
  const by =
    rise.how === 'rate'
      ? `${size}%`
      : `${boxValue(rise.field, size, style)}${unitAfter(rise.field)}`
  return `${label} now ${one ? 'goes' : 'go'} ${rise.by < 0 ? 'down' : 'up'} ${by} ${oftenText(rise.every)}.`
}

/**
 * What the server says of a time, for a box in minutes. It counts in seconds, so each one becomes
 * minutes, or says it is seconds when it isn't an exact number of minutes. A date or a week in the
 * sentence stays as it is.
 */
export function minutesWords(message: string): string {
  return message
    .replace(
      /\b(steps of|multiple of|goes to is|comes to|most is|least is|from|to) (-?\d+)(?: s\b)?/g,
      (_, words: string, n: string) => {
        const minutes = Number(n) / 60
        const exact = Math.abs(minutes * 100 - Math.round(minutes * 100)) < 1e-9
        return `${words} ${exact ? `${minutes.toLocaleString('en-US')} min` : `${n} s`}`
      },
    )
    .replace('a whole number from', 'a time from')
}

/** The activity as its programme has it on `day`: the plan the tracker holds is its week's last. */
export function itemOn<T extends { id: string }>(grid: Grid, item: T, day: string): T {
  const now = Object.fromEntries(
    ORDER.flatMap((field) => {
      const value = valueOn(grid, item.id, field, day)
      return value === undefined ? [] : [[field, value]]
    }),
  )
  return { ...item, ...now }
}

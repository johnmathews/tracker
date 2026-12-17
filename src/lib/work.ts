import {
  weekName,
  type Run,
  type Work,
  type WorkActivity,
  type WorkMeasure,
  type WorkSeries,
} from '@/lib/programmes'
import { numberWord } from '@/lib/words'

/**
 * The work charts' words (K179–K181, work-charts spec §5): amounts with a thousands separator, the
 * line over each chart, and the sentence naming the activities the total leaves out. Every amount
 * is the server's (W4): this module only words them.
 */

const WHOLE = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 })
const TENTHS = new Intl.NumberFormat('en-GB', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const TICK = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 })

/** "3,150 kg", "180 s", "12.5 km": km keeps one decimal, every other unit none (spec §5). */
export function amountText(value: number, unit: string): string {
  return `${(unit === 'km' ? TENTHS : WHOLE).format(value)} ${unit}`
}

/** A value axis's tick: "5,000", "2.5". */
export function tickText(value: number): string {
  return TICK.format(value)
}

/** What each measure counts, in words for a chart's title and its name for a screen reader. */
const MEASURE_WORDS: Record<WorkMeasure, string> = {
  work: 'work in kg',
  reps: 'total reps',
  steps: 'total steps',
  seconds: 'seconds held',
  distance: 'distance in km',
  time: 'time in minutes',
}

/** An activity's title over its chart: its name, and what it counts when that isn't work in kg
 * ("Plank, seconds held"). */
export function activityTitle(activity: WorkActivity): string {
  return activity.measure === 'work'
    ? activity.name
    : `${activity.name}, ${MEASURE_WORDS[activity.measure]}`
}

/** A chart's name for a screen reader: "Back squat: work in kg planned and done, week by week". */
export function chartLabel(name: string, measure: WorkMeasure): string {
  return `${name}: ${MEASURE_WORDS[measure]} planned and done, week by week`
}

/** The line over a chart: its value in ink at 600, between the words. */
export type WorkLine = { before: string; value: string; after: string }

/**
 * "Week 4: **3,150 kg** of 4,725 kg planned. 12,400 kg done so far." (spec §5). An activity without
 * weight leaves out the last sentence: "Week 4: **180 s** of 270 s planned." With no current week
 * in the series (the run has ended, or not started), the line counts the whole programme: "In all:
 * **30,150 kg** of 37,800 kg planned." A plain tracker's weeks (`dated`, K289) have no number:
 * "This week: **105 reps** of 127 reps planned."
 */
export function workLine(
  series: WorkSeries,
  current: string | null,
  soFar: boolean,
  dated = false,
): WorkLine {
  const amount = (v: number) => amountText(v, series.unit)
  const done = series.weeks.reduce((sum, w) => sum + (w.done ?? 0), 0)
  const week = series.weeks.find((w) => w.monday === current)
  if (!week) {
    const planned = series.weeks.reduce((sum, w) => sum + w.planned, 0)
    return { before: 'In all: ', value: amount(done), after: ` of ${amount(planned)} planned.` }
  }
  return {
    before: `${dated ? 'This week' : weekName(week)}: `,
    value: amount(week.done ?? 0),
    after: ` of ${amount(week.planned)} planned.${soFar ? ` ${amount(done)} done so far.` : ''}`,
  }
}

/** Names joined as a sentence says them: "Plank", "Plank and Run", "Plank, Run and Stretch". */
export function listText(names: string[]): string {
  return names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

/**
 * The sentence under the total naming what it leaves out (spec §5): "Plank has no weight, so it is
 * not in the total.", "Plank and Dead hang have no weight, so they are not in the total."; null
 * when it leaves nothing out. A run (K240) is left out whatever its weight, as it has no amount, so
 * it has its own sentence: "Park run counts days of recovery, not work, so it is not in the
 * total." `charted` names the activities with a chart of their own: a name left out without one
 * is a run, which has none. Without `charted`, every name reads as having no weight.
 */
export function leftOutLine(names: string[], charted?: string[]): string | null {
  const runs = charted ? names.filter((n) => !charted.includes(n)) : []
  const light = names.filter((n) => !runs.includes(n))
  const sentence = (group: string[], verb: [string, string], why: string) => {
    if (!group.length) return []
    const one = group.length === 1
    return [
      `${listText(group)} ${one ? verb[0] : verb[1]} ${why}, so ${one ? 'it is' : 'they are'} not in the total.`,
    ]
  }
  const lines = [
    ...sentence(light, ['has', 'have'], 'no weight'),
    ...sentence(runs, ['counts', 'count'], 'days of recovery, not work'),
  ]
  return lines.length ? lines.join(' ') : null
}

/** This week's Monday in the run's grid, which picks each chart's band; null when no week is. */
export function currentMonday(run: Run): string | null {
  return run.grid.weeks.find((w) => w.current)?.monday ?? null
}

/** A week a chart lays out: its Monday and the programme week(s) it holds. */
export type FrameWeek = { monday: string; programmeWeeks: number[] }

/**
 * The weeks every chart of a run lays out: the grid's, as the total's weeks follow them (spec §3).
 * An activity's weeks can be fewer (none before it was added or after it ended); laid on these,
 * its columns line up with the total's and every other activity's.
 */
export function workFrame(run: Run): FrameWeek[] {
  return run.grid.weeks.map((w) => ({ monday: w.monday, programmeWeeks: w.programmeWeeks }))
}

// -- a plain tracker (K289, K291, spec §7): its weeks by date, its total and its Work page --

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** A week's Monday as a plain tracker's chart labels it: "14 Dec". */
export function mondayLabel(monday: string): string {
  const [, m, d] = monday.split('-').map(Number)
  return `${d} ${MONTHS[m! - 1]}`
}

/** A plain week's name in a chart's panel and table: "This week" for this one, else none (its
 * dates name it). */
export function datedWeekName(monday: string, current: string | null): string | null {
  return monday === current ? 'This week' : null
}

/** The total's heading: "The whole tracker, in reps", or "in kg" (spec §7). */
export function totalHeading(unit: string): string {
  return `The whole tracker, in ${unit}`
}

/**
 * Why the page has no total: nothing counts reps or kg ("Nothing in Cardio counts reps or kg, so
 * there is no total."), or nothing has an amount at all.
 */
export function noTotalLine(tracker: string, hasActivities: boolean): string {
  return hasActivities
    ? `Nothing in ${tracker} counts reps or kg, so there is no total.`
    : `Nothing in ${tracker} has an amount to chart.`
}

/** The page's line under its name: "The last eight weeks.", or "This week." for one. */
export function weeksLede(n: number): string {
  return n === 1 ? 'This week.' : `The last ${numberWord(n)} weeks.`
}

/** What a left-out activity counts, as the sentence under a reps total says it. */
const COUNTS: Partial<Record<WorkMeasure, string>> = {
  seconds: 'time',
  time: 'time',
  steps: 'steps',
  distance: 'distance',
}

/**
 * The sentence under a plain tracker's total naming what it leaves out, and why (K289, the
 * mockup's words): "Back extensions, Deep Squats and Hangs count time, and Run counts days of
 * recovery, so they are not in the total." A name with no chart is a run. The reasons come in the
 * order of their first name. A kg total says the programme's sentence (`leftOutLine`). Null when
 * nothing is left out.
 */
export function plainLeftOutLine(
  names: string[],
  activities: WorkActivity[],
  unit: string,
): string | null {
  if (unit === 'kg')
    return leftOutLine(
      names,
      activities.map((a) => a.name),
    )
  if (!names.length) return null
  const why = (name: string) => {
    const measure = activities.find((a) => a.name === name)?.measure
    return measure ? (COUNTS[measure] ?? 'reps') : 'days of recovery'
  }
  const groups = new Map<string, string[]>()
  for (const name of names) groups.set(why(name), [...(groups.get(why(name)) ?? []), name])
  const clauses = [...groups].map(
    ([what, group]) => `${listText(group)} ${group.length === 1 ? 'counts' : 'count'} ${what}`,
  )
  const joined =
    clauses.length < 2 ? clauses[0]! : `${clauses.slice(0, -1).join(', ')}, and ${clauses.at(-1)}`
  return `${joined}, so ${names.length === 1 ? 'it is' : 'they are'} not in the total.`
}

/** The Monday `n` weeks after `monday`. */
function weeksAfter(monday: string, n: number): string {
  const [y, m, d] = monday.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d! + 7 * n)).toISOString().slice(0, 10)
}

/**
 * The weeks every chart of a plain tracker lays out: each Monday from the first any series has to
 * this one, so the total's and every activity's charts line up week for week. None when no series
 * has a week.
 */
export function plainFrame(work: Work, current: string): FrameWeek[] {
  const mondays = [work.total, ...work.activities].flatMap(
    (s) => s?.weeks.map((w) => w.monday) ?? [],
  )
  if (!mondays.length) return []
  const first = mondays.reduce((a, b) => (a < b ? a : b))
  const last = [current, ...mondays].reduce((a, b) => (a > b ? a : b))
  const frame: FrameWeek[] = []
  for (let monday = first; monday <= last; monday = weeksAfter(monday, 1))
    frame.push({ monday, programmeWeeks: [] })
  return frame
}

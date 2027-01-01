import { addDays, dateKey, fromKey } from '@/lib/dates'
import { dayText } from '@/lib/programmes'
import type { OrderPlace } from '@/lib/programmeOrder'
import { countOf, numberWord } from '@/lib/words'

/*
 * The Order tab's rows (docs/specs/2027-01-01-programme-order.md §4, OrderList card). The server
 * works the order out. What is here only draws a change until its answer comes, as it will draw it.
 */

/** A place, with a key that stays with it as it moves. */
export type OrderRow = OrderPlace & { key: string }
/** A programme that can have a place: its tracker. */
export type OrderProgramme = { id: string; name: string }

/** The activities a row names before it counts the rest. */
const MOST_NAMES = 3

/** The rows in the order of `keys`, on the order's `today`. `carrying`: a row is not put down yet. */
export function arranged(
  rows: readonly OrderRow[],
  keys: readonly string[],
  today: string,
  carrying = false,
): OrderRow[] {
  const byKey = new Map(rows.map((r) => [r.key, r]))
  return dealt(
    rows,
    keys.flatMap((key) => byKey.get(key) ?? []),
    today,
    carrying,
  )
}

/** The rows with `tracker` (null for a rest day) in the place `key`. */
export function placed(
  rows: readonly OrderRow[],
  key: string,
  tracker: string | null,
  today: string,
): OrderRow[] {
  return dealt(
    rows,
    rows.map((r) => (r.key === key ? { key, tracker } : r)),
    today,
  )
}

/**
 * New places with the days and sessions of the old ones dealt out again. The days stay in their
 * order, and so do a programme's sessions, whose turns go on. A session done out of turn passes over
 * its programme's first place, as the server has it. In the first place, one done before today goes
 * to the end, and one done today is today's. While a row is carried, each stays where it is drawn.
 */
function dealt(
  before: readonly OrderRow[],
  places: readonly Pick<OrderRow, 'key' | 'tracker'>[],
  today: string,
  carrying = false,
): OrderRow[] {
  const passed = before.filter((r) => r.done !== null)
  let next = places.map(({ key, tracker }) => {
    const at = tracker === null ? -1 : passed.findIndex((r) => r.tracker === tracker)
    return { key, tracker, was: at < 0 ? null : passed.splice(at, 1)[0]! }
  })
  /** The session done today, when its place is today's. */
  let first: OrderRow | null = null
  while (!carrying && next[0]?.was && !first) {
    const head = { ...next[0], was: null }
    if (next[0].was.done === today) [first, next] = [next[0].was, [head, ...next.slice(1)]]
    else next = [...next.slice(1), head]
  }

  const days = before.flatMap((r) => (r.done === null && r.date !== null ? [r.date] : []))
  const turns = new Map<string, number>()
  return next.map(({ key, tracker, was }) => {
    if (was) return { ...was, key }
    const date = days.shift() ?? null
    // A place passed over that goes leaves the rest a day short: the day after the last.
    if (date !== null && !days.length) days.push(dateKey(addDays(fromKey(date), 1)))
    if (tracker === null) return { key, tracker, items: [], runs: false, date, done: null }
    const sessions = before.filter((r) => r.tracker === tracker && r.done === null)
    if (first?.tracker === tracker) sessions.unshift(first)
    const turn = turns.get(tracker) ?? 0
    turns.set(tracker, turn + 1)
    // A programme that had no place has no session to show until the server says it.
    const { items, runs } = sessions[turn % sessions.length] ?? { items: [], runs: true }
    return { key, tracker, items, runs, date, done: null }
  })
}

/** "Swings, Clean and press, Squat", or with more, "Push-ups, Hangs and 4 more". */
export function activitiesText(names: readonly string[]): string {
  if (names.length <= MOST_NAMES) return names.join(', ')
  const shown = MOST_NAMES - 1
  return `${names.slice(0, shown).join(', ')} and ${names.length - shown} more`
}

/** A place's day: "Today", "Tomorrow", "Sun 3 Jan", or "Done Thu 31 Dec" when it is passed over. */
export function whenText(row: Pick<OrderPlace, 'date' | 'done'>, today: string): string {
  if (row.done !== null) return `Done ${dayText(row.done)}`
  if (row.date === null) return ''
  if (row.date === today) return 'Today'
  if (row.date === dateKey(addDays(fromKey(today), 1))) return 'Tomorrow'
  return dayText(row.date)
}

/**
 * The lines under the list: a programme with no place, and one whose places don't match the sessions
 * a week its goal asks for. A goal the server hasn't given is compared with nothing.
 */
export function orderNotes(
  rows: readonly Pick<OrderPlace, 'tracker'>[],
  goals: Readonly<Record<string, number>>,
  programmes: readonly OrderProgramme[],
): string[] {
  return programmes.flatMap(({ id, name }) => {
    const places = rows.filter((r) => r.tracker === id).length
    const goal = goals[id]
    if (!places) return [`${name} isn’t in the order.`]
    if (!goal || goal === places) return []
    return [
      `${name} has ${countOf(places, 'session')} here. Its goal is ${numberWord(goal)} a week.`,
    ]
  })
}

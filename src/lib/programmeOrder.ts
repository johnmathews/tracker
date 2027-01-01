import { addDays, dateKey, daysBetween, fromKey } from '@/lib/dates'
import { isRecord } from '@/lib/storage'

/*
 * The order of the programmes (docs/specs/2027-01-01-programme-order.md) as `/api/state` sends it.
 * The server works it out from the marks; the app only reads it. Programmes are tracker ids, and
 * days are `YYYY-MM-DD` by the server's clock.
 */

/** A session: a programme and its activities' ids. */
export type Session = { tracker: string; items: string[] }

/** One of the seven places, today's first. */
export type OrderPlace = {
  /** The programme, or null for a rest day. */
  tracker: string | null
  items: string[]
  /** False for a rest day, and for a programme with nothing to do. */
  runs: boolean
  /** The next day it comes, or the day its session was done out of turn: then it is passed over. */
  date: string | null
  done: string | null
}

export type MissedActivity = { tracker: string; item: string; date: string }

/** What Today lists: the order's part of it, as the day began, so a mark moves no row. */
export type OrderLists = {
  today: Session | null
  tomorrow: Session | null
  restToday: boolean
  restTomorrow: boolean
  missed: MissedActivity[]
}

export type ProgrammeOrder = {
  /** What a change is made on (`PUT /api/order`). */
  rev: string
  today: string
  rows: OrderPlace[]
  /** The sessions a week each programme's goal asks for. */
  goals: Record<string, number>
  /** How many sessions take turns in each programme, and which each activity is in, from 1. */
  sessions: Record<string, { count: number; items: Record<string, number[]> }>
  /** The activities the order plans, from each day on. Any other keeps its recommended days. */
  members: { from: string; items: Record<string, string[]> }[]
  /** Each planned day, past and to come. A day without one is a rest day. */
  days: Record<string, Session>
  lists: OrderLists
}

/** An order to start from, for an account with none: this week's Monday's place first. */
export type OrderOffer = {
  places: (string | null)[]
  rows: OrderPlace[]
  goals: Record<string, number>
}

export const ORDER_PLACES = 7
/** The days a missed activity stays in Today's list (spec §5). */
export const MISSED_DAYS = 7

/** The state's `order`, checked as far as the screens lean on it; null for none or a damaged one. */
export function orderFrom(v: unknown): ProgrammeOrder | null {
  if (!isRecord(v) || typeof v.rev !== 'string' || typeof v.today !== 'string') return null
  if (!isPlaces(v.rows) || !Array.isArray(v.members)) return null
  const { goals, sessions, days, lists } = v
  if (!isRecord(goals) || !isRecord(sessions) || !isRecord(days) || !isRecord(lists)) return null
  if (!Array.isArray(lists.missed)) return null
  return v as unknown as ProgrammeOrder
}

export function offerFrom(v: unknown): OrderOffer | null {
  if (!isRecord(v) || !isPlaces(v.rows) || !isRecord(v.goals)) return null
  return Array.isArray(v.places) && v.places.length === ORDER_PLACES
    ? (v as unknown as OrderOffer)
    : null
}

function isPlaces(v: unknown): v is OrderPlace[] {
  return (
    Array.isArray(v) &&
    v.length === ORDER_PLACES &&
    v.every((row) => isRecord(row) && Array.isArray(row.items))
  )
}

/**
 * Whether the order plans an activity on a day, or null when the activity keeps its own recommended
 * days: it isn't in the order on that day, or the order hadn't begun.
 */
export function plannedOn(
  order: ProgrammeOrder | null,
  tracker: string,
  item: string,
  day: string,
): boolean | null {
  const since = order?.members.filter((m) => m.from <= day).at(-1)
  if (!order || !since?.items[tracker]?.includes(item)) return null
  const session = order.days[day]
  return session?.tracker === tracker && session.items.includes(item)
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh']

/**
 * Which of its programme's sessions the order puts an activity in (spec §3), for the line under its
 * recommended days. Undefined when there is no order, or its programme isn't in it.
 */
export function sessionsLine(
  order: ProgrammeOrder | null,
  tracker: string,
  item: string,
): string | undefined {
  const programme = order?.sessions[tracker]
  if (!programme) return undefined
  const names = (programme.items[item] ?? []).map((n) => ORDINALS[n - 1])
  if (!names.length) return 'Not in the order.'
  if (names.length === programme.count) return 'In the order: every session.'
  const last = names.pop()!
  return names.length
    ? `In the order: ${names.join(', ')} and ${last} sessions.`
    : `In the order: ${last} session.`
}

/**
 * The lists for `day`. On a later day than the order was sent, which a device offline overnight
 * shows, they come from the days ahead, as if each session since was done.
 */
export function listsOn(order: ProgrammeOrder, day: string): OrderLists {
  if (day === order.today) return order.lists
  const today = order.days[day] ?? null
  const tomorrow = order.days[dateKey(addDays(fromKey(day), 1))] ?? null
  return {
    today,
    tomorrow,
    restToday: today === null,
    restTomorrow: tomorrow === null,
    missed: order.lists.missed.filter(({ tracker, item, date }) => {
      const ago = daysBetween(fromKey(date), fromKey(day))
      const listed = today?.tracker === tracker && today.items.includes(item)
      return ago > 0 && ago <= MISSED_DAYS && !listed
    }),
  }
}

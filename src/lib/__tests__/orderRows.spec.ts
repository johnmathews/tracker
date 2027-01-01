import { describe, expect, it } from 'vitest'
import {
  activitiesText,
  arranged,
  orderNotes,
  placed,
  whenText,
  type OrderRow,
} from '@/lib/orderRows'
import { fridayOrder } from '@/lib/__tests__/orderCase'

/** The Order tab's rows (docs/specs/2027-01-01-programme-order.md §4), on John's Friday. */
const TODAY = '2027-01-01'
const friday = (): OrderRow[] => fridayOrder().rows.map((r, i) => ({ ...r, key: String(i) }))
const trackers = (rows: OrderRow[]) => rows.map((r) => r.tracker ?? '-').join('')
const days = (rows: OrderRow[]) => rows.map((r) => r.done ?? r.date)
const PROGRAMMES = [
  { id: 'k', name: 'Kettlebells' },
  { id: 'h', name: 'Heavy Clubs' },
  { id: 'b', name: 'Bodyweight' },
]

describe('moving a row', () => {
  it('deals the days out again in the new order, and passes the same place over', () => {
    const rows = arranged(friday(), ['1', '0', '2', '3', '4', '5', '6'], TODAY)
    expect(trackers(rows)).toBe('hkb-khb')
    expect(rows.map((r) => r.key)).toEqual(['1', '0', '2', '3', '4', '5', '6'])
    expect(days(rows)).toEqual([
      '2027-01-01',
      '2027-01-02',
      '2026-12-31',
      '2027-01-03',
      '2027-01-04',
      '2027-01-05',
      '2027-01-06',
    ])
  })

  it('keeps a programme’s sessions taking turns', () => {
    // The later Kettlebells goes first, and is still the session with the squat.
    const rows = arranged(friday(), ['4', '0', '1', '2', '3', '5', '6'], TODAY)
    expect(rows[0]!.items).toEqual(['swing', 'clean', 'squat'])
    expect(rows[1]!.items).toEqual(['swing', 'clean', 'getup'])
  })

  it('passes over a programme’s first place, as the server does', () => {
    const rows = arranged(friday(), ['0', '1', '6', '3', '4', '5', '2'], TODAY)
    expect(rows.map((r) => r.done)).toEqual([null, null, '2026-12-31', null, null, null, null])
    // The place passed over can’t be today’s: the next one is.
    const first = arranged(friday(), ['2', '0', '1', '3', '4', '5', '6'], TODAY)
    expect(trackers(first)).toBe('kh-khbb')
    expect(first[0]!.date).toBe(TODAY)
    expect(first.at(-1)).toMatchObject({ key: '2', date: '2027-01-07', done: null })
  })
})

describe('a session done out of turn today', () => {
  /** Kettlebells was today's, and Bodyweight was done instead. */
  const done = (): OrderRow[] => friday().map((r) => (r.key === '2' ? { ...r, done: TODAY } : r))

  it('is today’s once its place is first, as the server has it', () => {
    const rows = arranged(done(), ['2', '0', '1', '3', '4', '5', '6'], TODAY)
    expect(rows.map((r) => r.key)).toEqual(['2', '0', '1', '3', '4', '5', '6'])
    expect(rows[0]).toMatchObject({ date: TODAY, done: null, items: done()[2]!.items })
    expect(rows.map((r) => r.date).at(-1)).toBe('2027-01-07')
  })

  it('stays passed over anywhere else', () => {
    const rows = arranged(done(), ['0', '2', '1', '3', '4', '5', '6'], TODAY)
    expect(rows.map((r) => r.done)).toEqual([null, TODAY, null, null, null, null, null])
  })
})

describe('a row carried by the keys', () => {
  it('is drawn where it is, even one passed over in the first place', () => {
    const rows = arranged(friday(), ['2', '0', '1', '3', '4', '5', '6'], TODAY, true)
    expect(rows.map((r) => r.key)).toEqual(['2', '0', '1', '3', '4', '5', '6'])
    expect(rows[0]).toMatchObject({ date: null, done: '2026-12-31' })
  })
})

describe('picking for a place', () => {
  it('puts a programme there with its next session, or a rest day', () => {
    const more = placed(friday(), '3', 'k', TODAY)
    expect(trackers(more)).toBe('khbkkhb')
    expect(more[3]!.items).toEqual(['swing', 'clean', 'getup'])
    expect(more[4]!.items).toEqual(['swing', 'clean', 'squat'])
    const rest = placed(friday(), '0', null, TODAY)
    expect(rest[0]).toMatchObject({ tracker: null, items: [], runs: false, date: TODAY })
  })

  it('has one more day when the place passed over goes', () => {
    expect(days(placed(placed(friday(), '2', null, TODAY), '6', null, TODAY)).at(-1)).toBe(
      '2027-01-07',
    )
  })

  it('shows no activities yet for a programme that had no place', () => {
    expect(placed(friday(), '3', 'new', TODAY)[3]).toMatchObject({
      tracker: 'new',
      items: [],
      runs: true,
    })
  })
})

describe('the words', () => {
  it('names up to three activities, then counts the rest', () => {
    expect(activitiesText([])).toBe('')
    expect(activitiesText(['Swings', 'Clean and press', 'Squat'])).toBe(
      'Swings, Clean and press, Squat',
    )
    expect(activitiesText(['Push-ups', 'Hangs', 'C', 'D', 'E', 'F'])).toBe(
      'Push-ups, Hangs and 4 more',
    )
  })

  it('says the day, or when a place’s session was done', () => {
    expect(friday().map((r) => whenText(r, TODAY))).toEqual([
      'Today',
      'Tomorrow',
      'Done Thu 31 Dec',
      'Sun 3 Jan',
      'Mon 4 Jan',
      'Tue 5 Jan',
      'Wed 6 Jan',
    ])
    // A device offline past midnight: the day it was for, not an old "Today".
    expect(whenText(friday()[0]!, '2027-01-02')).toBe('Fri 1 Jan')
    expect(whenText({ ...friday()[0]!, date: null }, TODAY)).toBe('')
  })

  it('says when places don’t match a goal, and when a programme has none', () => {
    const { goals } = fridayOrder()
    expect(orderNotes(friday(), goals, PROGRAMMES)).toEqual([])
    const rows = placed(
      placed(placed(friday(), '1', 'k', TODAY), '5', null, TODAY),
      '6',
      null,
      TODAY,
    )
    expect(orderNotes(rows, goals, PROGRAMMES)).toEqual([
      'Kettlebells has three sessions here. Its goal is two a week.',
      'Heavy Clubs isn’t in the order.',
      'Bodyweight has one session here. Its goal is two a week.',
    ])
    // A goal the server hasn’t given, or of none, is compared with nothing.
    expect(orderNotes(rows, { k: 0 }, PROGRAMMES)).toEqual(['Heavy Clubs isn’t in the order.'])
  })
})

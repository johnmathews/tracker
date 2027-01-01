import { describe, expect, it } from 'vitest'
import { listsOn, offerFrom, orderFrom, plannedOn } from '@/lib/programmeOrder'
import { fridayOrder } from '@/lib/__tests__/orderCase'

describe('orderFrom and offerFrom', () => {
  it('takes what the server sends', () => {
    const order = fridayOrder()
    expect(orderFrom(JSON.parse(JSON.stringify(order)))).toEqual(order)
    const offer = { places: Array(7).fill(null), rows: order.rows, goals: {} }
    expect(offerFrom(offer)).toEqual(offer)
  })

  it.each([
    undefined,
    null,
    [],
    {},
    { ...fridayOrder(), rev: 3 },
    { ...fridayOrder(), rows: [] },
    { ...fridayOrder(), rows: Array(7).fill('k') },
    { ...fridayOrder(), members: null },
    { ...fridayOrder(), days: [] },
    { ...fridayOrder(), lists: {} },
  ])('reads a damaged order as none (%#)', (v) => {
    expect(orderFrom(v)).toBeNull()
  })

  it.each([null, {}, { places: [], rows: fridayOrder().rows, goals: {} }])(
    'reads a damaged offer as none (%#)',
    (v) => {
      expect(offerFrom(v)).toBeNull()
    },
  )
})

describe('plannedOn', () => {
  const order = fridayOrder()

  it('says which days the order plans, behind and ahead', () => {
    expect(plannedOn(order, 'k', 'swing', '2026-12-28')).toBe(true)
    expect(plannedOn(order, 'k', 'squat', '2026-12-28')).toBe(false)
    expect(plannedOn(order, 'k', 'squat', '2027-01-01')).toBe(true)
    expect(plannedOn(order, 'h', 'in', '2027-01-01')).toBe(false)
    expect(plannedOn(order, 'h', 'in', '2027-01-03')).toBe(false)
  })

  it('leaves an activity outside the order, and the days before it, to its own days', () => {
    expect(plannedOn(order, 'b', 'run', '2027-01-02')).toBeNull()
    expect(plannedOn(order, 'diet', 'water', '2027-01-02')).toBeNull()
    expect(plannedOn(order, 'k', 'swing', '2026-12-27')).toBeNull()
    expect(plannedOn(null, 'k', 'swing', '2027-01-01')).toBeNull()
  })

  it('goes by what the order planned at the time', () => {
    const later = fridayOrder()
    later.members.push({ from: '2027-01-05', items: { h: ['in'] } })
    expect(plannedOn(later, 'k', 'swing', '2027-01-04')).toBe(true)
    expect(plannedOn(later, 'k', 'swing', '2027-01-05')).toBeNull()
  })
})

describe('listsOn', () => {
  it('gives the server’s lists on the day it sent them', () => {
    const order = fridayOrder()
    expect(listsOn(order, '2027-01-01')).toBe(order.lists)
  })

  it('reads a later day, offline, from the days ahead', () => {
    const order = fridayOrder()
    const saturday = listsOn(order, '2027-01-02')
    expect(saturday.today).toEqual({ tracker: 'h', items: ['in', 'out', 'cast'] })
    expect([saturday.restToday, saturday.restTomorrow]).toEqual([false, true])
    const sunday = listsOn(order, '2027-01-03')
    expect([sunday.today, sunday.restToday]).toEqual([null, true])
    expect(sunday.tomorrow?.tracker).toBe('k')
  })

  it('drops a miss after seven days, and one the day’s session has', () => {
    const order = fridayOrder()
    const ids = (day: string) => listsOn(order, day).missed.map((m) => m.item)
    expect(ids('2027-01-03')).toEqual(['getup', 'shin', 'deck'])
    expect(ids('2027-01-04')).toEqual(['shin', 'deck'])
    expect(ids('2027-01-05')).toEqual(['getup', 'shin', 'deck'])
    expect(ids('2027-01-06')).toEqual([])
    expect(ids('2027-01-07')).toEqual(['shin', 'deck'])
    expect(ids('2027-01-08')).toEqual([])
  })
})

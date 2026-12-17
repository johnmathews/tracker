import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePlannerStore } from '@/stores/planner'

// Wednesday 9 December 2026: the week is Mon 7 – Sun 13.
const NOW = new Date(2026, 11, 9, 15, 26)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.useRealTimers()
})

const keys = () => usePlannerStore().days.map((d) => d.key)
const names = () => usePlannerStore().days.map((d) => d.name)

describe('the week view’s columns (K243)', () => {
  it('is the week Mon–Sun by default, each day its own week’s', () => {
    const p = usePlannerStore()
    expect(p.weekView).toBe('week')
    expect(p.rolling).toBe(false)
    expect(names()).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(p.days.map((d) => d.week)).toEqual(Array(7).fill('2026-12-07'))
    expect(p.days.map((d) => d.index)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(p.weeks).toEqual(['2026-12-07'])
    expect(p.nowLabel).toBe('View current week')
  })

  it('is the last 7 days in Last 7 days: today the last column, across two weeks', () => {
    const p = usePlannerStore()
    p.setWeekView('last7')
    expect(p.rolling).toBe(true)
    expect(keys()).toEqual([
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ])
    expect(names()).toEqual(['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'])
    expect(p.days.at(-1)!.isToday).toBe(true)
    expect(p.days.some((d) => d.isFuture)).toBe(false)
    expect(p.days.map((d) => [d.week, d.index])).toEqual([
      ['2026-11-30', 3],
      ['2026-11-30', 4],
      ['2026-11-30', 5],
      ['2026-11-30', 6],
      ['2026-12-07', 0],
      ['2026-12-07', 1],
      ['2026-12-07', 2],
    ])
    expect(p.weeks).toEqual(['2026-11-30', '2026-12-07'])
    // The week on screen is the one holding the last day: Edit plan's, and the item pages'.
    expect(p.weekKey).toBe('2026-12-07')
    expect(p.label).toBe('Last 7 days')
    expect(p.barLabel).toBe('Last 7 days')
    expect(p.nowLabel).toBe('View today')
    expect(p.otherWeek).toBe(false)
  })

  it('is the last 14 days in Last 14 days, across three weeks', () => {
    const p = usePlannerStore()
    p.setWeekView('last14')
    expect(p.days).toHaveLength(14)
    expect(p.days[0]!.key).toBe('2026-11-26')
    expect(p.days.at(-1)!.key).toBe('2026-12-09')
    expect(p.weeks).toEqual(['2026-11-23', '2026-11-30', '2026-12-07'])
    expect(p.label).toBe('Last 14 days')
  })

  it('moves the window 7 days a press, titled by its dates away from today (K246)', () => {
    const p = usePlannerStore()
    p.setWeekView('last14')
    p.prevWeek()
    expect(p.days[0]!.key).toBe('2026-11-19')
    expect(p.days.at(-1)!.key).toBe('2026-12-02')
    expect(p.label).toBe('19 Nov – 2 Dec')
    expect(p.otherWeek).toBe(true)
    p.setWeekView('last7')
    expect(p.label).toBe('26 Nov – 2 Dec')
    p.nextWeek()
    p.nextWeek()
    // A week ahead: future days, and the year once the window ends in another.
    expect(p.days.at(-1)!.key).toBe('2026-12-16')
    expect(p.days.at(-1)!.isFuture).toBe(true)
    expect(p.label).toBe('10–16 December')
    for (let i = 0; i < 3; i++) p.nextWeek()
    expect(p.label).toBe('31 Dec – 6 Jan 2027')
    p.thisWeek()
    expect(p.label).toBe('Last 7 days')
  })

  it('titles a window by its dates even when the week is titled by its number', () => {
    const p = usePlannerStore()
    p.setWeekTitle('number')
    p.setWeekView('last7')
    p.prevWeek()
    expect(p.label).toBe('26 Nov – 2 Dec')
  })

  it('shows Edit plan the Mon–Sun week holding the window’s last day', () => {
    const p = usePlannerStore()
    p.setWeekView('last14')
    p.prevWeek()
    p.setConfigMode(true)
    expect(p.rolling).toBe(false)
    expect(keys()[0]).toBe('2026-11-30')
    expect(keys().at(-1)).toBe('2026-12-06')
    expect(p.weeks).toEqual(['2026-11-30'])
    expect(p.label).toBe('30 Nov – 6 Dec')
    p.setConfigMode(false)
    expect(p.days).toHaveLength(14)
  })
})

describe('the shade on an even week’s days (K248)', () => {
  it('shades no day by default, Shade even weeks being off', () => {
    const p = usePlannerStore()
    expect([p.shadeWeeks, p.shadeWeeksKnown]).toEqual([false, false])
    p.setWeekView('last14')
    expect(p.days.some((d) => d.shade)).toBe(false)
    p.setWeekView('last7')
    expect(p.days.some((d) => d.shade)).toBe(false)
  })

  it('shades the days of an even-numbered week in a rolling window, none in Mon–Sun or Edit plan, once Shade even weeks is on', () => {
    const p = usePlannerStore()
    p.setShadeWeeks(true)
    // Mon–Sun: week 50, even, but one week has no shade.
    expect(p.days.map((d) => d.shade)).toEqual(Array(7).fill(false))
    p.setWeekView('last14')
    // 26–29 November in week 48, 30 Nov – 6 Dec in week 49, 7–9 December in week 50.
    expect(p.days.map((d) => d.shade)).toEqual([
      ...Array(4).fill(true),
      ...Array(7).fill(false),
      ...Array(3).fill(true),
    ])
    // A week keeps its shade as the window moves.
    p.prevWeek()
    expect(p.days.filter((d) => d.shade).map((d) => d.key)).toEqual([
      '2026-11-23',
      '2026-11-24',
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
    ])
    p.setConfigMode(true)
    expect(p.days.some((d) => d.shade)).toBe(false)
  })
})

describe('the move the days slide by (K249)', () => {
  it('counts each move and the days it moved, back negative; View today moves back to today', () => {
    const p = usePlannerStore()
    expect(p.shift).toEqual({ by: 0, n: 0 })
    p.prevWeek()
    expect(p.shift).toEqual({ by: -7, n: 1 })
    p.prevWeek()
    p.nextWeek()
    expect(p.shift).toEqual({ by: 7, n: 3 })
    p.thisWeek()
    expect(p.shift).toEqual({ by: 7, n: 4 })
    // Already at today: no move, nothing to slide.
    p.thisWeek()
    expect(p.shift.n).toBe(4)
    // A view switch moves nothing.
    p.setWeekView('last7')
    expect(p.shift.n).toBe(4)
  })
})

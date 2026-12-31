import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { STRIP_MORE, STRIP_WEEKS, usePlannerStore } from '@/stores/planner'
import { addDays, dateKey } from '@/lib/dates'

// Wednesday 9 December 2026: the week is Mon 7 – Sun 13, an even week (50).
const NOW = new Date(2026, 11, 9, 15, 26)
/** The key of the Monday `weeks` weeks before this one (Mon 7 December). */
const mondayBack = (weeks: number) => dateKey(addDays(new Date(2026, 11, 7), -7 * weeks))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.useRealTimers()
})

/** The planner on a phone (K252): the days are one strip. */
function phone(view: 'week' | 'last7' | 'last14' = 'last14') {
  const p = usePlannerStore()
  p.setWeekView(view)
  p.stripScreen = true
  return p
}

describe('the strip of days on a phone (K252)', () => {
  it('is off on a laptop and in Edit plan, on on a phone', () => {
    const p = usePlannerStore()
    expect(p.strip).toBe(false)
    p.stripScreen = true
    expect(p.strip).toBe(true)
    p.setConfigMode(true)
    expect(p.strip).toBe(false)
  })

  it('runs from a Monday weeks back to today in the rolling views', () => {
    const p = phone('last7')
    const keys = p.days.map((d) => d.key)
    expect(keys[0]).toBe(mondayBack(STRIP_WEEKS - 1))
    expect(keys.at(-1)).toBe('2026-12-09')
    expect(keys).toHaveLength(7 * (STRIP_WEEKS - 1) + 3)
    expect(p.days.at(-1)!.isToday).toBe(true)
    expect(p.weeks).toHaveLength(STRIP_WEEKS)
  })

  it('runs to this Sunday in Mon–Sun, shaded on an even week as the rolling views are', () => {
    const p = phone('week')
    expect(p.days.at(-1)!.key).toBe('2026-12-13')
    expect(p.days).toHaveLength(7 * STRIP_WEEKS)
    // Off by default: no stripes on a phone until Shade even weeks is on.
    expect(p.days.some((d) => d.shade)).toBe(false)
    p.setShadeWeeks(true)
    // Week 50 (7–13 Dec) is even, week 49 (30 Nov – 6 Dec) odd.
    expect(p.days.at(-1)!.shade).toBe(true)
    expect(p.days.at(-8)!.shade).toBe(false)
  })

  it('shows a week’s worth of days, and fourteen in Last 14 days on its side', () => {
    const p = phone('last14')
    expect(p.stripShown).toBe(7)
    p.landscape = true
    expect(p.stripShown).toBe(14)
    p.setWeekView('last7')
    expect(p.stripShown).toBe(7)
  })

  it('loads more weeks further back, the last day where it was', () => {
    const p = phone('last7')
    p.loadEarlier()
    expect(p.days[0]!.key).toBe(mondayBack(STRIP_WEEKS + STRIP_MORE - 1))
    expect(p.days).toHaveLength(7 * (STRIP_WEEKS + STRIP_MORE - 1) + 3)
    expect(p.days.at(-1)!.key).toBe('2026-12-09')
  })

  it('loads once for each tracker’s ask from the same start', () => {
    const p = phone('last7')
    const first = p.days[0]!.key
    p.loadEarlier(first)
    p.loadEarlier(first)
    p.loadEarlier(first)
    expect(p.days[0]!.key).toBe(mondayBack(STRIP_WEEKS + STRIP_MORE - 1))
  })

  it('takes its rows from the weeks of the days on show, once it rests (K386)', () => {
    const p = phone('week')
    expect(p.weeks).toHaveLength(STRIP_WEEKS)
    expect(p.rowWeeks).toEqual(['2026-12-07'])
    // Under the finger the rows stay; at rest across two weeks, both have theirs.
    p.setStripLive('2026-12-10')
    expect(p.rowWeeks).toEqual(['2026-12-07'])
    p.setStripRest('2026-12-10')
    expect(p.rowWeeks).toEqual(['2026-11-30', '2026-12-07'])
    p.setStripRest('2026-12-06')
    expect(p.rowWeeks).toEqual(['2026-11-30'])
    // A laptop's window shows every day it holds.
    p.stripScreen = false
    expect(p.rowWeeks).toEqual(p.weeks)
  })

  it('follows today across midnight', () => {
    const p = phone('last7')
    vi.setSystemTime(new Date(2026, 11, 10, 0, 1))
    p.refreshNow()
    expect(p.days.at(-1)!.key).toBe('2026-12-10')
  })
})

describe('the strip’s title (K252)', () => {
  it('counts the days on show at today (K274), and reads their dates away from it', () => {
    const p = phone('last14')
    // Upright, a week's worth is on show, so Last 14 days reads Last 7 days.
    expect(p.label).toBe('Last 7 days')
    expect(p.barLabel).toBe('Last 7 days')
    expect(p.otherWeek).toBe(false)
    expect(p.nowLabel).toBe('View today')
    p.setStripLive('2026-12-02')
    expect(p.label).toBe('26 Nov – 2 Dec')
    expect(p.barLabel).toBe('26 Nov – 2 Dec')
    expect(p.otherWeek).toBe(true)
    // On its side fourteen are on show.
    p.landscape = true
    expect(p.label).toBe('19 Nov – 2 Dec')
    p.setStripLive(null)
    expect(p.label).toBe('Last 14 days')
  })

  it('reads the week in Mon–Sun on a whole week, and the days on show between weeks', () => {
    const p = phone('week')
    expect(p.label).toBe('7–13 December')
    expect(p.barLabel).toBe('7–13 December')
    expect(p.otherWeek).toBe(false)
    expect(p.nowLabel).toBe('View current week')
    // Thu 4 to Wed 10: today is still on show.
    p.setStripLive('2026-12-10')
    expect(p.label).toBe('4–10 December')
    expect(p.otherWeek).toBe(false)
    p.setStripLive('2026-12-06')
    expect(p.label).toBe('30 Nov – 6 Dec')
    expect(p.otherWeek).toBe(true)
    p.setWeekTitle('number')
    expect(p.label).toBe('Week 49')
    expect(p.barLabel).toBe('Week 49')
  })

  it('offers View current week only once no day of this week is on show (K390)', () => {
    // Sunday 13 December, the week's last day.
    vi.setSystemTime(new Date(2026, 11, 13, 15, 26))
    const p = phone('week')
    // Sun 6 to Sat 12: today is off the screen, six days of its week are not.
    p.setStripLive('2026-12-12')
    expect(p.otherWeek).toBe(false)
    // Tue 1 to Mon 7: Monday is the last of them.
    p.setStripLive('2026-12-07')
    expect(p.otherWeek).toBe(false)
    p.setStripLive('2026-12-06')
    expect(p.otherWeek).toBe(true)
  })

  it('offers View today in Last 7 days as soon as today is off the strip, whatever the week', () => {
    const p = phone('last7')
    // Wed 2 to Tue 8: Monday and Tuesday of this week are still on show.
    p.setStripLive('2026-12-08')
    expect(p.otherWeek).toBe(true)
    expect(p.nowLabel).toBe('View today')
  })

  it('keeps the live title and the resting day apart, and a resting day sets both', () => {
    const p = phone('last7')
    p.setStripLive('2026-12-05')
    expect(p.stripLast).toBeNull()
    p.setStripRest('2026-12-01')
    expect(p.stripLast).toBe('2026-12-01')
    expect(p.label).toBe('25 Nov – 1 Dec')
    p.setStripRest(null)
    expect(p.label).toBe('Last 7 days')
  })

  it('reads the end for a day the strip doesn’t hold', () => {
    const p = phone('last7')
    p.setStripLive('2020-01-01')
    expect(p.label).toBe('Last 7 days')
  })

  it('goes back to today on a view switch', () => {
    const p = phone('last7')
    p.setStripRest('2026-12-01')
    p.setWeekView('last14')
    expect(p.stripLast).toBeNull()
    expect(p.label).toBe('Last 7 days')
    p.landscape = true
    expect(p.label).toBe('Last 14 days')
  })
})

describe('the arrows on the strip (K252)', () => {
  it('ask the strip to scroll 7 days, or to the end, and move no week', () => {
    const p = phone('last7')
    p.prevWeek()
    expect(p.stripMove).toEqual({ by: -7, n: 1 })
    p.nextWeek()
    expect(p.stripMove).toEqual({ by: 7, n: 2 })
    p.thisWeek()
    expect(p.stripMove).toEqual({ by: null, n: 3 })
    expect(p.weekOffset).toBe(0)
    expect(p.shift.n).toBe(0)
  })
})

describe('Edit plan from the strip (K252)', () => {
  it('edits the week holding the last day on show, and the strip comes back where it was', () => {
    const p = phone('last7')
    p.setStripRest('2026-11-26')
    p.setConfigMode(true)
    expect(p.weekKey).toBe('2026-11-23')
    expect(p.days.map((d) => d.key)[0]).toBe('2026-11-23')
    p.setConfigMode(false)
    expect(p.stripLast).toBe('2026-11-26')
    expect(p.label).toBe('20–26 November')
  })

  it('comes back on the week Edit plan moved to: its last day, or Mon–Sun’s Sunday', () => {
    const p = phone('last7')
    p.setConfigMode(true)
    p.prevWeek()
    p.setConfigMode(false)
    expect(p.stripLast).toBe('2026-12-02')
    p.setConfigMode(true)
    p.thisWeek()
    p.setConfigMode(false)
    expect(p.stripLast).toBeNull()

    const q = phone('week')
    q.setConfigMode(true)
    q.prevWeek()
    q.prevWeek()
    q.setConfigMode(false)
    expect(q.stripLast).toBe('2026-11-29')
  })

  it('edits the week the title names, though the strip is still on its way', () => {
    const p = phone('last7')
    p.setStripLive('2026-11-26')
    p.setConfigMode(true)
    expect(p.weekKey).toBe('2026-11-23')
    p.setConfigMode(false)
    expect(p.stripLast).toBe('2026-11-26')
  })

  it('leaves the laptop’s Edit plan as it was', () => {
    const p = usePlannerStore()
    p.setStripRest('2026-11-26')
    p.setConfigMode(true)
    expect(p.weekKey).toBe('2026-12-07')
    p.setConfigMode(false)
    expect(p.stripLast).toBe('2026-11-26')
  })
})

describe('signing out (K252)', () => {
  it('puts the strip back to today and its first weeks', () => {
    const p = phone('last7')
    p.loadEarlier()
    p.setStripRest('2026-11-26')
    p.clear()
    p.stripScreen = true
    expect(p.stripLast).toBeNull()
    // Signing out sets the view back to Mon–Sun too, whose strip runs to Sunday.
    expect(p.weekView).toBe('week')
    expect(p.days).toHaveLength(7 * STRIP_WEEKS)
  })
})

describe('the strip’s weeks (K252)', () => {
  it('counts as days from several weeks in every view', () => {
    const p = usePlannerStore()
    expect(p.manyWeeks).toBe(false)
    p.stripScreen = true
    expect(p.manyWeeks).toBe(true)
    p.setWeekView('last7')
    expect(p.manyWeeks).toBe(true)
  })

  it('gives a week number’s dates for a whole week on show, and none between weeks', () => {
    const p = phone('week')
    expect(p.numberedWeek).toBeNull()
    p.setWeekTitle('number')
    expect(p.numberedWeek!.getDate()).toBe(7)
    p.setStripLive('2026-12-06')
    expect(p.numberedWeek!.getDate()).toBe(30)
    p.setStripLive('2026-12-10')
    expect(p.numberedWeek).toBeNull()
    p.stripScreen = false
    expect(p.numberedWeek!.getDate()).toBe(7)
    p.setWeekView('last7')
    expect(p.numberedWeek).toBeNull()
  })

  it('moves by itself for an arrow with no strip on the page, loading weeks as it goes (K510)', () => {
    const p = phone('week')
    const move = (by: number | null) => p.moveStrip({ by, n: 1 })
    for (let i = 0; i < STRIP_WEEKS + 1; i++) move(-7)
    expect(p.rowWeeks).toEqual([mondayBack(STRIP_WEEKS + 1)])
    expect(p.weeks).toHaveLength(STRIP_WEEKS + STRIP_MORE)
    move(7)
    expect(p.rowWeeks).toEqual([mondayBack(STRIP_WEEKS)])
    move(null)
    expect(p.stripLast).toBeNull()
    // This Sunday is its end.
    move(7)
    expect(p.stripLast).toBeNull()
  })
})

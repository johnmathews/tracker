import { describe, expect, it } from 'vitest'
import {
  dateKey,
  daysBetween,
  fromKey,
  dayMonth,
  dayName,
  dayRange,
  fullDate,
  isoWeek,
  mondayOf,
  untilText,
  weekDates,
  weekNumber,
  weekRange,
  weekTitle,
  windowDates,
  windowTitle,
} from '@/lib/dates'

describe('mondayOf', () => {
  it('returns the same day at midnight for a Monday', () => {
    const m = mondayOf(new Date(2026, 9, 19, 15, 30))
    expect(dateKey(m)).toBe('2026-10-19')
    expect(m.getHours()).toBe(0)
  })

  it('maps Sunday back to the preceding Monday (weeks are Mon–Sun)', () => {
    expect(dateKey(mondayOf(new Date(2026, 9, 25)))).toBe('2026-10-19')
  })

  it('shifts by whole weeks with an offset', () => {
    const now = new Date(2026, 9, 23)
    expect(dateKey(mondayOf(now, -1))).toBe('2026-10-12')
    expect(dateKey(mondayOf(now, 2))).toBe('2026-11-02')
  })

  it('crosses a year boundary', () => {
    expect(dateKey(mondayOf(new Date(2027, 0, 2)))).toBe('2026-12-28')
  })
})

describe('dateKey', () => {
  it('zero-pads month and day', () => {
    expect(dateKey(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
})

describe('fromKey', () => {
  it('reads a key back as its local midnight', () => {
    const d = fromKey('2026-03-29')
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 2, 29, 0])
    expect(dateKey(fromKey('2026-12-09'))).toBe('2026-12-09')
  })
})

describe('daysBetween', () => {
  it('counts calendar days, the clocks changing or not', () => {
    expect(daysBetween(new Date(2026, 11, 3), new Date(2026, 11, 9))).toBe(6)
    expect(daysBetween(new Date(2026, 11, 9, 23), new Date(2026, 11, 3, 1))).toBe(-6)
    // Summer time starts on 29 March 2026 in Amsterdam: still 2 days.
    expect(daysBetween(new Date(2026, 2, 28), new Date(2026, 2, 30))).toBe(2)
  })
})

describe('weekDates', () => {
  it('returns seven consecutive days, including across a DST change', () => {
    const keys = weekDates(new Date(2026, 9, 19)).map(dateKey)
    expect(keys).toEqual([
      '2026-10-19',
      '2026-10-20',
      '2026-10-21',
      '2026-10-22',
      '2026-10-23',
      '2026-10-24',
      '2026-10-25',
    ])
  })
})

describe('weekTitle', () => {
  const now = new Date(2026, 9, 23)

  it('is the Header’s week label within this year', () => {
    expect(weekTitle(new Date(2026, 9, 19), now)).toBe('19–25 October')
    expect(weekTitle(new Date(2026, 8, 28), now)).toBe('28 Sept – 4 Oct')
  })

  it('adds the Sunday’s year when the week ends in another year', () => {
    expect(weekTitle(new Date(2026, 11, 28), now)).toBe('28 Dec – 3 Jan 2027')
    expect(weekTitle(new Date(2025, 9, 20), now)).toBe('20–26 October 2025')
    // Seen from the new year, the week that started in December is this year's.
    expect(weekTitle(new Date(2026, 11, 28), new Date(2027, 0, 2))).toBe('28 Dec – 3 Jan')
  })
})

describe('fullDate', () => {
  it('writes the weekday and the month in full, as a DayMark’s name does', () => {
    expect(fullDate(new Date(2026, 9, 22))).toBe('Thursday 22 October')
  })
})

describe('dayMonth', () => {
  it('writes the day before the whole month', () => {
    expect(dayMonth(new Date(2026, 9, 26))).toBe('26 October')
  })
})

describe('weekRange', () => {
  it('names the month once within a month', () => {
    expect(weekRange(new Date(2026, 9, 19))).toBe('19–25 October')
  })

  it('shortens both months across a month or a year', () => {
    expect(weekRange(new Date(2026, 8, 28))).toBe('28 Sept – 4 Oct')
    expect(weekRange(new Date(2026, 11, 28))).toBe('28 Dec – 3 Jan')
  })
})

describe('isoWeek', () => {
  it('numbers Monday-start weeks as ISO 8601 does, the week holding the Thursday', () => {
    expect(isoWeek(new Date(2026, 10, 9))).toEqual({ week: 46, year: 2026 })
    expect(isoWeek(new Date(2026, 10, 2))).toEqual({ week: 45, year: 2026 })
    // 2026 starts on a Thursday, so it has 53 weeks; the last ends on 3 January 2027.
    expect(isoWeek(new Date(2025, 11, 29))).toEqual({ week: 1, year: 2026 })
    expect(isoWeek(new Date(2026, 11, 28))).toEqual({ week: 53, year: 2026 })
    expect(isoWeek(new Date(2027, 0, 4))).toEqual({ week: 1, year: 2027 })
    // 2027 starts on a Friday: its 1 January belongs to 2026's week 53.
    expect(isoWeek(new Date(2027, 11, 27))).toEqual({ week: 52, year: 2027 })
  })
})

describe('weekNumber', () => {
  const now = new Date(2026, 10, 15)

  it('is "Week N" within this week-year (K131)', () => {
    expect(weekNumber(new Date(2026, 10, 9), now)).toBe('Week 46')
    expect(weekNumber(new Date(2026, 11, 28), now)).toBe('Week 53')
  })

  it('adds the week-year when it is another one', () => {
    expect(weekNumber(new Date(2027, 0, 4), now)).toBe('Week 1, 2027')
    expect(weekNumber(new Date(2025, 10, 10), now)).toBe('Week 46, 2025')
    // Seen from 2 January 2027, still in 2026's week 53, that week needs no year.
    expect(weekNumber(new Date(2026, 11, 28), new Date(2027, 0, 2))).toBe('Week 53')
  })

  it('leaves the year out when asked, as the bar does', () => {
    expect(weekNumber(new Date(2027, 0, 4), now, false)).toBe('Week 1')
  })
})

describe('untilText', () => {
  const now = new Date(2026, 11, 5, 21, 40)
  const at = (d: Date) => Math.floor(d.getTime() / 1000)

  it('says tomorrow and the clock time for a demo made now (DemoNotice card)', () => {
    expect(untilText(at(new Date(2026, 11, 6, 21, 40)), now)).toBe('tomorrow at 21:40')
  })

  it('says today, with a leading zero, on the demo’s last day', () => {
    expect(untilText(at(new Date(2026, 11, 5, 9, 15)), new Date(2026, 11, 5, 8, 0))).toBe(
      'today at 09:15',
    )
  })

  it('counts days by the calendar, not by 24 hours, across a month’s end', () => {
    expect(untilText(at(new Date(2026, 11, 1, 0, 5)), new Date(2026, 10, 30, 23, 59))).toBe(
      'tomorrow at 00:05',
    )
  })

  it('names the date when it is further off', () => {
    expect(untilText(at(new Date(2026, 11, 8, 7, 0)), now)).toBe('on 8 December at 07:00')
  })
})

describe('windowDates', () => {
  it('is the days that end on the last, earliest first (K243)', () => {
    const days = windowDates(new Date(2026, 11, 9, 15, 30), 7).map(dateKey)
    expect(days).toEqual([
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ])
  })

  it('crosses a month, a year and a clock change by the calendar', () => {
    const days = windowDates(new Date(2027, 0, 3), 14).map(dateKey)
    expect(days[0]).toBe('2026-12-21')
    expect(days.at(-1)).toBe('2027-01-03')
    // 25 October 2026 is the night the clocks go back in Europe.
    expect(windowDates(new Date(2026, 9, 27), 3).map(dateKey)).toEqual([
      '2026-10-25',
      '2026-10-26',
      '2026-10-27',
    ])
  })

  it('starts each day at local midnight', () => {
    expect(windowDates(new Date(2026, 11, 9, 23, 59), 1)[0]!.getHours()).toBe(0)
  })
})

describe('dayName', () => {
  it('is the short name a column heading shows, Monday to Sunday', () => {
    expect(dayName(new Date(2026, 11, 7))).toBe('Mon')
    expect(dayName(new Date(2026, 11, 13))).toBe('Sun')
  })
})

describe('dayRange', () => {
  it('words any run of days as the week is worded', () => {
    expect(dayRange(new Date(2026, 11, 3), new Date(2026, 11, 9))).toBe('3–9 December')
    expect(dayRange(new Date(2026, 10, 26), new Date(2026, 11, 9))).toBe('26 Nov – 9 Dec')
  })
})

describe('windowTitle', () => {
  const now = new Date(2026, 11, 9)

  it('is the window’s dates, with the last day’s year when it isn’t this one', () => {
    expect(windowTitle(new Date(2026, 10, 26), new Date(2026, 11, 2), now)).toBe('26 Nov – 2 Dec')
    expect(windowTitle(new Date(2026, 11, 28), new Date(2027, 0, 3), now)).toBe(
      '28 Dec – 3 Jan 2027',
    )
  })
})

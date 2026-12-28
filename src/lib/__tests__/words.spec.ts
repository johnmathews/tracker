import { describe, expect, it } from 'vitest'
import {
  changeSentence,
  countOf,
  daysText,
  durationText,
  fromDayLine,
  fromDayOptions,
  goalDaysText,
  goalSentence,
  numberWord,
  planValue,
  shortDate,
  wordsText,
  type DayPlan,
} from '../words'
import { APP_NAME } from '../app'

describe('daysText (K415)', () => {
  it('names recommended days in week order, with no comma before "and"', () => {
    expect(daysText([])).toBe('')
    expect(daysText(['sat'])).toBe('Sat')
    expect(daysText(['sat', 'wed'])).toBe('Wed and Sat')
    expect(daysText(['tue', 'thu', 'sat'])).toBe('Tue, Thu and Sat')
    expect(daysText(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])).toBe('Every day')
  })
})

describe('goalDaysText (K429)', () => {
  it.each([
    [5, 6, 'Any 5 of these 6 days.'],
    [1, 3, 'Any 1 of these 3 days.'],
    [5, 3, 'These 3 days, and any 2 others.'],
    [4, 3, 'These 3 days, and any 1 other.'],
    [2, 1, 'This day, and any 1 other.'],
    [5, 1, 'This day, and any 4 others.'],
    [7, 4, 'These 4 days, and the other 3.'],
    [7, 6, 'These 6 days, and the other one.'],
  ])('says what a goal of %i and %i days mean together', (goal, days, line) => {
    expect(goalDaysText(goal, days)).toBe(line)
  })

  it('says nothing when they match, with no day chosen, or with a goal of 0', () => {
    for (const [goal, days] of [
      [5, 5],
      [1, 1],
      [7, 7],
      [5, 0],
      [0, 3],
      [0, 0],
    ] as const)
      expect(goalDaysText(goal, days)).toBe('')
  })
})

describe('numberWord', () => {
  it('writes zero to ten as words and larger numbers as figures', () => {
    expect(numberWord(0)).toBe('zero')
    expect(numberWord(2)).toBe('two')
    expect(numberWord(10)).toBe('ten')
    expect(numberWord(11)).toBe('11')
  })

  it('capitalises a word that opens a sentence, and leaves figures alone', () => {
    expect(numberWord(2, true)).toBe('Two')
    expect(numberWord(12, true)).toBe('12')
  })
})

describe('countOf', () => {
  it('uses the singular for one and the plural otherwise', () => {
    expect(countOf(1, 'change')).toBe('one change')
    expect(countOf(2, 'change', true)).toBe('Two changes')
    expect(countOf(12, 'change')).toBe('12 changes')
  })
})

describe('the app name', () => {
  it('is Tracker (K44)', () => {
    expect(APP_NAME).toBe('Tracker')
  })
})

describe('durationText', () => {
  it('reads seconds under a minute, whole minutes, and minutes with seconds', () => {
    expect(durationText(5)).toBe('5 s')
    expect(durationText(60)).toBe('1 min')
    expect(durationText(90)).toBe('1 min 30 s')
    expect(durationText(3600)).toBe('60 min')
  })
})

// Monday 14 December 2026; today is Wednesday 16 (day 2).
const MON = new Date(2026, 11, 14)
const LAST_MON = new Date(2026, 11, 7)

/** Seven days of one item's values, Monday first: `first` up to `from`, `then` from it on. */
function week(first: DayPlan, then: DayPlan, from: number): DayPlan[] {
  return [0, 1, 2, 3, 4, 5, 6].map((d) => (d < from ? { ...first } : { ...then }))
}

describe('shortDate', () => {
  it('writes a day as the plan’s sentences do: "Wed 16 Dec"', () => {
    expect(shortDate(new Date(2026, 11, 16))).toBe('Wed 16 Dec')
    expect(shortDate(new Date(2026, 8, 7))).toBe('Mon 7 Sep')
    expect(shortDate(new Date(2027, 0, 3))).toBe('Sun 3 Jan')
  })
})

describe('the day a change counts from (K286)', () => {
  it('offers today first, then each earlier day of this week back to Monday', () => {
    expect(fromDayOptions(MON, 2)).toEqual([
      { value: 2, label: 'Today, Wed 16 Dec' },
      { value: 1, label: 'Tue 15 Dec' },
      { value: 0, label: 'Mon 14 Dec', sub: ', the whole week' },
    ])
    // On a Monday, today is the whole week.
    expect(fromDayOptions(MON, 0)).toEqual([
      { value: 0, label: 'Today, Mon 14 Dec', sub: ', the whole week' },
    ])
  })

  it('offers every day of another week, Monday first', () => {
    const days = fromDayOptions(LAST_MON, null)
    expect(days.map((d) => d.value)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(days.map((d) => `${d.label}${d.sub ?? ''}`)).toEqual([
      'Mon 7 Dec, the whole week',
      'Tue 8 Dec',
      'Wed 9 Dec',
      'Thu 10 Dec',
      'Fri 11 Dec',
      'Sat 12 Dec',
      'Sun 13 Dec',
    ])
  })

  it('keeps a later day of this week when it must show, as a change already counts from it', () => {
    expect(fromDayOptions(MON, 2, 4).map((d) => d.value)).toEqual([4, 3, 2, 1, 0])
  })

  it('says the line with the day strong: today, another day, or the whole week', () => {
    const today = fromDayLine(MON, 2, 2)
    expect(wordsText(today)).toBe('Changes count from today, Wed 16 Dec.')
    expect(today.filter((w) => w.strong).map((w) => w.text)).toEqual(['Wed 16 Dec'])
    expect(wordsText(fromDayLine(MON, 1, 2))).toBe('Changes count from Tue 15 Dec.')
    expect(wordsText(fromDayLine(MON, 0, 2))).toBe('Changes count from Mon 14 Dec, the whole week.')
    expect(wordsText(fromDayLine(LAST_MON, 0, null))).toBe(
      'Changes count from Mon 7 Dec, the whole week.',
    )
    expect(wordsText(fromDayLine(LAST_MON, 3, null))).toBe('Changes count from Thu 10 Dec.')
  })
})

describe('planValue', () => {
  it('writes each field that follows the day in the plan’s words', () => {
    expect(planValue('sets', 3)).toBe('3 sets')
    expect(planValue('sets', 1)).toBe('1 set')
    expect(planValue('reps', 15)).toBe('15 reps')
    expect(planValue('reps', 1)).toBe('1 rep')
    expect(planValue('reps', 20, { steps: true })).toBe('20 steps')
    expect(planValue('duration', 120)).toBe('2 min')
    expect(planValue('duration', 45)).toBe('45 s')
    expect(planValue('perSide', true)).toBe('each side')
    expect(planValue('perSide', false)).toBe('per set')
    expect(planValue('weight', 16)).toBe('16 kg')
    expect(planValue('weight', 0)).toBe('bodyweight')
    expect(planValue('distance', 5)).toBe('5 km')
    expect(planValue('target', 5)).toBe('5 times a week')
    expect(planValue('target', 1)).toBe('once a week')
  })
})

describe('changeSentence (K288)', () => {
  const PUSH = { sets: 2, reps: 12, target: 3 }

  it('says a reps change from today, and the days before keeping their number', () => {
    const days = week(PUSH, { ...PUSH, reps: 15 }, 2)
    const words = changeSentence(days, MON, 2)!
    expect(wordsText(words)).toBe('From today, Wed 16 Dec: 15 reps. Mon and Tue keep 12.')
    expect(words.filter((w) => w.strong).map((w) => w.text)).toEqual(['Wed 16 Dec'])
  })

  it('names every changed field in full, with the days before each in full too', () => {
    const days = week(PUSH, { ...PUSH, reps: 15, target: 5 }, 2)
    expect(wordsText(changeSentence(days, MON, 2)!)).toBe(
      'From today, Wed 16 Dec: 15 reps, 5 times a week. Mon and Tue keep 12 reps, 3 times a week.',
    )
  })

  it('names a day that isn’t today, and one day before it in the singular', () => {
    const days = week(PUSH, { ...PUSH, reps: 15 }, 1)
    expect(wordsText(changeSentence(days, MON, 2)!)).toBe('From Tue 15 Dec: 15 reps. Mon keeps 12.')
    expect(wordsText(changeSentence(week(PUSH, { ...PUSH, sets: 3 }, 4), LAST_MON, null)!)).toBe(
      'From Fri 11 Dec: 3 sets. Mon to Thu keep 2 sets.',
    )
  })

  it('says Sides, Weight, time and steps in their own words', () => {
    const e = { sets: 3, reps: 8, perSide: false, weight: 16, target: 2 }
    expect(wordsText(changeSentence(week(e, { ...e, perSide: true }, 2), MON, 2)!)).toBe(
      'From today, Wed 16 Dec: each side. Mon and Tue keep per set.',
    )
    expect(wordsText(changeSentence(week(e, { ...e, weight: 20 }, 2), MON, 2)!)).toBe(
      'From today, Wed 16 Dec: 20 kg. Mon and Tue keep 16 kg.',
    )
    expect(wordsText(changeSentence(week(e, { ...e, weight: 0 }, 2), MON, 2)!)).toBe(
      'From today, Wed 16 Dec: bodyweight. Mon and Tue keep 16 kg.',
    )
    const t = { sets: 3, duration: 45, target: 2 }
    expect(wordsText(changeSentence(week(t, { ...t, duration: 60 }, 2), MON, 2)!)).toBe(
      'From today, Wed 16 Dec: 1 min. Mon and Tue keep 45 s.',
    )
    const st = { sets: 2, reps: 20, target: 2 }
    expect(
      wordsText(changeSentence(week(st, { ...st, reps: 30 }, 2), MON, 2, { steps: true })!),
    ).toBe('From today, Wed 16 Dec: 30 steps. Mon and Tue keep 20.')
  })

  it('says each stretch of a week changed on two days', () => {
    const days = [12, 12, 15, 15, 18, 18, 18].map((reps) => ({ ...PUSH, reps }))
    expect(wordsText(changeSentence(days, LAST_MON, null)!)).toBe(
      'From Fri 11 Dec: 18 reps. Mon and Tue keep 12; Wed and Thu, 15.',
    )
  })

  it('is nothing for a week whose values are the same every day', () => {
    expect(changeSentence(week(PUSH, PUSH, 2), MON, 2)).toBeNull()
  })
})

describe('goalSentence (K288)', () => {
  it('says the week’s goal and what each stretch of days counts at', () => {
    const words = goalSentence([3, 3, 5, 5, 5, 5, 5], 5)!
    expect(wordsText(words)).toBe(
      'This week’s goal is 5. Mon and Tue count at 3 a week, the other days at 5.',
    )
    expect(words.filter((w) => w.strong).map((w) => w.text)).toEqual(['5'])
  })

  it('names one day in the singular, and a last stretch of one day by its name', () => {
    expect(wordsText(goalSentence([3, 4, 4, 4, 4, 4, 4], 4)!)).toBe(
      'This week’s goal is 4. Mon counts at 3 a week, the other days at 4.',
    )
    expect(wordsText(goalSentence([3, 3, 3, 3, 3, 3, 7], 4)!)).toBe(
      'This week’s goal is 4. Mon to Sat count at 3 a week, Sun at 7.',
    )
    expect(wordsText(goalSentence([2, 2, 3, 3, 5, 5, 5], 4)!)).toBe(
      'This week’s goal is 4. Mon and Tue count at 2 a week, Wed and Thu at 3, the other days at 5.',
    )
  })

  it('is nothing for a goal the same all week', () => {
    expect(goalSentence([3, 3, 3, 3, 3, 3, 3], 3)).toBeNull()
  })
})

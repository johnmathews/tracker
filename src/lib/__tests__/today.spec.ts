import { describe, expect, it } from 'vitest'
import { doneToday, plannedText, standingText, todayStanding } from '@/lib/today'
import type { TodayActivity } from '@/lib/today'
import { WEEKDAYS, type Mark, type Weekday } from '@/lib/storage'
import type { Item } from '@/lib/trackerTypes'

const _ = null
const item = { id: 'pu', name: 'Push-ups', target: 2 }
const NO_REST = Array<boolean>(7).fill(false)
/** Today is Wednesday unless `today` says otherwise. */
const WED = 2

function standing(
  marks: (Mark | null)[],
  recommended: Weekday[],
  more: Partial<TodayActivity> = {},
) {
  return todayStanding({
    kind: 'strength',
    item,
    days: {},
    week: { pu: marks },
    rest: NO_REST,
    recommended,
    off: [],
    today: WED,
    ...more,
  })
}
const EMPTY = [_, _, _, _, _, _, _]

describe('todayStanding (K433)', () => {
  it('plans a recommended day whose week’s goal the other days don’t meet', () => {
    expect(standing(EMPTY, ['wed', 'sat'])).toEqual({
      list: 'planned',
      total: 0,
      goal: 2,
      passed: null,
    })
    expect(standing(['great', _, _, _, _, _, _], ['wed', 'sat'])).toMatchObject({
      list: 'planned',
      total: 1,
    })
    // The other days meet it: nothing more to do today.
    expect(standing(['great', 'great', _, _, _, _, _], ['wed', 'sat'])).toBeNull()
  })

  it('keeps a row once it is marked, today’s mark counting in the week’s total alone', () => {
    expect(standing(['great', _, 'great', _, _, _, _], ['wed', 'sat'])).toEqual({
      list: 'planned',
      total: 2,
      goal: 2,
      passed: null,
    })
    expect(standing(['great', _, 'great', _, _, _, _], [])).toMatchObject({ list: 'any', total: 2 })
    // Marked a day ahead, past the goal: the other days meet it.
    expect(standing(['great', _, 'great', 'great', _, _, _], [])).toBeNull()
  })

  it('lists an activity with no recommended days for any day until its goal is met', () => {
    expect(standing(EMPTY, [])).toEqual({ list: 'any', total: 0, goal: 2, passed: null })
    expect(standing(['great', 'missed', _, _, _, _, _], [])).toBeNull()
  })

  it('lists a missed recommended day once too few are left for the goal', () => {
    // Monday went by, and Saturday alone can't make two.
    expect(standing(EMPTY, ['mon', 'sat'])).toEqual({
      list: 'any',
      total: 0,
      goal: 2,
      passed: 'mon',
    })
    // Two are still to come.
    expect(standing(EMPTY, ['mon', 'thu', 'sat'])).toBeNull()
    // Monday was done, and Saturday makes two.
    expect(standing(['great', _, _, _, _, _, _], ['mon', 'sat'])).toBeNull()
  })

  it('lists an activity whose recommended days can’t meet the goal, before any has gone by (K478)', () => {
    const five = { item: { ...item, target: 5 } }
    for (const today of [0, 1, 2, 3, 4]) {
      expect(standing(EMPTY, ['sat', 'sun'], { ...five, today })).toEqual({
        list: 'any',
        total: 0,
        goal: 5,
        passed: null,
      })
    }
    expect(standing(EMPTY, ['sat', 'sun'], { ...five, today: 5 })).toMatchObject({
      list: 'planned',
    })
    // Two done leave three to do, one more than the weekend has.
    expect(standing(['great', 'great', _, _, _, _, _], ['sat', 'sun'], five)).toMatchObject({
      list: 'any',
      total: 2,
    })
    // Three done: Saturday and Sunday make five.
    expect(standing(['great', 'great', _, 'great', _, _, _], ['sat', 'sun'], five)).toBeNull()
  })

  it('names the last recommended day that went by without a mark, never one that was done', () => {
    // Monday was done; the goal of three needs one more than Saturday.
    const three = { item: { ...item, target: 3 } }
    expect(standing(['great', _, _, _, _, _, _], ['mon', 'sat'], three)).toEqual({
      list: 'any',
      total: 1,
      goal: 3,
      passed: null,
    })
    expect(standing([_, 'great', _, _, _, _, _], ['mon', 'tue'], three)).toMatchObject({
      passed: 'mon',
    })
    expect(standing(EMPTY, ['mon', 'tue'])).toMatchObject({ passed: 'tue' })
    expect(standing(EMPTY, ['mon', 'tue'], { today: 6 })).toMatchObject({ passed: 'tue' })
  })

  it('leaves a rest day still to come out of the days left', () => {
    const rest = NO_REST.map((_on, day) => day === 5)
    expect(standing(['great', _, _, _, _, _, _], ['mon', 'sat'], { rest })).toMatchObject({
      list: 'any',
      total: 1,
    })
  })

  it('lists nothing for a goal of 0, or on the tracker’s rest day', () => {
    const none = { item: { ...item, target: 0 } }
    expect(standing(EMPTY, ['wed'], none)).toBeNull()
    expect(standing(EMPTY, [], none)).toBeNull()
    const rest = NO_REST.map((_on, day) => day === WED)
    expect(standing(EMPTY, ['wed'], { rest })).toBeNull()
    expect(standing(EMPTY, [], { rest })).toBeNull()
  })

  it('lists nothing on a day a programme isn’t running it, whose days don’t recommend', () => {
    expect(standing(EMPTY, ['wed'], { off: ['wed'] })).toBeNull()
    expect(standing(EMPTY, [], { off: ['wed'] })).toBeNull()
    // Paused on Saturday: Monday went by, and no day is left.
    expect(standing(['great', _, _, _, _, _, _], ['mon', 'sat'], { off: ['sat'] })).toMatchObject({
      list: 'any',
      total: 1,
    })
    // Started today, after its one recommended day: any day will do.
    expect(standing(EMPTY, ['mon'], { off: ['mon', 'tue'] })).toMatchObject({
      list: 'any',
      passed: null,
    })
  })

  it('reads the week’s goal from its days when the plan changed on one (D3)', () => {
    // Three until Wednesday, then none: 6 over 7 days is a goal of 1.
    const days = { '0': { pu: { target: 3 } }, '1': { pu: { target: 3 } } }
    const zero = { item: { ...item, target: 0 }, days }
    expect(standing(EMPTY, [], zero)).toMatchObject({ list: 'any', goal: 1 })
  })

  it('counts a food’s great days alone (K425)', () => {
    const food = { kind: 'food' as const }
    expect(standing(['great', 'partial', _, _, _, _, _], [], food)).toMatchObject({ total: 1 })
    expect(standing(['great', 'great', _, _, _, _, _], [], food)).toBeNull()
  })

  it('reads a week with no log, on each day of the week', () => {
    for (const [today, day] of WEEKDAYS.entries())
      expect(standing(EMPTY, [day], { week: {}, today })).toMatchObject({ list: 'planned' })
  })
})

describe('doneToday (K433)', () => {
  const sets = { ...item, sets: 2, reps: 12 } as Item
  it('needs every set of a counted activity', () => {
    expect(doneToday('strength', sets, null, 0)).toBe(false)
    expect(doneToday('strength', sets, 'partial-solid', 1)).toBe(false)
    expect(doneToday('strength', sets, 'great-solid', 2)).toBe(true)
    expect(doneToday('mobility', sets, 'great-solid', 3)).toBe(true)
  })

  it('takes a counted activity’s mark from before its sets were counted as it reads', () => {
    expect(doneToday('strength', sets, 'great', 0)).toBe(true)
    expect(doneToday('strength', sets, 'missed', 0)).toBe(false)
  })

  it('needs a food’s or a habit’s great day', () => {
    const cups = { ...item, measure: 'count', perDay: 5 } as unknown as Item
    expect(doneToday('food', cups, 'partial-solid', 3)).toBe(false)
    expect(doneToday('food', cups, 'great-solid', 5)).toBe(true)
    expect(doneToday('habit', item as Item, 'missed-solid', 0)).toBe(false)
    expect(doneToday('habit', item as Item, 'great-solid', 0)).toBe(true)
  })

  it('takes any mark on the rest: cardio, no sets, and a run’s days of recovery', () => {
    expect(doneToday('cardio', item as Item, 'missed', 0)).toBe(true)
    expect(doneToday('strength', item as Item, 'partial', 0)).toBe(true)
    const run = { ...item, measure: 'run' } as unknown as Item
    expect(doneToday('strength', run, 'great-solid', 1)).toBe(true)
    expect(doneToday('strength', undefined, 'great', 0)).toBe(true)
  })
})

describe('the words (K432, voice)', () => {
  it('says how many are planned and done, small numbers as words', () => {
    expect(plannedText(0, 0)).toBe('')
    expect(plannedText(0, 1)).toBe('One to do')
    expect(plannedText(0, 4)).toBe('Four to do')
    expect(plannedText(2, 4)).toBe('Two of four done')
    expect(plannedText(4, 4)).toBe('All four done')
    expect(plannedText(1, 1)).toBe('Done')
    expect(plannedText(11, 12)).toBe('11 of 12 done')
  })

  it('says how the week stands, naming a recommended day that went by', () => {
    expect(standingText({ list: 'planned', total: 1, goal: 3, passed: null })).toBe(
      '1 of 3 this week',
    )
    expect(standingText({ list: 'any', total: 0, goal: 2, passed: 'mon' })).toBe(
      '0 of 2, planned for Mon',
    )
  })
})

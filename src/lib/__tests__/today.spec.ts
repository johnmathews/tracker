import { describe, expect, it } from 'vitest'
import { missedText, todayStanding } from '@/lib/today'
import type { TodayActivity } from '@/lib/today'
import { WEEKDAYS, type Mark, type Weekday } from '@/lib/storage'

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
      passed: null,
    })
    expect(standing(['great', _, _, _, _, _, _], ['wed', 'sat'])).toMatchObject({
      list: 'planned',
    })
    // The other days meet it: nothing more to do today.
    expect(standing(['great', 'great', _, _, _, _, _], ['wed', 'sat'])).toBeNull()
  })

  it('keeps a row once it is marked, today’s mark left out of what the other days did', () => {
    expect(standing(['great', _, 'great', _, _, _, _], ['wed', 'sat'])).toEqual({
      list: 'planned',
      passed: null,
    })
    expect(standing(['great', _, 'great', _, _, _, _], [])).toMatchObject({ list: 'any' })
    // Marked a day ahead, past the goal: the other days meet it.
    expect(standing(['great', _, 'great', 'great', _, _, _], [])).toBeNull()
  })

  it('lists an activity with no recommended days for any day until its goal is met', () => {
    expect(standing(EMPTY, [])).toEqual({ list: 'any', passed: null })
    expect(standing(['great', 'missed', _, _, _, _, _], [])).toBeNull()
  })

  it('lists a missed recommended day once too few are left for the goal', () => {
    // Monday went by, and Saturday alone can't make two.
    expect(standing(EMPTY, ['mon', 'sat'])).toEqual({
      list: 'any',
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
        passed: null,
      })
    }
    expect(standing(EMPTY, ['sat', 'sun'], { ...five, today: 5 })).toMatchObject({
      list: 'planned',
    })
    // Two done leave three to do, one more than the weekend has.
    expect(standing(['great', 'great', _, _, _, _, _], ['sat', 'sun'], five)).toMatchObject({
      list: 'any',
    })
    // Three done: Saturday and Sunday make five.
    expect(standing(['great', 'great', _, 'great', _, _, _], ['sat', 'sun'], five)).toBeNull()
  })

  it('names the last recommended day that went by without a mark, never one that was done', () => {
    // Monday was done; the goal of three needs one more than Saturday.
    const three = { item: { ...item, target: 3 } }
    expect(standing(['great', _, _, _, _, _, _], ['mon', 'sat'], three)).toEqual({
      list: 'any',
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
    expect(standing(EMPTY, [], zero)).toMatchObject({ list: 'any' })
  })

  it('counts a food’s great days alone (K425)', () => {
    const food = { kind: 'food' as const }
    expect(standing(['great', 'partial', _, _, _, _, _], [], food)).toMatchObject({ list: 'any' })
    expect(standing(['great', 'great', _, _, _, _, _], [], food)).toBeNull()
  })

  it('reads a week with no log, on each day of the week', () => {
    for (const [today, day] of WEEKDAYS.entries())
      expect(standing(EMPTY, [day], { week: {}, today })).toMatchObject({ list: 'planned' })
  })
})

describe('the words (K432, voice)', () => {
  it('names a recommended day that went by, and says nothing without one', () => {
    expect(missedText({ list: 'any', passed: 'mon' })).toBe('Planned for Mon')
    expect(missedText({ list: 'planned', passed: null })).toBe('')
  })
})

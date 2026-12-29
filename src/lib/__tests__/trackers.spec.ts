import { describe, expect, it } from 'vitest'
import {
  MAX_POSITION,
  MAX_TRACKERS,
  TRACKER_COLOURS,
  arrangedPositions,
  firstTrackers,
  inOrder,
  isLive,
  isTrackerId,
  nextPosition,
  normaliseTracker,
  normaliseTrackerName,
  normaliseTrackers,
  showsIn,
  trackerTint,
  type TrackerInfo,
} from '@/lib/trackers'

// The fixtures in fixtures/transfer/parse/v6-*.json hold normaliseTracker to the API's rules; these
// cover the rest of the module.

const T: TrackerInfo = {
  id: 'xa',
  name: 'A',
  kind: 'food',
  position: 3,
  dailyTarget: 2,
  startWeek: null,
  endWeek: null,
}

describe('tracker ids', () => {
  it('takes 1 to 64 letters, digits, - or _, never __proto__', () => {
    for (const id of ['exercise', 'xk3j9a2b1c', 'A-b_9', 'x'.repeat(64)]) {
      expect(isTrackerId(id)).toBe(true)
    }
    for (const id of ['', 'x'.repeat(65), 'a b', 'a/b', 'a.b', '__proto__', 7, null]) {
      expect(isTrackerId(id)).toBe(false)
    }
  })
})

describe('tracker names', () => {
  it('are trimmed and cut to 60 characters; blank is none', () => {
    expect(normaliseTrackerName('  Upper body \n')).toBe('Upper body')
    expect(normaliseTrackerName('é'.repeat(70))).toBe('é'.repeat(60))
    expect(normaliseTrackerName(' \t ')).toBeNull()
    expect(normaliseTrackerName(5)).toBeNull()
  })
})

describe('normaliseTrackers', () => {
  it('keeps at most 100 trackers', () => {
    const many = Array.from({ length: MAX_TRACKERS + 5 }, (_, i) => ({
      ...T,
      id: `x${i}`,
    }))
    expect(normaliseTrackers(many)).toHaveLength(MAX_TRACKERS)
  })
})

describe('a tracker’s colour (K434)', () => {
  it('is one of seven, with no green or red, each a token; none has no colour', () => {
    expect(TRACKER_COLOURS).toEqual(['blue', 'teal', 'violet', 'pink', 'orange', 'yellow', 'brown'])
    for (const colour of TRACKER_COLOURS) {
      expect(normaliseTracker({ ...T, colour }, 0)!.colour).toBe(colour)
      expect(trackerTint({ colour })).toBe(`var(--tracker-${colour})`)
    }
    for (const colour of [undefined, null, 'green', 'red', 'Blue', '', 3, ['blue']]) {
      expect(normaliseTracker({ ...T, colour }, 0)).not.toHaveProperty('colour')
    }
    expect(trackerTint({})).toBeUndefined()
  })
})

describe('the weeks a tracker covers (spec §2)', () => {
  it('shows from its start week, up to but not including its end week', () => {
    const t = { startWeek: '2026-10-12', endWeek: '2026-10-26' }
    expect(showsIn(t, '2026-10-05')).toBe(false)
    expect(showsIn(t, '2026-10-12')).toBe(true)
    expect(showsIn(t, '2026-10-19')).toBe(true)
    expect(showsIn(t, '2026-10-26')).toBe(false)
    expect(showsIn({ startWeek: null, endWeek: null }, '1999-01-04')).toBe(true)
    // Created and deleted in the same week: it shows nowhere.
    expect(showsIn({ startWeek: '2026-10-19', endWeek: '2026-10-19' }, '2026-10-19')).toBe(false)
  })
})

describe('the week’s order', () => {
  it('sorts by position, then by id, and leaves the list as it was', () => {
    const list = [
      { ...T, id: 'xc', position: 1 },
      { ...T, id: 'xb', position: 0 },
      { ...T, id: 'xa', position: 1 },
      { ...T, id: 'xa', position: 1 },
    ]
    expect(inOrder(list).map((t) => t.id)).toEqual(['xb', 'xa', 'xa', 'xc'])
    expect(list.map((t) => t.id)).toEqual(['xc', 'xb', 'xa', 'xa'])
  })

  it('places a new tracker after every other, within the position limit', () => {
    expect(nextPosition([])).toBe(0)
    expect(nextPosition([{ position: 4 }, { position: 2 }])).toBe(5)
    expect(nextPosition([{ position: MAX_POSITION }])).toBe(MAX_POSITION)
  })
})

describe('arranging the trackers (K431)', () => {
  const list = (...at: [string, number][]) => at.map(([id, position]) => ({ id, position }))

  it('deals the positions in use out again, so a tracker that stays keeps its own', () => {
    const three = list(['xa', 0], ['xb', 4], ['xc', 7])
    expect([...arrangedPositions(three, ['xb', 'xa', 'xc'])]).toEqual([
      ['xb', 0],
      ['xa', 4],
      ['xc', 7],
    ])
  })

  it('puts the ones it isn’t told about last, in the order they had', () => {
    const four = list(['xold', 0], ['xa', 1], ['xgone', 2], ['xb', 3])
    expect([...arrangedPositions(four, ['xb', 'xa'])]).toEqual([
      ['xb', 0],
      ['xa', 1],
      ['xold', 2],
      ['xgone', 3],
    ])
  })

  it('counts afresh when two hold the same position', () => {
    const tied = list(['xa', 3], ['xb', 3], ['xc', 9])
    expect([...arrangedPositions(tied, ['xb', 'xa', 'xc']).values()]).toEqual([0, 1, 2])
  })

  it('a tracker is live until the week it ends in, a programme’s end to come included', () => {
    expect(isLive({ endWeek: null }, '2026-10-19')).toBe(true)
    expect(isLive({ endWeek: '2026-12-14' }, '2026-10-19')).toBe(true)
    expect(isLive({ endWeek: '2026-10-19' }, '2026-10-19')).toBe(false)
    expect(isLive({ endWeek: '2026-09-07' }, '2026-10-19')).toBe(false)
  })
})

describe('the first three trackers (K123)', () => {
  it('are Strength, Cardio and Food, with the daily targets the settings hold', () => {
    expect(firstTrackers(null)).toEqual([
      { ...T, id: 'exercise', name: 'Strength', kind: 'strength', position: 0, dailyTarget: 3 },
      { ...T, id: 'cardio', name: 'Cardio', kind: 'cardio', position: 1, dailyTarget: null },
      { ...T, id: 'diet', name: 'Food', kind: 'food', position: 2, dailyTarget: 2 },
    ])
    const picked = firstTrackers({ dailyPick: 5, foodPick: 7 })
    expect(picked.map((t) => t.dailyTarget)).toEqual([5, null, 7])
  })
})

import { describe, expect, it } from 'vitest'
import type { Run } from '@/lib/programmes'
import {
  boxValue,
  fieldLabel,
  itemOn,
  minutesWords,
  riseText,
  risesOf,
  setText,
  styleOf,
  valueOn,
  weeksAhead,
} from '@/lib/programmeEdit'
import RUN_JSON from './programmes/run.json'

const run = (): Run => structuredClone(RUN_JSON) as unknown as Run
const TODAY = RUN_JSON.today
const STRENGTH = { kind: 'strength' } as const
const CARDIO = { kind: 'cardio' } as const

describe('A programme activity’s numbers on a day (K505)', () => {
  it('reads the value in force on the day, in a week a change split', () => {
    const { grid } = run()
    const cell = grid.weeks[3]!.cells.row!
    cell.splits.reps = [
      { from: '2026-11-09', value: 5 },
      { from: '2026-11-12', value: 8 },
    ]
    expect(valueOn(grid, 'row', 'reps', '2026-11-11')).toBe(5)
    expect(valueOn(grid, 'row', 'reps', '2026-11-12')).toBe(8)
    expect(valueOn(grid, 'row', 'reps', '2026-11-15')).toBe(8)
    expect(valueOn(grid, 'row', 'sets', '2026-11-12')).toBe(3)
    expect(valueOn(grid, 'row', 'duration', '2026-11-12')).toBeUndefined()
    expect(valueOn(grid, 'row', 'sets', '2030-01-01')).toBeUndefined()
  })

  it('finds every increase, its parameter’s value, its cadence and its most', () => {
    expect(risesOf(run(), 'squat', TODAY)).toEqual([
      { field: 'weight', how: 'rate', by: 5, every: 1, max: null },
    ])
    expect(risesOf(run(), 'plank', TODAY)).toEqual([
      { field: 'duration', how: 'add', by: 5, every: 2, max: 90 },
    ])
    const both = run()
    both.doc.activities.find((a) => a.key === 'row')!.sets = { start: 3, add: 1, every: 4, max: 5 }
    expect(risesOf(both, 'row', TODAY).map((r) => r.field)).toEqual(['sets', 'weight'])
    expect(risesOf(run(), 'nothing', TODAY)).toEqual([])
  })

  it('takes the latest Set increase that counts by the day, less one undone', () => {
    const r = run()
    const entry = (seq: number, from: string, change: object, undoneBy: number | null = null) => ({
      ...r.log[0]!,
      seq,
      from,
      undoneBy,
      change: { type: 'set-increase', activity: 'plank', field: 'duration', ...change } as never,
    })
    r.log = [
      entry(9, '2026-11-12', { add: 15 }, 10),
      entry(8, '2026-11-20', { rate: 10 }),
      entry(7, '2026-11-12', { add: 10 }),
    ]
    expect(risesOf(r, 'plank', TODAY)).toEqual([
      { field: 'duration', how: 'add', by: 10, every: 2, max: 90 },
    ])
    expect(risesOf(r, 'plank', '2026-11-20')[0]).toMatchObject({ how: 'rate', by: 10 })
    // Made last, but counting from an earlier day: the one from the later day is in force.
    r.log = [entry(9, '2026-11-12', { add: 3 }), entry(8, '2026-11-16', { add: 5 })]
    expect(risesOf(r, 'plank', '2026-11-13')[0]!.by).toBe(3)
    expect(risesOf(r, 'plank', '2026-11-16')[0]!.by).toBe(5)
  })

  it('gives an activity its values on the day, over its week’s last', () => {
    const { grid } = run()
    grid.weeks[3]!.cells.row!.splits.weight = [
      { from: '2026-11-09', value: 35 },
      { from: '2026-11-14', value: 40 },
    ]
    const row = { id: 'row', name: 'Barbell row', weight: 40, sets: 3 }
    expect(itemOn(grid, row, '2026-11-12')).toMatchObject({ name: 'Barbell row', weight: 35 })
    expect(itemOn(grid, row, '2026-11-14').weight).toBe(40)
    expect(itemOn(grid, row, '2030-01-01')).toEqual(row)
  })

  it('puts the server’s seconds in minutes for a box in minutes, and leaves a date alone', () => {
    expect(minutesWords('The duration goes in steps of 60, so give a multiple of 60.')).toBe(
      'The duration goes in steps of 1 min, so give a multiple of 1 min.',
    )
    expect(minutesWords('The duration goes in steps of 5, so give a multiple of 5.')).toBe(
      'The duration goes in steps of 5 s, so give a multiple of 5 s.',
    )
    expect(minutesWords('Week 6 comes to 90000 s. The most is 86400.')).toBe(
      'Week 6 comes to 1,500 min. The most is 1,440 min.',
    )
    expect(minutesWords('The programme starts on Mon 4 Jan.')).toBe(
      'The programme starts on Mon 4 Jan.',
    )
  })
})

describe('What a saved change did, in words (K506)', () => {
  it('says the weeks from the day on', () => {
    const { grid } = run()
    const say = (key: string, field: 'weight' | 'reps' | 'duration', day = TODAY) =>
      weeksAhead(grid, key, field, day, STRENGTH)
    expect(say('row', 'weight')).toBe('Weeks 4 to 8: 35, 35, 42.5, 45, 42.5 kg.')
    expect(say('row', 'reps')).toBe('5 every week.')
    expect(say('plank', 'duration', '2026-12-08')).toBe('Week 8: 45.')
    // Paused in week 5: the weeks don't follow on.
    expect(say('deadlift', 'weight')).toBe('The weeks ahead: 67.5, 80, 85, 80 kg.')
    expect(say('nothing' as 'row', 'reps')).toBe('')
  })

  it('shortens a long plan, and counts the weeks after an open pause', () => {
    const { grid } = run()
    grid.whenResumed = Array.from({ length: 12 }, (_, i) => ({
      programmeWeek: 9 + i,
      label: null,
      cells: { row: { ...grid.weeks[7]!.cells.row!, values: { weight: 50 + i } } },
    }))
    expect(weeksAhead(grid, 'row', 'weight', TODAY, STRENGTH)).toBe(
      'Weeks 4 to 20: 35, 35, 42.5, 45, 42.5, 50 … 61 kg.',
    )
  })

  it('says a number’s change, its day, or its one week', () => {
    const at = { day: TODAY, today: TODAY, onlyWeek: null }
    expect(setText('reps', 15, 17, STRENGTH, at)).toBe('Reps 15 → 17 from today.')
    expect(setText('weight', 12, 14, STRENGTH, { ...at, day: '2026-11-14' })).toBe(
      'Weight 12 kg → 14 kg from Sat 14 Nov.',
    )
    expect(setText('duration', 1800, 2100, CARDIO, { ...at, onlyWeek: 4 })).toBe(
      'Minutes 30 → 35 in week 4 only.',
    )
  })

  it('says an increase, a fall, and none', () => {
    const rise = { field: 'reps', how: 'add', by: 3, every: 1, max: 20 } as const
    expect(riseText(rise, STRENGTH)).toBe('Reps now go up 3 a week.')
    expect(riseText({ ...rise, field: 'sets', every: 4, by: 1 }, STRENGTH)).toBe(
      'Sets now go up 1 every 4 weeks.',
    )
    expect(riseText({ ...rise, field: 'weight', by: 2.5 }, STRENGTH)).toBe(
      'Weight now goes up 2.5 kg a week.',
    )
    expect(riseText({ ...rise, field: 'weight', how: 'rate', by: 5 }, STRENGTH)).toBe(
      'Weight now goes up 5% a week.',
    )
    expect(riseText({ ...rise, field: 'duration', by: 300 }, CARDIO)).toBe(
      'Minutes now go up 5 a week.',
    )
    expect(riseText({ ...rise, by: -1 }, STRENGTH)).toBe('Reps now go down 1 a week.')
    expect(riseText({ ...rise, by: 0 }, STRENGTH)).toBe('Reps now stay the same.')
    expect(riseText({ ...rise, field: 'weight', by: 0 }, STRENGTH)).toBe(
      'Weight now stays the same.',
    )
  })

  it('labels each field as the ordinary activity’s boxes do', () => {
    expect(fieldLabel('reps', { kind: 'strength', measure: 'steps' })).toBe('Steps')
    expect(fieldLabel('duration', STRENGTH)).toBe('Seconds')
    expect(fieldLabel('target', CARDIO)).toBe('Times a week')
    expect(boxValue('duration', 1000, CARDIO)).toBe(16.67)
    expect(boxValue('duration', 45, STRENGTH)).toBe(45)
    expect(styleOf(run(), 'row')).toEqual({ kind: 'strength', measure: undefined })
  })
})

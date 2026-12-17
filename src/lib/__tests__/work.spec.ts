import { describe, expect, it } from 'vitest'
import type { Run, Work, WorkActivity } from '@/lib/programmes'
import {
  activityTitle,
  amountText,
  chartLabel,
  currentMonday,
  datedWeekName,
  leftOutLine,
  listText,
  mondayLabel,
  noTotalLine,
  plainFrame,
  plainLeftOutLine,
  tickText,
  totalHeading,
  weeksLede,
  workLine,
} from '@/lib/work'
import RUN_JSON from './programmes/run.json'
import WORK_JSON from './programmes/work.json'

/** The work charts' words (K179–K181, work-charts spec §5), from the run's `work` (spec §3). */

const RUN = RUN_JSON as unknown as Run
const WORK = WORK_JSON as unknown as Work
const THIS_WEEK = '2026-11-09'
const activity = (key: string) => WORK.activities.find((a) => a.key === key)!

describe('amounts', () => {
  it('use a thousands separator, and no decimals but for km, which keeps one', () => {
    expect(amountText(12400, 'kg')).toBe('12,400 kg')
    expect(amountText(3150.4, 'kg')).toBe('3,150 kg')
    expect(amountText(180, 's')).toBe('180 s')
    expect(amountText(1200, 'reps')).toBe('1,200 reps')
    expect(amountText(12.5, 'km')).toBe('12.5 km')
    expect(amountText(3, 'km')).toBe('3.0 km')
    expect(amountText(0, 'min')).toBe('0 min')
  })

  it('write an axis’s ticks with a separator, and a half where a step has one', () => {
    expect(tickText(5000)).toBe('5,000')
    expect(tickText(2.5)).toBe('2.5')
    expect(tickText(0)).toBe('0')
  })
})

describe('the line over a chart', () => {
  it('says this week’s work, of its planned, and the work done so far', () => {
    expect(workLine(WORK.total!, THIS_WEEK, true)).toEqual({
      before: 'Week 4: ',
      value: '1,575 kg',
      after: ' of 5,400 kg planned. 23,601 kg done so far.',
    })
  })

  it('leaves out the work so far for an activity without weight', () => {
    expect(workLine(activity('plank'), THIS_WEEK, false)).toEqual({
      before: 'Week 4: ',
      value: '105 s',
      after: ' of 315 s planned.',
    })
  })

  it('names both weeks of a week a change split', () => {
    const split = {
      unit: 'kg',
      weeks: [{ monday: THIS_WEEK, programmeWeeks: [4, 5], planned: 900, done: 300 }],
    }
    expect(workLine(split, THIS_WEEK, false).before).toBe('Weeks 4 and 5: ')
  })

  it('counts the whole programme when no week is this week, and a week to come as nothing', () => {
    expect(workLine(WORK.total!, null, true)).toEqual({
      before: 'In all: ',
      value: '23,601 kg',
      after: ' of 67,039 kg planned.',
    })
    const ahead = {
      unit: 's',
      weeks: [{ monday: THIS_WEEK, programmeWeeks: [1], planned: 90, done: null }],
    }
    expect(workLine(ahead, THIS_WEEK, true)).toEqual({
      before: 'Week 1: ',
      value: '0 s',
      after: ' of 90 s planned. 0 s done so far.',
    })
  })
})

describe('what the total leaves out', () => {
  it('names one activity, two, or more, as a sentence says them', () => {
    expect(leftOutLine(['Plank'])).toBe('Plank has no weight, so it is not in the total.')
    expect(leftOutLine(['Plank', 'Run'])).toBe(
      'Plank and Run have no weight, so they are not in the total.',
    )
    expect(leftOutLine(['Plank', 'Run', 'Stretch'])).toBe(
      'Plank, Run and Stretch have no weight, so they are not in the total.',
    )
    expect(leftOutLine([])).toBeNull()
  })

  it('says a run counts days of recovery: a left-out name with no chart (K240)', () => {
    // Plank has a chart of its own (seconds held); Park run, a run, has none, weighted or not.
    expect(leftOutLine(['Plank', 'Park run'], ['Back squat', 'Plank'])).toBe(
      'Plank has no weight, so it is not in the total. ' +
        'Park run counts days of recovery, not work, so it is not in the total.',
    )
    expect(leftOutLine(['Park run', 'Hill run'], ['Back squat'])).toBe(
      'Park run and Hill run count days of recovery, not work, so they are not in the total.',
    )
    expect(leftOutLine(['Plank'], ['Back squat', 'Plank'])).toBe(
      'Plank has no weight, so it is not in the total.',
    )
    expect(leftOutLine([], ['Back squat'])).toBeNull()
  })

  it('joins names naturally', () => {
    expect(listText([])).toBe('')
    expect(listText(['Plank'])).toBe('Plank')
    expect(listText(['A', 'B', 'C', 'D'])).toBe('A, B, C and D')
  })
})

describe('a chart’s names', () => {
  it('titles an activity by its name, and what it counts when that isn’t work', () => {
    expect(activityTitle(activity('squat'))).toBe('Back squat')
    expect(activityTitle(activity('plank'))).toBe('Plank, seconds held')
    const as = (measure: WorkActivity['measure']) =>
      activityTitle({ ...activity('plank'), measure })
    expect([as('reps'), as('steps'), as('distance'), as('time')]).toEqual([
      'Plank, total reps',
      'Plank, total steps',
      'Plank, distance in km',
      'Plank, time in minutes',
    ])
  })

  it('names a chart for a screen reader', () => {
    expect(chartLabel('Back squat', 'work')).toBe(
      'Back squat: work in kg planned and done, week by week',
    )
  })

  it('finds this week in the run’s grid, or none', () => {
    expect(currentMonday(RUN)).toBe(THIS_WEEK)
    const ended = structuredClone(RUN)
    ended.grid.weeks.forEach((w) => (w.current = false))
    expect(currentMonday(ended)).toBeNull()
  })
})

/**
 * A plain tracker's words (K289, K291; spec §7): its weeks by date, its line, the total's heading
 * and the sentence naming what the total leaves out and why, as the mockup
 * 261216-plan-changes-from-a-day writes them (option 4C).
 */
describe('a plain tracker', () => {
  const week = (monday: string, planned: number, done: number | null) => ({
    monday,
    programmeWeeks: [],
    planned,
    done,
  })
  const plain = (key: string, name: string, measure: WorkActivity['measure'], unit: string) =>
    ({ key, name, measure, unit, weeks: [] }) as WorkActivity

  it('labels a week by its Monday, and names this week as such', () => {
    expect(mondayLabel('2026-12-14')).toBe('14 Dec')
    expect(mondayLabel('2026-11-02')).toBe('2 Nov')
    expect(datedWeekName('2026-12-14', '2026-12-14')).toBe('This week')
    expect(datedWeekName('2026-12-07', '2026-12-14')).toBeNull()
  })

  it('says this week’s amount, of its planned, and never the amount so far', () => {
    const series = {
      unit: 'reps',
      weeks: [week('2026-12-07', 108, 108), week('2026-12-14', 127, 105)],
    }
    // Push Ups 3 × 12 Monday and Tuesday, 3 × 15 from Wednesday, three times a week (spec §7).
    expect(workLine(series, '2026-12-14', false, true)).toEqual({
      before: 'This week: ',
      value: '105 reps',
      after: ' of 127 reps planned.',
    })
    // An activity no longer planned this week counts its weeks in the window.
    expect(workLine(series, '2026-12-21', false, true)).toEqual({
      before: 'In all: ',
      value: '213 reps',
      after: ' of 235 reps planned.',
    })
  })

  it('heads the total by its unit, and says why there is none', () => {
    expect(totalHeading('reps')).toBe('The whole tracker, in reps')
    expect(totalHeading('kg')).toBe('The whole tracker, in kg')
    expect(noTotalLine('Cardio', true)).toBe(
      'Nothing in Cardio counts reps or kg, so there is no total.',
    )
    expect(noTotalLine('Food', false)).toBe('Nothing in Food has an amount to chart.')
  })

  it('says how many weeks the page covers', () => {
    expect(weeksLede(8)).toBe('The last eight weeks.')
    expect(weeksLede(3)).toBe('The last three weeks.')
    expect(weeksLede(12)).toBe('The last 12 weeks.')
    expect(weeksLede(1)).toBe('This week.')
  })

  it('names what a reps total leaves out by what each counts, as the mockup does', () => {
    const charted = [
      plain('pu', 'Push Ups', 'reps', 'reps'),
      plain('be', 'Back extensions', 'seconds', 's'),
      plain('ds', 'Deep Squats', 'seconds', 's'),
      plain('ha', 'Hangs', 'seconds', 's'),
    ]
    expect(
      plainLeftOutLine(['Back extensions', 'Deep Squats', 'Hangs', 'Run'], charted, 'reps'),
    ).toBe(
      'Back extensions, Deep Squats and Hangs count time, and Run counts days of recovery, so they are not in the total.',
    )
    expect(plainLeftOutLine(['Hangs'], charted, 'reps')).toBe(
      'Hangs counts time, so it is not in the total.',
    )
    const more = [
      ...charted,
      plain('wk', 'Walk', 'steps', 'steps'),
      plain('cy', 'Cycling', 'distance', 'km'),
      plain('sw', 'Swim', 'time', 'min'),
    ]
    expect(plainLeftOutLine(['Walk', 'Hangs', 'Cycling', 'Swim'], more, 'reps')).toBe(
      'Walk counts steps, Hangs and Swim count time, and Cycling counts distance, so they are not in the total.',
    )
    expect(plainLeftOutLine([], charted, 'reps')).toBeNull()
  })

  it('names what a kg total leaves out as a programme’s does', () => {
    const charted = [plain('sq', 'Squat', 'work', 'kg'), plain('pu', 'Push Ups', 'reps', 'reps')]
    expect(plainLeftOutLine(['Push Ups', 'Run'], charted, 'kg')).toBe(
      'Push Ups has no weight, so it is not in the total. ' +
        'Run counts days of recovery, not work, so it is not in the total.',
    )
  })

  it('lays every chart on the same weeks: from the first any has, to this one', () => {
    const work: Work = {
      total: null,
      activities: [
        { ...plain('pu', 'Push Ups', 'reps', 'reps'), weeks: [week('2026-11-30', 60, 60)] },
        {
          ...plain('pl', 'Plank', 'seconds', 's'),
          weeks: [week('2026-11-23', 90, 90), week('2026-12-07', 90, 45)],
        },
      ],
    }
    expect(plainFrame(work, '2026-12-14')).toEqual(
      ['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'].map((monday) => ({
        monday,
        programmeWeeks: [],
      })),
    )
    expect(plainFrame({ total: null, activities: [] }, '2026-12-14')).toEqual([])
  })
})

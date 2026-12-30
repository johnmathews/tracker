import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DATA_KEY,
  MARK_SETS,
  SETTINGS_KEY,
  normaliseWeekdays,
  defaultCardio,
  defaultExercises,
  defaultFoods,
  detailsFit,
  isEmptyDetails,
  migrateKeyPrefix,
  isExerciseMeasure,
  normaliseCardio,
  normaliseDetails,
  normaliseDetailsByWeek,
  normaliseDetailsMap,
  normaliseDistance,
  normaliseExercise,
  normaliseMobility,
  normaliseWeight,
  parseDietData,
  parsePlannerData,
  normaliseRest,
  normaliseRestMasks,
  readKey,
  restFromMasks,
  restToMasks,
  withRest,
  writeKey,
} from '@/lib/storage'
import {
  DEFAULT_SETTINGS,
  MAX_GOALS,
  MAX_LIMITS,
  TODAY_BORDERS,
  DEFAULT_RECOMMENDED_COLOUR,
  DEFAULT_TODAY_COLUMNS,
  DEFAULT_TODAY_WIDTH,
  RECOMMENDED_COLOURS,
  TODAY_COLUMNS,
  TODAY_WIDTHS,
  DEFAULT_NAME_SIZE,
  DEFAULT_WHEEL_CLICKS,
  MAX_WHEEL_CLICKS,
  MIN_WHEEL_CLICKS,
  SCROLLING_CLICKS,
  scrollingOf,
  DEFAULT_SIDEBAR_SIZE,
  MAX_TEXT_SIZE,
  MIN_TEXT_SIZE,
  DEFAULT_TODAY_BORDER,
  normaliseGoals,
  normaliseLimits,
  parseSettings,
  parsePressAnimation,
  normalisePortableSettings,
} from '@/lib/accountSettings'
import { readFixture } from '@/lib/__tests__/fixtures'

const WEEK = '2026-10-19'

/** Migrate a legacy single-list payload, as the stores do when no v2 data exists. */
function legacy(raw: string | null) {
  const { plans, log } = parsePlannerData(null, raw, WEEK)
  return { exercises: plans[WEEK]!, plans, log }
}

describe('parsePlannerData', () => {
  it('starts with no plans and an empty log when nothing is stored', () => {
    expect(parsePlannerData(null, null, WEEK)).toEqual({ plans: {}, log: {} })
  })

  it('round-trips a v2 payload and ignores the legacy key', () => {
    const data = {
      plans: {
        '2026-10-19': [
          { id: 'sq', name: 'Squats', sets: 3, reps: 15, perSide: false, weight: 12, target: 4 },
        ],
        '2026-10-26': [],
      },
      log: { '2026-10-19': { sq: ['great', null, null, null, null, null, null] } },
    }
    const parsed = parsePlannerData(JSON.stringify(data), '{"exercises":[]}', WEEK)
    expect(JSON.stringify(parsed)).toBe(JSON.stringify(data))
  })

  it('drops bad weeks and bad items from v2 plans', () => {
    const parsed = parsePlannerData(
      JSON.stringify({
        plans: {
          '2026-10-19': [{ id: 'a', name: 'A', reps: 1 }, null],
          nope: [],
          '2026-10-26': 'x',
        },
      }),
      null,
      WEEK,
    )
    expect(parsed.plans).toEqual({ '2026-10-19': [{ id: 'a', name: 'A', reps: 1, target: 3 }] })
    expect(parsed.log).toEqual({})
    expect(parsePlannerData('{"plans":"x"}', null, WEEK).plans).toEqual({})
  })

  it('migrates a legacy list to every logged week and the current week', () => {
    const prototype = {
      exercises: [
        { id: 'pu', name: 'Push-ups', reps: 10, target: 4 },
        { id: 'kh', name: 'Kettlebell halos', reps: 8, perSide: true, target: 3 },
      ],
      log: { '2026-10-05': { pu: ['great', null, 'great', null, null, null, null] } },
    }
    const parsed = parsePlannerData(null, JSON.stringify(prototype), WEEK)
    expect(Object.keys(parsed.plans).sort()).toEqual(['2026-10-05', WEEK])
    expect(parsed.plans[WEEK]).toEqual(prototype.exercises)
    expect(parsed.plans['2026-10-05']).toEqual(prototype.exercises)
    // Separate copies, so editing one week can't change another.
    expect(parsed.plans[WEEK]![0]).not.toBe(parsed.plans['2026-10-05']![0])
    expect(parsed.log).toEqual(prototype.log)
  })

  it('migrates invalid legacy JSON as the defaults', () => {
    expect(legacy('{not json').exercises).toEqual(defaultExercises())
  })

  it('keeps legacy exercises when log is missing (the prototype crashed here)', () => {
    const parsed = legacy(
      JSON.stringify({ exercises: [{ id: 'a', name: 'A', reps: 5, target: 2 }] }),
    )
    expect(parsed.exercises).toHaveLength(1)
    expect(parsed.log).toEqual({})
  })

  it('keeps the legacy log when exercises is missing, restoring default exercises', () => {
    const log = { [WEEK]: { pu: ['great', 'great', null, null, null, null, null] } }
    const parsed = legacy(JSON.stringify({ log }))
    expect(parsed.exercises).toEqual(defaultExercises())
    expect(parsed.log).toEqual(log)
  })

  it('keeps an intentionally empty exercise list', () => {
    expect(legacy(JSON.stringify({ exercises: [], log: {} })).exercises).toEqual([])
  })

  it('drops malformed exercises and clamps or defaults bad fields', () => {
    const parsed = legacy(
      JSON.stringify({
        exercises: [
          { id: 'ok', name: 'Ok', reps: -4, target: 12 },
          { id: 'x', name: 'No target', reps: '7' },
          { name: 'No id' },
          null,
          'nope',
        ],
      }),
    )
    expect(parsed.exercises).toEqual([
      { id: 'ok', name: 'Ok', reps: 0, target: 7 },
      { id: 'x', name: 'No target', reps: 0, target: 3 },
    ])
  })

  it('keeps each kind of mark, reads an old `true` as great, and empties anything else', () => {
    const parsed = parsePlannerData(
      JSON.stringify({
        plans: {},
        log: { '2026-10-19': { a: ['great', 'partial', 'missed', true, 1, 'GREAT', {}] } },
      }),
      null,
      '2026-10-19',
    )
    expect(parsed.log['2026-10-19']!.a).toEqual([
      'great',
      'partial',
      'missed',
      'great',
      null,
      null,
      null,
    ])
  })

  it('normalises log arrays to seven marks and drops bad weeks', () => {
    const parsed = legacy(
      JSON.stringify({
        exercises: [],
        log: {
          '2026-10-19': { a: [true, 1, 'yes'], b: 'nope' },
          'not-a-date': { a: [true] },
          '2026-10-26': 'nope',
        },
      }),
    )
    expect(parsed.log).toEqual({
      '2026-10-19': { a: ['great', null, null, null, null, null, null] },
    })
  })
})

describe('exercise sets and weight', () => {
  it('keeps a valid weight and drops a missing, zero or invalid one', () => {
    const { exercises } = legacy(
      JSON.stringify({
        exercises: [
          { id: 'a', name: 'A', reps: 15, weight: 12, target: 3 },
          { id: 'b', name: 'B', reps: 15, weight: 0, target: 3 },
          { id: 'c', name: 'C', reps: 15, weight: '12', target: 3 },
          { id: 'd', name: 'D', reps: 15, target: 3 },
        ],
      }),
    )
    expect(exercises.map((e) => e.weight)).toEqual([12, undefined, undefined, undefined])
    expect(exercises.slice(1).every((e) => !('weight' in e))).toBe(true)
  })

  it('rounds to two decimals and caps at 500 kg', () => {
    expect(normaliseWeight(2.505)).toBe(2.51)
    expect(normaliseWeight(9000)).toBe(500)
    expect(normaliseWeight(-1)).toBeUndefined()
    expect(normaliseWeight(0.004)).toBeUndefined()
    expect(normaliseWeight(Number.NaN)).toBeUndefined()
  })

  it('keeps sets as a whole number from 1 to 20 and drops anything else', () => {
    const { exercises } = legacy(
      JSON.stringify({
        exercises: [
          { id: 'a', name: 'A', sets: 3, reps: 10 },
          { id: 'b', name: 'B', sets: 50, reps: 10 },
          { id: 'c', name: 'C', sets: 0, reps: 10 },
          { id: 'd', name: 'D', sets: 'three', reps: 10 },
        ],
      }),
    )
    expect(exercises.map((e) => e.sets)).toEqual([3, 20, undefined, undefined])
    expect(exercises.slice(2).every((e) => !('sets' in e))).toBe(true)
  })
})

describe('Steps and Run (K238, K239)', () => {
  const full = {
    id: 'x',
    name: 'Walking lunges',
    sets: 3,
    reps: 20,
    duration: 30,
    perSide: true,
    weight: 12,
    target: 4,
  }

  it('keeps steps as reps, with its measure and no time', () => {
    expect(normaliseExercise({ ...full, measure: 'steps' })).toEqual({
      id: 'x',
      name: 'Walking lunges',
      measure: 'steps',
      sets: 3,
      reps: 20,
      perSide: true,
      weight: 12,
      target: 4,
    })
  })

  it('keeps a run’s weight and goal, and drops its sets, reps, time and sides', () => {
    expect(normaliseExercise({ ...full, name: 'Run', measure: 'run' })).toEqual({
      id: 'x',
      name: 'Run',
      measure: 'run',
      reps: 0,
      weight: 12,
      target: 4,
    })
    expect(normaliseExercise({ id: 'r', name: 'Run', measure: 'run' })).toEqual({
      id: 'r',
      name: 'Run',
      measure: 'run',
      reps: 0,
      target: 3,
    })
  })

  it('gives a mobility run no weight', () => {
    expect(normaliseMobility({ ...full, name: 'Run', measure: 'run' })).toEqual({
      id: 'x',
      name: 'Run',
      measure: 'run',
      reps: 0,
      target: 4,
    })
  })

  it('drops a measure it doesn’t know, which reads as reps or time as before', () => {
    const item = normaliseExercise({ ...full, measure: 'laps' })!
    expect(item).not.toHaveProperty('measure')
    expect(item.duration).toBe(30)
    expect(isExerciseMeasure('steps')).toBe(true)
    expect(isExerciseMeasure('reps')).toBe(false)
    expect(isExerciseMeasure(undefined)).toBe(false)
  })
})

describe('cardio items (K90)', () => {
  it('has no default cardio: an account shows none until some is added', () => {
    expect(defaultCardio()).toEqual([])
  })

  it('keeps a time in whole seconds and a distance in km to 2 places, each when above zero', () => {
    expect(
      normaliseCardio({ id: 'c', name: 'Cycling', duration: 1800.4, distance: 12.345, target: 2 }),
    ).toEqual({ id: 'c', name: 'Cycling', duration: 1800, distance: 12.35, target: 2 })
    expect(normaliseCardio({ id: 'r', name: 'Running', duration: -5, distance: 0 })).toEqual({
      id: 'r',
      name: 'Running',
      target: 3,
    })
    expect(normaliseCardio({ id: 'x', name: 'X', duration: 1e9, distance: 1e9 })).toMatchObject({
      duration: 86_400,
      distance: 1000,
    })
    expect(normaliseCardio({ id: 1, name: 'X' })).toBeNull()
    expect(normaliseCardio('Cycling')).toBeNull()
  })

  it('reads a distance like a weight', () => {
    expect(normaliseDistance(0.004)).toBeUndefined()
    expect(normaliseDistance('5')).toBeUndefined()
    expect(normaliseDistance(Number.NaN)).toBeUndefined()
    expect(normaliseDistance(21.0975)).toBe(21.1)
  })
})

describe('parseDietData', () => {
  it('starts with no plans when nothing is stored', () => {
    expect(parseDietData(null, null, WEEK)).toEqual({ plans: {}, log: {} })
    expect(defaultFoods().map((f) => f.name)).toEqual(['Vegetables', 'Fruit', 'Fish', 'Nuts'])
  })

  it('round-trips a v2 payload byte for byte', () => {
    const data = {
      plans: { [WEEK]: [{ id: 'veg', name: 'Vegetables', target: 7 }] },
      log: { [WEEK]: { veg: ['great', null, null, null, null, null, 'great'] } },
    }
    expect(JSON.stringify(parseDietData(JSON.stringify(data), null, WEEK))).toBe(
      JSON.stringify(data),
    )
  })

  it('migrates a legacy list, dropping or clamping bad foods', () => {
    const parsed = parseDietData(
      null,
      JSON.stringify({
        foods: [{ id: 'a', name: 'A', target: 9 }, { id: 'b', name: 'B' }, { name: 'no id' }],
        log: 'nope',
      }),
      WEEK,
    )
    expect(parsed).toEqual({
      plans: {
        [WEEK]: [
          { id: 'a', name: 'A', target: 7 },
          { id: 'b', name: 'B', target: 3 },
        ],
      },
      log: {},
    })
    expect(parseDietData(null, '{bad', WEEK).plans[WEEK]).toEqual(defaultFoods())
    expect(parseDietData(null, JSON.stringify({ log: {} }), WEEK).plans[WEEK]).toEqual(
      defaultFoods(),
    )
  })
})

describe('normalisePortableSettings', () => {
  it('keeps the group layout only when it is one of the two, left out otherwise (K407, K408)', () => {
    const base = { accent: '#30d158', dailyPick: 3, foodPick: 2 }
    expect(normalisePortableSettings({ ...base, groupLayout: 'section' }).groupLayout).toBe(
      'section',
    )
    expect(normalisePortableSettings({ ...base, groupLayout: 'name' }).groupLayout).toBe('name')
    for (const other of [undefined, 'Section', 'tiles', '', 1, true, null]) {
      expect('groupLayout' in normalisePortableSettings({ ...base, groupLayout: other })).toBe(
        false,
      )
    }
  })

  it('keeps an item-page arrangement, normalised, and leaves out none or the default (K66)', () => {
    const base = { accent: '#bf5af2', dailyPick: 4, foodPick: 5, goals: '', limits: '' }
    expect(
      normalisePortableSettings({
        ...base,
        itemSections: {
          food: { order: ['history', 'history', 'plan'], hidden: ['plan', 'x'] },
          cardio: {},
        },
      }),
    ).toEqual({
      ...base,
      itemSections: {
        food: { order: ['group', 'notes', 'details', 'history', 'plan'], hidden: ['plan'] },
      },
    })
    expect(normalisePortableSettings({ ...base, itemSections: 'none' })).toEqual(base)
    expect(normalisePortableSettings({ ...base, itemSections: {} })).toEqual(base)
  })

  it('keeps a press animation only as one of its eleven choices, else leaves it unpicked (K206)', () => {
    const base = { accent: '#bf5af2', dailyPick: 4, foodPick: 5, goals: '', limits: '' }
    for (const choice of ['pop', 'ripple', 'random', 'none'] as const) {
      expect(normalisePortableSettings({ ...base, pressAnimation: choice })).toEqual({
        ...base,
        pressAnimation: choice,
      })
    }
    for (const other of [undefined, null, 'confetti', 'Pop', '', 1, true, {}]) {
      expect(normalisePortableSettings({ ...base, pressAnimation: other })).toEqual(base)
    }
  })
})

describe('normalisePortableSettings, Shade even weeks', () => {
  it('keeps shadeWeeks only as a boolean, else leaves it out (read as off)', () => {
    const base = { accent: '#bf5af2', dailyPick: 4, foodPick: 5, goals: '', limits: '' }
    expect(normalisePortableSettings({ ...base, shadeWeeks: true })).toEqual({
      ...base,
      shadeWeeks: true,
    })
    expect(normalisePortableSettings({ ...base, shadeWeeks: false })).toEqual({
      ...base,
      shadeWeeks: false,
    })
    for (const other of [undefined, null, 'true', 'on', 1, 0, '', [], {}]) {
      expect(normalisePortableSettings({ ...base, shadeWeeks: other })).toEqual(base)
    }
  })
})

describe('normalisePortableSettings, Names under the icons (K336)', () => {
  it('keeps iconNames only as a boolean, else leaves it out (read as icons only)', () => {
    const base = { accent: '#bf5af2', dailyPick: 4, foodPick: 5, goals: '', limits: '' }
    expect(normalisePortableSettings({ ...base, iconNames: true })).toEqual({
      ...base,
      iconNames: true,
    })
    expect(normalisePortableSettings({ ...base, iconNames: false })).toEqual({
      ...base,
      iconNames: false,
    })
    for (const other of [undefined, null, 'true', 'on', 1, 0, '', [], {}]) {
      expect(normalisePortableSettings({ ...base, iconNames: other })).toEqual(base)
    }
  })
})

describe('normalisePortableSettings, the header experiment (K350, K352, K363, K373)', () => {
  const base = { accent: '#bf5af2', dailyPick: 4, foodPick: 5, goals: '', limits: '' }

  it('leaves out todayFill, which draws nothing since K363, whatever it holds', () => {
    for (const value of [true, false, 'true', null]) {
      expect(normalisePortableSettings({ ...base, todayFill: value })).toEqual(base)
    }
  })

  it('leaves out nameTitle, everyone’s header since K373, whatever it holds', () => {
    for (const value of [true, false, 'true', null]) {
      expect(normalisePortableSettings({ ...base, nameTitle: value })).toEqual(base)
    }
  })

  it('keeps each text size and the interface’s only as a whole percent from 70 to 110 (K391, K410)', () => {
    for (const key of ['nameSize', 'sidebarSize', 'uiSize'] as const) {
      for (const size of [
        MIN_TEXT_SIZE,
        85,
        DEFAULT_NAME_SIZE,
        DEFAULT_SIDEBAR_SIZE,
        MAX_TEXT_SIZE,
      ]) {
        expect(normalisePortableSettings({ ...base, [key]: size })).toEqual({
          ...base,
          [key]: size,
        })
      }
      for (const other of [undefined, null, 69, 111, 90.5, NaN, '90', true, '', [], {}]) {
        expect(normalisePortableSettings({ ...base, [key]: other })).toEqual(base)
      }
    }
  })

  it('keeps todayBorder only as None or one of the five colours, Orange first (read as None)', () => {
    expect(TODAY_BORDERS).toEqual(['none', 'orange', 'pale-red', 'ink', 'violet', 'sand'])
    expect(DEFAULT_TODAY_BORDER).toBe('none')
    for (const border of TODAY_BORDERS) {
      expect(normalisePortableSettings({ ...base, todayBorder: border })).toEqual({
        ...base,
        todayBorder: border,
      })
    }
    for (const other of [undefined, null, 'green', 'Orange', 'pale red', '', 1, true, [], {}]) {
      expect(normalisePortableSettings({ ...base, todayBorder: other })).toEqual(base)
    }
  })

  it('keeps todayColumns only as 1 or 2, one by default (K509)', () => {
    expect(TODAY_COLUMNS).toEqual([1, 2])
    expect(DEFAULT_TODAY_COLUMNS).toBe(1)
    for (const columns of TODAY_COLUMNS) {
      expect(normalisePortableSettings({ ...base, todayColumns: columns })).toEqual({
        ...base,
        todayColumns: columns,
      })
    }
    for (const other of [undefined, null, 0, 3, 1.5, '2', true, [], {}]) {
      expect(normalisePortableSettings({ ...base, todayColumns: other })).toEqual(base)
    }
  })

  it('keeps todayWidth only as 50, 75 or 100, 75 by default (K440)', () => {
    expect(TODAY_WIDTHS).toEqual([50, 75, 100])
    expect(DEFAULT_TODAY_WIDTH).toBe(75)
    for (const width of TODAY_WIDTHS) {
      expect(normalisePortableSettings({ ...base, todayWidth: width })).toEqual({
        ...base,
        todayWidth: width,
      })
    }
    for (const other of [undefined, null, 0, 60, 125, '75', 'above', true, [], {}]) {
      expect(normalisePortableSettings({ ...base, todayWidth: other })).toEqual(base)
    }
    // The names' place, which it replaced (K438), is left out.
    expect(normalisePortableSettings({ ...base, todayLayout: 'above' })).toEqual(base)
  })

  it('reads the saved wheel clicks as Sensitive to two and Normal from three (K500)', () => {
    expect([1, 2, 3, 6].map(scrollingOf)).toEqual(['sensitive', 'sensitive', 'normal', 'normal'])
    expect(SCROLLING_CLICKS).toEqual({ sensitive: 2, normal: 3 })
    expect(scrollingOf(DEFAULT_WHEEL_CLICKS)).toBe('sensitive')
  })

  it('keeps wheelClicks only as a whole number from 1 to 6, two by default (K420, K436)', () => {
    expect([MIN_WHEEL_CLICKS, DEFAULT_WHEEL_CLICKS, MAX_WHEEL_CLICKS]).toEqual([1, 2, 6])
    for (const clicks of [1, 2, 3, 4, 5, 6]) {
      expect(normalisePortableSettings({ ...base, wheelClicks: clicks })).toEqual({
        ...base,
        wheelClicks: clicks,
      })
    }
    for (const other of [undefined, null, 0, 7, -1, 2.5, NaN, '3', true, [], {}]) {
      expect(normalisePortableSettings({ ...base, wheelClicks: other })).toEqual(base)
    }
  })

  it('keeps recommendedColour only as None or one of the seven colours, Violet first (K416)', () => {
    expect(RECOMMENDED_COLOURS).toEqual([
      'none',
      'violet',
      'orange',
      'amber',
      'ink',
      'blue',
      'dark-green',
      'light-green',
    ])
    expect(DEFAULT_RECOMMENDED_COLOUR).toBe('violet')
    for (const colour of RECOMMENDED_COLOURS) {
      expect(normalisePortableSettings({ ...base, recommendedColour: colour })).toEqual({
        ...base,
        recommendedColour: colour,
      })
    }
    for (const other of [undefined, null, 'green', 'Violet', 'dark green', '', 1, true, [], {}]) {
      expect(normalisePortableSettings({ ...base, recommendedColour: other })).toEqual(base)
    }
  })
})

describe('parsePressAnimation (K205)', () => {
  it('reads a pick, and null for none, a bad value or an unreadable key', () => {
    expect(parsePressAnimation(JSON.stringify({ pressAnimation: 'splat' }))).toBe('splat')
    expect(parsePressAnimation(JSON.stringify({ pressAnimation: 'none' }))).toBe('none')
    expect(parsePressAnimation(JSON.stringify({ theme: 'dark' }))).toBeNull()
    expect(parsePressAnimation(JSON.stringify({ pressAnimation: 'confetti' }))).toBeNull()
    expect(parsePressAnimation('{not json')).toBeNull()
    expect(parsePressAnimation(null)).toBeNull()
  })
})

describe('parseSettings', () => {
  it('defaults to green accent, three exercises and two foods a day with Daily goal on, the system theme and squiggles', () => {
    expect(parseSettings(null)).toEqual({
      accent: '#30d158',
      dailyPick: 3,
      foodPick: 2,
      dailyGoal: true,
      goals: '',
      limits: '',
      theme: 'system',
      markSet: 'squiggles',
      weekTitle: 'dates',
    })
    expect(DEFAULT_SETTINGS.accent).toBe('#30d158')
  })

  it('accepts valid values and clamps both daily picks to 1–8', () => {
    expect(
      parseSettings(
        JSON.stringify({ accent: '#bf5af2', dailyPick: 20, foodPick: 5, theme: 'dark' }),
      ),
    ).toEqual({
      accent: '#bf5af2',
      dailyPick: 8,
      foodPick: 5,
      dailyGoal: true,
      goals: '',
      limits: '',
      theme: 'dark',
      markSet: 'squiggles',
      weekTitle: 'dates',
    })
    expect(parseSettings(JSON.stringify({ dailyPick: 0 })).dailyPick).toBe(1)
    expect(parseSettings(JSON.stringify({ foodPick: 0 })).foodPick).toBe(1)
    expect(parseSettings(JSON.stringify({ foodPick: 12 })).foodPick).toBe(8)
  })

  it('reads Daily goal off only from false, and leaves it out of portable settings when unknown (K85)', () => {
    expect(parseSettings(JSON.stringify({ dailyGoal: false })).dailyGoal).toBe(false)
    expect(parseSettings(JSON.stringify({ dailyGoal: 'no' })).dailyGoal).toBe(true)
    expect(normalisePortableSettings({ dailyGoal: false }).dailyGoal).toBe(false)
    expect(normalisePortableSettings({ dailyGoal: true }).dailyGoal).toBe(true)
    // Unknown (a cache or file from before it): absent, so sending it keeps the saved one.
    expect('dailyGoal' in normalisePortableSettings({ dailyGoal: 0 })).toBe(false)
    expect('dailyGoal' in normalisePortableSettings({})).toBe(false)
  })

  it('rejects a non-hex accent', () => {
    expect(parseSettings(JSON.stringify({ accent: 'red' })).accent).toBe('#30d158')
    expect(parseSettings('garbage')).toEqual(DEFAULT_SETTINGS)
  })

  it('falls back to the system theme for an unknown or missing theme', () => {
    expect(parseSettings(JSON.stringify({ theme: 'sepia' })).theme).toBe('system')
    // Settings saved before the theme option existed.
    expect(parseSettings(JSON.stringify({ accent: '#0a84ff', dailyPick: 2 })).theme).toBe('system')
  })

  it('reads each mark set and falls back to squiggles for anything else', () => {
    for (const markSet of MARK_SETS) {
      expect(parseSettings(JSON.stringify({ markSet })).markSet).toBe(markSet)
    }
    expect(parseSettings(JSON.stringify({ markSet: 'stars' })).markSet).toBe('squiggles')
    expect(parseSettings(JSON.stringify({ markSet: 3 })).markSet).toBe('squiggles')
  })
})

describe('normaliseLimits', () => {
  it('trims the ends, keeps the line breaks inside, and cuts at MAX_LIMITS code points', () => {
    expect(normaliseLimits(' Left knee.\nVegetarian.\n ')).toBe('Left knee.\nVegetarian.')
    expect(Array.from(normaliseLimits('🦵'.repeat(MAX_LIMITS + 5)))).toHaveLength(MAX_LIMITS)
    expect(MAX_LIMITS).toBe(1000)
  })

  it('reads blank text and anything that is not a string as no limits', () => {
    for (const v of [' \n ', '', null, undefined, 42, ['Knee']]) expect(normaliseLimits(v)).toBe('')
  })

  it('is read with the portable settings, beside the goals', () => {
    expect(normalisePortableSettings({ limits: ' Vegetarian. ' }).limits).toBe('Vegetarian.')
    expect(normalisePortableSettings({}).limits).toBe('')
  })
})

describe('normaliseGoals', () => {
  // The cases both languages share are in fixtures/transfer/parse/goals*.json.
  it('trims the ends, keeps the line breaks inside, and cuts at MAX_GOALS code points', () => {
    expect(normaliseGoals(' \n\tRun 5 km.\nFish twice a week.\n ')).toBe(
      'Run 5 km.\nFish twice a week.',
    )
    const cut = normaliseGoals('🏃'.repeat(MAX_GOALS + 5))
    expect(Array.from(cut)).toHaveLength(MAX_GOALS)
    expect(MAX_GOALS).toBe(1000)
  })

  it('reads blank text and anything that is not a string as no goals', () => {
    for (const v of [' \n\t ', '', null, undefined, 42, ['Run']]) expect(normaliseGoals(v)).toBe('')
  })
})

describe('an item’s details, the notes switch (K335)', () => {
  it('keeps notesHidden only as true, after the notes and fields, and leaves the notes as they are', () => {
    expect(normaliseDetails({ notesHidden: true, notes: ' Slow. ' })).toEqual({
      notes: 'Slow.',
      notesHidden: true,
    })
    const doc = normaliseDetails({ notesHidden: true, fields: { equipment: 'Mat' }, notes: 'x' })
    expect(Object.keys(doc!)).toEqual(['notes', 'fields', 'notesHidden'])
    expect(normaliseDetails({ notesHidden: true })).toEqual({ notesHidden: true })
    for (const shown of [false, null, 1, 'true', [true], { on: true }]) {
      expect(normaliseDetails({ notes: 'Slow.', notesHidden: shown })).toEqual({ notes: 'Slow.' })
    }
    // As the API stores it: the same compact text, so its size is what the cap counts.
    expect(JSON.stringify(normaliseDetails({ notesHidden: true, notes: 'a' }))).toBe(
      '{"notes":"a","notesHidden":true}',
    )
    expect(detailsFit({ notes: 'a', notesHidden: true })).toBe(true)
  })

  it('counts a document that only hides the notes as a document, not an empty one', () => {
    expect(isEmptyDetails({ notesHidden: true })).toBe(false)
    expect(isEmptyDetails({})).toBe(true)
    expect(isEmptyDetails(undefined)).toBe(true)
    // So a version 6 document that only hides them stays.
    expect(normaliseDetailsMap({ pu: { notesHidden: true }, sq: { notesHidden: false } })).toEqual({
      pu: { notesHidden: true },
    })
  })

  it('reads the shared fixture as the API does (fixtures/transfer/parse/notes-hidden.json)', () => {
    type Case = {
      input: { details: { exercise: unknown } }
      expected: { data: { sections: { exercise: { details: unknown } } } }
    }
    const c = readFixture<Case>('parse/notes-hidden.json')
    expect(normaliseDetailsByWeek(c.input.details.exercise)).toEqual(
      c.expected.data.sections.exercise.details,
    )
  })
})

describe('recommendedDays in the details (K415)', () => {
  it('keeps the days it knows, each once, in week order, and drops anything else', () => {
    expect(normaliseWeekdays(['sat', 'mon', 'sat', 'Wed', 3, null])).toEqual(['mon', 'sat'])
    for (const other of [undefined, null, 'wed', 3, {}, []]) {
      expect(normaliseWeekdays(other)).toEqual([])
    }
    expect(normaliseDetails({ recommendedDays: [] })).toEqual({})
  })

  it('writes them last, as the API stores them', () => {
    expect(
      JSON.stringify(normaliseDetails({ recommendedDays: ['wed'], notesHidden: true, notes: 'a' })),
    ).toBe('{"notes":"a","notesHidden":true,"recommendedDays":["wed"]}')
  })

  it('counts a document that only has them as a document, not an empty one', () => {
    expect(isEmptyDetails({ recommendedDays: ['wed'] })).toBe(false)
  })

  it('reads the shared fixture as the API does (fixtures/transfer/parse/recommended-days.json)', () => {
    type Case = {
      input: { details: { exercise: unknown } }
      expected: { data: { sections: { exercise: { details: unknown } } } }
    }
    const c = readFixture<Case>('parse/recommended-days.json')
    expect(normaliseDetailsByWeek(c.input.details.exercise)).toEqual(
      c.expected.data.sections.exercise.details,
    )
  })
})

describe('readKey / writeKey', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('writes JSON and reads it back', () => {
    writeKey('k', { a: 1 })
    expect(readKey('k')).toBe('{"a":1}')
  })

  it('skips the write when the stored value is already identical', () => {
    writeKey('k', { a: 1 })
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    writeKey('k', { a: 1 })
    expect(setItem).not.toHaveBeenCalled()
    writeKey('k', { a: 2 })
    expect(setItem).toHaveBeenCalledOnce()
  })

  it('swallows storage errors so the app keeps running', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    expect(readKey('k')).toBeNull()
    expect(() => writeKey('k', 1)).not.toThrow()
  })
})

describe('migrateKeyPrefix', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('moves every key under an earlier name to tracker, leaving other keys alone (K44)', () => {
    localStorage.setItem('exercise-planner-v2', '{"plans":{}}')
    localStorage.setItem('exercise-planner-outbox-v1:alice', '[1]')
    localStorage.setItem('fitness-planner-cache-v3:alice', '{"c":1}')
    localStorage.setItem('fitness-planner-session-v1', '{"user":"alice"}')
    localStorage.setItem('other', 'x')
    migrateKeyPrefix()
    expect(localStorage.getItem(DATA_KEY)).toBe('{"plans":{}}')
    expect(localStorage.getItem('tracker-outbox-v1:alice')).toBe('[1]')
    expect(localStorage.getItem('tracker-cache-v3:alice')).toBe('{"c":1}')
    expect(localStorage.getItem('tracker-session-v1')).toBe('{"user":"alice"}')
    for (const old of [
      'exercise-planner-v2',
      'exercise-planner-outbox-v1:alice',
      'fitness-planner-cache-v3:alice',
      'fitness-planner-session-v1',
    ]) {
      expect(localStorage.getItem(old)).toBeNull()
    }
    expect(localStorage.getItem('other')).toBe('x')
    expect(localStorage).toHaveLength(5)
  })

  it('prefers the newer earlier name when both hold the same key', () => {
    localStorage.setItem('exercise-planner-settings-v1', '{"theme":"light"}')
    localStorage.setItem('fitness-planner-settings-v1', '{"theme":"dark"}')
    migrateKeyPrefix()
    expect(localStorage.getItem(SETTINGS_KEY)).toBe('{"theme":"dark"}')
    expect(localStorage).toHaveLength(1)
  })

  it('keeps a value already under the new name and drops the old one', () => {
    localStorage.setItem(SETTINGS_KEY, '{"theme":"dark"}')
    localStorage.setItem('exercise-planner-settings-v1', '{"theme":"light"}')
    migrateKeyPrefix()
    expect(localStorage.getItem(SETTINGS_KEY)).toBe('{"theme":"dark"}')
    expect(localStorage.getItem('exercise-planner-settings-v1')).toBeNull()
  })

  it('keeps the old key when the copy fails, so the next load retries', () => {
    localStorage.setItem('exercise-planner-v2', '{}')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    expect(() => migrateKeyPrefix()).not.toThrow()
    expect(localStorage.getItem('exercise-planner-v2')).toBe('{}')
  })

  it('does nothing when storage is blocked', () => {
    localStorage.setItem('exercise-planner-v2', '{}')
    vi.spyOn(Storage.prototype, 'key').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(() => migrateKeyPrefix()).not.toThrow()
    expect(localStorage.getItem('exercise-planner-v2')).toBe('{}')
  })
})

describe('rest days (K218)', () => {
  const WED = [false, false, true, false, false, false, false]
  const ENDS = [true, false, false, false, false, false, true]

  it('reads cached rest days as seven flags per real Monday, dropping a week with none', () => {
    expect(
      normaliseRest({
        [WEEK]: [false, false, true, 1, 'true', null],
        '2026-10-26': [true, false, false, false, false, false, true, true],
        '2026-10-21': WED,
        '2026-02-30': WED,
        '2026-11-02': [false],
        '2026-11-09': { 2: true },
      }),
    ).toEqual({ [WEEK]: WED, '2026-10-26': ENDS })
    for (const v of [null, 'x', 4, [WED]]) expect(normaliseRest(v)).toEqual({})
  })

  it('reads masks from the API or a file as the API does: 1 to 127 on a real Monday', () => {
    expect(
      normaliseRestMasks({
        [WEEK]: 4,
        '2026-10-26': 127,
        '2026-11-02': 0,
        '2026-11-09': 128,
        '2026-11-16': 2.5,
        '2026-11-23': '4',
        '2026-11-30': true,
        '2026-12-07': -1,
        '2026-10-21': 4,
      }),
    ).toEqual({ [WEEK]: 4, '2026-10-26': 127 })
    expect(normaliseRestMasks([4])).toEqual({})
  })

  it('turns masks into flags and back, Monday in bit 0', () => {
    const masks = { [WEEK]: 4, '2026-10-26': 65 }
    expect(restFromMasks(masks)).toEqual({ [WEEK]: WED, '2026-10-26': ENDS })
    expect(restToMasks(restFromMasks(masks))).toEqual(masks)
    // A week with no rest day has no mask, and an eighth flag is no day.
    expect(
      restToMasks({ [WEEK]: Array<boolean>(7).fill(false), '2026-10-26': [...WED, true] }),
    ).toEqual({ '2026-10-26': 4 })
  })

  it('leaves the key out while there are none', () => {
    expect(withRest(undefined)).toEqual({})
    expect(withRest({})).toEqual({})
    expect(withRest({ [WEEK]: 4 })).toEqual({ rest: { [WEEK]: 4 } })
  })
})

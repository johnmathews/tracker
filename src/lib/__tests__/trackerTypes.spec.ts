import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  MARK_SETS,
  NEW_CARDIO_TARGET,
  NEW_EXERCISE_TARGET,
  NEW_FOOD_TARGET,
  type Cardio,
  type Exercise,
} from '@/lib/storage'
import {
  EXERCISE_CYCLE,
  EXERCISE_FILLED_CYCLE,
  EXERCISE_KIND_CYCLE,
  YES_CYCLE,
  cycleFor,
} from '@/lib/tracker'
import {
  FIRST_NAMES,
  MEASURE_LABELS,
  MEASURE_OPTIONS,
  SECTIONS,
  SECTION_NAMES,
  TRACKER_KINDS,
  TRACKER_TYPES,
  cardioDetails,
  changedDetails,
  chipText,
  defaultItems,
  exerciseDetails,
  isSection,
  isTrackerKind,
  measureOf,
  planInWords,
  type TrackerType,
} from '@/lib/trackerTypes'
import { defaultExercises, defaultFoods } from '@/lib/storage'

/** The registry both sides must match: api/tests/test_types.py reads the same file. */
type Expected = {
  sections: Record<string, string>
  names: Record<string, string>
  types: Record<
    string,
    {
      pickKey: string | null
      newTarget: number
      dailyTarget: number | null
      greatOnly: boolean
      fields: { key: string; label: string }[]
    }
  >
}
const EXPECTED = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../../fixtures/types/registry.json'), 'utf8'),
) as Expected

describe('the tracker-type registry', () => {
  it('maps each section to its type, as the API does', () => {
    expect(Object.fromEntries(SECTION_NAMES.map((s) => [s, SECTIONS[s].id]))).toEqual(
      EXPECTED.sections,
    )
    // The order the week first showed them: Strength, Cardio, Food (K90).
    expect(SECTION_NAMES).toEqual(['exercise', 'cardio', 'diet'])
  })

  it('names the first three trackers as the API does (K123)', () => {
    expect(FIRST_NAMES).toEqual(EXPECTED.names)
  })

  it('gives each type the fields, daily pick and new goal the API has', () => {
    const types = Object.fromEntries(
      Object.values(TRACKER_TYPES).map((t) => [
        t.id,
        {
          pickKey: t.pickKey,
          newTarget: t.newTarget,
          dailyTarget: t.dailyTarget,
          greatOnly: t.greatOnly,
          // The API has each field's key and label; the empty field's hint is the page's (K262).
          fields: t.fields.map(({ key, label }) => ({ key, label })),
        },
      ]),
    )
    expect(types).toEqual(EXPECTED.types)
  })

  it('keys each type by its id, and keeps field keys unique', () => {
    for (const [id, type] of Object.entries(TRACKER_TYPES)) {
      expect(type.id).toBe(id)
      expect(new Set(type.fields.map((f) => f.key)).size).toBe(type.fields.length)
    }
  })

  it('uses the stored new-item goals', () => {
    expect(SECTIONS.exercise.newTarget).toBe(NEW_EXERCISE_TARGET)
    expect(SECTIONS.diet.newTarget).toBe(NEW_FOOD_TARGET)
    expect(SECTIONS.cardio.newTarget).toBe(NEW_CARDIO_TARGET)
  })

  it('names each kind, its items and its Add as the week shows them (K123, K124)', () => {
    const words = (k: TrackerType) => [k.label, k.itemLabel, k.itemsLabel, k.addLabel]
    expect(words(SECTIONS.exercise)).toEqual(['Strength', 'Exercise', 'Exercises', 'Add exercise'])
    expect(words(SECTIONS.diet)).toEqual(['Food', 'Food', 'Foods', 'Add food'])
    expect(words(SECTIONS.cardio)).toEqual(['Cardio', 'Cardio', 'Cardio', 'Add cardio'])
    expect(SECTIONS.cardio.settings).toBe('Log time and distance.')
    expect(SECTIONS.diet.settings).toBe('Log yes or no, a traffic light or a count.')
  })

  it('gives cardio no daily target, and the others theirs (K90)', () => {
    expect(SECTIONS.cardio.pickKey).toBeNull()
    expect([SECTIONS.exercise.pickKey, SECTIONS.diet.pickKey]).toEqual(['dailyPick', 'foodPick'])
  })

  it('steps each type through its own cycle, which cycleFor reads', () => {
    expect(TRACKER_TYPES.strength.cycle('squiggles')).toBe(EXERCISE_CYCLE)
    // Cardio is marked like an exercise (K90).
    expect(TRACKER_TYPES.cardio.cycle('squiggles')).toBe(EXERCISE_CYCLE)
    expect(TRACKER_TYPES.strength.cycle('filled')).toBe(EXERCISE_FILLED_CYCLE)
    expect(TRACKER_TYPES.cardio.cycle('filled')).toBe(EXERCISE_FILLED_CYCLE)
    for (const set of MARK_SETS.filter((s) => s !== 'squiggles' && s !== 'filled')) {
      expect(TRACKER_TYPES.strength.cycle(set)).toBe(EXERCISE_KIND_CYCLE)
      expect(TRACKER_TYPES.cardio.cycle(set)).toBe(EXERCISE_KIND_CYCLE)
    }
    // A food's and a habit's marks are the same in every set (K424).
    for (const set of MARK_SETS) {
      expect(TRACKER_TYPES.food.cycle(set)).toBe(YES_CYCLE)
      expect(TRACKER_TYPES.habit.cycle(set)).toBe(YES_CYCLE)
      for (const type of Object.values(TRACKER_TYPES)) {
        expect(cycleFor(type.id, set)).toBe(type.cycle(set))
      }
    }
  })

  it('gives an exercise its chips and a food none', () => {
    const e: Exercise = { id: 'a', name: 'A', sets: 3, reps: 10, weight: 16, target: 3 }
    expect(SECTIONS.exercise.details(e)).toEqual(['3 × 10', '16 kg'])
    expect(SECTIONS.exercise.details(e)).toEqual(exerciseDetails(e))
    expect(SECTIONS.diet.details({ id: 'v', name: 'Veg', target: 5 })).toEqual([])
  })

  it('gives cardio its time, then its distance, either alone, or none (K90)', () => {
    const chips = (c: Omit<Cardio, 'id' | 'name' | 'target'>) =>
      SECTIONS.cardio.details({ id: 'c', name: 'Cycling', target: 2, ...c })
    expect(chips({ duration: 1800, distance: 12.5 })).toEqual(['30 min', '12.5 km'])
    expect(chips({ duration: 5430 })).toEqual(['90 min 30 s'])
    expect(chips({ distance: 5 })).toEqual(['5 km'])
    expect(chips({})).toEqual([])
    const c: Cardio = { id: 'r', name: 'Running', distance: 5, target: 3 }
    expect(SECTIONS.cardio.details(c)).toEqual(cardioDetails(c))
  })

  it('lists the kinds in the registry’s order, and knows one from anything else', () => {
    expect(TRACKER_KINDS).toEqual(Object.keys(EXPECTED.types))
    expect(TRACKER_KINDS.every(isTrackerKind)).toBe(true)
    expect(TRACKER_KINDS).toEqual(['strength', 'cardio', 'food', 'mobility', 'habit'])
    for (const v of ['exercise', 'yoga', 'Mobility', 'toString', '__proto__', '', 1, null]) {
      expect(isTrackerKind(v)).toBe(false)
    }
  })

  it('cleans each kind’s items with its own rules', () => {
    const raw = { id: 'a', name: 'A', reps: 5, duration: 60, distance: 3, target: 9 }
    expect(TRACKER_TYPES.strength.normalise(raw)).toEqual({
      id: 'a',
      name: 'A',
      reps: 5,
      duration: 60,
      target: 7,
    })
    expect(TRACKER_TYPES.cardio.normalise(raw)).toEqual({
      id: 'a',
      name: 'A',
      duration: 60,
      distance: 3,
      target: 7,
    })
    expect(TRACKER_TYPES.food.normalise(raw)).toEqual({ id: 'a', name: 'A', target: 7 })
    expect(TRACKER_TYPES.food.normalise({ id: 1 })).toBeNull()
  })

  it('gives mobility strength’s plan without weight, its marks and a daily target (W8)', () => {
    const m = TRACKER_TYPES.mobility
    expect([m.label, m.itemLabel, m.itemsLabel, m.addLabel]).toEqual([
      'Mobility',
      'Exercise',
      'Exercises',
      'Add exercise',
    ])
    expect(m.settings).toBe('Log sets, reps, steps or hold time, each side, and runs.')
    expect([m.plan, m.weighted]).toEqual(['exercise', false])
    expect([TRACKER_TYPES.strength.plan, TRACKER_TYPES.strength.weighted]).toEqual([
      'exercise',
      true,
    ])
    expect([TRACKER_TYPES.cardio.plan, TRACKER_TYPES.food.plan]).toEqual(['cardio', 'food'])
    expect(m.fields).toEqual(TRACKER_TYPES.strength.fields)
    expect([m.pickKey, m.dailyTarget, m.newTarget]).toEqual([null, 3, 3])
    for (const set of MARK_SETS) expect(m.cycle(set)).toBe(TRACKER_TYPES.strength.cycle(set))
    const hold = { id: 'h', name: 'Hip hold', sets: 2, duration: 45, perSide: true }
    const held = m.normalise({ ...hold, weight: 10, distance: 3, target: 4 })
    expect(held).toEqual({ ...hold, reps: 0, target: 4 })
    expect(m.details(held!)).toEqual(['2 × 45 s each side'])
    const reps = m.normalise({ id: 'c', name: 'Cat-cow', sets: 3, reps: 10, weight: 8 })
    expect(reps).toEqual({ id: 'c', name: 'Cat-cow', sets: 3, reps: 10, target: 3 })
    expect(m.details(reps!)).toEqual(['3 × 10'])
    expect(m.normalise({ id: 1 })).toBeNull()
  })

  it('gives the default items to the exercise and diet trackers only (spec §4)', () => {
    expect(defaultItems('exercise')).toEqual(defaultExercises())
    expect(defaultItems('diet')).toEqual(defaultFoods())
    expect(defaultItems('cardio')).toEqual([])
    expect(defaultItems('xk3j9a2b1c')).toEqual([])
  })

  it('knows a section name from anything else', () => {
    expect(isSection('exercise')).toBe(true)
    expect(isSection('diet')).toBe(true)
    expect(isSection('cardio')).toBe(true)
    // A kind is not a section, and neither is what every object inherits.
    for (const v of [
      'food',
      'strength',
      'toString',
      '__proto__',
      '',
      'Exercise',
      1,
      null,
      undefined,
      {},
    ]) {
      expect(isSection(v)).toBe(false)
    }
  })
})

describe('Steps and Run on an exercise (K238, K239)', () => {
  const e = { id: 'a', name: 'Walking lunges', measure: 'steps' as const, target: 3 }

  it('words steps as steps: with sets, alone and each side', () => {
    expect(exerciseDetails({ ...e, sets: 3, reps: 20 })).toEqual(['3 × 20 steps'])
    expect(exerciseDetails({ ...e, sets: 3, reps: 10, perSide: true })).toEqual([
      '3 × 10 steps each side',
    ])
    expect(exerciseDetails({ ...e, reps: 20 })).toEqual(['20 steps a set'])
    expect(exerciseDetails({ ...e, reps: 10, perSide: true })).toEqual(['10 steps each side'])
    expect(exerciseDetails({ ...e, sets: 2, reps: 0 })).toEqual(['2 sets'])
    expect(exerciseDetails({ ...e, sets: 3, reps: 20, weight: 10 })).toEqual([
      '3 × 20 steps',
      '10 kg',
    ])
  })

  it('gives a run no chip on the week, and only its weight when it has one (K354)', () => {
    const run: Exercise = { id: 'r', name: 'Run', measure: 'run', reps: 0, target: 3 }
    expect(exerciseDetails(run)).toEqual([])
    expect(exerciseDetails({ ...run, weight: 12 })).toEqual(['12 kg'])
    expect(TRACKER_TYPES.mobility.details(run)).toEqual([])
  })

  it('reads an item’s measure: its own, else time with a duration, else reps', () => {
    expect(measureOf({ measure: 'run' })).toBe('run')
    expect(measureOf({ measure: 'steps' })).toBe('steps')
    expect(measureOf({ duration: 30 })).toBe('time')
    expect(measureOf({})).toBe('reps')
  })

  it('offers Reps, Time, Steps and Run, in that order', () => {
    expect(MEASURE_OPTIONS.map((o) => o.label)).toEqual(['Reps', 'Time', 'Steps', 'Run'])
    for (const o of MEASURE_OPTIONS) expect(MEASURE_LABELS[o.value]).toBe(o.label)
  })

  it('says what strength and mobility log', () => {
    expect(TRACKER_TYPES.strength.settings).toBe('Log sets, reps, steps, time, runs and weight.')
  })
})

describe('changedDetails: a changed week’s chips (K287)', () => {
  const PU: Exercise = { id: 'pu', name: 'Push Ups', sets: 2, reps: 12, target: 3 }
  /** Each chip as its visible text, its old and new parts marked: "2 × [12] → <15> from Wed". */
  const drawn = (chips: ReturnType<typeof changedDetails>) =>
    chips.map((c) =>
      typeof c === 'string'
        ? c
        : c.parts
            .map((p) =>
              p.tone === 'old' ? `[${p.text}]` : p.tone === 'new' ? `<${p.text}>` : p.text,
            )
            .join(''),
    )

  it('puts the arrow at the number that changed, then the day', () => {
    expect(drawn(changedDetails('strength', PU, { ...PU, reps: 15 }, 2))).toEqual([
      '2 × [12] → <15> from Wed',
    ])
    const ds: Exercise = {
      id: 'ds',
      name: 'Deep Squats',
      sets: 2,
      duration: 120,
      reps: 0,
      target: 3,
    }
    expect(drawn(changedDetails('mobility', ds, { ...ds, sets: 3 }, 2))).toEqual([
      '[2] → <3> × 2 min from Wed',
    ])
  })

  it('says the change in words for a screen reader, and as plain text for the eye', () => {
    const [chip] = changedDetails('strength', PU, { ...PU, reps: 15 }, 2)
    expect(chip).toMatchObject({ said: '2 × 12, then 2 × 15 from Wednesday' })
    expect(chipText(chip!)).toBe('2 × 12 → 15 from Wed')
    expect(chipText('3 × 12')).toBe('3 × 12')
  })

  it('says "none" for a run’s amount, which has no chip (K354)', () => {
    const run: Exercise = { id: 'r', name: 'Run', measure: 'run', reps: 0, target: 3 }
    expect(drawn(changedDetails('strength', run, { ...run, weight: 8 }, 2))).toEqual([
      '[Bodyweight] → <8 kg> from Wed',
    ])
    expect(drawn(changedDetails('strength', run, { ...PU, id: 'r' }, 2))).toEqual([
      '[None] → <2 × 12> from Wed',
    ])
    expect(drawn(changedDetails('strength', { ...PU, id: 'r' }, run, 2))).toEqual([
      '[2 × 12] → <none> from Wed',
    ])
  })

  it('keeps a chip that didn’t change, and changes the weight’s own chip', () => {
    const sq: Exercise = { id: 'sq', name: 'Squats', sets: 3, reps: 15, weight: 16, target: 3 }
    expect(drawn(changedDetails('strength', sq, { ...sq, weight: 20 }, 4))).toEqual([
      '3 × 15',
      '[16] → <20> kg from Fri',
    ])
    expect(drawn(changedDetails('strength', PU, { ...PU, weight: 16 }, 2))).toEqual([
      '2 × 12',
      '[Bodyweight] → <16 kg> from Wed',
    ])
    expect(drawn(changedDetails('strength', sq, { ...sq, weight: 0 }, 2))).toEqual([
      '3 × 15',
      '[16 kg] → <bodyweight> from Wed',
    ])
  })

  it('shows each side as the words that changed', () => {
    expect(drawn(changedDetails('strength', PU, { ...PU, perSide: true }, 1))).toEqual([
      '2 × [12] → <12 each side> from Tue',
    ])
  })

  it('is the plain chips when only Times a week changed, or nothing did', () => {
    expect(changedDetails('strength', PU, { ...PU, target: 5 }, 2)).toEqual(['2 × 12'])
    expect(changedDetails('strength', PU, PU, 2)).toEqual(['2 × 12'])
  })
})

describe('A plan in words, as Today says it (K502)', () => {
  const words = (e: Partial<Exercise>) =>
    planInWords('strength', { id: 'a', name: 'A', reps: 0, target: 1, ...e })

  it('says sets of reps, one set in the singular', () => {
    expect(words({ sets: 2, reps: 15 })).toEqual(['2 sets of 15'])
    expect(words({ sets: 1, reps: 5 })).toEqual(['1 set of 5'])
    expect(words({ sets: 3, reps: 8, perSide: true })).toEqual(['3 sets of 8 each side'])
    expect(words({ sets: 3, reps: 20, measure: 'steps' })).toEqual(['3 sets of 20 steps'])
  })

  it('says a time in whole words', () => {
    expect(words({ sets: 1, duration: 120 })).toEqual(['1 set of 2 minutes'])
    expect(words({ sets: 2, duration: 45 })).toEqual(['2 sets of 45 seconds'])
    expect(words({ sets: 2, duration: 61 })).toEqual(['2 sets of 1 minute 1 second'])
    expect(words({ duration: 90, perSide: true })).toEqual(['1 minute 30 seconds each side'])
  })

  it('says what there is without sets, and the weight on its own', () => {
    expect(words({ reps: 15 })).toEqual(['15 reps a set'])
    expect(words({ sets: 3 })).toEqual(['3 sets'])
    expect(words({ sets: 5, reps: 5, perSide: true, weight: 12 })).toEqual([
      '5 sets of 5 each side',
      '12 kg',
    ])
    expect(words({ measure: 'run' })).toEqual([])
    expect(words({ measure: 'run', weight: 5 })).toEqual(['5 kg'])
  })

  it('says a cardio session’s time and distance, and a count’s target', () => {
    const run: Cardio = { id: 'c', name: 'C', target: 1, duration: 1800, distance: 5 }
    expect(planInWords('cardio', run)).toEqual(['30 minutes', '5 km'])
    expect(
      planInWords('cardio', { ...run, duration: undefined, distance: undefined } as Cardio),
    ).toEqual([])
    const cups = { id: 'f', name: 'Water', target: 7, measure: 'count', perDay: 5, unit: 'cups' }
    expect(planInWords('food', cups as never)).toEqual(['5 cups a day'])
    expect(planInWords('food', { ...cups, measure: undefined } as never)).toEqual([])
  })
})

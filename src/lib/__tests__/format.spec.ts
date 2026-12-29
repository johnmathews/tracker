import { describe, expect, it } from 'vitest'
import {
  MARKS,
  normaliseCardio,
  normaliseDetails,
  normaliseExercise,
  normaliseFood,
  type Cardio,
  type Exercise,
  type Food,
  type ItemDetails,
} from '@/lib/storage'
import type { Tracker } from '@/lib/trackers'
import {
  CACHE_PREFIX,
  OLD_CACHE_PREFIXES,
  OLD_OUTBOX_PREFIXES,
  OUTBOX_PREFIX,
  normaliseState,
} from '@/stores/sync'

/**
 * K14 as a test: the cache and outbox keys carry a version, and a change to what they store takes
 * the next one. A tab still open on older code shares the browser's storage; it reads a value it
 * doesn't know as empty and writes its copy back, emptying the newer tab's marks. That happened
 * twice (journal 261025-stale-tab, and the solid and hatch drawings of #38).
 *
 * Each row records what one version stores: the marks, the fields an exercise, a cardio item and a
 * food keep, the keys a cache holds, the keys of a cached section, the keys an item's details
 * keep, the keys a cached item's details keep from one holding a week's row and a note, and the
 * keys of a cached tracker. A row may change only before its version ships.
 */
type Format = {
  marks: string[]
  exercise: string[]
  cardio: string[]
  food: string[]
  sections: string[]
  section: string[]
  details: string[]
  cachedItem: string[]
  tracker: string[]
}

const MARK_NAMES = [
  'great',
  'partial',
  'missed',
  'great-solid',
  'partial-solid',
  'missed-solid',
  'great-hatch',
  'partial-hatch',
  'missed-hatch',
]

const FORMATS: Record<string, Format> = {
  'tracker-cache-v3:': {
    marks: [
      'great',
      'partial',
      'missed',
      'great-solid',
      'partial-solid',
      'missed-solid',
      'great-hatch',
      'partial-hatch',
      'missed-hatch',
    ],
    exercise: ['duration', 'id', 'name', 'notes', 'perSide', 'reps', 'sets', 'target', 'weight'],
    cardio: [],
    food: ['id', 'name', 'notes', 'target'],
    sections: ['diet', 'exercise', 'settings'],
    section: ['log', 'plans', 'revs'],
    details: [],
    cachedItem: [],
    tracker: [],
  },
  // Item details (D2): an item's notes leave its plan for its details, one copy for every week.
  'tracker-cache-v4:': {
    marks: MARK_NAMES,
    exercise: ['duration', 'id', 'name', 'perSide', 'reps', 'sets', 'target', 'weight'],
    cardio: [],
    food: ['id', 'name', 'target'],
    sections: ['diet', 'exercise', 'settings'],
    section: ['detailRevs', 'details', 'log', 'plans', 'revs'],
    details: ['fields', 'notes'],
    cachedItem: ['notes'],
    tracker: [],
  },
  // Cardio (K90): a third section, whose items keep a time and a distance.
  'tracker-cache-v5:': {
    marks: MARK_NAMES,
    exercise: ['duration', 'id', 'name', 'perSide', 'reps', 'sets', 'target', 'weight'],
    cardio: ['distance', 'duration', 'id', 'name', 'target'],
    food: ['id', 'name', 'target'],
    sections: ['cardio', 'diet', 'exercise', 'settings'],
    section: ['detailRevs', 'details', 'log', 'plans', 'revs'],
    details: ['fields', 'notes'],
    cachedItem: ['notes'],
    tracker: [],
  },
  // Trackers are the account's own (K123): the cache holds them, and each one's data by its id.
  'tracker-cache-v6:': {
    marks: MARK_NAMES,
    exercise: ['duration', 'id', 'name', 'perSide', 'reps', 'sets', 'target', 'weight'],
    cardio: ['distance', 'duration', 'id', 'name', 'target'],
    food: ['id', 'name', 'target'],
    sections: ['sections', 'settings', 'trackers'],
    section: ['detailRevs', 'details', 'log', 'plans', 'revs'],
    details: ['fields', 'notes'],
    cachedItem: ['notes'],
    tracker: ['dailyTarget', 'endWeek', 'id', 'kind', 'name', 'position', 'rev', 'startWeek'],
  },
  // Details belong to weeks: a cached item's details are its rows by week Monday, `{}` included.
  'tracker-cache-v7:': {
    marks: MARK_NAMES,
    exercise: ['duration', 'id', 'name', 'perSide', 'reps', 'sets', 'target', 'weight'],
    cardio: ['distance', 'duration', 'id', 'name', 'target'],
    food: ['id', 'name', 'target'],
    sections: ['sections', 'settings', 'trackers'],
    section: ['detailRevs', 'details', 'log', 'plans', 'revs'],
    details: ['fields', 'notes'],
    cachedItem: ['2026-10-19'],
    tracker: ['dailyTarget', 'endWeek', 'id', 'kind', 'name', 'position', 'rev', 'startWeek'],
  },
  // Counted sets (K198): a section keeps the sets counted on its days beside its log, and a
  // queued tick may carry `sets`.
  'tracker-cache-v8:': {
    marks: MARK_NAMES,
    exercise: ['duration', 'id', 'name', 'perSide', 'reps', 'sets', 'target', 'weight'],
    cardio: ['distance', 'duration', 'id', 'name', 'target'],
    food: ['id', 'name', 'target'],
    sections: ['sections', 'settings', 'trackers'],
    section: ['counts', 'detailRevs', 'details', 'log', 'plans', 'revs'],
    details: ['fields', 'notes'],
    cachedItem: ['2026-10-19'],
    tracker: ['dailyTarget', 'endWeek', 'id', 'kind', 'name', 'position', 'rev', 'startWeek'],
  },
  // Rest days (K218): a section keeps its rest days beside its log, and the outbox may hold a
  // `rest` write, which an older tab would strip.
  'tracker-cache-v9:': {
    marks: MARK_NAMES,
    exercise: ['duration', 'id', 'name', 'perSide', 'reps', 'sets', 'target', 'weight'],
    cardio: ['distance', 'duration', 'id', 'name', 'target'],
    food: ['id', 'name', 'target'],
    sections: ['sections', 'settings', 'trackers'],
    section: ['counts', 'detailRevs', 'details', 'log', 'plans', 'rest', 'revs'],
    details: ['fields', 'notes'],
    cachedItem: ['2026-10-19'],
    tracker: ['dailyTarget', 'endWeek', 'id', 'kind', 'name', 'position', 'rev', 'startWeek'],
  },
  // Steps and Run (K238, K239): an exercise may keep a `measure`, which an older tab would strip.
  'tracker-cache-v10:': {
    marks: MARK_NAMES,
    exercise: ['duration', 'id', 'measure', 'name', 'perSide', 'reps', 'sets', 'target', 'weight'],
    cardio: ['distance', 'duration', 'id', 'name', 'target'],
    food: ['id', 'name', 'target'],
    sections: ['sections', 'settings', 'trackers'],
    section: ['counts', 'detailRevs', 'details', 'log', 'plans', 'rest', 'revs'],
    details: ['fields', 'notes'],
    cachedItem: ['2026-10-19'],
    tracker: ['dailyTarget', 'endWeek', 'id', 'kind', 'name', 'position', 'rev', 'startWeek'],
  }, // Day values (docs/architecture.md §2): a section keeps its plans' day values beside them, which
  // an older tab would strip, and its next plan write would then clear them on the server.
  'tracker-cache-v11:': {
    marks: MARK_NAMES,
    exercise: ['duration', 'id', 'measure', 'name', 'perSide', 'reps', 'sets', 'target', 'weight'],
    cardio: ['distance', 'duration', 'id', 'name', 'target'],
    food: ['id', 'name', 'target'],
    sections: ['sections', 'settings', 'trackers'],
    section: ['counts', 'days', 'detailRevs', 'details', 'log', 'plans', 'rest', 'revs'],
    details: ['fields', 'notes'],
    cachedItem: ['2026-10-19'],
    tracker: ['dailyTarget', 'endWeek', 'id', 'kind', 'name', 'position', 'rev', 'startWeek'],
  },
  // Measures (K424, K427): a food or a habit may keep a `measure`, with a count's target and unit,
  // which an older tab would strip.
  'tracker-cache-v12:': {
    marks: MARK_NAMES,
    exercise: [
      'duration',
      'group',
      'id',
      'measure',
      'name',
      'perSide',
      'reps',
      'sets',
      'target',
      'weight',
    ],
    cardio: ['distance', 'duration', 'id', 'name', 'target'],
    food: ['id', 'measure', 'name', 'perDay', 'target', 'unit'],
    sections: ['sections', 'settings', 'trackers'],
    section: ['counts', 'days', 'detailRevs', 'details', 'log', 'plans', 'rest', 'revs'],
    details: ['fields', 'notes', 'notesHidden', 'recommendedDays'],
    cachedItem: ['2026-10-19'],
    tracker: [
      'colour',
      'dailyTarget',
      'endWeek',
      'id',
      'kind',
      'name',
      'position',
      'rev',
      'startWeek',
    ],
  },
}

/**
 * The fields a normaliser keeps from an item with every field set, and one it should drop, then
 * from the same item with each of `measures` (K238): the keys any of them keeps.
 */
function keptFields(normalise: (v: unknown) => object | null, measures: string[] = []): string[] {
  // Every key the types have, so a new field that is missing here doesn't compile.
  const full: Record<keyof Exercise | keyof Cardio | keyof Food | 'notes' | 'probe', unknown> = {
    id: 'x',
    name: 'Squats',
    sets: 3,
    reps: 10,
    duration: 30,
    perSide: true,
    weight: 12,
    distance: 5,
    perDay: 5,
    unit: 'cups',
    group: 'Legs',
    measure: undefined,
    target: 3,
    notes: 'a note',
    probe: 'not a field',
  }
  const keys = [full, ...measures.map((measure) => ({ ...full, measure }))].flatMap((item) =>
    Object.keys(normalise(item) ?? {}),
  )
  return [...new Set(keys)].sort()
}

describe('the stored format (K14)', () => {
  const format = FORMATS[CACHE_PREFIX]

  it('has a row for the current cache key', () => {
    expect(format, `add a FORMATS row for ${CACHE_PREFIX}`).toBeDefined()
  })

  it('stores what the row for the current key says; a change takes a new key', () => {
    const everyDetail: Record<keyof ItemDetails | 'probe', unknown> = {
      notes: 'a note',
      fields: { equipment: 'Mat' },
      notesHidden: true,
      recommendedDays: ['mon'],
      probe: 'not a field',
    }
    const details = normaliseDetails(everyDetail)
    const tracker: Record<keyof Tracker | 'probe', unknown> = {
      colour: 'blue',
      position: 0,
      dailyTarget: null,
      startWeek: null,
      endWeek: null,
      id: 'exercise',
      name: 'Strength',
      kind: 'strength',
      rev: 1,
      probe: 'x',
    }
    // An item's details as a week's row and as one document: a format keeps one of the two.
    const item = { '2026-10-19': { notes: 'a week’s note' }, notes: 'a note' }
    // A counted day, so a format that keeps counts shows its key.
    const log = { '2026-10-19': { sq: ['great-solid', null, null, null, null, null, null] } }
    const counts = { '2026-10-19': { sq: [2, 0, 0, 0, 0, 0, 0] } }
    // A rest day, so a format that keeps rest days shows its key (K218).
    const rest = { '2026-10-19': [false, false, true, false, false, false, false] }
    // A week's plan with a day value, so a format that keeps day values shows its key.
    const plans = { '2026-10-19': [{ id: 'sq', name: 'Squats', sets: 3, reps: 5, target: 3 }] }
    const days = { '2026-10-19': { '0': { sq: { reps: 4 } } } }
    const state = normaliseState({
      trackers: [tracker],
      sections: { exercise: { plans, log, counts, rest, days, details: { sq: item } } },
      probe: 'not a key',
    })!
    const now = {
      marks: [...MARKS],
      exercise: keptFields(normaliseExercise, ['steps', 'run']),
      cardio: keptFields(normaliseCardio),
      food: keptFields(normaliseFood, ['light', 'count']),
      sections: Object.keys(state).sort(),
      section: Object.keys(state.sections.exercise!).sort(),
      details: Object.keys(details ?? {}).sort(),
      cachedItem: Object.keys(state.sections.exercise!.details.sq ?? {}).sort(),
      tracker: Object.keys(state.trackers[0]!).sort(),
    }
    expect(
      now,
      `the stored format changed: bump CACHE_PREFIX and OUTBOX_PREFIX (K14), move the old names to the front of OLD_*_PREFIXES, and add a FORMATS row`,
    ).toEqual(format)
  })

  it('moves every earlier name, and the cache and outbox share a version', () => {
    const version = (prefix: string) => prefix.match(/-v(\d+):$/)![1]
    expect(version(OUTBOX_PREFIX)).toBe(version(CACHE_PREFIX))
    const current = Number(version(CACHE_PREFIX))
    const olds = (prefixes: readonly string[]) => prefixes.map((p) => Number(version(p)))
    const expected = Array.from({ length: current - 1 }, (_, i) => current - 1 - i)
    expect(olds(OLD_CACHE_PREFIXES)).toEqual(expected)
    expect(olds(OLD_OUTBOX_PREFIXES)).toEqual(expected)
  })
})

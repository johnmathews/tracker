// A made-up Strength & Mobility tracker: ten rows, three of them with notes, and a few days' counts.
// week-sizing, name-line and sticky-days open it. The names' lengths matter: the tests measure widths.
import type { Page } from '@playwright/test'
import { openApp, type Theme } from './support'

const MONDAY = '2026-10-19'

/** The ten rows. */
const ROWS = [
  { id: 'sp', name: 'kneeling pushups', sets: 1, reps: 1, target: 3 },
  { id: 'ff', name: 'Seated twist', sets: 2, reps: 0, duration: 120, target: 3 },
  { id: 'bx', name: 'Side leg raises', sets: 3, reps: 0, duration: 90, target: 3 },
  { id: 'pp', name: 'Pull Ups', sets: 3, reps: 10, target: 3 },
  { id: 'hg', name: 'Plank', sets: 3, reps: 0, duration: 30, target: 3 },
  { id: 'rn', name: 'Run', measure: 'run', reps: 0, target: 3 },
  { id: 'ds', name: 'Wall Squats', sets: 2, reps: 0, duration: 60, target: 3 },
  { id: 'cd', name: 'Dead Bug Holds', sets: 2, reps: 14, target: 3 },
  { id: 'bc', name: 'Lunge Walks', measure: 'steps', sets: 2, reps: 20, target: 3 },
  { id: 'cs', name: 'Rope swings', sets: 3, reps: 15, perSide: true, weight: 6, target: 2 },
]
const NOTES: Record<string, string> = {
  bx: 'Two seconds at the top',
  cd: 'Keep the lower back on the mat.',
  bc: 'Long & Steady Steps',
}
/** The sets counted on each day from Monday; a run's count is its days of recovery plus one. */
const COUNTS: Record<string, number[]> = {
  ff: [2, 0, 2, 0, 0, 0, 0],
  bx: [3, 2, 0, 3, 0, 0, 0],
  pp: [3, 1, 0, 2, 0, 0, 0],
  hg: [0, 3, 1, 0, 0, 0, 0],
  rn: [1, 0, 1, 1, 0, 0, 0],
  ds: [2, 3, 0, 1, 0, 0, 0],
  bc: [0, 2, 0, 0, 0, 0, 0],
  cs: [0, 1, 0, 2, 0, 0, 0],
}

/** Opens the app on the Strength & Mobility tracker with its ten rows. */
export function openTenRows(page: Page, theme?: Theme): Promise<unknown> {
  return openApp(page, {
    theme,
    seed: (s) => {
      s.trackers[0]!.name = 'Strength & Mobility'
      s.exercise.plans[MONDAY] = ROWS as unknown as (typeof s.exercise.plans)[typeof MONDAY]
      s.exercise.details = Object.fromEntries(
        Object.entries(NOTES).map(([id, notes]) => [id, { [MONDAY]: { notes } }]),
      ) as typeof s.exercise.details
      s.exercise.detailRevs = Object.fromEntries(
        Object.keys(NOTES).map((id) => [id, { [MONDAY]: 1 }]),
      ) as typeof s.exercise.detailRevs
      const sets = Object.fromEntries(ROWS.map((r) => [r.id, r.sets ?? 1]))
      s.exercise.log = {
        [MONDAY]: Object.fromEntries(
          ROWS.map((r) => [
            r.id,
            (COUNTS[r.id] ?? [0, 0, 0, 0, 0, 0, 0]).map((c) =>
              c === 0 ? null : c >= sets[r.id]! ? 'great-solid' : 'partial-solid',
            ),
          ]),
        ),
      } as unknown as typeof s.exercise.log
      Object.assign(s.exercise, { counts: { [MONDAY]: COUNTS } })
    },
  })
}

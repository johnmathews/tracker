// John's Strength & Mobility tracker, week 51, as the mockup 261218-week-rows draws it: ten rows,
// three of them with notes, and the counts he had. week-sizing and name-line open it.
import type { Page } from '@playwright/test'
import { openApp, type Theme } from './support'

const MONDAY = '2026-10-19'

/** John's ten rows (the mockup's), with the notes and counts he had in week 51. */
const ROWS = [
  { id: 'sp', name: 'sideways pushups', sets: 1, reps: 1, target: 3 },
  { id: 'ff', name: 'Forward fold', sets: 2, reps: 0, duration: 180, target: 3 },
  { id: 'bx', name: 'Back extensions', sets: 3, reps: 0, duration: 120, target: 3 },
  { id: 'pp', name: 'Push Ups', sets: 2, reps: 15, target: 3 },
  { id: 'hg', name: 'Hangs', sets: 2, reps: 0, duration: 45, target: 3 },
  { id: 'rn', name: 'Run', measure: 'run', reps: 0, target: 3 },
  { id: 'ds', name: 'Deep Squats', sets: 2, reps: 0, duration: 120, target: 3 },
  { id: 'cd', name: 'Crab Diagonals', sets: 3, reps: 12, target: 3 },
  { id: 'bc', name: 'Bear Crawls', measure: 'steps', sets: 2, reps: 10, target: 3 },
  { id: 'cs', name: 'Club swings', sets: 3, reps: 12, perSide: true, weight: 5, target: 2 },
]
const NOTES: Record<string, string> = {
  bx: '15x head on the chair',
  cd: 'Opposite hand and foot touches.',
  bc: 'Forwards & Backwards',
}
/** The sets counted on each day from Monday; a run's count is its days of recovery plus one. */
const COUNTS: Record<string, number[]> = {
  ff: [2, 2, 0, 0, 0, 0, 0],
  bx: [3, 3, 2, 0, 0, 0, 0],
  pp: [2, 2, 2, 0, 0, 0, 0],
  hg: [2, 2, 0, 0, 0, 0, 0],
  rn: [1, 1, 0, 1, 0, 0, 0],
  ds: [1, 3, 1, 1, 0, 0, 0],
  bc: [0, 0, 2, 0, 0, 0, 0],
  cs: [0, 0, 0, 1, 0, 0, 0],
}

/** Opens the app on the Strength & Mobility tracker with John's ten rows. */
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

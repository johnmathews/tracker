/*
 * The arithmetic of a phone's strip of days (K252): TrackerGrid scrolls its days sideways, a day
 * `col` pixels wide and `shown` days on show, and the store keeps the last day on show. A scroll
 * position is the first day on show times `col`, so the last is `shown - 1` days on.
 */

/**
 * How long after its last scroll event the strip counts as at rest, where the browser has no
 * `scrollend` (iOS Safari): it fires no event once a scroll stops.
 */
export const STRIP_REST_MS = 160

/**
 * The index of the last day on show for a scroll of `left`, rounded to the nearest day and held
 * inside the strip's `count` days. Before the grid is measured (`col` 0) it is the end.
 */
export function lastOnShow(left: number, col: number, shown: number, count: number): number {
  if (col <= 0) return count - 1
  const last = Math.round(left / col) + shown - 1
  return Math.min(count - 1, Math.max(Math.min(shown, count) - 1, last))
}

/** The scroll that puts day `index` at the right edge: 0 for a day among the first on show. */
export function leftFor(index: number, col: number, shown: number): number {
  return Math.max(0, (index - shown + 1) * col)
}

/** Whether the strip is within two screens of days of its start, where it loads more weeks. */
export function nearStart(left: number, col: number, shown: number): boolean {
  return col > 0 && Math.round(left / col) < 2 * shown
}

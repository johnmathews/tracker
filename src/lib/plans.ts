/** Week Monday `YYYY-MM-DD` → that week's items. A week without an entry follows another week's. */
export type Plans<T> = Record<string, T[]>

/** The key `week` reads in a map by week: its own; else the latest earlier; else the earliest. */
function sourceWeek(byWeek: Readonly<Record<string, unknown>>, week: string): string | null {
  // `in`, not Object.hasOwn: Vue tracks `in` on a reactive object, so callers' computeds update.
  if (week in byWeek) return week
  // `YYYY-MM-DD` keys sort chronologically as strings.
  const keys = Object.keys(byWeek).sort()
  return keys.filter((k) => k < week).at(-1) ?? keys[0] ?? null
}

/**
 * The week whose plan `week` shows: its own; else the latest earlier planned week (carry forward);
 * else, for weeks before the first plan, the earliest one. Null when nothing is planned yet.
 */
export function planSource(plans: Plans<unknown>, week: string): string | null {
  return sourceWeek(plans, week)
}

/**
 * The week whose row of an item's details `week` shows (D2), by `planSource`'s rule: its own, a
 * cleared `{}` included; else the latest earlier row; else, for weeks before every row, the
 * earliest one. Null when the item has no rows. As the API's `details_source`.
 */
export function detailsSource(rows: Readonly<Record<string, object>>, week: string): string | null {
  return sourceWeek(rows, week)
}

/** A copy whose items can be edited without touching the week it came from. */
export function copyPlan<T extends object>(items: T[]): T[] {
  return items.map((it) => ({ ...it }))
}

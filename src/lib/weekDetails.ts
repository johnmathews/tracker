import { addDays, dateKey } from '@/lib/dates'
import { detailsSource, type Plans } from '@/lib/plans'
import {
  isoKey,
  realDate,
  type DetailRows,
  type DetailsByItem,
  type DetailsMap,
  type ItemDetails,
  type Log,
} from '@/lib/storage'

/** The Monday `weeks` weeks from `week`'s, by the calendar (a clock change moves no key). */
function weeksFrom(week: string, weeks: number): string {
  const [y, m, d] = week.split('-').map(Number)
  return dateKey(addDays(new Date(y!, m! - 1, d!, 12), weeks * 7))
}

/** The document `week` shows: its source row's, or `{}` when the item has no rows. */
function shownIn(rows: Readonly<DetailRows>, week: string): ItemDetails {
  const source = detailsSource(rows, week)
  return source === null ? {} : rows[source]!
}

/**
 * A copy that shares no object with `doc`, so a pinned row can change on its own. Its keys come in
 * `normaliseDetails`' order, so the sync store's diff reads it as the same text.
 */
function copyOf(doc: ItemDetails): ItemDetails {
  return {
    ...(doc.notes !== undefined ? { notes: doc.notes } : {}),
    ...(doc.fields !== undefined ? { fields: { ...doc.fields } } : {}),
    ...(doc.notesHidden ? { notesHidden: true as const } : {}),
    ...(doc.recommendedDays?.length ? { recommendedDays: [...doc.recommendedDays] } : {}),
  }
}

/**
 * Whether two documents hold the same notes, fields, notes switch (K335) and recommended days
 * (K415), whatever the order of their keys. The days are always in week order.
 */
export function sameDetails(a: ItemDetails, b: ItemDetails): boolean {
  if (a.notes !== b.notes || Boolean(a.notesHidden) !== Boolean(b.notesHidden)) return false
  if (String(a.recommendedDays ?? []) !== String(b.recommendedDays ?? [])) return false
  const fa = Object.entries(a.fields ?? {})
  const fb = b.fields ?? {}
  return fa.length === Object.keys(fb).length && fa.every(([k, v]) => fb[k] === v)
}

/**
 * The rows an edit writes (D4, D5): `doc` at `week`, the week on screen. The later weeks with no
 * row of their own follow it, on `currentWeek` and later. Earlier weeks never change, so an edit
 * pins its neighbours with what they showed:
 *
 * - the week before, on any week, when no row is earlier than `week`: the earliest-row fallback
 *   (`detailsSource`) would otherwise carry the edit to every earlier week;
 * - the week after, on a week before `currentWeek`, when it has no row of its own, so the edit
 *   changes only that week.
 *
 * An item with no rows shows `{}` on every week, so its first edit pins `{}` (a cleared week) before
 * it, and after it on an earlier week. An edit that leaves the week's document as it shows writes
 * nothing. Pure: `rows` doesn't change, and the rows returned share no
 * object with it.
 *
 * These pins are for display until the server answers. They come from this device's rows, which
 * can be stale, so they are never sent as writes of their own: the edit's write asks the server
 * to pin (`pin: true`), and the API's `week_store.put_details` writes the pins by the same rule from its
 * own rows, by the current week this device showed at the edit (K195). The server's pins are the
 * ones that count, and replace these (JOH-9).
 * `week_store.set_details_locked` pins the week before the same way.
 */
export function editWeek(
  rows: Readonly<DetailRows>,
  week: string,
  doc: ItemDetails,
  currentWeek: string,
): DetailRows {
  if (sameDetails(shownIn(rows, week), doc)) return {}
  const out: DetailRows = { [week]: copyOf(doc) }
  if (Object.keys(rows).every((w) => w >= week)) {
    const before = weeksFrom(week, -1)
    out[before] = copyOf(shownIn(rows, before))
  }
  const after = weeksFrom(week, 1)
  if (week < currentWeek && !(after in rows)) out[after] = copyOf(shownIn(rows, after))
  return out
}

/**
 * The Monday of the earliest week with a plan or a mark that is a real date, or null with neither:
 * where a section's details from before they had weeks go (D3), so every week shows them. A file's
 * week keys are checked for shape alone, so a key that isn't a Monday counts as its week's, and one
 * that isn't a real date (`2026-02-30`) doesn't count. The caller falls back to the current week,
 * as the API's migration does. As the API's `first_week`.
 */
export function firstWeek(plans: Plans<unknown>, log: Log): string | null {
  const weeks = [...Object.keys(plans), ...Object.keys(log)].filter((w) => realDate(w)).sort()
  const first = weeks.length ? realDate(weeks[0]!)! : null
  return first && isoKey(addDays(first, -((first.getDay() + 6) % 7)))
}

/** Each item's one document (a version 6 cache, file or state) as its only row, at `week`. */
export function detailsAtWeek(docs: Readonly<DetailsByItem>, week: string): DetailsMap {
  const out: DetailsMap = {}
  for (const [id, doc] of Object.entries(docs)) out[id] = { [week]: copyOf(doc) }
  return out
}

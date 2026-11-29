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

/** A copy that shares no object with `doc`, so a pinned row can change on its own. */
function copyOf(doc: ItemDetails): ItemDetails {
  return {
    ...(doc.notes !== undefined ? { notes: doc.notes } : {}),
    ...(doc.fields !== undefined ? { fields: { ...doc.fields } } : {}),
  }
}

/** Whether two documents hold the same notes and fields, whatever the order of their keys. */
function sameDetails(a: ItemDetails, b: ItemDetails): boolean {
  if (a.notes !== b.notes) return false
  const fa = Object.entries(a.fields ?? {})
  const fb = b.fields ?? {}
  return fa.length === Object.keys(fb).length && fa.every(([k, v]) => fb[k] === v)
}

/**
 * The rows an edit writes (D4, D5): `doc` at `week`, the week on screen. The later weeks with no
 * row of their own follow it; that is the whole rule for `currentWeek` and later. An edit on an
 * earlier week changes only that week, so it also pins its neighbours with what they showed:
 *
 * - the week after, when it has no row of its own;
 * - the week before, when no row is earlier than `week`: the earliest-row fallback (`detailsSource`)
 *   would otherwise carry the edit to every earlier week.
 *
 * An item with no rows pins nothing: there is nothing to keep. An edit that leaves the week's
 * document as it shows writes nothing. Pure: `rows` doesn't change, and the rows returned share no
 * object with it.
 */
export function editWeek(
  rows: Readonly<DetailRows>,
  week: string,
  doc: ItemDetails,
  currentWeek: string,
): DetailRows {
  if (sameDetails(shownIn(rows, week), doc)) return {}
  const out: DetailRows = { [week]: copyOf(doc) }
  const weeks = Object.keys(rows)
  if (weeks.length === 0 || week >= currentWeek) return out
  const after = weeksFrom(week, 1)
  if (!(after in rows)) out[after] = copyOf(shownIn(rows, after))
  if (weeks.every((w) => w >= week)) {
    const before = weeksFrom(week, -1)
    out[before] = copyOf(shownIn(rows, before))
  }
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

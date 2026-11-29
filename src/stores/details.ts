import { ref } from 'vue'
import { defineStore } from 'pinia'
import { usePlannerStore } from '@/stores/planner'
import { detailsSource } from '@/lib/plans'
import { editWeek } from '@/lib/weekDetails'
import {
  MAX_DETAILS_NOTES,
  MAX_FIELD,
  codePoints,
  detailsFit,
  isDetailsId,
  normaliseDetails,
  normaliseText,
  type DetailRows,
  type DetailsByItem,
  type DetailsMap,
  type ItemDetails,
} from '@/lib/storage'
/** Each tracker's details by item id and week, keyed by tracker id. */
export type DetailsByTracker = Record<string, DetailsMap>

/** No tracker's details. */
export function noDetails(): DetailsByTracker {
  return {}
}

/** What `get` returns for a week with no details. Frozen: it is shared. */
const NONE: Readonly<ItemDetails> = Object.freeze({})
/** What `rowsOf` returns for an item with no rows. Frozen: it is shared. */
const NO_ROWS: Readonly<DetailRows> = Object.freeze({})
/** A field key the API keeps (validate.py's FIELD_KEY_RE). */
const FIELD_KEY = /^[a-z][a-z0-9_]{0,31}$/

/** A text's length once trimmed, in code points, as the API counts it. */
function trimmedLength(text: string): number {
  return codePoints(normaliseText(text, Infinity) ?? '')
}

/**
 * Each item's details (D2), its notes and its kind's fields, by week, per tracker id (K123). A week
 * reads its own row, else the latest earlier one, else the earliest (`detailsSource`). An edit
 * writes the week on screen and, on a week before the current one, pins its neighbours so that
 * only that week changes (`editWeek`, D5). A row of `{}` is a week cleared on purpose, and is kept.
 * The sync store fills it through `adopt` and saves it, as it does the plans: a change here is
 * queued as a `details` operation and sent with the revision last seen (docs/architecture.md §7).
 *
 * The setters store the document as the API would (trimmed, blanks left out), so what shows is
 * what is saved. A page that edits as you type keeps its own draft of the text and calls a setter
 * on each change: a trailing space stays in the draft, and a change that normalises to the
 * document the week shows writes nothing.
 */
export const useDetailsStore = defineStore('details', () => {
  const planner = usePlannerStore()
  const docs = ref<DetailsByTracker>(noDetails())

  /** An item's rows by week; none when it has no details in any week. */
  function rowsOf(section: string, id: string): Readonly<DetailRows> {
    // Read the keys first: Vue tracks a read, not Object.hasOwn, so whatever reads an item with no
    // details yet updates when its first details arrive. hasOwn keeps `toString` and the like out.
    const all = docs.value
    const map = all[section]
    if (!Object.hasOwn(all, section) || !map) return NO_ROWS
    const rows = map[id]
    return Object.hasOwn(map, id) ? rows! : NO_ROWS
  }

  /** The details `week` shows of an item; an empty document when it shows none. */
  function get(section: string, id: string, week: string): Readonly<ItemDetails> {
    const rows = rowsOf(section, id)
    const source = detailsSource(rows, week)
    return source === null ? NONE : rows[source]!
  }

  /** An item's notes in markdown for `week`, or '' when it has none. */
  function notesOf(section: string, id: string, week: string): string {
    return get(section, id, week).notes ?? ''
  }

  /** One of an item's fields for `week`, or '' when it is blank. */
  function fieldOf(section: string, id: string, week: string, key: string): string {
    return get(section, id, week).fields?.[key] ?? ''
  }

  /** Each item of a tracker with rows, and the document `week` shows of it (`{}` once cleared). */
  function atWeek(section: string, week: string): DetailsByItem {
    const out: DetailsByItem = {}
    if (!Object.hasOwn(docs.value, section)) return out
    for (const id of Object.keys(docs.value[section]!)) out[id] = get(section, id, week)
    return out
  }

  /** The document `next` makes, normalised, or null when it is over the API's size cap. */
  function make(next: ItemDetails): ItemDetails | null {
    const doc = normaliseDetails(next)!
    return detailsFit(doc) ? doc : null
  }

  /** Store `rows` as the item's, beside the rows it has. */
  function put(section: string, id: string, rows: DetailRows): void {
    if (!Object.keys(rows).length) return
    if (!Object.hasOwn(docs.value, section)) docs.value[section] = {}
    const map = docs.value[section]!
    if (!Object.hasOwn(map, id)) map[id] = {}
    Object.assign(map[id]!, rows)
  }

  /** Write `doc` as what `week` shows of the item, with the pins `editWeek` adds (D5). */
  function edit(section: string, id: string, week: string, doc: ItemDetails): void {
    put(section, id, editWeek(rowsOf(section, id), week, doc, planner.currentWeekKey))
  }

  /**
   * The document an item would have in `week` with `text` as its notes (`id` null: an item not
   * added yet, with no details); null when that can't be saved. An id the details path can't name
   * is refused (`isDetailsId`: one with a slash, `.` or `..`), and `__proto__`, which as a key
   * would set the map's prototype.
   */
  function withNotes(
    section: string,
    id: string | null,
    week: string,
    text: string,
  ): ItemDetails | null {
    if (trimmedLength(text) > MAX_DETAILS_NOTES) return null
    if (id === null) return make({ notes: text })
    return isDetailsId(id) ? make({ ...get(section, id, week), notes: text }) : null
  }

  /**
   * Whether `text` can be an item's notes in `week` (`id` null: an item about to be added): at
   * most MAX_DETAILS_NOTES characters once trimmed, and the document within the API's size cap
   * (32 KB, which 20,000 characters of some scripts pass). A dialog asks before it changes anything.
   */
  function canSetNotes(section: string, id: string | null, week: string, text: string): boolean {
    return withNotes(section, id, week, text) !== null
  }

  /**
   * Set an item's notes in `week`, the week on screen; blank clears them. False, and nothing
   * changes, when they can't be saved (`canSetNotes`).
   */
  function setNotes(section: string, id: string, week: string, text: string): boolean {
    const doc = withNotes(section, id, week, text)
    if (!doc) return false
    edit(section, id, week, doc)
    return true
  }

  /**
   * Set one of an item's fields in `week`, the week on screen; blank clears it. False, and nothing
   * changes, for a key the API wouldn't keep, text over MAX_FIELD characters once trimmed, a
   * document over the size cap, a new field past the API's 32, or an id the details path can't
   * name (`isDetailsId`).
   */
  function setField(section: string, id: string, week: string, key: string, text: string): boolean {
    if (!isDetailsId(id) || !FIELD_KEY.test(key) || trimmedLength(text) > MAX_FIELD) return false
    const current = get(section, id, week)
    const doc = make({ ...current, fields: { ...current.fields, [key]: text } })
    if (!doc) return false
    if (trimmedLength(text) > 0 && doc.fields?.[key] === undefined) return false
    edit(section, id, week, doc)
    return true
  }

  /**
   * A new item's notes and fields, in one write at `week`, the week on screen: it has no rows, so
   * nothing is pinned. False, and nothing changes, on any check `setNotes` or `setField` makes.
   */
  function add(section: string, id: string, week: string, next: ItemDetails): boolean {
    const fields = Object.entries(next.fields ?? {})
    if (!isDetailsId(id) || trimmedLength(next.notes ?? '') > MAX_DETAILS_NOTES) return false
    if (fields.some(([key, text]) => !FIELD_KEY.test(key) || trimmedLength(text) > MAX_FIELD)) {
      return false
    }
    const doc = make(next)
    if (!doc) return false
    if (fields.some(([key, text]) => trimmedLength(text) > 0 && doc.fields?.[key] === undefined)) {
      return false
    }
    edit(section, id, week, doc)
    return true
  }

  /** Replace every tracker's details: from the cache, the server, or another tab. */
  function adopt(next: DetailsByTracker): void {
    docs.value = next
  }

  /**
   * Replace one week's row of an item, e.g. with the server's copy after a conflict. `{}` keeps a
   * cleared row; null takes the row away, and the item with its last one.
   */
  function adoptItem(section: string, id: string, week: string, doc: ItemDetails | null): void {
    if (doc) {
      put(section, id, { [week]: doc })
      return
    }
    const map = Object.hasOwn(docs.value, section) ? docs.value[section]! : null
    if (!map || !Object.hasOwn(map, id)) return
    delete map[id]![week]
    if (!Object.keys(map[id]!).length) delete map[id]
  }

  function clear(): void {
    adopt(noDetails())
  }

  return {
    docs,
    rowsOf,
    get,
    notesOf,
    fieldOf,
    atWeek,
    canSetNotes,
    setNotes,
    setField,
    add,
    adopt,
    adoptItem,
    clear,
  }
})

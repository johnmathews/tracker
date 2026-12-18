import type { TrackerTypeId } from '@/lib/trackerTypes'

/**
 * The item page's sections, shown or hidden and in order, per tracker kind (K66, P29). A setting
 * that syncs with the account (`itemSections`), keyed by kind, not tracker, so every page of a
 * kind shares one. `api/src/tracker_api/item_sections.py` normalises the same way, and
 * `fixtures/item-sections/normalise.json` keeps the two in step.
 */

/** The page's sections: its notes, its type's fields, the week's plan and recent weeks. */
export type SectionKey = 'notes' | 'details' | 'plan' | 'history'

/** The order a page shows them in until it is arranged, every one shown: the plan first (K104). */
export const DEFAULT_ORDER: readonly SectionKey[] = ['plan', 'notes', 'details', 'history']

/**
 * The sections in the left column on a laptop until a page is arranged (K327): the plan, with the
 * rest in the right column.
 */
export const DEFAULT_LEFT: readonly SectionKey[] = ['plan']

/**
 * One type's page: every section once, in the order shown, and those it hides (in the default
 * order, so moving a section never reorders them). `left` lists the sections in the left column
 * on a laptop (K327), in the default order; left out, it is `DEFAULT_LEFT`. Each column reads its
 * sections in `order`'s order, and a phone, with one column, reads `order` itself.
 */
export type Arrangement = { order: SectionKey[]; hidden: SectionKey[]; left?: SectionKey[] }

/** Each type's arrangement by type id. A type left out has the default one. */
export type ItemSections = Partial<Record<TrackerTypeId, Arrangement>>

/**
 * The registry's type ids, in its order. Written out rather than read from trackerTypes.ts, which
 * imports storage.ts, which imports this module: the Record makes TypeScript check every id is
 * here and no other, and itemSections.spec.ts that the order is the registry's.
 */
const TYPE_IDS: Readonly<Record<TrackerTypeId, true>> = {
  strength: true,
  cardio: true,
  food: true,
  mobility: true,
}
export const ITEM_SECTION_TYPES = Object.keys(TYPE_IDS) as readonly TrackerTypeId[]

/** Keys an older tab or file uses for a kind since renamed: `exercise` is `strength` (K123). */
const OLD_KEYS: Readonly<Record<string, TrackerTypeId>> = { exercise: 'strength' }

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isSectionKey(v: unknown): v is SectionKey {
  return typeof v === 'string' && (DEFAULT_ORDER as readonly string[]).includes(v)
}

/** A list's section keys, each once, in the list's order; anything else is passed over. */
function known(v: unknown): SectionKey[] {
  const out: SectionKey[] = []
  if (Array.isArray(v))
    for (const key of v) if (isSectionKey(key) && !out.includes(key)) out.push(key)
  return out
}

/**
 * One type's arrangement: known keys once each, the missing ones after them in the default order;
 * `hidden` a subset of the keys, in the default order. Anything unusable reads as the default.
 */
export function normaliseArrangement(v: unknown): Arrangement {
  const raw = isRecord(v) ? v : {}
  const order = known(raw.order)
  order.push(...DEFAULT_ORDER.filter((k) => !order.includes(k)))
  const hidden = known(raw.hidden)
  const out: Arrangement = { order, hidden: DEFAULT_ORDER.filter((k) => hidden.includes(k)) }
  // The columns only when they are not the default (K327).
  if (Array.isArray(raw.left)) {
    const left = known(raw.left)
    const inOrder = DEFAULT_ORDER.filter((k) => left.includes(k))
    if (!sameKeys(inOrder, DEFAULT_LEFT)) out.left = inOrder
  }
  return out
}

function sameKeys(a: readonly SectionKey[], b: readonly SectionKey[]): boolean {
  return a.length === b.length && a.every((k, i) => k === b[i])
}

function isDefault(a: Arrangement): boolean {
  return (
    a.hidden.length === 0 && a.left === undefined && a.order.every((k, i) => k === DEFAULT_ORDER[i])
  )
}

/** The arrangement stored for `type`: under its own key, else under its old one. */
function rawFor(v: Record<string, unknown>, type: TrackerTypeId): unknown {
  if (Object.hasOwn(v, type)) return v[type]
  const old = Object.keys(OLD_KEYS).find((k) => OLD_KEYS[k] === type && Object.hasOwn(v, k))
  return old === undefined ? undefined : v[old]
}

/**
 * Each type's arrangement, in the registry's order, leaving out a type with the default one. An
 * old key reads as its kind's id, and the kind's own key wins over it. A type the registry doesn't
 * have is dropped, so a value from a newer version still reads; anything that isn't an object
 * reads as `{}`.
 */
export function normaliseItemSections(v: unknown): ItemSections {
  const out: ItemSections = {}
  if (!isRecord(v)) return out
  for (const type of ITEM_SECTION_TYPES) {
    const raw = rawFor(v, type)
    if (raw === undefined) continue
    const a = normaliseArrangement(raw)
    if (!isDefault(a)) out[type] = a
  }
  return out
}

/** A type's arrangement, as a copy the caller may change: the default when it has none. */
export function arrangementOf(sections: ItemSections, type: TrackerTypeId): Arrangement {
  const a = sections[type]
  return a ? copy(a) : normaliseArrangement(null)
}

/** A copy of `a` the caller may change. */
function copy(a: Arrangement): Arrangement {
  return { ...a, order: [...a.order], hidden: [...a.hidden], ...(a.left && { left: [...a.left] }) }
}

/** The arrangement with `key` shown or hidden. */
export function showSection(a: Arrangement, key: SectionKey, shown: boolean): Arrangement {
  const hidden = shown ? a.hidden.filter((k) => k !== key) : [...a.hidden, key]
  return normaliseArrangement({ ...a, hidden })
}

/** The two columns of a laptop (K327): each one's sections, in the order's order. */
export function columnsOf(a: Arrangement): { left: SectionKey[]; right: SectionKey[] } {
  const left = a.left ?? DEFAULT_LEFT
  return {
    left: a.order.filter((k) => left.includes(k)),
    right: a.order.filter((k) => !left.includes(k)),
  }
}

/** A column of the page (K327): `left` or `right` on a laptop, `one` folded (the whole order). */
export type SectionColumn = 'left' | 'right' | 'one'

/**
 * The arrangement with `key` at `index` of `column`, counted among that column's other sections
 * (K334): a dropped or carried tile's place. In the order, it goes before the section it lands
 * on, or after the column's last; in an empty column it keeps its place in the order. `one` is the
 * folded page's single column, the order itself, and leaves the columns as they were. Back where
 * the columns were the default, they are stored as none.
 */
export function placeSection(
  a: Arrangement,
  key: SectionKey,
  column: SectionColumn,
  index: number,
): Arrangement {
  const order = a.order.filter((k) => k !== key)
  if (column === 'one') {
    order.splice(Math.max(0, Math.min(index, order.length)), 0, key)
    return normaliseArrangement({ ...a, order })
  }
  const { left, right } = columnsOf(a)
  const others = (column === 'left' ? left : right).filter((k) => k !== key)
  const at = Math.max(0, Math.min(index, others.length))
  const before = others[at]
  const last = others.at(-1)
  if (before !== undefined) order.splice(order.indexOf(before), 0, key)
  else if (last !== undefined) order.splice(order.indexOf(last) + 1, 0, key)
  else order.splice(Math.min(a.order.indexOf(key), order.length), 0, key)
  const nextLeft = left.filter((k) => k !== key)
  if (column === 'left') nextLeft.push(key)
  return normaliseArrangement({ order, hidden: a.hidden, left: nextLeft })
}

/** Which way a key moves a carried tile (K334). */
export type SectionStep = 'up' | 'down' | 'left' | 'right'

/**
 * The arrangement with `key` a step on (K334), or null where it can't go. Up and down move it a
 * place in its column, or folded (`twoColumns` false) in the whole order. Left and right move it
 * to that column at the same place, or its end; folded they do nothing.
 */
export function stepSection(
  a: Arrangement,
  key: SectionKey,
  step: SectionStep,
  twoColumns: boolean,
): Arrangement | null {
  if (!twoColumns) {
    if (step === 'left' || step === 'right') return null
    const i = a.order.indexOf(key) + (step === 'up' ? -1 : 1)
    return i < 0 || i >= a.order.length ? null : placeSection(a, key, 'one', i)
  }
  const { left, right } = columnsOf(a)
  const side = left.includes(key) ? 'left' : 'right'
  const column = side === 'left' ? left : right
  const i = column.indexOf(key)
  if (step === 'up' || step === 'down') {
    const j = i + (step === 'up' ? -1 : 1)
    return j < 0 || j >= column.length ? null : placeSection(a, key, side, j)
  }
  if (step === side) return null
  const other = step === 'left' ? left : right
  return placeSection(a, key, step, Math.min(i, other.length))
}

/** Whether two arrangements draw the same page: the same order, hidden and columns. */
export function sameArrangement(a: Arrangement, b: Arrangement): boolean {
  const x = normaliseArrangement(a)
  const y = normaliseArrangement(b)
  return (
    sameKeys(x.order, y.order) &&
    sameKeys(x.hidden, y.hidden) &&
    sameKeys(x.left ?? DEFAULT_LEFT, y.left ?? DEFAULT_LEFT)
  )
}

/** The sections a page shows, in order. */
export function shownSections(a: Arrangement): SectionKey[] {
  return a.order.filter((k) => !a.hidden.includes(k))
}

/** The setting with `type`'s arrangement replaced; a default one is left out. */
export function withArrangement(
  sections: ItemSections,
  type: TrackerTypeId,
  a: Arrangement,
): ItemSections {
  return normaliseItemSections({ ...sections, [type]: a })
}

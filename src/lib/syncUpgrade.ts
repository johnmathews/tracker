import { isDetailsId, isRecord, parseJson, readKey, removeKey, writeKey } from '@/lib/storage'
import { detailsSource } from '@/lib/plans'
import { firstWeek } from '@/lib/weekDetails'
import { isTrackerId } from '@/lib/trackers'
import {
  OLD_CACHE_PREFIXES,
  OLD_OUTBOX_PREFIXES,
  versionOf,
  SINCE,
  type SyncState,
  clone,
  readState,
  normaliseState,
  legacyState,
} from '@/lib/syncFormat'
import { type Op, type Queued, opKey, upgradeQueued, datedQueued, isQueued } from '@/lib/syncOps'
import type { Outbox } from '@/lib/outbox'

type Keys = {
  /** Whose cache and outbox. */
  name: string
  /** The current week. */
  week: string
  /** Where today's version keeps the cache. */
  cacheKey: string
  outbox: Outbox
}

/**
 * Bring this user's cache and outbox over from the old names, once per sign-in, newest first. A
 * cache under a newer name wins; queued writes from all of them are kept, the newer for the same
 * cell. The old keys go, so an old tab still open finds nothing of this tab's to overwrite.
 *
 * A `-v9` cache is this format without Steps and Run (K238, K239), a `-v8` one without rest days
 * (K218) too, and a `-v7` one without counted sets (K198) as well: each moves as it is, reading
 * as none. A `-v6` cache holds the trackers already;
 * every older one holds the first three under fixed keys, and moves as their sections
 * (`legacyState`). Every old outbox's operations name those trackers' ids already, so they move
 * as they are and are sent as they were queued: offline changes made on older code still reach
 * the server.
 *
 * No cache before `-v7` has details by week. A `-v6`, `-v5` or `-v4` one holds one document per item:
 * each moves to its tracker's first week with a plan or a mark, or to the current week with
 * neither (D3), so every week shows it, as the API's migration places the same document. A
 * details write their outboxes queued has no week. It moves to the current week, the one the
 * older code's write changed on screen. A lifted one moves to its tracker's first week, where
 * the server keeps migration 7's copy of the note.
 *
 * Every older cache is from before item details, so its plan notes lift into details (D3). The
 * server lifted the same notes from its own plans (migration 7), so they are not sent, except in
 * a section whose plan writes were still queued: a note there may not have reached the server.
 * Those go as lifted writes, at the tracker's first week, which replace the migration's copy
 * (rev 1) of the old note. An item in a queued week's plan with no note in the cache gets a
 * cleared row there and sends it, since its note may have been cleared offline. A note changed
 * on the server since (rev 2 on) is a conflict, which brings the server's copy in. An id the
 * details path can't name (`isDetailsId`) queues nothing.
 */
export function moveOldKeys({ name, week, cacheKey, outbox }: Keys): void {
  let old: SyncState | null = null
  for (const prefix of OLD_CACHE_PREFIXES) {
    const oldCache = readKey(prefix + name)
    if (oldCache === null) continue
    const version = versionOf(prefix)
    const lift = version < SINCE.details
    const raw = parseJson(oldCache)
    // `-v11` is this format without measures (K427), `-v10` without day values too, `-v9` without Steps and Run too, `-v8` without
    // rest days and `-v7` without counts too, which read as none; `-v6` has no weeks on details.
    const state =
      version >= SINCE.weeks
        ? readState(raw)
        : version >= SINCE.trackers
          ? readState(raw, { week })
          : legacyState(raw, week, lift)
    if (state && readKey(cacheKey) === null) {
      writeKey(cacheKey, state)
      if (lift) old = state
    }
    removeKey(prefix + name)
  }
  const cache = normaliseState(parseJson(readKey(cacheKey)))
  const weekOf = (op: Record<string, unknown>): string => {
    const id = op.section
    const kept =
      op.lifted === true && isTrackerId(id) && cache && Object.hasOwn(cache.sections, id)
        ? cache.sections[id]!
        : null
    return (kept && firstWeek(kept.plans, kept.log)) ?? week
  }
  const unsent = new Map<string, Set<string>>()
  const undated: Extract<Op, { kind: 'details' }>[] = []
  for (const prefix of OLD_OUTBOX_PREFIXES) {
    const version = versionOf(prefix)
    const oldOps = parseJson(readKey(prefix + name))
    if (Array.isArray(oldOps)) {
      const queued = outbox.read()
      const keys = new Set(queued.map(opKey))
      const moved: Queued[] = []
      for (const raw of oldOps.map(upgradeQueued)) {
        const dated = datedQueued(raw, weekOf)
        // A plan write from before day values (K290) or measures (K427) leaves the server's.
        const op =
          isRecord(dated) && dated.kind === 'plan'
            ? {
                ...dated,
                ...(version < SINCE.days ? { keepDays: true } : {}),
                ...(version < SINCE.measures ? { keepMeasure: true } : {}),
              }
            : dated
        if (!isQueued(op)) continue
        moved.push(op)
        if (op !== raw && op.kind === 'details') undated.push(op)
      }
      for (const op of moved) {
        if (op.kind !== 'plan' || version >= SINCE.details) continue
        unsent.set(op.section, (unsent.get(op.section) ?? new Set()).add(op.week))
      }
      outbox.write([...moved.filter((op) => !keys.has(opKey(op))), ...queued])
    }
    removeKey(prefix + name)
  }
  if (old) queueLifted(old, unsent, { week, cacheKey, outbox })
  if (undated.length) giveRows(undated, cacheKey)
}

/**
 * Give each details write moved from an outbox before weeks a row of its own at its week in the
 * cache, holding what that week shows (`{}` for an item with none): that row is what it sends,
 * and the document the older code would have sent. Without it, a write for the current week
 * would find no row there and send nothing, and the edit would be lost.
 */
function giveRows(ops: Extract<Op, { kind: 'details' }>[], cacheKey: string): void {
  const state = normaliseState(parseJson(readKey(cacheKey)))
  if (!state) return
  let changed = false
  for (const { section, item, week } of ops) {
    if (!Object.hasOwn(state.sections, section)) continue
    const map = state.sections[section]!.details
    if (!Object.hasOwn(map, item)) map[item] = {}
    const rows = map[item]!
    if (Object.hasOwn(rows, week)) continue
    const source = detailsSource(rows, week)
    rows[week] = source === null ? {} : clone(rows[source]!)
    changed = true
  }
  if (changed) writeKey(cacheKey, state)
}

/**
 * Queue the lifted notes of a cache from before item details (`old`) for each section whose plan
 * writes were still queued (`unsent`), at the tracker's first week (`moveOldKeys`).
 */
function queueLifted(
  old: SyncState,
  unsent: Map<string, Set<string>>,
  { week, cacheKey, outbox }: Omit<Keys, 'name'>,
): void {
  const items = new Map<string, Op>()
  for (const [section, weeks] of unsent) {
    const kept = old.sections[section]
    if (!kept) continue
    // Where `sectionState` put the section's lifted notes.
    const first = firstWeek(kept.plans, kept.log) ?? week
    const ids = [
      ...Object.keys(kept.details),
      ...[...weeks].flatMap((w) => (kept.plans[w] ?? []).map((it) => it.id)),
    ]
    for (const item of ids) {
      if (!isDetailsId(item)) continue
      if (!Object.hasOwn(kept.details, item)) kept.details[item] = { [first]: {} }
      items.set(`${section}/${item}`, {
        kind: 'details',
        section,
        item,
        week: first,
        lifted: true,
      })
    }
  }
  if (!items.size) return
  writeKey(cacheKey, old)
  outbox.enqueue([...items.values()])
}

/**
 * The order of a tracker's rows, and its groups (K276 to K280).
 *
 * A week's plan is a list of items in the order the week shows them. An exercise may carry a
 * `group`, a name such as "Push Ups" (K277): items that share one (by `groupKey`, so case aside)
 * sit together as one block, where the group's first item is, in plan order. Everything here works
 * on that list and returns a new one; it never changes the items it is given, and an item whose
 * group changes is a copy. The trackers store saves the list as the week's plan (`arrange`).
 *
 * Moving a row (K276) is a `Drop`: a block (an item on its own, or a whole group) to another place
 * among the blocks, an item of a group to another place in it, an item out of its group, or an
 * item onto another row, which groups them (K280). `resolveDrop` reads a drop from where a row was
 * let go, and `stepDrop` from an arrow key.
 */

/** What arranging reads of a plan item: its id and name, and its group if it has one. */
export type Arranged = { id: string; name: string; group?: string }

/** The longest group name (K277). */
export const MAX_GROUP_NAME = 40

/** A stored or typed group name, trimmed: 1 to 40 characters, else none. */
export function normaliseGroup(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  const name = v.trim()
  // Code points, as the API counts them (len in Python), so an emoji is one character.
  const length = [...name].length
  return length >= 1 && length <= MAX_GROUP_NAME ? name : undefined
}

/** Which group a name is: names that differ only in case are one group. */
export function groupKey(name: string): string {
  return name.trim().toLowerCase()
}

/** An item on its own, by its row key (`i:` and its id). */
export type ItemBlock<T> = { kind: 'item'; key: string; item: T }
/** A group: its key (`g:` and `groupKey`), its name as its first item spells it, its items. */
export type GroupBlock<T> = { kind: 'group'; key: string; name: string; members: T[] }
export type Block<T> = ItemBlock<T> | GroupBlock<T>

/** An item's row key: `i:` and its id. */
export const itemRow = (id: string): string => `i:${id}`
/** A group's row key: `g:` and its `groupKey`. */
export const groupRow = (name: string): string => `g:${groupKey(name)}`

/**
 * The plan as blocks: each item on its own, or with the others of its group, the group where its
 * first item is. An item's group is read as stored; an empty one is none.
 */
export function blocksOf<T extends Arranged>(items: readonly T[]): Block<T>[] {
  const out: Block<T>[] = []
  const groups = new Map<string, GroupBlock<T>>()
  for (const item of items) {
    const name = item.group?.trim()
    if (!name) {
      out.push({ kind: 'item', key: itemRow(item.id), item })
      continue
    }
    const key = groupRow(name)
    const found = groups.get(key)
    if (found) {
      found.members.push(item)
      continue
    }
    const block: GroupBlock<T> = { kind: 'group', key, name, members: [item] }
    groups.set(key, block)
    out.push(block)
  }
  return out
}

/** The blocks back as a plan: each group's items together, in their order. */
export function flatten<T>(blocks: readonly Block<T>[]): T[] {
  return blocks.flatMap((b) => (b.kind === 'item' ? [b.item] : b.members))
}

/**
 * One row of the grid: an item on its own, a group's heading, or an item of an open group (K279).
 * A folded group is its heading alone (K277).
 */
export type Row<T> =
  | { kind: 'item'; key: string; item: T }
  | { kind: 'group'; key: string; group: GroupBlock<T>; open: boolean }
  | { kind: 'member'; key: string; item: T; group: GroupBlock<T> }

/** The grid's rows, in order: an open group's heading, then its items. */
export function rowsOf<T extends Arranged>(
  blocks: readonly Block<T>[],
  isOpen: (key: string) => boolean,
): Row<T>[] {
  return blocks.flatMap((b): Row<T>[] => {
    if (b.kind === 'item') return [b]
    const open = isOpen(b.key)
    const head: Row<T> = { kind: 'group', key: b.key, group: b, open }
    if (!open) return [head]
    return [
      head,
      ...b.members.map((item) => ({
        kind: 'member' as const,
        key: itemRow(item.id),
        item,
        group: b,
      })),
    ]
  })
}

/** A copy of the item in `name`'s group, or in none. */
function withGroup<T extends Arranged>(item: T, name: string | undefined): T {
  const { group: _old, ...rest } = item
  return (name ? { ...rest, group: name } : rest) as T
}

/** Where an item is: its block's index, and its group, if it is in one. */
function locate<T extends Arranged>(blocks: readonly Block<T>[], id: string) {
  for (const [at, b] of blocks.entries()) {
    if (b.kind === 'item' && b.item.id === id) return { at, group: null, item: b.item }
    if (b.kind === 'group') {
      const item = b.members.find((m) => m.id === id)
      if (item) return { at, group: b, item }
    }
  }
  return null
}

/** A block to `to`, an index among the other blocks. */
export function moveBlock<T extends Arranged>(items: readonly T[], key: string, to: number): T[] {
  const blocks = blocksOf(items)
  const from = blocks.findIndex((b) => b.key === key)
  if (from < 0) return [...items]
  const [block] = blocks.splice(from, 1)
  blocks.splice(Math.max(0, Math.min(blocks.length, to)), 0, block!)
  return flatten(blocks)
}

/** An item of a group to `to`, an index among the group's other items. */
export function moveMember<T extends Arranged>(items: readonly T[], id: string, to: number): T[] {
  const blocks = blocksOf(items)
  const found = locate(blocks, id)
  if (!found?.group) return [...items]
  const members = found.group.members
  members.splice(members.indexOf(found.item), 1)
  members.splice(Math.max(0, Math.min(members.length, to)), 0, found.item)
  return flatten(blocks)
}

/**
 * An item out of its group, on its own before block `to` of the plan as it stands (the end for
 * the number of blocks or more). A group left with no items goes.
 */
export function leaveGroup<T extends Arranged>(items: readonly T[], id: string, to: number): T[] {
  const blocks = blocksOf(items)
  const found = locate(blocks, id)
  if (!found?.group) return [...items]
  const alone: ItemBlock<T> = {
    kind: 'item',
    key: itemRow(id),
    item: withGroup(found.item, undefined),
  }
  const out: Block<T>[] = []
  blocks.forEach((b, i) => {
    if (i === to) out.push(alone)
    if (b !== found.group) return out.push(b)
    const left = b.members.filter((m) => m.id !== id)
    if (left.length) out.push({ ...b, members: left })
  })
  if (to >= blocks.length) out.push(alone)
  return flatten(out)
}

/** The item taken out of the plan: the blocks left, and where it was among them. */
function takeOut<T extends Arranged>(items: readonly T[], id: string) {
  const blocks = blocksOf(items)
  const found = locate(blocks, id)
  if (!found) return null
  let at = found.at
  if (!found.group) blocks.splice(at, 1)
  else {
    found.group.members.splice(found.group.members.indexOf(found.item), 1)
    // Out of a group, it lands after it; where the group was when it was the last item in it.
    if (found.group.members.length) at += 1
    else blocks.splice(at, 1)
  }
  return { blocks, at, item: found.item, from: found.group }
}

/**
 * The item into the group called `name` (K280): at the top of it when the plan has the group, or a
 * new group of its own where it stands. An item already there stays where it is.
 */
export function joinGroup<T extends Arranged>(items: readonly T[], id: string, name: string): T[] {
  const group = normaliseGroup(name)
  if (!group) return clearGroup(items, id)
  const key = groupRow(group)
  const out = takeOut(items, id)
  if (!out) return [...items]
  if (out.from?.key === key) return [...items]
  const target = out.blocks.find((b): b is GroupBlock<T> => b.kind === 'group' && b.key === key)
  if (target) target.members.unshift(withGroup(out.item, target.name))
  else
    out.blocks.splice(out.at, 0, {
      kind: 'group',
      key,
      name: group,
      members: [withGroup(out.item, group)],
    })
  return flatten(out.blocks)
}

/** The item out of its group, just after it (or where it was, if it was the group's last). */
export function clearGroup<T extends Arranged>(items: readonly T[], id: string): T[] {
  const out = takeOut(items, id)
  if (!out?.from) return [...items]
  out.blocks.splice(out.at, 0, {
    kind: 'item',
    key: itemRow(id),
    item: withGroup(out.item, undefined),
  })
  return flatten(out.blocks)
}

/**
 * The group with row key `key` renamed (K282): every item of it takes the new name, trimmed and
 * cut to 40 characters (code points). A name another group has (case aside) makes the two one, as
 * choosing that group in the Group field does (K280): spelled as that group is, the renamed group's
 * items at the top of it, where it stands. An empty name, or one the group has already, changes
 * nothing.
 */
export function renameGroup<T extends Arranged>(
  items: readonly T[],
  key: string,
  name: string,
): T[] {
  const group = normaliseGroup(groupNameFrom(name))
  const blocks = blocksOf(items)
  const at = blocks.findIndex((b) => b.kind === 'group' && b.key === key)
  if (!group || at < 0) return [...items]
  const block = blocks[at] as GroupBlock<T>
  const to = groupRow(group)
  const other =
    to === key
      ? undefined
      : blocks.find((b): b is GroupBlock<T> => b.kind === 'group' && b.key === to)
  if (other) {
    blocks.splice(at, 1)
    other.members.unshift(...block.members.map((m) => withGroup(m, other.name)))
  } else {
    blocks[at] = {
      ...block,
      key: to,
      name: group,
      members: block.members.map((m) => withGroup(m, group)),
    }
  }
  return flatten(blocks)
}

/** A group's name from an item's name: the first 40 characters (code points), trimmed. */
export function groupNameFrom(name: string): string {
  return [...name.trim()].slice(0, MAX_GROUP_NAME).join('').trim()
}

/**
 * `name` for a new group, or with the next free number after it ("Squats 2") when a group of the
 * plan has it: two groups of one name are one group, wherever each stands.
 */
function freeGroupName<T extends Arranged>(blocks: readonly Block<T>[], name: string): string {
  const taken = new Set(blocks.map((b) => b.key))
  let free = name
  for (let n = 2; name && taken.has(groupRow(free)); n++) {
    const end = ` ${n}`
    free =
      [...name]
        .slice(0, MAX_GROUP_NAME - end.length)
        .join('')
        .trim() + end
  }
  return free
}

/**
 * The item dropped onto another row (K280): onto an item on its own, the two make a group named
 * after it, the dropped one first, where it stands ("Group with Deep Squats"); onto a group's
 * heading or one of its items, it joins that group at the top.
 */
export function groupWith<T extends Arranged>(
  items: readonly T[],
  id: string,
  target: string,
): T[] {
  const blocks = blocksOf(items)
  const group = blocks.find(
    (b): b is GroupBlock<T> =>
      b.kind === 'group' && (b.key === target || b.members.some((m) => itemRow(m.id) === target)),
  )
  if (group) return joinGroup(items, id, group.name)
  const onto = blocks.find((b): b is ItemBlock<T> => b.key === target)
  if (!onto || onto.item.id === id) return [...items]
  const name = freeGroupName(blocks, groupNameFrom(onto.item.name))
  if (!name) return [...items]
  const out = takeOut(items, id)!
  const at = out.blocks.findIndex((b) => b.key === target)
  out.blocks.splice(at, 1, {
    kind: 'group',
    key: groupRow(name),
    name,
    members: [withGroup(out.item, name), withGroup(onto.item, name)],
  })
  return flatten(out.blocks)
}

/**
 * A move of a row (K276, K280): a block among the blocks, an item within its group, an item out of
 * its group (before block `to` of the plan as it stands), or an item onto another row.
 */
export type Drop =
  | { kind: 'none' }
  | { kind: 'block'; key: string; to: number }
  | { kind: 'member'; id: string; to: number }
  | { kind: 'leave'; id: string; to: number }
  | { kind: 'onto'; id: string; target: string }

export const NO_DROP: Drop = { kind: 'none' }

/** The plan after a drop. */
export function applyDrop<T extends Arranged>(items: readonly T[], drop: Drop): T[] {
  switch (drop.kind) {
    case 'block':
      return moveBlock(items, drop.key, drop.to)
    case 'member':
      return moveMember(items, drop.id, drop.to)
    case 'leave':
      return leaveGroup(items, drop.id, drop.to)
    case 'onto':
      return groupWith(items, drop.id, drop.target)
    default:
      return [...items]
  }
}

/** A row as the grid draws it: its key, kind and group, and its top and height in pixels. */
export type Placed = {
  key: string
  kind: Row<unknown>['kind']
  /** The row's group's key: a heading's own, a member's group's; none for an item on its own. */
  group: string | null
  top: number
  height: number
}

const mid = (r: { top: number; height: number }): number => r.top + r.height / 2

/** The rows a row carries: a group's heading takes its items with it (K276). */
export function carriedRows(rows: readonly Placed[], key: string): Placed[] {
  const row = rows.find((r) => r.key === key)
  if (!row) return []
  if (row.kind !== 'group') return [row]
  return rows.filter((r) => r.group === row.group)
}

/** The blocks of the rows as spans: a group's heading and its open items together. */
function spans(rows: readonly Placed[]): { key: string; top: number; height: number }[] {
  const out: { key: string; top: number; height: number }[] = []
  for (const r of rows) {
    const last = out.at(-1)
    if (r.kind === 'member' && last && r.group !== null && last.key === r.group) {
      last.height = r.top + r.height - last.top
    } else out.push({ key: r.kind === 'group' ? r.group! : r.key, top: r.top, height: r.height })
  }
  return out
}

/**
 * Where a row let go lands (K276, K378). `rows` are the grid's rows where they stood when the drag
 * began, and `centre` is the carried row's middle now. A block lands among the blocks: it passes
 * one as its leading edge reaches that one's middle, half a row's travel for rows of one height. An
 * item of a group stays in it, placed the same way, until its top passes the heading's middle or
 * its middle passes the group's end; then it leaves the group. Up and down never groups anything:
 * `groupDrop` does, for a row slid to the right.
 */
export function resolveDrop(rows: readonly Placed[], key: string, centre: number): Drop {
  const row = rows.find((r) => r.key === key)
  if (!row) return NO_DROP
  const carried = carriedRows(rows, key)
  const half = carried.reduce((sum, r) => sum + r.height, 0) / 2
  const [top, bottom] = [centre - half, centre + half]
  /** How many of `list` the row at `at` has before it now. */
  const before = (list: readonly { top: number; height: number }[], at: number): number =>
    list.filter((r, i) => i !== at && mid(r) < (i < at ? top : bottom)).length
  const blocks = spans(rows)
  if (row.kind !== 'member') {
    const own = row.kind === 'group' ? row.group! : key
    const at = blocks.findIndex((b) => b.key === own)
    return { kind: 'block', key: own, to: before(blocks, at) }
  }
  const id = key.slice(2)
  const head = rows.find((r) => r.kind === 'group' && r.group === row.group)!
  const at = blocks.findIndex((b) => b.key === row.group)
  const span = blocks[at]!
  if (top < mid(head)) {
    return { kind: 'leave', id, to: blocks.filter((b, i) => i < at && mid(b) < top).length }
  }
  // Below the group the row beneath has moved up by this one's height already: its middle counts.
  if (centre > span.top + span.height) {
    return { kind: 'leave', id, to: blocks.filter((b) => mid(b) < centre).length }
  }
  const members = rows.filter((r) => r.kind === 'member' && r.group === row.group)
  return { kind: 'member', id, to: before(members, members.indexOf(row)) }
}

/**
 * The drop a row slid to the right makes (K378): onto the block just above the place `move` gives
 * it, or the one below at the top of the plan, so it groups with that item or joins that group. A
 * group never groups, nor does an item still inside its own group, nor one just past its end, which
 * goes back in by moving up: their `move` stands.
 */
export function groupDrop<T extends Arranged>(items: readonly T[], move: Drop): Drop {
  if (move.kind !== 'leave' && move.kind !== 'block') return move
  const key = move.kind === 'leave' ? itemRow(move.id) : move.key
  const blocks = blocksOf(applyDrop(items, move))
  const at = blocks.findIndex((b) => b.key === key)
  if (blocks[at]?.kind !== 'item') return move
  const target = blocks[at - 1] ?? blocks[at + 1]
  const id = key.slice(2)
  const own = groupOf(items, id)
  if (!target || (own !== undefined && target.key === groupRow(own))) return move
  return { kind: 'onto', id, target: target.key }
}

/**
 * Where an arrow key moves a row (K276): a block one place up or down among the blocks, hopping a
 * group whole; an item of a group one place in it, and out of it past its first or last item, on
 * its own just above or below the group. None at either end.
 */
export function stepDrop<T extends Arranged>(items: readonly T[], key: string, way: -1 | 1): Drop {
  const blocks = blocksOf(items)
  const at = blocks.findIndex((b) => b.key === key)
  if (at >= 0) {
    const to = at + way
    return to < 0 || to >= blocks.length ? NO_DROP : { kind: 'block', key, to }
  }
  const id = key.slice(2)
  const found = locate(blocks, id)
  if (!found?.group) return NO_DROP
  const to = found.group.members.indexOf(found.item) + way
  if (to >= 0 && to < found.group.members.length) return { kind: 'member', id, to }
  return { kind: 'leave', id, to: way < 0 ? found.at : found.at + 1 }
}

/**
 * A row's place for a screen reader: "3 of 9" among the blocks, or "2 of 4 in Push Ups" in its
 * group. Empty when the row isn't there.
 */
export function placeOf<T extends Arranged>(items: readonly T[], key: string): string {
  const blocks = blocksOf(items)
  const at = blocks.findIndex((b) => b.key === key)
  if (at >= 0) return `${at + 1} of ${blocks.length}`
  const found = locate(blocks, key.slice(2))
  if (!found?.group) return ''
  const members = found.group.members
  return `${members.indexOf(found.item) + 1} of ${members.length} in ${found.group.name}`
}

/** A row's name: an item's, or a group's. */
export function rowName<T extends Arranged>(items: readonly T[], key: string): string {
  for (const b of blocksOf(items)) {
    if (b.key === key) return b.kind === 'item' ? b.item.name : b.name
    if (b.kind === 'group') {
      const m = b.members.find((x) => itemRow(x.id) === key)
      if (m) return m.name
    }
  }
  return ''
}

/** The group an item is in, by name, or none. */
export function groupOf<T extends Arranged>(items: readonly T[], id: string): string | undefined {
  const found = locate(blocksOf(items), id)
  return found?.group?.name
}

/** The groups of the plan, by name, in their order (the activity page's Group field, K280). */
export function groupNames<T extends Arranged>(
  items: readonly T[],
): { name: string; size: number }[] {
  return blocksOf(items)
    .filter((b): b is GroupBlock<T> => b.kind === 'group')
    .map((b) => ({ name: b.name, size: b.members.length }))
}

/** Whether two plans are the same items in the same order, with the same groups. */
export function sameOrder(a: readonly Arranged[], b: readonly Arranged[]): boolean {
  return (
    a.length === b.length &&
    a.every((x, i) => x.id === b[i]!.id && (x.group ?? '') === (b[i]!.group ?? ''))
  )
}

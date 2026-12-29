import { describe, expect, it } from 'vitest'
import {
  MAX_GROUP_NAME,
  applyDrop,
  blocksOf,
  carriedRows,
  clearGroup,
  flatten,
  groupKey,
  groupDrop,
  groupNames,
  groupOf,
  groupRow,
  groupNameFrom,
  groupWith,
  itemRow,
  joinGroup,
  leaveGroup,
  moveBlock,
  moveMember,
  normaliseGroup,
  placeOf,
  renameGroup,
  resolveDrop,
  rowName,
  rowsOf,
  sameOrder,
  stepDrop,
  type Arranged,
  type Placed,
} from '@/lib/rowOrder'

/** John's Strength & Mobility tracker, as the mockup has it (261214-activity-groups). */
const plan = (): Arranged[] => [
  { id: 'be', name: 'Back extensions' },
  { id: 'pu', name: 'Push Ups', group: 'Push Ups' },
  { id: 'sw', name: 'Sideways', group: 'Push Ups' },
  { id: 'li', name: 'Lizard', group: 'push ups' },
  { id: 'dh', name: 'Dead hang', group: 'Hangs' },
  { id: 'ah', name: 'Active hang', group: 'Hangs' },
  { id: 'ds', name: 'Deep Squats' },
  { id: 'cs', name: 'Club swings' },
]

const ids = (items: readonly Arranged[]) => items.map((it) => it.id).join(' ')
const groups = (items: readonly Arranged[]) => items.map((it) => it.group ?? '-').join('|')

describe('a group’s name (K277)', () => {
  it('is trimmed, 1 to 40 characters, else none', () => {
    expect(normaliseGroup('  Push Ups ')).toBe('Push Ups')
    expect(normaliseGroup('')).toBeUndefined()
    expect(normaliseGroup('   ')).toBeUndefined()
    expect(normaliseGroup('x'.repeat(MAX_GROUP_NAME))).toHaveLength(40)
    expect(normaliseGroup('x'.repeat(MAX_GROUP_NAME + 1))).toBeUndefined()
    expect(normaliseGroup(7)).toBeUndefined()
    expect(normaliseGroup('💪'.repeat(40))).toBe('💪'.repeat(40))
    expect(normaliseGroup(null)).toBeUndefined()
  })

  it('is one group whatever its case', () => {
    expect(groupKey(' Push Ups')).toBe(groupKey('push ups'))
    expect(groupRow('Push Ups')).toBe('g:push ups')
    expect(itemRow('pu')).toBe('i:pu')
  })

  it('takes an activity’s name, cut to 40', () => {
    expect(groupNameFrom(' Deep Squats ')).toBe('Deep Squats')
    expect(groupNameFrom(`${'a'.repeat(39)} b`)).toBe('a'.repeat(39))
    // Characters are code points, as the API counts them: an emoji is one.
    expect(groupNameFrom('💪'.repeat(45))).toBe('💪'.repeat(40))
  })
})

describe('blocks and rows', () => {
  it('keeps a group together where its first item is, in plan order (K277)', () => {
    const items = [...plan()]
    // A member out of place: it still sits with its group.
    items.push({ id: 'di', name: 'Diamond', group: 'PUSH UPS' })
    const blocks = blocksOf(items)
    expect(blocks.map((b) => b.key)).toEqual(['i:be', 'g:push ups', 'g:hangs', 'i:ds', 'i:cs'])
    const push = blocks[1]!
    expect(push.kind === 'group' && push.name).toBe('Push Ups')
    expect(push.kind === 'group' && push.members.map((m) => m.id)).toEqual(['pu', 'sw', 'li', 'di'])
    expect(ids(flatten(blocks))).toBe('be pu sw li di dh ah ds cs')
  })

  it('reads an empty group as none', () => {
    expect(blocksOf([{ id: 'a', name: 'A', group: '  ' }])[0]!.kind).toBe('item')
  })

  it('draws a folded group as its heading, an open one with its items under it (K279)', () => {
    const rows = rowsOf(blocksOf(plan()), (key) => key === 'g:hangs')
    expect(rows.map((r) => `${r.kind}:${r.key}`)).toEqual([
      'item:i:be',
      'group:g:push ups',
      'group:g:hangs',
      'member:i:dh',
      'member:i:ah',
      'item:i:ds',
      'item:i:cs',
    ])
    expect(rows[2]!.kind === 'group' && rows[2]!.open).toBe(true)
    expect(rows[1]!.kind === 'group' && rows[1]!.open).toBe(false)
  })

  it('names rows, groups and places', () => {
    const items = plan()
    expect(rowName(items, 'g:push ups')).toBe('Push Ups')
    expect(rowName(items, 'i:sw')).toBe('Sideways')
    expect(rowName(items, 'i:cs')).toBe('Club swings')
    expect(rowName(items, 'i:nope')).toBe('')
    expect(placeOf(items, 'g:hangs')).toBe('3 of 5')
    expect(placeOf(items, 'i:sw')).toBe('2 of 3 in Push Ups')
    expect(placeOf(items, 'i:nope')).toBe('')
    expect(groupOf(items, 'li')).toBe('Push Ups')
    expect(groupOf(items, 'cs')).toBeUndefined()
    expect(groupNames(items)).toEqual([
      { name: 'Push Ups', size: 3 },
      { name: 'Hangs', size: 2 },
    ])
  })

  it('compares orders and groups', () => {
    expect(sameOrder(plan(), plan())).toBe(true)
    expect(sameOrder(plan(), plan().reverse())).toBe(false)
    expect(sameOrder(plan(), plan().slice(1))).toBe(false)
    const other = plan()
    other[0] = { ...other[0]!, group: 'X' }
    expect(sameOrder(plan(), other)).toBe(false)
  })
})

describe('moving rows (K276)', () => {
  it('moves an item, or a group whole, among the blocks', () => {
    expect(ids(moveBlock(plan(), 'i:cs', 0))).toBe('cs be pu sw li dh ah ds')
    expect(ids(moveBlock(plan(), 'g:hangs', 0))).toBe('dh ah be pu sw li ds cs')
    expect(ids(moveBlock(plan(), 'g:push ups', 99))).toBe('be dh ah ds cs pu sw li')
    expect(ids(moveBlock(plan(), 'i:nope', 0))).toBe(ids(plan()))
  })

  it('moves an item within its group', () => {
    expect(ids(moveMember(plan(), 'li', 0))).toBe('be li pu sw dh ah ds cs')
    expect(ids(moveMember(plan(), 'be', 2))).toBe(ids(plan()))
  })

  it('never changes the items it is given', () => {
    const items = plan()
    const copy = JSON.stringify(items)
    leaveGroup(items, 'sw', 0)
    joinGroup(items, 'cs', 'Hangs')
    groupWith(items, 'cs', 'i:ds')
    expect(JSON.stringify(items)).toBe(copy)
  })

  it('takes an item out of its group, before a block of the plan as it stands', () => {
    const out = leaveGroup(plan(), 'sw', 0)
    expect(ids(out)).toBe('sw be pu li dh ah ds cs')
    expect(out[0]!.group).toBeUndefined()
    expect(ids(leaveGroup(plan(), 'sw', 2))).toBe('be pu li sw dh ah ds cs')
    expect(ids(leaveGroup(plan(), 'sw', 99))).toBe('be pu li dh ah ds cs sw')
    expect(ids(leaveGroup(plan(), 'cs', 0))).toBe(ids(plan()))
  })

  it('drops a group left with no items', () => {
    const one: Arranged[] = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B', group: 'G' },
      { id: 'c', name: 'C' },
    ]
    const out = leaveGroup(one, 'b', 3)
    expect(ids(out)).toBe('a c b')
    expect(blocksOf(out).every((b) => b.kind === 'item')).toBe(true)
  })

  it('reads the drop as it applies it', () => {
    expect(ids(applyDrop(plan(), { kind: 'block', key: 'i:cs', to: 0 }))).toBe(
      'cs be pu sw li dh ah ds',
    )
    expect(ids(applyDrop(plan(), { kind: 'member', id: 'li', to: 0 }))).toBe(
      'be li pu sw dh ah ds cs',
    )
    expect(ids(applyDrop(plan(), { kind: 'leave', id: 'pu', to: 0 }))).toBe(
      'pu be sw li dh ah ds cs',
    )
    expect(groups(applyDrop(plan(), { kind: 'onto', id: 'cs', target: 'i:ds' }))).toBe(
      '-|Push Ups|Push Ups|push ups|Hangs|Hangs|Deep Squats|Deep Squats',
    )
    expect(ids(applyDrop(plan(), { kind: 'none' }))).toBe(ids(plan()))
  })
})

describe('grouping (K280)', () => {
  it('joins a group at its top, in the group’s spelling', () => {
    const out = joinGroup(plan(), 'cs', 'hangs')
    expect(ids(out)).toBe('be pu sw li cs dh ah ds')
    expect(out[4]!.group).toBe('Hangs')
  })

  it('makes a new group where the item stands', () => {
    const out = joinGroup(plan(), 'ds', ' Squats ')
    expect(ids(out)).toBe(ids(plan()))
    expect(out[6]!.group).toBe('Squats')
  })

  it('moves an item from one group to another, and out of a group just after it', () => {
    expect(ids(joinGroup(plan(), 'sw', 'Hangs'))).toBe('be pu li sw dh ah ds cs')
    const moved = joinGroup(plan(), 'sw', 'New one')
    expect(ids(moved)).toBe('be pu li sw dh ah ds cs')
    expect(moved[3]!.group).toBe('New one')
    const cleared = clearGroup(plan(), 'pu')
    expect(ids(cleared)).toBe('be sw li pu dh ah ds cs')
    expect(cleared[3]!.group).toBeUndefined()
  })

  it('leaves an item already in the group where it is', () => {
    expect(ids(joinGroup(plan(), 'li', 'PUSH UPS'))).toBe(ids(plan()))
  })

  it('clears a group with an empty name, and leaves an ungrouped item alone', () => {
    expect(groups(joinGroup(plan(), 'pu', '  ')).split('|')[3]).toBe('-')
    expect(ids(clearGroup(plan(), 'cs'))).toBe(ids(plan()))
    expect(ids(clearGroup(plan(), 'nope'))).toBe(ids(plan()))
    expect(ids(joinGroup(plan(), 'nope', 'Hangs'))).toBe(ids(plan()))
  })

  it('clears the last item of a group where the group was', () => {
    const one: Arranged[] = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B', group: 'G' },
      { id: 'c', name: 'C' },
    ]
    expect(ids(clearGroup(one, 'b'))).toBe('a b c')
  })

  it('groups an item dropped onto another: named after it, the dropped one first', () => {
    const out = groupWith(plan(), 'cs', 'i:ds')
    expect(ids(out)).toBe('be pu sw li dh ah cs ds')
    expect(out.slice(-2).map((it) => it.group)).toEqual(['Deep Squats', 'Deep Squats'])
  })

  it('names a new group apart from one that has its name already', () => {
    const items: Arranged[] = [
      { id: 'a', name: 'Lunges', group: 'Squats' },
      { id: 'b', name: 'Calf raise' },
      { id: 'c', name: 'Squats' },
      { id: 'd', name: 'Plank' },
    ]
    const out = groupWith(items, 'd', 'i:c')
    expect(ids(out)).toBe('a b d c')
    expect(out.map((it) => it.group)).toEqual(['Squats', undefined, 'Squats 2', 'Squats 2'])
    // The next number when that one is taken, and never past the longest name a group can have.
    const long = 'x'.repeat(200)
    const more = groupWith(
      [
        { id: 'a', name: 'A', group: 'Squats' },
        { id: 'e', name: 'E', group: 'squats 2' },
        { id: 'c', name: 'Squats' },
        { id: 'd', name: 'Plank' },
      ],
      'd',
      'i:c',
    )
    expect(more.at(-1)!.group).toBe('Squats 3')
    const cut = groupNameFrom(long)
    const last = groupWith(
      [
        { id: 'a', name: 'A', group: cut },
        { id: 'c', name: long },
        { id: 'd', name: 'Plank' },
      ],
      'd',
      'i:c',
    ).at(-1)!.group!
    expect(last).toMatch(/x 2$/)
    expect(last).toHaveLength(cut.length)
  })

  it('adds an item dropped onto a group, or one of its items, at the group’s top', () => {
    expect(ids(groupWith(plan(), 'cs', 'g:hangs'))).toBe('be pu sw li cs dh ah ds')
    expect(ids(groupWith(plan(), 'be', 'i:ah'))).toBe('pu sw li be dh ah ds cs')
  })

  it('moves an item of a group onto another item, out of its group', () => {
    const out = groupWith(plan(), 'sw', 'i:be')
    expect(ids(out)).toBe('sw be pu li dh ah ds cs')
    expect(out[0]!.group).toBe('Back extensions')
  })

  it('does nothing onto itself, or onto a row that isn’t there', () => {
    expect(ids(groupWith(plan(), 'cs', 'i:cs'))).toBe(ids(plan()))
    expect(ids(groupWith(plan(), 'cs', 'i:nope'))).toBe(ids(plan()))
    expect(
      ids(
        groupWith(
          [
            { id: 'a', name: 'A' },
            { id: 'b', name: ' ' },
          ],
          'a',
          'i:b',
        ),
      ),
    ).toBe('a b')
  })
})

describe('renaming a group (K282)', () => {
  it('renames every item of the group, trimmed, where the group stands', () => {
    const out = renameGroup(plan(), 'g:push ups', '  Pushes ')
    expect(ids(out)).toBe(ids(plan()))
    expect(groups(out)).toBe('-|Pushes|Pushes|Pushes|Hangs|Hangs|-|-')
  })

  it('respells a group whose name changes only in case', () => {
    expect(groups(renameGroup(plan(), 'g:hangs', 'HANGS'))).toBe(
      '-|Push Ups|Push Ups|push ups|HANGS|HANGS|-|-',
    )
  })

  it('joins another group with the name, case aside: at its top, in its spelling', () => {
    const out = renameGroup(plan(), 'g:hangs', 'push UPS')
    expect(ids(out)).toBe('be dh ah pu sw li ds cs')
    expect(groups(out)).toBe('-|Push Ups|Push Ups|Push Ups|Push Ups|push ups|-|-')
    expect(blocksOf(out).filter((b) => b.kind === 'group')).toHaveLength(1)
  })

  it('keeps the first 40 characters of a longer name', () => {
    const out = renameGroup(plan(), 'g:hangs', 'x'.repeat(MAX_GROUP_NAME + 5))
    expect(out[4]!.group).toBe('x'.repeat(MAX_GROUP_NAME))
  })

  it('changes nothing for an empty name, the same name, or a group that isn’t there', () => {
    expect(groups(renameGroup(plan(), 'g:hangs', '   '))).toBe(groups(plan()))
    expect(sameOrder(renameGroup(plan(), 'g:hangs', 'Hangs'), plan())).toBe(true)
    expect(groups(renameGroup(plan(), 'g:nope', 'Other'))).toBe(groups(plan()))
    expect(groups(renameGroup(plan(), 'i:be', 'Other'))).toBe(groups(plan()))
  })

  it('never changes the items it was given', () => {
    const before = plan()
    renameGroup(before, 'g:hangs', 'Pulls')
    expect(before[4]!.group).toBe('Hangs')
  })
})

describe('stepping a row with the keys (K276)', () => {
  it('moves a block a place, hopping a group whole, and none past an end', () => {
    expect(stepDrop(plan(), 'i:ds', -1)).toEqual({ kind: 'block', key: 'i:ds', to: 2 })
    expect(ids(applyDrop(plan(), stepDrop(plan(), 'i:ds', -1)))).toBe('be pu sw li ds dh ah cs')
    expect(stepDrop(plan(), 'i:be', -1)).toEqual({ kind: 'none' })
    expect(stepDrop(plan(), 'i:cs', 1)).toEqual({ kind: 'none' })
    expect(stepDrop(plan(), 'g:hangs', -1)).toEqual({ kind: 'block', key: 'g:hangs', to: 1 })
  })

  it('moves an item within its group, and out past its first or last item', () => {
    expect(stepDrop(plan(), 'i:sw', 1)).toEqual({ kind: 'member', id: 'sw', to: 2 })
    expect(stepDrop(plan(), 'i:pu', -1)).toEqual({ kind: 'leave', id: 'pu', to: 1 })
    expect(ids(applyDrop(plan(), stepDrop(plan(), 'i:pu', -1)))).toBe('be pu sw li dh ah ds cs')
    expect(applyDrop(plan(), stepDrop(plan(), 'i:pu', -1))[1]!.group).toBeUndefined()
    expect(stepDrop(plan(), 'i:li', 1)).toEqual({ kind: 'leave', id: 'li', to: 2 })
    expect(ids(applyDrop(plan(), stepDrop(plan(), 'i:li', 1)))).toBe('be pu sw li dh ah ds cs')
    expect(stepDrop(plan(), 'i:nope', 1)).toEqual({ kind: 'none' })
  })
})

describe('where a row let go lands (K276, K280)', () => {
  /** Rows 100px tall from 0, an open Push Ups and a folded Hangs. */
  function rows(): Placed[] {
    const list: [string, Placed['kind'], string | null][] = [
      ['i:be', 'item', null],
      ['g:push ups', 'group', 'g:push ups'],
      ['i:pu', 'member', 'g:push ups'],
      ['i:sw', 'member', 'g:push ups'],
      ['i:li', 'member', 'g:push ups'],
      ['g:hangs', 'group', 'g:hangs'],
      ['i:ds', 'item', null],
      ['i:cs', 'item', null],
    ]
    return list.map(([key, kind, group], i) => ({ key, kind, group, top: i * 100, height: 100 }))
  }

  it('carries a group’s heading with its items', () => {
    expect(carriedRows(rows(), 'g:push ups').map((r) => r.key)).toEqual([
      'g:push ups',
      'i:pu',
      'i:sw',
      'i:li',
    ])
    expect(carriedRows(rows(), 'i:sw').map((r) => r.key)).toEqual(['i:sw'])
    expect(carriedRows(rows(), 'i:nope')).toEqual([])
  })

  it('lands a block among the blocks by their middles', () => {
    // Club swings (700–800) carried up to a middle of 160: after Back extensions.
    expect(resolveDrop(rows(), 'i:cs', 160)).toEqual({
      kind: 'block',
      key: 'i:cs',
      to: 1,
    })
    expect(resolveDrop(rows(), 'i:cs', 10)).toEqual({
      kind: 'block',
      key: 'i:cs',
      to: 0,
    })
    // The open group, four rows tall, carried down past Hangs' middle: half a row's travel.
    expect(resolveDrop(rows(), 'g:push ups', 349)).toMatchObject({ kind: 'block', to: 1 })
    expect(resolveDrop(rows(), 'g:push ups', 351)).toEqual({
      kind: 'block',
      key: 'g:push ups',
      to: 2,
    })
    expect(resolveDrop(rows(), 'i:nope', 0)).toEqual({ kind: 'none' })
  })

  it('keeps an item of a group in it while its middle is inside', () => {
    expect(resolveDrop(rows(), 'i:li', 240)).toEqual({ kind: 'member', id: 'li', to: 0 })
    expect(resolveDrop(rows(), 'i:pu', 480)).toEqual({
      kind: 'member',
      id: 'pu',
      to: 2,
    })
  })

  it('takes it out above the heading’s middle, or below the group', () => {
    expect(resolveDrop(rows(), 'i:sw', 120)).toEqual({ kind: 'leave', id: 'sw', to: 1 })
    expect(resolveDrop(rows(), 'i:sw', 520)).toEqual({ kind: 'leave', id: 'sw', to: 2 })
  })

  it('passes a row after half a row’s travel, up or down (K378)', () => {
    // Deep Squats rests at 650, Hangs above it at 550 and Crawls below at 750.
    const to = (centre: number) => resolveDrop(rows(), 'i:ds', centre)
    expect(to(650)).toMatchObject({ kind: 'block', to: 3 })
    expect(to(601)).toMatchObject({ to: 3 })
    expect(to(599)).toMatchObject({ to: 2 })
    expect(to(699)).toMatchObject({ to: 3 })
    expect(to(701)).toMatchObject({ to: 4 })
  })

  it('never groups by going up or down, wherever it stops (K378)', () => {
    for (let centre = -50; centre <= 900; centre += 5)
      expect(resolveDrop(rows(), 'i:cs', centre).kind).toBe('block')
  })
})

describe('a row slid to the right (K378)', () => {
  const onto = (key: string, to: number) => groupDrop(plan(), { kind: 'block', key, to })

  it('groups with the block just above its place, or joins that group', () => {
    const keys = blocksOf(plan()).map((b) => b.key)
    const others = keys.filter((k) => k !== 'i:be')
    others.forEach((above, i) =>
      expect(onto('i:be', i + 1)).toEqual({ kind: 'onto', id: 'be', target: above }),
    )
  })

  it('takes the one below at the top of the plan', () => {
    expect(onto('i:be', 0)).toEqual({ kind: 'onto', id: 'be', target: 'g:push ups' })
  })

  it('groups an item that has left its group', () => {
    expect(groupDrop(plan(), { kind: 'leave', id: 'sw', to: 1 })).toEqual({
      kind: 'onto',
      id: 'sw',
      target: 'i:be',
    })
  })

  it('leaves an item just past the end of its own group out of it: no tag that does nothing', () => {
    const out = { kind: 'leave', id: 'pu', to: 1 } as const
    const keys = blocksOf(plan()).map((b) => b.key)
    const own = { ...out, to: keys.indexOf('g:push ups') + 1 }
    expect(groupDrop(plan(), own)).toEqual(own)
  })

  it('leaves a group, an item inside its group, and a lone row as they are', () => {
    const group = { kind: 'block', key: 'g:push ups', to: 0 } as const
    expect(groupDrop(plan(), group)).toEqual(group)
    const inside = { kind: 'member', id: 'sw', to: 0 } as const
    expect(groupDrop(plan(), inside)).toEqual(inside)
    const alone = { kind: 'block', key: 'i:be', to: 0 } as const
    expect(groupDrop(plan().slice(0, 1), alone)).toEqual(alone)
  })
})

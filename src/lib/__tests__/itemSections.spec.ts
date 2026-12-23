import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ORDER,
  ITEM_SECTION_TYPES,
  arrangementOf,
  columnsOf,
  leaveOut,
  normaliseItemSections,
  placeSection,
  putBack,
  sameArrangement,
  shownSections,
  showSection,
  stepSection,
  withArrangement,
  type Arrangement,
} from '@/lib/itemSections'
import { TRACKER_TYPES } from '@/lib/trackerTypes'

/** The cases both sides must agree on: api/tests/test_item_sections.py reads the same file. */
type Fixture = { keys: string[]; cases: { name: string; input: unknown; output: unknown }[] }
const FIXTURE = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../../fixtures/item-sections/normalise.json'), 'utf8'),
) as Fixture

describe('normaliseItemSections, as the API normalises them', () => {
  it('has the API’s keys in its default order', () => {
    expect(DEFAULT_ORDER).toEqual(FIXTURE.keys)
  })

  it('knows every type in the registry, in its order', () => {
    expect(ITEM_SECTION_TYPES).toEqual(Object.keys(TRACKER_TYPES))
  })

  it.each(FIXTURE.cases.map((c) => [c.name, c] as const))('%s', (_, c) => {
    expect(normaliseItemSections(c.input)).toEqual(c.output)
  })

  it('gives output that is already normal, types in the registry’s order', () => {
    for (const c of FIXTURE.cases) {
      const out = normaliseItemSections(c.input)
      expect(normaliseItemSections(out)).toEqual(out)
      expect(Object.keys(out)).toEqual(ITEM_SECTION_TYPES.filter((t) => t in out))
    }
  })

  it('never takes a type from the prototype', () => {
    const out = normaliseItemSections(JSON.parse('{"__proto__": {"order": ["history"]}}'))
    expect(out).toEqual({})
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype)
  })
})

const ARRANGED: Arrangement = {
  order: ['history', 'group', 'notes', 'details', 'plan'],
  hidden: ['details'],
}

describe('arranging a type’s page', () => {
  it('reads the default for a type with none, as a copy', () => {
    const a = arrangementOf({}, 'strength')
    // This week's plan first (K104), then the group (K408).
    expect(a).toEqual({ order: ['plan', 'group', 'notes', 'details', 'history'], hidden: [] })
    a.order.reverse()
    expect(arrangementOf({}, 'strength').order[0]).toBe('plan')
    expect(arrangementOf({ food: ARRANGED }, 'food')).toEqual(ARRANGED)
    expect(arrangementOf({ food: ARRANGED }, 'strength').hidden).toEqual([])
  })

  it('puts Group back into an arrangement saved before it, just before Notes (K408)', () => {
    const old = { order: ['notes', 'details', 'plan', 'history'], hidden: ['history'] }
    expect(normaliseItemSections({ strength: old })).toEqual({
      strength: { order: ['group', 'notes', 'details', 'plan', 'history'], hidden: ['history'] },
    })
    // Saved as the old default, it is the default now, and left out.
    expect(
      normaliseItemSections({ strength: { order: ['plan', 'notes', 'details', 'history'] } }),
    ).toEqual({})
    // An old left column keeps Group at the right.
    const left = normaliseItemSections({
      food: { order: ['plan', 'notes', 'details', 'history'], hidden: [], left: ['plan', 'notes'] },
    }).food!
    expect(columnsOf(left)).toEqual({
      left: ['plan', 'notes'],
      right: ['group', 'details', 'history'],
    })
  })

  it('shows and hides a section, keeping hidden ones in the default order', () => {
    const base: Arrangement = {
      order: ['plan', 'group', 'notes', 'details', 'history'],
      hidden: [],
    }
    const hidden = showSection(showSection(base, 'history', false), 'notes', false)
    expect(hidden).toEqual({ order: base.order, hidden: ['notes', 'history'] })
    expect(showSection(hidden, 'notes', true).hidden).toEqual(['history'])
    expect(showSection(hidden, 'notes', false)).toEqual(hidden)
    expect(showSection(hidden, 'group', false).hidden).toEqual(['group', 'notes', 'history'])
    expect(base.hidden).toEqual([])
  })

  it('lists the shown sections in order', () => {
    expect(shownSections(ARRANGED)).toEqual(['history', 'group', 'notes', 'plan'])
    expect(shownSections({ order: [...DEFAULT_ORDER], hidden: [...DEFAULT_ORDER] })).toEqual([])
  })

  it('stores a type’s arrangement, leaving out the default', () => {
    const one = withArrangement({}, 'strength', ARRANGED)
    expect(one).toEqual({ strength: ARRANGED })
    const two = withArrangement(one, 'food', ARRANGED)
    expect(two).toEqual({ strength: ARRANGED, food: ARRANGED })
    expect(one).toEqual({ strength: ARRANGED })
    expect(withArrangement(two, 'strength', arrangementOf({}, 'strength'))).toEqual({
      food: ARRANGED,
    })
  })
})

describe('two columns, two lists (K327, mockup 261217-compact-activity-modal, Q3 A)', () => {
  const base = (): Arrangement => arrangementOf({}, 'strength')

  it('puts the plan in the left column and the rest in the right, by default', () => {
    expect(columnsOf(base())).toEqual({
      left: ['plan'],
      right: ['group', 'notes', 'details', 'history'],
    })
  })

  it('reads each column in the order’s order, an older order included', () => {
    const a: Arrangement = { order: ['notes', 'details', 'plan', 'history'], hidden: [] }
    expect(columnsOf(a)).toEqual({ left: ['plan'], right: ['notes', 'details', 'history'] })
    expect(columnsOf({ ...a, left: ['history', 'notes'] })).toEqual({
      left: ['notes', 'history'],
      right: ['details', 'plan'],
    })
  })

  it('stores the columns only when they are not the default', () => {
    const a = placeSection(base(), 'notes', 'left', 1)
    expect(withArrangement({}, 'strength', a)).toEqual({
      strength: {
        order: ['plan', 'notes', 'group', 'details', 'history'],
        hidden: [],
        left: ['plan', 'notes'],
      },
    })
    expect(normaliseItemSections({ strength: { ...base(), left: ['plan'] } })).toEqual({})
    // Unknown and repeated keys drop, and the rest keep the default order.
    expect(
      normaliseItemSections({
        food: { order: [], hidden: [], left: ['notes', 'x', 'plan', 'notes'] },
      }),
    ).toEqual({ food: { order: [...DEFAULT_ORDER], hidden: [], left: ['plan', 'notes'] } })
    // Every section on the right is a choice too.
    expect(normaliseItemSections({ food: { order: [], hidden: [], left: [] } })).toEqual({
      food: { order: [...DEFAULT_ORDER], hidden: [], left: [] },
    })
  })
})

describe('placing a dragged or carried tile (K334)', () => {
  const base = (): Arrangement => arrangementOf({}, 'strength')

  it('puts a section at a place in the other column, before the section it lands on', () => {
    const top = placeSection(base(), 'notes', 'left', 0)
    expect(columnsOf(top)).toEqual({
      left: ['notes', 'plan'],
      right: ['group', 'details', 'history'],
    })
    expect(top.order).toEqual(['notes', 'plan', 'group', 'details', 'history'])
    expect(top.left).toEqual(['plan', 'notes'])
    // Past the column's end, after its last section.
    const end = placeSection(base(), 'history', 'left', 9)
    expect(columnsOf(end)).toEqual({
      left: ['plan', 'history'],
      right: ['group', 'notes', 'details'],
    })
    expect(end.order).toEqual(['plan', 'history', 'group', 'notes', 'details'])
  })

  it('moves a section within its own column, counting the column’s other sections', () => {
    const down = placeSection(base(), 'notes', 'right', 2)
    expect(columnsOf(down).right).toEqual(['group', 'details', 'notes', 'history'])
    const up = placeSection(base(), 'history', 'right', 0)
    expect(columnsOf(up).right).toEqual(['history', 'group', 'notes', 'details'])
    expect(up.left).toBeUndefined()
    // Its own place again: the same arrangement.
    expect(placeSection(base(), 'details', 'right', 2)).toEqual(base())
  })

  it('keeps its place in the order when its column is empty', () => {
    const planRight = placeSection(base(), 'plan', 'right', 4)
    expect(columnsOf(planRight)).toEqual({
      left: [],
      right: ['group', 'notes', 'details', 'history', 'plan'],
    })
    const back = placeSection(planRight, 'notes', 'left', 0)
    expect(columnsOf(back)).toEqual({
      left: ['notes'],
      right: ['group', 'details', 'history', 'plan'],
    })
    expect(back.order).toEqual(['group', 'notes', 'details', 'history', 'plan'])
  })

  it('stores the default columns as none once a section is back', () => {
    const across = placeSection(base(), 'details', 'left', 1)
    expect(across.left).toEqual(['plan', 'details'])
    expect(placeSection(across, 'details', 'right', 2)).toEqual(base())
    expect(withArrangement({}, 'strength', placeSection(across, 'details', 'right', 2))).toEqual({})
  })

  it('reads the order alone folded, keeping the columns and what is hidden', () => {
    const a: Arrangement = { ...base(), hidden: ['details'], left: ['plan', 'notes'] }
    const first = placeSection(a, 'history', 'one', 0)
    expect(first.order).toEqual(['history', 'plan', 'group', 'notes', 'details'])
    expect(first.left).toEqual(['plan', 'notes'])
    expect(first.hidden).toEqual(['details'])
    expect(placeSection(a, 'plan', 'one', 99).order).toEqual([
      'group',
      'notes',
      'details',
      'history',
      'plan',
    ])
    // Show keeps the columns too.
    expect(showSection(a, 'notes', false).left).toEqual(['plan', 'notes'])
  })

  it('steps a carried section up, down and across, and not past an end', () => {
    const a = base()
    expect(columnsOf(stepSection(a, 'details', 'up', true)!).right).toEqual([
      'group',
      'details',
      'notes',
      'history',
    ])
    expect(columnsOf(stepSection(a, 'details', 'down', true)!).right).toEqual([
      'group',
      'notes',
      'history',
      'details',
    ])
    expect(stepSection(a, 'group', 'up', true)).toBeNull()
    expect(stepSection(a, 'history', 'down', true)).toBeNull()
    expect(stepSection(a, 'plan', 'left', true)).toBeNull()
    expect(stepSection(a, 'notes', 'right', true)).toBeNull()
    // Across at the same place, or the other column's end.
    expect(columnsOf(stepSection(a, 'group', 'left', true)!)).toEqual({
      left: ['group', 'plan'],
      right: ['notes', 'details', 'history'],
    })
    expect(columnsOf(stepSection(a, 'history', 'left', true)!)).toEqual({
      left: ['plan', 'history'],
      right: ['group', 'notes', 'details'],
    })
    expect(columnsOf(stepSection(a, 'plan', 'right', true)!).right).toEqual([
      'plan',
      'group',
      'notes',
      'details',
      'history',
    ])
  })

  it('steps through the whole order folded, with no column to go across to', () => {
    const a = base()
    expect(stepSection(a, 'notes', 'up', false)!.order).toEqual([
      'plan',
      'notes',
      'group',
      'details',
      'history',
    ])
    expect(stepSection(a, 'plan', 'up', false)).toBeNull()
    expect(stepSection(a, 'history', 'down', false)).toBeNull()
    expect(stepSection(a, 'notes', 'left', false)).toBeNull()
    expect(stepSection(a, 'notes', 'right', false)).toBeNull()
    expect(a.order).toEqual(DEFAULT_ORDER)
  })

  it('tells two arrangements that draw the same page', () => {
    expect(sameArrangement(base(), { ...base(), left: ['plan'] })).toBe(true)
    expect(sameArrangement(base(), placeSection(base(), 'notes', 'right', 2))).toBe(false)
    expect(sameArrangement(base(), showSection(base(), 'notes', false))).toBe(false)
    expect(sameArrangement(base(), placeSection(base(), 'notes', 'left', 1))).toBe(false)
  })
})

describe('a page that draws no Group section (K408)', () => {
  const base = (): Arrangement => arrangementOf({}, 'strength')

  it('leaves Group out of the order, the hidden and the left column, and nothing else', () => {
    const a: Arrangement = {
      order: ['notes', 'group', 'plan', 'details', 'history'],
      hidden: ['group', 'details'],
      left: ['plan', 'group'],
    }
    expect(leaveOut(a, 'group')).toEqual({
      order: ['notes', 'plan', 'details', 'history'],
      hidden: ['details'],
      left: ['plan'],
    })
    expect(leaveOut(base(), 'group')).toEqual({
      order: ['plan', 'notes', 'details', 'history'],
      hidden: [],
    })
    expect(a.order).toHaveLength(5)
  })

  it('puts Group back before the section that followed it, however the others moved', () => {
    const shown = leaveOut(base(), 'group')
    // Recent weeks to the top of the right column: Group stays just before Notes.
    const moved = placeSection(shown, 'history', 'right', 0)
    expect(putBack(moved, base(), 'group').order).toEqual([
      'plan',
      'history',
      'group',
      'notes',
      'details',
    ])
    // The section after it gone elsewhere, it goes before the next one that followed it.
    const last: Arrangement = {
      order: ['plan', 'notes', 'details', 'history', 'group'],
      hidden: [],
    }
    expect(putBack(leaveOut(last, 'group'), last, 'group').order).toEqual(last.order)
  })

  it('keeps Group hidden, and in the left column, as it was', () => {
    const before: Arrangement = {
      order: ['plan', 'group', 'notes', 'details', 'history'],
      hidden: ['group'],
      left: ['plan', 'group'],
    }
    // The plan to the right: the left keeps Group alone.
    const next = placeSection(leaveOut(before, 'group'), 'plan', 'right', 0)
    const back = putBack(next, before, 'group')
    expect(back.hidden).toEqual(['group'])
    expect(back.left).toEqual(['group'])
    expect(columnsOf(back)).toEqual({
      left: ['group'],
      right: ['plan', 'notes', 'details', 'history'],
    })
    // Back to the default: stored as none.
    expect(putBack(leaveOut(base(), 'group'), base(), 'group')).toEqual(base())
  })
})

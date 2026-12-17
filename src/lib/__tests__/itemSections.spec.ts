import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ORDER,
  ITEM_SECTION_TYPES,
  arrangementOf,
  columnsOf,
  moveAcross,
  moveInColumn,
  moveSection,
  normaliseItemSections,
  shownSections,
  showSection,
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
  order: ['history', 'notes', 'details', 'plan'],
  hidden: ['details'],
}

describe('arranging a type’s page', () => {
  it('reads the default for a type with none, as a copy', () => {
    const a = arrangementOf({}, 'strength')
    // This week's plan first (K104).
    expect(a).toEqual({ order: ['plan', 'notes', 'details', 'history'], hidden: [] })
    a.order.reverse()
    expect(arrangementOf({}, 'strength').order[0]).toBe('plan')
    expect(arrangementOf({ food: ARRANGED }, 'food')).toEqual(ARRANGED)
    expect(arrangementOf({ food: ARRANGED }, 'strength').hidden).toEqual([])
  })

  it('shows and hides a section, keeping hidden ones in the default order', () => {
    const base: Arrangement = { order: ['plan', 'notes', 'details', 'history'], hidden: [] }
    const hidden = showSection(showSection(base, 'history', false), 'notes', false)
    expect(hidden).toEqual({ order: base.order, hidden: ['notes', 'history'] })
    expect(showSection(hidden, 'notes', true).hidden).toEqual(['history'])
    expect(showSection(hidden, 'notes', false)).toEqual(hidden)
    expect(base.hidden).toEqual([])
  })

  it('moves a section one place, and not past either end', () => {
    const base = arrangementOf({}, 'strength')
    expect(moveSection(base, 'history', -1).order).toEqual(['plan', 'notes', 'history', 'details'])
    expect(moveSection(base, 'plan', 1).order).toEqual(['notes', 'plan', 'details', 'history'])
    expect(moveSection(base, 'plan', -1)).toEqual(base)
    expect(moveSection(base, 'history', 1)).toEqual(base)
    expect(base.order).toEqual(DEFAULT_ORDER)
  })

  it('lists the shown sections in order', () => {
    expect(shownSections(ARRANGED)).toEqual(['history', 'notes', 'plan'])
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
    expect(columnsOf(base())).toEqual({ left: ['plan'], right: ['notes', 'details', 'history'] })
  })

  it('reads each column in the order’s order, an older order included', () => {
    const a: Arrangement = { order: ['notes', 'details', 'plan', 'history'], hidden: [] }
    expect(columnsOf(a)).toEqual({ left: ['plan'], right: ['notes', 'details', 'history'] })
    expect(columnsOf({ ...a, left: ['history', 'notes'] })).toEqual({
      left: ['notes', 'history'],
      right: ['details', 'plan'],
    })
  })

  it('moves a section across to the end of the other column', () => {
    const notesLeft = moveAcross(base(), 'notes')
    expect(columnsOf(notesLeft)).toEqual({ left: ['plan', 'notes'], right: ['details', 'history'] })
    expect(notesLeft.left).toEqual(['plan', 'notes'])
    const planRight = moveAcross(base(), 'plan')
    expect(columnsOf(planRight)).toEqual({
      left: [],
      right: ['notes', 'details', 'history', 'plan'],
    })
    expect(planRight.order).toEqual(['notes', 'details', 'history', 'plan'])
    // And back: the default again, which is stored as no columns at all.
    const back = moveAcross(moveAcross(base(), 'history'), 'history')
    expect(columnsOf(back)).toEqual(columnsOf(base()))
    expect(back).toEqual(base())
  })

  it('moves a section up and down in its own column, and not past either end', () => {
    const a = base()
    expect(columnsOf(moveInColumn(a, 'history', -1)).right).toEqual(['notes', 'history', 'details'])
    expect(columnsOf(moveInColumn(a, 'notes', 1)).right).toEqual(['details', 'notes', 'history'])
    // At either end of its column, nothing changes: the plan is alone on the left.
    expect(moveInColumn(a, 'plan', -1)).toEqual(a)
    expect(moveInColumn(a, 'plan', 1)).toEqual(a)
    expect(moveInColumn(a, 'notes', -1)).toEqual(a)
    expect(moveInColumn(a, 'history', 1)).toEqual(a)
    // The left column's own sections swap, the right one's stay as they were.
    const two = moveAcross(a, 'notes')
    const swapped = moveInColumn(two, 'notes', -1)
    expect(columnsOf(swapped)).toEqual({ left: ['notes', 'plan'], right: ['details', 'history'] })
    expect(a.order).toEqual(DEFAULT_ORDER)
  })

  it('keeps the columns through Show and the one list’s moves', () => {
    const a = moveAcross(base(), 'notes')
    expect(showSection(a, 'notes', false).left).toEqual(['plan', 'notes'])
    expect(moveSection(a, 'history', -1).left).toEqual(['plan', 'notes'])
  })

  it('stores the columns only when they are not the default', () => {
    const a = moveAcross(base(), 'notes')
    expect(withArrangement({}, 'strength', a)).toEqual({
      strength: {
        order: ['plan', 'notes', 'details', 'history'],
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

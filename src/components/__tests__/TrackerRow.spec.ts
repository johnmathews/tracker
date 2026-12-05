import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import TrackerRow from '@/components/TrackerRow.vue'
import type { Day } from '@/stores/planner'

const DAYS: Day[] = Array.from({ length: 7 }, (_, i) => ({
  name: `D${i + 1}`,
  date: String(19 + i),
  full: `Day ${i + 1}`,
  key: `2026-10-${19 + i}`,
  isToday: false,
  isFuture: false,
}))

let wrapper: VueWrapper | undefined

async function settle(): Promise<void> {
  for (let i = 0; i < 4; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

function mountRow(note?: string, more: Record<string, unknown> = {}): VueWrapper {
  const Table = defineComponent({
    setup: () => () =>
      h('table', [
        h('tbody', [
          h(TrackerRow, {
            index: 0,
            item: { id: 'pu', name: 'Push-ups', target: 3 },
            href: '#/item/exercise/pu',
            details: ['3 × 12'],
            note,
            days: DAYS,
            marks: Array(7).fill(null),
            ...more,
          }),
        ]),
      ]),
  })
  wrapper = mount(Table, { attachTo: document.body })
  return wrapper
}

afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
})

describe('TrackerRow notes (K43)', () => {
  it('opens the whole note, rendered, with its link opening a new tab', async () => {
    mountRow('Slow **down**. [Form video](https://example.com/push-ups)')
    const note = document.querySelector<HTMLElement>('[data-testid="item-note"]')!
    note.focus()
    note.click()
    await settle()
    const body = document.querySelector('[data-testid="item-note-body"]')
    expect(body?.innerHTML).toContain('<strong>down</strong>')
    const link = body!.querySelector('a')!
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('has no note line without a note, or with an empty one', () => {
    mountRow()
    expect(document.querySelector('[data-testid="item-note"]')).toBeNull()
    wrapper!.unmount()
    mountRow('')
    expect(document.querySelector('[data-testid="item-note"]')).toBeNull()
  })

  it('keeps a long note to one line in the row, and the whole of it in a panel that scrolls', async () => {
    const long = Array.from({ length: 400 }, (_, i) => `Line ${i + 1} of a long note.`).join('\n\n')
    mountRow(long)
    const note = document.querySelector<HTMLElement>('[data-testid="item-note"]')!
    expect(note.classList).toContain('truncate')
    note.click()
    await settle()
    const body = document.querySelector('[data-testid="item-note-body"]')!
    expect(body.querySelectorAll('p')).toHaveLength(400)
    // The Popover card's panel: never taller than the screen allows, scrolling inside.
    const panel = body.closest<HTMLElement>('[data-slot="popover-content"]')!
    expect(panel.className).toContain('overflow-y-auto')
    expect(panel.className).toContain('max-h-(--reka-popover-content-available-height)')
  })
})

describe('TrackerRow in Edit plan (K120)', () => {
  it('ends with the seven days: no Remove cell, and nothing but the name’s link in its header', () => {
    mountRow()
    const row = document.querySelector('tr')!
    expect(row.querySelectorAll('td')).toHaveLength(7)
    expect(row.querySelector('[data-action="remove"]')).toBeNull()
    expect(row.querySelector('button[aria-label^="Remove"]')).toBeNull()
    const header = row.querySelector('[role="rowheader"]')!
    expect(header.querySelector('[data-slot="item-link"]')!.getAttribute('href')).toBe(
      '#/item/exercise/pu',
    )
    expect(header.querySelector('button')).toBeNull()
    // Folded, the name takes the whole line: no room kept for a button.
    expect(header.className).toContain('folded:pr-0')
    expect(header.className).not.toContain('folded:pr-[15%]')
  })
})

describe('TrackerRow on a rest day (K218, K224)', () => {
  const REST = [false, false, true, false, false, false, true]

  it('marks each rest day’s cell for the band, and its box still presses', () => {
    mountRow(undefined, { rest: REST })
    const cells = [...document.querySelectorAll('td')]
    expect(cells.map((c) => c.hasAttribute('data-rest'))).toEqual(REST)
    expect(
      cells[2]!.querySelector('[data-slot="day-mark-button"]')!.hasAttribute('aria-disabled'),
    ).toBe(false)
  })

  it('carries the band across a paused row’s rest columns only, as the cell’s own background', () => {
    mountRow(undefined, { rest: REST, paused: { lead: 'Paused.', reason: null } })
    const cell = document.querySelector<HTMLElement>('[data-testid="paused-row"]')!
    expect(cell.hasAttribute('data-rest')).toBe(true)
    // Wednesday (2 of 7) and Sunday (6 of 7): the band between each column's edges, inset.
    expect(cell.style.getPropertyValue('--rest-stops')).toBe(
      [
        'transparent calc(28.5714% + var(--rest-inset))',
        'var(--rest-paint) 0',
        'var(--rest-paint) calc(42.8571% - var(--rest-inset))',
        'transparent 0',
        'transparent calc(85.7143% + var(--rest-inset))',
        'var(--rest-paint) 0',
        'var(--rest-paint) calc(100.0000% - var(--rest-inset))',
        'transparent 0',
      ].join(', '),
    )
  })

  it('paints nothing on a paused row in a week without a rest day', () => {
    mountRow(undefined, { paused: { lead: 'Paused.', reason: null } })
    const cell = document.querySelector<HTMLElement>('[data-testid="paused-row"]')!
    expect(cell.hasAttribute('data-rest')).toBe(false)
    expect(cell.style.getPropertyValue('--rest-stops')).toBe('')
  })
})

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
  week: '2026-10-19',
  index: i,
  shade: false,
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

describe('TrackerRow’s name line (K342, K343)', () => {
  it('sets the chips on the name’s baseline, unfilled, 12u apart, on one line', () => {
    mountRow(undefined, { details: ['3 × 12 each side', '5 kg'] })
    const line = document.querySelector<HTMLElement>('[data-slot="name-line"]')!
    expect(line.className).toContain('items-baseline')
    expect(line.className).toContain('screen:flex-nowrap')
    expect(line.className).toContain('screen:gap-x-[calc(var(--u)*12)]')
    const chips = [...line.querySelectorAll<HTMLElement>('[data-testid="item-detail"]')]
    expect(chips.map((c) => c.textContent)).toEqual(['3 × 12 each side', '5 kg'])
    for (const chip of chips) {
      expect(chip.classList).toContain('screen:bg-transparent')
      expect(chip.classList).toContain('flex-none')
    }
  })

  it('measures its name line for the column, never its note’s, and holds the column’s floor', () => {
    mountRow('A note far longer than any name line ever is, which never widens the column')
    const th = document.querySelector<HTMLElement>('th[role="rowheader"]')!
    // The floor, 320u, on the cell: the grid's fit-content track is at least that.
    expect(th.className).toContain('screen:min-w-(--grid-name-w)')
    expect(th.className).toContain('folded:min-w-0')
    // The note's line takes no width in the measure.
    const note = document.querySelector<HTMLElement>('[data-testid="item-note"]')!
    expect(note.className).toContain('[contain:inline-size]')
  })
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

describe('TrackerRow’s hidden note (K335, NoteMark card)', () => {
  const corner = () => document.querySelector<HTMLElement>('[data-testid="item-hidden-note"]')

  it('has no note line, but a NoteMark after the chips, on the name’s line, named for the row', () => {
    mountRow(undefined, { hiddenNote: 'Slow **down**.', details: ['3 × 12', '5 kg'] })
    expect(document.querySelector('[data-testid="item-note"]')).toBeNull()
    const line = document.querySelector<HTMLElement>('[data-slot="name-line"]')!
    const mark = corner()!
    expect(mark.parentElement).toBe(line)
    expect(line.lastElementChild).toBe(mark)
    expect(mark.previousElementSibling!.textContent).toBe('5 kg')
    expect(mark.tagName).toBe('BUTTON')
    expect(mark.getAttribute('aria-label')).toBe('Push-ups: a hidden note')
    expect(mark.getAttribute('aria-haspopup')).toBe('dialog')
    expect(mark.getAttribute('aria-expanded')).toBe('false')
    expect(mark.getAttribute('data-slot')).toBe('note-mark')
    // The folded corner, 10u square, 0.3 of the name's line down, its target 44px round it.
    expect(mark.className).toContain('size-[max(10px,calc(var(--u)*10))]')
    expect(mark.className).toContain('mt-[calc(var(--row-name-lh)*0.3)]')
    expect(mark.className).toContain('flex-none')
    expect(mark.className).toContain('before:size-11')
    expect(mark.className).toContain('print:hidden')
    // Open, the corner alone closes it: the target goes, so it never lies over a box.
    expect(mark.className).toContain('aria-expanded:before:hidden')
    // The name's link keeps its own presses where the target reaches it.
    const link = line.querySelector<HTMLElement>('[data-testid="item-name"]')!
    expect(link.classList).toContain('relative')
    expect(link.classList).toContain('z-1')
    // Folded, the sticky name cell stands above the day cells while a panel is open in it.
    const cell = line.closest<HTMLElement>('[data-slot="row-lines"]')!.parentElement!
    expect(cell.className).toContain('folded:sticky')
    expect(cell.className).toContain('folded:has-[[data-slot=popover-content]]:z-5')
    const fold = mark.querySelector<HTMLElement>('span')!
    expect(fold.getAttribute('aria-hidden')).toBe('true')
    expect(fold.className).toContain('[clip-path:polygon(0_0,100%_0,100%_100%)]')
    expect(fold.className).toContain('bg-ink-secondary')
    expect(fold.className).toContain('group-aria-expanded:bg-ink')
  })

  it('opens the whole note, rendered, titled with the name, and says where to show it again', async () => {
    mountRow(undefined, { hiddenNote: 'Slow **down**. [Form video](https://example.com/push-ups)' })
    corner()!.focus()
    corner()!.click()
    await settle()
    expect(corner()!.getAttribute('aria-expanded')).toBe('true')
    const body = document.querySelector('[data-testid="item-hidden-note-body"]')!
    expect(body.innerHTML).toContain('<strong>down</strong>')
    expect(body.querySelector('a')!.getAttribute('target')).toBe('_blank')
    const panel = body.closest<HTMLElement>('[data-slot="popover-content"]')!
    expect(panel.querySelector('h2')!.textContent).toBe('Push-ups')
    expect(panel.textContent).toContain('Hidden in the week. Show it again on its page.')
  })

  it('has no corner while the note shows, or with no note to hide', () => {
    mountRow('Slow.')
    expect(corner()).toBeNull()
    wrapper!.unmount()
    mountRow(undefined, { hiddenNote: '' })
    expect(corner()).toBeNull()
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

  it('bands a paused stretch’s own rest columns only, measured across the stretch (K243)', () => {
    const days = [...DAYS, ...DAYS.map((d) => ({ ...d, key: `${d.key}b` }))]
    const line = { lead: 'Paused.', reason: null }
    mountRow(undefined, {
      days,
      marks: Array(14).fill(null),
      rest: [...REST, ...REST],
      paused: [...Array(7).fill(null), ...Array(7).fill(line)],
    })
    const cells = [...document.querySelectorAll<HTMLElement>('[data-testid="paused-row"]')]
    expect(cells).toHaveLength(1)
    expect(cells[0]!.style.getPropertyValue('--rest-stops')).toContain('28.5714%')
  })

  it('paints nothing on a paused row in a week without a rest day', () => {
    mountRow(undefined, { paused: { lead: 'Paused.', reason: null } })
    const cell = document.querySelector<HTMLElement>('[data-testid="paused-row"]')!
    expect(cell.hasAttribute('data-rest')).toBe(false)
    expect(cell.style.getPropertyValue('--rest-stops')).toBe('')
  })
})

describe('TrackerRow’s cells in today’s column (K352)', () => {
  const today = DAYS.map((d, i) => ({ ...d, isToday: i === 4 }))
  const flags = () => [...document.querySelectorAll('td')].map((c) => c.getAttribute('data-today'))

  it('flags today’s cell for the border, and no other day’s', () => {
    mountRow(undefined, { days: today })
    expect(flags()).toEqual([null, null, null, null, 'true', null, null])
    // The flag is the cell's: its DayMark keeps its own.
    expect(document.querySelectorAll('td[data-today] [data-slot="day-mark-button"]')).toHaveLength(
      1,
    )
  })

  it('flags today’s cell when its week doesn’t plan the item (K244)', () => {
    const planned = [true, true, true, true, false, true, true]
    mountRow(undefined, { days: today, planned })
    expect(document.querySelector('[data-testid="day-off"]')!.getAttribute('data-today')).toBe(
      'true',
    )
  })

  it('places today’s column inside a paused row’s single cell, as its share of the cell', () => {
    mountRow(undefined, { days: today, paused: { lead: 'Paused.', reason: null } })
    const cell = document.querySelector<HTMLElement>('[data-testid="paused-row"]')!
    expect(cell.getAttribute('data-today')).toBe('true')
    // Friday, 4 of 7: from 57.1429% of the cell, a seventh of it wide.
    expect(cell.style.getPropertyValue('--today-from')).toBe('57.1429%')
    expect(cell.style.getPropertyValue('--today-span')).toBe('14.2857%')
  })

  it('flags only the paused stretch that holds today, measured across that stretch (K243)', () => {
    const days = [
      ...DAYS.map((d) => ({ ...d, key: `${d.key}a` })),
      ...DAYS.map((d, i) => ({ ...d, isToday: i === 6 })),
    ]
    const knee = { lead: 'Paused.', reason: 'Knee.' }
    const rest = { lead: 'Paused until Mon 2 Nov.', reason: null }
    mountRow(undefined, {
      days,
      marks: Array(14).fill(null),
      paused: [...Array(7).fill(knee), ...Array(3).fill(null), ...Array(4).fill(rest)],
    })
    const cells = [...document.querySelectorAll<HTMLElement>('[data-testid="paused-row"]')]
    expect(cells.map((c) => c.getAttribute('data-today'))).toEqual([null, 'true'])
    expect(cells[1]!.style.getPropertyValue('--today-from')).toBe('75.0000%')
    expect(cells[1]!.style.getPropertyValue('--today-span')).toBe('25.0000%')
    expect(cells[0]!.style.getPropertyValue('--today-from')).toBe('')
  })

  it('flags nothing in a week without today', () => {
    mountRow(undefined, { paused: { lead: 'Paused.', reason: null } })
    expect(document.querySelectorAll('[data-today]')).toHaveLength(0)
  })
})

describe('TrackerRow in a rolling window (K243, K244)', () => {
  const days = [...DAYS, ...DAYS.map((d) => ({ ...d, key: `${d.key}b`, full: `${d.full}b` }))]

  it('has a cell per day, and no box on a day whose week doesn’t plan the item', () => {
    const planned = [...Array(7).fill(true), ...Array(7).fill(false)]
    mountRow(undefined, { days, marks: Array(14).fill(null), planned })
    expect(document.querySelectorAll('td')).toHaveLength(14)
    expect(document.querySelectorAll('[data-slot="day-mark-button"]')).toHaveLength(7)
    const off = document.querySelectorAll('[data-testid="day-off"]')
    expect(off).toHaveLength(7)
    expect(off[0]!.textContent).toBe('Day 1b, not in this week’s plan')
  })

  it('passes a press up as its column, counted across the window', async () => {
    mountRow(undefined, { days, marks: Array(14).fill(null) })
    document.querySelectorAll<HTMLElement>('[data-slot="day-mark-button"]')[9]!.click()
    await settle()
    const row = wrapper!.findComponent(TrackerRow)
    expect(row.emitted('toggle')?.[0]?.[0]).toBe(9)
  })

  it('reads each paused week’s sentence across that week’s days only', () => {
    const knee = { lead: 'Paused until Mon 14 Dec.', reason: 'Knee.' }
    const rest = { lead: 'Paused.', reason: null }
    mountRow(undefined, {
      days,
      marks: Array(14).fill(null),
      paused: [...Array(3).fill(null), ...Array(4).fill(knee), ...Array(7).fill(rest)],
    })
    const cells = [...document.querySelectorAll<HTMLElement>('[data-testid="paused-row"]')]
    expect(cells.map((c) => c.getAttribute('colspan'))).toEqual(['4', '7'])
    expect(cells.map((c) => c.style.gridColumn)).toEqual(['span 4', 'span 7'])
    expect(cells[0]!.textContent).toContain('Paused until Mon 14 Dec. Knee.')
    expect(document.querySelectorAll('[data-slot="day-mark-button"]')).toHaveLength(3)
  })
})

describe('TrackerRow’s shade on an even week’s days (K248)', () => {
  const days = [
    ...DAYS.map((d) => ({ ...d, shade: true })),
    ...DAYS.map((d) => ({ ...d, key: `${d.key}b`, full: `${d.full}b`, shade: false })),
  ]

  it('marks a shaded day’s cell, with a box or without one', () => {
    const planned = [...Array(6).fill(true), false, ...Array(7).fill(true)]
    mountRow(undefined, { days, marks: Array(14).fill(null), planned })
    const shaded = [...document.querySelectorAll('td')].map((td) => td.hasAttribute('data-shade'))
    expect(shaded).toEqual([...Array(7).fill(true), ...Array(7).fill(false)])
    expect(document.querySelector('[data-testid="day-off"]')!.hasAttribute('data-shade')).toBe(true)
  })

  it('shades a paused stretch in its shaded days’ columns only', () => {
    const knee = { lead: 'Paused.', reason: 'Knee.' }
    mountRow(undefined, {
      days,
      marks: Array(14).fill(null),
      paused: [...Array(3).fill(null), ...Array(11).fill(knee)],
    })
    const cell = document.querySelector<HTMLElement>('[data-testid="paused-row"]')!
    // Days 4 to 7 of its 11 are shaded: the first 36.3636%.
    expect(cell.hasAttribute('data-shade')).toBe(true)
    const stops = cell.style.getPropertyValue('--shade-stops')
    expect(stops.startsWith('transparent 0.0000%, var(--tile) 0, var(--tile) 9.0909%')).toBe(true)
    expect(stops.endsWith('var(--tile) 36.3636%, transparent 0')).toBe(true)
  })

  it('leaves a paused stretch with no shaded day unshaded', () => {
    const knee = { lead: 'Paused.', reason: 'Knee.' }
    mountRow(undefined, {
      days,
      marks: Array(14).fill(null),
      paused: [...Array(7).fill(null), ...Array(7).fill(knee)],
    })
    const cell = document.querySelector<HTMLElement>('[data-testid="paused-row"]')!
    expect(cell.hasAttribute('data-shade')).toBe(false)
    expect(cell.style.getPropertyValue('--shade-stops')).toBe('')
  })
})

describe('TrackerRow’s counted days, each by its own day’s plan (F13)', () => {
  const labels = () =>
    [...document.querySelectorAll('[data-slot="day-mark-button"]')].map((b) =>
      b.getAttribute('aria-label'),
    )

  it('counts each day against that day’s sets, and names a run’s day as recovery on its own day', () => {
    // Sets raised from 3 to 5 on Wednesday; the item a run on Sunday only.
    mountRow(undefined, {
      marks: ['partial-solid', null, 'partial-solid', null, null, null, 'great-solid'],
      counts: [1, 0, 1, 0, 0, 0, 2],
      sets: [3, 3, 5, 5, 5, 5, 5],
      recovery: [false, false, false, false, false, false, true],
    })
    const [monday, , wednesday, , , , sunday] = labels()
    expect(monday).toBe('Push-ups, Day 1, 1 of 3 sets')
    expect(wednesday).toBe('Push-ups, Day 3, 1 of 5 sets')
    expect(sunday).toBe('Push-ups, Day 7, 1 day of recovery')
  })
})

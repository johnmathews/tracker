import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import TrackerGrid from '@/components/TrackerGrid.vue'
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

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

function mountGrid(props: Record<string, unknown> = {}): VueWrapper {
  wrapper = mount(TrackerGrid, {
    props: {
      section: 'exercise',
      label: 'Exercise',
      tableLabel: 'Exercises, week of 19 October',
      items: [
        { id: 'pu', name: 'Push-ups', target: 3 },
        { id: 'sq', name: 'Squats', target: 2 },
      ],
      days: DAYS,
      marksFor: () => Array(7).fill(null),
      ...props,
    },
    attachTo: document.body,
  })
  return wrapper
}

describe('TrackerGrid (K120)', () => {
  it('has the names and the seven days, and no Remove column', () => {
    mountGrid()
    const table = wrapper!.get('table')
    expect(table.classes()).toContain(
      'screen:grid-cols-[var(--grid-name-w)_repeat(7,minmax(0,1fr))]',
    )
    expect(table.html()).not.toContain('--grid-remove-w')
    expect(table.findAll('col')).toHaveLength(8)
    const heads = table.findAll('thead th')
    expect(heads).toHaveLength(8)
    expect(heads.at(-1)!.get('[data-slot="day-name"]').text()).toBe('D7')
    expect(table.text()).not.toContain('Remove')
    for (const row of table.findAll('tbody tr')) expect(row.findAll('td')).toHaveLength(7)
  })

  it('passes a day’s press up as the item, the day and the press, and emits nothing else', async () => {
    mountGrid()
    const cell = wrapper!.findAll('[data-slot="day-mark-button"]')[8]!
    await cell.trigger('click')
    await cell.trigger('keydown', { key: 'Backspace' })
    await cell.trigger('keydown', { key: 'Delete' })
    expect(wrapper!.emitted('toggle')).toEqual([
      ['sq', 1, 'add'],
      ['sq', 1, 'back'],
      ['sq', 1, 'empty'],
    ])
    expect(Object.keys(wrapper!.emitted())).not.toContain('remove')
  })
})

describe('TrackerGrid, a rest day (K218, K223, K224)', () => {
  const REST = [false, false, true, false, false, false, false]
  const names = () => wrapper!.findAll('[data-slot="rest-day-button"]')
  /** What a screen reader hears for a button: its text, leaving out what is aria-hidden. */
  const spoken = (el: Element): string => {
    const copy = el.cloneNode(true) as Element
    for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove()
    return copy.textContent!
  }
  const heads = () => wrapper!.findAll('[data-testid="day-head"]')

  it('makes each day’s name a button named for its day with ", rest day", pressed on a rest day', () => {
    const days = DAYS.map((d, i) => ({ ...d, isToday: i === 4 }))
    mountGrid({
      days,
      restDays: REST,
      lockedDays: [true, false, false, false, false, false, false],
      metDays: [false, true, false, false, false, false, false],
    })
    expect(names()).toHaveLength(7)
    // Each starts with the name on screen, then the date (from `full`, "Day 1" here).
    expect(names().map((b) => spoken(b.element))).toEqual([
      'D1 1, locked, rest day',
      'D2 2, daily goal met, rest day',
      'D3 3, rest day',
      'D4 4, rest day',
      'D5 5, today, rest day',
      'D6 6, rest day',
      'D7 7, rest day',
    ])
    expect(names().some((b) => b.attributes('aria-label') !== undefined)).toBe(false)
    expect(names().map((b) => b.attributes('aria-pressed'))).toEqual(REST.map((r) => String(r)))
    expect(names().every((b) => b.attributes('type') === 'button')).toBe(true)
    // The visible name stays "D3"; "rest" sits under it, hidden from a screen reader, which hears
    // the pressed state.
    const wed = names()[2]!
    expect(wed.get('[data-slot="day-name"]').text()).toBe('D3')
    expect(wed.get('[data-slot="rest-word"]').text()).toBe('rest')
    expect(wed.get('[data-slot="rest-word"]').attributes('aria-hidden')).toBe('true')
    expect(names()[3]!.find('[data-slot="rest-word"]').exists()).toBe(false)
    // The header itself keeps today's aria-current; the name says it too.
    expect(heads()[4]!.attributes('aria-current')).toBe('date')
  })

  it('shows a rest day as rest even when its marks meet the pick: rest ink, no pen, no underline', () => {
    mountGrid({ restDays: REST, metDays: [false, false, true, true, false, false, false] })
    const wed = names()[2]!.get('[data-slot="day-name"]')
    expect(wed.classes()).toContain('text-rest')
    expect(wed.classes()).not.toContain('text-pen')
    expect(wed.classes()).not.toContain('underline')
    expect(spoken(names()[2]!.element)).toBe('D3 3, rest day')
    expect(heads()[2]!.attributes('data-met')).toBeUndefined()
    expect(heads()[2]!.attributes('data-rest')).toBe('')
    // Thursday, met and not rest, keeps pen and its underline.
    const thu = names()[3]!.get('[data-slot="day-name"]')
    expect(thu.classes()).toEqual(expect.arrayContaining(['text-pen', 'underline']))
    expect(heads()[3]!.attributes('data-met')).toBe('true')
    expect(heads()[3]!.attributes('data-rest')).toBeUndefined()
  })

  it('emits toggle-rest with the day on a press, and nothing on a locked day', async () => {
    mountGrid({ lockedDays: [true, false, false, false, false, false, false] })
    await names()[2]!.trigger('click')
    expect(wrapper!.emitted('toggle-rest')).toEqual([[2]])
    expect(names()[0]!.attributes('aria-disabled')).toBe('true')
    expect(names()[0]!.classes()).toContain('cursor-default')
    expect(
      names()[0]!
        .classes()
        .some((c) => c.startsWith('hover:')),
    ).toBe(false)
    await names()[0]!.trigger('click')
    expect(wrapper!.emitted('toggle-rest')).toEqual([[2]])
    expect(wrapper!.emitted('toggle')).toBeUndefined()
  })

  it('marks the rest column’s heading and every row’s cell for the band, as their own background', () => {
    mountGrid({ restDays: REST })
    const rows = wrapper!.findAll('tbody tr')
    for (const row of rows) {
      const cells = row.findAll('td')
      expect(cells.map((c) => c.attributes('data-rest') !== undefined)).toEqual(REST)
    }
    expect(heads().map((h) => h.attributes('data-rest') !== undefined)).toEqual(REST)
    // Marks still work on a rest day: its boxes press.
    const box = rows[0]!.findAll('[data-slot="day-mark-button"]')[2]!
    expect(box.attributes('aria-disabled')).toBeUndefined()
  })

  it('puts the day names in the grid’s one tab stop: Up from Monday’s box reaches Monday’s name', async () => {
    mountGrid()
    const monday = wrapper!.findAll('[data-slot="day-mark-button"]')[0]!
    ;(monday.element as HTMLElement).focus()
    await monday.trigger('keydown', { key: 'ArrowUp' })
    expect(document.activeElement).toBe(names()[0]!.element)
    expect(wrapper!.findAll('[tabindex="0"]')).toHaveLength(1)
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import TrackerGrid from '@/components/TrackerGrid.vue'
import { OPEN_GROUPS_KEY } from '@/composables/openGroups'
import type { Mark } from '@/lib/storage'
import type { Day } from '@/stores/planner'

/** Groups in the week (K277 to K280): folded and open rows, and a drop that groups. */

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

const ITEMS = [
  { id: 'be', name: 'Back extensions', target: 3 },
  { id: 'pu', name: 'Push Ups', target: 3, group: 'Push Ups' },
  { id: 'sw', name: 'Sideways', target: 3, group: 'Push Ups' },
  { id: 'ds', name: 'Deep Squats', target: 3 },
]
const _ = null
const MARKS: Record<string, (Mark | null)[]> = {
  pu: ['great-solid', 'partial-solid', _, _, _, _, _],
  sw: ['partial-solid', 'missed', _, _, _, _, _],
}
const COUNTS: Record<string, number[]> = { pu: [3, 1, 0, 0, 0, 0, 0], sw: [2, 0, 0, 0, 0, 0, 0] }

let wrapper: VueWrapper | undefined

beforeEach(() => localStorage.clear())
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function mountGrid(props: Record<string, unknown> = {}): VueWrapper {
  wrapper = mount(TrackerGrid, {
    props: {
      section: 'exercise',
      label: 'Exercise',
      tableLabel: 'Exercises, week of 19 October',
      items: ITEMS,
      days: DAYS,
      marksFor: (id: string) => MARKS[id] ?? Array(7).fill(null),
      countsFor: (id: string) => COUNTS[id] ?? Array(7).fill(0),
      groups: true,
      reduced: true,
      ...props,
    },
    attachTo: document.body,
  })
  return wrapper
}

const toggle = () => wrapper!.get('[data-testid="group-toggle"]')
const names = () => wrapper!.findAll('[data-testid="item-name"]').map((n) => n.text())

describe('a group in the week (K277 to K279)', () => {
  it('is folded at first: its name, its items’ names, and one box a day', () => {
    mountGrid()
    expect(names()).toEqual(['Back extensions', 'Deep Squats'])
    expect(toggle().attributes('aria-expanded')).toBe('false')
    expect(toggle().attributes('aria-label')).toBe('Push Ups: Push Ups, Sideways. A group of 2.')
    expect(wrapper!.get('[data-testid="group-names"]').text()).toBe('Push Ups Sideways')
    const days = wrapper!.findAll('[data-testid="group-day"]')
    expect(days).toHaveLength(7)
    // Monday: 3 + 2 sets, the best mark great. Tuesday: 1 set and a plain missed mark.
    expect([days[0]!.attributes('data-count'), days[0]!.attributes('data-mark')]).toEqual([
      '5',
      'great',
    ])
    expect([days[1]!.attributes('data-count'), days[1]!.attributes('data-mark')]).toEqual([
      '2',
      'partial',
    ])
    expect(days[2]!.attributes('data-count')).toBeUndefined()
    // A summary, hidden from a screen reader, which reads the items in the heading's name.
    expect(days.every((d) => d.attributes('aria-hidden') === 'true')).toBe(true)
  })

  it('opens on a press anywhere on the row, never marks, and stays open on this device', async () => {
    mountGrid()
    await wrapper!.findAll('[data-testid="group-day"]')[0]!.trigger('click')
    expect(wrapper!.emitted('toggle')).toBeUndefined()
    expect(toggle().attributes('aria-expanded')).toBe('true')
    expect(names()).toEqual(['Back extensions', 'Push Ups', 'Sideways', 'Deep Squats'])
    // Open, the heading drops its names and its boxes; its items are in, with their rule.
    expect(wrapper!.find('[data-testid="group-names"]').exists()).toBe(false)
    expect(wrapper!.find('[data-testid="group-day"]').exists()).toBe(false)
    expect(wrapper!.findAll('tr[data-member]')).toHaveLength(2)
    expect(JSON.parse(localStorage.getItem(OPEN_GROUPS_KEY)!)).toEqual(['exercise|g:push ups'])
    wrapper!.unmount()
    mountGrid()
    expect(toggle().attributes('aria-expanded')).toBe('true')
    await toggle().trigger('click')
    expect(toggle().attributes('aria-expanded')).toBe('false')
  })

  it('leaves a day whose week plans none of its items without a box', () => {
    mountGrid({ plannedFor: () => [true, false, true, true, true, true, true] })
    const days = wrapper!.findAll('[data-testid="group-day"]')
    expect(days[1]!.find('[data-slot="day-mark-box"]').exists()).toBe(false)
    expect(days[0]!.find('[data-slot="day-mark-box"]').exists()).toBe(true)
  })

  it('makes the heading’s button its cell’s stop in the grid’s keys', async () => {
    mountGrid()
    const be = wrapper!.findAll('[data-slot="item-link"]')[0]!.element as HTMLElement
    be.focus()
    be.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    expect(document.activeElement).toBe(toggle().element)
  })
})

describe('making a group in Edit plan (K280)', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const tr = this.closest('tr[data-row-key]')
      const rows = [...document.querySelectorAll('tr[data-row-key]')]
      const top = tr ? 100 + rows.indexOf(tr) * 100 : 0
      return {
        top,
        bottom: top + 100,
        left: 0,
        right: 800,
        width: 800,
        height: 100,
        x: 0,
        y: top,
        toJSON: () => ({}),
      }
    })
    vi.stubGlobal('requestAnimationFrame', () => 1)
    vi.stubGlobal('cancelAnimationFrame', () => {})
  })

  const grip = (name: string) =>
    wrapper!
      .findAll('[data-slot="row-grip"]')
      .find((g) => g.attributes('aria-label') === `Move ${name}`)!
  const pointer = (type: string, clientY: number, target: EventTarget = window) =>
    target.dispatchEvent(new MouseEvent(type, { clientY, bubbles: true, cancelable: true }))

  it('groups a row let go over another row’s middle, named after it, with a tag that says so', async () => {
    mountGrid({ arrange: true })
    // Rows: Back extensions 100–200, Push Ups (folded) 200–300, Deep Squats 300–400.
    pointer('pointerdown', 350, grip('Deep Squats').element)
    pointer('pointermove', 150)
    await nextTick()
    expect(wrapper!.get('[data-slot="row-onto-tag"]').text()).toBe('Group with Back extensions')
    pointer('pointerup', 150)
    await nextTick()
    const saved = wrapper!.emitted('arrange')![0]![0] as { id: string; group?: string }[]
    expect(saved.map((it) => [it.id, it.group])).toEqual([
      ['ds', 'Back extensions'],
      ['be', 'Back extensions'],
      ['pu', 'Push Ups'],
      ['sw', 'Push Ups'],
    ])
    expect(wrapper!.emitted('announce')!.at(-1)![0]).toBe('Deep Squats is in Back extensions now.')
  })

  it('adds a row let go over a group to its top', async () => {
    mountGrid({ arrange: true })
    pointer('pointerdown', 150, grip('Back extensions').element)
    pointer('pointermove', 250)
    await nextTick()
    expect(wrapper!.get('[data-slot="row-onto-tag"]').text()).toBe('Add to Push Ups')
    pointer('pointerup', 250)
    const saved = wrapper!.emitted('arrange')![0]![0] as { id: string; group?: string }[]
    expect(saved.map((it) => it.id)).toEqual(['be', 'pu', 'sw', 'ds'])
    expect(saved[0]!.group).toBe('Push Ups')
  })

  it('moves a folded group whole, by its heading’s grip and the keys', async () => {
    mountGrid({ arrange: true })
    await grip('Push Ups').trigger('keydown', { key: ' ' })
    await grip('Push Ups').trigger('keydown', { key: 'ArrowUp' })
    await nextTick()
    await grip('Push Ups').trigger('keydown', { key: ' ' })
    const saved = wrapper!.emitted('arrange')![0]![0] as { id: string }[]
    expect(saved.map((it) => it.id)).toEqual(['pu', 'sw', 'be', 'ds'])
  })

  it('a press on the heading’s grip doesn’t fold it', async () => {
    mountGrid({ arrange: true })
    await grip('Push Ups').trigger('click')
    expect(toggle().attributes('aria-expanded')).toBe('false')
  })
})

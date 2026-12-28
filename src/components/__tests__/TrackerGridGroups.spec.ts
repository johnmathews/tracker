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

describe('a group’s lines (K340)', () => {
  it('counts a folded group’s names as a second line, cut to one, and an open one not', async () => {
    mountGrid()
    expect(wrapper!.get('table').attributes('data-two-lines')).toBe('')
    expect(wrapper!.get('[data-testid="group-names"]').classes()).toEqual(
      expect.arrayContaining(['screen:truncate', 'screen:h-(--row-note-lh)']),
    )
    await toggle().trigger('click')
    expect(wrapper!.get('table').attributes('data-two-lines')).toBeUndefined()
  })

  it('leaves its names line out of the name column’s measure, and sets its number at the pill’s size (K342, K343)', () => {
    mountGrid()
    expect(wrapper!.get('[data-testid="group-names"]').classes()).toContain(
      'screen:[contain:inline-size]',
    )
    const heading = wrapper!.get('[data-testid="group-toggle"]').element.closest('th')!
    expect(heading.className).toContain('screen:min-w-(--grid-name-w)')
    const count = wrapper!
      .findAll('[data-testid="group-day"]')[0]!
      .get('[data-slot="day-mark-count"]')
    expect(count.element.tagName).toBe('SPAN')
    expect(count.text()).toBe('5')
    expect(count.classes()).toContain('text-(length:--detail-text)')
  })
})

describe('the name column (K343)', () => {
  it('is the widest name line, from 344u to 40% of the grid', () => {
    mountGrid()
    expect(wrapper!.get('table').classes()).toContain(
      'screen:grid-cols-[var(--grid-name-track)_repeat(var(--days),minmax(0,1fr))]',
    )
  })
})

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

  it('counts a member as a run only on the days it is one (F13)', () => {
    // Push Ups a run on Tuesday alone, as a rolling window's two weeks can have it.
    mountGrid({
      countsFor: (id: string) => (id === 'pu' ? [3, 2, 0, 0, 0, 0, 0] : COUNTS[id]),
      recoveryFor: (item: { id: string }) =>
        Array.from({ length: 7 }, (_, i) => item.id === 'pu' && i === 1),
    })
    const days = wrapper!.findAll('[data-testid="group-day"]')
    // Monday: 3 sets and 2. Tuesday: a run's day counts 1, and the missed mark 1.
    expect(days.slice(0, 2).map((d) => d.attributes('data-count'))).toEqual(['5', '2'])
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
  const pointer = (type: string, clientY: number, target: EventTarget = window, clientX = 0) =>
    target.dispatchEvent(
      new MouseEvent(type, { clientX, clientY, bubbles: true, cancelable: true }),
    )

  it('groups a row slid right with the one above its place, named after it, with a tag that says so (K378)', async () => {
    mountGrid({ arrange: true })
    // Rows: Back extensions 100–200, Push Ups (folded) 200–300, Deep Squats 300–400.
    pointer('pointerdown', 350, grip('Deep Squats').element)
    // Up to under Back extensions, past Push Ups' middle: a move, and the tag says how to group.
    pointer('pointermove', 260)
    pointer('pointermove', 240)
    await nextTick()
    const tag = () => wrapper!.get('[data-slot="row-onto-tag"]').text()
    expect(tag()).toBe('Slide right to group')
    expect(wrapper!.find('[data-onto]').exists()).toBe(false)
    pointer('pointermove', 240, window, 35)
    await nextTick()
    expect(tag()).toBe('Slide right to group')
    pointer('pointermove', 240, window, 36)
    await nextTick()
    expect(tag()).toBe('Group with Back extensions')
    expect(wrapper!.get('[data-onto]').attributes('data-row-key')).toBe('i:be')
    // The row follows, no further than that; back to the left, it is a move again.
    pointer('pointermove', 240, window, 90)
    await nextTick()
    expect(wrapper!.get('[data-lifted]').attributes('style')).toContain('--row-dx: 36px')
    pointer('pointermove', 240, window, 10)
    await nextTick()
    expect(tag()).toBe('Slide right to group')
    pointer('pointermove', 240, window, 40)
    pointer('pointerup', 240)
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

  it('adds a row slid right under a group to its top', async () => {
    mountGrid({ arrange: true })
    pointer('pointerdown', 150, grip('Back extensions').element)
    pointer('pointermove', 250, window, 40)
    await nextTick()
    expect(wrapper!.get('[data-slot="row-onto-tag"]').text()).toBe('Add to Push Ups')
    pointer('pointerup', 250)
    const saved = wrapper!.emitted('arrange')![0]![0] as { id: string; group?: string }[]
    expect(saved.map((it) => it.id)).toEqual(['be', 'pu', 'sw', 'ds'])
    expect(saved[0]!.group).toBe('Push Ups')
  })

  it('only moves a row dragged straight, wherever it is let go (K378)', async () => {
    for (const y of [110, 150, 190, 210, 250, 290]) {
      mountGrid({ arrange: true })
      pointer('pointerdown', 350, grip('Deep Squats').element)
      pointer('pointermove', y)
      pointer('pointerup', y)
      await nextTick()
      const saved = wrapper!.emitted('arrange')![0]![0] as { id: string; group?: string }[]
      expect(saved.find((it) => it.id === 'ds')!.group, `${y}`).toBeUndefined()
      wrapper!.unmount()
    }
  })

  it('scrolls the page near its foot only once the row goes that way, not as it slides right (K387)', async () => {
    let tick: FrameRequestCallback = () => {}
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => ((tick = f), 1))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const by = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
    vi.stubGlobal('innerHeight', 380)
    mountGrid({ arrange: true })
    pointer('pointerdown', 350, grip('Deep Squats').element)
    pointer('pointermove', 350, window, 40)
    tick(0)
    expect(by).not.toHaveBeenCalled()
    pointer('pointermove', 356, window, 40)
    tick(16)
    expect(by).toHaveBeenCalledWith(0, 8)
    pointer('pointercancel', 356)
    by.mockRestore()
    vi.unstubAllGlobals()
  })

  it('has no tag, and no slide, for a group’s heading', async () => {
    mountGrid({ arrange: true })
    pointer('pointerdown', 250, grip('Push Ups').element)
    pointer('pointermove', 150, window, 60)
    await nextTick()
    expect(wrapper!.find('[data-slot="row-onto-tag"]').exists()).toBe(false)
    expect(wrapper!.get('[data-lifted]').attributes('style')).not.toContain('--row-dx')
    pointer('pointercancel', 150)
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

  it('opens the name of a group a drop just made, selected (K282)', async () => {
    mountGrid({ arrange: true })
    pointer('pointerdown', 350, grip('Deep Squats').element)
    pointer('pointermove', 150, window, 40)
    await nextTick()
    pointer('pointerup', 150)
    const saved = wrapper!.emitted('arrange')![0]![0] as typeof ITEMS
    await wrapper!.setProps({ items: saved })
    await nextTick()
    await nextTick()
    const name = wrapper!
      .findAll<HTMLElement>('[data-testid="group-name-field"]')
      .find((f) => f.text() === 'Back extensions')!
    expect(document.activeElement).toBe(name.element)
    expect(window.getSelection()!.toString()).toBe('Back extensions')
    // A pointer led there: no ring.
    expect(name.attributes('data-pointer')).toBe('')
  })

  it('opens no name for a row added to a group that was there', async () => {
    mountGrid({ arrange: true })
    pointer('pointerdown', 150, grip('Back extensions').element)
    pointer('pointermove', 250)
    await nextTick()
    pointer('pointerup', 250)
    await wrapper!.setProps({ items: wrapper!.emitted('arrange')![0]![0] as typeof ITEMS })
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(document.body)
  })
})

describe('renaming a group in Edit plan (K282)', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView ??= () => {}
  })
  const field = () => wrapper!.get<HTMLElement>('[data-testid="group-name-field"]')
  async function type(text: string): Promise<void> {
    field().element.textContent = text
    await field().trigger('input')
  }

  it('is the heading’s name as its field, named for the group, only in Edit plan', () => {
    mountGrid()
    expect(wrapper!.find('[data-testid="group-name-field"]').exists()).toBe(false)
    wrapper!.unmount()
    mountGrid({ arrange: true })
    expect(field().text()).toBe('Push Ups')
    expect(field().attributes()).toMatchObject({
      role: 'textbox',
      'aria-label': 'Group name, Push Ups',
      tabindex: '0',
    })
    // The button keeps its name, and holds the chevron alone; the names under it are its words.
    expect(toggle().attributes('aria-label')).toBe('Push Ups: Push Ups, Sideways. A group of 2.')
    expect(toggle().text()).toBe('')
    expect(wrapper!.get('[data-testid="group-names"]').attributes('aria-hidden')).toBe('true')
  })

  it('saves a new name on Enter, trimmed, and puts focus on the heading’s button', async () => {
    // The section saves the name as it comes, so the rows change in the same tick.
    mountGrid({
      arrange: true,
      'onRename-group': (_key: string, name: string) =>
        void wrapper!.setProps({
          items: ITEMS.map((it) => (it.group ? { ...it, group: name } : it)),
        }),
    })
    field().element.focus()
    await type('  Pushes  ')
    await field().trigger('keydown', { key: 'Enter' })
    expect(wrapper!.emitted('rename-group')).toEqual([['g:push ups', 'Pushes']])
    await nextTick()
    expect(document.activeElement).toBe(toggle().element)
    expect(toggle().attributes('aria-label')).toBe('Pushes: Push Ups, Sideways. A group of 2.')
    // Focus leaving the field after Enter saves nothing more.
    expect(wrapper!.emitted('rename-group')).toHaveLength(1)
  })

  it('puts the name back on Escape, and saves nothing', async () => {
    mountGrid({ arrange: true })
    field().element.focus()
    await type('Pushes')
    await field().trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(field().text()).toBe('Push Ups')
    expect(wrapper!.emitted('rename-group')).toBeUndefined()
    await nextTick()
    expect(document.activeElement).toBe(toggle().element)
  })

  it('saves on a click away, and an empty or unchanged name saves nothing', async () => {
    mountGrid({ arrange: true })
    await type('   ')
    await field().trigger('blur')
    await type('Push Ups')
    await field().trigger('blur')
    expect(wrapper!.emitted('rename-group')).toBeUndefined()
    await nextTick()
    expect(field().text()).toBe('Push Ups')
    await type('push ups')
    await field().trigger('blur')
    expect(wrapper!.emitted('rename-group')).toEqual([['g:push ups', 'push ups']])
  })

  it('keeps a renamed open group open', async () => {
    mountGrid({ arrange: true })
    await toggle().trigger('click')
    expect(toggle().attributes('aria-expanded')).toBe('true')
    await type('Pushes')
    await field().trigger('blur')
    await wrapper!.setProps({
      items: ITEMS.map((it) => (it.group ? { ...it, group: 'Pushes' } : it)),
    })
    expect(toggle().attributes('aria-expanded')).toBe('true')
  })

  it('a press on the name edits it and never folds the group; the chevron still does', async () => {
    mountGrid({ arrange: true })
    await field().trigger('click')
    expect(toggle().attributes('aria-expanded')).toBe('false')
    await toggle().trigger('click')
    expect(toggle().attributes('aria-expanded')).toBe('true')
  })

  /** As TrackerSection does: the section saves the name, so the rows change in the same tick. */
  function saving(items: typeof ITEMS): Record<string, unknown> {
    return {
      arrange: true,
      'onRename-group': (key: string, name: string) =>
        void wrapper!.setProps({
          items: items.map((it) =>
            it.group && `g:${it.group.toLowerCase()}` === key ? { ...it, group: name } : it,
          ),
        }),
    }
  }
  const rowKey = (el: Element | null) => el?.closest('tr')?.getAttribute('data-row-key')

  it('keeps focus on the chevron a press moved it to from a renamed name, in the renamed row', async () => {
    mountGrid(saving(ITEMS))
    field().element.focus()
    await type('Pushes')
    // Focus moves from the name to the heading's chevron, in the row the rename draws again.
    ;(toggle().element as HTMLElement).focus()
    expect(wrapper!.emitted('rename-group')).toEqual([['g:push ups', 'Pushes']])
    await nextTick()
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement).toBe(toggle().element)
    expect(rowKey(document.activeElement)).toBe('g:pushes')
  })

  it('keeps focus on the grip Tab reached from a renamed name, in the renamed row', async () => {
    mountGrid(saving(ITEMS))
    field().element.focus()
    await type('Pushes')
    wrapper!.get<HTMLElement>('tr[data-group-row] [data-slot="row-grip"]').element.focus()
    await nextTick()
    expect(document.activeElement?.getAttribute('data-slot')).toBe('row-grip')
    expect(rowKey(document.activeElement)).toBe('g:pushes')
  })

  it('leaves focus where a click away put it, and Escape in another group stays there', async () => {
    const two = [
      { id: 'pu', name: 'Push Ups', target: 3, group: 'Alpha' },
      { id: 'sw', name: 'Sideways', target: 3, group: 'Alpha' },
      { id: 'ds', name: 'Deep Squats', target: 3, group: 'Beta' },
    ]
    mountGrid({ ...saving(two), items: two })
    const fields = () => wrapper!.findAll<HTMLElement>('[data-testid="group-name-field"]')
    fields()[0]!.element.focus()
    fields()[0]!.element.textContent = 'Gamma'
    await fields()[0]!.trigger('input')
    // A click away: focus leaves the row, so the rename sends it nowhere.
    fields()[0]!.element.blur()
    expect(wrapper!.emitted('rename-group')).toEqual([['g:alpha', 'Gamma']])
    await nextTick()
    expect(document.activeElement).toBe(document.body)
    // Escape in Beta's name: focus on Beta's button, not on the renamed Gamma's.
    const beta = fields().find((f) => rowKey(f.element) === 'g:beta')!
    beta.element.focus()
    await beta.trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(document.activeElement?.getAttribute('data-slot')).toBe('group-toggle')
    expect(rowKey(document.activeElement)).toBe('g:beta')
  })

  it('keeps the name in the Tab order, outside the grid’s keys', async () => {
    mountGrid({ arrange: true })
    await nextTick()
    expect(field().attributes('tabindex')).toBe('0')
    field().element.focus()
    field().element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    expect(document.activeElement).toBe(field().element)
  })
})

describe('a folded group’s recommended days (K415)', () => {
  it('colours an empty box while one of its items is still to do that day, and none once open', async () => {
    const on = (...days: number[]) => Array.from({ length: 7 }, (_, i) => days.includes(i))
    // Monday has marks, so its box is never in the colour.
    mountGrid({
      recommendedFor: (item: { id: string }) =>
        item.id === 'pu' ? on(0, 3) : item.id === 'sw' ? on(5) : on(),
    })
    const coloured = () =>
      wrapper!
        .findAll('[data-testid="group-day"]')
        .flatMap((d, i) => (d.find('[data-recommended]').exists() ? [i] : []))
    expect(coloured()).toEqual([3, 5])
    await toggle().trigger('click')
    expect(coloured()).toEqual([])
  })
})

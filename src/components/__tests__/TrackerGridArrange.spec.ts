import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import TrackerGrid from '@/components/TrackerGrid.vue'
import { GRIP_HELP } from '@/components/ui/row-grip'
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

const ITEMS = [
  { id: 'pu', name: 'Push-ups', target: 3 },
  { id: 'sq', name: 'Squats', target: 2 },
  { id: 'pl', name: 'Pull-ups', target: 2 },
]

let wrapper: VueWrapper | undefined

beforeEach(() => {
  // Each row is 100px tall, one under the other from the table's top at 0 (jsdom has no layout).
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const tr = this.closest('tr[data-row-key]') as HTMLTableRowElement | null
    const rows = [...document.querySelectorAll('tr[data-row-key]')]
    const i = tr ? rows.indexOf(tr) : 0
    const top = tr ? 100 + i * 100 : 0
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
      marksFor: () => Array(7).fill(null),
      arrange: true,
      reduced: true,
      ...props,
    },
    attachTo: document.body,
  })
  return wrapper
}

const names = (w: VueWrapper) => w.findAll('[data-testid="item-name"]').map((n) => n.text())
const grip = (w: VueWrapper, i: number) => w.findAll('[data-slot="row-grip"]')[i]!
const said = (w: VueWrapper) => (w.emitted('announce') ?? []).map((e) => e[0])

describe('moving rows in Edit plan (K276)', () => {
  it('gives each row a grip named for it, described by the keys, in the Tab order', async () => {
    mountGrid()
    await nextTick()
    const grips = wrapper!.findAll('[data-slot="row-grip"]')
    expect(grips.map((g) => g.attributes('aria-label'))).toEqual([
      'Move Push-ups',
      'Move Squats',
      'Move Pull-ups',
    ])
    const help = document.getElementById(grips[0]!.attributes('aria-describedby')!)!
    expect(help.textContent).toBe(GRIP_HELP)
    // The grid parks its cells' other controls at -1; grips keep their own place.
    for (const g of grips) expect(g.attributes('tabindex')).toBeUndefined()
  })

  it('has no grips outside Edit plan', () => {
    mountGrid({ arrange: false })
    expect(wrapper!.find('[data-slot="row-grip"]').exists()).toBe(false)
  })

  it('picks a row up with Space, moves it with the arrows, and saves it with Space', async () => {
    mountGrid()
    const first = grip(wrapper!, 0)
    await first.trigger('keydown', { key: ' ' })
    expect(said(wrapper!).at(-1)).toBe('Push-ups picked up, 1 of 3. Up and Down move it.')
    expect(first.attributes('aria-pressed')).toBe('true')
    await first.trigger('keydown', { key: 'ArrowUp' })
    expect(said(wrapper!).at(-1)).toBe('Push-ups, 1 of 3.')
    await grip(wrapper!, 0).trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(names(wrapper!)).toEqual(['Squats', 'Push-ups', 'Pull-ups'])
    expect(said(wrapper!).at(-1)).toBe('Push-ups, 2 of 3.')
    // Nothing is saved while it is carried.
    expect(wrapper!.emitted('arrange')).toBeUndefined()
    await grip(wrapper!, 1).trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    await grip(wrapper!, 2).trigger('keydown', { key: 'Enter' })
    expect(said(wrapper!).at(-1)).toBe('Push-ups put down.')
    const saved = wrapper!.emitted('arrange')![0]![0] as { id: string }[]
    expect(saved.map((it) => it.id)).toEqual(['sq', 'pl', 'pu'])
  })

  it('puts the row back with Escape, and saves nothing', async () => {
    mountGrid()
    await grip(wrapper!, 2).trigger('keydown', { key: ' ' })
    await grip(wrapper!, 2).trigger('keydown', { key: 'ArrowUp' })
    await nextTick()
    expect(names(wrapper!)).toEqual(['Push-ups', 'Pull-ups', 'Squats'])
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    grip(wrapper!, 1).element.dispatchEvent(escape)
    // Taken, so Edit plan's own Escape (the bar's) leaves it alone.
    expect(escape.defaultPrevented).toBe(true)
    await nextTick()
    expect(names(wrapper!)).toEqual(['Push-ups', 'Squats', 'Pull-ups'])
    expect(said(wrapper!).at(-1)).toBe('Pull-ups put back.')
    expect(wrapper!.emitted('arrange')).toBeUndefined()
  })

  it('puts a carried row down where it is when focus leaves it', async () => {
    vi.useFakeTimers()
    mountGrid()
    await grip(wrapper!, 0).trigger('keydown', { key: ' ' })
    await grip(wrapper!, 0).trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    await grip(wrapper!, 1).trigger('focusout')
    ;(wrapper!.find('[data-testid="item-name"]').element as HTMLElement).focus()
    vi.runAllTimers()
    vi.useRealTimers()
    const saved = wrapper!.emitted('arrange')![0]![0] as { id: string }[]
    expect(saved.map((it) => it.id)).toEqual(['sq', 'pu', 'pl'])
  })

  it('picking up another row puts the first one down', async () => {
    mountGrid()
    await grip(wrapper!, 0).trigger('keydown', { key: ' ' })
    await grip(wrapper!, 0).trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    await grip(wrapper!, 2).trigger('keydown', { key: ' ' })
    expect(wrapper!.emitted('arrange')).toHaveLength(1)
    expect(said(wrapper!).at(-1)).toBe('Pull-ups picked up, 3 of 3. Up and Down move it.')
  })

  it('leaves other keys alone, and arrows on a row not picked up', async () => {
    mountGrid()
    const ev = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
    grip(wrapper!, 0).element.dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(false)
    await grip(wrapper!, 0).trigger('keydown', { key: ' ' })
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    grip(wrapper!, 0).element.dispatchEvent(tab)
    expect(tab.defaultPrevented).toBe(false)
  })

  /** A pointer event as jsdom can make one: a MouseEvent with the pointer's type. */
  function pointer(type: string, clientY: number, target: EventTarget = window): void {
    target.dispatchEvent(
      new MouseEvent(type, { clientY, bubbles: true, cancelable: true, button: 0 }),
    )
  }

  it('drags a row by its grip, the others opening a gap, and saves where it lands', async () => {
    mountGrid()
    await nextTick()
    // Pull-ups' grip, at the row's middle (300–400), up to Push-ups' upper half.
    pointer('pointerdown', 350, grip(wrapper!, 2).element)
    pointer('pointermove', 352)
    await nextTick()
    expect(wrapper!.find('[data-slot="row-lift"]').exists()).toBe(false)
    pointer('pointermove', 120)
    await nextTick()
    expect(wrapper!.find('table').attributes('data-dragging')).toBe('')
    expect(wrapper!.find('[data-slot="row-lift"]').exists()).toBe(true)
    const rows = wrapper!.findAll('tbody tr')
    expect(rows[2]!.attributes('data-lifted')).toBe('')
    // Push-ups and Squats each slide a row down to open the gap.
    expect(rows[0]!.attributes('style')).toContain('--row-dy: 100px')
    expect(rows[1]!.attributes('style')).toContain('--row-dy: 100px')
    pointer('pointerup', 120)
    await nextTick()
    const saved = wrapper!.emitted('arrange')![0]![0] as { id: string }[]
    expect(saved.map((it) => it.id)).toEqual(['pl', 'pu', 'sq'])
    expect(said(wrapper!).at(-1)).toBe('Pull-ups, 1 of 3.')
    expect(wrapper!.find('[data-slot="row-lift"]').exists()).toBe(false)
    expect(wrapper!.find('table').attributes('data-dragging')).toBeUndefined()
  })

  it('puts a dragged row back on Escape, and a press without a drag moves nothing', async () => {
    mountGrid()
    await nextTick()
    pointer('pointerdown', 150, grip(wrapper!, 0).element)
    pointer('pointerup', 151)
    expect(wrapper!.emitted('arrange')).toBeUndefined()
    pointer('pointerdown', 150, grip(wrapper!, 0).element)
    pointer('pointermove', 390)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(wrapper!.emitted('arrange')).toBeUndefined()
    expect(said(wrapper!).at(-1)).toBe('Push-ups put back.')
    pointer('pointerdown', 150, grip(wrapper!, 0).element)
    pointer('pointermove', 390)
    pointer('pointercancel', 390)
    expect(wrapper!.emitted('arrange')).toBeUndefined()
  })

  it('slides the rows to their places, but not under reduced motion', async () => {
    const animate = vi.fn<() => void>()
    Object.defineProperty(Element.prototype, 'animate', { value: animate, configurable: true })
    try {
      mountGrid({
        reduced: false,
        // As TrackerSection does: the saved order comes back as the items.
        onArrange: (next: unknown[]) => void wrapper!.setProps({ items: next }),
      })
      await grip(wrapper!, 0).trigger('keydown', { key: ' ' })
      await grip(wrapper!, 0).trigger('keydown', { key: 'ArrowDown' })
      await new Promise((r) => setTimeout(r, 0))
      // Both rows' cells slide, and the lift with them.
      expect(animate.mock.calls.length).toBeGreaterThan(8)
      await grip(wrapper!, 1).trigger('keydown', { key: ' ' })
      await nextTick()
      animate.mockClear()
      pointer('pointerdown', 150, grip(wrapper!, 0).element)
      pointer('pointermove', 390)
      pointer('pointerup', 390)
      await new Promise((r) => setTimeout(r, 0))
      expect(animate).toHaveBeenCalled()
    } finally {
      delete (Element.prototype as { animate?: unknown }).animate
    }
  })

  it('picks nothing up by a key while a pointer has a grip', async () => {
    mountGrid()
    await nextTick()
    pointer('pointerdown', 350, grip(wrapper!, 2).element)
    pointer('pointermove', 340)
    await grip(wrapper!, 0).trigger('keydown', { key: ' ' })
    expect(said(wrapper!)).toEqual([])
    await wrapper!.setProps({ arrange: false })
    expect(said(wrapper!)).toEqual(['Pull-ups put back.'])
  })
})

describe('a carried row whose plan goes (K276)', () => {
  function pointer(type: string, clientY: number, target: EventTarget = window): void {
    target.dispatchEvent(
      new MouseEvent(type, { clientY, bubbles: true, cancelable: true, button: 0 }),
    )
  }
  /** Push-ups picked up by its grip's Space and moved a place down: unsaved, on show. */
  async function carryDown(): Promise<void> {
    await grip(wrapper!, 0).trigger('keydown', { key: ' ' })
    await grip(wrapper!, 0).trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(names(wrapper!)).toEqual(['Squats', 'Push-ups', 'Pull-ups'])
  }
  const lift = () => wrapper!.find('[data-slot="row-lift"]').exists()

  it('puts it back, unsaved, when Edit plan closes', async () => {
    mountGrid()
    await carryDown()
    await wrapper!.setProps({ arrange: false })
    // The plan's order, with no lift.
    expect(names(wrapper!)).toEqual(['Push-ups', 'Squats', 'Pull-ups'])
    expect(lift()).toBe(false)
    expect(said(wrapper!).at(-1)).toBe('Push-ups put back.')
    // A newer plan is drawn as it comes.
    const newer = [ITEMS[0]!, { ...ITEMS[1]!, name: 'Squats new', target: 5 }, ITEMS[2]!]
    await wrapper!.setProps({ items: newer })
    expect(names(wrapper!)).toEqual(['Push-ups', 'Squats new', 'Pull-ups'])
    // Back in Edit plan, Space picks a row up: nothing the old carry held is saved.
    await wrapper!.setProps({ arrange: true })
    await grip(wrapper!, 2).trigger('keydown', { key: ' ' })
    expect(wrapper!.emitted('arrange')).toBeUndefined()
    expect(said(wrapper!).at(-1)).toBe('Pull-ups picked up, 3 of 3. Up and Down move it.')
    await grip(wrapper!, 2).trigger('keydown', { key: ' ' })
    expect(wrapper!.emitted('arrange')).toBeUndefined()
  })

  it('puts it back when another week comes on show', async () => {
    mountGrid()
    await carryDown()
    // The next week carries the same plan forward: the same items, the same objects.
    await wrapper!.setProps({ days: DAYS.map((d) => ({ ...d, key: `${d.key}-next` })) })
    expect(names(wrapper!)).toEqual(['Push-ups', 'Squats', 'Pull-ups'])
    expect(lift()).toBe(false)
    expect(grip(wrapper!, 0).attributes('aria-pressed')).toBe('false')
    await grip(wrapper!, 0).trigger('keydown', { key: ' ' })
    await grip(wrapper!, 0).trigger('keydown', { key: ' ' })
    expect(wrapper!.emitted('arrange')).toBeUndefined()
  })

  it('puts it back when a sync changes the items, and draws theirs', async () => {
    mountGrid()
    await carryDown()
    const synced = [ITEMS[0]!, { ...ITEMS[1]!, name: 'Squats new' }, ITEMS[2]!]
    await wrapper!.setProps({ items: synced })
    expect(names(wrapper!)).toEqual(['Push-ups', 'Squats new', 'Pull-ups'])
    expect(lift()).toBe(false)
    expect(said(wrapper!).at(-1)).toBe('Push-ups put back.')
    await grip(wrapper!, 0).trigger('keydown', { key: ' ' })
    await grip(wrapper!, 0).trigger('keydown', { key: ' ' })
    expect(wrapper!.emitted('arrange')).toBeUndefined()
  })

  it('keeps carrying when the items come again unchanged', async () => {
    mountGrid()
    await carryDown()
    await wrapper!.setProps({ items: [...ITEMS] })
    expect(names(wrapper!)).toEqual(['Squats', 'Push-ups', 'Pull-ups'])
    expect(lift()).toBe(true)
  })

  it('puts a pointer’s drag back, unsaved, when Edit plan closes or a sync lands', async () => {
    mountGrid()
    await nextTick()
    pointer('pointerdown', 350, grip(wrapper!, 2).element)
    pointer('pointermove', 120)
    await nextTick()
    expect(lift()).toBe(true)
    await wrapper!.setProps({ arrange: false })
    expect(lift()).toBe(false)
    expect(wrapper!.find('table').attributes('data-dragging')).toBeUndefined()
    expect(said(wrapper!).at(-1)).toBe('Pull-ups put back.')
    pointer('pointerup', 120)
    expect(wrapper!.emitted('arrange')).toBeUndefined()

    await wrapper!.setProps({ arrange: true })
    pointer('pointerdown', 350, grip(wrapper!, 2).element)
    pointer('pointermove', 120)
    await nextTick()
    await wrapper!.setProps({ items: ITEMS.map((it) => ({ ...it })) })
    expect(lift()).toBe(false)
    pointer('pointerup', 120)
    expect(wrapper!.emitted('arrange')).toBeUndefined()
  })
})

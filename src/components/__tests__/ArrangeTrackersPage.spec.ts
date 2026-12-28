/**
 * Arrange trackers (K431): the trackers in the week's order, moved by their grips, by pointer and
 * by keyboard; the first is the one the app opens on. jsdom has no layout, so each row's box is
 * given here: 80px each, one under the other from the window's top.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ArrangeTrackersPage from '@/components/ArrangeTrackersPage.vue'
import NewTrackerPage from '@/components/NewTrackerPage.vue'
import { useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { landingOf, placeAt } from '@/composables/listArrange'
import { firstTrackers } from '@/lib/trackers'
import type { RunSummary } from '@/lib/programmes'

const ROW = 80
let wrapper: VueWrapper
let animate: ReturnType<typeof vi.fn<() => void>>

/** The rows' keys as drawn, top to bottom. */
const keys = () =>
  wrapper.findAll('[data-arrange-row]').map((r) => r.attributes('data-arrange-row')!)
const saved = () => useTrackersStore().live.map((t) => t.id)
const grip = (id: string) => wrapper.get<HTMLElement>(`[data-row="${id}"]`)
const row = (id: string) => wrapper.get(`[data-arrange-row="${id}"]`)
const said = () => wrapper.get('[data-testid="arrange-trackers-said"]').text()
/** The row "Opens first" is on. */
const first = () =>
  wrapper
    .findAll('[data-arrange-row]')
    .filter((r) => r.find('[data-testid="opens-first"]').exists())
    .map((r) => r.attributes('data-arrange-row'))

function pointer(type: string, y: number): void {
  window.dispatchEvent(new MouseEvent(type, { clientY: y }) as PointerEvent)
}
async function pick(id: string, y: number): Promise<void> {
  grip(id).element.dispatchEvent(
    new MouseEvent('pointerdown', { clientY: y, bubbles: true, cancelable: true }),
  )
  await flushPromises()
}
async function drag(y: number): Promise<void> {
  pointer('pointermove', y)
  await flushPromises()
}
async function press(id: string, key: string): Promise<void> {
  await grip(id).trigger('keydown', { key })
  await flushPromises()
}

function mountPage(): void {
  wrapper = mount(ArrangeTrackersPage, { props: { example: true }, attachTo: document.body })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 23, 18) })
  setActivePinia(createPinia())
  useTrackersStore().adopt(firstTrackers(null), {})
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const all = [...document.querySelectorAll('[data-arrange-row]')]
    const top = Math.max(0, all.indexOf(this)) * ROW
    return { top, bottom: top + ROW, height: ROW } as DOMRect
  })
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  animate = vi.fn<() => void>()
  Object.defineProperty(Element.prototype, 'animate', { value: animate, configurable: true })
  mountPage()
})
afterEach(() => {
  wrapper.unmount()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  delete (Element.prototype as { animate?: unknown }).animate
})

describe('Arrange trackers: the list', () => {
  it('has the trackers in the week’s order, each with its line, the first marked', () => {
    expect(keys()).toEqual(['exercise', 'cardio', 'diet'])
    expect(wrapper.get('[data-testid="arrange-trackers-lede"]').text()).toBe(
      'The app opens on the first tracker.',
    )
    expect(row('exercise').text()).toMatch(/^Strength\s*Strength · /)
    expect(first()).toEqual(['exercise'])
    expect(grip('diet').attributes('aria-label')).toBe('Move Food')
  })

  it('lists a programme still to end, leaves out what is over, and puts that last (K431)', async () => {
    const trackers = useTrackersStore()
    trackers.adoptTracker({ ...trackers.get('exercise')!, endWeek: '2026-10-19' })
    trackers.adoptTracker({ ...trackers.get('diet')!, endWeek: '2026-12-14' })
    trackers.setProgrammes(['diet'])
    useSyncStore().runs = { diet: { status: 'running', week: 3, weeks: 12 } as RunSummary }
    await flushPromises()
    expect(keys()).toEqual(['cardio', 'diet'])
    expect(row('diet').text()).toContain('a programme, week 3 of 12')
    // New tracker lists the same ones.
    const other = mount(NewTrackerPage, { props: { example: true } })
    const names = other.findAll('[data-testid="new-tracker-list"] li > span:first-child')
    expect(names.map((n) => n.text())).toEqual(['Cardio', 'Food', 'New tracker'])
    other.unmount()
    await press('diet', ' ')
    await press('diet', 'ArrowUp')
    await press('diet', ' ')
    expect(trackers.ordered.map((t) => t.id)).toEqual(['diet', 'cardio', 'exercise'])
  })

  it('marks the first that has started when the top one starts in a later week', async () => {
    const trackers = useTrackersStore()
    trackers.adoptTracker({ ...trackers.get('exercise')!, startWeek: '2026-11-02' })
    await flushPromises()
    expect(keys()[0]).toBe('exercise')
    expect(first()).toEqual(['cardio'])
  })

  it('has no grip on a tracker alone, and says when there are none', async () => {
    const trackers = useTrackersStore()
    for (const id of ['cardio', 'diet'])
      trackers.adoptTracker({ ...trackers.get(id)!, endWeek: '2026-10-19' })
    await flushPromises()
    expect(keys()).toEqual(['exercise'])
    expect(wrapper.find('[data-slot="row-grip"]').exists()).toBe(false)
    trackers.adoptTracker({ ...trackers.get('exercise')!, endWeek: '2026-10-19' })
    await flushPromises()
    expect(wrapper.get('[data-testid="arrange-trackers-lede"]').text()).toBe(
      'There are no trackers to arrange.',
    )
  })
})

describe('Arrange trackers: a drag', () => {
  it('lifts the row, makes room, moves the mark with the place, and saves on letting go', async () => {
    await pick('diet', 200)
    await drag(197)
    expect(row('diet').attributes('data-held')).toBeUndefined()
    await drag(20)
    expect(row('diet').attributes('data-held')).toBe('')
    // It keeps to the list, two rows up at most.
    expect(row('diet').attributes('style')).toContain('translateY(-160px)')
    expect(row('exercise').attributes('style')).toContain('translateY(80px)')
    expect(first()).toEqual(['diet'])
    expect(saved()).toEqual(['exercise', 'cardio', 'diet'])
    pointer('pointerup', 20)
    await flushPromises()
    expect(saved()).toEqual(['diet', 'exercise', 'cardio'])
    expect(keys()).toEqual(['diet', 'exercise', 'cardio'])
    expect(row('diet').attributes('style')).toBeUndefined()
    expect(said()).toBe('Food, 1 of 3.')
  })

  it('is put back by Escape or a cancelled touch, and a press that goes nowhere does nothing', async () => {
    await pick('exercise', 40)
    await drag(200)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(said()).toBe('Strength put back.')
    await pick('exercise', 40)
    await drag(200)
    pointer('pointercancel', 200)
    await flushPromises()
    await pick('exercise', 40)
    pointer('pointerup', 40)
    await flushPromises()
    expect(saved()).toEqual(['exercise', 'cardio', 'diet'])
    expect(first()).toEqual(['exercise'])
  })

  it('is put back when the order changes under it', async () => {
    await pick('exercise', 40)
    await drag(200)
    useTrackersStore().arrangeTrackers(['cardio', 'diet', 'exercise'])
    await flushPromises()
    expect(row('exercise').attributes('data-held')).toBeUndefined()
    pointer('pointerup', 200)
    await flushPromises()
    expect(saved()).toEqual(['cardio', 'diet', 'exercise'])
  })

  it('lands past every row whose middle its edge has passed', () => {
    const rows = [0, 1, 2].map((i) => ({ key: `x${i}`, top: i * ROW, height: ROW }))
    expect(landingOf(rows, 0, 40)).toBe(0)
    expect(landingOf(rows, 0, 41)).toBe(1)
    expect(landingOf(rows, 2, -41)).toBe(1)
    expect(landingOf(rows, 2, -160)).toBe(0)
    expect(placeAt(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b'])
  })
})

describe('Arrange trackers: the keyboard', () => {
  it('picks up, moves and puts down, saving then, with each step said and focus on the grip', async () => {
    grip('exercise').element.focus()
    await press('exercise', ' ')
    expect(said()).toBe('Strength picked up, 1 of 3. Up and Down move it.')
    expect(grip('exercise').attributes('aria-pressed')).toBe('true')
    await press('exercise', 'ArrowDown')
    expect(said()).toBe('Strength, 2 of 3.')
    expect(keys()).toEqual(['cardio', 'exercise', 'diet'])
    expect(first()).toEqual(['cardio'])
    expect(saved()).toEqual(['exercise', 'cardio', 'diet'])
    expect(document.activeElement).toBe(grip('exercise').element)
    expect(animate).toHaveBeenCalled()
    await press('exercise', 'Enter')
    expect(said()).toBe('Strength put down.')
    expect(saved()).toEqual(['cardio', 'exercise', 'diet'])
  })

  it('stops at the ends, and Escape puts it back without closing what it is in', async () => {
    const heard = vi.fn<() => void>()
    window.addEventListener('keydown', heard)
    await press('diet', ' ')
    await press('diet', 'ArrowDown')
    expect(said()).toBe('Food, 3 of 3.')
    await press('diet', 'ArrowUp')
    await press('diet', 'Escape')
    expect(said()).toBe('Food put back.')
    expect(keys()).toEqual(['exercise', 'cardio', 'diet'])
    expect(saved()).toEqual(['exercise', 'cardio', 'diet'])
    expect(heard).not.toHaveBeenCalled()
    // With nothing carried, Escape is the page's.
    await press('diet', 'Escape')
    expect(heard).toHaveBeenCalledOnce()
    window.removeEventListener('keydown', heard)
  })

  it('puts a carried row down where it is when focus leaves it', async () => {
    grip('diet').element.focus()
    await press('diet', ' ')
    await press('diet', 'ArrowUp')
    grip('cardio').element.focus()
    await new Promise((r) => setTimeout(r, 5))
    expect(saved()).toEqual(['exercise', 'diet', 'cardio'])
  })
})

describe('arrangeTrackers', () => {
  it('changes nothing for the same order, a tracker missing, twice or unknown', () => {
    const trackers = useTrackersStore()
    for (const ids of [
      ['exercise', 'cardio', 'diet'],
      ['cardio', 'exercise'],
      ['cardio', 'cardio', 'exercise'],
      ['cardio', 'exercise', 'xno'],
    ])
      expect(trackers.arrangeTrackers(ids)).toBe(false)
    expect(saved()).toEqual(['exercise', 'cardio', 'diet'])
  })
})

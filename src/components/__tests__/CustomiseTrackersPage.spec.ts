/**
 * Customise trackers (K431): the trackers in the week's order, moved by their grips, by pointer and
 * by keyboard, each with a colour picked from its swatches (K435). jsdom has no layout, so each row's box is
 * given here: 80px each, one under the other from the window's top.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import CustomiseTrackersPage from '@/components/CustomiseTrackersPage.vue'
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
const said = () => wrapper.get('[data-testid="customise-trackers-said"]').text()
/** A row's swatches, and the one chosen. */
const swatch = (id: string, name: string) => row(id).get(`[role="radio"][aria-label="${name}"]`)
const chosen = (id: string) =>
  row(id).get('[role="radio"][aria-checked="true"]').attributes('aria-label')
/** The line under a row's name: its colour, or nothing. */
const line = (id: string) =>
  row(id).get<HTMLElement>('[data-slot="arrange-name"]').attributes('style')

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
  wrapper = mount(CustomiseTrackersPage, { props: { example: true }, attachTo: document.body })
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

describe('Customise trackers: the list', () => {
  it('has the trackers in the week’s order, each with its line', () => {
    expect(keys()).toEqual(['exercise', 'cardio', 'diet'])
    expect(wrapper.get('[data-testid="customise-trackers-lede"]').text()).toBe(
      'Today comes first, then your trackers in this order.',
    )
    expect(row('exercise').text()).toMatch(/^Strength\s*Strength · /)
    expect(wrapper.text()).not.toContain('Opens first')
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

  it('has no grip on a tracker alone, and says when there are none', async () => {
    const trackers = useTrackersStore()
    for (const id of ['cardio', 'diet'])
      trackers.adoptTracker({ ...trackers.get(id)!, endWeek: '2026-10-19' })
    await flushPromises()
    expect(keys()).toEqual(['exercise'])
    expect(wrapper.find('[data-slot="row-grip"]').exists()).toBe(false)
    trackers.adoptTracker({ ...trackers.get('exercise')!, endWeek: '2026-10-19' })
    await flushPromises()
    expect(wrapper.get('[data-testid="customise-trackers-lede"]').text()).toBe(
      'There are no trackers yet.',
    )
  })
})

describe('Customise trackers: a list longer than its dialog', () => {
  /** The page in a dialog's body 160px tall, scrolled by `scrollTop`: two of the three rows show. */
  function inDialog(): { scrollTop: () => number; frame: () => void } {
    wrapper.unmount()
    const body = document.createElement('div')
    body.dataset.slot = 'page-dialog-body'
    document.body.append(body)
    let top = 0
    Object.defineProperty(body, 'scrollTop', { get: () => top, set: (v: number) => (top = v) })
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this === body) return { top: 0, bottom: 160, height: 160 } as DOMRect
      const all = [...document.querySelectorAll('[data-arrange-row]')]
      const at = Math.max(0, all.indexOf(this)) * ROW - top
      return { top: at, bottom: at + ROW, height: ROW } as DOMRect
    })
    const frames: (() => void)[] = []
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f))
    wrapper = mount(CustomiseTrackersPage, { props: { example: true }, attachTo: body })
    return { scrollTop: () => top, frame: () => frames.shift()!() }
  }
  afterEach(() => document.querySelector('[data-slot="page-dialog-body"]')?.remove())

  it('scrolls while a row is dragged near its foot', async () => {
    const list = inDialog()
    await pick('exercise', 40)
    list.frame()
    expect(list.scrollTop()).toBe(0)
    await drag(155)
    list.frame()
    expect(list.scrollTop()).toBeGreaterThan(0)
    pointer('pointerup', 155)
  })

  it('scrolls to keep a row a key moves in sight', async () => {
    const list = inDialog()
    await press('cardio', ' ')
    await press('cardio', 'ArrowDown')
    // Its foot is at 240 in a body 160 tall, with 8 to spare.
    expect(list.scrollTop()).toBe(88)
  })
})

describe('Customise trackers: a drag', () => {
  it('lifts the row, makes room, and saves on letting go', async () => {
    await pick('diet', 200)
    await drag(197)
    expect(row('diet').attributes('data-held')).toBeUndefined()
    await drag(20)
    expect(row('diet').attributes('data-held')).toBe('')
    // It keeps to the list, two rows up at most.
    expect(row('diet').attributes('style')).toContain('translateY(-160px)')
    expect(row('exercise').attributes('style')).toContain('translateY(80px)')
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

describe('Customise trackers: the keyboard', () => {
  it('picks up, moves and puts down, saving then, with each step said and focus on the grip', async () => {
    grip('exercise').element.focus()
    await press('exercise', ' ')
    expect(said()).toBe('Strength picked up, 1 of 3. Up and Down move it.')
    expect(grip('exercise').attributes('aria-pressed')).toBe('true')
    await press('exercise', 'ArrowDown')
    expect(said()).toBe('Strength, 2 of 3.')
    expect(keys()).toEqual(['cardio', 'exercise', 'diet'])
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

describe('Customise trackers: the colours (K435)', () => {
  it('has a radio group a row, None first and chosen, named for its tracker', () => {
    const groups = wrapper.findAll('[role="radiogroup"]').map((g) => g.attributes('aria-label'))
    expect(groups).toEqual(['Colour for Strength', 'Colour for Cardio', 'Colour for Food'])
    const names = row('diet').findAll('[role="radio"]')
    expect(names.map((n) => n.attributes('aria-label'))).toEqual([
      'None',
      'Blue',
      'Teal',
      'Violet',
      'Pink',
      'Orange',
      'Yellow',
      'Brown',
    ])
    expect(chosen('diet')).toBe('None')
    expect(line('diet')).toBeUndefined()
  })

  it('saves a pick at once, with the line under the name, and None takes it away', async () => {
    await swatch('diet', 'Teal').trigger('click')
    expect(useTrackersStore().get('diet')!.colour).toBe('teal')
    expect(chosen('diet')).toBe('Teal')
    expect(line('diet')).toContain('--tracker: var(--tracker-teal)')
    expect(chosen('cardio')).toBe('None')
    await swatch('diet', 'None').trigger('click')
    expect(useTrackersStore().get('diet')).not.toHaveProperty('colour')
    expect(line('diet')).toBeUndefined()
    expect(saved()).toEqual(['exercise', 'cardio', 'diet'])
  })

  it('leaves the rows alone: a press on a swatch is no drag, and a drag keeps the colour', async () => {
    const el = swatch('diet', 'Pink').element
    el.dispatchEvent(new MouseEvent('pointerdown', { clientY: 200, bubbles: true }))
    await drag(20)
    expect(row('diet').attributes('data-held')).toBeUndefined()
    pointer('pointerup', 20)
    await swatch('diet', 'Pink').trigger('click')
    await pick('diet', 200)
    await drag(20)
    expect(chosen('diet')).toBe('Pink')
    pointer('pointerup', 20)
    await flushPromises()
    expect(keys()).toEqual(['diet', 'exercise', 'cardio'])
    expect(chosen('diet')).toBe('Pink')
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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { placeIn, useTileArrange } from '@/composables/tileArrange'
import { useAnnouncer } from '@/composables/carry'
import { arrangementOf, leaveOut, type Arrangement, type SectionKey } from '@/lib/itemSections'

/*
 * The page as jsdom draws it has no layout, so each box is given here: the columns' box at the
 * window's corner, the left column at 0 and the right at 320, each 300 wide, with no gap. The
 * plan is 400px tall at the left's top; Notes, Details and Recent weeks are 100px each, one under
 * the other, at the right. The dialog's body scrolls from 0 to 600.
 */
const BOXES: Record<string, { left: number; top: number; width: number; height: number }> = {
  root: { left: 0, top: 0, width: 620, height: 600 },
  body: { left: 0, top: 0, width: 620, height: 600 },
  left: { left: 0, top: 0, width: 300, height: 400 },
  right: { left: 320, top: 0, width: 300, height: 300 },
  plan: { left: 0, top: 0, width: 300, height: 400 },
  notes: { left: 320, top: 0, width: 300, height: 100 },
  details: { left: 320, top: 100, width: 300, height: 100 },
  history: { left: 320, top: 200, width: 300, height: 100 },
}
const TITLES: Record<SectionKey, string> = {
  plan: 'This week’s plan',
  group: 'Group',
  notes: 'Notes',
  details: 'Details',
  history: 'Recent weeks',
}

let wrapper: VueWrapper | undefined
let frames: (() => void)[] = []
let animate: ReturnType<typeof vi.fn<() => void>>

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const b = BOXES[this.dataset.box ?? this.dataset.sectionKey ?? this.dataset.column ?? 'root']!
    const dx = Number(this.dataset.dx ?? 0)
    const top =
      b.top - (this.dataset.box === 'body' ? 0 : scrolled()) + Number(this.dataset.dy ?? 0)
    return {
      top,
      left: b.left + dx,
      width: b.width,
      height: b.height,
      bottom: top + b.height,
      right: b.left + dx + b.width,
      x: b.left + dx,
      y: top,
      toJSON: () => ({}),
    }
  })
  frames = []
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f))
  vi.stubGlobal('cancelAnimationFrame', () => {})
  animate = vi.fn<() => void>()
  Object.defineProperty(Element.prototype, 'animate', { value: animate, configurable: true })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  delete (Element.prototype as { animate?: unknown }).animate
})

/** How far the dialog's body has scrolled. */
const scrolled = (): number =>
  document.querySelector<HTMLElement>('[data-box="body"]')?.scrollTop ?? 0

/** The page's columns as ItemPage draws them, with the arranger wired to them. */
function mountTiles(opts: { reduced?: boolean; arrangement?: Arrangement } = {}) {
  const saved: Arrangement[] = []
  let cancel = (): void => {}
  const Harness = defineComponent({
    setup() {
      const root = ref<HTMLElement | null>(null)
      const a = ref(opts.arrangement ?? arrangementOf({}, 'strength'))
      const { said, announce } = useAnnouncer()
      const t = useTileArrange({
        root,
        arrangement: () => a.value,
        // The page draws no Group (K408): the tiles count and move among the four on show.
        shown: (all) => leaveOut(all, 'group'),
        twoColumns: () => true,
        title: (k) => TITLES[k],
        reduced: () => opts.reduced ?? false,
        commit: (next) => {
          saved.push(next)
          a.value = next
        },
        announce,
      })
      cancel = t.cancel
      // A lifted tile follows the pointer, as the page's `translate` moves it.
      const tile = (key: SectionKey) =>
        h(
          'section',
          {
            'data-section-key': key,
            'data-dx': t.lifted.value === key ? t.shift.value?.dx : undefined,
            'data-dy': t.lifted.value === key ? t.shift.value?.dy : undefined,
          },
          [h('button', { type: 'button', 'data-slot': 'row-grip', 'data-row': key }, 'grip')],
        )
      return () =>
        h('div', { 'data-slot': 'page-dialog-body', 'data-box': 'body' }, [
          h('div', { ref: root }, [
            h('div', { 'data-column': 'left' }, [tile('plan')]),
            h('div', { 'data-column': 'right' }, [tile('notes'), tile('details'), tile('history')]),
          ]),
          h('p', { 'data-said': '' }, said.value),
          h(
            'p',
            { 'data-state': '' },
            JSON.stringify({
              lifted: t.lifted.value,
              dragging: t.dragging.value,
              slot: t.slot.value,
              offsets: t.offsets.value,
              shift: t.shift.value,
            }),
          ),
        ])
    },
  })
  wrapper = mount(Harness, { attachTo: document.body })
  return { saved, cancel: () => cancel() }
}

/** A pointer event as jsdom can make one: a MouseEvent with the pointer's type. */
function pointer(type: string, clientX: number, clientY: number, target: EventTarget = window) {
  target.dispatchEvent(
    new MouseEvent(type, { clientX, clientY, bubbles: true, cancelable: true, button: 0 }),
  )
}
const grip = (key: string) =>
  document.querySelector<HTMLElement>(`[data-slot="row-grip"][data-row="${key}"]`)!
const state = () =>
  JSON.parse(document.querySelector('[data-state]')!.textContent!) as {
    lifted: string | null
    dragging: boolean
    slot: { left: number; top: number; height: number; column: string; index: number } | null
    offsets: Record<string, number>
    shift: { dx: number; dy: number } | null
  }
const said = () => document.querySelector('[data-said]')!.textContent

describe('dragging a tile by its grip (K334)', () => {
  it('lifts a tile only once the pointer has moved 4px', async () => {
    const { saved } = mountTiles()
    pointer('pointerdown', 330, 110, grip('details'))
    pointer('pointermove', 332, 112)
    await nextTick()
    expect(state().lifted).toBeNull()
    pointer('pointerup', 332, 112)
    await flushPromises()
    expect(saved).toEqual([])
    expect(said()).toBe('')
  })

  it('carries a tile across to the other column, the others closing its gap, and saves where it lands', async () => {
    const { saved } = mountTiles()
    // Notes' grip, at its top left, over to the left column under the plan's middle.
    pointer('pointerdown', 330, 10, grip('notes'))
    pointer('pointermove', 40, 300)
    await nextTick()
    const s = state()
    expect(s.lifted).toBe('notes')
    expect(s.dragging).toBe(true)
    expect(s.shift).toEqual({ dx: -290, dy: 290 })
    // The slot: under the plan, in the left column, Notes' height.
    expect(s.slot).toMatchObject({ left: 0, top: 400, width: 300, height: 100 })
    expect(s.slot).toMatchObject({ column: 'left', index: 1 })
    // Details and Recent weeks each slide up a tile to close its place.
    expect(s.offsets).toEqual({ details: -100, history: -100 })
    pointer('pointerup', 40, 300)
    await flushPromises()
    expect(state()).toMatchObject({ lifted: null, dragging: false, slot: null, offsets: {} })
    expect(saved).toEqual([
      { order: ['plan', 'notes', 'details', 'history'], hidden: [], left: ['plan', 'notes'] },
    ])
    expect(said()).toBe('Notes, 2 of 2 in the left column.')
  })

  it('opens a gap in its own column, before the first tile whose middle is below the pointer', async () => {
    const { saved } = mountTiles()
    pointer('pointerdown', 330, 10, grip('notes'))
    pointer('pointermove', 330, 120)
    await nextTick()
    // With Notes out of the column, Details' middle is at 50 and Recent weeks' at 150: past the
    // first, not the second. Details slides up into Notes' place.
    expect(state().slot).toMatchObject({ column: 'right', index: 1, top: 100 })
    expect(state().offsets).toEqual({ details: -100 })
    pointer('pointerup', 330, 120)
    await flushPromises()
    expect(saved[0]!.order).toEqual(['plan', 'details', 'notes', 'history'])
    expect(said()).toBe('Notes, 2 of 3 in the right column.')
  })

  it('lets go of a dragged tile when the arrangement changes under it, saving nothing', async () => {
    const { saved, cancel } = mountTiles()
    pointer('pointerdown', 330, 10, grip('notes'))
    pointer('pointermove', 40, 300)
    await nextTick()
    expect(state().lifted).toBe('notes')
    cancel()
    await nextTick()
    expect(state()).toMatchObject({ lifted: null, dragging: false })
    pointer('pointermove', 40, 320)
    pointer('pointerup', 40, 320)
    await flushPromises()
    expect(state().lifted).toBeNull()
    expect(saved).toEqual([])
  })

  it('saves nothing when it lands where it was', async () => {
    const { saved } = mountTiles()
    pointer('pointerdown', 330, 110, grip('details'))
    pointer('pointermove', 340, 120)
    pointer('pointerup', 340, 120)
    await flushPromises()
    expect(saved).toEqual([])
    expect(said()).toBe('')
  })

  it('puts it back on Escape, which nothing else hears, and on a cancelled pointer', async () => {
    const { saved } = mountTiles()
    const heard = vi.fn<() => void>()
    document.addEventListener('keydown', heard)
    pointer('pointerdown', 330, 10, grip('notes'))
    pointer('pointermove', 40, 300)
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    document.body.dispatchEvent(esc)
    await flushPromises()
    expect(esc.defaultPrevented).toBe(true)
    expect(heard).not.toHaveBeenCalled()
    expect(state().lifted).toBeNull()
    expect(said()).toBe('Notes put back.')
    // A touch the browser takes back.
    pointer('pointerdown', 330, 210, grip('history'))
    pointer('pointermove', 330, 20)
    pointer('pointercancel', 330, 20)
    await flushPromises()
    expect(said()).toBe('Recent weeks put back.')
    expect(saved).toEqual([])
    document.removeEventListener('keydown', heard)
  })

  it('scrolls the dialog’s body near its foot while a tile is carried', async () => {
    mountTiles()
    const body = document.querySelector<HTMLElement>('[data-box="body"]')!
    // jsdom keeps no scroll of its own.
    let top = 0
    Object.defineProperty(body, 'scrollTop', { get: () => top, set: (v: number) => (top = v) })
    pointer('pointerdown', 330, 10, grip('notes'))
    // No scroll before the tile lifts.
    frames.shift()!()
    expect(body.scrollTop).toBe(0)
    pointer('pointermove', 330, 590)
    frames.shift()!()
    frames.shift()!()
    expect(body.scrollTop).toBe(16)
    // The tile follows: the body's scroll counts in its move.
    await nextTick()
    expect(state().shift!.dy).toBe(580 + 16)
    pointer('pointerup', 330, 590)
  })

  it('settles the dropped tile with a slide, and slides nothing under reduced motion', async () => {
    mountTiles()
    pointer('pointerdown', 330, 10, grip('notes'))
    pointer('pointermove', 40, 300)
    await nextTick()
    pointer('pointerup', 40, 300)
    await flushPromises()
    expect(animate).toHaveBeenCalled()
    wrapper!.unmount()
    animate.mockClear()
    mountTiles({ reduced: true })
    pointer('pointerdown', 330, 10, grip('notes'))
    pointer('pointermove', 40, 300)
    await nextTick()
    pointer('pointerup', 40, 300)
    await flushPromises()
    expect(animate).not.toHaveBeenCalled()
  })

  it('takes a press on a grip only: a press elsewhere on a tile is left alone', () => {
    mountTiles()
    const ev = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 })
    document.querySelector('[data-section-key="notes"]')!.dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(false)
    const onGrip = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 })
    grip('notes').dispatchEvent(onGrip)
    expect(onGrip.defaultPrevented).toBe(true)
    pointer('pointerup', 0, 0)
  })
})

describe('carrying a tile by the keyboard (K334)', () => {
  it('leaves other keys alone, and arrows on a tile not picked up', async () => {
    mountTiles()
    const down = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
    grip('notes').dispatchEvent(down)
    expect(down.defaultPrevented).toBe(false)
    grip('notes').dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }),
    )
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    grip('notes').dispatchEvent(tab)
    expect(tab.defaultPrevented).toBe(false)
    await flushPromises()
    expect(said()).toBe('Notes picked up, 1 of 3 in the right column. The arrow keys move it.')
  })

  it('steps among the tiles on show, past no section the page leaves out (K408)', async () => {
    const { saved } = mountTiles()
    const key = (k: string) =>
      grip('notes').dispatchEvent(
        new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }),
      )
    key(' ')
    key('ArrowDown')
    await flushPromises()
    expect(said()).toBe('Notes, 2 of 3 in the right column.')
    key(' ')
    await flushPromises()
    expect(saved).toEqual([{ order: ['plan', 'details', 'notes', 'history'], hidden: [] }])
  })
})

describe('one hand at a time', () => {
  it('picks nothing up by a key while a pointer has a grip', async () => {
    const { saved } = mountTiles()
    pointer('pointerdown', 330, 50, grip('notes'))
    pointer('pointermove', 330, 45)
    grip('details').dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }),
    )
    await flushPromises()
    expect(said()).toBe('')
    expect(state().lifted).toBe('notes')
    pointer('pointerup', 330, 45)
    await flushPromises()
    expect(saved).toEqual([])
  })
})

describe('a section’s place, as it is said (K334)', () => {
  it('counts in its column on a laptop, and in the order folded', () => {
    const a = arrangementOf({}, 'strength')
    expect(placeIn(a, 'plan', true)).toBe('1 of 1 in the left column')
    expect(placeIn(a, 'history', true)).toBe('4 of 4 in the right column')
    expect(placeIn(a, 'history', false)).toBe('5 of 5')
    // A page with no Group section (K408) counts the tiles it draws.
    expect(placeIn(leaveOut(a, 'group'), 'history', true)).toBe('3 of 3 in the right column')
  })
})

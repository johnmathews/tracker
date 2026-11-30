import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CLICK_GRACE_MS, LONG_PRESS_MS, MOVE_PX, TRIPLE_GAP_MS, pressHandlers } from '@/lib/presses'
import type { Press } from '@/lib/tracker'

/** A day box's presses (K201), from pointer, click and key events. */

/** A pointer event stand-in: jsdom has no PointerEvent. */
const ptr = (x = 0, y = 0, button = 0) => ({ clientX: x, clientY: y, button }) as PointerEvent
const click = () => ({ preventDefault: vi.fn<() => void>() }) as unknown as MouseEvent
const key = (k: string) =>
  ({ key: k, preventDefault: vi.fn<() => void>() }) as unknown as KeyboardEvent

let pressed: Press[]
let on: ReturnType<typeof pressHandlers>

/** A tap as a browser sends it: down, up, then its click. */
function tap(): void {
  on.pointerdown(ptr())
  vi.advanceTimersByTime(50)
  on.pointerup(ptr())
  on.click(click())
}

beforeEach(() => {
  vi.useFakeTimers()
  pressed = []
  on = pressHandlers((p) => pressed.push(p))
})
afterEach(() => vi.useRealTimers())

describe('pressHandlers', () => {
  it('counts a tap once, on the way up, and not again for its click', () => {
    tap()
    expect(pressed).toEqual(['add'])
  })

  it('steps back as soon as a press is held long enough, and adds nothing when it lets go', () => {
    on.pointerdown(ptr())
    vi.advanceTimersByTime(LONG_PRESS_MS - 1)
    expect(pressed).toEqual([])
    vi.advanceTimersByTime(1)
    expect(pressed).toEqual(['back'])
    vi.advanceTimersByTime(800)
    on.pointerup(ptr())
    on.click(click())
    expect(pressed).toEqual(['back'])
  })

  it('empties on the third quick tap, after the first two have counted', () => {
    tap()
    vi.advanceTimersByTime(TRIPLE_GAP_MS - 100)
    tap()
    vi.advanceTimersByTime(TRIPLE_GAP_MS - 100)
    tap()
    expect(pressed).toEqual(['add', 'add', 'empty'])
    // The streak starts again after it.
    vi.advanceTimersByTime(100)
    tap()
    expect(pressed).toEqual(['add', 'add', 'empty', 'add'])
  })

  it('counts taps further apart as separate presses', () => {
    for (let i = 0; i < 4; i++) {
      tap()
      vi.advanceTimersByTime(TRIPLE_GAP_MS + 1)
    }
    expect(pressed).toEqual(['add', 'add', 'add', 'add'])
  })

  it('does nothing for a press that moves into a scroll, or that the browser cancels', () => {
    on.pointerdown(ptr(0, 0))
    on.pointermove(ptr(0, MOVE_PX + 1))
    vi.advanceTimersByTime(LONG_PRESS_MS)
    on.pointerup(ptr())
    on.click(click())
    on.pointerdown(ptr())
    on.pointercancel()
    vi.advanceTimersByTime(LONG_PRESS_MS)
    expect(pressed).toEqual([])
    // A small wobble is still a press.
    on.pointerdown(ptr(0, 0))
    on.pointermove(ptr(MOVE_PX - 1, 0))
    on.pointerup(ptr())
    expect(pressed).toEqual(['add'])
  })

  it('does nothing for a press dragged off the box', () => {
    on.pointerdown(ptr())
    on.pointerleave()
    vi.advanceTimersByTime(LONG_PRESS_MS)
    on.pointerup(ptr())
    expect(pressed).toEqual([])
  })

  it('ignores a right click', () => {
    on.pointerdown(ptr(0, 0, 2))
    vi.advanceTimersByTime(LONG_PRESS_MS)
    on.pointerup(ptr())
    expect(pressed).toEqual([])
  })

  it('takes a click with no pointer press first as a press: Enter, Space or a screen reader', () => {
    on.click(click())
    expect(pressed).toEqual(['add'])
    // A pointer press with no click after it: a later click still counts.
    on.pointerdown(ptr())
    on.pointerup(ptr())
    vi.advanceTimersByTime(CLICK_GRACE_MS)
    on.click(click())
    expect(pressed).toEqual(['add', 'add', 'add'])
  })

  it('takes Backspace as a step back and Delete as empty, and a key ends any owed click', () => {
    on.keydown(key('Backspace'))
    on.keydown(key('Delete'))
    on.keydown(key('x'))
    expect(pressed).toEqual(['back', 'empty'])
    on.pointerdown(ptr())
    on.pointerup(ptr())
    on.keydown(key('Enter'))
    on.click(click())
    expect(pressed).toEqual(['back', 'empty', 'add', 'add'])
  })

  it('keeps back the context menu a long press would open', () => {
    const e = { preventDefault: vi.fn<() => void>() } as unknown as Event
    on.contextmenu(e)
    expect(e.preventDefault).toHaveBeenCalled()
  })
})

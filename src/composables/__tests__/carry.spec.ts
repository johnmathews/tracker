import { afterEach, describe, expect, it, vi } from 'vitest'
import { followPress, type PressHandlers } from '@/composables/carry'

/** A pointer's event, from finger `id`. */
function pointer(type: string, id: number): PointerEvent {
  return new PointerEvent(type, { pointerId: id, bubbles: true })
}

describe('following a press on a grip', () => {
  let stop: (() => void) | undefined
  afterEach(() => stop?.())

  function press(id: number) {
    const h = {
      move: vi.fn<PressHandlers['move']>(),
      frame: vi.fn<PressHandlers['frame']>(),
      end: vi.fn<PressHandlers['end']>(),
    }
    stop = followPress(pointer('pointerdown', id), document.createElement('button'), h)
    return h
  }

  it('follows the finger that took the grip, and no other', () => {
    const h = press(7)
    window.dispatchEvent(pointer('pointermove', 8))
    window.dispatchEvent(pointer('pointerup', 8))
    window.dispatchEvent(pointer('pointercancel', 8))
    expect(h.move).not.toHaveBeenCalled()
    expect(h.end).not.toHaveBeenCalled()
    window.dispatchEvent(pointer('pointermove', 7))
    expect(h.move).toHaveBeenCalledTimes(1)
    window.dispatchEvent(pointer('pointerup', 7))
    expect(h.end).toHaveBeenCalledExactlyOnceWith(false)
    window.dispatchEvent(pointer('pointermove', 7))
    expect(h.move).toHaveBeenCalledTimes(1)
  })

  it('puts it back when its own finger is taken away', () => {
    const h = press(7)
    window.dispatchEvent(pointer('pointercancel', 7))
    expect(h.end).toHaveBeenCalledExactlyOnceWith(true)
  })
})

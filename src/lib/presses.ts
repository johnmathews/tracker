import type { Press } from '@/lib/tracker'

/** How long a press is held before it counts as a long press (K201). */
export const LONG_PRESS_MS = 500
/** The longest gap between the presses of a triple press (K201). */
export const TRIPLE_GAP_MS = 400
/** How far a finger may move before a press turns into a scroll and does nothing. */
export const MOVE_PX = 10
/**
 * How long after a pointer press its own `click` may still arrive and be ignored, so it isn't
 * counted twice. With `touch-action: manipulation` it comes at once.
 */
export const CLICK_GRACE_MS = 400

/** The handlers a DayMark's button takes, by event. */
export interface PressHandlers {
  pointerdown: (e: PointerEvent) => void
  pointermove: (e: PointerEvent) => void
  pointerup: (e: PointerEvent) => void
  pointercancel: () => void
  pointerleave: () => void
  click: (e: MouseEvent) => void
  keydown: (e: KeyboardEvent) => void
  contextmenu: (e: Event) => void
}

/**
 * A day box's presses (K201), told apart from pointer and key events:
 *
 * - a press is `add`, at once, as the finger or button comes up;
 * - a long press (held `LONG_PRESS_MS`) is `back`, at the moment it is long enough, and nothing
 *   more when it comes up;
 * - the third press in a row, each within `TRIPLE_GAP_MS` of the last, is `empty` instead of
 *   `add`; the two before it have counted already;
 * - a press that moves more than `MOVE_PX`, or that the browser takes for a scroll, is nothing.
 *
 * The `click` that follows a pointer press is ignored, since the press has acted already; a key
 * pressed since means it is not coming. Any other `click` is `add`: Enter or Space on the focused
 * button, or a screen reader's activation. Backspace is `back` and Delete is `empty`. The long
 * press's context menu is suppressed.
 */
export function pressHandlers(
  onPress: (press: Press) => void,
  now: () => number = () => Date.now(),
): PressHandlers {
  let timer: ReturnType<typeof setTimeout> | null = null
  let start: [number, number] | null = null
  let down = false
  let lastPress = -Infinity
  let streak = 0
  /** The pointer press's own click is still to come, and is ignored. */
  let clickOwed = false
  let grace: ReturnType<typeof setTimeout> | undefined
  const owe = (owed: boolean): void => {
    clearTimeout(grace)
    clickOwed = owed
    if (owed) grace = setTimeout(() => (clickOwed = false), CLICK_GRACE_MS)
  }

  const stop = (): void => {
    if (timer !== null) clearTimeout(timer)
    timer = null
    start = null
  }

  return {
    pointerdown(e) {
      if (e.button !== 0) return
      stop()
      owe(false)
      down = true
      start = [e.clientX, e.clientY]
      timer = setTimeout(() => {
        timer = null
        streak = 0
        onPress('back')
        navigator.vibrate?.(10)
      }, LONG_PRESS_MS)
    },
    pointermove(e) {
      if (timer === null || start === null) return
      if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) > MOVE_PX) stop()
    },
    pointerup() {
      if (!down) return
      down = false
      owe(true)
      // No timer: a long press that has acted already, or a press that turned into a scroll.
      if (timer === null) return
      stop()
      const at = now()
      streak = at - lastPress <= TRIPLE_GAP_MS ? streak + 1 : 1
      lastPress = at
      if (streak >= 3) {
        streak = 0
        onPress('empty')
      } else onPress('add')
    },
    pointercancel() {
      down = false
      stop()
    },
    pointerleave() {
      stop()
    },
    click(e) {
      e.preventDefault()
      if (clickOwed) return owe(false)
      onPress('add')
    },
    keydown(e) {
      owe(false)
      if (e.key !== 'Backspace' && e.key !== 'Delete') return
      e.preventDefault()
      onPress(e.key === 'Backspace' ? 'back' : 'empty')
    },
    contextmenu(e) {
      e.preventDefault()
    },
  }
}

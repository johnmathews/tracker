import { onBeforeUnmount } from 'vue'
import { CLICK_GRACE_MS } from '@/lib/presses'

/**
 * Does work once a press under way has landed (K430). Pressing a button leaves the box being typed
 * in, and its `change` comes before the press's click. Saving there and then can change the page's
 * height, and the activity's modal is centred in the window, so the button would move from under the
 * pointer and the click would go nowhere.
 *
 * The work is done as the click comes in, before the button's own handler, so Save and Add see the
 * new value. A press with no click (let go elsewhere, taken back by the browser) does it too, a
 * moment after. With no press under way, on Enter or Tab, it is done at once.
 */
export function useAfterPress(): (work: () => void) => void {
  let pressed = false
  let waiting: (() => void)[] = []
  let grace: ReturnType<typeof setTimeout> | undefined
  const listeners = new AbortController()

  function land(): void {
    clearTimeout(grace)
    pressed = false
    const due = waiting
    waiting = []
    for (const work of due) work()
  }

  const on = { capture: true, signal: listeners.signal }
  window.addEventListener(
    'pointerdown',
    () => {
      // A press whose end was never seen is over.
      land()
      pressed = true
    },
    on,
  )
  // On a touch screen the box is left after the finger is up, just before the click.
  window.addEventListener(
    'pointerup',
    () => {
      clearTimeout(grace)
      grace = setTimeout(land, CLICK_GRACE_MS)
    },
    on,
  )
  for (const type of ['click', 'pointercancel', 'keydown'] as const)
    window.addEventListener(type, land, on)
  onBeforeUnmount(() => {
    listeners.abort()
    land()
  })

  return (work) => {
    if (pressed) waiting.push(work)
    else work()
  }
}

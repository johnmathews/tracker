import { nextTick, ref, type Ref } from 'vue'

/**
 * Carrying a thing by its grip (RowGrip card): the parts a row of Edit plan (K276,
 * `rowArrange.ts`), a tile of an activity's page (K334, `tileArrange.ts`) and a tracker on Customise
 * trackers (K431, `listArrange.ts`) share. A press on the grip that moves far enough becomes a drag, followed until the pointer lets go, with a frame each
 * step for the scroll near an edge; the keys that pick it up, move it and put it down; the live
 * region's words; and the slides, which reduced motion leaves out.
 */

/** A grip (RowGrip card): the one place a row or a tile is picked up by. Its key is `data-row`. */
export const GRIP = '[data-slot="row-grip"]'

/** How far the pointer goes before a press on a grip becomes a drag. */
export const START_PX = 4
/** How near a scroller's top or foot it scrolls under a carried row or tile (K276, K334). */
export const EDGE_PX = 56
/** How far it scrolls each frame there. */
export const EDGE_STEP = 8
/** A row or tile sliding to its new place after a key, and a dropped one settling into its own. */
export const SLIDE_MS = 240
export const SETTLE_MS = 160
/** The slides' easing, as the RowGrip card gives it. */
export const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)'

/**
 * How far a scroller moves this frame with the pointer at `y`: up within `EDGE_PX` of `top`, down
 * within it of `bottom`, else not at all.
 */
export function edgeStep(y: number, top: number, bottom: number): number {
  if (y < top + EDGE_PX) return -EDGE_STEP
  if (y > bottom - EDGE_PX) return EDGE_STEP
  return 0
}

export interface PressHandlers {
  /** The pointer moved. */
  move: (e: PointerEvent) => void
  /** A frame passed while the press lasts: the place to scroll near an edge. */
  frame: () => void
  /** The press is over: let go (false), or cancelled by Escape, the browser or `stop` (true). */
  end: (cancel: boolean) => void
}

/**
 * Follows a press on a grip until it ends. The grip takes the pointer, so its moves keep coming
 * wherever the pointer goes; Escape, which nothing else then hears, or a cancelled pointer (a
 * touch the browser took back) cancels it. Another finger or a palm on the screen meanwhile has no
 * part in it. Returns the way to cancel it from outside.
 */
export function followPress(ev: PointerEvent, grip: HTMLElement, h: PressHandlers): () => void {
  let frame = 0
  let over = false
  const finish = (cancel: boolean): void => {
    if (over) return
    over = true
    cancelAnimationFrame(frame)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onCancel)
    window.removeEventListener('keydown', onKey, true)
    h.end(cancel)
  }
  const mine = (e: PointerEvent): boolean => e.pointerId === ev.pointerId
  const onMove = (e: PointerEvent): void => {
    if (mine(e)) h.move(e)
  }
  const onUp = (e: PointerEvent): void => {
    if (mine(e)) finish(false)
  }
  const onCancel = (e: PointerEvent): void => {
    if (mine(e)) finish(true)
  }
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return
    claim(e)
    finish(true)
  }
  const tick = (): void => {
    h.frame()
    frame = requestAnimationFrame(tick)
  }
  grip.setPointerCapture?.(ev.pointerId)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onCancel)
  window.addEventListener('keydown', onKey, true)
  frame = requestAnimationFrame(tick)
  return () => finish(true)
}

/** What a key does to a carried thing: picks it up or puts it down, moves it, or puts it back. */
export type CarryKey = 'take' | 'up' | 'down' | 'left' | 'right' | 'back'

/** The key's part in carrying, or null for a key it leaves alone. */
export function carryKey(ev: KeyboardEvent): CarryKey | null {
  switch (ev.key) {
    case ' ':
    case 'Enter':
      return 'take'
    case 'ArrowUp':
      return 'up'
    case 'ArrowDown':
      return 'down'
    case 'ArrowLeft':
      return 'left'
    case 'ArrowRight':
      return 'right'
    case 'Escape':
      return 'back'
    default:
      return null
  }
}

/** A key or press the carry uses: no default (a scroll, a click), and nothing further hears it. */
export function claim(ev: Event): void {
  ev.preventDefault()
  ev.stopPropagation()
}

/**
 * Focus leaving a carried grip puts its thing down where it is. It waits for focus to land: a key
 * move redraws and focuses the same grip again first.
 */
export function leaveCarry(
  ev: FocusEvent,
  carried: () => string | null,
  putDown: () => void,
): void {
  if (!carried() || !(ev.target as Element | null)?.closest?.(GRIP)) return
  setTimeout(() => {
    const key = carried()
    const active = document.activeElement as HTMLElement | null
    if (key && active?.closest(GRIP)?.getAttribute('data-row') !== key) putDown()
  }, 0)
}

/**
 * Plays an element's move from where it was, `dx` and `dy` away, to where it stands now: a FLIP's
 * last step. The caller leaves it out under reduced motion.
 */
export function slideFrom(el: Element, dx: number, dy: number, ms: number): void {
  el.animate?.([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], {
    duration: ms,
    easing: EASE,
  })
}

/**
 * A polite live region's words (`said`), and the way to say something in it: cleared first, so
 * the same words are said again.
 */
export function useAnnouncer(): { said: Ref<string>; announce: (text: string) => void } {
  const said = ref('')
  function announce(text: string): void {
    said.value = ''
    void nextTick(() => (said.value = text))
  }
  return { said, announce }
}

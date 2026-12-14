import { onBeforeUnmount, onMounted, shallowRef, type Ref } from 'vue'

/** How long a press is held before it toggles Edit plan (Header card, Out of sight; K79, K80). */
export const HOLD_MS = 500
/** How far a held press may wander and still count; further is a scroll or a swipe. */
const HOLD_SLOP_PX = 10
/** How long after a long press is let go its click may still arrive, and be swallowed. */
const CLICK_GRACE_MS = 300
/** How far the handle must be pulled down before it opens Edit plan. */
const PULL_PX = 12

/** A press being held: where it started, and the timer that ends it in a long press. */
interface Hold {
  id: number | undefined
  x: number
  y: number
  /** A finger or a pen, whose hold the browser would also answer with a context menu. */
  touch: boolean
  timer: ReturnType<typeof setTimeout>
}

/**
 * Where a press is never a hold: the bar and its handle, what lies over the page, a field, where
 * holding selects text, a day box that presses, whose long press steps its day back (K201), and a
 * day's name, the button that marks a rest day, whose long press is its own (K223), locked or not.
 */
const NOT_A_HOLD = [
  '[data-slot="bar"]',
  '[data-slot="day-mark-button"]:not([aria-disabled="true"])',
  '[data-slot="rest-day-button"]',
  '[data-slot="row-grip"]',
  '[data-slot="bar-handle"]',
  '[data-slot="popover-content"]',
  '[role="dialog"]',
  'input',
  'textarea',
  'select',
  '[contenteditable]',
].join(', ')

/**
 * Where a double-click is never Edit plan's: everywhere a press is never a hold, and every control,
 * whose two clicks already did something (a day cell marked and unmarked, a button pressed twice).
 */
const NOT_A_DOUBLE_CLICK = [
  NOT_A_HOLD,
  'button',
  'a[href]',
  'label',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="radio"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="option"]',
  '[role="slider"]',
].join(', ')

/**
 * Empty space (K193): not a control and not where a press is never a hold. A double-click there
 * toggles Edit plan, and a press there under a tracker's last row shows its Add (K236).
 */
export function isEmptySpace(target: EventTarget | null): boolean {
  return target instanceof Element && !target.closest(NOT_A_DOUBLE_CLICK)
}

interface BarRevealOptions {
  /** The bar is out of sight above the screen (the planner's screens). */
  overlay: Ref<boolean>
  /** A long press counts here: the planner's screens and Edit plan. */
  holdable: Ref<boolean>
  /** A long press: Edit plan on from the screens, off from Edit plan. */
  onLongPress: () => void
  /** A mouse's double-click on empty space: the same as a long press. */
  onDoubleClick: () => void
  /** The handle, pressed or pulled down: Edit plan on. */
  onHandle: () => void
}

/** What the handle does: a press or a pull down opens Edit plan (K80). */
export interface HandleEvents {
  onHandleDown: (ev: PointerEvent) => void
  onHandleMove: (ev: PointerEvent) => void
  onHandleClick: () => void
}

/**
 * The handle's events while the bar is out of sight on the planner's screens, for the handle the
 * week band draws (K233); null otherwise. The bar's AppNavbar sets it, the band's WeekHeader reads
 * it: the two are siblings.
 */
export const bandHandle = shallowRef<HandleEvents | null>(null)

/**
 * How the Header is reached on the planner's screens (Header card, Out of sight; K25, K79, K80).
 * Edit plan is where the bar is in view: sticky at the top, so the page sits below it and it
 * covers nothing (K27). So every way to the bar but the keyboard goes there.
 *
 * - **Long press, anywhere but a day box that presses or a day's name:** a press held HOLD_MS without moving more than HOLD_SLOP_PX calls
 *   `onLongPress`, by mouse, pen or finger, on the screens and in Edit plan alike. The click that
 *   ends it is swallowed, so a held button or locked day cell is never pressed, and a finger's or
 *   pen's hold opens no context menu. A press in a field, a popover, a dialog or the bar is never
 *   a hold, nor is one on a day box that presses or a day's name: its long press is its own (K201,
 *   K223).
 * - **Double-click, mouse only:** a double-click on empty space calls `onDoubleClick`, where a
 *   long press counts. A double-click on a control, a field, a popover, a dialog or the bar is
 *   left alone, since its two clicks already pressed it. A finger's double-tap is the browser's
 *   (it zooms), so it never counts.
 * - **Finger:** pressing the handle, or pulling it down, calls `onHandle`.
 * - **Keyboard:** the bar floats over the screen while focus is inside it (by CSS), so Tab still
 *   reaches it; Escape takes focus out of it.
 */
export function useBarReveal(bar: Ref<HTMLElement | null>, options: BarRevealOptions) {
  const { overlay, holdable } = options
  let pullFrom: number | null = null
  let held: Hold | null = null
  /** The click that ends a long press is still to come, and is swallowed. */
  let swallowClick = false
  let graceTimer: ReturnType<typeof setTimeout> | undefined
  /** A finger's or pen's long press fired and is still down (its context menu is kept back). */
  let touchHoldDown = false
  /** The kind of pointer that pressed last: a double-click counts only from a mouse. */
  let lastPointerType = ''

  function cancelHold(): void {
    if (held) clearTimeout(held.timer)
    held = null
  }
  function stopSwallowing(): void {
    clearTimeout(graceTimer)
    swallowClick = false
  }
  /** The window lost the press (another app, another tab): nothing of it is still to come. */
  function forgetPress(): void {
    cancelHold()
    stopSwallowing()
    touchHoldDown = false
  }
  function startHold(ev: PointerEvent): void {
    cancelHold()
    // The primary button only, so a right click is never a hold. (`isPrimary` is undefined
    // where PointerEvent is missing, as in jsdom.)
    if (ev.button !== 0 || ev.isPrimary === false) return
    const touch = ev.pointerType === 'touch' || ev.pointerType === 'pen'
    held = {
      id: ev.pointerId,
      x: ev.clientX,
      y: ev.clientY,
      touch,
      timer: setTimeout(() => {
        held = null
        swallowClick = true
        touchHoldDown = touch
        window.getSelection?.()?.removeAllRanges()
        options.onLongPress()
      }, HOLD_MS),
    }
  }
  function onHoldMove(ev: PointerEvent): void {
    if (!held || ev.pointerId !== held.id) return
    if (Math.hypot(ev.clientX - held.x, ev.clientY - held.y) > HOLD_SLOP_PX) cancelHold()
  }
  function onHoldEnd(ev: PointerEvent): void {
    if (held && ev.pointerId === held.id) cancelHold()
    touchHoldDown = false
    // The browser sends the click straight after pointerup, or not at all: never wait longer.
    if (swallowClick) {
      clearTimeout(graceTimer)
      graceTimer = setTimeout(stopSwallowing, CLICK_GRACE_MS)
    }
  }
  /** In the capture phase on window, so the click never reaches the cell or button held. */
  function onClick(ev: MouseEvent): void {
    if (!swallowClick) return
    stopSwallowing()
    ev.preventDefault()
    ev.stopPropagation()
  }
  /** A finger or pen held down opens the browser's menu; this hold is the bar's, not the menu's. */
  function onContextMenu(ev: MouseEvent): void {
    if (held?.touch || touchHoldDown) ev.preventDefault()
  }

  function onHandleDown(ev: PointerEvent): void {
    pullFrom = ev.clientY
  }
  function onHandleMove(ev: PointerEvent): void {
    if (pullFrom !== null && ev.clientY - pullFrom > PULL_PX) {
      pullFrom = null
      options.onHandle()
    }
  }
  function onHandleClick(): void {
    pullFrom = null
    options.onHandle()
  }

  function onPointerDown(ev: PointerEvent): void {
    // A new press: a click still owed to the last long press is not coming.
    stopSwallowing()
    lastPointerType = ev.pointerType
    if (!holdable.value) return
    const target = ev.target as Element | null
    if (!target?.closest(NOT_A_HOLD)) startHold(ev)
  }
  function onDoubleClick(ev: MouseEvent): void {
    if (!holdable.value || lastPointerType !== 'mouse' || ev.button !== 0) return
    if (!isEmptySpace(ev.target)) return
    // A double-click selects the word under it: this one was Edit plan's.
    window.getSelection?.()?.removeAllRanges()
    options.onDoubleClick()
  }
  function onVisibility(): void {
    if (document.visibilityState === 'hidden') forgetPress()
  }
  function onKeydown(ev: KeyboardEvent): void {
    // A key's click (Enter, Space) is never the click that ends a long press.
    stopSwallowing()
    if (!overlay.value || ev.key !== 'Escape') return
    const active = document.activeElement as HTMLElement | null
    if (active && bar.value?.contains(active)) active.blur()
  }

  onMounted(() => {
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('pointermove', onHoldMove)
    document.addEventListener('pointerup', onHoldEnd)
    document.addEventListener('pointercancel', onHoldEnd)
    document.addEventListener('contextmenu', onContextMenu)
    document.addEventListener('dblclick', onDoubleClick)
    document.addEventListener('keydown', onKeydown)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', forgetPress)
    window.addEventListener('click', onClick, true)
  })
  onBeforeUnmount(() => {
    clearTimeout(graceTimer)
    cancelHold()
    document.removeEventListener('pointerdown', onPointerDown)
    document.removeEventListener('pointermove', onHoldMove)
    document.removeEventListener('pointerup', onHoldEnd)
    document.removeEventListener('pointercancel', onHoldEnd)
    document.removeEventListener('contextmenu', onContextMenu)
    document.removeEventListener('dblclick', onDoubleClick)
    document.removeEventListener('keydown', onKeydown)
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('blur', forgetPress)
    window.removeEventListener('click', onClick, true)
  })

  return { onHandleDown, onHandleMove, onHandleClick }
}

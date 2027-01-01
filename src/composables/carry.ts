import { nextTick, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'

/**
 * Carrying a thing by its grip (RowGrip card): the parts a row of Edit plan (K276,
 * `rowArrange.ts`), a tile of an activity's page (K334, `tileArrange.ts`) and a tracker on Customise
 * trackers (K431, `listArrange.ts`) share. `useCarry` holds when a thing is picked up, put down and
 * put back; the rest are its parts: a press followed until the pointer lets go, with a frame each
 * step for the scroll near an edge; the keys; the live region's words; and the slides, which
 * reduced motion leaves out.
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

/** What a pointer's drag does, for the thing it was started on (`CarryOptions.lift`). */
export interface Dragging {
  /** How far the thing has gone from where it was, scrolling included. */
  moved: () => number
  /** It has gone `START_PX`: the drag begins. */
  start: () => void
  /** Draws the thing where the pointer is, and what would make room. */
  draw: () => void
  /** A frame passed: scrolls near an edge. True to draw again, for what moved under the pointer. */
  scroll: () => boolean
  /** Let go (false), or put back (true), once the drag had begun. */
  end: (cancel: boolean) => void
}

/** What an arrow does to a carried thing: the order it makes, or null at an end; what is said. */
export interface Step<Order> {
  next: Order | null
  /** Null says nothing. */
  said: string | null
}

export interface CarryOptions<Key extends string, Order> {
  /** What the grips are in. */
  root: () => HTMLElement | null
  /** The order saved, as the page draws it. */
  order: () => Order
  same: (a: Order, b: Order) => boolean
  /** What a thing is called in what is said. */
  name: (key: Key, order: Order) => string
  /** Its place in what is said: "2 of 3". */
  place: (key: Key, order: Order) => string
  /** How the keys move it: "Up and Down move it." */
  how: () => string
  /** An arrow's step; null leaves the key to whatever else hears it. */
  step: (order: Order, key: Key, to: 'up' | 'down' | 'left' | 'right') => Step<Order> | null
  /** An order a key made, to save. */
  commit: (next: Order) => void
  /** Words for a screen reader (an aria-live region). */
  announce: (text: string) => void
  /** Reads the page at a press on `key`'s grip; null when there is nothing to carry. */
  lift: (key: Key, grip: HTMLElement, at: Readonly<{ x: number; y: number }>) => Dragging | null
  /**
   * A key is about to redraw the page: reads where things stand, and returns what plays their move
   * once they stand in their new places, with focus back on the grip.
   */
  redraw: (key: Key) => (next: Order | null) => void | Promise<void>
  /** A key picked `key` up (its name), or it is carried no more, with nothing to redraw (null). */
  held?: (key: Key | null) => void
}

/**
 * Carrying one thing of an arrangement by its grip, with a pointer or the keyboard: when it is
 * picked up, put down and put back, and what is said. Each arranger brings its own measuring,
 * drawing and saving.
 *
 * One hand at a time: while a pointer has a grip no key picks anything up, and while a key carries
 * something no press does.
 */
export function useCarry<Key extends string, Order>(o: CarryOptions<Key, Order>) {
  /** The order while a key carries something, unsaved. */
  const preview = shallowRef<Order | null>(null)
  /** What a key carries. */
  const carried = shallowRef<Key | null>(null)
  /** Ends a pointer's press, putting back what it carries. */
  let stop: (() => void) | null = null

  function onPointerDown(ev: PointerEvent): void {
    const grip = (ev.target as Element | null)?.closest<HTMLElement>(GRIP)
    if (!grip || !o.root()?.contains(grip) || ev.button > 0 || carried.value || stop) return
    // A press on the icon in a button that is off still gets here.
    if (grip.matches(':disabled')) return
    // No text selection, no focus ring from a press, and no scroll from a finger on the grip.
    ev.preventDefault()
    const at = { x: ev.clientX, y: ev.clientY }
    const drag = o.lift(grip.dataset.row as Key, grip, at)
    if (!drag) return
    let started = false
    const update = (): void => {
      if (!started) {
        if (drag.moved() < START_PX) return
        started = true
        drag.start()
      }
      drag.draw()
    }
    stop = followPress(ev, grip, {
      move: (e) => {
        at.x = e.clientX
        at.y = e.clientY
        update()
      },
      frame: () => {
        if (started && drag.scroll()) update()
      },
      end: (cancel) => {
        stop = null
        if (started) drag.end(cancel)
      },
    })
  }

  /** Draws `next` (or the order saved, for null), with focus kept on the grip. */
  async function redraw(next: Order | null, key: Key): Promise<void> {
    const settle = o.redraw(key)
    preview.value = next
    await nextTick()
    const grips = o.root()?.querySelectorAll<HTMLElement>(GRIP) ?? []
    ;[...grips].find((g) => g.dataset.row === key)?.focus({ preventScroll: true })
    await settle(next)
  }

  /** Carried no more, with the page drawing the order saved. */
  function release(): void {
    carried.value = null
    preview.value = null
    o.held?.(null)
  }

  /** Puts the carried thing down where it is, and saves the order. */
  function putDown(): void {
    const key = carried.value
    const order = preview.value
    if (!key || !order) return
    const name = o.name(key, order)
    release()
    if (!o.same(order, o.order())) o.commit(order)
    o.announce(`${name} put down.`)
  }

  function onKeydown(ev: KeyboardEvent): void {
    const grip = (ev.target as Element | null)?.closest<HTMLElement>(GRIP)
    const does = carryKey(ev)
    if (!grip || !o.root()?.contains(grip) || !does || stop) return
    const key = grip.dataset.row as Key
    const mine = carried.value === key
    if (does === 'take') {
      claim(ev)
      if (mine) return putDown()
      putDown()
      const order = o.order()
      carried.value = key
      preview.value = order
      o.held?.(key)
      o.announce(`${o.name(key, order)} picked up, ${o.place(key, order)}. ${o.how()}`)
      return
    }
    const order = preview.value
    if (!mine || !order) return
    if (does === 'back') {
      claim(ev)
      const name = o.name(key, order)
      carried.value = null
      void redraw(null, key)
      o.announce(`${name} put back.`)
      return
    }
    const step = o.step(order, key, does)
    if (!step) return
    claim(ev)
    if (step.said !== null) o.announce(step.said)
    if (step.next) void redraw(step.next, key)
  }

  /** Focus that leaves a carried thing's grip puts it down where it is. */
  function onFocusout(ev: FocusEvent): void {
    leaveCarry(ev, () => carried.value, putDown)
  }

  /**
   * Puts back whatever is carried, saving nothing: a pointer's drag and the keyboard's. For an
   * order that changed under it (Edit plan closed, another week, another tab, a sync): the one it
   * carried is the old one, and saving it later would put that back.
   */
  function cancel(): void {
    stop?.()
    const key = carried.value
    if (!key) return
    const name = o.name(key, preview.value ?? o.order())
    release()
    o.announce(`${name} put back.`)
  }

  onBeforeUnmount(() => stop?.())

  return { preview, carried, onPointerDown, onKeydown, onFocusout, cancel }
}

/**
 * Listens for the grips' presses, keys and focus on their box itself rather than through the
 * template: Vue's handler drops an event stamped no later than the handler was attached, and an
 * event a Reka layer's own handler stamped first can carry the same time (a frozen clock in a test
 * does it). `active` is whether the box is being arranged now.
 */
export function useCarryOn(
  root: Readonly<Ref<HTMLElement | null>>,
  carry: Pick<ReturnType<typeof useCarry>, 'onPointerDown' | 'onKeydown' | 'onFocusout'>,
  active: () => boolean = () => true,
): void {
  const onDown = (ev: PointerEvent): void => {
    if (active()) carry.onPointerDown(ev)
  }
  const onKey = (ev: KeyboardEvent): void => {
    if (active()) carry.onKeydown(ev)
  }
  const onOut = (ev: FocusEvent): void => {
    if (active()) carry.onFocusout(ev)
  }
  function ignore(el: HTMLElement | null | undefined): void {
    el?.removeEventListener('pointerdown', onDown)
    el?.removeEventListener('keydown', onKey)
    el?.removeEventListener('focusout', onOut)
  }
  watch(
    root,
    (el, was) => {
      ignore(was)
      el?.addEventListener('pointerdown', onDown)
      el?.addEventListener('keydown', onKey)
      el?.addEventListener('focusout', onOut)
    },
    { immediate: true, flush: 'sync' },
  )
  onBeforeUnmount(() => ignore(root.value))
}

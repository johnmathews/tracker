import { nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import {
  GRIP,
  SETTLE_MS,
  SLIDE_MS,
  START_PX,
  carryKey,
  claim,
  edgeStep,
  followPress,
  leaveCarry,
  slideFrom,
  useAnnouncer,
} from '@/composables/carry'

/** A row of the list, its key in `data-arrange-row`. */
const ROW = '[data-arrange-row]'
/** What scrolls under a carried row: the dialog's body; the window outside a dialog. */
const SCROLLER = '[data-slot="page-dialog-body"]'

export interface ListArrangeOptions {
  /** The list: each row a `[data-arrange-row]` with a RowGrip in it. */
  root: Readonly<Ref<HTMLElement | null>>
  /** The rows' keys, in the order saved. */
  order: () => readonly string[]
  /** What a row is called in what is said. */
  name: (key: string) => string
  /** The device asks for reduced motion: nothing slides. */
  reduced: () => boolean
  /** The new order, to save. */
  commit: (next: string[]) => void
}

/** `order` with `key` at place `to`. */
export function placeAt(order: readonly string[], key: string, to: number): string[] {
  const next = order.filter((k) => k !== key)
  next.splice(to, 0, key)
  return next
}

/** A row as the drag reads it at its start, from the list's top. */
interface Measured {
  key: string
  top: number
  height: number
}

/**
 * Where the row at `from` lands once it is `dy` from its place: past every row whose middle its
 * leading edge has passed, so each makes room at half a row's travel (RowGrip card, K378).
 */
export function landingOf(rows: readonly Measured[], from: number, dy: number): number {
  const me = rows[from]!
  const top = me.top + dy
  let to = from
  rows.forEach((r, i) => {
    const middle = r.top + r.height / 2
    if (i < from && top < middle) to = Math.min(to, i)
    if (i > from && top + me.height > middle) to = i
  })
  return to
}

/**
 * Arranging one plain list by its rows' grips (Customise trackers, K431; RowGrip card): a grip lifts
 * its row, which follows the pointer up and down inside the list while the others make room; let
 * go, the new order is saved. Near the top or foot of what scrolls, that scrolls under it. Escape,
 * or a cancelled pointer, puts it back.
 *
 * On the keyboard, Space (or Enter) on a grip picks its row up, ↑ and ↓ move it a place, Space puts
 * it down and saves, and Escape puts it back. Focus leaving a carried row puts it down where it is.
 * Every step is said.
 *
 * The list draws the state: `rows` (the keys as they stand on the page: a key's move is drawn at
 * once, unsaved), `places` (the order a drag would leave), `held` (the row carried, by a pointer or
 * a key), `carried` (by a key), `shift` (each row's move in pixels while a pointer drags) and
 * `said` (for a polite live region).
 */
export function useListArrange(o: ListArrangeOptions) {
  const { said, announce } = useAnnouncer()
  /** The order while a key carries a row. */
  const preview = ref<string[] | null>(null)
  /** The order a pointer's drag would leave now. */
  const landing = ref<string[] | null>(null)
  const carried = ref<string | null>(null)
  const lifted = ref<string | null>(null)
  const shift = ref<Record<string, number>>({})
  let stop: (() => void) | null = null

  const rows = (): readonly string[] => preview.value ?? o.order()
  const places = (): readonly string[] => landing.value ?? rows()
  const held = (): string | null => lifted.value ?? carried.value
  const same = (a: readonly string[], b: readonly string[]): boolean =>
    a.length === b.length && a.every((k, i) => k === b[i])

  function elements(): HTMLElement[] {
    return [...(o.root.value?.querySelectorAll<HTMLElement>(ROW) ?? [])]
  }
  function tops(): Map<string, number> {
    return new Map(
      elements().map((el) => [el.dataset.arrangeRow!, el.getBoundingClientRect().top] as const),
    )
  }
  /** Slides each row from where it was to where it stands now. */
  function slide(before: Map<string, number>, ms: number): void {
    if (o.reduced()) return
    for (const el of elements()) {
      const was = before.get(el.dataset.arrangeRow!)
      const dy = was === undefined ? 0 : was - el.getBoundingClientRect().top
      if (Math.abs(dy) >= 0.5) slideFrom(el, 0, dy, ms)
    }
  }

  /* ---- The pointer. ---- */

  function onPointerDown(ev: PointerEvent): void {
    const root = o.root.value
    const grip = (ev.target as Element | null)?.closest<HTMLElement>(GRIP)
    if (!root || !grip || ev.button > 0 || carried.value || stop) return
    const key = grip.dataset.row!
    // No text selection, no focus ring from a press, and no scroll from a finger on the grip.
    ev.preventDefault()
    const corner = root.getBoundingClientRect().top
    const boxes: Measured[] = elements().map((el) => {
      const box = el.getBoundingClientRect()
      return { key: el.dataset.arrangeRow!, top: box.top - corner, height: box.height }
    })
    const from = boxes.findIndex((b) => b.key === key)
    const me = boxes[from]
    if (!me) return
    const order = boxes.map((b) => b.key)
    const last = boxes.at(-1)!
    const scroller = root.closest<HTMLElement>(SCROLLER)
    const y0 = ev.clientY - corner
    let lastY = ev.clientY
    let started = false
    let to = from

    const update = (): void => {
      const moved = lastY - root.getBoundingClientRect().top - y0
      if (!started && Math.abs(moved) < START_PX) return
      started = true
      lifted.value = key
      // It keeps to the list.
      const dy = Math.max(
        boxes[0]!.top - me.top,
        Math.min(last.top + last.height - me.height - me.top, moved),
      )
      to = landingOf(boxes, from, dy)
      const shifts: Record<string, number> = { [key]: dy }
      boxes.forEach((b, i) => {
        if (i >= to && i < from) shifts[b.key] = me.height
        else if (i <= to && i > from) shifts[b.key] = -me.height
      })
      shift.value = shifts
      landing.value = placeAt(order, key, to)
    }

    stop = followPress(ev, grip, {
      move: (e) => {
        lastY = e.clientY
        update()
      },
      frame: () => {
        if (!started) return
        const box = scroller?.getBoundingClientRect()
        const step = edgeStep(lastY, box?.top ?? 0, box?.bottom ?? window.innerHeight)
        if (!step) return
        if (scroller) scroller.scrollTop += step
        else window.scrollBy(0, step)
        update()
      },
      end: (cancel) => {
        stop = null
        if (!started) return
        const before = tops()
        const next = placeAt(order, key, to)
        lifted.value = null
        landing.value = null
        shift.value = {}
        if (cancel) announce(`${o.name(key)} put back.`)
        else {
          if (to !== from) o.commit(next)
          announce(`${o.name(key)}, ${to + 1} of ${order.length}.`)
        }
        // It settles from where it was let go into its place.
        void nextTick(() => slide(before, SETTLE_MS))
      },
    })
  }

  /* ---- The keyboard. ---- */

  /** Draws `next` (or the saved order, for null), sliding each row, with focus kept on the grip. */
  async function redraw(next: string[] | null, key: string): Promise<void> {
    const before = tops()
    preview.value = next
    await nextTick()
    const row = elements().find((el) => el.dataset.arrangeRow === key)
    row?.querySelector<HTMLElement>(GRIP)?.focus({ preventScroll: true })
    if (row) keepInView(row)
    slide(before, SLIDE_MS)
  }

  /** Scrolls the dialog's body, or the window on a page, so the row a key moved stays in sight. */
  function keepInView(row: HTMLElement): void {
    const scroller = row.closest<HTMLElement>(SCROLLER)
    const box = scroller?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight }
    const { top, bottom } = row.getBoundingClientRect()
    const by = top < box.top ? top - box.top - 8 : bottom > box.bottom ? bottom - box.bottom + 8 : 0
    if (!by) return
    if (scroller) scroller.scrollTop += by
    else window.scrollBy(0, by)
  }

  /** Puts the carried row down where it is, and saves the order. */
  function putDown(): void {
    const key = carried.value
    const next = preview.value
    if (!key || !next) return
    carried.value = null
    preview.value = null
    if (!same(next, o.order())) o.commit(next)
    announce(`${o.name(key)} put down.`)
  }

  function onKeydown(ev: KeyboardEvent): void {
    const key = (ev.target as Element | null)?.closest<HTMLElement>(GRIP)?.dataset.row
    const step = carryKey(ev)
    if (!key || !step || stop) return
    if (step === 'take') {
      claim(ev)
      if (carried.value === key) return putDown()
      putDown()
      const order = [...o.order()]
      carried.value = key
      preview.value = order
      const place = `${order.indexOf(key) + 1} of ${order.length}`
      announce(`${o.name(key)} picked up, ${place}. Up and Down move it.`)
      return
    }
    if (carried.value !== key || !preview.value) return
    claim(ev)
    if (step === 'back') {
      carried.value = null
      announce(`${o.name(key)} put back.`)
      void redraw(null, key)
      return
    }
    if (step !== 'up' && step !== 'down') return
    const at = preview.value.indexOf(key)
    const to = Math.max(0, Math.min(preview.value.length - 1, at + (step === 'up' ? -1 : 1)))
    announce(`${o.name(key)}, ${to + 1} of ${preview.value.length}.`)
    if (to !== at) void redraw(placeAt(preview.value, key, to), key)
  }

  function onFocusout(ev: FocusEvent): void {
    leaveCarry(ev, () => carried.value, putDown)
  }

  // The order changed under a carried row (another tab, a sync): it is put back, saving nothing.
  watch(
    () => o.order().join(),
    () => {
      stop?.()
      const key = carried.value
      if (!key) return
      carried.value = null
      preview.value = null
      announce(`${o.name(key)} put back.`)
    },
    { flush: 'sync' },
  )

  // Added to the element itself, as tileArrange's are: Vue's own handler drops an event stamped no
  // later than the handler was attached.
  function listen(el: HTMLElement | null, on: boolean): void {
    const call = on ? 'addEventListener' : 'removeEventListener'
    el?.[call]('pointerdown', onPointerDown as EventListener)
    el?.[call]('keydown', onKeydown as EventListener)
    el?.[call]('focusout', onFocusout as EventListener)
  }
  watch(
    o.root,
    (el, was) => {
      listen(was ?? null, false)
      listen(el, true)
    },
    { immediate: true, flush: 'sync' },
  )
  onBeforeUnmount(() => {
    stop?.()
    listen(o.root.value, false)
  })

  return { said, rows, places, held, carried, lifted, shift }
}

import { nextTick, ref, watch, type Ref } from 'vue'
import {
  SETTLE_MS,
  SLIDE_MS,
  edgeStep,
  slideFrom,
  useAnnouncer,
  useCarry,
  useCarryOn,
  type Dragging,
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
  /** The order a pointer's drag would leave now. */
  const landing = ref<string[] | null>(null)
  const lifted = ref<string | null>(null)
  const shift = ref<Record<string, number>>({})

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

  /** A pointer's drag of the row `key`, from where the rows stand at the press. */
  function lift(key: string, _: HTMLElement, at: Readonly<{ y: number }>): Dragging | null {
    const root = o.root.value!
    const corner = root.getBoundingClientRect().top
    const boxes: Measured[] = elements().map((el) => {
      const box = el.getBoundingClientRect()
      return { key: el.dataset.arrangeRow!, top: box.top - corner, height: box.height }
    })
    const from = boxes.findIndex((b) => b.key === key)
    const me = boxes[from]
    if (!me) return null
    const order = boxes.map((b) => b.key)
    const last = boxes.at(-1)!
    const scroller = root.closest<HTMLElement>(SCROLLER)
    const y0 = at.y - corner
    let to = from
    const gone = (): number => at.y - root.getBoundingClientRect().top - y0

    return {
      moved: () => Math.abs(gone()),
      start: () => (lifted.value = key),
      draw: () => {
        // It keeps to the list.
        const dy = Math.max(
          boxes[0]!.top - me.top,
          Math.min(last.top + last.height - me.height - me.top, gone()),
        )
        to = landingOf(boxes, from, dy)
        const shifts: Record<string, number> = { [key]: dy }
        boxes.forEach((b, i) => {
          if (i >= to && i < from) shifts[b.key] = me.height
          else if (i <= to && i > from) shifts[b.key] = -me.height
        })
        shift.value = shifts
        landing.value = placeAt(order, key, to)
      },
      scroll: () => {
        const box = scroller?.getBoundingClientRect()
        const step = edgeStep(at.y, box?.top ?? 0, box?.bottom ?? window.innerHeight)
        if (!step) return false
        if (scroller) scroller.scrollTop += step
        else window.scrollBy(0, step)
        return true
      },
      end: (cancel) => {
        const before = tops()
        lifted.value = null
        landing.value = null
        shift.value = {}
        if (cancel) announce(`${o.name(key)} put back.`)
        else {
          if (to !== from) o.commit(placeAt(order, key, to))
          announce(`${o.name(key)}, ${to + 1} of ${order.length}.`)
        }
        // It settles from where it was let go into its place.
        void nextTick(() => slide(before, SETTLE_MS))
      },
    }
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

  const place = (key: string, order: readonly string[]): string =>
    `${order.indexOf(key) + 1} of ${order.length}`

  const carry = useCarry<string, readonly string[]>({
    root: () => o.root.value,
    order: () => [...o.order()],
    same: (a, b) => a.length === b.length && a.every((k, i) => k === b[i]),
    name: o.name,
    place,
    how: () => 'Up and Down move it.',
    step: (order, key, to) => {
      // The list has one column: a carried row keeps the other two arrows, and stays.
      if (to === 'left' || to === 'right') return { next: null, said: null }
      const at = order.indexOf(key)
      const now = Math.max(0, Math.min(order.length - 1, at + (to === 'up' ? -1 : 1)))
      const next = placeAt(order, key, now)
      return { next: now === at ? null : next, said: `${o.name(key)}, ${place(key, next)}.` }
    },
    commit: (next) => o.commit([...next]),
    announce,
    lift,
    redraw: (key) => {
      const before = tops()
      return () => {
        const row = elements().find((el) => el.dataset.arrangeRow === key)
        if (row) keepInView(row)
        slide(before, SLIDE_MS)
      }
    },
  })
  useCarryOn(o.root, carry)
  const { preview, carried } = carry

  // The order changed under a carried row (another tab, a sync): it is put back, saving nothing.
  watch(
    () => o.order().join(),
    () => carry.cancel(),
    { flush: 'sync' },
  )

  const rows = (): readonly string[] => preview.value ?? o.order()
  const places = (): readonly string[] => landing.value ?? rows()
  const held = (): string | null => lifted.value ?? carried.value

  return { said, rows, places, held, carried, lifted, shift }
}

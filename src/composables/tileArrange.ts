import { nextTick, ref, type Ref } from 'vue'
import {
  SETTLE_MS,
  SLIDE_MS,
  edgeStep,
  slideFrom,
  useCarry,
  useCarryOn,
  type Dragging,
} from '@/composables/carry'
import {
  columnsOf,
  placeSection,
  sameArrangement,
  stepSection,
  type Arrangement,
  type SectionColumn,
  type SectionKey,
} from '@/lib/itemSections'

/** A tile on the page: the section's element, its key in `data-section-key`. */
export const TILE = '[data-section-key]'
/** A column of tiles, its name in `data-column`. */
export const COLUMN = '[data-column]'
/** What scrolls under a carried tile: the dialog's body; the window outside a dialog. */
const SCROLLER = '[data-slot="page-dialog-body"]'

/** Where a dragged tile will land, drawn as a dashed slot: its box from the columns' corner. */
export type Slot = {
  left: number
  top: number
  width: number
  height: number
  column: SectionColumn
  /** Its place among the column's other tiles. */
  index: number
}

export interface TileArrangeOptions {
  /**
   * The columns' box: each column a `[data-column]`, each of its tiles a `[data-section-key]`. The
   * arranger listens on it for its grips' presses, keys and focus.
   */
  root: Readonly<Ref<HTMLElement | null>>
  /** Whether the page is arranging: the grips are there, and the box's events are theirs. */
  active?: () => boolean
  /** The arrangement on show. */
  arrangement: () => Arrangement
  /**
   * The arrangement as the page draws it, leaving out a section it has no tile for (Group on a
   * page with no Group section, K408): tiles count, move and are said among the ones on show, and
   * `commit` gets this form, for the page to put the rest back (`putBack`). Left out, all of it.
   */
  shown?: (a: Arrangement) => Arrangement
  /** Two columns (a laptop), or one folded. */
  twoColumns: () => boolean
  /** A section's heading, which names it in what is said. */
  title: (key: SectionKey) => string
  /** The device asks for reduced motion: nothing slides. */
  reduced: () => boolean
  /** The arrangement with a tile in its new place, to save. */
  commit: (next: Arrangement) => void
  /** Words for a screen reader (an aria-live region). */
  announce: (text: string) => void
}

/** "2 of 3 in the left column", or folded "2 of 4": a section's place in what the page draws. */
export function placeIn(a: Arrangement, key: SectionKey, twoColumns: boolean): string {
  if (!twoColumns) return `${a.order.indexOf(key) + 1} of ${a.order.length}`
  const { left, right } = columnsOf(a)
  const side = left.includes(key) ? 'left' : 'right'
  const column = side === 'left' ? left : right
  return `${column.indexOf(key) + 1} of ${column.length} in the ${side} column`
}

/** How much of a carried tile the dialog's body keeps in sight: its heading line and a little more. */
const IN_SIGHT = 56

/**
 * Scrolls the dialog's body, and only it, so a tile the keyboard moved keeps its heading line in
 * sight: the page behind the dialog stays where it was.
 */
function keepInView(root: HTMLElement, key: string): void {
  const scroller = root.closest<HTMLElement>(SCROLLER)
  const tile = root.querySelector(`${TILE}[data-section-key="${key}"]`)
  if (!scroller || !tile) return
  const s = scroller.getBoundingClientRect()
  const t = tile.getBoundingClientRect()
  if (t.top < s.top) scroller.scrollTop += t.top - s.top - 8
  else if (t.top + IN_SIGHT > s.bottom) scroller.scrollTop += t.top + IN_SIGHT - s.bottom + 8
}

/** A column as the drag reads it at its start, from the columns' corner. */
type Measured = {
  name: SectionColumn
  left: number
  top: number
  width: number
  gap: number
  tiles: { key: SectionKey; top: number; height: number }[]
}

/** Each tile's box on screen now, by key. */
function boxesOf(root: HTMLElement): Map<string, DOMRect> {
  return new Map(
    [...root.querySelectorAll<HTMLElement>(TILE)].map((el) => [
      el.dataset.sectionKey!,
      el.getBoundingClientRect(),
    ]),
  )
}

/** Slides each tile from where it was (`before`) to where it stands now. */
function slide(root: HTMLElement, before: Map<string, DOMRect>, ms: number): void {
  for (const el of root.querySelectorAll<HTMLElement>(TILE)) {
    const was = before.get(el.dataset.sectionKey!)
    if (!was) continue
    const now = el.getBoundingClientRect()
    const dx = was.left - now.left
    const dy = was.top - now.top
    if (Math.abs(dx) + Math.abs(dy) >= 0.5) slideFrom(el, dx, dy, ms)
  }
}

/**
 * Arranging an activity's page by its tiles (K334, ItemPage card; RowGrip card): a tile's grip
 * lifts it under the pointer, a slot shows where it lands, in its column or the other, and the
 * other tiles slide to make room; let go, the arrangement takes the new place. Near the dialog
 * body's top or foot the body scrolls under it. Escape, or a cancelled pointer, puts it back.
 *
 * On the keyboard, Space (or Enter) on a grip picks its tile up, ↑ and ↓ move it a place in its
 * column (folded, in the order), ← and → move it to the other column (the page draws `preview`,
 * unsaved), Space puts it down and saves, and Escape puts it back. Focus leaving a carried tile
 * puts it down where it is. Every step is announced.
 *
 * The page draws the state: `preview` (the arrangement while a key carries a tile), `carried`
 * (its key), `lifted` (the tile a pointer carries), `shift` (its move, in pixels), `offsets` (each
 * other tile's move up or down) and `slot` (where it will land).
 */
export function useTileArrange(o: TileArrangeOptions) {
  /** The arrangement as the page draws it (`shown`). */
  const view = (a: Arrangement): Arrangement => o.shown?.(a) ?? a
  const lifted = ref<SectionKey | null>(null)
  const shift = ref<{ dx: number; dy: number } | null>(null)
  const offsets = ref<Partial<Record<SectionKey, number>>>({})
  const slot = ref<Slot | null>(null)
  /** Whether a pointer is carrying a tile: the other tiles slide to their places. */
  const dragging = ref(false)

  const motion = (): boolean => !o.reduced()

  function measure(root: HTMLElement): Measured[] {
    const corner = root.getBoundingClientRect()
    return [...root.querySelectorAll<HTMLElement>(COLUMN)].map((col) => {
      const box = col.getBoundingClientRect()
      return {
        name: col.dataset.column as SectionColumn,
        left: box.left - corner.left,
        top: box.top - corner.top,
        width: box.width,
        gap: parseFloat(getComputedStyle(col).rowGap) || 0,
        tiles: [...col.querySelectorAll<HTMLElement>(`:scope > ${TILE}`)].map((t) => {
          const r = t.getBoundingClientRect()
          return {
            key: t.dataset.sectionKey as SectionKey,
            top: r.top - corner.top,
            height: r.height,
          }
        }),
      }
    })
  }

  /** A pointer's drag of the tile `key`, from where the tiles stand at the press. */
  function lift(
    key: SectionKey,
    _: HTMLElement,
    at: Readonly<{ x: number; y: number }>,
  ): Dragging | null {
    const root = o.root.value!
    const cols = measure(root)
    const from = cols.find((c) => c.tiles.some((t) => t.key === key))
    const me = from?.tiles.find((t) => t.key === key)
    if (!from || !me) return null
    const scroller = root.closest<HTMLElement>(SCROLLER)
    const a = view(o.arrangement())
    /** The pointer from the columns' corner, which scrolls with them. */
    const pointer = (): { x: number; y: number } => {
      const corner = root.getBoundingClientRect()
      return { x: at.x - corner.left, y: at.y - corner.top }
    }
    const p0 = pointer()
    let landing: { column: SectionColumn; index: number } | null = null

    return {
      moved: () => {
        const p = pointer()
        return Math.hypot(p.x - p0.x, p.y - p0.y)
      },
      start: () => {
        dragging.value = true
        lifted.value = key
      },
      draw: () => {
        const p = pointer()
        // The column under the pointer: the last one it has passed the start of, less half the gap.
        let col = cols[0]!
        for (const c of cols) if (p.x >= c.left - 8) col = c
        // The place in it: after every other tile whose middle is above the pointer.
        const others = col.tiles.filter((t) => t.key !== key)
        let y = col.top
        let index = 0
        for (const t of others) {
          if (y + t.height / 2 < p.y) index++
          y += t.height + col.gap
        }
        landing = { column: col.name, index }
        // Every tile to its place with the carried one there: the others' moves, and the slot.
        const shifts: Partial<Record<SectionKey, number>> = {}
        let place = { top: me.top, left: from.left, width: from.width }
        for (const c of cols) {
          const keys = c.tiles.filter((t) => t.key !== key)
          let top = c.top
          keys.forEach((t, i) => {
            if (c === col && i === index) {
              place = { top, left: c.left, width: c.width }
              top += me.height + c.gap
            }
            if (Math.abs(top - t.top) >= 0.5) shifts[t.key] = top - t.top
            top += t.height + c.gap
          })
          if (c === col && index >= keys.length) place = { top, left: c.left, width: c.width }
        }
        offsets.value = shifts
        shift.value = { dx: p.x - p0.x, dy: p.y - p0.y }
        slot.value = { ...place, height: me.height, column: col.name, index }
      },
      // Near the scroller's top or foot, it scrolls under the tile.
      scroll: () => {
        const box = scroller?.getBoundingClientRect()
        const step = edgeStep(at.y, box?.top ?? 0, box?.bottom ?? window.innerHeight)
        if (step && scroller) scroller.scrollTop += step
        else if (step) window.scrollBy(0, step)
        return true
      },
      end: (cancel) => {
        const landed = boxesOf(root)
        let next: Arrangement | null = null
        if (!cancel && landing) {
          next = view(placeSection(a, key, landing.column, landing.index))
          if (sameArrangement(next, a)) next = null
        }
        offsets.value = {}
        shift.value = null
        slot.value = null
        lifted.value = null
        dragging.value = false
        if (next) {
          o.commit(next)
          o.announce(`${o.title(key)}, ${placeIn(next, key, o.twoColumns())}.`)
        } else if (cancel) o.announce(`${o.title(key)} put back.`)
        // It settles from where it was let go into its place; put back, the others slide back too.
        if (motion()) void nextTick(() => slide(root, landed, SETTLE_MS))
      },
    }
  }

  const carry = useCarry<SectionKey, Arrangement>({
    root: () => o.root.value,
    order: () => view(o.arrangement()),
    same: sameArrangement,
    name: o.title,
    place: (key, a) => placeIn(a, key, o.twoColumns()),
    how: () => (o.twoColumns() ? 'The arrow keys move it.' : 'Up and Down move it.'),
    step: (a, key, to) => {
      const stepped = stepSection(a, key, to, o.twoColumns())
      const next = stepped && view(stepped)
      return { next, said: `${o.title(key)}, ${placeIn(next ?? a, key, o.twoColumns())}.` }
    },
    commit: o.commit,
    announce: o.announce,
    lift,
    redraw: (key) => {
      const root = o.root.value
      const before = root ? boxesOf(root) : new Map<string, DOMRect>()
      return () => {
        if (!root) return
        keepInView(root, key)
        if (motion()) slide(root, before, SLIDE_MS)
      }
    },
  })
  useCarryOn(o.root, carry, o.active)
  const { preview, carried, cancel } = carry

  return {
    preview,
    carried,
    lifted,
    shift,
    offsets,
    slot,
    dragging,
    cancel,
  }
}

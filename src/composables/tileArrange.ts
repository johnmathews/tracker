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
  const preview = ref<Arrangement | null>(null)
  /** The arrangement as the page draws it (`shown`). */
  const view = (a: Arrangement): Arrangement => o.shown?.(a) ?? a
  const carried = ref<SectionKey | null>(null)
  const lifted = ref<SectionKey | null>(null)
  const shift = ref<{ dx: number; dy: number } | null>(null)
  const offsets = ref<Partial<Record<SectionKey, number>>>({})
  const slot = ref<Slot | null>(null)
  /** Whether a pointer is carrying a tile: the other tiles slide to their places. */
  const dragging = ref(false)
  let stop: (() => void) | null = null

  const motion = (): boolean => !o.reduced()
  const name = (key: SectionKey): string => o.title(key)

  /* ---- The pointer. ---- */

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

  function onPointerDown(ev: PointerEvent): void {
    const root = o.root.value
    const grip = (ev.target as Element | null)?.closest<HTMLElement>(GRIP)
    if (!root || !grip || !root.contains(grip) || ev.button > 0 || carried.value || stop) return
    const key = grip.dataset.row as SectionKey
    // No text selection, no focus ring from a press, and no scroll from a finger on the grip.
    ev.preventDefault()
    const cols = measure(root)
    const from = cols.find((c) => c.tiles.some((t) => t.key === key))
    const me = from?.tiles.find((t) => t.key === key)
    if (!from || !me) return
    const scroller = root.closest<HTMLElement>(SCROLLER)
    const a = view(o.arrangement())
    const corner0 = root.getBoundingClientRect()
    const x0 = ev.clientX - corner0.left
    const y0 = ev.clientY - corner0.top
    let lastX = ev.clientX
    let lastY = ev.clientY
    let started = false
    let landing: { column: SectionColumn; index: number } | null = null

    const update = (): void => {
      const corner = root.getBoundingClientRect()
      const px = lastX - corner.left
      const py = lastY - corner.top
      const dx = px - x0
      const dy = py - y0
      if (!started && Math.hypot(dx, dy) < START_PX) return
      if (!started) {
        started = true
        dragging.value = true
        lifted.value = key
      }
      // The column under the pointer: the last one it has passed the start of, less half the gap.
      let col = cols[0]!
      for (const c of cols) if (px >= c.left - 8) col = c
      // The place in it: after every other tile whose middle is above the pointer.
      const others = col.tiles.filter((t) => t.key !== key)
      let y = col.top
      let index = 0
      for (const t of others) {
        if (y + t.height / 2 < py) index++
        y += t.height + col.gap
      }
      landing = { column: col.name, index }
      // Every tile to its place with the carried one there: the others' moves, and the slot.
      const shifts: Partial<Record<SectionKey, number>> = {}
      let at = { top: me.top, left: from.left, width: from.width }
      for (const c of cols) {
        const keys = c.tiles.filter((t) => t.key !== key)
        let top = c.top
        keys.forEach((t, i) => {
          if (c === col && i === index) {
            at = { top, left: c.left, width: c.width }
            top += me.height + c.gap
          }
          if (Math.abs(top - t.top) >= 0.5) shifts[t.key] = top - t.top
          top += t.height + c.gap
        })
        if (c === col && index >= keys.length) at = { top, left: c.left, width: c.width }
      }
      offsets.value = shifts
      shift.value = { dx, dy }
      slot.value = { ...at, height: me.height, column: col.name, index }
    }

    // Near the scroller's top or foot, it scrolls under the tile.
    const edge = (): void => {
      if (!started) return
      const box = scroller?.getBoundingClientRect()
      const step = edgeStep(lastY, box?.top ?? 0, box?.bottom ?? window.innerHeight)
      if (step && scroller) scroller.scrollTop += step
      else if (step) window.scrollBy(0, step)
      update()
    }

    const onMove = (e: PointerEvent): void => {
      lastX = e.clientX
      lastY = e.clientY
      update()
    }

    const end = (cancel: boolean): void => {
      stop = null
      if (!started) return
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
        o.announce(`${name(key)}, ${placeIn(next, key, o.twoColumns())}.`)
      } else if (cancel) o.announce(`${name(key)} put back.`)
      // It settles from where it was let go into its place; put back, the others slide back too.
      if (motion()) void nextTick(() => slide(root, landed, SETTLE_MS))
    }

    stop = followPress(ev, grip, { move: onMove, frame: edge, end })
  }

  /* ---- The keyboard. ---- */

  /** Focus back on a tile's grip, once the tiles have moved under it. */
  function refocus(key: SectionKey): void {
    const grips = o.root.value?.querySelectorAll<HTMLElement>(GRIP) ?? []
    ;[...grips].find((g) => g.dataset.row === key)?.focus({ preventScroll: true })
  }

  /** Draws `next` (or the arrangement, for null), sliding each tile from where it was. */
  async function redraw(next: Arrangement | null, key: SectionKey): Promise<void> {
    const root = o.root.value
    const before = root ? boxesOf(root) : new Map<string, DOMRect>()
    preview.value = next
    await nextTick()
    refocus(key)
    if (root) keepInView(root, key)
    if (root && motion()) slide(root, before, SLIDE_MS)
  }

  /** Puts the carried tile down where it is, and saves the arrangement. */
  function putDown(): void {
    const key = carried.value
    const next = preview.value
    if (!key || !next) return
    carried.value = null
    preview.value = null
    if (!sameArrangement(next, view(o.arrangement()))) o.commit(next)
    o.announce(`${name(key)} put down.`)
  }

  function onKeydown(ev: KeyboardEvent): void {
    const grip = (ev.target as Element | null)?.closest<HTMLElement>(GRIP)
    if (!grip || !o.root.value?.contains(grip)) return
    const key = grip.dataset.row as SectionKey
    const mine = carried.value === key
    const step = carryKey(ev)
    if (step === 'take') {
      claim(ev)
      if (mine) return putDown()
      if (carried.value) putDown()
      const a = view(o.arrangement())
      carried.value = key
      preview.value = a
      const how = o.twoColumns() ? 'The arrow keys move it.' : 'Up and Down move it.'
      o.announce(`${name(key)} picked up, ${placeIn(a, key, o.twoColumns())}. ${how}`)
      return
    }
    if (!mine || !preview.value || !step) return
    claim(ev)
    if (step === 'back') {
      carried.value = null
      void redraw(null, key)
      o.announce(`${name(key)} put back.`)
      return
    }
    const stepped = stepSection(preview.value, key, step, o.twoColumns())
    const next = stepped && view(stepped)
    o.announce(`${name(key)}, ${placeIn(next ?? preview.value, key, o.twoColumns())}.`)
    if (next) void redraw(next, key)
  }

  /** Focus that leaves a carried tile's grip puts the tile down where it is. */
  function onFocusout(ev: FocusEvent): void {
    leaveCarry(ev, () => carried.value, putDown)
  }

  /**
   * Puts back whatever is carried, saving nothing: a pointer's drag and the keyboard's tile. For
   * arranging that ends, or an arrangement that changed under it (another tab, a sync).
   */
  function cancel(): void {
    stop?.()
    const key = carried.value
    if (!key) return
    carried.value = null
    preview.value = null
    o.announce(`${name(key)} put back.`)
  }

  /*
   * The box's listeners, added to the element itself rather than through the template: Vue's
   * handler drops an event stamped no later than the handler was attached, and an event a Reka
   * layer's own handler stamped first can carry the same time (a frozen clock in a test does it).
   */
  const active = (): boolean => o.active?.() ?? true
  const onDown = (ev: PointerEvent): void => {
    if (active()) onPointerDown(ev)
  }
  const onKey = (ev: KeyboardEvent): void => {
    if (active()) onKeydown(ev)
  }
  const onOut = (ev: FocusEvent): void => {
    if (active()) onFocusout(ev)
  }
  watch(
    o.root,
    (el, was) => {
      was?.removeEventListener('pointerdown', onDown)
      was?.removeEventListener('keydown', onKey)
      was?.removeEventListener('focusout', onOut)
      el?.addEventListener('pointerdown', onDown)
      el?.addEventListener('keydown', onKey)
      el?.addEventListener('focusout', onOut)
    },
    { immediate: true, flush: 'sync' },
  )

  onBeforeUnmount(() => {
    stop?.()
    const el = o.root.value
    el?.removeEventListener('pointerdown', onDown)
    el?.removeEventListener('keydown', onKey)
    el?.removeEventListener('focusout', onOut)
  })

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

import { nextTick, onBeforeUnmount, ref, type Ref } from 'vue'
import {
  NO_DROP,
  applyDrop,
  blocksOf,
  carriedRows,
  groupOf,
  placeOf,
  resolveDrop,
  rowName,
  rowsOf,
  sameOrder,
  stepDrop,
  type Arranged,
  type Drop,
  type Placed,
  type Row,
} from '@/lib/rowOrder'
import { headOver } from '@/composables/screenSprint'

/** A row's grip (RowGrip card): the one place a row is picked up by. */
export const GRIP = '[data-slot="row-grip"]'
/** A group's name as its field in Edit plan (K282): a press there edits it, never carries a row. */
export const GROUP_NAME = '[data-group-name]'

/** How far the pointer goes before a press on a grip becomes a drag. */
const START_PX = 4
/** How near the window's top or foot the page scrolls under a carried row (K276). */
const EDGE_PX = 56
/** How far it scrolls each frame there. */
const EDGE_STEP = 8
/** A row sliding to its new place after a key (K276), and a dropped row settling into its own. */
export const SLIDE_MS = 240
export const SETTLE_MS = 160
const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)'

/** The lifted row's box while a pointer carries it, in pixels from the table's top left. */
export type Lift = {
  top: number
  left: number
  width: number
  height: number
  /** How far it has moved from where it was. */
  dy: number
  /** "Group with Deep Squats" or "Add to Push Ups" while it is over another row's middle. */
  tag: string | null
}

export interface RowArrangeOptions {
  table: Readonly<Ref<HTMLTableElement | null>>
  /** The rows' plan items in their order. */
  items: () => readonly Arranged[]
  /** Whether a group is open (K279), by its key. */
  isOpen: (key: string) => boolean
  /** Whether a row dropped onto another row's middle groups them (K280). */
  grouping: () => boolean
  /** The device asks for reduced motion: nothing slides. */
  reduced: () => boolean
  /** The plan in its new order, to save, and the pointer's drop that made it. */
  commit: (next: Arranged[], drop?: Drop) => void
  /** Words for a screen reader (an aria-live region). */
  announce: (text: string) => void
}

/** A row's box: its cells' union, since a row is `display: contents` on screen. */
function boxOf(tr: HTMLTableRowElement): {
  top: number
  left: number
  right: number
  bottom: number
} {
  const boxes = [...tr.cells].map((c) => c.getBoundingClientRect())
  if (!boxes.length) return { top: 0, left: 0, right: 0, bottom: 0 }
  return {
    top: Math.min(...boxes.map((b) => b.top)),
    left: Math.min(...boxes.map((b) => b.left)),
    right: Math.max(...boxes.map((b) => b.right)),
    bottom: Math.max(...boxes.map((b) => b.bottom)),
  }
}

function rowsIn(table: HTMLTableElement): HTMLTableRowElement[] {
  return [...table.querySelectorAll<HTMLTableRowElement>('tr[data-row-key]')]
}

/** The rows as `resolveDrop` reads them, on the page: their tops with the scroll added. */
function placed(table: HTMLTableElement): Placed[] {
  return rowsIn(table).map((tr) => {
    const box = boxOf(tr)
    return {
      key: tr.dataset.rowKey!,
      kind: tr.dataset.rowKind as Placed['kind'],
      group: tr.dataset.rowGroup || null,
      top: box.top + window.scrollY,
      height: box.bottom - box.top,
    }
  })
}

/** Each row's top on screen now, by key. */
function topsOf(table: HTMLTableElement): Map<string, number> {
  return new Map(rowsIn(table).map((tr) => [tr.dataset.rowKey!, boxOf(tr).top]))
}

/**
 * Slides each row from where it was (`before`) to where it is now: its cells, since a row has no
 * box of its own. Only `only`'s rows when given.
 */
function slide(
  table: HTMLTableElement,
  before: Map<string, number>,
  ms: number,
  only?: Set<string>,
): void {
  for (const tr of rowsIn(table)) {
    const key = tr.dataset.rowKey!
    const was = before.get(key)
    if (was === undefined || (only && !only.has(key))) continue
    const dy = was - boxOf(tr).top
    if (Math.abs(dy) < 0.5) continue
    for (const cell of tr.cells) {
      cell.animate?.([{ translate: `0 ${dy}px` }, { translate: '0 0' }], {
        duration: ms,
        easing: EASE,
      })
    }
  }
}

/**
 * Moving rows in Edit plan (K276, RowGrip card): a row's grip carries it under the pointer, with
 * the page scrolling near the window's edges, and the other rows opening a gap where it would land;
 * let go, the plan takes the new order. A group's heading carries the group. With `grouping`, a row
 * over another row's middle half groups with it (K280) and says so on a tag. Escape, or a cancelled
 * pointer, puts it back.
 *
 * On the keyboard, Space (or Enter) on a grip picks the row up, ↑ and ↓ move it a place at a time
 * (the rows draw in `preview`'s order, unsaved), Space puts it down and saves, and Escape puts it
 * back. Focus leaving a carried row puts it down where it is. Every step is announced.
 *
 * The grid draws the state: `preview` (the order while a key carries a row), `carried` (its key),
 * `offsets` (each row's shift while a pointer carries one, in pixels), `lifted` (the carried rows'
 * keys), `onto` (the row under it) and `lift` (its box and tag).
 */
export function useRowArrange(o: RowArrangeOptions) {
  const preview = ref<Arranged[] | null>(null)
  const carried = ref<string | null>(null)
  const offsets = ref<Record<string, number>>({})
  const lifted = ref<Set<string>>(new Set())
  const onto = ref<string | null>(null)
  const lift = ref<Lift | null>(null)
  /** Whether a pointer is carrying a row: the other rows slide to their places. */
  const dragging = ref(false)
  let stop: (() => void) | null = null

  const motion = (): boolean => !o.reduced()

  /* ---- The pointer. ---- */

  function onPointerDown(ev: PointerEvent): void {
    const table = o.table.value
    const grip = (ev.target as Element | null)?.closest<HTMLElement>(GRIP)
    if (!table || !grip || ev.button > 0 || carried.value) return
    const key = grip.dataset.row!
    // No text selection, and no focus ring from a press.
    ev.preventDefault()
    const rows = placed(table)
    const unit = carriedRows(rows, key)
    if (!unit.length) return
    const keys = new Set(unit.map((r) => r.key))
    const top = Math.min(...unit.map((r) => r.top))
    const height = Math.max(...unit.map((r) => r.top + r.height)) - top
    const items = o.items()
    const y0 = ev.clientY
    const scroll0 = window.scrollY
    let lastY = y0
    let started = false
    let drop: Drop = NO_DROP
    let frame = 0
    const root = document.documentElement
    let snap = ''
    grip.setPointerCapture?.(ev.pointerId)

    const update = (): void => {
      const dy = lastY - y0 + (window.scrollY - scroll0)
      if (!started && Math.abs(dy) < START_PX) return
      if (!started) {
        started = true
        dragging.value = true
        lifted.value = keys
        // The browser's snap would pull the page back under the edge scroll (K98, K99).
        snap = root.style.scrollSnapType
        root.style.scrollSnapType = 'none'
        const t = table.getBoundingClientRect()
        const boxes = unit.map((r) => boxOf(rowsIn(table).find((x) => x.dataset.rowKey === r.key)!))
        const left = Math.min(...boxes.map((b) => b.left))
        // Where the rows stand now, from the table's corner; the table scrolls with them.
        lift.value = {
          top: top - window.scrollY - t.top,
          left: left - t.left,
          width: Math.max(...boxes.map((b) => b.right)) - left,
          height,
          dy: 0,
          tag: null,
        }
      }
      drop = resolveDrop(rows, key, top + height / 2 + dy, lastY + window.scrollY, o.grouping())
      const shifts: Record<string, number> = {}
      for (const k of keys) shifts[k] = dy
      onto.value = null
      let tag: string | null = null
      if (drop.kind === 'onto') {
        onto.value = drop.target
        const name = rowName(items, drop.target)
        tag = drop.target.startsWith('g:') ? `Add to ${name}` : `Group with ${name}`
      } else {
        // Every other row to its place in the order the drop makes, stacked from the first row's top.
        const next = rowsOf(blocksOf(applyDrop(items, drop)), o.isOpen).map(
          (r: Row<Arranged>) => r.key,
        )
        const byKey = new Map(rows.map((r) => [r.key, r]))
        let at = Math.min(...rows.map((r) => r.top))
        for (const k of next) {
          const r = byKey.get(k)
          if (!r) continue
          if (!keys.has(k)) shifts[k] = at - r.top
          at += r.height
        }
      }
      offsets.value = shifts
      lift.value = { ...lift.value!, dy, tag }
    }

    // Near the window's top (under the bar and the stuck day names, K344) or its foot, the page
    // scrolls under the row.
    const barHeight = parseFloat(getComputedStyle(root).getPropertyValue('--bar-height')) || 0
    const over = barHeight + headOver(grip)
    const edge = (): void => {
      if (started) {
        if (lastY < over + EDGE_PX) window.scrollBy(0, -EDGE_STEP)
        else if (lastY > window.innerHeight - EDGE_PX) window.scrollBy(0, EDGE_STEP)
        update()
      }
      frame = requestAnimationFrame(edge)
    }

    const onMove = (e: PointerEvent): void => {
      lastY = e.clientY
      update()
    }
    const end = (cancel: boolean): void => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('keydown', onKey, true)
      stop = null
      if (!started) return
      root.style.scrollSnapType = snap
      const landed = topsOf(table)
      const name = rowName(items, key)
      let next: Arranged[] | null = null
      if (!cancel && drop.kind !== 'none') {
        next = applyDrop(items, drop)
        if (sameOrder(next, items)) next = null
      }
      if (next) {
        o.commit(next, drop)
        o.announce(
          drop.kind === 'onto'
            ? `${name} is in ${groupOf(next, key.slice(2)) ?? name} now.`
            : `${name}, ${placeOf(next, drop.kind === 'block' ? key : `i:${key.slice(2)}`)}.`,
        )
      } else if (cancel) o.announce(`${name} put back.`)
      offsets.value = {}
      lifted.value = new Set()
      onto.value = null
      lift.value = null
      dragging.value = false
      if (motion() && drop.kind !== 'onto') {
        void nextTick(() => slide(table, landed, SETTLE_MS, keys))
      }
    }
    const onUp = (): void => end(false)
    const onCancel = (): void => end(true)
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      end(true)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKey, true)
    frame = requestAnimationFrame(edge)
    stop = () => end(true)
  }

  /* ---- The keyboard. ---- */

  /** Focus back on a row's grip, once the rows have moved under it. */
  function refocus(key: string): void {
    const grips = o.table.value?.querySelectorAll<HTMLElement>(GRIP) ?? []
    ;[...grips].find((g) => g.dataset.row === key)?.focus({ preventScroll: true })
  }

  /** The lift round a row the keyboard carries, where it stands (none for null). */
  function liftAround(key: string | null): void {
    const table = o.table.value
    if (!table || key === null) {
      lift.value = null
      return
    }
    const keys = new Set(carriedRows(placed(table), key).map((r) => r.key))
    const boxes = rowsIn(table)
      .filter((tr) => keys.has(tr.dataset.rowKey!))
      .map(boxOf)
    if (!boxes.length) return
    const t = table.getBoundingClientRect()
    const top = Math.min(...boxes.map((b) => b.top))
    const left = Math.min(...boxes.map((b) => b.left))
    lift.value = {
      top: top - t.top,
      left: left - t.left,
      width: Math.max(...boxes.map((b) => b.right)) - left,
      height: Math.max(...boxes.map((b) => b.bottom)) - top,
      dy: 0,
      tag: null,
    }
  }

  /** Draws `next` (or the plan, for null), sliding each row, and the lift, from where it was. */
  async function redraw(next: Arranged[] | null, key: string): Promise<void> {
    const table = o.table.value
    const before = table ? topsOf(table) : new Map<string, number>()
    const was = lift.value?.top
    preview.value = next
    await nextTick()
    refocus(key)
    liftAround(next ? key : null)
    await nextTick()
    if (!table || !motion()) return
    slide(table, before, SLIDE_MS)
    const now = lift.value?.top
    if (was !== undefined && now !== undefined && Math.abs(was - now) > 0.5) {
      table
        .querySelector('[data-slot="row-lift"]')
        ?.animate?.([{ transform: `translateY(${was - now}px)` }, { transform: 'none' }], {
          duration: SLIDE_MS,
          easing: EASE,
        })
    }
  }

  /** Puts the carried row down where it is, and saves the order. */
  function putDown(): void {
    const key = carried.value
    const order = preview.value
    if (!key || !order) return
    const name = rowName(order, key)
    carried.value = null
    preview.value = null
    lift.value = null
    if (!sameOrder(order, o.items())) o.commit(order)
    o.announce(`${name} put down.`)
  }

  function onKeydown(ev: KeyboardEvent): void {
    const grip = (ev.target as Element | null)?.closest<HTMLElement>(GRIP)
    if (!grip) return
    const key = grip.dataset.row!
    const mine = carried.value === key
    if (ev.key === ' ' || ev.key === 'Enter') {
      ev.preventDefault()
      ev.stopPropagation()
      if (mine) return putDown()
      if (carried.value) putDown()
      const order = [...o.items()]
      carried.value = key
      preview.value = order
      liftAround(key)
      o.announce(`${rowName(order, key)} picked up, ${placeOf(order, key)}. Up and Down move it.`)
      return
    }
    if (!mine || !preview.value) return
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      ev.preventDefault()
      ev.stopPropagation()
      const order = preview.value
      const name = rowName(order, key)
      const drop = stepDrop(order, key, ev.key === 'ArrowUp' ? -1 : 1)
      if (drop.kind === 'none') {
        o.announce(`${name}, ${placeOf(order, key)}.`)
        return
      }
      const from = groupOf(order, key.slice(2))
      const next = applyDrop(order, drop)
      const place = placeOf(next, key)
      o.announce(
        drop.kind === 'leave' && from
          ? `${name} is out of ${from}, ${place}.`
          : `${name}, ${place}.`,
      )
      void redraw(next, key)
      return
    }
    if (ev.key === 'Escape') {
      ev.preventDefault()
      ev.stopPropagation()
      const name = rowName(preview.value, key)
      carried.value = null
      void redraw(null, key)
      o.announce(`${name} put back.`)
    }
  }

  /**
   * Puts back whatever is carried, saving nothing: a pointer's drag and the keyboard's row. For a
   * plan that changed under it (Edit plan closed, another week, a sync): the order it carried was
   * the old plan's, and saving it later would put the old plan back.
   */
  function cancel(): void {
    stop?.()
    const key = carried.value
    if (!key) return
    const name = rowName(preview.value ?? o.items(), key)
    carried.value = null
    preview.value = null
    lift.value = null
    o.announce(`${name} put back.`)
  }

  /** Focus that leaves a carried row's grip puts the row down where it is. */
  function onFocusout(ev: FocusEvent): void {
    if (!carried.value || !(ev.target as Element | null)?.closest?.(GRIP)) return
    setTimeout(() => {
      const key = carried.value
      const active = document.activeElement as HTMLElement | null
      if (key && active?.closest(GRIP)?.getAttribute('data-row') !== key) putDown()
    }, 0)
  }

  onBeforeUnmount(() => stop?.())

  return {
    preview,
    carried,
    offsets,
    lifted,
    onto,
    lift,
    dragging,
    onPointerDown,
    onKeydown,
    onFocusout,
    cancel,
  }
}

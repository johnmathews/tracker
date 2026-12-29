import { nextTick, onBeforeUnmount, ref, type Ref } from 'vue'
import {
  NO_DROP,
  applyDrop,
  blocksOf,
  carriedRows,
  groupDrop,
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
import { carryBounds, carryEnds, carryStarts, headOver } from '@/composables/screenSprint'
import {
  EASE,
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

/** A row's grip (RowGrip card): the one place a row is picked up by. */
export { GRIP }
/** A group's name as its field in Edit plan (K282): a press there edits it, never carries a row. */
export const GROUP_NAME = '[data-group-name]'

/** How far to the right a carried row slides before letting go groups it (K378). */
export const GROUP_PX = 36
/** What a carried row's tag says until then. */
export const GROUP_HINT = 'Slide right to group'

/** The lifted row's box while a pointer carries it, in pixels from the table's top left. */
export type Lift = {
  top: number
  left: number
  width: number
  height: number
  /** How far it has moved from where it was. */
  dy: number
  /** How far it has slid to the right, up to `GROUP_PX` (K378). */
  dx: number
  /** "Group with Deep Squats" or "Add to Push Ups" once it groups; until then the hint. */
  tag: string | null
  /** The tag says how to group, not what letting go does. */
  hint: boolean
}

export interface RowArrangeOptions {
  table: Readonly<Ref<HTMLTableElement | null>>
  /** The rows' plan items in their order. */
  items: () => readonly Arranged[]
  /** Whether a group is open (K279), by its key. */
  isOpen: (key: string) => boolean
  /** Whether a row slid to the right groups with another (K280, K378). */
  grouping: () => boolean
  /** The device asks for reduced motion: nothing slides. */
  reduced: () => boolean
  /** The plan in its new order, to save, and the pointer's drop that made it. */
  commit: (next: Arranged[], drop?: Drop) => void
  /** Words for a screen reader (an aria-live region). */
  announce: (text: string) => void
}

/**
 * A row's box: its cells' union, since a row is `display: contents` on screen. A cell not drawn (an
 * open group's days, folded) has an empty box at the window's corner, and is left out.
 */
function boxOf(tr: HTMLTableRowElement): {
  top: number
  left: number
  right: number
  bottom: number
} {
  const boxes = [...tr.cells]
    .map((c) => c.getBoundingClientRect())
    .filter((b) => b.width || b.height)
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

type Corner = { top: number; left: number }

/** Each row's top left corner on screen now, by key. */
function cornersOf(table: HTMLTableElement): Map<string, Corner> {
  return new Map(rowsIn(table).map((tr) => [tr.dataset.rowKey!, boxOf(tr)]))
}

/**
 * Slides each row from where it was (`before`) to where it is now: its cells, since a row has no
 * box of its own. Only `only`'s rows when given.
 */
function slide(
  table: HTMLTableElement,
  before: Map<string, Corner>,
  ms: number,
  only?: Set<string>,
): void {
  for (const tr of rowsIn(table)) {
    const key = tr.dataset.rowKey!
    const was = before.get(key)
    if (was === undefined || (only && !only.has(key))) continue
    const now = boxOf(tr)
    const [dx, dy] = [was.left - now.left, was.top - now.top]
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue
    for (const cell of tr.cells) slideFrom(cell, dx, dy, ms)
  }
}

/**
 * Moving rows in Edit plan (K276, RowGrip card): a row's grip carries it under the pointer, with
 * the page scrolling near the window's edges, and the other rows opening a gap where it would land;
 * let go, the plan takes the new order. A group's heading carries the group. Up and down only moves a
 * row. With `grouping`, a row slid `GROUP_PX` to the right groups with the row above its gap (K280,
 * K378); its tag says how, then what letting go does. Escape, or a cancelled pointer, puts it back.
 *
 * On the keyboard, Space (or Enter) on a grip picks the row up, ↑ and ↓ move it a place at a time
 * (the rows draw in `preview`'s order, unsaved), Space puts it down and saves, and Escape puts it
 * back. Focus leaving a carried row puts it down where it is. Every step is announced.
 *
 * The grid draws the state: `preview` (the order while a key carries a row), `carried` (its key),
 * `offsets` (each row's shift while a pointer carries one, in pixels), `lifted` (the carried rows'
 * keys), `onto` (the row or group it would group with) and `lift` (its box and tag).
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
    if (!table || !grip || ev.button > 0 || carried.value || stop) return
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
    const x0 = ev.clientX
    const y0 = ev.clientY
    const scroll0 = window.scrollY
    let lastX = x0
    let lastY = y0
    let started = false
    let drop: Drop = NO_DROP
    const root = document.documentElement

    const update = (): void => {
      const dy = lastY - y0 + (window.scrollY - scroll0)
      const slid = lastX - x0
      if (!started && Math.hypot(slid, dy) < START_PX) return
      if (!started) {
        started = true
        dragging.value = true
        lifted.value = keys
        // The browser's snap would pull the page back under the edge scroll (K98, K99).
        carryStarts()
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
          dx: 0,
          tag: null,
          hint: false,
        }
      }
      const move = resolveDrop(rows, key, top + height / 2 + dy)
      // What sliding right would make of it: nothing for a group, or inside the row's own group.
      const group = o.grouping() ? groupDrop(items, move) : move
      const canGroup = group.kind === 'onto'
      const grouped = canGroup && slid >= GROUP_PX
      drop = grouped ? group : move
      const dx = canGroup ? Math.max(0, Math.min(slid, GROUP_PX)) : 0
      const shifts: Record<string, number> = {}
      for (const k of keys) shifts[k] = dy
      onto.value = drop.kind === 'onto' ? drop.target : null
      let tag: string | null = canGroup ? GROUP_HINT : null
      if (drop.kind === 'onto') {
        const name = rowName(items, drop.target)
        tag = drop.target.startsWith('g:') ? `Add to ${name}` : `Group with ${name}`
      }
      // Every other row to its place in the order the move makes, stacked from the first row's top:
      // the gap stays open while the row slides right.
      const next = rowsOf(blocksOf(applyDrop(items, move)), o.isOpen).map(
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
      offsets.value = shifts
      lift.value = { ...lift.value!, dy, dx, tag, hint: canGroup && !grouped }
    }

    // Near the window's top (under the bar and the stuck day names, K344) or its foot, the page
    // scrolls under the row: only once the pointer has gone that way, so sliding a row right to
    // group it (K378) never does, and never past the row's own tracker.
    const barHeight = parseFloat(getComputedStyle(root).getPropertyValue('--bar-height')) || 0
    const over = barHeight + headOver(grip)
    const edge = (): void => {
      if (!started) return
      const step = edgeStep(lastY, over, window.innerHeight)
      if (step && Math.sign(step) * (lastY - y0) >= START_PX) {
        const y = window.scrollY
        const reach = carryBounds(table)
        const to = !reach
          ? y + step
          : step < 0
            ? Math.max(y + step, Math.min(y, reach.rest))
            : Math.min(y + step, Math.max(y, reach.foot))
        if (to !== y) window.scrollBy(0, to - y)
      }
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
      const landed = cornersOf(table)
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
      void nextTick(() => {
        const row = rowsIn(table).find((tr) => tr.dataset.rowKey === key)?.cells[0] ?? null
        // Where the row stands, read before its slide: a sliding row's box is still where the
        // finger let go (K389).
        const stands = row?.getBoundingClientRect() ?? null
        if (motion()) slide(table, landed, SETTLE_MS, keys)
        carryEnds(row, stands)
      })
    }
    stop = followPress(ev, grip, { move: onMove, frame: edge, end })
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
      dx: 0,
      tag: null,
      hint: false,
    }
  }

  /** Draws `next` (or the plan, for null), sliding each row, and the lift, from where it was. */
  async function redraw(next: Arranged[] | null, key: string): Promise<void> {
    const table = o.table.value
    const before = table ? cornersOf(table) : new Map<string, Corner>()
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
    const step = carryKey(ev)
    if (step === 'take') {
      claim(ev)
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
    if (step === 'up' || step === 'down') {
      claim(ev)
      const order = preview.value
      const name = rowName(order, key)
      const drop = stepDrop(order, key, step === 'up' ? -1 : 1)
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
    if (step === 'back') {
      claim(ev)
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
    leaveCarry(ev, () => carried.value, putDown)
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

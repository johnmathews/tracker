/**
 * Places Today's tiles as a brick wall (K501, lib/brickWall.ts), and makes the block that holds them
 * as wide as they reach (K439), so they stand in the middle of the page and not to the left of a blank
 * strip. The width goes on the block as `--hug`, which its classes read; a tile's place is its `left`
 * and `top`, in a list as tall as its lowest tile.
 *
 * It is always measured without that width, before the browser paints. Folded, the tiles are one
 * column that CSS lays out, and are left alone.
 */
import { onBeforeUnmount, onUpdated, watch, type Ref } from 'vue'
import { brickWall } from '@/lib/brickWall'

/** What the block has to be wide enough for: its tiles, and its headings' words. */
export const HUGGED = '[data-hug]'
/** A list whose children are placed as a wall. */
export const WALL = '[data-wall]'

/**
 * The width that holds every one of `boxes` in a block that starts at `left`, in whole pixels and
 * always with a little to spare, a pixel at most. A tile held at exactly its own width would keep it
 * when its words grew, and nothing would measure it again: with room to grow, its size changes.
 */
export function hugWidth(left: number, boxes: readonly { right: number }[]): number {
  const widest = Math.max(0, ...boxes.map((b) => b.right - left))
  return widest > 0 ? Math.floor(widest) + 1 : 0
}

/** Puts a list's tiles in their places, at most `most` across. */
function build(wall: HTMLElement, most: number): void {
  const tiles = [...wall.children] as HTMLElement[]
  if (!tiles[0] || getComputedStyle(tiles[0]).position !== 'absolute') {
    wall.style.removeProperty('height')
    return
  }
  // In whole pixels, so a part of one never puts a tile on another's edge.
  const sizes = tiles.map((tile) => {
    const { width, height } = tile.getBoundingClientRect()
    return { width: Math.ceil(width), height: Math.ceil(height) }
  })
  const { places, height } = brickWall(sizes, most, parseFloat(getComputedStyle(wall).columnGap))
  tiles.forEach((tile, i) => {
    tile.style.left = `${places[i]!.x}px`
    tile.style.top = `${places[i]!.y}px`
  })
  wall.style.height = `${height}px`
}

/**
 * Keeps the tiles in their places, and `block`'s `--hug` right, as the tiles, their words or the page's
 * width change.
 */
export function useHugTiles(block: Ref<HTMLElement | null>): void {
  const watched = new WeakSet<Element>()
  function measure(): void {
    const el = block.value
    if (!el) return
    el.style.removeProperty('--hug')
    const most = el.getBoundingClientRect().width
    for (const wall of el.querySelectorAll<HTMLElement>(WALL)) build(wall, most)
    const held = [...el.querySelectorAll(HUGGED)]
    const width = hugWidth(
      el.getBoundingClientRect().left,
      held.map((h) => h.getBoundingClientRect()),
    )
    if (width > 0) el.style.setProperty('--hug', `${width}px`)
    // Observing one again would report it again, without end.
    for (const h of [el.parentElement, ...held]) {
      if (!h || watched.has(h)) continue
      watched.add(h)
      sizes?.observe(h)
    }
  }
  const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
  // As the block's ref is set, before any mounted hook or watcher: App puts the page back on a tracker
  // in one when Edit plan closes, and until the tiles are placed Today is too short for that.
  watch(block, measure, { flush: 'sync' })
  onUpdated(measure)
  onBeforeUnmount(() => sizes?.disconnect())
}

/**
 * Places Today's tiles as a brick wall (K501, lib/brickWall.ts), and makes each list as wide
 * as its own tiles reach (K439, K503), so a lone tile stands in the middle of the page too, not at the
 * left of a wider list. The width goes on the list as `--hug`, which its classes read; a tile's place
 * is its `left` and `top`, in a list as tall as its lowest tile.
 *
 * A tile that asks for two columns (`data-two`, K509) gets them, as `data-two-up`, while it then still
 * fits in the list.
 *
 * It is always measured without that width, before the browser paints. Folded, the tiles are one
 * column that CSS lays out, and are left alone.
 */
import { onBeforeUnmount, onUpdated, watch, type Ref } from 'vue'
import { brickWall } from '@/lib/brickWall'

/**
 * What a list has to be wide enough for: its tiles, or with none the words in their place. Not its
 * heading: one wider than its tiles would push them off the middle, and has room to run past them.
 */
export const HUGGED = '[data-hug]'
/** A list with its heading, as wide as what it holds. */
export const LIST = '[data-hug-list]'
/** The box whose children are placed as a wall. */
export const WALL = '[data-wall]'

/**
 * The width that holds every one of `boxes` in a list that starts at `left`, in whole pixels and
 * always with a little to spare, a pixel at most. A tile held at exactly its own width would keep it
 * when its words grew, and nothing would measure it again: with room to grow, its size changes.
 */
export function hugWidth(left: number, boxes: readonly { right: number }[]): number {
  const widest = Math.max(0, ...boxes.map((b) => b.right - left))
  return widest > 0 ? Math.floor(widest) + 1 : 0
}

/** Two columns for a tile that asks for them, if it is no wider than `most` with them. */
function twoUp(tile: HTMLElement, most: number): void {
  if (!('two' in tile.dataset)) return void delete tile.dataset.twoUp
  tile.dataset.twoUp = ''
  // Its own width stops at the list's, so it is let go of for a moment.
  tile.style.maxWidth = 'none'
  if (tile.getBoundingClientRect().width > most) delete tile.dataset.twoUp
  tile.style.removeProperty('max-width')
}

/** Puts a list's tiles in their places, at most `most` across. */
function build(wall: HTMLElement, most: number): void {
  const tiles = [...wall.children] as HTMLElement[]
  if (!tiles[0] || getComputedStyle(tiles[0]).position !== 'absolute') {
    wall.style.removeProperty('height')
    for (const tile of tiles) delete tile.dataset.twoUp
    return
  }
  for (const tile of tiles) twoUp(tile, most)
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
 * Keeps the tiles in their places, and the `--hug` of each list in `block` right, as the tiles, their words or the page's
 * width change.
 */
export function useHugTiles(block: Ref<HTMLElement | null>): void {
  const watched = new WeakSet<Element>()
  function measure(): void {
    const el = block.value
    if (!el) return
    for (const list of el.querySelectorAll<HTMLElement>(LIST)) {
      list.style.removeProperty('--hug')
      const { left, width: most } = list.getBoundingClientRect()
      for (const wall of list.querySelectorAll<HTMLElement>(WALL)) build(wall, most)
      const held = [...list.querySelectorAll(HUGGED)].map((h) => h.getBoundingClientRect())
      const width = hugWidth(left, held)
      if (width > 0) list.style.setProperty('--hug', `${width}px`)
    }
    // Observing one again would report it again, without end.
    for (const h of [el.parentElement, ...el.querySelectorAll(HUGGED)]) {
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

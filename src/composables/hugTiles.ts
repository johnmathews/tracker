/**
 * A block of tiles that wrap, as wide as its widest line (Today, K439). CSS makes a block that
 * wraps as wide as it may be, so its tiles would stand to the left of a blank strip and not in the
 * middle of the page. The width goes on the block as `--hug`, which its classes read.
 *
 * It is always measured without that width, before the browser paints. A tile that didn't fit on a
 * line doesn't fit on it in a block as wide as the longest one either, so the width never moves a
 * tile to another line.
 */
import { onBeforeUnmount, onMounted, onUpdated, type Ref } from 'vue'

/** What the block has to be wide enough for: its tiles, and its headings' words. */
export const HUGGED = '[data-hug]'

/**
 * The width that holds every one of `boxes` in a block that starts at `left`, in whole pixels and
 * always with a little to spare, a pixel at most. A tile held at exactly its own width would keep it
 * when its words grew, and nothing would measure it again: with room to grow, its size changes.
 */
export function hugWidth(left: number, boxes: readonly { right: number }[]): number {
  const widest = Math.max(0, ...boxes.map((b) => b.right - left))
  return widest > 0 ? Math.floor(widest) + 1 : 0
}

/** Keeps `block`'s `--hug` as its tiles, their words or the page's width change. */
export function useHugTiles(block: Ref<HTMLElement | null>): void {
  const watched = new WeakSet<Element>()
  function measure(): void {
    const el = block.value
    if (!el) return
    el.style.removeProperty('--hug')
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
  onMounted(measure)
  onUpdated(measure)
  onBeforeUnmount(() => sizes?.disconnect())
}

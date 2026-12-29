/**
 * Where tiles of different sizes go so that together they are as short as they can be, as bricks in a
 * wall or notes on a whiteboard (Today, K501). A tile keeps its own size.
 */
export interface TileSize {
  width: number
  height: number
}
export interface TilePlace extends TileSize {
  x: number
  y: number
}
export interface Wall {
  /** One for each tile, in the order they were given. */
  places: TilePlace[]
  width: number
  height: number
}

/**
 * The most tiles brickWall may place while it looks for a shorter wall, a few milliseconds' work. Six
 * tiles or fewer are always tried in every order; more keep the best wall found by then.
 */
const MOST_TRIES = 2_000

/** The highest free place for a tile, and the leftmost of those, `gap` from the ones `put` already. */
function highest(
  tile: TileSize,
  put: readonly TilePlace[],
  most: number,
  gap: number,
): { x: number; y: number } {
  const xs = [0, ...put.map((p) => p.x + p.width + gap)]
    .filter((x) => x === 0 || x + tile.width <= most)
    .sort((a, b) => a - b)
  const ys = [0, ...put.map((p) => p.y + p.height + gap)].sort((a, b) => a - b)
  const free = (x: number, y: number) =>
    put.every(
      (p) =>
        x >= p.x + p.width + gap ||
        p.x >= x + tile.width + gap ||
        y >= p.y + p.height + gap ||
        p.y >= y + tile.height + gap,
    )
  for (const y of ys) {
    const x = xs.find((at) => free(at, y))
    if (x !== undefined) return { x, y }
  }
  // Never reached: under every tile there is always room at the left.
  return { x: 0, y: ys.at(-1)! }
}

/**
 * Places `tiles` in at most `most` across, `gap` apart: one after another, each in the highest place
 * it fits, in the order that makes the wall shortest. Their own order wins unless another is shorter
 * by more than a pixel. A tile wider than `most` still gets a place, at the left.
 */
export function brickWall(tiles: readonly TileSize[], most: number, gap: number): Wall {
  const tallest = Math.max(0, ...tiles.map((t) => t.height))
  let best: TilePlace[] = []
  let shortest = Infinity
  let tries = 0
  const put: TilePlace[] = []
  const order: number[] = []
  function next(height: number): void {
    if (order.length === tiles.length) {
      shortest = height
      best = []
      order.forEach((tile, i) => (best[tile] = put[i]!))
      return
    }
    for (let i = 0; i < tiles.length; i++) {
      if (order.includes(i)) continue
      // No wall is shorter than its tallest tile, and the first order tried is always finished.
      if (shortest <= tallest + 1 || (shortest < Infinity && tries >= MOST_TRIES)) return
      tries++
      const { width, height: tall } = tiles[i]!
      const place = { ...highest(tiles[i]!, put, most, gap), width, height: tall }
      const reached = Math.max(height, place.y + tall)
      if (reached >= shortest - 1) continue
      put.push(place)
      order.push(i)
      next(reached)
      put.pop()
      order.pop()
    }
  }
  next(0)
  return {
    places: best,
    width: Math.max(0, ...best.map((p) => p.x + p.width)),
    height: tiles.length ? shortest : 0,
  }
}

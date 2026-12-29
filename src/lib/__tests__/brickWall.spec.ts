import { describe, expect, it } from 'vitest'
import { brickWall, type TilePlace, type TileSize } from '../brickWall'

const tile = (width: number, height: number): TileSize => ({ width, height })
const at = (places: readonly TilePlace[]) => places.map(({ x, y }) => [x, y])
const GAP = 20

/** No two closer than the gap, and none past the width. */
function expectApart(places: readonly TilePlace[], most: number): void {
  for (const [i, a] of places.entries()) {
    expect(a.x + a.width).toBeLessThanOrEqual(most)
    for (const b of places.slice(i + 1)) {
      const apart =
        a.x >= b.x + b.width + GAP ||
        b.x >= a.x + a.width + GAP ||
        a.y >= b.y + b.height + GAP ||
        b.y >= a.y + a.height + GAP
      expect(apart).toBe(true)
    }
  }
}

describe('brickWall (K501)', () => {
  it('puts a tile under a shorter one, not on a new line: John’s three panels', () => {
    const wall = brickWall([tile(569, 585), tile(399, 215), tile(423, 437)], 1207, GAP)
    expect(at(wall.places)).toEqual([
      [0, 0],
      [589, 0],
      [589, 235],
    ])
    expect(wall).toMatchObject({ width: 1012, height: 672 })
  })

  it('changes the order when that is shorter, and still gives the places in the order it got', () => {
    const tiles = [tile(399, 215), tile(470, 215), tile(423, 289), tile(569, 585), tile(655, 215)]
    const wall = brickWall(tiles, 1207, GAP)
    expect(wall.height).toBe(820)
    expect(wall.places.map(({ width, height }) => ({ width, height }))).toEqual(tiles)
    expectApart(wall.places, 1207)
  })

  it('keeps the order when a swap saves nothing', () => {
    const wall = brickWall([tile(300, 100), tile(300, 200), tile(300, 150)], 1000, GAP)
    expect(at(wall.places)).toEqual([
      [0, 0],
      [320, 0],
      [640, 0],
    ])
  })

  it('is one column where no two fit side by side, a tile wider than the room included', () => {
    const wall = brickWall([tile(500, 100), tile(700, 100), tile(400, 100)], 600, GAP)
    expect(at(wall.places)).toEqual([
      [0, 0],
      [0, 120],
      [0, 240],
    ])
  })

  it('is as short as any order makes it, for up to six tiles', () => {
    const orders = (left: TileSize[]): TileSize[][] =>
      left.length < 2
        ? [left]
        : left.flatMap((t, i) => orders(left.toSpliced(i, 1)).map((rest) => [t, ...rest]))
    /** Each in turn, in the first place free from the top and then the left, a pixel grid of ten. */
    const byHand = (tiles: TileSize[], most: number) => {
      const put: TilePlace[] = []
      for (const t of tiles)
        search: for (let y = 0; ; y += 10)
          for (let x = 0; x === 0 || x + t.width <= most; x += 10)
            if (
              put.every(
                (p) =>
                  x >= p.x + p.width + GAP ||
                  p.x >= x + t.width + GAP ||
                  y >= p.y + p.height + GAP ||
                  p.y >= y + t.height + GAP,
              )
            ) {
              put.push({ ...t, x, y })
              break search
            }
      return Math.max(...put.map((p) => p.y + p.height))
    }
    let seed = 7
    const some = (from: number, to: number) => {
      seed = (seed * 16807) % 2147483647
      return (from + (seed % (to - from + 1))) * 10
    }
    for (let round = 0; round < 12; round++) {
      const tiles = Array.from({ length: 2 + (round % 4) }, () => tile(some(20, 60), some(10, 60)))
      const wall = brickWall(tiles, 1200, GAP)
      expectApart(wall.places, 1200)
      expect(wall.height).toBe(Math.min(...orders(tiles).map((o) => byHand(o, 1200))))
    }
  })

  it('stops looking in time with many tiles, and gives the same wall each time', () => {
    const many = Array.from({ length: 24 }, (_, i) =>
      tile(300 + ((i * 37) % 300), 100 + ((i * 53) % 400)),
    )
    const wall = brickWall(many, 1900, GAP)
    expect(wall.places).toHaveLength(24)
    expectApart(wall.places, 1900)
    expect(brickWall(many, 1900, GAP)).toEqual(wall)
  })

  it('is empty with nothing to place', () => {
    expect(brickWall([], 1000, GAP)).toEqual({ places: [], width: 0, height: 0 })
  })
})

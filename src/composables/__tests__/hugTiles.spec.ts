import { describe, expect, it } from 'vitest'
import { hugWidth } from '../hugTiles'

// The measuring itself needs a browser's layout: e2e/today.spec.ts has it.
describe('hugWidth (K439)', () => {
  it('is wide enough for the tile that ends furthest right, on whichever line it is', () => {
    expect(hugWidth(24, [{ right: 344 }, { right: 1018.2 }, { right: 500 }])).toBe(995)
  })

  it('leaves a tile room to grow, on a whole pixel too, so longer words change its size', () => {
    expect(hugWidth(24, [{ right: 424 }])).toBe(401)
  })

  it('is 0 with nothing to hold, or nothing laid out', () => {
    expect(hugWidth(24, [])).toBe(0)
    expect(hugWidth(0, [{ right: 0 }])).toBe(0)
  })
})

import { describe, expect, it } from 'vitest'
import { leftFor, lastOnShow, nearStart, STRIP_REST_MS } from '@/lib/dayStrip'

// A strip of 38 days, 7 on show at 50px each: its end is 31 days in, at 1550px.
describe('the strip’s arithmetic (K252)', () => {
  it('finds the last day on show from the scroll, rounding to the nearest day', () => {
    expect(lastOnShow(1550, 50, 7, 38)).toBe(37)
    expect(lastOnShow(1500, 50, 7, 38)).toBe(36)
    expect(lastOnShow(1524, 50, 7, 38)).toBe(36)
    expect(lastOnShow(1526, 50, 7, 38)).toBe(37)
    expect(lastOnShow(0, 50, 7, 38)).toBe(6)
  })

  it('holds the last day on show inside the strip, and to its end before it is measured', () => {
    expect(lastOnShow(9999, 50, 7, 38)).toBe(37)
    expect(lastOnShow(-20, 50, 7, 38)).toBe(6)
    expect(lastOnShow(0, 50, 7, 4)).toBe(3)
    expect(lastOnShow(0, 0, 7, 38)).toBe(37)
  })

  it('scrolls a day to the right edge, or the strip to its start when it can’t', () => {
    expect(leftFor(37, 50, 7)).toBe(1550)
    expect(leftFor(36, 50, 7)).toBe(1500)
    expect(leftFor(3, 50, 7)).toBe(0)
  })

  it('is near its start within two screens of days', () => {
    expect(nearStart(0, 50, 7)).toBe(true)
    expect(nearStart(13 * 50, 50, 7)).toBe(true)
    expect(nearStart(14 * 50, 50, 7)).toBe(false)
    expect(nearStart(0, 0, 7)).toBe(false)
  })

  it('rests a moment after the last scroll', () => {
    expect(STRIP_REST_MS).toBeGreaterThanOrEqual(100)
  })
})

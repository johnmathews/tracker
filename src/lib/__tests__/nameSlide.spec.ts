/** The name's slide as Edit plan opens and closes (K370): from the old name's centre to its own. */
import { describe, expect, it, vi } from 'vitest'
import { NAME_SLIDE, playNameSlide } from '@/lib/nameSlide'

function box(left: number, width: number): DOMRect {
  return {
    left,
    width,
    top: 0,
    height: 40,
    right: left + width,
    bottom: 40,
    x: left,
    y: 0,
  } as DOMRect
}

/** A name laid out at `left`, `width` wide, and its animate, which records the slide. */
function nameAt(left: number, width: number) {
  const el = document.createElement('p')
  el.getBoundingClientRect = () => box(left, width)
  const animate = vi.fn<HTMLElement['animate']>(() => ({}) as Animation)
  el.animate = animate
  return { el, animate }
}

describe('playNameSlide (K370)', () => {
  it('plays from the old centre to the new one along the line, 240ms', () => {
    // The week's name centred at 720; Edit plan's, 30px wider, centred at 700.
    const { el, animate } = nameAt(535, 330)
    expect(playNameSlide(box(570, 300), el, false)).not.toBeNull()
    expect(animate).toHaveBeenCalledWith([{ translate: '20px 0' }, { translate: '0 0' }], {
      duration: NAME_SLIDE.ms,
      easing: NAME_SLIDE.ease,
    })
    expect(NAME_SLIDE.ms).toBe(240)
  })

  it('plays nothing under reduced motion, for a move under half a pixel, or out of sight', () => {
    const { el, animate } = nameAt(500, 300)
    expect(playNameSlide(box(400, 300), el, true)).toBeNull()
    expect(playNameSlide(box(500.3, 300), el, false)).toBeNull()
    expect(playNameSlide(box(400, 0), el, false)).toBeNull()
    expect(playNameSlide(box(400, 300), nameAt(0, 0).el, false)).toBeNull()
    expect(animate).not.toHaveBeenCalled()
  })

  it('plays nothing where the browser has no animate', () => {
    const el = document.createElement('p')
    Object.defineProperty(el, 'animate', { value: undefined })
    expect(playNameSlide(box(0, 100), el, false)).toBeNull()
  })
})

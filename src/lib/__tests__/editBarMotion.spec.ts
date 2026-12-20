import { describe, expect, it, vi } from 'vitest'
import { EDIT_BAR_MOTION, playEditBarMotion } from '@/lib/editBarMotion'

type Animate = (frames: Keyframe[], timing: KeyframeAnimationOptions) => Animation

/** An element whose animate() is recorded, with a running animation to cancel. */
function el() {
  const e = document.createElement('div')
  const running = { cancel: vi.fn<() => void>() }
  const animate = vi.fn<Animate>()
  Object.assign(e, {
    animate,
    getAnimations: () => [running as unknown as Animation],
  })
  return Object.assign(e, { animate, running })
}

describe('the Edit plan bar easing in and out (K210)', () => {
  it('opening, slides the bar down from above and eases the page down from where it was, 300ms', () => {
    const bar = el()
    const page = el()
    playEditBarMotion({ bar, page, entering: true, moved: -73, reduced: false })
    const [barFrames, barTiming] = bar.animate.mock.calls[0]!
    expect(barFrames).toEqual([{ translate: '0 -100%' }, { translate: '0 0' }])
    expect(barTiming).toMatchObject({ duration: 300 })
    const [pageFrames, pageTiming] = page.animate.mock.calls[0]!
    expect(pageFrames).toEqual([{ transform: 'translateY(-73px)' }, { transform: 'none' }])
    expect(pageTiming).toMatchObject({ duration: 300 })
    expect(barTiming.easing).toBe(pageTiming.easing)
  })

  it('closing, slides the bar back up and the page with it, 200ms, over the bar’s own transition', () => {
    const bar = el()
    const page = el()
    playEditBarMotion({ bar, page, entering: false, moved: 73, reduced: false })
    expect(bar.running.cancel).toHaveBeenCalled()
    const [barFrames, barTiming] = bar.animate.mock.calls[0]!
    expect(barFrames).toEqual([{ translate: '0 0' }, { translate: '0 -110%' }])
    expect(barTiming).toMatchObject({ duration: 200 })
    const [pageFrames, pageTiming] = page.animate.mock.calls[0]!
    expect(pageFrames).toEqual([{ transform: 'translateY(73px)' }, { transform: 'none' }])
    expect(pageTiming).toMatchObject({ duration: 200 })
  })

  it('under reduced motion, fades the bar and moves nothing', () => {
    const bar = el()
    const page = el()
    playEditBarMotion({ bar, page, entering: true, moved: -73, reduced: true })
    expect(bar.animate).toHaveBeenCalledWith([{ opacity: 0 }, { opacity: 1 }], {
      duration: EDIT_BAR_MOTION.fade,
    })
    expect(page.animate).not.toHaveBeenCalled()

    const out = el()
    playEditBarMotion({ bar: out, page, entering: false, moved: 73, reduced: true })
    // Out of Edit plan the bar is above the top edge at once; it stays in place while it fades.
    expect(out.animate).toHaveBeenCalledWith(
      [
        { translate: '0 0', opacity: 1 },
        { translate: '0 0', opacity: 0 },
      ],
      { duration: EDIT_BAR_MOTION.fade },
    )
  })

  it('leaves a bar holding keyboard focus where it is, floated by it, and moves only the page (K359)', () => {
    for (const reduced of [false, true]) {
      for (const entering of [true, false]) {
        const bar = el()
        const page = el()
        vi.spyOn(bar, 'matches').mockImplementation((q: string) => q === ':has(:focus-visible)')
        playEditBarMotion({ bar, page, entering, moved: entering ? -73 : 73, reduced })
        expect(bar.animate).not.toHaveBeenCalled()
        expect(page.animate).toHaveBeenCalledTimes(reduced ? 0 : 1)
      }
    }
  })

  it('moves a bar whose focus a press left there, which is out of sight (K359)', () => {
    const bar = el()
    const page = el()
    vi.spyOn(bar, 'matches').mockImplementation((q: string) => q === ':focus-within')
    playEditBarMotion({ bar, page, entering: false, moved: 73, reduced: false })
    expect(bar.animate).toHaveBeenCalledTimes(1)
  })

  it('leaves a bar that stays out of sight alone on a short screen, and moves only the page (K284)', () => {
    for (const reduced of [false, true]) {
      for (const entering of [true, false]) {
        const bar = el()
        const page = el()
        playEditBarMotion({ bar, page, entering, moved: -40, reduced, barStays: true })
        expect(bar.animate).not.toHaveBeenCalled()
        expect(page.animate).toHaveBeenCalledTimes(reduced ? 0 : 1)
      }
    }
  })

  it('leaves a page that did not move alone', () => {
    const bar = el()
    const page = el()
    playEditBarMotion({ bar, page, entering: true, moved: 0, reduced: false })
    expect(bar.animate).toHaveBeenCalled()
    expect(page.animate).not.toHaveBeenCalled()
  })

  it('does nothing where the Web Animations API is missing', () => {
    const bar = document.createElement('header')
    const page = document.createElement('main')
    expect(() =>
      playEditBarMotion({ bar, page, entering: true, moved: -73, reduced: false }),
    ).not.toThrow()
  })
})

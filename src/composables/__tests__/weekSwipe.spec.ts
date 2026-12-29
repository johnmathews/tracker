import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import {
  MomentumWatch,
  SWIPE_PX,
  SidewaysSwipe,
  WHEEL_SWIPE_PX,
  swipeWay,
  useWeekSwipe,
} from '@/composables/weekSwipe'

describe('MomentumWatch (K95)', () => {
  /** Feeds steps 16ms apart; the index of the first that starts a push, or -1. */
  function feed(watch: MomentumWatch, steps: number[], gap = 16): number {
    return steps.findIndex((size) => watch.next(size, gap))
  }

  it('never takes momentum, rising or falling, for a push', () => {
    const watch = new MomentumWatch()
    const ramp = [4, 8, 16, 24, 32, 40]
    const fade = Array.from({ length: 60 }, (_, i) => Math.max(1, Math.round(40 * 0.97 ** i)))
    expect(feed(watch, [...ramp, ...fade])).toBe(-1)
  })

  it('takes a drop and then two steps up for a new swipe, but not one merged step', () => {
    const watch = new MomentumWatch()
    feed(watch, [40, 36, 30, 24, 20])
    expect(feed(watch, [4, 30, 5, 6])).toBe(-1) // a lone big step: the browser merged two
    expect(feed(watch, [12, 16])).toBe(1)
  })

  it('goes by speed, so momentum sent late and merged is still momentum (K96)', () => {
    const watch = new MomentumWatch()
    const steps: [number, number][] = [
      [30, 16],
      [26, 16],
      [22, 16],
      [18, 16],
      [60, 64], // four frames' worth at once, slower than the frame before
      [14, 16],
      [44, 64],
      [10, 16],
      [32, 64],
    ]
    expect(steps.some(([size, gap]) => watch.next(size, gap))).toBe(false)
  })

  it('starts afresh for each swipe', () => {
    const watch = new MomentumWatch()
    feed(watch, [40, 20, 4])
    watch.reset()
    expect(feed(watch, [8, 14, 20])).toBe(-1) // a new ramp, not a rise after a drop
  })
})

describe('swipeWay (K231)', () => {
  it('goes to the next week when the finger moves left, the previous when it moves right', () => {
    expect(swipeWay(300, 400, 300 - SWIPE_PX, 400)).toBe(1)
    expect(swipeWay(100, 400, 100 + SWIPE_PX, 400)).toBe(-1)
  })

  it('leaves a short movement alone', () => {
    expect(swipeWay(300, 400, 300 - SWIPE_PX + 1, 400)).toBe(0)
  })

  it('leaves a movement that is not twice as far sideways as up or down to the scroll', () => {
    expect(swipeWay(300, 400, 200, 349)).toBe(0)
    expect(swipeWay(300, 400, 200, 350)).toBe(1)
    expect(swipeWay(100, 100, 120, 500)).toBe(0)
  })
})

describe('SidewaysSwipe (K272)', () => {
  /** Feeds steps 16ms apart from `t0`; returns the ways they gave that weren't 0. */
  function feed(swipe: SidewaysSwipe, steps: number[], t0 = 0, gap = 16): number[] {
    return steps.map((dx, i) => swipe.next(dx, t0 + i * gap)).filter((w) => w !== 0)
  }

  it('goes to the next week when the fingers move left, the previous when they move right', () => {
    expect(feed(new SidewaysSwipe(), [WHEEL_SWIPE_PX])).toEqual([1])
    expect(feed(new SidewaysSwipe(), [-WHEEL_SWIPE_PX])).toEqual([-1])
  })

  it('adds a gesture’s steps up until they go far enough', () => {
    const swipe = new SidewaysSwipe()
    expect(feed(swipe, [10, 10, 10])).toEqual([])
    expect(swipe.next(10, 48)).toBe(1)
  })

  it('moves one week a swipe, ignoring its momentum however long it runs', () => {
    const momentum = [4, 12, 24, 30, 28, 24, 20, 16, 13, 10, 8, 6, 5, 4, 3, 2, 2, 1, 1, 1]
    expect(feed(new SidewaysSwipe(), momentum)).toEqual([1])
  })

  it('counts a new swipe after the wheel was still', () => {
    const swipe = new SidewaysSwipe()
    expect(feed(swipe, [30, 30, 10, 5])).toEqual([1])
    expect(feed(swipe, [30, 30], 64 + 200)).toEqual([1])
  })

  it('counts a new swipe that starts inside the last one’s momentum', () => {
    const swipe = new SidewaysSwipe()
    // A swipe, its momentum falling, then a new swipe whose steps grow again.
    const steps = [20, 30, 30, 20, 12, 6, 3, 2, 8, 20, 30, 30]
    expect(feed(swipe, steps)).toEqual([1, 1])
  })

  it('takes a late, merged step of momentum for momentum, not a new swipe', () => {
    const swipe = new SidewaysSwipe()
    expect(feed(swipe, [20, 30, 30, 20])).toEqual([1])
    // The page redrew for 120ms; the browser sends the momentum it held back as one step.
    expect(swipe.next(24, 48 + 120)).toBe(0)
    expect(feed(swipe, [6, 4, 3, 2, 1], 48 + 136)).toEqual([])
  })

  it('forgets a short movement once the wheel is still', () => {
    const swipe = new SidewaysSwipe()
    expect(feed(swipe, [20])).toEqual([])
    expect(feed(swipe, [20], 500)).toEqual([])
  })
})

/** A touch as a TouchEvent carries it; jsdom has no Touch constructor. */
const at = (target: EventTarget, x: number, y: number) =>
  ({ target, clientX: x, clientY: y, identifier: 0 }) as unknown as Touch

function touch(
  type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
  target: EventTarget,
  touches: [number, number][],
  changed: [number, number][] = touches,
): void {
  const event = new Event(type, { bubbles: true, cancelable: true }) as TouchEvent
  Object.defineProperty(event, 'touches', { value: touches.map(([x, y]) => at(target, x, y)) })
  Object.defineProperty(event, 'changedTouches', {
    value: changed.map(([x, y]) => at(target, x, y)),
  })
  target.dispatchEvent(event)
}

/** A one-finger swipe on `target` from (x0, y0) to (x1, y1). */
function swipe(target: EventTarget, x0: number, y0: number, x1: number, y1: number): void {
  touch('touchstart', target, [[x0, y0]])
  touch('touchmove', target, [[x1, y1]])
  touch('touchend', target, [], [[x1, y1]])
}

describe('useWeekSwipe (K231)', () => {
  let wrapper: VueWrapper | null = null
  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    document.body.innerHTML = ''
  })

  function holder() {
    const go = vi.fn<(way: -1 | 1) => void>()
    wrapper = mount(
      defineComponent({
        setup() {
          useWeekSwipe(go)
          return () => h('div')
        },
      }),
      { attachTo: document.body },
    )
    return go
  }

  function page(html = '<div id="week"><button id="day">Mon</button></div>'): void {
    const root = document.createElement('div')
    root.innerHTML = html
    document.body.append(root)
  }
  const el = (id: string) => document.getElementById(id)!

  it('goes to the next week on a swipe left and the previous on a swipe right', () => {
    const go = holder()
    page()
    swipe(el('day'), 300, 400, 150, 410)
    swipe(el('week'), 100, 400, 250, 390)
    expect(go.mock.calls).toEqual([[1], [-1]])
  })

  it('leaves a scroll up or down, and a short movement, alone', () => {
    const go = holder()
    page()
    swipe(el('week'), 200, 600, 220, 200)
    swipe(el('week'), 200, 400, 160, 400)
    expect(go).not.toHaveBeenCalled()
  })

  it('leaves a pinch alone', () => {
    const go = holder()
    page()
    touch('touchstart', el('week'), [[300, 400]])
    touch('touchmove', el('week'), [
      [200, 400],
      [100, 500],
    ])
    touch('touchend', el('week'), [], [[150, 400]])
    expect(go).not.toHaveBeenCalled()
  })

  it('leaves a touch the browser cancelled alone', () => {
    const go = holder()
    page()
    touch('touchstart', el('week'), [[300, 400]])
    touch('touchcancel', el('week'), [], [[100, 400]])
    touch('touchend', el('week'), [], [[100, 400]])
    expect(go).not.toHaveBeenCalled()
  })

  it('leaves a swipe in a field or a dialog, or while a popover is open, alone', () => {
    const go = holder()
    page('<input id="field"><div role="dialog"><p id="inside">Hi</p></div>')
    swipe(el('field'), 300, 400, 100, 400)
    swipe(el('inside'), 300, 400, 100, 400)
    document.body.innerHTML = ''
    page('<div id="week"></div><div data-slot="popover-content"></div>')
    swipe(el('week'), 300, 400, 100, 400)
    expect(go).not.toHaveBeenCalled()
  })

  it('leaves a row slid right by its grip, to group it, alone (K378)', () => {
    const go = holder()
    page('<div id="row"><button data-slot="row-grip"><i id="dots"></i></button></div>')
    swipe(el('dots'), 100, 400, 300, 400)
    expect(go).not.toHaveBeenCalled()
    swipe(el('row'), 100, 400, 300, 400)
    expect(go).toHaveBeenCalledTimes(1)
  })

  it('leaves a swipe in something that scrolls sideways to it', () => {
    const go = holder()
    page('<div id="chart" style="overflow-x: auto"><p id="plot">Weeks</p></div>')
    Object.defineProperty(el('chart'), 'scrollWidth', { value: 800 })
    Object.defineProperty(el('chart'), 'clientWidth', { value: 300 })
    swipe(el('plot'), 300, 400, 100, 400)
    expect(go).not.toHaveBeenCalled()
  })

  /** A trackpad's wheel step on `target`; returns whether the page took it from the browser. */
  function wheel(target: EventTarget, dx: number, dy = 0, extra: WheelEventInit = {}): boolean {
    const event = new WheelEvent('wheel', {
      deltaX: dx,
      deltaY: dy,
      bubbles: true,
      cancelable: true,
      ...extra,
    })
    target.dispatchEvent(event)
    return event.defaultPrevented
  }

  it('goes to another week on a trackpad’s sideways swipe, and keeps the browser’s from it', () => {
    const go = holder()
    page()
    expect(wheel(el('day'), 50, 4)).toBe(true)
    expect(go.mock.calls).toEqual([[1]])
    expect(document.documentElement.style.overscrollBehaviorX).toBe('none')
  })

  it('leaves the wheel up and down, a pinch, and a sideways scroller’s wheel alone', () => {
    const go = holder()
    page('<div id="week"></div><div id="chart" style="overflow-x: auto"><p id="plot">W</p></div>')
    Object.defineProperty(el('chart'), 'scrollWidth', { value: 800 })
    Object.defineProperty(el('chart'), 'clientWidth', { value: 300 })
    expect(wheel(el('week'), 30, 60)).toBe(false)
    expect(wheel(el('week'), 60, 0, { ctrlKey: true })).toBe(false)
    expect(wheel(el('plot'), 60)).toBe(false)
    expect(go).not.toHaveBeenCalled()
  })

  it('leaves the wheel alone in a field, or while a dialog is open', () => {
    const go = holder()
    page('<input id="field"><div id="week"></div><div role="dialog"></div>')
    expect(wheel(el('field'), 60)).toBe(false)
    expect(wheel(el('week'), 60)).toBe(false)
    expect(go).not.toHaveBeenCalled()
  })

  it('leaves the wheel alone on a pinch-zoomed page, which it pans', () => {
    const go = holder()
    page()
    vi.stubGlobal('visualViewport', { scale: 2 })
    expect(wheel(el('week'), 60)).toBe(false)
    vi.stubGlobal('visualViewport', { scale: 1 })
    expect(wheel(el('week'), 60)).toBe(true)
    vi.unstubAllGlobals()
    expect(go).toHaveBeenCalledTimes(1)
  })

  it('counts lines as 16px', () => {
    const go = holder()
    page()
    wheel(el('week'), 3, 0, { deltaMode: 1 })
    expect(go.mock.calls).toEqual([[1]])
  })

  it('stops listening once unmounted', () => {
    const go = holder()
    page()
    wrapper!.unmount()
    wrapper = null
    swipe(el('week'), 300, 400, 100, 400)
    wheel(el('week'), 60)
    expect(go).not.toHaveBeenCalled()
    expect(document.documentElement.style.overscrollBehaviorX).toBe('')
  })
})

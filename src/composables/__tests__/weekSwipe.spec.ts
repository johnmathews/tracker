import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { SWIPE_PX, swipeWay, useWeekSwipe } from '@/composables/weekSwipe'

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

  it('leaves a swipe in something that scrolls sideways to it', () => {
    const go = holder()
    page('<div id="chart" style="overflow-x: auto"><p id="plot">Weeks</p></div>')
    Object.defineProperty(el('chart'), 'scrollWidth', { value: 800 })
    Object.defineProperty(el('chart'), 'clientWidth', { value: 300 })
    swipe(el('plot'), 300, 400, 100, 400)
    expect(go).not.toHaveBeenCalled()
  })

  it('stops listening once unmounted', () => {
    const go = holder()
    page()
    wrapper!.unmount()
    wrapper = null
    swipe(el('week'), 300, 400, 100, 400)
    expect(go).not.toHaveBeenCalled()
  })
})

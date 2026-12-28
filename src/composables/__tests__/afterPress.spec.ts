import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { useAfterPress } from '../afterPress'
import { CLICK_GRACE_MS } from '@/lib/presses'

let wrapper: VueWrapper
let afterPress: (work: () => void) => void
const work = vi.fn<() => void>()
const press = vi.fn<() => void>()
const fire = (type: string) =>
  wrapper.get('button').element.dispatchEvent(new Event(type, { bubbles: true }))

beforeEach(() => {
  vi.useFakeTimers()
  work.mockReset()
  press.mockReset()
  wrapper = mount(
    defineComponent({
      setup() {
        afterPress = useAfterPress()
        return () => h('button', { onClick: press })
      },
    }),
    { attachTo: document.body },
  )
})
afterEach(() => {
  wrapper.unmount()
  vi.useRealTimers()
})

describe('useAfterPress (K430)', () => {
  it('does the work at once with no press under way', () => {
    afterPress(work)
    expect(work).toHaveBeenCalledTimes(1)
  })

  it('waits for the press’s click, and does the work before the button does its own', () => {
    fire('pointerdown')
    afterPress(work)
    fire('pointerup')
    expect(work).not.toHaveBeenCalled()
    fire('click')
    expect(work).toHaveBeenCalledTimes(1)
    expect(work.mock.invocationCallOrder[0]!).toBeLessThan(press.mock.invocationCallOrder[0]!)
    vi.advanceTimersByTime(CLICK_GRACE_MS)
    expect(work).toHaveBeenCalledTimes(1)
    afterPress(work)
    expect(work).toHaveBeenCalledTimes(2)
  })

  it('waits when the box is left after a finger is up, just before the click', () => {
    fire('pointerdown')
    fire('pointerup')
    afterPress(work)
    expect(work).not.toHaveBeenCalled()
    fire('click')
    expect(work).toHaveBeenCalledTimes(1)
  })

  it('does the work a moment after a press that ends in no click', () => {
    fire('pointerdown')
    afterPress(work)
    fire('pointerup')
    vi.advanceTimersByTime(CLICK_GRACE_MS)
    expect(work).toHaveBeenCalledTimes(1)
  })

  it.each(['pointercancel', 'keydown', 'pointerdown'])('does the work on a %s', (type) => {
    fire('pointerdown')
    afterPress(work)
    fire(type)
    expect(work).toHaveBeenCalledTimes(1)
  })

  it('loses nothing when the page closes under the press', () => {
    fire('pointerdown')
    afterPress(work)
    wrapper.unmount()
    expect(work).toHaveBeenCalledTimes(1)
  })
})

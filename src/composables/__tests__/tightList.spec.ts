import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { listOverflows, measureTight, useTightList } from '@/composables/tightList'

describe('listOverflows (3A)', () => {
  it('is false for a list that ends inside the window under the band', () => {
    expect(listOverflows(85, 85 + 700, 715)).toBe(false)
    expect(listOverflows(85, 85 + 715, 715)).toBe(false)
  })

  it('leaves a pixel of rounding alone', () => {
    expect(listOverflows(85, 85 + 716, 715)).toBe(false)
  })

  it('is true for a list that ends below the window', () => {
    expect(listOverflows(85, 85 + 717, 715)).toBe(true)
    expect(listOverflows(0, 1100, 768)).toBe(true)
  })
})

/**
 * A screen whose grid ends at `loose` px untightened and `tight` px tightened, as the browser would
 * lay it out with and without `data-tight`, in a window `room` tall under the band.
 */
function screenOf(loose: number, tight: number, room = 768): HTMLElement {
  const screen = document.createElement('section')
  screen.style.minHeight = `${room}px`
  const grid = document.createElement('table')
  grid.setAttribute('role', 'grid')
  screen.append(grid)
  screen.getBoundingClientRect = () => new DOMRect(0, 0, 390, room)
  grid.getBoundingClientRect = () => {
    const bottom = screen.hasAttribute('data-tight') ? tight : loose
    return new DOMRect(0, 200, 390, bottom - 200)
  }
  document.body.append(screen)
  return screen
}

describe('measureTight (3A)', () => {
  afterEach(() => {
    document.documentElement.className = ''
    document.body.innerHTML = ''
  })

  it('marks a screen whose list is taller than the window at today’s sizes', () => {
    document.documentElement.classList.add('planner-screens')
    const screen = screenOf(1100, 760)
    expect(measureTight(screen)).toBe(true)
    expect(screen.hasAttribute('data-tight')).toBe(true)
  })

  it('stays tight when the tightened list fits: it measures the list untightened', () => {
    document.documentElement.classList.add('planner-screens')
    const screen = screenOf(1100, 760)
    for (let i = 0; i < 3; i++) {
      expect(measureTight(screen)).toBe(true)
      expect(screen.hasAttribute('data-tight')).toBe(true)
    }
  })

  it('leaves a list that fits at today’s sizes untouched, and unmarks one that fits again', () => {
    document.documentElement.classList.add('planner-screens')
    const fits = screenOf(700, 600)
    expect(measureTight(fits)).toBe(false)
    expect(fits.hasAttribute('data-tight')).toBe(false)
    const was = screenOf(700, 600)
    was.setAttribute('data-tight', '')
    expect(measureTight(was)).toBe(false)
    expect(was.hasAttribute('data-tight')).toBe(false)
  })

  it('decides nothing in Edit plan, which keeps the view’s mark (K281)', () => {
    document.documentElement.classList.add('edit-screens')
    const screen = screenOf(1100, 760)
    screen.setAttribute('data-tight', '')
    expect(measureTight(screen)).toBeNull()
    expect(screen.hasAttribute('data-tight')).toBe(true)
    const loose = screenOf(1100, 760)
    expect(measureTight(loose)).toBeNull()
    expect(loose.hasAttribute('data-tight')).toBe(false)
  })

  it('decides nothing for a screen without a grid or a height to fill', () => {
    document.documentElement.classList.add('planner-screens')
    const bare = document.createElement('section')
    document.body.append(bare)
    expect(measureTight(bare)).toBeNull()
    const screen = screenOf(1100, 760)
    screen.style.minHeight = ''
    expect(measureTight(screen)).toBeNull()
  })
})

describe('useTightList (3A)', () => {
  afterEach(() => {
    document.documentElement.className = ''
    document.body.innerHTML = ''
  })

  it('marks its screen as it mounts, and again when its rows change', async () => {
    document.documentElement.classList.add('planner-screens')
    let loose = 1100
    const Screen = defineComponent({
      setup() {
        const el = ref<HTMLElement | null>(null)
        useTightList(el)
        return () =>
          h('section', { ref: el, style: { minHeight: '768px' } }, [
            h('table', { role: 'grid' }, [h('tbody')]),
          ])
      },
    })
    const wrapper = mount(Screen, { attachTo: document.body })
    const screen = wrapper.element as HTMLElement
    const grid = screen.querySelector('table')!
    screen.getBoundingClientRect = () => new DOMRect(0, 0, 390, 768)
    grid.getBoundingClientRect = () => {
      const bottom = screen.hasAttribute('data-tight') ? loose - 200 : loose
      return new DOMRect(0, 200, 390, bottom - 200)
    }
    // Mounted before the stubs: a row added is what decides it here.
    grid.querySelector('tbody')!.append(document.createElement('tr'))
    await new Promise((r) => setTimeout(r))
    expect(screen.hasAttribute('data-tight')).toBe(true)
    loose = 700
    grid.querySelector('tbody')!.firstElementChild!.remove()
    await new Promise((r) => setTimeout(r))
    expect(screen.hasAttribute('data-tight')).toBe(false)
    wrapper.unmount()
  })

  it('decides again when the window changes size, though its screen and grid keep theirs', async () => {
    // A laptop's screen as tall as its list: a taller window leaves both their sizes alone, so no
    // ResizeObserver hears of it, yet the list may fit the window under the band now.
    document.documentElement.classList.add('planner-screens')
    let room = 768
    const Screen = defineComponent({
      setup() {
        const el = ref<HTMLElement | null>(null)
        useTightList(el)
        return () =>
          h('section', { ref: el, style: { minHeight: `${room}px` } }, [
            h('table', { role: 'grid' }, [h('tbody')]),
          ])
      },
    })
    const wrapper = mount(Screen, { attachTo: document.body })
    const screen = wrapper.element as HTMLElement
    const grid = screen.querySelector('table')!
    screen.getBoundingClientRect = () => new DOMRect(0, 0, 1280, 900)
    grid.getBoundingClientRect = () => new DOMRect(0, 200, 1280, 700)
    window.dispatchEvent(new Event('resize'))
    expect(screen.hasAttribute('data-tight')).toBe(true)
    room = 960
    screen.style.minHeight = `${room}px`
    window.dispatchEvent(new Event('resize'))
    expect(screen.hasAttribute('data-tight')).toBe(false)
    wrapper.unmount()
    // Unmounted, it no longer listens.
    screen.style.minHeight = '768px'
    window.dispatchEvent(new Event('resize'))
    expect(screen.hasAttribute('data-tight')).toBe(false)
  })
})

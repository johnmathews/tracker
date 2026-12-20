import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useKeyboardViewport } from '@/composables/useKeyboardViewport'
import { cardInView } from '@/components/ui/dialog'

/** The page's `visualViewport`, which the keyboard shrinks and Safari pans, counting listeners. */
function fakeViewport() {
  const target = new EventTarget()
  let listeners = 0
  const vv = Object.assign(target, {
    height: 844,
    offsetTop: 0,
    scale: 1,
    addEventListener: (type: string, fn: EventListener) => {
      listeners++
      EventTarget.prototype.addEventListener.call(target, type, fn)
    },
    removeEventListener: (type: string, fn: EventListener) => {
      listeners--
      EventTarget.prototype.removeEventListener.call(target, type, fn)
    },
  })
  vi.stubGlobal('visualViewport', vv)
  return {
    listeners: () => listeners,
    set(height: number, offsetTop: number, scale = 1, type = 'resize'): void {
      Object.assign(vv, { height, offsetTop, scale })
      vv.dispatchEvent(new Event(type))
    },
  }
}

beforeEach(() => {
  // jsdom lays nothing out: an 844px layout viewport, as an iPhone 14's.
  Object.defineProperty(document.documentElement, 'clientHeight', {
    value: 844,
    configurable: true,
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete (document.documentElement as unknown as Record<string, unknown>).clientHeight
  document.body.replaceChildren()
})

/** The composable in a scope of its own, as a component's setup runs it. */
function use(active = ref(true), scroller: HTMLElement | null = null) {
  const scope = effectScope()
  const shows = scope.run(() =>
    useKeyboardViewport(
      () => active.value,
      () => scroller,
    ),
  )!
  return { shows, active, stop: () => scope.stop() }
}

describe('useKeyboardViewport (K355)', () => {
  it('is null with nothing hidden, then the part that shows with the keyboard up, then null again', () => {
    const vv = fakeViewport()
    const { shows } = use()
    expect(shows.value).toBeNull()
    vv.set(508, 160)
    expect(shows.value).toEqual({ top: 160, height: 508, bottom: 176 })
    vv.set(508, 200, 1, 'scroll')
    expect(shows.value).toEqual({ top: 200, height: 508, bottom: 136 })
    vv.set(844, 0)
    expect(shows.value).toBeNull()
  })

  it('stays null while zoomed in (a pinch)', () => {
    const vv = fakeViewport()
    const { shows } = use()
    vv.set(400, 100, 2)
    expect(shows.value).toBeNull()
  })

  it('listens only while active, and stops when its scope ends', async () => {
    const vv = fakeViewport()
    const { shows, active, stop } = use(ref(false))
    expect(vv.listeners()).toBe(0)
    vv.set(508, 0)
    expect(shows.value).toBeNull()
    active.value = true
    await nextTick()
    // Already up as it opens: the part that shows at once.
    expect(shows.value).toEqual({ top: 0, height: 508, bottom: 336 })
    expect(vv.listeners()).toBe(2)
    active.value = false
    await nextTick()
    expect(shows.value).toBeNull()
    expect(vv.listeners()).toBe(0)
    active.value = true
    await nextTick()
    stop()
    expect(vv.listeners()).toBe(0)
  })

  it('scrolls the focused field into the scroller’s view as the keyboard comes up, not on a pan', async () => {
    const vv = fakeViewport()
    const box = document.createElement('div')
    const field = document.createElement('input')
    box.append(field)
    document.body.append(box)
    field.focus()
    // The scroller shows 0–400; the field sits at 600–640.
    box.getBoundingClientRect = () => ({ top: 0, bottom: 400 }) as DOMRect
    field.getBoundingClientRect = () =>
      ({ top: 600 - box.scrollTop, bottom: 640 - box.scrollTop }) as DOMRect
    use(ref(true), box)
    vv.set(508, 80, 1, 'scroll')
    await nextTick()
    expect(box.scrollTop).toBe(0)
    vv.set(508, 80)
    await nextTick()
    expect(box.scrollTop).toBe(240)
  })

  it('does nothing without visualViewport', () => {
    vi.stubGlobal('visualViewport', undefined)
    const { shows } = use()
    expect(shows.value).toBeNull()
  })
})

describe('cardInView (K355)', () => {
  it('centres the card in the part that shows, 16px from its edges, and only then', () => {
    expect(cardInView(null)).toBeUndefined()
    expect(cardInView({ top: 80, height: 508, bottom: 256 })).toEqual({
      top: '80px',
      bottom: '256px',
      maxHeight: 'calc(508px - 2rem)',
    })
  })
})

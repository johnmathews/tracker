/**
 * The planner's screens (PlannerScreen and Header cards, K24–K27, K79, K80): the bar out of
 * sight until a long press opens Edit plan, the ways on to Cardio and Food, and the ordinary sticky bar in Edit plan, mounted in the real app.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import { HOLD_MS } from '@/composables/barReveal'
import { signedIn } from '@/lib/__tests__/signedIn'

const NOW = new Date(2026, 9, 23, 18, 0)

let wrapper: VueWrapper

function mountApp(): VueWrapper {
  signedIn()
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  return wrapper
}

const bar = () => wrapper.get('[data-slot="bar"]')
const finger = { pointerType: 'touch' }
/** Edit plan is on: the bar ends with "Done" (K82), and is the sticky one in the page (K27). */
const editing = () => wrapper.get('[data-testid="edit-plan-button"]').text() === 'Done'
const screens = () => document.documentElement.classList.contains('planner-screens')
const editScreens = () => document.documentElement.classList.contains('edit-screens')
/** A pointer event at a height on the screen (trigger can't set clientY). */
async function press(el: Element, type: string, clientY: number): Promise<void> {
  el.dispatchEvent(new MouseEvent(type, { clientY, bubbles: true }))
  await flushPromises()
}
/** The first day cell of the week, a button that toggles its mark on click. */
const dayCell = () => wrapper.get('[data-slot="day-mark-button"]')

type PointerInit = {
  x?: number
  y?: number
  button?: number
  pointerType?: string
  pointerId?: number
  isPrimary?: boolean
}
/** A pointer event anywhere on the page: jsdom has no PointerEvent, so a MouseEvent stands in. */
function pointer(el: EventTarget, type: string, init: PointerInit = {}): MouseEvent {
  const ev = new MouseEvent(type, {
    clientX: init.x ?? 200,
    clientY: init.y ?? 300,
    button: init.button ?? 0,
    bubbles: true,
    cancelable: true,
  })
  Object.defineProperty(ev, 'pointerType', { value: init.pointerType ?? 'mouse' })
  if (init.pointerId !== undefined)
    Object.defineProperty(ev, 'pointerId', { value: init.pointerId })
  if (init.isPrimary !== undefined)
    Object.defineProperty(ev, 'isPrimary', { value: init.isPrimary })
  el.dispatchEvent(ev)
  return ev
}
/** Holds a press on `el` for `ms`, and leaves it held. */
async function hold(el: EventTarget, ms: number, init: PointerInit = {}): Promise<void> {
  pointer(el, 'pointerdown', init)
  vi.advanceTimersByTime(ms)
  await flushPromises()
}
/** Lets go of a press: pointerup, then the click the browser sends after it. */
async function release(el: Element, init: PointerInit = {}): Promise<void> {
  pointer(el, 'pointerup', init)
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  await flushPromises()
}
/** A double-click on `el`, as the browser sends it: two presses, each with its click, then the dblclick. */
async function doubleClick(el: Element, init: PointerInit = {}): Promise<void> {
  for (let i = 0; i < 2; i++) {
    pointer(el, 'pointerdown', init)
    await release(el, init)
  }
  el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))
  await flushPromises()
}
/** A whole long press on the page: held, then let go. */
async function longPress(init: PointerInit = {}): Promise<void> {
  await hold(document.body, HOLD_MS, init)
  await release(document.body as unknown as Element, init)
}

describe('the planner’s screens (K24–K27)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('marks <html> for the screens, and lifts the mark in Edit plan, where the bar is sticky', async () => {
    mountApp()
    expect(screens()).toBe(true)
    expect(bar().classes()).toContain('fixed')
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(screens()).toBe(false)
    expect(bar().classes()).toContain('sticky')
    expect(wrapper.find('[data-slot="bar-handle"]').exists()).toBe(false)
  })

  it('measures the bar again whenever it changes size, and forgets it on the way out (K99)', () => {
    // Each element's observer, so the bar's is found among the screens' own (K236).
    const callbacks = new Map<Element, () => void>()
    const disconnect = vi.fn<() => void>()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private callback: () => void) {}
        observe(el: Element): void {
          callbacks.set(el, this.callback)
        }
        disconnect = disconnect
      },
    )
    try {
      mountApp()
      const height = vi.spyOn(bar().element as HTMLElement, 'offsetHeight', 'get')
      height.mockReturnValue(140) // folded, the bar wraps onto a second line
      callbacks.get(bar().element)!()
      expect(document.documentElement.style.getPropertyValue('--bar-height')).toBe('140px')
      wrapper.unmount()
      expect(disconnect).toHaveBeenCalled()
      expect(document.documentElement.style.getPropertyValue('--bar-height')).toBe('')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('gives Edit plan screens of its own under the sticky bar, and the week’s back (K99)', async () => {
    mountApp()
    expect(editScreens()).toBe(false)
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(editScreens()).toBe(true)
    expect(screens()).toBe(false)
    // The bar's height is there for main.css: each screen is the window less the bar.
    expect(document.documentElement.style.getPropertyValue('--bar-height')).toMatch(/^\d+px$/)
    // Each tracker is a screen, at least the window less the bar, from the top (option B).
    for (const id of [
      'tracker-exercise-heading',
      'tracker-cardio-heading',
      'tracker-diet-heading',
    ]) {
      const section = wrapper.get(`section[aria-labelledby="${id}"]`)
      expect(section.attributes('data-planner-screen')).toBeDefined()
      expect(section.classes()).toContain('edit:min-h-[calc(100dvh-var(--bar-height,0px))]')
      expect(section.classes()).not.toContain('edit:justify-center')
    }
    // The arrows show in Edit plan; the way on keeps to the screen's foot (K114).
    for (const id of ['to-cardio', 'to-diet', 'back-to-exercise', 'back-to-cardio']) {
      expect(wrapper.get(`[data-testid="${id}"]`).classes()).toContain('edit:inline-flex')
    }
    const wayOn = wrapper.get('[data-testid="to-cardio"]').element.parentElement!
    expect(wayOn.className).toContain('edit:mt-auto')
    // Each Add is at the end of its title line (K113), not beside the way on.
    expect(wayOn.querySelector('[data-add]')).toBeNull()
    for (const add of ['add-exercise', 'add-cardio', 'add-diet']) {
      const slot = wrapper
        .get(`[data-testid="${add}"]`)
        .element.closest('[data-slot="section-end"]')
      expect(slot?.closest('[data-slot="section-header"]')).not.toBeNull()
    }
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(editScreens()).toBe(false)
    expect(screens()).toBe(true)
  })

  it('leads the bar with the week as its title, with no wordmark (K81)', async () => {
    mountApp()
    expect(bar().find('[data-slot="brand-mark"], svg[aria-label="Tracker"]').exists()).toBe(false)
    const row = bar().get('nav[aria-label="Week"]').element.parentElement!
    expect(row.firstElementChild).toBe(bar().get('nav[aria-label="Week"]').element)
    const label = bar().get('[data-testid="week-label"]')
    expect(label.classes()).toContain('title-1')
    expect(label.classes()).toContain('text-(length:--bar-week)')
    // Another week on screen: "View current week" follows the next-week arrow, in the week's nav (K130),
    // and is none of the actions.
    await wrapper.get('button[aria-label="Next week"]').trigger('click')
    const nav = bar().get('nav[aria-label="Week"]')
    expect(nav.element.lastElementChild!.textContent).toBe('View current week')
    expect(
      bar()
        .findAll('[data-slot="bar-action"]')
        .map((a) => a.text()),
    ).not.toContain('View current week')
  })

  it('has Full screen where the browser has one, just before Profile, in Edit plan too (K49, K91, K106)', async () => {
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true })
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
    try {
      mountApp()
      const actions = () =>
        bar()
          .findAll('[data-slot="bar-action"]')
          .map((b) => b.text())
      expect(actions().slice(-2)).toEqual(['Full screen', 'Profile'])
      await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
      expect(actions().slice(-2)).toEqual(['Full screen', 'Profile'])
      // Full screen on: the button says how to leave it.
      Object.defineProperty(document, 'fullscreenElement', {
        configurable: true,
        value: document.documentElement,
      })
      document.dispatchEvent(new Event('fullscreenchange'))
      await flushPromises()
      expect(wrapper.get('[data-testid="fullscreen-button"]').text()).toBe('Exit full screen')
    } finally {
      Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: undefined })
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
    }
  })

  it('at phone width keeps Ask, Settings, Programmes and Profile, and hides Print and Full screen (K160)', async () => {
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true })
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
    try {
      signedIn().ask = true
      const pinia = createPinia()
      setActivePinia(pinia)
      wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
      await flushPromises()
      // jsdom applies no CSS, so the test reads the rule itself: Print's phone-width class.
      const actions = bar().findAll('[data-slot="bar-action"]')
      const print = actions.find((b) => b.text() === 'Print…')!
      expect(print.classes()).toContain('max-sm:hidden')
      const shown = actions
        .filter((b) => !b.classes().includes('max-sm:hidden'))
        .map((b) => b.text())
      expect(shown).toEqual(['Ask', 'Settings', 'Programmes', 'Profile'])
      expect(wrapper.get('[data-testid="fullscreen-button"]').classes()).toContain('max-sm:hidden')
    } finally {
      Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: undefined })
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
    }
  })

  it('has no Edit plan or Done action: the keyboard’s hidden button goes in and out (K82, K91)', async () => {
    mountApp()
    const actions = () =>
      bar()
        .findAll('[data-slot="bar-action"]')
        .map((b) => b.text())
    expect(actions()).not.toContain('Edit plan')
    expect(actions()).not.toContain('Done')
    // The keyboard's way in and out: after "Skip to today", out of sight until focused.
    const hidden = wrapper.get('[data-testid="edit-plan-button"]')
    expect(hidden.element.tagName).toBe('BUTTON')
    expect(hidden.classes()).toEqual(expect.arrayContaining(['sr-only', 'focus:not-sr-only']))
    expect(hidden.attributes('aria-keyshortcuts')).toBe('E')
    expect(hidden.element.previousElementSibling?.getAttribute('data-testid')).toBe('skip-to-today')
    await hidden.trigger('click')
    expect(editing()).toBe(true)
    expect(actions()).not.toContain('Done')
    await hidden.trigger('click')
    expect(editing()).toBe(false)
    expect(screens()).toBe(true)
  })

  describe('the week’s keys (K91)', () => {
    async function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = window) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
      target.dispatchEvent(event)
      await flushPromises()
      return event
    }

    it('E goes into Edit plan and out again, and Esc leaves it', async () => {
      mountApp()
      expect((await press('e')).defaultPrevented).toBe(true)
      expect(editing()).toBe(true)
      await press('E')
      expect(editing()).toBe(false)
      expect((await press('Escape')).defaultPrevented).toBe(false) // nothing to leave
      await press('e')
      await press('Escape')
      expect(editing()).toBe(false)
    })

    it('S opens Settings, and each button names its key', async () => {
      mountApp()
      const keys = bar()
        .findAll('[data-slot="bar-action"]')
        .map((b) => [b.text(), b.attributes('aria-keyshortcuts')])
      expect(keys).toEqual(
        expect.arrayContaining([
          ['Settings', 'S'],
          ['Programmes', 'P'],
          ['Print…', undefined],
        ]),
      )
      await press('s')
      expect(location.hash).toBe('#/settings')
      history.replaceState(null, '', location.pathname)
    })

    it('P opens Programmes, and no longer prints (K178)', async () => {
      const print = vi.spyOn(window, 'print').mockImplementation(() => {})
      mountApp()
      await press('p')
      // ⌘P or Ctrl+P is the browser's own print.
      expect(print).not.toHaveBeenCalled()
      expect(location.hash).toBe('#/programmes')
      history.replaceState(null, '', location.pathname)
      print.mockRestore()
    })

    it('F toggles full screen where the browser has it, and Esc leaves it before Edit plan', async () => {
      const request = vi.fn<() => Promise<void>>(async () => {})
      const exit = vi.fn<() => Promise<void>>(async () => {})
      Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true })
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
      document.documentElement.requestFullscreen = request
      document.exitFullscreen = exit
      try {
        mountApp()
        expect(
          wrapper.get('[data-testid="fullscreen-button"]').attributes('aria-keyshortcuts'),
        ).toBe('F')
        await press('f')
        expect(request).toHaveBeenCalledOnce()
        Object.defineProperty(document, 'fullscreenElement', {
          configurable: true,
          value: document.documentElement,
        })
        document.dispatchEvent(new Event('fullscreenchange'))
        await press('e')
        await press('Escape')
        expect(exit).toHaveBeenCalledOnce()
        expect(editing()).toBe(true) // full screen first
      } finally {
        Object.defineProperty(document, 'fullscreenEnabled', {
          configurable: true,
          value: undefined,
        })
        Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
      }
    })

    it('A opens Ask on the week, only while Ask is offered (K109)', async () => {
      try {
        signedIn().ask = true
        const pinia = createPinia()
        setActivePinia(pinia)
        wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
        await flushPromises()
        expect(wrapper.get('[data-testid="ask-button"]').attributes('aria-keyshortcuts')).toBe('A')
        expect((await press('a')).defaultPrevented).toBe(true)
        expect(location.hash).toBe('#/ask')
      } finally {
        history.replaceState(null, '', location.pathname)
      }
    })

    it('← and → go to the previous and the next week, on the week and in Edit plan (K133)', async () => {
      mountApp()
      const label = () => bar().get('[data-testid="week-label"]').text()
      expect(label()).toBe('19–25 October')
      expect(bar().get('[aria-label="Previous week"]').attributes('aria-keyshortcuts')).toBe(
        'ArrowLeft',
      )
      expect(bar().get('[aria-label="Next week"]').attributes('aria-keyshortcuts')).toBe(
        'ArrowRight',
      )
      expect((await press('ArrowRight')).defaultPrevented).toBe(true)
      expect(label()).toBe('26 Oct – 1 Nov')
      await press('ArrowLeft')
      await press('ArrowLeft')
      expect(label()).toBe('12–18 October')
      await press('e')
      expect(editing()).toBe(true)
      await press('ArrowRight')
      expect(label()).toBe('19–25 October')
      // Not with a modifier: Alt+← is the browser's Back.
      expect((await press('ArrowLeft', { altKey: true })).defaultPrevented).toBe(false)
      expect(label()).toBe('19–25 October')
    })

    it('← and → stay with a grid’s cells and a SegmentedControl, which move by them (K133)', async () => {
      mountApp()
      const label = () => bar().get('[data-testid="week-label"]').text()
      const cell = dayCell().element as HTMLElement
      cell.focus()
      await press('ArrowRight', {}, cell)
      expect(label()).toBe('19–25 October')
      const group = document.createElement('div')
      group.setAttribute('role', 'radiogroup')
      const option = document.createElement('button')
      group.append(option)
      document.body.append(group)
      try {
        option.focus()
        expect((await press('ArrowLeft', {}, option)).defaultPrevented).toBe(false)
        expect(label()).toBe('19–25 October')
      } finally {
        group.remove()
      }
    })

    it('A does nothing on the week while Ask is off (K109)', async () => {
      mountApp()
      await flushPromises()
      expect((await press('a')).defaultPrevented).toBe(false)
      expect(location.hash).toBe('')
    })

    it('A in Edit plan opens the new item page for the tracker on screen (K109)', async () => {
      try {
        mountApp()
        await press('e')
        expect(editing()).toBe(true)
        const adds = wrapper.findAll('[data-add]')
        // Each tracker's worded Add and its short screen's icon (K284).
        expect(adds.map((b) => b.attributes('aria-keyshortcuts'))).toEqual(Array(6).fill('A'))
        // jsdom lays nothing out: put Cardio's screen in the window and the others out of it.
        const sections = [...document.querySelectorAll<HTMLElement>('[data-planner-screen]')]
        sections.forEach((s, i) => {
          const top = (i - 1) * 800
          s.getBoundingClientRect = () =>
            ({
              top,
              bottom: top + 800,
              height: 800,
              left: 0,
              right: 0,
              width: 0,
              x: 0,
              y: top,
            }) as DOMRect
        })
        expect((await press('a')).defaultPrevented).toBe(true)
        expect(location.hash).toBe('#/new/cardio')
      } finally {
        history.replaceState(null, '', location.pathname)
      }
    })

    it('H and B go back and L goes forward, on every page (K105)', async () => {
      const back = vi.spyOn(history, 'back').mockImplementation(() => {})
      const forward = vi.spyOn(history, 'forward').mockImplementation(() => {})
      try {
        mountApp()
        await press('h')
        await press('B')
        await press('l')
        expect(back).toHaveBeenCalledTimes(2)
        expect(forward).toHaveBeenCalledOnce()
        // On Settings too, where the week's own keys don't reach.
        location.hash = '#/settings'
        window.dispatchEvent(new HashChangeEvent('hashchange'))
        await flushPromises()
        expect((await press('b')).defaultPrevented).toBe(true)
        expect(back).toHaveBeenCalledTimes(3)
        // Never while typing.
        const field = document.createElement('input')
        document.body.append(field)
        await press('h', {}, field)
        field.remove()
        expect(back).toHaveBeenCalledTimes(3)
      } finally {
        history.replaceState(null, '', location.pathname)
        back.mockRestore()
        forward.mockRestore()
      }
    })

    it('leaves a key alone in a field, with a modifier, repeating, or while a dialog is open', async () => {
      mountApp()
      const field = document.createElement('input')
      document.body.append(field)
      await press('e', {}, field)
      await press('e', { metaKey: true })
      await press('e', { ctrlKey: true })
      await press('e', { altKey: true })
      await press('e', { repeat: true })
      await press('e', { isComposing: true })
      const edit = document.createElement('div')
      edit.contentEditable = 'true'
      Object.defineProperty(edit, 'isContentEditable', { value: true })
      document.body.append(edit)
      await press('e', {}, edit)
      const taken = new KeyboardEvent('keydown', { key: 'e', cancelable: true })
      taken.preventDefault()
      window.dispatchEvent(taken)
      const dialog = document.createElement('div')
      dialog.setAttribute('role', 'dialog')
      document.body.append(dialog)
      await press('e')
      dialog.remove()
      await press('x') // no key of the week's
      expect(editing()).toBe(false)
      field.remove()
      edit.remove()
    })
  })

  it('has no strip along the top edge, and floats the bar only for focus (K79, K80)', () => {
    mountApp()
    expect(wrapper.find('div[aria-hidden="true"].fixed').exists()).toBe(false)
    expect(bar().classes()).toContain('-translate-y-[110%]')
    expect(bar().classes()).toContain('focus-within:translate-y-0')
  })

  it('turns Edit plan on with a long press, by mouse or finger, and off with another (K80)', async () => {
    mountApp()
    await hold(document.body, HOLD_MS - 1)
    expect(editing()).toBe(false)
    vi.advanceTimersByTime(1)
    await flushPromises()
    expect(editing()).toBe(true)
    expect(screens()).toBe(false)
    await release(document.body as unknown as Element)
    // A press is just a press in Edit plan; a finger held as long turns it off.
    pointer(document.body, 'pointerdown', finger)
    pointer(document.body, 'pointerup', finger)
    vi.advanceTimersByTime(HOLD_MS)
    await flushPromises()
    expect(editing()).toBe(true)
    await longPress(finger)
    expect(editing()).toBe(false)
    expect(screens()).toBe(true)
  })

  it('does not count a press let go, moved, cancelled or made with another button', async () => {
    mountApp()
    // Let go early.
    pointer(document.body, 'pointerdown')
    vi.advanceTimersByTime(HOLD_MS - 100)
    pointer(document.body, 'pointerup')
    vi.advanceTimersByTime(HOLD_MS)
    await flushPromises()
    expect(editing()).toBe(false)
    // Moved a little still counts; moved further does not (a scroll or a swipe).
    pointer(document.body, 'pointerdown', { x: 200, y: 300 })
    pointer(document.body, 'pointermove', { x: 206, y: 306 })
    pointer(document.body, 'pointermove', { x: 200, y: 312 })
    vi.advanceTimersByTime(HOLD_MS)
    await flushPromises()
    expect(editing()).toBe(false)
    // Cancelled by the browser, as a touch scroll does.
    pointer(document.body, 'pointerdown', finger)
    pointer(document.body, 'pointercancel', finger)
    vi.advanceTimersByTime(HOLD_MS)
    await flushPromises()
    expect(editing()).toBe(false)
    // A right click held.
    await hold(document.body, HOLD_MS, { button: 2 })
    expect(editing()).toBe(false)
    // Within the slop, it counts.
    pointer(document.body, 'pointerup')
    pointer(document.body, 'pointerdown', { x: 200, y: 300 })
    pointer(document.body, 'pointermove', { x: 206, y: 306 })
    vi.advanceTimersByTime(HOLD_MS)
    await flushPromises()
    expect(editing()).toBe(true)
  })

  it('turns Edit plan on with a mouse’s double-click on empty space, and off with another (K193)', async () => {
    mountApp()
    await doubleClick(document.body)
    expect(editing()).toBe(true)
    expect(editScreens()).toBe(true)
    // Text that is no control is empty space too: a tracker's heading.
    await doubleClick(wrapper.get('h2').element)
    expect(editing()).toBe(false)
    expect(screens()).toBe(true)
    // Not a word left selected by it.
    expect(window.getSelection()?.rangeCount ?? 0).toBe(0)
  })

  it('leaves a double-click on a control, a field or the bar alone, and a finger’s (K193)', async () => {
    mountApp()
    // A day cell: its two clicks did what two clicks do, and the double-click nothing more.
    const cell = dayCell().element
    for (let i = 0; i < 2; i++) {
      pointer(cell, 'pointerdown')
      await release(cell)
    }
    const afterTwoClicks = cell.outerHTML
    cell.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))
    await flushPromises()
    expect(cell.outerHTML).toBe(afterTwoClicks)
    expect(editing()).toBe(false)
    // A button in the bar.
    await doubleClick(wrapper.get('[data-testid="edit-plan-button"]').element)
    expect(editing()).toBe(false)
    // A finger's double-tap is the browser's.
    await doubleClick(document.body, finger)
    expect(editing()).toBe(false)
    // In Edit plan, a field (a tracker's name being renamed) keeps its double-click for words.
    await longPress()
    expect(editing()).toBe(true)
    await wrapper.get('[data-testid="add-exercise"]').trigger('dblclick')
    expect(editing()).toBe(true)
    const field = document.createElement('input')
    document.body.append(field)
    await doubleClick(field)
    field.remove()
    expect(editing()).toBe(true)
  })

  it('leaves a long press on a day cell to the cell, which steps its day back (K201)', async () => {
    mountApp()
    pointer(dayCell().element, 'pointerdown')
    await release(dayCell().element)
    pointer(dayCell().element, 'pointerdown')
    await release(dayCell().element)
    expect(dayCell().attributes('aria-label')).toContain('partly done')
    // Held: the cell steps back to great, and Edit plan stays off.
    await hold(dayCell().element, HOLD_MS)
    expect(editing()).toBe(false)
    await release(dayCell().element)
    expect(dayCell().attributes('aria-pressed')).toBe('true')
    expect(dayCell().attributes('aria-label')).not.toContain('partly done')
    expect(editing()).toBe(false)
  })

  it('leaves a long press on a day’s name to the name: Edit plan stays off (K223, F10)', async () => {
    mountApp()
    const name = () => wrapper.get('[data-slot="rest-day-button"]')
    for (const init of [{}, finger]) {
      await hold(name().element, HOLD_MS, init)
      expect(editing()).toBe(false)
      await release(name().element, init)
      expect(editing()).toBe(false)
    }
    // Each release is the name's own press: on, then off again.
    expect(name().attributes('aria-pressed')).toBe('false')
  })

  it('never presses the button held in Edit plan to leave it', async () => {
    mountApp()
    await longPress()
    // Hold Add exercise: Edit plan goes off, and the new item page never opens.
    const add = wrapper.get('[data-testid="add-exercise"]').element
    await hold(add, HOLD_MS)
    expect(editing()).toBe(false)
    // Leaving Edit plan takes the button away, so the release lands on what is under the
    // pointer now: the week. That click is swallowed too.
    expect(add.isConnected).toBe(false)
    const under = dayCell().element
    await release(under)
    expect(location.hash).not.toBe('#/new/exercise')
    expect(wrapper.find('[data-testid="new-item-page"]').exists()).toBe(false)
    expect(under.getAttribute('aria-pressed')).toBe('false')
  })

  it('swallows only the click that ends the long press, not a later one', async () => {
    mountApp()
    // A finger's long press may end with no click at all.
    await hold(document.body, HOLD_MS, finger)
    pointer(document.body, 'pointerup', finger)
    vi.advanceTimersByTime(1000)
    await flushPromises()
    // A click with no press first, as Enter on a focused button sends, still goes through.
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(editing()).toBe(false)
    await dayCell().trigger('click')
    expect(dayCell().attributes('aria-pressed')).toBe('true')
  })

  it('keeps the context menu from a finger’s long press, not from a mouse', async () => {
    mountApp()
    pointer(document.body, 'pointerdown', finger)
    const touchMenu = pointer(document.body, 'contextmenu', finger)
    expect(touchMenu.defaultPrevented).toBe(true)
    pointer(document.body, 'pointerup', finger)
    pointer(document.body, 'pointerdown', { button: 2 })
    const mouseMenu = pointer(document.body, 'contextmenu', { button: 2 })
    expect(mouseMenu.defaultPrevented).toBe(false)
    pointer(document.body, 'pointerup', { button: 2 })
    // Android sends the menu as the hold is reached, or after it: still kept back.
    await hold(document.body, HOLD_MS, finger)
    expect(editing()).toBe(true)
    expect(pointer(document.body, 'contextmenu', finger).defaultPrevented).toBe(true)
    pointer(document.body, 'pointerup', finger)
    // A pen's hold is a right click on Windows: its menu is kept back too.
    pointer(document.body, 'pointerdown', { pointerType: 'pen' })
    expect(pointer(document.body, 'contextmenu', { pointerType: 'pen' }).defaultPrevented).toBe(
      true,
    )
  })

  it('swallows no click once the window has lost the press, or a key was pressed', async () => {
    mountApp()
    // The window loses focus mid-hold, after the hold came: no pointerup arrives.
    await hold(document.body, HOLD_MS)
    window.dispatchEvent(new Event('blur'))
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(editing()).toBe(false)
    // A key pressed after a long press: its click goes through.
    await hold(document.body, HOLD_MS)
    expect(editing()).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(editing()).toBe(false)
  })

  it('follows the finger that started the hold, and never a second one', async () => {
    mountApp()
    const one = { pointerType: 'touch', pointerId: 1, isPrimary: true }
    const two = { pointerType: 'touch', pointerId: 2, isPrimary: false }
    // A second finger is never a hold of its own.
    await hold(document.body, HOLD_MS, two)
    expect(editing()).toBe(false)
    pointer(document.body, 'pointerup', two)
    // The first finger's hold ignores the second one moving and lifting.
    pointer(document.body, 'pointerdown', one)
    pointer(document.body, 'pointermove', { ...two, x: 400, y: 600 })
    pointer(document.body, 'pointerup', two)
    vi.advanceTimersByTime(HOLD_MS)
    await flushPromises()
    expect(editing()).toBe(true)
  })

  it('drops a hold when the page is hidden, and keeps it while the page shows', async () => {
    mountApp()
    const visibility = vi.spyOn(document, 'visibilityState', 'get')
    pointer(document.body, 'pointerdown')
    visibility.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    visibility.mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(HOLD_MS)
    await flushPromises()
    expect(editing()).toBe(false)
  })

  it('takes no press in a field, a popover, a dialog or the bar for a hold', async () => {
    mountApp()
    const field = document.createElement('input')
    const pop = document.createElement('div')
    pop.dataset.slot = 'popover-content'
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    document.body.append(field, pop, dialog)
    for (const el of [field, pop, dialog, bar().element]) {
      await hold(el, HOLD_MS)
      expect(editing()).toBe(false)
      pointer(el, 'pointerup')
    }
    // In Edit plan too: holding a field to select its text keeps Edit plan on.
    await longPress()
    await hold(field, HOLD_MS)
    expect(editing()).toBe(true)
    pointer(field, 'pointerup')
    field.remove()
    pop.remove()
    dialog.remove()
  })

  // Two handles: the week band's, upright, and the bar's own, pinned, for a phone on its side
  // (K233). CSS shows one; both open Edit plan.
  for (const [where, inBand] of [
    ['the week band’s', true],
    ['the pinned one', false],
  ] as const) {
    it(`opens Edit plan with ${where} handle, pressed or pulled down (K80, K233)`, async () => {
      mountApp()
      const handle = () =>
        wrapper
          .findAll('[data-slot="bar-handle"]')
          .find((h) => (h.element.closest('[data-slot="week-band"]') !== null) === inBand)!
      expect(handle().attributes('tabindex')).toBe('-1')
      expect(handle().attributes('aria-label')).toBe('Edit plan')
      await handle().trigger('click')
      expect(editing()).toBe(true)
      // Edit plan has no handle: the bar is in view.
      expect(wrapper.find('[data-slot="bar-handle"]').exists()).toBe(false)
      await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
      await press(handle().element, 'pointerdown', 0)
      await press(handle().element, 'pointermove', 6)
      expect(editing()).toBe(false)
      await press(handle().element, 'pointermove', 20)
      expect(editing()).toBe(true)
    })
  }

  it('keeps the bar out of sight in Edit plan on a short screen, brought down by the handle (K284)', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn<(q: string) => MediaQueryList>(
        (q) =>
          ({
            matches: q.includes('max-height: 540px'),
            addEventListener() {},
            removeEventListener() {},
          }) as unknown as MediaQueryList,
      ),
    )
    mountApp()
    const handle = () =>
      wrapper
        .findAll('[data-slot="bar-handle"]')
        .find((h) => h.element.closest('[data-slot="week-band"]') === null)!
    await handle().trigger('click')
    expect(editing()).toBe(true)
    expect(editScreens()).toBe(true)
    // Out of sight, the bar takes no room, and the handle stays to bring it down.
    expect(bar().classes()).toEqual(expect.arrayContaining(['fixed', '-translate-y-[110%]']))
    await flushPromises()
    expect(document.documentElement.style.getPropertyValue('--bar-height')).toBe('0px')
    expect(handle().attributes('aria-label')).toBe('Week and actions')
    expect(handle().attributes('aria-expanded')).toBe('false')
    await handle().trigger('click')
    expect(editing()).toBe(true)
    expect(handle().attributes('aria-expanded')).toBe('true')
    expect(bar().classes()).toEqual(expect.arrayContaining(['translate-y-0', 'shadow-overlay']))
    // A press in the bar keeps it down; one elsewhere puts it back.
    pointer(bar().element, 'pointerdown')
    await flushPromises()
    expect(handle().attributes('aria-expanded')).toBe('true')
    pointer(dayCell().element, 'pointerdown')
    await flushPromises()
    expect(handle().attributes('aria-expanded')).toBe('false')
    expect(bar().classes()).toContain('-translate-y-[110%]')
    // Escape puts it back before it leaves Edit plan.
    await handle().trigger('click')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(handle().attributes('aria-expanded')).toBe('false')
    expect(editing()).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(editing()).toBe(false)
    vi.unstubAllGlobals()
  })

  it('repeats the bar’s title at the end of the first tracker’s line, for the eye (K285)', async () => {
    mountApp()
    const pages = () => wrapper.findAll('[data-slot="section-page"]')
    expect(pages()).toHaveLength(1)
    const page = pages()[0]!
    expect(page.element.closest('[aria-labelledby="tracker-exercise-heading"]')).not.toBeNull()
    expect(page.attributes('aria-hidden')).toBe('true')
    expect(page.text()).toBe(wrapper.get('[data-testid="week-label"]').text())
    expect(page.classes()).toEqual(expect.arrayContaining(['hidden', 'short:block', 'title-1']))
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(pages()).toHaveLength(1)
    expect(pages()[0]!.text()).toBe(wrapper.get('[data-testid="week-label"]').text())
  })

  it('takes focus out of the floating bar on Escape, and leaves Escape alone in Edit plan', async () => {
    mountApp()
    const settings = wrapper.get('[data-testid="settings-button"]').element as HTMLElement
    settings.focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(document.activeElement).not.toBe(settings)
    // Escape with focus outside the bar leaves that focus alone; another key does nothing.
    ;(dayCell().element as HTMLElement).focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    expect(document.activeElement).toBe(dayCell().element)
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    const edit = wrapper.get('[data-testid="edit-plan-button"]').element as HTMLElement
    edit.focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(editing()).toBe(true)
  })

  it('sprints between the screens from the arrows, named for where they go (K42)', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn<(q: string) => MediaQueryList>(
        (q) =>
          ({
            matches: q.includes('reduce'),
            addEventListener() {},
            removeEventListener() {},
          }) as unknown as MediaQueryList,
      ),
    )
    mountApp()
    const scrollTo = vi.fn<(options: ScrollToOptions) => void>()
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo
    // Three screens a screen apart (K90): Exercises, Cardio, Food.
    const tops: Record<string, number> = { exercise: 0, cardio: 800, diet: 1600 }
    for (const [id, top] of Object.entries(tops)) {
      const screen = document.querySelector<HTMLElement>(
        `[aria-labelledby="tracker-${id}-heading"]`,
      )!
      screen.getBoundingClientRect = () => ({ top: top - window.scrollY }) as DOMRect
    }
    const arrows: [testid: string, label: string, to: number][] = [
      ['to-cardio', 'Go to Cardio', 800],
      ['to-diet', 'Go to Food', 1600],
      ['back-to-cardio', 'Back to Cardio', 800],
      ['back-to-exercise', 'Back to Strength', 0],
    ]
    for (const [testid, label, to] of arrows) {
      const arrow = wrapper.get(`[data-testid="${testid}"]`)
      expect(arrow.attributes('aria-label')).toBe(label)
      expect(arrow.text()).toBe('')
      await arrow.trigger('click')
      expect(scrollTo).toHaveBeenLastCalledWith({ top: to, behavior: 'auto' })
      Object.defineProperty(window, 'scrollY', { configurable: true, value: to })
    }
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
    vi.unstubAllGlobals()
  })
})

/**
 * The planner's screens (PlannerScreen and Header cards, K24–K27): the bar out of sight until the
 * edit toggle opens Edit plan, the ways on to Cardio and Food, and the ordinary sticky bar in Edit
 * plan, mounted in the real app.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import { signedIn } from '@/lib/__tests__/signedIn'
import { useTrackersStore } from '@/stores/trackers'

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
    // Add is the week's + (K318): none at a title line's end, none beside the way on, and none in
    // the bar.
    expect(wayOn.querySelector('[data-add]')).toBeNull()
    for (const id of ['exercise', 'cardio', 'diet']) {
      expect(wrapper.find(`[data-testid="add-${id}"]`).exists()).toBe(false)
      expect(wrapper.find(`[data-testid="delete-${id}"]`).exists()).toBe(false)
    }
    expect(wrapper.find('[data-slot="bar"] [data-testid^="bar-add-"]').exists()).toBe(false)
    expect(wrapper.find('[data-slot="bar"] [data-testid="bar-delete-exercise"]').exists()).toBe(
      true,
    )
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

  it('at phone width keeps Settings, Programmes, Ask and Profile, and hides Print and Full screen (K160)', async () => {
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
      // In their groups (K351): the pages', then the page's own.
      expect(shown).toEqual(['Programmes', 'Ask', 'Settings', 'Profile'])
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

    it('Ask has no key, even while it is offered (K346)', async () => {
      try {
        signedIn().ask = true
        const pinia = createPinia()
        setActivePinia(pinia)
        wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
        await flushPromises()
        expect(
          wrapper.get('[data-testid="ask-button"]').attributes('aria-keyshortcuts'),
        ).toBeUndefined()
        await press('a')
        expect(location.hash).not.toBe('#/ask')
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

    /** jsdom lays nothing out: the week band is drawn, as on a laptop, and `shown` is on show. */
    function bandOn(shown: 'exercise' | 'cardio' | 'diet'): void {
      const band = document.querySelector<HTMLElement>('[data-slot="week-band"]')!
      band.getBoundingClientRect = () => ({ height: 69, width: 1000 }) as DOMRect
      const order = ['exercise', 'cardio', 'diet']
      document.querySelectorAll<HTMLElement>('[data-planner-screen]').forEach((s, i) => {
        const top = (i - order.indexOf(shown)) * 800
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
    }

    it('A opens the new item page for the tracker on show, on the week (K346)', async () => {
      try {
        mountApp()
        await flushPromises()
        expect(editing()).toBe(false)
        const plus = wrapper.get('[data-testid="band-add-exercise"]')
        expect(plus.attributes('aria-keyshortcuts')).toBe('A')
        bandOn('exercise')
        expect((await press('a')).defaultPrevented).toBe(true)
        expect(location.hash).toBe('#/new/exercise')
      } finally {
        history.replaceState(null, '', location.pathname)
      }
    })

    it('A opens New food on a food tracker on show, on the week (K346)', async () => {
      try {
        mountApp()
        await flushPromises()
        bandOn('diet')
        window.dispatchEvent(new Event('resize'))
        await flushPromises()
        expect(wrapper.get('[data-slot="band-add"]').attributes('aria-label')).toMatch(/^Add food/)
        expect((await press('a')).defaultPrevented).toBe(true)
        expect(location.hash).toBe('#/new/diet')
      } finally {
        history.replaceState(null, '', location.pathname)
      }
    })

    it('A does nothing on a programme tracker on show, on the week (K346)', async () => {
      try {
        mountApp()
        await flushPromises()
        useTrackersStore().setProgrammes(['exercise'])
        bandOn('exercise')
        await flushPromises()
        expect(wrapper.find('[data-slot="band-add"]').exists()).toBe(false)
        expect((await press('a')).defaultPrevented).toBe(false)
        expect(location.hash).toBe('')
      } finally {
        history.replaceState(null, '', location.pathname)
      }
    })

    it('A on a short screen presses the Add of the screen showing most (K346, K284)', async () => {
      try {
        mountApp()
        await flushPromises()
        // The band is screen-reader-only there, a pixel across: laid out, but not in sight.
        const band = document.querySelector<HTMLElement>('[data-slot="week-band"]')!
        band.getBoundingClientRect = () => ({ height: 1, width: 1 }) as DOMRect
        const line = wrapper.get('[data-testid="line-add-cardio"]')
        expect(line.attributes('aria-keyshortcuts')).toBe('A')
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
        ;(line.element as HTMLElement).getClientRects = () =>
          [{ width: 44, height: 44 }] as unknown as DOMRectList
        expect((await press('a')).defaultPrevented).toBe(true)
        expect(location.hash).toBe('#/new/cardio')
      } finally {
        history.replaceState(null, '', location.pathname)
      }
    })

    it('A in Edit plan opens the new item page for the tracker on screen (K109)', async () => {
      try {
        mountApp()
        await press('e')
        expect(editing()).toBe(true)
        // (An empty tracker's own Add row, K338, is another, with no key of its own.)
        const adds = wrapper.findAll('[data-add]:not([data-slot="empty-add"])')
        // Each tracker's short screen icon (K284); the bar holds no Add (K318).
        expect(adds.map((b) => b.attributes('aria-keyshortcuts'))).toEqual(Array(3).fill('A'))
        expect(wrapper.find('[data-slot="bar"] [data-testid^="bar-add-"]').exists()).toBe(false)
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

    it('A in Edit plan opens the new item page for the tracker on show where the bar shows (K318)', async () => {
      try {
        mountApp()
        await press('e')
        // jsdom lays nothing out: the bar's Delete tracker has a box, as it does on a laptop.
        const bar = wrapper.get('[data-slot="bar"] [data-testid="bar-delete-exercise"]')
        ;(bar.element as HTMLElement).getClientRects = () =>
          [{ width: 84, height: 60 }] as unknown as DOMRectList
        // The screens are all out of the window, so a press of the screen's own Add finds none:
        // only the tracker on show can answer.
        const add = vi.fn<() => void>()
        document.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', add))
        expect((await press('a')).defaultPrevented).toBe(true)
        expect(add).not.toHaveBeenCalled()
        expect(location.hash).toBe('#/new/exercise')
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
        // On Programmes too, a page where the week's own keys don't reach. (Settings is a dialog
        // on a laptop now, K339, whose keys are its own.)
        location.hash = '#/programmes'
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

  it('has no strip along the top edge, and floats the bar only for keyboard focus (K79, K80, K359)', () => {
    mountApp()
    expect(wrapper.find('div[aria-hidden="true"].fixed').exists()).toBe(false)
    expect(bar().classes()).toContain('-translate-y-[110%]')
    expect(bar().classes()).toContain('has-[:focus-visible]:translate-y-0')
  })

  it('sets a long week a size smaller and measures again until it fits, where text narrows less than its size (K300)', () => {
    mountApp()
    const h1 = wrapper.get('[data-slot="week-band-title"]').element as HTMLElement
    const row = h1.parentElement!
    // Folded at 390px: 358px of row, 78px kept at the start and 34px at the end, so 246px of room.
    Object.defineProperty(row, 'clientWidth', { configurable: true, value: 358 })
    const real = window.getComputedStyle.bind(window)
    const ends: Record<string, string> = { '--band-ends-start': '78px', '--band-ends-end': '34px' }
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      if (el === row)
        return { display: 'grid', getPropertyValue: (n: string) => ends[n] ?? '' } as never
      if (el === h1) return { fontSize: h1.style.fontSize || '30px' } as never
      return real(el, pseudo)
    })
    // 315px at 30px, as Linux drew "22–28 September 2025" in CI, and 6px more than in proportion
    // once smaller: one scaling by room over width leaves it over the Work icon.
    const widthAt = (size: number) => (size >= 30 ? 315 : (315 * size) / 30 + 6)
    vi.spyOn(h1, 'getBoundingClientRect').mockImplementation(
      () => ({ width: widthAt(parseFloat(h1.style.fontSize || '30')) }) as DOMRect,
    )
    window.dispatchEvent(new Event('resize'))
    const size = parseFloat(h1.style.fontSize)
    expect(widthAt(size)).toBeLessThanOrEqual(246)
    expect(size).toBeGreaterThan(22)
  })

  /** The edit toggle (1A, 2A): the band's on the screens, the bar's in Edit plan. */
  const bandToggle = () => wrapper.get('[data-slot="week-band"] [data-slot="edit-toggle"]')
  const barToggle = () => bar().get('[data-slot="edit-toggle"]')
  /** A second: longer than any hold the app ever counted. */
  const SECOND = 1000

  it('opens Edit plan from the toggle at the band’s left end, and closes it from the bar’s, pressed (1A, 2A)', async () => {
    mountApp()
    const toggle = bandToggle()
    expect(toggle.element.tagName).toBe('BUTTON')
    expect(toggle.attributes('aria-label')).toBe('Edit plan')
    expect(toggle.attributes('aria-pressed')).toBe('false')
    expect(toggle.attributes('aria-keyshortcuts')).toBe('E')
    // An IconButton at the week's size (W7), the icon in ink-secondary; shown on the planner's
    // screens, not on a short screen (no band there) or on paper.
    expect(toggle.attributes('data-slot')).toBe('edit-toggle')
    expect(toggle.attributes('data-size')).toBe('week')
    expect(toggle.classes()).toContain('text-ink-secondary')
    // A gear (K337), the same in the band and the bar; Settings is sliders.
    expect(toggle.find('svg.lucide-settings').exists()).toBe(true)
    expect(toggle.find('svg.lucide-square-pen').exists()).toBe(false)
    expect(wrapper.get('[data-testid="settings-button"] svg').classes()).toContain(
      'lucide-sliders-horizontal',
    )
    const ends = toggle.element.parentElement!
    expect([...ends.classList]).toEqual(
      expect.arrayContaining(['full:flex', 'short:hidden', 'absolute']),
    )
    expect(ends.hasAttribute('data-noprint')).toBe(true)
    // At the left end: before the week's title, which stays centred.
    const title = wrapper.get('[data-slot="week-band-title"]').element
    expect(toggle.element.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    // The bar has none out of Edit plan.
    expect(bar().find('[data-slot="edit-toggle"]').exists()).toBe(false)

    await toggle.trigger('click')
    expect(editing()).toBe(true)
    expect(editScreens()).toBe(true)
    // No line along the window's top says so (K314): the bar does.
    expect(wrapper.find('[data-slot="edit-frame"]').exists()).toBe(false)
    // In Edit plan the band's goes, and the bar starts with it, pressed, but drawn as the band's
    // (K315): ink-secondary, ink on hover, no ink square.
    expect(wrapper.find('[data-slot="week-band"] [data-slot="edit-toggle"]').exists()).toBe(false)
    const pressed = barToggle()
    expect(pressed.attributes('aria-label')).toBe('Edit plan')
    expect(pressed.attributes('aria-pressed')).toBe('true')
    expect(pressed.attributes('aria-keyshortcuts')).toBe('E')
    expect(pressed.classes()).toEqual(
      expect.arrayContaining(['text-ink-secondary', 'hover:text-ink']),
    )
    expect(pressed.find('svg.lucide-settings').exists()).toBe(true)
    expect(pressed.classes().filter((c) => c.includes('aria-pressed'))).toEqual([])
    const nav = bar().get('nav[aria-label="Week"]').element
    expect(pressed.element.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    for (const action of bar().findAll('[data-slot="bar-action"]'))
      expect(
        pressed.element.compareDocumentPosition(action.element) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)

    await pressed.trigger('click')
    expect(editing()).toBe(false)
    expect(screens()).toBe(true)
    expect(bandToggle().attributes('aria-pressed')).toBe('false')
  })

  it('keeps focus on the toggle as it moves between the band and the bar', async () => {
    mountApp()
    ;(bandToggle().element as HTMLElement).focus()
    await bandToggle().trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(barToggle().element)
    await barToggle().trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(bandToggle().element)
  })

  it('opens nothing for a pointer held a second, by mouse or finger, on the screens or in Edit plan', async () => {
    mountApp()
    for (const init of [{}, finger]) {
      await hold(document.body, SECOND, init)
      expect(editing()).toBe(false)
      await release(document.body as unknown as Element, init)
      expect(editing()).toBe(false)
    }
    await bandToggle().trigger('click')
    for (const init of [{}, finger]) {
      await hold(document.body, SECOND, init)
      await release(document.body as unknown as Element, init)
      expect(editing()).toBe(true)
    }
  })

  it('opens nothing for a mouse’s double-click on empty space, on the screens or in Edit plan', async () => {
    mountApp()
    await doubleClick(document.body)
    expect(editing()).toBe(false)
    await doubleClick(wrapper.get('h2').element)
    expect(editing()).toBe(false)
    await bandToggle().trigger('click')
    await doubleClick(document.body)
    expect(editing()).toBe(true)
  })

  it('draws no handle, on the screens or in Edit plan, upright or on a short screen', async () => {
    mountApp()
    expect(wrapper.find('[data-slot="bar-handle"]').exists()).toBe(false)
    await bandToggle().trigger('click')
    expect(wrapper.find('[data-slot="bar-handle"]').exists()).toBe(false)
    wrapper.unmount()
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
    try {
      mountApp()
      expect(wrapper.find('[data-slot="bar-handle"]').exists()).toBe(false)
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }))
      await flushPromises()
      expect(editing()).toBe(true)
      expect(wrapper.find('[data-slot="bar-handle"]').exists()).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('leaves a long press on a day cell to the cell, which steps its day back (K201)', async () => {
    mountApp()
    pointer(dayCell().element, 'pointerdown')
    await release(dayCell().element)
    pointer(dayCell().element, 'pointerdown')
    await release(dayCell().element)
    expect(dayCell().attributes('aria-label')).toContain('partly done')
    // Held: the cell steps back to great, and Edit plan stays off.
    await hold(dayCell().element, SECOND)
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
      await hold(name().element, SECOND, init)
      expect(editing()).toBe(false)
      await release(name().element, init)
      expect(editing()).toBe(false)
    }
    // Each release is the name's own press: on, then off again.
    expect(name().attributes('aria-pressed')).toBe('false')
  })

  it('on a short screen starts every tracker’s title line with the toggle, and in Edit plan its week brings the bar down (K284)', async () => {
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
    try {
      mountApp()
      const sections = () => wrapper.findAll('section[data-planner-screen]')
      const lineToggle = (i: number) =>
        sections()[i]!.get('[data-slot="section-header"] [data-slot="edit-toggle"]')
      const weeks = () => wrapper.findAll('[data-slot="bar-pull"]')
      expect(sections()).toHaveLength(3)
      for (let i = 0; i < 3; i++) {
        const toggle = lineToggle(i)
        expect(toggle.attributes('aria-label')).toBe('Edit plan')
        expect(toggle.attributes('aria-pressed')).toBe('false')
        expect(toggle.attributes('aria-keyshortcuts')).toBe('E')
        // Only on a short screen, where there is no band; before the title.
        expect([...toggle.element.parentElement!.classList]).toEqual(
          expect.arrayContaining(['hidden', 'short:flex']),
        )
        const h2 = sections()[i]!.get('h2').element
        expect(toggle.element.compareDocumentPosition(h2) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
          Node.DOCUMENT_POSITION_FOLLOWING,
        )
      }
      // The view's week is no button.
      expect(weeks()).toHaveLength(0)

      // Cardio's toggle: Edit plan, pressed on every line, the bar out of sight taking no room.
      await lineToggle(1).trigger('click')
      expect(editing()).toBe(true)
      expect(editScreens()).toBe(true)
      for (let i = 0; i < 3; i++) {
        expect(lineToggle(i).attributes('aria-pressed')).toBe('true')
        // Drawn as in the view (K315).
        expect(lineToggle(i).classes()).toEqual(
          expect.arrayContaining(['text-ink-secondary', 'hover:text-ink']),
        )
        expect(
          lineToggle(i)
            .classes()
            .filter((c) => c.includes('aria-pressed')),
        ).toEqual([])
      }
      expect(bar().classes()).toEqual(expect.arrayContaining(['fixed', '-translate-y-[110%]']))
      await flushPromises()
      expect(document.documentElement.style.getPropertyValue('--bar-height')).toBe('0px')

      // Every tracker's line ends with the week, a button for the bar.
      const label = bar().get('[data-testid="week-label"]').text()
      const barId = bar().attributes('id')
      expect(barId).toBeTruthy()
      expect(weeks()).toHaveLength(3)
      for (const week of weeks()) {
        expect(week.element.tagName).toBe('BUTTON')
        expect(week.text()).toContain(label)
        expect(week.attributes('aria-expanded')).toBe('false')
        expect(week.attributes('aria-controls')).toBe(barId)
        expect(week.find('svg').exists()).toBe(true)
      }
      // The last tracker's brings it down.
      await weeks()[2]!.trigger('click')
      for (const week of weeks()) expect(week.attributes('aria-expanded')).toBe('true')
      expect(bar().classes()).toEqual(expect.arrayContaining(['translate-y-0', 'shadow-overlay']))
      // A press in the bar keeps it down; one elsewhere puts it back, and Edit plan stays.
      pointer(bar().element, 'pointerdown')
      await flushPromises()
      expect(weeks()[0]!.attributes('aria-expanded')).toBe('true')
      pointer(dayCell().element, 'pointerdown')
      await flushPromises()
      expect(weeks()[0]!.attributes('aria-expanded')).toBe('false')
      expect(bar().classes()).toContain('-translate-y-[110%]')
      expect(editing()).toBe(true)
      // The week pressed again puts it back too.
      await weeks()[0]!.trigger('click')
      expect(weeks()[0]!.attributes('aria-expanded')).toBe('true')
      await weeks()[0]!.trigger('click')
      expect(weeks()[0]!.attributes('aria-expanded')).toBe('false')
      // Escape puts it back before it leaves Edit plan.
      await weeks()[1]!.trigger('click')
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      await flushPromises()
      expect(weeks()[1]!.attributes('aria-expanded')).toBe('false')
      expect(editing()).toBe(true)
      // The line's pressed toggle leaves Edit plan.
      await lineToggle(0).trigger('click')
      expect(editing()).toBe(false)
      expect(weeks()).toHaveLength(0)
    } finally {
      vi.unstubAllGlobals()
    }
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
    // In Edit plan every tracker's line ends with the week, the bar's button (K284).
    await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
    expect(pages()).toHaveLength(3)
    for (const p of pages())
      expect(p.get('[data-slot="bar-pull"]').text()).toBe(
        wrapper.get('[data-testid="week-label"]').text(),
      )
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

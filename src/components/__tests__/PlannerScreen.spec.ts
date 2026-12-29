/**
 * The planner's screens (PlannerScreen and Header cards, K24–K27): the bar out of sight until the
 * sidebar's Edit plan opens it, the ways on to Cardio and Food, and the ordinary sticky bar in Edit
 * plan, mounted in the real app.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import { signedIn } from '@/lib/__tests__/signedIn'
import { usePlannerStore } from '@/stores/planner'
import { useSessionStore } from '@/stores/session'
import { useTrackersStore } from '@/stores/trackers'
import { TRACKER_SCREENS, showScreen, startOnTracker } from '@/lib/__tests__/showScreen'
import { openSidebar, pickInSidebar, sidebarItem } from '@/lib/__tests__/sidebarKit'

const NOW = new Date(2026, 9, 23, 18, 0)

let wrapper: VueWrapper

function mountApp(): VueWrapper {
  signedIn()
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  startOnTracker()
  return wrapper
}

const bar = () => wrapper.get('[data-slot="bar"]')
const finger = { pointerType: 'touch' }
/** Edit plan is on: the bar ends with "Save" (K82), and is the sticky one in the page (K27). */
const editing = () => wrapper.get('[data-testid="edit-plan-button"]').text() === 'Save'
const screens = () => document.documentElement.classList.contains('planner-screens')
const editScreens = () => document.documentElement.classList.contains('edit-screens')
/** The first day cell of the week, a button that toggles its mark on click. */
const dayCell = () => wrapper.get('[role="grid"] [data-slot="day-mark-button"]')
/** Edit plan on, from the sidebar's item (K369). */
const enterEditPlan = () => pickInSidebar('sidebar-edit-plan')
/** The open sidebar closed by its Close. */
async function closeSidebar(): Promise<void> {
  document.querySelector<HTMLElement>('[data-testid="sidebar-close"]')!.click()
  await flushPromises()
}
/** The week as the h1 says it (K373): the band's title is for a screen reader only. */
const weekLabel = () => wrapper.get('[data-slot="week-band-title"]').text()
/** A short screen (a phone on its side, K284), where the matchMedia `also` lists are true too. */
function stubShort(also: string[] = []): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn<(q: string) => MediaQueryList>(
      (q) =>
        ({
          matches: q.includes('max-height: 540px') || also.some((a) => q.includes(a)),
          addEventListener() {},
          removeEventListener() {},
        }) as unknown as MediaQueryList,
    ),
  )
}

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
    // jsdom has no full screen: its `fullscreenElement` is undefined, which the app reads as on.
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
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
    await enterEditPlan()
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
    // The way on shows in Edit plan, and keeps to the screen's foot (K114); the way back is for a
    // short screen's line only (K374).
    for (const id of ['to-cardio', 'to-diet']) {
      expect(wrapper.get(`[data-testid="${id}"]`).classes()).toContain('edit:inline-flex')
    }
    for (const id of ['back-to-exercise', 'back-to-cardio'])
      expect(wrapper.find(`[data-testid="${id}"]`).exists()).toBe(false)
    const wayOn = wrapper.get('[data-testid="to-cardio"]').element.parentElement!
    expect(wayOn.className).toContain('edit:mt-auto')
    // Add and Delete tracker are the sidebar's (K369): none at a title line's end, none beside the
    // way on, and none in the bar.
    expect(wayOn.querySelector('[data-add]')).toBeNull()
    for (const id of ['exercise', 'cardio', 'diet']) {
      expect(wrapper.find(`[data-testid="add-${id}"]`).exists()).toBe(false)
      expect(wrapper.find(`[data-testid="delete-${id}"]`).exists()).toBe(false)
    }
    expect(wrapper.find('[data-slot="bar"] [data-testid^="bar-add-"]').exists()).toBe(false)
    expect(wrapper.find('[data-slot="bar"] [data-testid^="bar-delete-"]').exists()).toBe(false)
    await openSidebar()
    expect(sidebarItem('sidebar-delete-exercise')).not.toBeNull()
    await closeSidebar()
    await wrapper.get('[data-testid="bar-done"]').trigger('click')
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
    // Another week on screen: "View current week" follows the next-week arrow, in the week's nav (K130).
    await wrapper.get('button[aria-label="Next week"]').trigger('click')
    const nav = bar().get('nav[aria-label="Week"]')
    expect(nav.element.lastElementChild!.textContent).toBe('View current week')
  })

  it('has no Edit plan or Save action on the week: the keyboard’s hidden button goes in and out (K82, K91)', async () => {
    mountApp()
    expect(bar().find('[data-slot="bar-action"]').exists()).toBe(false)
    expect(bar().find('[data-testid="bar-done"]').exists()).toBe(false)
    // The keyboard's way in and out: after "Skip to today", out of sight until focused.
    const hidden = wrapper.get('[data-testid="edit-plan-button"]')
    expect(hidden.element.tagName).toBe('BUTTON')
    expect(hidden.classes()).toEqual(expect.arrayContaining(['sr-only', 'focus:not-sr-only']))
    expect(hidden.attributes('aria-keyshortcuts')).toBe('E')
    expect(hidden.element.previousElementSibling?.getAttribute('data-testid')).toBe('skip-to-today')
    await hidden.trigger('click')
    expect(editing()).toBe(true)
    // Edit plan's own Save is the bar's green one (K371).
    expect(bar().find('[data-testid="bar-done"]').exists()).toBe(true)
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

    it('S opens Settings, and each sidebar item names its key', async () => {
      mountApp()
      await openSidebar()
      const keys = [
        'sidebar-add',
        'sidebar-edit-plan',
        'sidebar-programmes',
        'sidebar-settings',
        'sidebar-print',
      ].map((id) => [id, sidebarItem(id)!.getAttribute('aria-keyshortcuts') ?? undefined])
      expect(keys).toEqual([
        ['sidebar-add', 'A'],
        ['sidebar-edit-plan', 'E'],
        ['sidebar-programmes', 'P'],
        ['sidebar-settings', 'S'],
        ['sidebar-print', undefined],
      ])
      expect(
        sidebarItem('sidebar-settings')!.querySelector('svg')!.getAttribute('class'),
      ).toContain('lucide-sliders-horizontal')
      await closeSidebar()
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

    it('C opens Ask while it is offered, and does nothing while it isn’t (K383)', async () => {
      try {
        signedIn().ask = true
        const pinia = createPinia()
        setActivePinia(pinia)
        wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
        await flushPromises()
        await openSidebar()
        expect(sidebarItem('sidebar-ask')!.getAttribute('aria-keyshortcuts')).toBe('C')
        await closeSidebar()
        useSessionStore().ask = false
        await press('c')
        expect(location.hash).not.toBe('#/ask')
        useSessionStore().ask = true
        await press('c')
        expect(location.hash).toBe('#/ask')
      } finally {
        history.replaceState(null, '', location.pathname)
      }
    })

    it('← and → go to the previous and the next week, on the week and in Edit plan (K133)', async () => {
      mountApp()
      const label = weekLabel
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
      document.querySelectorAll<HTMLElement>('[data-planner-screen]').forEach((s) => {
        const top = (order.indexOf(s.dataset.tracker!) - order.indexOf(shown)) * 800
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
        await openSidebar()
        expect(sidebarItem('sidebar-add')!.getAttribute('aria-keyshortcuts')).toBe('A')
        await closeSidebar()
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
        await openSidebar()
        expect(sidebarItem('sidebar-add')!.textContent).toContain('Add food')
        await closeSidebar()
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
        await openSidebar()
        expect(sidebarItem('sidebar-add')).toBeNull()
        await closeSidebar()
        expect((await press('a')).defaultPrevented).toBe(false)
        expect(location.hash).toBe('')
      } finally {
        history.replaceState(null, '', location.pathname)
      }
    })

    it('A on a short screen adds to the screen showing most (K346, K284)', async () => {
      stubShort()
      try {
        mountApp()
        await flushPromises()
        // Cardio's screen is in the window, the others out of it.
        showScreen('cardio')
        expect((await press('a')).defaultPrevented).toBe(true)
        expect(location.hash).toBe('#/new/cardio')
      } finally {
        history.replaceState(null, '', location.pathname)
        vi.unstubAllGlobals()
      }
    })

    it('A in Edit plan opens the new item page for the tracker on screen (K109)', async () => {
      try {
        mountApp()
        await press('e')
        expect(editing()).toBe(true)
        // The bar holds no Add: the sidebar's is the one (K318, K369).
        expect(wrapper.find('[data-slot="bar"] [data-testid^="bar-add-"]').exists()).toBe(false)
        // jsdom lays nothing out: put Cardio's screen in the window and the others out of it.
        showScreen('cardio')
        expect((await press('a')).defaultPrevented).toBe(true)
        expect(location.hash).toBe('#/new/cardio')
      } finally {
        history.replaceState(null, '', location.pathname)
      }
    })

    it('A in Edit plan opens the new item page for the first tracker while no screen is in the window (K318)', async () => {
      try {
        mountApp()
        await press('e')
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

    it('B goes back (K105) and L opens Labs (K396), on every page', async () => {
      const back = vi.spyOn(history, 'back').mockImplementation(() => {})
      try {
        mountApp()
        await press('B')
        expect(back).toHaveBeenCalledTimes(1)
        // On Programmes too, a page where the week's own keys don't reach. (Settings is a dialog
        // on a laptop now, K339, whose keys are its own.)
        location.hash = '#/programmes'
        window.dispatchEvent(new HashChangeEvent('hashchange'))
        await flushPromises()
        expect((await press('b')).defaultPrevented).toBe(true)
        expect(back).toHaveBeenCalledTimes(2)
        expect((await press('l')).defaultPrevented).toBe(true)
        expect(location.hash).toBe('#/settings/labs')
        // Never while typing.
        const field = document.createElement('input')
        document.body.append(field)
        await press('b', {}, field)
        field.remove()
        expect(back).toHaveBeenCalledTimes(2)
      } finally {
        history.replaceState(null, '', location.pathname)
        back.mockRestore()
      }
    })

    /** Another page, by its address. */
    async function goTo(hash: string): Promise<void> {
      location.hash = hash
      window.dispatchEvent(new HashChangeEvent('hashchange'))
      await flushPromises()
    }

    it('H goes to Today from another page, and out of Edit plan (K399, K432)', async () => {
      try {
        mountApp()
        await goTo('#/programmes')
        expect((await press('h')).defaultPrevented).toBe(true)
        // The week, at its own address: #/home is never left in it.
        await vi.waitFor(() => expect(location.hash).toBe('#/'))
        await flushPromises()
        expect(document.querySelector('[data-testid="today-screen"]')).not.toBeNull()
        expect(wrapper.get('[data-testid="band-name"]').text()).toBe('Today')
        await press('e')
        expect(editing()).toBe(true)
        await press('h')
        await flushPromises()
        expect(editing()).toBe(false)
      } finally {
        history.replaceState(null, '', location.pathname)
      }
    })

    it('M opens the sidebar on another page, with its own item marked and nothing of a tracker’s (K398)', async () => {
      try {
        mountApp()
        await goTo('#/programmes')
        expect((await press('m')).defaultPrevented).toBe(true)
        await flushPromises()
        const items = [
          ...document.querySelectorAll<HTMLElement>(
            '[data-slot="sidebar"] [data-slot="sidebar-item"]',
          ),
        ]
        const ids = items.map((i) => i.dataset.testid)
        expect(ids[0]).toBe('sidebar-home')
        expect(ids).toEqual(
          expect.arrayContaining([
            'sidebar-new-tracker',
            'sidebar-programmes',
            'sidebar-settings',
            'sidebar-profile',
          ]),
        )
        for (const own of ['sidebar-add', 'sidebar-edit-plan', 'sidebar-progress', 'sidebar-print'])
          expect(ids).not.toContain(own)
        expect(
          items
            .filter((i) => i.getAttribute('aria-current') === 'page')
            .map((i) => i.dataset.testid),
        ).toEqual(['sidebar-programmes'])
        items[0]!.click()
        await vi.waitFor(() => expect(location.hash).toBe('#/'))
      } finally {
        history.replaceState(null, '', location.pathname)
      }
    })

    it('T and S work on another page, and the week’s own keys do nothing there (K399)', async () => {
      try {
        mountApp()
        await goTo('#/programmes')
        const taken: string[] = []
        for (const key of ['a', 'e', 'd', 'f', 'ArrowLeft'])
          if ((await press(key)).defaultPrevented) taken.push(key)
        expect(taken).toEqual([])
        expect(location.hash).toBe('#/programmes')
        expect((await press('t')).defaultPrevented).toBe(true)
        expect(location.hash).toBe('#/new-tracker')
        await goTo('#/programmes')
        expect((await press('s')).defaultPrevented).toBe(true)
        expect(location.hash).toMatch(/^#\/settings/)
      } finally {
        history.replaceState(null, '', location.pathname)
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

  /** Menu (K369): the band's on the screens, the bar's in Edit plan. */
  const bandMenu = () => wrapper.get('[data-slot="week-band"] [data-slot="sidebar-toggle"]')
  const barMenu = () => bar().get('[data-slot="sidebar-toggle"]')
  /** A second: longer than any hold the app ever counted. */
  const SECOND = 1000

  it('opens Edit plan from the sidebar Menu opens at the band’s left end, and closes it from the bar’s Save (K369, K371)', async () => {
    mountApp()
    const menu = bandMenu()
    expect(menu.element.tagName).toBe('BUTTON')
    expect(menu.attributes('aria-label')).toBe('Menu')
    expect(menu.attributes('data-testid')).toBe('band-sidebar-toggle')
    expect(menu.attributes('aria-haspopup')).toBe('dialog')
    expect(menu.attributes('aria-expanded')).toBe('false')
    expect(menu.attributes('aria-keyshortcuts')).toBe('M Q')
    // An IconButton at the week's size (W7), the icon in ink-secondary; shown on the planner's
    // screens, not on a short screen (no band there) or on paper.
    expect(menu.attributes('data-size')).toBe('week')
    expect(menu.classes()).toContain('text-ink-secondary')
    expect(menu.find('svg.lucide-menu').exists()).toBe(true)
    const start = menu.element.parentElement!
    expect(start.getAttribute('data-slot')).toBe('band-start')
    expect([...start.classList]).toEqual(expect.arrayContaining(['full:flex']))
    expect(start.hasAttribute('data-noprint')).toBe(true)
    // At the left end: before the name, which stays centred.
    const name = wrapper.get('[data-testid="band-name"]').element
    expect(menu.element.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    // The bar has none out of Edit plan, and no gear.
    expect(bar().find('[data-slot="sidebar-toggle"]').exists()).toBe(false)
    expect(wrapper.find('[data-slot="edit-toggle"]').exists()).toBe(false)

    await openSidebar()
    expect(menu.attributes('aria-expanded')).toBe('true')
    expect(sidebarItem('sidebar-edit-plan')!.textContent).toContain('Edit plan')
    sidebarItem('sidebar-edit-plan')!.click()
    await flushPromises()
    expect(editing()).toBe(true)
    expect(editScreens()).toBe(true)
    // No line along the window's top says so (K314): the bar does.
    expect(wrapper.find('[data-slot="edit-frame"]').exists()).toBe(false)
    // In Edit plan the band's Menu goes, and the bar starts with its own, then the name as its
    // field, then the green Done.
    expect(wrapper.find('[data-slot="week-band"] [data-slot="sidebar-toggle"]').exists()).toBe(
      false,
    )
    expect(barMenu().attributes('data-testid')).toBe('bar-sidebar-toggle')
    expect(barMenu().classes()).toEqual(
      expect.arrayContaining(['text-ink-secondary', 'hover:text-ink']),
    )
    const field = bar().get('[data-slot="title-field"]').element
    const done = bar().get('[data-testid="bar-done"]')
    const follows = (a: Element, b: Element) =>
      (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) ===
      Node.DOCUMENT_POSITION_FOLLOWING
    expect(follows(barMenu().element, field)).toBe(true)
    expect(follows(field, done.element)).toBe(true)
    expect(done.attributes('aria-label')).toBe('Save, leave Edit plan')
    expect(done.attributes('data-variant')).toBe('save')
    expect(done.attributes('aria-keyshortcuts')).toBe('E')
    // The sidebar's item now finishes it (K369).
    await openSidebar()
    expect(sidebarItem('sidebar-edit-plan')!.textContent).toContain('Finish editing')
    await closeSidebar()

    await done.trigger('click')
    expect(editing()).toBe(false)
    expect(screens()).toBe(true)
    expect(bandMenu().attributes('aria-expanded')).toBe('false')
  })

  it('keeps focus on Menu as it moves between the band and the bar', async () => {
    // jsdom lays nothing out: Menu has a box, as it does where it is drawn. A tracker's line has
    // its own on a short screen only.
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockImplementation(function (
      this: HTMLElement,
    ) {
      return (this.matches('[data-slot="sidebar-toggle"]:not([data-place="line"])')
        ? [{ width: 44, height: 44 }]
        : []) as unknown as DOMRectList
    })
    mountApp()
    ;(bandMenu().element as HTMLElement).focus()
    await enterEditPlan()
    expect(document.activeElement).toBe(barMenu().element)
    ;(barMenu().element as HTMLElement).focus()
    await enterEditPlan()
    expect(document.activeElement).toBe(bandMenu().element)
  })

  it('opens nothing for a pointer held a second, by mouse or finger, on the screens or in Edit plan', async () => {
    mountApp()
    for (const init of [{}, finger]) {
      await hold(document.body, SECOND, init)
      expect(editing()).toBe(false)
      await release(document.body as unknown as Element, init)
      expect(editing()).toBe(false)
    }
    await enterEditPlan()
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
    await enterEditPlan()
    await doubleClick(document.body)
    expect(editing()).toBe(true)
  })

  it('draws no handle, on the screens or in Edit plan, upright or on a short screen', async () => {
    mountApp()
    expect(wrapper.find('[data-slot="bar-handle"]').exists()).toBe(false)
    await enterEditPlan()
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

  it('on a short screen starts every tracker’s title line with Menu, and in Edit plan its week brings the bar down (K284, K374)', async () => {
    stubShort()
    try {
      mountApp()
      const sections = () => wrapper.findAll(TRACKER_SCREENS)
      const lineMenu = (i: number) =>
        sections()[i]!.get('[data-slot="section-header"] [data-slot="sidebar-toggle"]')
      const weeks = () => wrapper.findAll('[data-slot="bar-pull"]')
      const dones = () => wrapper.findAll('[data-slot="line-done"]')
      expect(sections()).toHaveLength(3)
      for (let i = 0; i < 3; i++) {
        const menu = lineMenu(i)
        expect(menu.attributes('aria-label')).toBe('Menu')
        expect(menu.attributes('data-testid')).toBe(
          `line-sidebar-toggle-${sections()[i]!.attributes('data-tracker')}`,
        )
        expect(menu.attributes('aria-keyshortcuts')).toBe('M Q')
        // Only on a short screen, where there is no band; before the title.
        expect([...menu.element.parentElement!.classList]).toEqual(
          expect.arrayContaining(['hidden', 'short:flex']),
        )
        const h2 = sections()[i]!.get('h2').element
        expect(menu.element.compareDocumentPosition(h2) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
          Node.DOCUMENT_POSITION_FOLLOWING,
        )
      }
      // The line has no Edit plan, Add or Work of its own: they are the sidebar's (K374).
      for (const gone of ['edit-toggle', 'line-add', 'line-work', 'add-icon', 'more'])
        expect(wrapper.find(`[data-testid^="${gone}-"]`).exists()).toBe(false)
      // The view's week is no button, and there is no Done.
      expect(weeks()).toHaveLength(0)
      expect(dones()).toHaveLength(0)

      // Cardio's Menu opens the sidebar for Cardio, whose Edit plan turns it on for every line.
      await lineMenu(1).trigger('click')
      await flushPromises()
      expect(sidebarItem('sidebar-delete-cardio')).not.toBeNull()
      sidebarItem('sidebar-edit-plan')!.click()
      await flushPromises()
      expect(editing()).toBe(true)
      expect(editScreens()).toBe(true)
      // Menu stays on every line; the bar is out of sight, taking no room.
      for (let i = 0; i < 3; i++) expect(lineMenu(i).attributes('aria-label')).toBe('Menu')
      expect(bar().classes()).toEqual(expect.arrayContaining(['fixed', '-translate-y-[110%]']))
      await flushPromises()
      expect(document.documentElement.style.getPropertyValue('--bar-height')).toBe('0px')

      // Every tracker's line ends with the week, a button for the bar, then the green Save.
      const label = bar().get('[data-testid="week-label"]').text()
      const barId = bar().attributes('id')
      expect(barId).toBeTruthy()
      expect(weeks()).toHaveLength(3)
      expect(dones()).toHaveLength(3)
      for (const week of weeks()) {
        expect(week.element.tagName).toBe('BUTTON')
        expect(week.text()).toContain(label)
        expect(week.attributes('aria-expanded')).toBe('false')
        expect(week.attributes('aria-controls')).toBe(barId)
        expect(week.find('svg').exists()).toBe(true)
      }
      for (const done of dones()) {
        expect(done.attributes('aria-label')).toBe('Save, leave Edit plan')
        expect(done.attributes('data-variant')).toBe('save')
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
      // The line's Save leaves Edit plan.
      await dones()[0]!.trigger('click')
      expect(editing()).toBe(false)
      expect(weeks()).toHaveLength(0)
      expect(dones()).toHaveLength(0)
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
      expect(p.get('[data-slot="bar-pull"]').text()).toBe(usePlannerStore().barLabel)
  })

  it('takes focus out of the floating bar on Escape, and leaves Escape alone in Edit plan', async () => {
    mountApp()
    const previous = bar().get('button[aria-label="Previous week"]').element as HTMLElement
    previous.focus()
    expect(document.activeElement).toBe(previous)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(document.activeElement).not.toBe(previous)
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
    // The way back is on a short screen's lines only (K374); reduced motion keeps the sprint plain.
    stubShort(['reduce'])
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

/**
 * The tracker's name as the title (K350, mockup 261219-name-title), everyone's header since K373,
 * mounted in the real app: the band names the tracker on show, centred, with the week its h1 for a
 * screen reader; Menu alone at its start (K368), which opens the sidebar with every action (K369);
 * the screen's title line goes; Edit plan's bar is the band's line with Menu, the name as its
 * field, centred in the gap, and the green Done (K370, K371); the daily target in the grid's
 * corner on a laptop; the bar and the page don't move. A short screen (a phone on its side, K374,
 * mockup 261222-landscape-sidebar) keeps each tracker's title line with Menu alone at its start,
 * and Save at its end in Edit plan. jsdom lays nothing out, so the name's fitting (fitBandName)
 * and its slide (nameSlide) are checked on stand-in elements.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import { usePlannerStore } from '@/stores/planner'
import { useSessionStore } from '@/stores/session'
import { useTrackersStore } from '@/stores/trackers'
import { fitBandName } from '@/composables/bandName'
import { playEditBarMotion } from '@/lib/editBarMotion'
import { showScreen, startOnTracker } from '@/lib/__tests__/showScreen'
import { typeTitle } from '@/components/ui/__tests__/notesKit'
import type { FakeApi } from '@/lib/__tests__/fakeApi'
import { USER, emptyState, signedIn } from '@/lib/__tests__/signedIn'

// Friday 23 Oct 2026: the visible week is Mon 19 – Sun 25.
const NOW = new Date(2026, 9, 23, 18, 0)
const FOLDED = 'screen and (orientation: portrait) and (width < 1000px), screen and (width < 760px)'
const SHORT = '(orientation: landscape) and (max-height: 540px)'

let wrapper: VueWrapper
let api: FakeApi

/** The media queries that match, for useMediaQuery (jsdom has no matchMedia of its own). */
function screenIs(...matching: string[]): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matching.includes(query),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }))
}

/** Mounts the app signed in as alice, with Ask answering when `ask`. */
async function mountApp(ask = false): Promise<VueWrapper> {
  api = signedIn(emptyState())
  api.ask = ask
  api.stall('GET', '/state') // the cache is the account here
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  startOnTracker()
  await flushPromises()
  return wrapper
}

async function editPlan(): Promise<void> {
  await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
  await flushPromises()
}

const band = () => wrapper.get('[data-slot="week-band"]')
const bar = () => wrapper.get('[data-slot="bar"]')
const has = (testid: string) => wrapper.find(`[data-testid="${testid}"]`).exists()
/** Opens the sidebar from the Menu at `place`, and gives its groups: each heading, then its items. */
async function openSidebar(place: string): Promise<[string, string[]][]> {
  // `band` or `bar`, or a short screen's line Menu by its whole test id.
  const testid = place.includes('sidebar-toggle') ? place : `${place}-sidebar-toggle`
  await wrapper.get(`[data-testid="${testid}"]`).trigger('click')
  await flushPromises()
  return [...document.querySelectorAll('[data-slot="sidebar"] [data-slot="sidebar-group"]')].map(
    (g) => [
      // A group with no heading on screen is named by its list alone (the foot's, K372).
      g.querySelector('[data-slot="sidebar-heading"]')?.textContent?.trim() ??
        `(${g.querySelector('ul')!.getAttribute('aria-label')})`,
      [...g.querySelectorAll('[data-slot="sidebar-item"]')].map(
        (i) => i.firstElementChild?.nextElementSibling?.textContent?.trim() ?? '',
      ),
    ],
  )
}
/** The sidebar's item with this test id. */
function item(testid: string): HTMLElement {
  return document.querySelector<HTMLElement>(`[data-slot="sidebar"] [data-testid="${testid}"]`)!
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
})

afterEach(() => {
  wrapper?.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  history.replaceState(null, '', '/')
})

describe('The dots under the name (K443)', () => {
  const MOUSE = '(hover: hover) and (pointer: fine)'
  const dots = () => wrapper.findAll('[data-slot="position-dot"]')
  const place = () => wrapper.get('[data-slot="position-dots"]').attributes('data-direction')

  it('has Today and each tracker in order, and fills the one the band names', async () => {
    screenIs(MOUSE)
    await mountApp()
    expect(dots().map((d) => d.attributes('aria-label'))).toEqual([
      'Today',
      'Strength',
      'Cardio',
      'Food',
    ])
    expect(place()).toBe('row')
    const on = () => band().get('[data-slot="position-dot"][aria-current]').attributes('aria-label')
    expect(on()).toBe('Strength')
    showScreen('cardio')
    await flushPromises()
    expect(on()).toBe('Cardio')
  })

  it('only shows the position without a mouse, and down the margin when folded', async () => {
    screenIs()
    await mountApp()
    expect(place()).toBe('row')
    expect(dots().some((d) => d.element.tagName === 'BUTTON')).toBe(false)
    wrapper.unmount()
    screenIs(MOUSE, FOLDED)
    await mountApp()
    expect(place()).toBe('column')
    expect(dots().some((d) => d.element.tagName === 'BUTTON')).toBe(false)
  })

  it('goes in Edit plan and on a short screen', async () => {
    screenIs(MOUSE)
    await mountApp()
    await editPlan()
    expect(dots()).toHaveLength(0)
    wrapper.unmount()
    screenIs(MOUSE, SHORT)
    await mountApp()
    expect(dots()).toHaveLength(0)
  })
})

describe('The band names the tracker on show (K350, K373)', () => {
  it('names the tracker on show, after Menu in the markup, and keeps the week as its h1 for a screen reader', async () => {
    await mountApp()
    expect(band().attributes('data-name-title')).toBeDefined()
    const name = wrapper.get('[data-testid="band-name"]')
    expect(name.text()).toBe('Strength')
    expect(name.attributes('title')).toBe('Strength')
    expect(name.element.tagName).not.toMatch(/^H\d$/)
    const h1 = band().get('h1')
    expect(h1.attributes('data-slot')).toBe('week-band-title')
    expect(h1.classes()).toContain('sr-only')
    expect(h1.text()).toBe(usePlannerStore().label)
    // The name comes after Menu, alone at the start (K368), in the markup as on screen.
    const start = band().get('[data-slot="band-start"]').element
    expect(start.querySelector('[data-testid="band-edit-toggle"]')).toBeNull()
    expect(start.querySelector('[data-testid="band-add-exercise"]')).toBeNull()
    expect(start.querySelector('[data-testid="band-sidebar-toggle"]')).not.toBeNull()
    expect(start.compareDocumentPosition(name.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    showScreen('cardio')
    await flushPromises()
    expect(wrapper.get('[data-testid="band-name"]').text()).toBe('Cardio')
  })

  it('centres the name between equal ends, nothing at the right one, View current week after the name', async () => {
    await mountApp()
    // Work and Edit went to the sidebar (K368, K369): the band's end holds nothing.
    expect(band().find('[data-slot="band-end"]').exists()).toBe(false)
    expect(has('work-link-exercise')).toBe(false)
    expect(has('band-edit-toggle')).toBe(false)
    // Three columns, the ends sharing the room equally, the empty end as wide as Menu's
    // (--band-side), so the name is centred (K350 amended, K365).
    expect(band().classes()).toEqual(
      expect.arrayContaining([
        'full:grid',
        'full:grid-cols-[minmax(var(--band-start-w,0px),1fr)_auto_minmax(var(--band-side),1fr)]',
      ]),
    )
    expect(band().get('[data-slot="band-title"]').classes()).toContain('justify-center')
    expect(has('band-this-week-button')).toBe(false)
    await wrapper.get('button[aria-label="Next week"]').trigger('click')
    const link = wrapper.get('[data-testid="band-this-week-button"]')
    expect(link.element.closest('[data-slot="band-title"]')).not.toBeNull()
    expect(link.text()).toBe('View current week')
  })

  it('has Edit programme on a programme tracker, and no Add until its run is known (K511, K512)', async () => {
    await mountApp()
    useTrackersStore().setProgrammes(['exercise'])
    await flushPromises()
    const groups = await openSidebar('band')
    expect(groups[0]).toEqual(['Strength', ['Edit programme']])
  })
})

describe('The screen’s title line goes but on a short screen (K350, K374)', () => {
  it('keeps its h2 for a screen reader, with no title field, and no arrow back', async () => {
    await mountApp()
    const line = () => wrapper.get('section[data-tracker="cardio"] [data-slot="section-header"]')
    expect(line().classes()).toEqual(expect.arrayContaining(['full:sr-only', 'edit:sr-only']))
    expect(line().get('h2').text()).toBe('Cardio')
    await editPlan()
    expect(line().find('[data-slot="title-field"]').exists()).toBe(false)
    expect(line().get('h2').text()).toBe('Cardio')
  })

  it('puts Edit plan’s daily target in the grid’s corner on a laptop, the corner still the column’s', async () => {
    await mountApp()
    await editPlan()
    const corner = wrapper.get('[data-testid="exercise-grid"] th')
    expect(corner.attributes('aria-label')).toBe('Exercise')
    expect(corner.find('[data-slot="day-target"] [data-testid="exercise-a-day"]').exists()).toBe(
      true,
    )
    const line = wrapper.get('section[data-tracker="exercise"] [data-slot="section-header"]')
    expect(line.find('[data-testid="exercise-a-day"]').exists()).toBe(false)
  })

  it('folded, keeps the daily target on a short line of its own, its h2 for a screen reader', async () => {
    screenIs(FOLDED)
    await mountApp()
    await editPlan()
    const line = wrapper.get('section[data-tracker="exercise"] [data-slot="section-header"]')
    expect(line.find('[data-testid="exercise-a-day"]').exists()).toBe(true)
    expect(line.classes()).toContain('screen:[&_h2]:sr-only')
    expect(line.classes()).not.toContain('edit:sr-only')
    expect(wrapper.find('[data-testid="exercise-grid"] th [data-slot="day-target"]').exists()).toBe(
      false,
    )
  })

  it('on a short screen keeps each line: Menu alone, the name and the week; the bar has only the week (K374)', async () => {
    screenIs(SHORT)
    await mountApp(true)
    expect(bar().attributes('data-name-title')).toBeUndefined()
    const line = () => wrapper.get('section[data-tracker="cardio"] [data-slot="section-header"]')
    expect(line().classes()).not.toContain('full:sr-only')
    // Menu alone at the line's start, for this tracker; no gear, +, Work or More.
    const menu = line().get('[data-testid="line-sidebar-toggle-cardio"]')
    expect(menu.attributes('data-place')).toBe('line')
    expect(menu.attributes('aria-keyshortcuts')).toBe('M Q')
    for (const gone of ['edit-toggle-cardio', 'line-add-cardio', 'line-work-cardio', 'more-cardio'])
      expect(has(gone)).toBe(false)
    // The bar, out of sight, holds the week and none of the actions.
    expect(bar().find('[data-testid="week-label"]').exists()).toBe(true)
    expect(bar().findAll('[data-slot="bar-action"]')).toHaveLength(0)
    expect(bar().find('[data-slot="edit-toggle"]').exists()).toBe(false)
    await editPlan()
    // Edit plan: the name as its field, the week that brings the bar down, then the green Save.
    expect(has('name-field-cardio')).toBe(true)
    const pull = line().get('[data-testid="bar-pull-cardio"]')
    const done = line().get('[data-testid="line-done-cardio"]')
    expect(done.attributes('aria-label')).toBe('Save, finish editing')
    expect(done.attributes('data-variant')).toBe('save')
    expect(done.attributes('aria-keyshortcuts')).toBe('E')
    expect(
      pull.element.compareDocumentPosition(done.element) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(has('add-icon-cardio')).toBe(false)
    expect(has('more-exercise')).toBe(false)
    // The daily target stays on the line: More, which held it, has gone.
    expect(
      wrapper.find('section[data-tracker="exercise"] [data-testid="exercise-a-day"]').exists(),
    ).toBe(true)
    await done.trigger('click')
    await flushPromises()
    expect(usePlannerStore().configMode).toBe(false)
  })

  it('on a short screen opens the sidebar for the line’s tracker, a column a group (K374)', async () => {
    screenIs(SHORT)
    await mountApp()
    expect((await openSidebar('line-sidebar-toggle-cardio'))[0]![0]).toBe('Cardio')
    const side = document.querySelector<HTMLElement>('[data-slot="sidebar"]')!
    expect(side.className).toContain('low:w-[min(calc(100%-56px),700px)]')
    expect(side.querySelector('[data-slot="sidebar-body"]')!.className).toContain(
      'low:grid-flow-col',
    )
    expect(side.querySelector('[data-slot="sidebar-foot"]')!.className).toContain('low:border-l')
    // Edit plan from the sidebar; another line's Menu then opens it for its own tracker.
    item('sidebar-edit-plan').click()
    await flushPromises()
    expect(usePlannerStore().configMode).toBe(true)
    expect((await openSidebar('line-sidebar-toggle-exercise'))[0]![0]).toBe('Strength')
  })
})

describe('Edit plan’s bar is the band’s line (K350, K373)', () => {
  it('starts with Menu, then the name as its field, then the green Done; no week arrows', async () => {
    await mountApp()
    // On the week, out of sight, the bar holds no name and no Save: the band has the name.
    expect(bar().attributes('data-name-title')).toBeDefined()
    expect(bar().find('[data-testid="bar-done"]').exists()).toBe(false)
    expect(bar().find('[data-slot="title-field"]').exists()).toBe(false)
    await editPlan()
    // Save at the end (K371): the save Button (K377), E's key, and nothing else there.
    const done = bar().get('[data-slot="bar-end"] [data-testid="bar-done"]')
    expect(done.attributes('aria-label')).toBe('Save, finish editing')
    expect(done.attributes('data-variant')).toBe('save')
    expect(done.classes()).toEqual(expect.arrayContaining(['bg-save-fill', 'text-save-ink']))
    expect(done.attributes('aria-keyshortcuts')).toBe('E')
    expect(bar().find('[data-slot="edit-toggle"]').exists()).toBe(false)
    // Menu at the start, and no + (Add exercise is in the sidebar).
    const menu = bar().get('[data-slot="bar-start"] [data-testid="bar-sidebar-toggle"]')
    expect(menu.attributes('aria-haspopup')).toBe('dialog')
    expect(bar().find('[data-testid="bar-add-exercise"]').exists()).toBe(false)
    // Save leaves Edit plan.
    await done.trigger('click')
    await flushPromises()
    expect(usePlannerStore().configMode).toBe(false)
    await editPlan()
    // Three columns, the name centred in the gap between Menu and Done (K370).
    expect(bar().get('[data-slot="bar-name-line"]').classes()).toEqual(
      expect.arrayContaining(['grid', 'grid-cols-[auto_minmax(0,1fr)_auto]']),
    )
    expect(bar().get('[data-slot="bar-name"]').classes()).toContain('justify-center')
    const field = bar().get('[data-testid="name-field-exercise"]')
    expect(field.attributes('role')).toBe('textbox')
    expect(field.attributes('aria-label')).toBe('Tracker name, Strength')
    expect(field.text()).toBe('Strength')
    expect(field.element.closest('[data-slot="bar-name"]')).not.toBeNull()
    expect(bar().find('[data-testid="week-label"]').exists()).toBe(false)
    expect(bar().find('button[aria-label="Previous week"]').exists()).toBe(false)
    expect(bar().find('[data-testid^="work-link-"]').exists()).toBe(false)
    // The field follows the tracker on show.
    showScreen('cardio')
    await flushPromises()
    expect(bar().get('[data-testid="name-field-cardio"]').text()).toBe('Cardio')
    // View current week follows the name on another week, as on the band.
    usePlannerStore().prevWeek()
    await flushPromises()
    const link = bar().get('[data-testid="this-week-button"]')
    expect(link.element.closest('[data-slot="bar-name"]')).not.toBeNull()
  })

  it('renames the tracker on show from its field; an empty name waits with a message', async () => {
    await mountApp()
    await editPlan()
    const field = bar().get<HTMLElement>('[data-testid="name-field-exercise"]')
    field.element.focus()
    await typeTitle(field, '  Gym  ')
    await field.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(useTrackersStore().get('exercise')!.name).toBe('Gym')
    expect(api.tracker(USER, 'exercise')!.name).toBe('Gym')
    const again = bar().get<HTMLElement>('[data-testid="name-field-exercise"]')
    again.element.focus()
    await typeTitle(again, '   ')
    await again.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(again.attributes('aria-invalid')).toBe('true')
    expect(wrapper.get(`#${again.attributes('aria-describedby')}`).text()).toBe('Enter a name.')
    await again.trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect(again.text()).toBe('Gym')
    expect(again.attributes('aria-invalid')).toBeUndefined()
  })

  it('saves the name still being typed when Save is pressed', async () => {
    await mountApp()
    await editPlan()
    const field = bar().get<HTMLElement>('[data-testid="name-field-exercise"]')
    field.element.focus()
    await typeTitle(field, 'Kettlebells')
    await bar().get('[data-testid="bar-done"]').trigger('click')
    await flushPromises()
    expect(usePlannerStore().configMode).toBe(false)
    expect(api.tracker(USER, 'exercise')!.name).toBe('Kettlebells')
  })

  it('saves the name still being typed on a short screen’s own line too', async () => {
    screenIs(SHORT)
    await mountApp()
    await editPlan()
    const field = wrapper.get<HTMLElement>('[data-testid="name-field-cardio"]')
    field.element.focus()
    await typeTitle(field, 'Swimming')
    await wrapper.get('[data-testid="line-done-cardio"]').trigger('click')
    await flushPromises()
    expect(api.tracker(USER, 'cardio')!.name).toBe('Swimming')
  })

  it('keeps the tracker it names while its field has focus, as the screens move under it', async () => {
    await mountApp()
    await editPlan()
    const field = bar().get<HTMLElement>('[data-testid="name-field-exercise"]')
    field.element.focus()
    await typeTitle(field, 'Gym')
    showScreen('cardio')
    await flushPromises()
    expect(field.text()).toBe('Gym')
    await field.trigger('blur')
    await flushPromises()
    expect(useTrackersStore().get('exercise')!.name).toBe('Gym')
    expect(useTrackersStore().get('cardio')!.name).toBe('Cardio')
    expect(bar().get('[data-testid="name-field-cardio"]').text()).toBe('Cardio')
  })

  it('has none of the groups, on the week or in Edit plan: the sidebar holds them (K369, K373)', async () => {
    await mountApp(true)
    expect(bar().find('[data-slot="bar-actions"]').exists()).toBe(false)
    await editPlan()
    expect(bar().find('[data-slot="bar-actions"]').exists()).toBe(false)
    expect(bar().findAll('[data-slot="bar-action"]')).toHaveLength(0)
  })

  it('plays no motion: the bar and the page stay where they are (K210 off since K350)', () => {
    const header = document.createElement('header')
    header.dataset.nameTitle = ''
    const cancel = vi.fn<() => void>()
    const page = document.createElement('main')
    const barAnimate = vi.fn<() => void>()
    const pageAnimate = vi.fn<() => void>()
    Object.assign(header, {
      animate: barAnimate,
      getAnimations: () => [{ cancel }],
    })
    Object.assign(page, { animate: pageAnimate })
    for (const entering of [true, false]) {
      playEditBarMotion({ bar: header, page, entering, moved: -48, reduced: false })
      playEditBarMotion({ bar: header, page, entering, moved: -48, reduced: true })
    }
    expect(barAnimate).not.toHaveBeenCalled()
    expect(pageAnimate).not.toHaveBeenCalled()
    // The bar's own out-of-sight slide is stopped where it starts.
    expect(cancel).toHaveBeenCalled()
  })
})

describe('fitBandName (K350): a long name drops a size at a time to the section title’s, then is cut', () => {
  /**
   * A stand-in for the name: `room` px wide inside, its text `chars` characters at half its size
   * each, at the title's 45px until set, the section title's size 36px.
   */
  function nameEl(chars: number, room: number): HTMLElement {
    const el = document.createElement('p')
    const size = () =>
      el.style.fontSize === 'var(--fs-section)'
        ? 36
        : el.style.fontSize
          ? parseFloat(el.style.fontSize)
          : 45
    Object.defineProperty(el, 'clientWidth', { get: () => room })
    Object.defineProperty(el, 'scrollWidth', {
      get: () => Math.max(room, Math.round(chars * size() * 0.5)),
    })
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      (target) =>
        ({
          fontSize: `${target === el ? size() : 16}px`,
          paddingLeft: '0px',
          paddingRight: '0px',
        }) as CSSStyleDeclaration,
    )
    return el
  }

  it('keeps the title’s size while the name fits', () => {
    const el = nameEl(8, 400)
    fitBandName(el)
    expect(el.style.fontSize).toBe('')
  })

  it('drops just enough to fit, not under the section title’s size', () => {
    const el = nameEl(20, 400)
    fitBandName(el)
    const size = parseFloat(el.style.fontSize)
    expect(size).toBeLessThan(45)
    expect(size).toBeGreaterThanOrEqual(36)
    expect(el.scrollWidth).toBeLessThanOrEqual(400)
  })

  it('stops at the section title’s size, where the CSS cuts the rest with an ellipsis', () => {
    const el = nameEl(60, 400)
    fitBandName(el)
    expect(el.style.fontSize).toBe('36px')
    expect(el.scrollWidth).toBeGreaterThan(el.clientWidth)
  })

  it('draws a name with no room (out of sight) at the title’s size, measuring nothing', () => {
    const el = nameEl(60, 0)
    el.style.fontSize = '40px'
    fitBandName(el)
    expect(el.style.fontSize).toBe('')
  })
})

describe('The sidebar (K369, mockup 261221-sidebar)', () => {
  it('opens from Menu with the tracker’s items under its name, Manage trackers, then You at the foot', async () => {
    await mountApp(true)
    const menu = wrapper.get('[data-testid="band-sidebar-toggle"]')
    expect(menu.attributes('aria-label')).toBe('Menu')
    expect(menu.attributes('aria-expanded')).toBe('false')
    expect(await openSidebar('band')).toEqual([
      ['Strength', ['Add exercise', 'Edit tracker', 'Ask', 'Progress']],
      [
        'Manage trackers',
        ['New tracker', 'Customise trackers', 'Programmes library', 'Delete tracker Strength'],
      ],
      ['(You)', ['Print…', 'Settings', 'Profile']],
    ])
    // M and Q open and close it too (K372, K376), as Menu says.
    expect(menu.attributes('aria-keyshortcuts')).toBe('M Q')
    expect(menu.attributes('aria-expanded')).toBe('true')
    const side = document.querySelector('[data-slot="sidebar"]')!
    expect(side.getAttribute('role')).toBe('dialog')
    // You is pinned to the foot, over a line.
    expect(side.querySelector('[data-slot="sidebar-foot"]')!.textContent).toContain('Profile')
    expect(side.querySelector('[data-slot="sidebar-foot"]')!.textContent).not.toContain('Trackers')
    // Each key at its item's end; no Full screen (F still works).
    expect(item('sidebar-add').getAttribute('aria-keyshortcuts')).toBe('A')
    // Its name is its words, the tracker named by its group's heading: a label of its own would
    // leave the key it shows out of its name (axe's label-content-name-mismatch).
    expect(item('sidebar-add').hasAttribute('aria-label')).toBe(false)
    const list = item('sidebar-add').closest('ul')!
    expect(document.getElementById(list.getAttribute('aria-labelledby')!)!.textContent).toBe(
      'Strength',
    )
    expect(item('sidebar-edit-plan').getAttribute('aria-keyshortcuts')).toBe('E')
    expect(item('sidebar-settings').getAttribute('aria-keyshortcuts')).toBe('S')
    // P is Programmes' (K178): Print… has no key, ⌘P being the browser's.
    expect(item('sidebar-programmes').getAttribute('aria-keyshortcuts')).toBe('P')
    expect(item('sidebar-print').hasAttribute('aria-keyshortcuts')).toBe(false)
    expect(side.textContent).not.toContain('Full screen')
    expect(item('sidebar-profile').textContent).toContain(USER)
    // In its words, not an aria-label: with a key at its end, a label wouldn't hold all it shows.
    expect(item('sidebar-delete-exercise').textContent).toMatch(/^Delete tracker\s+StrengthD$/)
    expect(item('sidebar-progress').getAttribute('aria-label')).toBe('Progress of Strength')
  })

  const sidebar = () => document.querySelector('[data-slot="sidebar"]')
  const key = async (k: string, at: EventTarget = sidebar() ?? document.body) => {
    at.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
    await flushPromises()
  }

  it.each(['m', 'q'])(
    '%s puts focus in the panel, and back where it was as it closes (K376)',
    async (k) => {
      await mountApp()
      // Nothing had focus: nothing has it after, so no ring comes up on Menu.
      await key(k)
      expect(document.activeElement).toBe(sidebar())
      await key(k)
      expect(sidebar()).toBeNull()
      expect(document.activeElement).toBe(document.body)
      // Something had it from the keyboard: it has it again.
      const menu = wrapper.get<HTMLElement>('[data-testid="band-sidebar-toggle"]').element
      menu.focus()
      await key(k)
      await key('Escape')
      expect(sidebar()).toBeNull()
      expect(document.activeElement).toBe(menu)
    },
  )

  it.each([
    ['e', () => usePlannerStore().configMode],
    ['a', () => location.hash === '#/new/exercise'],
    ['p', () => location.hash === '#/programmes'],
    ['t', () => location.hash === '#/new-tracker'],
    ['s', () => location.hash.startsWith('#/settings')],
  ] as const)(
    'closes for %s, a page’s shortcut, which then does its work (K376)',
    async (k, done) => {
      await mountApp()
      await key('m')
      expect(sidebar()).not.toBeNull()
      expect(done()).toBe(false)
      await key(k)
      expect(sidebar()).toBeNull()
      expect(done()).toBe(true)
    },
  )

  const asks = () => document.querySelector('[role="alertdialog"] h2')?.textContent
  const list = () => document.querySelector<HTMLElement>('[data-testid="shortcuts-dialog"]')

  it.each([false, true])(
    'D asks to remove the tracker on show, with the sidebar open: %s (K383)',
    async (over) => {
      await mountApp()
      showScreen('cardio')
      await flushPromises()
      if (over) await key('m')
      await key('d')
      expect(sidebar()).toBeNull()
      expect(asks()).toBe('Remove Cardio?')
      await key('Escape')
      expect(asks()).toBeUndefined()
      // Nothing had focus: nothing has it after, so no ring comes up on Menu.
      expect(document.activeElement).toBe(document.body)
    },
  )

  it.each([false, true])(
    '? lists every shortcut and closes the list again, with the sidebar open: %s (K383)',
    async (over) => {
      await mountApp()
      if (over) await key('m')
      await key('?')
      expect(sidebar()).toBeNull()
      expect(document.activeElement).toBe(list())
      expect([...list()!.querySelectorAll('h3')].map((h) => h.textContent!.trim())).toEqual([
        'This tracker',
        'The week',
        'Go to',
        'Anywhere',
      ])
      // A page's shortcut waits while the list is open.
      await key('e', list()!)
      expect(usePlannerStore().configMode).toBe(false)
      await key('?', list()!)
      expect(list()).toBeNull()
    },
  )

  it.each(['e', 'd', '?'])(
    '%s over the sidebar gives the focus back where the keyboard had it (K376)',
    async (k) => {
      await mountApp()
      const box = wrapper.get<HTMLElement>('[role="grid"] [data-slot="day-mark-button"]').element
      box.focus()
      await key('m')
      expect(document.activeElement).toBe(sidebar())
      await key(k)
      expect(sidebar()).toBeNull()
      // D and ? open a dialog, which has the focus until it closes.
      const dialog = document.querySelector('[role="alertdialog"], [role="dialog"]')
      expect(dialog?.contains(document.activeElement) ?? false).toBe(k !== 'e')
      if (dialog) await key('Escape', document.activeElement!)
      // A question waits a task before it gives the focus back.
      await vi.waitFor(() => expect(document.activeElement).toBe(box))
    },
  )

  it('only closes on Escape in Edit plan, which stays on (K376)', async () => {
    await mountApp()
    await editPlan()
    await key('m')
    await key('Escape')
    expect(sidebar()).toBeNull()
    expect(usePlannerStore().configMode).toBe(true)
  })

  it('has a Today group with Ask in it on Today (K441)', async () => {
    await mountApp(true)
    showScreen(':today')
    await flushPromises()
    expect(await openSidebar('band')).toEqual([
      ['Today', ['Ask']],
      ['Manage trackers', ['New tracker', 'Customise trackers', 'Programmes library']],
      ['(You)', ['Print…', 'Settings', 'Profile']],
    ])
  })

  it('keeps Ask in the first group on a week with no tracker, and the group’s place without it (K441)', async () => {
    await mountApp(true)
    const trackers = useTrackersStore()
    for (const id of ['exercise', 'cardio', 'diet']) trackers.endTracker(id)
    await flushPromises()
    const groups = await openSidebar('band')
    expect(groups).toEqual([
      ['Go to', ['Ask']],
      ['Manage trackers', ['New tracker', 'Customise trackers', 'Programmes library']],
      ['(You)', ['Print…', 'Settings', 'Profile']],
    ])
    expect(sidebar()!.querySelector('[data-slot="sidebar-place"]')).toBeNull()
    await key('Escape')
    useSessionStore().ask = false
    await flushPromises()
    expect((await openSidebar('band')).map(([name]) => name)).toEqual(['Manage trackers', '(You)'])
    // The place is out of a screen reader's way.
    const place = sidebar()!.querySelector('[data-slot="sidebar-place"]')!
    expect(place.getAttribute('aria-hidden')).toBe('true')
    expect(place.textContent!.trim()).toBe('')
  })

  it('opens by M and closes by M, but not while typing or with a modifier (K372)', async () => {
    await mountApp()
    const press = (init: KeyboardEventInit, at: EventTarget = document.body) =>
      at.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))
    press({ key: 'm', metaKey: true })
    await flushPromises()
    expect(document.querySelector('[data-slot="sidebar"]')).toBeNull()
    press({ key: 'm' })
    await flushPromises()
    const side = document.querySelector('[data-slot="sidebar"]')!
    expect(side).not.toBeNull()
    press({ key: 'M', shiftKey: true }, item('sidebar-settings'))
    await flushPromises()
    expect(document.querySelector('[data-slot="sidebar"]')).toBeNull()
  })

  it('leaves out Ask while the API doesn’t answer, and Progress on a tracker without one', async () => {
    await mountApp(false)
    showScreen('diet')
    await flushPromises()
    const names = (await openSidebar('band')).flatMap(([, items]) => items)
    expect(names).not.toContain('Ask')
    expect(names).not.toContain('Progress')
  })

  it('opens Edit plan, closing; in Edit plan it reads Finish editing, which leaves it', async () => {
    await mountApp()
    await openSidebar('band')
    item('sidebar-edit-plan').click()
    await flushPromises()
    expect(usePlannerStore().configMode).toBe(true)
    expect(document.querySelector('[data-slot="sidebar"]')).toBeNull()
    const groups = await openSidebar('bar')
    expect(groups[0]![1]).toContain('Finish editing')
    item('sidebar-edit-plan').click()
    await flushPromises()
    expect(usePlannerStore().configMode).toBe(false)
  })

  it('goes to each page its items name, and closes', async () => {
    await mountApp(true)
    for (const [testid, hash] of [
      ['sidebar-profile', '#/profile'],
      ['sidebar-ask', '#/ask'],
      ['sidebar-settings', '#/settings'],
      ['sidebar-programmes', '#/programmes'],
      ['sidebar-new-tracker', '#/new-tracker'],
      ['sidebar-progress', '#/work/exercise'],
    ] as const) {
      location.hash = '#/'
      await flushPromises()
      await openSidebar('band')
      const el = item(testid)
      expect(
        el.getAttribute('href')!.startsWith(hash),
        `${testid} → ${el.getAttribute('href')}`,
      ).toBe(true)
      el.click()
      await flushPromises()
      expect(location.hash.startsWith(hash), `${testid} → ${location.hash}`).toBe(true)
      expect(document.querySelector('[data-slot="sidebar"]')).toBeNull()
    }
  })
})

describe('The tracker’s colour under its name (K434)', () => {
  /** The colour an element's line takes; undefined for none. */
  const tint = (selector: string) =>
    wrapper.get<HTMLElement>(selector).element.style.getPropertyValue('--tracker') || undefined

  it('is the band’s line, the tracker on show’s, and Edit plan’s under the field', async () => {
    await mountApp()
    const name = '[data-testid="band-name"]'
    expect(wrapper.get(name).classes()).toContain('tint-line')
    expect(tint(name)).toBeUndefined()
    const trackers = useTrackersStore()
    trackers.setColour('exercise', 'violet')
    await flushPromises()
    expect(tint(name)).toBe('var(--tracker-violet)')
    showScreen('cardio')
    await flushPromises()
    expect(tint(name)).toBeUndefined()
    showScreen('exercise')
    await flushPromises()
    await editPlan()
    const field = '[data-testid="name-field-exercise"]'
    expect(tint(field)).toBe('var(--tracker-violet)')
    // An emptied name has its message there instead.
    await typeTitle(wrapper.get(field), '')
    await wrapper.get(field).trigger('keydown', { key: 'Enter' })
    expect(tint(field)).toBeUndefined()
  })

  it('is on each title line of a short screen, which has no band', async () => {
    screenIs(SHORT)
    await mountApp()
    useTrackersStore().setColour('cardio', 'orange')
    await flushPromises()
    const title = (id: string) => `[data-planner-screen][data-tracker="${id}"] h2`
    expect(wrapper.get(title('cardio')).classes()).toContain('tint-line')
    expect(tint(title('cardio'))).toBe('var(--tracker-orange)')
    expect(wrapper.get(title('exercise')).classes()).not.toContain('tint-line')
    await editPlan()
    // In Edit plan the line is the field's, as wide as the name in it.
    expect(wrapper.get(title('cardio')).classes()).not.toContain('tint-line')
    expect(tint('[data-testid="name-field-cardio"]')).toBe('var(--tracker-orange)')
  })
})

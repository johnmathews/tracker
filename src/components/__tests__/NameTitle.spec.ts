/**
 * Settings › Labs › Tracker name as the title (K350, mockup 261219-name-title) and Edit plan's three
 * groups of actions (K351), mounted in the real app: the band names the tracker on show, centred,
 * with the week its h1 for a screen reader; the screen's title line goes; Edit plan's bar is the
 * band's line with the gear pressed, + and the name as its field, and the groups at its end; the
 * daily target in the grid's corner on a laptop; nothing slides. jsdom lays nothing out, so the
 * name's fitting (fitBandName) is checked on a stand-in element.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { fitBandName } from '@/composables/barReveal'
import { playEditBarMotion } from '@/lib/editBarMotion'
import { showScreen } from '@/lib/__tests__/showScreen'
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

/** Mounts the app signed in as alice, with Tracker name as the title `on`, and Ask with `ask`. */
async function mountApp(on = true, ask = false): Promise<VueWrapper> {
  api = signedIn(emptyState())
  api.ask = ask
  api.stall('GET', '/state') // the cache is the account here
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  usePlannerStore().setNameTitle(on)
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
/** The bar's groups, each as its actions' names, by the group's own name. */
function groups(): [string, string[]][] {
  return bar()
    .findAll('[data-slot="bar-group"]')
    .map((g) => [
      g.attributes('data-group')!,
      g.findAll('[data-slot="bar-action"]').map((a) => a.text()),
    ])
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

describe('Tracker name as the title: the band (K350)', () => {
  it('names the tracker on show, after + in the markup, and keeps the week as its h1 for a screen reader', async () => {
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
    // The name comes after the toggle and +, in the markup as on screen.
    const start = band().get('[data-slot="band-start"]').element
    expect(start.querySelector('[data-testid="band-edit-toggle"]')).not.toBeNull()
    expect(start.querySelector('[data-testid="band-add-exercise"]')).not.toBeNull()
    expect(start.compareDocumentPosition(name.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    showScreen('cardio')
    await flushPromises()
    expect(wrapper.get('[data-testid="band-name"]').text()).toBe('Cardio')
  })

  it('centres the name between equal ends, Work at the right one, View current week after the name', async () => {
    await mountApp()
    const end = band().get('[data-slot="band-end"]')
    expect(end.find('[data-testid="work-link-exercise"]').exists()).toBe(true)
    // Three columns, the ends sharing the room equally, never narrower than the band's own ends
    // (--band-side, Work's room alone, K365), so the name is centred (K350 amended).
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

  for (const on of [true, false])
    it(`has no + on a programme tracker, whose plan its programme writes (spec §9.5), switch ${on ? 'on' : 'off'}`, async () => {
      await mountApp(on)
      expect(has('band-add-exercise')).toBe(true)
      useTrackersStore().setProgrammes(['exercise'])
      await flushPromises()
      expect(has('band-add-exercise')).toBe(false)
      expect(has('band-edit-toggle')).toBe(true)
    })

  it('with the switch off, is today’s band: the week its title, centred', async () => {
    await mountApp(false)
    expect(band().attributes('data-name-title')).toBeUndefined()
    expect(has('band-name')).toBe(false)
    expect(band().get('h1').classes()).not.toContain('sr-only')
    expect(band().classes()).toContain('full:justify-center')
  })
})

describe('Tracker name as the title: the screen’s title line goes (K350)', () => {
  it('keeps its h2 for a screen reader, with no title field, and no arrow back', async () => {
    await mountApp()
    const line = () => wrapper.get('section[data-tracker="cardio"] [data-slot="section-header"]')
    expect(line().classes()).toEqual(expect.arrayContaining(['full:sr-only', 'edit:sr-only']))
    expect(line().get('h2').text()).toBe('Cardio')
    expect(has('back-to-exercise')).toBe(false)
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

  it('on a short screen keeps today’s line and bar (K284)', async () => {
    screenIs(SHORT)
    await mountApp()
    expect(bar().attributes('data-name-title')).toBeUndefined()
    const line = wrapper.get('section[data-tracker="cardio"] [data-slot="section-header"]')
    expect(line.classes()).not.toContain('full:sr-only')
    expect(has('back-to-exercise')).toBe(true)
    await editPlan()
    expect(has('name-field-cardio')).toBe(true)
    expect(bar().find('[data-testid="week-label"]').exists()).toBe(true)
  })
})

describe('Tracker name as the title: Edit plan’s bar is the band’s line (K350)', () => {
  it('starts with the gear pressed and + for the tracker on show, then the name as its field; no week arrows', async () => {
    await mountApp()
    // On the week, out of sight, the bar holds no name and no gear: the band has them.
    expect(bar().attributes('data-name-title')).toBeDefined()
    expect(bar().find('[data-testid="bar-edit-toggle"]').exists()).toBe(false)
    expect(bar().find('[data-slot="title-field"]').exists()).toBe(false)
    await editPlan()
    const toggle = bar().get('[data-testid="bar-edit-toggle"]')
    expect(toggle.attributes('aria-pressed')).toBe('true')
    const add = bar().get('[data-testid="bar-add-exercise"]')
    expect(add.attributes('aria-label')).toBe('Add exercise to Strength')
    expect(add.attributes('aria-keyshortcuts')).toBe('A')
    expect(add.attributes('data-add')).toBeDefined()
    // The band's three columns, so the field stands where the band's name does while Edit plan's
    // groups leave room to centre it (K365).
    expect(bar().get('[data-slot="bar-name-line"]').classes()).toEqual(
      expect.arrayContaining([
        'grid',
        'grid-cols-[minmax(var(--band-start-w,0px),1fr)_auto_minmax(var(--band-side),1fr)]',
      ]),
    )
    expect(bar().get('[data-slot="bar-name"]').classes()).toContain('justify-center')
    const field = bar().get('[data-testid="name-field-exercise"]')
    expect(field.attributes('role')).toBe('textbox')
    expect(field.attributes('aria-label')).toBe('Tracker name, Strength')
    expect(field.text()).toBe('Strength')
    expect(field.element.closest('[data-slot="bar-name"]')).not.toBeNull()
    expect(bar().find('[data-testid="week-label"]').exists()).toBe(false)
    expect(bar().find('button[aria-label="Previous week"]').exists()).toBe(false)
    // Work shows on the week only.
    expect(bar().find('[data-testid^="work-link-"]').exists()).toBe(false)
    // The field and + follow the tracker on show.
    showScreen('cardio')
    await flushPromises()
    expect(bar().get('[data-testid="name-field-cardio"]').text()).toBe('Cardio')
    expect(bar().find('[data-testid="bar-add-cardio"]').exists()).toBe(true)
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

  it('lays out the tracker’s group on the week too, unseen and inert, so the groups keep their width', async () => {
    await mountApp()
    const tracker = bar().get('[data-slot="bar-group"][data-group="tracker"]')
    expect(tracker.attributes('inert')).toBeDefined()
    expect(tracker.attributes('aria-hidden')).toBe('true')
    expect(tracker.classes()).toContain('invisible')
    await editPlan()
    const shown = bar().get('[data-slot="bar-group"][data-group="tracker"]')
    expect(shown.attributes('inert')).toBeUndefined()
    expect(shown.classes()).not.toContain('invisible')
  })

  it('plays no motion: the bar and the page stay where they are (K210 off under the switch)', () => {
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

describe('Edit plan’s actions in three groups (K351)', () => {
  for (const on of [false, true])
    it(`are [Add tracker, Delete tracker] [Programmes, Ask] [Settings, Print…, Profile] with the switch ${on ? 'on' : 'off'}`, async () => {
      await mountApp(on, true)
      await editPlan()
      expect(groups()).toEqual([
        ['tracker', ['Add tracker', 'Delete tracker']],
        ['pages', ['Programmes', 'Ask']],
        ['page', ['Settings', 'Print…', 'Profile']],
      ])
      // The tab order is the markup's: the groups left to right.
      const names = bar()
        .findAll('[data-slot="bar-action"]')
        .map((a) => a.text())
      expect(names).toEqual([
        'Add tracker',
        'Delete tracker',
        'Programmes',
        'Ask',
        'Settings',
        'Print…',
        'Profile',
      ])
    })

  it('on the week, with the switch off, are [Programmes, Ask] [Settings, Print…, Profile]', async () => {
    await mountApp(false, true)
    expect(groups()).toEqual([
      ['pages', ['Programmes', 'Ask']],
      ['page', ['Settings', 'Print…', 'Profile']],
    ])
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

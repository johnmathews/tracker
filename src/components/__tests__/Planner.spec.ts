/**
 * The planner screen on the design system's marks (W10): the WeekGrid, DayMark, SectionHeader
 * and Chip cards in brand/design-system/project/components/, mounted in the real app.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import App from '@/App.vue'
import { TRACKER_SCREENS, startOnTracker } from '@/lib/__tests__/showScreen'
import { emptyState, signedIn } from '@/lib/__tests__/signedIn'
import { usePlannerStore } from '@/stores/planner'
import type { SyncState } from '@/stores/sync'

// Friday 23 October 2026: today is the fifth column; Saturday and Sunday are still to come.
const NOW = new Date(2026, 9, 23, 18, 0)
const WEEK = '2026-10-19'

let wrapper: VueWrapper

function mountApp(cache?: SyncState): VueWrapper {
  signedIn(cache)
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  startOnTracker()
  return wrapper
}

async function mountConfig(cache?: SyncState): Promise<VueWrapper> {
  mountApp(cache)
  await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
  return wrapper
}

const ex = () => wrapper.get('[data-testid="exercise-grid"]')
const diet = () => wrapper.get('[data-testid="diet-grid"]')
const marks = (name: string) => wrapper.findAll(`[role="grid"] button[aria-label^="${name},"]`)

describe('the planner grids (W10)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.unstubAllGlobals()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('notes on an item (K43)', () => {
    /** Three exercises and a food, their notes in their details (D2), on two weeks' own plans. */
    function withNotes(): SyncState {
      const state = emptyState()
      const exercises = [
        { id: 'pu', name: 'Push-ups', reps: 10, target: 4 },
        { id: 'sq', name: 'Squats', sets: 3, reps: 15, target: 3 },
        { id: 'kh', name: 'Halos', reps: 8, target: 2 },
      ]
      state.sections.exercise.plans = { [WEEK]: exercises, '2026-10-26': exercises }
      // Each item's details in a row at the first week, which every week reads (D3).
      state.sections.exercise.details = {
        pu: { [WEEK]: { notes: 'Slow **down**.\n[Form video](https://example.com/push-ups)' } },
        kh: { [WEEK]: { notes: '<script>alert(1)</script>', fields: { equipment: 'Kettlebell' } } },
        sq: { [WEEK]: { fields: { works: 'Legs' } } },
      }
      state.sections.diet.plans = { [WEEK]: [{ id: 'fr', name: 'Fruit', target: 5 }] }
      state.sections.diet.details = { fr: { [WEEK]: { notes: 'Not juice' } } }
      return state
    }
    const row = (name: string) =>
      wrapper
        .findAll('tr[role="row"]')
        .find((r) => r.findAll('[data-testid="item-name"]').some((n) => n.text() === name))!

    it('shows a note on one line under the name and chips, and none where there is none', () => {
      mountApp(withNotes())
      const note = row('Push-ups').get('[data-testid="item-note"]')
      expect(note.element.tagName).toBe('BUTTON')
      expect(note.html()).toContain(
        'Slow <strong>down</strong>. <span class="note-link">Form video</span>',
      )
      expect(note.find('a').exists()).toBe(false)
      expect(row('Squats').find('[data-testid="item-note"]').exists()).toBe(false)
      expect(row('Halos').get('[data-testid="item-note"]').text()).toBe('<script>alert(1)</script>')
      expect(row('Halos').find('script').exists()).toBe(false)
      expect(row('Fruit').get('[data-testid="item-note"]').text()).toBe('Not juice')
    })

    it('shows the same note on every week, a week with its own plan included (F1)', async () => {
      mountApp(withNotes())
      usePlannerStore().nextWeek()
      await nextTick() // the cache, before the server's read answers
      expect(usePlannerStore().weekKey).toBe('2026-10-26')
      expect(row('Push-ups').get('[data-testid="item-note"]').text()).toBe('Slow down. Form video')
      // Fields alone are no note.
      expect(row('Squats').find('[data-testid="item-note"]').exists()).toBe(false)
    })

    it('keeps the grid one tab stop: the note waits behind its cell', () => {
      mountApp(withNotes())
      expect(row('Push-ups').get('[data-testid="item-note"]').attributes('tabindex')).toBe('-1')
    })
  })

  describe('a day that meets the daily pick (K30)', () => {
    /** Monday with `n` exercises marked, against the default pick of three. */
    function mondayWith(n: number): SyncState {
      const state = emptyState()
      const ids = ['pu', 'pl', 'sq', 'be', 'kh'].slice(0, n)
      state.sections.exercise.log = {
        [WEEK]: Object.fromEntries(
          ids.map((id) => [id, ['great', null, null, null, null, null, null]]),
        ),
      }
      return state
    }

    it('turns the day green and underlines it once its marks reach the pick, and says so', () => {
      mountApp(mondayWith(3))
      const monday = ex().findAll('[data-testid="day-head"]')[0]!
      expect(monday.attributes('data-met')).toBe('true')
      // The day's name, the button that marks a rest day, says so (K223).
      expect(monday.get('[data-slot="rest-day-button"]').text()).toBe(
        'Mon 19 October, daily goal met, rest day',
      )
      // The name alone carries it (K60): in pen, underlined, with no check and no column stroke.
      const name = monday.get('[data-slot="day-name"]')
      expect(name.text()).toBe('Mon')
      expect(name.classes()).toEqual(expect.arrayContaining(['text-pen', 'underline']))
      expect(monday.find('svg').exists()).toBe(false)
      expect(ex().find('tbody svg[data-slot="met-underline"]').exists()).toBe(false)
      // The rest of the week, and the Food grid, stay as they are.
      const tuesday = ex().findAll('[data-testid="day-head"]')[1]!
      expect(tuesday.attributes('data-met')).toBeUndefined()
      expect(tuesday.get('[data-slot="day-name"]').classes()).not.toContain('underline')
      expect(diet().find('[data-testid="day-head"][data-met]').exists()).toBe(false)
    })

    it('stays plain below the pick, and turns when a press reaches it', async () => {
      mountApp(mondayWith(2))
      const monday = () => ex().findAll('[data-testid="day-head"]')[0]!
      expect(monday().attributes('data-met')).toBeUndefined()
      await marks('Squats')[0]!.trigger('click')
      expect(monday().attributes('data-met')).toBe('true')
    })
  })

  describe('today (F16)', () => {
    it('names today’s marks with the full date and "today", and sets aria-current', () => {
      mountApp()
      const squats = marks('Squats')
      expect(squats[4]!.attributes('aria-label')).toBe('Squats, Friday 23 October, today')
      expect(squats[4]!.attributes('aria-current')).toBe('date')
      expect(squats[0]!.attributes('aria-label')).toBe('Squats, Monday 19 October')
      expect(squats[0]!.attributes('aria-current')).toBeUndefined()
    })

    it('marks today’s column header for a screen reader, with no band on screen (K36)', () => {
      mountApp()
      const heads = ex().findAll('[data-testid="day-head"]')
      expect(heads[4]!.attributes('aria-current')).toBe('date')
      // On screen the name alone (K29); its button reads the full date, and today (K223).
      const name = (i: number) => heads[i]!.get('[data-slot="day-name"]').text()
      expect(name(4)).toBe('Fri')
      expect(heads[4]!.text()).toBe('Fri 23 October, today, rest day')
      expect(heads[3]!.attributes('aria-current')).toBeUndefined()
      expect(name(0)).toBe('Mon')
      expect(heads[0]!.text()).toBe('Mon 19 October, rest day')
      expect(ex().html()).not.toContain('bg-highlight')
    })

    it('draws each mark in its own pen in the box, and an empty box when not marked', async () => {
      mountApp()
      const mark = marks('Push-ups')[1]!
      const stroke = () => mark.find('[data-slot="day-mark-stroke"]')
      expect(stroke().exists()).toBe(false)
      for (const pen of ['text-pen', 'text-pen-partial', 'text-pen-missed']) {
        await mark.trigger('click')
        expect(mark.attributes('aria-pressed')).toBe('true')
        expect(stroke().classes()).toContain(pen)
      }
      expect(mark.attributes('aria-label')).toBe('Push-ups, Tuesday 20 October, too difficult')
      expect(mark.text()).toBe('')
    })
  })

  describe('rows', () => {
    it('shows the chips in the card’s words, and no goal or total on the row (K33)', () => {
      mountApp()
      const row = ex()
        .findAll('[role="rowheader"]')
        .find((r) => r.text().startsWith('Kettlebell halos'))!
      expect(row.findAll('[data-testid="item-detail"]').map((c) => c.text())).toEqual([
        '8 each side',
      ])
      expect(row.text()).not.toContain('a week')
      expect(ex().find('[data-testid="row-total"]').exists()).toBe(false)
    })

    it('has the week’s columns in Edit plan: no Remove, only the name in its header (K104, K120)', async () => {
      await mountConfig()
      // An item comes off the week from its own page (K120), so no row has a Remove button.
      expect(wrapper.find('button[aria-label^="Remove"]').exists()).toBe(false)
      expect(wrapper.find('[data-action="remove"]').exists()).toBe(false)
      for (const grid of [ex(), diet()]) {
        expect(grid.findAll('thead th').at(-1)!.get('[data-slot="day-name"]').text()).toBe('Sun')
        expect(grid.findAll('col')).toHaveLength(8)
        for (const row of grid.findAll('tbody tr')) {
          expect(row.findAll('td')).toHaveLength(7)
          // Beside the name, only its notes and its grip (K276).
          expect(
            row
              .find(
                '[role="rowheader"] button:not([data-testid="item-note"]):not([data-slot="row-grip"])',
              )
              .exists(),
          ).toBe(false)
          expect(row.find('[role="rowheader"] [data-slot="row-grip"]').exists()).toBe(true)
        }
      }
      // The template is the week's: the names and the seven days.
      expect(ex().classes()).toContain(
        'screen:grid-cols-[var(--grid-name-track)_repeat(var(--days),minmax(0,1fr))]',
      )
    })

    it('holds the row header at an IconButton’s height in both modes, so rows keep their height (F25)', async () => {
      await mountConfig()
      const block = () => ex().findAll('[role="rowheader"]')[0]!.get('div')
      expect(block().classes()).toContain('min-h-11')
      await wrapper.get('[data-testid="edit-plan-button"]').trigger('click')
      expect(block().classes()).toContain('min-h-11')
    })
  })

  describe('keyboard (F15, W11)', () => {
    /** What Tab stops on, in page order (jsdom has no layout, so visibility isn't checked). */
    function tabStops(): HTMLElement[] {
      return [
        ...document.querySelectorAll<HTMLElement>(
          'a[href], button, input, select, textarea, [tabindex]',
        ),
      ].filter((el) => el.tabIndex >= 0 && !el.matches(':disabled'))
    }
    const name = (el: Element | null) =>
      el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? null
    const focused = () => document.activeElement as HTMLElement
    async function press(key: string, init: KeyboardEventInit = {}): Promise<void> {
      focused().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }))
      await flushPromises()
    }

    it('makes each grid a WAI-ARIA grid with one tab stop, on today’s cell in the first row', () => {
      mountApp()
      const grids: [ReturnType<typeof ex>, string][] = [
        [ex(), 'Push-ups, Friday 23 October, today'],
        [diet(), 'Vegetables, Friday 23 October, today'],
      ]
      for (const [grid, today] of grids) {
        expect(grid.element.matches('table[role="grid"]')).toBe(true)
        expect(grid.findAll('[role="gridcell"]').length).toBeGreaterThan(0)
        expect(grid.find('[role="cell"]').exists()).toBe(false)
        const stops = tabStops().filter((el) => grid.element.contains(el))
        expect(stops.map(name)).toEqual([today])
      }
    })

    it('stops on the skip link, Edit plan, the Header, then each grid once, with the arrows between', () => {
      mountApp()
      const today = wrapper.get('[data-testid="today-screen"]').element
      const [onToday, others] = [true, false].map((on) =>
        tabStops()
          .filter((el) => today.contains(el) === on)
          .map(name),
      )
      // Today comes first (K432): each row's mark, then its name, and the arrow on.
      expect(onToday!.slice(0, 5)).toEqual([
        'Menu',
        'Strength',
        'Push-ups, Friday 23 October, today',
        'Push-ups',
        'Pull-ups, Friday 23 October, today',
      ])
      expect(onToday!.at(-1)).toBe('Go to Strength')
      expect(others).toEqual([
        'Skip to today',
        // Out of sight until it has focus (K82): the keyboard's way to Edit plan.
        'Edit tracker',
        'Previous week',
        'Next week',
        // The band's Menu, then the first title line's own, shown on a short screen only (CSS,
        // which jsdom lacks, hides it here): every action is in the sidebar (K369, K374).
        'Menu',
        'Menu',
        'Push-ups, Friday 23 October, today',
        // The PlannerScreen's arrows between the screens (K42).
        'Go to Cardio',
        'Menu',
        // Cardio's grid, empty until something is planned (K90), has its Add row (K338): its one
        // stop, with the day names a press of Up away, where a rest day can still be marked (K223).
        'Add cardio to Cardio',
        'Go to Food',
        'Menu',
        'Vegetables, Friday 23 October, today',
      ])
    })

    it('moves by arrow keys cell by cell, and Home and End along the row', async () => {
      mountApp()
      ;(marks('Push-ups')[4]!.element as HTMLElement).focus()
      await press('ArrowRight')
      expect(name(focused())).toBe('Push-ups, Saturday 24 October')
      await press('ArrowDown')
      expect(name(focused())).toBe('Pull-ups, Saturday 24 October')
      await press('End')
      expect(name(focused())).toBe('Pull-ups, Sunday 25 October')
      await press('Home')
      // A name cell's focus is its name's link (WeekGrid card).
      expect(focused().getAttribute('data-slot')).toBe('item-link')
      expect(focused().textContent).toBe('Pull-ups')
      // The tab stop follows, so Tab comes back to the last cell used.
      expect(tabStops().filter((el) => ex().element.contains(el))).toEqual([focused()])
      await press('End', { ctrlKey: true })
      // The last cell of the grid: the last row's Sunday.
      expect(name(focused())).toMatch(/, Sunday 25 October$/)
    })

    it('toggles a day on Space or Enter only through its DayMark, as a button', async () => {
      mountApp()
      const mark = marks('Squats')[4]!
      ;(mark.element as HTMLElement).focus()
      await press('ArrowRight')
      await press('ArrowLeft')
      expect(focused()).toBe(mark.element)
      await mark.trigger('click')
      expect(mark.attributes('aria-pressed')).toBe('true')
    })

    it('has a "Skip to today" link first, which focuses today’s exercise cell', async () => {
      mountApp()
      const skip = wrapper.get('a[data-testid="skip-to-today"]')
      expect(skip.text()).toBe('Skip to today')
      expect(skip.classes()).toContain('sr-only')
      await skip.trigger('click')
      expect(name(focused())).toBe('Push-ups, Friday 23 October, today')
    })

    it('skips to the Food grid when there are no exercises', async () => {
      const state = emptyState()
      state.sections.exercise.plans = { [WEEK]: [] }
      mountApp(state)
      await wrapper.get('a[data-testid="skip-to-today"]').trigger('click')
      expect(name(focused())).toBe('Vegetables, Friday 23 October, today')
    })

    it('skips to the first day in another week, and to the grid when it has no rows', async () => {
      // This week has nothing planned; the week before falls back to the default plan.
      const state = emptyState()
      state.sections.exercise.plans = { [WEEK]: [] }
      state.sections.diet.plans = { [WEEK]: [] }
      mountApp(state)
      const skip = wrapper.get('a[data-testid="skip-to-today"]')
      await skip.trigger('click')
      // A week with no rows has no day to land on: the first grid's one stop is its Add row
      // (K338), and Up from it reaches Monday's name, where a rest day can still be marked (K223).
      expect(name(focused())).toBe('Add exercise to Strength')
      expect(ex().element.contains(focused())).toBe(true)
      await press('ArrowUp')
      expect(name(focused())).toBe('Mon 19 October, rest day')
      await wrapper.get('button[aria-label="Previous week"]').trigger('click')
      await flushPromises()
      await skip.trigger('click')
      expect(name(focused())).toBe('Push-ups, Monday 12 October')
    })

    it('keeps one stop per grid in Edit plan; the name is its cell’s one control', async () => {
      await mountConfig()
      // Each row's grip keeps its own place in the Tab order (K276), and the daily target in the
      // grid's empty corner (K350) is a stepper of its own, not a cell.
      const grips = ex().findAll('[data-slot="row-grip"]')
      const inGrid = () =>
        tabStops().filter(
          (el) =>
            ex().element.contains(el) &&
            !el.closest('[data-slot="day-target"]') &&
            !grips.some((g) => g.element === el),
        )
      expect(inGrid()).toHaveLength(1)
      expect(tabStops().filter((el) => grips.some((g) => g.element === el))).toHaveLength(
        grips.length,
      )
      ;(marks('Squats')[0]!.element as HTMLElement).focus()
      await press('Home')
      const link = focused()
      expect(link.getAttribute('data-slot')).toBe('item-link')
      // Enter on the name is its link's (it opens the item's page, F9, where Edit plan edits
      // it, K104); with no other control in the cell, F2 leaves focus on it.
      await press('F2')
      expect(focused()).toBe(link)
      expect(inGrid()).toEqual([link])
      // End reaches the row's Sunday: the row ends with the days, as in the week (K120).
      await press('End')
      expect(name(focused())).toBe('Squats, Sunday 25 October')
    })
  })

  describe('headings and print (F20, F24)', () => {
    it('heads the page with the week as the Header writes it', () => {
      mountApp()
      expect(wrapper.get('h1').text()).toBe('19–25 October')
    })

    it('gives each section an h2 and no hint line', () => {
      mountApp()
      const sections = wrapper.findAll('section[data-planner-screen]')
      expect(sections.map((s) => s.get('h2').text())).toEqual([
        'Today',
        'Strength',
        'Cardio',
        'Food',
      ])
      expect(wrapper.find('[data-slot="section-hint"]').exists()).toBe(false)
    })

    it('keeps the Cardio heading with its grid on paper, apart from Exercises (K90)', () => {
      mountApp()
      const header = wrapper
        .get('#tracker-cardio-heading')
        .element.closest('[data-slot="section-header"]')!
      expect(header.classList).toContain('print:break-after-avoid')
      const grid = wrapper.get('[data-testid="cardio-grid"]').element
      const block = grid.closest('[data-print-keep]')!
      expect(block.contains(header)).toBe(true)
      expect(block.classList).toContain('print:break-inside-avoid')
      // On paper it starts a page of its own (K97).
      expect(block.closest('section')!.classList).toContain('print:break-before-page')
    })

    it('prints each section on a page of its own, under the week (K97)', () => {
      mountApp()
      const sections = wrapper.findAll(TRACKER_SCREENS)
      expect(sections.map((s) => s.attributes('aria-labelledby'))).toEqual([
        'tracker-exercise-heading',
        'tracker-cardio-heading',
        'tracker-diet-heading',
      ])
      for (const [i, section] of sections.entries()) {
        const week = section.get('[data-slot="section-week"]')
        expect(week.text()).toBe('19–25 October')
        expect(week.attributes('aria-hidden')).toBe('true')
        expect(week.classes()).toEqual(expect.arrayContaining(['display', 'hidden', 'print:block']))
        expect(section.classes().includes('print:break-before-page')).toBe(i > 0)
      }
      // The page's h1 stays for a screen reader, but isn't printed a second time.
      expect(wrapper.get('[data-slot="week-band"]').classes()).toContain('print:sr-only')
    })

    it('keeps the Food heading with its grid on paper', () => {
      mountApp()
      const header = wrapper
        .get('#tracker-diet-heading')
        .element.closest('[data-slot="section-header"]')!
      expect(header.classList).toContain('print:break-after-avoid')
      const block = diet().element.closest('[data-print-keep]')!
      expect(block.contains(header)).toBe(true)
      expect(block.classList).toContain('print:break-inside-avoid')
    })
  })
})

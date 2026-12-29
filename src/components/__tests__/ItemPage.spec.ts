import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ItemPage from '@/components/ItemPage.vue'
import { PAGE_DIALOG } from '@/components/ui/dialog'
import { ConfirmHost } from '@/components/ui/confirm-dialog'
import { Tooltip } from '@/components/ui/tooltip'
import { FOLDED } from '@/lib/folded'
import { usePlannerStore } from '@/stores/planner'
import { trackerView } from '@/lib/__tests__/trackerView'
import { useTrackersStore } from '@/stores/trackers'
import { useDetailsStore } from '@/stores/details'
import { useSessionStore } from '@/stores/session'
import { useSyncStore } from '@/stores/sync'
import { editorOf, leaveNotes, typeNotes } from '@/components/ui/__tests__/notesKit'
import type { Cardio, Exercise, Food } from '@/lib/storage'
import type { Section } from '@/lib/trackerTypes'

// Today is Wednesday 21 October 2026: the current week starts on Monday 19 October.
const NOW = new Date(2026, 9, 21, 12)
const WEEK = '2026-10-19'
/** The week the seeded details belong to: the first plan's, so every week shows them (D3). */
const SEED = '2026-10-05'
const KS: Exercise = {
  id: 'ks',
  name: 'Kettlebell swings',
  sets: 3,
  reps: 15,
  weight: 16,
  target: 3,
  perSide: false,
}
const PU: Exercise = { id: 'pu', name: 'Push-ups', sets: 3, reps: 12, target: 4, perSide: false }
const PL: Exercise = { id: 'pl', name: 'Plank', duration: 45, reps: 0, perSide: true, target: 2 }
const NUTS: Food = { id: 'nuts', name: 'Nuts', target: 5 }
const FISH: Food = { id: 'fish', name: 'Fish', target: 2 }
const RUN: Cardio = { id: 'ru', name: 'Running', duration: 1800, distance: 5, target: 3 }
const RIDE: Cardio = { id: 'cy', name: 'Cycling', duration: 5430, target: 2 }

let wrapper: VueWrapper | undefined

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  const planner = usePlannerStore()
  planner.now = NOW
  trackerView('exercise').plans = {
    '2026-10-05': [PL, PU],
    '2026-10-12': [{ ...KS }, { ...PU }],
    '2026-10-19': [{ ...KS }, { ...PU }],
  }
  trackerView('exercise').log = {
    '2026-10-19': { ks: ['great', null, 'partial', null, null, null, null] },
    '2026-10-12': { ks: ['great', 'great', null, 'missed', null, null, null] },
  }
  const diet = trackerView('diet')
  diet.plans = { '2026-10-12': [{ ...NUTS }, { ...FISH }], '2026-10-19': [{ ...FISH }] }
  trackerView('cardio').plans = {
    '2026-10-12': [{ ...RIDE }, { ...RUN }],
    '2026-10-19': [{ ...RUN }],
  }
  useDetailsStore().adopt({
    exercise: {
      ks: {
        [SEED]: {
          notes: '**Hinge, don’t squat.**\n\n- Brace\n\n[Form video](https://example.com/ks)',
          fields: { equipment: '16 kg kettlebell' },
        },
      },
    },
    cardio: { ru: { [SEED]: { fields: { route: 'Round the park' } } } },
    diet: {},
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

function mountPage(section: Section = 'exercise', itemId = 'ks', example = false): VueWrapper {
  wrapper = mount(ItemPage, { props: { section, itemId, example }, attachTo: document.body })
  return wrapper
}

const page = () => wrapper!.get('[data-testid="item-page"]')
const section = (id: string) => wrapper!.get(`[data-testid="item-${id}"]`)
const notesField = () => wrapper!.get('[data-testid="item-notes-field"]')
const field = (key: string) => wrapper!.get<HTMLInputElement>(`input[data-field="${key}"]`)
const stored = () => trackerView('exercise').plans['2026-10-19']!.find((e) => e.id === 'ks')!
/** A plan number's name: the `<label for>` its box is named by (K406). */
const headingOf = (key: string) =>
  document.querySelector(`label[for="${field(key).attributes('id')}"]`)!.textContent!.trim()
/** The plan's number labels over their boxes, in order (K406). */
const tableHeads = () =>
  section('plan')
    .findAll('[data-slot="plan-box-label"]')
    .map((l) => l.text())

/** A food's or a habit's goal as it reads (K428), each box as its name: "[Days a week] days a week". */
const goalWords = () => {
  const line = section('plan').get('[data-slot="plan-goal-sentence"]').element.cloneNode(true)
  for (const input of (line as HTMLElement).querySelectorAll('input'))
    input.replaceWith(` [${input.getAttribute('aria-label')}] `)
  return line.textContent!.replace(/\s+/g, ' ').trim()
}

/** A read-only list's rows (K321): each label and its value, dt beside dd. */
function pairsOf(dl: { findAll(s: string): { text(): string }[] }): [string, string][] {
  const dts = dl.findAll('dt').map((d) => d.text())
  const dds = dl.findAll('dd').map((d) => d.text())
  return dts.map((t, i) => [t, dds[i]!])
}

/** A phone, or an iPad held upright (main.css's `folded`), or a laptop. */
function foldedScreen(folded: boolean): void {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: folded && query === FOLDED,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

/** Type into an input as a person does: the value, then the input event. */
async function type(el: { setValue(value: string): Promise<void> }, text: string) {
  await el.setValue(text)
}

describe('leaving with a number still being typed', () => {
  /** The number typed, with no `change`: WebKit sends none when the focused box goes. */
  async function typing(key: string, text: string): Promise<void> {
    field(key).element.value = text
    await field(key).trigger('input')
  }

  it('saves it as the page closes', async () => {
    mountPage()
    await typing('sets', '7')
    expect(stored().sets).toBe(3)
    wrapper!.unmount()
    expect(stored().sets).toBe(7)
  })

  it('saves Times a week as the page closes', async () => {
    mountPage()
    await typing('target', '6')
    wrapper!.unmount()
    expect(stored().target).toBe(6)
  })

  it('saves a cardio item’s and a count’s too', async () => {
    mountPage('cardio', 'ru')
    await typing('distance', '7')
    wrapper!.unmount()
    expect(trackerView('cardio').plans[WEEK]![0]).toMatchObject({ id: 'ru', distance: 7 })
  })

  it('leaves the plan alone for a number that isn’t valid, or none typed', async () => {
    const before = JSON.stringify(trackerView('exercise').plans)
    mountPage()
    await typing('sets', '2.5')
    wrapper!.unmount()
    mountPage()
    wrapper!.unmount()
    expect(JSON.stringify(trackerView('exercise').plans)).toBe(before)
  })
})

describe('the head', () => {
  it('says the type and the name, with no chips beside it (K261) and no link back: the modal’s × is the way back (K319)', () => {
    mountPage()
    expect(wrapper!.find('[data-testid="back-to-week"]').exists()).toBe(false)
    expect(wrapper!.text()).not.toContain('Back to the week')
    expect(wrapper!.get('[data-testid="item-type"]').text()).toBe('Exercise')
    const h1 = wrapper!.get('h1')
    expect(h1.text()).toBe('Kettlebell swings')
    expect(wrapper!.findAll('h1')).toHaveLength(1)
    expect(wrapper!.text()).not.toContain('3 × 15')
  })

  it('takes focus on its name as it arrives, unless it is a style-guide example', () => {
    mountPage()
    expect(document.activeElement).toBe(wrapper!.get('h1').element)
    expect(wrapper!.get('h1').attributes('tabindex')).toBe('-1')
    wrapper!.unmount()
    ;(document.activeElement as HTMLElement | null)?.blur()
    mountPage('exercise', 'ks', true)
    expect(document.activeElement).not.toBe(wrapper!.get('h1').element)
  })

  it('has the sections in layout A’s order, the plan first and Remove under it with no heading, each labelled by its heading (K65, K104, K120, K331)', () => {
    mountPage()
    const sections = page().findAll('section')
    expect(sections.map((s) => s.get('h2').text())).toEqual([
      'This week’s plan',
      'Notes',
      'Details',
      'Recent weeks',
    ])
    for (const s of sections) {
      expect(s.attributes('aria-labelledby')).toBe(s.get('h2').attributes('id'))
      // Each its heading over its content, in a column of the page (K327).
      expect(s.attributes('data-slot')).toBe('item-section')
      expect(s.element.parentElement!.getAttribute('data-slot')).toBe('item-column')
      expect(s.classes()).toEqual(expect.arrayContaining(['flex', 'flex-col']))
      expect(s.classes()).not.toContain('border-t')
      // The heading first: Notes' on its line with Show in the week (K335).
      const head = s.element.firstElementChild!
      expect(head === s.get('h2').element || head === s.get('h2').element.parentElement).toBe(true)
      expect(s.element.children).toHaveLength(2)
    }
    const notesHead = section('notes').element.firstElementChild!
    expect(notesHead.getAttribute('data-slot')).toBe('item-section-head')
    expect(notesHead.firstElementChild!.tagName).toBe('H2')
    // The foot (K332, K377): Options, Remove and Save after the columns, no heading of its own; in the app, the modal's foot.
    const remove = section('foot')
    expect(remove.find('h2').exists()).toBe(false)
    expect(remove.element.previousElementSibling).toBe(
      page().get('[data-slot="item-columns"]').element,
    )
    expect(remove.findAll('button').map((b) => b.text())).toEqual(['Options', 'Remove', 'Save'])
    // On paper: the head, Notes and Details; the plan and Recent weeks stay off it.
    expect(section('plan').attributes('data-noprint')).toBeDefined()
    expect(section('weeks').attributes('data-noprint')).toBeDefined()
    expect(section('notes').attributes('data-noprint')).toBeUndefined()
    expect(section('details').attributes('data-noprint')).toBeUndefined()
    expect(remove.attributes('data-noprint')).toBeDefined()
  })

  it('stacks the sections in two columns on a laptop: the plan with its Work at the left, the rest at the right (K327)', () => {
    mountPage()
    const columns = page().findAll('[data-slot="item-column"]')
    expect(
      columns.map((c) => [
        c.attributes('data-column'),
        c.findAll(':scope > [data-testid]').map((s) => s.attributes('data-testid')),
      ]),
    ).toEqual([
      ['left', ['item-plan']],
      ['right', ['item-notes', 'item-details', 'item-weeks']],
    ])
    expect(page().get('[data-slot="item-columns"]').classes()).toContain('grid-cols-2')
    // The plan's fields over its Work, in the plan's column.
    const split = section('plan').get('[data-slot="plan-split"]')
    expect(split.classes()).toEqual(expect.arrayContaining(['flex', 'flex-col']))
  })

  it('stacks the sections in one column folded, in the order (K327)', () => {
    foldedScreen(true)
    mountPage()
    const columns = page().findAll('[data-slot="item-column"]')
    expect(columns).toHaveLength(1)
    expect(columns[0]!.attributes('data-column')).toBe('one')
    expect(
      columns[0]!.findAll(':scope > [data-testid]').map((s) => s.attributes('data-testid')),
    ).toEqual(['item-plan', 'item-notes', 'item-details', 'item-weeks'])
    expect(page().get('[data-slot="item-columns"]').classes()).not.toContain('grid-cols-2')
  })

  it('draws the account’s section look, tiles until it is known (K326)', async () => {
    mountPage()
    expect(page().attributes('data-section-look')).toBe('tiles')
    for (const look of ['dividers', 'bands', 'tiles'] as const) {
      usePlannerStore().setSectionLook(look)
      await nextTick()
      expect(page().attributes('data-section-look')).toBe(look)
    }
  })

  it('leaves a column with nothing shown out', () => {
    usePlannerStore().setArrangement('strength', {
      order: ['plan', 'notes', 'details', 'history'],
      hidden: ['notes', 'details', 'history'],
      left: [],
    })
    mountPage()
    const columns = page().findAll('[data-slot="item-column"]')
    expect(columns.map((c) => c.attributes('data-column'))).toEqual(['right'])
    expect(
      columns[0]!.findAll(':scope > [data-testid]').map((s) => s.attributes('data-testid')),
    ).toEqual(['item-plan'])
    expect(page().get('[data-slot="item-columns"]').classes()).not.toContain('grid-cols-2')
  })

  it('keeps Remove in the foot when the plan is hidden (K332)', () => {
    usePlannerStore().setArrangement('strength', {
      order: ['plan', 'notes', 'details', 'history'],
      hidden: ['plan'],
      left: ['plan', 'notes'],
    })
    mountPage()
    expect(
      page()
        .findAll('[data-slot="item-column"]')
        .map((c) => c.findAll(':scope > [data-testid]').map((s) => s.attributes('data-testid'))),
    ).toEqual([['item-notes'], ['item-details', 'item-weeks']])
    expect(section('foot').find('[data-testid="item-remove-button"]').exists()).toBe(true)
  })
})

describe('the dialog’s × for a page with no Save (K404)', () => {
  /** Mounts the page in a stand-in PageDialog, noting each keepClose ask. */
  function mountInDialog(itemId: string): boolean[] {
    const asks: boolean[] = []
    wrapper = mount(ItemPage, {
      props: { section: 'exercise', itemId },
      attachTo: document.body,
      global: {
        provide: {
          [PAGE_DIALOG as symbol]: {
            foot: null,
            name: null,
            beside: null,
            keepClose: (on: boolean) => asks.push(on),
          },
        },
      },
    })
    return asks
  }

  it('leaves it out for an activity in the week, which has Save', () => {
    expect(mountInDialog('ks').at(-1)).toBe(false)
  })

  it('asks for it back for a programme’s activity, which has no Save', () => {
    useTrackersStore().setProgrammes(['exercise'])
    expect(mountInDialog('ks').at(-1)).toBe(true)
  })

  it('asks for it back for an activity not in the week shown', () => {
    expect(mountInDialog('no-such-item').at(-1)).toBe(true)
  })

  it('leaves it out for a new activity, which has Save', () => {
    const asks: boolean[] = []
    wrapper = mount(ItemPage, {
      props: { section: 'exercise' },
      attachTo: document.body,
      global: {
        provide: {
          [PAGE_DIALOG as symbol]: {
            foot: null,
            name: null,
            beside: null,
            keepClose: (on: boolean) => asks.push(on),
          },
        },
      },
    })
    expect(asks.at(-1)).toBe(false)
  })
})

describe('each label beside its value (K321)', () => {
  it('puts every field’s label in the label column, its value to the right: the plan, the details', () => {
    mountPage()
    const beside = (el: { findAll(s: string): { attributes(n: string): string | undefined }[] }) =>
      el.findAll('[data-slot="text-field"], [data-slot="segmented-control"]')
    const all = beside(wrapper!)
    expect(all.length).toBeGreaterThan(0)
    expect(all.every((f) => f.attributes('data-beside') === '')).toBe(true)
    // The plan's numbers are boxes (K406); its choices beside their labels.
    expect(
      section('plan')
        .findAll('[data-beside] > [data-slot="segmented-control-label"]')
        .map((l) => l.text()),
    ).toEqual(['Measure', 'Sides', 'Weight'])
    expect(
      section('details')
        .findAll('[data-beside] > label')
        .map((l) => l.text()),
    ).toEqual(['Equipment', 'Muscle groups', 'Link'])
    // The group has no label: it follows the name (K407).
    const group = wrapper!.get('[data-slot="group-field"]')
    expect(group.attributes('data-beside')).toBeUndefined()
    expect(group.attributes('data-place')).toBe('name')
    expect(group.find('label').exists()).toBe(false)
  })

  it('reads an item not in the week the same way: each label beside its value', () => {
    mountPage('exercise', 'pl')
    const rows = wrapper!.get('[data-testid="item-latest-plan"]')
    expect(rows.classes()).toContain('grid-cols-[var(--label-col)_minmax(0,1fr)]')
    expect(rows.findAll('dt').map((d) => d.text())).toContain('Measure')
  })
})

describe('notes', () => {
  it('read as written, formatted, and a click is in them: no Add or Edit notes (K254)', async () => {
    mountPage()
    await flushPromises()
    const notes = notesField()
    expect(notes.attributes('contenteditable')).toBe('true')
    expect(notes.html()).toContain('<strong>Hinge, don’t squat.</strong>')
    expect(notes.findAll('li').map((li) => li.text())).toEqual(['Brace'])
    expect(notes.get('a').attributes('href')).toBe('https://example.com/ks')
    expect(notes.attributes('aria-labelledby')).toBe(section('notes').get('h2').attributes('id'))
    // No hint under them (K264); "Add notes" shows only while they are empty (K262).
    expect(section('notes').text()).not.toContain('Select words')
    expect(notes.attributes('data-placeholder')).toBe('Add notes')
    // Its one button is Show in the week (K335).
    expect(
      section('notes')
        .findAll('button')
        .map((b) => b.attributes('role')),
    ).toEqual(['switch'])
    expect(section('notes').text()).not.toContain('Edit notes')
  })

  it('save when they lose focus, as markdown, not as you type (K259)', async () => {
    mountPage()
    await flushPromises()
    typeNotes(notesField().element, '**Hips** drive the bell.')
    await nextTick()
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toContain('Hinge')
    await leaveNotes(notesField().element)
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toBe('**Hips** drive the bell.')
    // A bold made with the FormatBar is saved the same way.
    const ed = editorOf(notesField().element)
    ed.chain().setTextSelection({ from: 16, to: 20 }).toggleItalic().run()
    await leaveNotes(notesField().element)
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toBe('**Hips** drive the *bell*.')
  })

  it('save what is typed when the page goes away with them still focused', async () => {
    mountPage()
    await flushPromises()
    typeNotes(notesField().element, 'Last words')
    await nextTick()
    wrapper!.unmount()
    wrapper = undefined
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toBe('Last words')
  })

  it('save what is typed when the tab is hidden, and nothing while it shows', async () => {
    mountPage()
    await flushPromises()
    typeNotes(notesField().element, 'Hidden tab')
    await nextTick()
    const state = vi.spyOn(document, 'visibilityState', 'get')
    try {
      state.mockReturnValue('visible')
      document.dispatchEvent(new Event('visibilitychange'))
      expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toContain('Hinge')
      state.mockReturnValue('hidden')
      document.dispatchEvent(new Event('visibilitychange'))
      expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toBe('Hidden tab')
    } finally {
      state.mockRestore()
    }
  })

  it('say "Add notes" when there are none, and clearing them saves nothing (K262)', async () => {
    mountPage('exercise', 'pu')
    await flushPromises()
    expect(wrapper!.get('[data-slot="notes-editor"]').attributes('data-empty')).toBe('true')
    typeNotes(notesField().element, 'Elbows in')
    await leaveNotes(notesField().element)
    expect(useDetailsStore().notesOf('exercise', 'pu', WEEK)).toBe('Elbows in')
    typeNotes(notesField().element, '')
    await leaveNotes(notesField().element)
    expect(useDetailsStore().get('exercise', 'pu', WEEK)).toEqual({})
  })

  it('read only, as written, for an item not in the week', () => {
    trackerView('exercise').plans['2026-10-19'] = [{ ...PU }]
    mountPage()
    expect(wrapper!.find('[data-testid="item-notes-field"]').exists()).toBe(false)
    const body = wrapper!.get('[data-testid="item-notes-body"]')
    expect(body.html()).toContain('<strong>Hinge, don’t squat.</strong>')
    const link = body.get('a')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer')
  })

  it('count from 19,000, and over 20,000 say so and save nothing until they fit', async () => {
    mountPage()
    await flushPromises()
    typeNotes(notesField().element, 'a'.repeat(18_999))
    await nextTick()
    expect(section('notes').text()).not.toContain('of 20,000 characters')
    typeNotes(notesField().element, 'a'.repeat(19_620))
    await nextTick()
    expect(section('notes').text()).toContain('19,620 of 20,000 characters')
    await leaveNotes(notesField().element)
    typeNotes(notesField().element, 'b'.repeat(20_140))
    await leaveNotes(notesField().element)
    expect(section('notes').text()).toContain(
      'These notes are 20,140 characters. Shorten them to 20,000 or fewer to save them.',
    )
    expect(notesField().attributes('aria-invalid')).toBe('true')
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toBe('a'.repeat(19_620))
    typeNotes(notesField().element, 'b'.repeat(20_000))
    await leaveNotes(notesField().element)
    expect(notesField().attributes('aria-invalid')).toBeUndefined()
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toBe('b'.repeat(20_000))
  })

  it('say when notes within the limit are still too big to save (32 KB)', async () => {
    mountPage()
    await flushPromises()
    // 12,000 characters of three bytes each: within 20,000, over the API's 32 KB.
    typeNotes(notesField().element, '€'.repeat(12_000))
    await leaveNotes(notesField().element)
    expect(section('notes').text()).toContain('These notes are too long to save. Shorten them.')
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toContain('Hinge')
  })

  it('say an item whose id has a slash can’t keep notes, and save nothing', async () => {
    trackerView('exercise').plans['2026-10-19']!.push({ ...PU, id: 'a/b', name: 'Slashed' })
    mountPage('exercise', 'a/b')
    await flushPromises()
    typeNotes(notesField().element, 'Elbows in')
    await leaveNotes(notesField().element)
    expect(section('notes').text()).toContain(
      'This item’s notes can’t be saved: its id has a slash in it.',
    )
    expect(useDetailsStore().get('exercise', 'a/b', WEEK)).toEqual({})
    await type(field('works'), 'Chest')
    expect(section('details').text()).toContain(
      'This item’s details can’t be saved: its id has a slash in it.',
    )
  })

  it('take the stored copy when it changes from elsewhere while being edited (a 409)', async () => {
    mountPage()
    await flushPromises()
    typeNotes(notesField().element, 'Mine')
    await nextTick()
    // The server's copy comes in after a conflict (sync's adoptTheirDetails).
    useDetailsStore().adoptItem('exercise', 'ks', WEEK, { notes: '*Theirs*' })
    await nextTick()
    expect(notesField().get('em').text()).toBe('Theirs')
    // The next keystroke builds on the server's version rather than overwriting it.
    editorOf(notesField().element).commands.insertContentAt(7, ', and more')
    await leaveNotes(notesField().element)
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toBe('*Theirs, and more*')
    // An error from notes too long goes when the stored copy replaces them: a cleared one here.
    typeNotes(notesField().element, 'x'.repeat(20_001))
    await leaveNotes(notesField().element)
    useDetailsStore().adoptItem('exercise', 'ks', WEEK, {})
    await nextTick()
    expect(notesField().text()).toBe('')
    expect(notesField().attributes('aria-invalid')).toBeUndefined()
  })
})

describe('Recommended days (K417)', () => {
  const days = () => wrapper!.get('[data-testid="item-days"]')
  const day = (name: string) =>
    days()
      .findAll('button')
      .find((b) => b.get('.sr-only').text() === name)!
  const of = (week: string) => useDetailsStore().recommendedDaysOf('exercise', 'ks', week)

  it('sits in the plan section, under its fields, and saves each press from this week on', async () => {
    mountPage()
    expect(section('plan').element.contains(days().element)).toBe(true)
    expect(days().get('[role="group"]').attributes('aria-labelledby')).toBeTruthy()
    await day('Saturday').trigger('click')
    await day('Wednesday').trigger('click')
    expect(day('Wednesday').attributes('aria-pressed')).toBe('true')
    expect(of(WEEK)).toEqual(['wed', 'sat'])
    expect(of('2026-10-26')).toEqual(['wed', 'sat'])
    expect(of('2026-10-12')).toEqual([])
    // The notes stay, and the plan is untouched.
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toContain('Hinge')
    expect(stored()).toEqual(KS)
    await day('Saturday').trigger('click')
    expect(of(WEEK)).toEqual(['wed'])
  })

  it('is there on a food’s and a cardio item’s page too', () => {
    mountPage('diet', 'fish')
    expect(days().findAll('button')).toHaveLength(7)
    wrapper!.unmount()
    mountPage('cardio', 'ru')
    expect(days().findAll('button')).toHaveLength(7)
  })

  it('says what the goal and the days mean together, only while they differ (K429)', async () => {
    mountPage()
    const line = () => days().find('[data-slot="days-field-hint"]')
    // Three times a week, and no days: nothing to say.
    expect(line().exists()).toBe(false)
    await day('Monday').trigger('click')
    expect(line().text()).toBe('This day, and any 2 others.')
    expect(days().get('[role="group"]').attributes('aria-describedby')).toBe(
      line().attributes('id'),
    )
    await day('Wednesday').trigger('click')
    expect(line().text()).toBe('These 2 days, and any 1 other.')
    await day('Friday').trigger('click')
    expect(line().exists()).toBe(false)
    await day('Saturday').trigger('click')
    expect(line().text()).toBe('Any 3 of these 4 days.')
    // It follows the goal too, and the days never change it.
    expect(stored().target).toBe(3)
    useTrackersStore().changeTarget('exercise', 'ks', 2, 2)
    await nextTick()
    expect(line().text()).toBe('These 4 days, and any 1 other.')
  })

  it('says why when the days can’t be saved', async () => {
    mountPage()
    vi.spyOn(useDetailsStore(), 'setRecommendedDays').mockReturnValue(false)
    await day('Monday').trigger('click')
    expect(days().get('[data-slot="days-field-hint"]').classes()).toContain('text-error-ink')
    expect(day('Monday').attributes('aria-pressed')).toBe('false')
  })

  it('shows them in the plan’s rows, with nothing to press, for an item not in the week', () => {
    useDetailsStore().setRecommendedDays('exercise', 'pl', '2026-10-05', ['wed', 'sat'])
    mountPage('exercise', 'pl')
    expect(wrapper!.find('[data-testid="item-days"]').exists()).toBe(false)
    expect(pairsOf(section('plan').get('dl'))).toContainEqual(['Recommended', 'Wed and Sat'])
  })
})

describe('Show in the week (K335)', () => {
  const shown = () => wrapper!.get('[data-testid="item-notes-shown"]')

  it('sits on the Notes heading’s line, on by default, after the heading it reads with', () => {
    mountPage()
    const head = section('notes').get('[data-slot="item-section-head"]')
    expect(head.element.children[0]!.tagName).toBe('H2')
    expect(head.element.children[1]).toBe(shown().element)
    expect(shown().attributes('role')).toBe('switch')
    expect(shown().text()).toBe('Show in the week')
    expect(shown().attributes('aria-checked')).toBe('true')
    // As tall as the heading's line, so Notes stands level with the other column's heading.
    expect(shown().classes()).toContain('my-[calc((var(--set-h2)*1.25-var(--edit-ib))/2)]')
    expect(shown().classes()).toContain('print:hidden')
  })

  it('hides the notes from this week and the weeks after, saved at once, the notes kept', async () => {
    mountPage()
    await shown().trigger('click')
    const details = useDetailsStore()
    expect(shown().attributes('aria-checked')).toBe('false')
    expect(details.notesHiddenOf('exercise', 'ks', WEEK)).toBe(true)
    expect(details.notesHiddenOf('exercise', 'ks', '2026-10-26')).toBe(true)
    expect(details.notesHiddenOf('exercise', 'ks', '2026-10-12')).toBe(false)
    expect(details.notesOf('exercise', 'ks', WEEK)).toContain('Hinge, don’t squat.')
    expect(notesField().html()).toContain('<strong>Hinge, don’t squat.</strong>')
    await shown().trigger('click')
    expect(shown().attributes('aria-checked')).toBe('true')
    expect(details.notesHiddenOf('exercise', 'ks', WEEK)).toBe(false)
  })

  it('follows the week it was opened from: an earlier week keeps its own', async () => {
    useDetailsStore().adopt({
      exercise: {
        ks: { [SEED]: { notes: 'October' }, [WEEK]: { notes: 'Now', notesHidden: true } },
      },
    })
    usePlannerStore().prevWeek()
    mountPage()
    expect(shown().attributes('aria-checked')).toBe('true')
    await shown().trigger('click')
    const details = useDetailsStore()
    expect(details.notesHiddenOf('exercise', 'ks', '2026-10-12')).toBe(true)
    expect(details.get('exercise', 'ks', WEEK)).toEqual({ notes: 'Now', notesHidden: true })
    expect(details.notesHiddenOf('exercise', 'ks', SEED)).toBe(false)
  })

  it('is not there for a new item, nor for an item not in the week', () => {
    wrapper = mount(ItemPage, { props: { section: 'exercise' }, attachTo: document.body })
    expect(wrapper.find('[data-testid="item-notes-shown"]').exists()).toBe(false)
    expect(wrapper.find('[data-slot="item-section-head"]').exists()).toBe(false)
    wrapper.unmount()
    trackerView('exercise').plans['2026-10-19'] = [{ ...PU }]
    mountPage()
    expect(wrapper!.find('[data-testid="item-notes-shown"]').exists()).toBe(false)
    expect(section('notes').get('h2').text()).toBe('Notes')
  })
})

describe('details', async () => {
  it('shows the type’s fields from the registry, plain, each saving when it loses focus', async () => {
    mountPage()
    const labels = section('details')
      .findAll('label')
      .map((l) => l.text())
    expect(labels).toEqual(['Equipment', 'Muscle groups', 'Link'])
    expect(field('equipment').element.value).toBe('16 kg kettlebell')
    // Plain words with a hint when empty (K262).
    expect(field('works').attributes('data-plain')).toBeDefined()
    expect(field('works').attributes('placeholder')).toBe('Add muscle groups')
    expect(field('link').attributes('placeholder')).toBe('Add a link')
    // Typing alone saves nothing; leaving the field saves it.
    field('works').element.value = 'Glutes'
    await field('works').trigger('input')
    expect(useDetailsStore().fieldOf('exercise', 'ks', WEEK, 'works')).toBe('')
    await type(field('works'), 'Glutes, hamstrings ')
    expect(useDetailsStore().fieldOf('exercise', 'ks', WEEK, 'works')).toBe('Glutes, hamstrings')
    expect(field('works').element.value).toBe('Glutes, hamstrings ')
    // One field to a line, each label beside its value (K321).
    expect(field('link').element.closest('[data-beside]')).not.toBeNull()
  })

  it('says a field over 500 characters is too long, and saves nothing until it fits', async () => {
    mountPage()
    await type(field('works'), 'w'.repeat(540))
    expect(section('details').text()).toContain(
      'This is 540 characters. Shorten it to 500 or fewer to save it.',
    )
    expect(useDetailsStore().fieldOf('exercise', 'ks', WEEK, 'works')).toBe('')
    await type(field('works'), 'w'.repeat(500))
    expect(field('works').attributes('aria-invalid')).toBeUndefined()
    expect(useDetailsStore().fieldOf('exercise', 'ks', WEEK, 'works')).toBe('w'.repeat(500))
  })

  it('says when a field fits but the item’s details would be too big to save', async () => {
    useDetailsStore().setNotes('exercise', 'ks', WEEK, '€'.repeat(10_500))
    mountPage()
    await type(field('works'), '€'.repeat(500))
    expect(section('details').text()).toContain(
      'These details are too long to save. Shorten them or the notes.',
    )
  })

  it('offers a web address in the Link field as a link to a new tab, and nothing else', async () => {
    mountPage()
    expect(wrapper!.find('[data-testid="item-link-open"]').exists()).toBe(false)
    await type(field('link'), 'https://www.youtube.com/watch?v=swing-form')
    const open = wrapper!.get('[data-testid="item-link-open"]')
    expect(open.text()).toBe('Open youtube.com in a new tab')
    expect(open.attributes('href')).toBe('https://www.youtube.com/watch?v=swing-form')
    expect(open.attributes('target')).toBe('_blank')
    expect(open.attributes('rel')).toBe('noopener noreferrer')
    await type(field('link'), 'javascript:alert(1)')
    expect(wrapper!.find('[data-testid="item-link-open"]').exists()).toBe(false)
  })

  it('takes a field’s stored copy when it changes from elsewhere', async () => {
    mountPage()
    await type(field('works'), 'w'.repeat(501))
    useDetailsStore().adoptItem('exercise', 'ks', WEEK, { fields: { works: 'Grip' } })
    await nextTick()
    expect(field('works').element.value).toBe('Grip')
    expect(field('equipment').element.value).toBe('')
    expect(field('works').attributes('aria-invalid')).toBeUndefined()
  })

  it('prints each filled field as its label over its value', async () => {
    mountPage()
    const paper = section('details').get('dl')
    expect(paper.classes()).toContain('print:flex')
    expect(paper.findAll('dt').map((d) => d.text())).toEqual(['Equipment'])
    expect(paper.get('dd').text()).toBe('16 kg kettlebell')
  })
})

describe('the line saying whose notes and details the page shows (option B, 261129-week-notes)', () => {
  const line = () => wrapper!.get('[data-testid="item-week-line"]').text()

  it('says nothing on this week: the sentence John called superfluous is gone (K318)', () => {
    mountPage()
    expect(wrapper!.find('[data-testid="item-week-line"]').exists()).toBe(false)
    expect(wrapper!.text()).not.toContain('Notes and details for this week')
  })

  it('says an edit on an earlier week changes only that week', () => {
    usePlannerStore().prevWeek()
    mountPage()
    expect(line()).toBe(
      'Notes and details for the week of 12 October. Changes apply to that week only.',
    )
  })

  it('says nothing on a later week either, as an edit there carries on (K318)', () => {
    usePlannerStore().nextWeek()
    mountPage()
    expect(wrapper!.find('[data-testid="item-week-line"]').exists()).toBe(false)
  })

  it('goes while arranging, where the arranging line takes its place', async () => {
    usePlannerStore().prevWeek()
    mountPage()
    expect(wrapper!.find('[data-testid="item-week-line"]').exists()).toBe(true)
    await wrapper!.get('[data-testid="item-arrange"]').trigger('click')
    expect(wrapper!.find('[data-testid="item-week-line"]').exists()).toBe(false)
  })
})

describe('another week’s notes and details', () => {
  beforeEach(() => {
    useDetailsStore().adopt({
      exercise: {
        ks: {
          [SEED]: { notes: 'October', fields: { equipment: '12 kg' } },
          '2026-10-12': { notes: 'The week before', fields: { equipment: '16 kg' } },
        },
      },
    })
    usePlannerStore().prevWeek()
  })

  it('reads the notes, the details and the printed details of the week it was opened from', async () => {
    mountPage()
    await flushPromises()
    expect(notesField().text()).toBe('The week before')
    expect(field('equipment').element.value).toBe('16 kg')
    expect(section('details').get('dl').get('dd').text()).toBe('16 kg')
  })

  it('saves an edit there to that week only: this week keeps its notes and details', async () => {
    mountPage()
    await flushPromises()
    typeNotes(notesField().element, 'Edited')
    await leaveNotes(notesField().element)
    await type(field('equipment'), '20 kg')
    const details = useDetailsStore()
    expect(details.get('exercise', 'ks', '2026-10-12')).toEqual({
      notes: 'Edited',
      fields: { equipment: '20 kg' },
    })
    expect(details.get('exercise', 'ks', WEEK)).toEqual({
      notes: 'The week before',
      fields: { equipment: '16 kg' },
    })
    expect(details.notesOf('exercise', 'ks', SEED)).toBe('October')
  })
})

describe('this week’s plan', async () => {
  it('has the Edit dialog’s controls without Name and Note, and no line under its heading', () => {
    mountPage()
    const plan = section('plan')
    expect(wrapper!.find('[data-testid="item-plan-line"]').exists()).toBe(false)
    // The numbers as a row of boxes, each label over its own (K406); the choices after it.
    expect(tableHeads()).toEqual(['Sets', 'Reps', 'Times a week'])
    expect(plan.findAll('[data-slot="plan-box"]')).toHaveLength(3)
    expect(plan.find('table').exists()).toBe(false)
    expect(['sets', 'reps', 'target'].map(headingOf)).toEqual(['Sets', 'Reps', 'Times a week'])
    // The three numbers' labels come first, then the choices' (Measure, Sides, Weight).
    expect(
      plan
        .findAll('label, [data-slot="segmented-control-label"], [data-slot="stepper-label"]')
        .map((l) => l.text()),
    ).toEqual(['Sets', 'Reps', 'Times a week', 'Measure', 'Sides', 'Weight'])
    expect(field('sets').element.value).toBe('3')
    expect(field('reps').element.value).toBe('15')
    // Times a week typed like Sets, no − and + (K266).
    expect(field('target').element.value).toBe('3')
    expect(plan.find('button[aria-label="More times a week"]').exists()).toBe(false)
    // Weight: In kg, with its number beside the switch (K268).
    const mode = plan.get('[data-field="weight-mode"]')
    expect(mode.findAll('button').map((b) => b.text())).toEqual(['Bodyweight', 'In kg'])
    expect(mode.get('[aria-pressed="true"], [data-state="on"]').text()).toBe('In kg')
    expect(field('weight').element.value).toBe('16')
    expect(field('weight').attributes('aria-label')).toBe('Weight in kg')
    expect(plan.find('input[id$="-name"]').exists()).toBe(false)
  })

  it('puts the kg number in a box of its own right after In kg, "kg" inside it (K329)', () => {
    mountPage()
    const mode = section('plan').get('[data-field="weight-mode"]')
    const box = mode.get('[data-slot="kg-field"]')
    // In the choice's line, right after its segments.
    const segments = mode.get('[role="group"], [data-slot="segmented-control-value"] > *')
    expect(box.element.previousElementSibling).toBe(segments.element)
    expect(box.classes()).toEqual(
      expect.arrayContaining(['border', 'border-control-border', 'bg-panel', 'h-(--set-control)']),
    )
    expect(box.get('input').element).toBe(field('weight').element)
    expect(box.get('input').attributes('data-plain')).toBeUndefined()
    const suffix = box.get('span[aria-hidden="true"]')
    expect(suffix.text()).toBe('kg')
    expect(suffix.classes()).toContain('text-ink-secondary')
    expect(box.element.lastElementChild).toBe(suffix.element)
  })

  it('switches Weight to Bodyweight and back, saying so when In kg is left empty (K268)', async () => {
    mountPage()
    const segment = (label: string) =>
      section('plan')
        .findAll('button')
        .find((b) => b.text() === label)!
    await segment('Bodyweight').trigger('click')
    expect(stored().weight).toBeUndefined()
    expect(wrapper!.find('input[data-field="weight"]').exists()).toBe(false)
    await segment('In kg').trigger('click')
    await nextTick()
    // In kg saves nothing until a number is typed; leaving it empty says so.
    expect(document.activeElement).toBe(field('weight').element)
    expect(stored().weight).toBeUndefined()
    await field('weight').trigger('blur')
    expect(section('plan').text()).toContain('Enter a weight.')
    expect(field('weight').attributes('aria-invalid')).toBe('true')
    await type(field('weight'), '12')
    expect(stored().weight).toBe(12)
    expect(section('plan').text()).not.toContain('Enter a weight.')
  })

  it('takes whole numbers in Sets, Reps and Times a week, saving nothing until one is (K269)', async () => {
    mountPage()
    await type(field('sets'), '2.5')
    expect(field('sets').element.value).toBe('2.5')
    expect(section('plan').text()).toContain('Enter a whole number.')
    expect(stored().sets).toBe(3)
    await type(field('sets'), 'abc4')
    expect(field('sets').element.value).toBe('4')
    expect(stored().sets).toBe(4)
    await type(field('target'), '2,5')
    expect(section('plan').text()).toContain('Enter a whole number.')
    expect(stored().target).toBe(3)
    await type(field('target'), '9')
    expect(section('plan').text()).toContain('Enter 7 or fewer.')
    expect(stored().target).toBe(3)
    // Left empty, it takes the saved number back.
    await type(field('target'), '')
    expect(field('target').element.value).toBe('3')
    expect(section('plan').text()).not.toContain('Enter 7 or fewer.')
    await type(field('target'), '0')
    expect(stored().target).toBe(0)
  })

  it('counts an edit on a Wednesday from Wednesday, keeping Monday’s and Tuesday’s values (D5)', async () => {
    mountPage()
    await type(field('sets'), '5')
    await type(field('target'), '4')
    const trackers = useTrackersStore()
    const ks = (day: number) =>
      trackers.dayItemsOf('exercise', day, WEEK).find((it) => it.id === 'ks') as Exercise
    expect([0, 1, 2, 6].map((d) => [ks(d).sets, ks(d).target])).toEqual([
      [3, 3],
      [3, 3],
      [5, 4],
      [5, 4],
    ])
    expect(trackers.daysOf('exercise', WEEK)).toEqual({
      '0': { ks: { sets: 3, target: 3 } },
      '1': { ks: { sets: 3, target: 3 } },
    })
    // The page shows the plan as it stands from today.
    expect(field('sets').element.value).toBe('5')
  })

  it('applies each change to this week’s plan at once', async () => {
    mountPage()
    await type(field('sets'), '4')
    expect(stored().sets).toBe(4)
    await type(field('reps'), '20')
    expect(stored().reps).toBe(20)
    await type(field('weight'), '20,5')
    expect(field('weight').element.value).toBe('20.5')
    expect(stored().weight).toBe(20.5)
    await section('plan')
      .findAll('button')
      .find((b) => b.text() === 'Each side')!
      .trigger('click')
    expect(stored().perSide).toBe(true)
    await section('plan')
      .findAll('button')
      .find((b) => b.text() === 'Time')!
      .trigger('click')
    expect(stored().duration).toBe(20)
    expect(section('plan').text()).toContain('Seconds')
    expect(section('plan').text()).toContain('Sides')
    await type(field('target'), '4')
    expect(stored().target).toBe(4)
    // The week before keeps its own plan.
    expect(trackerView('exercise').plans['2026-10-12']![0]!.sets).toBe(3)
  })

  it('offers Reps, Time, Steps and Run, and counts steps under their own word (K238)', async () => {
    mountPage()
    const measure = section('plan').get('[data-field="measure"]')
    expect(measure.findAll('button').map((b) => b.text())).toEqual(['Reps', 'Time', 'Steps', 'Run'])
    await measure
      .findAll('button')
      .find((b) => b.text() === 'Steps')!
      .trigger('click')
    expect(stored()).toMatchObject({ measure: 'steps', sets: 3, reps: 15 })
    expect(headingOf('reps')).toBe('Steps')
    expect(tableHeads()).toEqual(['Sets', 'Steps', 'Times a week'])
    await measure
      .findAll('button')
      .find((b) => b.text() === 'Time')!
      .trigger('click')
    expect(tableHeads()).toEqual(['Sets', 'Seconds', 'Times a week'])
  })

  it('greys out Sets, the amount and Sides on a run, keeping Weight and Times a week (K239)', async () => {
    mountPage()
    const segment = (label: string) =>
      section('plan')
        .findAll('button')
        .find((b) => b.text() === label)!
    await segment('Each side').trigger('click')
    await segment('Run').trigger('click')
    // The store keeps a run's weight and goal alone.
    expect(stored()).toEqual({
      id: 'ks',
      name: 'Kettlebell swings',
      measure: 'run',
      reps: 0,
      weight: 16,
      target: 3,
    })
    for (const key of ['sets', 'reps']) {
      expect(field(key).element.value).toBe('')
      expect(field(key).attributes('disabled')).toBeDefined()
      // Its box and its label fade together (K241).
      expect(field(key).element.closest('[data-slot="plan-box-field"]')!.className).toContain(
        'opacity-40',
      )
    }
    const sides = section('plan').get('[data-field="sides"]')
    expect(sides.classes()).toContain('opacity-40')
    expect(sides.findAll('button').every((b) => b.attributes('disabled') !== undefined)).toBe(true)
    expect(segment('Per set').attributes('aria-pressed')).toBe('true')
    expect(field('weight').attributes('disabled')).toBeUndefined()
    await type(field('weight'), '20')
    expect(stored().weight).toBe(20)
    // Back to Reps: the sets, reps and sides the run emptied come back.
    await segment('Reps').trigger('click')
    expect(field('sets').element.value).toBe('3')
    expect(field('reps').attributes('disabled')).toBeUndefined()
    expect(stored()).toMatchObject({ sets: 3, reps: 15, perSide: true, weight: 20 })
    expect(stored()).not.toHaveProperty('measure')
  })

  it('opens a run as a run, and starts it at one set of one rep as Reps (K104)', async () => {
    trackerView('exercise').plans['2026-10-19'] = [
      { id: 'ks', name: 'Park run', measure: 'run', reps: 0, target: 2 },
    ]
    mountPage()
    expect(field('sets').attributes('disabled')).toBeDefined()
    await section('plan')
      .findAll('button')
      .find((b) => b.text() === 'Reps')!
      .trigger('click')
    expect([field('sets').element.value, field('reps').element.value]).toEqual(['1', '1'])
    expect(stored()).toMatchObject({ sets: 1, reps: 1, perSide: false, target: 2 })
  })

  it('shows the TextField’s error for a number that isn’t valid, and changes nothing', async () => {
    mountPage()
    await type(field('sets'), '25')
    expect(section('plan').text()).toContain('This is 25 sets. Enter 20 or fewer.')
    expect(field('sets').attributes('aria-invalid')).toBe('true')
    expect(stored().sets).toBe(3)
    await type(field('sets'), '5')
    expect(stored().sets).toBe(5)
    await type(field('weight'), '600')
    expect(section('plan').text()).toContain('This is 600 kg. Enter 500 or fewer.')
    expect(stored().weight).toBe(16)
    await type(field('weight'), '')
    expect(stored().weight).toBeUndefined()
    await section('plan')
      .findAll('button')
      .find((b) => b.text() === 'Time')!
      .trigger('click')
    await type(field('reps'), '4000')
    expect(section('plan').text()).toContain('This is 4,000 seconds. Enter 3,600 or fewer.')
    expect(stored().duration).toBe(15)
  })

  it('reloads its controls when the plan changes from elsewhere', async () => {
    mountPage()
    await type(field('sets'), '25')
    trackerView('exercise').updateItem('ks', { ...KS, perSide: false, sets: 6 })
    await nextTick()
    expect(field('sets').element.value).toBe('6')
    expect(field('sets').attributes('aria-invalid')).toBeUndefined()
  })

  it('names another week when opened from one', () => {
    usePlannerStore().prevWeek()
    mountPage()
    expect(section('plan').get('h2').text()).toBe('Plan for the week of 12 October')
    expect(wrapper!.find('[data-testid="item-plan-line"]').exists()).toBe(false)
  })

  it('has a Measure and a goal in days a week for a food (K424, K428)', async () => {
    mountPage('diet', 'fish')
    expect(wrapper!.get('[data-testid="item-type"]').text()).toBe('Food')
    expect(wrapper!.findAll('[data-testid="item-chip"]')).toHaveLength(0)
    const plan = section('plan')
    expect(plan.findAll('input[data-field]').map((i) => i.attributes('data-field'))).toEqual([
      'target',
    ])
    // A sentence with one box in it, under Measure, and no row of boxes.
    expect(tableHeads()).toEqual([])
    expect(goalWords()).toBe('[Days a week] days a week')
    const measures = plan.findAll('[data-field="measure"] button')
    expect(measures.map((b) => [b.text(), b.attributes('aria-pressed')])).toEqual([
      ['Yes or no', 'true'],
      ['Traffic light', 'false'],
      ['Count', 'false'],
    ])
    await type(field('target'), '1')
    expect(trackerView('diet').plans['2026-10-19']![0]!.target).toBe(1)
    expect(
      section('details')
        .findAll('label')
        .map((l) => l.text()),
    ).toEqual(['A serving', 'Examples'])
    expect(wrapper!.find('[data-testid="item-link-open"]').exists()).toBe(false)
  })

  it('makes a food a count, with a target for the day and a unit (K424)', async () => {
    mountPage('diet', 'fish')
    const fish = () => trackerView('diet').plans['2026-10-19']!.find((f) => f.id === 'fish')!
    const measure = (label: string) =>
      section('plan')
        .findAll('[data-field="measure"] button')
        .find((b) => b.text() === label)!
        .trigger('click')
    await measure('Count')
    expect(goalWords()).toBe('[Target a day] [Unit] a day, on [Days a week] days a week')
    expect(field('unit').attributes('placeholder')).toBe('e.g. cups')
    expect(fish()).toMatchObject({ measure: 'count', perDay: 1 })
    // The whole week's, from whatever day it was made: no earlier day keeps another target.
    expect(useTrackersStore().daysOf('diet')).toEqual({})
    await type(field('perDay'), '5')
    await type(field('unit'), ' cups ')
    expect(fish()).toMatchObject({ measure: 'count', perDay: 5, unit: 'cups' })
    // A unit is a word (K428): "3" stays as typed, says so and saves nothing.
    await type(field('unit'), '3')
    expect(section('plan').text()).toContain('Enter a word, such as cups.')
    expect(field('unit').attributes('aria-invalid')).toBe('true')
    expect(field('unit').element.value).toBe('3')
    expect(fish()).toMatchObject({ perDay: 5, unit: 'cups' })
    await type(field('unit'), 'cups')
    expect(section('plan').text()).not.toContain('Enter a word')
    // A wrong number says so and saves nothing; an emptied one takes the saved number back.
    await type(field('perDay'), '25')
    expect(section('plan').text()).toContain('Enter 20 or fewer.')
    expect(fish()).toMatchObject({ perDay: 5 })
    await type(field('perDay'), '0')
    expect(section('plan').text()).toContain('Enter 1 or more.')
    await type(field('perDay'), '')
    expect(field('perDay').element.value).toBe('5')
    // A traffic light keeps neither, but the form does, so Count again brings them back.
    await measure('Traffic light')
    expect(fish()).toEqual({
      id: 'fish',
      name: fish().name,
      target: fish().target,
      measure: 'light',
    })
    expect(goalWords()).toBe('[Days a week] days a week')
    await measure('Count')
    expect(fish()).toMatchObject({ measure: 'count', perDay: 5, unit: 'cups' })
    await measure('Yes or no')
    expect(fish()).toEqual({ id: 'fish', name: fish().name, target: fish().target })
  })
})

describe('the plan on a narrow page (K348)', () => {
  /** The page's content width, as a ResizeObserver reports it to the page. */
  let report: ((width: number) => void) | undefined
  let observed = 0
  let disconnected = 0
  beforeEach(() => {
    report = undefined
    observed = 0
    disconnected = 0
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly callback: ResizeObserverCallback) {}
        observe(el: Element): void {
          observed++
          report = (width) =>
            this.callback(
              [{ target: el, contentRect: { width } as DOMRectReadOnly } as ResizeObserverEntry],
              this as unknown as ResizeObserver,
            )
        }
        unobserve(): void {}
        disconnect(): void {
          disconnected++
        }
      },
    )
  })

  it('rows under 440px of content, the boxes from 440px; nothing measured yet keeps the boxes', async () => {
    mountPage()
    await nextTick()
    expect(observed).toBe(1)
    const plan = () => section('plan')
    expect(plan().find('[data-slot="plan-boxes"]').exists()).toBe(true)
    report!(358)
    await nextTick()
    expect(plan().find('[data-slot="plan-boxes"]').exists()).toBe(false)
    expect(
      plan()
        .findAll('[data-slot="plan-row"] label')
        .map((l) => l.text()),
    ).toEqual(['Sets', 'Reps', 'Times a week'])
    // The same box, its value and its id: only the layout changed.
    expect(field('sets').element.value).toBe('3')
    expect(field('sets').attributes('id')).toMatch(/-sets$/)
    report!(439.5)
    await nextTick()
    expect(plan().find('[data-slot="plan-boxes"]').exists()).toBe(false)
    report!(440)
    await nextTick()
    expect(plan().find('[data-slot="plan-boxes"]').exists()).toBe(true)
    report!(0)
    await nextTick()
    expect(plan().find('[data-slot="plan-boxes"]').exists()).toBe(true)
  })

  it('a new cardio item measures too, and leaving stops measuring', async () => {
    wrapper = mount(ItemPage, { props: { section: 'cardio' }, attachTo: document.body })
    await nextTick()
    report!(300)
    await nextTick()
    expect(
      section('plan')
        .findAll('[data-slot="plan-row"] label')
        .map((l) => l.element.firstChild!.textContent!.trim()),
    ).toEqual(['Time', 'Distance', 'Times a week'])
    wrapper.unmount()
    wrapper = undefined
    expect(disconnected).toBe(1)
  })
})

describe('a cardio item (K90)', () => {
  const runs = () => trackerView('cardio').plans['2026-10-19']!

  it('has its type, Minutes and Distance in km, and the goal; Route and Link as details', () => {
    mountPage('cardio', 'ru')
    expect(wrapper!.get('[data-testid="item-type"]').text()).toBe('Cardio')
    const plan = section('plan')
    // Its numbers in boxes, in its own terms (K406).
    expect(tableHeads()).toEqual(['Minutes', 'Distance in km', 'Times a week'])
    expect(['minutes', 'distance', 'target'].map(headingOf)).toEqual([
      'Minutes',
      'Distance in km',
      'Times a week',
    ])
    expect(field('minutes').element.value).toBe('30')
    expect(field('distance').element.value).toBe('5')
    expect(plan.find('[data-slot="segmented-control"]').exists()).toBe(false)
    expect(
      section('details')
        .findAll('label')
        .map((l) => l.text()),
    ).toEqual(['Route', 'Link'])
    expect(field('route').element.value).toBe('Round the park')
  })

  it('applies each change to this week’s plan at once, blank leaving an amount out', async () => {
    mountPage('cardio', 'ru')
    await type(field('minutes'), '42.5')
    expect(runs()[0]!.duration).toBe(2550)
    await type(field('distance'), '7,25')
    expect(field('distance').element.value).toBe('7.25')
    expect(runs()[0]!.distance).toBe(7.25)
    await type(field('minutes'), '')
    expect(runs()[0]).toEqual({ id: 'ru', name: 'Running', distance: 7.25, target: 3 })
    await type(field('target'), '4')
    expect(runs()[0]!.target).toBe(4)
    // The week before keeps its own plan.
    expect(trackerView('cardio').plans['2026-10-12']![1]).toEqual(RUN)
  })

  it('says when a time or a distance is over its limit, and changes nothing', async () => {
    mountPage('cardio', 'ru')
    await type(field('minutes'), '1500')
    expect(section('plan').text()).toContain('This is 1,500 minutes. Enter 1,440 or fewer.')
    expect(field('minutes').attributes('aria-invalid')).toBe('true')
    await type(field('distance'), '1200')
    expect(section('plan').text()).toContain('This is 1,200 km. Enter 1,000 or fewer.')
    expect(runs()[0]).toEqual(RUN)
    await type(field('minutes'), '20')
    expect(runs()[0]).toEqual(RUN)
    await type(field('distance'), '4')
    expect(runs()[0]).toEqual({ ...RUN, duration: 1200, distance: 4 })
  })

  it('reloads its controls when the plan changes from elsewhere', async () => {
    mountPage('cardio', 'ru')
    await type(field('minutes'), '5000')
    trackerView('cardio').updateItem('ru', { name: 'Running', duration: 1830 })
    await nextTick()
    expect(field('minutes').element.value).toBe('30.5')
    expect(field('minutes').attributes('aria-invalid')).toBeUndefined()
    expect(field('distance').element.value).toBe('')
  })

  it('shows its latest plan as words when it isn’t in the week', () => {
    mountPage('cardio', 'cy')
    const dl = section('plan').get('dl')
    expect(pairsOf(dl)).toEqual([
      ['Minutes', '90.5'],
      ['Times a week', '2'],
    ])
    trackerView('cardio').plans['2026-10-12']![0] = {
      id: 'cy',
      name: 'Cycling',
      distance: 40,
      target: 2,
    }
  })

  it('writes only the distance of a latest plan with no time', async () => {
    trackerView('cardio').plans['2026-10-12']![0] = {
      id: 'cy',
      name: 'Cycling',
      distance: 40,
      target: 2,
    }
    mountPage('cardio', 'cy')
    expect(pairsOf(section('plan').get('dl'))).toEqual([
      ['Distance in km', '40'],
      ['Times a week', '2'],
    ])
  })

  it('names cardio pages in its arranging line', async () => {
    mountPage('cardio', 'ru')
    await wrapper!.get('[data-testid="item-arrange"]').trigger('click')
    expect(wrapper!.get('[data-testid="item-arrange-line"]').text()).toBe(
      'Drag a section by its grip to move it. Every cardio page follows this layout.',
    )
  })
})

describe('a mobility item (W8)', () => {
  it('has an exercise’s plan fields without Weight, and its latest plan without one', () => {
    const trackers = useTrackersStore()
    const id = trackers.createTracker({ name: 'Mobility', kind: 'mobility' })!
    trackerView(id).plans = {
      '2026-10-12': [{ id: 'hip', name: 'Hip hold', sets: 2, reps: 0, duration: 45, target: 3 }],
      '2026-10-19': [{ id: 'cat', name: 'Cat-cow', sets: 3, reps: 10, target: 3 }],
    }
    wrapper = mount(ItemPage, { props: { section: id, itemId: 'cat' }, attachTo: document.body })
    expect(wrapper.get('[data-testid="item-type"]').text()).toBe('Exercise')
    expect(wrapper.find('input[data-field="weight"]').exists()).toBe(false)
    expect(field('sets').element.value).toBe('3')
    expect(field('reps').element.value).toBe('10')
    wrapper.unmount()
    wrapper = mount(ItemPage, { props: { section: id, itemId: 'hip' }, attachTo: document.body })
    const dl = section('plan').get('dl')
    expect(pairsOf(dl)).toEqual([
      ['Sets', '2'],
      ['Measure', 'Time'],
      ['Seconds', '45'],
      ['Sides', 'Per set'],
      ['Times a week', '3'],
    ])
  })
})

describe('an item not in the week, by measure', () => {
  it('words a steps item’s amount as Steps, and a run without sets, an amount or sides', () => {
    trackerView('exercise').plans['2026-10-19'] = [{ ...PU }]
    trackerView('exercise').plans['2026-10-12'] = [
      { id: 'ks', name: 'Walking lunges', measure: 'steps', sets: 3, reps: 20, target: 2 },
    ]
    mountPage()
    const rows = () => pairsOf(section('plan').get('dl'))

    expect(rows()).toEqual([
      ['Sets', '3'],
      ['Measure', 'Steps'],
      ['Steps', '20'],
      ['Weight in kg', 'Bodyweight'],
      ['Sides', 'Per set'],
      ['Times a week', '2'],
    ])
    wrapper!.unmount()
    trackerView('exercise').plans['2026-10-12'] = [
      { id: 'ks', name: 'Park run', measure: 'run', reps: 0, weight: 8, target: 2 },
    ]
    mountPage()
    expect(rows()).toEqual([
      ['Measure', 'Run'],
      ['Weight in kg', '8'],
      ['Times a week', '2'],
    ])
  })
})

describe('an item not in the week', () => {
  it('shows its latest plan as words, read-only, notes and details too', () => {
    trackerView('exercise').plans['2026-10-19'] = [{ ...PU }]
    mountPage()
    const plan = section('plan')
    expect(plan.get('h2').text()).toBe('Latest plan')
    // One line under the name says it for the plan, the notes and the details (option B).
    expect(wrapper!.find('[data-testid="item-plan-line"]').exists()).toBe(false)
    expect(wrapper!.get('[data-testid="item-week-line"]').text()).toBe(
      'Kettlebell swings isn’t in this week’s plan. Its plan, notes and details are from the week of 12 October.',
    )
    const dl = plan.get('[data-testid="item-latest-plan"]')
    expect(dl.element.tagName).toBe('DL')
    expect(pairsOf(dl)).toEqual([
      ['Sets', '3'],
      ['Measure', 'Reps'],
      ['Reps', '15'],
      ['Weight in kg', '16'],
      ['Sides', 'Per set'],
      ['Times a week', '3'],
    ])
    expect(plan.findAll('input, button')).toHaveLength(0)
    // Notes and details are read-only too, from the latest plan's week: an edit here would land
    // on a week whose plan doesn't hold the item (F4).
    expect(wrapper!.get('[data-testid="item-notes-body"]').text()).toContain('Hinge, don’t squat.')
    expect(section('notes').findAll('button, textarea, [contenteditable]')).toHaveLength(0)
    expect(section('details').findAll('input')).toHaveLength(0)
    expect(pairsOf(section('details').get('[data-testid="item-latest-details"]'))).toEqual([
      ['Equipment', '16 kg kettlebell'],
    ])
  })

  it('reads its notes and details from the latest plan’s week, not the week opened', () => {
    trackerView('exercise').plans['2026-10-19'] = [{ ...PU }]
    useDetailsStore().adopt({
      exercise: {
        ks: {
          [SEED]: { notes: 'October' },
          '2026-10-12': { notes: 'Its last week' },
          [WEEK]: { notes: 'After it left the plan' },
        },
      },
    })
    mountPage()
    expect(wrapper!.get('[data-testid="item-notes-body"]').text()).toBe('Its last week')
  })

  it('says so when that week has no notes or details', () => {
    trackerView('exercise').plans['2026-10-19'] = [{ ...PU }]
    useDetailsStore().adopt({ exercise: {} })
    mountPage()
    expect(section('notes').text()).toContain('No notes.')
    expect(section('details').text()).toContain('No details.')
  })

  it('writes a timed exercise’s settings, and names another week it was opened from', () => {
    usePlannerStore().prevWeek()
    mountPage('exercise', 'pl')
    expect(wrapper!.get('[data-testid="item-week-line"]').text()).toBe(
      'Plank isn’t in the plan for the week of 12 October. Its plan, notes and details are from the week of 5 October.',
    )
    const dl = section('plan').get('dl')
    expect(pairsOf(dl)).toEqual([
      ['Measure', 'Time'],
      ['Seconds', '45'],
      ['Weight in kg', 'Bodyweight'],
      ['Sides', 'Each side'],
      ['Times a week', '2'],
    ])
  })

  it('names the closest earlier plan, not a later one, when both hold it', () => {
    // Plank is in the 5 October and 19 October plans, not 12 October's, the week opened.
    trackerView('exercise').plans['2026-10-19']!.push({ ...PL })
    usePlannerStore().prevWeek()
    mountPage('exercise', 'pl')
    expect(wrapper!.get('[data-testid="item-week-line"]').text()).toBe(
      'Plank isn’t in the plan for the week of 12 October. Its plan, notes and details are from the week of 5 October.',
    )
  })

  it('names the earliest later plan when none before the week holds it', () => {
    trackerView('exercise').plans['2026-10-19']!.push({ ...PL })
    trackerView('exercise').plans['2026-10-05'] = [PU]
    usePlannerStore().prevWeek()
    mountPage('exercise', 'pl')
    expect(wrapper!.get('[data-testid="item-week-line"]').text()).toBe(
      'Plank isn’t in the plan for the week of 12 October. Its plan, notes and details are from the week of 19 October.',
    )
  })

  it('leaves out an exercise’s missing amount, and has the measure and goal for a food', () => {
    trackerView('exercise').plans['2026-10-12']!.push({
      id: 'st',
      name: 'Stretch',
      reps: 0,
      perSide: false,
      target: 1,
    })
    mountPage('exercise', 'st')
    expect(
      section('plan')
        .findAll('dt')
        .map((d) => d.text()),
    ).toEqual(['Measure', 'Weight in kg', 'Sides', 'Times a week'])
    wrapper!.unmount()
    mountPage('diet', 'nuts')
    expect(
      section('plan')
        .findAll('dt')
        .map((d) => d.text()),
    ).toEqual(['Measure', 'Goal'])
  })

  it('says a food’s goal as its boxes read, a count’s with its target for a day (K428)', () => {
    const goal = () =>
      section('plan')
        .findAll('dd')
        .map((d) => d.text())
        .at(-1)
    const plan = trackerView('diet').plans['2026-10-12']!
    plan.push(
      { id: 'tea', name: 'Tea', target: 7, measure: 'count', perDay: 5, unit: 'cups' },
      { id: 'fast', name: 'Fast', target: 1, measure: 'light' },
      { id: 'read', name: 'Read', target: 3, measure: 'count', perDay: 2 },
    )
    for (const [id, words] of [
      ['tea', '5 cups a day, on 7 days a week'],
      ['fast', '1 day a week'],
      ['read', '2 a day, on 3 days a week'],
    ]) {
      mountPage('diet', id)
      expect(goal()).toBe(words)
      wrapper!.unmount()
    }
  })

  it('shows nothing once no plan holds it', async () => {
    mountPage()
    trackerView('exercise').plans = { '2026-10-19': [{ ...PU }] }
    await nextTick()
    expect(wrapper!.find('[data-testid="item-page"]').exists()).toBe(false)
  })
})

describe('recent weeks', () => {
  it('shows eight weeks ending with the week opened, from the log and each week’s plan', () => {
    mountPage()
    const weeks = section('weeks')
    const lines = weeks.findAll('[data-testid="recent-week"]')
    // Kettlebell swings first appeared in the 12 October plan.
    expect(lines).toHaveLength(2)
    expect(lines[0]!.attributes('aria-current')).toBe('date')
    // Every mark counts, missed too: "red is still a done mark" (C11, K65). The week of 12 October
    // has two great days and a missed one, so it met its goal of three.
    expect(lines.map((l) => l.get('[data-testid="recent-week-count"]').text())).toEqual([
      '2 of 3',
      '3 of 3, goal met',
    ])
    expect(weeks.get('ol').attributes('aria-labelledby')).toBe(weeks.get('h2').attributes('id'))
    expect(weeks.get('[data-testid="recent-weeks-line"]').text()).toBe(
      'You met the goal in one of the last two weeks.',
    )
  })

  it('hides while none of its weeks has a mark, the arrangement unchanged (K332)', async () => {
    // Push-ups has no marks in its eight weeks.
    mountPage('exercise', 'pu')
    expect(wrapper!.find('[data-testid="item-weeks"]').exists()).toBe(false)
    expect(
      page()
        .findAll('[data-slot="item-column"]')
        .map((c) => c.findAll(':scope > [data-testid]').map((s) => s.attributes('data-testid'))),
    ).toEqual([['item-plan'], ['item-notes', 'item-details']])
    expect(usePlannerStore().arrangementFor('strength').hidden).toEqual([])
    // Options still lists it, shown.
    await wrapper!.get('[data-testid="item-arrange"]').trigger('click')
    expect(wrapper!.find('[data-testid="item-weeks"]').exists()).toBe(true)
    await wrapper!.get('[data-testid="item-arrange"]').trigger('click')
    // A mark shows it.
    trackerView('exercise').log = {
      ...trackerView('exercise').log,
      [WEEK]: { pu: [null, 'great', null, null, null, null, null] },
    }
    await nextTick()
    expect(section('weeks').findAll('[data-testid="recent-week"]').length).toBeGreaterThan(0)
  })

  it('reads the default plan for an item while nothing is planned', () => {
    trackerView('exercise').plans = {}
    trackerView('exercise').log = {
      '2026-10-12': { pu: ['great', null, null, null, null, null, null] },
    }
    mountPage('exercise', 'pu')
    expect(section('weeks').findAll('[data-testid="recent-week"]')).toHaveLength(8)
    expect(section('plan').get('h2').text()).toBe('This week’s plan')
  })
})

describe('arranging the sections by their tiles (K66, K334)', () => {
  const arrange = () => wrapper!.get<HTMLButtonElement>('[data-testid="item-arrange"]')
  /** Each column's headings, in the page's order. */
  const listed = () =>
    page()
      .findAll('[data-slot="item-column"]')
      .map((c) => c.findAll('section h2').map((h) => h.text()))
  const grip = (name: string) =>
    wrapper!.get<HTMLButtonElement>(`button[aria-label="Move ${name}"]`)
  const said = () => wrapper!.get('[data-testid="item-arrange-said"]').text()
  /** A key pressed on a grip, as a person does: what it says arrives after a tick. */
  async function press(name: string, key: string): Promise<void> {
    await grip(name).trigger('keydown', { key })
    await flushPromises()
  }
  /** The arranged sections' headings, in the page's order: Remove has none, and no type
   * arranges it (K120, K331). */
  const headings = () =>
    page()
      .findAll('section h2')
      .map((h) => h.text())
  const toggle = (heading: string) =>
    page()
      .findAll<HTMLButtonElement>('[role="switch"]')
      .find((s) => s.text() === `Show ${heading}`)!

  it('has Options at the foot’s start, a quiet Button (K385)', () => {
    mountPage()
    expect(arrange().text()).toBe('Options')
    expect(arrange().attributes('data-variant')).toBe('quiet')
    expect(arrange().find('svg').exists()).toBe(true)
    const foot = page().get('[data-testid="item-foot"]')
    expect(foot.attributes('data-noprint')).toBeDefined()
    expect(foot.findAll('button')[0]!.element).toBe(arrange().element)
    expect(arrange().classes()).toContain('mr-auto')
  })

  it('shows only the shown sections, each column in the type’s order, on every page of the type', () => {
    usePlannerStore().setArrangement('strength', {
      order: ['history', 'notes', 'details', 'plan'],
      hidden: ['details'],
    })
    // Push-ups and Fish marked once, so their Recent weeks show too (K332).
    trackerView('exercise').log[WEEK]!.pu = ['great', null, null, null, null, null, null]
    trackerView('diet').log = { [WEEK]: { fish: ['great', null, null, null, null, null, null] } }
    mountPage()
    // On a laptop: the plan at the left, the rest at the right in the order (K327).
    expect(headings()).toEqual(['This week’s plan', 'Recent weeks', 'Notes'])
    expect(wrapper!.find('[data-testid="item-details"]').exists()).toBe(false)
    wrapper!.unmount()
    mountPage('exercise', 'pu')
    expect(headings()).toEqual(['This week’s plan', 'Recent weeks', 'Notes'])
    // Folded, one column in the order.
    wrapper!.unmount()
    foldedScreen(true)
    mountPage()
    expect(headings()).toEqual(['Recent weeks', 'Notes', 'This week’s plan'])
    // A food's page has its own, still the default.
    wrapper!.unmount()
    mountPage('diet', 'fish')
    expect(headings()).toEqual(['This week’s plan', 'Notes', 'Details', 'Recent weeks'])
  })

  it('keeps the page’s own tiles in their two columns, each heading line a grip, the heading and Show, the content inert (K334)', async () => {
    usePlannerStore().setArrangement('strength', {
      order: ['notes', 'details', 'plan', 'history'],
      hidden: ['details'],
    })
    mountPage()
    arrange().element.focus()
    await arrange().trigger('click')
    expect(arrange().text()).toBe('Done')
    expect(document.activeElement).toBe(arrange().element)
    expect(wrapper!.get('[data-testid="item-arrange-line"]').text()).toBe(
      'Drag a section by its grip to move it. Every exercise page follows this layout.',
    )
    expect(page().get('[data-slot="item-columns"]').classes()).toContain('grid-cols-2')
    expect(listed()).toEqual([['This week’s plan'], ['Notes', 'Details', 'Recent weeks']])
    for (const row of page().findAll('section')) {
      const name = row.get('h2').text()
      expect(row.attributes('aria-labelledby')).toBe(row.get('h2').attributes('id'))
      // The heading line: the grip, the heading, then Show.
      const line = row.get('[data-slot="item-section-head"]')
      expect(line.element.parentElement).toBe(row.element)
      const [g, h2, sw] = [...line.element.children] as HTMLElement[]
      expect(g!.getAttribute('aria-label')).toBe(`Move ${name}`)
      expect(g!.dataset.slot).toBe('row-grip')
      expect(g!.dataset.tile).toBeDefined()
      expect(g!.getAttribute('aria-pressed')).toBe('false')
      expect(
        document.getElementById(g!.getAttribute('aria-describedby')!)!.textContent!.trim(),
      ).toBe(
        'Space picks the section up. The arrow keys move it. Space puts it down; Escape puts it back.',
      )
      expect(h2!.tagName).toBe('H2')
      expect(sw!.getAttribute('role')).toBe('switch')
      expect(sw!.textContent).toBe(`Show ${name}`)
      expect(sw!.getAttribute('aria-checked')).toBe(String(name !== 'Details'))
      // Hidden ones show, faded.
      expect(row.attributes('data-hidden') !== undefined).toBe(name === 'Details')
      // The content stays, and can't be used.
      const content = [...row.element.children].filter((c) => c !== line.element)
      expect(content.length).toBe(1)
      expect(content[0]!.hasAttribute('inert')).toBe(true)
    }
    // The tiles keep their content: the plan's fields and the details' fields are there.
    expect(section('plan').find('input').element.closest('[inert]')).not.toBeNull()
    expect(section('details').find('input[data-field]').exists()).toBe(true)
    // No ↑↓ lists, and Notes' Show in the week gives way to Show.
    expect(page().find('[data-move]').exists()).toBe(false)
    expect(page().find('[data-slot="item-arrange-list"]').exists()).toBe(false)
    expect(page().find('[data-testid="item-notes-shown"]').exists()).toBe(false)
    await arrange().trigger('click')
    expect(arrange().text()).toBe('Options')
    expect(document.activeElement).toBe(arrange().element)
    expect(headings()).toEqual(['This week’s plan', 'Notes', 'Recent weeks'])
    expect(page().find('[data-slot="row-grip"]').exists()).toBe(false)
    expect(page().find('[inert]').exists()).toBe(false)
  })

  it('arranges one column folded, in the order (K327, K334)', async () => {
    foldedScreen(true)
    usePlannerStore().setArrangement('strength', {
      order: ['notes', 'details', 'plan', 'history'],
      hidden: [],
    })
    mountPage()
    await arrange().trigger('click')
    expect(listed()).toEqual([['Notes', 'Details', 'This week’s plan', 'Recent weeks']])
    expect(page().find('[data-column="one"]').exists()).toBe(true)
    const help = grip('Notes').attributes('aria-describedby')!
    expect(document.getElementById(help)!.textContent!.trim()).toBe(
      'Space picks the section up. Up and Down move it. Space puts it down; Escape puts it back.',
    )
    // Its keys go through the one order, across what a laptop shows as two columns.
    grip('This week’s plan').element.focus()
    await press('This week’s plan', ' ')
    expect(said()).toBe('This week’s plan picked up, 3 of 4. Up and Down move it.')
    await press('This week’s plan', 'ArrowUp')
    expect(said()).toBe('This week’s plan, 2 of 4.')
    // Left and Right have no column to go to.
    await press('This week’s plan', 'ArrowLeft')
    expect(said()).toBe('This week’s plan, 2 of 4.')
    await press('This week’s plan', ' ')
    // Group, which this page doesn't draw (K407), keeps its place before Notes (K408).
    expect(usePlannerStore().arrangementFor('strength').order).toEqual([
      'group',
      'notes',
      'plan',
      'details',
      'history',
    ])
  })

  it('names food pages in a food’s line', async () => {
    mountPage('diet', 'fish')
    await arrange().trigger('click')
    expect(wrapper!.get('[data-testid="item-arrange-line"]').text()).toBe(
      'Drag a section by its grip to move it. Every food page follows this layout.',
    )
  })

  it('shows and hides a section at once, for every page of the type', async () => {
    mountPage()
    await arrange().trigger('click')
    await toggle('Details').trigger('click')
    expect(usePlannerStore().arrangementFor('strength').hidden).toEqual(['details'])
    expect(usePlannerStore().arrangementFor('food').hidden).toEqual([])
    expect(toggle('Details').attributes('aria-checked')).toBe('false')
    expect(section('details').attributes('data-hidden')).toBeDefined()
    await toggle('Details').trigger('click')
    expect(usePlannerStore().itemSections).toEqual({})
    expect(section('details').attributes('data-hidden')).toBeUndefined()
  })

  it('carries a tile by the keyboard: Space, the arrows in and across the columns, Space saves, each step said (K334)', async () => {
    mountPage()
    await arrange().trigger('click')
    grip('Recent weeks').element.focus()
    await press('Recent weeks', ' ')
    expect(grip('Recent weeks').attributes('aria-pressed')).toBe('true')
    expect(section('weeks').attributes('data-carried')).toBeDefined()
    expect(said()).toBe(
      'Recent weeks picked up, 3 of 3 in the right column. The arrow keys move it.',
    )
    await press('Recent weeks', 'ArrowUp')
    expect(listed()[1]).toEqual(['Notes', 'Recent weeks', 'Details'])
    expect(said()).toBe('Recent weeks, 2 of 3 in the right column.')
    expect(document.activeElement).toBe(grip('Recent weeks').element)
    // Nothing is saved until it is put down.
    expect(usePlannerStore().itemSections).toEqual({})
    await press('Recent weeks', 'ArrowLeft')
    expect(listed()).toEqual([
      ['This week’s plan', 'Recent weeks'],
      ['Notes', 'Details'],
    ])
    expect(said()).toBe('Recent weeks, 2 of 2 in the left column.')
    expect(document.activeElement).toBe(grip('Recent weeks').element)
    expect(grip('Recent weeks').attributes('aria-pressed')).toBe('true')
    // At an end, it says where it is.
    await press('Recent weeks', 'ArrowDown')
    await press('Recent weeks', 'ArrowLeft')
    expect(said()).toBe('Recent weeks, 2 of 2 in the left column.')
    await press('Recent weeks', ' ')
    expect(said()).toBe('Recent weeks put down.')
    expect(grip('Recent weeks').attributes('aria-pressed')).toBe('false')
    expect(usePlannerStore().arrangementFor('strength')).toEqual({
      order: ['plan', 'history', 'group', 'notes', 'details'],
      hidden: [],
      left: ['plan', 'history'],
    })
    // Arranging stays on; Done shows the columns as arranged.
    await arrange().trigger('click')
    expect(
      page()
        .findAll('[data-slot="item-column"]')
        .map((c) => c.findAll(':scope > [data-testid]').map((t) => t.attributes('data-testid'))),
    ).toEqual([
      ['item-plan', 'item-weeks'],
      ['item-notes', 'item-details'],
    ])
  })

  it('puts a carried tile back on Escape, saving nothing, and keeps arranging on', async () => {
    mountPage()
    await arrange().trigger('click')
    grip('Notes').element.focus()
    await press('Notes', 'Enter')
    await press('Notes', 'ArrowDown')
    expect(listed()[1]).toEqual(['Details', 'Notes', 'Recent weeks'])
    await press('Notes', 'Escape')
    expect(said()).toBe('Notes put back.')
    expect(listed()[1]).toEqual(['Notes', 'Details', 'Recent weeks'])
    expect(arrange().text()).toBe('Done')
    expect(document.activeElement).toBe(grip('Notes').element)
    expect(usePlannerStore().itemSections).toEqual({})
  })

  it('puts a carried tile back when the arrangement changes elsewhere', async () => {
    mountPage()
    await arrange().trigger('click')
    grip('Notes').element.focus()
    await press('Notes', ' ')
    await press('Notes', 'ArrowDown')
    const theirs = {
      order: ['plan', 'history', 'group', 'notes', 'details'],
      hidden: [],
      left: ['plan', 'history'],
    } as const
    usePlannerStore().setArrangement('strength', structuredClone(theirs) as never)
    await flushPromises()
    expect(grip('Notes').attributes('aria-pressed')).toBe('false')
    await press('Notes', 'Escape')
    expect(usePlannerStore().arrangementFor('strength')).toEqual(theirs)
  })

  it('puts a carried tile down where it is when focus leaves its grip', async () => {
    mountPage()
    await arrange().trigger('click')
    grip('Notes').element.focus()
    await press('Notes', ' ')
    await press('Notes', 'ArrowLeft')
    toggle('Details').element.focus()
    await grip('Notes').trigger('focusout')
    await new Promise((r) => setTimeout(r, 0))
    await flushPromises()
    expect(said()).toBe('Notes put down.')
    expect(usePlannerStore().arrangementFor('strength').left).toEqual(['plan', 'notes'])
  })

  it('says when a column has nothing in it while arranging', async () => {
    mountPage()
    await arrange().trigger('click')
    grip('This week’s plan').element.focus()
    await press('This week’s plan', ' ')
    await press('This week’s plan', 'ArrowRight')
    await press('This week’s plan', ' ')
    const left = page().get('[data-slot="item-column"][data-column="left"]')
    expect(left.findAll('section')).toHaveLength(0)
    expect(left.text()).toContain('No sections in this column.')
    expect(listed()[1]).toEqual(['This week’s plan', 'Notes', 'Details', 'Recent weeks'])
  })

  it('puts back a tile still carried when arranging ends', async () => {
    mountPage()
    await arrange().trigger('click')
    grip('Notes').element.focus()
    await press('Notes', ' ')
    await press('Notes', 'ArrowDown')
    // Escape is the tile's while it is carried; Done ends arranging with nothing saved.
    await arrange().trigger('click')
    await flushPromises()
    expect(said()).toBe('Notes put back.')
    expect(usePlannerStore().itemSections).toEqual({})
  })

  it('leaves arranging on Escape, with focus on the button', async () => {
    mountPage()
    await arrange().trigger('click')
    const sw = toggle('Notes')
    sw.element.focus()
    await sw.trigger('keydown', { key: 'a' })
    expect(arrange().text()).toBe('Done')
    await sw.trigger('keydown', { key: 'Escape' })
    expect(arrange().text()).toBe('Options')
    expect(document.activeElement).toBe(arrange().element)
    // The sections' Show switches go; Notes' Show in the week (K335) is back on its heading line.
    expect(
      page()
        .findAll('[role="switch"]')
        .map((w) => w.text()),
    ).toEqual(['Show in the week'])
  })

  it('says when every section is hidden', async () => {
    mountPage()
    expect(wrapper!.find('[data-testid="item-all-hidden"]').exists()).toBe(false)
    await arrange().trigger('click')
    for (const name of ['Notes', 'Details', 'This week’s plan', 'Recent weeks']) {
      await toggle(name).trigger('click')
    }
    expect(wrapper!.find('[data-testid="item-all-hidden"]').exists()).toBe(false)
    await arrange().trigger('click')
    // Only the foot is left: it isn't one of the sections a type arranges (K332).
    expect(page().findAll('section')).toHaveLength(0)
    expect(page().find('[data-slot="item-column"]').exists()).toBe(false)
    expect(section('foot').find('[data-testid="item-remove-button"]').exists()).toBe(true)
    expect(wrapper!.get('[data-testid="item-all-hidden"]').text()).toBe(
      'Every section is hidden. Press Options to show one.',
    )
  })
})

describe('the name as its field, and Remove, the same in both modes (K120, K257, K332)', () => {
  let host: VueWrapper | undefined
  beforeEach(() => {
    host = mount(ConfirmHost, { attachTo: document.body })
  })
  afterEach(() => {
    host?.unmount()
    host = undefined
    history.replaceState(null, '', '/')
  })

  const nameField = () => wrapper!.get<HTMLElement>('[data-testid="item-name-field"]')
  /** Types a name as a person does: the words in the field, then the input event. */
  async function typeName(text: string): Promise<void> {
    nameField().element.textContent = text
    await nameField().trigger('input')
  }
  /** Presses a key in the name field, as a person does. */
  async function key(name: string): Promise<void> {
    await nameField().trigger('keydown', { key: name })
    await flushPromises()
  }
  /** A click away from the name. */
  async function away(): Promise<void> {
    nameField().element.blur()
    await nameField().trigger('blur')
    await flushPromises()
  }
  /** Answers the open question with the button of this name. */
  async function answer(label: string): Promise<void> {
    await flushPromises()
    const dialog = document.querySelector<HTMLElement>('[role="alertdialog"]')!
    ;[...dialog.querySelectorAll('button')].find((b) => b.textContent === label)!.click()
    await flushPromises()
  }

  for (const configMode of [false, true]) {
    it(`shows the name as its own field in the title, nothing beside it and Remove in the foot, Edit plan ${configMode ? 'on' : 'off'} (K257, K261, K332)`, () => {
      usePlannerStore().setConfigMode(configMode)
      mountPage()
      const h1 = wrapper!.get('h1')
      expect(h1.text()).toBe('Kettlebell swings')
      expect(h1.classes()).toContain('title-1')
      // The field is the title's words, inside the page's one <h1>: no pen, no Done.
      expect(nameField().element.parentElement).toBe(h1.element)
      expect(nameField().attributes('contenteditable')).toBe('plaintext-only')
      expect(nameField().attributes('aria-label')).toBe('Name')
      expect(wrapper!.find('[data-testid="item-rename"]').exists()).toBe(false)
      expect(wrapper!.find('[data-testid="item-rename-done"]').exists()).toBe(false)
      // After it, in the name line, only the group (K407).
      expect(h1.element.nextElementSibling?.getAttribute('data-place')).toBe('name')
      expect(h1.element.nextElementSibling?.nextElementSibling).toBeNull()
      expect(nameField().attributes('data-placeholder')).toBe('Activity name')
      expect(section('foot').find('p, h2').exists()).toBe(false)
      // Options, Remove and Save: Add another is for an item just added here (K332).
      expect(
        section('foot')
          .findAll('button')
          .map((b) => b.text()),
      ).toEqual(['Options', 'Remove', 'Save'])
    })
  }

  it('ends the page with Remove, the red danger Button with its trash can and tooltip (K332, K333)', () => {
    mountPage()
    const button = section('remove-button')
    expect(button.text()).toBe('Remove')
    expect(button.attributes('data-variant')).toBe('danger')
    expect(button.classes()).toEqual(expect.arrayContaining(['bg-danger-fill', 'text-error-ink']))
    expect(button.find('svg.lucide-trash-2, svg.lucide-trash2-icon').exists()).toBe(true)
    const tip = wrapper!.findComponent(Tooltip)
    expect(tip.props('text')).toBe('Removes it from this week on.\nEarlier weeks keep it.')
    expect(tip.props('side')).toBe('top')
    // Not one of the arranged sections, and on paper it stays off.
    expect(section('foot').attributes('data-noprint')).toBeDefined()
    expect(section('foot').element.closest('[data-slot="item-column"]')).toBeNull()
  })

  it('has Save at the foot’s end: it saves what the fields hold and closes (K377)', async () => {
    mountPage()
    const button = section('save-button')
    expect(section('foot').findAll('button').at(-1)!.element).toBe(button.element)
    expect(button.attributes('data-variant')).toBe('save')
    expect(button.classes()).toEqual(expect.arrayContaining(['bg-save-fill', 'text-save-ink']))
    await typeName('Swings')
    await button.trigger('click')
    await flushPromises()
    expect(stored().name).toBe('Swings')
    expect(wrapper!.emitted('close')).toHaveLength(1)
  })

  it('says an empty name needs one, and stays open, on Save', async () => {
    mountPage()
    await typeName('')
    await section('save-button').trigger('click')
    await flushPromises()
    expect(wrapper!.emitted('close')).toBeUndefined()
    expect(wrapper!.text()).toContain('Enter a name.')
    expect(stored().name).toBe('Kettlebell swings')
  })

  it('says so when the press on Save takes the focus from the empty name first', async () => {
    mountPage()
    await typeName('')
    // A browser's order: the press, the field's blur, then the click.
    await section('save-button').trigger('pointerdown')
    await nameField().trigger('blur')
    await section('save-button').trigger('click')
    await flushPromises()
    expect(wrapper!.emitted('close')).toBeUndefined()
    expect(wrapper!.text()).toContain('Enter a name.')
    expect(stored().name).toBe('Kettlebell swings')
  })

  it('has no field and only Options in the foot for an item not in the week, and only Done while arranging', async () => {
    mountPage('diet', 'nuts') // in an older week's plan only
    expect(wrapper!.get('h1').text()).toBe('Nuts')
    expect(wrapper!.find('[data-testid="item-name-field"]').exists()).toBe(false)
    const foot = () =>
      wrapper!
        .get('[data-testid="item-foot"]')
        .findAll('button')
        .map((b) => b.text())
    expect(foot()).toEqual(['Options'])
    wrapper!.unmount()
    mountPage()
    await wrapper!.get('[data-testid="item-arrange"]').trigger('click')
    expect(foot()).toEqual(['Done'])
  })

  it('saves on Enter, not as you type, and leaves the field', async () => {
    mountPage()
    nameField().element.focus()
    await typeName('Swings')
    expect(stored().name).toBe('Kettlebell swings')
    await key('Enter')
    expect(stored()).toEqual({ ...KS, name: 'Swings' })
    expect(wrapper!.get('h1').text()).toBe('Swings')
    expect(document.activeElement).not.toBe(nameField().element)
  })

  it('saves on a click away, trimmed, in Edit plan too', async () => {
    usePlannerStore().setConfigMode(true)
    mountPage()
    nameField().element.focus()
    await typeName('  Two-hand swings ')
    await away()
    expect(stored()).toEqual({ ...KS, name: 'Two-hand swings' })
    expect(nameField().text()).toBe('Two-hand swings')
  })

  it('runs a pasted line break into a space', async () => {
    mountPage()
    await typeName('Kettlebell\nswings')
    await key('Enter')
    expect(stored().name).toBe('Kettlebell swings')
  })

  it('puts the old name back on Escape, saving nothing, and keeps arranging on', async () => {
    mountPage()
    await wrapper!.get('[data-testid="item-arrange"]').trigger('click')
    nameField().element.focus()
    await typeName('Swings')
    await key('Escape')
    await away()
    expect(stored().name).toBe('Kettlebell swings')
    expect(nameField().text()).toBe('Kettlebell swings')
    // The field's Escape is its own: the page stays in arranging.
    expect(wrapper!.find('[data-testid="item-arrange-line"]').exists()).toBe(true)
  })

  it('asks to close the modal on Escape with nothing to put back, and not while it puts a name back (W8)', async () => {
    mountPage()
    nameField().element.focus()
    await typeName('Swings')
    await key('Escape')
    expect(wrapper!.emitted('close')).toBeUndefined()
    expect(nameField().text()).toBe('Kettlebell swings')
    nameField().element.focus()
    await key('Escape')
    expect(wrapper!.emitted('close')).toHaveLength(1)
  })

  it('says “Enter a name.” for an empty name on Enter, and a click away puts the old name back', async () => {
    mountPage()
    nameField().element.focus()
    await typeName('   ')
    await key('Enter')
    expect(stored().name).toBe('Kettlebell swings')
    expect(wrapper!.text()).toContain('Enter a name.')
    expect(nameField().attributes('aria-invalid')).toBe('true')
    const error = document.getElementById(nameField().attributes('aria-describedby')!)!
    expect(error.textContent!.trim()).toBe('Enter a name.')
    expect(document.activeElement).toBe(nameField().element)
    await away()
    expect(stored().name).toBe('Kettlebell swings')
    expect(nameField().text()).toBe('Kettlebell swings')
    expect(wrapper!.text()).not.toContain('Enter a name.')
    expect(nameField().attributes('aria-invalid')).toBeUndefined()
  })

  it('clears “Enter a name.” once there is one, and saves it', async () => {
    mountPage()
    nameField().element.focus()
    await typeName('')
    await key('Enter')
    expect(wrapper!.text()).toContain('Enter a name.')
    await typeName('Swings')
    await key('Enter')
    expect(stored().name).toBe('Swings')
    expect(wrapper!.text()).not.toContain('Enter a name.')
  })

  it('saves nothing on an Enter that ends an input method’s composition', async () => {
    mountPage()
    nameField().element.focus()
    await typeName('Swings')
    await nameField().trigger('keydown', { key: 'Enter', isComposing: true })
    expect(stored().name).toBe('Kettlebell swings')
    expect(document.activeElement).toBe(nameField().element)
  })

  it('keeps a new name when a press on Save slides off it, or the page closes before a click (K389)', async () => {
    const pressSave = async () => {
      const save = wrapper!.get<HTMLElement>('[data-testid="item-save-button"]').element
      save.getBoundingClientRect = () => new DOMRect(100, 100, 80, 44)
      const at = { bubbles: true, clientX: 140, clientY: 120 }
      save.dispatchEvent(new PointerEvent('pointerdown', at))
      await away()
    }
    mountPage()
    await typeName('Swings')
    await pressSave()
    window.dispatchEvent(new PointerEvent('pointerup', { clientX: 140, clientY: 400 }))
    await flushPromises()
    expect(stored().name).toBe('Swings')
    // The next name saves on leaving the field too.
    await typeName('Big swings')
    await away()
    expect(stored().name).toBe('Big swings')
    await typeName('Bigger swings')
    await pressSave()
    wrapper!.unmount()
    expect(stored().name).toBe('Bigger swings')
  })

  it('renames a cardio item and a food the same way', async () => {
    mountPage('cardio', 'ru')
    await typeName('Jogging')
    await key('Enter')
    expect(trackerView('cardio').items.find((c) => c.id === 'ru')).toEqual({
      ...RUN,
      name: 'Jogging',
    })
    wrapper!.unmount()
    mountPage('diet', 'fish')
    await typeName('Salmon')
    await key('Enter')
    expect(trackerView('diet').items).toEqual([{ ...FISH, name: 'Salmon' }])
  })

  it('renames an exercise saved without a per-side count as counted per set', async () => {
    const { perSide: _, ...bare } = KS
    trackerView('exercise').plans['2026-10-19'] = [bare as Exercise]
    mountPage()
    await typeName('Swings')
    await key('Enter')
    expect(stored()).toEqual({ ...KS, name: 'Swings' })
  })

  it('shows the store’s name, and a rename from elsewhere replaces an untouched name', async () => {
    mountPage()
    trackerView('exercise').updateItem('ks', { ...KS, perSide: false, name: 'KB swings' })
    await nextTick()
    expect(nameField().text()).toBe('KB swings')
    // Once typed in, the name is the person's own.
    nameField().element.focus()
    await typeName('My swings')
    trackerView('exercise').updateItem('ks', { ...KS, perSide: false, name: 'Other swings' })
    await nextTick()
    expect(nameField().text()).toBe('My swings')
    // A change to something else leaves the field alone.
    trackerView('exercise').changeTarget('ks', 1)
    await nextTick()
    expect(nameField().text()).toBe('My swings')
  })

  it('shows the plain title when another tab takes the item out of the week', async () => {
    mountPage()
    nameField().element.focus()
    trackerView('exercise').removeItem('ks')
    await nextTick()
    // The page shows its latest plan now, read-only, with no field.
    expect(wrapper!.find('[data-testid="item-name-field"]').exists()).toBe(false)
    expect(wrapper!.get('h1').text()).toBe('Kettlebell swings')
  })

  it('asks before Remove outside Edit plan; Cancel keeps the item, Remove takes it off (K332)', async () => {
    history.replaceState(null, '', '/#/item/exercise/ks')
    mountPage()
    await section('remove-button').trigger('click')
    await flushPromises()
    const dialog = document.querySelector<HTMLElement>('[role="alertdialog"]')!
    expect(dialog.querySelector('h2')!.textContent).toBe('Remove Kettlebell swings?')
    expect(dialog.querySelector('p')!.textContent).toBe(
      'This removes it from this week on. Earlier weeks keep it.',
    )
    // The question's own Remove is the modal's red button too (K384).
    const yes = [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Remove')!
    expect(yes.getAttribute('data-variant')).toBe('danger')
    await answer('Cancel')
    expect(trackerView('exercise').items.map((e) => e.id)).toEqual(['ks', 'pu'])
    await section('remove-button').trigger('click')
    await answer('Remove')
    expect(trackerView('exercise').items.map((e) => e.id)).toEqual(['pu'])
    expect(location.hash).toBe('#/')
  })

  it('removes a cardio item and a food from this week only, in Edit plan too', async () => {
    usePlannerStore().setConfigMode(true)
    mountPage('cardio', 'ru')
    await section('remove-button').trigger('click')
    await answer('Remove')
    expect(trackerView('cardio').items).toEqual([])
    expect(trackerView('cardio').plans['2026-10-12']).toHaveLength(2)
    wrapper!.unmount()
    mountPage('diet', 'fish')
    await section('remove-button').trigger('click')
    await answer('Remove')
    expect(trackerView('diet').items).toEqual([])
  })

  it('removes nothing when the week changes while it asks', async () => {
    mountPage()
    await section('remove-button').trigger('click')
    await flushPromises()
    usePlannerStore().weekOffset = -1
    await answer('Remove')
    expect(trackerView('exercise').plans['2026-10-19']!.map((e) => e.id)).toEqual(['ks', 'pu'])
  })
})

describe('the Group field (K280)', () => {
  it('puts an exercise in a group, at its top, and takes it out again', async () => {
    mountPage('exercise', 'ks')
    const field = wrapper!.get('[data-testid="item-group-field"]')
    expect((field.element as HTMLInputElement).value).toBe('')
    await field.setValue('Swings')
    await field.trigger('input')
    await field.trigger('keydown', { key: 'Enter' })
    await nextTick()
    const trackers = useTrackersStore()
    expect(trackers.itemsOf('exercise')[0]).toMatchObject({ id: 'ks', group: 'Swings' })
    expect((field.element as HTMLInputElement).value).toBe('Swings')
    // Push-ups joins it, at its top.
    expect(trackers.setGroup('exercise', 'pu', 'swings')).toBe(true)
    expect(trackers.itemsOf('exercise').map((it) => it.id)).toEqual(['pu', 'ks'])
    await field.setValue('')
    await field.trigger('blur')
    expect(trackers.itemsOf('exercise')[1]).not.toHaveProperty('group')
  })

  it('isn’t on a food’s page', () => {
    mountPage('diet', 'fish')
    expect(wrapper!.find('[data-testid="item-group-field"]').exists()).toBe(false)
  })

  it('isn’t on a programme activity’s page', () => {
    useTrackersStore().setProgrammes(['exercise'])
    mountPage('exercise', 'ks')
    expect(wrapper!.find('[data-testid="item-group-field"]').exists()).toBe(false)
  })
})

describe('where the group shows, as Labs’ Activity group picks (K407, K408)', () => {
  const words = () => wrapper!.find('[data-testid="item-group-words"]')
  const groupField = () => wrapper!.get<HTMLInputElement>('[data-testid="item-group-field"]')
  const columns = () =>
    page()
      .findAll('[data-slot="item-column"]')
      .map((c) => c.findAll(':scope > [data-testid]').map((t) => t.attributes('data-testid')))
  const mates = () => wrapper!.find('[data-testid="item-group-mates"]')
  const remove = () => wrapper!.find('[data-testid="item-group-remove"]')

  it('puts the group after the name by default, in brackets, with no Group label (K407)', async () => {
    expect(usePlannerStore().groupLayout).toBe('name')
    mountPage('exercise', 'ks')
    const field = wrapper!.get('[data-slot="item-name-line"] [data-slot="group-field"]')
    expect(field.attributes('data-place')).toBe('name')
    expect(field.find('label').exists()).toBe(false)
    expect(groupField().attributes('aria-label')).toBe('Group')
    expect(words().text()).toBe('Add to a group')
    expect(words().classes()).toContain('font-sans')
    expect(wrapper!.find('[data-testid="item-group"]').exists()).toBe(false)
    useTrackersStore().setGroup('exercise', 'ks', 'Swings')
    await nextTick()
    expect(words().text()).toBe('(Swings)')
    expect(words().classes()).toEqual(expect.arrayContaining(['font-serif', 'text-ink-secondary']))
    // Focus makes it the field in place, the brackets gone.
    await groupField().trigger('focus')
    expect(field.attributes('data-editing')).toBe('')
    expect(words().exists()).toBe(false)
    expect(groupField().element.value).toBe('Swings')
  })

  it('draws a Group section first in the right column instead, and nothing after the name (K408)', () => {
    usePlannerStore().setGroupLayout('section')
    mountPage('exercise', 'ks')
    expect(wrapper!.find('[data-slot="item-name-line"] [data-slot="group-field"]').exists()).toBe(
      false,
    )
    expect(section('group').get('h2').text()).toBe('Group')
    // Headed as Notes is: the same heading classes.
    expect(section('notes').get('h2').classes()).toEqual(
      expect.arrayContaining(section('group').get('h2').classes()),
    )
    expect(columns()).toEqual([
      ['item-plan'],
      ['item-group', 'item-notes', 'item-details', 'item-weeks'],
    ])
    const field = section('group').get('[data-slot="group-field"]')
    expect(field.attributes('data-place')).toBe('section')
    expect(field.find('label').exists()).toBe(false)
    expect(groupField().attributes('aria-label')).toBe('Group')
    expect(groupField().attributes('placeholder')).toBe('Add to a group')
  })

  it('folded, puts the Group section after the plan', () => {
    foldedScreen(true)
    usePlannerStore().setGroupLayout('section')
    mountPage('exercise', 'ks')
    expect(columns()).toEqual([
      ['item-plan', 'item-group', 'item-notes', 'item-details', 'item-weeks'],
    ])
  })

  it('changes, makes and clears the group from its section, naming the group’s others (K408)', async () => {
    usePlannerStore().setGroupLayout('section')
    mountPage('exercise', 'ks')
    const trackers = useTrackersStore()
    expect(mates().text()).toBe('Activities in a group fold together in the week.')
    expect(remove().exists()).toBe(false)
    await groupField().setValue('Swings')
    await groupField().trigger('input')
    await groupField().trigger('keydown', { key: 'Enter' })
    await nextTick()
    expect(trackers.itemsOf('exercise')[0]).toMatchObject({ id: 'ks', group: 'Swings' })
    // Alone in it: no line.
    expect(mates().exists()).toBe(false)
    expect(trackers.setGroup('exercise', 'pu', 'swings')).toBe(true)
    await nextTick()
    expect(mates().text()).toBe('With Push-ups.')
    // Remove from group, the quiet button on the heading line.
    expect(remove().text()).toBe('Remove from group')
    expect(remove().attributes('data-variant')).toBe('quiet')
    expect(remove().find('svg').exists()).toBe(true)
    expect(section('group').get('[data-slot="item-section-head"]').text()).toContain('Group')
    await remove().trigger('click')
    expect(trackers.itemsOf('exercise').find((it) => it.id === 'ks')).not.toHaveProperty('group')
    expect(mates().text()).toBe('Activities in a group fold together in the week.')
    expect(remove().exists()).toBe(false)
  })

  it('moves from one layout to the other as the setting changes', async () => {
    mountPage('exercise', 'ks')
    expect(wrapper!.find('[data-testid="item-group"]').exists()).toBe(false)
    usePlannerStore().setGroupLayout('section')
    await nextTick()
    expect(wrapper!.find('[data-testid="item-group"]').exists()).toBe(true)
    expect(wrapper!.find('[data-slot="item-name-line"] [data-slot="group-field"]').exists()).toBe(
      false,
    )
  })

  it('has no Group section or tile on a food’s page, or on a programme activity’s page', async () => {
    usePlannerStore().setGroupLayout('section')
    mountPage('diet', 'fish')
    expect(wrapper!.find('[data-testid="item-group"]').exists()).toBe(false)
    await wrapper!.get('[data-testid="item-arrange"]').trigger('click')
    expect(
      page()
        .findAll('section h2')
        .map((h) => h.text()),
    ).not.toContain('Group')
    wrapper!.unmount()
    useTrackersStore().setProgrammes(['exercise'])
    mountPage('exercise', 'ks')
    expect(wrapper!.find('[data-testid="item-group"]').exists()).toBe(false)
  })

  it('arranges and hides the Group section like the others, for every page of the type', async () => {
    usePlannerStore().setGroupLayout('section')
    mountPage('exercise', 'ks')
    await wrapper!.get('[data-testid="item-arrange"]').trigger('click')
    const show = page()
      .findAll<HTMLButtonElement>('[role="switch"]')
      .find((s) => s.text() === 'Show Group')!
    await show.trigger('click')
    expect(usePlannerStore().arrangementFor('strength').hidden).toEqual(['group'])
    expect(section('group').attributes('data-hidden')).toBeDefined()
    await wrapper!.get('[data-testid="item-arrange"]').trigger('click')
    expect(wrapper!.find('[data-testid="item-group"]').exists()).toBe(false)
    // The name line still has no group: the setting chose the section.
    expect(wrapper!.find('[data-slot="item-name-line"] [data-slot="group-field"]').exists()).toBe(
      false,
    )
  })

  it('reads an arrangement saved before Group with Group just before Notes', () => {
    usePlannerStore().setGroupLayout('section')
    usePlannerStore().adopt({
      accent: '#30d158',
      goals: '',
      limits: '',
      itemSections: {
        strength: { order: ['notes', 'details', 'plan', 'history'], hidden: [] },
      } as never,
    })
    mountPage('exercise', 'ks')
    expect(columns()).toEqual([
      ['item-plan'],
      ['item-group', 'item-notes', 'item-details', 'item-weeks'],
    ])
  })
})

describe('the day a change counts from (K286) and the change in force (K288)', () => {
  // Reka's Popover reaches for these; jsdom has none.
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  Element.prototype.scrollIntoView ??= () => {}

  /** Lets Reka's queued work (focus, presence) settle. */
  async function settle(): Promise<void> {
    for (let i = 0; i < 4; i++) await new Promise((resolve) => setTimeout(resolve, 0))
  }
  const line = () => wrapper!.get('#item-from-day')
  const goal = () => wrapper!.find('[data-testid="item-week-goal"]')
  const days = () => useTrackersStore().daysOf('exercise', WEEK)
  async function pick(day: number): Promise<void> {
    document.getElementById('item-from-day-change')!.click()
    await settle()
    document.getElementById(`item-from-day-day-${day}`)!.click()
    await settle()
  }

  it('says under the fields that a change counts from today, with Change day', () => {
    mountPage()
    expect(line().text()).toBe('Changes count from today, Wed 21 Oct. Change day')
    expect(line().get('strong').text()).toBe('Wed 21 Oct')
    expect(section('plan').find('#item-from-day-change').exists()).toBe(true)
    expect(goal().exists()).toBe(false)
  })

  it('counts from Monday, the whole week, on another week, and offers all its days', async () => {
    usePlannerStore().prevWeek()
    mountPage()
    expect(line().text()).toBe('Changes count from Mon 12 Oct, the whole week. Change day')
    document.getElementById('item-from-day-change')!.click()
    await settle()
    const rows = [...document.querySelectorAll('[role="radio"]')]
    expect(rows.map((r) => r.textContent)).toEqual([
      'Mon 12 Oct, the whole week',
      'Tue 13 Oct',
      'Wed 14 Oct',
      'Thu 15 Oct',
      'Fri 16 Oct',
      'Sat 17 Oct',
      'Sun 18 Oct',
    ])
    expect(rows[0]!.getAttribute('aria-checked')).toBe('true')
  })

  it('says a reps change in one sentence, Monday and Tuesday keeping theirs, ending in Change day', async () => {
    mountPage()
    await type(field('reps'), '20')
    expect(days()).toEqual({ '0': { ks: { reps: 15 } }, '1': { ks: { reps: 15 } } })
    expect(line().text()).toBe('From today, Wed 21 Oct: 20 reps. Mon and Tue keep 15. Change day')
    expect(line().get('strong').text()).toBe('Wed 21 Oct')
    // One line: the sentence takes the from-day line's place.
    expect(wrapper!.text()).not.toContain('Changes count from')
    expect(goal().exists()).toBe(false)
  })

  it('adds the week’s goal and how its days count for a Times a week change', async () => {
    mountPage()
    await type(field('reps'), '20')
    await type(field('target'), '5')
    expect(line().text()).toBe(
      'From today, Wed 21 Oct: 20 reps, 5 times a week. Mon and Tue keep 15 reps, 3 times a week. Change day',
    )
    // (3 + 3 + 5 × 5) / 7 = 4.4, rounded up.
    expect(goal().text()).toBe(
      'This week’s goal is 5. Mon and Tue count at 3 a week, the other days at 5.',
    )
    expect(goal().get('strong').text()).toBe('5')
  })

  it('counts an edit from the day picked: Tuesday, then Monday keeps the old value', async () => {
    mountPage()
    await pick(1)
    expect(line().text()).toBe('Changes count from Tue 20 Oct. Change day')
    expect(document.activeElement?.id).toBe('item-from-day-change')
    await type(field('reps'), '20')
    expect(days()).toEqual({ '0': { ks: { reps: 15 } } })
    expect(line().text()).toBe('From Tue 20 Oct: 20 reps. Mon keeps 15. Change day')
  })

  it('moves the change in force to the day picked from the sentence’s Change day', async () => {
    mountPage()
    await type(field('reps'), '20')
    document.getElementById('item-from-day-change')!.click()
    await settle()
    // The change's own day is chosen.
    expect(document.getElementById('item-from-day-day-2')!.getAttribute('aria-checked')).toBe(
      'true',
    )
    document.getElementById('item-from-day-day-1')!.click()
    await settle()
    expect(days()).toEqual({ '0': { ks: { reps: 15 } } })
    expect(line().text()).toBe('From Tue 20 Oct: 20 reps. Mon keeps 15. Change day')
    // From Monday the change is the whole week's: no change left, and the line says the day.
    await pick(0)
    expect(days()).toEqual({})
    expect(stored().reps).toBe(20)
    expect(line().text()).toBe('Changes count from Mon 19 Oct, the whole week. Change day')
  })

  it('moves only the change in force: an earlier change of another field stays on its day', async () => {
    // Found in review: reps 15 → 20 from Tuesday, then the goal 3 → 5 from Wednesday. Moving the
    // goal's change to Monday used to take Tuesday's reps to Monday too.
    mountPage()
    const trackers = useTrackersStore()
    trackers.updateItem('exercise', 'ks', { ...stored(), reps: 20 }, 1)
    trackers.updateItem('exercise', 'ks', { ...stored(), target: 5 }, 2)
    await settle()
    expect(days()).toEqual({
      '0': { ks: { reps: 15, target: 3 } },
      '1': { ks: { target: 3 } },
    })
    await pick(0)
    expect(days()).toEqual({ '0': { ks: { reps: 15 } } })
    expect(stored()).toMatchObject({ reps: 20, target: 5 })
  })

  it('starts again at today when the page shows another week and comes back', async () => {
    mountPage()
    await pick(0)
    expect(line().text()).toBe('Changes count from Mon 19 Oct, the whole week. Change day')
    usePlannerStore().prevWeek()
    await nextTick()
    usePlannerStore().nextWeek()
    await nextTick()
    expect(line().text()).toBe('Changes count from today, Wed 21 Oct. Change day')
  })

  it('isn’t there for an item not in the week', () => {
    trackerView('exercise').plans['2026-10-19'] = [{ ...PU }]
    mountPage()
    expect(wrapper!.find('#item-from-day').exists()).toBe(false)
  })
})

/**
 * A plain activity's Work chart (K289, mockup 261216-plan-changes-from-a-day, option 4A): inside
 * This week's plan, read from the server once the tracker's changes have synced, its weeks
 * labelled by their Monday's date.
 */
describe('Work on a plain activity (K289)', () => {
  const week = (monday: string, planned: number, done: number | null) => ({
    monday,
    programmeWeeks: [],
    planned,
    done,
  })
  const WORK = {
    total: {
      unit: 'reps',
      leftOut: ['Kettlebell swings'],
      weeks: [week('2026-10-12', 144, 144), week(WEEK, 127, 105)],
    },
    activities: [
      {
        key: 'pu',
        name: 'Push-ups',
        measure: 'reps',
        unit: 'reps',
        weeks: [week('2026-10-12', 144, 144), week(WEEK, 127, 105)],
      },
    ],
  }
  let paths: string[]

  function serve(reply: unknown | 'offline'): void {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (input) => {
        paths.push(String(input))
        if (reply === 'offline') throw new TypeError('Failed to fetch')
        return Response.json(reply)
      }),
    )
  }

  beforeEach(() => {
    paths = []
    useSessionStore().user = 'alice'
    useSyncStore().loaded = true
  })
  afterEach(() => vi.unstubAllGlobals())

  const work = () => section('plan').get('[data-testid="activity-work"]')

  it('ends This week’s plan with the activity’s chart, its line and a legend with no weeks to come', async () => {
    serve(WORK)
    mountPage('exercise', 'pu')
    await flushPromises()
    expect(paths).toEqual(['/api/trackers/exercise/work?weeks=8'])
    expect(work().get('h3').text()).toBe('Work')
    expect(work().get('[data-testid="activity-work-line"]').text()).toBe(
      'This week: 105 reps of 127 reps planned.',
    )
    expect(
      work()
        .findAll('[data-testid="work-chart-legend"] li')
        .map((l) => l.text()),
    ).toEqual(['Planned', 'Done'])
    // "Work" with its legend beside it, over the line and the compact chart (K330).
    expect(work().get('h3').element.nextElementSibling!.getAttribute('data-testid')).toBe(
      'work-chart-legend',
    )
    expect(work().get('[data-testid="work-chart"]').attributes('height')).toBe('158')
    expect(
      section('plan')
        .get('[data-slot="plan-split"]')
        .element.lastElementChild!.getAttribute('data-testid'),
    ).toBe('activity-work')
    expect(work().get('text[data-current]').text()).toBe('19 Oct')
    expect(work().get('[data-testid="work-chart"]').attributes('aria-label')).toBe(
      'Push-ups: total reps planned and done, week by week',
    )
  })

  it('has none for an activity the server sends no series for', async () => {
    serve(WORK)
    mountPage('exercise', 'ks')
    await flushPromises()
    expect(section('plan').find('[data-testid="activity-work"]').exists()).toBe(false)
    expect(section('plan').find('[data-testid="activity-work-error"]').exists()).toBe(false)
  })

  it('reads nothing for a food, which has no amounts', async () => {
    serve(WORK)
    mountPage('diet', 'fish')
    await flushPromises()
    expect(paths).toEqual([])
    expect(wrapper!.find('[data-testid="activity-work"]').exists()).toBe(false)
  })

  it('has none while no week has work done, as for a new activity (K332)', async () => {
    serve({
      ...WORK,
      activities: [
        { ...WORK.activities[0]!, weeks: [week(WEEK, 127, 0), week('2026-10-26', 127, null)] },
      ],
    })
    mountPage('exercise', 'pu')
    await flushPromises()
    expect(paths).toEqual(['/api/trackers/exercise/work?weeks=8'])
    expect(section('plan').find('[data-testid="activity-work"]').exists()).toBe(false)
    expect(section('plan').find('[data-testid="activity-work-error"]').exists()).toBe(false)
  })

  it('says it can’t load the chart when offline with nothing read yet', async () => {
    serve('offline')
    mountPage('exercise', 'pu')
    await flushPromises()
    expect(section('plan').get('[data-testid="activity-work-error"]').text()).toBe(
      'Can’t reach the server, so the work chart couldn’t load. Try again when you’re online.',
    )
  })
})

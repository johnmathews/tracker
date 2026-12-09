/**
 * The new item page (K104), at #/new/<section>: Edit plan's Add opens it in place of a dialog. It
 * holds what is typed until Add, then adds the item with its notes and details and goes back to
 * the week.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import NewItemPage from '@/components/NewItemPage.vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { trackerView } from '@/lib/__tests__/trackerView'
import { useDetailsStore } from '@/stores/details'
import { typeNotes } from '@/components/ui/__tests__/notesKit'
import { markFromWeek } from '@/lib/routes'
import { MAX_DETAILS_NOTES, MAX_FIELD, type Exercise } from '@/lib/storage'
import type { Section } from '@/lib/trackerTypes'

// Wednesday 21 October 2026: the current week starts on Monday 19 October.
const NOW = new Date(2026, 9, 21, 12)
const WEEK = '2026-10-19'
const PU: Exercise = { id: 'pu', name: 'Push-ups', sets: 3, reps: 12, target: 4, perSide: false }

let wrapper: VueWrapper | undefined

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  const planner = usePlannerStore()
  planner.now = NOW
  trackerView('exercise').plans = { [WEEK]: [{ ...PU }] }
  trackerView('diet').plans = { [WEEK]: [] }
  trackerView('cardio').plans = { [WEEK]: [] }
  history.replaceState(null, '', '/#/new/exercise')
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  history.replaceState(null, '', '/')
})

function mountPage(section: Section = 'exercise', example = false): VueWrapper {
  wrapper = mount(NewItemPage, { props: { section, example }, attachTo: document.body })
  return wrapper
}

const nameField = () => wrapper!.get<HTMLElement>('[data-testid="new-name-field"]')
/** Types a name as a person does: the words in the field, then the input event. */
async function typeName(text: string): Promise<void> {
  nameField().element.textContent = text
  await nameField().trigger('input')
}
/** The notes' editable element, once the editor has built it. */
async function notesEl(): Promise<Element> {
  await flushPromises()
  return wrapper!.get('[data-testid="new-notes-field"]').element
}
/** Types the notes, written back as markdown as the editor does. */
async function typeIn(markdown: string): Promise<void> {
  typeNotes(await notesEl(), markdown)
  await nextTick()
}
const field = (key: string) => wrapper!.get<HTMLInputElement>(`input[data-field="${key}"]`)
const headings = () => wrapper!.findAll('h2').map((h) => h.text())
async function add(): Promise<void> {
  await wrapper!.get('form').trigger('submit')
  await nextTick()
}
const added = () => trackerView('exercise').items.at(-1)!

describe('the new item page (K104)', () => {
  it('opens at the top on an empty Name, with one set of one rep three times a week', () => {
    document.documentElement.scrollTop = 900
    mountPage()
    expect(document.documentElement.scrollTop).toBe(0)
    expect(wrapper!.get('[data-testid="new-item-page"]').attributes('data-slot')).toBe('item-page')
    expect(wrapper!.get('h1').text()).toBe('New exercise')
    expect(wrapper!.get('[data-testid="back-to-week"]').attributes('href')).toBe('#/')
    expect(wrapper!.get('[data-testid="new-cancel"]').text()).toBe('Cancel')
    expect(wrapper!.get('[data-testid="new-add"]').text()).toBe('Add exercise')
    expect(nameField().text()).toBe('')
    expect(document.activeElement).toBe(nameField().element)
    expect(field('sets').element.value).toBe('1')
    expect(field('reps').element.value).toBe('1')
    expect(wrapper!.get('[role="spinbutton"]').attributes('aria-valuenow')).toBe('3')
    // The plan first; Recent weeks has nothing yet, so it isn't there.
    expect(headings()).toEqual(['This week’s plan', 'Notes', 'Details'])
    expect(wrapper!.find('[data-testid="item-plan-line"]').exists()).toBe(false)
  })

  it('shows Notes open from the start as the empty box, focus staying in Name (K237, K254)', async () => {
    mountPage()
    const el = await notesEl()
    expect(el.textContent).toBe('')
    expect(el.getAttribute('contenteditable')).toBe('true')
    expect(el.closest('[data-slot="notes-editor"]')!.getAttribute('data-empty')).toBe('true')
    // Named by the section's heading, with the hint under it; no Add notes button to press.
    const heading = wrapper!.get('[data-testid="item-notes"] h2')
    expect(el.getAttribute('aria-labelledby')).toBe(heading.attributes('id'))
    expect(wrapper!.get('[data-testid="item-notes"]').text()).toContain(
      'Select words to format them. “- ” starts a list, and **bold** works as you type.',
    )
    expect(wrapper!.text()).not.toContain('Add notes')
    expect(document.activeElement).toBe(nameField().element)
  })

  it('has the name where the title goes, empty with “Name” in it (K258)', () => {
    mountPage()
    expect(nameField().attributes()).toMatchObject({
      contenteditable: 'plaintext-only',
      role: 'textbox',
      'aria-label': 'Name',
      'data-placeholder': 'Name',
      'data-empty': '',
    })
    expect(nameField().element.parentElement!.classList).toContain('title-1')
  })

  it('adds the item on Enter in the name, as in any of the page’s fields', async () => {
    mountPage()
    await typeName('Goblet squats')
    await nameField().trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(added().name).toBe('Goblet squats')
    expect(location.hash).toBe('#/')
  })

  it('takes no focus as a style-guide example', () => {
    mountPage('exercise', true)
    expect(document.activeElement).not.toBe(nameField().element)
  })

  it('follows the type’s arrangement, always showing the plan', () => {
    usePlannerStore().setArrangement('strength', {
      order: ['history', 'details', 'notes', 'plan'],
      hidden: ['notes', 'plan'],
    })
    mountPage()
    expect(headings()).toEqual(['Details', 'This week’s plan'])
  })

  it('names another week in its plan heading', () => {
    usePlannerStore().nextWeek()
    mountPage()
    expect(headings()[0]).toBe('Plan for the week of 26 October')
  })

  it('adds an exercise with its plan, notes and details, then goes back to the week', async () => {
    mountPage()
    await typeName('  Kettlebell swings ')
    await field('sets').setValue('3x')
    expect(field('sets').element.value).toBe('3')
    await field('reps').setValue('15')
    await field('weight').setValue('16,5')
    await wrapper!.get('button[aria-label="More times a week"]').trigger('click')
    await typeIn('**Hinge.**')
    await field('equipment').setValue('16 kg kettlebell')
    await add()
    expect(added()).toEqual({
      id: added().id,
      name: 'Kettlebell swings',
      sets: 3,
      reps: 15,
      weight: 16.5,
      perSide: false,
      target: 4,
    })
    const details = useDetailsStore()
    expect(details.notesOf('exercise', added().id, WEEK)).toBe('**Hinge.**')
    expect(details.fieldOf('exercise', added().id, WEEK, 'equipment')).toBe('16 kg kettlebell')
    expect(details.fieldOf('exercise', added().id, WEEK, 'works')).toBe('')
    expect(location.hash).toBe('#/')
  })

  it('adds an item on an earlier week with its notes and details at that week alone', async () => {
    usePlannerStore().prevWeek()
    mountPage()
    await typeName('Kettlebell swings')
    await typeIn('**Hinge.**')
    await field('equipment').setValue('16 kg kettlebell')
    await add()
    const id = trackerView('exercise').plans['2026-10-12']!.at(-1)!.id
    // A new item has no rows, so its first write pins nothing (D5): one row, holding both.
    expect(useDetailsStore().rowsOf('exercise', id)).toEqual({
      '2026-10-12': { notes: '**Hinge.**', fields: { equipment: '16 kg kettlebell' } },
    })
  })

  it('adds a timed exercise counted each side', async () => {
    mountPage()
    await typeName('Side plank')
    await wrapper!
      .findAll('button')
      .find((r) => r.text() === 'Time')!
      .trigger('click')
    expect(wrapper!.get('label[for$="-reps"]').text()).toBe('Seconds')
    await field('reps').setValue('45')
    await wrapper!
      .findAll('button')
      .find((r) => r.text() === 'Each side')!
      .trigger('click')
    await add()
    expect(added()).toMatchObject({
      name: 'Side plank',
      sets: 1,
      reps: 0,
      duration: 45,
      perSide: true,
    })
  })

  it('adds a mobility item by hold time, each side, with no weight (W8)', async () => {
    const trackers = useTrackersStore()
    const id = trackers.createTracker({ name: 'Mobility', kind: 'mobility' })!
    wrapper = mount(NewItemPage, { props: { section: id }, attachTo: document.body })
    expect(wrapper.get('[data-testid="new-add"]').text()).toBe('Add exercise')
    expect(wrapper.get('[data-testid="item-type"]').text()).toBe('New exercise')
    expect(wrapper.find('input[data-field="weight"]').exists()).toBe(false)
    expect(wrapper.find('input[data-field="sets"]').exists()).toBe(true)
    await typeName('Hip hold')
    await wrapper
      .findAll('button')
      .find((r) => r.text() === 'Time')!
      .trigger('click')
    await field('reps').setValue('45')
    await wrapper
      .findAll('button')
      .find((r) => r.text() === 'Each side')!
      .trigger('click')
    await add()
    expect(trackers.itemsOf(id)).toEqual([
      {
        id: expect.any(String),
        name: 'Hip hold',
        sets: 1,
        reps: 0,
        duration: 45,
        perSide: true,
        target: 3,
      },
    ])
  })

  it('adds a steps item, its amount labelled Steps (K238)', async () => {
    mountPage()
    await typeName('Walking lunges')
    await wrapper!
      .findAll('button')
      .find((b) => b.text() === 'Steps')!
      .trigger('click')
    expect(wrapper!.get(`label[for="${field('reps').attributes('id')}"]`).text()).toBe('Steps')
    await field('sets').setValue('3')
    await field('reps').setValue('20')
    await add()
    expect(added()).toEqual({
      id: added().id,
      name: 'Walking lunges',
      measure: 'steps',
      sets: 3,
      reps: 20,
      perSide: false,
      target: 3,
    })
  })

  it('adds a run with its weight and goal, Sets, Reps and Sides greyed out (K239)', async () => {
    mountPage()
    await typeName('Park run')
    await wrapper!
      .findAll('button')
      .find((b) => b.text() === 'Run')!
      .trigger('click')
    for (const key of ['sets', 'reps']) {
      expect(field(key).element.value).toBe('')
      expect(field(key).attributes('disabled')).toBeDefined()
    }
    expect(wrapper!.get('[data-field="sides"]').classes()).toContain('opacity-40')
    expect(field('weight').attributes('disabled')).toBeUndefined()
    await wrapper!.get('button[aria-label="Fewer times a week"]').trigger('click')
    await add()
    expect(added()).toEqual({
      id: added().id,
      name: 'Park run',
      measure: 'run',
      reps: 0,
      target: 2,
    })
    expect(location.hash).toBe('#/')
  })

  it('adds a run to a mobility tracker too, with no weight', async () => {
    const trackers = useTrackersStore()
    const id = trackers.createTracker({ name: 'Mobility', kind: 'mobility' })!
    wrapper = mount(NewItemPage, { props: { section: id }, attachTo: document.body })
    const measure = wrapper.get('[data-field="measure"]')
    expect(measure.findAll('button').map((b) => b.text())).toEqual(['Reps', 'Time', 'Steps', 'Run'])
    await typeName('Easy jog')
    await measure
      .findAll('button')
      .find((b) => b.text() === 'Run')!
      .trigger('click')
    await add()
    expect(trackers.itemsOf(id)).toEqual([
      { id: expect.any(String), name: 'Easy jog', measure: 'run', reps: 0, target: 3 },
    ])
  })

  it('adds nothing without a name, and says so with focus on the field', async () => {
    mountPage()
    await typeName('   ')
    await add()
    expect(trackerView('exercise').items).toHaveLength(1)
    expect(wrapper!.text()).toContain('Enter a name.')
    expect(document.activeElement).toBe(nameField().element)
    expect(location.hash).toBe('#/new/exercise')
    await typeName('Squats')
    expect(nameField().attributes('aria-invalid')).toBeUndefined()
  })

  it('adds nothing while a number is over its limit, until it changes', async () => {
    mountPage()
    await typeName('Squats')
    await field('sets').setValue('25')
    await add()
    expect(trackerView('exercise').items).toHaveLength(1)
    expect(wrapper!.text()).toContain('This is 25 sets. Enter 20 or fewer.')
    expect(document.activeElement).toBe(field('sets').element)
    await field('sets').setValue('2')
    expect(field('sets').attributes('aria-invalid')).toBeUndefined()
    await add()
    expect(added()).toMatchObject({ name: 'Squats', sets: 2 })
  })

  it('adds nothing while the notes or a detail are too long', async () => {
    mountPage()
    await typeName('Squats')
    await typeIn('x'.repeat(MAX_DETAILS_NOTES + 1))
    await field('works').setValue('y'.repeat(MAX_FIELD + 40))
    await add()
    expect(trackerView('exercise').items).toHaveLength(1)
    expect(wrapper!.text()).toContain(
      'These notes are 20,001 characters. Shorten them to 20,000 or fewer to add them.',
    )
    expect(wrapper!.text()).toContain(
      'This is 540 characters. Shorten it to 500 or fewer to add it.',
    )
    // Within the count, but more bytes than the API stores (32 KB).
    await typeIn('€'.repeat(MAX_DETAILS_NOTES))
    await field('works').setValue('')
    await add()
    expect(wrapper!.text()).toContain(
      'These notes are too long to save. Shorten them, then add again.',
    )
    await typeIn('Deep')
    await add()
    expect(added().name).toBe('Squats')
  })

  it('adds a cardio item with its time and distance', async () => {
    mountPage('cardio')
    expect(wrapper!.get('h1').text()).toBe('New cardio')
    expect(wrapper!.get('[data-testid="new-add"]').text()).toBe('Add cardio')
    await typeName('Swimming')
    await field('minutes').setValue('45')
    await field('distance').setValue('1,5')
    await add()
    const swim = trackerView('cardio').items.at(-1)!
    expect(swim).toEqual({
      id: swim.id,
      name: 'Swimming',
      duration: 2700,
      distance: 1.5,
      target: 3,
    })
  })

  it('adds no cardio item while a number is over its limit', async () => {
    mountPage('cardio')
    await typeName('Swimming')
    await field('distance').setValue('2000')
    await add()
    expect(trackerView('cardio').items).toEqual([])
    expect(wrapper!.text()).toContain('Enter 1,000 or fewer.')
  })

  it('adds a food with its goal and nothing else in its plan', async () => {
    mountPage('diet')
    expect(wrapper!.find('input[data-field="sets"]').exists()).toBe(false)
    await typeName('Beans')
    await wrapper!.get('button[aria-label="Fewer times a week"]').trigger('click')
    await add()
    const beans = trackerView('diet').items.at(-1)!
    expect(beans).toEqual({ id: beans.id, name: 'Beans', target: 2 })
  })

  it('goes back on Cancel, adding nothing, through history when the week opened it', async () => {
    const back = history.back
    let went = false
    history.back = () => {
      went = true
    }
    try {
      markFromWeek()
      mountPage()
      await typeName('Squats')
      await wrapper!.get('[data-testid="new-cancel"]').trigger('click')
      expect(went).toBe(true)
      expect(trackerView('exercise').items).toHaveLength(1)
    } finally {
      history.back = back
    }
  })
})

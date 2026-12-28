/**
 * The activity page for an item not yet added (K104, K259), at #/new/<section>: Edit plan's Add
 * opens it. It is the item page, empty: what is typed waits until the name goes in (Enter or a
 * click away), which adds the item with its plan, notes and details to the week's plan, and the
 * page becomes the item's page in place, at its address.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ItemPage from '@/components/ItemPage.vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { trackerView } from '@/lib/__tests__/trackerView'
import { useDetailsStore } from '@/stores/details'
import { leaveNotes, typeNotes } from '@/components/ui/__tests__/notesKit'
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
  wrapper = mount(ItemPage, { props: { section, example }, attachTo: document.body })
  return wrapper
}

const nameField = () => wrapper!.get<HTMLElement>('[data-testid="item-name-field"]')
/** Types a name as a person does: the words in the field, then the input event. */
async function typeName(text: string): Promise<void> {
  nameField().element.textContent = text
  await nameField().trigger('input')
}
/** The notes' editable element, once the editor has built it. */
async function notesEl(): Promise<Element> {
  await flushPromises()
  return wrapper!.get('[data-testid="item-notes-field"]').element
}
/** Types the notes, written back as markdown as the editor does. */
async function typeIn(markdown: string): Promise<void> {
  typeNotes(await notesEl(), markdown)
  await nextTick()
}
const field = (key: string) => wrapper!.get<HTMLInputElement>(`input[data-field="${key}"]`)
/** A plan number's name: the `<label for>` its box is named by (K406). */
const labelOf = (key: string) =>
  document.querySelector(`label[for="${field(key).attributes('id')}"]`)!.textContent!.trim()
/** Weight's switch to In kg (K268). */
async function inKg(): Promise<void> {
  await wrapper!
    .findAll('button')
    .find((b) => b.text() === 'In kg')!
    .trigger('click')
}
const headings = () => wrapper!.findAll('h2').map((h) => h.text())
/** Enter in the name: it adds the item. */
async function add(): Promise<void> {
  await nameField().trigger('keydown', { key: 'Enter' })
  await flushPromises()
}
const added = () => trackerView('exercise').items.at(0)!

describe('the activity page for a new item (K104, K259)', () => {
  it('keeps the recommended days picked before the name, and adds them with it (K417)', async () => {
    mountPage()
    const day = (name: string) =>
      wrapper!
        .findAll('[data-testid="item-days"] button')
        .find((b) => b.get('.sr-only').text() === name)!
    await day('Saturday').trigger('click')
    await day('Wednesday').trigger('click')
    expect(day('Wednesday').attributes('aria-pressed')).toBe('true')
    // A new exercise starts at three times a week (K429).
    expect(wrapper!.get('[data-testid="item-days"] [data-slot="days-field-hint"]').text()).toBe(
      'These 2 days, and any 1 other.',
    )
    await typeName('Rows')
    await add()
    const item = trackerView('exercise').items.find((e) => e.name === 'Rows')!
    expect(useDetailsStore().rowsOf('exercise', item.id)).toEqual({
      [WEEK]: { recommendedDays: ['wed', 'sat'] },
    })
  })

  it('is the item page, on an empty Name, one set of one rep three times a week; the week behind doesn’t move (W8)', () => {
    document.documentElement.scrollTop = 900
    mountPage()
    expect(document.documentElement.scrollTop).toBe(900)
    const page = wrapper!.get('[data-testid="new-item-page"]')
    expect(page.attributes('data-slot')).toBe('item-page')
    expect(wrapper!.get('[data-testid="item-type"]').text()).toBe('New exercise')
    // The modal's × is the way back (K319).
    expect(wrapper!.find('[data-testid="back-to-week"]').exists()).toBe(false)
    // The item page's head: Options, no Cancel or Add (K259).
    expect(wrapper!.find('[data-testid="item-arrange"]').exists()).toBe(true)
    expect(wrapper!.text()).not.toContain('Cancel')
    expect(wrapper!.find('form').exists()).toBe(false)
    expect(nameField().text()).toBe('')
    expect(document.activeElement).toBe(nameField().element)
    expect(field('sets').element.value).toBe('1')
    expect(field('reps').element.value).toBe('1')
    expect(field('target').element.value).toBe('3')
    // Weight starts at Bodyweight, with no number to type (K268).
    expect(wrapper!.find('input[data-field="weight"]').exists()).toBe(false)
    // Every row, as the item's page has them, but Recent weeks, hidden while it has no marks
    // (K332); the foot holds Options and Save alone until it exists (K260, K377, K385).
    expect(headings()).toEqual(['This week’s plan', 'Notes', 'Details'])
    expect(wrapper!.find('[data-testid="item-weeks"]').exists()).toBe(false)
    expect(
      wrapper!
        .get('[data-testid="item-foot"]')
        .findAll('button')
        .map((b) => b.text()),
    ).toEqual(['Options', 'Save'])
    // No line under the name until it is added (K324).
    expect(wrapper!.find('[data-testid="item-week-line"]').exists()).toBe(false)
  })

  it('adds the item and closes on Save; with no name it says so and stays (K377)', async () => {
    mountPage()
    const save = () => wrapper!.get<HTMLElement>('[data-testid="item-save-button"]')
    expect(save().attributes('data-variant')).toBe('save')
    save().element.focus()
    await save().trigger('click')
    await flushPromises()
    expect(wrapper!.emitted('close')).toBeUndefined()
    expect(wrapper!.text()).toContain('Enter a name.')
    expect(document.activeElement).toBe(nameField().element)
    await typeName('Dips')
    await save().trigger('click')
    await flushPromises()
    expect(added().name).toBe('Dips')
    expect(trackerView('exercise').items.filter((it) => it.name === 'Dips')).toHaveLength(1)
    expect(wrapper!.emitted('close')).toHaveLength(1)
  })

  /** A press on Save that takes focus from the name, as a browser's does, down only. */
  async function pressSave(button = 0): Promise<HTMLElement> {
    const save = wrapper!.get<HTMLElement>('[data-testid="item-save-button"]').element
    save.getBoundingClientRect = () => new DOMRect(100, 100, 80, 44)
    save.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button, clientX: 140, clientY: 120 }),
    )
    nameField().element.blur()
    await nextTick()
    return save
  }
  const letGo = async (type: 'pointerup' | 'pointercancel', clientY: number) => {
    window.dispatchEvent(new PointerEvent(type, { clientX: 140, clientY }))
    await flushPromises()
  }

  it.each([
    ['slides off it', () => letGo('pointerup', 400)],
    ['the browser takes back', () => letGo('pointercancel', 120)],
  ])('adds the name typed when a press on Save %s (K389)', async (_how, end) => {
    mountPage()
    await typeName('Lunges')
    await pressSave()
    expect(trackerView('exercise').items.some((it) => it.name === 'Lunges')).toBe(false)
    await end()
    expect(trackerView('exercise').items.filter((it) => it.name === 'Lunges')).toHaveLength(1)
    expect(wrapper!.emitted('close')).toBeUndefined()
  })

  it('adds the name typed when a right-click on Save takes the focus (K389)', async () => {
    mountPage()
    await typeName('Lunges')
    await pressSave(2)
    expect(trackerView('exercise').items.filter((it) => it.name === 'Lunges')).toHaveLength(1)
  })

  it('adds the name at the next press or key when no click follows a press on Save (K389)', async () => {
    mountPage()
    await typeName('Lunges')
    await pressSave()
    await letGo('pointerup', 120)
    // A click may still come: on a touch screen the focus moves only after the finger lifts.
    expect(trackerView('exercise').items.some((it) => it.name === 'Lunges')).toBe(false)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }))
    await flushPromises()
    expect(trackerView('exercise').items.filter((it) => it.name === 'Lunges')).toHaveLength(1)
  })

  it('says “Enter a name.” when a whole press on Save takes the focus from an empty one', async () => {
    mountPage()
    const save = await pressSave()
    await letGo('pointerup', 120)
    save.click()
    await flushPromises()
    expect(wrapper!.text()).toContain('Enter a name.')
    expect(wrapper!.emitted('close')).toBeUndefined()
  })

  it('stays open on Save with a field that can’t be saved, focus on it (K377)', async () => {
    mountPage()
    await typeName('Dips')
    const key = wrapper!.findAll('input[data-field]').at(-1)!
    await key.setValue('x'.repeat(MAX_FIELD + 1))
    await wrapper!.get('[data-testid="item-save-button"]').trigger('click')
    await flushPromises()
    expect(wrapper!.emitted('close')).toBeUndefined()
    expect(document.activeElement!.getAttribute('aria-invalid')).toBe('true')
  })

  it('shows Notes as plain words with "Add notes", focus staying in Name (K254, K262)', async () => {
    mountPage()
    const el = await notesEl()
    expect(el.textContent).toBe('')
    expect(el.getAttribute('contenteditable')).toBe('true')
    expect(el.getAttribute('data-placeholder')).toBe('Add notes')
    expect(el.closest('[data-slot="notes-editor"]')!.getAttribute('data-empty')).toBe('true')
    const heading = wrapper!.get('[data-testid="item-notes"] h2')
    expect(el.getAttribute('aria-labelledby')).toBe(heading.attributes('id'))
    expect(wrapper!.get('[data-testid="item-notes"]').text()).not.toContain('Select words')
    expect(document.activeElement).toBe(nameField().element)
  })

  it('has the name where the title goes, empty with “Activity name” in it (K258, K380)', () => {
    mountPage()
    expect(nameField().attributes()).toMatchObject({
      contenteditable: 'plaintext-only',
      role: 'textbox',
      'aria-label': 'Name',
      'data-placeholder': 'Activity name',
      'data-empty': '',
    })
    expect(nameField().element.parentElement!.classList).toContain('title-1')
  })

  it('adds the item on Enter in the name and becomes its page in place, at its address', async () => {
    mountPage()
    await typeName('Goblet squats')
    await nameField().trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(added().name).toBe('Goblet squats')
    expect(location.hash).toBe(`#/item/exercise/${added().id}`)
    expect(wrapper!.find('[data-testid="item-page"]').exists()).toBe(true)
    expect(wrapper!.get('[data-testid="item-type"]').text()).toBe('Exercise')
    expect(nameField().text()).toBe('Goblet squats')
    expect(wrapper!.get('[data-testid="item-week-line"]').text()).toBe(
      'Added to this week’s plan. Changes also apply to later weeks.',
    )
    // Recent weeks and the Work chart stay hidden while they have no marks (K332).
    expect(headings()).toEqual(['This week’s plan', 'Notes', 'Details'])
    expect(wrapper!.find('[data-testid="activity-work"]').exists()).toBe(false)
    // The foot: Options, Add another, Remove, then Save (K332, K377), and Enter moved focus to Add another.
    const foot = wrapper!.get('[data-testid="item-foot"]')
    expect(foot.findAll('button').map((b) => b.text())).toEqual([
      'Options',
      'Add another',
      'Remove',
      'Save',
    ])
    expect(document.activeElement).toBe(wrapper!.get('[data-testid="item-another"]').element)
  })

  it('asks for another with Add another, which a click away leaves unfocused (K332)', async () => {
    mountPage()
    await typeName('Goblet squats')
    nameField().element.blur()
    await nameField().trigger('blur')
    await flushPromises()
    const another = wrapper!.get('[data-testid="item-another"]')
    expect(document.activeElement).not.toBe(another.element)
    expect(another.attributes('data-variant')).toBe('secondary')
    await another.trigger('click')
    expect(wrapper!.emitted('another')).toHaveLength(1)
  })

  it('has no Add another on an item opened, only on one just added here (K332)', () => {
    history.replaceState(null, '', '/#/item/exercise/pu')
    wrapper = mount(ItemPage, {
      props: { section: 'exercise', itemId: 'pu' },
      attachTo: document.body,
    })
    expect(
      wrapper
        .get('[data-testid="item-foot"]')
        .findAll('button')
        .map((b) => b.text()),
    ).toEqual(['Options', 'Remove', 'Save'])
  })

  it('adds the item on a click away from a name, trimmed', async () => {
    mountPage()
    await typeName('  Goblet squats ')
    nameField().element.blur()
    await nameField().trigger('blur')
    await flushPromises()
    expect(added().name).toBe('Goblet squats')
  })

  it('adds nothing on a click away with no name, or on Escape', async () => {
    mountPage()
    await typeName('   ')
    await nameField().trigger('blur')
    await flushPromises()
    await typeName('Squats')
    await nameField().trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect(nameField().text()).toBe('')
    expect(trackerView('exercise').items).toHaveLength(1)
    expect(location.hash).toBe('#/new/exercise')
  })

  it('saves nothing while it has no name, notes and details waiting for it', async () => {
    mountPage()
    await typeIn('**Hinge.**')
    await leaveNotes(await notesEl())
    await field('equipment').setValue('16 kg kettlebell')
    await field('sets').setValue('3')
    expect(trackerView('exercise').items).toHaveLength(1)
    expect(useDetailsStore().$state).toBeDefined()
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
    // The plan in its column at the left, the rest at the right in the order (K327); Recent weeks
    // hidden while it has no marks (K332).
    expect(headings()).toEqual(['This week’s plan', 'Details'])
  })

  it('names another week in its plan heading, with no line under the name (K324)', () => {
    usePlannerStore().nextWeek()
    mountPage()
    expect(headings()[0]).toBe('Plan for the week of 26 October')
    expect(wrapper!.find('[data-testid="item-week-line"]').exists()).toBe(false)
  })

  it('adds an exercise with the plan, notes and details typed before its name', async () => {
    mountPage()
    await field('sets').setValue('3x')
    expect(field('sets').element.value).toBe('3')
    await field('reps').setValue('15')
    await inKg()
    await field('weight').setValue('16,5')
    await field('target').setValue('4')
    await typeIn('**Hinge.**')
    await field('equipment').setValue('16 kg kettlebell')
    await typeName('  Kettlebell swings ')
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
  })

  it('saves each field as it is left once the item exists', async () => {
    mountPage()
    await typeName('Kettlebell swings')
    await add()
    const id = added().id
    await field('sets').setValue('4')
    expect(added().sets).toBe(4)
    await field('works').setValue('Glutes')
    expect(useDetailsStore().fieldOf('exercise', id, WEEK, 'works')).toBe('Glutes')
    await typeIn('Hinge.')
    await leaveNotes(await notesEl())
    expect(useDetailsStore().notesOf('exercise', id, WEEK)).toBe('Hinge.')
    await field('target').setValue('4')
    expect(added().target).toBe(4)
  })

  it('adds an item on an earlier week with its notes and details at that week alone', async () => {
    usePlannerStore().prevWeek()
    mountPage()
    await typeIn('**Hinge.**')
    await field('equipment').setValue('16 kg kettlebell')
    await typeName('Kettlebell swings')
    await add()
    const id = trackerView('exercise').plans['2026-10-12']!.at(0)!.id
    // A new item has no rows, so its first write pins nothing (D5): one row, holding both.
    expect(useDetailsStore().rowsOf('exercise', id)).toEqual({
      '2026-10-12': { notes: '**Hinge.**', fields: { equipment: '16 kg kettlebell' } },
    })
  })

  it('adds a timed exercise counted each side', async () => {
    mountPage()
    await wrapper!
      .findAll('button')
      .find((r) => r.text() === 'Time')!
      .trigger('click')
    expect(labelOf('reps')).toBe('Seconds')
    await field('reps').setValue('45')
    await wrapper!
      .findAll('button')
      .find((r) => r.text() === 'Each side')!
      .trigger('click')
    await typeName('Side plank')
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
    wrapper = mount(ItemPage, { props: { section: id }, attachTo: document.body })
    expect(wrapper.get('[data-testid="item-type"]').text()).toBe('New exercise')
    expect(wrapper.find('[data-field="weight-mode"]').exists()).toBe(false)
    expect(wrapper.find('input[data-field="sets"]').exists()).toBe(true)
    await wrapper
      .findAll('button')
      .find((r) => r.text() === 'Time')!
      .trigger('click')
    await field('reps').setValue('45')
    await wrapper
      .findAll('button')
      .find((r) => r.text() === 'Each side')!
      .trigger('click')
    await typeName('Hip hold')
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
    await wrapper!
      .findAll('button')
      .find((b) => b.text() === 'Steps')!
      .trigger('click')
    expect(labelOf('reps')).toBe('Steps')
    await field('sets').setValue('3')
    await field('reps').setValue('20')
    await typeName('Walking lunges')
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

  it('adds a run with its goal, Sets, Reps and Sides greyed out (K239)', async () => {
    mountPage()
    await wrapper!
      .findAll('button')
      .find((b) => b.text() === 'Run')!
      .trigger('click')
    for (const key of ['sets', 'reps']) {
      expect(field(key).element.value).toBe('')
      expect(field(key).attributes('disabled')).toBeDefined()
    }
    expect(wrapper!.get('[data-field="sides"]').classes()).toContain('opacity-40')
    expect(wrapper!.find('[data-field="weight-mode"]').exists()).toBe(true)
    await field('target').setValue('2')
    await typeName('Park run')
    await add()
    expect(added()).toEqual({
      id: added().id,
      name: 'Park run',
      measure: 'run',
      reps: 0,
      target: 2,
    })
  })

  it('adds a run to a mobility tracker too, with no weight', async () => {
    const trackers = useTrackersStore()
    const id = trackers.createTracker({ name: 'Mobility', kind: 'mobility' })!
    wrapper = mount(ItemPage, { props: { section: id }, attachTo: document.body })
    const measure = wrapper.get('[data-field="measure"]')
    expect(measure.findAll('button').map((b) => b.text())).toEqual(['Reps', 'Time', 'Steps', 'Run'])
    await measure
      .findAll('button')
      .find((b) => b.text() === 'Run')!
      .trigger('click')
    await typeName('Easy jog')
    await add()
    expect(trackers.itemsOf(id)).toEqual([
      { id: expect.any(String), name: 'Easy jog', measure: 'run', reps: 0, target: 3 },
    ])
  })

  it('says “Enter a name.” on Enter with none, adding nothing, focus staying', async () => {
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

  it('adds with the starting plan while a number is over its limit, keeping it to fix', async () => {
    mountPage()
    await field('sets').setValue('25')
    expect(wrapper!.text()).toContain('This is 25 sets. Enter 20 or fewer.')
    await typeName('Squats')
    await add()
    expect(added()).toMatchObject({ name: 'Squats', sets: 1, reps: 1 })
    expect(field('sets').element.value).toBe('25')
    await field('sets').setValue('2')
    expect(field('sets').attributes('aria-invalid')).toBeUndefined()
    expect(added()).toMatchObject({ name: 'Squats', sets: 2 })
  })

  it('adds without notes or a detail that is too long, keeping them to shorten', async () => {
    mountPage()
    await typeIn('x'.repeat(MAX_DETAILS_NOTES + 1))
    await leaveNotes(await notesEl())
    expect(wrapper!.text()).toContain(
      'These notes are 20,001 characters. Shorten them to 20,000 or fewer to save them.',
    )
    await field('works').setValue('y'.repeat(MAX_FIELD + 40))
    expect(wrapper!.text()).toContain(
      'This is 540 characters. Shorten it to 500 or fewer to save it.',
    )
    await typeName('Squats')
    await add()
    const id = added().id
    expect(useDetailsStore().get('exercise', id, WEEK)).toEqual({})
    await typeIn('Deep')
    await leaveNotes(await notesEl())
    expect(useDetailsStore().notesOf('exercise', id, WEEK)).toBe('Deep')
  })

  it('says notes within the count but over 32 KB are too long to save', async () => {
    mountPage()
    await typeIn('€'.repeat(MAX_DETAILS_NOTES))
    await leaveNotes(await notesEl())
    expect(wrapper!.text()).toContain('These notes are too long to save. Shorten them.')
  })

  it('adds a cardio item with its time and distance', async () => {
    mountPage('cardio')
    expect(wrapper!.get('[data-testid="item-type"]').text()).toBe('New cardio')
    expect(field('minutes').attributes('placeholder')).toBe('Add minutes')
    expect(field('distance').attributes('placeholder')).toBe('Add a distance')
    await field('minutes').setValue('45')
    await field('distance').setValue('1,5')
    await typeName('Swimming')
    await add()
    const swim = trackerView('cardio').items.at(0)!
    expect(swim).toEqual({
      id: swim.id,
      name: 'Swimming',
      duration: 2700,
      distance: 1.5,
      target: 3,
    })
  })

  it('adds a cardio item without a number over its limit', async () => {
    mountPage('cardio')
    await field('distance').setValue('2000')
    expect(wrapper!.text()).toContain('Enter 1,000 or fewer.')
    await typeName('Swimming')
    await add()
    const swim = trackerView('cardio').items.at(0)!
    expect(swim).toEqual({ id: swim.id, name: 'Swimming', target: 3 })
  })

  it('adds a food with its goal and nothing else in its plan', async () => {
    mountPage('diet')
    expect(wrapper!.find('input[data-field="sets"]').exists()).toBe(false)
    await field('target').setValue('2')
    await typeName('Beans')
    await add()
    const beans = trackerView('diet').items.at(0)!
    expect(beans).toEqual({ id: beans.id, name: 'Beans', target: 2 })
  })
})

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ItemPage from '@/components/ItemPage.vue'
import { ConfirmHost } from '@/components/ui/confirm-dialog'
import { usePlannerStore } from '@/stores/planner'
import { trackerView } from '@/lib/__tests__/trackerView'
import { useTrackersStore } from '@/stores/trackers'
import { useDetailsStore } from '@/stores/details'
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
const button = () => wrapper!.get<HTMLButtonElement>('[data-testid="item-notes-button"]')
const area = () => wrapper!.find<HTMLTextAreaElement>('textarea')
const field = (key: string) => wrapper!.get<HTMLInputElement>(`input[data-field="${key}"]`)
const stored = () => trackerView('exercise').plans['2026-10-19']!.find((e) => e.id === 'ks')!

/** Type into an input as a person does: the value, then the input event. */
async function type(el: { setValue(value: string): Promise<void> }, text: string) {
  await el.setValue(text)
}

describe('the head', () => {
  it('links back to the week, then says the type, the name and the plan’s chips', () => {
    mountPage()
    const back = wrapper!.get('[data-testid="back-to-week"]')
    expect(back.attributes('href')).toBe('#/')
    expect(back.text()).toBe('Back to the week')
    expect(back.attributes('data-noprint')).toBeDefined()
    expect(wrapper!.get('[data-testid="item-type"]').text()).toBe('Exercise')
    const h1 = wrapper!.get('h1')
    expect(h1.text()).toBe('Kettlebell swings')
    expect(wrapper!.findAll('h1')).toHaveLength(1)
    expect(wrapper!.findAll('[data-testid="item-chip"]').map((c) => c.text())).toEqual([
      '3 × 15',
      '16 kg',
    ])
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

  it('has the sections as rows in layout A’s order, the plan first and Remove last, each labelled by its heading (K65, K104, K120)', () => {
    mountPage()
    const sections = page().findAll('section')
    expect(sections.map((s) => s.get('h2').text())).toEqual([
      'This week’s plan',
      'Notes',
      'Details',
      'Recent weeks',
      'Remove',
    ])
    for (const s of sections) {
      expect(s.attributes('aria-labelledby')).toBe(s.get('h2').attributes('id'))
      // Each a row of the page, like Settings' (K51): no column holds it, its heading sits in the
      // week's name column and its content beside it.
      expect(s.element.parentElement).toBe(page().element)
      expect(s.classes()).toContain('grid-cols-[var(--grid-name-w)_minmax(0,1fr)]')
      expect(s.element.firstElementChild!.tagName).toBe('H2')
      expect(s.element.children).toHaveLength(2)
    }
    // On paper: the head, Notes and Details; the plan and Recent weeks stay off it.
    expect(section('plan').attributes('data-noprint')).toBeDefined()
    expect(section('weeks').attributes('data-noprint')).toBeDefined()
    expect(section('notes').attributes('data-noprint')).toBeUndefined()
    expect(section('details').attributes('data-noprint')).toBeUndefined()
    expect(section('remove').attributes('data-noprint')).toBeDefined()
  })
})

describe('notes', () => {
  it('reads as written, markdown shown and links opening a new tab', () => {
    mountPage()
    const body = wrapper!.get('[data-testid="item-notes-body"]')
    expect(body.html()).toContain('<strong>Hinge, don’t squat.</strong>')
    expect(body.findAll('li').map((li) => li.text())).toEqual(['Brace'])
    const link = body.get('a')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer')
    expect(button().text()).toBe('Edit notes')
    expect(area().exists()).toBe(false)
  })

  it('turns into a field labelled by the heading, saving as you type, and Done turns it back', async () => {
    mountPage()
    await button().trigger('click')
    const ta = area()
    expect(document.activeElement).toBe(ta.element)
    expect(ta.element.selectionStart).toBe(ta.element.value.length)
    expect(ta.attributes('aria-labelledby')).toBe(section('notes').get('h2').attributes('id'))
    expect(section('notes').text()).toContain('Markdown works: **bold**, *italic*, lists, links.')
    expect(button().text()).toBe('Done')
    // Read view stays for paper only while editing.
    expect(wrapper!.get('[data-testid="item-notes-body"]').classes()).toContain('hidden')

    await type(ta, 'Hips drive the bell. ')
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toBe('Hips drive the bell.')
    // The draft keeps its trailing space while the stored copy is trimmed.
    expect(ta.element.value).toBe('Hips drive the bell. ')
    await type(ta, 'Hips drive the bell. Breathe')
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toBe('Hips drive the bell. Breathe')

    await button().trigger('click')
    expect(area().exists()).toBe(false)
    expect(wrapper!.get('[data-testid="item-notes-body"]').text()).toBe(
      'Hips drive the bell. Breathe',
    )
    expect(document.activeElement).toBe(button().element)
  })

  it('turns back on Escape in the field, with focus on Edit notes', async () => {
    mountPage()
    await button().trigger('click')
    await area().trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(area().exists()).toBe(false)
    expect(document.activeElement).toBe(button().element)
    expect(button().text()).toBe('Edit notes')
  })

  it('holds only “Add notes” when there are none, and the field opens empty', async () => {
    mountPage('exercise', 'pu')
    expect(wrapper!.find('[data-testid="item-notes-body"]').exists()).toBe(false)
    expect(button().text()).toBe('Add notes')
    await button().trigger('click')
    expect(area().element.value).toBe('')
    expect(area().attributes('placeholder')).toBeUndefined()
    await type(area(), 'Elbows in')
    await button().trigger('click')
    expect(button().text()).toBe('Edit notes')
    // Clearing them leaves only the button again.
    await button().trigger('click')
    await type(area(), '  ')
    await button().trigger('click')
    expect(button().text()).toBe('Add notes')
    expect(useDetailsStore().get('exercise', 'pu', WEEK)).toEqual({})
  })

  it('counts from 19,000, and over 20,000 says so and saves nothing until they fit', async () => {
    mountPage()
    await button().trigger('click')
    await type(area(), 'a'.repeat(18_999))
    expect(section('notes').text()).not.toContain('of 20,000 characters')
    await type(area(), 'a'.repeat(19_620))
    expect(section('notes').text()).toContain('19,620 of 20,000 characters')
    await type(area(), 'b'.repeat(20_140))
    expect(section('notes').text()).toContain(
      'These notes are 20,140 characters. Shorten them to 20,000 or fewer to save them.',
    )
    expect(area().attributes('aria-invalid')).toBe('true')
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toBe('a'.repeat(19_620))
    await type(area(), 'b'.repeat(20_000))
    expect(area().attributes('aria-invalid')).toBeUndefined()
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toBe('b'.repeat(20_000))
  })

  it('says when notes within the limit are still too big to save (32 KB)', async () => {
    mountPage()
    await button().trigger('click')
    // 12,000 characters of three bytes each: within 20,000, over the API's 32 KB.
    await type(area(), '€'.repeat(12_000))
    expect(section('notes').text()).toContain('These notes are too long to save. Shorten them.')
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toContain('Hinge')
  })

  it('says an item whose id has a slash can’t keep notes, and saves nothing', async () => {
    trackerView('exercise').plans['2026-10-19']!.push({ ...PU, id: 'a/b', name: 'Slashed' })
    mountPage('exercise', 'a/b')
    await button().trigger('click')
    await type(area(), 'Elbows in')
    expect(section('notes').text()).toContain(
      'This item’s notes can’t be saved: its id has a slash in it.',
    )
    expect(useDetailsStore().get('exercise', 'a/b', WEEK)).toEqual({})
    await type(field('works'), 'Chest')
    expect(section('details').text()).toContain(
      'This item’s details can’t be saved: its id has a slash in it.',
    )
  })

  it('takes the stored copy when it changes from elsewhere while being edited (a 409)', async () => {
    mountPage()
    await button().trigger('click')
    await type(area(), 'Mine')
    // The server's copy comes in after a conflict (sync's adoptTheirDetails).
    useDetailsStore().adoptItem('exercise', 'ks', WEEK, { notes: 'Theirs' })
    await nextTick()
    expect(area().element.value).toBe('Theirs')
    // The next keystroke builds on the server's version rather than overwriting it.
    await type(area(), 'Theirs, and more')
    expect(useDetailsStore().notesOf('exercise', 'ks', WEEK)).toBe('Theirs, and more')
    // An error from a draft too long goes when the stored copy replaces it: a cleared one here.
    await type(area(), 'x'.repeat(20_001))
    useDetailsStore().adoptItem('exercise', 'ks', WEEK, {})
    await nextTick()
    expect(area().element.value).toBe('')
    expect(area().attributes('aria-invalid')).toBeUndefined()
  })
})

describe('details', () => {
  it('shows the type’s fields from the registry, each saving as you type', async () => {
    mountPage()
    const labels = section('details')
      .findAll('label')
      .map((l) => l.text())
    expect(labels).toEqual(['Equipment', 'Works', 'Link'])
    expect(field('equipment').element.value).toBe('16 kg kettlebell')
    await type(field('works'), 'Glutes, hamstrings ')
    expect(useDetailsStore().fieldOf('exercise', 'ks', WEEK, 'works')).toBe('Glutes, hamstrings')
    expect(field('works').element.value).toBe('Glutes, hamstrings ')
    // Link takes a row of its own.
    expect(field('link').element.closest('div.col-span-full')).not.toBeNull()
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

  it('says an edit on this week carries on into the weeks after it', () => {
    mountPage()
    expect(line()).toBe(
      'Notes and details for this week. An edit carries on into the weeks after it.',
    )
  })

  it('says an edit on an earlier week changes only that week', () => {
    usePlannerStore().prevWeek()
    mountPage()
    expect(line()).toBe(
      'Notes and details for the week of 12 October. An edit changes only that week.',
    )
  })

  it('says an edit on a later week carries on, as nothing after it is pinned', () => {
    usePlannerStore().nextWeek()
    mountPage()
    expect(line()).toBe(
      'Notes and details for the week of 26 October. An edit carries on into the weeks after it.',
    )
  })

  it('goes while arranging, where the arranging line takes its place', async () => {
    mountPage()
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

  it('reads the notes, the details and the printed details of the week it was opened from', () => {
    mountPage()
    expect(wrapper!.get('[data-testid="item-notes-body"]').text()).toBe('The week before')
    expect(field('equipment').element.value).toBe('16 kg')
    expect(section('details').get('dl').get('dd').text()).toBe('16 kg')
  })

  it('saves an edit there to that week only: this week keeps its notes and details', async () => {
    mountPage()
    await button().trigger('click')
    await type(area(), 'Edited')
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

describe('this week’s plan', () => {
  it('has the Edit dialog’s controls without Name and Note, and no line under its heading', () => {
    mountPage()
    const plan = section('plan')
    expect(wrapper!.find('[data-testid="item-plan-line"]').exists()).toBe(false)
    expect(
      plan
        .findAll('label, [data-slot="segmented-control-label"], [data-slot="stepper-label"]')
        .map((l) => l.text()),
    ).toEqual(['Sets', 'Measure', 'Reps', 'Weight in kg', 'Sides', 'Times a week'])
    expect(field('sets').element.value).toBe('3')
    expect(field('reps').element.value).toBe('15')
    expect(field('weight').element.value).toBe('16')
    expect(field('weight').attributes('placeholder')).toBe('Bodyweight')
    expect(plan.find('input[id$="-name"]').exists()).toBe(false)
    plan.get('button[aria-label="More times a week"]')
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
    await section('plan').get('button[aria-label="More times a week"]').trigger('click')
    expect(stored().target).toBe(4)
    // The chips in the head follow.
    expect(wrapper!.findAll('[data-testid="item-chip"]').map((c) => c.text())).toEqual([
      '4 × 20 s each side',
      '20.5 kg',
    ])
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
    expect(wrapper!.get(`label[for="${field('reps').attributes('id')}"]`).text()).toBe('Steps')
    expect(wrapper!.findAll('[data-testid="item-chip"]').map((c) => c.text())).toEqual([
      '3 × 15 steps',
      '16 kg',
    ])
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
      expect(field(key).element.closest('[data-slot="text-field"]')!.className).toContain(
        'has-disabled:opacity-40',
      )
    }
    const sides = section('plan').get('[data-field="sides"]')
    expect(sides.classes()).toContain('opacity-40')
    expect(sides.findAll('button').every((b) => b.attributes('disabled') !== undefined)).toBe(true)
    expect(segment('Per set').attributes('aria-pressed')).toBe('true')
    expect(field('weight').attributes('disabled')).toBeUndefined()
    await type(field('weight'), '20')
    expect(stored().weight).toBe(20)
    expect(wrapper!.findAll('[data-testid="item-chip"]').map((c) => c.text())).toEqual([
      'Run',
      '20 kg',
    ])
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

  it('has Times a week alone for a food, through the food’s goal', async () => {
    mountPage('diet', 'fish')
    expect(wrapper!.get('[data-testid="item-type"]').text()).toBe('Food')
    expect(wrapper!.findAll('[data-testid="item-chip"]')).toHaveLength(0)
    const plan = section('plan')
    expect(plan.findAll('input[data-field]')).toHaveLength(0)
    expect(plan.find('[data-slot="segmented-control"]').exists()).toBe(false)
    await plan.get('button[aria-label="Fewer times a week"]').trigger('click')
    expect(trackerView('diet').plans['2026-10-19']![0]!.target).toBe(1)
    expect(
      section('details')
        .findAll('label')
        .map((l) => l.text()),
    ).toEqual(['A serving', 'Examples'])
    expect(wrapper!.find('[data-testid="item-link-open"]').exists()).toBe(false)
  })
})

describe('a cardio item (K90)', () => {
  const runs = () => trackerView('cardio').plans['2026-10-19']!

  it('has its type, chips, Minutes and Distance in km, and the goal; Route and Link as details', () => {
    mountPage('cardio', 'ru')
    expect(wrapper!.get('[data-testid="item-type"]').text()).toBe('Cardio')
    expect(wrapper!.findAll('[data-testid="item-chip"]').map((c) => c.text())).toEqual([
      '30 min',
      '5 km',
    ])
    const plan = section('plan')
    expect(plan.findAll('label, [data-slot="stepper-label"]').map((l) => l.text())).toEqual([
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
    await section('plan').get('button[aria-label="More times a week"]').trigger('click')
    expect(runs()[0]!.target).toBe(4)
    expect(wrapper!.findAll('[data-testid="item-chip"]').map((c) => c.text())).toEqual(['7.25 km'])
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
    expect(dl.findAll('div').map((d) => [d.get('dt').text(), d.get('dd').text()])).toEqual([
      ['Minutes', '90.5'],
      ['Times a week', '2'],
    ])
    expect(wrapper!.findAll('[data-testid="item-chip"]').map((c) => c.text())).toEqual([
      '90 min 30 s',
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
    expect(
      section('plan')
        .get('dl')
        .findAll('div')
        .map((d) => [d.get('dt').text(), d.get('dd').text()]),
    ).toEqual([
      ['Distance in km', '40'],
      ['Times a week', '2'],
    ])
  })

  it('names cardio pages in its arranging line', async () => {
    mountPage('cardio', 'ru')
    await wrapper!.get('[data-testid="item-arrange"]').trigger('click')
    expect(wrapper!.get('[data-testid="item-arrange-line"]').text()).toBe(
      'Choose which sections every cardio page shows, and their order.',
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
    expect(dl.findAll('div').map((d) => [d.get('dt').text(), d.get('dd').text()])).toEqual([
      ['Sets', '2'],
      ['Measure', 'Time'],
      ['Seconds', '45'],
      ['Sides', 'Per set'],
      ['Times a week', '3'],
    ])
    expect(wrapper.findAll('[data-testid="item-chip"]').map((c) => c.text())).toEqual(['2 × 45 s'])
  })
})

describe('an item not in the week, by measure', () => {
  it('words a steps item’s amount as Steps, and a run without sets, an amount or sides', () => {
    trackerView('exercise').plans['2026-10-19'] = [{ ...PU }]
    trackerView('exercise').plans['2026-10-12'] = [
      { id: 'ks', name: 'Walking lunges', measure: 'steps', sets: 3, reps: 20, target: 2 },
    ]
    mountPage()
    const rows = () =>
      section('plan')
        .get('dl')
        .findAll('div')
        .map((d) => [d.get('dt').text(), d.get('dd').text()])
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
  it('shows its latest plan as words, read-only, and its chips from that plan', () => {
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
    expect(dl.findAll('div').map((d) => [d.get('dt').text(), d.get('dd').text()])).toEqual([
      ['Sets', '3'],
      ['Measure', 'Reps'],
      ['Reps', '15'],
      ['Weight in kg', '16'],
      ['Sides', 'Per set'],
      ['Times a week', '3'],
    ])
    expect(plan.findAll('input, button')).toHaveLength(0)
    expect(wrapper!.findAll('[data-testid="item-chip"]').map((c) => c.text())).toEqual([
      '3 × 15',
      '16 kg',
    ])
    // Notes and details are read-only too, from the latest plan's week: an edit here would land
    // on a week whose plan doesn't hold the item (F4).
    expect(wrapper!.get('[data-testid="item-notes-body"]').text()).toContain('Hinge, don’t squat.')
    expect(section('notes').findAll('button, textarea')).toHaveLength(0)
    expect(section('details').findAll('input')).toHaveLength(0)
    expect(
      section('details')
        .get('[data-testid="item-latest-details"]')
        .findAll('div')
        .map((d) => [d.get('dt').text(), d.get('dd').text()]),
    ).toEqual([['Equipment', '16 kg kettlebell']])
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
    expect(dl.findAll('div').map((d) => [d.get('dt').text(), d.get('dd').text()])).toEqual([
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

  it('leaves out an exercise’s missing amount, and has only the goal for a food', () => {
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
    ).toEqual(['Times a week'])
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

  it('reads the default plan for an item while nothing is planned', () => {
    trackerView('exercise').plans = {}
    mountPage('exercise', 'pu')
    expect(section('weeks').findAll('[data-testid="recent-week"]')).toHaveLength(8)
    expect(section('plan').get('h2').text()).toBe('This week’s plan')
  })
})

describe('arranging the sections (K66)', () => {
  const arrange = () => wrapper!.get<HTMLButtonElement>('[data-testid="item-arrange"]')
  /** The arranged sections' headings: Remove ends the page, and no type arranges it (K120). */
  const headings = () =>
    page()
      .findAll('section:not([data-testid="item-remove"]) h2')
      .map((h) => h.text())
  const control = (label: string) =>
    wrapper!.get<HTMLButtonElement>(`button[aria-label="${label}"]`)
  const toggle = (heading: string) =>
    page()
      .findAll<HTMLButtonElement>('[role="switch"]')
      .find((s) => s.text() === `Show ${heading}`)!

  it('has Arrange sections at the right of the head’s first line, a quiet Button', () => {
    mountPage()
    expect(arrange().text()).toBe('Arrange sections')
    expect(arrange().attributes('data-variant')).toBe('quiet')
    expect(arrange().find('svg').exists()).toBe(true)
    expect(arrange().attributes('data-noprint')).toBeDefined()
    // Back at the left, the button at the right, on one line.
    const line = arrange().element.parentElement!
    expect(line.firstElementChild).toBe(wrapper!.get('[data-testid="back-to-week"]').element)
    expect(line.lastElementChild).toBe(arrange().element)
  })

  it('shows only the shown sections, in the type’s order, on every page of the type', () => {
    usePlannerStore().setArrangement('strength', {
      order: ['history', 'notes', 'details', 'plan'],
      hidden: ['details'],
    })
    mountPage()
    expect(headings()).toEqual(['Recent weeks', 'Notes', 'This week’s plan'])
    expect(wrapper!.find('[data-testid="item-details"]').exists()).toBe(false)
    wrapper!.unmount()
    mountPage('exercise', 'pu')
    expect(headings()).toEqual(['Recent weeks', 'Notes', 'This week’s plan'])
    // A food's page has its own, still the default.
    wrapper!.unmount()
    mountPage('diet', 'fish')
    expect(headings()).toEqual(['This week’s plan', 'Notes', 'Details', 'Recent weeks'])
  })

  it('lists every section with Show, Move up and Move down; focus stays on the button', async () => {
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
      'Choose which sections every exercise page shows, and their order.',
    )
    expect(headings()).toEqual(['Notes', 'Details', 'This week’s plan', 'Recent weeks'])
    for (const row of page().findAll('section')) {
      const name = row.get('h2').text()
      expect(row.attributes('aria-labelledby')).toBe(row.get('h2').attributes('id'))
      const sw = row.get('[role="switch"]')
      expect(sw.text()).toBe(`Show ${name}`)
      expect(sw.attributes('aria-checked')).toBe(String(name !== 'Details'))
      expect(row.find(`button[aria-label="Move ${name} up"]`).exists()).toBe(true)
      expect(row.find(`button[aria-label="Move ${name} down"]`).exists()).toBe(true)
      expect(row.get('[data-testid="item-arrange-state"]').text()).toBe(
        name === 'Details' ? 'Hidden' : 'Shown',
      )
      // Arranging shows no section's content.
      expect(row.find('input, textarea, ol').exists()).toBe(false)
    }
    // At the ends, the move is aria-disabled rather than disabled, so focus stays on it.
    expect(control('Move Notes up').attributes('aria-disabled')).toBe('true')
    expect(control('Move Notes up').attributes('disabled')).toBeUndefined()
    expect(control('Move Recent weeks down').attributes('aria-disabled')).toBe('true')
    expect(control('Move Notes down').attributes('aria-disabled')).toBeUndefined()
    await arrange().trigger('click')
    expect(arrange().text()).toBe('Arrange sections')
    expect(document.activeElement).toBe(arrange().element)
    expect(headings()).toEqual(['Notes', 'This week’s plan', 'Recent weeks'])
  })

  it('names food pages in a food’s line', async () => {
    mountPage('diet', 'fish')
    await arrange().trigger('click')
    expect(wrapper!.get('[data-testid="item-arrange-line"]').text()).toBe(
      'Choose which sections every food page shows, and their order.',
    )
  })

  it('shows and hides a section at once, for every page of the type', async () => {
    mountPage()
    await arrange().trigger('click')
    await toggle('Details').trigger('click')
    expect(usePlannerStore().arrangementFor('strength').hidden).toEqual(['details'])
    expect(usePlannerStore().arrangementFor('food').hidden).toEqual([])
    expect(toggle('Details').attributes('aria-checked')).toBe('false')
    expect(section('details').get('[data-testid="item-arrange-state"]').text()).toBe('Hidden')
    await toggle('Details').trigger('click')
    expect(usePlannerStore().itemSections).toEqual({})
  })

  it('moves a section, keeping focus on its same button, or the other at an end', async () => {
    mountPage()
    await arrange().trigger('click')
    control('Move Recent weeks up').element.focus()
    await control('Move Recent weeks up').trigger('click')
    await nextTick()
    expect(headings()).toEqual(['This week’s plan', 'Notes', 'Recent weeks', 'Details'])
    expect(document.activeElement).toBe(control('Move Recent weeks up').element)
    await control('Move Recent weeks up').trigger('click')
    await control('Move Recent weeks up').trigger('click')
    await nextTick()
    expect(headings()).toEqual(['Recent weeks', 'This week’s plan', 'Notes', 'Details'])
    // At the top its Move up is at an end, so focus goes to its Move down.
    expect(control('Move Recent weeks up').attributes('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(control('Move Recent weeks down').element)
    // A press at an end does nothing.
    await control('Move Recent weeks up').trigger('click')
    await control('Move Details down').trigger('click')
    expect(headings()).toEqual(['Recent weeks', 'This week’s plan', 'Notes', 'Details'])
    expect(usePlannerStore().arrangementFor('strength').order).toEqual([
      'history',
      'plan',
      'notes',
      'details',
    ])
    await control('Move This week’s plan down').trigger('click')
    await nextTick()
    expect(document.activeElement).toBe(control('Move This week’s plan down').element)
    expect(headings()).toEqual(['Recent weeks', 'Notes', 'This week’s plan', 'Details'])
  })

  it('leaves arranging on Escape, with focus on the button', async () => {
    mountPage()
    await arrange().trigger('click')
    const sw = toggle('Notes')
    sw.element.focus()
    await sw.trigger('keydown', { key: 'a' })
    expect(arrange().text()).toBe('Done')
    await sw.trigger('keydown', { key: 'Escape' })
    expect(arrange().text()).toBe('Arrange sections')
    expect(document.activeElement).toBe(arrange().element)
    expect(page().find('[role="switch"]').exists()).toBe(false)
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
    // Only Remove is left: it isn't one of the sections a type arranges.
    expect(
      page()
        .findAll('section')
        .map((s) => s.attributes('data-testid')),
    ).toEqual(['item-remove'])
    expect(wrapper!.get('[data-testid="item-all-hidden"]').text()).toBe(
      'Every section is hidden. Arrange sections to show one.',
    )
  })
})

describe('the name’s pen and Remove, the same in both modes (K120, K121)', () => {
  let host: VueWrapper | undefined
  beforeEach(() => {
    host = mount(ConfirmHost, { attachTo: document.body })
  })
  afterEach(() => {
    host?.unmount()
    host = undefined
    history.replaceState(null, '', '/')
  })

  const pen = () => wrapper!.get<HTMLButtonElement>('[data-testid="item-rename"]')
  const nameField = () => wrapper!.get<HTMLInputElement>('[data-testid="item-name-field"]')
  const done = () => wrapper!.get('[data-testid="item-rename-done"]')
  const chipTexts = () => wrapper!.findAll('[data-testid="item-chip"]').map((c) => c.text())
  /** Presses a key in the name field, as a person does. */
  async function key(name: string): Promise<void> {
    await nameField().trigger('keydown', { key: name })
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
    it(`shows the title, the pen right after it, the chips and Remove last, Edit plan ${configMode ? 'on' : 'off'}`, () => {
      usePlannerStore().setConfigMode(configMode)
      mountPage()
      const h1 = wrapper!.get('h1')
      expect(h1.text()).toBe('Kettlebell swings')
      expect(h1.classes()).toContain('title-1')
      expect(h1.classes()).not.toContain('sr-only')
      // The pen sits between the name and the chips (option A).
      expect(h1.element.nextElementSibling).toBe(pen().element)
      expect(pen().element.nextElementSibling!.getAttribute('data-testid')).toBe('item-chip')
      expect(pen().attributes('aria-label')).toBe('Rename Kettlebell swings')
      expect(pen().attributes('data-slot')).toBe('icon-button')
      expect(pen().classes()).toEqual(
        expect.arrayContaining(['text-ink-secondary', 'hover:text-ink', 'size-(--edit-ib)']),
      )
      expect(pen().classes()).not.toContain('text-ink')
      expect(chipTexts()).toEqual(['3 × 15', '16 kg'])
      expect(wrapper!.find('[data-testid="item-name-field"]').exists()).toBe(false)
      const sections = page().findAll('section')
      expect(sections.at(-1)!.attributes('data-testid')).toBe('item-remove')
      expect(section('remove').find('p').exists()).toBe(false)
      expect(section('remove').get('button').text()).toBe('Remove from this week on')
    })
  }

  it('has no pen and no Remove for an item not in the week, nor Remove while arranging', async () => {
    mountPage('diet', 'nuts') // in an older week's plan only
    expect(wrapper!.find('[data-testid="item-rename"]').exists()).toBe(false)
    expect(wrapper!.find('[data-testid="item-remove"]').exists()).toBe(false)
    wrapper!.unmount()
    mountPage()
    await wrapper!.get('[data-testid="item-arrange"]').trigger('click')
    expect(wrapper!.find('[data-testid="item-remove"]').exists()).toBe(false)
  })

  it('turns the title into a field in its own type, the name selected, with Done; the chips hide', async () => {
    mountPage()
    await pen().trigger('click')
    await flushPromises()
    const input = nameField()
    expect(input.element.value).toBe('Kettlebell swings')
    expect(document.activeElement).toBe(input.element)
    expect(input.element.selectionStart).toBe(0)
    expect(input.element.selectionEnd).toBe('Kettlebell swings'.length)
    expect(input.attributes('aria-label')).toBe('Name')
    expect(input.classes()).toEqual(
      expect.arrayContaining([
        'title-1',
        'text-(length:--fs-title)',
        'leading-tight',
        'bg-panel',
        'border-control-border',
        'rounded-sm',
      ]),
    )
    expect(done().text()).toBe('Done')
    expect(done().attributes('data-variant')).toBe('quiet')
    expect(chipTexts()).toEqual([])
    expect(wrapper!.find('[data-testid="item-rename"]').exists()).toBe(false)
    // The page keeps its one <h1>, out of sight, while the field shows.
    expect(wrapper!.findAll('h1')).toHaveLength(1)
    expect(wrapper!.get('h1').classes()).toContain('sr-only')
  })

  it('saves on Enter, not as you type, and puts focus back on the pen', async () => {
    mountPage()
    await pen().trigger('click')
    await nameField().setValue('Swings')
    expect(stored().name).toBe('Kettlebell swings')
    await key('Enter')
    expect(stored()).toEqual({ ...KS, name: 'Swings' })
    expect(wrapper!.find('[data-testid="item-name-field"]').exists()).toBe(false)
    expect(wrapper!.get('h1').text()).toBe('Swings')
    expect(document.activeElement).toBe(pen().element)
    expect(pen().attributes('aria-label')).toBe('Rename Swings')
    expect(chipTexts()).toEqual(['3 × 15', '16 kg'])
  })

  it('saves on Done, trimmed, in Edit plan too', async () => {
    usePlannerStore().setConfigMode(true)
    mountPage()
    await pen().trigger('click')
    await nameField().setValue('  Two-hand swings ')
    await done().trigger('click')
    await flushPromises()
    expect(stored()).toEqual({ ...KS, name: 'Two-hand swings' })
    expect(document.activeElement).toBe(pen().element)
  })

  it('puts the old name back on Escape, saving nothing, and keeps arranging on', async () => {
    mountPage()
    await wrapper!.get('[data-testid="item-arrange"]').trigger('click')
    await pen().trigger('click')
    await nameField().setValue('Swings')
    await key('Escape')
    expect(stored().name).toBe('Kettlebell swings')
    expect(wrapper!.find('[data-testid="item-name-field"]').exists()).toBe(false)
    expect(wrapper!.get('h1').text()).toBe('Kettlebell swings')
    expect(document.activeElement).toBe(pen().element)
    // The field's Escape is its own: the page stays in arranging.
    expect(wrapper!.find('[data-testid="item-arrange-line"]').exists()).toBe(true)
    // The next rename starts from the stored name.
    await pen().trigger('click')
    expect(nameField().element.value).toBe('Kettlebell swings')
  })

  it('says “Enter a name.” for an empty name and saves nothing, until there is one', async () => {
    mountPage()
    await pen().trigger('click')
    await nameField().setValue('   ')
    await key('Enter')
    expect(stored().name).toBe('Kettlebell swings')
    expect(wrapper!.text()).toContain('Enter a name.')
    const input = nameField()
    expect(input.attributes('aria-invalid')).toBe('true')
    const error = document.getElementById(input.attributes('aria-describedby')!)!
    expect(error.textContent!.trim()).toBe('Enter a name.')
    expect(document.activeElement).toBe(input.element)
    await done().trigger('click')
    expect(stored().name).toBe('Kettlebell swings')
    await nameField().setValue('Swings')
    await done().trigger('click')
    await flushPromises()
    expect(stored().name).toBe('Swings')
    expect(wrapper!.text()).not.toContain('Enter a name.')
  })

  it('saves nothing on an Enter that ends an input method’s composition', async () => {
    mountPage()
    await pen().trigger('click')
    await nameField().setValue('Swings')
    await nameField().trigger('keydown', { key: 'Enter', isComposing: true })
    expect(stored().name).toBe('Kettlebell swings')
    expect(wrapper!.find('[data-testid="item-name-field"]').exists()).toBe(true)
  })

  it('renames a cardio item and a food the same way', async () => {
    mountPage('cardio', 'ru')
    await pen().trigger('click')
    await nameField().setValue('Jogging')
    await key('Enter')
    expect(trackerView('cardio').items.find((c) => c.id === 'ru')).toEqual({
      ...RUN,
      name: 'Jogging',
    })
    wrapper!.unmount()
    mountPage('diet', 'fish')
    await pen().trigger('click')
    await nameField().setValue('Salmon')
    await key('Enter')
    expect(trackerView('diet').items).toEqual([{ ...FISH, name: 'Salmon' }])
  })

  it('renames an exercise saved without a per-side count as counted per set', async () => {
    const { perSide: _, ...bare } = KS
    trackerView('exercise').plans['2026-10-19'] = [bare as Exercise]
    mountPage()
    await pen().trigger('click')
    await nameField().setValue('Swings')
    await key('Enter')
    expect(stored()).toEqual({ ...KS, name: 'Swings' })
  })

  it('shows the store’s name in the title, and a rename from elsewhere replaces an untouched draft', async () => {
    mountPage()
    trackerView('exercise').updateItem('ks', { ...KS, perSide: false, name: 'KB swings' })
    await nextTick()
    expect(wrapper!.get('h1').text()).toBe('KB swings')
    await pen().trigger('click')
    trackerView('exercise').updateItem('ks', { ...KS, perSide: false, name: 'Swings' })
    await nextTick()
    expect(nameField().element.value).toBe('Swings')
    // Once typed in, the draft is the person's own.
    await nameField().setValue('My swings')
    trackerView('exercise').updateItem('ks', { ...KS, perSide: false, name: 'Other swings' })
    await nextTick()
    expect(nameField().element.value).toBe('My swings')
    // A change to something else leaves the field alone.
    trackerView('exercise').changeTarget('ks', 1)
    await nextTick()
    expect(nameField().element.value).toBe('My swings')
  })

  it('leaves renaming when another tab takes the item out of the week', async () => {
    mountPage()
    await pen().trigger('click')
    trackerView('exercise').removeItem('ks')
    await nextTick()
    // The page shows its latest plan now, read-only, with no field and no pen.
    expect(wrapper!.find('[data-testid="item-name-field"]').exists()).toBe(false)
    expect(wrapper!.find('[data-testid="item-rename"]').exists()).toBe(false)
    expect(wrapper!.get('h1').text()).toBe('Kettlebell swings')
    expect(wrapper!.get('h1').classes()).not.toContain('sr-only')
  })

  it('asks before Remove outside Edit plan; Cancel keeps the item, Remove takes it off', async () => {
    history.replaceState(null, '', '/#/item/exercise/ks')
    mountPage()
    await section('remove').get('button').trigger('click')
    await flushPromises()
    const dialog = document.querySelector<HTMLElement>('[role="alertdialog"]')!
    expect(dialog.querySelector('h2')!.textContent).toBe('Remove Kettlebell swings?')
    await answer('Cancel')
    expect(trackerView('exercise').items.map((e) => e.id)).toEqual(['ks', 'pu'])
    await section('remove').get('button').trigger('click')
    await answer('Remove')
    expect(trackerView('exercise').items.map((e) => e.id)).toEqual(['pu'])
    expect(location.hash).toBe('#/')
  })

  it('removes a cardio item and a food from this week only, in Edit plan too', async () => {
    usePlannerStore().setConfigMode(true)
    mountPage('cardio', 'ru')
    await section('remove').get('button').trigger('click')
    await answer('Remove')
    expect(trackerView('cardio').items).toEqual([])
    expect(trackerView('cardio').plans['2026-10-12']).toHaveLength(2)
    wrapper!.unmount()
    mountPage('diet', 'fish')
    await section('remove').get('button').trigger('click')
    await answer('Remove')
    expect(trackerView('diet').items).toEqual([])
  })

  it('removes nothing when the week changes while it asks', async () => {
    mountPage()
    await section('remove').get('button').trigger('click')
    await flushPromises()
    usePlannerStore().weekOffset = -1
    await answer('Remove')
    expect(trackerView('exercise').plans['2026-10-19']!.map((e) => e.id)).toEqual(['ks', 'pu'])
  })
})

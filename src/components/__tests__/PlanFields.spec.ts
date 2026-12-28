import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import PlanFields from '@/components/PlanFields.vue'
import { useExerciseForm } from '@/composables/exerciseForm'
import { useCardioForm } from '@/composables/cardioForm'
import { useMeasureForm } from '@/composables/measureForm'
import type { PlanKind } from '@/lib/trackerTypes'

// The plan's numbers on a narrow page (K348, mockup 261219-phone-plan-fields, Q1 A): rows, each
// label beside a short box, in place of the boxes (K406), which a wide page keeps.

let wrapper: VueWrapper | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

function mountPlan(
  kind: PlanKind,
  narrow: boolean,
  setUp: (
    f: ReturnType<typeof useExerciseForm>,
    c: ReturnType<typeof useCardioForm>,
    m: ReturnType<typeof useMeasureForm>,
  ) => void = () => {},
) {
  const form = useExerciseForm()
  const cardioForm = useCardioForm()
  const measureForm = useMeasureForm()
  setUp(form, cardioForm, measureForm)
  wrapper = mount(PlanFields, {
    props: { kind, form, cardioForm, measureForm, target: 3, errors: {}, idBase: 'pf', narrow },
    attachTo: document.body,
  })
  return { form, cardioForm, measureForm }
}

const rows = () => wrapper!.findAll('[data-slot="plan-row"]')
/** Each row's visible label, as the page shows it (the sr-only words left out). */
const visibleLabels = () =>
  rows().map((r) => {
    const label = r.get('label').element.cloneNode(true) as HTMLElement
    label.querySelectorAll('.sr-only').forEach((s) => s.remove())
    return label.textContent!.trim()
  })
/** A box's accessible name, from its `<label for>`: the label's words, the sr-only ones too. */
const nameOf = (input: HTMLInputElement) =>
  document.querySelector(`label[for="${input.id}"]`)!.textContent!.replace(/\s+/g, ' ').trim()
const units = () =>
  rows().map((r) => {
    const unit = r.find('[data-slot="plan-row-unit"]')
    return unit.exists() ? unit.text() : ''
  })

describe('a narrow page: the plan’s numbers are rows (K348)', () => {
  it('an exercise: Sets, Reps and Times a week, each a label tied to its box, and no boxes row', () => {
    mountPlan('exercise', true)
    expect(wrapper!.find('[data-slot="plan-boxes"]').exists()).toBe(false)
    expect(wrapper!.find('[data-testid="plan-rows"]').exists()).toBe(true)
    expect(visibleLabels()).toEqual(['Sets', 'Reps', 'Times a week'])
    const inputs = wrapper!.findAll<HTMLInputElement>('[data-slot="plan-row"] input')
    expect(inputs.map((i) => i.attributes('data-field'))).toEqual(['sets', 'reps', 'target'])
    for (const input of inputs) {
      // A plain <label for> names each box (no heading to point at).
      expect(input.attributes('aria-labelledby')).toBeUndefined()
      expect(input.element.labels).toHaveLength(1)
    }
    expect(inputs.map((i) => nameOf(i.element))).toEqual(['Sets', 'Reps', 'Times a week'])
    expect(rows().map((r) => r.attributes('data-testid'))).toEqual([
      'plan-row-sets',
      'plan-row-reps',
      'plan-row-target',
    ])
  })

  it('the amount’s label follows Measure, as the table’s heading does', () => {
    mountPlan('exercise', true, (f) => f.onMeasure('time'))
    expect(visibleLabels()).toEqual(['Sets', 'Seconds', 'Times a week'])
  })

  it('cardio: Time with “min” and Distance with “km” in their boxes, “Add” when empty; the names keep the unit', () => {
    mountPlan('cardio', true, (_, c) => (c.minutes.value = '30'))
    expect(visibleLabels()).toEqual(['Time', 'Distance', 'Times a week'])
    expect(units()).toEqual(['min', 'km', ''])
    const inputs = wrapper!.findAll<HTMLInputElement>('[data-slot="plan-row"] input')
    expect(inputs.map((i) => nameOf(i.element))).toEqual([
      'Time in minutes',
      'Distance in km',
      'Times a week',
    ])
    expect(inputs.map((i) => i.attributes('placeholder') ?? '')).toEqual(['Add', 'Add', ''])
    expect(inputs[0]!.element.value).toBe('30')
    // The unit is drawn, not read: the name already says it.
    for (const unit of wrapper!.findAll('[data-slot="plan-row-unit"]'))
      expect(unit.attributes('aria-hidden')).toBe('true')
  })

  it('a run greys out the Sets and amount rows in place, disabled, at 40%', () => {
    mountPlan('exercise', true, (f) => f.onMeasure('run'))
    const [sets, reps, times] = rows()
    for (const r of [sets!, reps!]) {
      expect(r.classes()).toContain('opacity-40')
      expect(r.get('input').attributes('disabled')).toBeDefined()
    }
    expect(times!.classes()).not.toContain('opacity-40')
  })

  it('a typed number saves on leaving, as the table’s does (K259)', async () => {
    const { form } = mountPlan('exercise', true)
    const sets = wrapper!.get<HTMLInputElement>('input[data-field="sets"]')
    // setValue fires input, then change, as leaving the box does.
    await sets.setValue('4')
    expect(form.sets.value).toBe('4')
    expect(wrapper!.emitted('change')).toHaveLength(1)
    const times = wrapper!.get<HTMLInputElement>('input[data-field="target"]')
    await times.setValue('5')
    expect(wrapper!.emitted('update:target')).toEqual([[5]])
  })

  it('a press on a box’s edge or its unit puts the cursor in it', async () => {
    mountPlan('cardio', true)
    const box = wrapper!.get('[data-testid="plan-row-distance"] [data-slot="plan-row-box"]')
    await box.trigger('click')
    expect(document.activeElement).toBe(box.get('input').element)
  })

  it('In kg’s box may shrink to 64px rather than leave its line (K329)', async () => {
    mountPlan('exercise', true, (f) => f.onWeightMode(true))
    const kg = wrapper!.get('[data-slot="kg-field"]')
    // A press on its edge or "kg" puts the cursor in it, as a row's box does.
    await kg.trigger('click')
    expect(document.activeElement).toBe(kg.get('input').element)
    expect(kg.classes()).toContain('min-w-16')
    expect(kg.classes()).not.toContain('flex-none')
    expect(wrapper!.get('[data-slot="plan-fields"]').attributes('data-narrow')).toBe('')
  })
})

describe('a food’s or a habit’s goal: a sentence to fill in (K428)', () => {
  const words = () => wrapper!.get('[data-slot="plan-goal-sentence"]').text().replace(/\s+/g, ' ')
  const names = () =>
    wrapper!.findAll('[data-testid="plan-goal"] input').map((i) => i.attributes('aria-label'))
  const count = (_f: unknown, _c: unknown, m: ReturnType<typeof useMeasureForm>) =>
    m.load({ id: 'w', name: 'Water', target: 7, measure: 'count', perDay: 5, unit: 'cups' })

  for (const narrow of [false, true]) {
    it(`Measure, then the goal, on a ${narrow ? 'narrow' : 'wide'} page, with no other boxes`, () => {
      mountPlan('food', narrow)
      expect(wrapper!.find('[data-slot="plan-boxes"]').exists()).toBe(false)
      expect(wrapper!.find('[data-slot="plan-rows"]').exists()).toBe(false)
      const all = wrapper!.findAll('[data-field="measure"], [data-testid="plan-goal"]')
      expect(all.map((e) => e.attributes('data-field') ?? 'goal')).toEqual(['measure', 'goal'])
      expect(words()).toBe('days a week')
      expect(names()).toEqual(['Days a week'])
      const goal = wrapper!.get('[data-testid="plan-goal"]')
      expect(goal.attributes('role')).toBe('group')
      const label = document.getElementById(goal.attributes('aria-labelledby')!)
      expect(label!.textContent).toBe('Goal')
    })

    it(`a count asks for the number and what it counts too, ${narrow ? 'narrow' : 'wide'}`, () => {
      mountPlan('food', narrow, count)
      expect(words()).toBe('a day, on days a week')
      expect(names()).toEqual(['Target a day', 'Unit', 'Days a week'])
      const inputs = wrapper!.findAll<HTMLInputElement>('[data-testid="plan-goal"] input')
      expect(inputs.map((i) => i.element.value)).toEqual(['5', 'cups', '3'])
      // A phone's keyboard would write "Cups".
      expect(inputs.map((i) => i.attributes('autocapitalize'))).toEqual([
        undefined,
        'none',
        undefined,
      ])
    })
  }

  it('says “day a week” for 1, as it is typed', async () => {
    mountPlan('food', false)
    const days = wrapper!.get<HTMLInputElement>('input[data-field="target"]')
    await days.setValue('1')
    expect(words()).toBe('day a week')
    expect(wrapper!.emitted('update:target')).toEqual([[1]])
    await days.setValue('9')
    expect(words()).toBe('days a week')
    expect(wrapper!.text()).toContain('Enter 7 or fewer.')
    expect(wrapper!.emitted('update:target')).toHaveLength(1)
  })

  it('ties a unit’s message to its box', async () => {
    const { measureForm } = mountPlan('food', false, count)
    await wrapper!.get<HTMLInputElement>('input[data-field="unit"]').setValue('3')
    expect(measureForm.unitError()).toBe('Enter a word, such as cups.')
    await wrapper!.setProps({ errors: { unit: measureForm.unitError() } })
    const unit = wrapper!.get('input[data-field="unit"]')
    const message = document.getElementById(unit.attributes('aria-describedby')!)
    expect(message!.textContent).toContain('Enter a word, such as cups.')
    // Another measure has no unit, so nothing is wrong with it.
    measureForm.onMeasure('light')
    expect(measureForm.unitError()).toBeUndefined()
  })

  it('an exercise and a cardio item have no goal sentence', () => {
    for (const kind of ['exercise', 'cardio'] as const) {
      mountPlan(kind, false)
      expect(wrapper!.find('[data-testid="plan-goal"]').exists()).toBe(false)
      wrapper!.unmount()
    }
  })
})

describe('a wide page: a box for each number (K406)', () => {
  it('each number its own box with its label over it, tied by for; no rows', () => {
    mountPlan('cardio', false)
    expect(wrapper!.find('[data-testid="plan-rows"]').exists()).toBe(false)
    expect(wrapper!.find('table').exists()).toBe(false)
    const labels = wrapper!.findAll('[data-slot="plan-box-label"]').map((l) => l.text())
    expect(labels).toEqual(['Minutes', 'Distance in km', 'Times a week'])
    expect(wrapper!.findAll('[data-slot="plan-box"]')).toHaveLength(3)
    const minutes = wrapper!.get<HTMLInputElement>('input[data-field="minutes"]')
    expect(nameOf(minutes.element)).toBe('Minutes')
    expect(minutes.attributes('placeholder')).toBe('Add minutes')
    expect(wrapper!.get('[data-slot="plan-box-unit"]').text()).toBe('min')
    expect(wrapper!.get('[data-slot="plan-fields"]').attributes('data-narrow')).toBeUndefined()
  })

  it('every number has a label element for its input, and a press on its box focuses it', async () => {
    mountPlan('exercise', false)
    const inputs = wrapper!.findAll<HTMLInputElement>('[data-slot="plan-box"] input')
    expect(inputs.map((i) => nameOf(i.element))).toEqual(['Sets', 'Reps', 'Times a week'])
    for (const input of inputs) {
      const label = document.querySelector<HTMLLabelElement>(`label[for="${input.element.id}"]`)
      expect(label?.control).toBe(input.element)
    }
    expect(wrapper!.get('[data-slot="plan-box"]').classes()).toEqual(
      expect.arrayContaining(['border-control-border', 'bg-panel', 'rounded-sm']),
    )
    await wrapper!.get('[data-slot="plan-box"]').trigger('click')
    expect(document.activeElement).toBe(inputs[0]!.element)
  })

  it('a run greys out Sets and the amount at 40%, and keeps Times a week', () => {
    mountPlan('exercise', false, (f) => f.onMeasure('run'))
    const fields = wrapper!.findAll('[data-slot="plan-box-field"]')
    expect(fields.map((f) => f.classes().includes('opacity-40'))).toEqual([true, true, false])
    expect(wrapper!.get<HTMLInputElement>('input[data-field="sets"]').element.disabled).toBe(true)
  })
})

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

  it('a food: one row, Times a week', () => {
    mountPlan('food', true)
    expect(visibleLabels()).toEqual(['Times a week'])
    expect(wrapper!.find('[data-slot="plan-boxes"]').exists()).toBe(false)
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

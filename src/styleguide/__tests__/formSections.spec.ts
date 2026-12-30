import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ItemPageSection from '../sections/ItemPageSection.vue'
import SegmentedControlSection from '../sections/SegmentedControlSection.vue'

/** The form sections' states for Steps, Run and the open Notes (K237, K239, K241). */

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

describe('SegmentedControlSection', () => {
  it('draws Measure’s four choices, and Disabled with its label faded', () => {
    wrapper = mount(SegmentedControlSection, { attachTo: document.body })
    const measure = wrapper.get('#sg-segmented-control-measure')
    expect(measure.findAll('button').map((b) => b.text())).toEqual(['Reps', 'Time', 'Steps', 'Run'])
    const disabled = wrapper.get('#sg-segmented-control-reps-disabled')
    expect(disabled.classes()).toContain('opacity-40')
    expect(disabled.get('[data-slot="segmented-control-label"]').text()).toBe('Sides')
  })
})

describe('ItemPageSection', () => {
  const show = async (label: string) => {
    const picker = wrapper!.findAll('button').find((b) => b.text() === label)!
    await picker.trigger('click')
  }

  it('shows a run with Sets, Reps and Sides greyed out (K239)', async () => {
    wrapper = mount(ItemPageSection, { attachTo: document.body })
    await show('Run')
    const run = wrapper.get('#sg-item-page-run')
    expect(run.get('input[data-field="sets"]').attributes('disabled')).toBeDefined()
    expect(run.get('input[data-field="reps"]').attributes('disabled')).toBeDefined()
    expect(run.get('[data-field="sides"]').classes()).toContain('opacity-40')
    expect(run.find('[data-field="weight-mode"]').exists()).toBe(true)
  })

  it('shows a new item: the same page, empty, with "Add notes" in its notes (K259, K262)', async () => {
    wrapper = mount(ItemPageSection, { attachTo: document.body })
    await show('New')
    const page = wrapper.get('#sg-item-page-new')
    expect(page.find('[data-testid="new-item-page"]').exists()).toBe(true)
    await flushPromises()
    const notes = page.get('[data-testid="item-notes-field"]')
    expect(notes.attributes('contenteditable')).toBe('true')
    expect(notes.attributes('data-placeholder')).toBe('Add notes')
    expect(notes.element.closest('[data-slot="notes-editor"]')!.getAttribute('data-empty')).toBe(
      'true',
    )
  })

  it('shows a programme’s activity, whose number saves with a line and Undo (K505, K506)', async () => {
    wrapper = mount(ItemPageSection, { attachTo: document.body })
    await show('Programme')
    await flushPromises()
    const page = wrapper.get('#sg-item-page-programme')
    expect(page.get('[data-testid="item-plan"]').text()).toContain('This week is a deload.')
    expect(page.find('[data-testid="item-charts"] [data-testid="programme-chart"]').exists()).toBe(
      true,
    )
    const weight = page.get<HTMLInputElement>('input[data-field="weight"]')
    const was = weight.element.value
    await weight.setValue('50')
    await weight.trigger('change')
    await flushPromises()
    expect(page.get('[data-testid="plan-saved"]').text()).toContain(`Weight ${was} kg → 50 kg`)
    await page.get('[data-testid="plan-undo"]').trigger('click')
    await flushPromises()
    expect(weight.element.value).toBe(was)
    expect(page.find('[data-testid="plan-saved"]').exists()).toBe(false)
  })
})

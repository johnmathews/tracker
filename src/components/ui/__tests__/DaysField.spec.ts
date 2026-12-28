import { settle } from './setup'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, provide } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { DaysField } from '@/components/ui/days-field'
import { LABEL_COLUMN } from '@/lib/labelColumn'
import type { Weekday } from '@/lib/storage'

let wrapper: VueWrapper | undefined
afterEach(() => wrapper?.unmount())

function mountField(modelValue: Weekday[], more: Record<string, unknown> = {}): VueWrapper {
  const w = mount(DaysField, {
    attachTo: document.body,
    props: {
      label: 'Recommended',
      modelValue,
      ...more,
      'onUpdate:modelValue': (value: readonly Weekday[]) => w.setProps({ modelValue: value }),
    },
  }) as VueWrapper
  return (wrapper = w)
}

const days = () => wrapper!.findAll('button')
const chosen = () =>
  days()
    .filter((b) => b.attributes('aria-pressed') === 'true')
    .map((b) => b.get('[aria-hidden="true"]').text())
const sent = () => wrapper!.emitted('update:modelValue')?.map(([v]) => v)

describe('DaysField (K417)', () => {
  it('is a group named by its label, of seven toggles named by their full days', () => {
    mountField(['wed', 'sat'])
    const group = wrapper!.get('[role="group"]')
    const label = document.getElementById(group.attributes('aria-labelledby')!)!
    expect(label.textContent).toBe('Recommended')
    expect(days().map((b) => b.get('[aria-hidden="true"]').text())).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ])
    expect(days().map((b) => b.get('.sr-only').text())).toEqual([
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ])
    expect(chosen()).toEqual(['Wed', 'Sat'])
    expect(group.attributes('aria-describedby')).toBeUndefined()
  })

  it('adds a day or takes it away on a press, and hands the days back in week order', async () => {
    mountField(['sat'])
    await days()[2]!.trigger('click')
    await settle()
    await days()[5]!.trigger('click')
    await settle()
    await days()[2]!.trigger('click')
    await settle()
    expect(sent()).toEqual([['wed', 'sat'], ['wed'], []])
    expect(chosen()).toEqual([])
  })

  it('ties its hint to the group, and an error takes the hint’s place', async () => {
    mountField([], { hint: 'Pick any.' })
    const line = () => wrapper!.get('[data-slot="days-field-hint"]')
    expect(wrapper!.get('[role="group"]').attributes('aria-describedby')).toBe(
      line().attributes('id'),
    )
    expect(line().text()).toBe('Pick any.')
    await wrapper!.setProps({ error: 'Too long to save.' })
    expect(line().text()).toBe('Too long to save.')
    expect(line().classes()).toContain('text-error-ink')
  })

  it('sits beside its label in a label column, and under it elsewhere', () => {
    mountField([])
    expect(wrapper!.get('[data-slot="days-field"]').classes()).toContain('flex-col')
    wrapper!.unmount()
    const Column = defineComponent({
      setup() {
        provide(LABEL_COLUMN, true)
        return () => h(DaysField, { label: 'Recommended', modelValue: [] })
      },
    })
    wrapper = mount(Column, { attachTo: document.body })
    expect(wrapper.get('[data-slot="days-field"]').classes()).toContain('flex-row')
  })

  it('keeps its hint in one block with the days, so it follows them under the label (K429)', () => {
    const Column = defineComponent({
      setup() {
        provide(LABEL_COLUMN, true)
        return () => h(DaysField, { label: 'Recommended', modelValue: [], hint: 'A line.' })
      },
    })
    wrapper = mount(Column, { attachTo: document.body })
    const block = wrapper.get('[data-slot="days-field-days"]')
    expect(block.find('[role="group"]').exists()).toBe(true)
    expect(block.get('[data-slot="days-field-hint"]').text()).toBe('A line.')
    expect(block.text()).not.toContain('Recommended')
  })
})

import { settle } from './setup'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import {
  RadioCard,
  RadioCardRecommendedSwatch,
  RadioCardTodaySwatch,
  radioCardVariants,
} from '@/components/ui/radio-card'

const marks = [
  { value: 'squiggles', label: 'Squiggles' },
  { value: 'ticks', label: 'Ticks' },
  { value: 'faces', label: 'Faces' },
]

function mountCard(modelValue: string, picture = true): VueWrapper {
  const wrapper: VueWrapper = mount(RadioCard, {
    attachTo: document.body,
    props: {
      label: 'Marks',
      options: marks,
      modelValue,
      'onUpdate:modelValue': (value: string) => wrapper.setProps({ modelValue: value }),
    },
    slots: picture
      ? { picture: ({ option }: { option: { value: string } }) => h('i', option.value) }
      : {},
  })
  return wrapper
}

function checked(wrapper: VueWrapper): (string | undefined)[] {
  return wrapper.findAll('[role="radio"]').map((r) => r.attributes('aria-checked'))
}

describe('RadioCard', () => {
  it('is a radiogroup labelled by its visible label, a radio button per option', () => {
    const wrapper = mountCard('ticks')
    const label = wrapper.get('[data-slot="radio-card-label"]')
    expect(label.text()).toBe('Marks')
    expect(label.classes()).toContain('label')
    const group = wrapper.get('[role="radiogroup"]')
    expect(group.attributes('aria-labelledby')).toBe(label.attributes('id'))
    const rows = wrapper.findAll('[role="radio"]')
    expect(rows.map((r) => r.element.tagName)).toEqual(['BUTTON', 'BUTTON', 'BUTTON'])
    expect(rows.map((r) => r.get('[data-slot="radio-card-name"]').text())).toEqual([
      'Squiggles',
      'Ticks',
      'Faces',
    ])
    expect(checked(wrapper)).toEqual(['false', 'true', 'false'])
  })

  it('draws each option’s picture beside its name, hidden from the accessible name', () => {
    const wrapper = mountCard('ticks')
    const pictures = wrapper.findAll('[data-slot="radio-card-picture"]')
    expect(pictures.map((p) => p.text())).toEqual(['squiggles', 'ticks', 'faces'])
    expect(pictures.every((p) => p.attributes('aria-hidden') === 'true')).toBe(true)
    expect(wrapper.get('[data-slot="radio-card-dot"]').attributes('aria-hidden')).toBe('true')
  })

  it('leaves the picture out when none is given', () => {
    expect(mountCard('ticks', false).find('[data-slot="radio-card-picture"]').exists()).toBe(false)
  })

  it('chooses the pressed row, and keeps the chosen row chosen', async () => {
    const wrapper = mountCard('squiggles')
    await wrapper.findAll('[role="radio"]')[2]!.trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([['faces']])
    expect(checked(wrapper)).toEqual(['false', 'false', 'true'])
    await wrapper.findAll('[role="radio"]')[2]!.trigger('click')
    expect(checked(wrapper)).toEqual(['false', 'false', 'true'])
  })

  it('moves to the next row with the arrow keys and chooses it', async () => {
    const wrapper = mountCard('squiggles')
    await settle()
    const rows = wrapper.findAll('[role="radio"]')
    ;(rows[0]!.element as HTMLElement).focus()
    await rows[0]!.trigger('keydown', { key: 'ArrowDown' })
    await settle()
    expect(document.activeElement).toBe(rows[1]!.element)
    expect(checked(wrapper)).toEqual(['false', 'true', 'false'])
  })

  it('outlines a row in control-border, the chosen one 2px ink, and wraps on a phone', () => {
    const classes = radioCardVariants().split(' ')
    expect(classes).toEqual(
      expect.arrayContaining([
        'min-h-19',
        'border',
        'border-control-border',
        'rounded-md',
        'aria-checked:border-2',
        'aria-checked:border-ink',
        'hover:not-aria-checked:bg-tile',
        'max-sm:flex-wrap',
      ]),
    )
  })

  it('gives an option a line saying what it means, named by its name and described by the line', () => {
    const wrapper = mount(RadioCard, {
      attachTo: document.body,
      props: {
        label: 'What Claude can do',
        options: [
          { value: 'read', label: 'Read only', hint: 'See your plans, marks and notes.' },
          { value: 'write', label: 'Read and change', hint: 'Also mark days.' },
        ],
        modelValue: 'read',
      },
    })
    const row = wrapper.findAll('[role="radio"]')[0]!
    const name = row.get('[data-slot="radio-card-name"]')
    const hint = row.get('[data-slot="radio-card-hint"]')
    expect(name.text()).toBe('Read only')
    expect(name.classes()).toContain('font-semibold')
    expect(hint.text()).toBe('See your plans, marks and notes.')
    expect(hint.classes()).toEqual(expect.arrayContaining(['caption', 'text-ink-secondary']))
    expect(row.attributes('aria-labelledby')).toBe(name.attributes('id'))
    expect(row.attributes('aria-describedby')).toBe(hint.attributes('id'))
    // The dot sits beside the name, not the middle of the two lines.
    expect(row.classes()).toContain('items-start')
    wrapper.unmount()
  })

  it('leaves a row without a line as it was', () => {
    const wrapper = mountCard('ticks', false)
    const row = wrapper.findAll('[role="radio"]')[0]!
    expect(row.find('[data-slot="radio-card-hint"]').exists()).toBe(false)
    expect(row.attributes('aria-describedby')).toBeUndefined()
    expect(row.classes()).not.toContain('items-start')
    wrapper.unmount()
  })

  it('lays short rows out in columns, two to a row on a phone, each at least 44px (K205)', () => {
    const wrapper = mount(RadioCard, {
      props: { label: 'Press animation', options: marks, modelValue: 'ticks', columns: true },
    })
    expect(wrapper.attributes('data-columns')).toBe('')
    const group = wrapper.get('[role="radiogroup"]')
    expect(group.classes()).toEqual(expect.arrayContaining(['grid', 'max-sm:grid-cols-2']))
    const row = wrapper.findAll('[role="radio"]')[0]!
    expect(row.classes()).toEqual(expect.arrayContaining(['min-h-11', 'max-sm:flex-nowrap']))
    expect(row.classes()).not.toContain('min-h-19')
    // Without columns, the list and its rows are as they were.
    const list = mountCard('ticks', false)
    expect(list.attributes('data-columns')).toBeUndefined()
    expect(list.get('[role="radiogroup"]').classes()).toContain('flex-col')
    wrapper.unmount()
    list.unmount()
  })
})

describe('RadioCardTodaySwatch (K363)', () => {
  it('is "Sat" filled with the colour, in the colour’s -on, with no line, hidden from screen readers', () => {
    const wrapper = mount(RadioCardTodaySwatch, { props: { colour: 'pale-red' } })
    const el = wrapper.get('[data-slot="radio-card-today-swatch"]')
    expect(el.text()).toBe('Sat')
    expect(el.attributes('aria-hidden')).toBe('true')
    // Its own `data-today-border` points `--today-line` and `--today-on` at its colour (main.css).
    expect(el.attributes('data-today-border')).toBe('pale-red')
    expect(el.classes()).toEqual(expect.arrayContaining(['bg-today', 'text-today-on']))
    // Today's highlight draws no line (K363), so neither does its swatch.
    expect(el.classes().some((c) => /^border(-|$)/.test(c))).toBe(false)
    wrapper.unmount()
  })
})

describe('RadioCardRecommendedSwatch (K416)', () => {
  it('is an empty day’s box, its border in the colour, hidden from screen readers', () => {
    const wrapper = mount(RadioCardRecommendedSwatch, { props: { colour: 'light-green' } })
    const el = wrapper.get('[data-slot="radio-card-recommended-swatch"]')
    expect(el.attributes('aria-hidden')).toBe('true')
    // Its own `data-recommended-colour` points `--recommended` at its colour (main.css).
    expect(el.attributes('data-recommended-colour')).toBe('light-green')
    expect(el.get('[data-slot="day-mark-outline"]').classes()).toContain('stroke-recommended')
    expect(el.find('[data-slot="day-mark-stroke"]').exists()).toBe(false)
    wrapper.unmount()
  })
})

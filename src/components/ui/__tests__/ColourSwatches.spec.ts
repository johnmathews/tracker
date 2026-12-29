import { settle } from './setup'
import { describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { ColourSwatches, type ColourOption } from '@/components/ui/colour-swatches'

const options: ColourOption[] = [
  { value: 'none', label: 'None' },
  { value: 'blue', label: 'Blue', tint: 'var(--tracker-blue)' },
  { value: 'teal', label: 'Teal', tint: 'var(--tracker-teal)' },
]

function mountSwatches(modelValue: string): VueWrapper {
  const wrapper: VueWrapper = mount(ColourSwatches, {
    attachTo: document.body,
    props: {
      label: 'Colour for Kettlebells',
      options,
      modelValue,
      class: 'mt-2',
      'onUpdate:modelValue': (value: string) => wrapper.setProps({ modelValue: value }),
    },
  })
  return wrapper
}
const swatches = (w: VueWrapper) => w.findAll('[role="radio"]')
const checked = (w: VueWrapper) =>
  swatches(w)
    .filter((s) => s.attributes('aria-checked') === 'true')
    .map((s) => s.attributes('aria-label'))

describe('ColourSwatches', () => {
  it('is a radio group named by its label, of swatches named by their colours, one chosen', () => {
    const wrapper = mountSwatches('teal')
    const group = wrapper.get('[role="radiogroup"]')
    expect(group.attributes('aria-label')).toBe('Colour for Kettlebells')
    expect(group.classes()).toContain('mt-2')
    expect(swatches(wrapper).map((s) => s.attributes('aria-label'))).toEqual([
      'None',
      'Blue',
      'Teal',
    ])
    expect(swatches(wrapper).map((s) => s.attributes('title'))).toEqual(['None', 'Blue', 'Teal'])
    expect(checked(wrapper)).toEqual(['Teal'])
  })

  it('fills each disc with its colour, and draws None as a ring struck through', () => {
    const wrapper = mountSwatches('none')
    const [none, blue] = swatches(wrapper)
    expect(none!.find('svg path').exists()).toBe(true)
    expect(none!.find('.bg-tracker').exists()).toBe(false)
    expect(blue!.find('svg').exists()).toBe(false)
    expect(blue!.get('.bg-tracker').attributes('style')).toContain('--tracker: var(--tracker-blue)')
    expect(checked(wrapper)).toEqual(['None'])
  })

  it('chooses the pressed swatch, and keeps it when it is pressed again', async () => {
    const wrapper = mountSwatches('none')
    await swatches(wrapper)[1]!.trigger('click')
    expect(checked(wrapper)).toEqual(['Blue'])
    await swatches(wrapper)[1]!.trigger('click')
    expect(checked(wrapper)).toEqual(['Blue'])
    expect(wrapper.emitted('update:modelValue')).toEqual([['blue']])
  })

  it('is one Tab stop on the chosen swatch, and the arrow keys move and choose', async () => {
    const wrapper = mountSwatches('blue')
    await settle()
    const [, blue, teal] = swatches(wrapper)
    wrapper.get<HTMLElement>('[role="radiogroup"]').element.focus()
    await settle()
    expect(document.activeElement).toBe(blue!.element)
    expect(swatches(wrapper).map((s) => s.attributes('tabindex'))).toEqual(['-1', '0', '-1'])
    await blue!.trigger('keydown', { key: 'ArrowRight' })
    await settle()
    expect(document.activeElement).toBe(teal!.element)
    expect(checked(wrapper)).toEqual(['Teal'])
  })
})

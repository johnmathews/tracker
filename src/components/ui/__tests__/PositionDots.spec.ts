import './setup'
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { PositionDots } from '@/components/ui/position-dots'

const items = [
  { id: ':today', label: 'Today' },
  { id: 'a', label: 'Strength' },
  { id: 'b', label: 'Cardio' },
]
const mountDots = (props: Record<string, unknown> = {}) =>
  mount(PositionDots, {
    attachTo: document.body,
    props: { items, current: 'a', label: 'Trackers', pressable: true, ...props },
  })

describe('PositionDots (K443)', () => {
  it('is a named landmark with a button for each place, in order, the one on show current', () => {
    const w = mountDots()
    expect(w.get('nav').attributes('aria-label')).toBe('Trackers')
    const dots = w.findAll('button')
    expect(dots.map((d) => d.attributes('aria-label'))).toEqual(['Today', 'Strength', 'Cardio'])
    expect(dots.map((d) => d.attributes('aria-current'))).toEqual([undefined, 'true', undefined])
    w.unmount()
  })

  it('moves the filled dot with `current`, and asks to go where a dot is pressed', async () => {
    const w = mountDots()
    await w.findAll('button')[2]!.trigger('click')
    expect(w.emitted('go')).toEqual([['b']])
    // The page decides: nothing is filled until it says so.
    expect(w.get('[aria-current]').attributes('data-id')).toBe('a')
    await w.setProps({ current: 'b' })
    expect(w.get('[aria-current]').attributes('data-id')).toBe('b')
    w.unmount()
  })

  it('only shows the position when it can’t be pressed: no buttons, and hidden from a screen reader', () => {
    const w = mountDots({ pressable: false, direction: 'column' })
    expect(w.find('nav, button').exists()).toBe(false)
    const root = w.get('[data-slot="position-dots"]')
    expect(root.attributes('aria-hidden')).toBe('true')
    expect(root.attributes('data-direction')).toBe('column')
    expect(w.findAll('[data-slot="position-dot"]')).toHaveLength(3)
    expect(w.get('[data-current]').attributes('data-id')).toBe('a')
    w.unmount()
  })

  it('fills none while nothing is on show', () => {
    const w = mountDots({ current: null })
    expect(w.find('[aria-current]').exists()).toBe(false)
    w.unmount()
  })
})

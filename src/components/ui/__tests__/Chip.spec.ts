import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { Chip } from '@/components/ui/chip'

describe('Chip', () => {
  it('is a quiet span in label type on a tile, never wrapping or clickable', () => {
    const chip = mount(Chip, { slots: { default: '3 × 12' } })
    expect(chip.element.tagName).toBe('SPAN')
    expect(chip.text()).toBe('3 × 12')
    expect(chip.classes()).toEqual(
      expect.arrayContaining([
        'label',
        'bg-tile',
        'text-ink-secondary',
        'rounded-sm',
        'px-2',
        'whitespace-nowrap',
      ]),
    )
    expect(chip.attributes('tabindex')).toBeUndefined()
    expect(chip.html()).not.toContain('pen')
  })

  it('swaps the fill for a 1px rule on paper', () => {
    const chip = mount(Chip, { slots: { default: '16 kg' } })
    expect(chip.classes()).toEqual(expect.arrayContaining(['print:border', 'print:border-line']))
  })

  it('in a week row drops its fill and padding on screen, at 400 on a 1.25 line, and keeps its outline on paper (K342)', () => {
    const chip = mount(Chip, { props: { inWeek: true }, slots: { default: '3 × 12 each side' } })
    expect(chip.classes()).toEqual(
      expect.arrayContaining([
        'screen:bg-transparent',
        'screen:px-0',
        'screen:rounded-none',
        'screen:font-normal',
        'screen:leading-[1.25]',
        'whitespace-nowrap',
        'text-ink-secondary',
        'print:border',
      ]),
    )
    // Everywhere else a chip keeps its fill.
    const plain = mount(Chip, { slots: { default: '3 × 12' } })
    expect(plain.classes().some((c) => c.startsWith('screen:'))).toBe(false)
  })

  it('says a changed week’s change: the old part grey at 400, the new in ink at 600 (K287)', () => {
    const chip = mount(Chip, {
      props: {
        parts: [
          { text: '2 × ' },
          { text: '12', tone: 'old' },
          { text: ' → ' },
          { text: '15', tone: 'new' },
          { text: ' from Wed' },
        ],
        said: '2 × 12, then 2 × 15 from Wednesday',
      },
    })
    const drawn = chip.get('[aria-hidden="true"]')
    expect(drawn.text()).toBe('2 × 12 → 15 from Wed')
    expect(drawn.get('[data-tone="old"]').classes()).toEqual(
      expect.arrayContaining(['font-normal', 'text-ink-secondary']),
    )
    expect(drawn.get('[data-tone="new"]').classes()).toEqual(
      expect.arrayContaining(['font-semibold', 'text-ink']),
    )
    // A screen reader hears the words, not "right arrow".
    expect(chip.get('.sr-only').text()).toBe('2 × 12, then 2 × 15 from Wednesday')
    // Still the one chip, as quiet as any other.
    expect(chip.classes()).toEqual(
      expect.arrayContaining(['label', 'bg-tile', 'text-ink-secondary']),
    )
  })
})

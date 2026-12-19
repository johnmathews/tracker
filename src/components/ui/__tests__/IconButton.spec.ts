import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import { ChevronLeft } from '@lucide/vue'
import { IconButton, iconButtonVariants } from '@/components/ui/icon-button'

describe('IconButton', () => {
  it('takes its accessible name from the required label', () => {
    const wrapper = mount(IconButton, {
      props: { label: 'Previous week' },
      slots: { default: () => h(ChevronLeft) },
    })
    const button = wrapper.get('button')
    expect(button.attributes('aria-label')).toBe('Previous week')
    expect(button.attributes('type')).toBe('button')
    expect(button.text()).toBe('')
  })

  it('is a link with `href`, in the same look, named by its label (W2)', () => {
    const wrapper = mount(IconButton, {
      props: { label: 'Work for Strength', href: '#/work/exercise' },
      slots: { default: () => h(ChevronLeft) },
    })
    const link = wrapper.get('a')
    expect(link.attributes('href')).toBe('#/work/exercise')
    expect(link.attributes('aria-label')).toBe('Work for Strength')
    expect(link.attributes('type')).toBeUndefined()
    expect(link.attributes('data-slot')).toBe('icon-button')
    expect(link.classes()).toEqual(expect.arrayContaining(['size-11', 'rounded-md', 'text-ink']))
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('has the week’s size (W7, Q2 A): a --week-ib target and a --week-ib-icon icon', () => {
    const base = mount(IconButton, {
      props: { label: 'Previous week' },
      slots: { default: () => h(ChevronLeft) },
    }).get('button')
    expect(base.attributes('data-size')).toBe('base')
    expect(base.classes()).toContain('size-11')
    const week = mount(IconButton, {
      props: { label: 'Edit plan', size: 'week' },
      slots: { default: () => h(ChevronLeft) },
    }).get('button')
    expect(week.attributes('data-size')).toBe('week')
    expect(week.classes()).toEqual(
      expect.arrayContaining(['size-(--week-ib)', '[&_svg]:size-(--week-ib-icon)']),
    )
    expect(week.classes()).not.toContain('size-11')
    expect(iconButtonVariants({ size: 'week' })).toContain('size-(--week-ib)')
  })

  it('named (K336), shows its words under the icon as a tile, the label still its name', () => {
    const link = mount(IconButton, {
      props: { label: 'Add exercise to Strength', size: 'week', name: 'Add exercise' },
      slots: { default: () => h(ChevronLeft) },
    }).get('button')
    expect(link.attributes('aria-label')).toBe('Add exercise to Strength')
    expect(link.attributes('data-named')).toBe('true')
    expect(link.text()).toBe('Add exercise')
    expect(link.element.firstElementChild?.tagName.toLowerCase()).toBe('svg')
    expect(link.classes()).toEqual(
      expect.arrayContaining([
        'flex-col',
        'min-w-(--bar-tile-min)',
        'px-(--bar-tile-pad-x)',
        '[&_svg]:size-(--week-ib-icon)',
      ]),
    )
    // No square: the tile is as wide as its words.
    expect(link.classes()).not.toContain('size-(--week-ib)')
    expect(link.get('span').classes()).toContain('text-(length:--bar-name)')
  })

  it('requires a label at the type level', () => {
    // vue-tsc fails `npm run type-check` here if `label` ever becomes optional.
    // @ts-expect-error label is required
    const props: InstanceType<typeof IconButton>['$props'] = {}
    expect(props).toEqual({})
  })

  it('renders nothing without a label', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const wrapper = mount(IconButton, { props: { label: '' } })
    expect(wrapper.find('button').exists()).toBe(false)
    warn.mockRestore()
  })

  it('fades its icon and takes no hover fill when aria-disabled at an end (K66)', () => {
    const button = mount(IconButton, {
      props: { label: 'Move Notes up' },
      attrs: { 'aria-disabled': 'true' },
    }).get('button')
    expect(button.attributes('aria-disabled')).toBe('true')
    expect(button.attributes('disabled')).toBeUndefined()
    expect(button.classes()).toEqual(
      expect.arrayContaining([
        'hover:not-disabled:not-aria-disabled:bg-tile',
        'aria-disabled:cursor-default',
        'aria-disabled:[&_svg]:opacity-40',
      ]),
    )
    expect(button.classes()).not.toContain('hover:not-disabled:bg-tile')
  })

  it('is a 44px square, quiet by default, with a tile on hover and while open', () => {
    const button = mount(IconButton, { props: { label: 'Settings' } }).get('button')
    expect(button.attributes('data-variant')).toBe('quiet')
    expect(button.classes()).toEqual(
      expect.arrayContaining([
        'size-11',
        'rounded-md',
        'text-ink',
        'hover:not-disabled:not-aria-disabled:bg-tile',
        'aria-expanded:bg-tile',
      ]),
    )
    expect(button.classes()).not.toContain('border-control-border')
  })

  it('draws a toggle the same pressed or not: no ink square, the tile on hover (K315)', () => {
    const button = mount(IconButton, {
      props: { label: 'Edit plan' },
      attrs: { 'aria-pressed': 'true' },
    }).get('button')
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(button.classes()).toContain('hover:not-disabled:not-aria-disabled:bg-tile')
    expect(button.classes().filter((c) => c.includes('aria-pressed'))).toEqual([])
  })

  it('draws the control border when outlined', () => {
    const button = mount(IconButton, {
      props: { label: 'Close', variant: 'outlined' },
    }).get('button')
    expect(button.attributes('data-variant')).toBe('outlined')
    expect(button.classes()).toContain('border-control-border')
  })

  it('sizes a slotted Lucide icon to 20px at a 1.5 stroke, hidden from assistive tech', () => {
    const svg = mount(IconButton, {
      props: { label: 'Previous week' },
      slots: { default: () => h(ChevronLeft) },
    }).get('svg')
    expect(svg.attributes('width')).toBe('20')
    expect(svg.attributes('height')).toBe('20')
    expect(svg.attributes('stroke-width')).toBe('1.5')
    expect(svg.attributes('stroke')).toBe('currentColor')
    expect(svg.attributes('aria-hidden')).toBe('true')
  })

  it('passes aria-expanded, aria-controls, disabled and clicks through to the button', async () => {
    const onClick = vi.fn<() => void>()
    const wrapper = mount(IconButton, {
      props: { label: 'Settings', class: 'ml-auto' },
      attrs: { 'aria-expanded': 'true', 'aria-controls': 'settings-panel', onClick },
    })
    const button = wrapper.get('button')
    expect(button.attributes('aria-expanded')).toBe('true')
    expect(button.attributes('aria-controls')).toBe('settings-panel')
    expect(button.classes()).toContain('ml-auto')
    await button.trigger('click')
    expect(onClick).toHaveBeenCalledOnce()

    await wrapper.setProps({ type: 'submit' })
    expect(button.attributes('type')).toBe('submit')
  })

  it('fades to 40% only when disabled, with the solid global focus outline', () => {
    const value = iconButtonVariants({ variant: 'outlined' })
    expect(value).toContain('disabled:opacity-40')
    expect(value).toContain('motion-safe:duration-120')
    expect(value).not.toMatch(/ring|outline-none/)
  })
})

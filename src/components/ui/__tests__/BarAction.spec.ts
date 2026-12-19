import { keyboardFocus, settle } from './setup'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import { Pencil, Settings } from '@lucide/vue'
import { BarAction } from '@/components/ui/bar-action'

const tip = (): HTMLElement | null => document.querySelector('[data-slot="tooltip-content"]')

describe('BarAction', () => {
  it('is an icon alone by default: the name is visually hidden and names the button (K336)', () => {
    const button = mount(BarAction, {
      props: { label: 'Settings' },
      slots: { default: () => h(Settings) },
    }).get('button')
    expect(button.attributes('type')).toBe('button')
    expect(button.attributes('aria-label')).toBeUndefined()
    expect(button.text()).toBe('Settings')
    expect(button.get('span').classes()).toContain('sr-only')
    expect(button.attributes('data-named')).toBeUndefined()
    expect(button.element.firstElementChild?.tagName.toLowerCase()).toBe('svg')
    expect(button.get('svg').attributes('aria-hidden')).toBe('true')
    expect(button.get('svg').attributes('stroke-width')).toBe('1.5')
  })

  it('shows its name in a Tooltip on keyboard focus, and keeps it as the accessible name', async () => {
    const wrapper = mount(BarAction, {
      props: { label: 'Programmes' },
      slots: { default: () => h(Settings) },
      attachTo: document.body,
    })
    expect(tip()).toBeNull()
    keyboardFocus(wrapper.get('button').element)
    await settle()
    expect(tip()?.textContent).toContain('Programmes')
    expect(wrapper.get('button').attributes('aria-describedby')).toBeTruthy()
    expect(wrapper.get('button').text()).toBe('Programmes')
  })

  it('with Names under the icons, shows the name under the icon and has no Tooltip', async () => {
    const wrapper = mount(BarAction, {
      props: { label: 'Settings', named: true },
      slots: { default: () => h(Settings) },
      attachTo: document.body,
    })
    const button = wrapper.get('button')
    expect(button.attributes('data-named')).toBe('true')
    const name = button.get('span')
    expect(name.classes()).not.toContain('sr-only')
    expect(name.classes()).toEqual(
      expect.arrayContaining(['text-(length:--bar-name)', 'font-semibold', 'whitespace-nowrap']),
    )
    // The tile: the icon over the name, at least the week's icon target wide.
    expect(button.classes()).toEqual(
      expect.arrayContaining(['flex-col', 'min-h-11', 'min-w-(--bar-tile-min)']),
    )
    keyboardFocus(button.element)
    await settle()
    expect(tip()).toBeNull()
  })

  it('closes its Tooltip when the names come on', async () => {
    const wrapper = mount(BarAction, {
      props: { label: 'Ask' },
      slots: { default: () => h(Settings) },
      attachTo: document.body,
    })
    keyboardFocus(wrapper.get('button').element)
    await settle()
    expect(tip()).not.toBeNull()
    await wrapper.setProps({ named: true })
    await settle()
    expect(tip()).toBeNull()
  })

  it('passes its attributes to the button, not the Tooltip', () => {
    const wrapper = mount(BarAction, {
      props: { label: 'Settings' },
      attrs: { 'data-testid': 'settings-button', 'aria-keyshortcuts': 'S' },
    })
    const button = wrapper.get('[data-testid="settings-button"]')
    expect(button.element.tagName).toBe('BUTTON')
    expect(button.attributes('aria-keyshortcuts')).toBe('S')
  })

  it('is no toggle unless told: an ordinary action has no aria-pressed', () => {
    const button = mount(BarAction, { props: { label: 'Print…' } }).get('button')
    expect(button.attributes('aria-pressed')).toBeUndefined()
  })

  it('says whether a toggle is on, and takes the ink fill then (K48)', async () => {
    const wrapper = mount(BarAction, {
      props: { label: 'Edit plan', pressed: false },
      slots: { default: () => h(Pencil) },
    })
    expect(wrapper.get('button').attributes('aria-pressed')).toBe('false')
    await wrapper.setProps({ pressed: true })
    expect(wrapper.get('button').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('button').classes()).toEqual(
      expect.arrayContaining(['aria-pressed:bg-ink', 'aria-pressed:text-on-ink']),
    )
  })

  it('sizes itself from the Header: icons only, the week’s icon target; never the pen', () => {
    const button = mount(BarAction, { props: { label: 'Full screen' } }).get('button')
    expect(button.classes()).toEqual(
      expect.arrayContaining([
        'h-(--bar-ib)',
        'min-w-(--bar-ib)',
        '[&_svg]:size-(--bar-icon)',
        'hover:bg-tile',
        'text-ink',
      ]),
    )
    expect(button.classes()).not.toContain('flex-col')
    expect(button.html()).not.toMatch(/pen/)
  })
})

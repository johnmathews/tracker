import { keyboardFocus, settle } from './setup'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import { ArrowLeft } from '@lucide/vue'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip, TooltipGroup, tooltipVariants } from '@/components/ui/tooltip'
import { holdRing, watchRing } from '@/composables/focusRing'

/** A back arrow with its tooltip, attached so focus works. */
function mountBack() {
  return mount(
    {
      render: () =>
        h(
          Tooltip,
          { text: 'Back to the week' },
          {
            default: () =>
              h(IconButton, { label: 'Back to the week', href: '#/' }, () => h(ArrowLeft)),
          },
        ),
    },
    { attachTo: document.body },
  )
}

const tip = (): HTMLElement | null => document.querySelector('[data-slot="tooltip-content"]')

describe('Tooltip', () => {
  it('is hidden until the control is focused', async () => {
    mountBack()
    await settle()
    expect(tip()).toBeNull()
  })

  it('shows on keyboard focus, with the text', async () => {
    const wrapper = mountBack()
    keyboardFocus(wrapper.get('a').element)
    await settle()
    expect(tip()?.textContent).toContain('Back to the week')
    expect(document.querySelector('[role="tooltip"]')).not.toBeNull()
  })

  it('shows nothing for focus put back after a mouse press, as it shows no ring (K336)', async () => {
    const wrapper = mountBack()
    const link = wrapper.get('a')
    // Focus with no keyboard: the ring doesn't show, and neither does the bubble.
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    link.element.focus()
    await settle()
    expect(link.element.matches(':focus-visible')).toBe(false)
    expect(tip()).toBeNull()
  })

  it('shows on hover', async () => {
    const wrapper = mountBack()
    await wrapper.get('a').trigger('pointermove', { pointerType: 'mouse' })
    await new Promise((resolve) => setTimeout(resolve, 450))
    await settle()
    expect(tip()?.textContent).toContain('Back to the week')
  })

  it('hides on Escape', async () => {
    const wrapper = mountBack()
    keyboardFocus(wrapper.get('a').element)
    await settle()
    expect(tip()).not.toBeNull()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle()
    expect(tip()).toBeNull()
  })

  it('goes with the ring after a shortcut, and shows nothing until Tab (K409)', async () => {
    watchRing()
    const wrapper = mountBack()
    const link = wrapper.get('a').element
    keyboardFocus(link)
    await settle()
    expect(tip()).not.toBeNull()
    holdRing()
    await settle()
    expect(tip()).toBeNull()
    link.blur()
    link.focus()
    await settle()
    expect(tip()).toBeNull()
    link.blur()
    keyboardFocus(link)
    await settle()
    expect(tip()).not.toBeNull()
  })

  it('leaves the control’s accessible name alone', async () => {
    const wrapper = mountBack()
    const link = wrapper.get('a')
    link.element.focus()
    await settle()
    expect(link.attributes('aria-label')).toBe('Back to the week')
    expect(link.text()).toBe('')
  })

  it('shows nothing while disabled, and closes as it becomes disabled (K336)', async () => {
    const wrapper = mount(
      {
        props: { off: Boolean },
        render(this: { off: boolean }) {
          return h(
            Tooltip,
            { text: 'Settings', disabled: this.off },
            { default: () => h(IconButton, { label: 'Settings' }, () => h(ArrowLeft)) },
          )
        },
      },
      { attachTo: document.body },
    )
    keyboardFocus(wrapper.get('button').element)
    await settle()
    expect(tip()?.textContent).toContain('Settings')
    await wrapper.setProps({ off: true })
    await settle()
    expect(tip()).toBeNull()
    wrapper.get('button').element.blur()
    keyboardFocus(wrapper.get('button').element)
    await settle()
    expect(tip()).toBeNull()
  })

  it('in a group, shows the next icon’s bubble at once after one has shown (K336)', async () => {
    const wrapper = mount(
      {
        render: () =>
          h(TooltipGroup, null, {
            default: () => [
              h(Tooltip, { text: 'Settings' }, () =>
                h(IconButton, { label: 'Settings', 'data-testid': 'one' }, () => h(ArrowLeft)),
              ),
              h(Tooltip, { text: 'Programmes' }, () =>
                h(IconButton, { label: 'Programmes', 'data-testid': 'two' }, () => h(ArrowLeft)),
              ),
            ],
          }),
      },
      { attachTo: document.body },
    )
    const one = wrapper.get('[data-testid="one"]')
    const two = wrapper.get('[data-testid="two"]')
    await one.trigger('pointermove', { pointerType: 'mouse' })
    await settle()
    // The first waits its 400ms.
    expect(tip()).toBeNull()
    await new Promise((resolve) => setTimeout(resolve, 450))
    await settle()
    expect(tip()?.textContent).toContain('Settings')
    await one.trigger('pointerleave', { pointerType: 'mouse' })
    await two.trigger('pointermove', { pointerType: 'mouse' })
    await settle()
    expect(tip()?.textContent).toContain('Programmes')
  })

  it('is ink with on-ink 14px text from the tokens', () => {
    const classes = tooltipVariants()
    expect(classes).toContain('bg-ink')
    expect(classes).toContain('text-on-ink')
    expect(classes).toContain('text-[14px]')
  })
})

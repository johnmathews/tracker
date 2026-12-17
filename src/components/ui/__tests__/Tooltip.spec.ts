import { settle } from './setup'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import { ArrowLeft } from '@lucide/vue'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip, tooltipVariants } from '@/components/ui/tooltip'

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
    const link = wrapper.get('a')
    await link.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
    link.element.focus()
    await settle()
    expect(tip()?.textContent).toContain('Back to the week')
    expect(document.querySelector('[role="tooltip"]')).not.toBeNull()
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
    wrapper.get('a').element.focus()
    await settle()
    expect(tip()).not.toBeNull()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle()
    expect(tip()).toBeNull()
  })

  it('leaves the control’s accessible name alone', async () => {
    const wrapper = mountBack()
    const link = wrapper.get('a')
    link.element.focus()
    await settle()
    expect(link.attributes('aria-label')).toBe('Back to the week')
    expect(link.text()).toBe('')
  })

  it('is ink with on-ink 14px text from the tokens', () => {
    const classes = tooltipVariants()
    expect(classes).toContain('bg-ink')
    expect(classes).toContain('text-on-ink')
    expect(classes).toContain('text-[14px]')
  })
})

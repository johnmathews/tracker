import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { SECTIONS } from '../sections'

/** The Order tab in the style guide (OrderList card): each state, each with stores of its own. */
let wrapper: VueWrapper
afterEach(() => {
  wrapper?.unmount()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('OrderListSection', () => {
  it('draws each state, and keeps a change to the one it is made in, sending nothing', async () => {
    const fetched = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetched)
    const section = SECTIONS.find((s) => s.id === 'sg-order-list')
    expect(section?.title).toBe('OrderList')
    wrapper = mount(section!.component, { attachTo: document.body })
    await flushPromises()
    const names = (id: string) =>
      wrapper.findAll(`#sg-order-list-${id} [data-slot="order-name"]`).map((e) => e.text())
    const usual = names('order')
    expect(usual.slice(0, 4)).toEqual(['Kettlebells', 'Heavy Clubs', 'Bodyweight', 'Rest'])
    expect(wrapper.get('#sg-order-list-goals').text()).toContain('isn’t in the order.')
    expect(wrapper.get('#sg-order-list-offer').find('[data-testid="order-use"]').exists()).toBe(
      true,
    )
    expect(wrapper.get('#sg-order-list-none').text()).toContain('No programme is running.')

    await wrapper.get('#sg-order-list-order [data-testid="order-pick"]').setValue('h')
    await flushPromises()
    expect(names('order')[0]).toBe('Heavy Clubs')
    await wrapper.get('#sg-order-list-offer [data-testid="order-use"]').trigger('click')
    await flushPromises()
    expect(names('offer')).toEqual(usual)
    expect(wrapper.find('#sg-order-list-offer [data-testid="order-use"]').exists()).toBe(false)
    expect(fetched).not.toHaveBeenCalled()
  })
})

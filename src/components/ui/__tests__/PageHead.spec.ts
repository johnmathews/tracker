import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { PageHead } from '@/components/ui/page-head'

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

const PROPS = { title: 'Ask', back: 'Strength & Mobility', href: '#/', backTestid: 'way-back' }

describe('PageHead (K397)', () => {
  it('has the way back by name, which Esc presses, and the title as the page’s h1', () => {
    wrapper = mount(PageHead, { props: { ...PROPS, headingId: 'h' } })
    const back = wrapper.get('[data-testid="way-back"]')
    expect(back.text()).toBe('Strength & Mobility')
    expect(back.attributes()).toMatchObject({
      href: '#/',
      'aria-label': 'Back to Strength & Mobility',
      title: 'Strength & Mobility',
    })
    expect(back.attributes('data-page-back')).toBeDefined()
    expect(wrapper.get('h1#h').text()).toBe('Ask')
  })

  it('hands the press over, so a page can go back through history', async () => {
    const onBack = vi.fn<(event: MouseEvent) => void>((event) => event.preventDefault())
    wrapper = mount(PageHead, { props: { ...PROPS, onBack }, attachTo: document.body })
    const press = new MouseEvent('click', { bubbles: true, cancelable: true })
    wrapper.get('[data-testid="way-back"]').element.dispatchEvent(press)
    expect(onBack).toHaveBeenCalledOnce()
    expect(press.defaultPrevented).toBe(true)
  })

  it('puts Menu first, the page’s own control at the end, its line under the title, and takes focus', () => {
    wrapper = mount(PageHead, {
      props: PROPS,
      slots: {
        menu: '<button>Menu</button>',
        end: '<button>History</button>',
        default: '<p>Week 3</p>',
      },
      attachTo: document.body,
    })
    expect(wrapper.text().replace(/\s+/g, ' ')).toBe('MenuStrength & MobilityAskWeek 3History')
    ;(wrapper.vm as unknown as { focus: () => void }).focus()
    expect(document.activeElement).toBe(wrapper.get('h1').element)
  })
})

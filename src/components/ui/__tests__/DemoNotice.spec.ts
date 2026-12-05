import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { DemoNotice, demoNoticeVariants } from '@/components/ui/demo-notice'
import { textLinkVariants } from '@/components/ui/text-link'

describe('DemoNotice', () => {
  it('says when the demo is deleted, then Keep this account, in one caption line', () => {
    const notice = mount(DemoNotice, { props: { when: 'tomorrow at 21:40' } })
    const root = notice.get('[data-slot="demo-notice"]')
    expect(root.element.tagName).toBe('P')
    // As read: the button's own spaces don't show.
    expect(root.text().replace(/\s+/g, ' ')).toBe(
      'Demo account, deleted tomorrow at 21:40. Keep this account',
    )
    // No box and no icon: ink-secondary on the canvas, a line under it, nothing printed.
    expect(root.classes()).toEqual(
      expect.arrayContaining(['caption', 'text-ink-secondary', 'border-b', 'border-line']),
    )
    expect(root.classes().some((c) => c.startsWith('bg-') || c.startsWith('rounded'))).toBe(false)
    expect(root.find('svg').exists()).toBe(false)
    expect(demoNoticeVariants()).toMatch(/print:hidden/)
  })

  it('makes Keep this account a button that looks like a TextLink, and says when it is pressed', async () => {
    const notice = mount(DemoNotice, { props: { when: 'today at 09:15' } })
    const keep = notice.get('button')
    expect(keep.attributes('type')).toBe('button')
    expect(keep.text()).toBe('Keep this account')
    for (const c of textLinkVariants().split(' ')) expect(keep.classes()).toContain(c)
    await keep.trigger('click')
    expect(notice.emitted('keep')).toHaveLength(1)
  })

  it('is not a live region: it is there from the first paint of a demo', () => {
    const root = mount(DemoNotice, { props: { when: 'today at 09:15' } }).get('p')
    expect(root.attributes('aria-live')).toBeUndefined()
    expect(root.attributes('role')).toBeUndefined()
  })
})

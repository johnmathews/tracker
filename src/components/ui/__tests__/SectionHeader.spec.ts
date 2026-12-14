import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { SectionHeader } from '@/components/ui/section-header'

function header(hint?: string) {
  return mount(SectionHeader, {
    props: { title: 'Exercises', hint, headingId: 'exercises-heading' },
  })
}

describe('SectionHeader', () => {
  it('titles the section with an h2 its section can point at: the serif a step under the week (K87)', () => {
    const title = header().get('h2')
    expect(title.attributes('id')).toBe('exercises-heading')
    expect(title.text()).toBe('Exercises')
    expect(title.classes()).toEqual(
      expect.arrayContaining(['title-1', 'screen:text-(length:--fs-section)']),
    )
    expect(title.classes()).not.toContain('screen:font-sans')
  })

  it('puts the hint under the title in caption ink-secondary, off paper (F24)', () => {
    const hint = header('Mark each day you ate it.').get('[data-slot="section-hint"]')
    expect(hint.text()).toBe('Mark each day you ate it.')
    expect(hint.classes()).toEqual(expect.arrayContaining(['caption', 'text-ink-secondary']))
    expect(hint.attributes('data-noprint')).toBeDefined()
  })

  it('leaves the hint out when there is none', () => {
    expect(header().find('[data-slot="section-hint"]').exists()).toBe(false)
  })

  it('sets the section on its own line, with no week: the page’s h1 is fixed above (K88)', () => {
    const wrapper = header()
    expect(wrapper.element.tagName).toBe('HEADER')
    expect(wrapper.classes()).toEqual(
      expect.arrayContaining(['flex-wrap', 'items-baseline', 'print:break-after-avoid']),
    )
    // Actions follow the title rather than being pushed to the far end (K61).
    expect(wrapper.classes()).not.toContain('justify-between')
    expect(wrapper.find('[data-slot="section-week"]').exists()).toBe(false)
    expect(wrapper.text()).toBe('Exercises')
  })

  it('sets the week over the section on paper only, when given (K97)', () => {
    const wrapper = mount(SectionHeader, {
      props: { title: 'Food', headingId: 'food-heading', week: '9–15 November' },
    })
    const week = wrapper.get('[data-slot="section-week"]')
    expect(wrapper.element.firstElementChild).toBe(week.element)
    expect(week.text()).toBe('9–15 November')
    expect(week.attributes('aria-hidden')).toBe('true')
    expect(week.classes()).toEqual(expect.arrayContaining(['display', 'hidden', 'print:block']))
  })

  it('keeps the title for a screen reader while the title slot renames it (K124)', () => {
    const wrapper = mount(SectionHeader, {
      props: { title: 'Strength', headingId: 'strength-heading', titleHidden: true },
      slots: { title: '<input aria-label="Name" />' },
    })
    expect(wrapper.get('h2').classes()).toContain('sr-only')
    expect(wrapper.get('h2').element.nextElementSibling!.tagName).toBe('INPUT')
    const shown = mount(SectionHeader, { props: { title: 'Strength', headingId: 'h' } })
    expect(shown.get('h2').classes()).not.toContain('sr-only')
  })

  it('repeats the page’s title at the end of the line on a short screen, hidden from a screen reader (K285)', () => {
    const wrapper = mount(SectionHeader, {
      props: { title: 'Strength', headingId: 'h', page: 'Last 14 days' },
    })
    const page = wrapper.get('[data-slot="section-page"]')
    expect(page.text()).toBe('Last 14 days')
    expect(page.attributes('aria-hidden')).toBe('true')
    expect(page.classes()).toEqual(
      expect.arrayContaining(['hidden', 'short:block', 'short:ml-auto', 'whitespace-nowrap']),
    )
    // The title keeps clear of the handle and is cut, never the page's title.
    expect(wrapper.get('h2').classes()).toContain('short:truncate')
    expect(
      mount(SectionHeader, { props: { title: 'Food', headingId: 'f' } })
        .find('[data-slot="section-page"]')
        .exists(),
    ).toBe(false)
  })

  it('gives way to the title slot’s compact controls in Edit plan on a short screen (K284)', () => {
    const wrapper = mount(SectionHeader, {
      props: { title: 'Strength', headingId: 'h' },
      slots: { actions: '<div data-x="target" />', end: '<button>Add</button>' },
    })
    expect(wrapper.get('[data-x="target"]').element.parentElement!.className).toContain(
      'edit:short:hidden',
    )
    expect(wrapper.get('[data-slot="section-end"]').classes()).toContain('edit:short:hidden')
    // At 760px or wider the header lies over the grid's corner, as the view's title does.
    expect(wrapper.classes()).toEqual(
      expect.arrayContaining(['full:corner:sr-only', 'edit:corner:absolute']),
    )
  })
})

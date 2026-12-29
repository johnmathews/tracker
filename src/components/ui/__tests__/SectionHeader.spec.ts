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

  it('draws the tracker’s colour under the title when it has one (K434)', () => {
    expect(header().get('h2').classes()).not.toContain('tint-line')
    const title = mount(SectionHeader, {
      props: { title: 'Food', headingId: 'food-heading', tint: 'var(--tracker-teal)' },
    }).get<HTMLElement>('h2')
    expect(title.classes()).toContain('tint-line')
    expect(title.element.style.getPropertyValue('--tracker')).toBe('var(--tracker-teal)')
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

  it('puts the `name` slot inside the heading, in the title’s place (W7: the title renames)', () => {
    const wrapper = mount(SectionHeader, {
      props: { title: 'Strength', headingId: 'strength-heading' },
      slots: { name: '<span role="textbox" aria-label="Tracker name, Strength">Strength</span>' },
    })
    const h2 = wrapper.get('h2')
    expect(h2.get('[role="textbox"]').text()).toBe('Strength')
    expect(h2.text()).toBe('Strength')
    expect(h2.classes()).not.toContain('sr-only')
    const shown = mount(SectionHeader, { props: { title: 'Strength', headingId: 'h' } })
    expect(shown.get('h2').text()).toBe('Strength')
    expect(shown.find('h2 [role="textbox"]').exists()).toBe(false)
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
    // The title is cut, never the page's title; there is no handle left to keep clear of.
    expect(wrapper.get('h2').classes()).toContain('short:truncate')
    expect(wrapper.html()).not.toContain('handle-clear')
    expect(
      mount(SectionHeader, { props: { title: 'Food', headingId: 'f' } })
        .find('[data-slot="section-page"]')
        .exists(),
    ).toBe(false)
  })

  it('hides the actions in Edit plan on a short screen, and keeps the end for its Save (K284, K374)', () => {
    const wrapper = mount(SectionHeader, {
      props: { title: 'Strength', headingId: 'h' },
      slots: { actions: '<div data-x="target" />', end: '<button>Done</button>' },
    })
    expect(wrapper.get('[data-x="target"]').element.parentElement!.className).toContain(
      'edit:short:hidden',
    )
    expect(wrapper.get('[data-slot="section-end"]').classes()).not.toContain('edit:short:hidden')
    // At 760px or wider too, the line stays above the grid: nothing moves into its corner.
    expect(wrapper.html()).not.toContain('corner:')
  })

  it('starts the title line with the start slot, and ends it with the page slot (1A, 2A)', () => {
    const wrapper = mount(SectionHeader, {
      props: { title: 'Strength', headingId: 'h', page: 'Week 51' },
      slots: {
        start: '<button data-x="toggle">Edit plan</button>',
        page: '<button data-x="week">Week 51</button>',
      },
    })
    const toggle = wrapper.get('[data-x="toggle"]').element
    const h2 = wrapper.get('h2').element
    expect(toggle.compareDocumentPosition(h2) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    // The page slot takes the page's title's place, at the end of the line on a short screen, and
    // is for everyone: it holds a button.
    const page = wrapper.get('[data-slot="section-page"]')
    expect(page.find('[data-x="week"]').exists()).toBe(true)
    expect(page.attributes('aria-hidden')).toBeUndefined()
    expect(page.classes()).toEqual(
      expect.arrayContaining(['hidden', 'short:flex', 'short:ml-auto']),
    )
    expect(wrapper.findAll('[data-slot="section-page"]')).toHaveLength(1)

    // One line on a short screen: the title gives way, the line never wraps.
    expect(wrapper.classes()).toContain('short:flex-nowrap')
  })

  it('ends a short screen’s line with the end slot, pushed to the end, or after the page (W2)', () => {
    const alone = mount(SectionHeader, {
      props: { title: 'Cardio', headingId: 'h' },
      slots: { end: '<a data-x="work">Work</a>' },
    }).get('[data-slot="section-end"]')
    expect(alone.classes()).toEqual(expect.arrayContaining(['short:order-3', 'short:ml-auto']))
    const after = mount(SectionHeader, {
      props: { title: 'Strength', headingId: 'h', page: 'Week 51' },
      slots: { end: '<a data-x="work">Work</a>' },
    }).get('[data-slot="section-end"]')
    expect(after.classes()).toEqual(expect.arrayContaining(['short:order-3', 'short:ml-0']))
    expect(after.classes()).not.toContain('short:ml-auto')
  })
})

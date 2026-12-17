import { settle } from './setup'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { FromDay } from '@/components/ui/from-day'
import { fromDayLine, fromDayOptions } from '@/lib/words'

// Monday 14 December 2026; today is Wednesday 16 (day 2).
const MON = new Date(2026, 11, 14)

/** A page with the line, its day held as the ItemPage holds it, and a control after it. */
function page(today: number | null = 2, start = 2) {
  const day = ref(start)
  const Page = defineComponent({
    setup() {
      return () =>
        h('div', [
          h(FromDay, {
            id: 'from',
            words: fromDayLine(MON, day.value, today),
            options: fromDayOptions(MON, today),
            modelValue: day.value,
            'onUpdate:modelValue': (v: number) => (day.value = v),
          }),
          h('button', { id: 'after', type: 'button' }, 'Notes'),
        ])
    },
  })
  const wrapper = mount(Page, { attachTo: document.body })
  return { wrapper, day }
}

function byId(id: string): HTMLElement {
  const el = document.getElementById(id)
  if (!el) throw new Error(`#${id} not found`)
  return el
}

const panel = () => document.querySelector<HTMLElement>('[data-slot="popover-content"]')
const rows = () => [...document.querySelectorAll<HTMLElement>('[role="radio"]')]

async function open(wrapper: VueWrapper): Promise<void> {
  byId('from-change').focus()
  byId('from-change').click()
  await settle()
  expect(panel()).not.toBeNull()
  void wrapper
}

function key(el: HTMLElement, k: string): void {
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
}

describe('FromDay (K286)', () => {
  it('says the day in one line, strong, then Change day as a button that opens a dialog', () => {
    const { wrapper } = page()
    const line = wrapper.get('#from')
    expect(line.text()).toBe('Changes count from today, Wed 16 Dec. Change day')
    expect(line.classes()).toEqual(expect.arrayContaining(['text-ink-secondary']))
    expect(line.get('strong').text()).toBe('Wed 16 Dec')
    expect(line.get('strong').classes()).toEqual(
      expect.arrayContaining(['font-semibold', 'text-ink']),
    )
    const change = wrapper.get('#from-change')
    expect(change.element.tagName).toBe('BUTTON')
    expect(change.attributes('type')).toBe('button')
    expect(change.text()).toBe('Change day')
    expect(change.attributes('aria-haspopup')).toBe('dialog')
    expect(change.attributes('aria-expanded')).toBe('false')
    // A TextLink's look: ink, underlined, thicker while open.
    expect(change.classes()).toEqual(
      expect.arrayContaining(['text-ink', 'underline', 'aria-expanded:decoration-2']),
    )
  })

  it('opens a panel titled in label, with a radio row per day, today chosen and focused', async () => {
    const { wrapper } = page()
    await open(wrapper)
    const content = panel()!
    expect(content.getAttribute('role')).toBe('dialog')
    const title = content.querySelector('h2')!
    expect(title.textContent).toBe('Count changes from')
    expect(title.classList).toContain('label')
    expect(content.getAttribute('aria-labelledby')).toBe(title.id)
    const group = byId('from-days')
    expect(group.getAttribute('role')).toBe('radiogroup')
    expect(group.getAttribute('aria-labelledby')).toBe(title.id)
    expect(rows().map((r) => r.textContent)).toEqual([
      'Today, Wed 16 Dec',
      'Tue 15 Dec',
      'Mon 14 Dec, the whole week',
    ])
    expect(rows().map((r) => r.id)).toEqual(['from-day-2', 'from-day-1', 'from-day-0'])
    expect(byId('from-day-2').getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(byId('from-day-2'))
    expect(byId('from-change').getAttribute('aria-expanded')).toBe('true')
  })

  it('picks a day with a press: the panel closes, focus returns, the line names the day', async () => {
    const { wrapper, day } = page()
    await open(wrapper)
    byId('from-day-1').click()
    await settle()
    expect(day.value).toBe(1)
    expect(panel()).toBeNull()
    expect(document.activeElement).toBe(byId('from-change'))
    expect(wrapper.get('#from').text()).toBe('Changes count from Tue 15 Dec. Change day')
  })

  it('moves and checks with the arrow keys, staying open; Enter picks and closes', async () => {
    const { wrapper, day } = page()
    await open(wrapper)
    key(byId('from-day-2'), 'ArrowDown')
    await settle()
    expect(document.activeElement).toBe(byId('from-day-1'))
    expect(byId('from-day-1').getAttribute('aria-checked')).toBe('true')
    // Not picked yet: the page's day changes only on a pick.
    expect(day.value).toBe(2)
    expect(panel()).not.toBeNull()
    key(byId('from-day-1'), 'Enter')
    await settle()
    expect(day.value).toBe(1)
    expect(panel()).toBeNull()
    expect(document.activeElement).toBe(byId('from-change'))
  })

  it('closes on Escape with nothing changed, focus back on Change day', async () => {
    const { wrapper, day } = page()
    await open(wrapper)
    key(byId('from-day-2'), 'ArrowDown')
    await settle()
    key(byId('from-day-1'), 'Escape')
    await settle()
    expect(panel()).toBeNull()
    expect(day.value).toBe(2)
    expect(document.activeElement).toBe(byId('from-change'))
    // Open again: the day as it was is checked.
    await open(wrapper)
    expect(byId('from-day-2').getAttribute('aria-checked')).toBe('true')
  })

  it('picks with Space, as a radio does', async () => {
    const { wrapper, day } = page()
    await open(wrapper)
    byId('from-day-0').focus()
    key(byId('from-day-0'), ' ')
    byId('from-day-0').click()
    await settle()
    expect(day.value).toBe(0)
    expect(panel()).toBeNull()
  })

  it('lists every day of another week, Monday first and chosen', async () => {
    const { wrapper } = page(null, 0)
    expect(wrapper.get('#from').text()).toBe(
      'Changes count from Mon 14 Dec, the whole week. Change day',
    )
    await open(wrapper)
    expect(rows().map((r) => r.textContent)).toEqual([
      'Mon 14 Dec, the whole week',
      'Tue 15 Dec',
      'Wed 16 Dec',
      'Thu 17 Dec',
      'Fri 18 Dec',
      'Sat 19 Dec',
      'Sun 20 Dec',
    ])
    expect(rows()[0]!.getAttribute('aria-checked')).toBe('true')
    // ", the whole week" in ink-secondary; the dot is the 22px radio.
    expect(rows()[0]!.querySelector('[data-slot="from-day-sub"]')!.classList).toContain(
      'text-ink-secondary',
    )
    expect(rows()[0]!.querySelector('[data-slot="from-day-dot"]')!.classList).toContain(
      'size-[22px]',
    )
  })

  it('draws each row at least 48px tall, in body type', async () => {
    const { wrapper } = page()
    await open(wrapper)
    expect([...rows()[0]!.classList]).toEqual(expect.arrayContaining(['min-h-12', 'body']))
  })
})

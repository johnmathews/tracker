import { settle } from './setup'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, ref, type PropType } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { Sidebar, SidebarGroup, SidebarItem } from '@/components/ui/sidebar'

/** The sidebar in small: a Menu that opens it, two groups and a foot, as AppSidebar lays them. */
const Page = defineComponent({
  props: { toggleKeys: { type: Array as PropType<string[]>, default: undefined }, named: Boolean },
  emits: ['picked'],
  setup(props, { emit, expose }) {
    const open = ref(false)
    expose({ open })
    return () => [
      h('button', { id: 'menu', type: 'button', onClick: () => (open.value = true) }, 'Menu'),
      h('input', { id: 'field' }),
      h(
        Sidebar,
        {
          open: open.value,
          'onUpdate:open': (v: boolean) => (open.value = v),
          toggleKeys: props.toggleKeys,
          named: props.named,
        },
        {
          default: () => [
            h(SidebarGroup, { label: 'Strength' }, () => [
              h(
                SidebarItem,
                {
                  keys: 'A',
                  'data-testid': 'add',
                  onSelect: () => {
                    emit('picked', 'add')
                    open.value = false
                  },
                },
                () => 'Add exercise',
              ),
            ]),
            h(SidebarGroup, { label: 'Trackers' }, () => [
              h(SidebarItem, { href: '#/programmes', keys: 'P' }, () => 'Programmes library'),
            ]),
          ],
          foot: () =>
            h(SidebarGroup, { label: 'You', labelHidden: true }, () => [
              h(SidebarItem, { href: '#/profile', detail: 'demo@example.com' }, () => 'Profile'),
            ]),
        },
      ),
    ]
  },
})

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

async function openPage(props: Record<string, unknown> = {}) {
  wrapper = mount(Page, { props, attachTo: document.body })
  const menu = document.getElementById('menu') as HTMLButtonElement
  menu.focus()
  menu.click()
  await settle()
  return wrapper
}
const sidebar = () => document.querySelector<HTMLElement>('[data-slot="sidebar"]')

describe('Sidebar (K369, K372, K374)', () => {
  it('is a dialog named "Menu", with Close, the scrim, and focus inside it', async () => {
    await openPage()
    const el = sidebar()!
    expect(el.getAttribute('role')).toBe('dialog')
    const title = document.getElementById(el.getAttribute('aria-labelledby')!)
    expect(title?.textContent).toBe('Menu')
    // The panel has the focus, not Close, so no ring shows until Tab (K376).
    expect(document.activeElement).toBe(el)
    const close = el.querySelector<HTMLElement>('[data-slot="sidebar-close"]')!
    expect(close.getAttribute('aria-label')).toBe('Close the menu')
    expect(document.querySelector('[data-slot="sidebar-scrim"]')).not.toBeNull()
  })

  it('heads each group by its label, a list named by it; the foot’s with no heading on screen', async () => {
    await openPage()
    const el = sidebar()!
    const headings = [...el.querySelectorAll('[data-slot="sidebar-heading"]')].map((p) =>
      p.textContent?.trim(),
    )
    expect(headings).toEqual(['Strength', 'Trackers'])
    const lists = [...el.querySelectorAll('ul')]
    expect(lists).toHaveLength(3)
    expect(
      document.getElementById(lists[0]!.getAttribute('aria-labelledby')!)?.textContent?.trim(),
    ).toBe('Strength')
    expect(lists[2]!.getAttribute('aria-label')).toBe('You')
    // The foot's group is pinned under the body, over a line.
    const foot = el.querySelector('[data-slot="sidebar-foot"]')!
    expect(foot.contains(lists[2]!)).toBe(true)
    expect(foot.className).toContain('border-t')
  })

  it('makes an item a button, or a link with an address; its key at the end and as aria-keyshortcuts, or a detail', async () => {
    await openPage()
    const items = [...sidebar()!.querySelectorAll<HTMLElement>('[data-slot="sidebar-item"]')]
    expect(items.map((i) => i.tagName)).toEqual(['BUTTON', 'A', 'A'])
    expect(items[0]!.getAttribute('type')).toBe('button')
    expect(items[0]!.getAttribute('aria-keyshortcuts')).toBe('A')
    expect(items[0]!.querySelector('kbd')?.textContent).toBe('A')
    expect(items[0]!.querySelector('kbd')?.getAttribute('aria-hidden')).toBe('true')
    // Attributes land on the button, not the list item round it.
    expect(items[0]!.dataset.testid).toBe('add')
    expect(items[0]!.parentElement?.tagName).toBe('LI')
    expect(items[1]!.getAttribute('href')).toBe('#/programmes')
    expect(items[2]!.querySelector('kbd')).toBeNull()
    expect(items[2]!.textContent).toContain('demo@example.com')
  })

  it('emits select on a press, and the consumer closes it; focus goes back to Menu', async () => {
    const w = await openPage()
    sidebar()!.querySelector<HTMLElement>('[data-testid="add"]')!.click()
    await settle()
    expect(w.emitted('picked')).toEqual([['add']])
    expect(sidebar()).toBeNull()
    expect(document.activeElement?.id).toBe('menu')
  })

  it('closes on Escape and on Close', async () => {
    await openPage()
    sidebar()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle()
    expect(sidebar()).toBeNull()
    ;(document.getElementById('menu') as HTMLButtonElement).click()
    await settle()
    sidebar()!.querySelector<HTMLElement>('[data-slot="sidebar-close"]')!.click()
    await settle()
    expect(sidebar()).toBeNull()
  })

  it('closes on each of its toggle keys, but not with a modifier, repeating, or typed in a field (K372)', async () => {
    await openPage({ toggleKeys: ['m', 'q'] })
    const press = (init: KeyboardEventInit, target: Element = sidebar()!) =>
      target.dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }),
      )
    press({ key: 'm', metaKey: true })
    press({ key: 'm', ctrlKey: true })
    press({ key: 'm', altKey: true })
    press({ key: 'm', repeat: true })
    press({ key: 'x' })
    await settle()
    expect(sidebar()).not.toBeNull()
    press({ key: 'M' })
    await settle()
    expect(sidebar()).toBeNull()
    ;(document.getElementById('menu') as HTMLButtonElement).click()
    await settle()
    press({ key: 'q' })
    await settle()
    expect(sidebar()).toBeNull()
  })

  it('has no toggle key unless given one', async () => {
    await openPage()
    sidebar()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))
    await settle()
    expect(sidebar()).not.toBeNull()
  })

  it('writes Close’s name under it with Names under the icons on (K336)', async () => {
    await openPage({ named: true })
    expect(sidebar()!.querySelector('[data-slot="sidebar-close"]')!.textContent).toContain('Close')
  })

  it('is a column per group on a short screen: the body a grid of columns, the foot beside it (K374)', async () => {
    await openPage()
    const el = sidebar()!
    expect(el.className).toContain('short:w-[min(calc(100%-56px),700px)]')
    expect(el.querySelector('[data-slot="sidebar-body"]')!.className).toContain(
      'short:grid-flow-col',
    )
    expect(el.querySelector('[data-slot="sidebar-foot"]')!.className).toContain('short:border-l')
    for (const item of el.querySelectorAll('[data-slot="sidebar-item"]'))
      expect(item.className).toContain('short:min-h-11')
  })
})

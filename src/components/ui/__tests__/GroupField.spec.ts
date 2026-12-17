import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, provide } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { LABEL_COLUMN } from '@/lib/labelColumn'
import { GroupField, groupOffers } from '@/components/ui/group-field'

/** The activity page's Group field (GroupField card, K280). */

// jsdom has no scrollIntoView; the arrow keys scroll the highlighted group into view.
Element.prototype.scrollIntoView ??= () => {}

const GROUPS = [
  { name: 'Push Ups', size: 4 },
  { name: 'Hangs', size: 1 },
]

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

function mountField(props: Record<string, unknown> = {}): VueWrapper {
  wrapper = mount(GroupField, {
    props: { value: '', groups: GROUPS, ...props },
    attachTo: document.body,
  })
  return wrapper
}

const input = () => wrapper!.get('input')
const options = () => wrapper!.findAll('[role="option"]').map((o) => o.text())
const changes = () => (wrapper!.emitted('change') ?? []).map((e) => e[0])

async function type(text: string): Promise<void> {
  await input().setValue(text)
  await input().trigger('input')
}

describe('what the Group field offers', () => {
  it('offers the groups that hold the words, then a new group if none is called that', () => {
    expect(groupOffers(GROUPS, '')).toEqual(GROUPS)
    expect(groupOffers(GROUPS, ' pu ')).toEqual([GROUPS[0], { name: 'pu', size: null }])
    expect(groupOffers(GROUPS, 'hangs')).toEqual([GROUPS[1]])
    expect(groupOffers([], 'Archer')).toEqual([{ name: 'Archer', size: null }])
  })
})

describe('the Group field (K280)', () => {
  it('is a labelled combobox in plain words, with no hint line (K318)', () => {
    mountField()
    expect(input().attributes('role')).toBe('combobox')
    expect(input().attributes('placeholder')).toBe('Add to a group')
    expect(input().attributes('maxlength')).toBe('40')
    expect(wrapper!.get('label').text()).toBe('Group')
    expect(input().attributes('aria-describedby')).toBeUndefined()
    expect(wrapper!.text()).not.toContain('fold together')
  })

  it('lists the groups with their sizes as it takes focus, and a pick saves it', async () => {
    mountField()
    await input().trigger('focus')
    expect(input().attributes('aria-expanded')).toBe('true')
    expect(options()).toEqual(['Push Ups4 activities', 'Hangs1 activity'])
    await wrapper!.findAll('[role="option"]')[1]!.trigger('pointerdown')
    expect(changes()).toEqual(['Hangs'])
    expect(input().attributes('aria-expanded')).toBe('false')
  })

  it('moves through the list with the arrows and picks with Enter, focus staying in the field', async () => {
    mountField()
    await type('a')
    // "a" is in Hangs only: Hangs, then a new group "a".
    expect(options()).toEqual(['Hangs1 activity', 'New group “a”'])
    expect(input().attributes('aria-activedescendant')).toBe(
      wrapper!.findAll('[role="option"]')[0]!.attributes('id'),
    )
    await input().trigger('keydown', { key: 'ArrowDown' })
    expect(wrapper!.findAll('[role="option"]')[1]!.attributes('aria-selected')).toBe('true')
    await input().trigger('keydown', { key: 'ArrowDown' })
    await input().trigger('keydown', { key: 'ArrowUp' })
    await input().trigger('keydown', { key: 'ArrowUp' })
    await input().trigger('keydown', { key: 'Enter' })
    expect(changes()).toEqual(['Hangs'])
  })

  it('makes a new group from the words typed', async () => {
    mountField()
    await type('  Archer ')
    await input().trigger('keydown', { key: 'ArrowDown' })
    expect(options()).toEqual(['New group “Archer”'])
    await input().trigger('keydown', { key: 'Enter' })
    expect(changes()).toEqual(['Archer'])
  })

  it('saves what it holds on leaving, and an empty field takes the item out', async () => {
    mountField({ value: 'Hangs' })
    expect((input().element as HTMLInputElement).value).toBe('Hangs')
    await type('')
    await input().trigger('blur')
    expect(changes()).toEqual([''])
    await wrapper!.setProps({ value: '' })
    expect((input().element as HTMLInputElement).value).toBe('')
  })

  it('saves nothing for the group it is in already, whatever the case', async () => {
    mountField({ value: 'Hangs' })
    await type('HANGS')
    await input().trigger('keydown', { key: 'Escape' })
    await input().trigger('keydown', { key: 'Enter' })
    expect(changes()).toEqual([])
    expect((input().element as HTMLInputElement).value).toBe('Hangs')
  })

  it('shuts the list with Escape, then puts the stored group back, and keeps Escape its own', async () => {
    mountField({ value: 'Hangs' })
    await type('Push')
    const first = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    input().element.dispatchEvent(first)
    expect(first.defaultPrevented).toBe(true)
    await wrapper!.vm.$nextTick()
    expect(input().attributes('aria-expanded')).toBe('false')
    expect((input().element as HTMLInputElement).value).toBe('Push')
    await input().trigger('keydown', { key: 'Escape' })
    expect((input().element as HTMLInputElement).value).toBe('Hangs')
    // Arrows open the list again.
    await input().trigger('keydown', { key: 'ArrowDown' })
    expect(input().attributes('aria-expanded')).toBe('true')
    // Other keys are the field's own.
    const other = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true })
    input().element.dispatchEvent(other)
    expect(other.defaultPrevented).toBe(false)
  })

  it('waits, disabled, while a new item has no name', () => {
    mountField({ disabled: true })
    expect(input().attributes('disabled')).toBeDefined()
  })
})

describe('the Group field beside its label (K321)', () => {
  it('puts “Group” in the label column and the field to its right on the activity page', () => {
    const Host = defineComponent({
      setup() {
        provide(LABEL_COLUMN, true)
        return () => h(GroupField, { value: 'Upper body', groups: GROUPS })
      },
    })
    wrapper = mount(Host, { attachTo: document.body })
    const root = wrapper.get('[data-slot="group-field"]')
    expect(root.attributes('data-beside')).toBe('')
    expect(root.classes()).toEqual(
      expect.arrayContaining(['grid', 'grid-cols-[var(--label-col)_minmax(0,1fr)]']),
    )
  })

  it('keeps the label over the field elsewhere', () => {
    mountField()
    expect(wrapper!.get('[data-slot="group-field"]').attributes('data-beside')).toBeUndefined()
  })

  it('in the activity modal’s head, puts “Group” at its own width with the words right after it (K330)', async () => {
    mountField({ inline: true })
    const root = wrapper!.get('[data-slot="group-field"]')
    expect(root.attributes('data-inline')).toBe('')
    expect(root.classes()).toEqual(
      expect.arrayContaining(['grid', 'grid-cols-[auto_minmax(0,1fr)]']),
    )
    expect(root.classes()).not.toContain('grid-cols-[var(--label-col)_minmax(0,1fr)]')
    expect(root.get('label').text()).toBe('Group')
    expect(input().attributes('placeholder')).toBe('Add to a group')
    // Its list opens under the words, as in the label column.
    await input().trigger('focus')
    const menu = wrapper!.get('[role="listbox"]')
    expect(menu.element.parentElement).toBe(input().element.parentElement)
    expect(menu.classes()).toContain('left-[-8px]')
    expect(options()).toEqual(['Push Ups4 activities', 'Hangs1 activity'])
  })
})

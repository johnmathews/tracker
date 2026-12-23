import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, provide } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { LABEL_COLUMN } from '@/lib/labelColumn'
import { GroupField, groupMatesLine, groupOffers } from '@/components/ui/group-field'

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

  it('after the name, has no label, but its name is still “Group” (K407)', () => {
    mountField({ place: 'name' })
    const root = wrapper!.get('[data-slot="group-field"]')
    expect(root.attributes('data-place')).toBe('name')
    expect(root.find('label').exists()).toBe(false)
    expect(input().attributes('aria-label')).toBe('Group')
    expect(input().attributes('role')).toBe('combobox')
  })

  it('after the name, shows “Add to a group” in the sans while empty, and the group in brackets in the serif', async () => {
    mountField({ place: 'name' })
    const words = () => wrapper!.get('[data-slot="group-field-words"]')
    expect(words().text()).toBe('Add to a group')
    expect(words().classes()).toEqual(expect.arrayContaining(['font-sans', 'text-ink-secondary']))
    expect(words().attributes('aria-hidden')).toBe('true')
    await wrapper!.setProps({ value: 'Push Ups' })
    expect(words().text()).toBe('(Push Ups)')
    expect(words().classes()).toEqual(
      expect.arrayContaining(['font-serif', 'font-normal', 'text-(length:--fs-title)']),
    )
    // The field lies over the words, a real control: focus reaches it, and a press is in it.
    expect(input().classes()).toEqual(expect.arrayContaining(['absolute', 'inset-0', 'opacity-0']))
    expect(input().element.value).toBe('Push Ups')
  })

  it('after the name, becomes the field in place on focus, the brackets gone, and edits as everywhere', async () => {
    mountField({ place: 'name', value: 'Push Ups' })
    const root = wrapper!.get('[data-slot="group-field"]')
    await input().trigger('focus')
    expect(root.attributes('data-editing')).toBe('')
    expect(wrapper!.find('[data-slot="group-field-words"]').exists()).toBe(false)
    expect(input().classes()).not.toContain('opacity-0')
    // Its list opens under it.
    expect(input().attributes('aria-expanded')).toBe('true')
    await type('Han')
    expect(options()).toEqual(['Hangs1 activity', 'New group “Han”'])
    await input().trigger('keydown', { key: 'Enter' })
    expect(changes()).toEqual(['Hangs'])
    // Blurring right after the pick sends nothing more.
    await input().trigger('blur')
    expect(changes()).toEqual(['Hangs'])
    expect(root.attributes('data-editing')).toBeUndefined()
  })

  it('after the name, clears the group when emptied, and Escape puts the stored one back', async () => {
    mountField({ place: 'name', value: 'Push Ups' })
    await input().trigger('focus')
    await type('Arch')
    await input().trigger('keydown', { key: 'Escape' })
    await input().trigger('keydown', { key: 'Escape' })
    expect(input().element.value).toBe('Push Ups')
    expect(changes()).toEqual([])
    await input().trigger('focus')
    await type('')
    await input().trigger('blur')
    expect(changes()).toEqual([''])
  })

  it('after the name, waits, disabled, while a new item has no name', () => {
    mountField({ place: 'name', disabled: true })
    expect(input().attributes('disabled')).toBeDefined()
    // The field itself shows, its placeholder the words: no overlay to press.
    expect(wrapper!.find('[data-slot="group-field-words"]').exists()).toBe(false)
    expect(input().attributes('placeholder')).toBe('Add to a group')
    expect(input().classes()).not.toContain('opacity-0')
  })

  it('in the Group section, is the plain field with no label, named “Group” (K408)', async () => {
    mountField({ place: 'section', value: 'Hangs' })
    const root = wrapper!.get('[data-slot="group-field"]')
    expect(root.attributes('data-place')).toBe('section')
    expect(root.find('label').exists()).toBe(false)
    expect(wrapper!.find('[data-slot="group-field-words"]').exists()).toBe(false)
    expect(input().attributes('aria-label')).toBe('Group')
    expect(input().attributes('placeholder')).toBe('Add to a group')
    expect(input().attributes('data-plain')).toBe('')
    expect(input().element.value).toBe('Hangs')
    await input().trigger('focus')
    const menu = wrapper!.get('[role="listbox"]')
    expect(menu.element.parentElement).toBe(input().element.parentElement)
    // The words it holds pick out its own group.
    expect(options()).toEqual(['Hangs1 activity'])
  })
})

describe('the Group section’s line (K408)', () => {
  it('names the group’s other activities, with no comma before “and”', () => {
    expect(groupMatesLine([])).toBe('')
    expect(groupMatesLine(['Dips'])).toBe('With Dips.')
    expect(groupMatesLine(['Pull-ups', 'Dips'])).toBe('With Pull-ups and Dips.')
    expect(groupMatesLine(['Pull-ups', 'Dips', 'Rows'])).toBe('With Pull-ups, Dips and Rows.')
  })
})

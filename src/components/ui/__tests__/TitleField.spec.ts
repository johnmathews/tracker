import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { TitleField } from '@/components/ui/title-field'

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

type Props = InstanceType<typeof TitleField>['$props']
function mountField(props: Partial<Props> = {}): VueWrapper {
  wrapper = mount(TitleField, {
    props: { modelValue: 'Kettlebell swings', ...props },
    attrs: { 'data-testid': 'name' },
    attachTo: document.body,
  })
  return wrapper
}
const field = () => wrapper!.get<HTMLElement>('[data-testid="name"]')
const models = () => (wrapper!.emitted('update:modelValue') ?? []).map((e) => e[0])

/** Typing, as the browser leaves it: the words in the element, then an input event. */
async function type(text: string): Promise<void> {
  field().element.textContent = text
  await field().trigger('input')
}

describe('TitleField (K257)', () => {
  it('is the name, editable in place: a textbox named Name', () => {
    mountField()
    expect(field().text()).toBe('Kettlebell swings')
    expect(field().attributes()).toMatchObject({
      contenteditable: 'plaintext-only',
      role: 'textbox',
      'aria-label': 'Name',
      tabindex: '0',
      'data-slot': 'title-field',
    })
    expect(field().element.tagName).toBe('SPAN')
  })

  it('reports each change, with spaces and line breaks run into one space', async () => {
    mountField()
    await type('Kettlebell\nswings  heavy')
    expect(models().at(-1)).toBe('Kettlebell swings heavy')
  })

  it('takes a new name from elsewhere without moving what is typed', async () => {
    mountField()
    await wrapper!.setProps({ modelValue: 'Swings' })
    expect(field().text()).toBe('Swings')
    await type('Swings two')
    await wrapper!.setProps({ modelValue: 'Swings two' })
    expect(field().text()).toBe('Swings two')
  })

  it('clears a stray line break from an emptied field, so the placeholder shows', async () => {
    mountField({ placeholder: 'Name' })
    field().element.replaceChildren(document.createElement('br'))
    await field().trigger('input')
    expect(field().element.childNodes).toHaveLength(0)
    expect(models().at(-1)).toBe('')
  })

  it('pastes the words only, on one line', async () => {
    mountField({ modelValue: '' })
    const paste = (text: string) => {
      const ev = new Event('paste', { bubbles: true, cancelable: true })
      Object.defineProperty(ev, 'clipboardData', { value: { getData: () => text } })
      field().element.dispatchEvent(ev)
      return ev
    }
    // With the browser's insertText: it types the words where the cursor is.
    const exec = vi.fn<(command: string, ui: boolean, value: string) => boolean>(() => true)
    Object.defineProperty(document, 'execCommand', { value: exec, configurable: true })
    expect(paste('Goblet\nsquats').defaultPrevented).toBe(true)
    expect(exec).toHaveBeenCalledWith('insertText', false, 'Goblet squats')
    // Without it, the words go in at the cursor by hand.
    exec.mockReturnValue(false)
    ;(wrapper!.vm as unknown as { focus: () => void }).focus()
    paste('Goblet\n squats')
    expect(field().text()).toBe('Goblet squats')
    expect(models().at(-1)).toBe('Goblet squats')
    // With no cursor at all, nothing goes in.
    window.getSelection()!.removeAllRanges()
    paste('more')
    expect(field().text()).toBe('Goblet squats')
    Reflect.deleteProperty(document, 'execCommand')
  })

  it('says Enter and Escape, and never types a new line', async () => {
    mountField()
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    field().element.dispatchEvent(enter)
    expect(enter.defaultPrevented).toBe(true)
    await field().trigger('keydown', { key: 'Escape' })
    expect(wrapper!.emitted('enter')).toHaveLength(1)
    expect(wrapper!.emitted('escape')).toHaveLength(1)
  })

  it('lets an input method finish its word on Enter', async () => {
    mountField()
    await field().trigger('keydown', { key: 'Enter', isComposing: true })
    expect(wrapper!.emitted('enter')).toBeUndefined()
  })

  it('says when focus leaves', async () => {
    mountField()
    await field().trigger('blur')
    expect(wrapper!.emitted('blur')).toHaveLength(1)
  })

  it('shows its placeholder while empty (the new page, K258)', () => {
    mountField({ modelValue: '', placeholder: 'Name' })
    expect(field().attributes('data-placeholder')).toBe('Name')
    expect(field().attributes('data-empty')).toBe('')
    expect(field().text()).toBe('')
  })

  it('marks an error and links its message', () => {
    mountField({ error: true, describedby: 'name-error' })
    expect(field().attributes('aria-invalid')).toBe('true')
    expect(field().attributes('aria-describedby')).toBe('name-error')
  })

  it('shows the keyboard’s ring only for keyboard focus', async () => {
    mountField()
    await field().trigger('pointerdown')
    expect(field().attributes('data-pointer')).toBe('')
    await field().trigger('blur')
    expect(field().attributes('data-pointer')).toBeUndefined()
  })

  it('focuses from the page, the cursor at the end', () => {
    mountField()
    ;(wrapper!.vm as unknown as { focus: () => void }).focus()
    expect(document.activeElement).toBe(field().element)
    const sel = window.getSelection()!
    expect(sel.isCollapsed).toBe(true)
    const before = document.createRange()
    before.setStart(field().element, 0)
    before.setEnd(sel.anchorNode!, sel.anchorOffset)
    expect(before.toString()).toBe('Kettlebell swings')
  })

  it('focuses with the whole name selected, without the ring when a pointer led there (K282)', async () => {
    mountField()
    const vm = wrapper!.vm as unknown as { select: (pointer?: boolean) => void }
    vm.select(true)
    expect(document.activeElement).toBe(field().element)
    expect(window.getSelection()!.toString()).toBe('Kettlebell swings')
    await wrapper!.vm.$nextTick()
    expect(field().attributes('data-pointer')).toBe('')
    await field().trigger('blur')
    vm.select()
    await wrapper!.vm.$nextTick()
    expect(field().attributes('data-pointer')).toBeUndefined()
  })
})

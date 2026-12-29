import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import type { Editor } from '@tiptap/core'
import { NotesEditor } from '@/components/ui/notes-editor'
import { settle } from './setup'

// jsdom has no layout: ProseMirror measures ranges to keep the cursor in view and place the bar.
const noRect = () => new DOMRect(0, 0, 0, 0)
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList
Range.prototype.getBoundingClientRect ??= noRect
document.elementFromPoint ??= () => null

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.unstubAllGlobals()
})

type Props = InstanceType<typeof NotesEditor>['$props']
async function mountEditor(props: Partial<Props> = {}): Promise<VueWrapper> {
  wrapper = mount(NotesEditor, {
    props: { modelValue: '', labelledby: 'notes-h', id: 'notes', hint: 'The hint.', ...props },
    attrs: { 'data-testid': 'notes-field' },
    attachTo: document.body,
  })
  await settle()
  return wrapper
}
const field = () => wrapper!.get('[data-testid="notes-field"]')
const editor = () => (field().element as HTMLElement & { editor: Editor }).editor
const emitted = () => (wrapper!.emitted('update:modelValue') ?? []).map((e) => e[0])
const bar = () => document.body.querySelector('[data-slot="format-bar"]')
/** Selects every word, as a drag across them does (selectAll is a different, whole-doc selection). */
function selectWords(): void {
  let from = -1
  let to = -1
  editor().state.doc.descendants((node, pos) => {
    if (!node.isText) return
    if (from < 0) from = pos
    to = pos + node.nodeSize
  })
  editor().commands.setTextSelection({ from, to })
}
/** Focus as a click or a tap gives it (Tiptap's own focus() waits for a frame jsdom never paints). */
async function focusNotes(): Promise<void> {
  ;(field().element as HTMLElement).focus()
  await settle()
}

describe('NotesEditor (K254)', () => {
  it('shows the notes formatted, ready to type in', async () => {
    await mountEditor({ modelValue: '**Hinge**, don’t squat.\n\n- Brace\n- Breathe' })
    expect(field().attributes('contenteditable')).toBe('true')
    expect(field().classes()).toContain('note-body')
    expect(field().find('strong').text()).toBe('Hinge')
    expect(field().findAll('li')).toHaveLength(2)
  })

  it('is a multi-line textbox named by the heading, described by its hint', async () => {
    await mountEditor({ modelValue: 'x' })
    expect(field().attributes()).toMatchObject({
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-labelledby': 'notes-h',
      id: 'notes',
      'aria-describedby': 'notes-hint',
    })
    expect(wrapper!.get('#notes-hint').text()).toBe('The hint.')
  })

  it('writes markdown back on every change', async () => {
    await mountEditor({ modelValue: 'Hinge from the hips.' })
    editor().chain().selectAll().toggleBold().run()
    await nextTick()
    expect(emitted().at(-1)).toBe('**Hinge from the hips.**')
  })

  it('writes nothing while the cursor only moves through a note that ends in a list', async () => {
    await mountEditor({ modelValue: 'Warm up:\n\n* a\n* b' })
    await focusNotes()
    editor().commands.setTextSelection(4)
    editor().commands.setTextSelection(2)
    await settle()
    expect(emitted()).toEqual([])
    editor().commands.insertContentAt(1, 'X')
    expect(emitted()).toEqual(['XWarm up:\n\n- a\n- b'])
  })

  it('takes a change from elsewhere without writing it back', async () => {
    await mountEditor({ modelValue: 'Old' })
    await wrapper!.setProps({ modelValue: '*New* words' })
    await settle()
    expect(field().find('em').text()).toBe('New')
    expect(emitted()).toEqual([])
  })

  it('keeps its own text when the page hands back what it just wrote', async () => {
    await mountEditor({ modelValue: 'One' })
    editor().commands.insertContentAt(editor().state.doc.content.size - 1, ' two')
    const written = emitted().at(-1)!
    await wrapper!.setProps({ modelValue: written })
    await settle()
    expect(emitted()).toHaveLength(1)
    expect(field().text()).toBe('One two')
  })

  it('is the open 3-line box while there are no notes (K237)', async () => {
    await mountEditor({ modelValue: '' })
    expect(wrapper!.get('[data-slot="notes-editor"]').attributes('data-empty')).toBe('true')
    await wrapper!.setProps({ modelValue: 'Now some' })
    await settle()
    expect(wrapper!.get('[data-slot="notes-editor"]').attributes('data-empty')).toBeUndefined()
  })

  it('counts near the limit, and an error takes the hint’s place', async () => {
    await mountEditor({ modelValue: 'abc', maxLength: 20000 })
    expect(wrapper!.get('#notes-count').text()).toBe('3 of 20,000 characters')
    expect(field().attributes('aria-describedby')).toBe('notes-hint notes-count')
    await wrapper!.setProps({ error: 'These notes are too long.' })
    await settle()
    expect(wrapper!.find('#notes-hint').exists()).toBe(false)
    expect(wrapper!.get('#notes-error').text()).toContain('These notes are too long.')
    expect(field().attributes('aria-invalid')).toBe('true')
    expect(field().attributes('aria-describedby')).toBe('notes-error notes-count')
  })

  it('shows the keyboard’s ring only for keyboard focus', async () => {
    await mountEditor({ modelValue: 'Hinge' })
    await wrapper!.get('[data-slot="notes-editor"]').trigger('pointerdown')
    await settle()
    expect(field().attributes('data-pointer')).toBe('')
    await focusNotes()
    ;(field().element as HTMLElement).blur()
    await settle()
    expect(field().attributes('data-pointer')).toBeUndefined()
  })

  it('opens a link on ⌘- or Ctrl-click, in a new tab; a plain click edits', async () => {
    const open = vi.fn<(url: string, target: string, features: string) => void>()
    vi.stubGlobal('open', open)
    await mountEditor({ modelValue: '[Form video](https://example.com/v)' })
    // ProseMirror calls handleClick from its own mouse handling, which needs a layout jsdom lacks.
    const a = field().get('a').element
    const click = (init: MouseEventInit, target: Element = a) => {
      const ev = new MouseEvent('click', init)
      Object.defineProperty(ev, 'target', { value: target })
      return editor().view.someProp('handleClick', (f) => f(editor().view, 2, ev))
    }
    expect(click({})).toBeFalsy()
    expect(click({ metaKey: true }, field().element)).toBeFalsy()
    expect(open).not.toHaveBeenCalled()
    expect(click({ metaKey: true })).toBe(true)
    expect(click({ ctrlKey: true })).toBe(true)
    expect(open).toHaveBeenCalledTimes(2)
    expect(open).toHaveBeenCalledWith('https://example.com/v', '_blank', 'noopener,noreferrer')
  })

  it('leaves Escape alone with nothing selected', async () => {
    await mountEditor({ modelValue: 'Hinge' })
    await focusNotes()
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    field().element.dispatchEvent(esc)
    expect(esc.defaultPrevented).toBe(false)
  })

  describe('the FormatBar (K255)', () => {
    it('shows over selected words, and formats them', async () => {
      await mountEditor({ modelValue: 'Hinge from the hips.' })
      await focusNotes()
      expect(bar()).toBeNull()
      editor().commands.setTextSelection({ from: 1, to: 6 })
      await settle()
      expect(bar()).not.toBeNull()
      expect(bar()!.getAttribute('data-docked')).toBeNull()
      ;(bar()!.querySelector('[aria-label="Bold"]') as HTMLButtonElement).click()
      await settle()
      expect(emitted().at(-1)).toBe('**Hinge** from the hips.')
      expect(bar()!.querySelector('[aria-label="Bold"]')!.getAttribute('aria-pressed')).toBe('true')
    })

    it('makes a list, a numbered list, italic and code', async () => {
      await mountEditor({ modelValue: 'Brace' })
      await focusNotes()
      selectWords()
      await settle()
      const press = async (name: string) => {
        ;(bar()!.querySelector(`[aria-label="${name}"]`) as HTMLButtonElement).click()
        await settle()
        selectWords()
        await settle()
      }
      await press('Italic')
      expect(emitted().at(-1)).toBe('*Brace*')
      await press('Italic')
      await press('Code')
      expect(emitted().at(-1)).toBe('`Brace`')
      await press('Code')
      await press('Bulleted list')
      expect(emitted().at(-1)).toBe('- Brace')
      await press('Numbered list')
      expect(emitted().at(-1)).toBe('1. Brace')
    })

    it('links the selected words, and takes the link off again', async () => {
      await mountEditor({ modelValue: 'Form video' })
      await focusNotes()
      selectWords()
      await settle()
      ;(bar()!.querySelector('[aria-label="Link"]') as HTMLButtonElement).click()
      await settle()
      const input = bar()!.querySelector<HTMLInputElement>('input[aria-label="Link"]')!
      input.value = 'youtube.com/watch?v=1'
      input.dispatchEvent(new Event('input'))
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
      await settle()
      expect(emitted().at(-1)).toBe('[Form video](https://youtube.com/watch?v=1)')
      selectWords()
      await settle()
      ;(bar()!.querySelector('[aria-label="Link"]') as HTMLButtonElement).click()
      await settle()
      expect(emitted().at(-1)).toBe('Form video')
    })

    it('goes on Escape, the cursor staying in the notes', async () => {
      await mountEditor({ modelValue: 'Hinge' })
      await focusNotes()
      selectWords()
      await settle()
      expect(bar()).not.toBeNull()
      await field().trigger('keydown', { key: 'Escape' })
      await settle()
      expect(bar()).toBeNull()
      expect(editor().state.selection.empty).toBe(true)
      expect(document.activeElement).toBe(field().element)
    })

    it('stays while focus is in its link field, and with nothing selected adds the address as a link', async () => {
      await mountEditor({ modelValue: 'Video: ' })
      await focusNotes()
      selectWords()
      await settle()
      ;(bar()!.querySelector('[aria-label="Link"]') as HTMLButtonElement).click()
      await settle()
      const input = bar()!.querySelector<HTMLInputElement>('input[aria-label="Link"]')!
      expect(document.activeElement).toBe(input)
      ;(field().element as HTMLElement).dispatchEvent(new FocusEvent('blur'))
      await settle()
      expect(bar()).not.toBeNull()
      // Back in the notes with the cursor at the end, Enter adds the address as its own link.
      editor().commands.setTextSelection(editor().state.doc.content.size - 1)
      input.value = 'example.com/v'
      input.dispatchEvent(new Event('input'))
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
      await settle()
      expect(emitted().at(-1)).toBe('Video: [https://example.com/v](https://example.com/v)')
    })

    it('goes when focus leaves the page’s notes from its link field, and tells the page', async () => {
      await mountEditor({ modelValue: 'Hinge' })
      const elsewhere = document.body.appendChild(document.createElement('button'))
      await focusNotes()
      selectWords()
      await settle()
      ;(bar()!.querySelector('[aria-label="Link"]') as HTMLButtonElement).click()
      await settle()
      expect(wrapper!.emitted('blur')).toBeUndefined()
      elsewhere.focus()
      await settle()
      elsewhere.remove()
      expect(bar()).toBeNull()
      expect(wrapper!.emitted('blur')).toHaveLength(1)
    })

    it('stays, with focus back in the notes, when its link field closes on Escape', async () => {
      await mountEditor({ modelValue: 'Hinge' })
      await focusNotes()
      selectWords()
      await settle()
      ;(bar()!.querySelector('[aria-label="Link"]') as HTMLButtonElement).click()
      await settle()
      const input = bar()!.querySelector<HTMLInputElement>('input[aria-label="Link"]')!
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      await settle()
      expect(document.activeElement).toBe(field().element)
      expect(bar()).not.toBeNull()
      expect(wrapper!.emitted('blur')).toBeUndefined()
    })

    it('follows the words as the page scrolls or the window changes size', async () => {
      await mountEditor({ modelValue: 'Hinge' })
      await focusNotes()
      selectWords()
      await settle()
      const before = bar()!.getAttribute('style')
      window.dispatchEvent(new Event('scroll'))
      window.dispatchEvent(new Event('resize'))
      await settle()
      expect(bar()!.getAttribute('style')).toBe(before)
    })

    it('goes when the notes lose focus', async () => {
      await mountEditor({ modelValue: 'Hinge' })
      await focusNotes()
      selectWords()
      await settle()
      expect(bar()).not.toBeNull()
      ;(field().element as HTMLElement).blur()
      await settle()
      expect(bar()).toBeNull()
    })

    it('sits above the keyboard on a touch screen while the notes are edited (K256)', async () => {
      vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)', media: q }))
      await mountEditor({ modelValue: 'Hinge' })
      await focusNotes()
      expect(bar()).not.toBeNull()
      expect(bar()!.getAttribute('data-docked')).toBe('true')
    })
  })
})

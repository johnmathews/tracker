/**
 * Driving a NotesEditor (Tiptap) under jsdom. jsdom has no layout, so ProseMirror's measuring of
 * ranges gets empty boxes, and Tiptap's focus() waits for a frame jsdom never paints: focus the
 * element instead, as a click does.
 */
import type { Editor } from '@tiptap/core'

Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList
Range.prototype.getBoundingClientRect ??= () => new DOMRect(0, 0, 0, 0)
document.elementFromPoint ??= () => null

/** The editor behind a NotesEditor's editable element. */
export function editorOf(el: Element): Editor {
  return (el as HTMLElement & { editor: Editor }).editor
}

/** Replaces the notes as a person typing them would: the change is written back as markdown. */
export function typeNotes(el: Element, markdown: string): void {
  editorOf(el).commands.setContent(markdown, { contentType: 'markdown', emitUpdate: true })
}

/** Types into a TitleField as a person does: the words in the element, then the input event. */
export async function typeTitle(
  field: { element: Element; trigger(event: string): Promise<void> },
  text: string,
): Promise<void> {
  field.element.textContent = text
  await field.trigger('input')
}

/**
 * Leaves the notes as a click elsewhere does: the editable's blur, then the turn the editor waits
 * before it reports it (it first checks focus didn't go to the FormatBar).
 */
export async function leaveNotes(el: Element): Promise<void> {
  el.dispatchEvent(new FocusEvent('blur'))
  await new Promise((resolve) => setTimeout(resolve))
}

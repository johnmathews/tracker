<script setup lang="ts">
import { onMounted, ref, useTemplateRef, watch } from 'vue'

/**
 * The page's title as its field (brand/design-system/project/components/TitleField, K257): the
 * name in the title's own type, editable where it stands, plain words with no fill under the
 * pointer or while editing (K262): the cursor alone shows it is being edited. It reports each change and Enter, Escape and focus leaving; the page decides
 * what they save (an activity's page saves on Enter and a click away, the new page adds on Enter).
 * Put it inside the page's <h1>, so the heading still reads as the name. The keyboard's ring names
 * its style (`outline-solid`): `outline-none` also sets the style `outline-2` reads, which left the
 * ring at none (found in W7).
 */
const props = defineProps<{
  /** Shown while the name is empty: "Name" on the new page (K258). */
  placeholder?: string
  /** The name is wrong: marks the field invalid. The page shows the message. */
  error?: boolean
  /** The id of the error message, or anything else describing the field. */
  describedby?: string
  /** The field's name for screen readers. */
  label?: string
}>()

/** The name, one line: spaces and line breaks run together into one space. */
const model = defineModel<string>({ required: true })

/** `blur` carries its event: where focus went is its `relatedTarget`. */
const emit = defineEmits<{ enter: []; escape: []; blur: [ev: FocusEvent] }>()

const el = useTemplateRef<HTMLElement>('el')
/** A pointer put focus here: the keyboard's ring stays off (a click shows the cursor alone). */
const byPointer = ref(false)

const oneLine = (text: string) => text.replace(/\s+/g, ' ')

/** Writes the name into the element, unless it already says it (the cursor stays put). */
function show(name: string): void {
  const node = el.value
  if (node && oneLine(node.textContent ?? '') !== name) node.textContent = name
}
onMounted(() => show(model.value))
watch(model, show)

function onInput(): void {
  const text = el.value!.textContent ?? ''
  // An emptied field can keep a stray <br>: clear it so the placeholder shows.
  if (!text && el.value!.childNodes.length) el.value!.replaceChildren()
  model.value = oneLine(text)
}

function onKeydown(ev: KeyboardEvent): void {
  if (ev.key === 'Enter') {
    // No new line in a name; an input method's Enter only finishes its word.
    ev.preventDefault()
    if (!ev.isComposing) emit('enter')
  } else if (ev.key === 'Escape') {
    // The field's own Escape: the page's (leaving arranging) doesn't hear it.
    ev.preventDefault()
    ev.stopPropagation()
    emit('escape')
  }
}

/** Paste keeps the words only, on one line. */
function onPaste(ev: ClipboardEvent): void {
  ev.preventDefault()
  const text = oneLine(ev.clipboardData?.getData('text/plain') ?? '')
  if (!document.execCommand('insertText', false, text)) {
    const sel = window.getSelection()
    if (!sel?.rangeCount) return
    const range = sel.getRangeAt(0)
    range.deleteContents()
    range.insertNode(document.createTextNode(text))
    range.collapse(false)
    onInput()
  }
}

function onBlur(ev: FocusEvent): void {
  byPointer.value = false
  emit('blur', ev)
}

defineExpose({
  /** Focus, with the cursor at the end of the name. */
  focus(): void {
    const node = el.value!
    node.focus()
    const range = document.createRange()
    range.selectNodeContents(node)
    range.collapse(false)
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(range)
  },
  /**
   * Focus, with the whole name selected, so typing replaces it (a group a drop just made, K282).
   * `pointer`: a pointer led here, so the keyboard's ring stays off.
   */
  select(pointer = false): void {
    const node = el.value!
    byPointer.value = pointer
    node.focus()
    const sel = window.getSelection()
    sel?.removeAllRanges()
    const range = document.createRange()
    range.selectNodeContents(node)
    sel?.addRange(range)
  },
  blur(): void {
    el.value?.blur()
  },
  el,
})
</script>

<template>
  <span
    ref="el"
    contenteditable="plaintext-only"
    role="textbox"
    tabindex="0"
    :aria-label="props.label ?? 'Name'"
    :aria-invalid="error ? 'true' : undefined"
    :aria-describedby="describedby"
    :data-placeholder="placeholder"
    :data-empty="model ? undefined : ''"
    :data-pointer="byPointer ? '' : undefined"
    data-slot="title-field"
    spellcheck="false"
    class="-mx-[max(8px,calc(var(--u)*12))] inline-block max-w-[calc(100%+2*max(8px,calc(var(--u)*12)))] min-w-[2ch] cursor-text rounded-sm px-[max(8px,calc(var(--u)*12))] break-words whitespace-pre-wrap text-ink caret-ink outline-none focus-visible:not-data-pointer:outline-2 focus-visible:not-data-pointer:outline-offset-2 focus-visible:not-data-pointer:outline-focus focus-visible:not-data-pointer:outline-solid data-empty:before:text-ink-secondary data-empty:before:content-[attr(data-placeholder)]"
    @input="onInput"
    @keydown="onKeydown"
    @paste="onPaste"
    @pointerdown="byPointer = true"
    @blur="onBlur"
  />
</template>

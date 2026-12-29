<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  reactive,
  ref,
  useAttrs,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import type { Editor } from '@tiptap/core'
import { TextSelection } from '@tiptap/pm/state'
import { joinIds } from '@/lib/utils'
import { notesExtensions } from '@/lib/notesEditor'
import { FormatBar, type FormatKey } from '@/components/ui/format-bar'
import { InlineMessage } from '@/components/ui/inline-message'

/**
 * The notes, formatted while you type (brand/design-system/project/components/NotesEditor, K254):
 * a click puts the cursor in the formatted words, as Linear's description does. The notes stay
 * markdown (K43): Tiptap reads `modelValue` and writes markdown back on every change; the page
 * saves them when the notes lose focus (`blur`, K259). Selected words get the FormatBar over them
 * (K255); on a touch screen it sits above the keyboard while the notes are edited (K256). Plain
 * words like every field on the activity page (K262); with no notes, the placeholder holds the line.
 */

// `data-testid` and the like belong to the editable element, not the wrapper.
defineOptions({ inheritAttrs: false })

const props = defineProps<{
  /** The id of the heading that names the notes. */
  labelledby: string
  /** The editable element's id; the hint, error and count ids derive from it. */
  id?: string
  hint?: string
  /** What is wrong, then what to do. Replaces the hint and marks the notes invalid. */
  error?: string
  /** Shows "19,620 of 20,000 characters" under the hint. It cuts nothing off. */
  maxLength?: number
  /** Shown while there are no notes: "Add notes" on the activity page (K262). */
  placeholder?: string
}>()

/** Focus left the notes (not for the FormatBar's own link field): the page saves them (K259). */
const emit = defineEmits<{ blur: [] }>()

/** The notes as markdown. */
const model = defineModel<string>({ default: '' })

const attrs = useAttrs()
const generatedId = useId()
const fieldId = computed(() => props.id ?? generatedId)
const hintId = computed(() => `${fieldId.value}-hint`)
const errorId = computed(() => `${fieldId.value}-error`)
const countId = computed(() => `${fieldId.value}-count`)
const showHint = computed(() => !props.error && !!props.hint)
const count = computed(() =>
  props.maxLength === undefined
    ? undefined
    : `${model.value.length.toLocaleString('en-US')} of ${props.maxLength.toLocaleString('en-US')} characters`,
)
const describedBy = computed(() =>
  joinIds(
    props.error ? errorId.value : showHint.value ? hintId.value : undefined,
    count.value === undefined ? undefined : countId.value,
  ),
)

/** The markdown this editor last wrote, so the page handing it back changes nothing. */
let written = model.value
/** The words as this editor would write them, before the next change to them. */
let unchanged = ''
/** The notes as markdown. A list ends with a blank line; the store trims a note's end anyway. */
function markdownOf(ed: Editor): string {
  return ed.getMarkdown().replace(/\s+$/, '')
}
/** A pointer put focus here: the keyboard's ring stays off (a click shows the cursor alone). */
const byPointer = ref(false)

function attributes(): Record<string, string> {
  const a: Record<string, string> = {
    id: fieldId.value,
    role: 'textbox',
    'aria-multiline': 'true',
    'aria-labelledby': props.labelledby,
    spellcheck: 'true',
    'data-slot': 'notes-editor-input',
    'data-placeholder': props.placeholder ?? '',
    // The words' own styles: links underlined, lists, code (main.css).
    class: 'note-body',
  }
  if (describedBy.value) a['aria-describedby'] = describedBy.value
  if (props.error) a['aria-invalid'] = 'true'
  if (byPointer.value) a['data-pointer'] = ''
  for (const [k, v] of Object.entries(attrs)) if (k.startsWith('data-')) a[k] = String(v)
  return a
}

/* ---- The FormatBar's state: shown, where, and what the selection has. ---- */

const focused = ref(false)
const empty = ref(!model.value.trim())
const selecting = ref(false)
const active = reactive<Partial<Record<FormatKey, boolean>>>({})
/** A touch screen: the bar docks above the keyboard (K256). Read when the notes take focus. */
const docked = ref(false)
const place = reactive({ left: 0, top: 0, bottom: 0 })
const barEl = useTemplateRef<InstanceType<typeof FormatBar>>('bar')
const barShown = computed(() => focused.value && (docked.value || selecting.value))

function coarse(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
}

function readState(ed: Editor): void {
  empty.value = ed.isEmpty
  selecting.value = !ed.state.selection.empty
  active.bold = ed.isActive('bold')
  active.italic = ed.isActive('italic')
  active.bullet = ed.isActive('bulletList')
  active.ordered = ed.isActive('orderedList')
  active.link = ed.isActive('link')
  active.code = ed.isActive('code')
}

/** Over the selection, centred, 10px above it (under it with no room), 8px inside the window. */
function placeBar(): void {
  const ed = editor.value
  if (!ed || !barShown.value) return
  if (docked.value) {
    const vv = window.visualViewport
    place.bottom = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0
    return
  }
  const el = (barEl.value?.$el as HTMLElement | undefined) ?? null
  try {
    const { from, to } = ed.state.selection
    const a = ed.view.coordsAtPos(from)
    const b = ed.view.coordsAtPos(to)
    const w = el?.offsetWidth ?? 0
    const h = el?.offsetHeight ?? 0
    const mid = (Math.min(a.left, b.left) + Math.max(a.right, b.right)) / 2
    place.left = Math.max(8, Math.min(mid - w / 2, window.innerWidth - w - 8))
    const above = Math.min(a.top, b.top) - h - 10
    place.top = above >= 8 ? above : Math.max(a.bottom, b.bottom) + 10
  } catch {
    // No layout to measure (jsdom): the bar stays where it was.
  }
}

const editor = useEditor({
  content: model.value,
  contentType: 'markdown',
  extensions: notesExtensions(),
  editorProps: {
    attributes: attributes(),
    // Clear of the docked bar, so the cursor never hides under it.
    scrollMargin: { top: 16, bottom: 80, left: 0, right: 0 },
    scrollThreshold: { top: 16, bottom: 80, left: 0, right: 0 },
    // Escape leaves a selection, and the FormatBar with it; the cursor stays in the notes.
    handleKeyDown(view, ev) {
      if (ev.key !== 'Escape' || view.state.selection.empty) return false
      const { to } = view.state.selection
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, to)))
      return true
    },
    // A link edits on a plain click; ⌘- or Ctrl-click opens it, in a new tab.
    handleClick(_view, _pos, ev) {
      const a = (ev.target as HTMLElement | null)?.closest('a')
      if (!a || !(ev.metaKey || ev.ctrlKey)) return false
      window.open(a.href, '_blank', 'noopener,noreferrer')
      return true
    },
  },
  onCreate: ({ editor: ed }) => {
    unchanged = markdownOf(ed)
    readState(ed)
  },
  onUpdate: ({ editor: ed }) => {
    // The cursor moving in a note that ends in a list adds the empty line under it (trailingNode),
    // which is no change to the words.
    const now = markdownOf(ed)
    if (now === unchanged) return
    unchanged = now
    written = now
    model.value = written
  },
  onTransaction: ({ editor: ed }) => {
    readState(ed)
    void nextTick(placeBar)
  },
  onFocus: () => {
    docked.value = coarse()
    focused.value = true
    void nextTick(placeBar)
  },
  onBlur: () => onLeave(),
})

/**
 * Focus left the words or the bar's link field. Going from one to the other stays in the notes;
 * anywhere else puts the bar away and tells the page.
 */
function onLeave(): void {
  setTimeout(() => {
    const bar = barEl.value?.$el as HTMLElement | undefined
    if (bar?.contains(document.activeElement)) return
    if (editor.value?.isFocused) return
    focused.value = false
    byPointer.value = false
    emit('blur')
  })
}

// A change from elsewhere (another tab, the server's copy) replaces the text; what this editor
// just wrote, handed back, changes nothing, so the cursor stays put.
watch(model, (now) => {
  if (now === written || !editor.value) return
  written = now
  editor.value.commands.setContent(now, { contentType: 'markdown', emitUpdate: false })
  unchanged = markdownOf(editor.value)
})
watch([describedBy, () => props.error, () => props.labelledby, fieldId, byPointer], () => {
  editor.value?.setOptions({
    editorProps: { ...editor.value.options.editorProps, attributes: attributes() },
  })
})

function onFormat(key: FormatKey): void {
  const chain = editor.value!.chain().focus()
  if (key === 'bold') chain.toggleBold().run()
  else if (key === 'italic') chain.toggleItalic().run()
  else if (key === 'bullet') chain.toggleBulletList().run()
  else if (key === 'ordered') chain.toggleOrderedList().run()
  else if (key === 'code') chain.toggleCode().run()
  else chain.extendMarkRange('link').unsetLink().run()
}

/** The selected words become the link; with nothing selected, the address goes in as one. */
function onLink(url: string): void {
  const ed = editor.value!
  if (ed.state.selection.empty) {
    ed.chain()
      .focus()
      .insertContent({ type: 'text', text: url, marks: [{ type: 'link', attrs: { href: url } }] })
      .run()
    return
  }
  ed.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
}

function onLinkDone(): void {
  // At once: Tiptap's own focus() waits for a frame, and `onLeave` would see focus nowhere.
  editor.value?.view.focus()
}

function onPointerDown(): void {
  byPointer.value = true
}

/** The bar grows by a line when its link can't be used (K480): it moves up, off the words. */
watch(barEl, (bar, _was, onCleanup) => {
  if (!bar || typeof ResizeObserver === 'undefined') return
  const size = new ResizeObserver(placeBar)
  size.observe(bar.$el as HTMLElement)
  onCleanup(() => size.disconnect())
})

const onViewport = () => placeBar()
window.addEventListener('scroll', onViewport, true)
window.addEventListener('resize', onViewport)
window.visualViewport?.addEventListener('resize', onViewport)
window.visualViewport?.addEventListener('scroll', onViewport)
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onViewport, true)
  window.removeEventListener('resize', onViewport)
  window.visualViewport?.removeEventListener('resize', onViewport)
  window.visualViewport?.removeEventListener('scroll', onViewport)
})
</script>

<template>
  <div
    data-slot="notes-editor"
    :data-empty="empty ? 'true' : undefined"
    :class="['flex min-w-0 flex-col gap-1', attrs.class]"
    @pointerdown="onPointerDown"
  >
    <EditorContent :editor="editor" />
    <InlineMessage v-if="error" :id="errorId" tone="error" class="mt-1">{{ error }}</InlineMessage>
    <p
      v-if="showHint || count"
      class="caption flex justify-between gap-2 text-ink-secondary"
      data-noprint
    >
      <span v-if="showHint" :id="hintId">{{ hint }}</span>
      <span v-if="count" :id="countId" class="ml-auto tabular-nums">{{ count }}</span>
    </p>
    <!-- In place, so it stays inside the page's landmarks; fixed, so it sits over the words. -->
    <FormatBar
      v-if="barShown"
      ref="bar"
      :active="active"
      :docked="docked"
      class="fixed z-50"
      :style="
        docked
          ? { left: 0, right: 0, bottom: `${place.bottom}px` }
          : { left: `${place.left}px`, top: `${place.top}px` }
      "
      data-noprint
      @format="onFormat"
      @link="onLink"
      @link-done="onLinkDone"
      @focusout="focused && onLeave()"
    />
  </div>
</template>

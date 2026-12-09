<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { safeLink } from '@/lib/notesEditor'
import { FORMATS, type FormatKey } from '.'

/**
 * The FormatBar (brand/design-system/project/components/FormatBar, K255): six formats for the
 * words selected in the notes. It only draws and reports; NotesEditor applies the format and
 * places the bar, over the selection or docked above a phone's keyboard (K256).
 */
const props = defineProps<{
  /** The formats the selection has: their buttons show pressed. */
  active?: Partial<Record<FormatKey, boolean>>
  /** Full width above the keyboard, rather than a floating panel. */
  docked?: boolean
}>()

const emit = defineEmits<{
  /** A format was pressed; on a pressed Link, the link comes off. */
  format: [key: FormatKey]
  /** The address for the selected words, from the link field. */
  link: [url: string]
  /** The link field closed (Add or Escape): the notes take focus back. */
  linkDone: []
}>()

const linking = ref(false)
const address = ref('')
const field = useTemplateRef<HTMLInputElement>('field')

async function press(key: FormatKey): Promise<void> {
  if (key === 'link' && !props.active?.link) {
    linking.value = true
    address.value = ''
    await nextTick()
    field.value!.focus()
    return
  }
  emit('format', key)
}

/** Enter or Add: a web address becomes the link; anything else waits for a better one. */
function addLink(): void {
  const url = safeLink(address.value)
  if (!url) {
    field.value?.focus()
    return
  }
  linking.value = false
  emit('link', url)
  emit('linkDone')
}

function cancelLink(): void {
  linking.value = false
  emit('linkDone')
}

/** A press keeps focus (and the selection, and a phone's keyboard) where it was: in the notes. */
function keepFocus(ev: Event): void {
  ev.preventDefault()
}
</script>

<template>
  <div
    role="toolbar"
    aria-label="Format"
    data-slot="format-bar"
    :data-docked="docked ? 'true' : undefined"
    :class="[
      'flex items-center gap-0.5 bg-panel p-1 text-ink',
      docked
        ? 'w-full justify-between border-t border-line px-2'
        : 'rounded-lg border border-line shadow-overlay',
    ]"
  >
    <template v-if="!linking">
      <button
        v-for="f in FORMATS"
        :key="f.key"
        type="button"
        :aria-label="f.label"
        :title="f.label"
        :aria-pressed="active?.[f.key] ? 'true' : 'false'"
        :data-format="f.key"
        class="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink hover:not-aria-pressed:bg-tile aria-pressed:bg-ink aria-pressed:text-on-ink motion-safe:transition-[color,background-color] motion-safe:duration-120 motion-safe:ease-out [&_svg]:size-[22px]"
        @mousedown="keepFocus"
        @pointerdown="keepFocus"
        @click="press(f.key)"
      >
        <component :is="f.icon" :stroke-width="1.5" aria-hidden="true" />
      </button>
    </template>
    <div v-else class="flex w-full min-w-0 items-center gap-1">
      <input
        ref="field"
        v-model="address"
        type="url"
        inputmode="url"
        autocomplete="off"
        aria-label="Link"
        placeholder="Paste a link"
        class="h-11 w-[260px] max-w-full min-w-0 flex-1 rounded-md border border-control-border bg-panel px-3 text-base text-ink placeholder:text-ink-secondary hover:border-ink"
        data-testid="format-link-field"
        @keydown.enter.prevent="addLink"
        @keydown.esc.prevent.stop="cancelLink"
      />
      <button
        type="button"
        class="h-11 shrink-0 rounded-md px-3.5 text-base font-semibold text-ink hover:bg-tile"
        data-testid="format-link-add"
        @mousedown="keepFocus"
        @click="addLink"
      >
        Add
      </button>
    </div>
  </div>
</template>

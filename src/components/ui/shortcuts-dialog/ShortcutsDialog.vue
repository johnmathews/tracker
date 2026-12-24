<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import { X } from '@lucide/vue'
import {
  DialogClose,
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import { holdRing } from '@/composables/focusRing'
import {
  FRAMED,
  FRAME_BODY,
  FRAME_CLOSE,
  FRAME_HEAD,
  dialogPanelVariants,
  scrimVariants,
} from '@/components/ui/dialog'
import { IconButton } from '@/components/ui/icon-button'
import type { ShortcutGroup } from '@/lib/shortcutList'
import { cn } from '@/lib/utils'

defineProps<{
  /** The groups, in reading order: half go in each column (`shortcutList`). */
  groups: readonly ShortcutGroup[]
}>()

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{
  /** It has closed and would move focus back: `event.preventDefault()` to put it elsewhere. */
  closeAutoFocus: [event: Event]
}>()
const id = useId()

/** Focus goes to the panel itself, as the sidebar's does (K376): no ring on × until Tab. */
const panel = useTemplateRef<{ $el: HTMLElement }>('panel')
function onOpenAutoFocus(event: Event): void {
  event.preventDefault()
  panel.value?.$el.focus({ preventScroll: true })
}

/** The key that opened it closes it, with no ring where focus goes back to (K409). */
function onKeydown(event: KeyboardEvent): void {
  if (event.key !== '?' || event.repeat) return
  event.preventDefault()
  holdRing()
  open.value = false
}
</script>

<!--
  The keyboard shortcuts (brand/design-system/project/components/ShortcutsDialog, K383, mockup
  261222-margins-keys-dialogs, Q3 A): a small dialog in the activity modal's frame, the groups in
  two columns, one on a phone, each shortcut a line with its keys at the end. A group whose keys
  don't work on this page (`off`, K400) is in ink-secondary, its keys unfilled, and its heading says
  why. Escape, ×, the scrim and ? close it.
-->
<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay data-slot="shortcuts-scrim" :class="scrimVariants()" />
      <DialogContent
        ref="panel"
        data-slot="shortcuts-dialog"
        data-testid="shortcuts-dialog"
        tabindex="-1"
        aria-modal="true"
        :aria-describedby="undefined"
        :class="
          cn(
            dialogPanelVariants({ size: 'md' }),
            FRAMED,
            'max-w-[max(40rem,calc(var(--u)*820))] outline-none',
          )
        "
        @open-auto-focus="onOpenAutoFocus"
        @close-auto-focus="emit('closeAutoFocus', $event)"
        @keydown="onKeydown"
      >
        <div :class="FRAME_HEAD">
          <DialogTitle as="h2" class="title-2 text-(length:--set-h2) leading-tight text-ink"
            >Keyboard shortcuts</DialogTitle
          >
          <DialogClose as-child>
            <IconButton label="Close" data-dialog-close :class="FRAME_CLOSE"><X /></IconButton>
          </DialogClose>
        </div>
        <div
          :class="FRAME_BODY"
          tabindex="0"
          role="group"
          aria-label="Shortcuts"
          class="gap-x-[max(32px,calc(var(--u)*48))] text-(length:--set-label) leading-snug sm:columns-2"
        >
          <section
            v-for="(group, i) in groups"
            :key="group.title"
            class="break-inside-avoid pb-[max(14px,calc(var(--u)*16))]"
            :data-off="group.off ? '' : undefined"
            :aria-labelledby="`${id}-${i}`"
          >
            <h3
              :id="`${id}-${i}`"
              class="label pb-1 text-(length:--set-label) leading-snug text-ink-secondary"
            >
              {{ group.title
              }}<span v-if="group.off" class="text-[0.88em] font-normal"> · {{ group.off }}</span>
            </h3>
            <dl class="m-0">
              <div
                v-for="row in group.rows"
                :key="row.name"
                class="flex min-h-[max(36px,calc(var(--u)*36))] items-center justify-between gap-4 border-b border-line py-1"
                data-slot="shortcut"
              >
                <dt class="min-w-0" :class="group.off ? 'text-ink-secondary' : 'text-ink'">
                  {{ row.name }}
                </dt>
                <dd class="m-0 flex flex-none items-center gap-1.5 text-ink-secondary">
                  <template v-for="(key, k) in row.keys" :key="key">
                    <span v-if="k">or</span>
                    <kbd
                      class="inline-grid h-[1.6em] min-w-[1.75em] place-items-center rounded-sm border px-[0.4em] font-sans text-[0.88em] leading-none"
                      :class="
                        group.off
                          ? 'border-line text-ink-secondary'
                          : 'border-control-border bg-tile font-semibold text-ink'
                      "
                      >{{ key }}</kbd
                    >
                  </template>
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

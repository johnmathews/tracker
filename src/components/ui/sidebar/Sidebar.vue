<!-- eslint-disable vue/multi-word-component-names -- shadcn-vue's name; it lives in components/ui/ -->
<script setup lang="ts">
import { useTemplateRef } from 'vue'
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
import { IconButton } from '@/components/ui/icon-button'
import { sidebarScrimVariants, sidebarVariants } from '.'

const props = withDefaults(
  defineProps<{
    /** The sidebar's name, for a screen reader: "Menu". */
    label?: string
    /** Close's name: under the X with Names under the icons on (K336), else its accessible name. */
    named?: boolean
    /**
     * The keys that open it, lower case ("m", K372; "q", K376): pressed inside, they close it.
     */
    toggleKeys?: readonly string[]
  }>(),
  { label: 'Menu', named: false, toggleKeys: () => [] },
)

const open = defineModel<boolean>('open', { default: false })

/**
 * Focus goes to the panel itself as it opens, not to Close (K376): it is inside for a screen
 * reader and for Tab, whose first stop is Close, and no ring comes up until Tab is pressed.
 */
const panel = useTemplateRef<{ $el: HTMLElement }>('panel')
function onOpenAutoFocus(event: Event): void {
  event.preventDefault()
  panel.value?.$el.focus({ preventScroll: true })
}

/**
 * A toggle key closes it, unless it is typed into a field or held with Ctrl, ⌘ or Alt. No ring
 * comes up where focus goes back to (K409).
 */
function onKeydown(event: KeyboardEvent): void {
  // Already closed and sliding out: the key is the page's again.
  if (!open.value || !props.toggleKeys.includes(event.key.toLowerCase())) return
  if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
  const target = event.target
  if (target instanceof HTMLElement && target.closest('input, textarea, select') !== null) return
  event.preventDefault()
  holdRing()
  open.value = false
}

const emit = defineEmits<{
  /**
   * The sidebar has closed and would move focus back: call `event.preventDefault()` to put it
   * elsewhere (the opener has gone, or an item moved it).
   */
  closeAutoFocus: [event: Event]
}>()

defineSlots<{
  /** The groups at the top (SidebarGroup), which scroll when they run past the window. */
  default: () => unknown
  /** The group pinned to the foot, over a line. */
  foot?: () => unknown
}>()
</script>

<!--
  The sidebar (brand/design-system/project/components/Sidebar, K369, mockup 261221-sidebar): a
  modal drawer from the left on Reka's Dialog, as the SidePanel's folded drawer. Focus moves in,
  stays, and goes back when it closes; Escape, the scrim, Close and a toggle key close it. Close
  stands exactly where Menu does, and the items' icons and the headings are on the page's margin
  under it, in line with the week's names (K372, K381). Groups run from
  the top; the foot's group is pinned to the bottom over a line. On a short screen (a phone on
  its side, K374) it is 700px wide and the groups stand side by side, a column each with a line
  between, the foot's last; Close's line is the title line's,
  8px above and below, so Close stands where Menu does (K381), and each item 44px. The columns are
  `low:`, on every page (K441); Close's line is `short:`, the week's, for a page's Menu has its own.
-->
<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay data-slot="sidebar-scrim" :class="sidebarScrimVariants()" />
      <DialogContent
        ref="panel"
        data-slot="sidebar"
        tabindex="-1"
        :aria-describedby="undefined"
        :class="sidebarVariants()"
        @open-auto-focus="onOpenAutoFocus"
        @close-auto-focus="emit('closeAutoFocus', $event)"
        @keydown="onKeydown"
      >
        <DialogTitle class="sr-only">{{ label }}</DialogTitle>
        <div
          class="flex h-[calc(var(--screen-pad-top)+var(--band-name-line))] flex-none items-end pr-2 pl-(--band-pad-x) short:h-[calc(16px+var(--fs-section)*1.25)] short:items-center"
        >
          <div class="flex h-(--band-name-line) items-center">
            <DialogClose as-child>
              <IconButton
                label="Close the menu"
                size="week"
                :name="named ? 'Close' : undefined"
                class="text-ink-secondary hover:text-ink"
                data-slot="sidebar-close"
                data-testid="sidebar-close"
                ><X
              /></IconButton>
            </DialogClose>
          </div>
        </div>
        <!-- On a short screen the body's groups and the foot stand side by side, a column each,
             a line between them (K374). -->
        <div
          class="flex min-h-0 flex-1 flex-col low:flex-row low:gap-2 low:px-[calc(var(--screen-pad-x)-12px)] low:pb-2"
        >
          <div
            data-slot="sidebar-body"
            class="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-[calc(var(--screen-pad-x)-12px)] pb-2 low:grid low:flex-[2] low:auto-cols-fr low:grid-flow-col low:gap-2 low:p-0 low:[&>*+*]:border-l low:[&>*+*]:border-line low:[&>*+*]:pl-2"
          >
            <slot />
          </div>
          <div
            v-if="$slots.foot"
            data-slot="sidebar-foot"
            class="flex-none border-t border-line px-[calc(var(--screen-pad-x)-12px)] pt-2 pb-2 low:min-h-0 low:flex-1 low:overflow-y-auto low:border-t-0 low:border-l low:p-0 low:pl-2"
          >
            <slot name="foot" />
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

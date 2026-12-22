<!-- eslint-disable vue/multi-word-component-names -- shadcn-vue's name; it lives in components/ui/ -->
<script setup lang="ts">
import { X } from '@lucide/vue'
import {
  DialogClose,
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import { IconButton } from '@/components/ui/icon-button'
import { sidebarScrimVariants, sidebarVariants } from '.'

const props = withDefaults(
  defineProps<{
    /** The sidebar's name, for a screen reader: "Menu". */
    label?: string
    /** Close's name: under the X with Names under the icons on (K336), else its accessible name. */
    named?: boolean
    /**
     * The key that opened it, lower case ("m", K372): pressed again inside, it closes it, as the
     * page's shortcuts are off while a dialog is open (K91).
     */
    toggleKey?: string
  }>(),
  { label: 'Menu', named: false, toggleKey: undefined },
)

const open = defineModel<boolean>('open', { default: false })

/** The toggle key closes it, unless it is typed into a field or held with Ctrl, ⌘ or Alt. */
function onKeydown(event: KeyboardEvent): void {
  if (props.toggleKey === undefined || event.key.toLowerCase() !== props.toggleKey) return
  if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
  const target = event.target
  if (target instanceof HTMLElement && target.closest('input, textarea, select') !== null) return
  event.preventDefault()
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
  stays, and goes back when it closes; Escape, the scrim, Close and the toggle key close it. Close
  sits at the top left, level with Menu, its icon on the items' icons' line (K372). Groups run from
  the top; the foot's group is pinned to the bottom over a line. On a short screen (a phone on
  its side, K374) it is 660px wide and the groups stand side by side, a column each with a line
  between, the foot's last; Close's line is 52px, and each item 44px.
-->
<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay data-slot="sidebar-scrim" :class="sidebarScrimVariants()" />
      <DialogContent
        data-slot="sidebar"
        :aria-describedby="undefined"
        :class="sidebarVariants()"
        @close-auto-focus="emit('closeAutoFocus', $event)"
        @keydown="onKeydown"
      >
        <DialogTitle class="sr-only">{{ label }}</DialogTitle>
        <div
          class="flex h-[calc(var(--screen-pad-top)+var(--band-name-line))] flex-none items-end pr-2 pl-[calc(20px-(var(--week-ib)-var(--week-ib-icon))/2)] short:h-13 short:items-center"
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
        <div class="flex min-h-0 flex-1 flex-col short:flex-row short:gap-2 short:px-2 short:pb-2">
          <div
            data-slot="sidebar-body"
            class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-1 pb-2 short:grid short:flex-[2] short:auto-cols-fr short:grid-flow-col short:gap-2 short:p-0 short:[&>*+*]:border-l short:[&>*+*]:border-line short:[&>*+*]:pl-2"
          >
            <slot />
          </div>
          <div
            v-if="$slots.foot"
            data-slot="sidebar-foot"
            class="flex-none border-t border-line px-2 pt-2 pb-2 short:min-h-0 short:flex-1 short:overflow-y-auto short:border-t-0 short:border-l short:p-0 short:pl-2"
          >
            <slot name="foot" />
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

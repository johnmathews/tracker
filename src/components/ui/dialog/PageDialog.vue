<script setup lang="ts">
import { provide, ref, useId, useTemplateRef, watch, type HTMLAttributes } from 'vue'
import { X } from '@lucide/vue'
import {
  DialogClose,
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import { cn } from '@/lib/utils'
import type { SectionLook } from '@/lib/storage'
import { IconButton } from '@/components/ui/icon-button'
import { FOLDED } from '@/components/ui/programme-grid'
import { useKeyboardViewport } from '@/composables/useKeyboardViewport'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { PAGE_DIALOG, pageDialogVariants, scrimVariants, type PageDialogVariants } from '.'

const props = withDefaults(
  defineProps<{
    /** The dialog's name, shown in its head: "New tracker", or the kind ("Exercise"). */
    title: string
    /**
     * The title as the kind over a page ("Exercise", "New exercise"): small, in ink-secondary.
     * Folded, the page shows the kind itself, and the head's copy is for screen readers only.
     * Otherwise the title is the dialog's heading, an h2.
     */
    kicker?: boolean
    /**
     * The title for screen readers only, on every screen: the new item page, whose Name field
     * starts the head (K367). It still names the dialog.
     */
    titleHidden?: boolean
    /** `page` 960u wide, `wide` 1120u (Settings, K339), `narrow` 720u (Profile, K339; Customise
     * trackers, K431). */
    width?: PageDialogVariants['width']
    /** `full` the window's height less the margins; `fit` as tall as its content, up to that. */
    height?: PageDialogVariants['height']
    /**
     * A body in two parts side by side (Settings' upright tabs and the open tab's part, K339): a
     * line under the head, and the body neither scrolls nor pads, so the content lays out its own
     * list and the part that scrolls (`data-slot="page-dialog-part"`).
     */
    split?: boolean
    /**
     * A foot under the body for the content's actions (New tracker's Cancel and Add tracker; the
     * activity modal's Options, Add another, Remove and Save, K385). It shows only while something is in it.
     * Compact, its padding mirrors the head's (K332).
     */
    foot?: boolean
    /**
     * The activity's compact modal (K330, mockup 261217-compact-activity-modal): a head with a
     * line under it that holds the page's name under the title and its Group beside them (on a
     * laptop), at the activity page's compact sizes, and a tighter body.
     */
    compact?: boolean
    /**
     * How the page in it sets its sections apart (K326): `tiles`, `dividers` or `bands`, on the
     * panel as `data-section-look`, so the modal and the phone's sheet draw it.
     */
    sectionLook?: SectionLook
    /**
     * × only folded (K404): the activity modal leaves it out on a laptop, where Save, Escape and a
     * press on the scrim close it (John: "lets remove the `x` in the top right corner"). Folded the
     * dialog covers the screen, with no scrim to press and no Escape key, so × stays there (John:
     * "Keep × on phones").
     */
    closeFoldedOnly?: boolean
    /** Classes for the panel. */
    class?: HTMLAttributes['class']
  }>(),
  { width: 'page', height: 'full' },
)

defineSlots<{
  /** The body, which scrolls inside. */
  default?: () => unknown
  /** The foot's actions, at its right: secondary first, then the primary. */
  foot?: () => unknown
}>()

const emit = defineEmits<{
  /**
   * On close, before focus goes back to what opened the dialog. `preventDefault()` keeps it from
   * moving, for a consumer that puts it somewhere of its own (App: the week's + or the name).
   */
  closeAutoFocus: [event: Event]
}>()

const open = defineModel<boolean>('open', { default: false })

const body = useTemplateRef<HTMLElement>('body')

// The head's and the foot's places for the content's own controls, which it can teleport to.
const footId = useId()
const nameId = useId()
const besideId = useId()
// The content asks for the × back where closeFoldedOnly leaves it out and it has no Save (K404).
const closeKept = ref(false)
provide(PAGE_DIALOG, {
  keepClose(on: boolean) {
    closeKept.value = on
  },
  get foot() {
    return props.foot ? `[id="${footId}"]` : null
  },
  get name() {
    return props.compact ? `[id="${nameId}"]` : null
  },
  get beside() {
    return props.compact ? `[id="${besideId}"]` : null
  },
})

// What had focus as the dialog opened, which gets it back on close (the card); also when it
// mounts already open (an address that opens it).
let opener: HTMLElement = document.body
watch(
  open,
  (isOpen) => {
    if (isOpen) opener = document.activeElement as HTMLElement
  },
  { immediate: true },
)

// On open, focus stays where the content put it (ItemPage: the new item's name, or the activity's
// name as its heading); with nowhere chosen, it goes to the body's first control, not × before it.
function onOpenAutoFocus(event: Event): void {
  event.preventDefault()
  const panel = event.currentTarget as HTMLElement | null
  if (panel?.contains(document.activeElement)) return
  const first = body.value?.querySelector<HTMLElement>(
    'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"]), [contenteditable="true"]',
  )
  ;(first ?? panel)?.focus()
}

// Folded, with the keyboard up (K355): the panel takes the place and size of the part of the
// screen that shows (useKeyboardViewport), so the name stays at its top, its foot sits on the
// keyboard, and its body scrolls the focused field into view.
const folded = useMediaQuery(FOLDED)
const shows = useKeyboardViewport(
  () => open.value && folded.value,
  () => body.value,
)

function onCloseAutoFocus(event: Event): void {
  emit('closeAutoFocus', event)
  if (event.defaultPrevented) return
  event.preventDefault()
  // Without scrolling: the page behind stays where it was (the card).
  if (opener.isConnected) opener.focus({ preventScroll: true })
}
</script>

<!--
  A page in a modal (brand/design-system/project/components/Dialog, Page): Reka UI's modal Dialog,
  centred over the system's scrim, its head (the title, × unless closeFoldedOnly leaves it out on a
  laptop, K404) and foot staying
  put while the body scrolls. Compact (K330), the head has a line under it and room for the page's
  name under the title and its Group beside them. Split (K339), the body is the content's own two
  parts under a line, and its part scrolls instead. The page behind doesn't move while it is open: Reka locks the page's
  scroll, and wheel and touch events, inside the dialog or on the scrim, stop here, so the page's
  own listeners (the screens' sprint and swipe, K38, K98) never hear them.
-->
<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay
        data-slot="page-dialog-scrim"
        :class="scrimVariants()"
        @wheel.prevent.stop
        @touchstart.stop
        @touchmove.prevent.stop
        @touchend.stop
        @touchcancel.stop
      />
      <DialogContent
        data-slot="page-dialog"
        :data-compact="compact ? '' : undefined"
        :data-split="split ? '' : undefined"
        :data-section-look="sectionLook"
        aria-modal="true"
        :aria-describedby="undefined"
        :class="cn(pageDialogVariants({ width, height }), props.class)"
        :style="shows && { top: `${shows.top}px`, bottom: 'auto', height: `${shows.height}px` }"
        @open-auto-focus="onOpenAutoFocus"
        @close-auto-focus="onCloseAutoFocus"
        @wheel.stop
        @touchstart.stop
        @touchmove.stop
        @touchend.stop
        @touchcancel.stop
      >
        <div
          data-slot="page-dialog-head"
          class="flex shrink-0 items-center justify-end gap-2"
          :class="
            compact
              ? 'border-b border-line pt-[max(10px,calc(var(--u)*10))] pr-[max(14px,calc(var(--u)*14))] pb-[max(8px,calc(var(--u)*8))] pl-[max(24px,calc(var(--u)*24))] print:flex print:border-0 print:p-0 folded:border-0 folded:pt-2 folded:pr-2 folded:pb-0 folded:pl-4'
              : 'pt-[calc(var(--u)*20)] pr-[calc(var(--u)*20)] pl-[max(24px,calc(var(--u)*32))] print:hidden folded:pt-2 folded:pr-2 folded:pl-4'
          "
        >
          <!-- The title, the page's name under it and its Group beside them (compact). -->
          <div class="mr-auto flex min-w-0 items-end gap-x-[max(40px,calc(var(--u)*40))]">
            <div class="flex min-w-0 flex-col">
              <DialogTitle
                data-slot="page-dialog-title"
                :as="kicker ? 'p' : 'h2'"
                class="min-w-0"
                :class="
                  titleHidden
                    ? 'sr-only'
                    : kicker
                      ? 'label text-(length:--set-label) leading-snug text-ink-secondary folded:sr-only'
                      : 'title-2 text-(length:--set-h2) leading-tight text-ink'
                "
                >{{ title }}</DialogTitle
              >
              <div v-if="compact" :id="nameId" class="contents" />
            </div>
            <div v-if="compact" :id="besideId" class="contents" />
          </div>
          <DialogClose v-if="!closeFoldedOnly || folded || closeKept" as-child>
            <IconButton
              label="Close"
              data-dialog-close
              size="week"
              :class="
                compact &&
                'size-[max(40px,calc(var(--u)*40))] print:hidden folded:relative folded:size-9 folded:before:absolute folded:before:-inset-1 folded:before:content-[\'\'] [&_svg]:size-[max(24px,calc(var(--u)*24))] folded:[&_svg]:size-[26px]'
              "
              ><X
            /></IconButton>
          </DialogClose>
          <!-- Without its ×, Q and X (K395) still press a close of the dialog's own, unseen, so they
               close it in one press even under an open tooltip, which an Escape would close first. -->
          <DialogClose v-else as-child><span hidden data-dialog-close /></DialogClose>
        </div>
        <div
          ref="body"
          data-slot="page-dialog-body"
          :data-split="split ? '' : undefined"
          class="min-h-0 flex-1 print:overflow-visible print:p-0"
          :class="
            split
              ? 'mt-[calc(var(--u)*16)] flex flex-col border-t border-line folded:mt-2'
              : compact
                ? 'overflow-y-auto overscroll-contain px-[max(24px,calc(var(--u)*24))] pt-[max(12px,calc(var(--u)*12))] pb-[max(18px,calc(var(--u)*18))] folded:px-4 folded:pt-1 folded:pb-6'
                : 'overflow-y-auto overscroll-contain px-[max(24px,calc(var(--u)*32))] pb-[max(24px,calc(var(--u)*32))] folded:px-4 folded:pb-6'
          "
        >
          <slot />
        </div>
        <!-- With nothing in it (a page dialog whose content has no actions), the foot doesn't show. -->
        <div
          v-if="foot"
          :id="footId"
          data-slot="page-dialog-foot"
          class="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-line empty:hidden print:hidden"
          :class="
            compact
              ? 'py-[max(10px,calc(var(--u)*10))] pr-[max(14px,calc(var(--u)*14))] pl-[max(24px,calc(var(--u)*24))] folded:pt-2.5 folded:pr-4 folded:pb-3.5 folded:pl-4'
              : 'px-[max(24px,calc(var(--u)*32))] py-[max(16px,calc(var(--u)*20))] folded:px-4'
          "
        >
          <slot name="foot" />
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { ArrowLeft } from '@lucide/vue'

defineProps<{
  /** The page's name, its h1: "Ask", "Programmes", or a tracker's own. */
  title: string
  /** The h1's id, for what is named by it (the page's tabs). */
  headingId?: string
  /** Where the way back goes, in words: "Strength & Mobility". */
  back: string
  /** Its address. */
  href: string
  /** The way back's test id. */
  backTestid?: string
}>()

const emit = defineEmits<{
  /** The way back, pressed: `preventDefault()` to go through history instead of the address. */
  back: [event: MouseEvent]
}>()

defineSlots<{
  /** Menu, at the start (SidebarToggle). */
  menu?: () => unknown
  /** The page's own control at the end: Ask's history toggle, folded. */
  end?: () => unknown
  /** Lines under the title, centred: a programme's week. */
  default?: () => unknown
}>()

const heading = useTemplateRef<HTMLHeadingElement>('heading')
defineExpose({
  /** Focus on the title, so a screen reader starts at the page's top. */
  focus: () => heading.value?.focus(),
})
</script>

<!--
  The top of every page but the week (brand/design-system/project/components/PageHead, K397, mockup
  261223-ask-and-page-heads, Q1 A): the tracker's own top line. Menu stands on the page's margin
  where the week band's does, then the way back, an arrow and the name of the tracker it goes to,
  and the title centred on the line at the band's size. The two ends share the room the title
  leaves, neither narrower than Menu and 200u, so a long name is cut and a long title wraps before
  they meet. Folded, Menu, the way back and the page's own control are one line, the title under it.
  `data-page-back` is what Esc presses (K323).
-->
<template>
  <header
    data-slot="page-head"
    class="grid grid-cols-[minmax(calc(var(--week-ib)+var(--u)*200),1fr)_minmax(0,auto)_minmax(calc(var(--week-ib)+var(--u)*200),1fr)] items-start gap-x-(--band-name-gap) pt-(--screen-pad-top) pb-[calc(var(--u)*24)] folded:grid-cols-[minmax(0,1fr)_auto] folded:pb-4"
  >
    <div
      class="ml-[calc(var(--band-pad-x)-var(--screen-pad-x))] flex h-(--band-name-line) min-w-0 items-center gap-[calc(var(--u)*4)] print:hidden"
      data-noprint
    >
      <slot name="menu" />
      <a
        :href="href"
        :aria-label="`Back to ${back}`"
        :title="back"
        class="label inline-flex h-(--week-ib) min-w-0 items-center gap-[max(6px,calc(var(--u)*8))] rounded-md px-[max(8px,calc(var(--u)*10))] text-[max(16px,calc(var(--u)*16))] leading-snug text-ink-secondary no-underline hover:bg-tile hover:text-ink motion-safe:transition-[color,background-color] motion-safe:duration-120 motion-safe:ease-out [&_svg]:size-[max(18px,calc(var(--u)*19))] [&_svg]:shrink-0"
        :data-testid="backTestid"
        data-page-back
        @click="emit('back', $event)"
        ><ArrowLeft :stroke-width="1.5" aria-hidden="true" /><span class="min-w-0 truncate">{{
          back
        }}</span></a
      >
    </div>
    <div
      class="flex min-w-0 flex-col items-center text-center folded:col-span-2 folded:row-start-2 folded:mt-3"
    >
      <h1
        :id="headingId"
        ref="heading"
        tabindex="-1"
        class="display max-w-full text-(length:--page-title) leading-[1.1] text-balance wrap-anywhere text-ink focus:outline-none"
      >
        {{ title }}
      </h1>
      <slot />
    </div>
    <div
      class="flex h-(--band-name-line) items-center justify-end folded:col-start-2 folded:row-start-1"
      data-noprint
    >
      <slot name="end" />
    </div>
  </header>
</template>

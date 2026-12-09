<script setup lang="ts">
import { computed } from 'vue'
import { useWindowScroll } from '@vueuse/core'
import { usePlannerStore } from '@/stores/planner'
import { weekTitle } from '@/lib/dates'
import { Button } from '@/components/ui/button'
import { bandHandle } from '@/composables/barReveal'

const store = usePlannerStore()
const { y } = useWindowScroll()
/** A screen has moved under the band: it shows its hairline (K88, F1). */
const under = computed(() => y.value > 0)
/** "View current week" shows in the band: another week, in the week view (K130). */
const showButton = computed(() => store.otherWeek && !store.configMode)
</script>

<!--
  The page's one h1: the week, as the Header writes it ("19–25 October"), or its number ("Week
  46"; K131), with the dates for a screen reader. On the planner's screens it is the page's title,
  fixed at the top centre while the trackers' screens move under it (K86, K88): the title serif at
  --fs-title in ink, on the canvas, with a hairline in `line` once a screen is under it. In Edit
  plan the bar has the week (K81) and on a short screen there is no room, so there it is only for
  a screen reader. On paper too: each section prints on a page of its own, with the week over it
  (SectionHeader, K97).

  While another week is on screen, "View current week" follows the title, the two centred together
  (K130); in a rolling window (K243) it says "View today" and the title is "Last 7 days" or "Last 14
  days" on today's window, the window's dates on another (K246). It shows only on the planner's screens, never on a short one or on paper, so it is
  never focusable out of sight. Folded, it sits under the title as a quiet link (K235): 15px in
  ink-secondary, underlined, no frame, on a 24px line, its target 44px tall; the band is a line
  taller while it shows (main.css, the week band).

  While the bar is out of sight on a touch screen, the band draws its handle at its top centre
  (Header card), with the bar's events (`bandHandle`, K233): the band is then the one thing pinned
  along the window's top edge, so iOS Safari fills the status bar with its canvas. A handle
  pinned there on its own, narrower than the window, kept Safari from doing so, and the screens
  showed through behind the status bar. On a phone on its side there is no band, and the bar's
  own pinned handle shows instead.
-->
<template>
  <div
    data-slot="week-band"
    :data-under="under || undefined"
    :data-other-week="showButton || undefined"
    class="pb-8 print:sr-only screen:sr-only full:not-sr-only full:sticky full:top-0 full:z-[5] full:flex full:h-(--week-band) full:items-center full:justify-center full:border-b full:border-transparent full:bg-canvas full:px-(--screen-pad-x) full:pt-(--screen-pad-top) full:pb-(--week-pad-bottom) full:text-center full:data-under:border-line motion-safe:full:transition-colors folded:flex-col folded:gap-y-(--this-week-under) short:sr-only"
  >
    <!-- The handle: a 40 × 5px pill in an 88 × 44px target, named for what it opens, out of the Tab
         order (the keyboard has the bar's hidden "Edit plan" button, K82). -->
    <button
      v-if="bandHandle"
      type="button"
      aria-label="Edit plan"
      tabindex="-1"
      data-slot="bar-handle"
      class="absolute top-0 left-1/2 z-10 hidden h-11 w-22 -translate-x-1/2 touch-none [@media(any-pointer:coarse)]:block"
      data-noprint
      @pointerdown="bandHandle.onHandleDown"
      @pointermove="bandHandle.onHandleMove"
      @click="bandHandle.onHandleClick"
    >
      <span class="mx-auto mt-2 block h-1.25 w-10 rounded-full bg-control-border" />
    </button>
    <h1
      data-slot="week-band-title"
      class="display whitespace-nowrap text-ink full:text-(length:--fs-title) full:leading-[1.1]"
    >
      {{ store.label
      }}<span v-if="store.numberedWeek" class="sr-only"
        >, {{ weekTitle(store.numberedWeek, store.now) }}</span
      >
    </h1>
    <Button
      v-if="showButton"
      class="relative hidden h-(--this-week-h) px-(--this-week-pad-x) text-(length:--this-week-text) full:ml-(--this-week-gap) full:inline-flex folded:ml-0 folded:h-(--band-link-h) folded:border-transparent folded:px-2 folded:text-(length:--band-link-text) folded:text-ink-secondary folded:underline folded:underline-offset-[3px] folded:before:absolute folded:before:inset-x-0 folded:before:top-1/2 folded:before:h-11 folded:before:-translate-y-1/2 folded:before:content-[''] short:hidden"
      data-testid="band-this-week-button"
      data-noprint
      @click="store.thisWeek"
      >{{ store.nowLabel }}</Button
    >
  </div>
</template>

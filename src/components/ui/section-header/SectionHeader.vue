<script setup lang="ts">
defineProps<{
  /** "Exercises", "Food": sentence case, no icon. */
  title: string
  /**
   * The week ("9–15 November"), on paper only: each section prints on a page of its own, under
   * the week in display (K97). On screen the fixed week above the screens has it (K88).
   */
  week?: string
  /** One optional line of plain instructions; small numbers as words. It doesn't print. */
  hint?: string
  /** The h2's id, for the section's aria-labelledby. */
  headingId: string
  /**
   * The title for a screen reader only, while the `title` slot's field stands in its place
   * (renaming a tracker in Edit plan, K124).
   */
  titleHidden?: boolean
  /**
   * The page's title again, at the end of the line on a short screen (K285): the first tracker's
   * header carries the bar's title there ("Last 14 days", "Week 51"), since the bar is out of
   * sight. It shows only on a short screen, and only for the eye: the bar's title stays the
   * page's.
   */
  page?: string
}>()
</script>

<!--
  The heading over a WeekGrid (brand/design-system/project/components/SectionHeader): on screen, the
  section's title in the serif a step under the week's (title-1 at --fs-section; K87), and the
  optional hint beneath in caption ink-secondary. The week is the page's title, which WeekHeader
  keeps fixed above the planner's screens (K86, K88), so it shows here only on paper, where each
  section has a page of its own under it in display (K97). On paper the title
  is title-1 at its own size. No figure: the sections' weekly figures were removed (K31). On paper
  the heading never ends a page without its grid (F20) and the hint stays off the sheet (F24). On
  the planner's screens the title grows with the screen; on a short screen that doesn't fold the
  whole line moves into the WeekGrid's corner, so here it stays only for a screen reader; in Edit
  plan the header itself lies over the corner, the title with its compact controls (K284). Folded
  (a phone on its side) the corner is gone, and the line stays (K251). On a short screen the line
  keeps the middle clear for the bar's handle: the title stops short of it, cut with an ellipsis,
  and the first tracker's line ends with the page's title (K285). In Edit plan there the line keeps
  the view's height: the actions and the end give way to compact controls in the title slot (K284).
-->
<template>
  <header
    data-slot="section-header"
    class="flex flex-wrap items-baseline gap-x-[max(24px,calc(var(--u)*28))] gap-y-3 pb-6 print:break-after-avoid print:pb-3 screen:grid screen:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] screen:items-center screen:pb-[calc(var(--u)*20)] folded:flex folded:pb-3 short:flex short:gap-x-3 short:gap-y-2 full:corner:sr-only edit:corner:absolute edit:corner:top-2 edit:corner:left-0 edit:corner:z-[1] edit:corner:h-(--grid-head-h) edit:corner:w-(--grid-name-w) edit:corner:items-end edit:corner:pb-1"
  >
    <!-- On paper, the week over each section's page (K97); on screen, the fixed week has it. It
         repeats the page's h1, so it is hidden from a screen reader. -->
    <p
      v-if="week"
      aria-hidden="true"
      data-slot="section-week"
      class="display hidden text-ink print:block print:basis-full print:pb-3"
    >
      {{ week }}
    </p>
    <!-- On a short screen the title keeps to its half of the line, clear of the handle in the
         middle (K285), unless the field that renames it is open. -->
    <div
      class="flex min-w-0 flex-col gap-1"
      :class="!titleHidden && 'short:max-w-[calc(50%-var(--handle-clear))] edit:corner:max-w-full'"
    >
      <!-- The title, and after it Edit plan's pen, or the field that renames the tracker (K124). -->
      <div
        class="flex min-w-0 flex-wrap items-center gap-x-[calc(var(--u)*14)] gap-y-2 short:flex-nowrap short:gap-x-1"
      >
        <h2
          :id="headingId"
          class="title-1 min-w-0 break-words text-ink screen:text-(length:--fs-section) screen:leading-tight short:truncate edit:corner:text-[24px]"
          :class="titleHidden && 'sr-only'"
        >
          {{ title }}
        </h2>
        <slot name="title" />
      </div>
      <p v-if="hint" data-slot="section-hint" class="caption text-ink-secondary" data-noprint>
        {{ hint }}
      </p>
    </div>
    <!-- The section's actions, centred on the title line (Edit plan's daily target, K62): the line
         is three columns on screen, like the Header's, so they sit under the bar's week. Folded
         they follow the title, wrapping under it when the line is too narrow. -->
    <!-- The page's title on a short screen (K285), at the end of the first tracker's line, never
         cut: the bar's title, out of sight there, stays the page's, so this copy is for the eye. -->
    <p
      v-if="page"
      aria-hidden="true"
      data-slot="section-page"
      class="title-1 hidden flex-none text-(length:--fs-section) leading-tight whitespace-nowrap text-ink tabular-nums short:order-1 short:ml-auto short:block edit:corner:hidden"
      data-noprint
    >
      {{ page }}
    </p>
    <!-- In Edit plan on a short screen the line is the view's: the title slot carries compact
         controls, and the actions and the end give way to them (K284). -->
    <div v-if="$slots.actions" class="short:order-3 edit:short:hidden">
      <slot name="actions" />
    </div>
    <!-- The end of the line (Edit plan's Add, K113): the third column's end, at the end of the
         grid's width. Folded, the end of the title's line. -->
    <div
      v-if="$slots.end"
      data-slot="section-end"
      class="screen:col-start-3 screen:justify-self-end folded:ml-auto short:order-3 edit:short:hidden"
      data-noprint
    >
      <slot name="end" />
    </div>
  </header>
</template>

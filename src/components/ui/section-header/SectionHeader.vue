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
   * The page's title again, at the end of the line on a short screen (K285): the first tracker's
   * header carries the bar's title there ("Last 14 days"), since the bar is out of sight. It shows
   * only on a short screen, and only for the eye: the bar's title stays the page's. The `page`
   * slot takes its place when given (Edit plan's week button, 2A).
   */
  page?: string
  /**
   * The colour of the line under the title on a short screen, where it is the tracker's name
   * (K434): a CSS colour, a token of the design system. Left out for none.
   */
  tint?: string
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
  the planner's screens the title grows with the screen. On a short screen (a phone on its side,
  folded or not) the line is one line above the grid: the `start` slot first (Menu, K374), the
  title, cut with an ellipsis if it must be, then the first tracker's page title (K285) or the
  `page` slot (in Edit plan the week, a button that brings the bar down, 2A), and last the `end`
  slot (in Edit plan the green Save, K374), at the line's end. In Edit plan there the line keeps
  the view's height: the actions give way to compact controls in the title slot (K284).
-->
<template>
  <header
    data-slot="section-header"
    class="flex flex-wrap items-baseline gap-x-[max(24px,calc(var(--u)*28))] gap-y-3 pb-6 print:break-after-avoid print:pb-3 screen:grid screen:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] screen:items-center screen:pb-[calc(var(--u)*20)] folded:flex folded:pb-3 short:flex short:flex-nowrap short:gap-x-3 short:gap-y-2"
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
    <!-- On a short screen the title gives way to the end of the line: it is cut, never the
         page's title or the week. -->
    <div class="flex min-w-0 flex-col gap-1">
      <!-- The start (Menu on a short screen, K374), the title, and after it the `title` slot
           (Edit plan's daily target). -->
      <div
        class="flex min-w-0 flex-wrap items-center gap-x-[calc(var(--u)*14)] gap-y-2 short:flex-nowrap short:gap-x-1"
      >
        <slot name="start" />
        <!-- The `name` slot stands in for the title's words inside the heading: in Edit plan, the
             title as its field (TitleField, W7), so the heading still reads as the name. -->
        <h2
          :id="headingId"
          class="title-1 min-w-0 break-words text-ink screen:text-(length:--fs-section) screen:leading-tight short:-my-[0.2em] short:truncate short:py-[0.2em]"
          :class="tint && 'tint-line'"
          :style="tint ? { '--tracker': tint } : undefined"
        >
          <slot name="name">{{ title }}</slot>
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
         cut: the bar's title, out of sight there, stays the page's, so this copy is for the eye.
         The page slot takes its place: Edit plan's week, a button for everyone (2A). -->
    <div
      v-if="$slots.page"
      data-slot="section-page"
      class="hidden flex-none items-center short:order-1 short:ml-auto short:flex"
      data-noprint
    >
      <slot name="page" />
    </div>
    <p
      v-else-if="page"
      aria-hidden="true"
      data-slot="section-page"
      class="title-1 hidden flex-none text-(length:--fs-section) leading-tight whitespace-nowrap text-ink tabular-nums short:order-1 short:ml-auto short:block"
      data-noprint
    >
      {{ page }}
    </p>
    <!-- In Edit plan on a short screen the line is the view's: the title slot carries compact
         controls, and the actions and the end give way to them (K284). -->
    <div v-if="$slots.actions" class="short:order-3 edit:short:hidden">
      <slot name="actions" />
    </div>
    <!-- The end of the line: the third column's end, at the end of the grid's width. Folded, the
         end of the title's line. On a short screen it follows the page's title, or ends the line
         on its own where there is none: Edit plan's Save there (K374). -->
    <div
      v-if="$slots.end"
      data-slot="section-end"
      class="screen:col-start-3 screen:justify-self-end folded:ml-auto short:order-3"
      :class="$slots.page || page ? 'short:ml-0' : 'short:ml-auto'"
      data-noprint
    >
      <slot name="end" />
    </div>
  </header>
</template>

<script setup lang="ts">
import { Ellipsis, Minus, Pencil, Plus, Trash2 } from '@lucide/vue'
import { SectionHeader } from '@/components/ui/section-header'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

/** Edit plan's buttons at the page's control size, as TrackerSection sets them. */
/** The compact line's icons (K284): 44px targets reaching past the title's line. */
const COMPACT = 'size-11 text-ink-secondary hover:text-ink [&_svg]:size-(--edit-ib-icon)'

const CONTROL =
  'h-(--set-control) px-(--set-control-pad) text-(length:--set-label) [&_svg]:size-(--set-icon)'
</script>

<!-- The card's headers (components/SectionHeader/preview.html), in its copy. The week is the
     page's title, fixed above the planner's screens (K88), so a header has none. -->
<template>
  <ExampleGroup>
    <StateExample state="Strength" class="w-full">
      <SectionHeader
        id="sg-section-header-strength"
        class="w-full"
        title="Strength"
        heading-id="sg-section-header-strength-title"
      />
    </StateExample>
    <StateExample state="In Edit plan: the pen, Add and Delete tracker" class="w-full">
      <SectionHeader
        id="sg-section-header-edit"
        class="w-full"
        title="Strength"
        heading-id="sg-section-header-edit-title"
      >
        <template #title>
          <IconButton
            label="Rename Strength"
            class="size-(--edit-ib) text-ink-secondary hover:text-ink [&_svg]:size-(--edit-ib-icon)"
            ><Pencil
          /></IconButton>
        </template>
        <template #end>
          <div class="flex flex-wrap items-center justify-end gap-[calc(var(--u)*12)]">
            <Button :class="CONTROL"><Plus :stroke-width="1.5" />Add exercise</Button>
            <Button :class="CONTROL"><Trash2 :stroke-width="1.5" />Delete tracker</Button>
          </div>
        </template>
      </SectionHeader>
    </StateExample>
    <!-- The page's title shows on a short screen only (K285): here the example stands in for
         one, the line a row with the page's title at its end. -->
    <StateExample
      state="On a phone on its side: the page's title at the end of the first tracker's line"
      class="w-full [&_[data-slot=section-header]]:flex [&_[data-slot=section-page]]:ml-auto [&_[data-slot=section-page]]:block"
    >
      <SectionHeader
        id="sg-section-header-short"
        class="w-full"
        title="Strength"
        heading-id="sg-section-header-short-title"
        page="Last 14 days"
      />
    </StateExample>
    <!-- Edit plan on a short screen (K284): the view's line, with Add as an icon and More holding
         the daily target and Delete tracker; shown here as on such a screen. -->
    <StateExample
      state="In Edit plan on a phone on its side: Add and More after the pen, the week at the end"
      class="w-full [&_[data-slot=section-header]]:flex [&_[data-slot=section-page]]:ml-auto [&_[data-slot=section-page]]:block"
    >
      <SectionHeader
        id="sg-section-header-compact"
        class="w-full"
        title="Strength"
        heading-id="sg-section-header-compact-title"
        page="Week 51"
      >
        <template #title>
          <div class="-my-2.5 flex flex-none items-center">
            <IconButton label="Rename Strength" :class="COMPACT"><Pencil /></IconButton>
            <IconButton label="Add exercise to Strength" title="Add exercise" :class="COMPACT"
              ><Plus
            /></IconButton>
            <Menu align="start" header-caption="Exercises a day" header="3 per day">
              <template #trigger>
                <IconButton label="More for Strength" title="More" :class="COMPACT"
                  ><Ellipsis
                /></IconButton>
              </template>
              <MenuItem @select="$event.preventDefault()"
                ><template #icon><Plus /></template>One more a day</MenuItem
              >
              <MenuItem @select="$event.preventDefault()"
                ><template #icon><Minus /></template>One fewer a day</MenuItem
              >
              <MenuItem
                ><template #icon><Trash2 /></template>Delete tracker</MenuItem
              >
            </Menu>
          </div>
        </template>
      </SectionHeader>
    </StateExample>
    <StateExample state="With a hint" class="w-full">
      <SectionHeader
        id="sg-section-header-hint"
        class="w-full"
        title="Food"
        heading-id="sg-section-header-hint-title"
        hint="Mark each day you ate it."
      />
    </StateExample>
  </ExampleGroup>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ChevronDown, Ellipsis, Minus, Plus, SquarePen, Trash2, TrendingUp } from '@lucide/vue'
import { SectionHeader } from '@/components/ui/section-header'
import { IconButton } from '@/components/ui/icon-button'
import { InlineMessage } from '@/components/ui/inline-message'
import { Menu, MenuItem } from '@/components/ui/menu'
import { TitleField } from '@/components/ui/title-field'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

/** On a short screen the week's icons are a phone's: 26px in 44px targets. */
const SHORT = 'text-ink-secondary hover:text-ink [&_svg]:size-6.5'

// The title as its field in Edit plan (W7): at rest, and emptied, with its message.
const named = ref('Strength')
const emptied = ref('')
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
    <!-- In Edit plan (W7, Q3 A): the title is its field (TitleField card): an I-beam under the
         pointer and no fill, a click puts the cursor in it, Tab shows the focus ring; Enter or a
         click away saves, Escape puts the old name back. Add and Delete tracker are the bar's, for
         the tracker on show (K316): nothing ends the line. -->
    <StateExample state="In Edit plan: the title renames on a click" class="w-full">
      <SectionHeader
        id="sg-section-header-edit"
        class="w-full"
        title="Strength"
        heading-id="sg-section-header-edit-title"
      >
        <template #name>
          <TitleField
            id="sg-section-header-edit-field"
            v-model="named"
            label="Tracker name, Strength"
          />
        </template>
      </SectionHeader>
    </StateExample>
    <StateExample state="In Edit plan: an emptied name, after Enter" class="w-full">
      <SectionHeader
        id="sg-section-header-edit-error"
        class="w-full"
        title="Cardio"
        heading-id="sg-section-header-edit-error-title"
      >
        <template #name>
          <TitleField
            v-model="emptied"
            label="Tracker name, Cardio"
            error
            describedby="sg-section-header-edit-error-message"
          />
        </template>
        <template #title>
          <InlineMessage
            id="sg-section-header-edit-error-message"
            tone="error"
            class="basis-full text-(length:--set-caption)"
            >Enter a name.</InlineMessage
          >
        </template>
      </SectionHeader>
    </StateExample>
    <!-- The page's title shows on a short screen only (K285): here the example stands in for
         one, the line a row with the edit toggle and Add at its start (K293, W7), then the
         page's title, and the tracker's Work at its end (K296, W7). -->
    <StateExample
      state="On a phone on its side: the edit toggle and Add, the title, the page's title, then Work"
      class="w-full [&_[data-slot=section-header]]:flex [&_[data-slot=section-page]]:ml-auto [&_[data-slot=section-page]]:block"
    >
      <SectionHeader
        id="sg-section-header-short"
        class="w-full"
        title="Strength"
        heading-id="sg-section-header-short-title"
        page="Last 14 days"
      >
        <template #start>
          <div class="-my-2.5 flex flex-none items-center">
            <IconButton label="Edit plan" aria-pressed="false" :class="SHORT"
              ><SquarePen
            /></IconButton>
            <IconButton label="Add exercise to Strength" :class="SHORT"><Plus /></IconButton>
          </div>
        </template>
        <template #end>
          <div class="-my-2.5 flex flex-none items-center">
            <IconButton href="#sg-section-header" label="Work for Strength" :class="SHORT"
              ><TrendingUp
            /></IconButton>
          </div>
        </template>
      </SectionHeader>
    </StateExample>
    <!-- Edit plan on a short screen (K284): the view's line, the toggle pressed but drawn as in
         the view (K315), with Add as an icon and More holding the daily target and Delete
         tracker, since the bar is out of sight there; shown here as on such a screen. -->
    <StateExample
      state="In Edit plan on a phone on its side: the toggle pressed, the title, Add and More, the week a button at the end"
      class="w-full [&_[data-slot=section-header]]:flex [&_[data-slot=section-page]]:ml-auto [&_[data-slot=section-page]]:flex"
    >
      <SectionHeader
        id="sg-section-header-compact"
        class="w-full"
        title="Strength"
        heading-id="sg-section-header-compact-title"
      >
        <template #start>
          <IconButton label="Edit plan" aria-pressed="true" :class="['-my-2.5', SHORT]"
            ><SquarePen
          /></IconButton>
        </template>
        <template #page>
          <button
            type="button"
            aria-label="Week 51: week and actions"
            aria-expanded="false"
            class="title-1 -my-2.5 inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-md px-2 text-(length:--fs-section) leading-tight whitespace-nowrap text-ink tabular-nums hover:bg-tile"
          >
            Week 51<ChevronDown
              :stroke-width="1.5"
              aria-hidden="true"
              class="size-5 flex-none text-ink-secondary"
            />
          </button>
        </template>
        <template #title>
          <div class="-my-2.5 flex flex-none items-center">
            <IconButton label="Add exercise to Strength" title="Add exercise" :class="SHORT"
              ><Plus
            /></IconButton>
            <Menu align="start" header-caption="Exercises a day" header="3 per day">
              <template #trigger>
                <IconButton label="More for Strength" title="More" :class="SHORT"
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

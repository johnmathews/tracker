<script setup lang="ts">
import { ref } from 'vue'
import { Check, ChevronDown, Menu } from '@lucide/vue'
import { SectionHeader } from '@/components/ui/section-header'
import { IconButton } from '@/components/ui/icon-button'
import { InlineMessage } from '@/components/ui/inline-message'
import { Stepper } from '@/components/ui/stepper'
import { TitleField } from '@/components/ui/title-field'
import { trackerTint } from '@/lib/trackers'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

/** On a short screen the week's icons are a phone's: 26px in 44px targets. */
const SHORT = 'text-ink-secondary hover:text-ink [&_svg]:size-6.5'

// The title as its field in Edit plan (W7): at rest, and emptied, with its message.
const named = ref('Strength')
const emptied = ref('')
// The daily target on a short screen's line in Edit plan (K374).
const perDay = ref(3)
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
         click away saves, Escape puts the old name back. Add and Delete tracker are the Sidebar's,
         for the tracker on show (K369): nothing ends the line. Off a short screen the app shows the
         line to a screen reader only, since the band and Edit plan's bar name the tracker (K373). -->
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
         one, the line a row with Menu alone at its start, which opens the Sidebar for this line's
         tracker (K374), then the title and the page's title. -->
    <StateExample
      state="On a phone on its side: Menu, the title over the tracker's colour (K434), the page's title"
      class="w-full [&_[data-slot=section-header]]:flex [&_[data-slot=section-page]]:ml-auto [&_[data-slot=section-page]]:block"
    >
      <SectionHeader
        id="sg-section-header-short"
        class="w-full"
        title="Strength & Mobility"
        heading-id="sg-section-header-short-title"
        page="Week 52"
        :tint="trackerTint({ colour: 'violet' })"
      >
        <template #start>
          <div class="-my-2.5 flex flex-none items-center">
            <IconButton
              label="Menu"
              aria-haspopup="dialog"
              aria-expanded="false"
              aria-keyshortcuts="M"
              :class="SHORT"
              ><Menu
            /></IconButton>
          </div>
        </template>
      </SectionHeader>
    </StateExample>
    <!-- Edit plan on a short screen (K374): Menu, the title as its field, the daily target after
         it while Daily goal is on, the week, a button that brings the bar down (K295), and the
         green Done; shown here as on such a screen. -->
    <StateExample
      state="In Edit plan on a phone on its side: Menu, the field, the daily target, the week a button, Save"
      class="w-full [&_[data-slot=section-end]]:ml-0 [&_[data-slot=section-header]]:flex [&_[data-slot=section-page]]:ml-auto [&_[data-slot=section-page]]:flex"
    >
      <SectionHeader
        id="sg-section-header-compact"
        class="w-full"
        title="Strength"
        heading-id="sg-section-header-compact-title"
      >
        <template #start>
          <div class="-my-2.5 flex flex-none items-center">
            <IconButton
              label="Menu"
              aria-haspopup="dialog"
              aria-expanded="false"
              aria-keyshortcuts="M"
              :class="SHORT"
              ><Menu
            /></IconButton>
          </div>
        </template>
        <template #name>
          <TitleField v-model="named" label="Tracker name, Strength" />
        </template>
        <template #title>
          <div class="-my-2.5 ml-2 flex-none">
            <Stepper
              v-model="perDay"
              label="Exercises a day"
              lower-label="Fewer exercises a day"
              raise-label="More exercises a day"
              :min="1"
              :max="8"
              hide-label
              suffix="per day"
            />
          </div>
        </template>
        <template #page>
          <button
            type="button"
            aria-label="Week 52: week and actions"
            aria-expanded="false"
            class="title-1 -my-2.5 inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-md px-2 text-(length:--fs-section) leading-tight whitespace-nowrap text-ink tabular-nums hover:bg-tile"
          >
            Week 52<ChevronDown
              :stroke-width="1.5"
              aria-hidden="true"
              class="size-5 flex-none text-ink-secondary"
            />
          </button>
        </template>
        <template #end>
          <div class="-my-2.5 flex flex-none items-center">
            <IconButton
              label="Save, leave Edit plan"
              variant="save"
              size="week"
              aria-keyshortcuts="E"
              ><Check
            /></IconButton>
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

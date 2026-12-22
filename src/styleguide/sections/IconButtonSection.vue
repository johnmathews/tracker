<script setup lang="ts">
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Menu,
  Minus,
  Plus,
  SlidersHorizontal,
  X,
} from '@lucide/vue'
import { IconButton } from '@/components/ui/icon-button'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'
</script>

<!-- The card's rows (components/IconButton/preview.html), in its labels and icons. -->
<template>
  <div class="flex flex-col gap-8">
    <ExampleGroup title="Quiet">
      <StateExample state="Default">
        <IconButton id="sg-icon-button-quiet-default" label="Previous week">
          <ChevronLeft />
        </IconButton>
      </StateExample>
      <StateExample state="Focus (Tab to it)">
        <IconButton id="sg-icon-button-quiet-focus" label="Settings" aria-expanded="false">
          <SlidersHorizontal />
        </IconButton>
      </StateExample>
      <StateExample state="Open">
        <IconButton id="sg-icon-button-quiet-open" label="Settings" aria-expanded="true">
          <SlidersHorizontal />
        </IconButton>
      </StateExample>
      <StateExample state="Disabled">
        <IconButton id="sg-icon-button-quiet-disabled" label="Next week" disabled>
          <ChevronRight />
        </IconButton>
      </StateExample>
    </ExampleGroup>
    <!-- The week's size (K305, size="week"): Menu at the band's start, at the start of Edit
         plan's line and of a short screen's title lines (K369, K374), the Sidebar's Close (K372),
         and the way back on a page (K311): 30px icons in 48px targets on a laptop (26px in 44px
         on a phone or a short screen), in ink-secondary, ink on hover. A toggle (aria-pressed)
         draws the same pressed (K315); none in the app is one since K373. -->
    <ExampleGroup title="The week's size">
      <StateExample state="Menu">
        <IconButton
          id="sg-icon-button-week-menu"
          label="Menu"
          size="week"
          aria-haspopup="dialog"
          aria-expanded="false"
          aria-keyshortcuts="M"
          class="text-ink-secondary hover:text-ink"
        >
          <Menu />
        </IconButton>
      </StateExample>
      <StateExample state="The Sidebar's Close">
        <IconButton
          id="sg-icon-button-week-close"
          label="Close the menu"
          size="week"
          class="text-ink-secondary hover:text-ink"
        >
          <X />
        </IconButton>
      </StateExample>
      <StateExample state="A toggle, off and pressed alike">
        <IconButton
          id="sg-icon-button-toggle-off"
          label="Menu"
          size="week"
          aria-pressed="true"
          class="text-ink-secondary hover:text-ink"
        >
          <Menu />
        </IconButton>
      </StateExample>
    </ExampleGroup>
    <!-- A link in the same look (`href`): the way back on a page (K311), at the week's size in
         ink-secondary, ink on hover. -->
    <ExampleGroup title="Link, the week's size">
      <StateExample state="Default">
        <IconButton
          id="sg-icon-button-link-default"
          href="#sg-icon-button"
          label="Back to the week"
          size="week"
          class="text-ink-secondary hover:text-ink"
        >
          <ArrowLeft />
        </IconButton>
      </StateExample>
      <StateExample state="Focus (Tab to it)">
        <IconButton
          id="sg-icon-button-link-focus"
          href="#sg-icon-button"
          label="Back to the week"
          size="week"
          class="text-ink-secondary hover:text-ink"
        >
          <ArrowLeft />
        </IconButton>
      </StateExample>
    </ExampleGroup>
    <!-- Named (K336): with Settings › Labs' Names under the icons on, Menu, Save and the
         Sidebar's Close show their words under the icon, as a BarAction's tile. -->
    <ExampleGroup title="Named, the week's size (Names under the icons)">
      <IconButton
        id="sg-icon-button-named-menu"
        label="Menu"
        size="week"
        name="Menu"
        aria-haspopup="dialog"
        aria-expanded="false"
        class="text-ink-secondary hover:text-ink"
      >
        <Menu />
      </IconButton>
      <IconButton
        label="Close the menu"
        size="week"
        name="Close"
        class="text-ink-secondary hover:text-ink"
      >
        <X />
      </IconButton>
    </ExampleGroup>
    <ExampleGroup title="Outlined">
      <StateExample state="Default">
        <IconButton
          id="sg-icon-button-outlined-default"
          variant="outlined"
          label="Fewer exercises a day"
        >
          <Minus />
        </IconButton>
      </StateExample>
      <StateExample state="Focus (Tab to it)">
        <IconButton id="sg-icon-button-outlined-focus" variant="outlined" label="Close">
          <X />
        </IconButton>
      </StateExample>
      <StateExample state="Disabled">
        <IconButton
          id="sg-icon-button-outlined-disabled"
          variant="outlined"
          label="More exercises a day"
          disabled
        >
          <Plus />
        </IconButton>
      </StateExample>
    </ExampleGroup>
    <ExampleGroup
      title="Save (K371, K374, K377): the end of Edit plan's line on a phone, a pale green"
    >
      <StateExample state="At the week's size">
        <IconButton
          id="sg-icon-button-done"
          variant="save"
          size="week"
          label="Save, leave Edit plan"
          ><Check
        /></IconButton>
      </StateExample>
      <StateExample state="Named (Names under the icons)">
        <IconButton
          id="sg-icon-button-done-named"
          variant="save"
          size="week"
          name="Save"
          label="Save, leave Edit plan"
          ><Check
        /></IconButton>
      </StateExample>
    </ExampleGroup>
  </div>
</template>

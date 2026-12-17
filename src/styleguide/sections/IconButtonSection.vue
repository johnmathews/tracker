<script setup lang="ts">
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Settings,
  SquarePen,
  TrendingUp,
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
          <Settings />
        </IconButton>
      </StateExample>
      <StateExample state="Open">
        <IconButton id="sg-icon-button-quiet-open" label="Settings" aria-expanded="true">
          <Settings />
        </IconButton>
      </StateExample>
      <StateExample state="Disabled">
        <IconButton id="sg-icon-button-quiet-disabled" label="Next week" disabled>
          <ChevronRight />
        </IconButton>
      </StateExample>
    </ExampleGroup>
    <!-- The week's size (W7, Q2 A, size="week"): the band's icons, Edit plan's bar and a
         tracker's title line, 30px icons in 48px targets on a laptop (26px in 44px on a phone or a
         short screen), in ink-secondary, ink on hover. A toggle (aria-pressed): the edit toggle
         by the week (1A), drawn the same pressed in Edit plan, where only a screen reader hears it
         is (K315). -->
    <ExampleGroup title="Toggle, the week's size">
      <StateExample state="Off, and pressed alike">
        <IconButton
          id="sg-icon-button-toggle-off"
          label="Edit plan"
          size="week"
          aria-pressed="false"
          class="text-ink-secondary hover:text-ink"
        >
          <SquarePen />
        </IconButton>
      </StateExample>
      <StateExample state="Beside it, Add, a button">
        <IconButton
          id="sg-icon-button-week-add"
          label="Add exercise to Strength"
          size="week"
          class="text-ink-secondary hover:text-ink"
        >
          <Plus />
        </IconButton>
      </StateExample>
    </ExampleGroup>
    <!-- A link in the same look (`href`): the week band's Work (W2), alone at its right end (W7),
         at the week's size in ink-secondary, ink on hover. -->
    <ExampleGroup title="Link, the week's size">
      <StateExample state="Default">
        <IconButton
          id="sg-icon-button-link-default"
          href="#sg-icon-button"
          label="Work for Strength"
          size="week"
          class="text-ink-secondary hover:text-ink"
        >
          <TrendingUp />
        </IconButton>
      </StateExample>
      <StateExample state="Focus (Tab to it)">
        <IconButton
          id="sg-icon-button-link-focus"
          href="#sg-icon-button"
          label="Work for Cardio"
          size="week"
          class="text-ink-secondary hover:text-ink"
        >
          <TrendingUp />
        </IconButton>
      </StateExample>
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
  </div>
</template>

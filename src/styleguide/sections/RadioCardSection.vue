<script setup lang="ts">
import { ref } from 'vue'
import { DayMarkDrawing } from '@/components/ui/day-mark'
import {
  RadioCard,
  RadioCardRecommendedSwatch,
  RadioCardSwatch,
  RadioCardTodaySwatch,
} from '@/components/ui/radio-card'
import { MARK_KINDS, type MarkSet } from '@/lib/storage'
import type { RecommendedColour, RestColour, TodayBorder } from '@/lib/accountSettings'
import { PRESS_ANIMATION_CHOICES, PRESS_ANIMATION_NAMES } from '@/lib/pressAnimation'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

// The app's Marks setting (SettingsPage.vue), in its copy.
const MARKS = [
  { value: 'squiggles', label: 'Squiggles' },
  { value: 'ticks', label: 'Ticks' },
  { value: 'stamped-ticks', label: 'Stamped ticks' },
  { value: 'faces', label: 'Faces' },
  { value: 'stamped-faces', label: 'Stamped faces' },
]

// The connect screen's access (ConnectPage.vue), in its copy.
const ACCESS = [
  { value: 'read', label: 'Read only', hint: 'See your plans, marks and notes.' },
  { value: 'write', label: 'Read and change', hint: 'Also mark days, and add and edit items.' },
]

// Settings' Press animation (K205): short rows in columns.
const ANIMATIONS = PRESS_ANIMATION_CHOICES.map((a) => ({
  value: a,
  label: PRESS_ANIMATION_NAMES[a],
}))

// Settings' Rest day colour (K218): short rows in columns, each ending in its colour's swatch.
const COLOURS = [
  { value: 'green', label: 'Green' },
  { value: 'blue', label: 'Blue' },
  { value: 'violet', label: 'Violet' },
  { value: 'sand', label: 'Sand' },
]

// Settings › Labs › Today's highlight (K363): None, then the five colours, each ending in its
// swatch, "Sat" filled with the colour as today's name is, with no line.
const BORDERS = [
  { value: 'none', label: 'None' },
  { value: 'orange', label: 'Orange' },
  { value: 'pale-red', label: 'Pale red' },
  { value: 'ink', label: 'Ink' },
  { value: 'violet', label: 'Violet' },
  { value: 'sand', label: 'Sand' },
]

const chosen = ref('ticks')
const border = ref('orange')
const RECOMMENDED = [
  { value: 'none', label: 'None' },
  { value: 'violet', label: 'Violet' },
  { value: 'orange', label: 'Orange' },
  { value: 'amber', label: 'Amber' },
  { value: 'ink', label: 'Ink' },
  { value: 'blue', label: 'Blue' },
  { value: 'dark-green', label: 'Dark green' },
  { value: 'light-green', label: 'Light green' },
]
const recommended = ref('violet')
const colour = ref('green')
const animation = ref('pop')
const focus = ref('squiggles')
const access = ref('read')
</script>

<!-- The card's states (components/RadioCard/preview.html). Hover any unchosen row for the tile;
     Tab reaches the chosen row, and the arrow keys move between rows and choose them. -->
<template>
  <ExampleGroup>
    <StateExample state="Marks in Settings: Ticks chosen">
      <RadioCard id="sg-radio-card-marks" v-model="chosen" label="Marks" :options="MARKS">
        <template #picture="{ option }">
          <span v-for="kind in MARK_KINDS" :key="kind" class="grid size-16 place-items-center">
            <DayMarkDrawing :mark="kind" :set="option.value as MarkSet" />
          </span>
        </template>
      </RadioCard>
    </StateExample>
    <StateExample state="Without pictures; focus (Tab to it)">
      <RadioCard
        id="sg-radio-card-focus"
        v-model="focus"
        label="Marks"
        :options="MARKS.slice(0, 3)"
      />
    </StateExample>
    <StateExample state="With a line each: an app’s access on the connect screen">
      <RadioCard
        id="sg-radio-card-access"
        v-model="access"
        label="What Claude can do"
        :options="ACCESS"
        class="max-w-sm"
      />
    </StateExample>
    <StateExample state="Short rows in columns: Press animation in Settings (K205)">
      <RadioCard
        id="sg-radio-card-columns"
        v-model="animation"
        label="Press animation"
        :options="ANIMATIONS"
        columns
        class="max-w-xl"
      />
    </StateExample>
    <StateExample state="A swatch in columns: Rest day colour in Settings, Green chosen (K218)">
      <RadioCard
        id="sg-radio-card-swatches"
        v-model="colour"
        label="Rest day colour"
        :options="COLOURS"
        columns
        class="max-w-xl"
      >
        <template #picture="{ option }">
          <RadioCardSwatch :colour="option.value as RestColour" />
        </template>
      </RadioCard>
    </StateExample>
    <StateExample
      state="A today swatch in columns: Today’s highlight in Labs, Orange chosen, each swatch filled with its colour (K363)"
    >
      <RadioCard
        id="sg-radio-card-today"
        v-model="border"
        label="Today’s highlight"
        :options="BORDERS"
        columns
        class="max-w-xl"
      >
        <template #picture="{ option }">
          <RadioCardTodaySwatch
            v-if="option.value !== 'none'"
            :colour="option.value as Exclude<TodayBorder, 'none'>"
          />
        </template>
      </RadioCard>
    </StateExample>
    <StateExample
      state="A recommended swatch in columns: Recommended days in Labs, Violet chosen, each swatch an empty box in its colour (K416)"
    >
      <RadioCard
        id="sg-radio-card-recommended"
        v-model="recommended"
        label="Recommended days"
        :options="RECOMMENDED"
        columns
        class="max-w-xl"
      >
        <template #picture="{ option }">
          <RadioCardRecommendedSwatch
            v-if="option.value !== 'none'"
            :colour="option.value as Exclude<RecommendedColour, 'none'>"
          />
        </template>
      </RadioCard>
    </StateExample>
  </ExampleGroup>
</template>

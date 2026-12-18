<script setup lang="ts">
import { ref } from 'vue'
import type { Day } from '@/stores/planner'
import { DAY_NAMES, addDays, dateKey, fullDate } from '@/lib/dates'
import type { Tracked } from '@/lib/tracker'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { RowGrip, GRIP_HELP, TILE_GRIP_HELP } from '@/components/ui/row-grip'
import { H2 } from '@/lib/itemPage'
import TrackerGrid from '@/components/TrackerGrid.vue'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

// The card's week (components/RowGrip/preview.html): Monday 19 October.
const MONDAY = new Date(2026, 9, 19)
const days: Day[] = DAY_NAMES.map((name, i) => {
  const d = addDays(MONDAY, i)
  return {
    name,
    date: String(d.getDate()),
    full: fullDate(d),
    key: dateKey(d),
    week: dateKey(MONDAY),
    index: i,
    shade: false,
    isToday: false,
    isFuture: false,
  }
})

/** Edit plan's rows: drag one by its grip, or Space, ↑ and ↓, Space. Nothing is saved. */
const rows = ref<Tracked[]>([
  { id: 'pu', name: 'Push-ups', target: 3 },
  { id: 'sq', name: 'Squats', target: 3 },
  { id: 'be', name: 'Back extensions', target: 3 },
])
const said = ref('')
const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
</script>

<!-- The card's states (components/RowGrip/preview.html), a tile's grip (K334), then a live Edit
     plan grid. -->
<template>
  <div class="flex flex-col gap-8">
    <p id="sg-row-grip-help" hidden>{{ GRIP_HELP }}</p>
    <p id="sg-tile-grip-help" hidden>{{ TILE_GRIP_HELP }}</p>
    <ExampleGroup title="The grip">
      <StateExample state="Default">
        <RowGrip
          id="sg-row-grip-default"
          row="i:pu"
          label="Move Push-ups"
          help="sg-row-grip-help"
        />
      </StateExample>
      <StateExample state="Focus (Tab to it)">
        <RowGrip id="sg-row-grip-focus" row="i:sq" label="Move Squats" help="sg-row-grip-help" />
      </StateExample>
      <StateExample state="Carried (Space)">
        <RowGrip
          id="sg-row-grip-carried"
          row="i:be"
          label="Move Back extensions"
          help="sg-row-grip-help"
          carried
        />
      </StateExample>
    </ExampleGroup>
    <ExampleGroup title="A tile's grip, arranging an activity's page (K334)">
      <StateExample state="On a section's heading line">
        <div class="flex w-64 items-center gap-2 rounded-lg bg-tile p-3">
          <RowGrip
            id="sg-tile-grip-default"
            row="notes"
            label="Move Notes"
            help="sg-tile-grip-help"
            tile
          />
          <h2 :class="H2" class="min-w-0 flex-1">Notes</h2>
        </div>
      </StateExample>
      <StateExample state="Carried (Space)">
        <div class="flex w-64 items-center gap-2 rounded-lg bg-tile p-3">
          <RowGrip
            id="sg-tile-grip-carried"
            row="details"
            label="Move Details"
            help="sg-tile-grip-help"
            tile
            carried
          />
          <h2 :class="H2" class="min-w-0 flex-1">Details</h2>
        </div>
      </StateExample>
    </ExampleGroup>
    <ExampleGroup title="In Edit plan">
      <StateExample
        state="Drag a row by its grip, or Tab to it and press Space, ↑ or ↓, then Space. Escape puts it back. Nothing is saved."
        class="w-full"
      >
        <div id="sg-row-grip-edit-plan" class="w-full pl-12">
          <TrackerGrid
            section="exercise"
            label="Exercise"
            table-label="Exercises, week of 19 October, Edit plan"
            :items="rows"
            :days="days"
            :marks-for="() => days.map(() => null)"
            :reduced="reduced"
            arrange
            @arrange="(next) => (rows = next)"
            @announce="(text) => (said = text)"
          />
          <p class="caption mt-2 text-ink-secondary" aria-live="polite">{{ said }}</p>
        </div>
      </StateExample>
    </ExampleGroup>
  </div>
</template>

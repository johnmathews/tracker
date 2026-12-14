<script setup lang="ts">
import { ref } from 'vue'
import type { Day } from '@/stores/planner'
import type { Mark } from '@/lib/storage'
import { DAY_NAMES, addDays, dateKey, fullDate } from '@/lib/dates'
import type { Tracked } from '@/lib/tracker'
import { useMediaQuery } from '@/composables/useMediaQuery'
import TrackerGrid from '@/components/TrackerGrid.vue'
import { renameGroup } from '@/lib/rowOrder'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

// The card's week (components/GroupRow/preview.html): Monday 19 October.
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

/** Push Ups and Hangs as groups, with Deep Squats on its own. Press a group to open it. */
const rows = ref<Tracked[]>([
  { id: 'pu', name: 'Push Ups', target: 3, group: 'Push Ups' } as Tracked,
  { id: 'sw', name: 'Sideways', target: 2, group: 'Push Ups' } as Tracked,
  { id: 'li', name: 'Lizard', target: 2, group: 'Push Ups' } as Tracked,
  { id: 'dh', name: 'Dead hang', target: 3, group: 'Hangs' } as Tracked,
  { id: 'ah', name: 'Active hang', target: 3, group: 'Hangs' } as Tracked,
  { id: 'ds', name: 'Deep Squats', target: 3 },
])
const _ = null
const MARKS: Record<string, (Mark | null)[]> = {
  pu: ['great-solid', _, 'great-solid', _, _, _, _],
  sw: ['partial-solid', _, _, _, _, _, _],
  li: [_, 'missed-solid', 'partial-solid', _, _, _, _],
  dh: ['great-solid', _, 'partial-solid', _, _, _, _],
  ah: ['great', 'missed', _, _, _, _, _],
}
const COUNTS: Record<string, number[]> = {
  pu: [3, 0, 3, 0, 0, 0, 0],
  sw: [1, 0, 0, 0, 0, 0, 0],
  li: [0, 1, 2, 0, 0, 0, 0],
  dh: [2, 0, 1, 0, 0, 0, 0],
}
const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')

/** Edit plan's rows (K282): a group's name is its field; a new name renames it here, unsaved. */
const editRows = ref<Tracked[]>(rows.value.map((it) => ({ ...it })))
function rename(key: string, name: string): void {
  editRows.value = renameGroup(editRows.value, key, name)
}
function arrange(next: Tracked[]): void {
  editRows.value = next
}
</script>

<!-- The card's rows (components/GroupRow/preview.html), live: a press opens a group or folds it,
     and stays as left on this device. In Edit plan's rows a group's name is its field (K282), and
     the grips move rows. Nothing is marked or saved. -->
<template>
  <ExampleGroup title="In the week">
    <StateExample
      state="Folded: one box a day, the sets added up, in the best mark’s pen. Press to open."
      class="w-full"
    >
      <div id="sg-group-row-week" class="w-full">
        <TrackerGrid
          section="sg-group-row"
          label="Exercise"
          table-label="Strength, week of 19 October"
          :items="rows"
          :days="days"
          :marks-for="(id) => MARKS[id] ?? days.map(() => null)"
          :counts-for="(id) => COUNTS[id] ?? days.map(() => 0)"
          :reduced="reduced"
          groups
        />
      </div>
    </StateExample>
    <StateExample
      state="Renaming in Edit plan: click a group’s name and type; Enter or a click away renames it, Escape puts it back. Drop a row onto another’s middle and the new group’s name opens selected."
      class="w-full"
    >
      <div id="sg-group-row-edit" class="w-full pl-12">
        <TrackerGrid
          section="sg-group-row-edit"
          label="Exercise"
          table-label="Strength in Edit plan, week of 19 October"
          :items="editRows"
          :days="days"
          :marks-for="(id) => MARKS[id] ?? days.map(() => null)"
          :counts-for="(id) => COUNTS[id] ?? days.map(() => 0)"
          :reduced="reduced"
          groups
          arrange
          @rename-group="rename"
          @arrange="arrange"
        />
      </div>
    </StateExample>
  </ExampleGroup>
</template>

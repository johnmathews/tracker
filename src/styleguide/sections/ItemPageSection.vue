<script setup lang="ts">
import { computed, ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { firstTrackers } from '@/lib/trackers'
import type { Mark } from '@/lib/storage'
import { useDetailsStore } from '@/stores/details'
import ItemPage from '@/components/ItemPage.vue'
import NewItemPage from '@/components/NewItemPage.vue'
import { SegmentedControl } from '@/components/ui/segmented-control'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

// The style guide has no store of its own: these pages read a store set up here, with the card's
// items (components/ItemPage/preview.html). Today is Wednesday 28 October; nothing is saved.
setActivePinia(createPinia())
const planner = usePlannerStore()
const trackers = useTrackersStore()
const details = useDetailsStore()
planner.now = new Date(2026, 9, 28, 12)
const G: Mark = 'great'
const P: Mark = 'partial'
const X: Mark = 'missed'
const _ = null
const KS = { id: 'ks', name: 'Kettlebell swings', sets: 3, reps: 15, weight: 16, perSide: false }
const PU = { id: 'pu', name: 'Push-ups', sets: 3, reps: 12, perSide: false, target: 4 }
const exercisePlans = {
  '2026-09-07': [{ ...KS, target: 3 }, PU],
  '2026-09-21': [PU],
  '2026-09-28': [
    { ...KS, target: 3 },
    PU,
    { id: 'tg', name: 'Turkish get-ups', reps: 3, perSide: true, target: 2 },
  ],
  // A run (K239): Measure's Run greys out Sets, Reps and Sides, and keeps Weight and Times a week.
  '2026-10-12': [
    { ...KS, target: 3 },
    PU,
    { id: 'pr', name: 'Park run', measure: 'run', reps: 0, target: 2 },
  ],
}
const exerciseLog = {
  '2026-10-26': { ks: [G, _, G, _, _, _, _] },
  '2026-10-19': { ks: [G, _, P, _, G, _, _] },
  '2026-10-12': { ks: [_, G, _, _, G, _, G] },
  '2026-10-05': { ks: [G, _, _, X, _, _, _] },
  '2026-09-28': { ks: [_, G, _, G, _, G, _], tg: [G, _, _, G, _, _, _] },
  '2026-09-14': { ks: [G, _, G, _, _, G, _] },
  '2026-09-07': { ks: [_, P, _, _, G, _, _] },
}
const cardioPlans = {
  '2026-10-19': [
    { id: 'ru', name: 'Running', duration: 1800, distance: 5, target: 3 },
    { id: 'cy', name: 'Cycling', duration: 2700, target: 2 },
  ],
}
const cardioLog = {
  '2026-10-26': { ru: [G, _, P, _, _, _, _] },
  '2026-10-19': { ru: [G, _, G, _, X, _, G] },
}
const dietPlans = {
  '2026-10-12': [
    { id: 'nuts', name: 'Nuts', target: 5 },
    { id: 'fish', name: 'Fish', target: 2 },
  ],
}
const dietLog = {
  '2026-10-26': { nuts: [G, G, _, _, _, _, _] },
  '2026-10-19': { nuts: [G, G, G, G, G, _, _] },
}
trackers.adopt(firstTrackers(null), {
  exercise: { plans: exercisePlans, log: exerciseLog },
  cardio: { plans: cardioPlans, log: cardioLog },
  diet: { plans: dietPlans, log: dietLog },
})
// Each item's details from its tracker's first week, so every week shows them (D3).
details.adopt({
  exercise: {
    ks: {
      '2026-09-07': {
        notes:
          '**Hinge, don’t squat.** The hips drive the bell. The arms only guide it.\n\n- Brace before each swing\n- The bell stops at chest height, no higher\n- Breathe out hard at the top\n\nMove to 20 kg once all three sets feel easy. [Form video](https://youtube.com/watch?v=swing-form)',
        fields: {
          equipment: '16 kg kettlebell',
          works: 'Glutes, hamstrings, grip',
          link: 'https://youtube.com/watch?v=swing-form',
        },
      },
    },
  },
  cardio: { ru: { '2026-10-19': { fields: { route: 'Round the park, twice' } } } },
  diet: { nuts: { '2026-10-12': { fields: { serving: 'A small handful' } } } },
})

const PAGES = [
  {
    id: 'sg-item-page-exercise-default',
    label: 'Exercise',
    state: 'An exercise with notes, opened from this week',
    section: 'exercise',
    item: 'ks',
  },
  {
    id: 'sg-item-page-cardio',
    label: 'Cardio',
    state: 'A cardio item with a time and a distance (K90)',
    section: 'cardio',
    item: 'ru',
  },
  {
    id: 'sg-item-page-food-no-notes',
    label: 'Food',
    state: 'A food with no notes',
    section: 'diet',
    item: 'nuts',
  },
  {
    id: 'sg-item-page-exercise-not-in-week',
    label: 'Not in the week',
    state: 'Not in this week’s plan: the closest plan, read-only',
    section: 'exercise',
    item: 'tg',
  },
  {
    id: 'sg-item-page-run',
    label: 'Run',
    state:
      'A run (K239): Sets, Reps and Sides greyed out in place, empty, at 40%; Weight and Times a week stay',
    section: 'exercise',
    item: 'pr',
  },
  {
    id: 'sg-item-page-new',
    label: 'New',
    state:
      'The new item page (K104): Notes open from the start, the short box, 3 lines, ready to type in (K237)',
    section: 'exercise',
    item: null,
  },
] as const
const OPTIONS = PAGES.map((p) => ({ value: p.id, label: p.label }))
// One page at a time: each repeats the same section names, which two pages on one screen would
// make ambiguous landmarks (axe's landmark-unique).
const showing = ref<string>(PAGES[0].id)
const page = computed(() => PAGES.find((p) => p.id === showing.value)!)
</script>

<!-- The app's own ItemPage, in a frame on the page's margins, for each state the card shows, one at
     a time, and the new item page (NewItemPage, K104). Notes, details, the plan, the name's pen
     (K121), Remove (K120) and Arrange sections (K66) work, in this page's store only; the new item
     page's Add adds to it too. -->
<template>
  <ExampleGroup>
    <SegmentedControl v-model="showing" label="Example" :options="OPTIONS" />
    <StateExample :state="page.state" class="w-full">
      <div :id="page.id" class="w-full rounded-lg border border-line px-(--screen-pad-x)">
        <NewItemPage v-if="page.item === null" :key="page.id" :section="page.section" example />
        <ItemPage v-else :key="page.id" :section="page.section" :item-id="page.item" example />
      </div>
    </StateExample>
  </ExampleGroup>
</template>

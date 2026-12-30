<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { usePlannerStore } from '@/stores/planner'
import { useProgrammesStore } from '@/stores/programmes'
import { useTrackersStore } from '@/stores/trackers'
import { firstTrackers } from '@/lib/trackers'
import type { Mark } from '@/lib/storage'
import {
  GROUP_LAYOUTS,
  SECTION_LOOKS,
  type GroupLayout,
  type SectionLook,
} from '@/lib/accountSettings'
import { useDetailsStore } from '@/stores/details'
import ItemPage from '@/components/ItemPage.vue'
import PlanFields from '@/components/PlanFields.vue'
import { useExerciseForm } from '@/composables/exerciseForm'
import { useCardioForm } from '@/composables/cardioForm'
import { useMeasureForm } from '@/composables/measureForm'
import { H2, SECTION } from '@/lib/itemPage'
import { Button } from '@/components/ui/button'
import { PageDialog } from '@/components/ui/dialog'
import { SegmentedControl } from '@/components/ui/segmented-control'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'
import { earlierRun, onPage } from './itemProgrammeExample'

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
    { id: 'water', name: 'Water', target: 7, measure: 'count' as const, perDay: 5, unit: 'cups' },
  ],
}
const dietLog = {
  '2026-10-26': { nuts: [G, G, _, _, _, _, _] },
  '2026-10-19': { nuts: [G, G, G, G, G, _, _] },
}
// A programme's activity (K505): the example run, its plan kept here, so a number typed saves and
// Undo takes it back (K506), as on the page.
const RUN = earlierRun()
const programmeTracker = {
  id: RUN.tracker,
  name: RUN.name,
  kind: 'strength' as const,
  position: 3,
  dailyTarget: null,
  startWeek: null,
  endWeek: null,
}
const programmes = useProgrammesStore()
programmes.byTracker = { [RUN.tracker]: RUN }
Object.assign(
  programmes,
  onPage(
    () => JSON.parse(JSON.stringify(programmes.byTracker[RUN.tracker])),
    (run) => (programmes.byTracker = { [run.tracker]: run }),
  ),
)
const rowPlans = Object.fromEntries(
  RUN.grid.weeks.flatMap((w) => {
    const values = w.cells.row?.values
    if (!values) return []
    const { sets, reps = 0, weight, target = 0 } = values
    const row = { id: 'row', name: 'Barbell row', perSide: false, sets, reps, weight, target }
    return [[w.monday, [row]]]
  }),
)
trackers.adopt([...firstTrackers(null), programmeTracker], {
  exercise: { plans: exercisePlans, log: exerciseLog },
  cardio: { plans: cardioPlans, log: cardioLog },
  diet: { plans: dietPlans, log: dietLog },
  [RUN.tracker]: { plans: rowPlans, log: {} },
})
trackers.setProgrammes([RUN.tracker])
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
    state:
      'An exercise with notes, opened from this week: Show in the week on the Notes heading’s line hides them from the week (K335)',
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
    id: 'sg-item-page-food-count',
    label: 'Count',
    state:
      'A food that is a count (K424): Measure, then its goal as a sentence to fill in, “5 cups a day, on 7 days a week” (K428). A unit of 3 says to enter a word',
    section: 'diet',
    item: 'water',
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
    id: 'sg-item-page-programme',
    label: 'Programme',
    state:
      'A programme’s activity (K505): the same page. A number saves as its box is left, with a line saying the weeks it made and Undo (K506); this week is a deload, so its sets and reps change this week only. Charts end the page (K507), and Pause and End are in the foot',
    section: RUN.tracker,
    item: 'row',
  },
  {
    id: 'sg-item-page-new',
    label: 'New',
    state:
      'A new item (K259, K260): the same page, empty, "Name" in the title; added once it has a name',
    section: 'exercise',
    item: null,
  },
] as const
const OPTIONS = PAGES.map((p) => ({ value: p.id, label: p.label }))
// One page at a time: each repeats the same section names, which two pages on one screen would
// make ambiguous landmarks (axe's landmark-unique).
const showing = ref<string>(PAGES[0].id)
const page = computed(() => PAGES.find((p) => p.id === showing.value)!)

// The three looks (K326), the account's Settings › Labs choice: set here on this page's store.
const LOOK_WORDS: Record<SectionLook, string> = {
  tiles: 'Tiles',
  dividers: 'Dividers',
  bands: 'Header bands',
}
const LOOK_OPTIONS = SECTION_LOOKS.map((value) => ({ value, label: LOOK_WORDS[value] }))
const look = computed({
  get: () => planner.sectionLook,
  set: (value: string) => planner.setSectionLook(value as SectionLook),
})
// Where the group shows (K407, K408), the account's Settings › Labs Activity group: in brackets
// after the name, or as a Group section, first in the right column.
const GROUP_WORDS: Record<GroupLayout, string> = { name: 'Name line', section: 'Section' }
const GROUP_OPTIONS = GROUP_LAYOUTS.map((value) => ({ value, label: GROUP_WORDS[value] }))
const groupLayout = computed({
  get: () => planner.groupLayout,
  set: (value: string) => planner.setGroupLayout(value as GroupLayout),
})
// The plan on a narrow page (K348, mockup 261219-phone-plan-fields, Q1 A): under 440px of the
// page's content its numbers are rows, each label beside a 96px box, the unit inside. Drawn here in
// a tile at a phone modal's content width (the screen less 16px a side), as ItemPage switches it
// there; folded, its controls are 36px with a 44px touch area too (K349), which a laptop doesn't
// show. Kettlebell halos as the mockup drew it, Cycling with no distance, a food, and a run.
const NARROW_KINDS = [
  { value: 'exercise', label: 'Exercise' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'food', label: 'Food' },
  { value: 'run', label: 'Run' },
] as const
const NARROW_WIDTHS = [
  { value: '358', label: 'Phone, 390' },
  { value: '288', label: 'Phone, 320' },
] as const
const narrowKind = ref<string>('exercise')
const narrowWidth = ref<string>('358')
const halos = useExerciseForm()
halos.sets.value = '3'
halos.reps.value = '10'
halos.onPerSide(true)
halos.onWeightMode(true)
halos.weight.value = '12'
const parkRun = useExerciseForm()
parkRun.onMeasure('run')
const cycling = useCardioForm()
cycling.minutes.value = '30'
// Water, a count of 5 cups a day (K424); its Measure switches here as on the page.
const water = useMeasureForm()
water.load({ id: 'water', name: 'Water', target: 7, measure: 'count', perDay: 5, unit: 'cups' })
const narrowTargets = reactive<Record<string, number>>({ exercise: 3, cardio: 2, food: 7, run: 2 })
const narrowPlan = computed(() => {
  const k = narrowKind.value
  return {
    kind: k === 'cardio' ? 'cardio' : k === 'food' ? 'food' : 'exercise',
    form: k === 'run' ? parkRun : halos,
  } as const
})
// The page in the compact modal (K330), as the week opens it on a laptop: the kind its title.
const modalOpen = ref(false)
const KINDS: Record<string, string> = {
  exercise: 'Exercise',
  cardio: 'Cardio',
  diet: 'Food',
  [RUN.tracker]: 'Exercise',
}
const modalTitle = computed(() => {
  const kind = KINDS[page.value.section]!
  return page.value.item ? kind : `New ${kind.toLowerCase()}`
})
</script>

<!-- The app's own ItemPage, in a frame on the page's margins, for each state the card shows, one at
     a time, a new item's included (K259), in each of the three looks (K326); Open in the modal
     shows it in the compact PageDialog, the name and Group in its head (K330). Under it, the plan on
     a narrow page (K348): its numbers as rows, in a tile at a phone modal's width. Notes, details, the plan, the name (K257), Remove (K120)
     and Options (K66) work, in this page's store only; naming the new item adds it there
     too. -->
<template>
  <ExampleGroup>
    <div class="flex flex-wrap items-end gap-x-8 gap-y-3">
      <SegmentedControl v-model="showing" label="Example" :options="OPTIONS" />
      <SegmentedControl
        id="sg-item-page-look"
        v-model="look"
        label="Sections look"
        :options="LOOK_OPTIONS"
      />
      <SegmentedControl
        id="sg-item-page-group"
        v-model="groupLayout"
        label="Activity group"
        :options="GROUP_OPTIONS"
      />
      <Button id="sg-item-page-modal-open" @click="modalOpen = true">Open in the modal</Button>
    </div>
    <StateExample :state="page.state" class="w-full">
      <div :id="page.id" class="w-full rounded-lg border border-line px-(--screen-pad-x)">
        <ItemPage
          :key="page.id"
          :section="page.section"
          :item-id="page.item ?? undefined"
          example
        />
      </div>
    </StateExample>
    <div class="flex flex-wrap items-end gap-x-8 gap-y-3">
      <SegmentedControl
        id="sg-item-page-narrow-kind"
        v-model="narrowKind"
        label="Narrow plan"
        :options="NARROW_KINDS"
      />
      <SegmentedControl
        id="sg-item-page-narrow-width"
        v-model="narrowWidth"
        label="Width"
        :options="NARROW_WIDTHS"
      />
    </div>
    <StateExample
      state="On a narrow page, under 440px of content (K348): the plan’s numbers are rows, each label beside a short box, its unit inside; In kg’s box keeps its line. A food’s goal is a sentence under its label (K428)"
      class="w-full"
    >
      <div
        id="sg-item-page-narrow"
        class="w-full"
        :style="{ maxWidth: `${narrowWidth}px` }"
        data-slot="item-page"
        data-section-look="tiles"
        :data-width="narrowWidth"
      >
        <!-- A div, not a section: the page above already has a "This week’s plan" landmark. -->
        <div :class="SECTION" data-slot="item-section">
          <h2 id="sg-item-page-narrow-h" :class="H2">This week’s plan</h2>
          <PlanFields
            :key="narrowKind"
            :kind="narrowPlan.kind"
            :form="narrowPlan.form"
            :cardio-form="cycling"
            :measure-form="water"
            :target="narrowTargets[narrowKind]!"
            :errors="{}"
            id-base="sg-item-page-narrow"
            narrow
            @update:target="(n: number) => (narrowTargets[narrowKind] = n)"
          />
        </div>
      </div>
    </StateExample>
    <PageDialog
      v-model:open="modalOpen"
      :title="modalTitle"
      kicker
      compact
      height="fit"
      :section-look="look as SectionLook"
    >
      <ItemPage
        :key="`modal-${page.id}`"
        :section="page.section"
        :item-id="page.item ?? undefined"
        example
      />
    </PageDialog>
  </ExampleGroup>
</template>

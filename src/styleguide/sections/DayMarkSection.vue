<script setup lang="ts">
import { reactive } from 'vue'
import { DayMark } from '@/components/ui/day-mark'
import { MARKS, MARK_KINDS, markDrawing, markKind, type Mark, type MarkSet } from '@/lib/storage'
import { EXERCISE_CYCLE, nextCount, nextMark, type CountedDay } from '@/lib/tracker'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

// Each specimen steps through the marks on a press, as the card's do.
const marks = reactive<Record<string, Mark | null>>({
  empty: null,
  great: 'great',
  partial: 'partial',
  missed: 'missed',
  today: null,
  todayGreat: 'great',
  todayPartial: 'partial',
  todayMissed: 'missed',
  note: 'great',
  focus: 'great',
})
// The four symbol sets (K20); the squiggles are the specimens above.
const SETS: [MarkSet, string][] = [
  ['ticks', 'Ticks'],
  ['stamped-ticks', 'Stamped ticks'],
  ['faces', 'Faces'],
  ['stamped-faces', 'Stamped faces'],
]
const KIND_NAMES = { great: 'great', partial: 'partial', missed: 'missed' }

function step(key: string): void {
  marks[key] = nextMark(marks[key] ?? null, EXERCISE_CYCLE)
}

// Counted sets (K198): an exercise with sets counts one a press, its mark the solid fill, amber
// below its sets and green at them, with the count on it, in every mark set.
const ALL_SETS: [MarkSet, string][] = [['squiggles', 'Squiggles'], ['filled', 'Filled in'], ...SETS]
const COUNTED: { state: string; mark: Mark; count: number; sets: number }[] = [
  { state: '1 of 2 sets', mark: 'partial-solid', count: 1, sets: 2 },
  { state: '2 of 2 sets', mark: 'great-solid', count: 2, sets: 2 },
  { state: '2 of 3 sets', mark: 'partial-solid', count: 2, sets: 3 },
]
/** A specimen that counts as the week does: empty → 1 → 2 → 3 → empty on three sets. */
const counting = reactive<CountedDay>({ mark: null, count: 0 })
function count(): void {
  Object.assign(counting, nextCount(counting, 3))
}
</script>

<!-- The card's states (components/DayMark/preview.html), in its copy. The band is the grid cell's,
     so the today specimens sit on a plain cell here (no band since K36). The note specimen is the design only: the
     app has no notes yet (K6) and never draws an empty corner. -->
<template>
  <div class="flex flex-col gap-8">
    <ExampleGroup title="The marks, on canvas">
      <StateExample state="Empty">
        <DayMark
          id="sg-day-mark-empty"
          name="Push-ups"
          date="Tuesday 20 October"
          :mark="marks.empty!"
          @toggle="step('empty')"
        />
      </StateExample>
      <StateExample state="Great">
        <DayMark
          id="sg-day-mark-great"
          name="Push-ups"
          date="Monday 19 October"
          :mark="marks.great!"
          @toggle="step('great')"
        />
      </StateExample>
      <StateExample state="Partial">
        <DayMark
          id="sg-day-mark-partial"
          name="Push-ups"
          date="Wednesday 21 October"
          :mark="marks.partial!"
          @toggle="step('partial')"
        />
      </StateExample>
      <StateExample state="Missed">
        <DayMark
          id="sg-day-mark-missed"
          name="Push-ups"
          date="Thursday 22 October"
          :mark="marks.missed!"
          @toggle="step('missed')"
        />
      </StateExample>
    </ExampleGroup>

    <ExampleGroup title="The three drawings, as presses choose them">
      <StateExample
        v-for="mark in MARKS"
        :key="mark"
        :state="`${markKind(mark)}, ${markDrawing(mark)}`"
      >
        <DayMark name="Push-ups" date="Tuesday 20 October" :mark="mark" @toggle="() => {}" />
      </StateExample>
    </ExampleGroup>

    <ExampleGroup title="The marks, on today’s band">
      <StateExample
        v-for="[key, state] in [
          ['today', 'Today, empty'],
          ['todayGreat', 'Today, great'],
          ['todayPartial', 'Today, partial'],
          ['todayMissed', 'Today, missed'],
        ]"
        :key="key"
        :state="state!"
      >
        <div>
          <DayMark
            :id="`sg-day-mark-${key}`"
            name="Squats"
            date="Thursday 22 October"
            today
            :mark="marks[key!] ?? null"
            @toggle="step(key!)"
          />
        </div>
      </StateExample>
      <StateExample state="Has a note">
        <div>
          <DayMark
            id="sg-day-mark-note"
            name="Squats"
            date="Thursday 22 October"
            today
            note
            :mark="marks.note!"
            @toggle="step('note')"
          />
        </div>
      </StateExample>
      <StateExample state="Keyboard focus (Tab to it)">
        <div>
          <DayMark
            id="sg-day-mark-focus"
            name="Pull-ups"
            date="Thursday 22 October"
            today
            :mark="marks.focus!"
            @toggle="step('focus')"
          />
        </div>
      </StateExample>
    </ExampleGroup>

    <ExampleGroup title="Counted sets: a press counts one (K198)">
      <StateExample state="Squats, 3 sets: press to count">
        <DayMark
          id="sg-day-mark-counting"
          name="Squats"
          date="Monday 19 October"
          :mark="counting.mark"
          :count="counting.count"
          :sets="3"
          @toggle="count"
        />
      </StateExample>
    </ExampleGroup>

    <ExampleGroup
      v-for="[set, title] in ALL_SETS"
      :key="`counted-${set}`"
      :title="`Counted sets: ${title}`"
    >
      <StateExample v-for="c in COUNTED" :key="c.state" :state="`${title}, ${c.state}`">
        <DayMark
          :id="`sg-day-mark-counted-${set}-${c.count}-of-${c.sets}`"
          name="Push-ups"
          date="Monday 19 October"
          :mark="c.mark"
          :count="c.count"
          :sets="c.sets"
          :set="set"
          @toggle="() => {}"
        />
      </StateExample>
    </ExampleGroup>

    <ExampleGroup v-for="[set, title] in SETS" :key="set" :title="`Mark set: ${title}`">
      <StateExample v-for="kind in MARK_KINDS" :key="kind" :state="`${title}, ${KIND_NAMES[kind]}`">
        <DayMark
          :id="`sg-day-mark-${set}-${kind}`"
          name="Squats"
          date="Monday 19 October"
          :mark="kind"
          :set="set"
          @toggle="() => {}"
        />
      </StateExample>
    </ExampleGroup>
  </div>
</template>

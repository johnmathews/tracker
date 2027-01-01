<script setup lang="ts">
import { reactive } from 'vue'
import { Chip } from '@/components/ui/chip'
import { DayMark } from '@/components/ui/day-mark'
import { MARKS, MARK_KINDS, markDrawing, markKind, type Mark, type MarkSet } from '@/lib/storage'
import {
  EXERCISE_CYCLE,
  LIGHT_CYCLE,
  YES_CYCLE,
  fewerCount,
  nextCount,
  nextMark,
  prevMark,
  type CountedDay,
  type Press,
} from '@/lib/tracker'
import {
  PRESS_ANIMATIONS,
  PRESS_ANIMATION_NAMES,
  type PressAnimationKind,
} from '@/lib/pressAnimation'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

// Each specimen steps through the marks on a press, as the card's do.
const marks = reactive<Record<string, Mark | null>>({
  empty: null,
  recommended: null,
  recommendedGreat: 'great',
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

/** A press, a long press or a triple press (K201): the next mark, the one before, or empty. */
function step(key: string, press: Press = 'add'): void {
  const mark = marks[key] ?? null
  marks[key] =
    press === 'add'
      ? nextMark(mark, EXERCISE_CYCLE)
      : press === 'back'
        ? prevMark(mark, EXERCISE_CYCLE)
        : null
}

// Counted sets (K198): an exercise with sets counts one a press, its mark the solid fill, amber
// below its sets and green at them, with the count on it, in every mark set.
const ALL_SETS: [MarkSet, string][] = [['squiggles', 'Squiggles'], ['filled', 'Filled in'], ...SETS]
const COUNTED: { state: string; mark: Mark; count: number; sets: number }[] = [
  { state: '1 of 2 sets', mark: 'partial-solid', count: 1, sets: 2 },
  { state: '2 of 2 sets', mark: 'great-solid', count: 2, sets: 2 },
  { state: '2 of 3 sets', mark: 'partial-solid', count: 2, sets: 3 },
  { state: '3 of 2 sets', mark: 'great-solid', count: 3, sets: 2 },
]
/**
 * A specimen that counts as the week does (K201): a press adds a set, past three too; a long press
 * takes one off; a triple press empties it.
 */
const counting = reactive<CountedDay>({ mark: null, count: 0 })
function count(press: Press): void {
  const next =
    press === 'add'
      ? nextCount(counting, 3)
      : press === 'back'
        ? fewerCount(counting, 3)
        : { mark: null, count: 0 }
  Object.assign(counting, next)
}
/**
 * A run's day (K240): its box counts days of recovery, empty, 0, 1, 2, 3, then empty again, every
 * number on the green fill. Each state is stored as the days plus one.
 */
const RECOVERY: { state: string; count: number }[] = [
  { state: 'Easy run, 0 days', count: 1 },
  { state: '1 day of recovery', count: 2 },
  { state: '2 days of recovery', count: 3 },
  { state: '3 days of recovery', count: 4 },
]
/** A run's specimen that counts as the week does: a press adds a day, and wraps to empty past 3. */
const recovering = reactive<CountedDay>({ mark: null, count: 0 })
function recover(press: Press): void {
  const next =
    press === 'add'
      ? nextCount(recovering, 1, true)
      : press === 'back'
        ? fewerCount(recovering, 1)
        : { mark: null, count: 0 }
  Object.assign(recovering, next)
}
/**
 * A food's or a habit's day (K424): yes or no, a traffic light, or a count, the same in every mark
 * set. The first of each presses as the week does.
 */
const logged = reactive<{ yes: Mark | null; light: Mark | null; count: CountedDay }>({
  yes: 'great-solid',
  light: 'great-solid',
  count: { mark: 'partial-solid', count: 3 },
})
function log(key: 'yes' | 'light', press: Press): void {
  const cycle = key === 'yes' ? YES_CYCLE : LIGHT_CYCLE
  logged[key] =
    press === 'add'
      ? nextMark(logged[key], cycle)
      : press === 'back'
        ? prevMark(logged[key], cycle)
        : null
}
function logCount(press: Press): void {
  logged.count =
    press === 'add'
      ? nextCount(logged.count, 5)
      : press === 'back'
        ? fewerCount(logged.count, 5)
        : { mark: null, count: 0 }
}
/** One counting specimen per press animation (K204): a press adds a set and plays it. */
const animated = reactive(
  Object.fromEntries(
    PRESS_ANIMATIONS.map((k) => [k, { mark: 'partial-solid', count: 1 }]),
  ) as Record<PressAnimationKind, CountedDay>,
)
function countAnimated(kind: PressAnimationKind, press: Press): void {
  const day = animated[kind]
  Object.assign(
    day,
    press === 'add'
      ? nextCount(day, 3)
      : press === 'back'
        ? fewerCount(day, 3)
        : { mark: null, count: 0 },
  )
}
/** Rows and days for the scribbles specimen (K203): each box turns and tilts by its seed. */
const SCRIBBLES: { day: string; date: string; mark: Mark; count: number }[] = [
  { day: '2026-10-19', date: 'Monday 19 October', mark: 'great-solid', count: 2 },
  { day: '2026-10-20', date: 'Tuesday 20 October', mark: 'partial-solid', count: 1 },
  { day: '2026-10-21', date: 'Wednesday 21 October', mark: 'great-solid', count: 3 },
  { day: '2026-10-22', date: 'Thursday 22 October', mark: 'great', count: 0 },
  { day: '2026-10-23', date: 'Friday 23 October', mark: 'partial-hatch', count: 0 },
]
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
          @toggle="(p: Press) => step('empty', p)"
        />
      </StateExample>
      <StateExample
        v-for="[key, state, date] in [
          [
            'recommended',
            'Empty, on a planned day (K415): its border is thicker folded',
            'Saturday 24',
          ],
          ['recommendedGreat', 'Great, on a planned day: it keeps the colour', 'Monday 19'],
        ]"
        :key="key"
        :state="state!"
      >
        <DayMark
          :id="`sg-day-mark-${key}`"
          data-recommended-colour="violet"
          name="Push-ups"
          :date="`${date} October`"
          :mark="marks[key!] ?? null"
          recommended
          @toggle="(p: Press) => step(key!, p)"
        />
      </StateExample>
      <StateExample state="Great">
        <DayMark
          id="sg-day-mark-great"
          name="Push-ups"
          date="Monday 19 October"
          :mark="marks.great!"
          @toggle="(p: Press) => step('great', p)"
        />
      </StateExample>
      <StateExample state="Partial">
        <DayMark
          id="sg-day-mark-partial"
          name="Push-ups"
          date="Wednesday 21 October"
          :mark="marks.partial!"
          @toggle="(p: Press) => step('partial', p)"
        />
      </StateExample>
      <StateExample state="Missed">
        <DayMark
          id="sg-day-mark-missed"
          name="Push-ups"
          date="Thursday 22 October"
          :mark="marks.missed!"
          @toggle="(p: Press) => step('missed', p)"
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
            @toggle="(p: Press) => step(key!, p)"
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
            @toggle="(p: Press) => step('note', p)"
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
            @toggle="(p: Press) => step('focus', p)"
          />
        </div>
      </StateExample>
    </ExampleGroup>

    <ExampleGroup title="Each box its own scribble (K203)">
      <StateExample
        v-for="s in SCRIBBLES"
        :key="s.day"
        :state="`${s.date}${s.count ? `, ${s.count} of 2 sets` : ''}`"
      >
        <DayMark
          :id="`sg-day-mark-scribble-${s.day}`"
          name="Push-ups"
          :date="s.date"
          :mark="s.mark"
          :count="s.count"
          :sets="s.count ? 2 : 0"
          :seed="`dp|${s.day}`"
          @toggle="() => {}"
        />
      </StateExample>
    </ExampleGroup>

    <ExampleGroup title="Counted sets: a press counts one (K198, K201)">
      <StateExample
        state="Squats, 3 sets: press to add, hold to take one off, press three times quickly to empty"
      >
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

    <ExampleGroup title="The count at the pill’s size (K342)">
      <StateExample
        state="Club swings, 3 sets: the chips beside the name and the count in the box, one size"
      >
        <div class="flex items-center gap-[calc(var(--u)*12)]">
          <span class="flex items-baseline gap-[calc(var(--u)*12)] whitespace-nowrap">
            <span class="text-(length:--name-text) leading-[1.2] font-semibold">Club swings</span>
            <Chip in-week class="text-(length:--detail-text)">3 × 12 each side</Chip>
            <Chip in-week class="text-(length:--detail-text)">5 kg</Chip>
          </span>
          <DayMark
            id="sg-day-mark-count-size"
            name="Club swings"
            date="Thursday 22 October"
            mark="partial-solid"
            :count="2"
            :sets="3"
            @toggle="() => {}"
          />
        </div>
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

    <ExampleGroup title="A run: days of recovery (K240)">
      <StateExample
        state="Run: press to add a day, past 3 back to empty; hold to take one off, press three times quickly to empty"
      >
        <DayMark
          id="sg-day-mark-recovery"
          name="Run"
          date="Monday 19 October"
          :mark="recovering.mark"
          :count="recovering.count"
          :sets="1"
          recovery
          @toggle="recover"
        />
      </StateExample>
      <StateExample v-for="r in RECOVERY" :key="r.count" :state="`Run, ${r.state}`">
        <DayMark
          :id="`sg-day-mark-recovery-${r.count - 1}`"
          name="Run"
          date="Monday 19 October"
          mark="great-solid"
          :count="r.count"
          :sets="1"
          recovery
          @toggle="() => {}"
        />
      </StateExample>
    </ExampleGroup>

    <ExampleGroup title="A food or a habit: yes or no, a traffic light, a count (K424)">
      <StateExample state="Yes or no: press for yes, no, then empty">
        <DayMark
          id="sg-day-mark-log-yes"
          name="Fish"
          date="Monday 19 October"
          :mark="logged.yes"
          measure="yes"
          @toggle="(p: Press) => log('yes', p)"
        />
      </StateExample>
      <StateExample state="No">
        <DayMark
          id="sg-day-mark-log-no"
          name="Fish"
          date="Tuesday 20 October"
          mark="missed-solid"
          measure="yes"
          @toggle="() => {}"
        />
      </StateExample>
      <StateExample state="Traffic light: press for good, in between, bad, then empty">
        <DayMark
          id="sg-day-mark-log-light"
          name="Vegetables"
          date="Monday 19 October"
          :mark="logged.light"
          measure="light"
          @toggle="(p: Press) => log('light', p)"
        />
      </StateExample>
      <StateExample state="In between">
        <DayMark
          id="sg-day-mark-log-between"
          name="Vegetables"
          date="Tuesday 20 October"
          mark="partial-solid"
          measure="light"
          @toggle="() => {}"
        />
      </StateExample>
      <StateExample state="Bad">
        <DayMark
          id="sg-day-mark-log-bad"
          name="Vegetables"
          date="Wednesday 21 October"
          mark="missed-solid"
          measure="light"
          @toggle="() => {}"
        />
      </StateExample>
      <StateExample state="Count, 5 cups a day: press to add one, hold to take one off">
        <DayMark
          id="sg-day-mark-log-count"
          name="Water"
          date="Monday 19 October"
          :mark="logged.count.mark"
          :count="logged.count.count"
          :sets="5"
          measure="count"
          unit="cups"
          @toggle="logCount"
        />
      </StateExample>
      <StateExample state="Count, at its target">
        <DayMark
          id="sg-day-mark-log-count-met"
          name="Water"
          date="Tuesday 20 October"
          mark="great-solid"
          :count="5"
          :sets="5"
          measure="count"
          unit="cups"
          @toggle="() => {}"
        />
      </StateExample>
    </ExampleGroup>

    <ExampleGroup title="Press animation (K204): press to add a set">
      <StateExample
        v-for="kind in PRESS_ANIMATIONS"
        :key="kind"
        :state="PRESS_ANIMATION_NAMES[kind]"
      >
        <DayMark
          :id="`sg-day-mark-animation-${kind}`"
          name="Push-ups"
          date="Monday 19 October"
          :mark="animated[kind].mark"
          :count="animated[kind].count"
          :sets="3"
          :animation="kind"
          @toggle="(p: Press) => countAnimated(kind, p)"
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

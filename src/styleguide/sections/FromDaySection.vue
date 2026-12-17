<script setup lang="ts">
import { computed, ref } from 'vue'
import { FromDay } from '@/components/ui/from-day'
import {
  changeSentence,
  fromDayLine,
  fromDayOptions,
  goalSentence,
  type DayPlan,
} from '@/lib/words'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

// The card's week: Monday 14 December 2026, today Wednesday 16 (day 2); last week from 7 December.
const MON = new Date(2026, 11, 14)
const LAST_MON = new Date(2026, 11, 7)
const TODAY = 2

const thisWeek = ref(TODAY)
const picked = ref(1)
const lastWeek = ref(0)
const changed = ref(TODAY)

/** Push Ups, 2 × 12 three times a week, then 15 reps five times a week from today. */
const PUSH: DayPlan[] = [0, 1, 2, 3, 4, 5, 6].map((d) =>
  d < TODAY ? { sets: 2, reps: 12, target: 3 } : { sets: 2, reps: 15, target: 5 },
)
const sentence = computed(() => changeSentence(PUSH, MON, TODAY)!)
const goal = goalSentence(
  PUSH.map((p) => p.target as number),
  5,
)!
</script>

<!-- The card's states (components/FromDay/preview.html): this week, a day picked, another week,
     and the change in force in the line's place (K288) with the goal's line under it. Each Change
     day opens its panel; a pick closes it and the line names the day. -->
<template>
  <div class="flex flex-col gap-8">
    <ExampleGroup title="Which day a change counts from">
      <StateExample state="This week, today Wednesday">
        <FromDay
          id="sg-from-day-this-week"
          v-model="thisWeek"
          :words="fromDayLine(MON, thisWeek, TODAY)"
          :options="fromDayOptions(MON, TODAY)"
        />
      </StateExample>
      <StateExample state="A day picked">
        <FromDay
          id="sg-from-day-picked"
          v-model="picked"
          :words="fromDayLine(MON, picked, TODAY)"
          :options="fromDayOptions(MON, TODAY)"
        />
      </StateExample>
      <StateExample state="Another week: every day, Monday first">
        <FromDay
          id="sg-from-day-another-week"
          v-model="lastWeek"
          :words="fromDayLine(LAST_MON, lastWeek, null)"
          :options="fromDayOptions(LAST_MON, null)"
        />
      </StateExample>
    </ExampleGroup>
    <ExampleGroup title="A change in force (K288)">
      <StateExample state="The sentence in the line’s place, and a goal change’s line">
        <div class="flex flex-col gap-4">
          <FromDay
            id="sg-from-day-changed"
            v-model="changed"
            :words="sentence"
            :options="fromDayOptions(MON, TODAY)"
          />
          <p class="body max-w-[60ch] text-ink-secondary">
            <template v-for="(w, i) in goal" :key="i"
              ><strong v-if="w.strong" class="font-semibold text-ink">{{ w.text }}</strong
              ><template v-else>{{ w.text }}</template></template
            >
          </p>
        </div>
      </StateExample>
    </ExampleGroup>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { DaysField } from '@/components/ui/days-field'
import type { Weekday } from '@/lib/storage'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'
import LabelColumn from '../parts/LabelColumn.vue'

const beside = ref<readonly Weekday[]>(['wed', 'sat'])
const over = ref<readonly Weekday[]>(['mon', 'tue', 'wed', 'thu', 'fri', 'sat'])
const none = ref<readonly Weekday[]>([])
const hinted = ref<readonly Weekday[]>(['tue', 'thu', 'sat'])
const failed = ref<readonly Weekday[]>(['mon'])
</script>

<!-- The card's states (components/DaysField/preview.html). The ids sit on the field's wrapper; Tab
     enters the group on one day, and the arrow keys move between them. -->
<template>
  <ExampleGroup layout="grid">
    <StateExample state="Beside its label, on an activity’s page: Wednesday and Saturday">
      <LabelColumn>
        <DaysField id="sg-days-field-beside" v-model="beside" label="Recommended" />
      </LabelColumn>
    </StateExample>
    <StateExample state="More days than the goal, on an activity’s page">
      <LabelColumn>
        <DaysField
          id="sg-days-field-goal"
          v-model="over"
          label="Recommended"
          hint="Any 5 of these 6 days."
        />
      </LabelColumn>
    </StateExample>
    <StateExample state="A programme’s activity, in the order">
      <div class="w-full max-w-[28rem]">
        <DaysField
          id="sg-days-field-order"
          :model-value="['mon']"
          label="Recommended"
          hint="In the order: first session. This day, and any 1 other."
        />
      </div>
    </StateExample>
    <StateExample state="None chosen">
      <DaysField id="sg-days-field-none" v-model="none" label="Recommended" />
    </StateExample>
    <StateExample state="With its hint, in the programme builder">
      <DaysField
        id="sg-days-field-hint"
        v-model="hinted"
        label="Recommended days"
        hint="Their boxes are coloured in the week."
      />
    </StateExample>
    <StateExample state="Not saved">
      <DaysField
        id="sg-days-field-error"
        v-model="failed"
        label="Recommended"
        error="The notes and details are too long to save together. Shorten them."
      />
    </StateExample>
  </ExampleGroup>
</template>

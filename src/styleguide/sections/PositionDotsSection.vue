<script setup lang="ts">
import { ref } from 'vue'
import { PositionDots, type PositionDot } from '@/components/ui/position-dots'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

const items: PositionDot[] = [
  { id: 'today', label: 'Today' },
  { id: 'strength', label: 'Strength' },
  { id: 'cardio', label: 'Cardio' },
  { id: 'food', label: 'Food' },
]
const current = ref('strength')
</script>

<!-- The card's states (components/PositionDots/preview.html): press a dot, or Tab to it for its
     name. -->
<template>
  <ExampleGroup>
    <StateExample state="A row, with a mouse">
      <PositionDots
        label="Trackers"
        :items="items"
        :current="current"
        pressable
        @go="current = $event"
      />
    </StateExample>
    <StateExample state="A row, only showing the position">
      <PositionDots label="Trackers" :items="items" :current="current" />
    </StateExample>
    <StateExample state="A column, as in a phone’s margin">
      <PositionDots
        label="Trackers"
        :items="items"
        :current="current"
        direction="column"
        class="w-4"
      />
    </StateExample>
  </ExampleGroup>
</template>

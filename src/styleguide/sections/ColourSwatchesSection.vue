<script setup lang="ts">
import { ref } from 'vue'
import { ColourSwatches, type ColourOption } from '@/components/ui/colour-swatches'
import { TRACKER_COLOURS, trackerTint } from '@/lib/trackers'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

/** The trackers' colours (K434), as Customise trackers lists them. */
const options: ColourOption[] = [
  { value: 'none', label: 'None' },
  ...TRACKER_COLOURS.map((colour) => ({
    value: colour,
    label: colour[0]!.toUpperCase() + colour.slice(1),
    tint: trackerTint({ colour }),
  })),
]
const kettlebells = ref('teal')
const food = ref('none')
</script>

<!-- The card's states (components/ColourSwatches/preview.html): press a swatch, or Tab to the row
     and use the arrows. -->
<template>
  <ExampleGroup>
    <StateExample state="A colour chosen, in a dialog">
      <div class="rounded-lg border border-line bg-panel p-3">
        <ColourSwatches
          id="sg-colour-swatches-chosen"
          v-model="kettlebells"
          label="Colour for Kettlebells"
          :options="options"
        />
      </div>
    </StateExample>
    <StateExample state="None chosen, as every tracker starts" class="w-full">
      <ColourSwatches
        id="sg-colour-swatches-none"
        v-model="food"
        label="Colour for Food"
        :options="options"
      />
    </StateExample>
  </ExampleGroup>
</template>

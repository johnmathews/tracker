<script setup lang="ts">
import { createPinia, setActivePinia } from 'pinia'
import { firstTrackers } from '@/lib/trackers'
import { useTrackersStore } from '@/stores/trackers'
import CustomiseTrackersPage from '@/components/CustomiseTrackersPage.vue'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

// The style guide has no store of its own: the page reads one set up here, with an account's first
// three trackers, two with a colour. The grips and the swatches work; nothing is saved.
setActivePinia(createPinia())
const trackers = useTrackersStore()
trackers.adopt(firstTrackers(null), {})
trackers.setColour('exercise', 'violet')
trackers.setColour('cardio', 'orange')
</script>

<!-- The app's own Customise trackers (components/CustomiseTrackersPage/preview.html), in a frame on the
     page's margins. -->
<template>
  <ExampleGroup>
    <StateExample state="Three trackers, two with a colour" class="w-full">
      <div class="w-full rounded-lg border border-line px-(--screen-pad-x)">
        <CustomiseTrackersPage example />
      </div>
    </StateExample>
  </ExampleGroup>
</template>

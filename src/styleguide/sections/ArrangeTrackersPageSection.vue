<script setup lang="ts">
import { createPinia, setActivePinia } from 'pinia'
import { firstTrackers } from '@/lib/trackers'
import { useTrackersStore } from '@/stores/trackers'
import ArrangeTrackersPage from '@/components/ArrangeTrackersPage.vue'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

// The style guide has no store of its own: the page reads one set up here, with an account's first
// three trackers. The grips work; nothing is saved.
setActivePinia(createPinia())
useTrackersStore().adopt(firstTrackers(null), {})
</script>

<!-- The app's own Arrange trackers (components/ArrangeTrackersPage/preview.html), in a frame on the
     page's margins. -->
<template>
  <ExampleGroup>
    <StateExample state="Three trackers, the first one the app opens on" class="w-full">
      <div class="w-full rounded-lg border border-line px-(--screen-pad-x)">
        <ArrangeTrackersPage example />
      </div>
    </StateExample>
  </ExampleGroup>
</template>

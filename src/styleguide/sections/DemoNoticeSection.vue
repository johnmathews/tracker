<script setup lang="ts">
import { DemoNotice } from '@/components/ui/demo-notice'
import StateExample from '../parts/StateExample.vue'
</script>

<!-- The card's states (components/DemoNotice/preview.html), in its copy. In the app the line sits
     under the header on every page that shows the sync Banner, while a visitor demo is signed in
     (DemoStatus.vue), and Keep this account opens the keep dialog. -->
<template>
  <div class="flex max-w-180 flex-col gap-5">
    <StateExample state="Under the week’s title">
      <DemoNotice
        id="sg-demo-notice-default-tomorrow"
        class="w-full"
        when="tomorrow at 21:40"
        keep-id="sg-demo-notice-keep-tomorrow"
      />
    </StateExample>
    <StateExample state="Later the same day">
      <DemoNotice
        id="sg-demo-notice-default-today"
        class="w-full"
        when="today at 09:15"
        keep-id="sg-demo-notice-keep-today"
      />
    </StateExample>
  </div>
</template>

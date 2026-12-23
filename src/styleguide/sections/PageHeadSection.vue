<script setup lang="ts">
import { Menu, PanelLeft } from '@lucide/vue'
import { IconButton } from '@/components/ui/icon-button'
import { PageHead } from '@/components/ui/page-head'
import StateExample from '../parts/StateExample.vue'
</script>

<!-- The card's four heads (components/PageHead/preview.html): a page, one with a line under its
     title, one opened from Programmes, and a long name either side. The way back goes nowhere here. -->
<template>
  <div class="flex flex-col gap-8">
    <StateExample state="A page: Menu, the way back, the title">
      <PageHead
        id="sg-page-head-default"
        class="w-full"
        title="Ask"
        back="Strength & Mobility"
        href="#sg-page-head"
        @back.prevent
      >
        <template #menu
          ><IconButton label="Menu" size="week" class="text-ink-secondary hover:text-ink"
            ><Menu /></IconButton
        ></template>
      </PageHead>
    </StateExample>
    <StateExample state="With a line under its title, opened from Programmes">
      <PageHead
        id="sg-page-head-line"
        class="w-full"
        title="Beginner 5×5"
        back="Programmes"
        href="#sg-page-head"
        @back.prevent
      >
        <template #menu
          ><IconButton label="Menu" size="week" class="text-ink-secondary hover:text-ink"
            ><Menu /></IconButton
        ></template>
        <p class="body mt-1.5 text-ink-secondary">Programme. Week 3 of 8.</p>
      </PageHead>
    </StateExample>
    <StateExample state="A long name each side, and a control at the end">
      <PageHead
        id="sg-page-head-long"
        class="w-full"
        title="Couch to five kilometres, the slow way"
        back="Strength, mobility and a little bit of everything else"
        href="#sg-page-head"
        @back.prevent
      >
        <template #menu
          ><IconButton label="Menu" size="week" class="text-ink-secondary hover:text-ink"
            ><Menu /></IconButton
        ></template>
        <template #end
          ><IconButton label="Show history" size="week" class="text-ink-secondary hover:text-ink"
            ><PanelLeft /></IconButton
        ></template>
      </PageHead>
    </StateExample>
  </div>
</template>

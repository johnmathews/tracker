<script setup lang="ts">
import { ref } from 'vue'
import { TitleField } from '@/components/ui/title-field'
import { InlineMessage } from '@/components/ui/inline-message'
import { Chip } from '@/components/ui/chip'
import ExampleGroup from '../parts/ExampleGroup.vue'
import StateExample from '../parts/StateExample.vue'

const named = ref('Kettlebell swings')
const fresh = ref('')
const empty = ref('')
const TITLE = 'title-1 min-w-0 text-(length:--fs-title) leading-tight break-words text-ink'
</script>

<!-- The card's states (components/TitleField/preview.html), in its copy. Click the name to edit
     it where it stands; Tab to it for the keyboard's ring. -->
<template>
  <ExampleGroup>
    <StateExample state="Rest; hover shows the fill, a click puts the cursor in it" class="w-full">
      <div class="flex flex-wrap items-center gap-x-[calc(var(--u)*14)] gap-y-2">
        <p :class="TITLE"><TitleField id="sg-title-field-rest" v-model="named" /></p>
        <Chip class="text-(length:--set-label) leading-normal">3 × 15</Chip>
        <Chip class="text-(length:--set-label) leading-normal">16 kg</Chip>
      </div>
    </StateExample>
    <StateExample state="New page, empty (K258)" class="w-full">
      <p :class="TITLE">
        <TitleField id="sg-title-field-new" v-model="fresh" placeholder="Name" />
      </p>
    </StateExample>
    <StateExample state="Error" class="w-full">
      <div class="flex flex-col gap-2">
        <p :class="TITLE">
          <TitleField
            id="sg-title-field-error"
            v-model="empty"
            error
            describedby="sg-title-field-error-message"
          />
        </p>
        <InlineMessage id="sg-title-field-error-message" tone="error">Enter a name.</InlineMessage>
      </div>
    </StateExample>
  </ExampleGroup>
</template>

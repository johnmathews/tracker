<script setup lang="ts">
import { createPinia, setActivePinia } from 'pinia'
import OrderTab from '@/components/programmes/OrderTab.vue'
import { fillOrderExample, type OrderExampleState } from '../sections/orderExamples'

// The style guide has no stores of its own: each example has its own set, which the tab inside,
// set up right after this, reads.
const props = defineProps<{ state: OrderExampleState }>()
setActivePinia(createPinia())
fillOrderExample(props.state)
</script>

<!-- The Programmes page's Order tab in one state, at the page's sizes (`data-page-sizes`). -->
<template>
  <div class="w-full max-w-[960px]" data-page-sizes="tracker"><OrderTab /></div>
</template>

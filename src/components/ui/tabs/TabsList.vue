<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { TabsList, injectTabsRootContext } from 'reka-ui'
import { cn } from '@/lib/utils'
import { tabsListVariants } from '.'

// Upright or a row, as the Tabs around it says (K339).
const root = injectTabsRootContext()

const props = defineProps<{
  /** Classes for the bar: a page's own sizes (the gap between tabs). */
  class?: HTMLAttributes['class']
}>()

defineSlots<{
  /** The TabsTriggers, in order. */
  default: () => unknown
}>()
</script>

<!-- The bar: a role="tablist". Give it a name, the page's <h1> by aria-labelledby or an
     aria-label; it falls through to the list. Arrow keys, Home and End move between the tabs. -->
<template>
  <TabsList
    data-slot="tabs-list"
    :class="cn(tabsListVariants({ orientation: root.orientation.value }), props.class)"
  >
    <slot />
  </TabsList>
</template>

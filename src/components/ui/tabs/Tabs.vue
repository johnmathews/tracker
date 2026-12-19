<!-- eslint-disable vue/multi-word-component-names -- shadcn-vue's name; it lives in components/ui/ -->
<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { TabsRoot } from 'reka-ui'
import { cn } from '@/lib/utils'
import type { TabsOrientation } from '.'

const props = withDefaults(
  defineProps<{
    /**
     * A row under a page's title (`horizontal`), or upright, a list down the left (`vertical`,
     * K339): its tabs move with the up and down arrows. The list and the tabs follow it.
     */
    orientation?: TabsOrientation
    /** Classes for the wrapper, for layout. */
    class?: HTMLAttributes['class']
  }>(),
  { orientation: 'horizontal' },
)

/** The open tab's value. */
const model = defineModel<string>({ required: true })

defineSlots<{
  /** A TabsList of TabsTriggers, then a TabsContent per tab. */
  default: () => unknown
}>()
</script>

<!-- Tabs (brand/design-system/project/components/Tabs) on Reka UI's TabsRoot, with automatic
     activation: a tab opens as focus reaches it. Only the open tab's TabsContent renders. Upright,
     the wrapper's layout is the consumer's (the Settings dialog puts the list beside the parts). -->
<template>
  <TabsRoot
    v-model="model"
    activation-mode="automatic"
    :orientation="orientation"
    data-slot="tabs"
    :data-orientation="orientation"
    :class="cn('flex flex-col', props.class)"
  >
    <slot />
  </TabsRoot>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { currentTracker } from '@/composables/screenSprint'
import { PROGRAMMES_HREF, backToWeek } from '@/lib/routes'
import SidebarToggle from '@/components/SidebarToggle.vue'
import { PageHead } from '@/components/ui/page-head'

const props = defineProps<{
  /** The page's name, its h1. */
  title: string
  /** The h1's id. */
  headingId?: string
  /** The tracker the page is about (Work, a programme): the way back goes to it. */
  tracker?: string
  /** The way back goes to the Programmes page: the builder, and an overview opened from there. */
  programmes?: boolean
  /** The way back's test id, unless it is "back-to-week" or "back-to-programmes". */
  backTestid?: string
}>()

const emit = defineEmits<{
  /** The way back to Programmes, pressed: the page may ask first (the builder). */
  back: [event: MouseEvent]
}>()

defineSlots<{ default?: () => unknown; end?: () => unknown }>()

const store = usePlannerStore()
const trackers = useTrackersStore()

/**
 * The screen the way back goes to (App rests the week on it): the page's own tracker, else the one
 * on show as the page opened, which stays current while no week is on screen, else the first, which
 * is Today while it shows (K432).
 */
const name = computed(() => {
  if (props.programmes) return 'Programmes'
  const { screenName, screenIds } = trackers
  return (
    screenName(props.tracker) ??
    screenName(currentTracker.value) ??
    screenName(screenIds[0]) ??
    'the week'
  )
})

const head = useTemplateRef<InstanceType<typeof PageHead>>('head')
defineExpose({ focus: () => head.value?.focus() })
</script>

<!--
  PageHead for the app's pages (K397): Menu, which opens the sidebar there too, and the way back,
  named by the tracker the week will rest on, or "Programmes". Back to the week goes through
  history when the week opened the page (`backToWeek`), so B after it doesn't return to the page.
-->
<template>
  <PageHead
    ref="head"
    :title="title"
    :heading-id="headingId"
    :back="name"
    :href="programmes ? PROGRAMMES_HREF : '#/'"
    :back-testid="backTestid ?? (programmes ? 'back-to-programmes' : 'back-to-week')"
    @back="programmes ? emit('back', $event) : backToWeek($event)"
  >
    <template #menu><SidebarToggle place="page" :named="store.iconNames" /></template>
    <template v-if="$slots.end" #end><slot name="end" /></template>
    <slot />
  </PageHead>
</template>

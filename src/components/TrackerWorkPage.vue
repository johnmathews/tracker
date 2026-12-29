<script setup lang="ts">
import { computed, onMounted, useId, useTemplateRef } from 'vue'
import AppPageHead from '@/components/AppPageHead.vue'
import { InlineMessage } from '@/components/ui/inline-message'
import { WorkChart, WorkLegend } from '@/components/ui/work-chart'
import {
  activityTitle,
  chartLabel,
  noTotalLine,
  plainFrame,
  plainLeftOutLine,
  totalHeading,
  weeksLede,
  workLine,
} from '@/lib/work'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { useTrackerWork, type WorkFailure } from '@/stores/work'

const props = defineProps<{
  /** The plain tracker's id, from the address (`#/work/<tracker>`). */
  tracker: string
}>()

/** Why the page has no work to show: no connection, or the server's problem. */
const FAILED: Record<WorkFailure, string> = {
  offline: 'Can’t reach the server, so the work couldn’t load. Try again when you’re online.',
  server: 'The server had a problem, so the work couldn’t load. Try again in a while.',
}

const planner = usePlannerStore()
const trackers = useTrackersStore()
const ids = { heading: useId() }
const heading = useTemplateRef<InstanceType<typeof AppPageHead>>('heading')
const { work, failure } = useTrackerWork(() => props.tracker)

// Arriving here moves focus to the tracker's name, so a screen reader starts there.
onMounted(() => heading.value?.focus())

const name = computed(() => trackers.get(props.tracker)?.name ?? '')
const current = computed(() => planner.currentWeekKey)
/** The weeks every chart lays out, from the tracker's first in the window to this one. */
const frame = computed(() => (work.value ? plainFrame(work.value, current.value) : []))
const total = computed(() => {
  const t = work.value?.total
  if (!t) return null
  return {
    series: t,
    heading: totalHeading(t.unit),
    line: workLine(t, current.value, false, true),
    label: chartLabel('The whole tracker', t.unit === 'kg' ? 'work' : 'reps'),
    leftOut: plainLeftOutLine(t.leftOut, work.value!.activities, t.unit),
  }
})
const activities = computed(() =>
  (work.value?.activities ?? []).map((a) => ({
    a,
    title: activityTitle(a),
    label: chartLabel(a.name, a.measure),
    line: workLine(a, current.value, false, true),
  })),
)

const HEADING =
  'text-[max(18px,calc(var(--u)*22))] leading-[1.3] font-semibold text-ink folded:text-[calc(var(--n)*20)]'
const LINE = 'body text-(length:--set-text) leading-[1.45] text-ink-secondary'
const CAPTION = 'caption text-(length:--set-caption) leading-[1.35] text-ink-secondary'
</script>

<!--
  A plain tracker's Work page (K289, K291; WorkChart card): the page's top line (AppPageHead, K397)
  with the tracker's name, "Work" and the weeks it covers under it; "The whole tracker, in reps" (or kg) with its line, the
  legend, the 300px chart and the sentence naming what the total leaves out; then "By activity", a
  200px chart per activity, two to a row, one folded. Every chart lays out the same weeks, each
  labelled by its Monday's date. With no total, a sentence says why and the page starts at "By
  activity", the legend under it.
-->
<template>
  <div
    class="flex flex-col pb-[calc(var(--u)*64)]"
    data-page-column
    data-page-sizes="tracker"
    data-slot="item-page"
    data-testid="tracker-work-page"
  >
    <AppPageHead ref="heading" :title="name" :heading-id="ids.heading" :tracker="tracker">
      <p :class="LINE" class="mt-1.5">
        <span data-testid="tracker-work-type">Work</span
        ><template v-if="frame.length"
          >. <span data-testid="tracker-work-lede">{{ weeksLede(frame.length) }}</span></template
        >
      </p>
    </AppPageHead>
    <InlineMessage
      v-if="failure && work === undefined"
      tone="error"
      class="mt-4"
      data-testid="tracker-work-error"
      >{{ FAILED[failure] }}</InlineMessage
    >

    <div
      v-else-if="work !== undefined"
      class="flex min-w-0 flex-col gap-3"
      data-testid="tracker-work"
    >
      <template v-if="total">
        <h2 :class="HEADING">{{ total.heading }}</h2>
        <p :class="LINE" data-testid="work-total-line">
          {{ total.line.before }}<b class="font-semibold text-ink">{{ total.line.value }}</b
          >{{ total.line.after }}
        </p>
        <WorkLegend :to-come="false" />
        <WorkChart
          :series="total.series"
          :frame="frame"
          :current="current"
          :height="300"
          :label="total.label"
          dated
          data-testid="work-total"
        />
        <p v-if="total.leftOut" :class="CAPTION" data-testid="work-left-out">
          {{ total.leftOut }}
        </p>
      </template>
      <p v-else :class="LINE" data-testid="work-no-total">
        {{ noTotalLine(name, activities.length > 0) }}
      </p>
      <template v-if="activities.length">
        <h2
          :class="[HEADING, total ? 'mt-[calc(var(--u)*28)] border-t border-line pt-5' : 'mt-3']"
          data-testid="work-by-activity"
        >
          By activity
        </h2>
        <WorkLegend v-if="!total" :to-come="false" />
        <ul class="m-0 grid list-none grid-cols-2 gap-x-8 gap-y-7 p-0 folded:grid-cols-1">
          <li
            v-for="{ a, title, label, line } in activities"
            :key="a.key"
            class="flex min-w-0 flex-col gap-1.5"
            data-testid="work-activity"
            :data-activity="a.key"
          >
            <h3
              class="label text-(length:--set-label) leading-[1.3] font-semibold wrap-anywhere text-ink"
            >
              {{ title }}
            </h3>
            <p :class="CAPTION" data-testid="work-activity-line">
              {{ line.before }}<b class="font-semibold text-ink">{{ line.value }}</b
              >{{ line.after }}
            </p>
            <WorkChart
              :series="a"
              :frame="frame"
              :current="current"
              :height="200"
              :label="label"
              dated
            />
          </li>
        </ul>
      </template>
    </div>
  </div>
</template>

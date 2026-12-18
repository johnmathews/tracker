<script setup lang="ts">
import { computed } from 'vue'
import { InlineMessage } from '@/components/ui/inline-message'
import { WorkChart, WorkLegend } from '@/components/ui/work-chart'
import { LEDE } from '@/lib/itemPage'
import { chartLabel, plainFrame, workLine } from '@/lib/work'
import { usePlannerStore } from '@/stores/planner'
import { useTrackerWork, type WorkFailure } from '@/stores/work'

const props = defineProps<{
  /** The plain tracker's id. */
  section: string
  /** The activity's id, its series's key in the tracker's work. */
  item: string
}>()

/** Why the chart isn't there, said as a programme activity's page says it of its programme. */
const FAILED: Record<WorkFailure, string> = {
  offline: 'Can’t reach the server, so the work chart couldn’t load. Try again when you’re online.',
  server: 'The server had a problem, so the work chart couldn’t load. Try again in a while.',
}

/** The chart's height in the compact modal (K330): a 88px plot, with its labels round it. */
const HEIGHT = 158

const planner = usePlannerStore()
const { work, failure } = useTrackerWork(() => props.section)

/**
 * The activity's chart: none until read, none for an activity the work leaves out (a run), and none
 * while no week has work done, so a new activity has none (K332).
 */
const chart = computed(() => {
  const series = work.value?.activities.find((a) => a.key === props.item)
  if (!series || !series.weeks.some((w) => (w.done ?? 0) > 0)) return null
  const current = planner.currentWeekKey
  return {
    series,
    frame: plainFrame(work.value!, current),
    current,
    line: workLine(series, current, false, true),
    label: chartLabel(series.name, series.measure),
  }
})
</script>

<!--
  A plain activity's Work (K289, WorkChart card's item page): "Work" with the legend beside it, no
  weeks to come, its line, and its chart (158px, K330), its weeks labelled by their Monday's
  date. Hidden while no week has work done (K332). Offline, with nothing read yet, one line in its
  place.
-->
<template>
  <div v-if="chart" class="flex flex-col gap-2.5" data-testid="activity-work">
    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h3 class="label text-(length:--set-label) leading-[1.3] font-semibold text-ink">Work</h3>
      <WorkLegend :to-come="false" />
    </div>
    <p :class="LEDE" data-testid="activity-work-line">
      {{ chart.line.before }}<b class="font-semibold text-ink">{{ chart.line.value }}</b
      >{{ chart.line.after }}
    </p>
    <WorkChart
      :series="chart.series"
      :frame="chart.frame"
      :current="chart.current"
      :height="HEIGHT"
      :label="chart.label"
      dated
    />
  </div>
  <InlineMessage
    v-else-if="failure && work === undefined"
    tone="error"
    data-testid="activity-work-error"
    >{{ FAILED[failure] }}</InlineMessage
  >
</template>

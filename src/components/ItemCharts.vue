<script setup lang="ts">
import { computed } from 'vue'
import { InlineMessage } from '@/components/ui/inline-message'
import { ProgrammeChart, ProgrammeLede, activityChart } from '@/components/ui/programme-chart'
import { WorkChart, WorkLegend } from '@/components/ui/work-chart'
import { H2, LEDE, SECTION } from '@/lib/itemPage'
import { chartLabel, currentMonday, plainFrame, workFrame, workLine } from '@/lib/work'
import { usePlannerStore } from '@/stores/planner'
import { useProgrammesStore } from '@/stores/programmes'
import { useTrackerWork, type WorkFailure } from '@/stores/work'

const props = defineProps<{
  /** The tracker's id. */
  section: string
  /** The activity's id, its series's key in the tracker's work. */
  item: string
  /** A programme's activity: its plan week by week, beside its work, both from its run. */
  programme: boolean
  /** The heading's id. */
  headingId: string
  /** The plan's section leads with the plan chart's line, so it isn't said here again. */
  ledeAbove?: boolean
}>()

/** Why the chart isn't there, said as a programme activity's page says it of its programme. */
const FAILED: Record<WorkFailure, string> = {
  offline: 'Can’t reach the server, so the work chart couldn’t load. Try again when you’re online.',
  server: 'The server had a problem, so the work chart couldn’t load. Try again in a while.',
}

/** An ordinary activity's chart in the compact modal (K330): a 88px plot, with its labels round it. */
const HEIGHT = 158
/** A programme's two charts, as tall as each other. */
const PAIR_HEIGHT = 200

const planner = usePlannerStore()
const programmes = useProgrammesStore()
// The page is made anew for another activity, so which of the two it is never changes.
const plain = props.programme ? null : useTrackerWork(() => props.section)

const run = computed(() => (props.programme ? (programmes.byTracker[props.section] ?? null) : null))
const plan = computed(() => (run.value ? activityChart(run.value, props.item) : null))

/** A programme activity's work (K180): none from an older server, or when the work leaves it out. */
const runWork = computed(() => {
  const series = run.value?.work?.activities.find((a) => a.key === props.item)
  if (!series) return null
  const current = currentMonday(run.value!)
  return {
    series,
    frame: workFrame(run.value!),
    current,
    line: workLine(series, current, series.measure === 'work'),
    label: chartLabel(series.name, series.measure),
  }
})
/**
 * An ordinary activity's work (K289): none until read, none for an activity the work leaves out (a
 * run), and none while no week has work done, so a new activity has none (K332).
 */
const plainWork = computed(() => {
  const read = plain?.work.value
  const series = read?.activities.find((a) => a.key === props.item)
  if (!series || !series.weeks.some((w) => (w.done ?? 0) > 0)) return null
  const current = planner.currentWeekKey
  return {
    series,
    frame: plainFrame(read!, current),
    current,
    line: workLine(series, current, false, true),
    label: chartLabel(series.name, series.measure),
  }
})
const work = computed(() => runWork.value ?? plainWork.value)
const failure = computed(() =>
  plain?.failure.value && plain.work.value === undefined ? FAILED[plain.failure.value] : null,
)

const H3 = 'label text-(length:--set-label) leading-[1.3] font-semibold text-ink'
</script>

<!--
  An activity's charts (ItemPage card, K507; mockup 261230-today-and-activity-modal, 2A): a section of
  their own at the end of the page, always open, under both columns. A programme's activity has its
  plan week by week (ProgrammeChart card, K145) beside its work (WorkChart card, K180); an ordinary
  one its work alone (K289), its weeks labelled by their Monday's date. No section while there is
  nothing to draw. Offline, with an ordinary one's work never read, one line in its place.
-->
<template>
  <section
    v-if="plan || work || failure"
    :aria-labelledby="headingId"
    :class="SECTION"
    data-slot="item-section"
    data-section-key="charts"
    data-noprint
    data-testid="item-charts"
  >
    <h2 :id="headingId" :class="H2">Charts</h2>
    <InlineMessage v-if="failure" tone="error" data-testid="activity-work-error">{{
      failure
    }}</InlineMessage>
    <div
      v-else
      class="grid grid-cols-2 gap-x-[max(28px,calc(var(--u)*28))] gap-y-6 folded:grid-cols-1"
    >
      <div v-if="plan" class="flex min-w-0 flex-col gap-2.5" data-testid="activity-plan">
        <h3 :class="H3">Plan</h3>
        <ProgrammeLede v-if="!ledeAbove" :lede="plan.lede" data-testid="programme-lede" />
        <ProgrammeChart :chart="plan" :height="PAIR_HEIGHT" />
        <InlineMessage v-if="plan.endsShort" tone="info" data-testid="activity-ends-short">{{
          plan.endsShort
        }}</InlineMessage>
      </div>
      <div v-if="work" class="flex min-w-0 flex-col gap-2.5" data-testid="activity-work">
        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h3 :class="H3">Work</h3>
          <WorkLegend v-if="!programme" :to-come="false" />
        </div>
        <p :class="LEDE" data-testid="activity-work-line">
          {{ work.line.before }}<b class="font-semibold text-ink">{{ work.line.value }}</b
          >{{ work.line.after }}
        </p>
        <WorkLegend v-if="programme" />
        <WorkChart
          :series="work.series"
          :frame="work.frame"
          :current="work.current"
          class="mt-auto"
          :height="programme ? PAIR_HEIGHT : HEIGHT"
          :label="work.label"
          :dated="!programme"
        />
      </div>
    </div>
  </section>
</template>

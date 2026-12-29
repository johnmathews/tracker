<script setup lang="ts">
import { computed } from 'vue'
import { ChevronDown } from '@lucide/vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { useDetailsStore } from '@/stores/details'
import { useProgrammesStore } from '@/stores/programmes'
import { sprintToScreen } from '@/composables/screenSprint'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { offDays } from '@/lib/programmes'
import { SCREEN, TODAY_NAME, TODAY_SCREEN, screenHeadingId } from '@/lib/screens'
import { doneToday, plannedText, todayStanding, type TodayStanding } from '@/lib/today'
import type { Tracked } from '@/lib/tracker'
import { showsIn, type TrackerInfo } from '@/lib/trackers'
import { shortDate } from '@/lib/words'
import { IconButton } from '@/components/ui/icon-button'
import { SectionHeader } from '@/components/ui/section-header'
import SidebarToggle from '@/components/SidebarToggle.vue'
import TodayGroup from '@/components/TodayGroup.vue'

defineProps<{
  /** The first tracker, for the arrow on. */
  next: TrackerInfo
}>()

const planner = usePlannerStore()
const trackers = useTrackersStore()
const details = useDetailsStore()
const programmes = useProgrammesStore()

type Row = { item: Tracked; standing: TodayStanding; done: boolean }

/** Every activity in today's week that is in a list (K433), by tracker, in the planner's order. */
const listed = computed(() => {
  const { week, index: today, key } = planner.today
  return trackers.shown
    .filter((t) => showsIn(t, week))
    .map((tracker) => {
      const { id, kind } = tracker
      const run = programmes.byTracker[id]
      const onDay = new Map(trackers.dayItemsOf(id, today, week).map((it) => [it.id, it]))
      const rows = trackers.itemsOf(id, week).flatMap((item): Row[] => {
        const standing = todayStanding({
          kind,
          item,
          days: trackers.daysOf(id, week),
          week: trackers.weekOf(id, week),
          rest: trackers.restDays(id, week),
          recommended: details.recommendedDaysOf(id, item.id, week),
          off: run ? offDays(run.grid, item.id, key) : [],
          today,
        })
        if (!standing) return []
        const mark = trackers.markOf(id, item.id, today, week)
        const count = trackers.countOf(id, item.id, today, week)
        return [{ item, standing, done: doneToday(kind, onDay.get(item.id), mark, count) }]
      })
      return { tracker, rows }
    })
})
/** One list's activities by tracker, a tracker with none left out. */
function groupsOf(list: TodayStanding['list']) {
  return listed.value
    .map(({ tracker, rows }) => ({ tracker, rows: rows.filter((r) => r.standing.list === list) }))
    .filter((g) => g.rows.length > 0)
}
const planned = computed(() => groupsOf('planned'))
const anyDay = computed(() => groupsOf('any'))
const count = computed(() => {
  const rows = planned.value.flatMap((g) => g.rows)
  return plannedText(rows.filter((r) => r.done).length, rows.length)
})

/** A short screen has no band, so its title is on a line of its own, after Menu (K284, K374). */
const short = useMediaQuery('(orientation: landscape) and (max-height: 540px)')
const HEAD =
  'flex justify-between gap-3 border-b border-ink pb-2.5 text-[max(16px,calc(var(--u)*18))] leading-[1.35] font-normal text-ink-secondary folded:text-[18px]'
</script>

<!--
  The planner's first screen (brand/design-system/project/components/TodayScreen, K432, mockup
  261229-today-and-colours, 1A): what is planned for today across the trackers, and what can be done
  any day this week, each under its tracker's name (TodayGroup). Two columns, stacked folded; with
  nothing for any day the first stands alone, centred. It is a planner screen like the trackers'
  (`data-planner-screen`), under an id of its own, so the edge push, the wrap, the snaps, the arrows
  and focus treat it as one. It doesn't print.
-->
<template>
  <section
    class="relative pt-8"
    :class="SCREEN"
    :aria-labelledby="screenHeadingId(TODAY_SCREEN)"
    :data-tracker="TODAY_SCREEN"
    data-testid="today-screen"
    data-planner-screen
    data-noprint
  >
    <!-- The screen's top as a snap point of its own (K118), as a tracker's has. -->
    <div
      aria-hidden="true"
      data-snap-top
      class="pointer-events-none absolute top-0 left-0 size-px"
    />
    <slot />
    <SectionHeader
      :title="TODAY_NAME"
      :heading-id="screenHeadingId(TODAY_SCREEN)"
      :class="!short && 'full:sr-only'"
    >
      <template #start>
        <div
          class="-my-2.5 -ml-[calc((var(--week-ib)-var(--week-ib-icon))/2)] hidden flex-none items-center short:flex"
        >
          <SidebarToggle place="line" :named="false" :tracker="TODAY_SCREEN" />
        </div>
      </template>
    </SectionHeader>
    <div
      class="mx-auto grid w-full items-start gap-x-[calc(var(--u)*56)] gap-y-8 pt-[calc(var(--u)*16)] folded:grid-cols-[minmax(0,1fr)] folded:pt-4 short:pt-0"
      :class="
        anyDay.length
          ? 'max-w-[calc(var(--u)*1232)] grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]'
          : 'max-w-[calc(var(--u)*660)] folded:max-w-none'
      "
    >
      <section class="min-w-0" aria-labelledby="today-planned" data-testid="today-planned">
        <h3 id="today-planned" :class="HEAD">
          <span>Planned for {{ shortDate(planner.now) }}</span
          >{{ ' '
          }}<span v-if="count" class="text-right" data-testid="today-count">{{ count }}</span>
        </h3>
        <TodayGroup v-for="g in planned" :key="g.tracker.id" :tracker="g.tracker" :rows="g.rows" />
        <p
          v-if="!planned.length"
          class="pt-[calc(var(--u)*24)] text-(length:--detail-text) text-ink-secondary folded:pt-5"
        >
          Nothing planned for today.
        </p>
      </section>
      <section
        v-if="anyDay.length"
        class="min-w-0"
        aria-labelledby="today-any-day"
        data-testid="today-any-day"
      >
        <h3 id="today-any-day" :class="HEAD">Any day this week</h3>
        <TodayGroup v-for="g in anyDay" :key="g.tracker.id" :tracker="g.tracker" :rows="g.rows" />
      </section>
    </div>
    <!-- The way on (PlannerScreen card, K42): to the first tracker. -->
    <div class="grid justify-center full:mt-auto full:pt-[calc(var(--u)*10)]">
      <IconButton
        :label="`Go to ${next.name}`"
        class="hidden text-ink-secondary hover:text-ink full:inline-flex short:hidden"
        :data-testid="`to-${next.id}`"
        @click="sprintToScreen(screenHeadingId(next.id))"
        ><ChevronDown :size="24"
      /></IconButton>
    </div>
  </section>
</template>

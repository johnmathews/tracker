<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { ChevronDown } from '@lucide/vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { useDetailsStore } from '@/stores/details'
import { useProgrammesStore } from '@/stores/programmes'
import { sprintToScreen } from '@/composables/screenSprint'
import { useHugTiles } from '@/composables/hugTiles'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { SHORT } from '@/lib/folded'
import { offDays } from '@/lib/programmes'
import { SCREEN, TODAY_NAME, TODAY_SCREEN, screenHeadingId } from '@/lib/screens'
import { itemOn } from '@/lib/programmeEdit'
import { doneToday, plannedText, todayStanding, type TodayStanding } from '@/lib/today'
import type { Tracked } from '@/lib/tracker'
import { planInWords } from '@/lib/trackerTypes'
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

type Row = { item: Tracked; plan: string[]; standing: TodayStanding; done: boolean }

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
        const now = onDay.get(item.id)
        // A programme's plan row is its week's last; its grid has today's (K502).
        const plan = planInWords(kind, run ? itemOn(run.grid, item, key) : (now ?? item))
        return [{ item, plan, standing, done: doneToday(kind, now, mark, count) }]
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
const short = useMediaQuery(SHORT)
/** The tiles' places (K501), and each list as wide as its own reach (K439, K503). */
const lists = useTemplateRef<HTMLElement>('lists')
useHugTiles(lists)
/** A list, in the middle of the page and as wide as its tiles reach (`useHugTiles`). */
const LIST = 'mx-auto w-(--hug,100%) max-w-full min-w-0 folded:w-full'
const HEAD =
  'flex gap-x-[calc(var(--u)*20)] whitespace-nowrap folded:flex-wrap pb-[calc(var(--u)*12)] text-[max(16px,calc(var(--u)*18))] leading-[1.35] font-normal text-ink-secondary folded:gap-x-5 folded:pb-3 folded:text-[18px]'
const TILES =
  'relative gap-[max(12px,calc(var(--u)*20))] folded:grid folded:grid-cols-[minmax(0,1fr)] folded:gap-3'
</script>

<!--
  The planner's first screen (brand/design-system/project/components/TodayScreen, K432, mockup
  261229-today-and-colours, 1A): what is planned for today across the trackers, and what can be done
  any day this week, one list over the other (K438). Each tracker has a tile of its own (TodayGroup,
  K439, mockup 261229-today-tiles, A), and they fit together as a brick wall, as short as they can be
  (K501, mockup 261229-today-brick-wall, B). Each list is centred by itself, its heading over its first
  tile's left edge, whatever the setting (K503). The tiles stay in the trackers' order for
  Tab and a screen reader, wherever they stand. Settings › Labs has the most of the page they take (K440); on a small screen that
  is never less than 520u, so a tile keeps room for its rows. Folded, they are one column. It is a planner screen like the trackers'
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
      ref="lists"
      class="mx-auto flex w-full max-w-[min(100%,max(calc(var(--u)*520),var(--today-width)))] flex-col gap-y-[calc(var(--u)*48)] pt-[calc(var(--u)*16)] folded:mx-0 folded:w-auto folded:max-w-none folded:gap-y-8 folded:pt-4 short:pt-0"
      :style="{ '--today-width': `${planner.todayWidth}%` }"
      data-testid="today-lists"
    >
      <section
        :class="LIST"
        aria-labelledby="today-planned"
        data-testid="today-planned"
        data-hug-list
      >
        <h3 id="today-planned" :class="HEAD">
          <span>Planned for {{ shortDate(planner.now) }}</span
          >{{ ' '
          }}<span v-if="count" class="font-semibold text-ink" data-testid="today-count">{{
            count
          }}</span>
        </h3>
        <div v-if="planned.length" :class="TILES" data-wall>
          <TodayGroup
            v-for="g in planned"
            :key="g.tracker.id"
            :tracker="g.tracker"
            :rows="g.rows"
            data-hug
          />
        </div>
        <p v-else class="text-(length:--detail-text) text-ink-secondary">
          <span data-hug>Nothing planned for today.</span>
        </p>
      </section>
      <section
        v-if="anyDay.length"
        :class="LIST"
        aria-labelledby="today-any-day"
        data-testid="today-any-day"
        data-hug-list
      >
        <h3 id="today-any-day" :class="HEAD"><span>Any day this week</span></h3>
        <div :class="TILES" data-wall>
          <TodayGroup
            v-for="g in anyDay"
            :key="g.tracker.id"
            :tracker="g.tracker"
            :rows="g.rows"
            data-hug
          />
        </div>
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

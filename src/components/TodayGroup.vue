<script setup lang="ts">
import { computed } from 'vue'
import { usePlannerStore } from '@/stores/planner'
import { useDayMarks } from '@/composables/dayMarks'
import { sprintToScreen } from '@/composables/screenSprint'
import { itemHref } from '@/lib/routes'
import { screenHeadingId } from '@/lib/screens'
import type { TodayStanding } from '@/lib/today'
import { standingText } from '@/lib/today'
import type { Tracked } from '@/lib/tracker'
import { chipText } from '@/lib/trackerTypes'
import { trackerTint, type TrackerInfo } from '@/lib/trackers'
import { Chip } from '@/components/ui/chip'
import { DayMark } from '@/components/ui/day-mark'

const props = defineProps<{
  tracker: TrackerInfo
  /** Its activities in this list, in the plan's order. */
  rows: readonly { item: Tracked; standing: TodayStanding }[]
}>()

const planner = usePlannerStore()
/** The name beside the rows, not above (Settings › Labs › Today screen, K438). Folded, it is above. */
const beside = computed(() => planner.todayLayout === 'beside')
const today = computed(() => planner.today)
/** Today's DayMark is the tracker's own: what it shows and does is the week's (K432). */
const marks = useDayMarks(
  () => props.tracker.id,
  () => [today.value],
)
const shown = computed(() =>
  props.rows.map(({ item, standing }) => ({
    item,
    stands: standingText(standing),
    chips: marks.chipsFor(item, today.value.week),
    mark: marks.marksFor(item.id)[0] ?? null,
    count: marks.countsFor(item.id)[0]!,
    sets: marks.setsFor(item)[0]!,
    amount: marks.amountsFor(item)?.[0],
    recovery: marks.recoveryFor(item)[0]!,
    log: marks.logsFor(item)?.[0],
    recommended: marks.recommendedFor(item)[0]!,
  })),
)
</script>

<!--
  A tracker's activities in one of the Today screen's lists (TodayScreen card, K432): its name, a
  button that goes to its screen, over its colour's line (K434) while it has one; then a row each:
  today's DayMark, the name, its plan's chips and how the week stands. Beside its rows (K438), the
  name is level with the first of them. Folded, it is over them, and how the week stands goes under
  the activity's name.
-->
<template>
  <section
    class="folded:mt-6"
    :class="
      beside
        ? 'grid grid-cols-[calc(var(--u)*362)_minmax(0,1fr)] border-b border-line folded:block folded:border-b-0'
        : 'mt-[calc(var(--u)*24)]'
    "
  >
    <h4
      :class="
        beside
          ? 'flex min-h-[calc(var(--u)*74)] items-center self-start pr-[calc(var(--u)*24)] folded:mb-1 folded:block folded:min-h-0 folded:pr-0'
          : 'mb-1'
      "
      class="title-1 text-[max(20px,calc(var(--u)*26))] leading-[1.3] text-ink folded:text-(length:--fs-section)"
    >
      <button
        type="button"
        class="relative max-w-full cursor-pointer rounded-[2px] border-b-[max(2px,calc(var(--u)*3))] border-transparent text-left wrap-anywhere before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2 before:content-['']"
        :style="{ borderColor: trackerTint(tracker) }"
        :data-testid="`today-go-${tracker.id}`"
        @click="sprintToScreen(screenHeadingId(tracker.id))"
      >
        {{ tracker.name }}
      </button>
    </h4>
    <ul class="m-0 list-none p-0">
      <li
        v-for="row in shown"
        :key="row.item.id"
        :class="beside && 'last:border-b-0 folded:last:border-b'"
        class="grid min-h-[calc(var(--u)*74)] grid-cols-[max(44px,calc(var(--u)*62))_minmax(0,1fr)_auto] items-center gap-x-[calc(var(--u)*14)] border-b border-line py-0.5 folded:min-h-[72px] folded:grid-cols-[calc(var(--n)*44)_minmax(0,1fr)] folded:gap-x-3.5 folded:py-1.5"
        data-testid="today-row"
      >
        <!-- The DayMark fills its cell as in the week (`fill`), so the cell is a size container:
             the button's height and 7px more, and wide enough that its width never holds it back. -->
        <div
          class="[container-type:size] -mx-[calc(var(--u)*7)] h-[max(51px,calc(var(--u)*62+7px))] folded:row-span-2 folded:-mx-1 folded:h-[calc(var(--n)*44+7px)]"
        >
          <DayMark
            :name="row.item.name"
            :date="today.full"
            today
            :mark="row.mark"
            :count="row.count"
            :sets="row.sets"
            :amount="row.amount"
            :recovery="row.recovery"
            :measure="row.log?.measure"
            :unit="row.log?.unit"
            :set="planner.markSet"
            :animation="planner.pressAnimation"
            :recommended="row.recommended"
            :seed="`${row.item.id}|${today.key}`"
            fill
            @toggle="marks.toggle(row.item.id, 0, $event)"
          />
        </div>
        <span
          class="flex min-w-0 flex-wrap items-baseline gap-x-[calc(var(--u)*12)] folded:gap-x-2"
        >
          <a
            :href="itemHref(tracker.id, row.item.id)"
            class="min-w-0 rounded-[2px] text-(length:--name-text) leading-[1.2] font-semibold wrap-anywhere text-ink no-underline decoration-2 underline-offset-3 hover:underline"
            data-slot="item-link"
            data-testid="today-name"
            >{{ row.item.name }}</a
          >
          <Chip
            v-for="d in row.chips"
            :key="chipText(d)"
            :parts="typeof d === 'string' ? undefined : d.parts"
            :said="typeof d === 'string' ? undefined : d.said"
            in-week
            class="text-(length:--detail-text)"
            data-testid="today-detail"
            >{{ d }}</Chip
          >
        </span>
        <span
          class="text-(length:--detail-text) leading-[1.35] whitespace-nowrap text-ink-secondary tabular-nums folded:col-start-2"
          data-testid="today-standing"
          >{{ row.stands }}</span
        >
      </li>
    </ul>
  </section>
</template>

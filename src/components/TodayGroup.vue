<script setup lang="ts">
import { computed } from 'vue'
import { usePlannerStore } from '@/stores/planner'
import { useDayMarks } from '@/composables/dayMarks'
import { sprintToScreen } from '@/composables/screenSprint'
import { itemHref } from '@/lib/routes'
import { screenHeadingId } from '@/lib/screens'
import type { TodayStanding } from '@/lib/today'
import { missedText } from '@/lib/today'
import type { Tracked } from '@/lib/tracker'
import { trackerTint, type TrackerInfo } from '@/lib/trackers'
import { DayMark } from '@/components/ui/day-mark'

const props = defineProps<{
  tracker: TrackerInfo
  /** Its activities in this list, in the plan's order, each with its plan today in words (K502). */
  rows: readonly { item: Tracked; plan: readonly string[]; standing: TodayStanding }[]
}>()

const planner = usePlannerStore()
const today = computed(() => planner.today)
/** Today's DayMark is the tracker's own: what it shows and does is the week's (K432). */
const marks = useDayMarks(
  () => props.tracker.id,
  () => [today.value],
)
const shown = computed(() =>
  props.rows.map(({ item, plan, standing }) => ({
    item,
    plan,
    missed: missedText(standing),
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
  A tracker's tile in one of the Today screen's lists (TodayScreen card, K432, K439), as wide as its
  longest row: the tracker's name, a button that goes to its screen, over its colour's line (K434)
  while it has one; then a row for each activity: today's DayMark, and the name over its plan in
  words, "2 sets of 15" (K502, mockup 261230-today-and-activity-modal, 1B). One whose recommended day
  went by says which after its plan. The week's count is the tracker's own to say.
-->
<template>
  <section
    class="absolute w-max max-w-full min-w-[min(100%,calc(var(--u)*340))] rounded-lg border border-line bg-panel px-[max(12px,calc(var(--u)*20))] pt-[max(12px,calc(var(--u)*20))] pb-1 folded:static folded:w-auto folded:min-w-0 folded:px-3.5 folded:pt-3 folded:pb-0.5"
    data-testid="today-tile"
  >
    <h4
      class="title-1 mb-1 text-[max(20px,calc(var(--u)*26))] leading-[1.3] text-ink folded:text-(length:--fs-section)"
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
        class="grid min-h-[calc(var(--u)*74)] grid-cols-[max(44px,calc(var(--u)*62))_minmax(0,1fr)] items-center gap-x-[calc(var(--u)*14)] border-b border-line py-0.5 last:border-b-0 folded:min-h-[72px] folded:grid-cols-[calc(var(--n)*44)_minmax(0,1fr)] folded:gap-x-3.5 folded:py-1.5"
        data-testid="today-row"
      >
        <!-- The DayMark fills its cell as in the week (`fill`), so the cell is a size container:
             the button's height and 7px more, and wide enough that its width never holds it back. -->
        <div
          class="[container-type:size] -mx-[calc(var(--u)*7)] h-[max(51px,calc(var(--u)*62+7px))] folded:-mx-1 folded:h-[calc(var(--n)*44+7px)]"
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
        <span class="flex min-w-0 flex-col items-start gap-y-px">
          <a
            :href="itemHref(tracker.id, row.item.id)"
            class="max-w-full rounded-[2px] text-(length:--name-text) leading-[1.2] font-semibold wrap-anywhere text-ink no-underline decoration-2 underline-offset-3 hover:underline"
            data-slot="item-link"
            data-testid="today-name"
            >{{ row.item.name }}</a
          >
          <span
            v-if="row.plan.length || row.missed"
            class="flex max-w-full flex-wrap gap-x-[max(10px,calc(var(--u)*14))] text-(length:--detail-text) leading-[1.35] text-ink-secondary tabular-nums"
          >
            <span v-for="words in row.plan" :key="words" data-testid="today-detail">{{
              words
            }}</span>
            <span v-if="row.missed" data-testid="today-missed">{{ row.missed }}</span>
          </span>
        </span>
      </li>
    </ul>
  </section>
</template>

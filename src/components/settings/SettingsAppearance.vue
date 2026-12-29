<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'
import { usePlannerStore } from '@/stores/planner'
import { MARK_KINDS, MARK_SETS, isMarkSet, type MarkSet } from '@/lib/storage'
import {
  REST_COLOURS,
  REST_LOOKS,
  WEEK_VIEWS,
  isWeekTitle,
  type RestColour,
  type RestLook,
  type WeekView,
} from '@/lib/accountSettings'
import { THEMES, type Theme } from '@/lib/theme'
import {
  PRESS_ANIMATION_CHOICES,
  PRESS_ANIMATION_NAMES,
  isPressAnimation,
  nextPressAnimation,
  playPressAnimation,
  type PressAnimation,
} from '@/lib/pressAnimation'
import { DayMarkDrawing } from '@/components/ui/day-mark'
import { RadioCard, RadioCardSwatch } from '@/components/ui/radio-card'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Switch } from '@/components/ui/switch'

const THEME_NAMES: Record<Theme, string> = { system: 'System', light: 'Light', dark: 'Dark' }
const THEME_OPTIONS = THEMES.map((t) => ({ value: t, label: THEME_NAMES[t] }))
const MARK_SET_NAMES: Record<MarkSet, string> = {
  squiggles: 'Squiggles',
  filled: 'Filled in',
  ticks: 'Ticks',
  'stamped-ticks': 'Stamped ticks',
  faces: 'Faces',
  'stamped-faces': 'Stamped faces',
}
const MARK_SET_OPTIONS = MARK_SETS.map((m) => ({ value: m, label: MARK_SET_NAMES[m] }))
/** Rest days (K218): a band down the day, or its name only, each with a small week as its picture. */
const REST_LOOK_NAMES: Record<RestLook, string> = { band: 'Band', name: 'Name only' }
const REST_LOOK_OPTIONS = REST_LOOKS.map((l) => ({ value: l, label: REST_LOOK_NAMES[l] }))
/** The small week in each Rest days option: Tuesday to Thursday, Wednesday rested. */
const REST_SAMPLE_DAYS = ['Tue', 'Wed', 'Thu'] as const
/** Rest day colour (K218): the four measured pairs (K225), short rows each ending in a swatch. */
const REST_COLOUR_NAMES: Record<RestColour, string> = {
  green: 'Green',
  blue: 'Blue',
  violet: 'Violet',
  sand: 'Sand',
}
const REST_COLOUR_OPTIONS = REST_COLOURS.map((c) => ({ value: c, label: REST_COLOUR_NAMES[c] }))
/** Press animation (K204, K205): the nine, then Random and None, as short rows in columns. */
const PRESS_ANIMATION_OPTIONS = PRESS_ANIMATION_CHOICES.map((a) => ({
  value: a,
  label: PRESS_ANIMATION_NAMES[a],
}))

const store = usePlannerStore()

/** Week title (K131): "Date" or "Week number" (John's words). It is saved with the account (K132). */
const WEEK_TITLE_OPTIONS = [
  { value: 'dates', label: 'Date' },
  { value: 'number', label: 'Week number' },
]
const weekTitleHint = useId()
const weekTitle = computed({
  get: () => store.weekTitle,
  set: (value: string) => {
    if (isWeekTitle(value)) store.setWeekTitle(value)
  },
})
/**
 * Week view: the days the week shows, saved with the account and synced like the week title. A
 * SegmentedControl gives only its options' values, as Theme's does.
 */
const WEEK_VIEW_NAMES: Record<WeekView, string> = {
  week: 'Mon–Sun',
  last7: 'Last 7 days',
  last14: 'Last 14 days',
}
const WEEK_VIEW_OPTIONS = WEEK_VIEWS.map((v) => ({ value: v, label: WEEK_VIEW_NAMES[v] }))
const weekView = computed({
  get: () => store.weekView,
  set: (value: string) => store.setWeekView(value as WeekView),
})
/** Shade even weeks: the switch reads and sets the store's, which syncs with the account. */
const shadeWeeks = computed({
  get: () => store.shadeWeeks,
  set: (on: boolean) => store.setShadeWeeks(on),
})
const shadeWeeksHint = useId()

/**
 * Rest days and Rest day colour (K218): the account's, saved and synced like the week title. A
 * RadioCard gives only its options' values, as Theme's SegmentedControl does.
 */
const restLook = computed({
  get: () => store.restLook,
  set: (value: string) => store.setRestLook(value as RestLook),
})
const restColour = computed({
  get: () => store.restColour,
  set: (value: string) => store.setRestColour(value as RestColour),
})
const markSet = computed({
  get: () => store.markSet,
  set: (value: string) => {
    if (isMarkSet(value)) store.markSet = value
  },
})
/**
 * The box under Press animation: a pick or a press plays the chosen animation on it. It plays on
 * the mark itself, so it centres there, not on the button that holds the mark and its caption.
 */
const animationSample = useTemplateRef<HTMLSpanElement>('animationSample')
function playSample(choice: PressAnimation = store.pressAnimation): void {
  const kind = nextPressAnimation(choice)
  if (kind && animationSample.value) playPressAnimation(animationSample.value, kind, 'great')
}
const pressAnimation = computed({
  get: () => store.pressAnimation,
  set: (value: string) => {
    if (!isPressAnimation(value)) return
    store.setPressAnimation(value)
    playSample(value)
  },
})
const theme = computed({
  get: () => store.theme,
  set: (value: string) => store.setTheme(value as Theme),
})
</script>

<!--
  Settings › Appearance (SettingsPage card): Week title, Week view, Marks, Rest days and Rest day
  colour (K218), Press animation (K205), then Theme (K136).
-->
<template>
  <div class="flex min-w-0 flex-col gap-(--set-gap)">
    <div class="flex min-w-0 flex-col items-start gap-[calc(var(--u)*6)]">
      <SegmentedControl
        v-model="weekTitle"
        label="Week title"
        :options="WEEK_TITLE_OPTIONS"
        :describedby="weekTitleHint"
        data-testid="week-title-control"
      />
      <!-- The band names the tracker, so the week's title shows on these two alone (K482). -->
      <p
        :id="weekTitleHint"
        class="caption max-w-[60ch] text-(length:--set-caption) leading-[1.35] text-ink-secondary"
        data-testid="week-title-hint"
      >
        On paper, and on a phone held sideways.
      </p>
    </div>
    <SegmentedControl
      v-model="weekView"
      label="Week view"
      :options="WEEK_VIEW_OPTIONS"
      data-testid="week-view-control"
    />
    <div class="flex flex-col items-start gap-[calc(var(--u)*6)]">
      <Switch
        v-model="shadeWeeks"
        label="Shade even weeks"
        class="-ml-2"
        :aria-describedby="shadeWeeksHint"
        data-testid="shade-weeks"
      />
      <p
        :id="shadeWeeksHint"
        class="caption max-w-[60ch] text-(length:--set-caption) leading-[1.35] text-ink-secondary"
      >
        In Last 7 days and Last 14 days only.
      </p>
    </div>
    <RadioCard v-model="markSet" label="Marks" :options="MARK_SET_OPTIONS">
      <template #picture="{ option }">
        <span
          v-for="kind in MARK_KINDS"
          :key="kind"
          class="grid size-(--set-mark) shrink-0 place-items-center [&_svg]:size-[94%]"
          data-testid="mark-set-sample"
        >
          <DayMarkDrawing :mark="kind" :set="option.value as MarkSet" />
        </span>
      </template>
    </RadioCard>
    <div class="flex flex-col gap-3">
      <RadioCard
        v-model="restLook"
        label="Rest days"
        :options="REST_LOOK_OPTIONS"
        data-testid="rest-look-control"
      >
        <template #picture="{ option }">
          <!-- A small Tue to Thu week, Wednesday rested in the chosen colour (K218). -->
          <span class="flex gap-0.5" data-testid="rest-look-sample">
            <span
              v-for="day in REST_SAMPLE_DAYS"
              :key="day"
              :data-day="day"
              :data-rest="day === 'Wed' ? '' : undefined"
              :class="[
                'flex w-14 flex-col items-center rounded-lg pt-1',
                day === 'Wed' && option.value === 'band' && 'bg-rest-band',
              ]"
            >
              <span
                :class="[
                  'text-[16px] leading-5 font-semibold',
                  day === 'Wed' ? 'text-rest' : 'text-ink',
                ]"
                >{{ day }}</span
              >
              <span class="h-[18px] font-serif text-[15px] leading-[18px] text-rest italic">{{
                day === 'Wed' ? 'rest' : ''
              }}</span>
              <span class="mt-1 mb-1.5 h-px w-full bg-ink" />
              <span
                v-for="box in 2"
                :key="box"
                class="mb-1.5 size-[26px] rounded-[3px] border-[1.5px] border-control-border"
              />
            </span>
          </span>
        </template>
      </RadioCard>
      <p
        class="caption text-(length:--set-caption) leading-[1.35] text-ink-secondary"
        data-testid="rest-look-hint"
      >
        Press a day’s name in the week to mark it as a rest day.
      </p>
    </div>
    <RadioCard
      v-model="restColour"
      label="Rest day colour"
      :options="REST_COLOUR_OPTIONS"
      columns
      data-testid="rest-colour-control"
    >
      <template #picture="{ option }">
        <RadioCardSwatch :colour="option.value as RestColour" />
      </template>
    </RadioCard>
    <div class="flex flex-col gap-3">
      <RadioCard
        v-model="pressAnimation"
        label="Press animation"
        :options="PRESS_ANIMATION_OPTIONS"
        columns
        data-testid="press-animation-control"
      />
      <button
        type="button"
        data-slot="press-animation-sample"
        class="flex items-center gap-3 self-start rounded-md pr-2 text-ink-secondary"
        @click="playSample()"
      >
        <span
          ref="animationSample"
          aria-hidden="true"
          class="relative grid size-(--set-mark) shrink-0 place-items-center [&_svg]:size-[94%]"
        >
          <DayMarkDrawing mark="great-solid" :count="2" />
        </span>
        <span class="caption">Press to try it</span>
      </button>
    </div>
    <SegmentedControl v-model="theme" label="Theme" :options="THEME_OPTIONS" />
  </div>
</template>

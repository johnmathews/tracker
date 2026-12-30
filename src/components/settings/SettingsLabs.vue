<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId } from 'vue'
import { usePlannerStore } from '@/stores/planner'
import { useSessionStore } from '@/stores/session'
import {
  MAX_TEXT_SIZE,
  MIN_TEXT_SIZE,
  SCROLLING_CLICKS,
  scrollingOf,
  GROUP_LAYOUTS,
  TODAY_COLUMNS,
  TODAY_WIDTHS,
  SECTION_LOOKS,
  TEXT_SIZE_STEP,
  RECOMMENDED_COLOURS,
  TODAY_BORDERS,
  isGroupLayout,
  isTodayColumns,
  isTodayWidth,
  isSectionLook,
  isRecommendedColour,
  isTodayBorder,
  type Scrolling,
  type GroupLayout,
  type SectionLook,
  type TodayColumns,
  type RecommendedColour,
  type TodayBorder,
} from '@/lib/accountSettings'
import {
  RadioCard,
  RadioCardRecommendedSwatch,
  RadioCardTodaySwatch,
} from '@/components/ui/radio-card'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'

const store = usePlannerStore()
const session = useSessionStore()

/**
 * Labs › Activity sections: how the activity page sets its sections apart, saved with the account
 * and synced like the week view.
 */
const SECTION_LOOK_NAMES: Record<SectionLook, string> = {
  tiles: 'Tiles',
  dividers: 'Dividers',
  bands: 'Bands',
}
const SECTION_LOOK_OPTIONS = SECTION_LOOKS.map((l) => ({ value: l, label: SECTION_LOOK_NAMES[l] }))
const sectionLook = computed({
  get: () => store.sectionLook,
  set: (value: string) => {
    if (isSectionLook(value)) store.setSectionLook(value)
  },
})
/**
 * Labs › Activity group: where the activity page shows an activity's group, in brackets after its
 * name (K407, the default) or as a section of its own (K408). Saved with the account and synced
 * like the section look.
 */
const GROUP_LAYOUT_NAMES: Record<GroupLayout, string> = {
  name: 'Name line',
  section: 'Section',
}
const GROUP_LAYOUT_OPTIONS = GROUP_LAYOUTS.map((l) => ({ value: l, label: GROUP_LAYOUT_NAMES[l] }))
const groupLayout = computed({
  get: () => store.groupLayout,
  set: (value: string) => {
    if (isGroupLayout(value)) store.setGroupLayout(value)
  },
})
/**
 * Labs › Width of Today (K440): the most of the page Today's tiles take together. Saved with the
 * account and synced like the section look.
 */
const TODAY_WIDTH_OPTIONS = TODAY_WIDTHS.map((w) => ({ value: String(w), label: `${w}%` }))
const todayWidth = computed({
  get: () => String(store.todayWidth),
  set: (value: string) => {
    const width = Number(value)
    if (isTodayWidth(width)) store.setTodayWidth(width)
  },
})
/**
 * Labs › Columns of Today (K509): how many columns the tile of what is planned for today has. Saved
 * with the account and synced like the section look.
 */
const TODAY_COLUMNS_NAMES: Record<TodayColumns, string> = { 1: 'One', 2: 'Two' }
const TODAY_COLUMNS_OPTIONS = TODAY_COLUMNS.map((n) => ({
  value: String(n),
  label: TODAY_COLUMNS_NAMES[n],
}))
const todayColumns = computed({
  get: () => String(store.todayColumns),
  set: (value: string) => {
    const columns = Number(value)
    if (isTodayColumns(columns)) store.setTodayColumns(columns)
  },
})
/**
 * Labs › Names under the icons (K336): the bar's and the week band's icons show their names under
 * them. The switch reads and sets the store's, which syncs with the account like Shade even weeks.
 */
const iconNames = computed({
  get: () => store.iconNames,
  set: (on: boolean) => store.setIconNames(on),
})
const iconNamesHint = useId()
/**
 * Labs › Today's highlight (K363), saved with the account and synced like Names under the icons.
 * It lists None, then the five colours, Orange first, each row ending in its swatch ("Sat" filled
 * with the colour, as today's name is). Fill today's name (K353) is gone: a colour always fills
 * the name, and draws no line. Tracker name as the title (K350) left Labs in K373: it is the
 * header for everyone.
 */
const TODAY_BORDER_NAMES: Record<TodayBorder, string> = {
  none: 'None',
  orange: 'Orange',
  'pale-red': 'Pale red',
  ink: 'Ink',
  violet: 'Violet',
  sand: 'Sand',
}
const TODAY_BORDER_OPTIONS = TODAY_BORDERS.map((b) => ({ value: b, label: TODAY_BORDER_NAMES[b] }))
const todayBorder = computed({
  get: () => store.todayBorder,
  set: (value: string) => {
    if (isTodayBorder(value)) store.setTodayBorder(value)
  },
})
/**
 * Labs › Recommended days (K416), saved with the account and synced like Today's highlight: None,
 * then the seven colours, Violet first, each row ending in its swatch, an empty box in the colour.
 */
const RECOMMENDED_NAMES: Record<RecommendedColour, string> = {
  none: 'None',
  violet: 'Violet',
  orange: 'Orange',
  amber: 'Amber',
  ink: 'Ink',
  blue: 'Blue',
  'dark-green': 'Dark green',
  'light-green': 'Light green',
}
const RECOMMENDED_OPTIONS = RECOMMENDED_COLOURS.map((c) => ({
  value: c,
  label: RECOMMENDED_NAMES[c],
}))
const recommendedColour = computed({
  get: () => store.recommendedColour,
  set: (value: string) => {
    if (isRecommendedColour(value)) store.setRecommendedColour(value)
  },
})
/**
 * Activity names and Sidebar text (K391): each text's size on a laptop or desktop, a percent of the
 * size it had, saved with the account and shown at once.
 */
const nameSize = computed({
  get: () => store.nameSize,
  set: (size: number) => store.setNameSize(size),
})
const sidebarSize = computed({
  get: () => store.sidebarSize,
  set: (size: number) => store.setSidebarSize(size),
})
/**
 * Interface size (K410): the whole app's size on a laptop or desktop, a percent, saved with the
 * account. The dialog resizes with it, which would slide − and + out from under the pointer, so the
 * Stepper shows each press at once and the size takes effect once the presses pause. Closing
 * Settings applies a pick still waiting, unless the account it was for has gone.
 */
const UI_SIZE_PAUSE_MS = 600
const waitingUiSize = ref<number | null>(null)
const uiSizeUser = session.user
let uiSizeTimer: ReturnType<typeof setTimeout> | undefined
const uiSize = computed({
  get: () => waitingUiSize.value ?? store.uiSize,
  set: (size: number) => {
    waitingUiSize.value = size
    clearTimeout(uiSizeTimer)
    uiSizeTimer = setTimeout(applyUiSize, UI_SIZE_PAUSE_MS)
  },
})
function applyUiSize(): void {
  clearTimeout(uiSizeTimer)
  if (waitingUiSize.value !== null && session.user === uiSizeUser)
    store.setUiSize(waitingUiSize.value)
  waitingUiSize.value = null
}
onBeforeUnmount(applyUiSize)
/**
 * Labs › Scrolling (K500): how much a mouse wheel or a trackpad takes to change tracker, saved with
 * the account as the wheel's clicks and in use at the next one.
 */
const SCROLLING_OPTIONS = [
  { value: 'normal', label: 'Normal' },
  { value: 'sensitive', label: 'Sensitive' },
]
const scrolling = computed({
  get: () => scrollingOf(store.wheelClicks),
  set: (value: string) => store.setWheelClicks(SCROLLING_CLICKS[value as Scrolling]),
})
</script>

<!--
  Settings › Labs (SettingsPage card). Designs still being tried: the interface's size on a laptop (K410), and the names' and the sidebar's shares of it (K391); how much scrolling the next tracker takes (K500); how much of the page Today's tiles take (K440); the activity page's sections, in one of three looks, and its group; then names under the bar's and the band's icons (K336) and today's highlight (K363), each on its own.
-->
<template>
  <div class="flex min-w-0 flex-col gap-(--set-gap)">
    <div class="flex min-w-0 flex-col items-start gap-[calc(var(--u)*6)]">
      <Stepper
        v-model="uiSize"
        label="Interface size"
        lower-label="Smaller interface"
        raise-label="Larger interface"
        :min="MIN_TEXT_SIZE"
        :max="MAX_TEXT_SIZE"
        :step="TEXT_SIZE_STEP"
        percent
        data-testid="ui-size"
      />
      <p
        class="caption max-w-[60ch] text-(length:--set-caption) leading-[1.35] text-ink-secondary"
        data-testid="ui-size-hint"
      >
        Text, buttons and dialogs, on a laptop or desktop only.
      </p>
    </div>
    <div class="flex min-w-0 flex-col items-start gap-[calc(var(--u)*6)]">
      <div class="flex flex-wrap gap-x-8 gap-y-4">
        <Stepper
          v-model="nameSize"
          label="Activity names"
          lower-label="Smaller activity names"
          raise-label="Larger activity names"
          :min="MIN_TEXT_SIZE"
          :max="MAX_TEXT_SIZE"
          :step="TEXT_SIZE_STEP"
          percent
          data-testid="name-size"
        />
        <Stepper
          v-model="sidebarSize"
          label="Sidebar text"
          lower-label="Smaller sidebar text"
          raise-label="Larger sidebar text"
          :min="MIN_TEXT_SIZE"
          :max="MAX_TEXT_SIZE"
          :step="TEXT_SIZE_STEP"
          percent
          data-testid="sidebar-size"
        />
      </div>
      <p
        class="caption max-w-[60ch] text-(length:--set-caption) leading-[1.35] text-ink-secondary"
        data-testid="text-size-hint"
      >
        On a laptop or desktop only.
      </p>
    </div>
    <div class="flex min-w-0 flex-col items-start gap-[calc(var(--u)*6)]">
      <SegmentedControl
        v-model="scrolling"
        label="Scrolling"
        :options="SCROLLING_OPTIONS"
        data-testid="scrolling-control"
      />
      <p
        class="caption max-w-[60ch] text-(length:--set-caption) leading-[1.35] text-ink-secondary"
        data-testid="scrolling-hint"
      >
        Sensitive takes less scrolling to change tracker, with a mouse or a trackpad.
      </p>
    </div>
    <div class="flex min-w-0 flex-col items-start gap-[calc(var(--u)*6)]">
      <SegmentedControl
        v-model="todayWidth"
        label="Width of Today"
        :options="TODAY_WIDTH_OPTIONS"
        data-testid="today-width-control"
      />
      <p
        class="caption max-w-[60ch] text-(length:--set-caption) leading-[1.35] text-ink-secondary"
        data-testid="today-width-hint"
      >
        The most of the page its tiles take. All of it on an upright phone.
      </p>
    </div>
    <div class="flex min-w-0 flex-col items-start gap-[calc(var(--u)*6)]">
      <SegmentedControl
        v-model="todayColumns"
        label="Columns of Today"
        :options="TODAY_COLUMNS_OPTIONS"
        data-testid="today-columns-control"
      />
      <p
        class="caption max-w-[60ch] text-(length:--set-caption) leading-[1.35] text-ink-secondary"
        data-testid="today-columns-hint"
      >
        Two puts four or more planned activities side by side, where there is room.
      </p>
    </div>
    <div class="flex min-w-0 flex-col items-start gap-[calc(var(--u)*6)]">
      <SegmentedControl
        v-model="sectionLook"
        label="Activity sections"
        :options="SECTION_LOOK_OPTIONS"
        data-testid="section-look-control"
      />
    </div>
    <div class="flex min-w-0 flex-col items-start gap-[calc(var(--u)*6)]">
      <SegmentedControl
        v-model="groupLayout"
        label="Activity group"
        :options="GROUP_LAYOUT_OPTIONS"
        data-testid="group-layout-control"
      />
      <p
        class="caption max-w-[60ch] text-(length:--set-caption) leading-[1.35] text-ink-secondary"
        data-testid="group-layout-hint"
      >
        Name line shows the group in brackets after the name.
      </p>
    </div>
    <div class="flex flex-col items-start gap-[calc(var(--u)*6)]">
      <Switch
        v-model="iconNames"
        label="Names under the icons"
        class="-ml-2"
        :aria-describedby="iconNamesHint"
        data-testid="icon-names"
      />
      <p
        :id="iconNamesHint"
        class="caption max-w-[60ch] text-(length:--set-caption) leading-[1.35] text-ink-secondary"
      >
        For Menu, Close and Save.
      </p>
    </div>
    <div class="flex min-w-0 flex-col gap-[calc(var(--u)*6)]">
      <RadioCard
        v-model="todayBorder"
        label="Today’s highlight"
        :options="TODAY_BORDER_OPTIONS"
        columns
        data-testid="today-border-control"
      >
        <template #picture="{ option }">
          <RadioCardTodaySwatch
            v-if="option.value !== 'none'"
            :colour="option.value as Exclude<TodayBorder, 'none'>"
          />
        </template>
      </RadioCard>
      <p
        class="caption max-w-[60ch] text-(length:--set-caption) leading-[1.35] text-ink-secondary"
        data-testid="today-border-hint"
      >
        The colour behind today’s name in the week.
      </p>
    </div>
    <div class="flex min-w-0 flex-col gap-[calc(var(--u)*6)]">
      <RadioCard
        v-model="recommendedColour"
        label="Recommended days"
        :options="RECOMMENDED_OPTIONS"
        columns
        data-testid="recommended-control"
      >
        <template #picture="{ option }">
          <RadioCardRecommendedSwatch
            v-if="option.value !== 'none'"
            :colour="option.value as Exclude<RecommendedColour, 'none'>"
          />
        </template>
      </RadioCard>
      <p
        class="caption max-w-[60ch] text-(length:--set-caption) leading-[1.35] text-ink-secondary"
        data-testid="recommended-hint"
      >
        The colour of the boxes on an activity’s recommended days. Pick the days on the activity’s
        page.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  inject,
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { Download, Upload } from '@lucide/vue'
import { usePlannerStore } from '@/stores/planner'
import { useAskStore } from '@/stores/ask'
import { useProgrammesStore } from '@/stores/programmes'
import { useSessionStore } from '@/stores/session'
import { useSyncStore } from '@/stores/sync'
import { FOLDED } from '@/lib/folded'
import { request } from '@/lib/api'
import { useImportSummary } from '@/composables/importSummary'
import {
  MARK_KINDS,
  MARK_SETS,
  REST_COLOURS,
  REST_LOOKS,
  MAX_TEXT_SIZE,
  MIN_TEXT_SIZE,
  SCROLLING_CLICKS,
  scrollingOf,
  GROUP_LAYOUTS,
  TODAY_WIDTHS,
  SECTION_LOOKS,
  TEXT_SIZE_STEP,
  RECOMMENDED_COLOURS,
  TODAY_BORDERS,
  WEEK_VIEWS,
  isMarkSet,
  isGroupLayout,
  isTodayWidth,
  isSectionLook,
  isRecommendedColour,
  isTodayBorder,
  isWeekTitle,
  type MarkSet,
  type Scrolling,
  type RestColour,
  type RestLook,
  type GroupLayout,
  type SectionLook,
  type RecommendedColour,
  type TodayBorder,
  type WeekView,
} from '@/lib/storage'
import { THEMES, type Theme } from '@/lib/theme'
import {
  PRESS_ANIMATION_CHOICES,
  PRESS_ANIMATION_NAMES,
  isPressAnimation,
  nextPressAnimation,
  playPressAnimation,
  type PressAnimation,
} from '@/lib/pressAnimation'
import { APP_NAME } from '@/lib/app'
import { pickedText } from '@/lib/pickedFile'
import { settingsHref, settingsTabsFor, type SettingsTab } from '@/lib/routes'
import { downloadExport, parseExport, type ExportData, type ParseError } from '@/lib/transfer'
import { PAGE_DIALOG } from '@/components/ui/dialog'
import AppPageHead from '@/components/AppPageHead.vue'
import { Button } from '@/components/ui/button'
import { DayMarkDrawing } from '@/components/ui/day-mark'
import { InlineMessage } from '@/components/ui/inline-message'
import {
  RadioCard,
  RadioCardRecommendedSwatch,
  RadioCardSwatch,
  RadioCardTodaySwatch,
} from '@/components/ui/radio-card'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import ConnectionsSection from '@/components/ConnectionsSection.vue'
import { useMediaQuery } from '@/composables/useMediaQuery'

/** The tabs' names (K119): the same words as their sections' headings. */
const TAB_NAMES: Record<SettingsTab, string> = {
  appearance: 'Appearance',
  'daily-goal': 'Daily goal',
  data: 'Your data',
  connections: 'Connections',
  labs: 'Labs',
}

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

const IMPORT_ERRORS: Record<ParseError | 'read', string> = {
  json: `That file isn’t a ${APP_NAME} export.`,
  format: `That file isn’t a ${APP_NAME} export.`,
  version:
    'That export comes from a newer version of the app. Reload this page, then import it again.',
  read: 'That file couldn’t be read.',
}

const IMPORT_FAILED: Record<
  'offline' | 'server' | 'auth' | 'quota' | 'too-large' | 'error',
  string
> = {
  offline: 'Can’t reach the server, so nothing was imported. Try again when you’re online.',
  server: 'The server had a problem, so nothing was imported. Try again in a while.',
  auth: 'Your session has ended. Sign in again, then import the file.',
  quota: 'Your account is full, so nothing was imported.',
  'too-large': 'That file is larger than 6 MB, the most an import can be, so nothing was imported.',
  error: 'The server refused the import, so nothing changed. Try again, or export a new file.',
}

const EXPORT_WITHOUT_HISTORY =
  'Exported without your Ask conversations and programmes, because the server couldn’t be reached.'

const store = usePlannerStore()
const ask = useAskStore()
const programmes = useProgrammesStore()
const session = useSessionStore()
const sync = useSyncStore()
const heading = useTemplateRef<InstanceType<typeof AppPageHead>>('heading')
const headingId = useId()
const ids = {
  look: useId(),
  dailyGoal: useId(),
  data: useId(),
  connections: useId(),
  labs: useId(),
}

/**
 * In the PageDialog on a laptop (K339): the dialog's head holds the title and ×, so there is no
 * arrow back and no `<h1>`; the tabs are upright down the left and the open tab's section scrolls
 * beside them. Folded, it is a page. A window that narrows to folded with the dialog open keeps
 * the dialog, its tabs back in a row.
 */
const inDialog = inject(PAGE_DIALOG, null) !== null
const folded = useMediaQuery(FOLDED)
const upright = computed(() => inDialog && !folded.value)
/**
 * A section: on the page a row, its heading in the week's name column and its settings beside it;
 * in the dialog its heading over its settings, 24u apart (mockup 261218-settings-profile-modals).
 */
const sectionClass = computed(() =>
  upright.value
    ? 'flex flex-col gap-[calc(var(--u)*24)] pt-[calc(var(--u)*12)] pb-(--set-sec-y)'
    : 'grid grid-cols-[var(--grid-name-w)_minmax(0,1fr)] items-start py-(--set-sec-y) folded:flex folded:flex-col folded:items-stretch folded:gap-4',
)
const root = useTemplateRef<HTMLElement>('root')
/** The dialog's part that scrolls: back at its top on each tab. */
const part = useTemplateRef<HTMLElement>('part')

// Arriving on the page moves focus to its heading, so a screen reader starts at the top. In the
// dialog it goes to the open tab, so the arrow keys move between the tabs at once.
onMounted(() => {
  if (heading.value) heading.value.focus()
  else root.value?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus()
})

/**
 * The open tab (K119), which the address names. Choosing one writes its address in place of the
 * current one, so a reload keeps the tab and the browser's Back still leaves the page. A guest has
 * no Connections tab (the visitor demo): its address opens the first tab.
 */
const tab = defineModel<SettingsTab>('tab', { required: true })
const tabs = computed(() => settingsTabsFor(session.isGuest))
const openTab = computed({
  get: () => (tabs.value.includes(tab.value) ? tab.value : tabs.value[0]!),
  set: (value: string) => {
    const next = tabs.value.find((t) => t === value)
    if (!next || next === tab.value) return
    tab.value = next
    history.replaceState(history.state, '', settingsHref(next))
  },
})
watch(openTab, () => {
  if (part.value) part.value.scrollTop = 0
})

/** Daily goal (K85): the switch reads and sets the store's, which syncs with the account. */
const dailyGoal = computed({
  get: () => store.dailyGoal,
  set: (on: boolean) => store.setDailyGoal(on),
})
const dailyGoalHint = useId()

/** Shade even weeks: the switch reads and sets the store's, which syncs with the account. */
const shadeWeeks = computed({
  get: () => store.shadeWeeks,
  set: (on: boolean) => store.setShadeWeeks(on),
})
const shadeWeeksHint = useId()

const fileInput = ref<HTMLInputElement | null>(null)
/** A parsed file waiting for "Import". */
const pending = ref<ExportData | null>(null)
const notice = ref<{ tone: 'error' | 'success' | 'info'; text: string } | null>(null)
const importing = ref(false)
const summary = useImportSummary()

const theme = computed({
  get: () => store.theme,
  set: (value: string) => store.setTheme(value as Theme),
})
/** Week title (K131): "Date" or "Week number" (John's words). It is saved with the account (K132). */
const WEEK_TITLE_OPTIONS = [
  { value: 'dates', label: 'Date' },
  { value: 'number', label: 'Week number' },
]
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

/**
 * The plans, marks, item details and settings as this device has them, unsynced changes included, plus Ask's
 * conversations, the programme library and the runs, which only the server keeps: its own export
 * carries them (docs/api.md §3), so one read fetches them all. Without a server the file still
 * downloads, without them, and says so.
 */
async function exportData(): Promise<void> {
  notice.value = null
  const file = sync.exportFile()
  const res = await request<Record<string, unknown>>('GET', '/export', undefined, {
    'X-Expected-User': session.user ?? '',
  })
  // A file without a list reads as one from before it (transfer.ts), so none means no key.
  const lists = ['conversations', 'programmes', 'runs'].flatMap((key) => {
    const list = res.ok ? res.data[key] : undefined
    return Array.isArray(list) && list.length ? [[key, list]] : []
  })
  downloadExport({ ...file, ...(Object.fromEntries(lists) as object) })
  if (!res.ok) notice.value = { tone: 'info', text: EXPORT_WITHOUT_HISTORY }
}

async function onFile(ev: Event): Promise<void> {
  const picked = await pickedText(ev)
  if (picked === null) return
  pending.value = null
  notice.value = null
  if (picked === 'failed') {
    notice.value = { tone: 'error', text: IMPORT_ERRORS.read }
    return
  }
  const result = parseExport(picked.text)
  if (!result.ok) {
    notice.value = { tone: 'error', text: IMPORT_ERRORS[result.error] }
    return
  }
  // The summary counts only the file's conversations and programmes the account doesn't have yet.
  await Promise.all([
    result.data.conversations?.length ? ask.loadList() : null,
    result.data.programmes?.length ? programmes.loadPage() : null,
  ])
  if (!summary.addsAnything(result.data)) {
    notice.value = {
      tone: 'success',
      text: 'Nothing new: everything in that file is already here.',
    }
    return
  }
  pending.value = result.data
}

/** Merge the file on the server (one request, never deleting), then show the result. */
async function confirmImport(data: ExportData): Promise<void> {
  if (importing.value) return
  importing.value = true
  const outcome = await sync.importFile(data)
  importing.value = false
  if (outcome.ok) {
    pending.value = null
    notice.value = { tone: 'success', text: 'Imported.' }
  } else {
    notice.value = { tone: 'error', text: IMPORT_FAILED[outcome.code] }
  }
}
</script>

<!--
  Settings (brand/design-system/project/components/SettingsPage), at #/settings: on a laptop in the
  wide PageDialog (K339), its tabs upright down the left and the open tab's section beside them;
  folded a page with no Header (K52): the page's top line (AppPageHead, K397), then a tab per section
  (K119, the Tabs card):
  Appearance (Week title, Week view, Marks, Rest days and Rest day colour (K218), Press animation
  (K205), then Theme, K136), Daily goal (K85), Your data and Connections (ConnectionsSection) and Labs (Activity sections, Names under the icons, Today's highlight),
  each at #/settings/<tab>. My goals, Your limits and the account are on the Profile page (K106,
  K107). The daily targets are set in Edit plan (K56). Full width in rows like the week (K51): the
  open section's heading in the week's name column, its settings beside it, controls beside their
  words (K53). The tab bar's rule stands in for the row's top rule. Settings
  take effect at once; there is no Save.
-->
<template>
  <div
    ref="root"
    class="flex flex-col"
    :class="inDialog ? 'min-h-0 flex-1' : 'pb-[calc(var(--u)*64)]'"
    :data-page-column="inDialog ? undefined : ''"
    data-slot="settings-page"
    data-testid="settings-page"
    data-noprint
  >
    <AppPageHead v-if="!inDialog" ref="heading" title="Settings" :heading-id="headingId" />

    <Tabs
      v-model="openTab"
      :orientation="upright ? 'vertical' : 'horizontal'"
      :class="
        upright
          ? 'grid min-h-0 flex-1 grid-cols-[calc(var(--u)*208)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)]'
          : inDialog && 'min-h-0 flex-1'
      "
    >
      <TabsList
        :aria-labelledby="inDialog ? undefined : headingId"
        :aria-label="inDialog ? 'Settings' : undefined"
        :class="
          upright
            ? 'py-[calc(var(--u)*16)] pl-[max(24px,calc(var(--u)*32))]'
            : inDialog
              ? 'shrink-0 gap-x-[calc(var(--u)*32)] px-4'
              : 'gap-x-[calc(var(--u)*32)]'
        "
      >
        <TabsTrigger
          v-for="t in tabs"
          :key="t"
          :value="t"
          class="text-(length:--set-text) leading-[1.35]"
          :data-testid="`settings-tab-${t}`"
        >
          {{ TAB_NAMES[t] }}
        </TabsTrigger>
      </TabsList>

      <!-- The dialog's part that scrolls, the open tab's section in it; on the page, no box. -->
      <div
        ref="part"
        :data-slot="inDialog ? 'page-dialog-part' : undefined"
        :class="
          inDialog
            ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-[max(24px,calc(var(--u)*32))] pt-[calc(var(--u)*4)] pb-[max(24px,calc(var(--u)*32))] folded:px-4'
            : 'contents'
        "
      >
        <TabsContent value="appearance">
          <section :aria-labelledby="ids.look" :class="sectionClass">
            <h2 :id="ids.look" class="title-2 text-(length:--set-h2) leading-tight text-ink">
              Appearance
            </h2>
            <div class="flex min-w-0 flex-col gap-(--set-gap)">
              <SegmentedControl
                v-model="weekTitle"
                label="Week title"
                :options="WEEK_TITLE_OPTIONS"
                data-testid="week-title-control"
              />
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
                        <span
                          class="h-[18px] font-serif text-[15px] leading-[18px] text-rest italic"
                          >{{ day === 'Wed' ? 'rest' : '' }}</span
                        >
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
          </section>
        </TabsContent>

        <TabsContent value="daily-goal">
          <section :aria-labelledby="ids.dailyGoal" :class="sectionClass">
            <h2 :id="ids.dailyGoal" class="title-2 text-(length:--set-h2) leading-tight text-ink">
              Daily goal
            </h2>
            <!-- Daily goal (K85): the Switch with its hint under it. -->
            <div class="flex min-w-0 flex-col items-start gap-[calc(var(--u)*6)]">
              <Switch
                v-model="dailyGoal"
                label="Daily goal"
                class="-ml-2"
                :aria-describedby="dailyGoalHint"
                data-testid="daily-goal"
              />
              <p
                :id="dailyGoalHint"
                class="caption max-w-[60ch] text-(length:--set-caption) leading-[1.35] text-ink-secondary"
              >
                How many exercises and foods to mark each day. A day that reaches it turns green.
              </p>
            </div>
          </section>
        </TabsContent>

        <TabsContent value="data">
          <section :aria-labelledby="ids.data" :class="sectionClass">
            <h2 :id="ids.data" class="title-2 text-(length:--set-h2) leading-tight text-ink">
              Your data
            </h2>
            <div class="flex min-w-0 flex-col gap-(--set-gap)">
              <!-- The text, then its buttons beside it (K53). -->
              <div class="flex flex-wrap items-center gap-x-(--set-gap) gap-y-3">
                <p
                  class="body max-w-[34ch] text-(length:--set-text) leading-normal text-ink-secondary"
                >
                  Export saves everything to a file.<template v-if="!session.isGuest">
                    Import adds a file’s plans and marks to yours.</template
                  >
                </p>
                <div role="group" :aria-labelledby="ids.data" class="flex flex-wrap gap-3">
                  <Button @click="exportData"><Download :stroke-width="1.5" />Export</Button>
                  <!-- A guest can't import (the visitor demo): the API refuses it. -->
                  <Button v-if="!session.isGuest" @click="fileInput?.click()"
                    ><Upload :stroke-width="1.5" />Import…</Button
                  >
                  <input
                    v-if="!session.isGuest"
                    ref="fileInput"
                    type="file"
                    accept=".json,application/json"
                    class="hidden"
                    aria-label="Export file to import"
                    data-testid="import-file"
                    @change="onFile"
                  />
                </div>
              </div>
              <div
                v-if="pending"
                class="flex flex-col gap-2"
                role="group"
                aria-label="Confirm import"
              >
                <p
                  class="body text-(length:--set-text) leading-normal text-ink"
                  data-testid="import-summary"
                >
                  {{ summary.describe(pending) }}
                </p>
                <div class="flex gap-3">
                  <Button @click="pending = null">Cancel</Button>
                  <Button variant="primary" :busy="importing" @click="confirmImport(pending)">
                    Import
                  </Button>
                </div>
              </div>
              <InlineMessage v-if="notice" :tone="notice.tone" data-testid="import-notice">
                {{ notice.text }}
              </InlineMessage>
            </div>
          </section>
        </TabsContent>

        <TabsContent v-if="!session.isGuest" value="connections">
          <section :aria-labelledby="ids.connections" :class="sectionClass">
            <h2 :id="ids.connections" class="title-2 text-(length:--set-h2) leading-tight text-ink">
              Connections
            </h2>
            <ConnectionsSection />
          </section>
        </TabsContent>

        <TabsContent value="labs">
          <section :aria-labelledby="ids.labs" :class="sectionClass">
            <h2 :id="ids.labs" class="title-2 text-(length:--set-h2) leading-tight text-ink">
              Labs
            </h2>
            <!-- Designs still being tried: the interface's size on a laptop (K410), and the names'
                 and the sidebar's shares of it (K391); how much scrolling the next
                 tracker takes (K500); how much of the page Today's
                 tiles take (K440); the activity page's sections, in one of three looks, and its group;
                 then names under the bar's and the band's icons (K336) and
                 today's highlight (K363), each on its own. -->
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
                  The colour of the boxes on an activity’s recommended days. Pick the days on the
                  activity’s page.
                </p>
              </div>
            </div>
          </section>
        </TabsContent>
      </div>
    </Tabs>
  </div>
</template>

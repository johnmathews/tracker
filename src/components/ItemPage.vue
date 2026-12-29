<script setup lang="ts">
import {
  computed,
  inject,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  reactive,
  ref,
  useId,
  useTemplateRef,
  watch,
  watchEffect,
} from 'vue'
import { Check, CircleMinus, List, Plus, Trash2 } from '@lucide/vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { useDetailsStore } from '@/stores/details'
import { useSamePerson } from '@/composables/samePerson'
import { useItemSource } from '@/composables/itemSource'
import { useExerciseForm } from '@/composables/exerciseForm'
import { useCardioForm } from '@/composables/cardioForm'
import { useConfirm } from '@/composables/useConfirm'
import { useMeasureForm } from '@/composables/measureForm'
import {
  cardioPlanErrors,
  exercisePlanErrors,
  hasPlanErrors,
  measurePlanErrors,
} from '@/composables/planErrors'
import { dayMonth } from '@/lib/dates'
import { itemHistory, latestPlanWith, weekMonday } from '@/lib/history'
import { renderNote } from '@/lib/markdown'
import { detailsIdProblem } from '@/lib/problems'
import { itemHref, leaveForWeek, webHost } from '@/lib/routes'
import {
  MAX_DETAILS_NOTES,
  MAX_FIELD,
  NOTES_COUNT_FROM,
  codePoints,
  type Cardio,
  type Exercise,
  type Food,
  type Weekday,
} from '@/lib/storage'
import { LOG_OPTIONS, MEASURE_LABELS, logMeasureOf, measureOf } from '@/lib/trackerTypes'
import { DAY_FIELDS, dayValue } from '@/lib/plans'
import { weekGoalFrom } from '@/lib/tracker'
import {
  changeSentence,
  daysText,
  fromDayLine,
  fromDayOptions,
  goalDaysText,
  goalSentence,
  type DayPlan,
} from '@/lib/words'
import { BODY, H2, LEDE, PAIRS, SECTION } from '@/lib/itemPage'
import { LABEL_COLUMN } from '@/lib/labelColumn'
import {
  columnsOf,
  leaveOut,
  putBack,
  showSection,
  shownSections,
  type Arrangement,
  type SectionKey,
} from '@/lib/itemSections'
import { groupKey } from '@/lib/rowOrder'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { useTileArrange } from '@/composables/tileArrange'
import { useAnnouncer } from '@/composables/carry'
import { FOLDED } from '@/lib/folded'
import ItemProgramme from '@/components/ItemProgramme.vue'
import ItemWork from '@/components/ItemWork.vue'
import PlanFields, { type PlanErrors } from '@/components/PlanFields.vue'
import RecentWeeks from '@/components/RecentWeeks.vue'
import { Button } from '@/components/ui/button'
import { RowGrip, TILE_GRIP_HELP, TILE_GRIP_HELP_FOLDED } from '@/components/ui/row-grip'
import { InlineMessage } from '@/components/ui/inline-message'
import { Switch } from '@/components/ui/switch'
import { NotesEditor } from '@/components/ui/notes-editor'
import { TextField } from '@/components/ui/text-field'
import { TextLink } from '@/components/ui/text-link'
import { Tooltip } from '@/components/ui/tooltip'
import { DaysField } from '@/components/ui/days-field'
import { PAGE_DIALOG } from '@/components/ui/dialog'
import { TitleField } from '@/components/ui/title-field'
import { GroupField, groupMatesLine } from '@/components/ui/group-field'
import { FromDay } from '@/components/ui/from-day'

const props = defineProps<{
  /** The item's tracker id. */
  section: string
  /**
   * The item's id; App opens the page only for an item in the week or in some week's plan. None
   * at `#/new/<section>`: the page of an item that doesn't exist yet, added once it has a name
   * (K259).
   */
  itemId?: string
  /** A style-guide example: it doesn't take focus as it arrives. */
  example?: boolean
}>()

const emit = defineEmits<{
  /**
   * Escape in the name with nothing to put back: the person means to leave (W8). App closes the
   * modal, as Escape anywhere else in it does; the name's own Escape never reaches the modal.
   */
  close: []
  /**
   * Add another, on an item just added here (K332): App opens a fresh new item page for the same
   * tracker in the same modal.
   */
  another: []
}>()

/** The PageDialog the page is in (K319), whose title is the kind; none in the style guide. */
const dialog = inject(PAGE_DIALOG, null)
/** The dialog's foot, for Options, Remove and Save (K332, K385); elsewhere they end the page. */
const footTarget = dialog?.foot ?? null
/** Folded (a phone, an iPad held upright): one column, and the name leads the body (K327, K330). */
const folded = useMediaQuery(FOLDED)
/**
 * On a laptop, the compact modal's head holds the name, under the kind (K330), and in the name
 * line the group (K407); else the page.
 */
const headName = computed(() => (!folded.value && dialog?.name) || null)

// Each field's label beside its value, in the label column (K321).
provide(LABEL_COLUMN, true)

/** Notes within 20,000 characters that the API still can't store (32 KB), as the dialogs say. */
const NOTES_TOO_BIG = 'These notes are too long to save. Shorten them.'
/** A field within 500 characters whose document the API can't store, beside long notes. */
const DETAILS_TOO_BIG = 'These details are too long to save. Shorten them or the notes.'

const planner = usePlannerStore()
/**
 * How the page sets its sections apart (K326, the Labs tab in Settings): tiles, dividers or header
 * bands, the account's setting; tiles until it is known.
 */
const sectionLook = computed(() => planner.sectionLook)
const trackers = useTrackersStore()
const details = useDetailsStore()
const source = useItemSource()
const heading = useTemplateRef<HTMLHeadingElement>('heading')
const root = useTemplateRef<HTMLElement>('root')
/** A line across the page, no height: the page's content width alone (K348). */
const widthGauge = useTemplateRef<HTMLElement>('widthGauge')
/** The plan's numbers turn to rows under this much of the page's content (K348). */
const NARROW_PLAN = 440
/**
 * The page's content is under 440px wide (K348, mockup 261219-phone-plan-fields): the plan's
 * numbers are rows, each label beside a short box, rather than the table, which needs 404px with
 * its tile (cardio's). Measured on the page itself, its `@container`, so a narrow dialog on any
 * device gets the rows, and a phone on its side or a laptop keeps the table. One set of boxes
 * either way: the switch is the page's, not two copies hidden by CSS. It watches a line of no
 * height across the page, so the rows' own height never reports back as a change. Until a width
 * is known (no ResizeObserver, or nothing laid out) the table stays.
 */
const narrowPlan = ref(false)
watch(
  widthGauge,
  (el, _, onCleanup) => {
    if (!el || typeof ResizeObserver === 'undefined') return
    const sizes = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 0
      narrowPlan.value = width > 0 && width < NARROW_PLAN
    })
    sizes.observe(el)
    onCleanup(() => sizes.disconnect())
  },
  { immediate: true, flush: 'post' },
)
/** The item's id: the address's, or the one a new item got when its name went in (K259). */
const createdId = ref<string | null>(null)
const itemId = computed(() => props.itemId ?? createdId.value)
/** An item that doesn't exist yet, at `#/new/<section>`: nothing is saved until it has a name. */
const isNew = computed(() => itemId.value === null)
/** Added on this page: the week line says so until the page is left (K259). */
const justAdded = ref(false)
const ids = {
  notes: useId(),
  plan: useId(),
  weeks: useId(),
  details: useId(),
  group: useId(),
  form: useId(),
  name: useId(),
  remove: useId(),
}

/** The tracker's kind: its labels and fields (src/lib/trackerTypes.ts). */
const type = computed(() => trackers.typeOf(props.section))
/** A strength or mobility item: an exercise's plan fields (a mobility item's without weight). */
const isExercise = computed(() => type.value.plan === 'exercise')
const isCardio = computed(() => type.value.plan === 'cardio')
/** A food or a habit, whose plan has a measure (K424). */
const isFood = computed(() => type.value.plan === 'food')
const src = computed(() => source(props.section))
/** An activity of a programme tracker: its plan is the programme's (spec §9.4). */
const programme = computed(() => trackers.isProgramme(props.section))
/**
 * The item in the week the page was opened from (the week the planner shows), if it's there. A
 * programme's item counts as not in the week: renaming and Remove would edit its plan, which only
 * its programme changes (spec §9.5).
 */
const inWeek = computed(() =>
  programme.value ? null : (src.value.items.find((it) => it.id === itemId.value) ?? null),
)
/**
 * A page with no Save, a programme's activity or one not in the week shown, keeps the dialog's ×
 * on a laptop, its one visible way out (K404).
 */
watchEffect(() => dialog?.keepClose(!inWeek.value && !isNew.value))
/**
 * The day picked from Change day (K286), 0 for Monday, for the week on show; null until a pick.
 * Another week, or leaving the page, starts again at the default.
 */
const pickedDay = ref<number | null>(null)
watch(
  () => planner.weekKey,
  () => (pickedDay.value = null),
)
/**
 * The day an edit counts from (docs/architecture.md §2, K286): the day picked, else today in the
 * current week and Monday in any other. The plan's fields show the item as it stands that day,
 * and an edit to them counts from it: the days before keep theirs.
 */
const fromDay = computed(() => pickedDay.value ?? src.value.fromDay)
const planItem = computed(() =>
  inWeek.value
    ? (src.value.dayItems(fromDay.value).find((it) => it.id === itemId.value) ?? inWeek.value)
    : null,
)

/** Today's place in the week on show, 0 for Monday; null on another week. */
const todayIndex = computed(() =>
  planner.weekKey === planner.currentWeekKey ? (planner.now.getDay() + 6) % 7 : null,
)
/** The item in the week on each day, Monday first, as its day values make it. */
const weekItems = computed(() =>
  inWeek.value
    ? [0, 1, 2, 3, 4, 5, 6].map(
        (d) => src.value.dayItems(d).find((it) => it.id === itemId.value) ?? inWeek.value!,
      )
    : null,
)
/** Each day's values of the fields that follow the day (`DAY_FIELDS`), Monday first. */
const dayPlans = computed<DayPlan[] | null>(
  () =>
    weekItems.value?.map((it) =>
      Object.fromEntries(DAY_FIELDS[type.value.id].map((f) => [f, dayValue(it, f)])),
    ) ?? null,
)
/** The change in force (K288): the one sentence, or null for a week the same every day. */
const changeWords = computed(() =>
  dayPlans.value
    ? changeSentence(dayPlans.value, planner.monday, todayIndex.value, {
        steps: (inWeek.value as Exercise).measure === 'steps',
        unit: (inWeek.value as Food).unit,
      })
    : null,
)
/** The week's goal and how its days count, when Times a week changed in it (K288). */
const goalWords = computed(() => {
  const targets = dayPlans.value?.map((p) => p.target as number)
  return targets ? goalSentence(targets, weekGoalFrom(targets)) : null
})
/** The day the last change in the week counts from (1 for Tuesday to 6 for Sunday), or null. */
const changeDay = computed(() => {
  const plans = dayPlans.value
  if (!plans) return null
  for (let d = 6; d > 0; d--) {
    if (Object.keys(plans[d]!).some((f) => plans[d]![f] !== plans[d - 1]![f])) return d
  }
  return null
})
/** FromDay's words (K286), or the change in force in their place (K288). */
const fromWords = computed(
  () => changeWords.value ?? fromDayLine(planner.monday, fromDay.value, todayIndex.value),
)
/** Change day's rows: today and the days before it, or every day of another week. */
const fromOptions = computed(() =>
  fromDayOptions(planner.monday, todayIndex.value, changeDay.value ?? undefined),
)

/**
 * A day picked from Change day (K286): every edit on the page counts from it. With a change in
 * force (K288), the pick moves that change to the day: the change is taken back from its day, to
 * the values of the day before it, then made again from the day picked. Only the fields that
 * change on that day move, so an earlier change of another field stays where it was.
 */
function onPickDay(day: number): void {
  pickedDay.value = day
  const from = changeDay.value
  const plans = dayPlans.value
  if (from === null || day === from || !weekItems.value || !plans) return
  const id = inWeek.value!.id
  const before = weekItems.value[from - 1]!
  const after = weekItems.value[from]! as Record<string, unknown>
  const moved = Object.keys(plans[from]!).filter((f) => plans[from]![f] !== plans[from - 1]![f])
  trackers.updateItem(props.section, id, before, from)
  const onDay = trackers.dayItemsOf(props.section, day).find((it) => it.id === id)!
  const next: Record<string, unknown> = { ...onDay }
  for (const f of moved) {
    if (Object.hasOwn(after, f)) next[f] = after[f]
    else delete next[f]
  }
  trackers.updateItem(props.section, id, next as typeof onDay, day)
}
/**
 * The Group field (K280): a strength or mobility item's, in the week or new, not a programme's.
 * A new item's field waits for its name, since until then there is nothing to group.
 */
const groupable = computed(
  () => isExercise.value && !programme.value && (!!inWeek.value || isNew.value),
)
const groupValue = computed(() => {
  const it = inWeek.value as { group?: string } | null
  return it?.group ?? ''
})
/** Into the group named, at its top, or out of its group for "" (K280). Saved like the plan. */
function onGroup(name: string): void {
  if (itemId.value && samePerson()) trackers.setGroup(props.section, itemId.value, name)
}
/**
 * Where the group shows (Settings › Labs, Activity group): in brackets after the name (`name`,
 * K407, every account's until it picks) or as a Group section (`section`, K408).
 */
const groupInSection = computed(() => planner.groupLayout === 'section')
/** Option 1 (K407): the group in the name line, for an item that can be grouped. */
const groupInName = computed(() => groupable.value && !groupInSection.value)
/**
 * Option 2 (K408): the type's pages have a Group section to arrange, a strength or mobility
 * type's in the Section layout. The page draws it for an item that can be grouped.
 */
const groupTile = computed(() => groupInSection.value && isExercise.value)
/** The group's other activities in the week, in plan order, for the Group section's line (K408). */
const groupMates = computed(() => {
  const key = groupKey(groupValue.value)
  if (!key) return []
  return src.value.items
    .filter(
      (it) => it.id !== itemId.value && groupKey((it as { group?: string }).group ?? '') === key,
    )
    .map((it) => it.name)
})

/** The item in the week, a programme's too: its name. */
const ownItem = computed(() => src.value.items.find((it) => it.id === itemId.value) ?? null)
/** Its plan closest to the week opened (the latest before it, else the earliest after), shown
 * read-only when it isn't in the week (an old address, or an item since removed). */
const latest = computed(() =>
  itemId.value === null ? null : latestPlanWith(src.value.plans, itemId.value, planner.weekKey),
)
/**
 * The item as the page shows it: its name. Null once no plan holds it (another tab
 * removed it): App goes back to the week then, and until it does the page shows nothing.
 */
const shown = computed(() => ownItem.value ?? latest.value?.item ?? null)
/**
 * The activity's Work chart (K289): a plain strength, mobility or cardio activity's, once it
 * exists. A run counts days of recovery, not an amount, so it has none, nor has a food.
 */
const workable = computed(() => {
  if (isNew.value || programme.value || type.value.plan === 'food' || !shown.value) return false
  return !(isExercise.value && measureOf(shown.value as Exercise) === 'run')
})

// Arriving here moves focus to the item's name, so a screen reader starts there (ItemPage card).
// A new item opens at the top with the cursor in its name, the one thing it needs (K258).
onMounted(async () => {
  if (props.example) return
  // In the modal's head on a laptop (K330), the name arrives once the head's place is there.
  if (headName.value) await nextTick()
  // In the modal: nothing moves the week behind it (W8).
  if (isNew.value) titleField.value?.focus()
  else heading.value?.focus({ preventScroll: true })
})

/* ---- This week's plan: the Edit dialog's controls, each change applied at once (D4). ---- */

const isCurrent = computed(() => planner.weekKey === planner.currentWeekKey)
const weekName = computed(() => dayMonth(planner.monday))
const planHeading = computed(() => {
  if (programme.value) return 'Programme'
  if (!inWeek.value && !isNew.value) return 'Latest plan'
  return isCurrent.value ? 'This week’s plan' : `Plan for the week of ${weekName.value}`
})
/**
 * The item isn't in the week opened (an old address, or an item since removed): its plan, notes
 * and details show read-only, from the closest earlier week whose plan holds it, else the
 * earliest later one (F4, K196).
 */
const absent = computed(() => !ownItem.value && latest.value !== null)
/**
 * One line under the name, for the whole page (option B, mockup 261129-week-notes): which week's
 * notes and details the page shows and how far an edit reaches, said only where it is news. An
 * edit on a week before this one changes only that week (D5). On this week or a later one it
 * carries on into the weeks after, as a person expects, and the line is left out (K318). For an
 * item not in the week, it says whose plan, notes and details are showing instead. A new item has
 * no line until its name adds it (K324).
 */
const weekLine = computed(() => {
  if (isNew.value) return ''
  const plan = isCurrent.value ? 'this week’s plan' : `the plan for the week of ${weekName.value}`
  // No plan holds it any more (another tab removed it): App leaves, and the page shows nothing.
  if (!shown.value) return ''
  if (absent.value) {
    const where = isCurrent.value
      ? 'this week’s plan'
      : `the plan for the week of ${weekName.value}`
    const from = dayMonth(weekMonday(latest.value!.week))
    return `${shown.value!.name} isn’t in ${where}. Its plan, notes and details are from the week of ${from}.`
  }
  const earlier = planner.weekKey < planner.currentWeekKey
  const reach = earlier ? 'Changes apply to that week only.' : 'Changes also apply to later weeks.'
  if (justAdded.value) return `Added to ${plan}. ${reach}`
  return earlier ? `Notes and details for the week of ${weekName.value}. ${reach}` : ''
})

/** Every save below asks this first: a page can close because someone else signed in. */
const samePerson = useSamePerson()

const form = useExerciseForm()
/** A cardio item's time and distance (K90). */
const cardioForm = useCardioForm()
/** A food's or a habit's measure (K424). */
const measureForm = useMeasureForm()
const planKind = computed(() => type.value.plan)
const planErrors = reactive<PlanErrors>({})
/** A new item's Times a week, until it is added (the kind's starting goal). */
const newTarget = ref(type.value.newTarget)
/** The plan item as this page last left it: a change from anywhere else reloads the controls. */
let planSeen = ''
const planJson = () => JSON.stringify(planItem.value)
/** The controls as they were last loaded or saved: they differ while a number is being typed. */
let formSeen = ''
const formJson = () =>
  JSON.stringify((isCardio.value ? cardioForm : isExercise.value ? form : measureForm).value())
/** The plan's fields: a list, as every ref in the sections' loop is, of the one that shows. */
const planFields = useTemplateRef<InstanceType<typeof PlanFields>[]>('planFields')

function loadPlan(): void {
  if (planItem.value && isCardio.value) cardioForm.load(planItem.value as Cardio)
  else if (isFood.value) measureForm.load((planItem.value as Food | null) ?? undefined)
  else if (planItem.value) form.load(planItem.value as Exercise)
  // A new exercise starts at one set of one rep, Reps, Per set, no weight (K104).
  else if (isNew.value) form.load()
  planErrors.sets = planErrors.reps = planErrors.weight = undefined
  planErrors.minutes = planErrors.distance = undefined
  planErrors.perDay = planErrors.unit = undefined
  planSeen = planJson()
  formSeen = formJson()
}
watch(planJson, (now) => {
  if (now !== planSeen) loadPlan()
})
loadPlan()

/** The cardio item's controls changed: this week's plan takes them, unless a number isn't valid. */
function applyCardio(): void {
  Object.assign(planErrors, cardioPlanErrors(cardioForm))
  // A new item keeps its plan in the form until it is added.
  if (hasPlanErrors(planErrors) || isNew.value) return
  const item = planItem.value!
  trackers.updateItem(
    props.section,
    item.id,
    { ...cardioForm.value(), name: item.name, target: item.target },
    fromDay.value,
  )
  planSeen = planJson()
}

/** The food's or habit's controls changed: this week's plan takes them, unless a number isn't valid. */
function applyMeasure(): void {
  Object.assign(planErrors, measurePlanErrors(measureForm))
  if (hasPlanErrors(planErrors) || isNew.value) return
  const item = planItem.value!
  trackers.updateItem(
    props.section,
    item.id,
    { ...measureForm.value(), name: item.name, target: item.target },
    fromDay.value,
  )
  planSeen = planJson()
}

/** The exercise's controls changed: this week's plan takes them, unless a number isn't valid. */
function applyPlan(): void {
  Object.assign(planErrors, exercisePlanErrors(form))
  if (hasPlanErrors(planErrors) || isNew.value) return
  const item = planItem.value!
  trackers.updateItem(
    props.section,
    item.id,
    { ...form.value(), name: item.name, target: item.target },
    fromDay.value,
  )
  planSeen = planJson()
}

function onPlanChange(): void {
  if (!samePerson()) return
  if (isCardio.value) applyCardio()
  else if (isExercise.value) applyPlan()
  else applyMeasure()
  if (!hasPlanErrors(planErrors)) formSeen = formJson()
}
/**
 * Saves the plan's numbers still being typed. A box saves on `change`, which Safari doesn't send
 * when the box goes with its page.
 */
function savePlan(): void {
  if (!inWeek.value) return
  if (formJson() !== formSeen) onPlanChange()
  planFields.value?.[0]?.saveTimes()
}
/** Times a week, through the dialog's goal action, counted from the day the page edits from. */
function onTarget(value: number): void {
  if (!samePerson()) return
  if (isNew.value) {
    newTarget.value = value
    return
  }
  src.value.changeTarget(itemId.value!, value - planItem.value!.target, fromDay.value)
  planSeen = planJson()
}

/** The closest plan as words, for an item not in the week: each label over its value. */
const latestRows = computed<[string, string][]>(() => {
  const item = latest.value!.item
  const rows: [string, string][] = []
  if (isExercise.value) {
    const e = item as Exercise
    const measure = measureOf(e)
    // A run has no sets, amount or sides (K239): its Measure, weight and goal.
    const run = measure === 'run'
    if (e.sets && !run) rows.push(['Sets', String(e.sets)])
    rows.push(['Measure', MEASURE_LABELS[measure]])
    if (e.duration && !run) rows.push(['Seconds', String(e.duration)])
    else if (e.reps && !run) rows.push([measure === 'steps' ? 'Steps' : 'Reps', String(e.reps)])
    if (type.value.weighted) rows.push(['Weight in kg', e.weight ? String(e.weight) : 'Bodyweight'])
    if (!run) rows.push(['Sides', e.perSide ? 'Each side' : 'Per set'])
  }
  if (isCardio.value) {
    const c = item as Cardio
    if (c.duration) rows.push(['Minutes', String(Math.round((c.duration / 60) * 100) / 100)])
    if (c.distance) rows.push(['Distance in km', String(c.distance)])
  }
  if (isFood.value) {
    const f = item as Food
    const measure = logMeasureOf(f)
    rows.push(['Measure', LOG_OPTIONS.find((o) => o.value === measure)!.label])
    // The goal in the words its boxes are set in (K428).
    const days = `${f.target} ${f.target === 1 ? 'day' : 'days'} a week`
    const aDay = `${f.perDay}${f.unit ? ` ${f.unit}` : ''} a day`
    rows.push(['Goal', measure === 'count' ? `${aDay}, on ${days}` : days])
  } else rows.push(['Times a week', String(item.target)])
  if (recommended.value.length) rows.push(['Recommended', daysText(recommended.value)])
  return rows
})

/* ---- The name as its field (K257), and Remove, the same in Edit plan and outside it (K120). ---- */

const titleField = useTemplateRef<InstanceType<typeof TitleField>>('titleField')
/** The name in the title's field: the stored name, until it is typed in; empty for a new item. */
const nameDraft = ref(inWeek.value?.name ?? '')
const nameError = ref<string | undefined>()
// A name typed into an empty one clears "Enter a name.".
watch(nameDraft, (now) => {
  if (now.trim()) nameError.value = undefined
})
/** The stored name the field last showed: a change from elsewhere replaces a draft still the same. */
let nameFrom = nameDraft.value
watch(
  () => inWeek.value?.name,
  (now) => {
    // Another tab took the item out of the week: the title is the plain name again.
    if (now === undefined) {
      nameError.value = undefined
      return
    }
    if (nameDraft.value === nameFrom) nameDraft.value = now
    nameFrom = now
  },
)

/**
 * Saves the name, trimmed, into this week's plan, for the whole week: a name never counts from a
 * day. An empty name saves nothing (false).
 */
function saveName(): boolean {
  const name = nameDraft.value.trim()
  if (!name) return false
  const item = inWeek.value
  if (!item) return true
  nameDraft.value = name
  if (name !== item.name) trackers.renameItem(props.section, item.id, name)
  nameError.value = undefined
  return true
}

/**
 * Enter saves and leaves the field; an empty name says so, and stays. A new item's Enter adds it and
 * moves focus to Add another, so a second Enter starts the next one (K332).
 */
async function onNameEnter(): Promise<void> {
  if (isNew.value) {
    if (!nameDraft.value.trim()) nameError.value = 'Enter a name.'
    else if (add()) {
      await nextTick()
      const another = anotherButton.value?.$el as HTMLElement | undefined
      if (another) another.focus()
      else titleField.value?.blur()
    }
    return
  }
  if (!saveName()) {
    nameError.value = 'Enter a name.'
    return
  }
  titleField.value?.blur()
}

/**
 * Escape: the old name back, and out of the field. Arranging keeps on. With nothing to put back,
 * it closes the modal the page is in (W8).
 */
function onNameEscape(): void {
  if (nameDraft.value === (isNew.value ? '' : nameFrom) && !nameError.value) {
    emit('close')
    return
  }
  nameDraft.value = isNew.value ? '' : nameFrom
  nameError.value = undefined
  titleField.value?.blur()
}

/**
 * A press on Save is on its way to its click, and the name field's blur comes in between: the blur
 * waits (`leftName`), so Save can say that a name is missing (`finish`). A press that ends in no
 * click (let go off Save, taken back by the browser) does what the blur put off, so a slip of the
 * finger loses no name (K389).
 */
let pressingSave = false
let leftName = false
/** Stops listening for the end of the press on Save. */
let savePress: AbortController | null = null

function onSavePress(ev: PointerEvent): void {
  // Only the primary button clicks: a right-click leaves the name as any press away does.
  if (ev.button !== 0) return
  const save = ev.currentTarget as HTMLElement
  pressingSave = true
  savePress?.abort()
  savePress = new AbortController()
  const { signal } = savePress
  const onUp = (up: PointerEvent): void => {
    if (up.pointerId !== ev.pointerId) return
    const box = save.getBoundingClientRect()
    const onSave =
      up.clientX >= box.left &&
      up.clientX <= box.right &&
      up.clientY >= box.top &&
      up.clientY <= box.bottom
    if (!onSave) endSavePress()
  }
  const onCancel = (gone: PointerEvent): void => {
    if (gone.pointerId === ev.pointerId) endSavePress()
  }
  window.addEventListener('pointerup', onUp, { capture: true, signal })
  window.addEventListener('pointercancel', onCancel, { capture: true, signal })
  // Let go on Save, the click is still to come, on a touch screen with the blur just before it. If
  // none does, the next press or key ends the wait.
  window.addEventListener('pointerdown', endSavePress, { capture: true, signal })
  window.addEventListener('keydown', endSavePress, { capture: true, signal })
}

/** The press on Save is over: a blur that waited for it is done now, unless Save does its work. */
function endSavePress(): void {
  const left = leftName
  dropSavePress()
  if (left) leaveName()
}
function dropSavePress(): void {
  savePress?.abort()
  savePress = null
  pressingSave = leftName = false
}

/** A click away saves (a new item's adds it); from an empty name, it puts the old name back. */
function onNameBlur(): void {
  if (pressingSave) leftName = true
  else leaveName()
}
function leaveName(): void {
  if (!samePerson()) return
  if (isNew.value) {
    add()
    return
  }
  if (saveName()) return
  nameDraft.value = nameFrom
  nameError.value = undefined
}

const { confirm } = useConfirm()

/**
 * Remove, the foot's (K332, K384), asks first, then takes the item off the week the page shows and every
 * week after it (K127), and goes back to the week. It is the one way an item comes off the week
 * (K120). The week is pinned when asking: past midnight on Sunday the question no longer applies,
 * and nothing is removed.
 */
async function remove(ev: MouseEvent): Promise<void> {
  const button = ev.currentTarget as HTMLElement
  const week = planner.weekKey
  const yes = await confirm({
    title: `Remove ${shown.value!.name}?`,
    message: 'This removes it from this week on. Earlier weeks keep it.',
    confirmLabel: 'Remove',
    removes: true,
    returnFocus: () => (button.isConnected ? button : null),
  })
  if (!yes || planner.weekKey !== week || !inWeek.value) return
  leaveForWeek()
  trackers.removeItem(props.section, itemId.value!)
}

/* ---- The foot: Options, Add another, Remove and Save (K332, K333, K377, K385). ---- */

/**
 * Save (K377): done here, so what the fields hold is saved and the page closes, as × does (each
 * change is saved as it is made). A new item goes in first. A name missing, or a field with an
 * error, says so and keeps the page open, focus on it.
 */
async function finish(): Promise<void> {
  dropSavePress()
  if (isNew.value ? add() : saveName()) flush()
  else nameError.value = 'Enter a name.'
  const wrong =
    nameError.value ||
    notesError.value ||
    hasPlanErrors(planErrors) ||
    Object.values(fieldErrors).some(Boolean)
  if (!wrong) {
    emit('close')
    return
  }
  await nextTick()
  if (nameError.value) titleField.value?.focus()
  else root.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}

/** Remove's tooltip (K332): how far it reaches, one sentence a line. */
const REMOVE_TIP = 'Removes it from this week on.\nEarlier weeks keep it.'
const anotherButton = useTemplateRef<InstanceType<typeof Button>>('anotherButton')

/* ---- Recent weeks ---- */

const weeks = computed(() =>
  itemHistory({
    kind: type.value.id,
    plans: src.value.plans,
    log: src.value.log,
    counts: src.value.counts,
    days: src.value.days,
    id: itemId.value ?? '',
    week: planner.weekKey,
    currentWeek: planner.currentWeekKey,
    fallback: src.value.fallback,
  }),
)
/** Whether any of the eight weeks has a mark: Recent weeks hides while none has (K332). */
const weeksMarked = computed(() => weeks.value.some((w) => w.marks.some((m) => m !== null)))

/* ---- Notes: the week's, saved when they lose focus (details store, D2; K259). ---- */

/**
 * The week whose notes and details the page reads and writes: the one it was opened from, or for
 * an item not in it, the closest earlier week whose plan holds it, else the earliest later one
 * (read-only then).
 */
const detailsWeek = computed(() => (absent.value ? latest.value!.week : planner.weekKey))
const storedNotes = computed(() =>
  itemId.value === null ? '' : details.notesOf(props.section, itemId.value, detailsWeek.value),
)
/** The notes as the editor last wrote them (K254): the stored copy is trimmed. */
const draft = ref(storedNotes.value)
const notesError = ref<string | undefined>()
/** The stored notes as this page last left them: any other change came from elsewhere. */
let notesSeen = storedNotes.value
/** For an item not in the week: its notes read-only, as written. */
const notesHtml = computed(() => renderNote(storedNotes.value))
const notesCount = computed(() =>
  draft.value.length >= NOTES_COUNT_FROM ? MAX_DETAILS_NOTES : undefined,
)

// Another tab, or the server's copy after a conflict (adoptItem): the field shows that version,
// rather than this draft overwriting it on the next keystroke. SyncStatus says what happened.
watch(storedNotes, (now) => {
  if (now === notesSeen) return
  notesSeen = now
  draft.value = now
  notesError.value = undefined
})

/** Each change to the notes, kept as the draft until they lose focus. */
function onNotes(text: string): void {
  draft.value = text
}

/** What is wrong with these notes for a new item, or undefined when they can go in with it. */
function newNotesProblem(text: string): string | undefined {
  const n = codePoints(text.trim())
  if (n > MAX_DETAILS_NOTES)
    return `These notes are ${n.toLocaleString('en-US')} characters. Shorten them to ${MAX_DETAILS_NOTES.toLocaleString('en-US')} or fewer to save them.`
  return details.canSetNotes(props.section, null, planner.weekKey, text) ? undefined : NOTES_TOO_BIG
}

/** The notes lost focus: saved, or for a new item checked (K259). Unchanged, nothing happens. */
function saveNotes(): void {
  if (!samePerson()) return
  if (isNew.value) {
    notesError.value = newNotesProblem(draft.value)
    return
  }
  if (absent.value || draft.value === storedNotes.value) return
  const text = draft.value
  if (details.setNotes(props.section, itemId.value!, detailsWeek.value, text)) {
    notesError.value = undefined
    notesSeen = storedNotes.value
    return
  }
  const n = codePoints(text.trim())
  notesError.value =
    detailsIdProblem(itemId.value!, 'notes') ??
    (n > MAX_DETAILS_NOTES
      ? `These notes are ${n.toLocaleString('en-US')} characters. Shorten them to ${MAX_DETAILS_NOTES.toLocaleString('en-US')} or fewer to save them.`
      : NOTES_TOO_BIG)
}

/*
 * The days the activity is best done on (K415, K417), from the week the page shows on, as the notes
 * are (editWeek): any activity's, a programme's too. Saved as each day is pressed; a new one's go
 * in with it. An item not in the week shows its own, read-only, with its plan.
 */
const newDays = ref<readonly Weekday[]>([])
const daysError = ref<string | undefined>()
const recommended = computed<readonly Weekday[]>(() =>
  itemId.value === null
    ? newDays.value
    : details.recommendedDaysOf(props.section, itemId.value, detailsWeek.value),
)
/** What the goal in the plan's fields and those days mean together, when they differ (K429). */
const daysHint = computed(
  () =>
    goalDaysText(planItem.value?.target ?? newTarget.value, recommended.value.length) || undefined,
)
function onDays(days: readonly Weekday[]): void {
  if (itemId.value === null) {
    newDays.value = days
    return
  }
  const saved = details.setRecommendedDays(props.section, itemId.value, detailsWeek.value, days)
  daysError.value = saved
    ? undefined
    : (detailsIdProblem(itemId.value, 'details') ?? DETAILS_TOO_BIG)
}

/*
 * Show in the week (K335): whether the notes show as the row's second line, from the week the page
 * shows on, as the notes do (editWeek). Saved as it is pressed. An item not in the week, or a new
 * one, has no switch.
 */
const notesSwitch = computed(() => !isNew.value && !absent.value)
const notesShown = computed(
  () =>
    itemId.value === null || !details.notesHiddenOf(props.section, itemId.value, detailsWeek.value),
)

function onNotesShown(shown: boolean): void {
  if (!notesSwitch.value) return
  if (details.setNotesHidden(props.section, itemId.value!, detailsWeek.value, !shown)) return
  notesError.value = detailsIdProblem(itemId.value!, 'notes') ?? NOTES_TOO_BIG
}

/* ---- Details: the type's fields for the week, saved when each loses focus (K259). ---- */

const fieldDrafts = reactive<Record<string, string>>({})
const fieldErrors = reactive<Record<string, string | undefined>>({})
const fieldsSeen: Record<string, string> = {}
const storedFields = computed(() =>
  type.value.fields.map((f) =>
    itemId.value === null
      ? ''
      : details.fieldOf(props.section, itemId.value, detailsWeek.value, f.key),
  ),
)
for (const [i, f] of type.value.fields.entries()) {
  fieldDrafts[f.key] = fieldsSeen[f.key] = storedFields.value[i]!
}
watch(storedFields, (now) => {
  for (const [i, f] of type.value.fields.entries()) {
    if (now[i] === fieldsSeen[f.key]) continue
    fieldDrafts[f.key] = fieldsSeen[f.key] = now[i]!
    fieldErrors[f.key] = undefined
  }
})

/** Each change to a field, kept as its draft until it loses focus. */
function onField(key: string, value: string | number | undefined): void {
  fieldDrafts[key] = String(value ?? '')
}

/** A field over its limit says so; undefined when it fits. */
function fieldLength(text: string): string | undefined {
  const n = codePoints(text.trim())
  return n > MAX_FIELD
    ? `This is ${n.toLocaleString('en-US')} characters. Shorten it to ${MAX_FIELD} or fewer to save it.`
    : undefined
}

/** A field lost focus: saved, or for a new item checked (K259). Unchanged, nothing happens. */
function saveField(key: string): void {
  if (!samePerson()) return
  const text = fieldDrafts[key]!
  if (isNew.value) {
    fieldErrors[key] = fieldLength(text)
    return
  }
  if (absent.value || text === fieldsSeen[key]) return
  if (details.setField(props.section, itemId.value!, detailsWeek.value, key, text)) {
    fieldErrors[key] = undefined
    fieldsSeen[key] = details.fieldOf(props.section, itemId.value!, detailsWeek.value, key)
    return
  }
  fieldErrors[key] =
    detailsIdProblem(itemId.value!, 'details') ?? fieldLength(text) ?? DETAILS_TOO_BIG
}

/* ---- A new item: added when its name goes in (K259). ---- */

/**
 * Adds the new item to the week the planner shows, with its plan, and its notes and details where
 * they fit, and the page becomes its page in place: the address turns into the item's, with no new
 * history entry, so Back still goes to the week. A plan or a field with an error goes in as the
 * kind's start and stays a draft with its message; notes too long stay a draft too. False, and
 * nothing added, with no name.
 */
function add(): boolean {
  const name = nameDraft.value.trim()
  if (!isNew.value) return true
  if (!name) return false
  nameDraft.value = nameFrom = name
  nameError.value = undefined
  let plan = {}
  if (isCardio.value && !hasPlanErrors(cardioPlanErrors(cardioForm))) plan = cardioForm.value()
  else if (isExercise.value) {
    // A plan with an error goes in as the kind's start; the controls keep what was typed.
    const start = useExerciseForm()
    start.load()
    plan = hasPlanErrors(exercisePlanErrors(form)) ? start.value() : form.value()
  } else if (isFood.value) plan = measureForm.value()
  const id = trackers.addItem(props.section, { ...plan, name, target: newTarget.value })
  // A programme's plan comes from its programme: no item is added here.
  if (id === null) return false
  const notesFit = newNotesProblem(draft.value) === undefined
  const fields = Object.fromEntries(
    type.value.fields.map((f) => {
      const text = fieldDrafts[f.key]!
      return [f.key, fieldLength(text) === undefined ? text : '']
    }),
  )
  // One write at the week on screen: a new item has no rows, so nothing is pinned (D5).
  details.add(props.section, id, planner.weekKey, {
    notes: notesFit ? draft.value : '',
    fields,
    recommendedDays: [...newDays.value],
  })
  createdId.value = id
  justAdded.value = true
  // The plan the form shows is the item's now: the item arriving reloads nothing.
  planSeen = planJson()
  formSeen = formJson()
  notesSeen = storedNotes.value
  for (const [i, f] of type.value.fields.entries()) fieldsSeen[f.key] = storedFields.value[i]!
  history.replaceState(history.state, '', itemHref(props.section, id))
  return true
}

// Leaving the page with a field still focused (a link elsewhere, the tab hidden): what it holds is
// saved, as a click away would.
function flush(): void {
  if (isNew.value || !samePerson()) return
  savePlan()
  saveNotes()
  for (const f of type.value.fields) saveField(f.key)
}
const onHidden = () => {
  if (document.visibilityState === 'hidden') flush()
}
document.addEventListener('visibilitychange', onHidden)
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onHidden)
  // A new item isn't added on the way out: adding it moves the address to its own page.
  if (isNew.value) dropSavePress()
  else endSavePress()
  flush()
})

/* ---- Arranging: which sections every page of the type shows, and their order (K66). ---- */

const arrangeButton = useTemplateRef<InstanceType<typeof Button>>('arrangeButton')
const arranging = ref(false)
/** The type's arrangement as stored, Group included. */
const stored = computed(() => planner.arrangementFor(type.value.id))
/**
 * The arrangement the page works with: the stored one, less Group where the type's pages have no
 * Group section (the name-line layout, or a type that can't be grouped, K408). Arranging moves
 * the other tiles, and Group keeps its own place (`putBack`).
 */
const shownOf = (a: Arrangement): Arrangement => (groupTile.value ? a : leaveOut(a, 'group'))
const arrangement = computed(() => shownOf(stored.value))
/** An arrangement the page made, with Group back where it was when the page left it out. */
function toStore(next: Arrangement): Arrangement {
  return groupTile.value ? next : putBack(next, stored.value, 'group')
}
/**
 * The sections the page shows outside arranging, in order. A new item shows its plan even when
 * the type hides it: the plan is what it is added with (K104).
 */
const visible = computed(() =>
  isNew.value
    ? arrangement.value.order.filter((k) => k === 'plan' || !arrangement.value.hidden.includes(k))
    : shownSections(arrangement.value),
)
/**
 * The sections the page draws: the visible ones, less Recent weeks while none of its weeks has a
 * mark (K332), so a new item has none, and less Group for an item that can't be grouped (a
 * programme's, K408). The arrangement stays as it is.
 */
const drawn = computed(() =>
  visible.value.filter(
    (k) => (k !== 'history' || weeksMarked.value) && (k !== 'group' || groupable.value),
  ),
)
/** Each section's heading, which also names its controls ("Show Notes", "Move Notes up"). */
const titles = computed<Record<SectionKey, string>>(() => ({
  group: 'Group',
  notes: 'Notes',
  details: 'Details',
  plan: planHeading.value,
  history: 'Recent weeks',
}))
const headingIds: Record<SectionKey, string> = {
  group: ids.group,
  notes: ids.notes,
  details: ids.details,
  plan: ids.plan,
  history: ids.weeks,
}
/** Each section's test id, as the page always had them. */
const TEST_IDS: Record<SectionKey, string> = {
  group: 'item-group',
  notes: 'item-notes',
  details: 'item-details',
  plan: 'item-plan',
  history: 'item-weeks',
}
/** A column of the page (K327): `left` and `right` on a laptop, `one` folded. */
type Column = { name: 'left' | 'right' | 'one'; keys: SectionKey[] }
/** Two columns on a laptop, each its own stack (K327); one folded. */
const twoColumns = computed(() => !folded.value)

/* ---- Arranging by the tiles (K334): a grip on each, dragged or carried by the keyboard. ---- */

const columnsBox = useTemplateRef<HTMLElement>('columnsBox')
/** What the live region says as a tile moves. */
const { said, announce } = useAnnouncer()
const tiles = useTileArrange({
  root: columnsBox,
  active: () => arranging.value,
  arrangement: () => arrangement.value,
  shown: shownOf,
  twoColumns: () => twoColumns.value,
  title: (key) => titles.value[key],
  reduced: () => planner.reducedMotion,
  commit: (next) => planner.setArrangement(type.value.id, toStore(next)),
  announce,
})
/** The arrangement the tiles draw while arranging: the keyboard's, unsaved, while it carries one. */
const arranged = computed(() =>
  tiles.preview.value ? shownOf(tiles.preview.value) : arrangement.value,
)
// Arranging ends, or the arrangement changes from elsewhere (another tab, a sync): whatever is
// carried goes back, saving nothing.
watch([arranging, arrangement], () => tiles.cancel())

/**
 * The page's columns (K327): on a laptop each column's sections in order; folded, one column in
 * the order. Outside arranging, the drawn sections, and a column with none left out. Arranging
 * (K334), every section, hidden ones too, and both columns, empty or not. Remove is in the foot
 * (K332).
 */
const columns = computed<Column[]>(() => {
  if (arranging.value) {
    const a = arranged.value
    if (!twoColumns.value) return [{ name: 'one', keys: a.order }]
    const { left, right } = columnsOf(a)
    return [
      { name: 'left', keys: left },
      { name: 'right', keys: right },
    ]
  }
  if (!twoColumns.value) return [{ name: 'one', keys: drawn.value }]
  const { left, right } = columnsOf(arrangement.value)
  const shownKeys = (keys: SectionKey[]) => keys.filter((k) => drawn.value.includes(k))
  const cols: Column[] = [
    { name: 'left', keys: shownKeys(left) },
    { name: 'right', keys: shownKeys(right) },
  ]
  return cols.filter((c) => c.keys.length)
})

/** A tile's move while a pointer carries it or another tile (K334), as its `translate`. */
function tileMove(key: SectionKey): Record<string, string> | undefined {
  const shift = tiles.shift.value
  if (tiles.lifted.value === key && shift) return { translate: `${shift.dx}px ${shift.dy}px` }
  const dy = tiles.offsets.value[key]
  return dy === undefined ? undefined : { translate: `0 ${dy}px` }
}

const arrangeLine = computed(
  () =>
    `Drag a section by its grip to move it. Every ${type.value.itemLabel.toLowerCase()} page follows this layout.`,
)

function focusArrange(): void {
  ;(arrangeButton.value!.$el as HTMLElement).focus()
}

/** Pressing the button keeps focus on it: the same button reads "Done" while arranging. */
function toggleArranging(): void {
  arranging.value = !arranging.value
}

/** Escape anywhere on the page leaves arranging, with focus on the button. Listening only while
 * arranging. A carried tile's Escape is its own: it puts the tile back. */
function onEscape(ev: KeyboardEvent): void {
  if (ev.key !== 'Escape') return
  ev.preventDefault()
  arranging.value = false
  focusArrange()
}
watch(arranging, (on) => {
  if (on) document.addEventListener('keydown', onEscape)
  else document.removeEventListener('keydown', onEscape)
})
onBeforeUnmount(() => document.removeEventListener('keydown', onEscape))

function onShow(key: SectionKey, shown: boolean): void {
  planner.setArrangement(type.value.id, toStore(showSection(arrangement.value, key, shown)))
}

/** The Link field's site, when its value is a web address: "Open youtube.com in a new tab". */
const linkHost = computed(() => webHost(fieldDrafts.link!))
/** The fields that have text, for paper: each label over its value. */
const filled = computed(() =>
  type.value.fields.map((f, i) => ({ ...f, value: storedFields.value[i]! })).filter((f) => f.value),
)
</script>

<!--
  An item's own page (brand/design-system/project/components/ItemPage), at #/item/<section>/<id>,
  and the same page for a new item at #/new/<section> (K259), in the compact PageDialog over the
  view it opened from (K319, K330; mockup 261217-compact-activity-modal). On a laptop the modal's
  head holds the kind, the name as its field and Group (K330); folded they lead the page. Then the
  sections: on a laptop two columns, each its own stack in the arranged order, the plan at the left
  and Notes, Details and Recent weeks at the right by default (K327); folded one column. Each
  section is its heading over its content, set apart by the account's look (K326): tiles, dividers
  or header bands. Recent weeks hides while it has no marks (K332). The foot holds Add another, on an
  item just added, Remove and Save (K332, K333, K377), and Options at its start (K385). Each field's label sits in a label
  column with its value beside it (K321); the plan's numbers are a box each (K406), or rows when the
  page's content is under 440px wide (K348), which the page measures. Folded, the modal's controls
  are 36px with a 44px touch area (K349). Every typed field
  saves when it loses focus (K259). A new item shows every row, empty where it has nothing yet
  (K260), and is added when its name goes in. On paper: the head, the notes and the details.
-->
<template>
  <div
    v-if="shown || isNew"
    ref="root"
    class="@container flex flex-col print:pt-0"
    :class="!dialog && 'pt-[calc(var(--u)*28)] pb-[calc(var(--u)*64)]'"
    data-slot="item-page"
    :data-section-look="sectionLook"
    :data-testid="isNew ? 'new-item-page' : 'item-page'"
  >
    <!-- The page's content width, which the plan's layout follows (K348). -->
    <div ref="widthGauge" class="h-0" aria-hidden="true" data-slot="item-width-gauge" />
    <!-- The kind and the name: under the dialog's title in its head on a laptop (K330), else
         leading the page. -->
    <Teleport :defer="!!headName" :to="headName ?? 'body'" :disabled="!headName">
      <div
        class="flex min-w-0 flex-col"
        :class="!headName && 'mb-[max(14px,calc(var(--u)*14))]'"
        data-slot="item-title"
      >
        <!-- The kind: in a dialog its title says it; folded (and on paper), here. -->
        <p
          class="label text-(length:--set-label) leading-snug text-ink-secondary"
          :class="headName ? 'hidden' : dialog && 'hidden print:block folded:block'"
          data-testid="item-type"
        >
          {{ isNew ? `New ${type.itemLabel.toLowerCase()}` : type.itemLabel }}
        </p>
        <!-- The name is the title's own field (K257): a click puts the cursor in it. A new item's
             is empty with "Activity name" in it (K258). Not in the week (or a programme's), the plain
             title. -->
        <!-- The name line: the name, and after it the group in Option 1 (K407), wrapping under
             the name when the two don't fit on a line. -->
        <div
          class="flex min-w-0 flex-wrap items-baseline gap-x-[max(10px,calc(var(--u)*10))]"
          data-slot="item-name-line"
        >
          <!-- Over the group (z-1): the name's field reaches past its words, into the gap. -->
          <h1
            ref="heading"
            tabindex="-1"
            class="title-1 relative z-1 min-w-0 text-(length:--fs-title) leading-[1.15] break-words text-ink focus:outline-none"
          >
            <TitleField
              v-if="inWeek || isNew"
              ref="titleField"
              v-model="nameDraft"
              placeholder="Activity name"
              :error="!!nameError"
              :describedby="nameError ? `${ids.name}-error` : undefined"
              data-testid="item-name-field"
              @enter="onNameEnter"
              @escape="onNameEscape"
              @blur="onNameBlur"
            />
            <template v-else>{{ shown!.name }}</template>
          </h1>
          <!-- Option 1 (K407): no "Group" label; the group in brackets after the name, or "Add to
             a group", the field in place on a press. Activities with one group fold together. -->
          <GroupField
            v-if="groupInName && (headName || !arranging)"
            place="name"
            :value="groupValue"
            :groups="trackers.groupsOf(section)"
            :disabled="isNew"
            data-noprint
            @change="onGroup"
          />
        </div>
        <InlineMessage
          v-if="nameError"
          :id="`${ids.name}-error`"
          tone="error"
          class="text-(length:--set-caption)"
          data-noprint
          >{{ nameError }}</InlineMessage
        >
      </div>
    </Teleport>

    <!-- Whose notes and details these are, and how far an edit reaches (option B). Arranging has
         its own line in this place. -->
    <p
      v-if="!arranging && weekLine"
      :class="LEDE"
      class="mb-[max(10px,calc(var(--u)*10))]"
      data-testid="item-week-line"
    >
      {{ weekLine }}
    </p>
    <!-- Arranging (K334): the line saying what it does, and the keys a grip takes. -->
    <template v-if="arranging">
      <p :class="LEDE" class="mb-[max(12px,calc(var(--u)*12))]" data-testid="item-arrange-line">
        {{ arrangeLine }}
      </p>
      <p :id="`${ids.form}-grip-help`" hidden>
        {{ twoColumns ? TILE_GRIP_HELP : TILE_GRIP_HELP_FOLDED }}
      </p>
    </template>
    <!-- A tile's moves, said to a screen reader as they happen (K334). -->
    <p class="sr-only" aria-live="polite" data-noprint data-testid="item-arrange-said">
      {{ said }}
    </p>
    <p v-if="!arranging && !visible.length" :class="LEDE" data-testid="item-all-hidden">
      Every section is hidden. Press Options to show one.
    </p>
    <!-- The sections in the page's columns (K327): two on a laptop, each its own stack; one
         folded. Arranging (K334), the same tiles, hidden ones too and faded, each heading line a
         grip, the heading and Show, the content inert; a grip drags its tile, or carries it by the
         keyboard, and a dashed slot shows where a dragged one lands (useTileArrange listens on the
         box for its grips' presses and keys). -->
    <div
      v-if="columns.length"
      ref="columnsBox"
      :class="[
        columns.length > 1
          ? 'grid grid-cols-2 items-start gap-x-(--item-col-gap) print:block'
          : 'flex flex-col',
        arranging && 'relative',
      ]"
      data-slot="item-columns"
      :data-arranging="arranging || undefined"
      :data-dragging="tiles.dragging.value || undefined"
    >
      <div
        v-for="col in columns"
        :key="col.name"
        class="flex min-w-0 flex-col gap-(--item-sec-gap) print:gap-[calc(var(--u)*18)]"
        data-slot="item-column"
        :data-column="col.name"
      >
        <p v-if="arranging && !col.keys.length" :class="LEDE">No sections in this column.</p>
        <section
          v-for="key in col.keys"
          :key="key"
          :aria-labelledby="headingIds[key]"
          :class="SECTION"
          data-slot="item-section"
          :data-section-key="key"
          :data-arranging="arranging || undefined"
          :data-hidden="arranging && arranged.hidden.includes(key) ? '' : undefined"
          :data-lifted="tiles.lifted.value === key ? '' : undefined"
          :data-carried="tiles.carried.value === key ? '' : undefined"
          :data-noprint="key === 'plan' || key === 'history' || key === 'group' ? '' : undefined"
          :data-testid="key === 'plan' && programme ? 'programme-section' : TEST_IDS[key]"
          :style="tileMove(key)"
        >
          <!-- Arranging (K334): the grip, the heading and Show on one line. -->
          <div
            v-if="arranging"
            class="flex min-w-0 items-center gap-1"
            data-slot="item-section-head"
          >
            <RowGrip
              tile
              :row="key"
              :label="`Move ${titles[key]}`"
              :help="`${ids.form}-grip-help`"
              :carried="tiles.carried.value === key"
            />
            <h2 :id="headingIds[key]" :class="H2" class="min-w-0 flex-1">{{ titles[key] }}</h2>
            <Switch
              :model-value="!arranged.hidden.includes(key)"
              label="Show"
              :context="titles[key]"
              class="my-[calc((var(--set-h2)*1.25-var(--edit-ib))/2)] -mr-2 folded:-mr-1.5"
              @update:model-value="onShow(key, $event)"
            />
          </div>
          <!-- Notes' Show in the week (K335) at the heading line's end, as tall as the heading, so
               it stands level with the other column's. -->
          <div
            v-else-if="key === 'notes' && notesSwitch"
            class="flex min-w-0 items-center gap-[max(10px,calc(var(--u)*10))]"
            data-slot="item-section-head"
          >
            <h2 :id="ids.notes" :class="H2" class="min-w-0 flex-1">Notes</h2>
            <Switch
              :model-value="notesShown"
              label="Show in the week"
              class="my-[calc((var(--set-h2)*1.25-var(--edit-ib))/2)] -mr-2 print:hidden folded:-mr-1.5"
              data-testid="item-notes-shown"
              @update:model-value="onNotesShown"
            />
          </div>
          <!-- Group's Remove from group (K408) at the heading line's end, as Notes' switch sits,
               while the activity is in a group. -->
          <div
            v-else-if="key === 'group' && groupValue && !isNew"
            class="flex min-w-0 items-center gap-[max(10px,calc(var(--u)*10))]"
            data-slot="item-section-head"
          >
            <h2 :id="ids.group" :class="H2" class="min-w-0 flex-1">Group</h2>
            <Button
              variant="quiet"
              size="sm"
              class="my-[calc((var(--set-h2)*1.25-var(--edit-ib))/2)] -mr-2 h-(--edit-ib) px-2 text-(length:--set-label) sm:h-(--edit-ib) sm:px-2 sm:text-(length:--set-label) print:hidden folded:-mr-1.5 [&_svg]:size-[max(18px,calc(var(--u)*18))]"
              data-testid="item-group-remove"
              @click="onGroup('')"
              ><CircleMinus :stroke-width="1.5" />Remove from group</Button
            >
          </div>
          <h2 v-else :id="headingIds[key]" :class="H2">{{ titles[key] }}</h2>

          <!-- Group (K408): the plain field, and under it the group's other activities, or what a
               group does while there is none. -->
          <template v-if="key === 'group'">
            <div :class="BODY" :inert="arranging || undefined">
              <GroupField
                place="section"
                :value="groupValue"
                :groups="trackers.groupsOf(section)"
                :disabled="isNew"
                @change="onGroup"
              />
              <p
                v-if="!groupValue || groupMates.length"
                :class="LEDE"
                data-testid="item-group-mates"
              >
                {{
                  groupValue
                    ? groupMatesLine(groupMates)
                    : 'Activities in a group fold together in the week.'
                }}
              </p>
            </div>
          </template>

          <!-- Notes: the person's own words, formatted, edited where they stand (K254). -->
          <template v-else-if="key === 'notes'">
            <div :class="BODY" :inert="arranging || undefined">
              <!-- Not in the week: the notes read-only, as written. -->
              <template v-if="absent">
                <!-- eslint-disable vue/no-v-html -- markdown-it with raw HTML off (lib/markdown) -->
                <div
                  v-if="storedNotes"
                  class="note-body max-w-[66ch] font-sans text-(length:--set-text) leading-[1.55] text-ink [&_em]:italic"
                  data-testid="item-notes-body"
                  v-html="notesHtml"
                ></div>
                <!-- eslint-enable vue/no-v-html -->
                <p v-else :class="LEDE">No notes.</p>
              </template>
              <!-- In the week, or a new item's: formatted, a click is in them (K254), plain words
                   like the other fields with "Add notes" when empty (K262), saved on leaving (K259). -->
              <NotesEditor
                v-else
                :id="`${ids.notes}-field`"
                :model-value="draft"
                :labelledby="ids.notes"
                placeholder="Add notes"
                :error="notesError"
                :max-length="notesCount"
                data-testid="item-notes-field"
                @update:model-value="onNotes"
                @blur="saveNotes"
              />
            </div>
          </template>

          <template v-else-if="key === 'details'">
            <div v-if="absent" :class="BODY" :inert="arranging || undefined">
              <!-- Read-only, from the closest plan's week: each label over its value. -->
              <dl v-if="filled.length" :class="PAIRS" data-testid="item-latest-details">
                <template v-for="f in filled" :key="f.key">
                  <dt class="label text-(length:--set-label) leading-snug text-ink">
                    {{ f.label }}
                  </dt>
                  <dd
                    class="body min-w-0 text-(length:--set-text) leading-normal break-words text-ink"
                  >
                    {{ f.value }}
                  </dd>
                </template>
              </dl>
              <p v-else :class="LEDE">No details.</p>
            </div>
            <div v-else :class="BODY" :inert="arranging || undefined">
              <!-- One field to a line, each label beside its value (K321). -->
              <div class="flex flex-col gap-(--item-line-gap) print:hidden">
                <div v-for="f in type.fields" :key="f.key" class="flex min-w-0 flex-col gap-1">
                  <TextField
                    :id="`${ids.details}-${f.key}`"
                    :model-value="fieldDrafts[f.key]"
                    :label="f.label"
                    :placeholder="f.placeholder"
                    plain
                    :error="fieldErrors[f.key]"
                    class="min-h-[max(28px,calc(var(--u)*28))]"
                    :data-field="f.key"
                    @update:model-value="onField(f.key, $event)"
                    @change="saveField(f.key)"
                  />
                  <TextLink
                    v-if="f.key === 'link' && linkHost"
                    :href="fieldDrafts.link!.trim()"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="ml-[calc(var(--label-col)+var(--label-gap))] self-start text-(length:--set-text) break-all"
                    data-testid="item-link-open"
                    >Open {{ linkHost }} in a new tab</TextLink
                  >
                </div>
              </div>
              <!-- On paper, each detail as its label over its value, with no box. -->
              <dl class="hidden flex-col gap-3 print:flex">
                <div v-for="f in filled" :key="f.key">
                  <dt class="label text-ink">{{ f.label }}</dt>
                  <dd class="body text-ink">{{ f.value }}</dd>
                </div>
              </dl>
            </div>
          </template>

          <!-- A programme's activity: the Programme row in the plan's place (ProgrammeChart card,
               K145). -->
          <template v-else-if="key === 'plan' && programme">
            <div :class="BODY" :inert="arranging || undefined">
              <ItemProgramme :tracker="section" :activity="itemId!" />
              <DaysField
                v-if="!absent"
                :model-value="recommended"
                label="Recommended"
                :hint="daysHint"
                :error="daysError"
                data-testid="item-days"
                @update:model-value="onDays"
              />
              <!-- Not in the week: its days read-only, as a row of the plan (K417). -->
              <dl v-else-if="recommended.length" :class="PAIRS" data-testid="item-days-read">
                <dt class="label text-(length:--set-label) leading-snug text-ink">Recommended</dt>
                <dd class="body text-(length:--set-text) leading-normal text-ink">
                  {{ daysText(recommended) }}
                </dd>
              </dl>
            </div>
          </template>

          <!-- This week's plan, or the latest one read-only. -->
          <template v-else-if="key === 'plan'">
            <!-- With its Work, the plan's fields over the chart, in the plan's column (K327). -->
            <div
              class="flex min-w-0 flex-col gap-[max(14px,calc(var(--u)*14))]"
              data-slot="plan-split"
              :inert="arranging || undefined"
            >
              <div :class="BODY">
                <PlanFields
                  v-if="inWeek || isNew"
                  ref="planFields"
                  :kind="planKind"
                  :weighted="type.weighted"
                  :form="form"
                  :cardio-form="cardioForm"
                  :measure-form="measureForm"
                  :target="planItem ? planItem.target : newTarget"
                  :errors="planErrors"
                  :id-base="ids.form"
                  :narrow="narrowPlan"
                  @change="onPlanChange"
                  @update:target="onTarget"
                />
                <dl v-else :class="PAIRS" data-testid="item-latest-plan">
                  <template v-for="[label, value] in latestRows" :key="label">
                    <dt class="label text-(length:--set-label) leading-snug text-ink">
                      {{ label }}
                    </dt>
                    <dd class="body text-(length:--set-text) leading-normal text-ink">
                      {{ value }}
                    </dd>
                  </template>
                </dl>
                <!-- The days it is best done on (K417): the details', not the plan's, so they follow
                   no day. -->
                <DaysField
                  v-if="inWeek || isNew"
                  :model-value="recommended"
                  label="Recommended"
                  :hint="daysHint"
                  :error="daysError"
                  data-testid="item-days"
                  @update:model-value="onDays"
                />
                <!-- The day a change counts from (K286), or the change in force in its place (K288),
                   ending in Change day; for a goal change, the week's goal under it. -->
                <FromDay
                  v-if="inWeek"
                  id="item-from-day"
                  :words="fromWords"
                  :options="fromOptions"
                  :model-value="changeWords && changeDay !== null ? changeDay : fromDay"
                  @update:model-value="onPickDay"
                />
                <p v-if="inWeek && goalWords" :class="LEDE" data-testid="item-week-goal">
                  <template v-for="(w, i) in goalWords" :key="i"
                    ><strong v-if="w.strong" class="font-semibold text-ink">{{ w.text }}</strong
                    ><template v-else>{{ w.text }}</template></template
                  >
                </p>
              </div>
              <!-- The activity's work, week by week (K289, WorkChart card). -->
              <ItemWork v-if="workable" :section="section" :item="itemId!" />
            </div>
          </template>

          <template v-else-if="key === 'history'">
            <div :class="BODY" :inert="arranging || undefined">
              <RecentWeeks :weeks="weeks" :mark-set="planner.markSet" :labelledby="ids.weeks" />
            </div>
          </template>
        </section>
      </div>
      <!-- Where a dragged tile will land (K334). -->
      <div
        v-if="tiles.slot.value"
        aria-hidden="true"
        class="pointer-events-none absolute"
        data-slot="item-drop-slot"
        :data-slot-column="tiles.slot.value.column"
        :data-slot-index="tiles.slot.value.index"
        :style="{
          left: `${tiles.slot.value.left}px`,
          top: `${tiles.slot.value.top}px`,
          width: `${tiles.slot.value.width}px`,
          height: `${tiles.slot.value.height}px`,
        }"
      ></div>
    </div>
    <!-- The foot (K332), at the dialog's (Dialog card, Page size); elsewhere (the style guide) it
         ends the page. Options at its start (K385), reading "Done" while arranging, alone there;
         at its end, for an item in the week, in Edit plan and outside it (K104, K120), Add another
         on one just added here, Remove, then Save at the corner (K377), and for a new one Save. -->
    <Teleport defer :to="footTarget ?? 'body'" :disabled="!footTarget">
      <div
        class="flex w-full flex-wrap items-center justify-end gap-3"
        :class="!footTarget && 'mt-[max(18px,calc(var(--u)*18))]'"
        data-noprint
        data-slot="item-foot"
        data-testid="item-foot"
      >
        <Button
          ref="arrangeButton"
          variant="quiet"
          class="mr-auto"
          :class="arranging ? 'border-control-border' : '-ml-3'"
          data-testid="item-arrange"
          @click="toggleArranging"
        >
          <template v-if="arranging"><Check :stroke-width="1.5" />Done</template>
          <template v-else><List :stroke-width="1.5" />Options</template>
        </Button>
        <template v-if="(inWeek || isNew) && !arranging">
          <Button
            v-if="justAdded"
            ref="anotherButton"
            data-testid="item-another"
            @click="emit('another')"
            ><Plus :stroke-width="1.5" />Add another</Button
          >
          <!-- The one red button (K333). Its tooltip says how far it reaches, over it, on two lines;
             a phone has no hover, and the question it asks says the same. -->
          <Tooltip
            v-if="inWeek"
            :text="REMOVE_TIP"
            side="top"
            class="max-w-[340px] text-left leading-[1.35] whitespace-pre-line"
          >
            <Button variant="danger" data-testid="item-remove-button" @click="remove"
              ><Trash2 :stroke-width="1.5" />Remove</Button
            >
          </Tooltip>
          <Button
            variant="save"
            data-testid="item-save-button"
            @pointerdown="onSavePress"
            @click="finish"
            ><Check :stroke-width="2.25" />Save</Button
          >
        </template>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { ArrowDown, ArrowUp, Check, ChevronLeft, List, Trash2 } from '@lucide/vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { useDetailsStore } from '@/stores/details'
import { useItemSource } from '@/composables/itemSource'
import { useExerciseForm } from '@/composables/exerciseForm'
import { useCardioForm } from '@/composables/cardioForm'
import { useConfirm } from '@/composables/useConfirm'
import { cardioPlanErrors, exercisePlanErrors, hasPlanErrors } from '@/composables/planErrors'
import { dayMonth } from '@/lib/dates'
import { itemHistory, latestPlanWith, weekMonday } from '@/lib/history'
import { renderNote } from '@/lib/markdown'
import { detailsIdProblem } from '@/lib/problems'
import { backToWeek, itemHref, leaveForWeek, webHost } from '@/lib/routes'
import {
  MAX_DETAILS_NOTES,
  MAX_FIELD,
  NOTES_COUNT_FROM,
  codePoints,
  type Cardio,
  type Exercise,
} from '@/lib/storage'
import { MEASURE_LABELS, measureOf } from '@/lib/trackerTypes'
import { DAY_FIELDS, dayValue } from '@/lib/plans'
import { weekGoalFrom } from '@/lib/tracker'
import {
  changeSentence,
  fromDayLine,
  fromDayOptions,
  goalSentence,
  type DayPlan,
} from '@/lib/words'
import { ARRANGE_ROW, BODY, FIELDS, H2, LEDE, MOVE, ROW } from '@/lib/itemPage'
import { moveSection, showSection, shownSections, type SectionKey } from '@/lib/itemSections'
import ItemProgramme from '@/components/ItemProgramme.vue'
import ItemWork from '@/components/ItemWork.vue'
import PlanFields, { type PlanErrors } from '@/components/PlanFields.vue'
import RecentWeeks from '@/components/RecentWeeks.vue'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { InlineMessage } from '@/components/ui/inline-message'
import { Switch } from '@/components/ui/switch'
import { NotesEditor } from '@/components/ui/notes-editor'
import { TextField } from '@/components/ui/text-field'
import { TextLink } from '@/components/ui/text-link'
import { TitleField } from '@/components/ui/title-field'
import { GroupField } from '@/components/ui/group-field'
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

/** Notes within 20,000 characters that the API still can't store (32 KB), as the dialogs say. */
const NOTES_TOO_BIG = 'These notes are too long to save. Shorten them.'
/** A field within 500 characters whose document the API can't store, beside long notes. */
const DETAILS_TOO_BIG = 'These details are too long to save. Shorten them or the notes.'

const planner = usePlannerStore()
const trackers = useTrackersStore()
const details = useDetailsStore()
const source = useItemSource()
const heading = useTemplateRef<HTMLHeadingElement>('heading')
const root = useTemplateRef<HTMLElement>('root')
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
  form: useId(),
  name: useId(),
  remove: useId(),
}

/** The tracker's kind: its labels and fields (src/lib/trackerTypes.ts). */
const type = computed(() => trackers.typeOf(props.section))
/** A strength or mobility item: an exercise's plan fields (a mobility item's without weight). */
const isExercise = computed(() => type.value.plan === 'exercise')
const isCardio = computed(() => type.value.plan === 'cardio')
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
  if (itemId.value) trackers.setGroup(props.section, itemId.value, name)
}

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
onMounted(() => {
  if (props.example) return
  if (isNew.value) {
    document.documentElement.scrollTop = 0
    titleField.value?.focus()
  } else heading.value?.focus()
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
 * notes and details the page shows and how far an edit reaches. An edit on a week before this one
 * changes only that week (D5); on this week or a later one it carries on into the weeks after.
 * For an item not in the week, it says whose plan, notes and details are showing instead.
 */
const weekLine = computed(() => {
  const plan = isCurrent.value ? 'this week’s plan' : `the plan for the week of ${weekName.value}`
  // Not yet an item: how it is saved (K259, K260).
  if (isNew.value) return `Name it to add it to ${plan}. The rest saves as you go.`
  // No plan holds it any more (another tab removed it): App leaves, and the page shows nothing.
  if (!shown.value) return ''
  if (absent.value) {
    const where = isCurrent.value
      ? 'this week’s plan'
      : `the plan for the week of ${weekName.value}`
    const from = dayMonth(weekMonday(latest.value!.week))
    return `${shown.value!.name} isn’t in ${where}. Its plan, notes and details are from the week of ${from}.`
  }
  const which = isCurrent.value ? 'this week' : `the week of ${weekName.value}`
  const reach =
    planner.weekKey < planner.currentWeekKey
      ? 'An edit changes only that week.'
      : 'An edit carries on into the weeks after it.'
  if (justAdded.value) return `Added to ${plan}. ${reach}`
  return `Notes and details for ${which}. ${reach}`
})

const form = useExerciseForm()
/** A cardio item's time and distance (K90). */
const cardioForm = useCardioForm()
const planKind = computed(() => type.value.plan)
const planErrors = reactive<PlanErrors>({})
/** A new item's Times a week, until it is added (the kind's starting goal). */
const newTarget = ref(type.value.newTarget)
/** The plan item as this page last left it: a change from anywhere else reloads the controls. */
let planSeen = ''
const planJson = () => JSON.stringify(planItem.value)

function loadPlan(): void {
  if (planItem.value && isCardio.value) cardioForm.load(planItem.value as Cardio)
  else if (planItem.value) form.load(planItem.value as Exercise)
  // A new exercise starts at one set of one rep, Reps, Per set, no weight (K104).
  else if (isNew.value) form.load()
  planErrors.sets = planErrors.reps = planErrors.weight = undefined
  planErrors.minutes = planErrors.distance = undefined
  planSeen = planJson()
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
  if (isCardio.value) applyCardio()
  else if (isExercise.value) applyPlan()
}
/** Times a week, through the dialog's goal action, counted from the day the page edits from. */
function onTarget(value: number): void {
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
  rows.push(['Times a week', String(item.target)])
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

/** Enter saves and leaves the field (a new item's adds it); an empty name says so, and stays. */
function onNameEnter(): void {
  if (isNew.value) {
    if (!nameDraft.value.trim()) nameError.value = 'Enter a name.'
    else if (add()) titleField.value?.blur()
    return
  }
  if (!saveName()) {
    nameError.value = 'Enter a name.'
    return
  }
  titleField.value?.blur()
}

/** Escape: the old name back, and out of the field. Arranging keeps on. */
function onNameEscape(): void {
  nameDraft.value = isNew.value ? '' : nameFrom
  nameError.value = undefined
  titleField.value?.blur()
}

/** A click away saves (a new item's adds it); from an empty name, it puts the old name back. */
function onNameBlur(): void {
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
 * Remove asks first, then takes the item off the week the page shows and every week after it
 * (K127), and goes back to the week. It is the one way an item comes off the week (K120). The week is pinned when asking: past midnight on
 * Sunday the question no longer applies, and nothing is removed.
 */
async function remove(ev: MouseEvent): Promise<void> {
  const button = ev.currentTarget as HTMLElement
  const week = planner.weekKey
  const yes = await confirm({
    title: `Remove ${shown.value!.name}?`,
    message:
      'It comes off this week and the weeks after. Earlier weeks keep it, with its marks and notes.',
    confirmLabel: 'Remove',
    returnFocus: () => (button.isConnected ? button : null),
  })
  if (!yes || planner.weekKey !== week || !inWeek.value) return
  leaveForWeek()
  trackers.removeItem(props.section, itemId.value!)
}

/* ---- Recent weeks ---- */

const weeks = computed(() =>
  itemHistory({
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
  }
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
  details.add(props.section, id, planner.weekKey, { notes: notesFit ? draft.value : '', fields })
  createdId.value = id
  justAdded.value = true
  // The plan the form shows is the item's now: the item arriving reloads nothing.
  planSeen = planJson()
  notesSeen = storedNotes.value
  for (const [i, f] of type.value.fields.entries()) fieldsSeen[f.key] = storedFields.value[i]!
  history.replaceState(history.state, '', itemHref(props.section, id))
  return true
}

// Leaving the page with a field still focused (a link elsewhere, the tab hidden): what it holds is
// saved, as a click away would.
function flush(): void {
  if (isNew.value) return
  saveNotes()
  for (const f of type.value.fields) saveField(f.key)
}
const onHidden = () => {
  if (document.visibilityState === 'hidden') flush()
}
document.addEventListener('visibilitychange', onHidden)
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onHidden)
  flush()
})

/* ---- Arranging: which sections every page of the type shows, and their order (K66). ---- */

const arrangeButton = useTemplateRef<InstanceType<typeof Button>>('arrangeButton')
const arranging = ref(false)
const arrangement = computed(() => planner.arrangementFor(type.value.id))
/**
 * The sections the page shows outside arranging, in order. A new item shows its plan even when
 * the type hides it: the plan is what it is added with (K104).
 */
const visible = computed(() =>
  isNew.value
    ? arrangement.value.order.filter((k) => k === 'plan' || !arrangement.value.hidden.includes(k))
    : shownSections(arrangement.value),
)
/** Each section's heading, which also names its controls ("Show Notes", "Move Notes up"). */
const titles = computed<Record<SectionKey, string>>(() => ({
  notes: 'Notes',
  details: 'Details',
  plan: planHeading.value,
  history: 'Recent weeks',
}))
const headingIds: Record<SectionKey, string> = {
  notes: ids.notes,
  details: ids.details,
  plan: ids.plan,
  history: ids.weeks,
}
/** Each section's test id, as the page always had them. */
const TEST_IDS: Record<SectionKey, string> = {
  notes: 'item-notes',
  details: 'item-details',
  plan: 'item-plan',
  history: 'item-weeks',
}
const arrangeLine = computed(
  () =>
    `Choose which sections every ${type.value.itemLabel.toLowerCase()} page shows, and their order.`,
)

function focusArrange(): void {
  ;(arrangeButton.value!.$el as HTMLElement).focus()
}

/** Pressing the button keeps focus on it: the same button reads "Done" while arranging. */
function toggleArranging(): void {
  arranging.value = !arranging.value
}

/** Escape anywhere on the page leaves arranging, with focus on the button. Listening only while
 * arranging. */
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
  planner.setArrangement(type.value.id, showSection(arrangement.value, key, shown))
}

function atEnd(key: SectionKey, delta: -1 | 1): boolean {
  const i = arrangement.value.order.indexOf(key)
  return delta < 0 ? i === 0 : i === arrangement.value.order.length - 1
}

/**
 * Moves a section one place; at an end the press does nothing (its button is aria-disabled, so
 * focus stays on it). Focus stays on the moved section's same button, or goes to its other one
 * when the move took it to an end.
 */
async function onMove(key: SectionKey, delta: -1 | 1): Promise<void> {
  if (atEnd(key, delta)) return
  planner.setArrangement(type.value.id, moveSection(arrangement.value, key, delta))
  await nextTick()
  const button = (d: number) =>
    root.value!.querySelector<HTMLElement>(`[data-move-key="${key}"][data-move="${d}"]`)!
  ;(atEnd(key, delta) ? button(-delta) : button(delta)).focus()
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
  and the same page for a new item at #/new/<section> (K259): one of the Settings page's family, no
  Header (K52), Settings' sizes (K51). The head (Back to the week and Arrange sections, the type,
  the name as its field), then layout A (K65), rows like Settings: This week's plan, Notes,
  Details and Recent weeks, each heading in the week's name column and its content beside it, a
  line rule above each row. Every typed field is plain words, saved when it loses focus (K259,
  K262). A new item shows every row, empty where it has nothing yet (K260), and is added when its
  name goes in. Folded, one column in the same order. On paper: the head, the notes and the details.
-->
<template>
  <div
    v-if="shown || isNew"
    ref="root"
    class="flex flex-col pt-[calc(var(--u)*28)] pb-[calc(var(--u)*64)] print:pt-0"
    data-slot="item-page"
    :data-testid="isNew ? 'new-item-page' : 'item-page'"
  >
    <div class="flex flex-wrap items-center justify-between gap-x-[calc(var(--u)*16)] gap-y-2">
      <TextLink
        href="#/"
        class="inline-flex items-center gap-1.5 self-center text-(length:--set-text) [&_svg]:size-(--set-icon)"
        data-noprint
        data-testid="back-to-week"
        @click="backToWeek"
        ><ChevronLeft :stroke-width="1.5" aria-hidden="true" />Back to the week</TextLink
      >
      <Button
        ref="arrangeButton"
        variant="quiet"
        :class="arranging && 'border-control-border'"
        data-noprint
        data-testid="item-arrange"
        @click="toggleArranging"
      >
        <template v-if="arranging"><Check :stroke-width="1.5" />Done</template>
        <template v-else><List :stroke-width="1.5" />Arrange sections</template>
      </Button>
    </div>
    <p
      class="label mt-[calc(var(--u)*16)] text-(length:--set-label) leading-snug text-ink-secondary print:mt-0"
      data-testid="item-type"
    >
      {{ isNew ? `New ${type.itemLabel.toLowerCase()}` : type.itemLabel }}
    </p>
    <div class="mt-[calc(var(--u)*4)] mb-[calc(var(--u)*28)] flex flex-col gap-2">
      <!-- The name is the title's own field (K257): a click puts the cursor in it. A new item's is
           empty with "Name" in it (K258). Not in the week (or a programme's), the plain title. -->
      <h1
        ref="heading"
        tabindex="-1"
        class="title-1 min-w-0 text-(length:--fs-title) leading-tight break-words text-ink focus:outline-none"
      >
        <TitleField
          v-if="inWeek || isNew"
          ref="titleField"
          v-model="nameDraft"
          placeholder="Name"
          :error="!!nameError"
          :describedby="nameError ? `${ids.name}-error` : undefined"
          data-testid="item-name-field"
          @enter="onNameEnter"
          @escape="onNameEscape"
          @blur="onNameBlur"
        />
        <template v-else>{{ shown!.name }}</template>
      </h1>
      <InlineMessage
        v-if="nameError"
        :id="`${ids.name}-error`"
        tone="error"
        class="text-(length:--set-caption)"
        data-noprint
        >{{ nameError }}</InlineMessage
      >
    </div>

    <!-- Whose notes and details these are, and how far an edit reaches (option B). Arranging has
         its own line in this place. -->
    <p
      v-if="!arranging"
      :class="LEDE"
      class="-mt-[calc(var(--u)*12)] mb-[calc(var(--u)*28)]"
      data-testid="item-week-line"
    >
      {{ weekLine }}
    </p>
    <!-- The Group field (K280), under the week line: activities with one group fold together. -->
    <GroupField
      v-if="groupable && !arranging"
      class="mb-[calc(var(--u)*28)]"
      :value="groupValue"
      :groups="trackers.groupsOf(section)"
      :disabled="isNew"
      data-noprint
      @change="onGroup"
    />
    <!-- Arranging (K66): every section, hidden ones too, as its heading over Show and the moves. -->
    <template v-if="arranging">
      <p :class="LEDE" class="mb-[calc(var(--u)*16)]" data-testid="item-arrange-line">
        {{ arrangeLine }}
      </p>
      <section
        v-for="key in arrangement.order"
        :key="key"
        :aria-labelledby="headingIds[key]"
        :class="ARRANGE_ROW"
        :data-testid="TEST_IDS[key]"
      >
        <div
          class="flex flex-col items-start gap-[calc(var(--u)*6)] folded:flex-row folded:items-center folded:justify-between folded:gap-2"
        >
          <h2 :id="headingIds[key]" :class="H2" class="folded:min-w-0 folded:flex-1">
            {{ titles[key] }}
          </h2>
          <div class="flex items-center gap-[calc(var(--u)*8)] folded:gap-0">
            <Switch
              :model-value="!arrangement.hidden.includes(key)"
              label="Show"
              :context="titles[key]"
              @update:model-value="onShow(key, $event)"
            />
            <IconButton
              :label="`Move ${titles[key]} up`"
              :aria-disabled="atEnd(key, -1) ? 'true' : undefined"
              :class="MOVE"
              :data-move-key="key"
              data-move="-1"
              @click="onMove(key, -1)"
              ><ArrowUp
            /></IconButton>
            <IconButton
              :label="`Move ${titles[key]} down`"
              :aria-disabled="atEnd(key, 1) ? 'true' : undefined"
              :class="MOVE"
              :data-move-key="key"
              data-move="1"
              @click="onMove(key, 1)"
              ><ArrowDown
            /></IconButton>
          </div>
        </div>
        <!-- One word, so the order reads at a glance; folded, the Switch says it. -->
        <p
          class="body text-(length:--set-text) leading-normal folded:hidden"
          :class="arrangement.hidden.includes(key) ? 'text-ink-secondary' : 'text-ink'"
          data-testid="item-arrange-state"
        >
          {{ arrangement.hidden.includes(key) ? 'Hidden' : 'Shown' }}
        </p>
      </section>
    </template>
    <p v-else-if="!visible.length" :class="LEDE" data-testid="item-all-hidden">
      Every section is hidden. Arrange sections to show one.
    </p>
    <!-- The shown sections, in the type's order. -->
    <template v-for="key in arranging ? [] : visible" :key="key">
      <!-- Notes: the person's own words, formatted, edited where they stand (K254). -->
      <section
        v-if="key === 'notes'"
        :aria-labelledby="ids.notes"
        :class="ROW"
        data-testid="item-notes"
      >
        <h2 :id="ids.notes" :class="H2">Notes</h2>
        <div :class="BODY">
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
      </section>

      <section
        v-else-if="key === 'details'"
        :aria-labelledby="ids.details"
        :class="ROW"
        data-testid="item-details"
      >
        <h2 :id="ids.details" :class="H2">Details</h2>
        <div v-if="absent" :class="BODY">
          <!-- Read-only, from the closest plan's week: each label over its value. -->
          <dl v-if="filled.length" :class="FIELDS" data-testid="item-latest-details">
            <div v-for="f in filled" :key="f.key" class="flex min-w-0 flex-col gap-1">
              <dt class="label text-(length:--set-label) leading-snug text-ink">{{ f.label }}</dt>
              <dd class="body text-(length:--set-text) leading-normal break-words text-ink">
                {{ f.value }}
              </dd>
            </div>
          </dl>
          <p v-else :class="LEDE">No details.</p>
        </div>
        <div v-else :class="BODY">
          <div :class="FIELDS" class="print:hidden">
            <div
              v-for="f in type.fields"
              :key="f.key"
              class="flex min-w-0 flex-col gap-2"
              :class="f.key === 'link' && 'col-span-full'"
            >
              <TextField
                :id="`${ids.details}-${f.key}`"
                :model-value="fieldDrafts[f.key]"
                :label="f.label"
                :placeholder="f.placeholder"
                plain
                :error="fieldErrors[f.key]"
                :data-field="f.key"
                @update:model-value="onField(f.key, $event)"
                @change="saveField(f.key)"
              />
              <TextLink
                v-if="f.key === 'link' && linkHost"
                :href="fieldDrafts.link!.trim()"
                target="_blank"
                rel="noopener noreferrer"
                class="self-start text-(length:--set-text) break-all"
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
      </section>

      <!-- A programme's activity: the Programme row in the plan's place (ProgrammeChart card,
           K145). -->
      <section
        v-else-if="key === 'plan' && programme"
        :aria-labelledby="ids.plan"
        :class="ROW"
        data-noprint
        data-testid="programme-section"
      >
        <h2 :id="ids.plan" :class="H2">Programme</h2>
        <div :class="BODY">
          <ItemProgramme :tracker="section" :activity="itemId!" />
        </div>
      </section>

      <!-- This week's plan, or the latest one read-only. -->
      <section
        v-else-if="key === 'plan'"
        :aria-labelledby="ids.plan"
        :class="ROW"
        data-noprint
        data-testid="item-plan"
      >
        <h2 :id="ids.plan" :class="H2">{{ planHeading }}</h2>
        <div :class="BODY">
          <PlanFields
            v-if="inWeek || isNew"
            :kind="planKind"
            :weighted="type.weighted"
            :form="form"
            :cardio-form="cardioForm"
            :target="planItem ? planItem.target : newTarget"
            :errors="planErrors"
            :id-base="ids.form"
            @change="onPlanChange"
            @update:target="onTarget"
          />
          <dl v-else :class="FIELDS" data-testid="item-latest-plan">
            <div v-for="[label, value] in latestRows" :key="label" class="flex flex-col gap-1">
              <dt class="label text-(length:--set-label) leading-snug text-ink">{{ label }}</dt>
              <dd class="body text-(length:--set-text) leading-normal text-ink">{{ value }}</dd>
            </div>
          </dl>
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
          <!-- The activity's work, week by week (K289, WorkChart card). -->
          <ItemWork v-if="workable" :section="section" :item="itemId!" />
        </div>
      </section>

      <section
        v-else
        :aria-labelledby="ids.weeks"
        :class="ROW"
        data-noprint
        data-testid="item-weeks"
      >
        <h2 :id="ids.weeks" :class="H2">Recent weeks</h2>
        <div :class="BODY">
          <!-- A new item has no weeks yet (K260). -->
          <p v-if="isNew" :class="LEDE" data-testid="item-weeks-none">
            Nothing marked yet. Each week’s marks show here.
          </p>
          <RecentWeeks v-else :weeks="weeks" :mark-set="planner.markSet" :labelledby="ids.weeks" />
        </div>
      </section>
    </template>
    <!-- Remove, last on the page in a section of its own, in Edit plan and outside it (K104,
         K120). Not one of the sections a type arranges. -->
    <section
      v-if="inWeek && !arranging"
      :aria-labelledby="ids.remove"
      :class="ROW"
      data-noprint
      data-testid="item-remove"
    >
      <h2 :id="ids.remove" :class="H2">Remove</h2>
      <div :class="BODY">
        <Button class="self-start" data-testid="item-remove-button" @click="remove"
          ><Trash2 :stroke-width="1.5" />Remove from this week on</Button
        >
      </div>
    </section>
  </div>
</template>

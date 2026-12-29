import { reactive, ref, watch } from 'vue'
import { useTrackersStore, type NewItem } from '@/stores/trackers'
import { useExerciseForm } from '@/composables/exerciseForm'
import { useCardioForm } from '@/composables/cardioForm'
import { useMeasureForm } from '@/composables/measureForm'
import {
  cardioPlanErrors,
  exercisePlanErrors,
  hasPlanErrors,
  measurePlanErrors,
} from '@/composables/planErrors'
import type { PlanErrors } from '@/components/PlanFields.vue'
import type { Cardio, Exercise, Food } from '@/lib/storage'
import type { Tracked } from '@/lib/tracker'
import type { TrackerType } from '@/lib/trackerTypes'

export interface PlanFormOptions {
  /** The tracker, by its id, and its kind. */
  section: () => string
  type: () => TrackerType
  /** The activity as the week's plan has it on `fromDay`; null when it isn't there to edit. */
  item: () => Tracked | null
  /** A new activity: its plan stays in the form until it is added. */
  isNew: () => boolean
  /** The day an edit counts from, 0 for Monday. */
  fromDay: () => number
  /** Every save asks this first: a page can close because someone else signed in. */
  samePerson: () => boolean
}

/**
 * An activity's plan on its page (ItemPage card, D4): the fields for its kind, each change saved at
 * once to the week's plan, unless a number isn't valid. A change to the plan from anywhere else
 * loads the fields again; one made here doesn't, which would replace what is being typed.
 */
export function usePlanForm(o: PlanFormOptions) {
  const trackers = useTrackersStore()
  const form = useExerciseForm()
  /** A cardio item's time and distance (K90). */
  const cardioForm = useCardioForm()
  /** A food's or a habit's measure (K424). */
  const measureForm = useMeasureForm()
  const errors = reactive<PlanErrors>({})
  /** A new item's Times a week, until it is added (the kind's starting goal). */
  const newTarget = ref(o.type().newTarget)

  /** The form of the item's kind: what it holds, and what is wrong with it. */
  const kind = () => {
    const plan = o.type().plan
    if (plan === 'cardio')
      return { value: cardioForm.value, wrong: () => cardioPlanErrors(cardioForm) }
    if (plan === 'exercise') return { value: form.value, wrong: () => exercisePlanErrors(form) }
    return { value: measureForm.value, wrong: () => measurePlanErrors(measureForm) }
  }

  /** The plan item as this page last left it: a change from anywhere else reloads the fields. */
  let planSeen = ''
  const planJson = (): string => JSON.stringify(o.item())
  /** The fields as they were last loaded or saved: they differ while a number is being typed. */
  let formSeen = ''
  const formJson = (): string => JSON.stringify(kind().value())

  /** The fields and the plan say the same now: neither saves nor reloads the other. */
  function settled(): void {
    planSeen = planJson()
    formSeen = formJson()
  }

  function load(): void {
    const item = o.item()
    const plan = o.type().plan
    if (item && plan === 'cardio') cardioForm.load(item as Cardio)
    else if (plan === 'food') measureForm.load((item as Food | null) ?? undefined)
    else if (item) form.load(item as Exercise)
    // A new exercise starts at one set of one rep, Reps, Per set, no weight (K104).
    else if (o.isNew()) form.load()
    errors.sets = errors.reps = errors.weight = undefined
    errors.minutes = errors.distance = undefined
    errors.perDay = errors.unit = undefined
    settled()
  }
  watch(planJson, (now) => {
    if (now !== planSeen) load()
  })
  load()

  /** A field changed: this week's plan takes them all, unless a number isn't valid. */
  function onChange(): void {
    if (!o.samePerson()) return
    Object.assign(errors, kind().wrong())
    if (hasPlanErrors(errors)) return
    if (!o.isNew()) {
      const item = o.item()!
      trackers.updateItem(
        o.section(),
        item.id,
        { ...kind().value(), name: item.name, target: item.target },
        o.fromDay(),
      )
      planSeen = planJson()
    }
    formSeen = formJson()
  }

  /**
   * Saves the numbers still being typed. A box saves on `change`, which Safari doesn't send when
   * the box goes with its page.
   */
  function saveTyped(): void {
    if (formJson() !== formSeen) onChange()
  }

  /** Times a week, through the dialog's goal action, counted from the day the page edits from. */
  function onTarget(value: number): void {
    if (!o.samePerson()) return
    if (o.isNew()) {
      newTarget.value = value
      return
    }
    const item = o.item()!
    trackers.changeTarget(o.section(), item.id, value - item.target, o.fromDay())
    planSeen = planJson()
  }

  /**
   * The plan a new item goes in with. One with an error goes in as the kind's start; the fields
   * keep what was typed.
   */
  function start(): Partial<NewItem> {
    const { value, wrong } = kind()
    const plan = o.type().plan
    if (plan === 'food' || !hasPlanErrors(wrong())) return value()
    if (plan === 'cardio') return {}
    const fresh = useExerciseForm()
    fresh.load()
    return fresh.value()
  }

  return {
    form,
    cardioForm,
    measureForm,
    errors,
    newTarget,
    onChange,
    onTarget,
    saveTyped,
    start,
    settled,
  }
}

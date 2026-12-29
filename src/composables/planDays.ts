import { computed, ref, watch } from 'vue'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import type { Exercise, Food } from '@/lib/storage'
import { DAY_FIELDS, dayValue } from '@/lib/plans'
import { weekGoalFrom, type Tracked } from '@/lib/tracker'
import type { TrackerType } from '@/lib/trackerTypes'
import {
  changeSentence,
  fromDayLine,
  fromDayOptions,
  goalSentence,
  type DayPlan,
} from '@/lib/words'

export interface PlanDaysOptions {
  /** The tracker, by its id, and its kind. */
  section: () => string
  type: () => TrackerType
  itemId: () => string | null
  /** The item in the week the planner shows; null when it isn't there to edit. */
  inWeek: () => Tracked | null
}

/**
 * The days of an activity's plan on its page (ItemPage card, K286, K288): the day an edit counts
 * from, the plan as it stands that day, and the change already made within the week, in words.
 */
export function usePlanDays({ section, type, itemId, inWeek: itemInWeek }: PlanDaysOptions) {
  const planner = usePlannerStore()
  const trackers = useTrackersStore()
  const inWeek = computed(itemInWeek)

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
  const fromDay = computed(() => pickedDay.value ?? trackers.fromDayOf())
  const planItem = computed(() =>
    inWeek.value
      ? (trackers.dayItemsOf(section(), fromDay.value).find((it) => it.id === itemId()) ??
        inWeek.value)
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
          (d) =>
            trackers.dayItemsOf(section(), d).find((it) => it.id === itemId()) ?? inWeek.value!,
        )
      : null,
  )
  /** Each day's values of the fields that follow the day (`DAY_FIELDS`), Monday first. */
  const dayPlans = computed<DayPlan[] | null>(
    () =>
      weekItems.value?.map((it) =>
        Object.fromEntries(DAY_FIELDS[type().id].map((f) => [f, dayValue(it, f)])),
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
    trackers.updateItem(section(), id, before, from)
    const onDay = trackers.dayItemsOf(section(), day).find((it) => it.id === id)!
    const next: Record<string, unknown> = { ...onDay }
    for (const f of moved) {
      if (Object.hasOwn(after, f)) next[f] = after[f]
      else delete next[f]
    }
    trackers.updateItem(section(), id, next as typeof onDay, day)
  }

  return {
    fromDay,
    planItem,
    changeWords,
    goalWords,
    changeDay,
    fromWords,
    fromOptions,
    onPickDay,
  }
}

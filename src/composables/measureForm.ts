import { ref } from 'vue'
import { MAX_SETS, MAX_UNIT, NEW_FOOD_TARGET, normaliseUnit, type Food } from '@/lib/storage'
import type { NewItem } from '@/stores/trackers'
import { LOG_OPTIONS, logMeasureOf, type LogChoice } from '@/lib/trackerTypes'
import { wholeNumberError, wholeOnly } from '@/composables/exerciseForm'

/** A new count's target for a day (K424), as a new exercise starts at one set of one (K104). */
export const NEW_PER_DAY = 1

/**
 * State and input handling for a food's or a habit's plan (K424), on its page: its measure, and a
 * count's target for a day and unit. The target and unit stay in the form while another measure is
 * chosen, so a slip to Traffic light and back loses neither, but only a count sends them.
 */
export function useMeasureForm() {
  const measure = ref<LogChoice>('yes')
  const perDay = ref(String(NEW_PER_DAY))
  const unit = ref('')
  const target = ref(NEW_FOOD_TARGET)
  /** The last target for a day that was in the plan, which an emptied field takes back. */
  let savedPerDay = NEW_PER_DAY

  function onMeasure(value: string): void {
    const choice = LOG_OPTIONS.find((o) => o.value === value)
    if (choice) measure.value = choice.value
  }
  function onPerDayInput(ev: Event): void {
    const input = ev.target as HTMLInputElement
    input.value = perDay.value = wholeOnly(input.value)
  }
  function onUnitInput(ev: Event): void {
    unit.value = (ev.target as HTMLInputElement).value
  }
  /** Left or Enter: an emptied number is the saved one again, and the unit is as it is stored,
   * unless it is no word: that stays as typed, with its message. */
  function settle(): void {
    if (!perDay.value.trim()) perDay.value = String(savedPerDay)
    else if (perDayError() === undefined) savedPerDay = parseInt(perDay.value, 10)
    if (!unitError()) unit.value = normaliseUnit(unit.value)
  }

  /** What is wrong with a count's target for a day; nothing for the other measures. */
  function perDayError(): string | undefined {
    if (measure.value !== 'count' || !perDay.value.trim()) return undefined
    const n = parseInt(perDay.value, 10)
    return (
      wholeNumberError(perDay.value) ??
      (n < 1 ? 'Enter 1 or more.' : n > MAX_SETS ? `Enter ${MAX_SETS} or fewer.` : undefined)
    )
  }

  /** A count's unit is a word (K428): "3" beside "5 a day" would read as another number. */
  function unitError(): string | undefined {
    if (measure.value !== 'count' || !unit.value.trim() || normaliseUnit(unit.value))
      return undefined
    return 'Enter a word, such as cups.'
  }

  /** What the plan takes: a target for a day with an error goes in as the last good one, a
   * unit with one as none. */
  function value(): Pick<NewItem, 'measure' | 'perDay' | 'unit'> {
    if (measure.value === 'yes') return {}
    if (measure.value === 'light') return { measure: 'light' }
    return {
      measure: 'count',
      perDay: perDayError() ? savedPerDay : parseInt(perDay.value, 10) || savedPerDay,
      unit: normaliseUnit(unit.value),
    }
  }

  /** Fill the form from an item as its plan has it; nothing given, a new one: yes or no. */
  function load(it?: Food): void {
    measure.value = logMeasureOf(it)
    savedPerDay = it?.perDay ?? NEW_PER_DAY
    perDay.value = String(savedPerDay)
    unit.value = it?.unit ?? ''
    target.value = it?.target ?? NEW_FOOD_TARGET
  }

  return {
    measure,
    perDay,
    unit,
    target,
    maxUnit: MAX_UNIT,
    onMeasure,
    onPerDayInput,
    onUnitInput,
    settle,
    perDayError,
    unitError,
    value,
    load,
  }
}

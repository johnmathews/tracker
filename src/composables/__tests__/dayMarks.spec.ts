import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useDayMarks } from '@/composables/dayMarks'
import { useDetailsStore } from '@/stores/details'
import { usePlannerStore } from '@/stores/planner'
import { useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { fridayOrder } from '@/lib/__tests__/orderCase'
import type { Mark, Weekday } from '@/lib/storage'
import type { Tracked } from '@/lib/tracker'
import type { TrackerInfo } from '@/lib/trackers'

/*
 * The days whose border takes the recommended colour (docs/specs/2027-01-01-programme-order.md §6),
 * in John's week, Mon 28 Dec 2026 to Sun 3 Jan 2027, on the Friday.
 */
const WEEK = '2026-12-28'
const _ = null
const SWING = { id: 'swing', name: 'Swing', sets: 5, reps: 5, target: 2 }
const SQUAT = { id: 'squat', name: 'Squat', sets: 3, reps: 5, target: 1 }
const KETTLEBELLS: TrackerInfo = {
  id: 'k',
  name: 'Kettlebells',
  kind: 'strength',
  position: 0,
  dailyTarget: 2,
  startWeek: null,
  endWeek: null,
}

function week(log: Record<string, (Mark | null)[]> = {}, days: Record<string, Weekday[]> = {}) {
  useTrackersStore().adopt([KETTLEBELLS], {
    k: { plans: { [WEEK]: [SWING, SQUAT] }, log: { [WEEK]: log } },
  })
  for (const [item, recommendedDays] of Object.entries(days))
    useDetailsStore().adoptItem('k', item, WEEK, { recommendedDays })
}

/** The coloured days of an item in the week on show, as their day names. */
function coloured(item: Tracked): string {
  const days = usePlannerStore().days
  const on = useDayMarks(
    () => 'k',
    () => days,
  ).recommendedFor(item)
  return days.flatMap((d, i) => (on[i] ? [d.key.slice(8)] : [])).join(' ')
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 1, 9, 0))
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => vi.useRealTimers())

describe('the days in the recommended colour (K518)', () => {
  it('are every recommended day: past, marked and after the goal is met', () => {
    week({ swing: ['great', 'great', 'great', _, _, _, _] }, { swing: ['mon', 'thu', 'sat'] })
    expect(coloured(SWING)).toBe('28 31 02')
  })

  it('are where the order has the session, done or to come, not the recommended days', () => {
    week({ swing: [_, 'great', _, _, _, _, _] }, { swing: ['mon', 'thu'], squat: ['thu'] })
    useSyncStore().order = fridayOrder()
    expect(coloured(SWING)).toBe('28 29 01')
    expect(coloured(SQUAT)).toBe('01')
  })

  it('leave out a rest day', () => {
    week({}, { swing: ['mon', 'fri'] })
    useTrackersStore().toggleRest('k', 0)
    expect(coloured(SWING)).toBe('01')
  })

  it('are none with the colour None', () => {
    week({}, { swing: ['mon', 'fri'] })
    usePlannerStore().setRecommendedColour('none')
    expect(coloured(SWING)).toBe('')
  })
})

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { detailsSource, planSource, type PlanDaysByWeek, type Plans } from '@/lib/plans'
import {
  defaultCardio,
  defaultExercises,
  defaultFoods,
  markKind,
  restFromMasks,
  type DetailRows,
  type DetailsMap,
  type ItemDetails,
  type Log,
  type Mark,
  type MarkKind,
} from '@/lib/storage'
import {
  dayCounts,
  goalMet,
  goalsMet,
  metDays,
  totalFor,
  weekGoal,
  type Tracked,
} from '@/lib/tracker'
import { SECTIONS, type Section } from '@/lib/trackerTypes'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'
import { noDetails, useDetailsStore } from '@/stores/details'
import { firstTrackers } from '@/lib/trackers'

// The shared contract with the API's insights module: what a week shows, as the screen shows it.
// api/tests/test_insights.py runs the same files through tracker_api.insights.
const FIXTURES = join(import.meta.dirname, '../../../fixtures/insights')

type ExpectedItem = {
  id: string
  name: string
  target: number
  done: number
  great: number
  partial: number
  missed: number
  goalMet: boolean
  /** The item's notes, from its details for the case's week (D2); "" when left out. */
  notes?: string
}

type InsightsCase = {
  description: string
  section: Section
  week: string
  today: string
  /** Exercises a day or foods a day; null for a section with none (cardio, K90). */
  dailyTarget: number | null
  plans: Plans<Tracked>
  log: Log
  /** The section's item details, by item and then week; none when left out. */
  details?: DetailsMap
  /** The rest days (K218), by Monday: a 7-bit mask, Monday in bit 0, as the API keeps them. */
  rest?: Record<string, number>
  /** The plans' day values, by week (docs/api.md §3, Day values); none when left out. */
  days?: PlanDaysByWeek
  expected: {
    planWeek: string | null
    dayCounts: number[]
    metDays: boolean[]
    future: boolean[]
    /** Each day of the case's week is a rest day; none when left out. */
    rest?: boolean[]
    /** Null with no daily target. */
    daysMet: number | null
    goalsMet: number
    items: ExpectedItem[]
  }
}

const CASES: [string, InsightsCase][] = readdirSync(FIXTURES)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => [f, JSON.parse(readFileSync(join(FIXTURES, f), 'utf8')) as InsightsCase])

/** Which row of an item's details a week reads (D2), as `details_source` in insights.py. */
type SourceCase = {
  description: string
  week: string
  rows: DetailRows
  expected: { source: string | null; details: ItemDetails | null }
}

const SOURCE_DIR = join(FIXTURES, 'details-source')
const SOURCE_CASES: [string, SourceCase][] = readdirSync(SOURCE_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => [f, JSON.parse(readFileSync(join(SOURCE_DIR, f), 'utf8')) as SourceCase])

/** The notes an item's details show in `week`; "" with none. */
function notesIn(c: InsightsCase, id: string): string {
  const rows = c.details?.[id] ?? {}
  const source = detailsSource(rows, c.week)
  return (source === null ? undefined : rows[source]!.notes) ?? ''
}

const DEFAULTS: Record<Section, () => Tracked[]> = {
  exercise: defaultExercises,
  cardio: defaultCardio,
  diet: defaultFoods,
}

/** The days a target meets: none at all without one (cardio, K90). */
function metFor(counts: number[], target: number | null): boolean[] {
  return target === null ? counts.map(() => false) : metDays(counts, target)
}

/** A local-time date from `YYYY-MM-DD`, at noon so no clock change moves it to another day. */
function localDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y!, m! - 1, d!, 12)
}

function kindCount(days: (Mark | null)[], kind: MarkKind): number {
  return days.filter((m) => m !== null && markKind(m) === kind).length
}

/** The case's week's rest days, Monday first, from its mask; none without one. */
function restIn(c: InsightsCase): boolean[] {
  const mask = c.rest?.[c.week] ?? 0
  return Array.from({ length: 7 }, (_, day) => (mask & (1 << day)) !== 0)
}

/** The expected items with each one's notes spelt out, "" when the fixture leaves them out. */
function expectedItems(c: InsightsCase): Required<ExpectedItem>[] {
  return c.expected.items.map((it) => ({ ...it, notes: it.notes ?? '' }))
}

describe('insights fixtures', () => {
  it('finds the fixture files', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(18)
    expect(CASES.map(([name]) => name)).toEqual(
      expect.arrayContaining(['plan-days-goal-raised.json', 'plan-days-goal-to-zero.json']),
    )
  })

  // The rules as src/lib holds them: planSource, the defaults, and the tracker helpers.
  it.each(CASES)('%s: the lib rules', (_, c) => {
    const planWeek = planSource(c.plans, c.week)
    expect(planWeek).toBe(c.expected.planWeek)
    const items: Tracked[] = planWeek !== null ? c.plans[planWeek]! : DEFAULTS[c.section]()
    const week = c.log[c.week] ?? {}
    // Only a week's own plan has day values; a carried week reads its items all week.
    const days = c.days?.[c.week] ?? {}

    const kind = SECTIONS[c.section].id
    const counts = dayCounts(kind, items, week)
    expect(counts).toEqual(c.expected.dayCounts)
    const met = metFor(counts, c.dailyTarget)
    expect(met).toEqual(c.expected.metDays)
    expect(c.dailyTarget === null ? null : met.filter(Boolean).length).toBe(c.expected.daysMet)
    // The rest days the API reads from the same mask (K218). Met stays marks-only whatever they
    // are (K219): `metDays` above matches the fixture's, which leaves rest-only days unmet; the
    // grid shows rest over met.
    expect(restIn(c)).toEqual(c.expected.rest ?? Array(7).fill(false))
    expect(goalsMet(kind, items, week, days)).toBe(c.expected.goalsMet)
    expect(
      items.map((it) => {
        const marks = week[it.id] ?? []
        const done = totalFor(kind, week, it.id)
        return {
          id: it.id,
          name: it.name,
          // The week's goal from its days' targets (D3); the item's own with no day values.
          target: weekGoal(it, days),
          done,
          great: kindCount(marks, 'great'),
          partial: kindCount(marks, 'partial'),
          missed: kindCount(marks, 'missed'),
          goalMet: goalMet(done, weekGoal(it, days)),
          // An item's notes are its details' for the week, never a week's plan's.
          notes: notesIn(c, it.id),
        }
      }),
    ).toEqual(expectedItems(c))
  })

  describe('through the stores', () => {
    beforeEach(() => {
      localStorage.clear()
      setActivePinia(createPinia())
    })
    afterEach(() => {
      vi.useRealTimers()
    })

    // The screen's own path: the store picks the items and counts the days, and says which are
    // still to come against its clock.
    it.each(CASES)('%s: the week on screen', (_, c) => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(localDate(c.today))
      const planner = usePlannerStore()
      const trackers = useTrackersStore()
      // Rest days as the stores keep them (K218): week → 7 flags, from the API's masks.
      const data = { plans: c.plans, log: c.log, rest: restFromMasks(c.rest ?? {}) }
      // Cardio has no daily target (K90): the trackers keep their own.
      const pick = SECTIONS[c.section].pickKey
      const settings = {
        accent: '#30d158',
        dailyPick: 3,
        foodPick: 2,
        ...(pick ? { [pick]: c.dailyTarget } : {}),
      }
      planner.adopt(settings)
      trackers.adopt(firstTrackers(settings), { [c.section]: data as never })
      const details = useDetailsStore()
      details.adopt({ ...noDetails(), [c.section]: c.details ?? {} })
      // Whole weeks between today's Monday and the case's, which a week offset steps through.
      const weeks = Math.round(
        (localDate(c.week).getTime() - localDate(planner.currentWeekKey).getTime()) /
          (7 * 24 * 3600 * 1000),
      )
      planner.weekOffset = weeks
      expect(planner.weekKey).toBe(c.week)

      const items = trackers.itemsOf(c.section)
      const counts = trackers.dayCounts(c.section)
      expect(items.map((it) => it.id)).toEqual(c.expected.items.map((it) => it.id))
      // The note the row and the item page show is the one insights gives.
      expect(items.map((it) => details.notesOf(c.section, it.id, planner.weekKey))).toEqual(
        expectedItems(c).map((it) => it.notes),
      )
      expect(counts).toEqual(c.expected.dayCounts)
      expect(metFor(counts, pick && trackers.dailyTarget(c.section))).toEqual(c.expected.metDays)
      expect(trackers.restDays(c.section)).toEqual(c.expected.rest ?? Array(7).fill(false))
      expect(planner.days.map((d) => d.isFuture)).toEqual(c.expected.future)
    })
  })

  describe('details-source', () => {
    it('finds the case files', () => {
      expect(SOURCE_CASES.length).toBeGreaterThanOrEqual(5)
    })

    it.each(SOURCE_CASES)('%s', (_, c) => {
      const source = detailsSource(c.rows, c.week)
      expect(source).toBe(c.expected.source)
      expect(source === null ? null : c.rows[source]).toEqual(c.expected.details)
    })
  })
})

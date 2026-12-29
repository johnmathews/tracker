import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useImportSummary } from '@/composables/importSummary'
import { useTrackersStore } from '@/stores/trackers'
import { useDetailsStore } from '@/stores/details'
import { usePlannerStore } from '@/stores/planner'
import { firstTrackers, type TrackerInfo } from '@/lib/trackers'
import { emptySection, type ExportData } from '@/lib/transfer'

const WEEK = '2026-10-19'
const SWIM: TrackerInfo = {
  id: 'xswim',
  name: 'Swimming',
  kind: 'cardio',
  position: 3,
  dailyTarget: null,
  startWeek: null,
  endWeek: null,
}
const PLAN = { [WEEK]: [{ id: 'a', name: 'A', target: 2 }] }
const LOG = { [WEEK]: { a: ['great' as const, null, null, null, null, null, null] } }
/** A week with Wednesday rested, as the trackers store keeps rest days (K218). */
const REST_WED = [false, false, true, false, false, false, false]

/** A file's data, as `parseExport` reads it, with the first three trackers and `more`. */
function file(more: Partial<ExportData> = {}): ExportData {
  return {
    trackers: [],
    sections: { exercise: emptySection(), cardio: emptySection(), diet: emptySection() },
    settings: null,
    ...more,
  }
}

describe('what an import adds (K123)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useTrackersStore().adopt(firstTrackers(null), {})
  })

  it('counts the trackers the account doesn’t have, and their data', () => {
    const summary = useImportSummary()
    const data = file({
      trackers: [SWIM, { ...SWIM, id: 'cardio', name: 'Cardio' }],
      sections: {
        ...file().sections,
        xswim: { plans: PLAN, log: LOG, details: { a: { [WEEK]: { notes: 'Lido' } } } },
      },
    })
    expect(summary.additions(data)).toMatchObject({ trackers: 1, plans: 1, ticks: 1, details: 1 })
    expect(summary.describe(data)).toBe(
      'Adds one weekly plan and one marked day, plus one tracker and the notes and details of one item. Existing plans and marks stay as they are.',
    )
    expect(summary.addsAnything(file({ trackers: [SWIM] }))).toBe(true)
    useTrackersStore().adoptTracker(SWIM)
    expect(summary.addsAnything(file({ trackers: [SWIM] }))).toBe(false)
  })

  it('skips data for a tracker the account has as another kind, as the API does', () => {
    const t = useTrackersStore()
    t.adoptTracker({ ...SWIM, kind: 'food' })
    useDetailsStore().setNotes('xswim', 'b', WEEK, 'Mine')
    const summary = useImportSummary()
    const data = file({
      trackers: [SWIM],
      sections: { ...file().sections, xswim: { plans: PLAN, log: LOG, details: {} } },
    })
    expect(summary.additions(data)).toMatchObject({ trackers: 0, plans: 0, ticks: 0 })
    // The same kind counts against what the account holds.
    t.adoptTracker({ ...SWIM, kind: 'cardio' })
    expect(summary.additions(data)).toMatchObject({ plans: 1, ticks: 1 })
  })

  it('counts an item with rows in any week as the account’s, a cleared one too (F6)', () => {
    useTrackersStore().adoptTracker(SWIM)
    const details = useDetailsStore()
    details.adopt({ xswim: { b: { '2026-11-02': { notes: 'Later' } }, c: { [WEEK]: {} } } })
    const summary = useImportSummary()
    const notes = { [WEEK]: { notes: 'From the file' } }
    const data = file({
      trackers: [SWIM],
      sections: {
        ...file().sections,
        xswim: { plans: {}, log: {}, details: { b: notes, c: notes, d: notes } },
      },
    })
    expect(summary.additions(data)).toMatchObject({ details: 1 })
  })

  it('counts items, not rows, and not an item the file brings only cleared rows for', () => {
    useTrackersStore().adoptTracker(SWIM)
    const summary = useImportSummary()
    const rows = { [WEEK]: { notes: 'October' }, '2026-11-02': { notes: 'November' } }
    const data = file({
      trackers: [SWIM],
      sections: {
        ...file().sections,
        xswim: { plans: {}, log: {}, details: { a: rows, e: { [WEEK]: {} } } },
      },
    })
    expect(summary.additions(data)).toMatchObject({ details: 1 })
  })

  it('imports a file whose only news is rest days, and names them (K218)', () => {
    const t = useTrackersStore()
    // Wednesday is a rest day here already; the file brings it again, with Monday and Friday.
    t.adopt(firstTrackers(null), { exercise: { plans: {}, log: {}, rest: { [WEEK]: REST_WED } } })
    const summary = useImportSummary()
    const data = file({
      sections: {
        ...file().sections,
        exercise: { plans: {}, log: {}, details: {}, rest: { [WEEK]: 0b10101 } },
      },
    })
    expect(summary.additions(data)).toMatchObject({ plans: 0, ticks: 0, rest: 2 })
    expect(summary.addsAnything(data)).toBe(true)
    expect(summary.describe(data)).toBe(
      'Adds zero weekly plans and zero marked days, plus two rest days. Existing plans and marks stay as they are.',
    )
    // The same rest days again add nothing.
    const again = file({
      sections: {
        ...file().sections,
        exercise: { plans: {}, log: {}, details: {}, rest: { [WEEK]: 0b100 } },
      },
    })
    expect(summary.additions(again)).toMatchObject({ rest: 0 })
    expect(summary.addsAnything(again)).toBe(false)
  })

  it('names one rest day beside the other news, and none when the file has none', () => {
    const summary = useImportSummary()
    const data = file({
      sections: {
        ...file().sections,
        exercise: { plans: PLAN, log: {}, details: {}, rest: { [WEEK]: 0b1 } },
      },
    })
    expect(summary.describe(data)).toBe(
      'Adds one weekly plan and zero marked days, plus one rest day. Existing plans and marks stay as they are.',
    )
    expect(summary.additions(file())).toMatchObject({ rest: 0 })
  })

  it('counts goals and limits only where the account has none', () => {
    const summary = useImportSummary()
    const planner = usePlannerStore()
    const data = file({ settings: { goals: 'Swim 1 km', limits: 'A bad knee' } as never })
    expect(summary.additions(data)).toMatchObject({ goals: true, limits: true })
    planner.setGoals('Run 5 km')
    expect(summary.additions(data)).toMatchObject({ goals: false, limits: true })
    planner.setLimits('A bad back')
    expect(summary.additions(data)).toMatchObject({ goals: false, limits: false })
  })

  it('reads a file from before version 6 onto the first three trackers', () => {
    const summary = useImportSummary()
    const data = file({
      sections: { ...file().sections, diet: { plans: PLAN, log: {}, details: {} } },
    })
    expect(summary.additions(data)).toMatchObject({ trackers: 0, plans: 1 })
    // Data under an id no tracker of the file's names is the API's to skip, so it counts nothing.
    const stray = file({ sections: { xnope: { plans: PLAN, log: {}, details: {} } } })
    expect(summary.additions(stray)).toMatchObject({ plans: 0 })
  })
})

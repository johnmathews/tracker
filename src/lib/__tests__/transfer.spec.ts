import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  EXPORT_FORMAT,
  buildExport,
  downloadExport,
  emptySection,
  exportFilename,
  mergeConversations,
  mergeSettings,
  mergeSummary,
  mergeTracked,
  parseExport,
  type ExportData,
} from '@/lib/transfer'
import type {
  Conversation,
  DetailsByItem,
  DetailsMap,
  Exercise,
  Log,
  RestMasks,
} from '@/lib/storage'
import type { ItemSections } from '@/lib/itemSections'
import type { PlanDaysByWeek, Plans } from '@/lib/plans'
import type { TrackerInfo } from '@/lib/trackers'
import { detailsAtWeek, firstWeek } from '@/lib/weekDetails'
import { fixtureCases, readFixture } from './fixtures'

type Tracked = {
  plans: Plans<Exercise>
  log: Log
  details: DetailsMap
  rest?: RestMasks
  planDays?: PlanDaysByWeek
}
/** A case with a `week` reads it as the importing side's current week (D3). */
type ParseCase = { input?: unknown; inputText?: string; week?: string; expected: unknown }
type MergeCase = {
  existing: Tracked
  incoming: Tracked
  expected: Tracked
  summary: { weeks: number; ticks: number; details: number; rest?: number }
}
type SettingsCase = { existing: unknown; incoming: unknown; expected: unknown }
type ConversationsCase = {
  description: string
  existing: Conversation[]
  incoming: Conversation[]
  expected: Conversation[]
  added: number
}

describe('parseExport fixtures', () => {
  it('finds the fixture files', () => {
    expect(fixtureCases('parse').length).toBeGreaterThanOrEqual(8)
    const conversations = fixtureCases('parse').filter(([n]) => n.startsWith('conversations'))
    expect(conversations.length).toBeGreaterThanOrEqual(4)
    const names = fixtureCases('parse').map(([n]) => n)
    expect(names).toContain('v6-first-week.json')
    expect(names).toContain('v7-details.json')
    // Rest days (K218), shared with the API's tests.
    expect(names).toContain('rest.json')
    expect(names).toContain('rest-v6.json')
  })

  it.each(fixtureCases<ParseCase>('parse'))('%s', (_, c) => {
    const text = c.inputText ?? JSON.stringify(c.input)
    expect(parseExport(text, c.week)).toEqual(c.expected)
  })
})

describe('mergeTracked fixtures', () => {
  it('finds the fixture files', () => {
    expect(fixtureCases('merge').length).toBeGreaterThanOrEqual(5)
    // F6: a cleared row is the account's own.
    expect(fixtureCases('merge').map(([n]) => n)).toContain('cleared-details-are-the-accounts.json')
    expect(fixtureCases('merge').filter(([n]) => n.startsWith('rest')).length).toBe(3)
  })

  it.each(fixtureCases<MergeCase>('merge'))('%s', (_, c) => {
    expect(mergeTracked(c.existing, c.incoming)).toEqual(c.expected)
    expect(mergeSummary(c.existing, c.incoming)).toEqual(c.summary)
  })
})

describe('mergeSettings fixtures', () => {
  const file = readFixture('merge-settings.json') as { cases: SettingsCase[] }
  it.each(file.cases.map((c) => [JSON.stringify(c.existing), c] as const))(
    'existing %s',
    (_, c) => {
      expect(mergeSettings(c.existing as never, c.incoming as never)).toEqual(c.expected)
    },
  )
})

describe('mergeConversations fixtures', () => {
  const file = readFixture('merge-conversations.json') as { cases: ConversationsCase[] }
  it('finds the cases', () => {
    expect(file.cases.length).toBeGreaterThanOrEqual(5)
  })

  it.each(file.cases.map((c) => [c.description, c] as const))('%s', (_, c) => {
    const merged = mergeConversations(c.existing, c.incoming)
    expect(merged).toEqual(c.expected)
    expect(merged.length - c.existing.length).toBe(c.added)
  })
})

describe('mergeConversations', () => {
  it('copies what it adds, so later edits do not reach the imported data', () => {
    const incoming: Conversation[] = [
      {
        id: 'a',
        title: 'A',
        createdAt: 1,
        updatedAt: 1,
        turns: [{ question: 'Q', answer: 'A', stop: 'end_turn', askedAt: 1 }],
      },
    ]
    const merged = mergeConversations([], incoming)
    merged[0]!.turns[0]!.answer = 'Changed'
    expect(incoming[0]!.turns[0]!.answer).toBe('A')
  })
})

describe('mergeTracked', () => {
  const WEEK = '2026-10-19'

  it('copies what it adds, so later edits do not reach the imported data', () => {
    const incoming: Tracked = {
      plans: { [WEEK]: [{ id: 'pu', name: 'Push-ups', reps: 10, target: 4 }] },
      log: { [WEEK]: { pu: ['great', null, null, null, null, null, null] } },
      details: { pu: { [WEEK]: { notes: 'Slow.', fields: { equipment: 'Mat' } } } },
    }
    const merged = mergeTracked({ plans: {}, log: {}, details: {} }, incoming)
    merged.plans[WEEK]![0]!.reps = 99
    merged.log[WEEK]!.pu![1] = 'missed'
    merged.details.pu![WEEK]!.fields!.equipment = 'Bar'
    expect(incoming.plans[WEEK]![0]!.reps).toBe(10)
    expect(incoming.log[WEEK]!.pu![1]).toBeNull()
    expect(incoming.details.pu![WEEK]!.fields!.equipment).toBe('Mat')
  })

  it('leaves the existing data untouched', () => {
    const existing: Tracked = {
      plans: {},
      log: { [WEEK]: { pu: [null, null, null, null, null, null, null] } },
      details: { sq: { [WEEK]: { notes: 'Mine.' } } },
    }
    const merged = mergeTracked(existing, {
      plans: {},
      log: {
        [WEEK]: { pu: ['great', 'great', 'great', 'great', 'great', 'great', 'great'] },
      },
      details: { pu: { [WEEK]: { notes: 'Theirs.' } } },
    })
    merged.details.sq![WEEK]!.notes = 'Changed.'
    expect(existing.log[WEEK]!.pu).toEqual([null, null, null, null, null, null, null])
    expect(existing.details).toEqual({ sq: { [WEEK]: { notes: 'Mine.' } } })
  })

  it('leaves both sides’ rest days untouched (K218)', () => {
    const existing: Tracked = { plans: {}, log: {}, details: {}, rest: { [WEEK]: 1 } }
    const incoming: Tracked = { plans: {}, log: {}, details: {}, rest: { [WEEK]: 2 } }
    const merged = mergeTracked(existing, incoming)
    expect(merged.rest).toEqual({ [WEEK]: 3 })
    merged.rest![WEEK] = 127
    expect(existing.rest).toEqual({ [WEEK]: 1 })
    expect(incoming.rest).toEqual({ [WEEK]: 2 })
  })

  it('copies the day values it keeps and adds, so neither side changes (Day values)', () => {
    const PU = { id: 'pu', name: 'Push-ups', sets: 3, reps: 15, target: 4 }
    const NEXT = '2026-10-26'
    const existing: Tracked = {
      plans: { [WEEK]: [PU] },
      log: {},
      details: {},
      planDays: { [WEEK]: { '0': { pu: { reps: 12 } } } },
    }
    const incoming: Tracked = {
      plans: { [NEXT]: [PU] },
      log: {},
      details: {},
      planDays: { [NEXT]: { '1': { pu: { reps: 13 } } } },
    }
    const merged = mergeTracked(existing, incoming)
    expect(merged.planDays).toEqual({
      [WEEK]: { '0': { pu: { reps: 12 } } },
      [NEXT]: { '1': { pu: { reps: 13 } } },
    })
    merged.planDays![WEEK]!['0']!.pu!.reps = 99
    merged.planDays![NEXT]!['1']!.pu!.reps = 99
    expect(existing.planDays![WEEK]!['0']!.pu!.reps).toBe(12)
    expect(incoming.planDays![NEXT]!['1']!.pu!.reps).toBe(13)
    // Neither side with any: the key is left out.
    expect(
      mergeTracked({ ...existing, planDays: undefined }, { ...incoming, planDays: {} }),
    ).not.toHaveProperty('planDays')
  })
})

const STRENGTH: TrackerInfo = {
  id: 'exercise',
  name: 'Strength',
  kind: 'strength',
  position: 0,
  dailyTarget: 4,
  startWeek: null,
  endWeek: null,
}
const CARDIO: TrackerInfo = {
  ...STRENGTH,
  id: 'cardio',
  name: 'Cardio',
  kind: 'cardio',
  position: 1,
  dailyTarget: null,
}
const FOOD: TrackerInfo = {
  ...STRENGTH,
  id: 'diet',
  name: 'Food',
  kind: 'food',
  position: 2,
  dailyTarget: 3,
}
const SWIM: TrackerInfo = {
  ...CARDIO,
  id: 'xswim',
  name: 'Swimming',
  position: 3,
  startWeek: '2026-10-12',
  endWeek: '2026-10-26',
}
const SETTINGS = { accent: '#0a84ff', dailyPick: 4, foodPick: 3, goals: 'Run 5 km.', limits: '' }

describe('buildExport', () => {
  it('stamps the format, version and time, and leaves the theme out', () => {
    const exercise: Tracked = {
      plans: { '2026-10-19': [{ id: 'pu', name: 'Push-ups', reps: 10, target: 4 }] },
      log: {},
      // Every row, a cleared week's {} too.
      details: { pu: { '2026-10-19': { notes: 'Slow.' }, '2026-11-02': {} } },
    }
    const file = buildExport({
      trackers: [STRENGTH, CARDIO, FOOD],
      sections: { exercise, cardio: emptySection(), diet: emptySection() },
      settings: SETTINGS,
      now: new Date('2026-10-24T09:30:00.000Z'),
    })
    expect(file).toEqual({
      format: EXPORT_FORMAT,
      version: 7,
      exportedAt: '2026-10-24T09:30:00.000Z',
      trackers: [STRENGTH, CARDIO, FOOD],
      sections: {
        exercise: { plans: exercise.plans, log: {} },
        cardio: { plans: {}, log: {} },
        diet: { plans: {}, log: {} },
      },
      details: { exercise: exercise.details, cardio: {}, diet: {} },
      settings: SETTINGS,
    })
  })

  it('lists the trackers in the week’s order, ended ones too, each with its data (K123)', () => {
    const swim: Tracked = {
      plans: {},
      log: { '2026-10-12': { sw: ['great', null, null, null, null, null, null] } },
      details: { sw: { '2026-10-12': { fields: { route: 'Lake' } } } },
    }
    const file = buildExport({
      trackers: [SWIM, FOOD, { ...CARDIO, position: 3, id: 'cardio' }, STRENGTH],
      // A tracker with no data in the stores exports empty; data for no tracker stays out.
      sections: { xswim: swim, stray: swim },
      settings: SETTINGS,
    })
    expect(file.trackers.map((t) => t.id)).toEqual(['exercise', 'diet', 'cardio', 'xswim'])
    expect(file.sections).toEqual({
      exercise: { plans: {}, log: {} },
      cardio: { plans: {}, log: {} },
      diet: { plans: {}, log: {} },
      xswim: { plans: {}, log: swim.log },
    })
    expect(file.details.xswim).toEqual(swim.details)
  })

  it('carries a tracker’s colour, and leaves it out for none (K434)', () => {
    const file = buildExport({
      trackers: [{ ...STRENGTH, colour: 'violet' }, CARDIO],
      sections: {},
      settings: SETTINGS,
    })
    expect(file.trackers).toEqual([{ ...STRENGTH, colour: 'violet' }, CARDIO])
    expect(file.trackers[1]).not.toHaveProperty('colour')
    const back = parseExport(JSON.stringify(file))
    expect(back.ok && back.data.trackers).toEqual(file.trackers)
  })

  it('carries only plans, log and details from each tracker, never the revisions', () => {
    const cache = { plans: {}, log: {}, details: {}, revs: { '2026-10-19': 3 }, detailRevs: {} }
    const file = buildExport({
      trackers: [{ ...STRENGTH, rev: 4 } as TrackerInfo],
      sections: { exercise: cache },
      settings: SETTINGS,
    })
    expect(file.sections).toEqual({ exercise: { plans: {}, log: {} } })
    expect(file.details).toEqual({ exercise: {} })
    expect(file.trackers).toEqual([STRENGTH])
  })

  it('carries a tracker’s rest days beside its log, only when it has any (K218)', () => {
    const file = buildExport({
      trackers: [STRENGTH, FOOD],
      sections: {
        exercise: { plans: {}, log: {}, details: {}, rest: { '2026-10-19': 4 } },
        diet: { plans: {}, log: {}, details: {}, rest: {} },
      },
      settings: SETTINGS,
    })
    expect(file.sections).toEqual({
      exercise: { plans: {}, log: {}, rest: { '2026-10-19': 4 } },
      diet: { plans: {}, log: {} },
    })
  })

  it('carries a tracker’s day values as planDays beside its plans, only when it has any', () => {
    const pu = { id: 'pu', name: 'Push-ups', sets: 3, reps: 15, target: 4 }
    const days = { '2026-10-19': { '0': { pu: { reps: 12 } }, '1': { pu: { reps: 12 } } } }
    const file = buildExport({
      trackers: [STRENGTH, FOOD],
      sections: {
        exercise: { plans: { '2026-10-19': [pu] }, log: {}, details: {}, planDays: days },
        diet: { plans: {}, log: {}, details: {}, planDays: {} },
      },
      settings: SETTINGS,
    })
    expect(file.sections).toEqual({
      exercise: { plans: { '2026-10-19': [pu] }, log: {}, planDays: days },
      diet: { plans: {}, log: {} },
    })
    // The file reads back with the same day values.
    const back = parseExport(JSON.stringify(file))
    expect(back.ok && back.data.sections.exercise!.planDays).toEqual(days)
  })

  it('carries the item pages’ arrangement when there is one (K66)', () => {
    const itemSections: ItemSections = {
      strength: { order: ['history', 'group', 'notes', 'details', 'plan'], hidden: ['details'] },
    }
    const base = { trackers: [STRENGTH], sections: {} }
    const settings = { accent: '#0a84ff', dailyPick: 4, foodPick: 3, goals: '', limits: '' }
    expect(buildExport({ ...base, settings: { ...settings, itemSections } }).settings).toEqual({
      ...settings,
      itemSections,
    })
    expect(buildExport({ ...base, settings: { ...settings, itemSections: {} } }).settings).toEqual(
      settings,
    )
  })

  it('round-trips through parseExport, My goals and every tracker included', () => {
    const data = {
      trackers: [STRENGTH, CARDIO, FOOD, SWIM],
      sections: {
        exercise: {
          plans: { '2026-10-19': [{ id: 'sq', name: 'Squats', sets: 3, reps: 15, target: 4 }] },
          log: { '2026-10-19': { sq: ['great', null, null, null, null, null, 'partial'] } },
          // October's and November's notes differ, and a later week is cleared.
          details: {
            sq: {
              '2026-10-19': { notes: 'Knees out.', fields: { equipment: 'Kettlebell' } },
              '2026-11-02': { notes: 'Pause at the bottom.' },
              '2026-11-16': {},
            },
          },
        },
        cardio: {
          plans: {
            '2026-10-19': [
              { id: 'cy', name: 'Cycling', duration: 1800, distance: 12.5, target: 2 },
            ],
          },
          log: { '2026-10-19': { cy: [null, 'missed-hatch', null, null, null, null, null] } },
          details: { cy: { '2026-10-19': { fields: { route: 'Along the river' } } } },
        },
        diet: {
          plans: { '2026-10-19': [{ id: 'veg', name: 'Vegetables', target: 7 }] },
          log: {},
          details: {},
          // Rest days with no plan or mark (K218).
          rest: { '2026-10-19': 64, '2026-10-26': 1 },
        },
        xswim: {
          plans: { '2026-10-12': [{ id: 'sw', name: 'Lengths', distance: 1, target: 2 }] },
          log: {},
          details: {},
        },
      },
      settings: {
        accent: '#bf5af2',
        dailyPick: 2,
        foodPick: 2,
        goals: 'Fish twice a week.',
        limits: '',
        itemSections: {
          food: { order: ['group', 'notes', 'details', 'plan', 'history'], hidden: [] },
        },
      },
    } satisfies ExportData
    expect(parseExport(JSON.stringify(buildExport(data)))).toEqual({ ok: true, data })
  })

  it('reads the sample file the API exports (fixtures/transfer/sample/export-v7.json)', () => {
    const sample = readFixture('sample/export-v7.json') as Record<string, unknown>
    const parsed = parseExport(JSON.stringify(sample))
    expect(parsed.ok).toBe(true)
    const data = (parsed as { data: ExportData }).data
    expect(data.trackers).toEqual(sample.trackers)
    const file = buildExport({
      ...data,
      settings: data.settings!,
      now: new Date(sample.exportedAt as string),
    })
    const { conversations: _, ...rest } = sample
    expect(file).toEqual(rest)
  })

  it('reads a version 6 file with each document at its tracker’s first week (D3)', () => {
    const sample = readFixture('sample/export-v6.json') as {
      sections: Record<string, { plans: Plans<unknown>; log: Log }>
      details: Record<string, DetailsByItem>
    }
    const parsed = parseExport(JSON.stringify(sample), '2026-11-30')
    expect(parsed.ok).toBe(true)
    const { sections } = (parsed as { data: ExportData }).data
    const firsts: Record<string, string> = {
      exercise: '2026-09-21',
      cardio: '2026-10-12',
      diet: '2026-09-21',
      xmgx1k2a9: '2026-10-12',
      xmgx1k3b7: '2026-10-05',
    }
    for (const [id, week] of Object.entries(firsts)) {
      const { plans, log } = sample.sections[id]!
      expect(firstWeek(plans, log)).toBe(week)
      expect(sections[id]!.details).toEqual(detailsAtWeek(sample.details[id]!, week))
    }
  })
})

describe('a file’s programmes and runs (programmes spec §11.2)', () => {
  const file = { format: EXPORT_FORMAT, version: 7, trackers: [], sections: {}, details: {} }

  it('passes the library and the runs through as the file has them, for the server to check', () => {
    const programmes = [{ id: 'p1', doc: { name: 'Beginner 5×5' }, rev: 2 }, 'not one']
    const runs = [{ tracker: 't1', log: [{ seq: 1 }], days: [], marks: [] }]
    const parsed = parseExport(JSON.stringify({ ...file, programmes, runs }))
    expect(parsed).toMatchObject({ ok: true, data: { programmes, runs } })
  })

  it('reads anything but a list as none, as a file from before them', () => {
    const parsed = parseExport(JSON.stringify({ ...file, programmes: {}, runs: 'x' }))
    expect(parsed.ok && ('programmes' in parsed.data || 'runs' in parsed.data)).toBe(false)
  })
})

describe('exportFilename', () => {
  it('names the file by the local date', () => {
    expect(exportFilename(new Date(2026, 9, 24, 23, 59))).toBe('tracker-2026-10-24.json')
  })
})

describe('downloadExport', () => {
  afterEach(() => vi.restoreAllMocks())

  it('downloads the export as a JSON file and releases the object URL', async () => {
    // jsdom has no object URLs; stub them and capture the blob.
    let blob: Blob | undefined
    URL.createObjectURL = vi.fn<(b: Blob) => string>((b) => {
      blob = b
      return 'blob:export'
    })
    URL.revokeObjectURL = vi.fn<(url: string) => void>()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe('tracker-2026-10-24.json')
      expect(this.href).toBe('blob:export')
      expect(this.isConnected).toBe(true)
    })
    const file = buildExport({
      trackers: [STRENGTH],
      sections: {},
      settings: { accent: '#30d158', dailyPick: 3, foodPick: 2, goals: '', limits: '' },
    })
    downloadExport(file, new Date(2026, 9, 24))
    expect(click).toHaveBeenCalledOnce()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:export')
    expect(blob!.type).toBe('application/json')
    expect(JSON.parse(await blob!.text())).toEqual(file)
    expect(document.querySelector('a[download]')).toBeNull()
  })
})

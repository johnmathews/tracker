import { describe, expect, it } from 'vitest'
import { detailsAtWeek, editWeek, firstWeek, sameDetails } from '@/lib/weekDetails'
import type { DetailRows, Weekday } from '@/lib/storage'

// The current week starts on Monday 19 October 2026.
const NOW = '2026-10-19'
const A = { notes: 'A' }
const B = { notes: 'B' }

describe('editWeek (D4, D5)', () => {
  it('pins nothing for an edit on the current week: the later weeks follow it', () => {
    const rows: DetailRows = { '2026-10-05': A }
    expect(editWeek(rows, NOW, B, NOW)).toEqual({ [NOW]: B })
  })

  it('pins nothing for an edit on a later week either', () => {
    const rows: DetailRows = { '2026-10-05': A }
    expect(editWeek(rows, '2026-11-02', B, NOW)).toEqual({ '2026-11-02': B })
  })

  it('pins the week before an edit on this week that is the earliest row, so past weeks keep theirs', () => {
    const rows: DetailRows = { [NOW]: A, '2026-11-02': { notes: 'C' } }
    expect(editWeek(rows, NOW, B, NOW)).toEqual({ '2026-10-12': A, [NOW]: B })
  })

  it('pins the week before an edit on a later week before every row', () => {
    const rows: DetailRows = { '2026-11-02': A }
    expect(editWeek(rows, '2026-10-26', B, NOW)).toEqual({ '2026-10-19': A, '2026-10-26': B })
  })

  it('pins the next week with what it showed, for an edit on an earlier week', () => {
    const rows: DetailRows = { '2026-09-28': A }
    expect(editWeek(rows, '2026-10-05', B, NOW)).toEqual({ '2026-10-05': B, '2026-10-12': A })
  })

  it('pins the next week with the edited week’s own row, when it had one', () => {
    const rows: DetailRows = { '2026-09-28': A, '2026-10-05': { notes: 'X' } }
    expect(editWeek(rows, '2026-10-05', B, NOW)).toEqual({
      '2026-10-05': B,
      '2026-10-12': { notes: 'X' },
    })
  })

  it('pins the current week, for an edit on the week before it', () => {
    const rows: DetailRows = { '2026-09-28': A }
    expect(editWeek(rows, '2026-10-12', B, NOW)).toEqual({ '2026-10-12': B, [NOW]: A })
  })

  it('leaves the next week alone when it has a row of its own', () => {
    const rows: DetailRows = { '2026-09-28': A, '2026-10-12': { notes: 'C' } }
    expect(editWeek(rows, '2026-10-05', B, NOW)).toEqual({ '2026-10-05': B })
  })

  it('pins the week before, for an edit on the earliest row: earlier weeks read it (F3)', () => {
    const rows: DetailRows = { '2026-10-05': A, [NOW]: { notes: 'C' } }
    expect(editWeek(rows, '2026-10-05', B, NOW)).toEqual({
      '2026-09-28': A,
      '2026-10-05': B,
      '2026-10-12': A,
    })
  })

  it('pins the week before and the week after, for an edit before every row', () => {
    const rows: DetailRows = { '2026-10-12': A }
    expect(editWeek(rows, '2026-09-28', B, NOW)).toEqual({
      '2026-09-21': A,
      '2026-09-28': B,
      '2026-10-05': A,
    })
  })

  it('pins a cleared week before an item’s first note, so earlier weeks keep showing none', () => {
    expect(editWeek({}, NOW, B, NOW)).toEqual({ '2026-10-12': {}, [NOW]: B })
  })

  it('pins cleared weeks on both sides of a first note on an earlier week: only that week shows it', () => {
    expect(editWeek({}, '2026-10-05', B, NOW)).toEqual({
      '2026-09-28': {},
      '2026-10-05': B,
      '2026-10-12': {},
    })
  })

  it('pins nothing more once the week before has its row: a note typed in pauses', () => {
    const first = editWeek({}, NOW, { notes: 'Elb' }, NOW)
    expect(editWeek(first, NOW, { notes: 'Elbows in' }, NOW)).toEqual({
      [NOW]: { notes: 'Elbows in' },
    })
  })

  it('writes `{}` to clear a week, pinning as any edit does', () => {
    const rows: DetailRows = { '2026-09-28': A }
    expect(editWeek(rows, NOW, {}, NOW)).toEqual({ [NOW]: {} })
    expect(editWeek(rows, '2026-10-05', {}, NOW)).toEqual({ '2026-10-05': {}, '2026-10-12': A })
  })

  it('writes nothing for an edit that leaves the week as it shows, whatever the key order', () => {
    const rows: DetailRows = { '2026-09-28': { notes: 'A', fields: { a: '1', b: '2' } } }
    const same = { fields: { b: '2', a: '1' }, notes: 'A' }
    expect(editWeek(rows, '2026-10-05', same, NOW)).toEqual({})
    expect(editWeek({}, NOW, {}, NOW)).toEqual({})
    // A field more is a change.
    expect(
      editWeek(rows, NOW, { ...same, fields: { ...same.fields, c: '3' } }, NOW),
    ).toHaveProperty(NOW)
  })

  it('returns copies, so a pinned row never shares an object with the row it came from', () => {
    const rows: DetailRows = { '2026-09-28': { notes: 'A', fields: { a: '1' } } }
    const out = editWeek(rows, '2026-10-05', B, NOW)
    expect(out['2026-10-12']).toEqual(rows['2026-09-28'])
    expect(out['2026-10-12']).not.toBe(rows['2026-09-28'])
    expect(out['2026-10-12']!.fields).not.toBe(rows['2026-09-28']!.fields)
  })

  it('steps across a clock change and a year’s end by calendar weeks', () => {
    // 26 October 2026 is the Monday after the clocks go back in Europe.
    expect(editWeek({ '2026-10-12': A }, '2026-10-19', B, '2026-11-02')).toEqual({
      '2026-10-19': B,
      '2026-10-26': A,
    })
    expect(editWeek({ '2027-01-04': A }, '2027-01-04', B, '2027-02-01')).toEqual({
      '2026-12-28': A,
      '2027-01-04': B,
      '2027-01-11': A,
    })
  })
})

describe('the notes switch in a week’s row (K335)', () => {
  const HIDDEN = { notes: 'A', notesHidden: true as const }

  it('hides the notes from the week and the weeks after, pinning the week before as it showed', () => {
    // The row on show was this week's own earliest: the week before keeps the notes on show.
    expect(editWeek({ [NOW]: A }, NOW, HIDDEN, NOW)).toEqual({ '2026-10-12': A, [NOW]: HIDDEN })
    // With an earlier row, only this week's row is written: later weeks follow it.
    expect(editWeek({ '2026-10-05': A }, NOW, HIDDEN, NOW)).toEqual({ [NOW]: HIDDEN })
  })

  it('changes only that week for a switch on an earlier week', () => {
    expect(editWeek({ '2026-10-05': A }, '2026-10-12', HIDDEN, NOW)).toEqual({
      '2026-10-12': HIDDEN,
      [NOW]: A,
    })
  })

  it('counts the switch as a change, and copies it into a pin', () => {
    const rows: DetailRows = { '2026-09-28': HIDDEN }
    expect(editWeek(rows, '2026-10-05', { notesHidden: true, notes: 'A' }, NOW)).toEqual({})
    const out = editWeek(rows, '2026-10-05', A, NOW)
    expect(out).toEqual({ '2026-10-05': A, '2026-10-12': HIDDEN })
    // A pin's keys come in the normaliser's order, so the sync store's diff reads it as the same.
    expect(JSON.stringify(out['2026-10-12'])).toBe('{"notes":"A","notesHidden":true}')
  })

  it('compares the switch as part of the document', () => {
    expect(sameDetails(HIDDEN, { notesHidden: true, notes: 'A' })).toBe(true)
    expect(sameDetails(HIDDEN, A)).toBe(false)
    expect(sameDetails({}, { notesHidden: true })).toBe(false)
  })
})

describe('firstWeek (D3)', () => {
  it('is the earliest week with a plan or a mark, and null with neither', () => {
    expect(firstWeek({ '2026-10-12': [], '2026-10-05': [] }, { '2026-10-19': {} })).toBe(
      '2026-10-05',
    )
    expect(firstWeek({ '2026-10-12': [] }, { '2026-09-28': {} })).toBe('2026-09-28')
    expect(firstWeek({}, {})).toBeNull()
  })

  it('is a Monday that is a real date, as the API’s first_week (a row needs one)', () => {
    // A file's week keys are checked for shape alone: a Wednesday counts as its week's Monday.
    expect(firstWeek({ '2026-10-14': [] }, {})).toBe('2026-10-12')
    // A key that isn't a real date doesn't count.
    expect(firstWeek({ '2026-02-30': [], '2026-10-12': [] }, {})).toBe('2026-10-12')
    expect(firstWeek({ '2026-02-30': [] }, {})).toBeNull()
    // A year before 100 reads as written, as Python reads it, not as 19xx.
    expect(firstWeek({ '0050-01-06': [] }, {})).toBe('0050-01-03')
  })
})

describe('detailsAtWeek', () => {
  it('gives each item’s one document as its only row, at the week', () => {
    expect(detailsAtWeek({ sq: A, pu: B }, '2026-10-05')).toEqual({
      sq: { '2026-10-05': A },
      pu: { '2026-10-05': B },
    })
  })
})

describe('recommended days (K415)', () => {
  const DAYS = { notes: 'A', recommendedDays: ['wed', 'sat'] as Weekday[] }

  it('pins a week with its days, as a copy', () => {
    const rows: DetailRows = { [NOW]: DAYS }
    const next = editWeek(rows, NOW, A, NOW)
    expect(next).toEqual({ '2026-10-12': DAYS, [NOW]: A })
    expect(next['2026-10-12']!.recommendedDays).not.toBe(DAYS.recommendedDays)
  })

  it('tells two documents apart by their days, and none from an empty list', () => {
    expect(sameDetails(DAYS, { ...DAYS, recommendedDays: ['wed', 'sat'] })).toBe(true)
    expect(sameDetails(DAYS, { ...DAYS, recommendedDays: ['wed'] })).toBe(false)
    expect(sameDetails(DAYS, A)).toBe(false)
    expect(sameDetails(A, { ...A, recommendedDays: [] })).toBe(true)
  })
})

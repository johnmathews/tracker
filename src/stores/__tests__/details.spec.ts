import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { noDetails, useDetailsStore } from '@/stores/details'
import { usePlannerStore } from '@/stores/planner'
import { useTrackersStore } from '@/stores/trackers'

/** Today is Friday 23 October 2026: the current week starts on Monday 19 October. */
const W = '2026-10-19'

describe('details store', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 9, 23, 18, 0))
    setActivePinia(createPinia())
  })

  it('shows a note edited this week on the weeks after it, owned plans included, not before', () => {
    const planner = usePlannerStore()
    const trackers = useTrackersStore()
    const details = useDetailsStore()
    details.adopt({ exercise: { sq: { '2026-10-05': { notes: 'Old' } } } })
    trackers.changeTarget('exercise', 'sq', 1) // 19 October owns its plan
    planner.nextWeek()
    trackers.changeTarget('exercise', 'sq', 1) // and so does 26 October
    planner.prevWeek()
    details.setNotes('exercise', 'sq', planner.weekKey, 'Knees out')
    planner.nextWeek()
    expect(details.notesOf('exercise', 'sq', planner.weekKey)).toBe('Knees out')
    expect(details.notesOf('exercise', 'sq', '2026-10-12')).toBe('Old')
    // The plans never carry it.
    expect(trackers.itemsOf('exercise').find((e) => e.id === 'sq')).not.toHaveProperty('notes')
  })

  it('changes only that week for an edit on an earlier week, pinning the week after (D5)', () => {
    const details = useDetailsStore()
    details.adopt({ exercise: { sq: { '2026-09-28': { notes: 'Old' } } } })
    expect(details.setNotes('exercise', 'sq', '2026-10-05', 'New')).toBe(true)
    const notes = ['2026-09-28', '2026-10-05', '2026-10-12', W, '2026-10-26'].map((w) =>
      details.notesOf('exercise', 'sq', w),
    )
    expect(notes).toEqual(['Old', 'New', 'Old', 'Old', 'Old'])
    expect(details.rowsOf('exercise', 'sq')).toEqual({
      '2026-09-28': { notes: 'Old' },
      '2026-10-05': { notes: 'New' },
      '2026-10-12': { notes: 'Old' },
    })
  })

  it('records each edit’s week and the weeks it pinned, for the server to pin (JOH-9)', () => {
    const details = useDetailsStore()
    details.adopt({ exercise: { sq: { '2026-09-28': { notes: 'Old' } } } })
    details.setNotes('exercise', 'sq', '2026-10-05', 'New')
    details.setField('exercise', 'sq', W, 'equipment', 'Bar')
    expect(details.takeEdits()).toEqual([
      { section: 'exercise', item: 'sq', week: '2026-10-05', pins: ['2026-10-12'], current: W },
      { section: 'exercise', item: 'sq', week: W, pins: [], current: W },
    ])
    expect(details.takeEdits()).toEqual([])
    // An edit that writes nothing, and a new item's details, record nothing.
    details.setNotes('exercise', 'sq', '2026-10-05', 'New')
    details.add('exercise', 'ks', W, { notes: 'Hinge' })
    expect(details.takeEdits()).toEqual([])
    // Adopting another state drops the edits it replaced.
    details.setNotes('exercise', 'sq', W, 'Gone')
    details.adopt({})
    expect(details.takeEdits()).toEqual([])
  })

  it('pins the week before for a field edited on the earliest row, so earlier weeks keep theirs', () => {
    const details = useDetailsStore()
    details.adopt({ exercise: { sq: { '2026-10-05': { fields: { equipment: 'Rack' } } } } })
    expect(details.setField('exercise', 'sq', '2026-10-05', 'equipment', 'Bench')).toBe(true)
    expect(details.fieldOf('exercise', 'sq', '2026-09-21', 'equipment')).toBe('Rack')
    expect(details.fieldOf('exercise', 'sq', '2026-10-05', 'equipment')).toBe('Bench')
    expect(details.fieldOf('exercise', 'sq', W, 'equipment')).toBe('Rack')
  })

  it('counts an edit as past by the planner’s clock', () => {
    const planner = usePlannerStore()
    const details = useDetailsStore()
    details.adopt({ exercise: { sq: { '2026-10-05': { notes: 'Old' } } } })
    // A week on, 19 October is the week before the current one: an edit there pins 26 October.
    planner.now = new Date(2026, 9, 30, 12)
    details.setNotes('exercise', 'sq', W, 'New')
    expect(details.notesOf('exercise', 'sq', '2026-10-26')).toBe('Old')
  })

  it('keeps a cleared week: it shows nothing, and an earlier week’s notes stay there', () => {
    const details = useDetailsStore()
    details.adopt({ exercise: { sq: { '2026-10-05': { notes: 'Old' } } } })
    expect(details.setNotes('exercise', 'sq', W, '')).toBe(true)
    expect(details.get('exercise', 'sq', W)).toEqual({})
    expect(details.notesOf('exercise', 'sq', '2026-11-02')).toBe('')
    expect(details.notesOf('exercise', 'sq', '2026-10-12')).toBe('Old')
    expect(details.rowsOf('exercise', 'sq')).toEqual({ '2026-10-05': { notes: 'Old' }, [W]: {} })
  })

  it('updates what reads an item’s details when its first details arrive (W5)', () => {
    const details = useDetailsStore()
    const notes = computed(() => details.notesOf('exercise', 'pu', W))
    const field = computed(() => details.fieldOf('diet', 'veg', W, 'serving'))
    const later = computed(() => details.notesOf('exercise', 'pu', '2026-11-02'))
    expect([notes.value, field.value, later.value]).toEqual(['', '', ''])
    details.setNotes('exercise', 'pu', W, 'Elbows in')
    details.setField('diet', 'veg', W, 'serving', 'A bowl')
    expect([notes.value, field.value, later.value]).toEqual(['Elbows in', 'A bowl', 'Elbows in'])
    // And when a week gains a row of its own.
    details.adoptItem('exercise', 'pu', '2026-11-02', { notes: 'Later' })
    expect(later.value).toBe('Later')
  })

  it('starts with no details for any tracker', () => {
    const details = useDetailsStore()
    expect(details.docs).toEqual(noDetails())
    expect(details.docs).toEqual({})
    expect(details.get('exercise', 'sq', W)).toEqual({})
    expect(details.rowsOf('exercise', 'sq')).toEqual({})
    expect(details.notesOf('diet', 'veg', W)).toBe('')
    expect(details.fieldOf('diet', 'veg', W, 'serving')).toBe('')
  })

  it('stores notes as the API would: trimmed, and a blank clearing them', () => {
    const details = useDetailsStore()
    expect(details.setNotes('exercise', 'sq', W, '  **Slow** down \n')).toBe(true)
    expect(details.get('exercise', 'sq', W)).toEqual({ notes: '**Slow** down' })
    expect(details.setNotes('exercise', 'sq', W, ' \n ')).toBe(true)
    // The first note pinned the week before with what it showed: nothing (K194).
    expect(details.docs.exercise).toEqual({ sq: { '2026-10-12': {}, [W]: {} } })
  })

  it('writes nothing for a change that normalises to what the week shows', () => {
    const details = useDetailsStore()
    details.adopt({ exercise: { sq: { '2026-10-05': { notes: 'Knees out' } } } })
    expect(details.setNotes('exercise', 'sq', '2026-10-12', 'Knees out ')).toBe(true)
    expect(details.setField('exercise', 'sq', '2026-10-12', 'works', ' ')).toBe(true)
    expect(details.rowsOf('exercise', 'sq')).toEqual({ '2026-10-05': { notes: 'Knees out' } })
  })

  it('sets fields beside the notes, keeps keys the type does not list, and clears blanks', () => {
    const details = useDetailsStore()
    details.setNotes('exercise', 'sq', W, 'Knees out')
    expect(details.setField('exercise', 'sq', W, 'equipment', ' Kettlebell ')).toBe(true)
    expect(details.setField('exercise', 'sq', W, 'tempo', '3-1-1')).toBe(true)
    expect(details.get('exercise', 'sq', W)).toEqual({
      notes: 'Knees out',
      fields: { equipment: 'Kettlebell', tempo: '3-1-1' },
    })
    expect(details.fieldOf('exercise', 'sq', W, 'equipment')).toBe('Kettlebell')
    details.setField('exercise', 'sq', W, 'equipment', '')
    details.setField('exercise', 'sq', W, 'tempo', ' ')
    expect(details.get('exercise', 'sq', W)).toEqual({ notes: 'Knees out' })
    details.setNotes('exercise', 'sq', W, '')
    expect(details.docs.exercise).toEqual({ sq: { '2026-10-12': {}, [W]: {} } })
  })

  it('refuses a field key the API would drop, and changes nothing', () => {
    const details = useDetailsStore()
    for (const key of ['Bad Key', '2nd', '', 'x'.repeat(33), '__proto__']) {
      expect(details.setField('exercise', 'sq', W, key, 'text')).toBe(false)
    }
    expect(details.docs.exercise ?? {}).toEqual({})
  })

  it('refuses notes over 20,000 characters, counted once trimmed and in code points', () => {
    const details = useDetailsStore()
    expect(details.setNotes('exercise', 'sq', W, `  ${'a'.repeat(20_000)}  `)).toBe(true)
    expect(details.canSetNotes('exercise', 'sq', W, 'a'.repeat(20_001))).toBe(false)
    expect(details.setNotes('exercise', 'sq', W, 'a'.repeat(20_001))).toBe(false)
    expect(details.notesOf('exercise', 'sq', W)).toHaveLength(20_000)
    // An emoji is two UTF-16 units but one character, as Python counts it.
    expect(details.canSetNotes('exercise', 'pu', W, '😀'.repeat(8_000))).toBe(true)
  })

  it('refuses notes the API could not store in 32 KB, though under 20,000 characters', () => {
    const details = useDetailsStore()
    // Three bytes each in UTF-8: 12,000 characters are 36,000 bytes.
    const long = '語'.repeat(12_000)
    expect(details.canSetNotes('exercise', 'sq', W, long)).toBe(false)
    // An item about to be added (no id yet) is measured the same way.
    expect(details.canSetNotes('exercise', null, W, long)).toBe(false)
    expect(details.canSetNotes('exercise', null, W, 'Knees out')).toBe(true)
    expect(details.setNotes('exercise', 'sq', W, long)).toBe(false)
    // 10,800 are 32,400 bytes, and the document 32,412: it fits, with no room for 1,500 more.
    expect(details.setNotes('exercise', 'sq', W, '語'.repeat(10_800))).toBe(true)
    // A field that would take the document over the cap is refused too.
    expect(details.setField('exercise', 'sq', W, 'works', '語'.repeat(500))).toBe(false)
    expect(details.fieldOf('exercise', 'sq', W, 'works')).toBe('')
  })

  it('measures an edit against the document its week shows', () => {
    const details = useDetailsStore()
    details.adopt({ exercise: { sq: { '2026-10-05': { notes: '語'.repeat(10_800) } } } })
    // 12 October shows 5 October's long notes, so a long field doesn't fit there either.
    expect(details.setField('exercise', 'sq', '2026-10-12', 'works', '語'.repeat(500))).toBe(false)
    expect(details.rowsOf('exercise', 'sq')).toEqual({
      '2026-10-05': { notes: '語'.repeat(10_800) },
    })
  })

  it('refuses a field over 500 characters, and a new field past the 32 the API keeps', () => {
    const details = useDetailsStore()
    expect(details.setField('diet', 'veg', W, 'serving', 'x'.repeat(501))).toBe(false)
    for (let i = 0; i < 32; i++) {
      expect(details.setField('diet', 'veg', W, `f${i}`, 'x')).toBe(true)
    }
    expect(details.setField('diet', 'veg', W, 'one_more', 'x')).toBe(false)
    expect(details.setField('diet', 'veg', W, 'f3', 'changed')).toBe(true)
    expect(details.setField('diet', 'veg', W, 'f4', '')).toBe(true)
    expect(Object.keys(details.get('diet', 'veg', W).fields!)).toHaveLength(31)
  })

  it('adds a new item’s notes and fields in one write at the week, pinning nothing', () => {
    const details = useDetailsStore()
    const doc = { notes: ' Hinge ', fields: { equipment: '16 kg', works: ' ' } }
    expect(details.add('exercise', 'ks', '2026-10-05', doc)).toBe(true)
    expect(details.rowsOf('exercise', 'ks')).toEqual({
      '2026-10-05': { notes: 'Hinge', fields: { equipment: '16 kg' } },
    })
  })

  it('refuses a new item’s details over a limit, with a bad key, or for an id it can’t name', () => {
    const details = useDetailsStore()
    expect(details.add('exercise', 'ks', W, { notes: 'a'.repeat(20_001) })).toBe(false)
    expect(details.add('exercise', 'ks', W, { notes: '語'.repeat(12_000) })).toBe(false)
    expect(details.add('exercise', 'ks', W, { fields: { works: 'x'.repeat(501) } })).toBe(false)
    expect(details.add('exercise', 'ks', W, { fields: { 'Bad Key': 'x' } })).toBe(false)
    const many = Object.fromEntries(Array.from({ length: 33 }, (_, i) => [`f${i}`, 'x']))
    expect(details.add('exercise', 'ks', W, { fields: many })).toBe(false)
    expect(details.add('exercise', 'a/b', W, { notes: 'Note' })).toBe(false)
    expect(details.docs).toEqual({})
  })

  it('adopts every section, one week’s row, and clears', () => {
    const details = useDetailsStore()
    details.adopt({
      ...noDetails(),
      exercise: { sq: { [W]: { notes: 'A' } } },
      diet: { veg: { [W]: { notes: 'B' } } },
    })
    expect(details.notesOf('diet', 'veg', W)).toBe('B')
    details.adoptItem('exercise', 'sq', W, { notes: 'C' })
    details.adoptItem('exercise', 'sq', '2026-10-26', {})
    // null takes the week's row away; the item goes with its last row.
    details.adoptItem('diet', 'veg', W, null)
    details.adoptItem('diet', 'fish', W, {})
    expect(details.docs).toEqual({
      exercise: { sq: { [W]: { notes: 'C' }, '2026-10-26': {} } },
      diet: { fish: { [W]: {} } },
    })
    details.clear()
    expect(details.docs).toEqual({})
  })

  it('keeps each tracker’s details apart, a new tracker’s and one named like a prototype key', () => {
    const details = useDetailsStore()
    expect(details.setNotes('xk3j9a2b1c', 'dips', W, 'Lean forward')).toBe(true)
    expect(details.notesOf('xk3j9a2b1c', 'dips', W)).toBe('Lean forward')
    expect(details.notesOf('exercise', 'dips', W)).toBe('')
    expect(details.get('constructor', 'name', W)).toEqual({})
    expect(details.setField('constructor', 'a', W, 'works', 'Legs')).toBe(true)
    expect(details.fieldOf('constructor', 'a', W, 'works')).toBe('Legs')
    // Clearing an item of a tracker with no details adds nothing.
    details.adoptItem('xnone', 'a', W, null)
    expect(Object.keys(details.docs)).toEqual(['xk3j9a2b1c', 'constructor'])
  })

  it('refuses an id the API cannot name, __proto__ among them, and changes nothing', () => {
    const details = useDetailsStore()
    // A slash, `.` or `..` can't be one path segment: the browser or the router splits or folds it.
    for (const id of ['__proto__', '', 'x'.repeat(129), 'a/b', '/', '.', '..']) {
      expect(details.setNotes('exercise', id, W, 'Note')).toBe(false)
      expect(details.canSetNotes('exercise', id, W, 'Note')).toBe(false)
      expect(details.setField('exercise', id, W, 'works', 'Legs')).toBe(false)
    }
    expect(details.docs.exercise ?? {}).toEqual({})
    expect(Object.getPrototypeOf(details.docs)).toBe(Object.prototype)
    expect(details.get('exercise', '__proto__', W)).toEqual({})
    expect(details.setNotes('exercise', 'x'.repeat(128), W, 'Note')).toBe(true)
    for (const id of ['a.b', '...', 'a\\b', 'a b?#%']) {
      expect(details.setNotes('exercise', id, W, 'Note')).toBe(true)
    }
  })

  it('hides an item’s notes from this week and the weeks after, never from earlier ones (K335)', () => {
    const details = useDetailsStore()
    details.adopt({ exercise: { sq: { '2026-10-05': { notes: 'Knees out' } } } })
    expect(details.notesHiddenOf('exercise', 'sq', W)).toBe(false)
    expect(details.setNotesHidden('exercise', 'sq', W, true)).toBe(true)
    const weeks = ['2026-10-05', '2026-10-12', W, '2026-10-26', '2026-11-02']
    expect(weeks.map((w) => details.notesHiddenOf('exercise', 'sq', w))).toEqual([
      false,
      false,
      true,
      true,
      true,
    ])
    // The notes stay: the page still shows them, and so does an earlier week.
    expect(weeks.map((w) => details.notesOf('exercise', 'sq', w))).toEqual(
      Array(5).fill('Knees out'),
    )
    expect(details.rowsOf('exercise', 'sq')).toEqual({
      '2026-10-05': { notes: 'Knees out' },
      [W]: { notes: 'Knees out', notesHidden: true },
    })
    expect(details.takeEdits()).toEqual([
      { section: 'exercise', item: 'sq', week: W, pins: [], current: W },
    ])
    // Showing them again writes the week's row without the switch.
    expect(details.setNotesHidden('exercise', 'sq', W, false)).toBe(true)
    expect(details.get('exercise', 'sq', '2026-10-26')).toEqual({ notes: 'Knees out' })
  })

  it('keeps the switch through notes and field edits, and an edit of the notes keeps it', () => {
    const details = useDetailsStore()
    expect(details.setNotesHidden('exercise', 'sq', W, true)).toBe(true)
    // An item with no rows: the week before is pinned as it showed, nothing.
    expect(details.rowsOf('exercise', 'sq')).toEqual({
      '2026-10-12': {},
      [W]: { notesHidden: true },
    })
    details.setNotes('exercise', 'sq', W, 'Slow')
    details.setField('exercise', 'sq', W, 'equipment', 'Bar')
    expect(details.get('exercise', 'sq', W)).toEqual({
      notes: 'Slow',
      fields: { equipment: 'Bar' },
      notesHidden: true,
    })
    details.setNotes('exercise', 'sq', W, '')
    expect(details.get('exercise', 'sq', W)).toEqual({
      fields: { equipment: 'Bar' },
      notesHidden: true,
    })
  })

  it('writes nothing for a switch already where it is, and refuses an id it can’t name', () => {
    const details = useDetailsStore()
    details.adopt({ exercise: { sq: { [W]: { notes: 'A', notesHidden: true } } } })
    expect(details.setNotesHidden('exercise', 'sq', W, true)).toBe(true)
    expect(details.takeEdits()).toEqual([])
    for (const id of ['__proto__', 'a/b', '.', '..']) {
      expect(details.setNotesHidden('exercise', id, W, true)).toBe(false)
    }
    expect(Object.keys(details.docs.exercise!)).toEqual(['sq'])
  })

  it('changes only that week for a switch on an earlier week (D5)', () => {
    const details = useDetailsStore()
    details.adopt({ exercise: { sq: { '2026-09-28': { notes: 'Old' } } } })
    expect(details.setNotesHidden('exercise', 'sq', '2026-10-05', true)).toBe(true)
    const hidden = ['2026-09-28', '2026-10-05', '2026-10-12', W].map((w) =>
      details.notesHiddenOf('exercise', 'sq', w),
    )
    expect(hidden).toEqual([false, true, false, false])
  })

  it('sets recommended days from this week on, never on earlier ones, in week order (K415)', () => {
    const details = useDetailsStore()
    details.adopt({ exercise: { sq: { '2026-10-05': { notes: 'Knees out' } } } })
    expect(details.recommendedDaysOf('exercise', 'sq', W)).toEqual([])
    expect(details.setRecommendedDays('exercise', 'sq', W, ['sat', 'wed'])).toBe(true)
    expect(details.recommendedDaysOf('exercise', 'sq', '2026-10-12')).toEqual([])
    expect(details.recommendedDaysOf('exercise', 'sq', '2026-10-26')).toEqual(['wed', 'sat'])
    expect(details.get('exercise', 'sq', W)).toEqual({
      notes: 'Knees out',
      recommendedDays: ['wed', 'sat'],
    })
    expect(details.takeEdits()).toEqual([
      { section: 'exercise', item: 'sq', week: W, pins: [], current: W },
    ])
    // An edit of the notes keeps them; none chosen takes the key away.
    details.setNotes('exercise', 'sq', W, 'Slow')
    expect(details.recommendedDaysOf('exercise', 'sq', W)).toEqual(['wed', 'sat'])
    details.setRecommendedDays('exercise', 'sq', W, [])
    expect(details.get('exercise', 'sq', W)).toEqual({ notes: 'Slow' })
  })

  it('refuses recommended days for an id it can’t name, and adds a new item’s in one write', () => {
    const details = useDetailsStore()
    expect(details.setRecommendedDays('exercise', 'a/b', W, ['wed'])).toBe(false)
    expect(details.add('exercise', 'ks', W, { notes: 'Hinge', recommendedDays: ['wed'] })).toBe(
      true,
    )
    expect(details.rowsOf('exercise', 'ks')).toEqual({
      [W]: { notes: 'Hinge', recommendedDays: ['wed'] },
    })
  })

  it('never lets a caller change the shared empty document or rows', () => {
    const details = useDetailsStore()
    expect(Object.isFrozen(details.get('exercise', 'none', W))).toBe(true)
    expect(Object.isFrozen(details.rowsOf('exercise', 'none'))).toBe(true)
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTrackersStore } from '@/stores/trackers'
import { useProgrammesStore } from '@/stores/programmes'
import { useSyncStore } from '@/stores/sync'
import { useTrackerLinks } from '@/composables/trackerLinks'
import type { RunSummary } from '@/lib/programmes'

beforeEach(() => {
  setActivePinia(createPinia())
  localStorage.clear()
})

describe('useTrackerLinks: the short names (K336)', () => {
  it('names Work “Work”, held in its accessible name, and Add by the kind’s words', () => {
    const trackers = useTrackersStore()
    const id = trackers.createTracker({ name: 'Strength', kind: 'strength' })!
    const links = useTrackerLinks(() => id)
    expect(links.addWords.value).toBe('Add exercise')
    expect(links.addLabel.value).toBe('Add exercise to Strength')
    expect(links.work.value).toMatchObject({ label: 'Work for Strength', name: 'Work' })
    const cardio = trackers.createTracker({ name: 'Runs', kind: 'cardio' })!
    expect(useTrackerLinks(() => cardio).addWords.value).toBe('Add cardio')
    expect(useTrackerLinks(() => cardio).addLabel.value).toBe('Add cardio to Runs')
  })

  it('names a programme tracker’s Work “Programme”, in its label, and its Add “Add activity” (K511)', () => {
    const trackers = useTrackersStore()
    const id = trackers.createTracker({ name: 'Beginner 5×5', kind: 'strength' })!
    trackers.setProgrammes([id])
    useSyncStore().runs = { [id]: { status: 'running', week: 3, weeks: 12 } as RunSummary }
    const links = useTrackerLinks(() => id)
    const work = links.work.value!
    expect(work).toMatchObject({ label: 'Week 3 of 12. Open the programme', name: 'Programme' })
    // WCAG label in name: the shown words sit inside the accessible name.
    expect(work.label.toLowerCase()).toContain(work.name.toLowerCase())
    expect(links.addWords.value).toBe('Add activity')
    expect(links.addLabel.value).toBe('Add activity to Beginner 5×5')
    links.add()
    expect(location.hash).toBe(`#/programme/${id}`)
    expect(useProgrammesStore().adding).toBe(id)
    history.replaceState(null, '', location.pathname)
  })

  it('gives a programme that has ended, or whose run isn’t known, no Add (K511)', () => {
    const trackers = useTrackersStore()
    const id = trackers.createTracker({ name: 'Beginner 5×5', kind: 'strength' })!
    trackers.setProgrammes([id])
    const links = useTrackerLinks(() => id)
    expect([links.addWords.value, links.addLabel.value]).toEqual([null, null])
    useSyncStore().runs = { [id]: { status: 'ended', week: null, weeks: 12 } as RunSummary }
    expect([links.addWords.value, links.addLabel.value]).toEqual([null, null])
  })

  it('says Edit programme on a programme’s tracker and Edit tracker on any other (K512)', () => {
    const trackers = useTrackersStore()
    const food = trackers.createTracker({ name: 'Eating & Drinking', kind: 'food' })!
    const run = trackers.createTracker({ name: 'Beginner 5×5', kind: 'strength' })!
    trackers.setProgrammes([run])
    expect(useTrackerLinks(() => food).editWords.value).toBe('Edit tracker')
    expect(useTrackerLinks(() => run).editWords.value).toBe('Edit programme')
    expect(useTrackerLinks(() => null).editWords.value).toBe('Edit tracker')
  })

  it('has neither with no tracker on show', () => {
    const links = useTrackerLinks(() => null)
    expect([links.work.value, links.addWords.value, links.addLabel.value]).toEqual([
      null,
      null,
      null,
    ])
  })
})

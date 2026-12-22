import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTrackersStore } from '@/stores/trackers'
import { useSyncStore } from '@/stores/sync'
import { useTrackerLinks } from '@/composables/trackerLinks'
import type { RunSummary } from '@/lib/programmes'

beforeEach(() => {
  setActivePinia(createPinia())
  localStorage.clear()
})

describe('useTrackerLinks: the short names (K336)', () => {
  it('names Add “Add” (K368) and Work “Work”, each held in its accessible name, which keeps the kind’s words', () => {
    const trackers = useTrackersStore()
    const id = trackers.createTracker({ name: 'Strength', kind: 'strength' })!
    const links = useTrackerLinks(() => id)
    expect(links.addName.value).toBe('Add')
    expect(links.addWords.value).toBe('Add exercise')
    expect(links.addLabel.value).toBe('Add exercise to Strength')
    expect(links.work.value).toMatchObject({ label: 'Work for Strength', name: 'Work' })
    const cardio = trackers.createTracker({ name: 'Runs', kind: 'cardio' })!
    expect(useTrackerLinks(() => cardio).addName.value).toBe('Add')
    expect(useTrackerLinks(() => cardio).addWords.value).toBe('Add cardio')
    expect(useTrackerLinks(() => cardio).addLabel.value).toBe('Add cardio to Runs')
  })

  it('names a programme tracker’s Work “Programme”, in its label, and gives it no Add', () => {
    const trackers = useTrackersStore()
    const id = trackers.createTracker({ name: 'Beginner 5×5', kind: 'strength' })!
    trackers.setProgrammes([id])
    useSyncStore().runs = { [id]: { status: 'running', week: 3, weeks: 12 } as RunSummary }
    const links = useTrackerLinks(() => id)
    const work = links.work.value!
    expect(work).toMatchObject({ label: 'Week 3 of 12. Open the programme', name: 'Programme' })
    // WCAG label in name: the shown words sit inside the accessible name.
    expect(work.label.toLowerCase()).toContain(work.name.toLowerCase())
    expect([links.addName.value, links.addLabel.value]).toEqual([null, null])
  })

  it('has neither with no tracker on show', () => {
    const links = useTrackerLinks(() => null)
    expect([links.work.value, links.addName.value, links.addLabel.value]).toEqual([
      null,
      null,
      null,
    ])
  })
})

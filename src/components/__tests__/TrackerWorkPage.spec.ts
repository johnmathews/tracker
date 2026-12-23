/**
 * A plain tracker's Work page (K289, K291; WorkChart card; mockup 261216-plan-changes-from-a-day,
 * option 4C): the tracker's total with its unit and the sentence naming what it leaves out, then a
 * chart per activity, every week labelled by its Monday's date.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import TrackerWorkPage from '@/components/TrackerWorkPage.vue'
import { usePlannerStore } from '@/stores/planner'
import { useSessionStore } from '@/stores/session'
import { useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { firstTrackers } from '@/lib/trackers'

// Wednesday 21 October 2026: this week starts on Monday 19 October.
const NOW = new Date(2026, 9, 21, 12)
const LAST = '2026-10-12'
const WEEK = '2026-10-19'

const week = (monday: string, planned: number, done: number | null) => ({
  monday,
  programmeWeeks: [],
  planned,
  done,
})
const STRENGTH = {
  total: {
    unit: 'reps',
    leftOut: ['Back extensions', 'Plank', 'Run'],
    weeks: [week(LAST, 244, 220), week(WEEK, 257, 128)],
  },
  activities: [
    {
      key: 'pu',
      name: 'Push Ups',
      measure: 'reps',
      unit: 'reps',
      weeks: [week(LAST, 72, 72), week(WEEK, 85, 78)],
    },
    {
      key: 'be',
      name: 'Back extensions',
      measure: 'seconds',
      unit: 's',
      weeks: [week(WEEK, 270, 90)],
    },
    { key: 'pl', name: 'Plank', measure: 'seconds', unit: 's', weeks: [week(WEEK, 180, 60)] },
  ],
}
const CARDIO = {
  total: null,
  activities: [
    {
      key: 'ru',
      name: 'Running',
      measure: 'distance',
      unit: 'km',
      weeks: [week(WEEK, 15, 5)],
    },
  ],
}

let wrapper: VueWrapper | undefined

function serve(reply: unknown | 'offline'): void {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async () => {
      if (reply === 'offline') throw new TypeError('Failed to fetch')
      if (reply === null) return Response.json({ error: 'not-found' }, { status: 404 })
      return Response.json(reply)
    }),
  )
}

async function mountPage(tracker = 'exercise'): Promise<VueWrapper> {
  wrapper = mount(TrackerWorkPage, { props: { tracker }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

const get = (testid: string) => wrapper!.get(`[data-testid="${testid}"]`)
const has = (testid: string) => wrapper!.find(`[data-testid="${testid}"]`).exists()

beforeEach(() => {
  setActivePinia(createPinia())
  usePlannerStore().now = NOW
  useSessionStore().user = 'alice'
  useTrackersStore().adopt(firstTrackers(null), {})
  useSyncStore().loaded = true
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('the head', () => {
  it('links back to its tracker, then says Work and the weeks it covers under the tracker’s name (K397)', async () => {
    serve(STRENGTH)
    await mountPage()
    expect(get('back-to-week').attributes('aria-label')).toBe('Back to Strength')
    expect(get('back-to-week').attributes('href')).toBe('#/')
    expect(get('tracker-work-type').text()).toBe('Work')
    expect(wrapper!.get('h1').text()).toBe('Strength')
    expect(get('tracker-work-lede').text()).toBe('The last two weeks.')
  })
})

describe('the total (K289)', () => {
  it('heads the total by its unit, says this week’s amount, and names what it leaves out and why', async () => {
    serve(STRENGTH)
    await mountPage()
    const page = get('tracker-work')
    expect(page.findAll('h2').map((h) => h.text())).toEqual([
      'The whole tracker, in reps',
      'By activity',
    ])
    expect(get('work-total-line').text()).toBe('This week: 128 reps of 257 reps planned.')
    expect(get('work-total').get('[data-testid="work-chart"]').attributes('height')).toBe('300')
    expect(get('work-total').get('text[data-current]').text()).toBe('19 Oct')
    expect(get('work-total').get('[data-testid="work-chart"]').attributes('aria-label')).toBe(
      'The whole tracker: total reps planned and done, week by week',
    )
    expect(get('work-left-out').text()).toBe(
      'Back extensions and Plank count time, and Run counts days of recovery, so they are not in the total.',
    )
    // One legend, under the total's line, with no weeks to come.
    expect(page.findAll('[data-testid="work-chart-legend"]')).toHaveLength(1)
    expect(page.findAll('[data-testid="work-chart-legend"] li').map((l) => l.text())).toEqual([
      'Planned',
      'Done',
    ])
  })

  it('draws a chart per activity, each on the same weeks, labelled by date', async () => {
    serve(STRENGTH)
    await mountPage()
    const activities = wrapper!.findAll('[data-testid="work-activity"]')
    expect(activities.map((a) => a.get('h3').text())).toEqual([
      'Push Ups, total reps',
      'Back extensions, seconds held',
      'Plank, seconds held',
    ])
    expect(activities[0]!.get('[data-testid="work-activity-line"]').text()).toBe(
      'This week: 78 reps of 85 reps planned.',
    )
    expect(activities[1]!.get('[data-testid="work-activity-line"]').text()).toBe(
      'This week: 90 s of 270 s planned.',
    )
    // Back extensions began this week: last week keeps its place, with no column.
    expect(activities[1]!.findAll('rect[data-hit]')).toHaveLength(2)
    expect(activities[1]!.findAll('rect[data-planned]')).toHaveLength(1)
    expect(activities[0]!.get('text[data-current]').text()).toBe('19 Oct')
  })

  it('says why there is no total, and starts at By activity with the legend under it', async () => {
    serve(CARDIO)
    await mountPage('cardio')
    expect(wrapper!.get('h1').text()).toBe('Cardio')
    expect(has('work-total')).toBe(false)
    expect(get('work-no-total').text()).toBe(
      'Nothing in Cardio counts reps or kg, so there is no total.',
    )
    expect(
      get('tracker-work')
        .findAll('h2')
        .map((h) => h.text()),
    ).toEqual(['By activity'])
    expect(get('tracker-work').findAll('[data-testid="work-chart-legend"]')).toHaveLength(1)
    expect(get('work-activity').get('h3').text()).toBe('Running, distance in km')
  })

  it('says there is nothing to chart when the server sends no work', async () => {
    serve(null)
    await mountPage()
    expect(get('work-no-total').text()).toBe('Nothing in Strength has an amount to chart.')
    expect(has('work-by-activity')).toBe(false)
  })

  it('says it can’t load when offline with nothing read yet', async () => {
    serve('offline')
    await mountPage()
    expect(get('tracker-work-error').text()).toBe(
      'Can’t reach the server, so the work couldn’t load. Try again when you’re online.',
    )
    expect(has('tracker-work')).toBe(false)
  })
})

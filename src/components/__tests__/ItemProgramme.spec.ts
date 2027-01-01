/**
 * A programme activity's page (ItemPage card, K505 to K507): the plan an ordinary activity's page
 * has, its numbers saved into the programme as each box is left, with Undo; its charts in a section
 * of their own at the end; Pause, Resume and End in the foot, each through the ChangeSheet and
 * previewing first. The rest of the page is ItemPage's.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import type { ProgrammeOrder } from '@/lib/programmeOrder'
import type { ChangePreview, Run, Work } from '@/lib/programmes'
import type { Tracker } from '@/lib/trackers'
import { useDetailsStore } from '@/stores/details'
import { usePlannerStore } from '@/stores/planner'
import { useProgrammesStore } from '@/stores/programmes'
import { useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'
import { fridayOrder } from '@/lib/__tests__/orderCase'
import { USER, emptySection, emptyState, signedIn } from '@/lib/__tests__/signedIn'
import { withProgrammes, type Call, type Reply, type Route } from './programmesApi'
import RUN_JSON from '@/lib/__tests__/programmes/run.json'
import PREVIEW_JSON from '@/lib/__tests__/programmes/change-preview.json'
import WORK_JSON from '@/lib/__tests__/programmes/work.json'

const RUN = RUN_JSON as unknown as Run
const PREVIEW = PREVIEW_JSON as unknown as ChangePreview
const AFTER: Run = { ...RUN, rev: 'after', grid: PREVIEW.grid }
/** The run as a server with work charts sends it (K179, work-charts spec §3). */
const WORKED: Run = { ...RUN, work: WORK_JSON as unknown as Work }
const NOW = new Date(2026, 10, 12, 9, 0)
const WEEK = '2026-11-09'
const PROGRAMME: Tracker = {
  id: 't1',
  name: 'Beginner 5×5',
  kind: 'strength',
  position: 3,
  dailyTarget: 2,
  startWeek: '2026-10-19',
  endWeek: '2026-12-14',
  rev: 1,
}
const SUMMARY = {
  programmeId: RUN.programmeId,
  name: 'Beginner 5×5',
  status: 'running',
  week: 4,
  weeks: 8,
  start: RUN.start,
  end: RUN.end,
  pausedUntil: null,
  pausedSince: null,
  pauseReason: null,
  rev: RUN.rev,
}

let wrapper: VueWrapper
let calls: Call[]
let routes: Record<string, Route>
let extra: { today?: string; runs: Record<string, unknown> }

async function settle(): Promise<void> {
  for (let i = 0; i < 4; i++) {
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

/** Alice on the page of `item` in the programme tracker t1, the server answering from `table`. */
async function openItem(
  item = 'row',
  table: Record<string, Route> = {},
  order?: ProgrammeOrder,
): Promise<void> {
  history.replaceState(null, '', `/#/item/t1/${item}`)
  const week = RUN.grid.weeks.find((w) => w.monday === WEEK)!
  const items = RUN.grid.activities.map((a) => ({
    id: a.key,
    name: a.name,
    ...week.cells[a.key]!.values,
    target: week.cells[a.key]!.target,
  }))
  const cache = emptyState()
  cache.trackers.push({ ...PROGRAMME })
  cache.sections.t1 = { ...emptySection(), plans: { [WEEK]: items }, revs: { [WEEK]: 1 } }
  const api = signedIn(cache)
  api.accounts.get(USER)!.trackers.push({ ...PROGRAMME })
  api.accounts.get(USER)!.plans.t1 = { [WEEK]: { items, rev: 1 } }
  ;({ calls, routes, extra } = withProgrammes(
    api,
    {
      'GET /runs/t1': { body: RUN },
      // A change applied moves the run's rev on, as the state then lists it.
      'POST /runs/t1/changes': (body) => {
        if ((body as { preview?: boolean }).preview !== false) return { body: PREVIEW }
        extra.runs.t1 = { ...SUMMARY, rev: AFTER.rev }
        return { body: { preview: false, change: {}, run: AFTER } }
      },
      ...table,
    },
    { today: RUN.today, runs: { t1: SUMMARY } },
  ))
  if (order) Object.assign(extra, { order })
  const pinia = createPinia()
  setActivePinia(pinia)
  wrapper = mount(App, { global: { plugins: [pinia] }, attachTo: document.body })
  await settle()
}

/** The item's page, in the PageDialog over the week (K319): teleported to <body>, out of the wrapper. */
const page = () => {
  const el = document.querySelector<HTMLElement>('[data-testid="item-page"]')
  if (!el) throw new Error('no item page')
  return new DOMWrapper(el)
}
const byTestId = (id: string) => page().get(`[data-testid="${id}"]`)
const inDoc = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const changeCalls = () => calls.filter((c) => c.path === '/runs/t1/changes')
/** The foot's buttons (the dialog's, outside the page). */
const foot = () =>
  [...inDoc('item-foot')!.querySelectorAll('button')].map((b) => b.textContent!.trim())
/** The plan's boxes by their field, as they read. */
const boxes = () =>
  Object.fromEntries(
    [
      ...page().element.querySelectorAll<HTMLInputElement>(
        '[data-testid="item-plan"] input[data-field]',
      ),
    ].map((el) => [el.dataset.field, el.value]),
  )
/** Types in a box and leaves it. */
async function put(field: string, value: string): Promise<void> {
  const input = page().get<HTMLInputElement>(`input[data-field="${field}"]`)
  await input.setValue(value)
  await input.trigger('change')
  await settle()
}
const tableRow = (n: number) => byTestId('programme-chart-table').findAll('tbody tr')[n - 1]!.text()

async function click(el: HTMLElement | null): Promise<void> {
  el!.click()
  await settle()
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  sessionStorage.clear()
})

afterEach(() => {
  wrapper?.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  history.replaceState(null, '', '/')
})

describe('Recommended days on a programme’s activity (K417)', () => {
  it('are toggles in a week with the activity, and words in a week without it', async () => {
    await openItem()
    useDetailsStore().setRecommendedDays('t1', 'row', WEEK, ['wed', 'sat'])
    await settle()
    expect(byTestId('item-days').findAll('[aria-pressed="true"]')).toHaveLength(2)
    // The next week has no plan with the row in it.
    useTrackersStore().adoptWeek('t1', '2026-11-16', [])
    usePlannerStore().nextWeek()
    await settle()
    expect(page().find('[data-testid="item-days"]').exists()).toBe(false)
    const words = byTestId('item-latest-plan')
    expect(words.findAll('dt').at(-1)!.text()).toBe('Recommended')
    expect(words.findAll('dd').at(-1)!.text()).toBe('Wed and Sat')
    // Not in the week, so nothing to save; the × is the way out (K404).
    expect(foot()).not.toContain('Save')
  })
})

describe('the order’s line under the recommended days (spec §3)', () => {
  /** The order with this programme taking `count` turns, its row in the sessions of `row`. */
  function orderWith(count: number, row: number[] | undefined, tracker = 't1'): ProgrammeOrder {
    const items: Record<string, number[]> = row ? { row } : {}
    return { ...fridayOrder(), sessions: { [tracker]: { count, items } } }
  }
  const line = () => byTestId('item-days').find('[data-slot="days-field-hint"]')

  it.each<[number, number[] | undefined, string]>([
    [2, [1], 'In the order: first session.'],
    [2, [2], 'In the order: second session.'],
    [2, [1, 2], 'In the order: every session.'],
    [1, [1], 'In the order: every session.'],
    [3, [1, 3], 'In the order: first and third sessions.'],
    [4, [1, 2, 4], 'In the order: first, second and fourth sessions.'],
    [2, [], 'Not in the order.'],
    [2, undefined, 'Not in the order.'],
  ])('of %i sessions, in %j, reads "%s"', async (count, row, words) => {
    await openItem('row', {}, orderWith(count, row))
    expect(line().text()).toBe(words)
    // Read with the days, by a screen reader too.
    expect(byTestId('item-days').get('[role="group"]').attributes('aria-describedby')).toBe(
      line().attributes('id'),
    )
  })

  it('says nothing without an order', async () => {
    await openItem()
    expect(line().exists()).toBe(false)
  })

  it('says nothing for a programme that isn’t in the order', async () => {
    await openItem('row', {}, orderWith(2, [1], 'other'))
    expect(line().exists()).toBe(false)
  })

  it('comes before what the goal and the days say together', async () => {
    await openItem('row', {}, orderWith(2, [1]))
    useDetailsStore().setRecommendedDays('t1', 'row', WEEK, ['mon'])
    await settle()
    expect(line().text()).toMatch(/^In the order: first session\. .*any \d+ others?\.$/)
  })
})

describe('a programme activity’s plan (K505)', () => {
  it('has the sections of an ordinary activity’s page, the plan first and the charts last', async () => {
    await openItem()
    const rows = page()
      .findAll('section')
      .map((s) => s.attributes('data-testid'))
    // Recent weeks hides while it has no marks (K332).
    expect(rows).toEqual(['item-plan', 'item-notes', 'item-details', 'item-charts'])
    expect(byTestId('item-plan').get('h2').text()).toBe('This week’s plan')
    // No rename and no Remove: its programme has it (spec §9.5).
    expect(page().find('[data-testid="item-name-field"]').exists()).toBe(false)
    expect(foot()).toEqual(['Options', 'Pause', 'End', 'Save'])
  })

  it('has the week’s numbers in boxes, its increase, and the day changes count from', async () => {
    await openItem()
    expect(boxes()).toEqual({ sets: '3', reps: '5', target: '3', weight: '35', 'up-weight': '2.5' })
    expect(byTestId('programme-week-label').text()).toBe('This week is a deload.')
    expect(byTestId('plan-increase').text().replace(/\s+/g, ' ')).toBe('IncreaseWeight+kg a week')
    expect(page().get('#item-from-day').text()).toBe(
      'Changes count from today, Thu 12 Nov. Change day',
    )
    // The line on the chart isn't said a second time over the boxes.
    expect(byTestId('item-plan').find('[data-testid="programme-lede"]').exists()).toBe(false)
  })

  it('says a time in seconds, Bodyweight in words, and how often and how far it goes up', async () => {
    await openItem('plank')
    expect(boxes()).toEqual({ sets: '3', duration: '35', target: '3', 'up-duration': '5' })
    expect(byTestId('item-plan').text()).toContain('WeightBodyweight')
    expect(byTestId('plan-increase').text()).toContain('every 2 weeks, up to 90')
    expect(page().get('input[data-field="up-duration"]').attributes('aria-label')).toBe(
      'Seconds increase',
    )
  })

  it('leads with the pause while paused, and offers Resume', async () => {
    await openItem('deadlift')
    expect(foot()).toEqual(['Options', 'Resume', 'End', 'Save'])
    expect(byTestId('activity-ends-short').text()).toBe('Deadlift ends at its week 7 of 8.')
    // K169: "Paused until …" leads in paused-ink at 600; the rest stays ink-secondary at 400.
    const lede = byTestId('item-plan').get('[data-testid="programme-lede"]')
    expect(lede.text()).toBe('Paused until Thu 26 Nov. Knee. It comes back at 80 kg.')
    const lead = lede.get('[data-testid="programme-lede-lead"]')
    expect(lead.classes()).toEqual(expect.arrayContaining(['text-paused-ink', 'font-semibold']))
    // Said once: the charts leave it out.
    expect(page().findAll('[data-testid="programme-lede"]')).toHaveLength(1)
  })

  it('is words once the run has ended, with no Pause and no End', async () => {
    await openItem('row', { 'GET /runs/t1': { body: { ...RUN, status: 'ended' } } })
    expect(boxes()).toEqual({})
    expect(
      byTestId('item-plan-words')
        .findAll('dd')
        .map((d) => d.text()),
    ).toContain('35')
    expect(foot()).toEqual(['Options', 'Save'])
    // K168: the end by its last day, as the overview says it; nothing in paused-ink.
    expect(byTestId('programme-lede').text()).toBe('Ended Sun 13 Dec.')
    expect(page().find('[data-testid="programme-lede-lead"]').exists()).toBe(false)
  })

  it('is words once an end is set for a later day, and says how to change it', async () => {
    const ended = { from: '2026-11-16', reason: null, seq: 9 }
    await openItem('row', { 'GET /runs/t1': { body: { ...RUN, ended, canReopen: true } } })
    expect(boxes()).toEqual({})
    expect(byTestId('programme-ending').text()).toBe(
      'The programme ends on Sun 15 Nov, so it can’t change. To change it, cancel the end on the programme’s page.',
    )
    expect(foot()).toEqual(['Options', 'Save'])
  })

  it('is words offline, with one line saying why and the foot’s changes off', async () => {
    await openItem()
    window.dispatchEvent(new Event('offline'))
    await settle()
    expect(byTestId('activity-offline').text()).toBe(
      'Can’t reach the server, so the programme can’t change now. Try again when you’re online.',
    )
    expect(boxes()).toEqual({})
    expect(byTestId('item-plan-words').text()).toContain('Weight in kg')
    for (const id of ['activity-pause', 'activity-end'])
      expect((inDoc(id) as HTMLButtonElement).disabled).toBe(true)
    window.dispatchEvent(new Event('online'))
    await settle()
    expect(page().find('[data-testid="activity-offline"]').exists()).toBe(false)
    expect(boxes().weight).toBe('35')
  })

  it('says why the run couldn’t load', async () => {
    await openItem('row', { 'GET /runs/t1': 'offline' })
    expect(byTestId('programme-error').text()).toBe(
      'Can’t reach the server, so the programme couldn’t load. Try again when you’re online.',
    )
    expect(page().find('[data-testid="item-charts"]').exists()).toBe(false)
    wrapper.unmount()
    await openItem('row', { 'GET /runs/t1': { status: 500, body: {} } })
    expect(byTestId('programme-error').text()).toBe(
      'The server had a problem, so the programme couldn’t load. Try again in a while.',
    )
  })
})

describe('the activity’s charts (K507)', () => {
  const withWork = { 'GET /runs/t1': { body: WORKED } }

  it('draws the plan from the run’s grid, with its line, its legend and its table', async () => {
    await openItem()
    expect(byTestId('item-charts').get('h2').text()).toBe('Charts')
    expect(byTestId('activity-plan').get('h3').text()).toBe('Plan')
    const lede = byTestId('programme-lede')
    expect(lede.text()).toBe('This week is a deload: 35 kg, 3 × 5. It goes up 2.5 kg a week.')
    expect(lede.get('b').text()).toBe('35 kg')
    expect(byTestId('programme-chart').attributes('aria-label')).toBe(
      'Barbell row: planned weight for each week, with the weeks done so far',
    )
    expect(page().find('[data-testid="programme-chart-legend"]').exists()).toBe(true)
    expect(tableRow(6)).toContain('42.5 kg')
    expect(calls.filter((c) => c.path === '/runs/t1')).toHaveLength(1)
  })

  it('puts its work beside it, headed Work, with its line, legend and chart', async () => {
    await openItem('row', withWork)
    const section = byTestId('activity-work')
    expect(section.get('h3').text()).toBe('Work')
    const line = byTestId('activity-work-line')
    expect(line.text()).toBe('Week 4: 525 kg of 1,575 kg planned. 6,275 kg done so far.')
    expect(line.get('b').text()).toBe('525 kg')
    expect(section.find('[data-testid="work-chart-legend"]').exists()).toBe(true)
    const chart = section.get('[data-testid="work-chart"]')
    expect(chart.attributes('height')).toBe('200')
    expect(chart.attributes('aria-label')).toBe(
      'Barbell row: work in kg planned and done, week by week',
    )
    expect(chart.find('rect[data-band]').exists()).toBe(true)
    expect(byTestId('programme-chart').attributes('height')).toBe('200')
  })

  it('counts seconds held for an activity without weight, with no work so far', async () => {
    await openItem('plank', withWork)
    expect(byTestId('activity-work-line').text()).toBe('Week 4: 105 s of 315 s planned.')
    expect(byTestId('activity-work').get('text[data-unit]').text()).toBe('s')
  })

  it('keeps an activity ended early in line with the grid’s weeks', async () => {
    // Its work stops after week 6: no entries for weeks 7 and 8, which keep their places.
    const work = structuredClone(WORKED.work!)
    const row = work.activities.find((a) => a.key === 'row')!
    row.weeks = row.weeks.slice(0, 6)
    await openItem('row', { 'GET /runs/t1': { body: { ...WORKED, work } } })
    const chart = byTestId('activity-work').get('[data-testid="work-chart"]')
    expect(chart.findAll('rect[data-hit]')).toHaveLength(8)
    expect(chart.findAll('rect[data-planned]')).toHaveLength(6)
    expect(
      chart
        .findAll('text[data-label]')
        .map((t) => t.text())
        .at(-1),
    ).toBe('8')
  })

  it('shows none when the server sends no work, or none for the activity', async () => {
    await openItem()
    expect(page().find('[data-testid="activity-work"]').exists()).toBe(false)
    wrapper.unmount()
    await openItem('row', {
      'GET /runs/t1': { body: { ...WORKED, work: { total: null, activities: [] } } },
    })
    expect(page().find('[data-testid="activity-work"]').exists()).toBe(false)
  })
})

describe('changing an activity from its page (spec §7.3)', () => {
  it('opens Pause and End, from today', async () => {
    await openItem()
    for (const [id, kind] of [
      ['activity-pause', 'Pause activity'],
      ['activity-end', 'End activity'],
    ]) {
      await click(inDoc(id!))
      expect(inDoc('change-sheet')!.querySelector('h2')!.textContent).toBe('Change Barbell row')
      expect(inDoc('change-kind')!.textContent).toContain(kind)
      expect((inDoc('change-from') as HTMLInputElement).value).toBe(RUN.today)
      await click(inDoc('change-cancel'))
    }
  })

  it('opens Resume activity on a paused one', async () => {
    await openItem('deadlift')
    await click(inDoc('activity-resume'))
    expect(inDoc('change-kind')!.textContent).toContain('Resume activity')
  })

  it('previews first, writes nothing until Confirm, then the chart takes the new plan', async () => {
    await openItem()
    await click(inDoc('activity-pause'))
    await click(inDoc('change-preview-button'))
    expect(changeCalls()).toHaveLength(1)
    expect(changeCalls()[0]!.body).toEqual({
      change: { type: 'pause-activity', activity: 'row' },
      from: RUN.today,
      preview: true,
    })
    expect(tableRow(6)).toContain('42.5 kg')
    await click(inDoc('change-confirm'))
    expect(changeCalls()[1]!.body).toMatchObject({ preview: false, rev: PREVIEW.rev })
    expect(inDoc('change-sheet')).toBeNull()
    expect(tableRow(6)).toContain('47.5 kg')
  })

  it('shows it in the plan with the bar at the foot, and goes back or confirms from there', async () => {
    await openItem()
    await click(inDoc('activity-pause'))
    await click(inDoc('change-preview-button'))
    await click(inDoc('change-show-in-plan'))
    expect(inDoc('change-sheet')).toBeNull()
    const cell = () =>
      document.querySelector<HTMLElement>('td[data-activity="row"][data-week="6"]')!
    expect(cell().dataset.cell).toBe('changed')
    // In the place of the page's sections, its charts and its foot.
    const hidden = (el: Element | null) => (el as HTMLElement).style.display === 'none'
    expect(hidden(page().element.querySelector('[data-slot="item-columns"]'))).toBe(true)
    expect(hidden(inDoc('item-charts'))).toBe(true)
    expect(hidden(inDoc('item-foot'))).toBe(true)
    const bar = inDoc('change-preview-bar')!
    expect(bar.textContent).toContain('Previewing a change.')
    expect(bar.textContent).toContain('Not saved yet.')
    // Once the sheet has gone and handed focus back, the bar takes it.
    await vi.waitFor(() => expect(document.activeElement).toBe(bar))
    await click(inDoc('change-preview-back'))
    expect(inDoc('change-sheet')!.dataset.step).toBe('2')
    expect(inDoc('change-preview-bar')).toBeNull()
    await click(inDoc('change-show-in-plan'))
    await click(inDoc('change-preview-confirm'))
    expect(changeCalls().at(-1)!.body).toMatchObject({ preview: false, rev: PREVIEW.rev })
    expect(inDoc('change-preview-bar')).toBeNull()
    expect(tableRow(6)).toContain('47.5 kg')
  })

  it('brings the sheet back when the plan changed since the preview', async () => {
    await openItem()
    await click(inDoc('activity-pause'))
    await click(inDoc('change-preview-button'))
    routes['POST /runs/t1/changes'] = {
      status: 409,
      body: { error: 'conflict', rev: 'fresh', preview: { ...PREVIEW, rev: 'fresh' } },
    }
    await click(inDoc('change-confirm'))
    expect(inDoc('change-stale')!.textContent).toContain(
      'The programme changed since this preview.',
    )
  })
})

/**
 * A server that keeps a plan: a number set counts from the day on, an edit changes its week, and an
 * undo puts the plan back. The deload's sets are 3 whatever the plan's are, as the engine has it.
 */
function engine(first: Run = RUN): Route {
  let run = first
  const before = new Map<number, Run>()
  return (body) => {
    const { change, from, preview, rev } = body as {
      change: {
        type: string
        activity: string
        field: 'weight'
        value: number
        week: number
        change: number
      }
      from: string
      preview: boolean
      rev?: string
    }
    let next = structuredClone(run)
    const seq = run.log[0]!.seq + 1
    if (change.type === 'undo') {
      next = structuredClone(before.get(change.change)!)
      next.log = structuredClone(run.log)
      next.log.find((e) => e.seq === change.change)!.undoneBy = seq
    } else {
      for (const week of next.grid.weeks) {
        const cell = week.cells[change.activity]
        const last = week.days.at(-1)!.date
        if (!cell?.values || last < from) continue
        const deload = week.label !== null && change.field !== 'weight'
        if (change.type === 'set-value' && !deload) cell.values[change.field] = change.value
        if (change.type === 'edit-week' && week.programmeWeeks.includes(change.week))
          cell.values[change.field] = change.value
      }
    }
    if (preview) return { body: { ...PREVIEW, rev: run.rev, grid: next.grid } }
    if (rev !== run.rev) throw new Error('stale')
    next.log.unshift({ ...run.log[0]!, seq, from, change: change as never, undoneBy: null })
    next.rev = `rev-${seq}`
    before.set(seq, run)
    run = next
    extra.runs.t1 = { ...SUMMARY, rev: next.rev }
    return { body: { preview: false, change: {}, run: next } }
  }
}
const withEngine = () => ({ 'POST /runs/t1/changes': engine() })
const savedLine = () => byTestId('plan-saved').get('p').text()

describe('saving a number as its box is left (K506)', () => {
  it('sets it from today, asking the server first, and says the weeks it made', async () => {
    await openItem('row', withEngine())
    await put('weight', '40')
    expect(changeCalls().map((c) => c.body)).toEqual([
      {
        change: { type: 'set-value', activity: 'row', field: 'weight', value: 40 },
        from: RUN.today,
        preview: true,
      },
      {
        change: { type: 'set-value', activity: 'row', field: 'weight', value: 40 },
        from: RUN.today,
        preview: false,
        rev: RUN.rev,
      },
    ])
    expect(savedLine()).toBe('Weight 35 kg → 40 kg from today. 40 kg every week.')
    expect(boxes().weight).toBe('40')
    // The line is in the from line's place, and read out as it comes.
    expect(page().find('#item-from-day').exists()).toBe(false)
    expect(byTestId('plan-saved-status').attributes('role')).toBe('status')
  })

  it('takes it back with Undo, and Change day has the focus', async () => {
    await openItem('row', withEngine())
    await put('weight', '40')
    await click(inDoc('plan-undo'))
    expect(changeCalls().at(-1)!.body).toMatchObject({
      change: { type: 'undo', change: 4 },
      from: RUN.today,
      preview: false,
    })
    expect(boxes().weight).toBe('35')
    expect(page().find('[data-testid="plan-saved"]').exists()).toBe(false)
    expect(document.activeElement?.id).toBe('item-from-day-change')
  })

  it('changes this week only in a week with numbers of its own', async () => {
    await openItem('row', withEngine())
    await put('sets', '4')
    expect(changeCalls().map((c) => (c.body as { change: unknown }).change)).toEqual([
      { type: 'set-value', activity: 'row', field: 'sets', value: 4 },
      { type: 'edit-week', activity: 'row', week: 4, field: 'sets', value: 4 },
      { type: 'edit-week', activity: 'row', week: 4, field: 'sets', value: 4 },
    ])
    expect(savedLine()).toBe('Sets 3 → 4 in week 4 only. The other weeks stay as they are.')
  })

  it('saves an increase as a Set increase', async () => {
    await openItem('row', withEngine())
    await put('up-weight', '5')
    expect(changeCalls()[0]!.body).toMatchObject({
      change: { type: 'set-increase', activity: 'row', field: 'weight', add: 5 },
    })
    expect(savedLine()).toContain('Weight now goes up 5 kg a week.')
    expect(boxes()['up-weight']).toBe('5')
  })

  it('sends a percentage as one', async () => {
    await openItem('squat', withEngine())
    expect(boxes()['up-weight']).toBe('5')
    expect(byTestId('plan-increase').text()).toContain('% a week')
    await put('up-weight', '7,5')
    expect(changeCalls()[0]!.body).toMatchObject({ change: { rate: 7.5 } })
  })

  it('counts from the day picked, and a later week from its Monday', async () => {
    await openItem('row', withEngine())
    await click(document.getElementById('item-from-day-change'))
    // Today and the days after it: the days before are locked.
    expect(document.querySelectorAll('[data-slot="from-day-row"]')).toHaveLength(4)
    await click(document.getElementById('item-from-day-day-5'))
    await put('weight', '40')
    expect(changeCalls()[0]!.body).toMatchObject({ from: '2026-11-14' })
    expect(savedLine()).toContain('from Sat 14 Nov.')
  })

  it('says what the server refuses, keeps the number, and Save stays on it', async () => {
    await openItem('row', {
      'POST /runs/t1/changes': {
        status: 400,
        body: {
          error: 'invalid',
          errors: [{ path: 'change.value', message: 'the weight goes in steps of 2.5.' }],
        },
      },
    })
    await put('weight', '41')
    expect(byTestId('item-plan').text()).toContain('The weight goes in steps of 2.5.')
    const input = page().get('input[data-field="weight"]')
    expect(input.attributes('aria-invalid')).toBe('true')
    expect(boxes().weight).toBe('41')
    await click(inDoc('item-save-button'))
    expect(inDoc('item-page')).not.toBeNull()
    expect(document.activeElement).toBe(input.element)
  })

  it('saves nothing for the same number, and gives an empty box its number back', async () => {
    await openItem('row', withEngine())
    await put('weight', '35')
    await put('reps', '')
    expect(changeCalls()).toEqual([])
    expect(boxes()).toMatchObject({ weight: '35', reps: '5' })
  })

  it('tries once more when the plan moved on, then says so', async () => {
    const stale = {
      status: 409,
      body: { error: 'conflict', rev: 'fresh', preview: { ...PREVIEW, rev: 'fresh' } },
    }
    await openItem('row', {
      'POST /runs/t1/changes': (body) =>
        (body as { preview: boolean }).preview ? { body: PREVIEW } : stale,
    })
    await put('reps', '6')
    expect(changeCalls().filter((c) => !(c.body as { preview: boolean }).preview)).toHaveLength(2)
    expect(byTestId('item-plan').text()).toContain('The programme changed on another device.')
  })

  it('tries again on Save after the server couldn’t be reached', async () => {
    const run = engine()
    let down = true
    await openItem('row', {
      'POST /runs/t1/changes': (body) =>
        down
          ? { status: 500, body: { error: 'server' } }
          : typeof run === 'function'
            ? run(body)
            : run,
    })
    await put('weight', '40')
    expect(page().get('input[data-field="weight"]').attributes('aria-invalid')).toBe('true')
    down = false
    await click(inDoc('item-save-button'))
    await settle()
    expect(changeCalls().at(-1)!.body).toMatchObject({ preview: false, change: { value: 40 } })
    await vi.waitFor(() => expect(inDoc('item-page')).toBeNull())
  })

  it('keeps the old number typed again while the first save is under way', async () => {
    const run = engine() as (body: unknown) => Reply
    let answer = (): void => {}
    const held = new Promise<void>((resolve) => (answer = resolve))
    await openItem('row', {
      'POST /runs/t1/changes': async (body) => {
        await held
        return run(body)
      },
    })
    await put('weight', '40')
    expect(changeCalls()).toHaveLength(1)
    await put('weight', '35')
    answer()
    await settle()
    await settle()
    const confirmed = changeCalls()
      .map((c) => c.body as { preview: boolean; change: { value: number } })
      .filter((b) => !b.preview)
    expect(confirmed.map((b) => b.change.value)).toEqual([40, 35])
    expect(boxes().weight).toBe('35')
  })

  it('says a change wasn’t saved when the page closed before the answer', async () => {
    await openItem('row', {
      'POST /runs/t1/changes': {
        status: 400,
        body: {
          error: 'invalid',
          errors: [{ path: 'change.value', message: 'the weight goes in steps of 2.5.' }],
        },
      },
    })
    await page().get('input[data-field="weight"]').setValue('41')
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
    await settle()
    await vi.waitFor(() => expect(inDoc('item-page')).toBeNull())
    await vi.waitFor(() =>
      expect(useSyncStore().notice).toBe(
        'Your change to Barbell row wasn’t saved. The weight goes in steps of 2.5.',
      ),
    )
  })

  it('counts Undo from the start of a run that hasn’t begun', async () => {
    const early: Run = { ...RUN, today: '2026-10-01' }
    await openItem('row', { 'GET /runs/t1': { body: early }, ...withEngine() })
    await put('weight', '40')
    calls.length = 0
    // The engine here answers with the run as it stands, so its own today is put back.
    const store = useProgrammesStore()
    store.byTracker.t1 = { ...store.byTracker.t1!, today: '2026-10-01' }
    await click(inDoc('plan-undo'))
    expect(changeCalls()[0]!.body).toMatchObject({ change: { type: 'undo' }, from: RUN.start })
  })

  it('saves two boxes one after the other', async () => {
    await openItem('row', withEngine())
    const weight = page().get<HTMLInputElement>('input[data-field="weight"]')
    const target = page().get<HTMLInputElement>('input[data-field="target"]')
    await weight.setValue('40')
    await target.setValue('2')
    void weight.trigger('change')
    void target.trigger('change')
    await settle()
    await settle()
    expect(boxes()).toMatchObject({ weight: '40' })
    expect(changeCalls().filter((c) => !(c.body as { preview: boolean }).preview)).toHaveLength(2)
  })

  it('saves a number still being typed on Save, then closes', async () => {
    await openItem('row', withEngine())
    await page().get('input[data-field="weight"]').setValue('40')
    await click(inDoc('item-save-button'))
    await settle()
    expect(changeCalls().at(-1)!.body).toMatchObject({ preview: false, change: { value: 40 } })
    await vi.waitFor(() => expect(inDoc('item-page')).toBeNull())
  })
})

describe('arranging a programme item’s page (K66)', () => {
  it('has the plan under its own name, and the charts out of the way', async () => {
    await openItem()
    // Options is in the modal's head, beside × (K319).
    await click(inDoc('item-arrange'))
    await settle()
    const headings = page()
      .findAll('h2')
      .map((h) => h.text())
    expect(headings[0]).toBe('This week’s plan')
    expect(headings).not.toContain('Charts')
    expect(foot()).toEqual(['Done'])
  })
})

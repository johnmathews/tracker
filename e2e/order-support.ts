// Set-up for the Order tab's browser checks (programme-order.spec.ts): an account with John's three
// programmes on Fri 1 Jan 2027, and /api answering `PUT /order` as the server does.
import type { Page } from '@playwright/test'
import { settle, type Theme } from './support'

type Places = (string | null)[]
type Row = {
  tracker: string | null
  items: string[]
  runs: boolean
  date: string | null
  done: string | null
}
type Order = { rev: string; rows: Row[] } & Record<string, unknown>

const MONDAY = '2026-12-28'
export const FRIDAY = '2027-01-01'
const GOALS = { k: 2, h: 2, b: 2 }

/** Each programme: its name, its colour, its activities, and the sessions they make by place. */
const PROGRAMMES: Record<
  string,
  { name: string; colour: string; items: string[]; turns: number[][] }
> = {
  k: {
    name: 'Kettlebells',
    colour: 'teal',
    items: ['Single-arm swings', 'Clean and press', 'Step-back squat', 'Turkish get-up'],
    turns: [
      [0, 1, 2],
      [0, 1, 3],
    ],
  },
  h: {
    name: 'Heavy Clubs: two-hand basics',
    colour: 'violet',
    items: ['Two-hand inside circle', 'Two-hand outside circle', 'Two-hand shield cast'],
    turns: [[0, 1, 2]],
  },
  b: {
    name: 'Bodyweight',
    colour: 'blue',
    items: ['Push-ups', 'Dead hangs', 'Back extensions', 'Folds', 'Shin box', 'Deck squats'],
    turns: [[0, 1, 2, 3, 4, 5]],
  },
}
const USUAL: Places = ['k', 'h', 'b', null, 'k', 'h', 'b']

/** The places from today, a day each, with the one at `done` passed over. */
function orderOf(places: Places, rev: string, done = -1): Order {
  const turns: Record<string, number> = {}
  let day = 0
  const rows = places.map((tracker, i): Row => {
    const passed = i === done
    const date = passed ? null : `2027-01-0${++day}`
    if (tracker === null) return { tracker, items: [], runs: false, date, done: null }
    const all = PROGRAMMES[tracker]!.turns
    const turn = turns[tracker] ?? 0
    turns[tracker] = turn + 1
    const items = all[turn % all.length]!.map(String)
    return { tracker, items, runs: true, date, done: passed ? '2026-12-31' : null }
  })
  const lists = { today: null, tomorrow: null, restToday: false, restTomorrow: false, missed: [] }
  const empty = { sessions: {}, members: [], days: {} }
  return { rev, today: FRIDAY, from: MONDAY, rows, goals: GOALS, ...empty, lists }
}

/**
 * Opens the Programmes page's Order tab on Fri 1 Jan 2027, for an account with an order, with one
 * offered, or with no programme. Returns each order the app sent, and `elsewhere`, which changes the
 * order as another device would.
 */
export async function openOrder(
  page: Page,
  { has = 'order', theme = 'light' }: { has?: 'order' | 'offer' | 'nothing'; theme?: Theme } = {},
): Promise<{ sent: unknown[]; elsewhere: (places: Places) => void; fail: (on: boolean) => void }> {
  const sent: unknown[] = []
  let order = has === 'order' ? orderOf(USUAL, 'o1', 2) : null
  let failing = false
  let n = 1
  const programmes = has === 'nothing' ? [] : Object.entries(PROGRAMMES)
  const by = <T>(each: (id: string) => T) =>
    Object.fromEntries(['diet', ...programmes.map(([id]) => id)].map((id) => [id, each(id)]))
  const tracker = (id: string, name: string, kind: string, position: number, more = {}) => ({
    id,
    name,
    kind,
    position,
    dailyTarget: 2,
    startWeek: null,
    endWeek: null,
    rev: 1,
    ...more,
  })
  const state = () => ({
    trackers: [
      tracker('diet', 'Food', 'food', 0),
      ...programmes.map(([id, { name, colour }], i) =>
        tracker(id, name, 'strength', i + 1, {
          colour,
          startWeek: MONDAY,
          endWeek: '2027-02-22',
        }),
      ),
    ],
    sections: by((id) => ({
      plans: {
        [MONDAY]: (PROGRAMMES[id]?.items ?? ['Water']).map((name, i) => ({
          id: String(i),
          name,
          ...(PROGRAMMES[id] && { sets: 5, reps: 5 }),
          target: 2,
        })),
      },
      log: {},
      rest: {},
      revs: {},
    })),
    detailsByWeek: by(() => ({})),
    detailRevsByWeek: by(() => ({})),
    settings: null,
    today: FRIDAY,
    runs: Object.fromEntries(
      programmes.map(([id, { name }]) => [
        id,
        {
          programmeId: null,
          name,
          status: 'running',
          week: 1,
          weeks: 8,
          start: MONDAY,
          end: '2027-02-21',
          pausedUntil: null,
          pausedSince: null,
          pauseReason: null,
          rev: 'r1',
        },
      ]),
    ),
    ...(order && { order }),
    ...(has === 'offer' &&
      !order && {
        // From Monday; its rows are from today.
        orderOffer: {
          places: ['k', 'h', 'b', 'k', 'h', 'b', null],
          rows: orderOf(USUAL, '', 2).rows,
          goals: GOALS,
        },
      }),
  })

  await page.clock.setFixedTime(new Date(`${FRIDAY}T12:00:00`))
  await page.route('**/api/**', (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace(/^\/api/, '')
    const at = `${req.method()} ${path}`
    if (at === 'GET /auth/me') return route.fulfill({ json: { username: 'alice' } })
    if (at === 'GET /auth/options') return route.fulfill({ json: { mail: false, ask: false } })
    if (at === 'GET /state') return route.fulfill({ json: state() })
    if (at === 'GET /programmes' || at === 'GET /shared-programmes')
      return route.fulfill({ json: { programmes: [] } })
    if (at === 'PUT /order') {
      const body = req.postDataJSON() as { places: Places; rev: string | null }
      sent.push(body)
      if (failing) return route.fulfill({ status: 500, json: {} })
      if (body.rev !== (order?.rev ?? null))
        return route.fulfill({ status: 409, json: { error: 'conflict', order } })
      // A first order's places are from Monday, and its rows from today, as the offer's are.
      order = body.rev ? orderOf(body.places, `o${++n}`) : orderOf(USUAL, `o${++n}`, 2)
      return route.fulfill({ json: { order } })
    }
    return route.fulfill({ json: {} })
  })
  await page.addInitScript((theme) => {
    localStorage.setItem('tracker-session-v1', JSON.stringify({ user: 'alice' }))
    localStorage.setItem('tracker-settings-v1', JSON.stringify({ theme }))
  }, theme)
  await page.goto('/#/programmes')
  await page.getByTestId('programmes-tab-order').click()
  await page.getByTestId('programmes-order').waitFor()
  await settle(page)
  return {
    sent,
    elsewhere: (places) => (order = orderOf(places, `other${++n}`)),
    fail: (on) => (failing = on),
  }
}

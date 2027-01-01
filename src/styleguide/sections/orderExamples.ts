import { addDays, dateKey, fromKey } from '@/lib/dates'
import type { OrderPlace, ProgrammeOrder } from '@/lib/programmeOrder'
import type { RunSummary } from '@/lib/programmes'
import type { TrackerInfo } from '@/lib/trackers'
import { usePlannerStore } from '@/stores/planner'
import { useProgrammesStore } from '@/stores/programmes'
import { useSyncStore } from '@/stores/sync'
import { useTrackersStore } from '@/stores/trackers'

/** The states of the OrderList card. */
export type OrderExampleState = 'order' | 'goals' | 'offer' | 'none'

const TODAY = '2027-01-01'
const MONDAY = '2026-12-28'

/** The card's three programmes: each one's name, colour, activities and sessions. */
const PROGRAMMES: Record<
  string,
  Pick<TrackerInfo, 'name' | 'colour'> & { items: string[]; sessions: number[][] }
> = {
  k: {
    name: 'Kettlebells',
    colour: 'teal',
    items: ['Swings', 'Clean and press', 'Squat', 'Get-up'],
    sessions: [
      [0, 1, 2],
      [0, 1, 3],
    ],
  },
  h: {
    name: 'Heavy Clubs',
    colour: 'violet',
    items: ['Inside circle', 'Outside circle', 'Shield cast'],
    sessions: [[0, 1, 2]],
  },
  b: {
    name: 'Bodyweight',
    colour: 'blue',
    items: ['Push-ups', 'Hangs', 'Bridges', 'Folds', 'Shin box', 'Deck squats'],
    sessions: [[0, 1, 2, 3, 4, 5]],
  },
}
const USUAL = ['k', 'h', 'b', null, 'k', 'h', 'b']
const GOALS = { k: 2, h: 2, b: 2 }

/** The places as the server would answer them, a day each from today. */
function rowsOf(places: readonly (string | null)[]): OrderPlace[] {
  const turns: Record<string, number> = {}
  return places.map((tracker, i) => {
    const date = dateKey(addDays(fromKey(TODAY), i))
    if (tracker === null) return { tracker, items: [], runs: false, date, done: null }
    const { sessions } = PROGRAMMES[tracker]!
    const turn = (turns[tracker] = (turns[tracker] ?? -1) + 1)
    const items = sessions[turn % sessions.length]!.map(String)
    return { tracker, items, runs: true, date, done: null }
  })
}

function orderOf(places: readonly (string | null)[]): ProgrammeOrder {
  const lists = { today: null, tomorrow: null, restToday: false, restTomorrow: false, missed: [] }
  return {
    rev: 'example',
    today: TODAY,
    rows: rowsOf(places),
    goals: GOALS,
    sessions: {},
    members: [],
    days: {},
    lists,
  }
}

function run(name: string): RunSummary {
  return {
    programmeId: null,
    name,
    status: 'running',
    week: 1,
    weeks: 8,
    start: MONDAY,
    end: '2027-02-21',
    pausedUntil: null,
    rev: 'example',
  }
}

/** Puts a state in the stores now active, on Fri 1 Jan. A change there is kept there, unsent. */
export function fillOrderExample(state: OrderExampleState): void {
  const sync = useSyncStore()
  const all = Object.entries(PROGRAMMES)
  usePlannerStore().now = fromKey(TODAY)
  useTrackersStore().adopt(
    all.map(([id, { name, colour }], position) => ({
      id,
      name,
      colour,
      kind: 'strength',
      position,
      dailyTarget: null,
      startWeek: MONDAY,
      endWeek: null,
    })),
    Object.fromEntries(
      all.map(([id, { items }]) => [
        id,
        {
          plans: {
            [MONDAY]: items.map((name, i) => ({
              id: String(i),
              name,
              sets: 3,
              reps: 5,
              target: 2,
            })),
          },
          log: {},
        },
      ]),
    ),
  )
  sync.today = TODAY
  if (state === 'none') return
  sync.runs = Object.fromEntries(all.map(([id, { name }]) => [id, run(name)]))
  if (state === 'offer') {
    sync.orderOffer = { places: USUAL, rows: rowsOf(USUAL), goals: GOALS }
  } else {
    sync.order = orderOf(state === 'goals' ? ['k', 'b', null, 'k', null, null, null] : USUAL)
  }
  useProgrammesStore().saveOrder = async (places) => {
    sync.order = orderOf(places)
    sync.orderOffer = null
    return { ok: true }
  }
}

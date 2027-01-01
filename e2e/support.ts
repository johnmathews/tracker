// Shared set-up for the browser checks: a signed-in app with /api mocked, the style guide in any
// look, axe, and the measurements the specs repeat.
import AxeBuilder from '@axe-core/playwright'
import axe from 'axe-core'
import { expect, type Locator, type Page } from '@playwright/test'

/** Longer than the slowest transition (120ms in the primitives, 150ms in older screens). */
export const SETTLE_MS = 400

export const THEMES = ['light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

/**
 * The app's "today": Wednesday 21 October 2026, so the week, its labels and the scroll position
 * the grids open at are the same on every run. Noon keeps it clear of midnight in any timezone.
 */
export const TODAY = new Date('2026-10-21T12:00:00')
export const MONDAY = '2026-10-19'

/** The account's settings as PUT /api/settings sends them and GET /api/state returns them. */
export type Settings = {
  accent: string
  dailyPick: number
  foodPick: number
  itemSections?: Record<string, { order: string[]; hidden: string[]; left?: string[] }>
  /** Settings › Appearance › Week view (K243); left out while the account has no pick (Mon–Sun). */
  weekView?: 'week' | 'last7' | 'last14'
  /** Settings › Labs › Names under the icons (K336); left out while the account has no pick. */
  iconNames?: boolean
  /**
   * The old Tracker name as the title (K350), everyone's header since K373. The API still stores
   * it, so an account from before may hold it; the app reads it nowhere and never sends it.
   */
  nameTitle?: boolean
  /**
   * Settings › Labs › Today's highlight (K363; the key is K352's); left out while the account has
   * no pick (None).
   */
  todayBorder?: 'none' | 'orange' | 'pale-red' | 'ink' | 'violet' | 'sand'
  /** Settings › Labs › Recommended days (K416); left out while the account has no pick (Violet). */
  recommendedColour?: string
  /**
   * The old Fill today's name (K353), gone from Settings since K363. The API still stores it, so an
   * account from before may hold it; the app reads it nowhere and never sends it.
   */
  todayFill?: boolean
  /** Settings › Labs › Activity names and Sidebar text (K391); left out while unpicked (90). */
  nameSize?: number
  sidebarSize?: number
  /** Settings › Labs › Interface size (K410); left out while unpicked (100). */
  uiSize?: number
  /** Settings › Labs › Scrolling (K500); left out while unpicked (2, K436). */
  wheelClicks?: number
  /** Settings › Labs › Width of Today (K440); left out while unpicked (75). */
  todayWidth?: 50 | 75 | 100
  /** Settings › Labs › Columns of Today (K509); left out while unpicked (one). */
  todayColumns?: 1 | 2
}

/** The account's settings with Names under the icons on (K336), for `openApp`'s `seed`. */
export function namesOn(s: MockState): void {
  s.settings = { accent: '#30d158', dailyPick: 3, foodPick: 2, iconNames: true }
}

/**
 * The header experiment's Labs setting (Today's highlight, K363), and an old account's todayFill
 * (K353) and nameTitle (K350), which the app no longer reads.
 */
export type HeaderLabs = Pick<Settings, 'nameTitle' | 'todayBorder' | 'todayFill'>

/**
 * A `seed` for `openApp` that saves the header experiment's Labs settings on the account, on top
 * of any settings an earlier seed gave it: `labsOn({ todayBorder: 'orange' })`.
 */
export function labsOn(picks: HeaderLabs): (s: MockState) => void {
  return (s) => {
    s.settings = { ...(s.settings ?? { accent: '#30d158', dailyPick: 3, foodPick: 2 }), ...picks }
  }
}

const G = 'great'
const P = 'partial'
const M = 'missed'
const _ = null

/** A tracker as the API sends it (docs/api.md §3.1). */
type Tracker = {
  id: string
  name: string
  kind: string
  position: number
  dailyTarget: number | null
  startWeek: string | null
  endWeek: string | null
  /** The colour of the line under its name (K434); left out for none. */
  colour?: string
  rev: number
}

/**
 * One tracker's data as the mock keeps it: its items' details and their revisions by item id,
 * then by week Monday.
 */
type Section = {
  plans: Record<string, Record<string, unknown>[]>
  log: Record<string, Record<string, (string | null)[]>>
  /** The sets counted on each day (K198), by week and item; absent while there are none. */
  counts?: Record<string, Record<string, number[]>>
  /** The rest days (K218), a mask per week as the API keeps them; absent while there are none. */
  rest?: Record<string, number>
  /** Each week's day values (K286), as `PUT /plans` sent them; absent while there are none. */
  days?: Record<string, Record<string, unknown>>
  details: Record<string, Record<string, unknown>>
  revs: Record<string, number>
  detailRevs: Record<string, Record<string, number>>
}

/** The first three trackers, as every account starts (K123). */
function firstTrackers(): Tracker[] {
  return [
    ['exercise', 'Strength', 'strength', 3],
    ['cardio', 'Cardio', 'cardio', null],
    ['diet', 'Food', 'food', 2],
  ].map(([id, name, kind, dailyTarget], position) => ({
    id: id as string,
    name: name as string,
    kind: kind as string,
    position,
    dailyTarget: dailyTarget as number | null,
    startWeek: null,
    endWeek: null,
    rev: 1,
  }))
}

/** A week with a plan and every kind of mark, kept by tracker id as the API keeps it. */
function state() {
  return {
    trackers: firstTrackers(),
    exercise: {
      plans: {
        [MONDAY]: [
          { id: 'pu', name: 'Push-ups', sets: 3, reps: 12, target: 4 },
          { id: 'pl', name: 'Pull-ups', sets: 3, reps: 5, target: 3 },
          { id: 'sq', name: 'Squats', sets: 3, reps: 15, weight: 16, target: 3 },
          { id: 'be', name: 'Back extensions', reps: 12, target: 3 },
          { id: 'kh', name: 'Kettlebell halos', reps: 8, perSide: true, target: 2 },
        ],
      },
      // Each item's notes, in a row at the plan's week, which every week reads (D2, D3).
      details: {
        pu: {
          [MONDAY]: { notes: 'Slow on the way down. [Form video](https://example.com/push-ups)' },
        },
        kh: {
          [MONDAY]: {
            notes: '**Ribs down.** Change direction each set, and keep the bell close to the head.',
          },
        },
      },
      log: {
        [MONDAY]: {
          pu: [G, _, G, _, _, _, _],
          pl: [G, _, P, _, _, _, _],
          sq: [_, M, M, _, _, _, _],
          be: [_, _, _, _, _, _, _],
          kh: [_, P, _, _, _, _, _],
        },
      },
      revs: {},
      detailRevs: { pu: { [MONDAY]: 1 }, kh: { [MONDAY]: 1 } },
    },
    // Cardio (K90): a time, a distance, each marked like an exercise.
    cardio: {
      plans: {
        [MONDAY]: [
          { id: 'cy', name: 'Cycling', duration: 1800, target: 2 },
          { id: 'ru', name: 'Running', distance: 5, target: 3 },
        ] as { id: string; name: string; duration?: number; distance?: number; target: number }[],
      },
      log: { [MONDAY]: { cy: [G, _, _, _, _, _, _], ru: [_, _, P, _, _, _, _] } },
      details: {},
      revs: {},
      detailRevs: {},
    },
    diet: {
      plans: {},
      log: { [MONDAY]: { veg: [G, G, _, _, _, _, _], fish: [G, _, _, _, _, _, _] } },
      details: {},
      revs: {},
      detailRevs: {},
    },
    settings: null as Settings | null,
    /** The order of the programmes as the API works it out (docs/api.md §3); null for none. */
    order: null as object | null,
  }
}

export type MockState = ReturnType<typeof state>

/** The Monday of a date key's week, as the API reads a tracker's `week`. */
function mondayOf(key: string): string {
  const d = new Date(`${key}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

/** The tracker's data, made empty the first time a write names it. */
function sectionOf(s: MockState, id: string): Section {
  const sections = s as unknown as Record<string, Section>
  sections[id] ??= { plans: {}, log: {}, details: {}, revs: {}, detailRevs: {} }
  return sections[id]
}

/**
 * GET /api/state as the API sends it (docs/api.md §3): the trackers, then each one's plans, log,
 * rest days (K218, `{}` when none) and revisions under `sections`, its details by item and week and
 * their revisions under `detailsByWeek` and `detailRevsByWeek`, by tracker id. A week with day
 * values (K286) has them under the section's `days`.
 */
function stateReply(s: MockState) {
  const by = <T>(pick: (d: Section) => T) =>
    Object.fromEntries(s.trackers.map((t) => [t.id, pick(sectionOf(s, t.id))]))
  return {
    trackers: s.trackers,
    sections: by((d) => ({
      plans: d.plans,
      log: d.log,
      ...(d.counts ? { counts: d.counts } : {}),
      ...(d.days ? { days: d.days } : {}),
      rest: d.rest ?? {},
      revs: d.revs,
    })),
    detailsByWeek: by((d) => d.details),
    detailRevsByWeek: by((d) => d.detailRevs),
    settings: s.settings,
    ...(s.order ? { order: s.order } : {}),
  }
}

/**
 * The tracker and plan writes, kept as the API keeps them, so a later read of the state returns
 * what the app wrote: `POST /trackers` adds one last, `PATCH /trackers/<id>` renames it, moves
 * it or sets its daily target, `POST /trackers/<id>/end` ends it, `PUT /plans/<id>/<week>` stores a plan (with
 * its day values) and
 * `PUT /ticks/<id>/<week>/<item>/<day>` a mark, `PUT /details/<id>/<item>/<week>` a week of an
 * item's details and `PUT /rest/<id>/<week>/<day>` a rest day or its clearing (K218).
 * Null for any other route.
 */
function trackerReply(s: MockState, method: string, path: string, body: unknown): unknown {
  const b = (body ?? {}) as Record<string, unknown>
  if (method === 'POST' && path === '/trackers') {
    const found = s.trackers.find((t) => t.id === b.id)
    if (found) return found
    const kind = String(b.kind)
    const tracker: Tracker = {
      id: String(b.id),
      name: String(b.name).trim(),
      kind,
      position: Math.max(...s.trackers.map((t) => t.position)) + 1,
      dailyTarget: kind === 'cardio' ? null : kind === 'food' || kind === 'habit' ? 2 : 3,
      startWeek: mondayOf(String(b.week ?? MONDAY)),
      endWeek: null,
      rev: 1,
    }
    s.trackers.push(tracker)
    return tracker
  }
  const patch = /^\/trackers\/([^/]+)$/.exec(path)
  const end = /^\/trackers\/([^/]+)\/end$/.exec(path)
  const tracker = s.trackers.find((t) => t.id === decodeURIComponent((patch ?? end)?.[1] ?? ''))
  if (method === 'PATCH' && patch && tracker) {
    if (typeof b.name === 'string') tracker.name = b.name.trim()
    if (typeof b.position === 'number') tracker.position = b.position
    if (b.dailyTarget !== undefined) tracker.dailyTarget = b.dailyTarget as number | null
    if (typeof b.colour === 'string') tracker.colour = b.colour
    else if (b.colour === null) delete tracker.colour
    tracker.rev += 1
    return tracker
  }
  if (method === 'POST' && end && tracker) {
    const week = mondayOf(String(b.week ?? MONDAY))
    if (!tracker.endWeek || week < tracker.endWeek) tracker.endWeek = week
    tracker.rev += 1
    return tracker
  }
  const plan = /^\/plans\/([^/]+)\/([0-9-]+)$/.exec(path)
  if (method === 'PUT' && plan) {
    const d = sectionOf(s, decodeURIComponent(plan[1]!))
    d.plans[plan[2]!] = b.items as Record<string, unknown>[]
    const days = (b.days ?? {}) as Record<string, unknown>
    if (Object.keys(days).length) d.days = { ...d.days, [plan[2]!]: days }
    else if (d.days) delete d.days[plan[2]!]
    d.revs[plan[2]!] = (d.revs[plan[2]!] ?? 0) + 1
    return { rev: d.revs[plan[2]!] }
  }
  const doc = /^\/details\/([^/]+)\/([^/]+)\/([0-9-]+)$/.exec(path)
  if (method === 'PUT' && doc) {
    const d = sectionOf(s, decodeURIComponent(doc[1]!))
    const [item, week] = [decodeURIComponent(doc[2]!), doc[3]!]
    const revs = (d.detailRevs[item] ??= {})
    ;(d.details[item] ??= {})[week] = b.details
    revs[week] = (revs[week] ?? 0) + 1
    return { rev: revs[week] }
  }
  const tick = /^\/ticks\/([^/]+)\/([0-9-]+)\/([^/]+)\/([0-6])$/.exec(path)
  if (method === 'PUT' && tick) {
    const d = sectionOf(s, decodeURIComponent(tick[1]!))
    const week = (d.log[tick[2]!] ??= {})
    const item = decodeURIComponent(tick[3]!)
    const days = (week[item] ??= Array<string | null>(7).fill(null))
    const day = Number(tick[4])
    days[day] = (b.mark as string | null | undefined) ?? null
    // A count with a mark (K198); a write without `sets` clears it.
    const counts = ((d.counts ??= {})[tick[2]!] ??= {})
    const row = (counts[item] ??= Array<number>(7).fill(0))
    row[day] = days[day] !== null && typeof b.sets === 'number' ? b.sets : 0
    return { days, counts: row }
  }
  const rest = /^\/rest\/([^/]+)\/([0-9-]+)\/([0-6])$/.exec(path)
  if (method === 'PUT' && rest) {
    const d = sectionOf(s, decodeURIComponent(rest[1]!))
    const [week, bit] = [rest[2]!, 1 << Number(rest[3])]
    const weeks = (d.rest ??= {})
    const days = b.rest === true ? (weeks[week] ?? 0) | bit : (weeks[week] ?? 0) & ~bit
    if (days) weeks[week] = days
    else delete weeks[week]
    // As the API: the reply is `{}`.
    return {}
  }
  return null
}

const NOON = Math.floor(TODAY.getTime() / 1000)
const DAY = 24 * 3600

/** Ask's history as the API lists it (docs/api.md §3.2): Today, Last week and Earlier. */
const CONVERSATIONS = [
  { id: 'diet', title: 'Is my diet good enough?', updatedAt: NOON - 600, turns: 1 },
  {
    id: 'month',
    title: 'Am I doing enough to meet my goals this month?',
    updatedAt: NOON - 3 * DAY,
    turns: 1,
  },
  { id: 'rest', title: 'Should I add a rest day?', updatedAt: NOON - 20 * DAY, turns: 1 },
]

/** The answer every question gets: a paragraph, a list and bold, as Claude writes them. */
const ANSWER = [
  'Mostly, yes. Over four weeks you met **Push-ups** and **Squats** every week.',
  '',
  '- Pull-ups met its three days twice.',
  '- Back extensions is at two of three this week.',
  '',
  'Your goal says “Ten pull-ups in a row by March”. One more rep a set every second week would get you there.',
].join('\n')

/** One server-sent event, as the API frames it. */
function sse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
}

/** The Ask routes, for a planner with Ask on. Anything else under /ask/ is not one of these. */
function askReply(method: string, path: string): { json?: unknown; body?: string } | null {
  if (method === 'GET' && path === '/ask') return { json: { remaining: 27, limit: 30 } }
  if (method === 'GET' && path === '/ask/conversations')
    return { json: { conversations: CONVERSATIONS } }
  const open = /^\/ask\/conversations\/(\w+)$/.exec(path)
  const found = open && CONVERSATIONS.find((c) => c.id === open[1])
  if (method === 'GET' && found) {
    return {
      json: {
        ...found,
        createdAt: found.updatedAt,
        turns: [
          { question: found.title, answer: ANSWER, stop: 'end_turn', askedAt: found.updatedAt },
        ],
      },
    }
  }
  if (method === 'POST' && path === '/ask') {
    const words = ANSWER.split(/(?<= )/)
    return {
      body: [
        sse('start', { remaining: 26, conversation: 'diet' }),
        ': keep-alive\n\n',
        ...words.map((delta) => sse('text', { delta })),
        sse('done', { stop: 'end_turn', saved: true }),
      ].join(''),
    }
  }
  return null
}

/**
 * Opens the app signed in as alice, with the API mocked: /auth/me knows her, /state returns the
 * week above, tracker, plan, mark, details and rest day writes are kept (`trackerReply`), and
 * every other write succeeds. With `ask`, the planner answers questions: the bar has
 * Ask, and /api/ask answers from the history and the answer above.
 *
 * The app opens on its Today screen (K432). Most specs are about the trackers, so this goes on to
 * the first one; `today` stays on Today.
 */
export async function openApp(
  page: Page,
  {
    theme = 'light',
    unconfirmed = false,
    moreExercises = 0,
    moreCardio = 0,
    moreFoods = 0,
    noCardio = false,
    ask = false,
    exercises = [],
    groups = {},
    seed,
    today = false,
  }: {
    theme?: Theme
    /** The account's email is not confirmed yet, so the confirm banner shows. */
    unconfirmed?: boolean
    /** Extra exercises after the mocked five, for a week taller than the screen. */
    moreExercises?: number
    /** Extra cardio after the mocked two, for a Cardio screen taller than the screen. */
    moreCardio?: number
    /** Foods for the Food screen, enough to run past it. */
    moreFoods?: number
    /** No cardio planned at all, as on an account that has never added any. */
    noCardio?: boolean
    /** Ask is on (an Anthropic key on the server). */
    ask?: boolean
    /** Exercises added after the mocked five, as the plan writes them. */
    exercises?: Record<string, unknown>[]
    /** Each exercise's group by its id (K277): `{ pu: 'Upper body' }`. */
    groups?: Record<string, string>
    /** Changes to the account before it loads: earlier weeks, settings (the activity modal). */
    seed?: (s: MockState) => void
    /** Stay on the Today screen, where the app opens. */
    today?: boolean
  } = {},
): Promise<{ settings: Settings | null }> {
  await page.clock.setFixedTime(TODAY)
  const s = state()
  for (let i = 1; i <= moreExercises; i++) {
    s.exercise.plans[MONDAY]!.push({ id: `x${i}`, name: `Exercise ${i}`, reps: 10, target: 2 })
  }
  const plan = s.exercise.plans[MONDAY]!
  plan.push(...(exercises as typeof plan))
  for (const it of plan as { id: string; group?: string }[]) {
    if (groups[it.id]) it.group = groups[it.id]
  }
  for (let i = 1; i <= moreCardio; i++) {
    s.cardio.plans[MONDAY]!.push({ id: `c${i}`, name: `Cardio ${i}`, duration: 600, target: 1 })
  }
  if (noCardio) {
    s.cardio.plans[MONDAY] = []
    s.cardio.log[MONDAY] = {} as (typeof s.cardio.log)[typeof MONDAY]
  }
  seed?.(s)
  if (moreFoods) {
    s.diet.plans = {
      [MONDAY]: Array.from({ length: moreFoods }, (_, i) => ({
        id: `f${i}`,
        name: `Food ${i + 1}`,
        target: 3,
      })),
    }
  }
  await page.route('**/api/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace(/^\/api/, '')
    if (req.method() === 'GET' && path === '/auth/me')
      return route.fulfill({
        json: unconfirmed ? { username: 'alice', confirmed: false } : { username: 'alice' },
      })
    if (req.method() === 'GET' && path === '/state') return route.fulfill({ json: stateReply(s) })
    // Settings are kept, as the API keeps them, so a reload reads them back. The app sends no daily
    // target with them: each stays as its tracker has it.
    if (req.method() === 'PUT' && path === '/settings') {
      const target = (id: string, unset: number) =>
        s.trackers.find((t) => t.id === id)?.dailyTarget ?? unset
      s.settings = {
        dailyPick: target('exercise', 3),
        foodPick: target('diet', 2),
        ...(req.postDataJSON() as Omit<Settings, 'dailyPick' | 'foodPick'>),
      }
      return route.fulfill({ json: s.settings })
    }
    if (req.method() === 'GET' && path === '/auth/options')
      return route.fulfill({ json: { mail: false, ask } })
    // Settings › Connections: nothing connected and no tokens, unless a spec routes them itself.
    if (req.method() === 'GET' && path === '/tokens') return route.fulfill({ json: { tokens: [] } })
    if (req.method() === 'GET' && path === '/connections')
      return route.fulfill({ json: { connections: [] } })
    // A plain tracker's work (K289): none, unless a spec routes it itself.
    if (req.method() === 'GET' && /^\/trackers\/[^/]+\/work$/.test(path))
      return route.fulfill({ json: { total: null, activities: [] } })
    let body: unknown = null
    try {
      body = req.postDataJSON()
    } catch {
      // Not JSON (an upload): no tracker write.
    }
    const kept = trackerReply(s, req.method(), path, body)
    if (kept) return route.fulfill({ json: kept })
    const reply = ask ? askReply(req.method(), path) : null
    if (reply?.body) {
      return route.fulfill({ body: reply.body, contentType: 'text/event-stream' })
    }
    if (reply) return route.fulfill({ json: reply.json })
    if (req.method() === 'PUT') return route.fulfill({ json: { rev: 1 } })
    return route.fulfill({ json: {} })
  })
  await page.addInitScript(
    ([st, theme]) => {
      // Once per test: a reload keeps what the app itself wrote since.
      if (sessionStorage.getItem('e2e-seeded')) return
      sessionStorage.setItem('e2e-seeded', '1')
      localStorage.setItem('tracker-session-v1', JSON.stringify({ user: 'alice' }))
      localStorage.setItem('tracker-cache-v12:alice', JSON.stringify(st))
      localStorage.setItem('tracker-settings-v1', JSON.stringify({ theme }))
    },
    [cacheOf(s), theme] as const,
  )
  await page.goto('/')
  await page.waitForSelector('[data-testid="exercise-grid"]')
  await settle(page)
  if (!today) await toTracker(page)
  return s
}

/**
 * Rests the page on tracker `id`'s screen, or the first tracker's: past Today, where a fresh open
 * and a reload land (K432).
 */
export async function toTracker(page: Page, id?: string): Promise<void> {
  await page
    .locator(
      id
        ? `[data-planner-screen][data-tracker="${id}"]`
        : '[data-planner-screen]:not([data-tracker=":today"])',
    )
    .first()
    .evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'start' }))
  await settle(page)
}

/**
 * The app's cache as it writes it (`tracker-cache-v12`, K290): the state with each tracker's data
 * whole, its rest days as seven flags per week (K218) and its day values as `days` (K286), so the
 * app opens on a warm cache, as on a return visit.
 */
function cacheOf(s: MockState) {
  const cached = (d: Section) => {
    const { rest, ...others } = d
    const days = (mask: number) => Array.from({ length: 7 }, (_, i) => ((mask >> i) & 1) === 1)
    return rest
      ? { ...others, rest: Object.fromEntries(Object.entries(rest).map(([w, m]) => [w, days(m)])) }
      : others
  }
  return {
    trackers: s.trackers,
    sections: Object.fromEntries(s.trackers.map((t) => [t.id, cached(sectionOf(s, t.id))])),
    settings: s.settings,
  }
}

/**
 * Calls up the bar from the planner's screens (Header card, Out of sight): a press on Menu, at
 * the week band's left end or on a short screen the line's on show (K374), then the sidebar's Edit
 * plan (K369). It opens Edit plan, where the bar is sticky and in view (on a short screen it stays
 * out of sight until a week brings it down). The press is at Menu's place, as a pointer's:
 * Playwright's own click scrolls first, and on a touch screen the band is the scroll's top
 * padding, so it would scroll the page round to the last tracker.
 */
export async function callUpBar(page: Page): Promise<void> {
  // Already in Edit plan: the bar is in view.
  if (await page.locator('html.edit-screens').count()) return
  // Focus in the bar (Back to the week leaves it there) floats it over the band: out of it
  // first, and the press waits for the bar to slide away, so it lands on the toggle.
  await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null
    if (active?.closest('[data-slot="bar"]')) active.blur()
  })
  await page.waitForFunction(
    () => document.querySelector('[data-slot="bar"]')!.getBoundingClientRect().bottom <= 1,
  )
  await pickInSidebar(page, 'sidebar-edit-plan')
  // Edit plan is on once the planner says so (the bar is sticky in the page, but a short screen's).
  await page.locator('html.edit-screens').waitFor({ state: 'attached' })
  await settle(page)
}

/**
 * The box of the Menu toggle in sight (K369): the week band's, Edit plan's line's, or on a short
 * screen the line's of the screen in the window (K374). Never a screen's inert copy beyond an end
 * (K100), nor a line out of the window.
 */
export async function menuBox(
  page: Page,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await page.evaluate(() => {
    const all = [...document.querySelectorAll<HTMLElement>('[data-slot="sidebar-toggle"]')]
    const shown = all
      .filter((el) => !el.closest('[inert]'))
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0)
    const r = shown[0]
    return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null
  })
  if (!box) throw new Error('No Menu in sight')
  return box
}

/**
 * Opens the sidebar by a press on the Menu in sight, as a pointer does (menuBox), and waits for it
 * to settle (sidebarSettled).
 */
export async function openSidebar(page: Page): Promise<void> {
  const box = await menuBox(page)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await sidebarSettled(page)
}

/**
 * Opens the sidebar and presses its item `testid` ("sidebar-settings", "sidebar-ask",
 * "sidebar-edit-plan", "sidebar-delete-<id>", ...): every page and action the bar's buttons opened
 * before K369 and K373. The sidebar closes.
 */
export async function pickInSidebar(page: Page, testid: string): Promise<void> {
  await openSidebar(page)
  await page.locator(`[data-slot="sidebar"] [data-testid="${testid}"]`).click()
  await page.locator('[data-slot="sidebar"]').waitFor({ state: 'detached' })
}

/**
 * Opens the Ask page from the sidebar, with Ask on, and asks a question, so the page shows a whole
 * answer in the conversation, the history beside it (or, folded, behind its toggle), the chip
 * and the note.
 */
export async function openAsk(page: Page, theme: Theme = 'light'): Promise<void> {
  await openApp(page, { theme, ask: true })
  await pickInSidebar(page, 'sidebar-ask')
  await page.getByRole('heading', { level: 1, name: 'Ask' }).waitFor()
  await page.getByLabel('Your question').fill('Am I doing enough to meet my goals this month?')
  await page.getByRole('button', { name: 'Send' }).click()
  await page.getByText('One more rep a set every second week').waitFor()
  await page.getByText('26 questions left today').waitFor()
  await settle(page)
}

/** Opens the sign-in screen: nobody is signed in and the API says so. It sends email, so
 * "Forgot your password?" shows. */
export async function openSignIn(page: Page, theme: Theme): Promise<void> {
  await openSignedOut(page, theme, '/')
}

/** Opens the create-an-account screen (`#/signup`), signed out. */
export async function openSignUp(page: Page, theme: Theme): Promise<void> {
  await openSignedOut(page, theme, '/#/signup')
}

/** Opens the reset-your-password screen (`#/forgot`), signed out. */
export async function openForgot(page: Page, theme: Theme): Promise<void> {
  await openSignedOut(page, theme, '/#/forgot')
}

/** Opens a confirm-your-email link that works, signed out: the "Email confirmed" card. */
export async function openConfirmed(page: Page, theme: Theme): Promise<void> {
  await openSignedOut(page, theme, '/#/confirm/tok', '[data-testid="confirm-done"]')
}

async function openSignedOut(
  page: Page,
  theme: Theme,
  path: string,
  ready = 'form',
): Promise<void> {
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, '')
    if (path === '/auth/options') return route.fulfill({ json: { mail: true } })
    if (path === '/auth/forgot') return route.fulfill({ status: 202, json: {} })
    if (path === '/auth/confirm')
      return route.fulfill({ json: { username: 'sam@example.com', confirmed: true } })
    return route.fulfill({ status: 401, json: {} })
  })
  await page.addInitScript((theme) => {
    localStorage.setItem('tracker-settings-v1', JSON.stringify({ theme }))
  }, theme)
  await page.goto(path)
  await page.waitForSelector(ready)
  await settle(page)
}

/** Opens the style guide in a look, through the query string it reads (src/styleguide/look.ts). */
export async function openStyleGuide(
  page: Page,
  { theme = 'light' }: { theme?: Theme } = {},
): Promise<void> {
  await page.goto(`/styleguide?theme=${theme}`)
  await page.waitForSelector('#sg-main section')
  await settle(page)
}

/**
 * Focus a control as the keyboard would: Shift first, so Chrome draws the focus ring
 * (`:focus-visible`) even after a mouse press, and a Tooltip opens on it (K336). `still` keeps the
 * page where it is: folded, focus scrolls the page, and a Tooltip closes on a scroll under it.
 */
export async function keyboardFocus(page: Page, control: Locator, still = false): Promise<void> {
  await page.keyboard.press('Shift')
  if (still) await control.evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }))
  else await control.focus()
}

/**
 * Leaves Settings or Profile for the page under it: × on a laptop, where it is a dialog (K339), or
 * the page's arrow back, folded.
 */
export async function leaveSettings(page: Page): Promise<void> {
  const dialog = page.locator('[data-slot="page-dialog"]')
  if (await dialog.count()) await dialog.getByRole('button', { name: 'Close' }).click()
  else await page.getByTestId('back-to-week').click()
  await expect(page.getByTestId('settings-page').or(page.getByTestId('profile-page'))).toHaveCount(
    0,
  )
}

/**
 * Closes the activity modal (an item's page or the new item page): by its ×, folded, where it has
 * one, and on a laptop, which has none (K404), by Escape. The field holding focus is blurred first,
 * so it saves what was typed as leaving it would, and so a name or Group field's own Escape
 * (which drops its draft or its list) is not the one pressed.
 */
export async function closeActivity(page: Page): Promise<void> {
  const close = page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true })
  if (await close.count()) {
    await close.click()
    return
  }
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Escape')
}

/** Waits for web fonts and for transitions (colour, outline, size) to finish. */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(SETTLE_MS)
}

/** The page's --canvas token: proof the theme really switched, whatever paints the background. */
export function canvasToken(page: Page): Promise<string> {
  return page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim(),
  )
}

/** axe, its colour contrast leaving out a tracker hidden on the week's screens (K356). */
const AXE_SOURCE = `${axe.source}
axe.configure({ rules: [{ id: 'color-contrast', selector: '*:not([data-tracker-off], [data-tracker-off] *)' }] });`

/**
 * Runs axe for WCAG 2.2 A and AA, plus axe's best practices (heading order, landmarks), and fails
 * with one line per rule: how many nodes, and the first few with axe's reason.
 */
export async function expectNoAxeViolations(page: Page): Promise<void> {
  // A tracker hidden on the week's screens (K356) stands at 0.01 of its opacity, so WebKit keeps it
  // painted (main.css), and axe would read its text as faint ink: colour contrast leaves it out, as
  // it would one at 0, and every other rule still reads it. The rule is narrowed, not the page
  // restyled: a style added and taken away round axe made the next step race the page (Settings
  // opened as a laptop's dialog at a phone's width, back-arrow.spec).
  const { violations } = await new AxeBuilder({ page, axeSource: AXE_SOURCE })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa', 'best-practice'])
    .analyze()
  expect(
    violations.map((v) => {
      const nodes = v.nodes.slice(0, 3).map((n) => {
        // The summary's second line is the reason ("…insufficient color contrast of 2.65…").
        const reason = n.failureSummary?.split('\n')[1]?.trim()
        return `${n.target.join(' ')}${reason ? ` [${reason}]` : ''}`
      })
      const more = v.nodes.length > 3 ? `; and ${v.nodes.length - 3} more` : ''
      return `${v.id} (${v.impact}, ${v.nodes.length} nodes): ${nodes.join('; ')}${more}`
    }),
  ).toEqual([])
}

/**
 * No sideways scroll: the page is no wider than the viewport, and no box that scrolls (the
 * activity modal's body, a panel) scrolls sideways either, unless it is meant to (W5, F9: the
 * modal's body once panned sideways under a too-wide plan, and the page check skipped it). A box
 * meant to scroll sideways keeps its sideways overscroll to itself (`overscroll-x-contain`: the
 * week's strip, the programme grid, a long work chart), so its two overscroll behaviours differ; a
 * box that only scrolls up and down sets both or neither. Form fields and anything in `.sr-only`
 * (off-screen text, the work chart's table) are left out. A failure names what sticks out, and
 * how far. The width is the viewport the test set, since a phone's (`isMobile`) widens its layout
 * to fit what sticks out, and `innerWidth` then grows with the page.
 */
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const viewport = page.viewportSize()!.width
  const size = await page.evaluate((viewport) => {
    const innerWidth = viewport
    const name = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${
        el.getAttribute('data-slot') ? `[data-slot=${el.getAttribute('data-slot')}]` : ''
      }${el.getAttribute('data-testid') ? `[data-testid=${el.getAttribute('data-testid')}]` : ''}`
    // What sticks out past the viewport, leaving out what scrolls inside its own box (the grids).
    const clipped = (el: HTMLElement) => {
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        if (getComputedStyle(a).overflowX !== 'visible') return true
      }
      return false
    }
    const all = [...document.body.querySelectorAll<HTMLElement>('*')]
    const wide = all
      .filter((el) => el.getBoundingClientRect().right > innerWidth + 0.5 && !clipped(el))
      .slice(0, 3)
      .map(name)
    // Inside the boxes that scroll: what runs past a box that isn't meant to scroll sideways.
    const offstage = (el: Element) => el.closest('.sr-only') !== null
    const inside = all
      .filter((box) => {
        if (offstage(box) || box.matches('input, textarea, select')) return false
        const st = getComputedStyle(box)
        if (st.overflowX !== 'auto' && st.overflowX !== 'scroll') return false
        if (st.overscrollBehaviorX !== st.overscrollBehaviorY) return false
        return box.scrollWidth - box.clientWidth > 1
      })
      .slice(0, 3)
      .map((box) => {
        const edge = box.getBoundingClientRect().left + box.clientLeft + box.clientWidth
        const past = [...box.querySelectorAll('*')]
          .filter((el) => !offstage(el))
          .map((el) => [el, el.getBoundingClientRect().right - edge] as const)
          .filter(([, by]) => by > 0.5)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([el, by]) => `${name(el)} +${Math.round(by)}px`)
        return `${name(box)} scrolls ${box.scrollWidth - box.clientWidth}px sideways (${past.join(', ')})`
      })
    return { scrollWidth: document.documentElement.scrollWidth, innerWidth, wide, inside }
  }, viewport)
  expect(
    size.scrollWidth,
    `page is ${size.scrollWidth}px wide in a ${size.innerWidth}px viewport (${size.wide.join(', ')})`,
  ).toBeLessThanOrEqual(size.innerWidth)
  expect(size.inside, 'a box that scrolls up and down also scrolls sideways').toEqual([])
}

/**
 * What runs past the sides of a box's content (W5, F2: the plan's table ran past its tile on a
 * phone): each element `what` picks inside `box` whose left or right edge is outside the box's
 * content box, with how far, in px. Anything in `.sr-only` is left out, and so is what scrolls or
 * is clipped inside a box of its own within `box`. Empty when everything fits.
 */
export function overflowInside(box: Locator, what = '*'): Promise<string[]> {
  return box.evaluate((b, what) => {
    const r = b.getBoundingClientRect()
    const st = getComputedStyle(b)
    const left = r.left + b.clientLeft + parseFloat(st.paddingLeft)
    const right = r.left + b.clientLeft + b.clientWidth - parseFloat(st.paddingRight)
    const contained = (el: Element) => {
      for (let a = el.parentElement; a && a !== b; a = a.parentElement) {
        if (getComputedStyle(a).overflowX !== 'visible') return true
      }
      return false
    }
    return [...b.querySelectorAll(what)]
      .filter((el) => el.closest('.sr-only') === null && !contained(el))
      .flatMap((el) => {
        const e = el.getBoundingClientRect()
        if (e.width === 0 && e.height === 0) return []
        const by = Math.max(e.right - right, left - e.left)
        if (by <= 0.5) return []
        const slot = el.getAttribute('data-slot') ?? el.getAttribute('data-testid') ?? ''
        return [`${el.tagName.toLowerCase()}${slot ? `[${slot}]` : ''} +${Math.round(by)}px`]
      })
  }, what)
}

/**
 * A control's drawn height and its touch area's (K349): the touch area is the run of points down
 * the control's middle (x) where a press lands on the control (`elementFromPoint` finds it or
 * something in it), its `::before` strips included; scanned in half pixels from 12px above it to
 * 12px below. The control is scrolled into view first.
 */
export async function touchArea(control: Locator): Promise<{ drawn: number; touch: number }> {
  await control.scrollIntoViewIfNeeded()
  return control.evaluate((c) => {
    const r = c.getBoundingClientRect()
    const x = r.left + r.width / 2
    let top = Infinity
    let bottom = -Infinity
    for (let y = r.top - 12; y <= r.bottom + 12; y += 0.5) {
      const hit = document.elementFromPoint(x, y)
      if (hit && (hit === c || c.contains(hit))) {
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    }
    return { drawn: r.height, touch: bottom - top + 0.5 }
  })
}

/**
 * A grid's row pitch: from each row's top to the next's, in px, rows and group headings alike
 * (K281, K284). Folded, a row's top is its name line's.
 */
export function rowPitch(grid: Locator): Promise<number[]> {
  return grid.evaluate((g) => {
    const tops = [...g.querySelectorAll('tr[data-row-kind]')].map(
      (r) => r.querySelector('th, td')!.getBoundingClientRect().top,
    )
    return tops.slice(1).map((t, i) => t - tops[i]!)
  })
}

/**
 * Where a tracker's rows stand in the window (K284): the first row's top, and how many rows are
 * wholly in view. `id` is the tracker's; its screen, not a wrap copy (K92).
 */
export function rowsOnScreen(page: Page, id: string): Promise<{ top: number; whole: number }> {
  return page.evaluate((id) => {
    const screen = document.querySelector(`[aria-labelledby="tracker-${id}-heading"]`)!
    const rows = [...screen.querySelectorAll('[role="grid"] tr[data-row-kind]')].map((r) => {
      const cells = [...r.querySelectorAll('th, td')].map((c) => c.getBoundingClientRect())
      return {
        top: Math.min(...cells.map((c) => c.top)),
        bottom: Math.max(...cells.map((c) => c.bottom)),
      }
    })
    return {
      top: rows[0]!.top,
      whole: rows.filter((r) => r.top >= 0 && r.bottom <= window.innerHeight + 0.5).length,
    }
  }, id)
}

/** The visitor demo's made-up account name, which the app never shows. */
export const DEMO_GUEST = 'guest-e2edemo00000001'

/**
 * Opens the sign-in screen of a planner that runs the visitor demo, with the API mocked:
 * `POST /auth/guest` signs in as a new demo account (the week above, deleted 24 hours from
 * `TODAY`), `POST /auth/keep` keeps it under the email sent, and the week's reads and writes work
 * for whoever is signed in. With `ended`, the browser remembers a demo whose account the server
 * has since deleted, so the sign-in card says the demo ended.
 */
export async function openDemo(
  page: Page,
  { theme = 'light', ended = false }: { theme?: Theme; ended?: boolean } = {},
): Promise<{ calls: string[] }> {
  await page.clock.setFixedTime(TODAY)
  const s = state()
  const until = Math.floor(TODAY.getTime() / 1000) + 24 * 3600
  let signedIn: string | null = null
  const calls: string[] = []
  await page.route('**/api/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname.replace(/^\/api/, '')
    calls.push(`${req.method()} ${path}`)
    const account = () =>
      signedIn === DEMO_GUEST ? { username: DEMO_GUEST, guest: { until } } : { username: signedIn }
    if (path === '/auth/options') return route.fulfill({ json: { mail: false, demo: true } })
    if (req.method() === 'POST' && path === '/auth/guest') {
      signedIn = DEMO_GUEST
      return route.fulfill({ status: 201, json: account() })
    }
    if (req.method() === 'POST' && path === '/auth/logout') {
      signedIn = null
      return route.fulfill({ status: 204 })
    }
    if (signedIn === null) return route.fulfill({ status: 401, json: { error: 'auth' } })
    if (req.method() === 'GET' && path === '/auth/me') return route.fulfill({ json: account() })
    if (req.method() === 'POST' && path === '/auth/keep') {
      signedIn = String((req.postDataJSON() as { email: string }).email).toLowerCase()
      return route.fulfill({ json: account() })
    }
    if (req.method() === 'GET' && path === '/state') return route.fulfill({ json: stateReply(s) })
    let body: unknown = null
    try {
      body = req.postDataJSON()
    } catch {
      // Not JSON: no tracker write.
    }
    const kept = trackerReply(s, req.method(), path, body)
    if (kept) return route.fulfill({ json: kept })
    if (req.method() === 'PUT') return route.fulfill({ json: { rev: 1 } })
    return route.fulfill({ json: {} })
  })
  await page.addInitScript(
    ([theme, ended, guest, until, cache]) => {
      if (sessionStorage.getItem('e2e-seeded')) return
      sessionStorage.setItem('e2e-seeded', '1')
      localStorage.setItem('tracker-settings-v1', JSON.stringify({ theme }))
      if (!ended) return
      localStorage.setItem('tracker-session-v1', JSON.stringify({ user: guest, guestUntil: until }))
      localStorage.setItem(`tracker-cache-v8:${guest}`, JSON.stringify(cache))
    },
    [theme, ended, DEMO_GUEST, until, cacheOf(s)] as const,
  )
  await page.goto('/')
  await page.waitForSelector('form')
  await settle(page)
  return { calls }
}

// -- a plain tracker's work (K289, K291) --

/** Push Ups on Strength, 3 × 15 three times a week (K289's e2e). */
export const PLAIN_PUSH_UPS = { id: 'pux', name: 'Push Ups', sets: 3, reps: 15, target: 3 }

/** Eight Mondays to this one, Mon 19 Oct 2026 (the e2e's today is Wed 21 Oct). */
const WORK_MONDAYS = [
  '2026-08-31',
  '2026-09-07',
  '2026-09-14',
  '2026-09-21',
  '2026-09-28',
  '2026-10-05',
  '2026-10-12',
  '2026-10-19',
]
const workSeries = (planned: number[], done: number[]) =>
  WORK_MONDAYS.map((monday, i) => ({
    monday,
    programmeWeeks: [],
    planned: planned[i]!,
    done: done[i]!,
  }))

/**
 * The Strength tracker's work as `GET /api/trackers/exercise/work` sends it (K289, spec §7), shaped
 * as W7's Push Ups example: last week 108 of 108 reps, this week 105 of 127.
 */
export const PLAIN_WORK = {
  total: {
    unit: 'reps',
    leftOut: ['Back extensions', 'Plank', 'Park run'],
    weeks: workSeries(
      [180, 180, 180, 180, 180, 180, 216, 235],
      [180, 144, 180, 180, 180, 180, 216, 141],
    ),
  },
  activities: [
    {
      key: 'pux',
      name: 'Push Ups',
      measure: 'reps',
      unit: 'reps',
      weeks: workSeries(
        [108, 108, 108, 108, 108, 108, 108, 127],
        [108, 72, 108, 108, 108, 108, 108, 105],
      ),
    },
    {
      key: 'pu',
      name: 'Push-ups',
      measure: 'reps',
      unit: 'reps',
      weeks: workSeries([72, 72, 72, 72, 72, 72, 108, 108], [72, 72, 72, 72, 72, 72, 108, 36]),
    },
    {
      key: 'be',
      name: 'Back extensions',
      measure: 'seconds',
      unit: 's',
      weeks: workSeries([90, 90, 90, 90, 90, 90, 90, 90], [90, 60, 90, 90, 90, 90, 90, 30]),
    },
    {
      key: 'plx',
      name: 'Plank',
      measure: 'seconds',
      unit: 's',
      weeks: workSeries(
        [135, 135, 135, 135, 135, 135, 135, 135],
        [135, 90, 135, 135, 135, 135, 135, 45],
      ),
    },
  ],
}

/** Serves the Strength tracker's work (`PLAIN_WORK`), keeping each request's path and query. */
export async function servePlainWork(page: Page): Promise<string[]> {
  const asked: string[] = []
  await page.route('**/api/trackers/exercise/work**', (route) => {
    const url = new URL(route.request().url())
    asked.push(`${url.pathname}${url.search}`)
    return route.fulfill({ json: PLAIN_WORK })
  })
  return asked
}

/**
 * The iPhone's keyboard as the page sees it (K355): Playwright shows no keyboard, and a smaller
 * window isn't one, since it shrinks the layout viewport too. On iOS the layout viewport keeps its
 * height under the keyboard, and only `visualViewport` changes: shorter by the keyboard, and
 * panned down by Safari as it brings the field into view. So the page gets a `visualViewport` of
 * its own before it loads, the real one's until `keyboard` says otherwise.
 */
export async function fakeKeyboard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const real = window.visualViewport!
    const fake = new EventTarget()
    let up: { height: number; offsetTop: number } | null = null
    for (const key of [
      'width',
      'height',
      'offsetLeft',
      'offsetTop',
      'pageLeft',
      'pageTop',
      'scale',
    ] as const) {
      Object.defineProperty(fake, key, {
        get: () => (up && key in up ? up[key as keyof typeof up] : real[key]),
      })
    }
    Object.defineProperty(window, 'visualViewport', { get: () => fake, configurable: true })
    ;(window as unknown as { keyboardUp: (h: number, top: number) => void }).keyboardUp = (
      height,
      offsetTop,
    ) => {
      up = { height, offsetTop }
      fake.dispatchEvent(new Event('resize'))
      fake.dispatchEvent(new Event('scroll'))
    }
  })
}

/** A 336px keyboard (an iPhone 14's, with its bar), the part that shows panned `pan` px down;
 * `down` puts it away. The part that shows, from the layout viewport's top. */
export async function keyboard(
  page: Page,
  pan: number | 'down',
): Promise<{ top: number; bottom: number }> {
  const screen = page.viewportSize()!.height
  const [height, top] = pan === 'down' ? [screen, 0] : [screen - 336, pan]
  await page.evaluate(
    ([h, t]) =>
      (window as unknown as { keyboardUp: (h: number, t: number) => void }).keyboardUp(h!, t!),
    [height, top],
  )
  await settle(page)
  return { top, bottom: top + height }
}

/**
 * Waits for the sidebar (K369) to be open and still: it slides in over 240ms, and a press or a tap
 * by its box before then lands where the item is going to be, and Reka listens for a press
 * outside it only once it has opened.
 */
export async function sidebarSettled(page: Page): Promise<void> {
  const side = page.locator('[data-slot="sidebar"]')
  await side.waitFor()
  await side.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)))
}

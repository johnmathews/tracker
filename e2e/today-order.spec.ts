// The Today screen with an order of the programmes (docs/specs/2027-01-01-programme-order.md §5, §6; K517, K518),
// on John's Friday, 1 January 2027: the lists of mockup 270101-programme-order, the borders in his
// week, and their contrast, which axe can't measure on an SVG's stroke.
import { expect, test, type Page } from '@playwright/test'
import {
  THEMES,
  expectNoAxeViolations,
  expectNoSidewaysScroll,
  openApp,
  settle,
  toTracker,
  type MockState,
  type Theme,
} from './support'

const WEEK = '2026-12-28'
const FRIDAY = new Date('2027-01-01T12:00:00')
const MONDAY = new Date('2027-01-04T12:00:00')

/** Kettlebells has the first tracker's id, which `openApp` waits for. */
const K = 'exercise'
const TRACKERS = [
  [K, 'Kettlebells', 'strength', 'teal'],
  ['h', 'Heavy Clubs: two-hand basics', 'strength', 'violet'],
  ['b', 'Bodyweight', 'strength', 'blue'],
  ['e', 'Eating & Drinking', 'food', 'pink'],
] as const
/** Each activity: its id, name, sets, reps, weight and the sets done from Monday. */
const ACTIVITIES: Record<string, [string, string, number, number, number, number[]][]> = {
  [K]: [
    ['swing', 'Single-arm swings', 5, 5, 12, [0, 5]],
    ['clean', 'Clean and press', 5, 5, 12, [0, 5]],
    ['getup', 'Turkish get-up', 3, 1, 12, []],
    ['squat', 'Step-back squat', 3, 5, 12, [0, 3]],
  ],
  h: [
    ['in', 'Two-hand inside circle', 5, 5, 5, [0, 0, 0, 5]],
    ['out', 'Two-hand outside circle', 5, 5, 5, [0, 0, 0, 5]],
    ['cast', 'Two-hand shield cast', 5, 5, 5, [0, 0, 0, 5]],
  ],
  b: [
    ['push', 'Push-ups', 2, 15, 0, [0, 2, 2, 2]],
    ['hang', 'Hangs', 2, 5, 0, [0, 0, 2, 2]],
    ['back', 'Back extensions', 2, 5, 0, [0, 0, 0, 2]],
    ['fold', 'Forward fold', 1, 5, 0, [0, 0, 1]],
    ['shin', 'Shin box get-ups', 2, 5, 0, []],
    ['deck', 'Deck squats', 3, 5, 0, []],
  ],
}
const session = (tracker: string, ...items: string[]) => ({ tracker, items })
const FIRST = session(K, 'swing', 'clean', 'getup')
const SECOND = session(K, 'swing', 'clean', 'squat')
const CLUBS = session('h', 'in', 'out', 'cast')
const BODY = session('b', 'push', 'hang', 'back', 'fold', 'shin', 'deck')
const REST = { tracker: null, items: [], runs: false }
const miss = (tracker: string, item: string, date: string) => ({ tracker, item, date })
const MISSED = [
  miss(K, 'getup', '2026-12-29'),
  miss('b', 'shin', '2026-12-31'),
  miss('b', 'deck', '2026-12-31'),
]
/** The order as the API sends it on the Friday. */
function order(missed = MISSED) {
  return {
    rev: 'o1',
    today: '2027-01-01',
    from: WEEK,
    rows: [SECOND, CLUBS, BODY, REST, FIRST, CLUBS, BODY].map((place, i) => ({
      runs: true,
      ...place,
      date: `2027-01-0${i + 1}`,
      done: null,
    })),
    goals: { [K]: 2, h: 2, b: 2 },
    sessions: {},
    members: [
      {
        from: WEEK,
        items: { [K]: ['swing', 'clean', 'getup', 'squat'], h: CLUBS.items, b: BODY.items },
      },
    ],
    days: {
      '2026-12-28': FIRST,
      '2026-12-29': FIRST,
      '2026-12-30': CLUBS,
      '2026-12-31': CLUBS,
      '2027-01-01': SECOND,
      '2027-01-02': CLUBS,
      '2027-01-04': FIRST,
      '2027-01-05': CLUBS,
      '2027-01-06': BODY,
    },
    lists: {
      // The squat was done on Tuesday.
      today: session(K, 'swing', 'clean'),
      tomorrow: CLUBS,
      restToday: false,
      restTomorrow: false,
      missed,
    },
  }
}

function friday(s: MockState, missed = MISSED): void {
  s.trackers = TRACKERS.map(([id, name, kind, colour], position) => ({
    id,
    name,
    kind,
    colour,
    position,
    rev: 1,
    dailyTarget: 2,
    startWeek: null,
    endWeek: null,
  }))
  const sections = s as unknown as Record<string, object>
  const empty = { details: {}, revs: {}, detailRevs: {} }
  const seven = (sets: number[]) => Array.from({ length: 7 }, (_, i) => sets[i] ?? 0)
  for (const [id, activities] of Object.entries(ACTIVITIES))
    sections[id] = {
      ...empty,
      plans: {
        [WEEK]: activities.map(([item, name, sets, reps, weight]) => ({
          id: item,
          name,
          sets,
          reps,
          target: 2,
          ...(weight
            ? {
                weight,
                perSide: true,
              }
            : {}),
        })),
      },
      log: {
        [WEEK]: Object.fromEntries(
          activities.map(([item, , sets, , , done]) => [
            item,
            seven(done).map((n) => (n ? (n >= sets ? 'great-solid' : 'partial-solid') : null)),
          ]),
        ),
      },
      counts: {
        [WEEK]: Object.fromEntries(activities.map(([item, , , , , done]) => [item, seven(done)])),
      },
    }
  const foods = [
    ['water', 'Water', 6, 'cups'],
    ['fruit', 'Fruit', 2, 'fruits'],
    ['veg', 'Vegetables', 3, 'portions'],
  ] as const
  const every = (n: number) => [n, n, n, n, 0, 0, 0]
  sections.e = {
    ...empty,
    plans: {
      [WEEK]: foods.map(([id, name, perDay, unit]) => ({
        id,
        name,
        target: 4,
        perDay,
        unit,
        measure: 'count',
      })),
    },
    // Each goal of four days is met, and they are for every day.
    log: {
      [WEEK]: Object.fromEntries(
        foods.map(([id]) => [id, every(1).map((n) => (n ? 'great-solid' : null))]),
      ),
    },
    counts: { [WEEK]: Object.fromEntries(foods.map(([id, , perDay]) => [id, every(perDay)])) },
  }
  s.order = order(missed)
}

/** The app on that Friday, or another day: `openApp` fixes the clock in October. */
async function open(
  page: Page,
  { theme, missed, on = FRIDAY }: { theme?: Theme; missed?: typeof MISSED; on?: Date } = {},
): Promise<void> {
  await openApp(page, { today: true, theme, seed: (s) => friday(s, missed) })
  await page.clock.setFixedTime(on)
  await page.reload()
  await settle(page)
  await expect(list(page, 'today-planned').getByTestId('today-row').first()).toBeVisible()
}

const list = (page: Page, id: 'today-planned' | 'today-next') => page.getByTestId(id)
const heading = (page: Page) => list(page, 'today-next').getByRole('heading', { level: 3 })
/** A list's rows: the tracker, the activity, and the day it was planned for when it was missed. */
const rows = (page: Page, id: 'today-planned' | 'today-next') =>
  list(page, id)
    .getByTestId('today-tile')
    .evaluateAll((tiles) =>
      tiles.flatMap((tile) =>
        [...tile.querySelectorAll('[data-testid="today-row"]')].map((row) =>
          [
            tile.querySelector('h4'),
            row.querySelector('[data-testid="today-name"]'),
            row.querySelector('[data-testid="today-missed"]'),
          ]
            .flatMap((el) => (el ? [el.textContent.trim()] : []))
            .join(', '),
        ),
      ),
    )
const mark = (page: Page, name: string) =>
  page
    .getByTestId('today-screen')
    .getByRole('button', { name: new RegExp(`^${name}, Friday 1 January`) })

const FOR_TODAY = [
  'Kettlebells, Single-arm swings',
  'Kettlebells, Clean and press',
  'Eating & Drinking, Water',
  'Eating & Drinking, Fruit',
  'Eating & Drinking, Vegetables',
]
const WERE_MISSED = [
  'Kettlebells, Turkish get-up, Planned for Tue',
  'Bodyweight, Shin box get-ups, Planned for Thu',
  'Bodyweight, Deck squats, Planned for Thu',
]
const TOMORROW = ['inside circle', 'outside circle', 'shield cast'].map(
  (name) => `Heavy Clubs: two-hand basics, Two-hand ${name}`,
)

/** An opaque `rgb(r, g, b)` colour's relative luminance (WCAG 2.2). */
function luminance(colour: string): number {
  const [r, g, b] = colour
    .match(/[\d.]+/g)!
    .slice(0, 3)
    .map((c) => Number(c) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light! + 0.05) / (dark! + 0.05)
}

for (const [size, viewport] of [
  ['a laptop', { width: 1440, height: 900 }],
  ['a phone', { width: 375, height: 812 }],
] as const) {
  test.describe(`John’s Friday, on ${size}`, () => {
    test.use({ viewport })

    test('the lists are the mockup’s, and marking a row moves none', async ({ page }) => {
      await open(page)
      expect(await rows(page, 'today-planned')).toEqual(FOR_TODAY)
      await expect(heading(page)).toHaveText('Missed in the last 7 days')
      expect(await rows(page, 'today-next')).toEqual(WERE_MISSED)
      await expectNoSidewaysScroll(page)
      for (const name of ['Single-arm swings', 'Fruit', 'Turkish get-up', 'Deck squats']) {
        const put = page.waitForResponse((r) => r.url().includes('/ticks/'))
        await mark(page, name).click()
        await put
        await expect(mark(page, name)).toHaveAttribute('aria-pressed', 'true')
      }
      expect(await rows(page, 'today-planned')).toEqual(FOR_TODAY)
      expect(await rows(page, 'today-next')).toEqual(WERE_MISSED)
      // The same after a reload, which reads the state again.
      await page.reload()
      await settle(page)
      expect(await rows(page, 'today-planned')).toEqual(FOR_TODAY)
      expect(await rows(page, 'today-next')).toEqual(WERE_MISSED)
    })

    test('with nothing missed it is tomorrow’s session', async ({ page }) => {
      await open(page, { missed: [] })
      await expect(heading(page)).toHaveText('Tomorrow')
      expect(await rows(page, 'today-next')).toEqual(TOMORROW)
      await mark(page, 'Two-hand inside circle').click()
      expect(await rows(page, 'today-next')).toEqual(TOMORROW)
      await expectNoSidewaysScroll(page)
    })

    for (const theme of THEMES) {
      test(`planned borders are 3:1 on the page and on a tile, and axe passes, ${theme}`, async ({
        page,
      }) => {
        await open(page, { theme })
        const phone = viewport.width < 760
        const drawn = (el: SVGElement | HTMLElement) => {
          const s = getComputedStyle(el)
          return { stroke: s.stroke, width: s.strokeWidth }
        }
        const outline = '[data-slot="day-mark-outline"]'
        await mark(page, 'Clean and press').click()
        await page.mouse.move(0, 0)
        await settle(page)
        const tile = await list(page, 'today-planned')
          .getByTestId('today-tile')
          .first()
          .evaluate((el) => getComputedStyle(el).backgroundColor)
        for (const name of ['Single-arm swings', 'Clean and press']) {
          const border = await mark(page, name).locator(outline).evaluate(drawn)
          expect(border.width).toBe(phone ? '3.25px' : '1.75px')
          expect(contrast(border.stroke, tile), name).toBeGreaterThanOrEqual(3)
        }
        // A missed row isn't planned today.
        const plain = await mark(page, 'Turkish get-up').locator(outline).evaluate(drawn)
        expect(plain.width).toBe('1.75px')
        await expectNoAxeViolations(page)

        // In the week: each day the order had it, past and marked too.
        await toTracker(page, K)
        const canvas = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
        const swings = page
          .getByTestId('exercise-grid')
          .first()
          .locator('button[aria-label^="Single-arm swings,"]')
        const planned = swings.filter({ has: page.locator('[data-recommended]') })
        const names = await planned.evaluateAll((all) =>
          all.map((b) => b.getAttribute('aria-label')!.split(', ')[1]),
        )
        expect(names).toEqual(['Monday 28 December', 'Tuesday 29 December', 'Friday 1 January'])
        for (const border of await planned
          .locator(outline)
          .evaluateAll((all) =>
            all.map((el) => [getComputedStyle(el).stroke, getComputedStyle(el).strokeWidth]),
          )) {
          expect(border[1]).toBe(phone ? '3.25px' : '1.75px')
          expect(contrast(border[0]!, canvas)).toBeGreaterThanOrEqual(3)
        }
        await expectNoSidewaysScroll(page)
      })
    }
  })
}

test('on Monday it still has what was missed on Saturday, and offline it has Monday’s session', async ({
  page,
}) => {
  // The order is Friday's, as on a device that hasn't read it since.
  const saturday = miss('b', 'deck', '2027-01-02')
  await open(page, { missed: [saturday], on: MONDAY })
  expect(await rows(page, 'today-planned')).toEqual([
    'Kettlebells, Single-arm swings',
    'Kettlebells, Clean and press',
    'Kettlebells, Turkish get-up',
    ...FOR_TODAY.slice(2),
  ])
  await expect(heading(page)).toHaveText('Missed in the last 7 days')
  expect(await rows(page, 'today-next')).toEqual(['Bodyweight, Deck squats, Planned for Sat'])
})

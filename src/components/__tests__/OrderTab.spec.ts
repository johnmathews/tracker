/**
 * The Order tab (docs/specs/2027-01-01-programme-order.md §4, OrderList card), on John's Friday.
 * jsdom has no layout, so each row's box is given here: 80px each, one under the other.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import OrderTab from '@/components/programmes/OrderTab.vue'
import { usePlannerStore } from '@/stores/planner'
import { useSessionStore } from '@/stores/session'
import { useSyncStore } from '@/stores/sync'
import type { ProgrammeOrder } from '@/lib/programmeOrder'
import { FakeApi } from '@/lib/__tests__/fakeApi'
import { fridayOrder } from '@/lib/__tests__/orderCase'
import { USER } from '@/lib/__tests__/signedIn'
import { withProgrammes, type Call, type Route } from './programmesApi'

const ROW = 80
const WEEK = '2026-12-28'
const RUN = {
  programmeId: 'p1',
  name: 'Kettlebells',
  status: 'running',
  week: 1,
  weeks: 8,
  start: WEEK,
  end: '2027-02-21',
  pausedUntil: null,
  pausedSince: null,
  pauseReason: null,
  rev: 'r1',
}
const PROGRAMMES = {
  k: {
    name: 'Kettlebells',
    colour: 'teal',
    items: { swing: 'Swings', clean: 'Clean and press', getup: 'Get-up', squat: 'Squat' },
  },
  h: {
    name: 'Heavy Clubs',
    colour: 'violet',
    items: { in: 'Inside circle', out: 'Outside circle', cast: 'Shield cast' },
  },
  b: {
    name: 'Bodyweight',
    colour: 'blue',
    items: {
      push: 'Push-ups',
      hang: 'Hangs',
      back: 'Back extensions',
      fold: 'Forward folds',
      shin: 'Shin box',
      deck: 'Deck squats',
    },
  },
} as const
const RUNS = { k: RUN, h: { ...RUN, name: 'Heavy Clubs' }, b: { ...RUN, name: 'Bodyweight' } }
/** The offer's places run from Monday; its rows from today. */
const OFFER = {
  places: ['k', 'h', 'b', 'k', 'h', 'b', null],
  rows: fridayOrder().rows,
  goals: { k: 2, h: 2, b: 2 },
}

let wrapper: VueWrapper
let api: FakeApi
let calls: Call[]
let routes: Record<string, Route>
let extra: { today?: string; runs: Record<string, unknown>; order?: unknown; orderOffer?: unknown }

/** An order with these places, from today, as the server answers a save. */
function orderOf(places: (string | null)[], rev: string): ProgrammeOrder {
  const rows = places.map((tracker, i) => ({
    tracker,
    items: tracker ? Object.keys(PROGRAMMES[tracker as 'k'].items) : [],
    runs: tracker !== null,
    date: `2027-01-0${i + 1}`,
    done: null,
  }))
  return { ...fridayOrder(), rev, rows }
}

/** A server that saves what it is sent, on the order it has. */
function saves(): void {
  let n = 1
  routes['PUT /order'] = (body) => {
    const { places, rev } = body as { places: (string | null)[]; rev: string | null }
    const now = extra.order as ProgrammeOrder | undefined
    if (rev !== (now?.rev ?? null))
      return { status: 409, body: { error: 'conflict', order: now ?? null } }
    extra.order = orderOf(places, `o${++n}`)
    // A first order's places are from Monday, and its rows from today: the offer's.
    if (rev === null) extra.order = { ...(extra.order as ProgrammeOrder), rows: OFFER.rows }
    extra.orderOffer = undefined
    return { body: { order: extra.order } }
  }
}
/** Holds the next save's answer until what it returns is called. */
function hold(): () => void {
  const answer = routes['PUT /order'] as (body: unknown) => { body: unknown }
  let go = () => {}
  const wait = new Promise<void>((resolve) => (go = resolve))
  routes['PUT /order'] = async (body) => {
    await wait
    return answer(body)
  }
  return go
}

async function open(state: Partial<typeof extra> = { order: fridayOrder() }): Promise<void> {
  ;({ calls, routes, extra } = withProgrammes(
    api,
    {},
    { today: '2027-01-01', runs: RUNS, ...state },
  ))
  saves()
  useSyncStore().start(USER, () => {})
  useSessionStore().user = { username: USER } as never
  await flushPromises()
  wrapper = mount(OrderTab, { attachTo: document.body })
  await flushPromises()
}

const tab = () => wrapper.get('[data-testid="programmes-order"]')
const rows = () => wrapper.findAll('[data-testid="order-row"]')
const names = () => rows().map((r) => r.get('[data-slot="order-name"]').text())
const texts = (id: string) => wrapper.findAll(`[data-testid="${id}"]`).map((e) => e.text())
const grips = () => wrapper.findAll<HTMLButtonElement>('[data-slot="row-grip"]')
const picks = () => wrapper.findAll<HTMLSelectElement>('[data-testid="order-pick"]')
const said = () => wrapper.get('[data-testid="order-said"]').text()
const sent = () => calls.filter((c) => c.path === '/order').map((c) => c.body)
const USUAL = [
  'Kettlebells',
  'Heavy Clubs',
  'Bodyweight',
  'Rest',
  'Kettlebells',
  'Heavy Clubs',
  'Bodyweight',
]
const SWAPPED = ['Heavy Clubs', 'Kettlebells', ...USUAL.slice(2)]

async function press(at: number, key: string): Promise<void> {
  await grips()[at]!.trigger('keydown', { key })
  await flushPromises()
}
function pointer(type: string, y: number): void {
  window.dispatchEvent(new MouseEvent(type, { clientY: y }) as PointerEvent)
}
async function drag(at: number, by: number): Promise<void> {
  const y = at * ROW + ROW / 2
  grips()[at]!.element.dispatchEvent(
    new MouseEvent('pointerdown', { clientY: y, bubbles: true, cancelable: true }),
  )
  pointer('pointermove', y + by)
  await flushPromises()
}
async function drop(): Promise<void> {
  pointer('pointerup', 0)
  await flushPromises()
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 1, 9) })
  localStorage.clear()
  setActivePinia(createPinia())
  api = new FakeApi()
  api.addUser(USER)
  api.signedIn = USER
  const account = api.accounts.get(USER)!
  Object.entries(PROGRAMMES).forEach(([id, { name, colour, items }], i) => {
    account.trackers.push({
      id,
      name,
      colour,
      kind: 'strength',
      position: 3 + i,
      dailyTarget: 2,
      startWeek: WEEK,
      endWeek: '2027-02-22',
      rev: 1,
    })
    account.plans[id] = {
      [WEEK]: {
        items: Object.entries(items).map(([item, name]) => ({
          id: item,
          name,
          sets: 3,
          reps: 5,
          target: 2,
        })),
        rev: 1,
      },
    }
  })
  vi.stubGlobal('fetch', api.fetch)
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const top = Math.max(0, [...document.querySelectorAll('[data-arrange-row]')].indexOf(this))
    return { top: top * ROW, bottom: (top + 1) * ROW, height: ROW } as DOMRect
  })
})
afterEach(() => {
  wrapper?.unmount()
  useSyncStore().stop()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the order', () => {
  it('has seven places from today’s, each with its programme, its activities and its day', async () => {
    await open()
    expect(names()).toEqual(USUAL)
    expect(texts('order-activities')).toEqual([
      'Swings, Clean and press, Squat',
      'Inside circle, Outside circle, Shield cast',
      'Push-ups, Hangs and 4 more',
      '',
      'Swings, Clean and press, Get-up',
      'Inside circle, Outside circle, Shield cast',
      'Push-ups, Hangs and 4 more',
    ])
    expect(texts('order-when')).toEqual([
      'Today',
      'Tomorrow',
      'Done Thu 31 Dec',
      'Sun 3 Jan',
      'Mon 4 Jan',
      'Tue 5 Jan',
      'Wed 6 Jan',
    ])
    expect(rows()[0]!.get('[data-slot="order-name"]').attributes('style')).toContain(
      'var(--tracker-teal)',
    )
    expect(rows()[3]!.get('[data-slot="order-name"]').attributes('style')).toBeUndefined()
    expect(grips()[3]!.attributes('aria-label')).toBe('Move Rest')
    expect(texts('order-note')).toEqual([])
  })

  it('says a programme with nothing to do on its day rests', async () => {
    const order = fridayOrder()
    order.rows[1] = { ...order.rows[1]!, items: [], runs: false }
    await open({ order })
    expect(texts('order-activities')[1]).toBe('Rest day')
  })

  it('says it couldn’t be read only once the server has answered without one', async () => {
    await open({})
    expect(texts('order-message')).toEqual(['The order couldn’t be read. Try again in a while.'])
    // Started from a copy kept by a version without the order.
    useSyncStore().fresh = false
    await flushPromises()
    expect(texts('order-message')).toEqual([])
  })

  it('doesn’t call yesterday’s place today on a device offline past midnight', async () => {
    await open()
    usePlannerStore().now = new Date(2027, 0, 2, 9)
    await flushPromises()
    expect(texts('order-when').slice(0, 2)).toEqual(['Fri 1 Jan', 'Today'])
  })
})

describe('moving a place', () => {
  it('saves a drag once, as the seven places from today’s, and shows it before the answer', async () => {
    await open()
    const answer = hold()
    await drag(0, ROW)
    expect(rows()[0]!.attributes('data-held')).toBe('')
    expect(sent()).toEqual([])
    await drop()
    expect(names()).toEqual(SWAPPED)
    expect(texts('order-when').slice(0, 2)).toEqual(['Today', 'Tomorrow'])
    expect(sent()).toEqual([{ places: ['h', 'k', 'b', null, 'k', 'h', 'b'], rev: 'o1' }])
    answer()
    await flushPromises()
    expect(names()).toEqual(SWAPPED)
    expect(sent()).toHaveLength(1)
  })

  it('saves a move by the keys once, as it is put down, with focus still on its grip', async () => {
    await open()
    grips()[0]!.element.focus()
    await press(0, ' ')
    expect(said()).toBe('Kettlebells picked up, 1 of 7. Up and Down move it.')
    await press(0, 'ArrowDown')
    await press(1, 'ArrowDown')
    await press(2, 'ArrowUp')
    expect(names()).toEqual(SWAPPED)
    expect(sent()).toEqual([])
    await press(1, ' ')
    expect(said()).toBe('Kettlebells put down.')
    expect(sent()).toEqual([{ places: ['h', 'k', 'b', null, 'k', 'h', 'b'], rev: 'o1' }])
    expect(document.activeElement).toBe(grips()[1]!.element)
  })

  it('saves nothing when Escape puts it back, or when nothing would change', async () => {
    await open()
    await press(0, ' ')
    await press(0, 'ArrowDown')
    await press(1, 'Escape')
    expect(names()).toEqual(USUAL)
    await press(0, ' ')
    await press(0, ' ')
    expect(sent()).toEqual([])
  })

  it('sends a move made while another is being saved after it, on the order it made', async () => {
    await open()
    const answer = hold()
    await drag(0, ROW)
    await drop()
    await drag(6, -ROW)
    await drop()
    expect(sent()).toHaveLength(1)
    const both = [...SWAPPED.slice(0, 5), 'Bodyweight', 'Heavy Clubs']
    expect(names()).toEqual(both)
    // The first one's answer isn't drawn over the second, still being saved.
    const second = hold()
    answer()
    await flushPromises()
    expect(sent()).toHaveLength(2)
    expect(names()).toEqual(both)
    second()
    await flushPromises()
    expect(sent()).toEqual([
      { places: ['h', 'k', 'b', null, 'k', 'h', 'b'], rev: 'o1' },
      { places: ['h', 'k', 'b', null, 'k', 'b', 'h'], rev: 'o2' },
    ])
    expect(names()).toEqual(both)
    expect(wrapper.find('[data-testid="order-message"]').exists()).toBe(false)
  })

  it('sends a place passed over where it was put, and draws today’s first', async () => {
    await open()
    hold()
    await drag(2, -2 * ROW)
    await drop()
    // The server passes its session over once more, so the next place is today’s.
    expect(sent()).toEqual([{ places: ['b', 'k', 'h', null, 'k', 'h', 'b'], rev: 'o1' }])
    expect(names().slice(0, 2)).toEqual(['Kettlebells', 'Heavy Clubs'])
    expect(texts('order-when')[0]).toBe('Today')
  })

  it('keeps a move to the first place of a session done today while another is made', async () => {
    const order = fridayOrder()
    order.rows[2] = { ...order.rows[2]!, done: '2027-01-01' }
    await open({ order })
    const answer = hold()
    await drag(2, -2 * ROW)
    await drop()
    const first = ['Bodyweight', 'Kettlebells', 'Heavy Clubs', ...USUAL.slice(3)]
    expect(names()).toEqual(first)
    await drag(6, -ROW)
    await drop()
    answer()
    await flushPromises()
    expect(sent()).toEqual([
      { places: ['b', 'k', 'h', null, 'k', 'h', 'b'], rev: 'o1' },
      { places: ['b', 'k', 'h', null, 'k', 'b', 'h'], rev: 'o2' },
    ])
  })

  it('draws a carried row in the place it says', async () => {
    await open()
    await press(2, ' ')
    await press(2, 'ArrowUp')
    await press(1, 'ArrowUp')
    expect(said()).toBe('Bodyweight, 1 of 7.')
    expect(names()[0]).toBe('Bodyweight')
    await press(0, 'ArrowDown')
    expect(said()).toBe('Bodyweight, 2 of 7.')
    expect(names()[1]).toBe('Bodyweight')
  })

  it('keeps focus in its place when another order comes in', async () => {
    await open()
    extra.order = orderOf(['b', 'b', 'k', 'k', 'h', 'h', null], 'o8')
    grips()[3]!.element.focus()
    await useSyncStore().refresh()
    await flushPromises()
    expect(document.activeElement).toBe(grips()[3]!.element)
    extra.order = orderOf(['h', 'b', 'k', 'k', 'h', 'b', null], 'o9')
    picks()[4]!.element.focus()
    await useSyncStore().refresh()
    await flushPromises()
    expect(document.activeElement).toBe(picks()[4]!.element)
  })

  it('doesn’t lift a row by a grip that is off', async () => {
    await open()
    grips()[0]!.element.disabled = true
    await drag(0, ROW)
    expect(wrapper.find('[data-held]').exists()).toBe(false)
    await drop()
    expect(sent()).toEqual([])
  })

  it('puts a carried row back when a newer order comes in under it', async () => {
    await open()
    await press(0, ' ')
    await press(0, 'ArrowDown')
    extra.order = orderOf(['b', 'b', 'k', 'k', 'h', 'h', null], 'o9')
    await useSyncStore().refresh()
    await flushPromises()
    expect(names()).toEqual([
      'Bodyweight',
      'Bodyweight',
      'Kettlebells',
      'Kettlebells',
      'Heavy Clubs',
      'Heavy Clubs',
      'Rest',
    ])
    expect(said()).toBe('Kettlebells put back.')
    expect(sent()).toEqual([])
  })
})

describe('picking for a place', () => {
  it('offers each programme that hasn’t ended, then Rest, and saves a pick once', async () => {
    await open({ order: fridayOrder(), runs: { ...RUNS, b: { ...RUNS.b, status: 'ended' } } })
    const pick = picks()[3]!
    expect(pick.attributes('aria-label')).toBe('Place 4')
    expect(pick.findAll('option').map((o) => o.text())).toEqual([
      'Kettlebells',
      'Heavy Clubs',
      'Rest',
    ])
    pick.element.focus()
    await pick.setValue('h')
    await flushPromises()
    expect(sent()).toEqual([{ places: ['k', 'h', 'b', 'h', 'k', 'h', 'b'], rev: 'o1' }])
    expect(names()[3]).toBe('Heavy Clubs')
    expect(document.activeElement).toBe(picks()[3]!.element)
  })

  it('keeps an ended programme as its own place’s choice until another is picked', async () => {
    await open({ order: fridayOrder(), runs: { ...RUNS, b: { ...RUNS.b, status: 'ended' } } })
    expect(picks()[2]!.element.selectedOptions[0]?.text).toBe('Bodyweight')
    await picks()[2]!.setValue('')
    await flushPromises()
    expect(sent()).toEqual([{ places: ['k', 'h', null, null, 'k', 'h', 'b'], rev: 'o1' }])
  })
})

describe('a save that doesn’t work', () => {
  it('goes back to the order the server has, and says why', async () => {
    await open()
    routes['PUT /order'] = { status: 500, body: {} }
    grips()[0]!.element.focus()
    await press(0, ' ')
    await press(0, 'ArrowDown')
    await press(1, ' ')
    expect(names()).toEqual(USUAL)
    const message = wrapper.get('[data-testid="order-message"]')
    expect(message.text()).toBe(
      'The server had a problem, so nothing changed. Try again in a while.',
    )
    expect(message.attributes('data-tone')).toBe('error')
    expect(document.activeElement).toBe(grips()[0]!.element)
    // The next one that works takes the message away.
    saves()
    await drag(0, ROW)
    await drop()
    expect(wrapper.find('[data-testid="order-message"]').exists()).toBe(false)
  })

  it('shows another device’s newer order, and says so', async () => {
    await open()
    const newer = orderOf(['b', 'h', 'k', null, 'b', 'h', 'k'], 'o9')
    extra.order = newer
    await drag(0, ROW)
    await drop()
    expect(sent()).toHaveLength(1)
    expect(names().slice(0, 3)).toEqual(['Bodyweight', 'Heavy Clubs', 'Kettlebells'])
    const message = wrapper.get('[data-testid="order-message"]')
    expect(message.text()).toBe('The order changed on another device. This is the newest one.')
    expect(message.attributes('data-tone')).toBe('info')
  })
})

describe('the lines under the list', () => {
  it('follow a change before the server answers', async () => {
    await open()
    hold()
    await picks()[1]!.setValue('')
    await flushPromises()
    expect(texts('order-note')).toEqual([
      'Heavy Clubs has one session here. Its goal is two a week.',
    ])
    await picks()[5]!.setValue('')
    await flushPromises()
    expect(texts('order-note')).toEqual(['Heavy Clubs isn’t in the order.'])
  })
})

describe('before there is an order', () => {
  it('shows the one offered, and Use this order starts it from Monday', async () => {
    await open({ orderOffer: OFFER })
    expect(names()).toEqual(USUAL)
    const use = wrapper.get<HTMLButtonElement>('[data-testid="order-use"]')
    expect(use.text()).toBe('Use this order')
    const answer = hold()
    await use.trigger('click')
    expect(use.attributes('aria-busy')).toBe('true')
    await use.trigger('click')
    answer()
    await flushPromises()
    expect(sent()).toEqual([{ places: OFFER.places, rev: null }])
    expect(wrapper.find('[data-testid="order-use"]').exists()).toBe(false)
    expect(grips()).toHaveLength(7)
    expect(document.activeElement).toBe(grips()[0]!.element)
  })

  const STARTS = { places: OFFER.places, rev: null }
  const RESTED = { places: ['k', null, 'b', null, 'k', 'h', 'b'], rev: 'o2' }

  it('has the grips and pickers at once: a first pick starts the offer, then changes it', async () => {
    await open({ orderOffer: OFFER })
    expect([grips().length, picks().length]).toEqual([7, 7])
    await picks()[1]!.setValue('')
    expect(names()[1]).toBe('Rest')
    await flushPromises()
    expect(sent()).toEqual([STARTS, RESTED])
    expect(names()[1]).toBe('Rest')
    expect(wrapper.find('[data-testid="order-use"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="order-message"]').exists()).toBe(false)
  })

  it('moves a place of the offer by the keys, and saves nothing until it is put down', async () => {
    await open({ orderOffer: OFFER })
    const key = (name: string) =>
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
      )
    grips()[0]!.element.focus()
    key(' ')
    key('ArrowDown')
    await flushPromises()
    expect(names().slice(0, 2)).toEqual(['Heavy Clubs', 'Kettlebells'])
    expect(sent()).toEqual([])
    key(' ')
    await flushPromises()
    expect(sent()).toEqual([STARTS, { places: ['h', 'k', 'b', null, 'k', 'h', 'b'], rev: 'o2' }])
  })

  it('goes back to the offer when a first change can’t be saved, and the next one starts it', async () => {
    await open({ orderOffer: OFFER })
    const save = routes['PUT /order']!
    routes['PUT /order'] = { status: 500, body: {} }
    await picks()[1]!.setValue('')
    await flushPromises()
    expect(names()).toEqual(USUAL)
    expect(sent()).toEqual([STARTS])
    expect(texts('order-message')[0]).toContain('nothing changed')
    routes['PUT /order'] = save
    await picks()[1]!.setValue('')
    await flushPromises()
    expect(sent()).toEqual([STARTS, STARTS, RESTED])
  })

  it('leaves the change out when the offer starts with other places than those shown', async () => {
    await open({ orderOffer: OFFER })
    routes['PUT /order'] = () => {
      extra.order = orderOf(['b', 'k', null, 'b', 'k', 'h', 'h'], 'o2')
      extra.orderOffer = undefined
      return { body: { order: extra.order } }
    }
    await picks()[1]!.setValue('')
    await flushPromises()
    expect(sent()).toEqual([STARTS])
    expect(names()[0]).toBe('Bodyweight')
    expect(texts('order-message')).toEqual(['The order has moved on. Make your change again.'])
  })

  it('says the order has started when only the change to it couldn’t be saved', async () => {
    await open({ orderOffer: OFFER })
    const save = routes['PUT /order'] as (body: unknown) => { body: unknown }
    routes['PUT /order'] = (body) =>
      (body as { rev: string | null }).rev === null ? save(body) : { status: 500, body: {} }
    await picks()[1]!.setValue('')
    await flushPromises()
    expect(sent()).toEqual([STARTS, RESTED])
    expect(names()).toEqual(USUAL)
    expect(wrapper.find('[data-testid="order-use"]').exists()).toBe(false)
    expect(texts('order-message')).toEqual([
      'The order has started, but your change wasn’t saved. Make it again.',
    ])
    // It is an order now: a second failure changed nothing.
    await picks()[1]!.setValue('')
    await flushPromises()
    expect(texts('order-message')[0]).toContain('nothing changed')
  })

  it('makes two quick changes to the offer one after the other', async () => {
    await open({ orderOffer: OFFER })
    const answer = hold()
    await picks()[1]!.setValue('')
    await picks()[2]!.setValue('')
    answer()
    await flushPromises()
    expect(sent()).toEqual([
      STARTS,
      RESTED,
      { places: ['k', null, null, null, 'k', 'h', 'b'], rev: 'o3' },
    ])
  })

  it('asks for no change again when Use this order starts other places than those shown', async () => {
    await open({ orderOffer: OFFER })
    routes['PUT /order'] = () => {
      extra.order = orderOf(['b', 'k', null, 'b', 'k', 'h', 'h'], 'o2')
      extra.orderOffer = undefined
      return { body: { order: extra.order } }
    }
    await wrapper.get('[data-testid="order-use"]').trigger('click')
    await flushPromises()
    expect(names()[0]).toBe('Bodyweight')
    expect(texts('order-message')).toEqual(['The order has moved on. This is the newest one.'])
  })

  it('leaves focus where it went while Use this order was saving', async () => {
    await open({ orderOffer: OFFER })
    const answer = hold()
    await wrapper.get('[data-testid="order-use"]').trigger('click')
    grips()[3]!.element.focus()
    answer()
    await flushPromises()
    expect(document.activeElement).toBe(grips()[3]!.element)
  })

  it('keeps the offer when it can’t be started, and says why', async () => {
    await open({ orderOffer: OFFER })
    routes['PUT /order'] = { status: 500, body: {} }
    await wrapper.get('[data-testid="order-use"]').trigger('click')
    await flushPromises()
    expect(names()).toEqual(USUAL)
    expect(wrapper.get('[data-testid="order-message"]').text()).toContain('nothing changed')
    expect(wrapper.get('[data-testid="order-use"]').attributes('aria-busy')).toBeUndefined()
  })
})

describe('with nothing to put in order', () => {
  const nothing = () => {
    expect(tab().findAll('button, select, a')).toEqual([])
    expect(rows()).toEqual([])
  }

  it('has one line and no control for an account with no programme running', async () => {
    await open({ runs: {} })
    nothing()
    expect(tab().text()).toBe('No programme is running. Start one from the Library.')
    expect(tab().find('[role="alert"]').exists()).toBe(false)
  })

  it('says nothing until the server has said what is running', async () => {
    wrapper = mount(OrderTab, { attachTo: document.body })
    await flushPromises()
    expect(tab().text()).toBe('')
  })

  it('has the same once every programme has ended', async () => {
    await open({ runs: { k: { ...RUN, status: 'ended' } }, order: fridayOrder() })
    nothing()
    expect(texts('order-none')).toEqual(['No programme is running. Start one from the Library.'])
  })

  it('says when the order couldn’t be read', async () => {
    await open({ order: { rev: 1 } })
    nothing()
    expect(tab().text()).toBe('The order couldn’t be read. Try again in a while.')
  })
})

describe('offline', () => {
  it('shows the last order, and nothing in it can be changed', async () => {
    await open()
    window.dispatchEvent(new Event('offline'))
    await flushPromises()
    expect(names()).toEqual(USUAL)
    expect(grips().every((g) => g.element.disabled)).toBe(true)
    expect(picks().every((p) => p.element.disabled)).toBe(true)
    window.dispatchEvent(new Event('online'))
  })

  it('can’t start or change the one offered', async () => {
    await open({ orderOffer: OFFER })
    window.dispatchEvent(new Event('offline'))
    await flushPromises()
    expect(wrapper.get<HTMLButtonElement>('[data-testid="order-use"]').element.disabled).toBe(true)
    expect(grips().every((g) => g.element.disabled)).toBe(true)
    expect(picks().every((p) => p.element.disabled)).toBe(true)
    window.dispatchEvent(new Event('online'))
  })
})

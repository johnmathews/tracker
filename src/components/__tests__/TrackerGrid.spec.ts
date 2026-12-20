import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import TrackerGrid from '@/components/TrackerGrid.vue'
import { STRIP_REST_MS } from '@/lib/dayStrip'
import type { Day } from '@/stores/planner'

const DAYS: Day[] = Array.from({ length: 7 }, (_, i) => ({
  name: `D${i + 1}`,
  date: String(19 + i),
  full: `Day ${i + 1}`,
  key: `2026-10-${19 + i}`,
  week: '2026-10-19',
  index: i,
  shade: false,
  isToday: false,
  isFuture: false,
}))

let wrapper: VueWrapper | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

function mountGrid(props: Record<string, unknown> = {}): VueWrapper {
  wrapper = mount(TrackerGrid, {
    props: {
      section: 'exercise',
      label: 'Exercise',
      tableLabel: 'Exercises, week of 19 October',
      items: [
        { id: 'pu', name: 'Push-ups', target: 3 },
        { id: 'sq', name: 'Squats', target: 2 },
      ],
      days: DAYS,
      marksFor: () => Array(7).fill(null),
      ...props,
    },
    attachTo: document.body,
  })
  return wrapper
}

describe('one height for every row (K340)', () => {
  it('marks itself a week grid, with one-line rows while no row has a note', () => {
    mountGrid({ noteFor: () => '' })
    const table = wrapper!.get('table')
    expect(table.attributes('data-week-grid')).toBe('')
    expect(table.attributes('data-two-lines')).toBeUndefined()
    // Every row shares the grid at the same least, and the rows start at its top.
    expect(table.attributes('style')).toContain(
      '--row-tracks: minmax(var(--grid-row-min),1fr) minmax(var(--grid-row-min),1fr)',
    )
    expect(table.classes()).toContain('screen:content-start')
  })

  it('gives every row two lines once any row shows a note, a blank line in the rest', async () => {
    mountGrid({ noteFor: (item: { id: string }) => (item.id === 'pu' ? 'Slow down' : '') })
    const table = wrapper!.get('table')
    expect(table.attributes('data-two-lines')).toBe('')
    expect(wrapper!.findAll('[data-testid="item-note"]')).toHaveLength(1)
    // Each row's lines are the grid's lines' height, so the row without a note keeps the line.
    for (const lines of wrapper!.findAll('[data-slot="row-lines"]'))
      expect(lines.classes()).toContain('screen:min-h-(--row-lines)')
    await wrapper!.setProps({ noteFor: () => '' })
    expect(table.attributes('data-two-lines')).toBeUndefined()
  })

  it('cuts a long name to one line on screen, its chips whole beside it', () => {
    mountGrid({ detailsFor: () => ['3 × 12 each side', '5 kg'] })
    const name = wrapper!.get('[data-testid="item-name"]')
    expect(name.classes()).toEqual(expect.arrayContaining(['screen:truncate', 'min-w-0']))
    expect(name.element.parentElement!.parentElement!.className).toContain('screen:flex-nowrap')
    for (const chip of wrapper!.findAll('[data-testid="item-detail"]'))
      expect(chip.classes()).toContain('flex-none')
  })
})

describe('TrackerGrid (K120)', () => {
  it('has the names and the seven days, and no Remove column', () => {
    mountGrid()
    const table = wrapper!.get('table')
    expect(table.classes()).toContain(
      'screen:grid-cols-[var(--grid-name-track)_repeat(var(--days),minmax(0,1fr))]',
    )
    expect(table.attributes('style')).toContain('--days: 7')
    // A week never scrolls sideways folded; only a 14-day window does (K247).
    expect(table.classes().some((c) => c.includes('overflow-x-auto'))).toBe(false)
    expect(table.html()).not.toContain('--grid-remove-w')
    expect(table.findAll('col')).toHaveLength(8)
    const heads = table.findAll('thead th')
    expect(heads).toHaveLength(8)
    expect(heads.at(-1)!.get('[data-slot="day-name"]').text()).toBe('D7')
    expect(table.text()).not.toContain('Remove')
    for (const row of table.findAll('tbody tr')) expect(row.findAll('td')).toHaveLength(7)
  })

  it('draws a 14-day window: 14 columns, scrolling sideways folded, no box where unplanned (K247)', () => {
    const days = [...DAYS, ...DAYS.map((d) => ({ ...d, key: `${d.key}b` }))]
    mountGrid({
      days,
      marksFor: () => Array(14).fill(null),
      plannedFor: (it: { id: string }) => days.map((_, i) => it.id === 'pu' || i >= 7),
    })
    const table = wrapper!.get('table')
    expect(table.attributes('style')).toContain('--days: 14')
    expect(table.attributes('data-days')).toBe('14')
    expect(table.classes()).toContain('folded:overflow-x-auto')
    expect(table.classes()).toContain('folded:grid-cols-[repeat(var(--days),var(--fold-day-w))]')
    expect(table.findAll('thead th')).toHaveLength(15)
    expect(table.findAll('[data-testid="day-off"]')).toHaveLength(7)
  })

  it('passes a day’s press up as the item, the day and the press, and emits nothing else', async () => {
    mountGrid()
    const cell = wrapper!.findAll('[data-slot="day-mark-button"]')[8]!
    await cell.trigger('click')
    await cell.trigger('keydown', { key: 'Backspace' })
    await cell.trigger('keydown', { key: 'Delete' })
    expect(wrapper!.emitted('toggle')).toEqual([
      ['sq', 1, 'add'],
      ['sq', 1, 'back'],
      ['sq', 1, 'empty'],
    ])
    expect(Object.keys(wrapper!.emitted())).not.toContain('remove')
  })
})

describe('the day names stay (K344)', () => {
  it('keeps the grid’s attributes on the table, its heading row sticky on the page’s background', () => {
    mountGrid({ class: 'full:flex-1', 'data-testid': 'exercise-grid' })
    const table = wrapper!.get('table')
    expect(table.attributes('data-testid')).toBe('exercise-grid')
    expect(table.classes()).toContain('full:flex-1')
    // The root is a box of no size of its own, so the table stays its screen's flex item.
    expect(wrapper!.element.className).toBe('contents')
    const row = table.get('thead > tr')
    expect(row.classes()).toEqual(
      expect.arrayContaining([
        'screen:sticky',
        'screen:top-(--grid-stick)',
        'screen:grid-cols-subgrid',
        'screen:bg-canvas',
      ]),
    )
    // A week that never scrolls sideways has no copy of its names.
    expect(wrapper!.find('[data-slot="day-names-copy"]').exists()).toBe(false)
  })

  it('a 14-day window’s copy lies under its own names while the days move sideways, from a finger’s first sideways move, and over them again at rest (K247, K344)', async () => {
    vi.useFakeTimers()
    const days = [...DAYS, ...DAYS.map((d) => ({ ...d, key: `${d.key}b` }))]
    mountGrid({ days, marksFor: () => Array(14).fill(null) })
    const copy = () => wrapper!.get('[data-slot="day-names-copy"]').classes()
    const table = wrapper!.get('table')
    const touch = (type: string, x: number, y: number) =>
      table.trigger(type, { touches: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] })
    // A drag up the page: the copy stays over them.
    await touch('touchstart', 100, 100)
    await touch('touchmove', 101, 88)
    expect(copy()).toContain('folded:z-4')
    await touch('touchend', 101, 88)
    // Sideways: under them before the days have moved.
    await touch('touchstart', 100, 100)
    await touch('touchmove', 88, 101)
    expect(copy()).toContain('folded:z-2')
    // However long the finger stays, until it lifts and the days have rested.
    vi.advanceTimersByTime(STRIP_REST_MS * 3)
    await nextTick()
    expect(copy()).toContain('folded:z-2')
    await touch('touchend', 88, 101)
    await table.trigger('scroll')
    vi.advanceTimersByTime(STRIP_REST_MS - 10)
    await nextTick()
    expect(copy()).toContain('folded:z-2')
    vi.advanceTimersByTime(20)
    await nextTick()
    expect(copy()).toContain('folded:z-4')
    // A scroll of the days (an arrow's), until its scrollend.
    await table.trigger('scroll')
    expect(copy()).toContain('folded:z-2')
    await table.trigger('scrollend')
    expect(copy()).toContain('folded:z-4')
    vi.useRealTimers()
  })

  it('a 14-day window’s copy lies under its own names while the keyboard is on one, so its focus ring shows (K223, K344)', async () => {
    const days = [...DAYS, ...DAYS.map((d) => ({ ...d, key: `${d.key}b` }))]
    mountGrid({ days, marksFor: () => Array(14).fill(null) })
    const copy = () => wrapper!.get('[data-slot="day-names-copy"]').classes()
    const name = wrapper!.get<HTMLElement>('[data-slot="rest-day-button"]').element
    // By the keyboard, so the browser shows the ring. jsdom judges that by the last input it
    // saw, which another test's touches leave as a press: say so for it.
    const matches = name.matches.bind(name)
    vi.spyOn(name, 'matches').mockImplementation((sel) => sel === ':focus-visible' || matches(sel))
    name.focus()
    await nextTick()
    expect(copy()).toContain('folded:z-2')
    name.blur()
    await nextTick()
    expect(copy()).toContain('folded:z-4')
  })

  it('a 14-day window gets an aria-hidden copy of its names, with no buttons, a press marking the rest day', async () => {
    const days = [...DAYS, ...DAYS.map((d) => ({ ...d, key: `${d.key}b` }))]
    const rest = days.map((_, i) => i === 3)
    mountGrid({ days, marksFor: () => Array(14).fill(null), restDays: rest })
    const copy = wrapper!.get('[data-slot="day-names-copy"]')
    expect(copy.attributes('aria-hidden')).toBe('true')
    expect(copy.findAll('button, a, [tabindex]')).toHaveLength(0)
    const names = copy.findAll('[data-slot="day-head-copy"]')
    expect(names.map((n) => n.text())).toEqual(
      days.map((d, i) => (rest[i] ? `${d.name}rest` : d.name)),
    )
    expect(names[3]!.attributes('data-rest')).toBe('')
    // Always drawn, over the grid's own names in their place, so it stands at the band's foot in
    // the frames before a scroll event says the names have gone (iOS Safari), letting a press
    // through to the names under it until then.
    expect(copy.classes()).not.toContain('invisible')
    expect(copy.classes()).toEqual(
      expect.arrayContaining(['folded:z-4', 'folded:pointer-events-none']),
    )
    // Held upright the grid's place is a one-cell grid the copy shares, and the grid's own row no
    // longer sticks inside the grid, which scrolls sideways: it lies over the copy, in its place.
    expect(wrapper!.element.classList).toContain('folded:grid')
    expect(wrapper!.get('thead > tr').classes()).toEqual(
      expect.arrayContaining(['folded:relative', 'folded:top-0', 'folded:z-3']),
    )
    await names[5]!.trigger('click')
    expect(wrapper!.emitted('toggle-rest')).toEqual([[5]])
    // The rest-day buttons stay the grid's: one a day.
    expect(wrapper!.findAll('[data-slot="rest-day-button"]')).toHaveLength(14)
  })

  it('a copied locked day doesn’t toggle', async () => {
    const days = [...DAYS, ...DAYS.map((d) => ({ ...d, key: `${d.key}b` }))]
    mountGrid({
      days,
      marksFor: () => Array(14).fill(null),
      lockedDays: days.map((_, i) => i < 2),
    })
    const names = wrapper!.findAll('[data-slot="day-head-copy"]')
    await names[0]!.trigger('click')
    await names[2]!.trigger('click')
    expect(wrapper!.emitted('toggle-rest')).toEqual([[2]])
  })
})

describe('TrackerGrid, today’s column (K352)', () => {
  const today = DAYS.map((d, i) => ({ ...d, isToday: i === 2 }))
  const todays = (cells: Element[]) => cells.map((c) => c.getAttribute('data-today') === 'true')
  const only = (n: number, at: number) => Array.from({ length: n }, (_, i) => i === at)

  it('flags today’s heading and today’s cell in every row, and no other column', () => {
    mountGrid({ days: today })
    expect(todays([...document.querySelectorAll('[data-testid="day-head"]')])).toEqual(only(7, 2))
    for (const row of document.querySelectorAll('tbody > tr'))
      expect(todays([...row.querySelectorAll('td')])).toEqual(only(7, 2))
  })

  it('places today inside an empty tracker’s row, which carries the rule across the days (K338)', () => {
    mountGrid({
      days: today,
      items: [],
      add: { text: 'Add an exercise', label: 'Add an exercise' },
    })
    const row = document.querySelector('[data-slot="empty-row"]')!
    const across = row.querySelector<HTMLElement>('td[colspan]')!
    expect(across.getAttribute('data-today')).toBe('true')
    expect(across.style.getPropertyValue('--today-from')).toBe('28.5714%')
    expect(across.style.getPropertyValue('--today-span')).toBe('14.2857%')
    // The Add's own cell, in the name column, is never today's.
    expect(row.querySelector('td:not([colspan])')!.hasAttribute('data-today')).toBe(false)
  })

  it('leaves an empty tracker’s row unflagged in a week without today', () => {
    mountGrid({ items: [], add: { text: 'Add an exercise', label: 'Add an exercise' } })
    expect(document.querySelector('[data-slot="empty-row"] td[data-today]')).toBeNull()
  })

  it('flags today in the copy of a sideways grid’s names (K344)', () => {
    const days = [...DAYS, ...DAYS.map((d, i) => ({ ...d, key: `${d.key}b`, isToday: i === 6 }))]
    mountGrid({ days, marksFor: () => Array(14).fill(null) })
    const names = [...document.querySelectorAll('[data-slot="day-head-copy"]')]
    expect(todays(names)).toEqual(only(14, 13))
  })

  it('flags today in a folded group’s cells and places it in an open group’s heading (K277)', async () => {
    mountGrid({
      days: today,
      groups: true,
      reduced: true,
      items: [
        { id: 'pu', name: 'Push Ups', target: 3, group: 'Push' },
        { id: 'sw', name: 'Sideways', target: 3, group: 'Push' },
      ],
    })
    const heading = () => document.querySelector('tr[data-row-kind="group"]')!
    expect(todays([...heading().querySelectorAll('[data-testid="group-day"]')])).toEqual(only(7, 2))
    await wrapper!.get('[data-slot="group-toggle"]').trigger('click')
    const across = heading().querySelector<HTMLElement>('td[colspan]')!
    expect(across.getAttribute('data-today')).toBe('true')
    expect(across.style.getPropertyValue('--today-from')).toBe('28.5714%')
  })
})

describe('TrackerGrid, gone before its scroll', () => {
  it('scrolls nothing when it unmounts between a day change and the tick it queued', async () => {
    mountGrid()
    void wrapper!.setProps({ days: DAYS.map((d) => ({ ...d, key: `${d.key}n` })) })
    // The flush runs the watcher, which queues the scroll after this await's own continuation.
    await nextTick()
    const table = wrapper!.get('table').element
    wrapper!.unmount()
    wrapper = undefined
    await new Promise((resolve) => setTimeout(resolve))
    expect(table.scrollLeft).toBe(0)
  })
})

describe('TrackerGrid, a rest day (K218, K223, K224)', () => {
  const REST = [false, false, true, false, false, false, false]
  const names = () => wrapper!.findAll('[data-slot="rest-day-button"]')
  /** What a screen reader hears for a button: its text, leaving out what is aria-hidden. */
  const spoken = (el: Element): string => {
    const copy = el.cloneNode(true) as Element
    for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove()
    return copy.textContent!
  }
  const heads = () => wrapper!.findAll('[data-testid="day-head"]')

  it('makes each day’s name a button named for its day with ", rest day", pressed on a rest day', () => {
    const days = DAYS.map((d, i) => ({ ...d, isToday: i === 4 }))
    mountGrid({
      days,
      restDays: REST,
      lockedDays: [true, false, false, false, false, false, false],
      metDays: [false, true, false, false, false, false, false],
    })
    expect(names()).toHaveLength(7)
    // Each starts with the name on screen, then the date (from `full`, "Day 1" here).
    expect(names().map((b) => spoken(b.element))).toEqual([
      'D1 1, locked, rest day',
      'D2 2, daily goal met, rest day',
      'D3 3, rest day',
      'D4 4, rest day',
      'D5 5, today, rest day',
      'D6 6, rest day',
      'D7 7, rest day',
    ])
    expect(names().some((b) => b.attributes('aria-label') !== undefined)).toBe(false)
    expect(names().map((b) => b.attributes('aria-pressed'))).toEqual(REST.map((r) => String(r)))
    expect(names().every((b) => b.attributes('type') === 'button')).toBe(true)
    // The visible name stays "D3"; "rest" sits under it, hidden from a screen reader, which hears
    // the pressed state.
    const wed = names()[2]!
    expect(wed.get('[data-slot="day-name"]').text()).toBe('D3')
    expect(wed.get('[data-slot="rest-word"]').text()).toBe('rest')
    expect(wed.get('[data-slot="rest-word"]').attributes('aria-hidden')).toBe('true')
    expect(names()[3]!.find('[data-slot="rest-word"]').exists()).toBe(false)
    // The header itself keeps today's aria-current; the name says it too.
    expect(heads()[4]!.attributes('aria-current')).toBe('date')
  })

  it('shows a rest day as rest even when its marks meet the pick: rest ink, no pen, no underline', () => {
    mountGrid({ restDays: REST, metDays: [false, false, true, true, false, false, false] })
    const wed = names()[2]!.get('[data-slot="day-name"]')
    expect(wed.classes()).toContain('text-rest')
    expect(wed.classes()).not.toContain('text-pen')
    expect(wed.classes()).not.toContain('underline')
    expect(spoken(names()[2]!.element)).toBe('D3 3, rest day')
    expect(heads()[2]!.attributes('data-met')).toBeUndefined()
    expect(heads()[2]!.attributes('data-rest')).toBe('')
    // Thursday, met and not rest, keeps pen and its underline.
    const thu = names()[3]!.get('[data-slot="day-name"]')
    expect(thu.classes()).toEqual(expect.arrayContaining(['text-pen', 'underline']))
    expect(heads()[3]!.attributes('data-met')).toBe('true')
    expect(heads()[3]!.attributes('data-rest')).toBeUndefined()
  })

  it('emits toggle-rest with the day on a press, and nothing on a locked day', async () => {
    mountGrid({ lockedDays: [true, false, false, false, false, false, false] })
    await names()[2]!.trigger('click')
    expect(wrapper!.emitted('toggle-rest')).toEqual([[2]])
    expect(names()[0]!.attributes('aria-disabled')).toBe('true')
    expect(names()[0]!.classes()).toContain('cursor-default')
    expect(
      names()[0]!
        .classes()
        .some((c) => c.startsWith('hover:')),
    ).toBe(false)
    await names()[0]!.trigger('click')
    expect(wrapper!.emitted('toggle-rest')).toEqual([[2]])
    expect(wrapper!.emitted('toggle')).toBeUndefined()
  })

  it('marks the rest column’s heading and every row’s cell for the band, as their own background', () => {
    mountGrid({ restDays: REST })
    const rows = wrapper!.findAll('tbody tr')
    for (const row of rows) {
      const cells = row.findAll('td')
      expect(cells.map((c) => c.attributes('data-rest') !== undefined)).toEqual(REST)
    }
    expect(heads().map((h) => h.attributes('data-rest') !== undefined)).toEqual(REST)
    // Marks still work on a rest day: its boxes press.
    const box = rows[0]!.findAll('[data-slot="day-mark-button"]')[2]!
    expect(box.attributes('aria-disabled')).toBeUndefined()
  })

  it('puts the day names in the grid’s one tab stop: Up from Monday’s box reaches Monday’s name', async () => {
    mountGrid()
    const monday = wrapper!.findAll('[data-slot="day-mark-button"]')[0]!
    ;(monday.element as HTMLElement).focus()
    await monday.trigger('keydown', { key: 'ArrowUp' })
    expect(document.activeElement).toBe(names()[0]!.element)
    expect(wrapper!.findAll('[tabindex="0"]')).toHaveLength(1)
  })
})

describe('TrackerGrid, an even week’s shade (K248)', () => {
  const days = DAYS.map((d, i) => ({ ...d, shade: i < 3 }))

  it('marks a shaded day’s heading, and its name takes tile-hover under the pointer', () => {
    mountGrid({ days, restDays: [false, true, false, false, false, false, false] })
    const heads = wrapper!.findAll('[data-testid="day-head"]')
    expect(heads.map((h) => h.attributes('data-shade') !== undefined)).toEqual([
      true,
      true,
      true,
      false,
      false,
      false,
      false,
    ])
    const buttons = wrapper!.findAll('[data-slot="rest-day-button"]')
    expect(buttons[0]!.classes()).toContain('hover:bg-tile-hover')
    expect(buttons[0]!.classes()).not.toContain('hover:bg-tile')
    // A rest day keeps its own hover; an unshaded day keeps tile.
    expect(buttons[1]!.classes()).toContain('hover:bg-(--rest-hover)')
    expect(buttons[3]!.classes()).toContain('hover:bg-tile')
  })
})

describe('TrackerGrid, the days sliding when the week moves (K249, K250)', () => {
  const NEXT = DAYS.map((d) => ({ ...d, key: `${d.key}n` }))

  function withAnimate(): void {
    Element.prototype.animate = (() => ({ cancel() {} })) as unknown as Element['animate']
  }
  afterEach(() => {
    delete (Element.prototype as Partial<Element>).animate
  })

  it('slides the week’s days from a copy of the old ones on each move, and stops when it goes', async () => {
    withAnimate()
    mountGrid({ shift: { by: 0, n: 0 } })
    await wrapper!.setProps({ days: NEXT, shift: { by: 7, n: 1 } })
    await nextTick()
    const box = document.querySelector('[data-slot="day-slide"]')!
    expect(box.querySelectorAll('table')).toHaveLength(2)
    expect(wrapper!.get('table').attributes('data-sliding')).toBeDefined()
    // A move before it lands starts again from where the grid is.
    await wrapper!.setProps({ days: DAYS, shift: { by: -7, n: 2 } })
    await nextTick()
    expect(document.querySelectorAll('[data-slot="day-slide"]')).toHaveLength(1)
    wrapper!.unmount()
    wrapper = undefined
    expect(document.querySelector('[data-slot="day-slide"]')).toBeNull()
  })

  it('fades the new days in under reduced motion', async () => {
    withAnimate()
    mountGrid({ shift: { by: 0, n: 0 }, reduced: true })
    await wrapper!.setProps({ days: NEXT, shift: { by: 7, n: 1 } })
    await nextTick()
    expect(document.querySelectorAll('[data-slot="day-slide"] table')).toHaveLength(1)
  })

  it('doesn’t slide when the days change without a move', async () => {
    withAnimate()
    mountGrid({ shift: { by: 0, n: 0 } })
    await wrapper!.setProps({ days: NEXT })
    await nextTick()
    expect(document.querySelector('[data-slot="day-slide"]')).toBeNull()
  })
})

describe('TrackerGrid, the days as one strip on a phone (K252)', () => {
  /** A strip of `n` days, `k0` the first; 7 on show at 50px in a 350px grid. */
  const strip = (n: number, from = 0): Day[] =>
    Array.from({ length: n }, (_, i) => ({ ...DAYS[(from + i + 70) % 7]!, key: `k${from + i}` }))
  const S38 = strip(38)
  const moved: { left: number; behavior: string }[] = []
  let observed: (() => void) | undefined
  // jsdom has `scrollend`; iOS Safari, the strip's phone, hasn't: these tests rest on the timer.
  let scrollEnd: { owner: object; desc: PropertyDescriptor } | undefined

  beforeEach(() => {
    for (let o: object | null = window; o; o = Object.getPrototypeOf(o)) {
      const desc = Object.getOwnPropertyDescriptor(o, 'onscrollend')
      if (!desc) continue
      scrollEnd = { owner: o, desc }
      Reflect.deleteProperty(o, 'onscrollend')
      break
    }
    vi.useFakeTimers()
    moved.length = 0
    Object.defineProperty(HTMLTableElement.prototype, 'clientWidth', {
      configurable: true,
      get: () => 350,
    })
    Element.prototype.scrollTo = function (this: Element, opts?: ScrollToOptions | number) {
      const o = opts as ScrollToOptions
      moved.push({ left: o.left!, behavior: o.behavior ?? 'auto' })
      this.scrollLeft = o.left!
    } as Element['scrollTo']
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private callback: () => void) {}
        observe(): void {
          observed = this.callback
        }
        disconnect(): void {
          observed = undefined
        }
      },
    )
  })
  afterEach(() => {
    if (scrollEnd) Object.defineProperty(scrollEnd.owner, 'onscrollend', scrollEnd.desc)
    vi.useRealTimers()
    vi.unstubAllGlobals()
    Reflect.deleteProperty(HTMLTableElement.prototype, 'clientWidth')
    delete (Element.prototype as Partial<Element>).scrollTo
  })

  const on = (last: string | null = null, move = { by: 0 as number | null, n: 0 }) => ({
    shown: 7,
    last,
    move,
  })
  /** Mounted, and placed once Vue has drawn the days at their measured width. */
  async function mountStrip(props: Record<string, unknown> = {}): Promise<VueWrapper> {
    const w = mountGrid({ days: S38, marksFor: () => Array(38).fill(null), strip: on(), ...props })
    await nextTick()
    return w
  }
  const scrollTo = async (left: number) => {
    const el = wrapper!.get('table').element
    el.scrollLeft = left
    el.dispatchEvent(new Event('scroll'))
    await nextTick()
  }

  it('scrolls sideways a day at a time, sized to show a week, and opens at its end', async () => {
    await mountStrip()
    const table = wrapper!.get('table')
    expect(table.classes()).toEqual(
      expect.arrayContaining([
        'folded:overflow-x-auto',
        'folded:snap-x',
        'folded:snap-mandatory',
        'folded:grid-cols-[repeat(var(--days),var(--strip-col))]',
      ]),
    )
    expect(table.attributes('style')).toContain('--strip-col: 50px')
    expect(table.attributes('style')).toContain('--strip-w: 350px')
    expect(table.get('[data-testid="day-head"]').classes()).toContain('folded:snap-start')
    expect(moved).toEqual([{ left: 1550, behavior: 'auto' }])
  })

  it('opens where the strip last rested', async () => {
    await mountStrip({ strip: on('k20') })
    expect(moved.at(-1)).toEqual({ left: 700, behavior: 'auto' })
  })

  it('says the last day on show as it scrolls, and once it rests; null at its end', async () => {
    await mountStrip()
    await scrollTo(700)
    expect(wrapper!.emitted('strip-live')!.at(-1)).toEqual(['k20'])
    expect(wrapper!.emitted('strip-rest')).toBeUndefined()
    vi.advanceTimersByTime(STRIP_REST_MS)
    expect(wrapper!.emitted('strip-rest')!.at(-1)).toEqual(['k20'])
    expect(wrapper!.emitted('strip-more')).toBeUndefined()
    await scrollTo(1550)
    vi.advanceTimersByTime(STRIP_REST_MS)
    expect(wrapper!.emitted('strip-live')!.at(-1)).toEqual([null])
    expect(wrapper!.emitted('strip-rest')!.at(-1)).toEqual([null])
  })

  it('asks for more weeks when it rests near its start, naming its first day', async () => {
    await mountStrip()
    await scrollTo(100)
    vi.advanceTimersByTime(STRIP_REST_MS)
    expect(wrapper!.emitted('strip-more')).toEqual([['k0']])
  })

  it('isn’t at rest while an arrow’s scroll is on its way, however long a frame takes', async () => {
    await mountStrip()
    await wrapper!.setProps({ strip: on(null, { by: -7, n: 1 }) })
    // A slow frame: the scroll is partway, and no event comes for longer than the rest.
    wrapper!.get('table').element.scrollLeft = 1400
    await scrollTo(1400)
    vi.advanceTimersByTime(STRIP_REST_MS * 3)
    expect(wrapper!.emitted('strip-rest')).toBeUndefined()
    await scrollTo(1200)
    vi.advanceTimersByTime(STRIP_REST_MS)
    expect(wrapper!.emitted('strip-rest')!.at(-1)).toEqual(['k30'])
  })

  it('forgets where an arrow was going once earlier weeks load, its days counted afresh', async () => {
    await mountStrip({ strip: on('k20') })
    await wrapper!.setProps({ strip: on('k20', { by: -7, n: 1 }) })
    // Weeks load before it rests: k20 is now 7 days further in, and placed there.
    await wrapper!.setProps({ days: strip(45, -7), marksFor: () => Array(45).fill(null) })
    await nextTick()
    await nextTick()
    expect(moved.at(-1)).toEqual({ left: 1050, behavior: 'auto' })
    await wrapper!.setProps({ strip: on('k20', { by: -7, n: 2 }) })
    expect(moved.at(-1)).toEqual({ left: 700, behavior: 'smooth' })
  })

  it('lets a finger take over from an arrow’s scroll', async () => {
    await mountStrip()
    await wrapper!.setProps({ strip: on(null, { by: -7, n: 1 }) })
    wrapper!.get('table').element.dispatchEvent(new Event('pointerdown'))
    await scrollTo(700)
    vi.advanceTimersByTime(STRIP_REST_MS)
    expect(wrapper!.emitted('strip-rest')!.at(-1)).toEqual(['k20'])
  })

  it('rests on the browser’s scrollend where it has one, not on a timer', async () => {
    vi.stubGlobal('onscrollend', null)
    await mountStrip()
    await scrollTo(700)
    vi.advanceTimersByTime(STRIP_REST_MS * 3)
    expect(wrapper!.emitted('strip-rest')).toBeUndefined()
    wrapper!.get('table').element.dispatchEvent(new Event('scrollend'))
    expect(wrapper!.emitted('strip-rest')!.at(-1)).toEqual(['k20'])
  })

  it('follows another tracker’s strip once it rests, and stays put when it is already there', async () => {
    await mountStrip()
    moved.length = 0
    await wrapper!.setProps({ strip: on('k20') })
    expect(moved).toEqual([{ left: 700, behavior: 'auto' }])
    await wrapper!.setProps({ strip: on(null) })
    moved.length = 0
    await scrollTo(1550)
    await wrapper!.setProps({ strip: on('k37') })
    expect(moved).toEqual([])
  })

  it('scrolls 7 days for an arrow, held inside the strip, and to its end for View today', async () => {
    await mountStrip()
    await wrapper!.setProps({ strip: on(null, { by: -7, n: 1 }) })
    expect(moved.at(-1)).toEqual({ left: 1200, behavior: 'smooth' })
    // A finger takes it on from there; once it rests, the next arrow counts from where it is.
    wrapper!.get('table').element.dispatchEvent(new Event('pointerdown'))
    await scrollTo(100)
    vi.advanceTimersByTime(STRIP_REST_MS)
    await wrapper!.setProps({ strip: on(null, { by: -7, n: 2 }) })
    expect(moved.at(-1)).toEqual({ left: 0, behavior: 'smooth' })
    await wrapper!.setProps({ strip: on(null, { by: 7, n: 3 }) })
    expect(moved.at(-1)).toEqual({ left: 350, behavior: 'smooth' })
    await wrapper!.setProps({ strip: on(null, { by: null, n: 4 }) })
    expect(moved.at(-1)).toEqual({ left: 1550, behavior: 'smooth' })
    // Under reduced motion it jumps.
    await wrapper!.setProps({ reduced: true, strip: on(null, { by: -7, n: 5 }) })
    expect(moved.at(-1)!.behavior).toBe('auto')
  })

  it('keeps the last day on show where it was when earlier weeks load', async () => {
    await mountStrip({ strip: on('k20') })
    await wrapper!.setProps({ days: strip(45, -7), marksFor: () => Array(45).fill(null) })
    await nextTick()
    await nextTick()
    // k20 is now 27 days in: 27 − 6 = 21 days scrolled.
    expect(moved.at(-1)).toEqual({ left: 1050, behavior: 'auto' })
  })

  it('measures again and stays on its day when the screen turns', async () => {
    await mountStrip({ strip: on('k20') })
    Object.defineProperty(HTMLTableElement.prototype, 'clientWidth', {
      configurable: true,
      get: () => 700,
    })
    await wrapper!.setProps({ strip: { shown: 14, last: 'k20', move: { by: 0, n: 0 } } })
    observed!()
    await nextTick()
    expect(wrapper!.get('table').attributes('style')).toContain('--strip-col: 50px')
    expect(moved.at(-1)).toEqual({ left: 350, behavior: 'auto' })
    wrapper!.unmount()
    wrapper = undefined
    expect(observed).toBeUndefined()
  })

  it('stays where it is when only its height changes, as iOS’s toolbar comes and goes', async () => {
    await mountStrip()
    observed!()
    await nextTick()
    await scrollTo(700)
    moved.length = 0
    observed!()
    await nextTick()
    expect(moved).toEqual([])
  })

  it('adds an arrow pressed before the last lands to where that one is going', async () => {
    await mountStrip()
    await wrapper!.setProps({ strip: on(null, { by: -7, n: 1 }) })
    // Still on its way: the strip hasn't moved yet when the next press comes.
    wrapper!.get('table').element.scrollLeft = 1550
    await wrapper!.setProps({ strip: on(null, { by: -7, n: 2 }) })
    expect(moved.at(-1)).toEqual({ left: 850, behavior: 'smooth' })
  })

  it('places nothing once it is gone', async () => {
    mountGrid({ days: S38, marksFor: () => Array(38).fill(null), strip: on() })
    wrapper!.unmount()
    wrapper = undefined
    moved.length = 0
    await nextTick()
    expect(moved).toEqual([])
  })

  it('is a week again in Edit plan: no snapping, no strip events', async () => {
    await mountStrip()
    await wrapper!.setProps({ strip: undefined, days: DAYS, marksFor: () => Array(7).fill(null) })
    const table = wrapper!.get('table')
    expect(table.classes()).not.toContain('folded:snap-x')
    await scrollTo(10)
    vi.advanceTimersByTime(STRIP_REST_MS)
    expect(wrapper!.emitted('strip-rest')).toBeUndefined()
  })
})

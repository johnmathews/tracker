import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import {
  BOX_PATH,
  DayMark,
  MARK_DRAWINGS,
  MARK_PENS,
  MARK_SYMBOLS,
  DayMarkDrawing,
  FILL_BUTTON,
  FILL_DRAWING,
  countWords,
  dayMarkLabel,
  recoveryWords,
} from '@/components/ui/day-mark'
import { MARKS, MARK_SETS, markDrawing, markKind } from '@/lib/storage'
import { LONG_PRESS_MS, MOVE_PX } from '@/lib/presses'

const PROPS = { name: 'Squats', date: 'Thursday 22 October', mark: null }

describe('DayMark', () => {
  it('is a toggle button named by its row and full date when empty', () => {
    const button = mount(DayMark, { props: PROPS }).get('button')
    expect(button.attributes('type')).toBe('button')
    expect(button.attributes('aria-label')).toBe('Squats, Thursday 22 October')
    expect(button.attributes('aria-pressed')).toBe('false')
    expect(button.attributes('aria-current')).toBeUndefined()
    expect(button.text()).toBe('')
  })

  it('says "today" in the name and sets aria-current, so today never rests on the band', () => {
    const wrapper = mount(DayMark, { props: { ...PROPS, mark: 'great', today: true } })
    const button = wrapper.get('button')
    expect(button.attributes('aria-label')).toBe('Squats, Thursday 22 October, today')
    expect(button.attributes('aria-current')).toBe('date')
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(wrapper.attributes('data-today')).toBe('true')
    // The band belongs to the grid's cell, not to the mark.
    expect(wrapper.classes()).not.toContain('bg-highlight')
  })

  it('locked, keeps its mark, says so in its name and doesn’t press (programmes spec §8)', async () => {
    const wrapper = mount(DayMark, { props: { ...PROPS, mark: 'partial-solid', locked: true } })
    const button = wrapper.get('button')
    expect(button.attributes('aria-disabled')).toBe('true')
    expect(button.attributes('aria-label')).toBe('Squats, Thursday 22 October, locked, partly done')
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(wrapper.attributes('data-locked')).toBe('')
    await button.trigger('click')
    expect(wrapper.emitted('toggle')).toBeUndefined()
    // An open day presses as ever.
    await wrapper.setProps({ locked: false })
    expect(button.attributes('aria-disabled')).toBeUndefined()
    await button.trigger('click')
    expect(wrapper.emitted('toggle')).toHaveLength(1)
  })

  it('colours the border on a planned day, marked or not, and says so (K518)', async () => {
    const wrapper = mount(DayMark, { props: { ...PROPS, recommended: true } })
    const box = () => wrapper.get('[data-slot="day-mark-outline"]')
    const name = () => wrapper.get('button').attributes('aria-label')
    expect(name()).toBe('Squats, Thursday 22 October, recommended')
    expect(box().classes()).toContain('group-hover:stroke-ink')
    for (const mark of [null, 'great', 'partial', 'missed'] as const) {
      await wrapper.setProps({ mark })
      expect(box().classes()).toContain('stroke-recommended')
      expect(box().classes()).not.toContain('stroke-control-border')
      // Paper keeps the plain border.
      expect(box().classes()).toContain('print:stroke-control-border')
      expect(box().attributes('data-recommended')).toBe('')
      expect(name()).toMatch(/^Squats, Thursday 22 October, recommended/)
    }
    expect(name()).toBe('Squats, Thursday 22 October, recommended, too difficult')
    // Another day's is plain, and says nothing.
    await wrapper.setProps({ recommended: false })
    expect(box().classes()).toContain('stroke-control-border')
    expect(box().classes()).not.toContain('stroke-recommended')
    expect(box().attributes('data-recommended')).toBeUndefined()
    expect(name()).not.toContain('recommended')
  })

  it('draws a planned day’s border thicker on a folded week alone', async () => {
    const wrapper = mount(DayMark, { props: { ...PROPS, recommended: true } })
    const box = () => wrapper.get('[data-slot="day-mark-outline"]')
    // `folded:` is a screen's, so paper has the plain weight too.
    expect(box().attributes('stroke-width')).toBe('1.75')
    expect(box().classes()).toContain('folded:stroke-[3.25]')
    await wrapper.setProps({ recommended: false })
    expect(box().attributes('stroke-width')).toBe('1.75')
    expect(box().classes()).not.toContain('folded:stroke-[3.25]')
  })

  it('draws an empty hand-drawn box, and fills a marked one in its pen under the box', async () => {
    const wrapper = mount(DayMark, { props: PROPS })
    const box = () => wrapper.get('[data-slot="day-mark-box"]')
    const outline = () => wrapper.get('[data-slot="day-mark-outline"]')
    const stroke = () => wrapper.find('[data-slot="day-mark-stroke"]')
    expect(box().attributes('aria-hidden')).toBe('true')
    expect(box().attributes('data-mark')).toBeUndefined()
    expect(box().classes()).toEqual(expect.arrayContaining(['size-15', 'overflow-visible']))
    expect(outline().attributes('d')).toBe(BOX_PATH)
    expect(outline().classes()).toEqual(
      expect.arrayContaining(['stroke-control-border', 'group-hover:stroke-ink']),
    )
    expect(stroke().exists()).toBe(false)
    for (const mark of MARKS) {
      await wrapper.setProps({ mark })
      // The mark names both: its kind picks the pen, its drawing the path. The squiggles draw a
      // solid fill as the zigzag (K141).
      const drawing = markDrawing(mark) === 'solid' ? 'zigzag' : markDrawing(mark)
      expect(box().attributes('data-mark')).toBe(markKind(mark))
      expect(stroke().attributes('data-drawing')).toBe(drawing)
      expect(stroke().attributes('d')).toBe(MARK_DRAWINGS[drawing])
      expect(stroke().classes()).toContain(MARK_PENS[markKind(mark)])
      expect(stroke().attributes('fill')).toBe('currentColor')
      expect(stroke().attributes('fill-rule')).toBe('evenodd')
      expect(wrapper.get('button').attributes('aria-pressed')).toBe('true')
      // Marked, the box no longer darkens on hover: the fill says it all.
      expect(outline().classes()).not.toContain('group-hover:stroke-ink')
    }
    // The box is drawn last, over the fill, as a pen line shows through marker.
    const paths = box().findAll('path')
    expect(paths.map((p) => p.attributes('data-slot'))).toEqual([
      'day-mark-stroke',
      'day-mark-outline',
    ])
  })

  it('draws every mark with the solid fill in Filled in, in its pen (K141)', async () => {
    const wrapper = mount(DayMark, { props: { ...PROPS, set: 'filled' } })
    const stroke = () => wrapper.get('[data-slot="day-mark-stroke"]')
    for (const mark of MARKS) {
      await wrapper.setProps({ mark })
      expect(stroke().attributes('data-drawing')).toBe('solid')
      expect(stroke().attributes('d')).toBe(MARK_DRAWINGS.solid)
      expect(stroke().classes()).toContain(MARK_PENS[markKind(mark)])
    }
  })

  it('has three different drawings, each traced as a filled outline', () => {
    expect(new Set(Object.values(MARK_DRAWINGS)).size).toBe(3)
    for (const d of Object.values(MARK_DRAWINGS)) expect(d).toMatch(/^M[\d. MCLZ-]+Z$/)
  })

  it('gives each kind its own pen', () => {
    expect(MARK_PENS).toEqual({
      great: 'text-pen',
      partial: 'text-pen-partial',
      missed: 'text-pen-missed',
    })
  })

  it('names a partial or missed day’s kind; a great day is said by aria-pressed alone', async () => {
    const wrapper = mount(DayMark, { props: { ...PROPS, mark: 'great' } })
    const label = () => wrapper.get('button').attributes('aria-label')
    expect(label()).toBe('Squats, Thursday 22 October')
    await wrapper.setProps({ mark: 'partial', today: true })
    expect(label()).toBe('Squats, Thursday 22 October, today, partly done')
    await wrapper.setProps({ mark: 'missed', today: false })
    expect(label()).toBe('Squats, Thursday 22 October, too difficult')
    // The drawing carries no meaning, so the name never says it.
    await wrapper.setProps({ mark: 'partial-hatch' })
    expect(label()).toBe('Squats, Thursday 22 October, partly done')
    await wrapper.setProps({ mark: 'great-solid' })
    expect(label()).toBe('Squats, Thursday 22 October')
  })

  it('fills its cell on screen: the row less 8px, from 44px to 86% of the day or 144px (K341)', () => {
    const wrapper = mount(DayMark, { props: { ...PROPS, fill: true } })
    expect(wrapper.classes()).toContain('screen:size-full')
    expect(wrapper.get('button').classes()).toEqual(expect.arrayContaining(FILL_BUTTON.split(' ')))
    // The cell's height is the row less its 1px rule, so the button is that less 7px.
    expect(FILL_BUTTON).toBe(
      'screen:size-[clamp(44px,calc(100cqh_-_7px),min(86cqw,var(--mark-max,144px),144px))] screen:grid-rows-[100%]',
    )
    // The drawn square, 28.75 of the drawing's 36 units, is the button less 12px, never under
    // the 94% drawing it was.
    expect(wrapper.get('[data-slot="day-mark-box"]').classes()).toContain(FILL_DRAWING)
    expect(FILL_DRAWING).toBe('screen:size-[max(94%,calc((100%_-_12px)*36/28.75))]')
    // Paper and a box outside a grid keep the fixed size.
    expect(wrapper.get('button').classes()).toContain('size-16')
  })

  it('keeps the fixed size when it doesn’t fill a cell', () => {
    const wrapper = mount(DayMark, { props: PROPS })
    for (const c of FILL_BUTTON.split(' ')) expect(wrapper.get('button').classes()).not.toContain(c)
    expect(wrapper.get('[data-slot="day-mark-box"]').classes()).not.toContain(FILL_DRAWING)
  })

  it('centres a 64px button in a 76px cell, and changes colour in 120ms at most', () => {
    const wrapper = mount(DayMark, { props: PROPS })
    expect(wrapper.classes()).toEqual(expect.arrayContaining(['size-19', 'relative']))
    expect(wrapper.get('button').classes()).toContain('size-16')
    expect(wrapper.get('[data-slot="day-mark-box"]').classes()).toContain('size-15')
    expect(wrapper.get('[data-slot="day-mark-outline"]').classes()).toContain(
      'motion-safe:duration-120',
    )
  })

  it('strokes a tick set’s symbol in its pen at a marker’s width, under the box', () => {
    const wrapper = mount(DayMark, { props: { ...PROPS, mark: 'partial', set: 'ticks' } })
    const symbol = wrapper.get('[data-slot="day-mark-symbol"]')
    expect(wrapper.find('[data-slot="day-mark-stroke"]').exists()).toBe(false)
    expect(symbol.classes()).toContain('text-pen-partial')
    expect(symbol.attributes('data-stamped')).toBe('false')
    expect(symbol.get('path').attributes('d')).toBe(MARK_SYMBOLS.ticks.partial.path)
    expect(symbol.get('path').attributes('stroke-width')).toBe('4.5')
    expect(symbol.findAll('circle')).toHaveLength(0)
    // The box is drawn last, over the symbol.
    const paths = wrapper.findAll('svg > *')
    expect(paths.at(-1)!.attributes('data-slot')).toBe('day-mark-outline')
  })

  it('draws a face with two eyes, and its mouth by kind', () => {
    for (const mark of ['great', 'partial', 'missed'] as const) {
      const wrapper = mount(DayMark, { props: { ...PROPS, mark, set: 'faces' } })
      const symbol = wrapper.get('[data-slot="day-mark-symbol"]')
      expect(symbol.classes()).toContain(MARK_PENS[mark])
      expect(symbol.get('path').attributes('d')).toBe(MARK_SYMBOLS.faces[mark].path)
      expect(symbol.findAll('circle')).toHaveLength(2)
    }
  })

  it('draws partial and too difficult as a wave in the tick sets and a so-so face in the face sets (K134, K135, K137)', () => {
    // A wave is one stroke; a cross was two.
    expect(MARK_SYMBOLS.ticks.missed.path.match(/M/g)).toHaveLength(1)
    expect(MARK_SYMBOLS.ticks.partial.path).toBe(MARK_SYMBOLS.ticks.missed.path)
    expect(MARK_SYMBOLS.faces.missed.path).toBe(MARK_SYMBOLS.faces.partial.path)
    const wrapper = mount(DayMark, { props: { ...PROPS, mark: 'missed', set: 'faces' } })
    expect(wrapper.get('[data-slot="day-mark-symbol"]').classes()).toContain('text-pen-missed')
    expect(wrapper.get('button').attributes('aria-label')).toBe(
      'Squats, Thursday 22 October, too difficult',
    )
  })

  it('stamps: the box filled solid in the pen, the symbol in paper on it', () => {
    const wrapper = mount(DayMark, { props: { ...PROPS, mark: 'missed', set: 'stamped-faces' } })
    const fill = wrapper.get('[data-slot="day-mark-stroke"]')
    expect(fill.attributes('d')).toBe(MARK_DRAWINGS.solid)
    expect(fill.classes()).toContain('text-pen-missed')
    const symbol = wrapper.get('[data-slot="day-mark-symbol"]')
    expect(symbol.classes()).toContain('text-canvas')
    expect(symbol.attributes('data-stamped')).toBe('true')
    expect(symbol.get('path').attributes('stroke-width')).toBe('3.25')
  })

  it('draws a squiggle mark as its kind’s symbol in a symbol set, keeping the name', () => {
    const wrapper = mount(DayMark, { props: { ...PROPS, mark: 'partial-hatch', set: 'ticks' } })
    expect(wrapper.get('[data-slot="day-mark-symbol"] path').attributes('d')).toBe(
      MARK_SYMBOLS.ticks.partial.path,
    )
    expect(wrapper.get('button').attributes('aria-label')).toBe(
      'Squats, Thursday 22 October, partly done',
    )
  })

  it('draws an empty day as the box alone in every set', () => {
    for (const set of MARK_SETS) {
      const wrapper = mount(DayMark, { props: { ...PROPS, set } })
      expect(wrapper.findAll('svg > *')).toHaveLength(1)
    }
  })

  it('turns and tilts its drawing by its seed, the same each time, and draws it as traced without one (K203)', () => {
    const drawing = (seed?: string) =>
      mount(DayMark, { props: { ...PROPS, mark: 'great', seed } })
        .get('[data-slot="day-mark-stroke"]')
        .attributes('transform')
    expect(drawing()).toBeUndefined()
    expect(drawing('sq|2026-10-19')).toMatch(
      /^translate\(.+\) rotate\(.+\) scale\(.+\) translate\(-18 -18\) rotate\((0|90|180|270) 18 18\)/,
    )
    expect(drawing('sq|2026-10-19')).toBe(drawing('sq|2026-10-19'))
    expect(drawing('sq|2026-10-20')).not.toBe(drawing('sq|2026-10-19'))
    // The count and the box stay upright.
    const counted = mount(DayMark, {
      props: { ...PROPS, mark: 'great-solid', count: 2, sets: 2, seed: 'sq|2026-10-19' },
    })
    expect(counted.get('[data-slot="day-mark-count"]').attributes('transform')).toBeUndefined()
    expect(counted.get('[data-slot="day-mark-outline"]').attributes('transform')).toBeUndefined()
  })

  it('tells Backspace and Delete apart, and names them as its shortcuts (K201)', async () => {
    const wrapper = mount(DayMark, { props: PROPS })
    const button = wrapper.get('button')
    expect(button.attributes('aria-keyshortcuts')).toBe('Backspace Delete')
    await button.trigger('keydown', { key: 'Backspace' })
    await button.trigger('keydown', { key: 'Delete' })
    await button.trigger('keydown', { key: 'a' })
    expect(wrapper.emitted('toggle')).toEqual([['back'], ['empty']])
  })

  it('takes a tap, a long press and a scroll from the pointer, and keeps back the menu (K201)', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mount(DayMark, { props: PROPS })
      const button = wrapper.get('button')
      // jsdom has no PointerEvent: a MouseEvent stands in, with the pointer where it says.
      const fire = (type: string, y = 0) =>
        button.element.dispatchEvent(
          new MouseEvent(type, { bubbles: true, clientX: 0, clientY: y }),
        )
      // A tap: counted as it lifts, and its click not again.
      fire('pointerdown')
      fire('pointerup')
      await button.trigger('click')
      // A long press: back as soon as it is long enough.
      fire('pointerdown')
      vi.advanceTimersByTime(LONG_PRESS_MS)
      fire('pointerup')
      // A press that becomes a scroll, one the browser cancels and one dragged off: nothing.
      fire('pointerdown')
      fire('pointermove', MOVE_PX + 1)
      fire('pointerup')
      fire('pointerdown')
      fire('pointercancel')
      fire('pointerdown')
      fire('pointerleave')
      vi.advanceTimersByTime(LONG_PRESS_MS)
      expect(wrapper.emitted('toggle')).toEqual([['add'], ['back']])
      const menu = new Event('contextmenu', { cancelable: true })
      button.element.dispatchEvent(menu)
      expect(menu.defaultPrevented).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('emits toggle on click', async () => {
    const wrapper = mount(DayMark, { props: PROPS })
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('toggle')).toHaveLength(1)
  })

  it('shows the folded corner and says "has a note" only when a note exists', async () => {
    const wrapper = mount(DayMark, { props: PROPS })
    expect(wrapper.find('[data-slot="note-mark"]').exists()).toBe(false)
    await wrapper.setProps({ note: true, today: true })
    const corner = wrapper.get('[data-slot="note-mark"]')
    expect(corner.attributes('aria-hidden')).toBe('true')
    expect(corner.classes()).toEqual(expect.arrayContaining(['absolute', 'top-0', 'right-0']))
    expect(wrapper.get('button').attributes('aria-label')).toBe(
      'Squats, Thursday 22 October, today, has a note',
    )
  })

  it('adds the day’s amount to a counted day’s name in a week whose amount changed (K287)', () => {
    const day = { name: 'Push Ups', date: 'Tuesday 15 December', mark: 'great-solid' as const }
    expect(dayMarkLabel({ ...day, count: 2, sets: 2, amount: '12 reps' })).toBe(
      'Push Ups, Tuesday 15 December, 2 of 2 sets of 12 reps',
    )
    // Only on a counted day: an empty one, or a run's, has no amount to say.
    expect(
      dayMarkLabel({ name: 'Push Ups', date: 'Thursday 17 December', amount: '15 reps' }),
    ).toBe('Push Ups, Thursday 17 December')
    expect(countWords(2, 0, true, '15 reps')).toBe('1 day of recovery')
  })

  it('builds the name the same way for other views (TodayList)', () => {
    expect(dayMarkLabel({ name: 'Fish', date: 'Saturday 24 October' })).toBe(
      'Fish, Saturday 24 October',
    )
    expect(dayMarkLabel({ name: 'Fish', date: 'Saturday 24 October', note: true })).toBe(
      'Fish, Saturday 24 October, has a note',
    )
    expect(
      dayMarkLabel({ name: 'Fish', date: 'Monday 19 October', today: true, locked: true }),
    ).toBe('Fish, Monday 19 October, today, locked')
  })

  describe('a counted day (K198)', () => {
    const counted = {
      ...PROPS,
      name: 'Push-ups',
      mark: 'partial-solid' as const,
      count: 1,
      sets: 2,
    }

    it('fills the box solid in its pen in every mark set, with the count on it', () => {
      for (const set of MARK_SETS) {
        for (const [mark, count, pen] of [
          ['partial-solid', 1, MARK_PENS.partial],
          ['great-solid', 2, MARK_PENS.great],
        ] as const) {
          const wrapper = mount(DayMark, { props: { ...counted, set, mark, count } })
          const fill = wrapper.get('[data-slot="day-mark-stroke"]')
          expect(fill.attributes('data-drawing')).toBe('solid')
          expect(fill.attributes('d')).toBe(MARK_DRAWINGS.solid)
          expect(fill.classes()).toContain(pen)
          expect(wrapper.find('[data-slot="day-mark-symbol"]').exists()).toBe(false)
          const text = wrapper.get('[data-slot="day-mark-count"]')
          expect(text.text()).toBe(String(count))
        }
      }
    })

    it('sets the count over the drawing at the pill’s size, in the serif at 700, in paper on either pen (K202, K342)', () => {
      const wrapper = mount(DayMark, { props: counted })
      const text = wrapper.get('[data-slot="day-mark-count"]')
      // HTML text, not the drawing's: a drawing's text can only scale with the drawing.
      expect(text.element.tagName).toBe('SPAN')
      expect(wrapper.find('svg text').exists()).toBe(false)
      expect(text.classes()).toEqual(
        expect.arrayContaining([
          'text-(length:--detail-text)',
          'font-serif',
          'font-bold',
          'text-canvas',
          'absolute',
          'inset-0',
          'place-items-center',
          'pointer-events-none',
        ]),
      )
      expect(text.classes().join(' ')).not.toMatch(/text-ink|on-ink/)
      expect(text.attributes('aria-hidden')).toBe('true')
      // Over the box, in the button beside the drawing, so the box's line never crosses it.
      const button = wrapper.get('button')
      expect(button.classes()).toContain('relative')
      const order = [...button.element.children].map((n) => n.getAttribute('data-slot'))
      expect(order).toEqual(['day-mark-box', 'day-mark-count'])
    })

    it('keeps the count in the drawing where it is drawn alone, half its height (the Marks setting)', () => {
      const alone = mount(DayMarkDrawing, { props: { mark: 'great-solid', count: 2 } })
      const text = alone.get('[data-slot="day-mark-count"]')
      expect(text.element.tagName).toBe('text')
      expect(text.attributes('font-size')).toBe('18')
      expect(text.attributes('text-anchor')).toBe('middle')
      const order = alone.findAll('svg > *').map((n) => n.attributes('data-slot'))
      expect(order.slice(-2)).toEqual(['day-mark-outline', 'day-mark-count'])
    })

    it('scales with its cell when it fills one, as the drawing does', () => {
      const wrapper = mount(DayMark, { props: { ...counted, fill: true } })
      expect(wrapper.get('[data-slot="day-mark-box"]').classes()).toContain(FILL_DRAWING)
      expect(wrapper.get('[data-slot="day-mark-box"]').attributes('viewBox')).toBe('0 0 36 36')
    })

    it('says its count against the item’s sets in place of the kind, and is pressed', () => {
      const button = mount(DayMark, { props: { ...counted, today: true } }).get('button')
      expect(button.attributes('aria-label')).toBe(
        'Push-ups, Thursday 22 October, today, 1 of 2 sets',
      )
      expect(button.attributes('aria-pressed')).toBe('true')
      expect(
        dayMarkLabel({
          name: 'Squats',
          date: 'Monday 19 October',
          mark: 'great-solid',
          count: 3,
          sets: 3,
          note: true,
        }),
      ).toBe('Squats, Monday 19 October, has a note, 3 of 3 sets')
      // An item that has no sets now still says what was counted.
      expect(
        dayMarkLabel({ name: 'Dips', date: 'Monday 19 October', mark: 'great-solid', count: 1 }),
      ).toBe('Dips, Monday 19 October, 1 set')
      expect(
        dayMarkLabel({
          name: 'Dips',
          date: 'Monday 19 October',
          mark: 'great-solid',
          count: 2,
          sets: 0,
        }),
      ).toBe('Dips, Monday 19 October, 2 sets')
    })

    it('counts against 1 set in the singular, at it and past it (K207)', () => {
      const day = { name: 'Deep Squats', date: 'Monday 19 October', mark: 'great-solid' as const }
      expect(dayMarkLabel({ ...day, count: 1, sets: 1 })).toBe(
        'Deep Squats, Monday 19 October, 1 of 1 set',
      )
      expect(dayMarkLabel({ ...day, count: 2, sets: 1 })).toBe(
        'Deep Squats, Monday 19 October, 2 of 1 set',
      )
      // More sets keep their words.
      expect(dayMarkLabel({ ...day, count: 1, sets: 2 })).toBe(
        'Deep Squats, Monday 19 October, 1 of 2 sets',
      )
      expect(dayMarkLabel({ ...day, count: 3, sets: 2 })).toBe(
        'Deep Squats, Monday 19 October, 3 of 2 sets',
      )
    })

    it('draws a day without a count exactly as before, and never a count on an empty day', () => {
      const plain = mount(DayMark, {
        props: { ...PROPS, mark: 'partial-solid', set: 'ticks', sets: 2 },
      })
      expect(plain.find('[data-slot="day-mark-count"]').exists()).toBe(false)
      expect(plain.find('[data-slot="day-mark-symbol"]').exists()).toBe(true)
      expect(plain.get('button').attributes('aria-label')).toBe(
        'Squats, Thursday 22 October, partly done',
      )
      const empty = mount(DayMark, { props: { ...PROPS, count: 2, sets: 2 } })
      expect(empty.find('[data-slot="day-mark-count"]').exists()).toBe(false)
      expect(empty.get('button').attributes('aria-pressed')).toBe('false')
    })
  })

  describe('a run’s day (K240)', () => {
    const run = {
      ...PROPS,
      name: 'Run',
      mark: 'great-solid' as const,
      sets: 1,
      recovery: true,
    }

    it('draws its days of recovery, its count less one, on the green fill in every set', () => {
      for (const set of MARK_SETS) {
        for (const count of [1, 2, 3, 4]) {
          const wrapper = mount(DayMark, { props: { ...run, set, count } })
          const fill = wrapper.get('[data-slot="day-mark-stroke"]')
          expect(fill.attributes('data-drawing')).toBe('solid')
          expect(fill.classes()).toContain(MARK_PENS.great)
          expect(wrapper.get('[data-slot="day-mark-count"]').text()).toBe(String(count - 1))
        }
      }
    })

    it('says its days of recovery in the name', () => {
      const name = (count: number) =>
        mount(DayMark, { props: { ...run, count } })
          .get('button')
          .attributes('aria-label')
      expect(name(1)).toBe('Run, Thursday 22 October, Easy run, 0 days of recovery')
      expect(name(2)).toBe('Run, Thursday 22 October, 1 day of recovery')
      expect(name(4)).toBe('Run, Thursday 22 October, 3 days of recovery')
    })

    it('shows a stray count above 3 days as no count, as the API drops it', () => {
      const wrapper = mount(DayMark, { props: { ...run, count: 9 } })
      expect(wrapper.find('[data-slot="day-mark-count"]').exists()).toBe(false)
      expect(wrapper.get('button').attributes('aria-label')).not.toContain('recovery')
    })

    it('words a count as days of recovery only for a run', () => {
      expect(recoveryWords(1)).toBe('Easy run, 0 days of recovery')
      expect(recoveryWords(3)).toBe('2 days of recovery')
      expect(countWords(2, 1, true)).toBe('1 day of recovery')
      expect(countWords(2, 1)).toBe('2 of 1 set')
    })

    it('draws an empty run’s box empty, and small in Recent weeks with its days', () => {
      const empty = mount(DayMark, { props: { ...run, mark: null, count: 0 } })
      expect(empty.find('[data-slot="day-mark-count"]').exists()).toBe(false)
      const small = mount(DayMarkDrawing, {
        props: { mark: 'great-solid', count: 1, recovery: true, small: true },
      })
      expect(small.get('[data-slot="day-mark-count"]').text()).toBe('0')
      expect(small.get('[data-slot="day-mark-count"]').attributes('font-size')).toBe('27')
    })
  })
})

describe('DayMark press animation (K204)', () => {
  const played: Element[] = []
  const stub = (): void => {
    played.length = 0
    Element.prototype.animate = function (this: Element) {
      played.push(this)
      return { onfinish: null } as unknown as Animation
    }
  }
  afterEach(() => {
    delete (Element.prototype as { animate?: unknown }).animate
  })
  const COUNTED = { ...PROPS, mark: 'partial-solid' as const, count: 1, sets: 3 }

  /**
   * A box whose presses change it as the store does, in the same tick as the emit: each toggle
   * applies the next of `changes` (or nothing, as a press that changes nothing).
   */
  function mountBox(props: Record<string, unknown>, changes: Record<string, unknown>[] = []) {
    const wrapper: VueWrapper = mount(DayMark, {
      props: {
        ...PROPS,
        ...props,
        onToggle: () => {
          const next = changes.shift()
          if (next) void wrapper.setProps(next)
        },
      },
    })
    return wrapper
  }
  async function press(wrapper: VueWrapper, key?: string): Promise<void> {
    const button = wrapper.get('button')
    if (key) await button.trigger('keydown', { key })
    else await button.trigger('click')
    await nextTick()
  }

  it('plays the chosen animation when a press adds a set, over the box, in its pen', async () => {
    stub()
    const wrapper = mountBox({ ...COUNTED, animation: 'ripple' }, [
      { count: 2 },
      { count: 3, mark: 'great-solid' },
    ])
    const button = wrapper.get('button')
    await press(wrapper)
    expect(wrapper.emitted('toggle')![0]).toEqual(['add'])
    const layer = () => button.findAll('[data-slot="press-animation"]')
    expect(layer()).toHaveLength(1)
    expect((layer()[0]!.element as HTMLElement).style.color).toBe('var(--pen-partial)')
    expect(button.classes()).toContain('relative')
    await press(wrapper)
    expect((layer()[1]!.element as HTMLElement).style.color).toBe('var(--pen)')
  })

  it('plays nothing for None, the default, or a press that changed nothing', async () => {
    stub()
    await press(mountBox(COUNTED, [{ count: 2 }]))
    expect(played).toHaveLength(0)
    await press(mountBox({ ...COUNTED, count: 20, mark: 'great-solid', animation: 'pop' }))
    expect(played).toHaveLength(0)
  })

  it('plays nothing for a step back or an empty, nor for a locked day', async () => {
    stub()
    const wrapper = mountBox({ ...COUNTED, count: 2, animation: 'pop' }, [
      { count: 1 },
      { count: 0, mark: null },
    ])
    await press(wrapper, 'Backspace')
    await press(wrapper, 'Delete')
    expect(played).toHaveLength(0)
    await press(mountBox({ ...COUNTED, animation: 'pop', locked: true }, [{ count: 2 }]))
    expect(played).toHaveLength(0)
  })

  it('on a day without sets, plays when a press lands on great, not on a partial step', async () => {
    stub()
    const wrapper = mountBox({ animation: 'pop' }, [{ mark: 'great' }, { mark: 'partial' }])
    await press(wrapper)
    expect(played).toEqual([wrapper.get('svg').element])
    await press(wrapper)
    expect(played).toHaveLength(1)
  })
})

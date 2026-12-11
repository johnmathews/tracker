import { afterEach, describe, expect, it, vi } from 'vitest'
import { DAY_SLIDE, playDaySlide, takeDays } from '@/lib/daySlide'

type Animate = (frames: Keyframe[], timing: KeyframeAnimationOptions) => Animation

/** A grid of one row, `days` columns `colW` wide after a names column `nameW` wide. */
function grid(days = 7, colW = 100, nameW = 300): HTMLElement {
  document.body.innerHTML = `<section><table role="grid" aria-label="Exercises" data-testid="exercise-grid">
    <thead><tr><th>names</th>${'<th data-testid="day-head">Mon</th>'.repeat(days)}</tr></thead>
    <tbody><tr><th id="row-name">Push-ups</th>${'<td role="gridcell"><button data-testid="b">x</button></td>'.repeat(days)}</tr></tbody>
  </table></section>`
  const table = document.querySelector<HTMLElement>('table')!
  const heads = [...table.querySelectorAll<HTMLElement>('[data-testid="day-head"]')]
  heads.forEach((h, i) => {
    h.getBoundingClientRect = () =>
      ({ left: nameW + i * colW - table.scrollLeft, width: colW }) as DOMRect
  })
  table.getBoundingClientRect = () => ({ left: 0, top: 0, width: nameW + days * colW }) as DOMRect
  Object.defineProperties(table, {
    offsetLeft: { value: 20 },
    offsetTop: { value: 40 },
    offsetWidth: { value: nameW + days * colW },
    offsetHeight: { value: 500 },
  })
  return table
}

/** Records every animate() call on any element, and lets a test finish them. */
function recordAnimations() {
  const calls: { el: Element; frames: Keyframe[]; timing: KeyframeAnimationOptions }[] = []
  const finish: (() => void)[] = []
  const played: { onfinish: null | (() => void); cancel: () => void }[] = []
  const animate = vi.fn<Animate>(function (this: Element, frames, timing) {
    calls.push({ el: this, frames, timing })
    const a = { onfinish: null as null | (() => void), cancel: vi.fn<() => void>() }
    played.push(a)
    finish.push(() => a.onfinish?.())
    return a as unknown as Animation
  })
  Element.prototype.animate = animate as unknown as Element['animate']
  return { calls, played, finish: () => finish.forEach((f) => f()) }
}

afterEach(() => {
  delete (Element.prototype as Partial<Element>).animate
  document.body.innerHTML = ''
})

describe('the days sliding when the week moves (K249)', () => {
  it('slides the old days out and the new ones in from the right going on, over the days only', () => {
    const table = grid()
    const before = takeDays(table)
    const { calls, finish } = recordAnimations()
    playDaySlide(table, before, 7, false)
    const overlay = document.querySelector<HTMLElement>('[data-slot="day-slide"]')!
    // Beside the grid, over its days: from the end of the names to the grid's right edge.
    expect(overlay.previousElementSibling).toBe(table)
    expect(overlay.getAttribute('aria-hidden')).toBe('true')
    expect(overlay.style.left).toBe('320px')
    expect(overlay.style.top).toBe('40px')
    expect(overlay.style.width).toBe('700px')
    const copies = [...overlay.querySelectorAll<HTMLElement>('table')]
    expect(copies).toHaveLength(2)
    expect(copies.map((c) => c.style.left)).toEqual(['-300px', '400px'])
    // A copy has no names a test or a label could find twice.
    expect(overlay.querySelector('[data-testid], [id], [aria-label]')).toBeNull()
    expect(copies.every((c) => c.hasAttribute('data-slide-copy'))).toBe(true)
    // The grid's own days hide while the copies play.
    expect(table.hasAttribute('data-sliding')).toBe(true)
    const [slide] = calls
    expect(slide!.el.getAttribute('data-slot')).toBe('day-strip')
    expect(slide!.frames).toEqual([
      { transform: 'translateX(0px)' },
      { transform: 'translateX(-700px)' },
    ])
    expect(slide!.timing).toMatchObject({ duration: DAY_SLIDE.duration, easing: DAY_SLIDE.easing })
    expect(DAY_SLIDE).toMatchObject({ duration: 720, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' })
    finish()
    expect(document.querySelector('[data-slot="day-slide"]')).toBeNull()
    expect(table.hasAttribute('data-sliding')).toBe(false)
  })

  it('cancels a slide the next move cuts short, so its end never uncovers the next one’s days', () => {
    const table = grid()
    const { played } = recordAnimations()
    const stopFirst = playDaySlide(table, takeDays(table), 7, false)!
    stopFirst()
    expect(played[0]!.cancel).toHaveBeenCalled()
    expect(played[0]!.onfinish).toBeNull()
    playDaySlide(table, takeDays(table), 7, false)
    expect(document.querySelectorAll('[data-slot="day-slide"]')).toHaveLength(1)
    // The first slide's end, had it run on, leaves the second slide's mark alone.
    stopFirst()
    expect(table.hasAttribute('data-sliding')).toBe(true)
    played[1]!.onfinish?.()
    expect(table.hasAttribute('data-sliding')).toBe(false)
    expect(document.querySelector('[data-slot="day-slide"]')).toBeNull()
  })

  it('keeps the old days at their own height when the new window has more rows or fewer', () => {
    const table = grid()
    // The window before held fewer rows: its grid was 300px tall, the new one is 500px.
    const before = { ...takeDays(table), height: 300 }
    recordAnimations()
    playDaySlide(table, before, 7, false)
    const [old, now] = [...document.querySelectorAll<HTMLElement>('[data-slot="day-slide"] table')]
    expect(old!.style.height).toBe('300px')
    expect(now!.style.height).toBe('500px')
    expect(document.querySelector<HTMLElement>('[data-slot="day-slide"]')!.style.height).toBe(
      '540px',
    )
  })

  it('brings the new days in from the left going back, by the days moved when fewer than shown', () => {
    const table = grid(14, 50)
    const before = takeDays(table)
    const { calls } = recordAnimations()
    playDaySlide(table, before, -7, false)
    const copies = [...document.querySelectorAll<HTMLElement>('[data-slot="day-slide"] table')]
    expect(copies.map((c) => c.style.left)).toEqual(['-300px', '-650px'])
    expect(calls[0]!.frames).toEqual([
      { transform: 'translateX(0px)' },
      { transform: 'translateX(350px)' },
    ])
  })

  it('moves no further than the days shown for a jump of weeks', () => {
    const table = grid()
    const before = takeDays(table)
    const { calls } = recordAnimations()
    playDaySlide(table, before, -28, false)
    expect(calls[0]!.frames.at(-1)).toEqual({ transform: 'translateX(700px)' })
  })

  it('keeps a scrolled grid’s place in each copy, and starts its days at its left edge', () => {
    const table = grid(14, 50, 0)
    table.scrollLeft = 350
    const before = takeDays(table)
    table.scrollLeft = 200
    recordAnimations()
    playDaySlide(table, before, 7, false)
    const [old, now] = [...document.querySelectorAll<HTMLElement>('[data-slot="day-slide"] table')]
    expect(old!.scrollLeft).toBe(350)
    expect(now!.scrollLeft).toBe(200)
    expect(document.querySelector<HTMLElement>('[data-slot="day-slide"]')!.style.left).toBe('20px')
  })

  it('fades the new days in where they land under reduced motion, 280ms (K271), with nothing moving', () => {
    const table = grid()
    const before = takeDays(table)
    const { calls, finish } = recordAnimations()
    playDaySlide(table, before, 7, true)
    const copies = [...document.querySelectorAll<HTMLElement>('[data-slot="day-slide"] table')]
    expect(copies).toHaveLength(1)
    expect(copies[0]!.style.left).toBe('-300px')
    expect(calls).toHaveLength(1)
    expect(calls[0]!.el).toBe(copies[0])
    expect(calls[0]!.frames).toEqual([{ opacity: 0 }, { opacity: 1 }])
    expect(calls[0]!.timing).toMatchObject({ duration: 280 })
    finish()
    expect(document.querySelector('[data-slot="day-slide"]')).toBeNull()
  })

  it('stops at once when stopped, as a new move starts', () => {
    const table = grid()
    const before = takeDays(table)
    recordAnimations()
    const stop = playDaySlide(table, before, 7, false)!
    stop()
    expect(document.querySelector('[data-slot="day-slide"]')).toBeNull()
    expect(table.hasAttribute('data-sliding')).toBe(false)
  })

  it('plays nothing without animate (jsdom, old browsers), for no move, or with no days', () => {
    const table = grid()
    expect(playDaySlide(table, takeDays(table), 7, false)).toBeNull()
    recordAnimations()
    expect(playDaySlide(table, takeDays(table), 0, false)).toBeNull()
    const empty = grid(0)
    expect(playDaySlide(empty, takeDays(empty), 7, false)).toBeNull()
    expect(document.querySelector('[data-slot="day-slide"]')).toBeNull()
  })
})

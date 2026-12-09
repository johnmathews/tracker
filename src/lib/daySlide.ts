/**
 * The days sliding when the week or the window moves (K249, mockup 261209-week-shade-slide,
 * option A at John's slower timing). Vue has already drawn the new days when this plays, so it
 * slides two copies of the grid instead: the one taken before the move, and one of the grid as it
 * is now. They sit side by side in a strip, in a box over the grid's day columns only, so the
 * names' column stays still. The strip moves by the days moved, no further than the days shown,
 * 360ms, easing out: going on, the old days leave to the left and the new come in from the right;
 * going back, the other way. The grid's own days hide meanwhile (`data-sliding`, main.css), and
 * the box goes when the strip lands, leaving the real grid in the copy's place.
 *
 * Under reduced motion nothing moves: the copy of the new days fades in where it lands, 140ms
 * (K250). Where `animate` is missing (jsdom, very old browsers) nothing plays.
 *
 * The copies are aria-hidden and inert, and carry no id, test id or label, so nothing finds a
 * grid twice. They stay inside the planner's screen beside the grid, so they size as it does.
 */

export const DAY_SLIDE = {
  /** The slide, in ms. */
  duration: 360,
  /** Quick off the mark, settling into place. */
  easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
  /** The fade under reduced motion, in ms. */
  fade: 140,
} as const

/** The grid as it was before a move: a copy, and how far it was scrolled sideways. */
export interface DaysBefore {
  copy: HTMLElement
  scroll: number
}

export function takeDays(table: HTMLElement): DaysBefore {
  return { copy: table.cloneNode(true) as HTMLElement, scroll: table.scrollLeft }
}

function asCopy(copy: HTMLElement, left: number, width: number, height: number): HTMLElement {
  copy.setAttribute('data-slide-copy', '')
  for (const el of [copy, ...copy.querySelectorAll('[id], [data-testid], [aria-label]')]) {
    el.removeAttribute('id')
    el.removeAttribute('data-testid')
    el.removeAttribute('aria-label')
  }
  Object.assign(copy.style, {
    position: 'absolute',
    top: '0px',
    left: `${left}px`,
    width: `${width}px`,
    height: `${height}px`,
    margin: '0px',
  })
  return copy
}

/**
 * Plays the slide of `table`'s days by `by` days (back negative), from the copy in `before`.
 * Returns what stops it at once, for a move that comes before it lands; null when nothing plays.
 */
export function playDaySlide(
  table: HTMLElement,
  before: DaysBefore,
  by: number,
  reduced: boolean,
): (() => void) | null {
  if (typeof table.animate !== 'function' || by === 0) return null
  const heads = table.querySelectorAll<HTMLElement>('[data-testid="day-head"]')
  const first = heads[0]
  if (!first) return null
  const head = first.getBoundingClientRect()
  // Where the days start, across the whole grid: past the names on a laptop; at the left edge on
  // a phone, where the names have lines of their own, even when the grid is scrolled sideways.
  const dayLeft = Math.max(0, head.left - table.getBoundingClientRect().left + table.scrollLeft)
  const width = table.offsetWidth
  const height = table.offsetHeight
  const shift = Math.min(Math.abs(by), heads.length) * head.width
  const way = by > 0 ? 1 : -1

  const box = document.createElement('div')
  box.setAttribute('data-slot', 'day-slide')
  box.setAttribute('aria-hidden', 'true')
  box.inert = true
  Object.assign(box.style, {
    position: 'absolute',
    left: `${table.offsetLeft + dayLeft}px`,
    top: `${table.offsetTop}px`,
    width: `${width - dayLeft}px`,
    // Room below the grid for a rest day's foot (K230).
    height: `${height + 40}px`,
    overflow: 'hidden',
    pointerEvents: 'none',
  })
  const strip = document.createElement('div')
  strip.setAttribute('data-slot', 'day-strip')
  Object.assign(strip.style, { position: 'absolute', inset: '0px' })
  box.append(strip)

  const now = asCopy(table.cloneNode(true) as HTMLElement, -dayLeft, width, height)
  const old = asCopy(before.copy, -dayLeft, width, height)
  if (reduced) strip.append(now)
  else {
    now.style.left = `${-dayLeft + way * shift}px`
    strip.append(old, now)
  }
  table.after(box)
  table.setAttribute('data-sliding', '')
  old.scrollLeft = before.scroll
  now.scrollLeft = table.scrollLeft

  const stop = () => {
    box.remove()
    table.removeAttribute('data-sliding')
  }
  const played = reduced
    ? now.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DAY_SLIDE.fade })
    : strip.animate(
        [{ transform: 'translateX(0px)' }, { transform: `translateX(${-way * shift}px)` }],
        { duration: DAY_SLIDE.duration, easing: DAY_SLIDE.easing },
      )
  played.onfinish = stop
  return stop
}

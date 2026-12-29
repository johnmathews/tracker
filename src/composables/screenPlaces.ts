import { type Reach, type Span, stopOffsets, stuckAt } from '@/composables/screenGestures'

/*
 * Where the planner's screens stand on the page, and the marks and styles the sprint puts on them.
 * It reads and marks the page, and never moves it (but for unguard, which keeps it in place).
 */

/** The screens and the copies beyond each end (K100), in page order. */
export const SCREENS_AND_COPIES = '[data-planner-screen], [data-snap-copy]'

/**
 * A modal over the page: a dialog, a sheet, an ask (each `aria-modal`). The wheel is the browser's
 * while one is open, so it scrolls what is in the modal, and the screens behind it stay put: a
 * push behind Delete tracker's ask would move the page on, and the ask name another tracker. A
 * popover (a note) isn't modal: the wheel still moves the page under it.
 */
export const MODAL_OVER_THE_PAGE = '[aria-modal="true"], [role="alertdialog"]'

/**
 * The elements whose inline style the edge push sets on a touch screen (K345): the screens and
 * copies it moves, the day names it holds and the snap points it sets aside. A change to their
 * style is no change to what a copy shows, so the copies aren't made afresh for one.
 */
export const pullStyled = new WeakSet<Element>()
export function setStyle(el: HTMLElement, property: string, value: string): void {
  pullStyled.add(el)
  if (value) el.style.setProperty(property, value)
  else el.style.removeProperty(property)
  if (!el.style.length) el.removeAttribute('style')
}

/**
 * The snap points set aside while a touch the edge push didn't take runs (K345, rule 1): every
 * screen and copy but the one the touch began on, with their marks. The browser's own snap then
 * brings a fling that went past that screen's edge after the finger lifted back to it, in one
 * smooth movement, so a swipe that scrolls a tracker never also moves on. One past the edge as the
 * finger lifts is the script's (overrun). Put back once the page rests, or when a sprint (an
 * arrow's) takes the page somewhere.
 */
let guarded: HTMLElement[] = []
export function guard(keep: HTMLElement): void {
  unguard()
  for (const el of document.querySelectorAll<HTMLElement>(SCREENS_AND_COPIES)) {
    if (el === keep) continue
    const marks = el.querySelectorAll<HTMLElement>(
      ':scope > [data-snap-top], :scope > [data-snap-stop]',
    )
    for (const at of [el, ...marks]) {
      setStyle(at, 'scroll-snap-align', 'none')
      guarded.push(at)
    }
  }
}
/**
 * Put the snap points back, with the page where it was. WebKit on an iPhone can move the page as
 * they come back: on John's it went from the last tracker's top to the top of the page, and the
 * script, finding it there, glided on to another tracker (2026-12-22). So the page is laid out at
 * once, and put back if that moved it.
 */
export function unguard(): void {
  if (!guarded.length) return
  const y = window.scrollY
  for (const el of guarded) setStyle(el, 'scroll-snap-align', '')
  guarded = []
  document.documentElement.getBoundingClientRect() // lays the page out
  if (Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y, behavior: 'instant' })
}

/**
 * A row of day names a pull moves (K344, K345): a grid's sticky heading row, or a sideways grid's
 * copy of it, measured as the pull begins: where it stands (`at`), where it would stand unstuck
 * (`from`), the lowest it can stand inside its grid (`to`), and the line it sticks at.
 */
export type Head = { el: HTMLElement; at: number; from: number; to: number; line: number }

/**
 * The rows of day names in `screens` that stick (K344), measured (Head). The browser places a
 * sticky row for where the page has scrolled, and a pull moves the screens without scrolling, so
 * it stands each one where it would stick were the screens scrolled there (stretch). One it
 * doesn't stand where stuckAt says moves with its screen.
 */
export function measureHeads(screens: HTMLElement[]): Head[] {
  const heads: Head[] = []
  const px = (v: string) => parseFloat(v) || 0
  for (const screen of screens)
    for (const el of screen.querySelectorAll<HTMLElement>(
      '[data-week-grid] thead > tr, [data-slot="day-names-copy"]',
    )) {
      const style = getComputedStyle(el)
      const box = el.getBoundingClientRect()
      if (style.position !== 'sticky' || !box.height) continue
      // Its grid holds it: the table for a heading row, the grid's place for the copy.
      const grid = el.matches('tr') ? el.closest<HTMLElement>('[data-week-grid]') : el.parentElement
      if (!grid) continue
      const g = grid.getBoundingClientRect()
      const gs = getComputedStyle(grid)
      const from = g.top + px(gs.borderTopWidth) + px(gs.paddingTop) + px(style.marginTop)
      const to =
        g.bottom -
        px(gs.borderBottomWidth) -
        px(gs.paddingBottom) -
        px(style.marginBottom) -
        box.height
      const line = px(style.top)
      if (Math.abs(stuckAt(from, to, line) - box.top) > 1.5) continue
      heads.push({ el, at: box.top, from, to, line })
    }
  return heads
}

/** A screen's or a copy's place as scroll positions (K345), and the element. */
export type Placed = Reach & { el: HTMLElement }

export const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
/**
 * A touch screen (a phone, an iPad without a trackpad): there the browser snaps between the
 * screens itself (main.css, K98), with `scroll-snap-stop: always`, so a swipe moves one screen
 * and its momentum is the browser's own. A script setting the position each frame fights iOS's
 * momentum and jitters. The script only turns a slow drag sooner than the snap would (K103).
 */
export const touchSnaps = () =>
  window.matchMedia?.('(hover: none) and (pointer: coarse)').matches ?? false

/**
 * The height of what stays at the top over the screens: the week fixed above the week's screens
 * (K88), or Edit plan's sticky bar (K99); 0 where neither is (a short screen). A screen rests just
 * under it, so it is taken off the window's top.
 */
export function bandHeight(): number {
  for (const slot of ['week-band', 'bar']) {
    const band = document.querySelector<HTMLElement>(`[data-slot="${slot}"]`)
    if (band && getComputedStyle(band).position === 'sticky') {
      return band.getBoundingClientRect().height
    }
  }
  return 0
}

/**
 * What stays over `el` once its screen's top has gone under the band (K344): its grid's day names,
 * which stick there, for a box, a name or a group's heading in the grid's rows. 0 for the day names
 * themselves and outside a grid.
 */
export function headOver(el: Element): number {
  const grid = el.closest('[data-week-grid]')
  if (!grid || el.closest('thead')) return 0
  return grid.querySelector('thead > tr')?.getBoundingClientRect().height ?? 0
}

/**
 * The open groups on `screen` (K277, K279) as `stopOffsets` takes them (K403), as offsets from the
 * screen's top: each from its heading's top, less its grid's day names, which stay over it once the
 * screen's top has gone under the band (K344), to its last activity's foot. A row is `display:
 * contents` on screen, so its box is its drawn cells'; a cell not drawn (an open heading's days,
 * folded) has an empty box and is left out. None where nothing is laid out (jsdom).
 */
export function openGroupSpans(screen: Element): Span[] {
  const top = screen.getBoundingClientRect().top
  const spans: Span[] = []
  const headings = screen.querySelectorAll<HTMLTableRowElement>('tr[data-group-row][data-open]')
  for (const heading of headings) {
    const key = heading.dataset.rowGroup
    const members = [...(heading.parentElement?.children ?? [])].filter(
      (row): row is HTMLTableRowElement =>
        row instanceof HTMLTableRowElement &&
        row.hasAttribute('data-member') &&
        row.dataset.rowGroup === key,
    )
    const boxes = [heading, ...members]
      .flatMap((row) => [...row.cells].map((cell) => cell.getBoundingClientRect()))
      .filter((box) => box.width || box.height)
    if (!boxes.length) continue
    spans.push({
      top: Math.min(...boxes.map((box) => box.top)) - top - headOver(heading),
      bottom: Math.max(...boxes.map((box) => box.bottom)) - top,
    })
  }
  return spans
}

/**
 * The positions a touch screen's snap lets the page rest at on `screen` (K98, K101): its top under
 * the band, then each of its stops (`stopOffsets`, its open groups' too, K403), in page
 * coordinates. The same as `layStops` lays, so the app's own moves rest where a swipe can.
 */
export function snapsOn(screen: Element, band: number, height: number): number[] {
  const box = screen.getBoundingClientRect()
  const first = box.top + window.scrollY - band
  const stops = stopOffsets(box.height, height - band, openGroupSpans(screen))
  return [first, ...stops.map((at) => first + at)]
}

/**
 * The snap position on `screen` nearest `top` that shows `at` whole below the band and `head`, else
 * the nearest of them all; in page coordinates.
 */
export function snapShowing(screen: Element, at: Span, top: number, head: number): number {
  const band = bandHeight()
  const height = window.innerHeight
  const shows = (p: number) => at.top - p >= band + head - 0.5 && at.bottom - p <= height + 0.5
  const snaps = snapsOn(screen, band, height)
  const showing = snaps.filter(shows)
  const list = showing.length ? showing : snaps
  return list.reduce((a, b) => (Math.abs(b - top) < Math.abs(a - top) ? b : a), list[0]!)
}

/**
 * The screen on show (K109, K115): the one showing most of itself in the window under the band,
 * of those `among` (the screens). Null where there are none.
 */
export function screenInView(among = '[data-planner-screen]'): HTMLElement | null {
  const top = bandHeight()
  let best: { shown: number; screen: HTMLElement } | null = null
  for (const screen of document.querySelectorAll<HTMLElement>(among)) {
    const box = screen.getBoundingClientRect()
    const shown = Math.min(box.bottom, window.innerHeight) - Math.max(box.top, top)
    if (shown > 0 && (!best || shown > best.shown)) best = { shown, screen }
  }
  return best?.screen ?? null
}

/**
 * Whether the page is still easing into place after Edit plan opened or closed (K210). Its screens
 * read through the page's transform until then, so the page would look as if it rested across two
 * and the sprint would move it on: the sprint waits instead.
 */
export function pageEasing(): boolean {
  const page = document.querySelector('main')
  return page?.getAnimations?.().some((a) => a.playState === 'running') ?? false
}

/**
 * The tracker on show, by its id (`data-tracker`), or null where no screen shows (K234). A copy
 * beyond an end (K92, K100) counts as its tracker's screen: as a wrap brings the copy in, the band
 * names the tracker it shows once it shows most, as for any screen, not the one the page left
 * until the page jumps onto the real one at the end (John's recording, 2026-12-20: "Strength"
 * over the copy of Beginner 5×5 the whole way).
 */
export function trackerInView(): string | null {
  return screenInView(EVERY_SCREEN)?.dataset.tracker ?? null
}

/** The screens, the copies beyond each end (K100) and a wrap's copy (K92). */
export const EVERY_SCREEN = '[data-planner-screen], [data-snap-copy], [data-wrap-copy]'
/** A tracker's screens and copies not on show (K356), and those shown at once, with no fade. */
export const OFF = 'data-tracker-off'
export const JUMP = 'data-tracker-jump'

/** Whether a screen shows in the window, under the band. */
export function inWindow(screen: HTMLElement): boolean {
  const box = screen.getBoundingClientRect()
  return box.bottom > bandHeight() && box.top < window.innerHeight
}
/** A screen of the week's (a copy beyond an end is inert, and holds no focus). */
export const SCREEN = '[data-planner-screen]'

/**
 * The tracker whose screen or copy would show most under the band with the page at `top` (K356),
 * as trackerInView reads it at rest.
 */
export function trackerAt(top: number): string | null {
  const band = bandHeight()
  const y = window.scrollY
  let best: { shown: number; id: string } | null = null
  for (const el of document.querySelectorAll<HTMLElement>(EVERY_SCREEN)) {
    const box = el.getBoundingClientRect()
    const shown =
      Math.min(box.bottom + y - top, window.innerHeight) - Math.max(box.top + y - top, band)
    const id = el.dataset.tracker
    if (id && shown > 0 && (!best || shown > best.shown)) best = { shown, id }
  }
  return best?.id ?? null
}

/**
 * A copy's grids at their screen's sideways scroll. A clone starts at the left, so a folded Last 14
 * days (K247), which opens at today on the right, would show its first days instead.
 */
export function sameScroll(copy: HTMLElement, of: HTMLElement): void {
  const from = of.querySelectorAll('[role="grid"]')
  copy.querySelectorAll('[role="grid"]').forEach((grid, i) => {
    grid.scrollLeft = from[i]!.scrollLeft
  })
}

/**
 * A copy of a screen to show beyond an end (K92, K100): the same to look at, but inert, hidden
 * from a screen reader, never printed, with no ids, and not a screen to the script.
 */
export function copyOf(screen: HTMLElement): HTMLElement {
  const copy = screen.cloneNode(true) as HTMLElement
  for (const el of [copy, ...copy.querySelectorAll('[id]')]) el.removeAttribute('id')
  for (const stop of copy.querySelectorAll('[data-snap-stop]')) stop.remove()
  copy.removeAttribute('data-planner-screen')
  copy.removeAttribute('data-snap-free')
  copy.removeAttribute(JUMP)
  copy.removeAttribute('aria-labelledby')
  copy.setAttribute('aria-hidden', 'true')
  copy.setAttribute('data-noprint', '')
  copy.inert = true
  return copy
}

/**
 * Where the page is against its ends: 1 at its foot, -1 at its top, 0 between them or when it
 * doesn't scroll at all.
 */
export function pageEnd(): 1 | -1 | 0 {
  const max = document.documentElement.scrollHeight - window.innerHeight
  if (max <= 1) return 0
  if (window.scrollY >= max - 1) return 1
  return window.scrollY <= 1 ? -1 : 0
}

import { computed, shallowRef } from 'vue'
import {
  EVERY_SCREEN,
  inWindow,
  JUMP,
  OFF,
  SCREEN,
  trackerInView,
} from '@/composables/screenPlaces'

/*
 * Only the current tracker shows (K356; John: "any tracker that isn't the currently focussed
 * tracker to be invisible … Once a scroll passes resistance and the new tracker becomes the
 * "current tracker" the it should become visible and the previous one become invisible"). The
 * current tracker is the one the band names. A move the script makes commits to the tracker it
 * goes to as it starts (sprintTo: a pull lifting past its threshold, the wheel's last click, the
 * swipe that moves on, the arrows, a wrap; glide: the browser's own smooth scroll after a touch),
 * and that tracker stays current until the move lands or stops. Any other scroll (a scrollbar
 * drag, the keyboard, a touch scroll) leaves the tracker on show current (trackerInView), so it
 * changes where that does. A pull swaps as it passes the point where it would move on, the finger
 * still down (pullTarget, a flick included): the tracker it would move on to becomes current, and
 * swaps back if the pull goes back under or a held finger's flick slows (John, 2026-12-20: "i can
 * see more than one tracker at a time if i drag the current tracker far up or far down"; his pick:
 * "Swap at the threshold"). Keyboard focus never sits on a hidden tracker: focus going into one
 * makes it current at once, and it stays current while it is in the window (`focusHeld`).
 *
 * The other trackers' screens and copies carry `data-tracker-off`, and main.css hides them on the
 * week's screens only (not Edit plan, nor a short screen, which has no band): to 0.01 of their
 * opacity, which no eye sees (two levels of 255 between ink and paper), in FADE_OUT_MS, the one
 * becoming current coming back in FADE_MS, so the two are never both half shown; at once when
 * motion is reduced or the switch is a jump (restOnScreen, focus: `data-tracker-jump` for a
 * frame). They stay laid out and in the accessibility tree, so snap points, measurements and
 * what a screen reader reads are unchanged. A clear cover lies over a hidden one (its `::after`,
 * main.css), so a tap during a move can't mark a day on a tracker no one can see, while a screen
 * reader's or the keyboard's click, which no one aims, still reaches what it names. Nothing over
 * the page (the band, the bar, a dialog, a popover) fades.
 *
 * Every switch is kept cheap for WebKit, where it falls in a finger's pull: attributes, not a style
 * sheet written afresh (WebKit restyles the whole page for a new sheet, 100ms on the week);
 * opacity 0.01, not 0 (WebKit drops a screen's painting at 0 and paints it whole again on the way
 * back, a frame of 30–110ms a switch in WebKit on the Mac, none at 0.01); and a cover, not
 * `pointer-events: none`, which every cell inherits, so WebKit restyled a hidden screen's every
 * cell, 70–140ms a switch (2026-12-20).
 */
/** How long a tracker takes to fade in, and out (K356; main.css). */
export const FADE_MS = 150
export const FADE_OUT_MS = 100

const current = shallowRef<string | null>(null)
/** The current tracker (K356), by its id: null until a screen has shown. */
export const currentTracker = computed(() => current.value)
/** The tracker a move is going to, current until it lands or stops. */
let committed: string | null = null
/**
 * Whether a pull has swapped to the tracker it would move on to, until the pull ends, and the
 * tracker current before it: none, where the pull came before any tracker was (K356).
 */
let swapped = false
let swappedFrom: string | null = null
/** The screen keyboard focus went into, current while it holds focus and is in the window. */
let focusHeld: HTMLElement | null = null
let jumpFrame = 0

/**
 * Mark every tracker's screens and copies but the current one's hidden (K356);
 * none while the current tracker has no screen on the page, so a tracker just deleted or not yet
 * drawn never leaves the week empty. `instant` shows the change at once, with no fade.
 */
function paint(instant = false): void {
  if (typeof document === 'undefined') return
  const els = [...document.querySelectorAll<HTMLElement>(EVERY_SCREEN)]
  const id = current.value
  const drawn = els.some((el) => el.dataset.tracker === id && el.matches('[data-planner-screen]'))
  if (instant) for (const el of els) if (!el.hasAttribute(JUMP)) el.setAttribute(JUMP, '')
  for (const el of els) {
    el.toggleAttribute(OFF, drawn && el.dataset.tracker !== id)
  }
  if (!instant) return
  // Drawn once without the fade, then the fade back on for the next switch.
  if (els[0]) void getComputedStyle(els[0]).opacity
  cancelAnimationFrame(jumpFrame)
  jumpFrame = requestAnimationFrame(() => {
    for (const el of document.querySelectorAll(`[${JUMP}]`)) el.removeAttribute(JUMP)
  })
}

/** Make `id` the current tracker (K356), fading, or at once when `instant`. */
export function setCurrent(id: string | null, instant = false): void {
  current.value = id
  paint(instant)
}

/**
 * The tracker on show is current (K356), unless a move is going to another, or keyboard focus is in
 * one in the window. Where no screen shows, the current tracker stays.
 */
export function followCurrent(): void {
  if (committed !== null) return
  if (focusHeld) {
    if (
      focusHeld.isConnected &&
      focusHeld.contains(document.activeElement) &&
      inWindow(focusHeld)
    ) {
      // Focus that went in out of the window, now scrolled into it (focusInto).
      const id = focusHeld.dataset.tracker
      if (id && id !== current.value) setCurrent(id, true)
      return
    }
    focusHeld = null
  }
  const seen = trackerInView()
  if (seen !== null) setCurrent(seen)
}

/** A move going to tracker `id`: current until it lands or stops (K356). */
export function commit(id: string | null): void {
  committed = id
  focusHeld = null
  if (id !== null) setCurrent(id)
}

/**
 * A move that hides the tracker keyboard focus is in (the wheel, the arrows, a pull moving on, a
 * wrap) takes focus along to the tracker it goes to (K356): to its heading, as focus goes to a new
 * page's heading, so a screen reader names the tracker, the next Tab carries on in it, and Space
 * can't press a mark no one can see. The heading takes focus for the while it holds it; nothing
 * scrolls, as the move does that.
 */
export function focusAlong(): void {
  const active = document.activeElement
  const from = active instanceof HTMLElement ? active.closest<HTMLElement>(SCREEN) : null
  const id = committed
  if (!from || id === null || from.dataset.tracker === id) return
  const screen = [...document.querySelectorAll<HTMLElement>(SCREEN)].find(
    (el) => el.dataset.tracker === id,
  )
  const heading = screen && document.getElementById(screen.getAttribute('aria-labelledby') ?? '')
  if (!heading) {
    ;(active as HTMLElement).blur()
    return
  }
  focusHeading(heading)
}

/** Focus on a screen's heading, which takes it for as long as it stays there, scrolling nothing. */
export function focusHeading(heading: HTMLElement): void {
  if (!heading.hasAttribute('tabindex')) {
    heading.setAttribute('tabindex', '-1')
    heading.addEventListener('blur', () => heading.removeAttribute('tabindex'), { once: true })
  }
  heading.focus({ preventScroll: true })
}
/** A scroll this soon after focus moved is the browser bringing the control into sight. */
export const FOCUS_MS = 200

export function uncommit(): void {
  committed = null
}

/**
 * A pull past the point where it would move on to tracker `id` (K356): `id` is current, held
 * there (committed) while the finger is down. Null, the pull back under it: the tracker current
 * before the swap is again. Either fades, or is at once with motion reduced.
 */
export function swapPull(id: string | null): void {
  if (id !== null && id !== current.value) {
    if (!swapped) [swapped, swappedFrom] = [true, current.value]
    commit(id)
  } else if (id === null && swapped) {
    const back = swappedFrom
    keepSwap()
    uncommit()
    // None was current before: the tracker on show is.
    if (back !== null) setCurrent(back)
    else followCurrent()
  }
}
/** A swapped pull moving on: the tracker it swapped to stays current (K356). */
export function keepSwap(): void {
  swapped = false
  swappedFrom = null
}

/**
 * Make tracker `id` current at once (K356), where the app has just rested the page on its screen
 * before the scroll event says so (useTrackerOnShow's `show`).
 */
export function showTracker(id: string): void {
  setCurrent(id, true)
}

/**
 * Keyboard focus going into a screen makes its tracker current at once (K356). Out of the window,
 * once the browser has scrolled it in (Tab does, after the focus event: followCurrent): a focus
 * that leaves it out (a script's, with preventScroll) never hides the tracker on show.
 */
export function focusInto(el: Element): void {
  const screen = el.closest<HTMLElement>(SCREEN)
  const id = screen?.dataset.tracker
  if (!screen || !id || id === current.value) return
  focusHeld = screen
  if (inWindow(screen)) setCurrent(id, true)
}

/**
 * Forget the current tracker and show every screen again (the app's screens going; a test's clean
 * slate).
 */
export function forgetCurrent(): void {
  cancelAnimationFrame(jumpFrame)
  current.value = null
  committed = null
  swapped = false
  swappedFrom = null
  focusHeld = null
  if (typeof document === 'undefined') return
  for (const el of document.querySelectorAll(`[${OFF}], [${JUMP}]`)) {
    el.removeAttribute(OFF)
    el.removeAttribute(JUMP)
  }
}

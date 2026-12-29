import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import { DEFAULT_WHEEL_CLICKS } from '@/lib/storage'

/*
 * Edge push (K345), on every tracker, the wrap round included (K92), and in Edit plan (K99). A
 * scroll that moves inside a tracker stops at its edge and never moves on: going down, where the
 * tracker's foot meets the window's foot; going up, where its top meets the band; a tracker that
 * fits the window has both at its rest. Moving on takes a fresh push from the edge, of the size
 * below. A gesture that moved the page and reached the edge is held there to its end, however it
 * runs: the next push takes a new swipe (SwipeWatch: one after a silence, or one begun inside the
 * last one's coasting, never in its first SWIPE_MIN_MS) or a mouse wheel's click (John: "a minimum
 * delay … between swipes for the second swipe to register as a second swipe"). A push is
 * forgotten after EDGE_RESET_MS without one, or when the wheel turns back. A mouse wheel's push is
 * a number of clicks, Settings › Labs › Wheel clicks to change tracker (K420). A gesture that moves on
 * never also scrolls the tracker it lands on. There is no hint: the page just holds while the push
 * builds (John: "a good ui should not require hints"). The wheel's push (a mouse or a trackpad) is
 * useScreenSprint's onWheel. A finger's pull, on a touch screen where the browser snaps (K98), is
 * its touch handlers: at an edge the first move past it takes the touch, the screens follow the
 * finger damped (rubberBand), and on lifting a pull of EDGE_TOUCH_SHARE of the window moves on
 * (pullTarget), as does a quick one of FLICK_SHARE, while a shorter one springs back. A touch not
 * taken scrolls its tracker and never leaves it, unless it left the page a pull's distance past the
 * tracker's edge as the finger lifted (overrun).
 */
/** A trackpad's push from the edge that moves on, as a share of the window under the band (K345). */
export const EDGE_WHEEL_SHARE = 0.3
/**
 * A finger's pull past the edge that moves on, as a share of the whole window, the band included
 * (K345; touch): 270px on a 390 × 844 iPhone. The finger's own travel counts, not the damped
 * distance the screens follow it.
 */
export const EDGE_TOUCH_SHARE = 0.32
/**
 * A quick pull moves on sooner (K345; touch): one still going at FLICK_SPEED px/ms or more, the
 * way it pulls, when the finger lifts (over the last SPEED_MS), moves on from FLICK_SHARE of the
 * whole window, as a flick turns a page on iOS. John's quick pulls on his iPhone, 232px in 102ms
 * and 171px in 119ms (0.30 and 0.22 of its 783px window), were going at 2.3 and 1.5 px/ms as they
 * lifted, and sprang back short of EDGE_TOUCH_SHARE (2026-12-19). A pull held still before it
 * lifts goes by its distance alone.
 */
export const FLICK_SPEED = 0.5
export const FLICK_SHARE = 0.12
/**
 * A pull that has swapped to the tracker it would move on to (K356; touch) swaps back only once it
 * goes SWAP_SLACK_PX back under the distance that swapped it, or its flick slows under FLICK_KEEP
 * of FLICK_SPEED, so a finger trembling at the threshold never swaps the trackers to and fro. Its
 * lift goes by the same rule: the tracker on show is the one it moves on to (pullReach).
 */
export const SWAP_SLACK_PX = 8
export const FLICK_KEEP = 0.5
/**
 * How far a finger may move before its first move decides whose the touch is (K345; touch). iOS
 * clicks no button whose touch had a move cancelled, and a tap's finger shifts a few pixels: John's
 * taps that a pull took moved 2.4px and 4.6px and clicked nothing (2026-12-19). His pulls' first
 * moves went 5px to 26px, and a move stays the page's to cancel until the browser scrolls, which a
 * move of 24px still hadn't started.
 */
export const TAP_SLOP_PX = 8
/** A push from the edge is forgotten after this long without one (K345). */
export const EDGE_RESET_MS = 650
/**
 * How long a finger's short pull takes to spring back (K345, K357; touch): the screens return to
 * their place along slideEase, as a touch slide moves. At once when motion is reduced.
 */
export const SPRING_MS = 400

/**
 * How long a slide between trackers takes on a touch screen (K357; John: "more slidy- a bit slower
 * with acceleration at the beginning and deceleration at the end"): a pull's move on, an arrow's,
 * a wrap's, along slideEase. A longer way takes longer (slideMs). A mouse or a trackpad keeps
 * SPRINT_MS, eased out.
 */
export const TOUCH_SLIDE_MS = 500

/**
 * How far a touch slide or a spring back has gone at `k` of its length (K357): the cubic ease in
 * and out, slow to start, quickest halfway, at three times the average, and slowing to a stop.
 */
export function slideEase(k: number): number {
  if (k <= 0) return 0
  if (k >= 1) return 1
  return k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2
}
/**
 * A wheel step of CLICK_PX or more, CLICK_QUIET_MS or more after the last, is a mouse wheel's click
 * (K345, K421), as is any step in lines. John's mouse on a Mac sends one step a click, of 12px
 * or 13px unless it is turned hard, 33ms apart at the closest (fixtures/mouse-wheel.json). The
 * trackpad's steps come every 8ms; of the 1255 recorded, each of those 20ms or more after the last
 * was 4px or less (fixtures/trackpad-swipes.json). A quick spin's clicks come closer still: spinClick.
 */
export const CLICK_PX = 10
export const CLICK_QUIET_MS = 25
/**
 * A click under this many pixels may yet be a trackpad swipe's first step (K421): a step of the
 * same swipe right after it says so, and its pixels then count towards the swipe's push.
 */
const SWIPE_START_PX = 50

/**
 * Whether a wheel step of `size` px, too soon after the last to be a click by CLICK_QUIET_MS, is the
 * next click of a quick spin all the same (K437): exactly the last click's size, `notch`, or a whole
 * number of them, sent as one step; or one click after a first step that held several. John's mouse on Windows sends 80px a click, most of a spin's
 * 13ms to 23ms apart (fixtures/mouse-wheel-windows.json), so those didn't count, and moving on took
 * five or six. Only from a click of SWIPE_START_PX: no swipe of the trackpad's recording starts
 * with one, and a swipe's steps change size as it goes.
 */
export function spinClick(size: number, notch: number): boolean {
  const one = Math.min(size, notch)
  const clicks = Math.max(size, notch) / one
  return one >= SWIPE_START_PX && Math.abs(clicks - Math.round(clicks)) < 0.01
}

/** How long the page must stay still before it counts as come to rest. */
export const REST_MS = 120
/** How far into the window the line between two screens must come before a moving scroll sprints. */
export const STEP_SHARE = 0.04
export const MIN_STEP_PX = 16
/** How long a sprint takes with a mouse or a trackpad, eased out (K45). */
export const SPRINT_MS = 260
/**
 * The fastest a touch slide goes, in windows a second (K345, K357; touch): a sixth of the window
 * a frame at 60Hz, at its middle. A slide further than about one and two thirds windows takes
 * longer than TOUCH_SLIDE_MS, so the move up onto a tall tracker's top, its whole length away,
 * never runs faster than the eye can follow. The browser's own smooth scroll took about a quarter
 * of a second for any distance: a third to half the window a frame on that way.
 */
export const PULL_PACE = 10

/**
 * How long a touch slide of `distance` px takes in a window `height` tall (K357): TOUCH_SLIDE_MS,
 * or longer where its middle, the fastest part of slideEase (three times the average), would go
 * faster than PULL_PACE.
 */
export function slideMs(distance: number, height: number): number {
  if (height <= 0) return TOUCH_SLIDE_MS
  return Math.max(TOUCH_SLIDE_MS, (3 * Math.abs(distance)) / ((PULL_PACE * height) / 1000))
}

/**
 * How long after a wheel event, or after a finger lifts, a scroll counts as a wheel's or a fling's
 * and may sprint at once. A fling's momentum runs on after the finger lifts. A wheel event further
 * than this after the last one starts a new gesture (K94).
 */
export const WHEEL_MS = 150
export const FLING_MS = 1200
/** A wheel step after this long a silence, and big enough, is a new click of a mouse wheel (K95). */
export const CLICK_GAP_MS = 100
/** The shortest time a wheel step is taken to cover, so a burst of steps can't read as fast. */
const MIN_STEP_MS = 8

/**
 * A wheel step after this long a silence starts a new swipe (K345). In John's recording (SwipeWatch)
 * a swipe's steps come every 7–9ms, and its coasting ends with a pause of 61–70ms before its last
 * step; his next swipe came 107ms after one's last step at the soonest. 90ms is halfway.
 */
export const SWIPE_GAP_MS = 90
/**
 * A new swipe is never found inside one in its first this long (K345; John: "a minimum delay
 * (maybe 200ms) between swipes for the second swipe to register as a second swipe"): while the
 * finger is on the pad, for 150–200ms up to its peak, a swipe's speed jumps about. John's
 * recording holds for any length up to 280ms.
 */
export const SWIPE_MIN_MS = 200
/** How far a swipe's coasting must have slowed, as a share of its peak, before a new one can build. */
const SWIPE_COAST = 0.25
/** How much faster than its slowest a new swipe must go, in px a millisecond, and twice as fast. */
const SWIPE_RISE = 1
/**
 * A step back under this many pixels, of a swipe that has moved on or is held at the edge it went
 * to, is its finger settling as it lifts (K345), not a turn (K89): the swipes John held to a stop
 * end in steps back of 1–3px, and this is twice the largest. A turn's own steps pass it by its
 * second or third.
 */
export const SETTLE_PX = 6

/**
 * Tells a trackpad's new swipe from the coasting of the last (K95, K345), fed every wheel step;
 * built on John's MacBook trackpad, recorded in Chrome (src/composables/__tests__/fixtures/
 * trackpad-swipes.json). A swipe's first 150–200ms, the finger on the pad, jumps about up to its
 * peak (`1 6 12 23 5 74 7 93 39 45 36 30 22 61 69 …`); then it coasts, its speed falling smoothly
 * over a second or more to a pixel a step, and ends with a pause of 61–70ms and a last step. A new
 * swipe starts with a step after SWIPE_GAP_MS of silence, or inside the coasting once the swipe is
 * SWIPE_MIN_MS old: there its speed has fallen to SWIPE_COAST of its peak or less, after the peak,
 * and builds again, SWIPE_RISE px a millisecond faster than its slowest since and twice as fast,
 * two steps running. Speed is the median of the last three steps', so a step the browser sends
 * doubled or nearly empty counts for nothing. The bump where macOS's coasting starts after a slow
 * lift (`… 2 1 1 1 2 3 4 4 4 4 4 5 5 …`) builds by half a pixel a millisecond; the swipe John began
 * inside another's coasting (`… 4 3 6 16 19 21 …`) by one and a half and more.
 */
export class SwipeWatch {
  /** The swipe going on, counted from 1 (0 before the first step). */
  swipe = 0
  private start = -Infinity
  private at = -Infinity
  private speeds: number[] = []
  private peak = 0
  private low = Infinity
  private rising = 0

  /** A new swipe from `now`: one found, or a turn of the wheel the other way (K89). */
  restart(now: number): void {
    this.swipe++
    this.start = now
    this.speeds = []
    this.peak = 0
    this.low = Infinity
    this.rising = 0
  }

  /** One wheel step, `size` px at `now` (ms); true when it starts a new swipe. */
  next(size: number, now: number): boolean {
    const gap = now - this.at
    this.at = now
    const speed = size / Math.max(gap, MIN_STEP_MS)
    if (gap >= SWIPE_GAP_MS) {
      this.restart(now)
      this.speeds = [speed]
      return true
    }
    this.speeds = [...this.speeds, speed].slice(-3)
    const ranked = [...this.speeds].sort((a, b) => a - b)
    const median = ranked.length === 3 ? ranked[1]! : ranked[0]!
    const builds = median >= Math.max(this.low + SWIPE_RISE, 2 * this.low)
    this.rising = builds ? this.rising + 1 : 0
    if (this.rising >= 2 && now - this.start >= SWIPE_MIN_MS) {
      this.restart(now)
      this.peak = median
      return true
    }
    if (median > this.peak) {
      // Still building to its peak: no coasting yet to build again from.
      this.peak = median
      this.low = Infinity
      this.rising = 0
    } else if (median <= SWIPE_COAST * this.peak && median < this.low) this.low = median
    return false
  }
}

/**
 * Tells a new push from the momentum of the last one (K95, K96), fed one wheel step at a time once
 * a gesture has moved: the week's sideways swipe's (K272). The screens' edge push goes by
 * SwipeWatch, built on a recording of John's trackpad, where this one took a swipe that jumps about
 * for a new one (K345). It goes by speed, a step's size over the time since the last:
 * while the page sprints the browser sends steps late and merged, a frame's worth or three at
 * once, and their sizes jump though the speed doesn't. Momentum only slows. A trackpad's new swipe
 * cuts it off, so the speed drops and then grows: once it has fallen below 70% of its peak, two
 * steps in a row at least 1.6 times the lowest since (and 6px a frame more) are a new push. A mouse
 * wheel's click comes after a silence, so a step of 10px or more, or of 4px and half as big again
 * as the one before, after CLICK_GAP_MS is a new push too; momentum's last steps are smaller.
 * Built with `clicks` false it leaves that rule out, for a trackpad's sideways swipe (K272): a
 * mouse wheel has no sideways click, and a late step merged while the page redraws looks like one.
 */
export class MomentumWatch {
  constructor(private readonly clicks = true) {}

  private peak = 0
  private low = Infinity
  private armed = false
  private rising = 0
  private prev = 0

  /** A new sprint: start watching its momentum afresh. */
  reset(): void {
    this.peak = 0
    this.low = Infinity
    this.armed = false
    this.rising = 0
  }

  /** One wheel step, its size in pixels and the ms since the last; true when it starts a push. */
  next(size: number, gap: number): boolean {
    const prev = this.prev
    this.prev = size
    if (this.clicks && gap >= CLICK_GAP_MS && (size >= 10 || (size >= 4 && size > prev * 1.5)))
      return true
    const speed = size / Math.max(gap, MIN_STEP_MS)
    this.peak = Math.max(this.peak, speed)
    if (!this.armed) {
      if (speed < this.peak * 0.7) {
        this.armed = true
        this.low = speed
      }
      return false
    }
    if (speed < this.low) {
      this.low = speed
      this.rising = 0
      return false
    }
    if (speed >= Math.max(this.low * 1.6, this.low + 6 / 16)) return ++this.rising >= 2
    this.rising = 0
    return false
  }
}

/** One wheel step that meets an edge (K345), for EdgePush. */
export type EdgeStep = {
  /** The screen whose edge it is, by its place in the page. */
  screen: number
  /** The way it goes past the edge: 1 down, -1 up. */
  way: 1 | -1
  /** Its size in pixels. */
  size: number
  /** Whether it is a mouse wheel's click (CLICK_PX). */
  click: boolean
  /** The swipe it is part of (SwipeWatch). */
  swipe: number
  /** When it came (`performance.now()`). */
  now: number
  /** The window under the band, in pixels. */
  room: number
  /** The mouse wheel's clicks that move on (K420). */
  clicks: number
}

/**
 * A push past a screen's edge (K345), fed the wheel steps that meet an edge. A swipe that moved
 * the page has arrived at the edge (`arrive`): what is left of it, its coasting or a fast spin, is
 * held there and counts for nothing, however it runs. A push starts with a step of another swipe
 * (SwipeWatch), or with a mouse wheel's click (CLICK_PX after CLICK_QUIET_MS, or lines), each a
 * push of its own. A push counts a mouse wheel's clicks towards the step's `clicks` (K420) and a
 * trackpad's pixels towards EDGE_WHEEL_SHARE of the window under the band (a click's pixels count
 * only as a click, unless it turns out to be a swipe's first step). It moves on once either is
 * reached. A push is forgotten after EDGE_RESET_MS
 * without a step, when the wheel turns the other way, at another screen's edge, when the gesture
 * moves the page, and once it has moved on.
 */
export class EdgePush {
  /** The swipe that has moved the page, whose steps are held (0 for none yet). */
  private held = 0
  private way = 0
  private screen = -1
  private at = -Infinity
  private sum = 0
  private clicks = 0
  /** The last step's size if it was a click that may be a swipe's first step, or 0 (K421). */
  private start = 0

  /** Swipe `swipe` moved the page: the rest of it is held at the edge. */
  arrive(swipe: number): void {
    this.held = swipe
    this.forget()
  }

  /** Whether swipe `swipe` has moved the page, so is held. */
  holds(swipe: number): boolean {
    return swipe === this.held
  }

  /** Forget the push so far. */
  forget(): void {
    this.way = 0
    this.sum = 0
    this.clicks = 0
    this.start = 0
  }

  /** One step at an edge, the way past it; true when the push has gone far enough to move on. */
  push(step: EdgeStep): boolean {
    if (!step.click && step.swipe === this.held) return false
    if (
      step.way !== this.way ||
      step.screen !== this.screen ||
      step.now - this.at > EDGE_RESET_MS
    ) {
      this.forget()
      this.way = step.way
      this.screen = step.screen
    }
    const gap = step.now - this.at
    this.at = step.now
    if (step.click) {
      this.clicks++
      this.start = step.size < SWIPE_START_PX ? step.size : 0
    } else {
      this.sum += step.size
      if (this.start > 0 && gap < CLICK_QUIET_MS) {
        // The click before was this swipe's first step: pixels, like the rest of it.
        this.clicks--
        this.sum += this.start
      }
      this.start = 0
    }
    if (this.clicks < step.clicks && this.sum < EDGE_WHEEL_SHARE * step.room) return false
    this.forget()
    return true
  }
}

/**
 * A screen's place on the page as scroll positions (K345): `rest` rests its top just under the
 * band, and `foot` rests its foot at the window's foot, the same as `rest` for a screen that fits.
 */
export type Reach = { rest: number; foot: number }

/**
 * Where a wheel step from `top` going `way` stops (K345): an edge as a scroll position, and the
 * screen (by its index in `screens`, in page order) whose edge it is. On a screen, going down, its
 * foot; going up, its rest; a screen that fits has both at its rest. A page within a pixel of an
 * edge is at it. Between two screens, more than a pixel past one's foot (a sprint stopped halfway,
 * K89), the nearer edge the way it goes, which the step can only reach, never push past: the next
 * screen's rest going down, the earlier one's foot going up. Null above the first screen, and below
 * the last going down: nothing to stop at.
 */
export function edgeOf(
  top: number,
  way: 1 | -1,
  screens: Reach[],
): { at: number; screen: number } | null {
  let i = -1
  screens.forEach((s, k) => {
    if (s.rest <= top + 1) i = k
  })
  const on = screens[i]
  if (!on) return null
  if (top <= on.foot + 1) return { at: way > 0 ? on.foot : on.rest, screen: i }
  if (way < 0) return { at: on.foot, screen: i }
  const next = screens[i + 1]
  return next ? { at: next.rest, screen: i + 1 } : null
}

/**
 * How far the screens follow a finger's pull of `pull` pixels past an edge (K345; touch), in a
 * window `room` tall under the band. Taking the touch gives up iOS's own bounce, so the pull is
 * damped as iOS damps it: at 0.55 of the finger at first, less and less the further it goes, and
 * never the whole room. None for a pull back past where it began.
 */
export function rubberBand(pull: number, room: number): number {
  if (pull <= 0 || room <= 0) return 0
  return room * (1 - 1 / ((pull * 0.55) / room + 1))
}

/**
 * Where a finger's pull past an edge goes when it lifts (K345; touch). `pull` is how far the finger
 * went past the edge, positive down the page (the finger moving up) and negative up it, `height`
 * the whole window's, and `speed` how fast the finger was still going the way it pulls as it
 * lifted, in px/ms. A pull of EDGE_TOUCH_SHARE of the window or more moves on the way it went: 1 to
 * the next screen, -1 to the one before; so does a quick one (FLICK_SPEED) of FLICK_SHARE. A
 * shorter one springs back: 0. `was` is pullReach's last answer for this pull (K356).
 */
export function pullTarget(
  pull: number,
  height: number,
  speed = 0,
  was: PullReach = null,
): 1 | -1 | 0 {
  if (pull === 0 || !pullReach(pull, height, speed, was)) return 0
  return pull > 0 ? 1 : -1
}

/** Why a pull would move on if the finger lifted now: its distance alone, or its speed. */
export type PullReach = 'far' | 'flick' | null

/**
 * Why a pull of `pull` would move on if the finger lifted now (pullTarget), or null. `was`, the
 * last answer for the same pull, which swapped the trackers (K356), keeps it a little longer: a
 * pull that went far enough swaps back SWAP_SLACK_PX under that, and a flick once it slows under
 * FLICK_KEEP of FLICK_SPEED (or goes SWAP_SLACK_PX under FLICK_SHARE). A flick that slows short of
 * the distance swaps back, however close to it.
 */
export function pullReach(
  pull: number,
  height: number,
  speed = 0,
  was: PullReach = null,
): PullReach {
  const d = Math.abs(pull)
  if (d >= EDGE_TOUCH_SHARE * height - (was === 'far' ? SWAP_SLACK_PX : 0)) return 'far'
  const quick = speed >= FLICK_SPEED * (was ? FLICK_KEEP : 1)
  if (quick && d >= FLICK_SHARE * height - (was ? SWAP_SLACK_PX : 0)) return 'flick'
  return null
}

/** The screens and the copies beyond each end (K100), in page order. */
const SCREENS_AND_COPIES = '[data-planner-screen], [data-snap-copy]'

/**
 * What lies over the page (as weekSwipe has it): a touch while one is open is never a pull, so a
 * drag inside a dialog over the week scrolls the dialog, and the screens behind it stay put.
 */
const OVER_THE_PAGE = '[role="dialog"], [role="alertdialog"], [data-slot="popover-content"]'

/**
 * A modal over the page: a dialog, a sheet, an ask (each `aria-modal`). The wheel is the browser's
 * while one is open, so it scrolls what is in the modal, and the screens behind it stay put: a
 * push behind Delete tracker's ask would move the page on, and the ask name another tracker. A
 * popover (a note) isn't modal: the wheel still moves the page under it.
 */
const MODAL_OVER_THE_PAGE = '[aria-modal="true"], [role="alertdialog"]'

/** Whether the page is pinch-zoomed in, so a drag pans the zoomed page. */
const zoomedIn = (): boolean => (window.visualViewport?.scale ?? 1) > 1.01

/**
 * The elements whose inline style the edge push sets on a touch screen (K345): the screens and
 * copies it moves, the day names it holds and the snap points it sets aside. A change to their
 * style is no change to what a copy shows, so the copies aren't made afresh for one.
 */
const pullStyled = new WeakSet<Element>()
function setStyle(el: HTMLElement, property: string, value: string): void {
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
function guard(keep: HTMLElement): void {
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
function unguard(): void {
  if (!guarded.length) return
  const y = window.scrollY
  for (const el of guarded) setStyle(el, 'scroll-snap-align', '')
  guarded = []
  document.documentElement.getBoundingClientRect() // lays the page out
  if (Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y, behavior: 'instant' })
}

/**
 * Where a row of day names stands in the window (K344): in its place `from` while that is below
 * the `line` it sticks at, at the line once its place has gone above it, and never lower than `to`,
 * where its grid's foot pushes it up.
 */
export function stuckAt(from: number, to: number, line: number): number {
  return Math.max(from, Math.min(line, to))
}

/**
 * A row of day names a pull moves (K344, K345): a grid's sticky heading row, or a sideways grid's
 * copy of it, measured as the pull begins: where it stands (`at`), where it would stand unstuck
 * (`from`), the lowest it can stand inside its grid (`to`), and the line it sticks at.
 */
type Head = { el: HTMLElement; at: number; from: number; to: number; line: number }

/**
 * The rows of day names in `screens` that stick (K344), measured (Head). The browser places a
 * sticky row for where the page has scrolled, and a pull moves the screens without scrolling, so
 * it stands each one where it would stick were the screens scrolled there (stretch). One it
 * doesn't stand where stuckAt says moves with its screen.
 */
function measureHeads(screens: HTMLElement[]): Head[] {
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
type Placed = Reach & { el: HTMLElement }

/**
 * A finger on a touch screen (K345), from the moment it comes down. Measured then, since the
 * window's height changes as the address bar comes and goes: where it came down, the screen the
 * page rests on, and where a pull past each of that screen's edges moves on to: `down`, the next
 * screen's top; `up`, the top of the screen before (K116); either a copy beyond an end (K100). Null
 * where the page isn't at that edge, or nothing lies past it. Its first move decides whose the
 * touch is (`taken`): the edge push's, the way it pulls (1 down the page, -1 up it), or the
 * browser's (0).
 */
type EdgeTouch = {
  x: number
  y: number
  band: number
  room: number
  height: number
  screen: Placed | null
  /** Where a pull down or up would move on to, as a scroll position, and the screen or copy there. */
  down: number | null
  up: number | null
  downTo: HTMLElement | null
  upTo: HTMLElement | null
  taken?: 1 | -1 | 0
  /** How far the finger has gone past the edge, in pixels. */
  pull: number
  /** Why the pull would move on now, so it shows the tracker it would move on to (K356). */
  over?: PullReach
  /** Where the finger has been, and when: the first where it came down. */
  moves: { t: number; y: number }[]
  /** The page scrolled while the finger was down: a fling may still run after it lifts. */
  scrolled: boolean
}

/**
 * Where a scroll should go (PlannerScreen card, K38, K45). `top` is the scroll position, `height`
 * the screen's, `starts` each screen's top in page coordinates, in order, and `direction` the way
 * the person was scrolling (1 down, -1 up), or 0 when nobody scrolled (the window was resized or
 * the device rotated). A line counts once it is more than `step` pixels inside the window. Inside
 * one screen, nowhere: a tall screen scrolls as usual. Across the line between two, on in the
 * direction of travel, to that screen's top: down to the next screen's, up to the earlier one's
 * (K116 on every device; John: "Top for those too"). With no direction, to whichever screen fills
 * more of the window, the earlier one with its end at the window's foot. Returns null when the
 * page may stay where it is.
 */
export function sprintTarget(
  top: number,
  height: number,
  starts: number[],
  direction: 1 | -1 | 0,
  step = 1,
): number | null {
  for (let i = 1; i < starts.length; i++) {
    const line = starts[i]!
    if (line > top + step && line < top + height - step) {
      if (direction < 0) return starts[i - 1]!
      const down = direction === 0 ? line - top < height / 2 : true
      return down ? line : line - height
    }
  }
  return null
}

/**
 * Whether a wheel step over `target` would scroll an area inside the page rather than the page:
 * an element that scrolls on its own (`overflow-y` auto or scroll) and has room to go `way`.
 */
export function scrollsInside(target: EventTarget | null, way: number): boolean {
  for (let el = target instanceof Element ? target : null; el; el = el.parentElement) {
    if (el === document.body || el === document.documentElement) return false
    if (!/^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY)) continue
    if (el.scrollHeight <= el.clientHeight) continue
    if (way > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0)
      return true
  }
  return false
}

/** A wheel step in pixels: lines are 16px, pages the window (`deltaMode` 1 and 2). */
function wheelPixels(event: WheelEvent): number {
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1
  return event.deltaY * unit
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
/**
 * A touch screen (a phone, an iPad without a trackpad): there the browser snaps between the
 * screens itself (main.css, K98), with `scroll-snap-stop: always`, so a swipe moves one screen
 * and its momentum is the browser's own. A script setting the position each frame fights iOS's
 * momentum and jitters. The script only turns a slow drag sooner than the snap would (K103).
 */
export const touchSnaps = () =>
  window.matchMedia?.('(hover: none) and (pointer: coarse)').matches ?? false

/**
 * CSS snapping would pull each frame of a sprint back to a snap point, so it is off while one
 * runs (the arrows, a wrap) and back on when it lands or stops.
 */
function snapOff(): void {
  document.documentElement.style.scrollSnapType = 'none'
}
function snapOn(): void {
  document.documentElement.style.removeProperty('scroll-snap-type')
}

/**
 * A row carried by its grip (K276, rowArrange) scrolls the page itself, near the window's edges.
 * Until it is let go the browser's snap is off and the screens are neither placed nor copied
 * afresh: each would move the page under the finger.
 */
let carrying = false
/** Places the page as at rest (useScreenSprint's own), while the screens are on. */
let placeAtRest: (() => void) | null = null
/** Whether a finger, a sprint, a glide or a pull is moving the page now (useScreenSprint's own). */
let pageMoving: (() => boolean) | null = null

/** A row is picked up: the page is the carry's to scroll. */
export function carryStarts(): void {
  stopSprint()
  carrying = true
  snapOff()
}

/**
 * How far a carried row may scroll the page, as scroll positions: its own tracker's top to its foot,
 * so the page never runs on to another tracker under it. Null outside the week's screens.
 */
export function carryBounds(el: Element): Reach | null {
  const screen = el.closest('[data-planner-screen]')
  if (!screen) return null
  const box = screen.getBoundingClientRect()
  const rest = box.top + window.scrollY - bandHeight()
  return { rest, foot: Math.max(rest, box.bottom + window.scrollY - window.innerHeight) }
}

/**
 * The row is let go, the rows drawn in their new order. On a touch screen the page may only rest at
 * a snap position, and left to itself the browser takes the nearest, which can put the row out of
 * sight: the page goes to the nearest one that shows `row`, and is placed there as at rest. `own` is
 * the row's box where it stands, since the row itself may be sliding there.
 */
export function carryEnds(row: Element | null, own: DOMRect | null): void {
  carrying = false
  const screen = row?.closest('[data-planner-screen]')
  const rested = () => placeAtRest?.()
  if (!row || !own || !screen || !touchSnaps()) {
    snapOn()
    rested()
    return
  }
  const y = window.scrollY
  const top = snapShowing(screen, { top: own.top + y, bottom: own.bottom + y }, y, headOver(row))
  if (Math.abs(top - y) >= 1) sprintTo(top, rested)
  else {
    snapOn()
    rested()
  }
}

let frame = 0
/** The end of the sprint running now, if one is. */
let landing: (() => void) | null = null
/** The way the last sprint went (1 down, -1 up): a wheel's momentum runs on the same way. */
let heading: 1 | -1 | 0 = 0

/**
 * The most a touch slide or a spring back moves on in one frame, in ms of its course (K345, K357;
 * touch): a frame and a fifth at 60Hz.
 */
const FRAME_CAP_MS = 20

/**
 * Move the page to `top`, at once when motion is reduced (K45). With a mouse or a trackpad in
 * SPRINT_MS, eased out; on a touch screen in slideMs, eased in and out (slideEase, K357). Each
 * frame sets the position, so a fling's momentum can't carry the page past it. `done` runs on
 * arrival. The tracker it goes to is current from the start until it lands or stops (K356). On a
 * touch screen it is paced: it goes on by its frames, each FRAME_CAP_MS of its course at most, so
 * a frame the phone draws late carries on from where the last left the page: John's iPhone drew
 * the first frame after a pull handed its stretch to the scroll 32–41ms late, and a sprint by the
 * clock moved the page 195–320px in it, a quarter to two fifths of the window, its fastest part all
 * at once (2026-12-19).
 */
export function sprintTo(top: number, done?: () => void): void {
  // A sprint running ends where it is, and the browser's snap goes off before anything reads the
  // page: with it on even for an instant, laying the page out (as reading its position does)
  // snaps it to the nearest snap point, and the sprint would start from there, a step back from
  // where a pull handed it over (K345).
  cancelAnimationFrame(frame)
  landing = null
  snapOff()
  // It may land on any screen: each is a place to rest again once it has (K345).
  unguard()
  heading = top > window.scrollY ? 1 : top < window.scrollY ? -1 : 0
  commit(trackerAt(top))
  focusAlong()
  if (reducedMotion()) {
    window.scrollTo({ top, behavior: 'auto' })
    uncommit()
    done?.()
    snapOn()
    followCurrent()
    return
  }
  const from = window.scrollY
  const touch = touchSnaps()
  const ms = touch ? slideMs(top - from, window.innerHeight) : SPRINT_MS
  const ease = touch ? slideEase : (k: number) => 1 - (1 - k) ** 3
  const start = performance.now()
  let last = start
  let gone = 0
  landing = () => {
    landing = null
    uncommit()
    done?.()
    snapOn()
    followCurrent()
  }
  const step = (now: number) => {
    // A frame's time can fall just before `start` (the first frame of a sprint begun in a scroll
    // handler), which would ease the page backwards for that frame.
    gone += Math.min(touch ? FRAME_CAP_MS : Infinity, Math.max(0, now - last))
    last = Math.max(last, now)
    const k = Math.min(1, gone / ms)
    window.scrollTo({ top: from + (top - from) * ease(k), behavior: 'auto' })
    if (k < 1) frame = requestAnimationFrame(step)
    else landing?.()
  }
  frame = requestAnimationFrame(step)
}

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

/** Sprint to the top of the screen labelled by `headingId` (the arrows between screens, K42). */
export function sprintToScreen(headingId: string): void {
  const screen = document.querySelector(`[aria-labelledby="${headingId}"]`)
  if (screen) sprintTo(screen.getBoundingClientRect().top + window.scrollY - bandHeight())
}

/**
 * The screen the page last came to rest on, on a touch screen (K116): a swipe that brings in
 * another one ends at that one's top. The app's own moves (focusOnScreen, restOnScreen) set it, so
 * the place they chose stays.
 */
let restingOn: HTMLElement | null = null

/** A box's top and bottom in page coordinates. */
type Span = { top: number; bottom: number }

/**
 * Where the page rests to show `el` on its `screen` (K111), both in page coordinates, under a band
 * `band` tall in a window `height` tall. A screen that fits rests at its top, under the band. A
 * taller one rests at its top when the element shows there, with its foot at the window's foot
 * when the element shows there, and otherwise with the element in the middle. Always inside the
 * screen, so the page never rests across two and the sprint has nothing to finish. `head` is what
 * else stays over the element once the screen's top has gone under the band: its grid's day
 * names (K344), so the element rests below them too.
 */
export function restOn(screen: Span, el: Span, band: number, height: number, head = 0): number {
  const first = screen.top - band
  const last = screen.bottom - height
  if (last <= first || el.bottom <= first + height) return first
  if (el.top >= last + band + head) return last
  const room = height - band - head
  const middle = el.top - band - head - (room - (el.bottom - el.top)) / 2
  return Math.min(last, Math.max(first, middle))
}

/** How far a focus ring reaches out from its element: a 2px ring 2px out. */
const RING = 4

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
function snapsOn(screen: Element, band: number, height: number): number[] {
  const box = screen.getBoundingClientRect()
  const first = box.top + window.scrollY - band
  const stops = stopOffsets(box.height, height - band, openGroupSpans(screen))
  return [first, ...stops.map((at) => first + at)]
}

/**
 * The snap position on `screen` nearest `top` that shows `at` whole below the band and `head`, else
 * the nearest of them all; in page coordinates.
 */
function snapShowing(screen: Element, at: Span, top: number, head: number): number {
  const band = bandHeight()
  const height = window.innerHeight
  const shows = (p: number) => at.top - p >= band + head - 0.5 && at.bottom - p <= height + 0.5
  const snaps = snapsOn(screen, band, height)
  const showing = snaps.filter(shows)
  const list = showing.length ? showing : snaps
  return list.reduce((a, b) => (Math.abs(b - top) < Math.abs(a - top) ? b : a), list[0]!)
}

/**
 * Keep `el`, just focused by the keyboard, in sight on its screen (WCAG 2.4.11; K111, K344). The
 * browser scrolls a focused element only when it is outside the window, so one under the band or
 * under its grid's stuck day names stays hidden, and one it scrolls in from outside comes to the
 * window's middle, which can leave the page across two screens for the sprint to move on from.
 * Where the element is covered, or the page rests across two screens, the page rests as `restOn`
 * has it instead, on a touch screen at the snap position nearest that which shows the element. An
 * element already in sight on a page resting inside its screen stays where it is.
 */
export function keepInView(el: HTMLElement): void {
  const screen = el.closest<HTMLElement>('[data-planner-screen]')
  if (!screen) return
  const band = bandHeight()
  const head = headOver(el)
  const height = window.innerHeight
  const box = screen.getBoundingClientRect()
  // Not laid out (jsdom): nothing to keep in sight.
  if (box.height === 0) return
  const own = el.getBoundingClientRect()
  const clear = own.top - RING >= band + head - 0.5 && own.bottom + RING <= height + 0.5
  // Inside the screen: its top at the band's foot or above, and its foot at the window's or below,
  // or, for a screen that fits, its top at the band's foot.
  const inside = box.top <= band + 0.5 && (box.bottom >= height - 0.5 || box.top >= band - 0.5)
  if (clear && inside) return
  const y = window.scrollY
  const span = { top: box.top + y, bottom: box.bottom + y }
  const at = { top: own.top + y - RING, bottom: own.bottom + y + RING }
  let top = restOn(span, at, band, height, head)
  if (touchSnaps()) top = snapShowing(screen, at, top, head)
  restingOn = screen
  window.scrollTo({ top, behavior: 'auto' })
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
 * Rest the page with `screen`'s top just under the band (K115), at once, and make its tracker
 * current at once (K356).
 */
export function restOnScreen(screen: HTMLElement): void {
  const top = screen.getBoundingClientRect().top + window.scrollY - bandHeight()
  restingOn = screen
  window.scrollTo({ top, behavior: 'auto' })
  if (screen.dataset.tracker) setCurrent(screen.dataset.tracker, true)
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
const EVERY_SCREEN = '[data-planner-screen], [data-snap-copy], [data-wrap-copy]'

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
/** A tracker's screens and copies not on show (K356), and those shown at once, with no fade. */
const OFF = 'data-tracker-off'
const JUMP = 'data-tracker-jump'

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
function setCurrent(id: string | null, instant = false): void {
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

/** Whether a screen shows in the window, under the band. */
function inWindow(screen: HTMLElement): boolean {
  const box = screen.getBoundingClientRect()
  return box.bottom > bandHeight() && box.top < window.innerHeight
}

/** A move going to tracker `id`: current until it lands or stops (K356). */
function commit(id: string | null): void {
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
function focusAlong(): void {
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
const FOCUS_MS = 200
/** A screen of the week's (a copy beyond an end is inert, and holds no focus). */
const SCREEN = '[data-planner-screen]'

function uncommit(): void {
  committed = null
}

/**
 * A pull past the point where it would move on to tracker `id` (K356): `id` is current, held
 * there (committed) while the finger is down. Null, the pull back under it: the tracker current
 * before the swap is again. Either fades, or is at once with motion reduced.
 */
function swapPull(id: string | null): void {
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
function keepSwap(): void {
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
function focusInto(el: Element): void {
  const screen = el.closest<HTMLElement>(SCREEN)
  const id = screen?.dataset.tracker
  if (!screen || !id || id === current.value) return
  focusHeld = screen
  if (inWindow(screen)) setCurrent(id, true)
}

/**
 * The tracker whose screen or copy would show most under the band with the page at `top` (K356),
 * as trackerInView reads it at rest.
 */
function trackerAt(top: number): string | null {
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

/**
 * Rest the page on tracker `id`'s screen, else on the screen on show (K234): once another week is
 * on screen, the tracker that was on show stays there, its top just under the band. The band can
 * be taller or shorter in the new week ("View current week", K130) and the screens hold other
 * rows, so the browser's snap would otherwise leave the page across two screens.
 */
export function restOnTracker(id: string): void {
  const screen =
    [...document.querySelectorAll<HTMLElement>('[data-planner-screen]')].find(
      (s) => s.dataset.tracker === id,
    ) ?? screenInView()
  if (screen) restOnScreen(screen)
}

/**
 * Keep the page on tracker `id` as the screens' rows change under it (K389): a phone's strip rests
 * on other weeks, and a tall screen read at its foot can become too short to reach the window,
 * where the browser's snap goes on to the next tracker. The page goes to the nearest place it may
 * rest on the tracker's own screen; it stays where it is while that screen still fills the window,
 * and while the page is on its way somewhere, by a finger or by itself.
 */
export function holdTracker(id: string): void {
  if (pageMoving?.()) return
  const screen = [...document.querySelectorAll<HTMLElement>('[data-planner-screen]')].find(
    (s) => s.dataset.tracker === id,
  )
  if (!screen) return
  const band = bandHeight()
  const height = window.innerHeight
  const box = screen.getBoundingClientRect()
  if (box.top <= band + 1 && box.bottom >= height - 1) return
  const y = window.scrollY
  const snaps = snapsOn(screen, band, height)
  const top = snaps.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a))
  restingOn = screen
  window.scrollTo({ top, behavior: 'auto' })
  setCurrent(id, true)
}

/**
 * Focus `el` with the page resting on its screen (K111): the browser's own scroll into view moves
 * only as far as it must, which can leave the page across two screens, and the sprint then moves
 * on to the next one. Outside a screen it is an ordinary focus.
 */
export function focusOnScreen(el: HTMLElement): void {
  const screen = el.closest<HTMLElement>('[data-planner-screen]')
  if (screen) {
    const box = screen.getBoundingClientRect()
    const own = el.getBoundingClientRect()
    const y = window.scrollY
    const top = restOn(
      { top: box.top + y, bottom: box.bottom + y },
      { top: own.top + y, bottom: own.bottom + y },
      bandHeight(),
      window.innerHeight,
      headOver(el),
    )
    restingOn = screen
    window.scrollTo({ top, behavior: 'auto' })
    if (screen.dataset.tracker) setCurrent(screen.dataset.tracker, true)
  }
  el.focus({ preventScroll: screen !== null })
}

function halt(): void {
  cancelAnimationFrame(frame)
  const stopped = landing !== null
  landing = null
  snapOn()
  // A sprint stopped halfway leaves the page where it is: the tracker on show is current (K356).
  if (stopped) {
    uncommit()
    followCurrent()
  }
}

/** Stop a running sprint where it is. A wrap's copy goes with it, so none is left behind. */
export function stopSprint(): void {
  halt()
  wrapping = false
  for (const copy of document.querySelectorAll('[data-wrap-copy]')) copy.remove()
}

/** Whether a wrap's sprint is running: it can't be turned round halfway (K92). */
let wrapping = false

/** How much of the window a swipe inside a tall screen moves on (K101), so a line cut at the foot shows again at the top. */
export const STOP_SHARE = 0.8

/**
 * Where the window's top may rest inside a screen `height` tall, in a window `room` tall (K101),
 * as offsets from the screen's top: a step of STOP_SHARE of the window at a time, and last where
 * the screen's foot meets the window's. None when the screen fits. A step that would leave less
 * than a quarter of one before the foot is left out, so no swipe moves on only a few pixels.
 *
 * `groups` are the screen's open groups (K403, `openGroupSpans`), each from its heading's top, less
 * the day names stuck over it once the screen's top has gone under the band (K344), to its last
 * activity's foot. Each one that fits in the window gets a stop that shows it whole (John: "we
 * dont want grouped activities to be spread across multiple screens unless there are so many
 * activities in a group that it becomes unavoidable"). A step that would carry past a group not
 * yet seen whole, its top gone under the day names, comes back to that group's top instead (the
 * highest such group's, where it would pass several), and the steps go on from there, so a group
 * costs no extra swipe where a step would have cut it, and the plain steps stay where none is cut.
 * The foot is such a step too: a group its last stop would cut gets its own stop before it.
 *
 * No swipe moves on only a few pixels (K101) where it can be helped. A group's stop that comes
 * less than a quarter of a step after a plain one takes the plain one's place: nothing that one
 * showed whole is lost, since a group above it ends inside the window of the stop a step before,
 * and so shows whole there. One that comes less than a quarter of a step before the foot goes
 * halfway between the stop before it and the foot, as far as the group still shows whole there
 * (on a 390 × 844 phone a group 35px above the foot was a 35px swipe). A group's own stop, and the
 * screen's top, never move: a group just under one, cut by it, gets its stop however near. A
 * group taller than the window keeps the plain steps, and a folded group is not passed in. With
 * no groups the stops are K101's.
 */
export function stopOffsets(height: number, room: number, groups: readonly Span[] = []): number[] {
  const over = Math.round(height - room)
  if (over <= 1) return []
  const step = Math.max(1, Math.round(room * STOP_SHARE))
  const fit = groups
    .map((g) => ({ top: Math.max(0, g.top), bottom: g.bottom }))
    .filter((g) => g.bottom > g.top && g.bottom - g.top <= room)
  const shows = (at: number, g: Span) => g.top >= at - 0.5 && g.bottom <= at + room + 0.5
  const stops: number[] = []
  // The stops that show a group whole: the screen's top, and each group's own; never moved.
  const kept = new Set<number>([0])
  let prev = 0
  for (;;) {
    const end = prev + step >= over - step / 4
    const next = end ? over : prev + step
    const seen = [0, ...stops]
    const passed = fit.filter(
      (g) =>
        Math.round(g.top) > prev &&
        Math.round(g.top) < next &&
        !shows(next, g) &&
        !seen.some((at) => shows(at, g)),
    )
    if (!passed.length) {
      stops.push(next)
      if (end) return stops
      prev = next
      continue
    }
    const group = passed.reduce((a, b) => (b.top < a.top ? b : a))
    let at = Math.round(group.top)
    if (at - prev < step / 4 && !kept.has(prev)) {
      stops.pop()
      prev = stops.at(-1) ?? 0
    }
    if (end && over - at < step / 4)
      at = Math.max(Math.ceil(group.bottom - room), Math.min(at, Math.round((prev + over) / 2)))
    stops.push(at)
    kept.add(at)
    prev = at
  }
}

/**
 * How far a slow drag must move the page, as a share of the window under the band, to turn to the
 * next screen when the finger lifts (K103). The browser's own snap turns only past half.
 */
export const TURN_SHARE = 0.2
/** A finger slower than this, in px/ms, lets go without a fling: the drag is a slow one (K103). */
export const SLOW_SPEED = 0.3
/** How far back a finger's speed is measured, and how long a still finger takes to count as still. */
export const SPEED_MS = 100
/** The longest a turn may take before snapping comes back on regardless. */
export const GLIDE_MS = 1000

/**
 * Where a slow drag goes when the finger lifts (K103). `top` is the page's position, `from` where it
 * was when the finger came down, `points` the snap positions in order and `room` the window under
 * the band. Once the drag has gone TURN_SHARE of the room, on to the next point the way it went;
 * short of that, null, and the browser's snap decides.
 */
export function turnTarget(
  top: number,
  from: number,
  points: number[],
  room: number,
): number | null {
  const moved = top - from
  if (Math.abs(moved) < room * TURN_SHARE) return null
  const ahead = moved > 0 ? points.filter((p) => p > top - 1) : points.filter((p) => p < top + 1)
  return (moved > 0 ? ahead[0] : ahead.at(-1)) ?? null
}

/**
 * The tall screen a swipe up would bring in, on a touch screen (K118): its top as a scroll
 * position, or null. `from` is the page's position when the finger came down, `screens` each
 * screen's (and copy's) top as a scroll position and its height, in order, and `room` the window
 * under the band. From a screen's top, the screen above comes next; when it is taller than the
 * window, the browser's snap would rest wherever it covers the window, so at its foot. That screen
 * is freed for the touch, its top its one snap position, and the swipe ends there in one movement.
 */
export function tallAbove(
  from: number,
  screens: { top: number; height: number }[],
  room: number,
): number | null {
  const i = screens.findIndex((s) => Math.abs(s.top - from) <= 1)
  if (i < 1) return null
  const above = screens[i - 1]!
  return above.height > room + 1 ? above.top : null
}

/**
 * A copy's grids at their screen's sideways scroll. A clone starts at the left, so a folded Last 14
 * days (K247), which opens at today on the right, would show its first days instead.
 */
function sameScroll(copy: HTMLElement, of: HTMLElement): void {
  const from = of.querySelectorAll('[role="grid"]')
  copy.querySelectorAll('[role="grid"]').forEach((grid, i) => {
    grid.scrollLeft = from[i]!.scrollLeft
  })
}

/**
 * A copy of a screen to show beyond an end (K92, K100): the same to look at, but inert, hidden
 * from a screen reader, never printed, with no ids, and not a screen to the script.
 */
function copyOf(screen: HTMLElement): HTMLElement {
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

/**
 * The screens wrap round (K92): past the last one the first comes up from below, and above the
 * first the last comes down from above. A copy of the screen wrapped to, inert and hidden from a
 * screen reader, goes beyond the end, and the page sprints onto it. Then the copy goes and the
 * page jumps to the same place on the real screen, which looks the same, so the jump doesn't show.
 * Either way it rests the screen's top under the fixed week (K116 on every device, K345: "Top,
 * everywhere"). `done` runs once the page is on the real screen.
 */
export function wrapAround(way: 1 | -1, done?: () => void): boolean {
  const screens = [...document.querySelectorAll<HTMLElement>('[data-planner-screen]')]
  if (screens.length < 2) return false
  stopSprint()
  snapOff()
  const target = way > 0 ? screens[0]! : screens.at(-1)!
  const copy = copyOf(target)
  copy.dataset.wrapCopy = ''
  const band = bandHeight()
  let to: number
  if (way > 0) {
    screens.at(-1)!.after(copy)
    to = copy.getBoundingClientRect().top + window.scrollY - band
  } else {
    screens[0]!.before(copy)
    // The copy pushes everything down; the page follows, so nothing moves on screen.
    const box = copy.getBoundingClientRect()
    window.scrollTo({ top: window.scrollY + box.height, behavior: 'auto' })
    to = copy.getBoundingClientRect().top + window.scrollY - band
  }
  sameScroll(copy, target)
  wrapping = true
  sprintTo(to, () => {
    wrapping = false
    const offset = window.scrollY - (copy.getBoundingClientRect().top + window.scrollY)
    copy.remove()
    window.scrollTo({
      top: target.getBoundingClientRect().top + window.scrollY + offset,
      behavior: 'auto',
    })
    done?.()
  })
  return true
}

/** Whether a sprint is running. */
export function sprinting(): boolean {
  return landing !== null
}

/**
 * The planner's screens never rest side by side (K38): while `enabled`, the page moves between
 * them in sprints. With a mouse or a trackpad, the edge push (K345): the wheel scrolls inside a
 * screen as usual but stops at its edge, and moves on only on a fresh push from the edge, of
 * `clicks` clicks (K420) or EDGE_WHEEL_SHARE of the window (EdgePush, edgeOf). At either end the same
 * push wraps round to the screen at the other end (K92). A scroll the wheel didn't make (a fling
 * after a finger lifts, a step the browser sent uncancellable) sprints as soon as the line between
 * two screens is a step inside (K45), while it is still moving; a finger on the screen waits until
 * it lifts, and a swipe on past an end wraps; anything else (a scrollbar drag, the keyboard) moves
 * on at rest, once the line is a pixel inside. While a sprint runs, and until the wheel is quiet
 * after it, the wheel and a finger can't move the page, unless the wheel turns the other way
 * (K89). A resize or a rotation that leaves the page across a line settles on the screen that
 * fills more of the window (K40). On a touch screen the browser snaps instead (K98), and the script
 * keeps to the arrows, the copies beyond each end (K100), a tall screen's stops (K101, K102), a
 * slow drag, which it turns after a fifth of the window (K103), and the edge push's pull (K345):
 * a touch whose first move goes past an edge of the screen the page rests on is the script's, and
 * moves on or springs back when it lifts; any other touch is the browser's, and stays on its
 * screen, unless it leaves the page a pull's distance past that screen's edge as it lifts. The
 * screens are the elements matching `[data-planner-screen]`.
 */
export function useScreenSprint(
  enabled: Ref<boolean>,
  clicks: Readonly<Ref<number>> = ref(DEFAULT_WHEEL_CLICKS),
) {
  // The app's screens start afresh: no tracker is current until one shows (K356).
  forgetCurrent()
  let last = 0
  let direction: 1 | -1 | 0 = 1
  let timer: ReturnType<typeof setTimeout> | undefined
  let finger = false
  /** When the last wheel event came, and when a finger last lifted. */
  let wheelAt = -Infinity
  let liftAt = -Infinity
  /** The push from an edge building now, and whether the gesture going on has arrived (K345). */
  const edge = new EdgePush()
  /** The size of the last mouse wheel's click, while the steps since are clicks too, or 0 (K437). */
  let notch = 0
  /**
   * Whether a mouse wheel's clicks moved on and the wheel hasn't paused since (K437): the rest of
   * that turn is held, so a hard one moves one screen though its last clicks come after the sprint.
   */
  let spinning = false
  /** Which swipe each wheel step is part of (K95, K345). */
  const swipes = new SwipeWatch()
  /**
   * The swipe that has moved a screen (K94): a swipe and all its coasting, or a mouse wheel turned
   * without stopping, moves one screen at most (0 for none yet).
   */
  let spentOn = 0
  /** The way the swipe going on goes (1 down, -1 up), from its first step. */
  let swipeWay: 1 | -1 | 0 = 0
  /** Where a finger came down, and whether the page was at an end then. */
  let touchY = 0
  let touchEnd: 1 | -1 | 0 = 0
  /** The finger on a touch screen now (K345), or null. */
  let edgeTouch: EdgeTouch | null = null
  /**
   * The finger came down while a sprint ran (a pull's move on, an arrow's): held still, neither a
   * pull nor a drag to turn, since the page moving under it is the sprint's (K345).
   */
  let held = false
  /**
   * What a pull moves, while it does and while it springs back: the screens and copies, by
   * `stretched` pixels, and the rows of day names in them, each where it would stick (stretch).
   */
  let pulled: HTMLElement[] = []
  let heads: Head[] = []
  let stretched = 0
  let springFrame = 0
  let swapTimer: ReturnType<typeof setTimeout> | undefined
  /**
   * The copies of the day names a pull lifted over their grids' own names (K344, K345) until the
   * page rests: TrackerGrid puts one over them once a scroll event says they have gone above it,
   * a frame after the pull's move on scrolls the page.
   */
  let raised: HTMLElement[] = []

  /**
   * A drag on a touch screen (K103): where the page was when the finger came down, the snap
   * positions then and the window under the band, and the finger's recent places, to tell a slow
   * drag from a fling.
   */
  let dragFrom = 0
  let points: number[] = []
  let room = 0
  let track: { t: number; y: number }[] = []
  let stillTimer: ReturnType<typeof setTimeout> | undefined
  /** The script will turn the page when the finger lifts: snapping is off until it lands. */
  let turning = false
  /** Where a turn is gliding to, or null. */
  let gliding: number | null = null
  let glideTimer: ReturnType<typeof setTimeout> | undefined

  /**
   * On a touch screen the wrap round is the browser's own swipe (K100). A copy of the last screen
   * sits above the first and a copy of the first below the last, each a snap point like the
   * screens (main.css), so a swipe past an end snaps onto a copy as smoothly as onto any screen.
   * Once the page rests there it jumps to the same place on the real screen, which looks the same.
   * `ends` holds each copy and the screen it copies.
   */
  let ends: { copy: HTMLElement; of: HTMLElement }[] = []
  /** The page is moving on a touch screen: copies and stops wait for it to rest. */
  let touchMoving = false
  /** The finger down is on a row's grip (K276): the carry's, not the screens'. */
  let onGrip = false
  /** When focus last moved, and whether that scrolled the page (restOnFocus). */
  let focusedAt = -Infinity
  let byFocus = false
  /** Whether the page scrolled since the last finger came down, tracked or not. */
  let scrolledThisTouch = false
  /**
   * The screens whose copies must be made afresh, or all of them (a screen added or taken away,
   * the screens' class on <html>, the screens turned on or off). A change inside a middle screen,
   * which no copy shows, makes none.
   */
  let dirty: Set<HTMLElement> | 'all' = 'all'
  let refreshFrame = 0
  let restTimer: ReturnType<typeof setTimeout> | undefined

  /**
   * At rest, or when the screens change. The screen the page shows gets its stops and the others
   * lose theirs (K101, K102); the copies of changed screens are made afresh, or all taken away
   * where the browser doesn't snap (a mouse or trackpad, or the screens are off); and the page
   * stays where it was on the screen it showed, or, resting on a copy, goes to the same place on
   * the real screen (K100). After a swipe (`swiped`) that came to rest on another screen than the
   * last, partway down it, the page glides on to its top, where its title shows (K116): a tall
   * screen covering the window is a snap position too, so a swipe up stopped at its foot.
   */
  function place(swiped = false): void {
    // The screens read through the page's transform while it eases under the bar (K210): place
    // the page once it has finished.
    if (pageEasing()) {
      clearTimeout(restTimer)
      restTimer = setTimeout(() => place(swiped), REST_MS)
      return
    }
    // At rest, every screen is a place to rest again (K345), and the copies of the day names a
    // pull lifted go back under their grids' own names, which TrackerGrid now has over them where
    // they have gone above the band.
    unguard()
    lower()
    // At rest, a screen freed for a touch snaps as usual again (K118).
    for (const el of document.querySelectorAll('[data-snap-free]'))
      el.removeAttribute('data-snap-free')
    const band = bandHeight()
    const screens = [...document.querySelectorAll<HTMLElement>('[data-planner-screen]')]
    // The screen the page shows: the one, or the copy, across the line just under the band (2px
    // under it, so a screen resting a pixel low on a fractional position still counts).
    let shown: HTMLElement | undefined
    let into = 0
    for (const el of [...ends.map((end) => end.copy), ...screens]) {
      const box = el.getBoundingClientRect()
      if (box.top <= band + 2 && box.bottom > band + 2) {
        shown = ends.find((end) => end.copy === el)?.of ?? el
        into = band - box.top
        break
      }
    }
    const on = enabled.value && touchSnaps()
    layStops(screens, band, on ? shown : undefined)
    const want = on && screens.length > 1 ? [screens.at(-1)!, screens[0]!] : []
    const fresh = dirty
    dirty = new Set()
    ends = ends.filter((end, i) => {
      const keep = end.of === want[i] && fresh !== 'all' && !fresh.has(end.of)
      if (!keep) end.copy.remove()
      return keep
    })
    if (want.length && ends.length < 2) {
      const [above, below] = [
        ends.find((end) => end.of === want[0]),
        ends.find((end) => end.of === want[1]),
      ]
      ends = [
        above ?? { copy: copyOf(want[0]!), of: want[0]! },
        below ?? { copy: copyOf(want[1]!), of: want[1]! },
      ]
      for (const end of ends) end.copy.dataset.snapCopy = ''
      if (!above) screens[0]!.before(ends[0]!.copy)
      if (!below) screens.at(-1)!.after(ends[1]!.copy)
      for (const end of ends) sameScroll(end.copy, end.of)
    }
    if (!shown) return
    const entered = on && swiped && shown !== restingOn && into > 1
    restingOn = shown
    const start = shown.getBoundingClientRect().top + window.scrollY - band
    const top = start + into
    if (Math.abs(top - window.scrollY) >= 1) {
      snapOff()
      window.scrollTo({ top, behavior: 'auto' })
      snapOn()
    }
    if (entered) glide(start)
  }

  /**
   * Only the screen the page shows has stops inside it, where it is taller than the window and the
   * browser snaps (K101, K102): marks the page may rest at, each a snap point (main.css), at
   * `stopOffsets`. iOS doesn't let a page scroll freely inside a snap area taller than the window,
   * as the spec asks, so without them a swipe on a tall screen went straight to the next one and
   * its foot was never seen. Kept to the screen shown. A swipe up onto a tall screen can still rest
   * at its foot, which covers the window and so is a snap position too; place() then glides on to
   * its top (K116). A screen whose stops are already right is left alone. Its open groups are
   * measured and passed in, so each that fits shows whole at one of them (K403); a group opened or
   * folded changes the rows inside the screen, which the observer below sees, so the stops are
   * laid again as the page rests, whether or not the screen's height changed.
   */
  function layStops(screens: HTMLElement[], band: number, shown: HTMLElement | undefined): void {
    const room = window.innerHeight - band
    for (const screen of screens) {
      const want =
        screen === shown
          ? stopOffsets(screen.getBoundingClientRect().height, room, openGroupSpans(screen))
          : []
      const have = [...screen.querySelectorAll<HTMLElement>(':scope > [data-snap-stop]')]
      if (want.join() === have.map((stop) => stop.dataset.snapStop).join()) continue
      for (const stop of have) stop.remove()
      for (const at of want) {
        const stop = document.createElement('div')
        stop.dataset.snapStop = String(at)
        stop.setAttribute('aria-hidden', 'true')
        stop.setAttribute('data-noprint', '')
        stop.style.cssText = `position:absolute;top:${at - screen.clientTop}px;left:0;width:1px;height:1px;pointer-events:none`
        screen.append(stop)
      }
    }
  }

  /**
   * At the next frame, or, while the page moves, once it rests. Never while a pull moves the
   * screens (K345): they measure where they are drawn, not where they rest.
   */
  function refresh(): void {
    cancelAnimationFrame(refreshFrame)
    refreshFrame = requestAnimationFrame(() => {
      if (carrying || touchMoving || finger || sprinting()) return
      if (gliding === null && !pulled.length) place()
    })
  }

  /** The page came to rest on a touch screen (`scrollend`, or REST_MS without a scroll). */
  function rest(): void {
    clearTimeout(restTimer)
    if (carrying || finger || sprinting() || pulled.length) return
    if (gliding !== null) {
      if (Math.abs(window.scrollY - gliding) > 1) return // a turn still on its way
      endGlide()
    }
    const swiped = touchMoving
    touchMoving = false
    place(swiped)
  }

  /**
   * Each snap position on a touch screen, in order: the scroll position that rests a screen, a copy
   * or a stop just under the band, as far as the page can scroll.
   */
  function snapPoints(band: number): number[] {
    const max = document.documentElement.scrollHeight - window.innerHeight
    const limit = max > 0 ? max : Infinity
    const all = document.querySelectorAll<HTMLElement>(
      '[data-planner-screen], [data-snap-copy], [data-snap-stop]',
    )
    const tops = [...all].map((el) =>
      Math.min(limit, Math.max(0, el.getBoundingClientRect().top + window.scrollY - band)),
    )
    return [...new Set(tops)].sort((a, b) => a - b)
  }

  /** The finger's speed over the last SPEED_MS, in px/ms; 0 once it has been still that long. */
  function speed(now: number): number {
    const last = track.at(-1)
    if (!last || now - last.t >= SPEED_MS) return 0
    // The oldest place inside the last SPEED_MS; a move just after a pause, alone in it, is
    // measured from the place before, over SPEED_MS at most.
    const i = track.findIndex((s) => s.t >= now - SPEED_MS)
    const ref = track[track[i] === last ? i - 1 : i]
    if (!ref || ref === last) return 0
    return Math.abs(last.y - ref.y) / Math.max(1, Math.min(last.t - ref.t, SPEED_MS))
  }

  /**
   * Whether the page should turn when the finger lifts (K103): the finger is slow, or still, and
   * the drag has gone TURN_SHARE of the window. Snapping is off while it should, so the browser
   * doesn't pull the page back first; a finger that speeds up again gives the browser it back.
   */
  function judge(): void {
    const turn =
      finger &&
      speed(performance.now()) < SLOW_SPEED &&
      turnTarget(window.scrollY, dragFrom, points, room) !== null
    if (turn === turning) return
    turning = turn
    if (turn) snapOff()
    else snapOn()
  }

  /**
   * Turn the page to `target`, the browser's own smooth scroll, then snap again once it lands. The
   * tracker it goes to is current from the start (K356); its pace is the browser's (K357 can't
   * ease it).
   */
  function glide(target: number): void {
    gliding = target
    clearTimeout(glideTimer)
    glideTimer = setTimeout(() => {
      endGlide()
      rest()
    }, GLIDE_MS)
    commit(trackerAt(target))
    focusAlong()
    window.scrollTo({ top: target, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }
  function endGlide(): void {
    clearTimeout(glideTimer)
    gliding = null
    snapOn()
    uncommit()
    followCurrent()
  }
  const restsByItself = () => 'onscrollend' in window

  const isStop = (node: Node) => node instanceof Element && node.hasAttribute('data-snap-stop')
  /**
   * Which screens changed: one with a change inside it, or all of them for a screen added or taken
   * away or the screens' class on <html>. A copy's own changes and the stops count for nothing.
   */
  function changed(records: MutationRecord[]): Set<HTMLElement> | 'all' {
    const screens = new Set<HTMLElement>()
    for (const record of records) {
      // Freeing a screen for a touch (K118) changes nothing a copy shows, nor does a pull (K345).
      if (record.attributeName === 'data-snap-free') continue
      // Nor does showing a tracker or hiding it (K356): the copies are shown with their tracker.
      if (record.attributeName === OFF || record.attributeName === JUMP) continue
      if (record.attributeName === 'style' && pullStyled.has(record.target as Element)) continue
      if (record.target === document.documentElement) return 'all'
      const nodes = [...record.addedNodes, ...record.removedNodes]
      if (nodes.length && nodes.every(isStop)) continue
      const at = record.target instanceof Element ? record.target : record.target.parentElement
      if (at?.closest('[data-snap-copy]')) continue
      const screen = at?.closest<HTMLElement>('[data-planner-screen]')
      if (screen) screens.add(screen)
      else if (
        nodes.some(
          (node) =>
            node instanceof Element &&
            !node.hasAttribute('data-snap-copy') &&
            (node.matches('[data-planner-screen]') ||
              !!node.querySelector('[data-planner-screen]')),
        )
      )
        return 'all'
    }
    return screens
  }
  const observer = new MutationObserver((records) => {
    if (!ends.length && !touchSnaps()) return
    const screens = changed(records)
    if (screens !== 'all' && !screens.size) return
    if (screens === 'all' || dirty === 'all') dirty = 'all'
    else for (const screen of screens) dirty.add(screen)
    refresh()
  })
  /** A screen grew or shrank with nothing changed inside it (a font arriving): its stops follow. */
  const sizes =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          if (ends.length || touchSnaps()) refresh()
        })

  /**
   * Each screen's top, as the scroll position that rests it just under the fixed week (K88). With
   * the window less the band as the height, sprintTarget sees only the part the screens move in.
   */
  function starts(band: number): number[] {
    const screens = [...document.querySelectorAll<HTMLElement>('[data-planner-screen]')]
    return screens.map((el) => el.getBoundingClientRect().top + window.scrollY - band)
  }

  /**
   * Each screen's rest and foot as scroll positions, in page order, under a band `band` tall
   * (K345); with SCREENS_AND_COPIES as `selector`, the copies beyond each end too (K100).
   */
  function reach(band: number, selector = '[data-planner-screen]'): Placed[] {
    const screens = [...document.querySelectorAll<HTMLElement>(selector)]
    return screens.map((el) => {
      const box = el.getBoundingClientRect()
      const rest = box.top + window.scrollY - band
      return { el, rest, foot: Math.max(rest, box.bottom + window.scrollY - window.innerHeight) }
    })
  }

  function go(step: number): boolean {
    const band = bandHeight()
    const target = sprintTarget(
      window.scrollY,
      window.innerHeight - band,
      starts(band),
      direction,
      step,
    )
    if (target === null) return false
    begin(target)
    return true
  }

  /**
   * Sprint to `target`: the gesture that asked for it has had its screen, and has moved the page,
   * so the rest of it is held at the edge it lands on too (K345).
   */
  function begin(target: number): void {
    clearTimeout(timer)
    spentOn = swipes.swipe
    edge.arrive(swipes.swipe)
    sprintTo(target, landed)
  }

  /**
   * On past screen `i`'s edge going `way` (K345): to the next screen's top, going down or up (K116
   * on every device; John: "Top, everywhere"), or round an end (K92).
   */
  function moveOn(screens: Reach[], i: number, way: 1 | -1): void {
    const next = screens[i + way]
    if (next) begin(next.rest)
    else wrap(way)
  }

  /** A sprint or a wrap has landed. */
  function landed(): void {
    last = window.scrollY
  }

  /** How far a scroll must go to count: 4% of the window, at least 16px (K45). */
  function step(): number {
    return Math.max(MIN_STEP_PX, window.innerHeight * STEP_SHARE)
  }

  /** Wrap round to the first screen or the last (K92), then rest as after a sprint. */
  function wrap(way: 1 | -1): void {
    clearTimeout(timer)
    spentOn = swipes.swipe
    edge.arrive(swipes.swipe)
    wrapAround(way, landed)
  }

  /** At rest. A finger still on the screen is holding the page where it is; its lifting decides. */
  function settle(): void {
    if (pageEasing()) {
      timer = setTimeout(settle, REST_MS)
      return
    }
    const focused = byFocus
    byFocus = false
    if (!enabled.value || finger || sprinting() || touchSnaps()) return
    if (!focused || !restOnFocus()) go(1)
  }

  /**
   * Keyboard focus scrolled the page (Tab to a control out of sight): it rests on the screen focus
   * is in, as near as that screen reaches, so the control stays in sight (K432). Going on to the
   * next screen, or to this one's top, would hide it and take focus along (focusAlong), and Today,
   * with a tab stop on every row, could not be tabbed through. False where focus is in no screen in
   * the window.
   */
  function restOnFocus(): boolean {
    const el = document.activeElement
    const screen = el?.closest<HTMLElement>(SCREEN)
    if (!el || !screen) return false
    const band = bandHeight()
    const box = el.getBoundingClientRect()
    if (box.bottom <= band || box.top >= window.innerHeight) return false
    const at = reach(band).find((r) => r.el === screen)
    if (!at) return false
    const target = Math.min(at.foot, Math.max(at.rest, window.scrollY))
    if (Math.abs(target - window.scrollY) >= 1) begin(target)
    return true
  }

  function onScroll(): void {
    followCurrent()
    if (!enabled.value) return
    if (touchSnaps()) {
      // The browser snaps; here the script only waits for rest, to step off a copy (K100).
      touchMoving = true
      scrolledThisTouch = true
      if (edgeTouch) edgeTouch.scrolled = true
      clearTimeout(restTimer)
      if (!restsByItself()) restTimer = setTimeout(rest, REST_MS)
      return
    }
    if (sprinting()) return
    const now = window.scrollY
    if (now !== last) direction = now > last ? 1 : -1
    last = now
    clearTimeout(timer)
    if (performance.now() - focusedAt < FOCUS_MS) byFocus = true
    // A wheel or a fling sprints at once; a scrollbar drag or the keyboard waits for rest (K45).
    const t = performance.now()
    const moving = t - wheelAt < WHEEL_MS || (!finger && t - liftAt < FLING_MS)
    if (moving && go(step())) return
    timer = setTimeout(settle, REST_MS)
  }

  /** A resize or rotation: no one scrolled, so no direction until the next scroll says one. */
  function onResize(): void {
    direction = 0
    last = window.scrollY
    clearTimeout(timer)
    timer = setTimeout(settle, REST_MS)
    // The window's height decides where a tall screen's stops go (K101).
    if (ends.length || touchSnaps()) refresh()
  }

  /**
   * The edge push (K345). A step that would cross the edge of the screen the page is on (edgeOf)
   * scrolls only to it, and its swipe has arrived there: the rest of it is held, however it runs,
   * as is the rest of one that moved on. A push from the edge (EdgePush) starts with a step of
   * another swipe (SwipeWatch: after a silence, or begun inside the last one's coasting), a mouse
   * wheel's click (each one a push of its own), or a wheel turned round, and moves on once it is
   * big enough, round an end at either end (K92).
   * One push, one screen (K94, K95): once a swipe has moved a screen, its coasting can't move the
   * page, however long it runs, so it never also scrolls the screen it lands on. A new swipe counts
   * once the sprint before has landed; nothing moves on while one runs (K96). A step back under
   * SETTLE_PX of a swipe that has moved the page is its finger settling: held. A bigger one is the
   * person turning round (K89): it stops a sprint where it is, and counts as a new swipe.
   */
  function onWheel(event: WheelEvent): void {
    if (!enabled.value || touchSnaps()) return
    if (document.querySelector(MODAL_OVER_THE_PAGE)) return
    // The browser's own (K108): a pinch, a sideways swipe (Back and Forward on a Mac), and a step
    // that scrolls an area inside the page.
    if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
    if (scrollsInside(event.target, Math.sign(event.deltaY))) return
    const now = performance.now()
    const gap = now - wheelAt
    wheelAt = now
    const way = Math.sign(event.deltaY) as 1 | -1 | 0
    const px = wheelPixels(event)
    const size = Math.abs(px)
    if (swipes.next(size, now) || swipeWay === 0) swipeWay = way
    if (gap >= WHEEL_MS) spinning = false
    const spent = spentOn === swipes.swipe || spinning
    if (way !== 0 && way === -swipeWay) {
      // A step back under SETTLE_PX of a swipe that has moved on, or is held at the edge it went
      // to: its finger settling as it lifts, held there. A bigger one turns the swipe round.
      const went = way > 0 ? -1 : 1
      if (size < SETTLE_PX && (spent || (edge.holds(swipes.swipe) && atEdge(went)))) {
        if (event.cancelable) event.preventDefault()
        return
      }
      swipeWay = way
    }
    if (sprinting() || spent) {
      // Held while a sprint runs (K96), and after it until another swipe, whose steps count once
      // the sprint has landed (K95).
      if (way === 0 || way === heading || wrapping) {
        event.preventDefault()
        return
      }
      // The other way: the person turning round (K89).
      stopSprint()
      last = window.scrollY
      swipes.restart(now)
      spinning = false
    }
    // A step the browser already sends uncancellable is its own (K108). Every other is cancelled,
    // so the next stays cancellable, and the script scrolls it, or holds it.
    if (!event.cancelable) return
    event.preventDefault()
    if (way === 0) return
    const down = way > 0 ? 1 : -1
    // A mouse wheel's click is a push of its own, so each click at an edge pushes; so does each
    // step of another swipe (EdgePush sees to both). A spin that scrolled the page is held at the
    // edge (K345): in lines its clicks still count, in pixels only once it has paused, a new swipe.
    // Clicks of a quick spin come closer than CLICK_QUIET_MS, each the size of the one before (K437).
    const clicked = size >= CLICK_PX && (gap >= CLICK_QUIET_MS || spinClick(size, notch))
    if (!clicked) notch = 0
    else notch = gap >= CLICK_QUIET_MS ? size : Math.min(size, notch)
    const click = event.deltaMode === 1 || (clicked && !edge.holds(swipes.swipe))
    const band = bandHeight()
    const screens = reach(band)
    const y = window.scrollY
    const to = edgeOf(y, down, screens)
    const crosses = to !== null && (down > 0 ? y + px > to.at + 0.5 : y + px < to.at - 0.5)
    if (!to || !crosses) {
      // Short of the edge: an ordinary scroll, and this swipe has moved the page.
      edge.arrive(swipes.swipe)
      through(px)
    } else if (Math.abs(y - to.at) >= 1) {
      // Past it: only as far as the edge, where the rest of this swipe is held.
      edge.arrive(swipes.swipe)
      through(to.at - y)
    } else {
      // At the edge: a push, which moves on once it is big enough.
      const room = window.innerHeight - band
      const swipe = swipes.swipe
      const step = { screen: to.screen, way: down, size, click, swipe, now, room } as const
      if (edge.push({ ...step, clicks: clicks.value })) {
        moveOn(screens, to.screen, down)
        spinning = click
      }
    }
  }

  /** Whether the page rests at the edge of the screen it is on, going `way` (K345). */
  function atEdge(way: 1 | -1): boolean {
    const to = edgeOf(window.scrollY, way, reach(bandHeight()))
    return to !== null && Math.abs(window.scrollY - to.at) < 1
  }

  /**
   * A wheel step the screens let through, `px` of it (as far as the edge at most, K345), scrolled
   * by script once its event is cancelled (K108). Chrome lets a page cancel only a scroll
   * sequence's first wheel event; once one goes through, the rest come uncancellable, so a swipe's
   * momentum couldn't be swallowed after its sprint (K94) and drifted into another. Cancelling every
   * step keeps the next one cancellable. One that already isn't is the browser's.
   */
  function through(px: number): void {
    window.scrollBy({ top: px, behavior: 'instant' })
  }

  /**
   * A finger coming down on a touch screen, measured for the edge push (K345). None, and the touch
   * is the browser's, for a second finger, while a dialog or popover is open, on a pinch-zoomed
   * page, or while the page sprints.
   */
  function fingerDown(event: TouchEvent, band: number): EdgeTouch | null {
    const point = event.touches?.[0]
    if (!point || event.touches.length > 1 || sprinting() || zoomedIn()) return null
    if (document.querySelector(OVER_THE_PAGE)) return null
    const spans = reach(band, SCREENS_AND_COPIES)
    const y = window.scrollY
    // The screen the page rests on: the one it is within 2px of, else the one above it.
    const near = spans.findIndex((s) => y > s.rest - 2 && y < s.foot + 2)
    const i = near >= 0 ? near : (edgeOf(y, -1, spans)?.screen ?? -1)
    const screen = spans[i] ?? null
    const height = window.innerHeight
    return {
      x: point.clientX,
      y: point.clientY,
      band,
      room: height - band,
      height,
      screen,
      down: screen && Math.abs(y - screen.foot) < 2 ? (spans[i + 1]?.rest ?? null) : null,
      up: screen && Math.abs(y - screen.rest) < 2 ? (spans[i - 1]?.rest ?? null) : null,
      downTo: screen && Math.abs(y - screen.foot) < 2 ? (spans[i + 1]?.el ?? null) : null,
      upTo: screen && Math.abs(y - screen.rest) < 2 ? (spans[i - 1]?.el ?? null) : null,
      pull: 0,
      moves: [{ t: performance.now(), y: point.clientY }],
      scrolled: false,
    }
  }

  /**
   * Move the screens and copies a pull moves `px` down the window (up when negative), and stand
   * each row of day names in them where it would stick were the page scrolled there (K344): at the
   * band's foot once its place has gone above it, never past its grid's foot. A stuck row holds its
   * place, as in iOS's own bounce; one that hasn't stuck yet moves with its screen until it does;
   * the foot of a grid coming down brings its names down only once it is a row's height below
   * the band.
   */
  function stretch(px: number): void {
    stretched = px
    for (const el of pulled) setStyle(el, 'transform', `translateY(${px}px)`)
    for (const h of heads) {
      const by = stuckAt(h.from + px, h.to + px, h.line) - (h.at + px)
      setStyle(h.el, 'transform', Math.abs(by) < 0.01 ? '' : `translateY(${by}px)`)
    }
  }

  /** Put what a pull moved back in its place at once, with no spring. */
  function unstretch(): void {
    cancelAnimationFrame(springFrame)
    springFrame = 0
    for (const el of [...pulled, ...heads.map((h) => h.el)]) setStyle(el, 'transform', '')
    pulled = []
    heads = []
    stretched = 0
  }

  /** Lift the copies of the day names in `rows` over their grids' own names (`raised`). */
  function raise(rows: Head[]): void {
    for (const { el } of rows) {
      if (!el.matches('[data-slot="day-names-copy"]')) continue
      setStyle(el, 'z-index', '4')
      raised.push(el)
    }
  }
  function lower(): void {
    for (const el of raised) setStyle(el, 'z-index', '')
    raised = []
  }

  /**
   * A short pull lifting: what it moved springs back, SPRING_MS along slideEase (K357), frame by
   * frame so the day names stand where they would stick in each (stretch), and paced as a touch
   * slide is, so a frame drawn late carries on from where the last left it; at once when motion is
   * reduced. A pull that swapped swaps back (K356). Then the browser snaps again, the copies of the
   * day names it raised go back under their grids' own names, and the page is placed as at rest.
   */
  function springBack(): void {
    const done = () => {
      unstretch()
      lower()
      snapOn()
      refresh()
    }
    unswap()
    cancelAnimationFrame(springFrame)
    if (reducedMotion() || !pulled.length) {
      done()
      return
    }
    const from = stretched
    let last = performance.now()
    let gone = 0
    const step = (now: number) => {
      gone += Math.min(FRAME_CAP_MS, Math.max(0, now - last))
      last = Math.max(last, now)
      if (gone >= SPRING_MS) {
        done()
        return
      }
      stretch(from * (1 - slideEase(gone / SPRING_MS)))
      springFrame = requestAnimationFrame(step)
    }
    springFrame = requestAnimationFrame(step)
  }

  /** A pull or its spring, ended at once: the screens back in place and the browser snapping. */
  function endPull(): void {
    unswap()
    if (!pulled.length) return
    unstretch()
    snapOn()
  }

  /**
   * Whether the pull would move on if the finger lifted now (pullTarget, the flick included), and
   * so the tracker it would move on to is current (K356): it swaps in once the pull gets there,
   * and back out under it (pullReach). A finger held still is looked at again once it has been
   * still SPEED_MS, when a flick's speed has gone.
   */
  function swapCheck(t: EdgeTouch): void {
    clearTimeout(swapTimer)
    if (!t.taken) return
    const reach = pullReach(t.pull, t.height, liftSpeed(t), t.over)
    const to = !reach ? null : t.taken > 0 ? t.downTo : t.upTo
    t.over = to ? reach : null
    swapPull(to?.dataset.tracker ?? null)
    if (to) swapTimer = setTimeout(() => swapCheck(t), SPEED_MS)
  }
  function unswap(): void {
    clearTimeout(swapTimer)
    swapPull(null)
  }

  /**
   * A finger's move on a touch screen (K345). The first one decides whose the touch is, since iOS
   * lets a page cancel only a touch's first move: once the page scrolls, the touch is the
   * browser's. Up or down (not sideways), past an edge the page rests at with somewhere past it,
   * cancelable, and not over an area that scrolls that way itself, it is the edge push's: the page
   * doesn't scroll, the browser's snap is off, and the screens and copies follow the finger,
   * damped (rubberBand), with the rows of day names in them standing where they would stick
   * (stretch), and the copies of them on sideways grids lifted over the grids' own (raise), as
   * they stay until the page rests. Otherwise it is the browser's, and only the screen it began on has places to rest until the page does
   * (guard), so it never leaves that screen (rule 1). True while the touch is a pull.
   */
  function pullMove(event: TouchEvent, t: EdgeTouch): boolean {
    const point = event.touches?.[0]
    if (!point) return false
    const dy = t.y - point.clientY
    t.moves.push({ t: performance.now(), y: point.clientY })
    if (t.taken === undefined) {
      const dx = t.x - point.clientX
      // A tap's finger shifts a little: the move that decides goes further (TAP_SLOP_PX).
      if (Math.abs(dx) < TAP_SLOP_PX && Math.abs(dy) < TAP_SLOP_PX) return false
      let way: 1 | -1 | 0 = 0
      if (event.cancelable && Math.abs(dy) >= Math.abs(dx))
        way = dy > 0 && t.down !== null ? 1 : dy < 0 && t.up !== null ? -1 : 0
      if (way !== 0 && scrollsInside(event.target, way)) way = 0
      t.taken = way
      if (way === 0) {
        if (t.screen) guard(t.screen.el)
        return false
      }
      snapOff()
      pulled = [...document.querySelectorAll<HTMLElement>(SCREENS_AND_COPIES)]
      heads = measureHeads(pulled)
      lower()
      raise(heads)
    }
    if (!t.taken) return false
    event.preventDefault()
    t.pull = Math.max(0, t.taken * dy)
    stretch(-t.taken * rubberBand(t.pull, t.room))
    swapCheck(t)
    return true
  }

  /**
   * A pull lifting (K345). One of EDGE_TOUCH_SHARE of the window moves on (pullTarget): the
   * stretch becomes scroll, so nothing jumps, and the page slides on to where the pull goes, eased
   * in and out (K357), in slideMs, so a long way (up onto a tall tracker's top) is never a blur.
   * The tracker it goes to has been current since the pull got far enough (K356), and stays so; the
   * lift goes by the same rule as the swap (pullReach), so the tracker on show is the one the page
   * moves on to. Snapping is off until it lands, and a finger is held still
   * meanwhile, as in any sprint; then the page rests there. The touch is over, so nothing scrolls
   * the screen it lands on (rule 2). A shorter pull, a cancelled one, or one with nowhere to go
   * springs back.
   */
  function release(t: EdgeTouch, cancelled: boolean): void {
    const way =
      cancelled || !t.taken ? 0 : pullTarget(t.taken * t.pull, t.height, liftSpeed(t), t.over)
    const to = way > 0 ? t.down : way < 0 ? t.up : null
    if (to === null) {
      springBack()
      return
    }
    const top = window.scrollY + way * rubberBand(t.pull, t.room)
    unstretch()
    window.scrollTo({ top, behavior: 'auto' })
    clearTimeout(swapTimer)
    sprintTo(to, rest)
    keepSwap()
  }

  /**
   * How fast a pull's finger was still going the way it pulls as it lifted, in px/ms: from where
   * it was SPEED_MS before (where it came down, for a shorter pull) to where it lifted.
   */
  function liftSpeed(t: EdgeTouch): number {
    const now = performance.now()
    const last = t.moves.at(-1)!
    let from = t.moves[0]!
    for (const m of t.moves) if (m.t <= now - SPEED_MS) from = m
    return (t.taken! * (from.y - last.y)) / Math.max(1, now - from.t)
  }

  function onTouchStart(event: TouchEvent): void {
    scrolledThisTouch = false
    // A second finger on a pull (a pinch) springs it back. Otherwise a spring still running ends
    // at once, so the screens measure where they rest (K345).
    if (edgeTouch?.taken && (event.touches?.length ?? 0) > 1) springBack()
    else endPull()
    edgeTouch = null
    unguard()
    // A finger on a row's grip carries the row (K276), and the page scrolls under it by script:
    // never a turn of the screens, nor a pull.
    onGrip =
      event.target instanceof Element && event.target.closest('[data-slot="row-grip"]') !== null
    if (onGrip) {
      if (gliding !== null) endGlide()
      points = []
      touchEnd = 0
      held = false
      return
    }
    finger = true
    held = sprinting()
    touchY = event.touches?.[0]?.clientY ?? 0
    touchEnd = sprinting() ? 0 : pageEnd()
    // A finger on the page stops a turn where it is; the browser snaps again (K103), a turn still
    // to come (a second finger on a slow drag) too.
    if (gliding !== null) endGlide()
    clearTimeout(stillTimer)
    if (turning) snapOn()
    turning = false
    track = [{ t: performance.now(), y: touchY }]
    dragFrom = window.scrollY
    points = []
    if (enabled.value && touchSnaps() && !held) {
      const band = bandHeight()
      points = snapPoints(band)
      room = window.innerHeight - band
      const spans = [
        ...document.querySelectorAll<HTMLElement>('[data-planner-screen], [data-snap-copy]'),
      ]
        .map((el) => ({ el, box: el.getBoundingClientRect() }))
        .map(({ el, box }) => ({ el, top: box.top + window.scrollY - band, height: box.height }))
        .sort((a, b) => a.top - b.top)
      // From a screen's top, a tall screen above is freed for this touch (K118): its top mark is
      // its one snap position, not every place where it covers the window, so a swipe up can't
      // rest at its foot. It is snapped as usual again once the page rests (place).
      const above = tallAbove(dragFrom, spans, room)
      spans.find((s) => s.top === above)?.el.setAttribute('data-snap-free', '')
      edgeTouch = fingerDown(event, band)
    }
  }
  function onTouchMove(event: TouchEvent): void {
    if (enabled.value && sprinting()) event.preventDefault()
    if (edgeTouch && pullMove(event, edgeTouch)) return
    const y = event.touches?.[0]?.clientY
    if (!points.length || y === undefined) return
    const now = performance.now()
    track.push({ t: now, y })
    // Keep one place from before the last SPEED_MS, so a move just after a pause has a speed.
    const i = track.findIndex((s) => s.t >= now - SPEED_MS)
    if (i > 1) track = track.slice(i - 1)
    judge()
    // A finger held still sends no more moves: look again once it has been still SPEED_MS.
    clearTimeout(stillTimer)
    stillTimer = setTimeout(judge, SPEED_MS)
  }
  /**
   * Where the page goes as a finger lifts, when the browser scrolled it past the edge of the screen
   * the touch began on (K345; touch): on to the next screen's top, or the top of the one before
   * (K116), a copy beyond an end included (K100), once it went past by EDGE_TOUCH_SHARE of the
   * window, as a pull that far would; back to that edge short of it. Null while the page is within
   * that screen, where the browser's snap rests it. John's swipes on his iPhone's first tracker,
   * 68px taller than the window, took the page 58px and 415px past its foot; the browser's snap
   * brought both back, one to its top, one to its foot, 68px from where it began (2026-12-19).
   */
  function overrun(t: EdgeTouch): number | null {
    if (!t.screen) return null
    const spans = reach(bandHeight(), SCREENS_AND_COPIES)
    const i = spans.findIndex((s) => s.el === t.screen!.el)
    const on = spans[i]
    if (!on) return null
    const y = window.scrollY
    const far = EDGE_TOUCH_SHARE * t.height
    if (y > on.foot + 1) return y - on.foot >= far ? (spans[i + 1]?.rest ?? on.foot) : on.foot
    if (y < on.rest - 1) return on.rest - y >= far ? (spans[i - 1]?.rest ?? on.rest) : on.rest
    return null
  }

  /**
   * A finger lifting. A swipe that began at an end and went a step the way past it, with the page
   * still there, wraps round (K92). On a touch screen, a pull the edge push took moves on or
   * springs back (K345); a touch the browser took that left the page past the edge of the screen
   * it began on glides on to the next screen or back to that edge (overrun); and a slow drag gone
   * a fifth of the window glides on to the next snap point (K103), never past the edges of the
   * screen it began on. A cancelled touch counts as a lift, and a cancelled pull never moves on.
   * Anything else is a scroll like any other.
   */
  function onTouchEnd(event: TouchEvent): void {
    // The carry has placed the page itself (carryEnds).
    if (onGrip) {
      onGrip = false
      return
    }
    finger = false
    const wasHeld = held
    held = false
    liftAt = performance.now()
    const y = event.changedTouches?.[0]?.clientY ?? touchY
    const way = Math.sign(touchY - y)
    clearTimeout(stillTimer)
    const touch = edgeTouch
    edgeTouch = null
    if (touch?.taken) {
      release(touch, event.type === 'touchcancel')
      return
    }
    // Nothing scrolled, so no fling follows: every screen is a place to rest again.
    if (touch && !touch.scrolled) unguard()
    const over = enabled.value && touch ? overrun(touch) : null
    if (over !== null) {
      turning = false
      snapOff()
      glide(over)
    } else if (turning) {
      // A slow drag gone far enough turns to the next stop, never past the edges of the screen it
      // began on (K103, K345).
      turning = false
      let target = enabled.value ? turnTarget(window.scrollY, dragFrom, points, room) : null
      if (target !== null && touch?.screen)
        target = Math.min(touch.screen.foot, Math.max(touch.screen.rest, target))
      if (target === null || Math.abs(target - window.scrollY) < 1) snapOn()
      else glide(target)
    }
    // Where the browser snaps, a swipe past an end lands on a copy by itself (K100).
    if (
      enabled.value &&
      !touchSnaps() &&
      touchEnd !== 0 &&
      way === touchEnd &&
      pageEnd() === touchEnd &&
      Math.abs(touchY - y) >= step()
    ) {
      wrap(touchEnd)
      return
    }
    // A touch that scrolled nothing (a tap) is no move to wait for, where the browser says when a
    // move comes to rest (`scrollend`): none comes, and marked moving the page would never be
    // placed again until the next scroll (refresh). That holds for a tap with nothing tracked too,
    // as one on the sidebar over the page (fingerDown's OVER_THE_PAGE, K374).
    const scrolled = touch ? touch.scrolled : scrolledThisTouch
    if (!(!scrolled && touchSnaps() && restsByItself())) onScroll()
    // A finger held while a sprint ran scrolled nothing, so no rest follows by itself: once the
    // sprint has landed, the page rests where it went, its stops laid (K101, K345).
    if (wasHeld && !sprinting() && enabled.value && touchSnaps()) rest()
  }

  watch(enabled, (on) => {
    if (!on) {
      clearTimeout(timer)
      clearTimeout(stillTimer)
      if (turning || gliding !== null) endGlide()
      turning = false
      edgeTouch = null
      endPull()
      unguard()
    }
    dirty = 'all'
    refresh()
  })
  function onScrollEnd(): void {
    if (enabled.value && touchSnaps()) rest()
  }
  function onFocusIn(event: FocusEvent): void {
    focusedAt = performance.now()
    if (event.target instanceof Element) focusInto(event.target)
  }
  onMounted(() => {
    last = window.scrollY
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    sizes?.observe(document.body)
    refresh()
    placeAtRest = () => {
      if (!enabled.value || !touchSnaps()) return
      touchMoving = false
      rest()
    }
    pageMoving = () => carrying || finger || sprinting() || gliding !== null || pulled.length > 0
    window.addEventListener('scrollend', onScrollEnd, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    window.addEventListener('touchcancel', onTouchEnd, { passive: true })
    window.addEventListener('focusin', onFocusIn)
  })
  onBeforeUnmount(() => {
    clearTimeout(timer)
    clearTimeout(restTimer)
    clearTimeout(stillTimer)
    if (turning || gliding !== null) endGlide()
    edgeTouch = null
    endPull()
    unguard()
    cancelAnimationFrame(refreshFrame)
    observer.disconnect()
    sizes?.disconnect()
    placeAtRest = null
    pageMoving = null
    carrying = false
    for (const end of ends) end.copy.remove()
    ends = []
    window.removeEventListener('scrollend', onScrollEnd)
    stopSprint()
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', onResize)
    window.removeEventListener('wheel', onWheel)
    window.removeEventListener('touchstart', onTouchStart)
    window.removeEventListener('touchmove', onTouchMove)
    window.removeEventListener('touchend', onTouchEnd)
    window.removeEventListener('touchcancel', onTouchEnd)
    window.removeEventListener('focusin', onFocusIn)
    clearTimeout(swapTimer)
    forgetCurrent()
  })
}

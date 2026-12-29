/*
 * What the wheel and a finger mean to the planner's screens, as numbers in and an answer out: how
 * far is a push, which wheel steps are one swipe, where the page may rest (screenSprint.ts moves it).
 */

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
 * a number of clicks, Settings › Labs › Scrolling (K420, K500). A gesture that moves on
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
 * How many scrolls of a trackpad move on whatever their distance (K498), where as many clicks of a
 * mouse wheel do: Settings › Labs › Scrolling at Sensitive (K500). Two small ones fall short of
 * EDGE_WHEEL_SHARE, the more so in a tall window, where that share is a longer way.
 */
export const EDGE_SCROLLS = 2
/** How far a swipe must go past the edge to be one of those scrolls: a brush of the pad is none. */
export const SCROLL_PX = 30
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
/** The shortest time a wheel step is taken to cover, so a burst of steps can't read as fast. */
export const MIN_STEP_MS = 8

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
 * reached, or once EDGE_SCROLLS swipes in it have each gone SCROLL_PX (K498) and `clicks` is no
 * more: two small scrolls add up to a big one. A push is forgotten after EDGE_RESET_MS without a
 * step, when the wheel turns the other way, at another screen's edge, when the gesture moves the
 * page, and once it has moved on.
 */
export class EdgePush {
  /** The swipe that has moved the page, whose steps are held (0 for none yet). */
  private held = 0
  private way = 0
  private screen = -1
  private at = -Infinity
  private sum = 0
  private clicks = 0
  /** The swipe whose pixels came last, how far it has gone, and how many have gone SCROLL_PX. */
  private swipe = 0
  private swiped = 0
  private scrolls = 0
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
    this.swipe = 0
    this.swiped = 0
    this.scrolls = 0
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
      let size = step.size
      if (this.start > 0 && gap < CLICK_QUIET_MS) {
        // The click before was this swipe's first step: pixels, like the rest of it.
        this.clicks--
        size += this.start
      }
      this.start = 0
      this.sum += size
      if (step.swipe !== this.swipe) {
        this.swipe = step.swipe
        this.swiped = 0
      }
      if (this.swiped < SCROLL_PX && this.swiped + size >= SCROLL_PX) this.scrolls++
      this.swiped += size
    }
    const far = this.sum >= EDGE_WHEEL_SHARE * step.room
    const twice = step.clicks <= EDGE_SCROLLS && this.scrolls >= EDGE_SCROLLS
    if (this.clicks < step.clicks && !far && !twice) return false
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

/**
 * Where a row of day names stands in the window (K344): in its place `from` while that is below
 * the `line` it sticks at, at the line once its place has gone above it, and never lower than `to`,
 * where its grid's foot pushes it up.
 */
export function stuckAt(from: number, to: number, line: number): number {
  return Math.max(from, Math.min(line, to))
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
export function wheelPixels(event: WheelEvent): number {
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1
  return event.deltaY * unit
}

/** A box's top and bottom in page coordinates. */
export type Span = { top: number; bottom: number }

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

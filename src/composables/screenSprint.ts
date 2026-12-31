import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { OVER_THE_PAGE, zoomedIn } from '@/composables/overPage'
import { DEFAULT_WHEEL_CLICKS } from '@/lib/accountSettings'
import {
  commit,
  FOCUS_MS,
  focusAlong,
  focusInto,
  followCurrent,
  forgetCurrent,
  keepSwap,
  setCurrent,
  swapPull,
  uncommit,
} from '@/composables/currentTracker'
import {
  CLICK_PX,
  CLICK_QUIET_MS,
  EDGE_TOUCH_SHARE,
  edgeOf,
  EdgePush,
  FLING_MS,
  GLIDE_MS,
  MIN_STEP_PX,
  type PullReach,
  pullReach,
  pullTarget,
  type Reach,
  REST_MS,
  restOn,
  rubberBand,
  scrollsInside,
  SETTLE_PX,
  slideEase,
  slideMs,
  SLOW_SPEED,
  SPEED_MS,
  spinClick,
  SPRING_MS,
  SPRINT_MS,
  sprintTarget,
  STEP_SHARE,
  stopOffsets,
  stuckAt,
  SwipeWatch,
  tallAbove,
  TAP_SLOP_PX,
  turnTarget,
  WHEEL_MS,
  wheelPixels,
} from '@/composables/screenGestures'
import {
  bandHeight,
  copyOf,
  guard,
  type Head,
  headOver,
  JUMP,
  measureHeads,
  MODAL_OVER_THE_PAGE,
  OFF,
  openGroupSpans,
  pageEasing,
  pageEnd,
  type Placed,
  pullStyled,
  reducedMotion,
  sameScroll,
  SCREEN,
  screenInView,
  SCREENS_AND_COPIES,
  setStyle,
  snapShowing,
  snapsOn,
  touchSnaps,
  trackerAt,
  unguard,
} from '@/composables/screenPlaces'

// The names the rest of the app and the tests read from here.
export {
  currentTracker,
  FADE_MS,
  FADE_OUT_MS,
  focusHeading,
  followCurrent,
  forgetCurrent,
  showTracker,
} from '@/composables/currentTracker'
export {
  CLICK_PX,
  CLICK_QUIET_MS,
  EDGE_RESET_MS,
  EDGE_SCROLLS,
  EDGE_TOUCH_SHARE,
  EDGE_WHEEL_SHARE,
  edgeOf,
  EdgePush,
  type EdgeStep,
  FLICK_KEEP,
  FLICK_SHARE,
  FLICK_SPEED,
  FLING_MS,
  GLIDE_MS,
  MIN_STEP_MS,
  MIN_STEP_PX,
  PULL_PACE,
  type PullReach,
  pullReach,
  pullTarget,
  type Reach,
  REST_MS,
  restOn,
  rubberBand,
  SCROLL_PX,
  scrollsInside,
  SETTLE_PX,
  slideEase,
  slideMs,
  SLOW_SPEED,
  SPEED_MS,
  spinClick,
  SPRING_MS,
  SPRINT_MS,
  sprintTarget,
  STEP_SHARE,
  STOP_SHARE,
  stopOffsets,
  stuckAt,
  SWAP_SLACK_PX,
  SWIPE_GAP_MS,
  SWIPE_MIN_MS,
  SwipeWatch,
  tallAbove,
  TAP_SLOP_PX,
  TOUCH_SLIDE_MS,
  TURN_SHARE,
  turnTarget,
  WHEEL_MS,
} from '@/composables/screenGestures'
export {
  bandHeight,
  headOver,
  openGroupSpans,
  pageEasing,
  pageEnd,
  screenInView,
  touchSnaps,
  trackerInView,
} from '@/composables/screenPlaces'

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
 * at once (2026-12-19). One that takes a wrap's place takes its copy away as it lands (K92).
 */
export function sprintTo(top: number, done?: () => void): void {
  // A sprint running ends where it is, and the browser's snap goes off before anything reads the
  // page: with it on even for an instant, laying the page out (as reading its position does)
  // snaps it to the nearest snap point, and the sprint would start from there, a step back from
  // where a pull handed it over (K345).
  cancelAnimationFrame(frame)
  landing = null
  wrapping = false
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
    dropWrapCopies()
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
    dropWrapCopies()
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

/** How far a focus ring reaches out from its element: a 2px ring 2px out. */
const RING = 4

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
 * Rest the page with `screen`'s top just under the band (K115), at once, and make its tracker
 * current at once (K356).
 */
export function restOnScreen(screen: HTMLElement): void {
  // A sprint still running would carry the page on from here.
  stopSprint()
  const top = screen.getBoundingClientRect().top + window.scrollY - bandHeight()
  restingOn = screen
  window.scrollTo({ top, behavior: 'auto' })
  if (screen.dataset.tracker) setCurrent(screen.dataset.tracker, true)
}

/** A tracker's own screen, not a copy of it. */
function plannerScreen(id: string): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>('[data-planner-screen]')].find(
    (s) => s.dataset.tracker === id,
  )
}
/** Where the top of a tracker's screen is in the window; null with none. */
export function screenTop(id: string): number | null {
  return plannerScreen(id)?.getBoundingClientRect().top ?? null
}

/**
 * Rest the page on tracker `id`'s screen, else on the screen on show (K234): once another week is
 * on screen, the tracker that was on show stays there, its top just under the band. The band can
 * be taller or shorter in the new week ("View current week", K130) and the screens hold other
 * rows, so the browser's snap would otherwise leave the page across two screens.
 */
export function restOnTracker(id: string): void {
  const screen = plannerScreen(id) ?? screenInView()
  if (screen) restOnScreen(screen)
}

/**
 * Keep the page on tracker `id` as the screens' rows change under it (K389): a phone's strip rests
 * on other weeks, and a tall screen read at its foot can become too short to reach the window,
 * where the browser's snap goes on to the next tracker. The page goes to the nearest place it may
 * rest on the tracker's own screen; it stays where it is while that screen still fills the window,
 * and while the page is on its way somewhere, by a finger or by itself. With `stood`, where its top
 * was in the window before the change, the page first goes back to the same place on it: a screen
 * that came or went over it moved it, and only some browsers keep the place themselves (K510).
 */
export function holdTracker(id: string, stood: number | null = null): void {
  if (pageMoving?.()) return
  const screen = plannerScreen(id)
  if (!screen) return
  const moved = stood === null ? 0 : screen.getBoundingClientRect().top - stood
  if (Math.abs(moved) > 1) window.scrollTo({ top: window.scrollY + moved, behavior: 'auto' })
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

/**
 * Takes away the copy of a wrap that another sprint replaced, once the page has landed. One over the
 * page had pushed it down, so the page moves up as far, and nothing moves on screen.
 */
function dropWrapCopies(): void {
  for (const copy of document.querySelectorAll('[data-wrap-copy]')) {
    const over = copy.nextElementSibling?.hasAttribute('data-planner-screen') ?? false
    const { height } = copy.getBoundingClientRect()
    copy.remove()
    if (over) window.scrollTo({ top: window.scrollY - height, behavior: 'auto' })
  }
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
  // With reduced motion it has landed already.
  wrapping = sprinting()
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
 * `clicks` clicks (K420), EDGE_WHEEL_SHARE of the window or EDGE_SCROLLS scrolls (EdgePush,
 * edgeOf). At either end the same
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
    // Within a pixel of the edge is at it, however small the step: a page rests on a whole pixel, an
    // edge needn't, and a zoomed browser sends part pixels (K498).
    const there = to !== null && Math.abs(y - to.at) < 1
    const crosses = to !== null && (down > 0 ? y + px > to.at + 0.5 : y + px < to.at - 0.5)
    if (!to || !(there || crosses)) {
      // Short of the edge: an ordinary scroll, and this swipe has moved the page.
      edge.arrive(swipes.swipe)
      through(px)
    } else if (!there) {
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
      stopSprint()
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

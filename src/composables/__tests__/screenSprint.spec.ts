import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref, type Ref } from 'vue'
import { mount } from '@vue/test-utils'
import {
  EDGE_RESET_MS,
  EDGE_SCROLLS,
  EDGE_TOUCH_SHARE,
  EDGE_WHEEL_SHARE,
  EdgePush,
  FLICK_KEEP,
  FLICK_SHARE,
  FLICK_SPEED,
  SCROLL_PX,
  SWAP_SLACK_PX,
  PULL_PACE,
  SETTLE_PX,
  SWIPE_GAP_MS,
  SWIPE_MIN_MS,
  SwipeWatch,
  SPRING_MS,
  slideEase,
  slideMs,
  stuckAt,
  pullReach,
  pullTarget,
  TOUCH_SLIDE_MS,
  currentTracker,
  followCurrent,
  forgetCurrent,
  holdTracker,
  showTracker,
  rubberBand,
  bandHeight,
  edgeOf,
  focusOnScreen,
  headOver,
  openGroupSpans,
  keepInView,
  pageEnd,
  restOn,
  pageEasing,
  restOnScreen,
  restOnTracker,
  screenInView,
  trackerInView,
  tallAbove,
  stopSprint,
  wrapAround,
  sprintToScreen,
  REST_MS,
  SPRINT_MS,
  WHEEL_MS,
  sprintTarget,
  sprinting,
  sprintTo,
  STOP_SHARE,
  stopOffsets,
  GLIDE_MS,
  SPEED_MS,
  TURN_SHARE,
  turnTarget,
  useScreenSprint,
} from '@/composables/screenSprint'
import { MAX_WHEEL_CLICKS, MIN_WHEEL_CLICKS } from '@/lib/accountSettings'
import mouse from './fixtures/mouse-wheel.json'
import windowsMouse from './fixtures/mouse-wheel-windows.json'
import recording from './fixtures/trackpad-swipes.json'
import phone from './fixtures/phone-touches.json'

/** One wheel step John's trackpad sent: when (ms) and how far (deltaY, px). */
type Step = [number, number]

/**
 * John's swipes on his MacBook's trackpad (fixtures/trackpad-swipes.json, recorded 2026-12-20), as
 * he made them: a new one after a silence of 100ms or more (inside a swipe the longest is 70ms,
 * the pause before its coasting's last step; between two the shortest is 107ms), and the one he
 * began inside the last one's coasting, at `rebuilds` (double's step 257: `… 4 3 6 16 19 21 …`).
 */
function swipesOf(steps: Step[], rebuilds: number[] = []): Step[][] {
  const swipes: Step[][] = []
  steps.forEach((step, i) => {
    if (i === 0 || step[0] - steps[i - 1]![0] >= 100 || rebuilds.includes(i)) swipes.push([])
    swipes.at(-1)!.push(step)
  })
  return swipes
}
const trials = recording.trials as unknown as Record<'bad' | 'double' | 'single', Step[]>
/** Three big "slightly bad" swipes, each one that carried on through a tall tracker. */
const bad = swipesOf(trials.bad)
/**
 * Seven swipes John made to move on with two: the second 268ms after the first one's coasting
 * ended, or inside it as a clear rebuild; two he held to a stop, which end in steps back of 1–3px.
 */
const double = swipesOf(trials.double, [257])
/** Three ordinary swipes, the first two 107ms apart. */
const single = swipesOf(trials.single)

/** A <main> whose own animation runs until `stop()` (K210): the page easing under the bar. */
function easingPage(): { stop: () => void } {
  const main =
    document.querySelector('main') ?? document.body.appendChild(document.createElement('main'))
  let state: AnimationPlayState = 'running'
  main.getAnimations = () => [{ playState: state } as Animation]
  return { stop: () => (state = 'finished') }
}

describe('sprintTarget (K38)', () => {
  // Two screens: Exercises 0–1300 (taller than the 800px window), Food from 1300.
  const starts = [0, 1300]

  it('leaves a scroll alone inside one screen, a tall one included', () => {
    expect(sprintTarget(0, 800, starts, 1)).toBeNull()
    expect(sprintTarget(300, 800, starts, 1)).toBeNull()
    expect(sprintTarget(500, 800, starts, -1)).toBeNull()
    expect(sprintTarget(1300, 800, starts, -1)).toBeNull()
  })

  it('sprints on in the direction of travel when both screens show', () => {
    expect(sprintTarget(520, 800, starts, 1)).toBe(1300)
    // Up, to the earlier screen's top (K116 on every device: "Top for those too").
    expect(sprintTarget(1200, 800, starts, -1)).toBe(0)
  })

  it('settles on the screen that fills more of the window when nobody scrolled (K40)', () => {
    // Food shows from 1300 to 1400 of 600–1400: Exercises fills more, so back to its end.
    expect(sprintTarget(600, 800, starts, 0)).toBe(500)
    // Food shows from 1300 to 1500 of 700–1500: it is half-way, so Food (ties go down).
    expect(sprintTarget(1100, 800, starts, 0)).toBe(1300)
    expect(sprintTarget(300, 800, starts, 0)).toBeNull()
  })

  it('counts a line within a pixel of the edge as no line', () => {
    expect(sprintTarget(500.5, 800, starts, 1)).toBeNull()
    expect(sprintTarget(1299.5, 800, starts, 1)).toBeNull()
  })

  it('counts a line only once it is a step inside the window, when given one (K45)', () => {
    expect(sprintTarget(520, 800, starts, 1, 32)).toBeNull()
    expect(sprintTarget(540, 800, starts, 1, 32)).toBe(1300)
    expect(sprintTarget(1280, 800, starts, -1, 32)).toBeNull()
    expect(sprintTarget(1260, 800, starts, -1, 32)).toBe(0)
  })
})

describe('turnTarget (K103)', () => {
  const points = [0, 800, 1600, 2400]

  it('turns once a drag has gone a share of the window, the way it went', () => {
    const far = 800 * TURN_SHARE
    expect(turnTarget(800 + far, 800, points, 800)).toBe(1600)
    expect(turnTarget(800 - far, 800, points, 800)).toBe(0)
  })

  it('leaves a shorter drag to the browser', () => {
    expect(turnTarget(800 + 800 * TURN_SHARE - 1, 800, points, 800)).toBeNull()
    expect(turnTarget(800, 800, points, 800)).toBeNull()
  })

  it('goes to the next point past where the page is, not past where it started', () => {
    expect(turnTarget(1700, 800, points, 800)).toBe(2400)
    expect(turnTarget(1600, 800, points, 800)).toBe(1600) // already there
  })

  it('has nowhere to go past the last point', () => {
    expect(turnTarget(2600, 2400, points, 800)).toBeNull()
  })
})

describe('restOn (K111)', () => {
  // A screen from 900 to 2100 in page coordinates, a 900px window, a 100px bar over the screens.
  const screen = { top: 900, bottom: 2100 }

  it('rests a screen that fits at its top, under the bar', () => {
    expect(restOn({ top: 900, bottom: 1700 }, { top: 1000, bottom: 1050 }, 100, 900)).toBe(800)
  })

  it('rests at the top of a tall screen when the element shows there', () => {
    expect(restOn(screen, { top: 1000, bottom: 1050 }, 100, 900)).toBe(800)
  })

  it('rests a tall screen’s foot at the window’s foot for an element near its end', () => {
    // Add, under the last row: the next screen's top stays just out of sight.
    expect(restOn(screen, { top: 2000, bottom: 2050 }, 100, 900)).toBe(1200)
  })

  it('centres an element in the middle of a long screen, inside the screen', () => {
    const at = restOn({ top: 900, bottom: 4000 }, { top: 2500, bottom: 2600 }, 100, 900)
    expect(at).toBe(2500 - 100 - (800 - 100) / 2)
  })

  it('never rests across two screens', () => {
    for (const el of [900, 1300, 1700, 2040]) {
      const at = restOn(screen, { top: el, bottom: el + 50 }, 100, 900)
      expect(at).toBeGreaterThanOrEqual(800)
      expect(at).toBeLessThanOrEqual(1200)
    }
  })

  it('keeps an element clear of its grid’s stuck day names, `head` tall under the band (K344)', () => {
    // A tall element past the screen's first window, its top just under the band at the foot:
    // under the names there, so the page rests with it lower in the window instead.
    expect(restOn(screen, { top: 1320, bottom: 1710 }, 100, 900)).toBe(1200)
    expect(restOn(screen, { top: 1320, bottom: 1710 }, 100, 900, 80)).toBe(
      1320 - 100 - 80 - (900 - 100 - 80 - 390) / 2,
    )
    // In the middle, it is centred in the window under the band and the names.
    const at = restOn({ top: 900, bottom: 4000 }, { top: 2500, bottom: 2600 }, 100, 900, 80)
    expect(at).toBe(2500 - 100 - 80 - (800 - 80 - 100) / 2)
    expect(2500 - at).toBeGreaterThanOrEqual(100 + 80)
  })
})

describe('tallAbove (K118)', () => {
  // Three screens in scroll positions: a tall one (1200), one that fits (700), a tall one (1000),
  // in a 700px window under the band.
  const screens = [
    { top: 0, height: 1200 },
    { top: 1200, height: 700 },
    { top: 1900, height: 1000 },
  ]

  it('finds the tall screen above a screen’s top, by its top', () => {
    expect(tallAbove(1200, screens, 700)).toBe(0)
  })

  it('finds none above when the screen above fits, whose snap lands on its top anyway', () => {
    expect(tallAbove(1900, screens, 700)).toBeNull()
  })

  it('finds none from inside a screen, where its stops decide', () => {
    expect(tallAbove(1500, screens, 700)).toBeNull()
    expect(tallAbove(2300, screens, 700)).toBeNull()
  })

  it('has nowhere to go from the first screen', () => {
    expect(tallAbove(0, screens, 700)).toBeNull()
  })

  it('takes a page resting a pixel off a top as at it', () => {
    expect(tallAbove(1200.6, screens, 700)).toBe(0)
  })
})

describe('screenInView and restOnScreen (K115)', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  function screensAt(tops: number[], height: number): HTMLElement[] {
    document.body.innerHTML = tops.map(() => '<section data-planner-screen></section>').join('')
    const screens = [...document.querySelectorAll<HTMLElement>('section')]
    screens.forEach((s, i) => {
      const top = tops[i]!
      s.getBoundingClientRect = () =>
        ({
          top,
          bottom: top + height,
          height,
          left: 0,
          right: 0,
          width: 0,
          x: 0,
          y: top,
        }) as DOMRect
    })
    return screens
  }

  it('finds the screen showing most of itself in the window', () => {
    // jsdom's window is 768 tall: the second screen shows 568px, the first 200.
    const screens = screensAt([-600, 200, 1000], 800)
    expect(screenInView()).toBe(screens[1])
  })

  it('finds none where there are no screens', () => {
    document.body.innerHTML = '<main></main>'
    expect(screenInView()).toBeNull()
  })

  it('rests the page with the screen’s top at the window’s top when nothing is fixed over it', () => {
    const screens = screensAt([-600, 200, 1000], 800)
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(1000)
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    restOnScreen(screens[1]!)
    expect(scrollTo).toHaveBeenCalledWith({ top: 1200, behavior: 'auto' })
  })

  it('names the tracker on show, and rests on it again after the week changes (K234)', () => {
    const screens = screensAt([-600, 200, 1000], 800)
    screens.forEach((s, i) => (s.dataset.tracker = ['strength', 'cardio', 'food'][i]))
    expect(trackerInView()).toBe('cardio')
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(1000)
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    restOnTracker('food')
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 2000, behavior: 'auto' })
    // A tracker the new week doesn't show: the screen on show instead.
    restOnTracker('mobility')
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 1200, behavior: 'auto' })
  })

  it('names the tracker of a copy beyond an end while it shows most, as a wrap brings it in (K92, K115)', () => {
    // The copy of Food above Strength, a wrap partway down it: the copy shows 600px, Strength 168.
    const screens = screensAt([-200, 600, 1400], 800)
    screens[0]!.removeAttribute('data-planner-screen')
    screens[0]!.setAttribute('data-snap-copy', '')
    screens.forEach((s, i) => (s.dataset.tracker = ['food', 'strength', 'cardio'][i]))
    expect(trackerInView()).toBe('food')
    // The wheel's wrap copy counts too.
    screens[0]!.removeAttribute('data-snap-copy')
    screens[0]!.setAttribute('data-wrap-copy', '')
    expect(trackerInView()).toBe('food')
    // The screen on show for the A key and the page's own rests is still a real one.
    expect(screenInView()).toBe(screens[1])
  })

  it('names no tracker and rests nowhere where there are no screens (K234)', () => {
    document.body.innerHTML = '<main></main>'
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    expect(trackerInView()).toBeNull()
    restOnTracker('cardio')
    expect(scrollTo).not.toHaveBeenCalled()
  })
})

describe('focusOnScreen (K111)', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  function rect(top: number, bottom: number): DOMRect {
    return {
      top,
      bottom,
      left: 0,
      right: 0,
      width: 0,
      height: bottom - top,
      x: 0,
      y: top,
    } as DOMRect
  }

  it('rests the page on the button’s screen before it takes focus, so the browser scrolls nothing', () => {
    document.body.innerHTML =
      '<section data-planner-screen><button>Add exercise</button></section><section data-planner-screen></section>'
    const [screen] = document.querySelectorAll('section')
    const button = document.querySelector('button')!
    vi.spyOn(screen!, 'getBoundingClientRect').mockReturnValue(rect(0, 1200))
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(rect(1100, 1150))
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const focus = vi.spyOn(button, 'focus')
    focusOnScreen(button)
    // The screen is taller than jsdom's window: its foot rests at the window's foot.
    expect(scrollTo).toHaveBeenCalledWith({ top: 1200 - innerHeight, behavior: 'auto' })
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
    expect(document.activeElement).toBe(button)
  })

  it('focuses as usual outside the screens', () => {
    document.body.innerHTML = '<button>Settings</button>'
    const button = document.querySelector('button')!
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    focusOnScreen(button)
    expect(scrollTo).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(button)
  })
})

describe('the day names over a grid’s rows (K344)', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  function rect(top: number, bottom: number): DOMRect {
    return {
      top,
      bottom,
      left: 0,
      right: 0,
      width: 0,
      height: bottom - top,
      x: 0,
      y: top,
    } as DOMRect
  }

  /** A screen with a grid: its heading row 70px tall, and a box in its rows. */
  function grid(): { screen: HTMLElement; box: HTMLElement; name: HTMLElement } {
    document.body.innerHTML =
      '<section data-planner-screen><table data-week-grid><thead><tr><th><button>Mon</button></th></tr></thead>' +
      '<tbody><tr><td><button>Box</button></td></tr></tbody></table></section>'
    vi.spyOn(document.querySelector('thead > tr')!, 'getBoundingClientRect').mockReturnValue(
      rect(0, 70),
    )
    return {
      screen: document.querySelector('section')!,
      box: document.querySelector('tbody button')!,
      name: document.querySelector('thead button')!,
    }
  }

  it('headOver is the heading row’s height for what sits in the rows, and 0 for the names', () => {
    const { box, name } = grid()
    expect(headOver(box)).toBe(70)
    expect(headOver(name)).toBe(0)
    expect(headOver(document.body)).toBe(0)
  })

  it('openGroupSpans measures each open group from its heading, less the names, to its last row (K403)', () => {
    document.body.innerHTML =
      '<section data-planner-screen><table data-week-grid><thead><tr><th>Mon</th></tr></thead><tbody>' +
      '<tr data-row-kind="item"><th>Squats</th></tr>' +
      '<tr data-group-row data-open data-row-group="g:Upper"><th>Upper</th><td></td></tr>' +
      '<tr data-member data-row-group="g:Upper"><th>Push-ups</th><td></td></tr>' +
      '<tr data-member data-row-group="g:Upper"><th>Pull-ups</th><td></td></tr>' +
      '<tr data-group-row data-row-group="g:Legs"><th>Legs</th><td></td></tr>' +
      '<tr data-member data-row-group="g:Legs"><th>Lunges</th><td></td></tr>' +
      '</tbody></table></section>'
    const screen = document.querySelector('section')!
    vi.spyOn(screen, 'getBoundingClientRect').mockReturnValue(rect(-100, 2000))
    vi.spyOn(document.querySelector('thead > tr')!, 'getBoundingClientRect').mockReturnValue(
      rect(0, 70),
    )
    // Each row 60px from 200px; the open heading's days are not drawn (folded).
    for (const [i, row] of [...document.querySelectorAll('tbody tr')].entries()) {
      for (const cell of row.querySelectorAll('th, td')) {
        const undrawn = row.hasAttribute('data-open') && cell.tagName === 'TD'
        vi.spyOn(cell, 'getBoundingClientRect').mockReturnValue(
          undrawn ? rect(0, 0) : rect(200 + i * 60, 260 + i * 60),
        )
      }
    }
    // The heading at 260, under 70px of names, to Pull-ups' foot at 440; Legs is folded.
    expect(openGroupSpans(screen)).toEqual([{ top: 260 + 100 - 70, bottom: 440 + 100 }])
  })

  it('openGroupSpans is empty where nothing is laid out', () => {
    grid()
    document.querySelector('tbody')!.innerHTML =
      '<tr data-group-row data-open data-row-group="g:A"><th>A</th></tr>'
    expect(openGroupSpans(document.querySelector('section')!)).toEqual([])
  })

  it('keepInView rests the page so a box under the stuck names shows below them', () => {
    const { screen, box } = grid()
    // The screen runs from 2000px above the window to 1000px below its foot; no band (jsdom).
    vi.spyOn(screen, 'getBoundingClientRect').mockReturnValue(rect(-2000, innerHeight + 1000))
    vi.spyOn(box, 'getBoundingClientRect').mockReturnValue(rect(20, 80))
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    keepInView(box)
    expect(scrollTo).toHaveBeenCalledOnce()
    const top = scrollTo.mock.calls[0]![0] as unknown as { top: number }
    // The box, ring and all, lands under the 70px of names.
    expect(20 - 4 - top.top).toBeGreaterThanOrEqual(70)
  })

  it('keepInView leaves a box in sight on a page resting inside its screen alone', () => {
    const { screen, box } = grid()
    vi.spyOn(screen, 'getBoundingClientRect').mockReturnValue(rect(-2000, innerHeight + 1000))
    vi.spyOn(box, 'getBoundingClientRect').mockReturnValue(rect(300, 360))
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    keepInView(box)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('keepInView brings a page resting across two screens back onto the box’s', () => {
    const { screen, box } = grid()
    // The screen's foot is 200px above the window's: the next screen shows under it.
    vi.spyOn(screen, 'getBoundingClientRect').mockReturnValue(rect(-2000, innerHeight - 200))
    vi.spyOn(box, 'getBoundingClientRect').mockReturnValue(rect(300, 360))
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    keepInView(box)
    // Its foot at the window's foot.
    expect(scrollTo).toHaveBeenCalledWith({ top: scrollY - 200, behavior: 'auto' })
  })
})

describe('stopOffsets (K101)', () => {
  it('has none where the screen fits', () => {
    expect(stopOffsets(653, 653)).toEqual([])
    expect(stopOffsets(654, 653)).toEqual([]) // a pixel over is a rounding
  })

  it('rests last where the screen’s foot meets the window’s', () => {
    expect(stopOffsets(762, 653)).toEqual([109])
  })

  it('steps a share of the window at a time on a long screen', () => {
    const step = Math.round(600 * STOP_SHARE)
    expect(stopOffsets(2000, 600)).toEqual([step, 2 * step, 1400])
  })

  it('leaves out a step that would come only a few pixels before the foot', () => {
    // 600 over in a 600px window: a step at 480 would leave 120, under a quarter of a step.
    expect(stopOffsets(1200, 600)).toEqual([600])
  })
})

describe('stopOffsets with open groups (K403)', () => {
  // A 600px window: plain steps of 480, at 480, 960 and the foot, 1400, on a 2000px screen.
  const shows = (at: number, g: { top: number; bottom: number }) =>
    g.top >= at && g.bottom <= at + 600

  it('with no groups, the stops are K101’s', () => {
    expect(stopOffsets(2000, 600, [])).toEqual(stopOffsets(2000, 600))
    expect(stopOffsets(1200, 600, [])).toEqual([600])
    expect(stopOffsets(653, 653, [{ top: 100, bottom: 300 }])).toEqual([])
  })

  it('brings a step that would cut a group back to the group’s top, and steps on from there', () => {
    const group = { top: 400, bottom: 800 }
    // The step at 480 would hide its top, and the window at the top cuts its foot.
    const stops = stopOffsets(2000, 600, [group])
    expect(stops).toEqual([400, 880, 1400])
    expect(stops.some((at) => shows(at, group))).toBe(true)
  })

  it('leaves the plain steps where no group is cut', () => {
    // Whole at the screen's top, and whole at the step at 480.
    expect(stopOffsets(2000, 600, [{ top: 100, bottom: 500 }])).toEqual([480, 960, 1400])
    expect(stopOffsets(2000, 600, [{ top: 500, bottom: 1000 }])).toEqual([480, 960, 1400])
  })

  it('gives a group between the last step and the foot a stop of its own', () => {
    const group = { top: 1200, bottom: 1700 }
    // 960 cuts its foot and the foot, 1400, its top.
    expect(stopOffsets(2000, 600, [group])).toEqual([480, 960, 1200, 1400])
  })

  it('puts a group’s stop just above the foot halfway there, as far as the group shows whole', () => {
    // A 390 × 844 phone: 768px under the band, and a group of four whose top, less the day
    // names, is 35px above the foot. Its own top would leave a 35px swipe to the foot.
    const group = { top: 967, bottom: 1495 }
    expect(stopOffsets(1770, 768, [group])).toEqual([614, 808, 1002])
    // Where halfway would cut it, as far up as it still shows whole.
    expect(stopOffsets(1770, 768, [{ top: 967, bottom: 1700 }])).toEqual([614, 932, 1002])
  })

  it('moves a plain step on to a group just below it, so no swipe moves on a few pixels', () => {
    const group = { top: 520, bottom: 1100 }
    // 480 cuts its foot; 520 is 40 on, under a quarter of a step.
    expect(stopOffsets(2000, 600, [group])).toEqual([520, 1000, 1400])
  })

  it('never moves the screen’s top: a group just under it that it cuts gets its own stop', () => {
    expect(stopOffsets(2000, 600, [{ top: 50, bottom: 640 }])).toEqual([50, 530, 1010, 1400])
  })

  it('shows each of two groups whole', () => {
    const groups = [
      { top: 300, bottom: 700 },
      { top: 1000, bottom: 1500 },
    ]
    const stops = stopOffsets(2400, 600, groups)
    expect(stops).toEqual([300, 780, 1000, 1480, 1800])
    for (const g of groups) expect(stops.some((at) => shows(at, g))).toBe(true)
  })

  it('where one group’s stop cuts the next group, that one gets a stop too', () => {
    // The first is cut at the screen's top; its stop, 200, cuts the second's foot.
    const groups = [
      { top: 200, bottom: 610 },
      { top: 610, bottom: 1150 },
    ]
    const stops = stopOffsets(2400, 600, groups)
    expect(stops).toEqual([200, 610, 1090, 1570, 1800])
    for (const g of groups) expect(stops.some((at) => shows(at, g))).toBe(true)
  })

  it('keeps the plain steps around a group taller than the window', () => {
    expect(stopOffsets(2000, 600, [{ top: 400, bottom: 1100 }])).toEqual([480, 960, 1400])
  })

  it('a group as tall as the window still shows whole', () => {
    const group = { top: 700, bottom: 1300 }
    const stops = stopOffsets(2000, 600, [group])
    expect(stops).toEqual([480, 700, 1180, 1400])
    expect(stops.some((at) => shows(at, group))).toBe(true)
  })

  it('every group that fits shows whole, on screens of many sizes', () => {
    // Groups of 2 to 6 rows of 60px, with a 50px heading, a row or two apart, down long screens.
    for (const room of [500, 653, 700]) {
      for (let seed = 1; seed <= 40; seed++) {
        let r = seed
        const next = () => (r = (r * 9301 + 49297) % 233280) / 233280
        const groups: { top: number; bottom: number }[] = []
        let y = 80
        while (y < 3000) {
          const top = y + Math.floor(next() * 3) * 60
          const bottom = top + 50 + (2 + Math.floor(next() * 5)) * 60
          groups.push({ top, bottom })
          y = bottom + 60
        }
        const height = y + 100
        const stops = stopOffsets(height, room, groups)
        const over = Math.round(height - room)
        expect(stops.at(-1)).toBe(over)
        for (let i = 1; i < stops.length; i++) expect(stops[i]).toBeGreaterThan(stops[i - 1]!)
        // No swipe goes further than the last one before the foot can (K101): a window.
        for (let i = 1; i < stops.length; i++)
          expect(stops[i]! - stops[i - 1]!).toBeLessThanOrEqual(room)
        const whole = (at: number, g: { top: number; bottom: number }) =>
          g.top >= at && g.bottom <= at + room
        for (const g of groups.filter((g) => g.bottom - g.top <= room))
          expect([0, ...stops].some((at) => whole(at, g))).toBe(true)
      }
    }
  })
})

describe('EdgePush (K345)', () => {
  // An 800px window with no band: a trackpad's push moves on at 240px.
  const room = 800
  /** The mouse wheel's clicks that move on (K420), three unless a test says. */
  let needed = 3
  let now = 0

  /** A mouse wheel's click at the screen's foot, `wait` ms after the last step. */
  function click(push: EdgePush, wait = 200, way: 1 | -1 = 1, screen = 0): boolean {
    now += wait
    return push.push({ screen, way, size: 100, click: true, swipe: 1, now, room, clicks: needed })
  }
  /**
   * A trackpad's steps of swipe `swipe`, `size` px each, 16ms apart; the index of the one that
   * moves on, or -1.
   */
  function pixels(push: EdgePush, steps: number[], swipe = 1, way: 1 | -1 = 1): number {
    return steps.findIndex((size) => {
      now += 16
      return push.push({ screen: 0, way, size, click: false, swipe, now, room, clicks: needed })
    })
  }

  beforeEach(() => {
    now = 0
    needed = 3
  })

  it('moves on at the click of a mouse wheel Labs says, from the first to the sixth (K420)', () => {
    for (needed = MIN_WHEEL_CLICKS; needed <= MAX_WHEEL_CLICKS; needed++) {
      const push = new EdgePush()
      const moved = Array.from({ length: needed }, () => click(push))
      expect(moved.indexOf(true), `${needed} clicks`).toBe(needed - 1)
    }
  })

  it('needs as much of a trackpad however many clicks a mouse wheel does (K420)', () => {
    for (needed of [MIN_WHEEL_CLICKS, MAX_WHEEL_CLICKS])
      expect(pixels(new EdgePush(), Array<number>(20).fill(20))).toBe(11)
  })

  it('moves on once a trackpad has pushed 0.30 of the window under the band', () => {
    const push = new EdgePush()
    expect(EDGE_WHEEL_SHARE).toBe(0.3)
    // 20px a step: 220px after 11 steps, 240px at the 12th.
    expect(pixels(push, Array<number>(20).fill(20))).toBe(11)
  })

  it('counts a click’s pixels only as a click, so clicks and pixels never add up', () => {
    const push = new EdgePush()
    for (let i = 0; i < 2; i++) expect(click(push)).toBe(false) // 2 clicks, 200px
    expect(pixels(push, [100, 100])).toBe(-1) // 200px of a trackpad's 240
  })

  it('counts a click that turns out to be a swipe’s first step as pixels (K421)', () => {
    const push = new EdgePush()
    const step = { screen: 0, way: 1, size: 20, swipe: 1, room } as const
    expect(push.push({ ...step, click: true, now: 0, clicks: 2 })).toBe(false)
    now = 0
    // 20px a step: the first counted too, 240px is reached at the 12th step in all.
    expect(pixels(push, Array<number>(20).fill(20))).toBe(10)
  })

  it('keeps a click when the next step isn’t right behind it (K421)', () => {
    const push = new EdgePush()
    const step = { screen: 0, way: 1, swipe: 1, room, clicks: 2 } as const
    expect(push.push({ ...step, size: 13, click: true, now: 0 })).toBe(false)
    expect(push.push({ ...step, size: 4, click: false, now: 200 })).toBe(false)
    expect(push.push({ ...step, size: 13, click: true, now: 400 })).toBe(true)
  })

  it('forgets a push after 650ms without a step', () => {
    const push = new EdgePush()
    expect(EDGE_RESET_MS).toBe(650)
    for (let i = 0; i < 6; i++) expect(click(push, 700)).toBe(false)
    // 650ms apart is still one push: the last click above, and two more.
    expect(click(push, EDGE_RESET_MS)).toBe(false)
    expect(click(push, EDGE_RESET_MS)).toBe(true)
  })

  it('forgets a push when the wheel turns back, or at another screen’s edge', () => {
    const push = new EdgePush()
    for (let i = 0; i < 2; i++) click(push)
    expect(click(push, 200, -1)).toBe(false) // up: the first click of a push up
    for (let i = 0; i < 2; i++) expect(click(push)).toBe(false)
    expect(click(push, 200, 1, 1)).toBe(false) // the next screen's edge: a push of its own
    expect(click(push)).toBe(false)
  })

  it('starts afresh once it has moved on, or when the gesture moves the page', () => {
    const push = new EdgePush()
    for (let i = 0; i < 2; i++) click(push)
    expect(click(push)).toBe(true)
    for (let i = 0; i < 2; i++) expect(click(push)).toBe(false)
    push.arrive(1) // the page moved
    for (let i = 0; i < 2; i++) expect(click(push)).toBe(false)
    expect(click(push)).toBe(true)
  })

  it('holds what is left of a swipe that arrived at the edge, however long it runs', () => {
    const push = new EdgePush()
    push.arrive(1)
    expect(pixels(push, Array<number>(60).fill(40))).toBe(-1)
    const fade = Array.from({ length: 60 }, (_, i) => Math.max(1, Math.round(40 * 0.95 ** i)))
    expect(pixels(push, fade)).toBe(-1)
    expect(push.holds(1)).toBe(true)
  })

  it('takes the next swipe for a push, which moves on at 0.30 of the window', () => {
    const push = new EdgePush()
    push.arrive(1)
    expect(pixels(push, [6, 12, 20, 28, 36, 40, 40, 40, 40, 40, 40, 40])).toBe(-1)
    expect(push.holds(2)).toBe(false)
    expect(pixels(push, Array<number>(20).fill(20), 2)).toBe(11)
  })

  describe('with Scrolling at Sensitive, two clicks (K500)', () => {
    beforeEach(() => {
      needed = 2
    })

    it('moves on at the second of two small scrolls, as soon as it is one (K498)', () => {
      const push = new EdgePush()
      expect(EDGE_SCROLLS).toBe(2)
      expect(SCROLL_PX).toBe(30)
      // 80px, then 30px 100ms later: 110px of the 240 a single scroll needs.
      expect(pixels(push, Array<number>(8).fill(10), 1)).toBe(-1)
      now += 100
      expect(pixels(push, Array<number>(8).fill(10), 2)).toBe(2)
    })

    it('counts no scroll under 30px, so fingers brushing the pad never add up (K498)', () => {
      const push = new EdgePush()
      for (let swipe = 1; swipe <= 5; swipe++) {
        now += 100
        expect(pixels(push, [2, 9, 10, 8], swipe)).toBe(-1)
      }
    })

    it('counts two scrolls only as one push: not 650ms apart, nor each way (K498)', () => {
      const push = new EdgePush()
      const little = Array<number>(8).fill(10)
      expect(pixels(push, little, 1)).toBe(-1)
      now += EDGE_RESET_MS
      expect(pixels(push, little, 2)).toBe(-1)
      now += 100
      expect(pixels(push, little, 3, -1)).toBe(-1)
      now += 100
      expect(pixels(push, little, 4, -1)).toBe(2)
    })

    it('counts no scroll that moved the page: the two after it move on (K498)', () => {
      const push = new EdgePush()
      const little = Array<number>(8).fill(10)
      push.arrive(1)
      expect(pixels(push, little, 1)).toBe(-1)
      expect(pixels(push, little, 2)).toBe(-1)
      expect(pixels(push, little, 3)).toBe(2)
    })

    it('counts a scroll’s first step taken for a click towards its 30px (K421, K498)', () => {
      const push = new EdgePush()
      const step = { screen: 0, way: 1, room, clicks: 2 } as const
      expect(pixels(push, Array<number>(8).fill(10), 1)).toBe(-1)
      expect(push.push({ ...step, size: 20, click: true, swipe: 2, now: now + 100 })).toBe(false)
      expect(push.push({ ...step, size: 10, click: false, swipe: 2, now: now + 108 })).toBe(true)
    })

    it('needs a big push again at Normal, three clicks, however many small scrolls', () => {
      needed = 3
      const push = new EdgePush()
      for (let swipe = 1; swipe <= 2; swipe++) {
        now += 100
        expect(pixels(push, Array<number>(8).fill(10), swipe)).toBe(-1)
      }
      expect(pixels(push, Array<number>(8).fill(10), 3)).toBe(7) // 240px in all
    })
  })

  it('takes a mouse wheel’s click inside the held swipe as a push at once', () => {
    const push = new EdgePush()
    push.arrive(1)
    pixels(push, Array<number>(10).fill(40))
    expect(click(push, 100)).toBe(false)
    expect(click(push)).toBe(false)
    expect(click(push)).toBe(true)
  })
})

describe('SwipeWatch (K95, K345)', () => {
  /** Feeds `steps` 8ms apart from `t`; the indexes of those that start a swipe. */
  function feed(watch: SwipeWatch, steps: number[], t = 0): number[] {
    return steps.flatMap((size, i) => (watch.next(size, t + 8 * i) ? [i] : []))
  }

  it('starts a swipe at the first step, and another after a silence of 90ms, but not of 70ms', () => {
    const watch = new SwipeWatch()
    expect(watch.next(1, 0)).toBe(true)
    expect(watch.swipe).toBe(1)
    // A coasting's last step, 70ms after the one before: the same swipe.
    expect(watch.next(1, 70)).toBe(false)
    expect(SWIPE_GAP_MS).toBe(90)
    expect(watch.next(1, 70 + SWIPE_GAP_MS)).toBe(true)
    expect(watch.swipe).toBe(2)
  })

  it('finds each swipe John made, and nothing else', () => {
    // Each trial's steps as recorded: where a swipe starts. The swipe begun inside the last one's
    // coasting at double's step 257 is found three steps in, 214ms after the last one began.
    const starts = (steps: Step[]) => {
      const watch = new SwipeWatch()
      return steps.flatMap(([t, dy], i) => (watch.next(Math.abs(dy), t) ? [i] : []))
    }
    expect(starts(trials.bad)).toEqual([0, 149, 295])
    expect(starts(trials.double)).toEqual([0, 82, 207, 234, 260, 350, 385])
    expect(starts(trials.single)).toEqual([0, 134, 265])
  })

  it('finds a swipe built inside a coasting only once the last one is 200ms old', () => {
    const watch = new SwipeWatch()
    // A flick: its peak, its coasting to 3px a step by 72ms, and a new swipe building from 80ms.
    const steps = [2, 20, 60, 60, 40, 20, 8, 4, 3, ...Array<number>(30).fill(24)]
    expect(SWIPE_MIN_MS).toBe(200)
    // Found at the first step 200ms after the flick's first, at 200ms.
    expect(feed(watch, steps)).toEqual([0, 25])
  })

  it('takes neither a doubled step nor the bump as coasting starts after a slow lift for a swipe', () => {
    const watch = new SwipeWatch()
    const coasting = Array.from({ length: 80 }, (_, i) => Math.max(1, Math.round(40 * 0.95 ** i)))
    coasting[30] = 2 * coasting[30]! // two steps sent as one
    coasting[31] = 2 * coasting[31]!
    const bump = [2, 1, 1, 1, 2, 3, 4, 4, 4, 4, 4, 5, 5, 4, 4, 4, 4, 4, 3, 3, 3, 2, 2, 1]
    expect(feed(watch, [5, 20, 40, 40, ...coasting, ...bump])).toEqual([0])
  })

  it('counts a turn of the wheel as a new swipe', () => {
    const watch = new SwipeWatch()
    feed(watch, [5, 20, 40])
    watch.restart(24)
    expect(watch.swipe).toBe(2)
  })
})

describe('edgeOf (K345)', () => {
  // Exercises 1300px tall from 0 in an 800px window (its foot rests at 500), Cardio fitting at
  // 1300, Food 1100px tall from 2100 (its foot at 2400).
  const screens = [
    { rest: 0, foot: 500 },
    { rest: 1300, foot: 1300 },
    { rest: 2100, foot: 2400 },
  ]

  it('stops at a tall screen’s foot going down, and at its top going up', () => {
    expect(edgeOf(200, 1, screens)).toEqual({ at: 500, screen: 0 })
    expect(edgeOf(200, -1, screens)).toEqual({ at: 0, screen: 0 })
    expect(edgeOf(2300, 1, screens)).toEqual({ at: 2400, screen: 2 })
  })

  it('stops at a screen that fits at its rest, both ways', () => {
    expect(edgeOf(1300, 1, screens)).toEqual({ at: 1300, screen: 1 })
    expect(edgeOf(1300, -1, screens)).toEqual({ at: 1300, screen: 1 })
  })

  it('takes a page within a pixel of an edge as at it', () => {
    expect(edgeOf(499.5, 1, screens)).toEqual({ at: 500, screen: 0 })
    expect(edgeOf(500.8, -1, screens)).toEqual({ at: 0, screen: 0 }) // on Exercises, a hair low
    expect(edgeOf(1299.4, -1, screens)).toEqual({ at: 1300, screen: 1 })
  })

  it('between two screens, stops at the nearer edge the way it goes', () => {
    expect(edgeOf(900, 1, screens)).toEqual({ at: 1300, screen: 1 })
    expect(edgeOf(900, -1, screens)).toEqual({ at: 500, screen: 0 })
  })

  it('has nothing to stop at above the first screen, or below the last going down', () => {
    expect(edgeOf(-50, 1, screens)).toBeNull()
    expect(edgeOf(2500, 1, screens)).toBeNull()
    expect(edgeOf(2500, -1, screens)).toEqual({ at: 2400, screen: 2 })
    expect(edgeOf(0, 1, [])).toBeNull()
  })
})

describe('pullTarget (K345, touch)', () => {
  // A 390 × 844 iPhone: a pull moves on at 0.32 of the window, 270.08px.
  const height = 844

  it('moves on once the finger has pulled 0.32 of the window past the edge, the way it went', () => {
    expect(EDGE_TOUCH_SHARE).toBe(0.32)
    expect(pullTarget(271, height)).toBe(1)
    expect(pullTarget(-271, height)).toBe(-1)
    expect(pullTarget(700, height)).toBe(1)
  })

  it('moves on sooner from a quick pull: FLICK_SHARE of the window at FLICK_SPEED or faster', () => {
    expect([FLICK_SHARE, FLICK_SPEED]).toEqual([0.12, 0.5])
    expect(pullTarget(102, height, 0.5)).toBe(1) // 0.12 × 844 = 101.28
    expect(pullTarget(-102, height, 0.5)).toBe(-1)
    expect(pullTarget(101, height, 5)).toBe(0) // too short, however quick
    expect(pullTarget(260, height, 0.49)).toBe(0) // too slow, and short of 0.32
  })

  it('springs back from a shorter pull, and from none', () => {
    expect(pullTarget(270, height)).toBe(0)
    expect(pullTarget(-270, height)).toBe(0)
    expect(pullTarget(0, height)).toBe(0)
    expect(pullTarget(0, 0)).toBe(0)
  })

  it('keeps a pull that swapped a little longer, by the rule that swapped it (K356)', () => {
    expect([SWAP_SLACK_PX, FLICK_KEEP]).toEqual([8, 0.5])
    expect(pullReach(271, height)).toBe('far')
    expect(pullReach(102, height, 0.5)).toBe('flick')
    expect(pullReach(263, height)).toBe(null)
    // Far enough: back only SWAP_SLACK_PX under 270.08px, whatever its speed.
    expect(pullReach(263, height, 0, 'far')).toBe('far')
    expect(pullReach(262, height, 0, 'far')).toBe(null)
    expect(pullTarget(-263, height, 0, 'far')).toBe(-1)
    // A flick: on while it goes at FLICK_KEEP of FLICK_SPEED, from SWAP_SLACK_PX under FLICK_SHARE.
    expect(pullReach(150, height, 0.3)).toBe(null)
    expect(pullReach(150, height, 0.3, 'flick')).toBe('flick')
    expect(pullReach(150, height, 0.24, 'flick')).toBe(null)
    expect(pullReach(94, height, 0.3, 'flick')).toBe('flick') // 101.28 - 8
    expect(pullReach(93, height, 0.3, 'flick')).toBe(null)
    // A flick held still short of the distance goes back, however close to it.
    expect(pullReach(265, height, 0, 'flick')).toBe(null)
    // A flick that goes on far enough is far.
    expect(pullReach(271, height, 0, 'flick')).toBe('far')
  })
})

describe('stuckAt (K344)', () => {
  it('stands a row of day names in its place, at the band’s foot once that has gone above it, never past its grid’s foot', () => {
    expect(stuckAt(120, 900, 76)).toBe(120) // in its place, below the band
    expect(stuckAt(-300, 900, 76)).toBe(76) // its place gone above: stuck under the band
    expect(stuckAt(-900, 20, 76)).toBe(20) // its grid's foot near: pushed up with it
  })
})

describe('slideEase and slideMs (K357, touch)', () => {
  it('starts slow, speeds up to halfway, and slows to a stop, never past the end', () => {
    expect(slideEase(0)).toBe(0)
    expect(slideEase(1)).toBe(1)
    expect(slideEase(0.5)).toBeCloseTo(0.5, 10)
    expect(slideEase(0.1)).toBeCloseTo(0.004, 10) // a slow start
    expect(1 - slideEase(0.9)).toBeCloseTo(0.004, 10) // and the same slow end
    const at = Array.from({ length: 101 }, (_, i) => slideEase(i / 100))
    const steps = at.slice(1).map((v, i) => v - at[i]!)
    // Faster each step to halfway, slower each step after, all forward, at most three times the
    // average at its quickest.
    for (let i = 1; i < 50; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1]!)
    for (let i = 51; i < 100; i++) expect(steps[i]).toBeLessThan(steps[i - 1]!)
    expect(Math.min(...steps)).toBeGreaterThan(0)
    expect(Math.max(...steps)).toBeLessThanOrEqual(0.03)
    expect(Math.max(...at)).toBe(1)
  })

  it('takes half a second, longer only where the slide’s middle would go faster than a sixth of the window a frame', () => {
    expect(TOUCH_SLIDE_MS).toBe(500)
    expect(SPRING_MS).toBe(400)
    expect(slideMs(800, 800)).toBe(500) // a window: 3 × 800 / 8px a millisecond is 300ms
    expect(slideMs(-1300, 800)).toBe(500) // 487.5ms
    expect(slideMs(-2400, 800)).toBe(900) // three windows: 3 × 2400 / 8px a millisecond
    expect(slideMs(500, 0)).toBe(500)
  })
})

describe('rubberBand (K345, touch)', () => {
  const room = 700

  it('follows a pull at 0.55 of the finger at first, as iOS’s own bounce does', () => {
    expect(rubberBand(0, room)).toBe(0)
    expect(rubberBand(1, room)).toBeCloseTo(0.55, 2)
    expect(rubberBand(room, room)).toBeCloseTo(248.39, 1) // 700 × (1 − 1/1.55)
  })

  it('follows less and less the further the finger goes, and never the whole room', () => {
    const at = [100, 200, 300, 400].map((pull) => rubberBand(pull, room))
    for (let i = 1; i < at.length; i++) {
      expect(at[i]).toBeGreaterThan(at[i - 1]!)
      expect(at[i]! - at[i - 1]!).toBeLessThan(i > 1 ? at[i - 1]! - at[i - 2]! : at[0]!)
    }
    expect(rubberBand(1e6, room)).toBeLessThan(room)
  })

  it('never moves the screens for a pull back past where it began', () => {
    expect(rubberBand(-40, room)).toBe(0)
  })
})

describe('useScreenSprint', () => {
  let scrollTo: ReturnType<typeof vi.fn<(options: ScrollToOptions) => void>>
  /** The wheel steps the screens scroll themselves (K108); the test still moves the page. */
  let scrollBy: ReturnType<typeof vi.fn<(options: ScrollToOptions) => void>>

  /** Puts the window at `y`, as a scroll would. */
  function scrollToY(y: number): void {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: y })
    window.dispatchEvent(new Event('scroll'))
  }

  /** Where the page is after every frame of a sprint has run. */
  function landed(): number | undefined {
    vi.advanceTimersByTime(SPRINT_MS + 50)
    return scrollTo.mock.lastCall?.[0].top
  }

  /**
   * Two screens taller than the 800px window: Exercises 0–1300, so its foot rests at 500, and Food
   * 1300–2400, its foot resting at 1600 (K345).
   */
  function screens(): void {
    document.body.innerHTML =
      '<section data-planner-screen></section><section data-planner-screen></section>'
    const [ex, food] = document.querySelectorAll<HTMLElement>('[data-planner-screen]')
    // Rectangles relative to the window, as the browser gives them.
    const rect = (top: number, height: number) =>
      ({ top: top - window.scrollY, bottom: top + height - window.scrollY, height }) as DOMRect
    ex!.getBoundingClientRect = () => rect(0, 1300)
    food!.getBoundingClientRect = () => rect(1300, 1100)
  }

  const mounted: { unmount(): void }[] = []
  function holder(enabled = ref(true), clicks?: Ref<number>) {
    const wrapper = mount(
      defineComponent({
        setup() {
          useScreenSprint(enabled, clicks)
          return () => h('div')
        },
      }),
    )
    mounted.push(wrapper)
    return wrapper
  }

  /**
   * A fling's momentum: a wheel step every 16ms for `ms`, from `from` and dying away, as a
   * trackpad sends it after the finger lifts (K93).
   */
  function coast(ms: number, from = 10, way = 1): void {
    let d = from
    for (let t = 0; t < ms; t += 16) {
      vi.advanceTimersByTime(16)
      wheel(way * Math.max(1, Math.round(d)))
      d *= 0.9
    }
  }

  /** Where the last sprint put the page. */
  function at_(): number | undefined {
    return scrollTo.mock.lastCall?.[0].top
  }

  function wheel(deltaY = 10): WheelEvent {
    const event = new WheelEvent('wheel', { deltaY, cancelable: true })
    window.dispatchEvent(event)
    return event
  }

  /**
   * What became of a wheel step (K108): scrolled by script ('through'), held back ('held'), or
   * left to the browser ('browser').
   */
  function wheeled(deltaY = 10): 'through' | 'held' | 'browser' {
    const before = scrollBy.mock.calls.length
    const event = wheel(deltaY)
    if (scrollBy.mock.calls.length > before) return 'through'
    return event.defaultPrevented ? 'held' : 'browser'
  }

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: [
        'setTimeout',
        'clearTimeout',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'performance',
      ],
    })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
    // The page follows each frame of a sprint, as the browser would.
    scrollTo = vi.fn<(options: ScrollToOptions) => void>((o) => {
      Object.defineProperty(window, 'scrollY', { configurable: true, value: o.top })
    })
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo
    scrollBy = vi.fn<(options: ScrollToOptions) => void>()
    window.scrollBy = scrollBy as unknown as typeof window.scrollBy
    screens()
  })

  afterEach(() => {
    // A test that failed before unmounting leaves its listeners; take them down here.
    for (const wrapper of mounted.splice(0)) wrapper.unmount()
    forgetCurrent()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('sprints to Food as soon as a wheel brings it a step into the window (K45)', () => {
    const wrapper = holder()
    wheel()
    scrollToY(300)
    scrollToY(520) // Food's top is 20px in: less than a step (32px of 800)
    expect(scrollTo).not.toHaveBeenCalled()
    scrollToY(540)
    expect(landed()).toBe(1300)
    wrapper.unmount()
  })

  it('leaves a scrollbar drag or the keyboard to sprint at rest, not mid-scroll', () => {
    const wrapper = holder()
    scrollToY(600) // no wheel came: a scrollbar drag or a key
    expect(scrollTo).not.toHaveBeenCalled()
    vi.advanceTimersByTime(REST_MS)
    expect(landed()).toBe(1300)
    wrapper.unmount()
  })

  it('waits for the page to finish easing under the bar before it sprints at rest (K210)', () => {
    const page = easingPage()
    const wrapper = holder()
    scrollToY(600)
    vi.advanceTimersByTime(REST_MS + SPRINT_MS + 50)
    expect(scrollTo).not.toHaveBeenCalled()
    page.stop()
    vi.advanceTimersByTime(REST_MS)
    expect(landed()).toBe(1300)
    wrapper.unmount()
  })

  it("sprints at once in a fling's momentum after the finger lifts", () => {
    const wrapper = holder()
    window.dispatchEvent(new Event('touchstart'))
    window.dispatchEvent(new Event('touchend'))
    scrollToY(600)
    // Under way before the rest timer could have fired: the fling started it.
    vi.advanceTimersByTime(REST_MS - 20)
    expect(scrollTo).toHaveBeenCalled()
    expect(landed()).toBe(1300)
    wrapper.unmount()
  })

  it('stops a sprint when the page is put to rest on a screen, or the screens go', async () => {
    const enabled = ref(true)
    const wrapper = holder(enabled)
    sprintTo(1300)
    vi.advanceTimersByTime(SPRINT_MS / 2)
    restOnScreen(document.querySelector<HTMLElement>('[data-planner-screen]')!)
    expect(sprinting()).toBe(false)
    expect(landed()).toBe(0)

    sprintTo(1300)
    enabled.value = false
    await nextTick()
    expect(sprinting()).toBe(false)
    wrapper.unmount()
  })

  it('sprints after a pause when the scroll stops short of a step', () => {
    const wrapper = holder()
    scrollToY(520)
    vi.advanceTimersByTime(REST_MS - 1)
    expect(scrollTo).not.toHaveBeenCalled()
    expect(landed()).toBe(1300)
    wrapper.unmount()
  })

  it('waits for a finger to lift, then sprints', () => {
    const wrapper = holder()
    window.dispatchEvent(new Event('touchstart'))
    scrollToY(700)
    vi.advanceTimersByTime(REST_MS + SPRINT_MS)
    expect(scrollTo).not.toHaveBeenCalled()
    window.dispatchEvent(new Event('touchend'))
    expect(landed()).toBe(1300)
    wrapper.unmount()
  })

  describe('on a touch screen the browser snaps (K98)', () => {
    function touchScreen(): void {
      vi.stubGlobal(
        'matchMedia',
        vi.fn<(q: string) => MediaQueryList>(
          (q) => ({ matches: q.includes('pointer: coarse') }) as unknown as MediaQueryList,
        ),
      )
    }

    it('leaves a swipe and its momentum to the browser', () => {
      touchScreen()
      const wrapper = holder()
      window.dispatchEvent(new Event('touchstart'))
      scrollToY(100)
      window.dispatchEvent(new Event('touchend'))
      scrollToY(600)
      vi.advanceTimersByTime(REST_MS + SPRINT_MS + 50)
      expect(scrollTo).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it('holds the page on the tracker being read once its rows get fewer, but not while it moves (K389)', () => {
      touchScreen()
      const wrapper = holder()
      const [ex, food] = document.querySelectorAll<HTMLElement>('[data-planner-screen]')
      ex!.dataset.tracker = 'exercise'
      food!.dataset.tracker = 'diet'
      // Exercises still fills the window: the page stays.
      scrollToY(450)
      holdTracker('exercise')
      expect(scrollTo).not.toHaveBeenCalled()
      // Its foot is now 500px up the window: the page goes to its last stop. Not under a finger.
      scrollToY(1000)
      window.dispatchEvent(new Event('touchstart'))
      holdTracker('exercise')
      expect(scrollTo).not.toHaveBeenCalled()
      window.dispatchEvent(new Event('touchend'))
      holdTracker('exercise')
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 500, behavior: 'auto' })
      // On its way to Food, a slide goes on, and Food stays the current tracker.
      scrollTo.mockClear()
      sprintTo(1300)
      holdTracker('exercise')
      expect(scrollTo).not.toHaveBeenCalled()
      expect(currentTracker.value).toBe('diet')
      wrapper.unmount()
    })

    it('leaves a wheel and a rotation to the browser too', () => {
      touchScreen()
      const wrapper = holder()
      expect(wheel().defaultPrevented).toBe(false)
      scrollToY(600)
      window.dispatchEvent(new Event('resize'))
      vi.advanceTimersByTime(REST_MS + SPRINT_MS + 50)
      expect(scrollTo).not.toHaveBeenCalled()
      wrapper.unmount()
    })
  })

  describe('on a touch screen the wrap round is a swipe onto a copy (K100)', () => {
    /**
     * Three screens, each 800px, laid out one under the other in the order they stand in the
     * page, the copies included, in an 800px window with no band.
     */
    function layout(): void {
      document.body.innerHTML =
        '<main><section data-planner-screen id="ex" aria-labelledby="ex-h"><h2 id="ex-h">Exercises</h2><table role="grid"></table></section>' +
        '<section data-planner-screen><h2>Cardio</h2></section>' +
        '<section data-planner-screen><h2>Food</h2></section></main>'
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        const all = [...document.querySelectorAll('[data-planner-screen], [data-snap-copy]')]
        const i = all.indexOf(this)
        if (i < 0) return { top: 0, bottom: 0, height: 0 } as DOMRect
        const top = i * 800 - window.scrollY
        return { top, bottom: top + 800, height: 800 } as DOMRect
      })
    }
    function touchScreen(): void {
      vi.stubGlobal(
        'matchMedia',
        vi.fn<(q: string) => MediaQueryList>(
          (q) => ({ matches: q.includes('pointer: coarse') }) as unknown as MediaQueryList,
        ),
      )
    }
    /** What stands in the page, in order: a screen by its title, a copy as "copy of <title>". */
    function order(): string[] {
      return [...document.querySelectorAll('[data-planner-screen], [data-snap-copy]')].map(
        (el) =>
          (el.hasAttribute('data-snap-copy') ? 'copy of ' : '') +
          el.querySelector('h2')!.textContent,
      )
    }
    function copies(): HTMLElement[] {
      return [...document.querySelectorAll<HTMLElement>('[data-snap-copy]')]
    }
    /** The MutationObserver's records arrive in a microtask; the copies follow at the next frame. */
    async function frame(): Promise<void> {
      await Promise.resolve()
      vi.advanceTimersByTime(20)
    }
    /** A swipe that comes to rest at `y`, its finger lifted. */
    function restAt(y: number): void {
      window.dispatchEvent(new Event('touchstart'))
      Object.defineProperty(window, 'scrollY', { configurable: true, value: y })
      window.dispatchEvent(new Event('scroll'))
      window.dispatchEvent(new Event('touchend'))
    }

    beforeEach(() => {
      touchScreen()
      layout()
    })
    afterEach(() => {
      vi.restoreAllMocks()
      Reflect.deleteProperty(window, 'onscrollend')
    })

    it('lays a copy of the last screen above the first and of the first below the last', async () => {
      holder()
      await frame()
      expect(order()).toEqual(['copy of Food', 'Exercises', 'Cardio', 'Food', 'copy of Exercises'])
      // The page stays on Exercises, now one screen further down.
      expect(at_()).toBe(800)
      for (const copy of copies()) {
        expect(copy.inert).toBe(true)
        expect(copy.getAttribute('aria-hidden')).toBe('true')
        expect(copy.hasAttribute('data-noprint')).toBe(true)
        expect(copy.hasAttribute('aria-labelledby')).toBe(false)
        expect(copy.querySelector('[id]')).toBeNull()
      }
      expect(document.documentElement.style.scrollSnapType).toBe('') // snapping back on
    })

    it('scrolls a copy’s grid sideways as its screen’s is, so Last 14 days shows today (K247)', async () => {
      document.querySelector('[role="grid"]')!.scrollLeft = 120
      holder()
      await frame()
      const copy = copies().find((c) => c.textContent === 'Exercises')!
      expect(copy.querySelector('[role="grid"]')!.scrollLeft).toBe(120)
    })

    it('waits for the page to finish easing before it steps off a copy (K210)', async () => {
      holder()
      await frame()
      const page = easingPage()
      const before = scrollTo.mock.calls.length
      restAt(0)
      vi.advanceTimersByTime(3 * REST_MS)
      expect(scrollTo.mock.calls.length).toBe(before)
      page.stop()
      vi.advanceTimersByTime(REST_MS)
      expect(at_()).toBe(3 * 800)
    })

    it('rests on the real screen after a swipe onto a copy, at either end', async () => {
      holder()
      await frame()
      restAt(0) // up past Exercises, onto the copy of Food
      vi.advanceTimersByTime(REST_MS)
      expect(at_()).toBe(3 * 800) // the same place on Food
      restAt(4 * 800) // down past Food, onto the copy of Exercises
      vi.advanceTimersByTime(REST_MS)
      expect(at_()).toBe(800)
      const calls = scrollTo.mock.calls.length
      restAt(2 * 800) // Cardio: nothing to do
      vi.advanceTimersByTime(REST_MS)
      expect(scrollTo.mock.calls.length).toBe(calls)
    })

    it('waits for scrollend where the browser has it, and never for a finger still down', async () => {
      Object.defineProperty(window, 'onscrollend', { configurable: true, value: null })
      holder()
      await frame()
      window.dispatchEvent(new Event('touchstart'))
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
      window.dispatchEvent(new Event('scroll'))
      vi.advanceTimersByTime(REST_MS)
      window.dispatchEvent(new Event('scrollend')) // the finger still holds the page
      expect(at_()).toBe(800)
      window.dispatchEvent(new Event('touchend'))
      vi.advanceTimersByTime(REST_MS)
      expect(at_()).toBe(800) // no timer: the browser says when it rests
      window.dispatchEvent(new Event('scrollend'))
      expect(at_()).toBe(3 * 800)
    })

    it('never wraps by script on a touch screen', async () => {
      holder()
      await frame()
      Object.defineProperty(document.documentElement, 'scrollHeight', {
        configurable: true,
        value: 4000,
      })
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 3200 })
      const start = new Event('touchstart') as Event & Record<string, unknown>
      start.touches = [{ clientY: 500 }]
      window.dispatchEvent(start)
      const end = new Event('touchend') as Event & Record<string, unknown>
      end.changedTouches = [{ clientY: 300 }]
      window.dispatchEvent(end)
      expect(document.querySelector('[data-wrap-copy]')).toBeNull()
      expect(sprinting()).toBe(false)
      Reflect.deleteProperty(document.documentElement, 'scrollHeight')
    })

    it('makes the copies afresh when a screen changes, once the page rests', async () => {
      holder()
      await frame()
      document.querySelector('[data-planner-screen] h2')!.textContent = 'Workouts'
      await frame()
      expect(order()).toEqual(['copy of Food', 'Workouts', 'Cardio', 'Food', 'copy of Workouts'])
      // While the page moves, the change waits for rest.
      window.dispatchEvent(new Event('scroll'))
      document.querySelector('[data-planner-screen] h2')!.textContent = 'Exercises'
      await frame()
      expect(order().at(-1)).toBe('copy of Workouts')
      vi.advanceTimersByTime(REST_MS)
      expect(order().at(-1)).toBe('copy of Exercises')
    })

    it('follows a screen added or taken away, and the screens’ class on <html>', async () => {
      holder()
      await frame()
      const main = document.querySelector('main')!
      const wrap = document.createElement('div')
      wrap.innerHTML = '<section data-planner-screen><h2>Notes</h2></section>'
      main.append(wrap)
      await frame()
      expect(order().slice(0, 1)).toEqual(['copy of Notes'])
      wrap.remove()
      await frame()
      expect(order()[0]).toBe('copy of Food')
      const before = copies()[0]
      document.documentElement.classList.add('edit-screens')
      await frame()
      expect(copies()[0]).not.toBe(before)
      document.documentElement.classList.remove('edit-screens')
    })

    it('makes afresh only the copy of a screen that changed', async () => {
      holder()
      await frame()
      const [above, below] = copies()
      document.querySelectorAll('[data-planner-screen] h2')[1]!.textContent = 'Running'
      await frame()
      expect(copies()).toEqual([above, below]) // Cardio: no copy shows it
      document.querySelectorAll('[data-planner-screen] h2')[2]!.textContent = 'Meals'
      await frame()
      expect(copies()[0]).not.toBe(above)
      expect(copies()[1]).toBe(below)
      expect(order()).toEqual([
        'copy of Meals',
        'Exercises',
        'Running',
        'Meals',
        'copy of Exercises',
      ])
    })

    it('leaves the copies alone for a change outside the screens or inside a copy', async () => {
      holder()
      await frame()
      const [above] = copies()
      document.body.append(document.createElement('div'))
      above!.setAttribute('data-x', '')
      above!.querySelector('h2')!.textContent = 'Food'
      await frame()
      expect(copies()[0]).toBe(above)
    })

    it('takes the copies away when the screens are off, and when it unmounts', async () => {
      const enabled = ref(true)
      const wrapper = holder(enabled)
      await frame()
      expect(copies()).toHaveLength(2)
      enabled.value = false
      await nextTick()
      await frame()
      expect(copies()).toHaveLength(0)
      window.dispatchEvent(new Event('scrollend')) // the screens are off: nothing to do
      enabled.value = true
      await nextTick()
      await frame()
      expect(copies()).toHaveLength(2)
      wrapper.unmount()
      expect(copies()).toHaveLength(0)
    })

    it('makes no copies under a mouse or trackpad, or with one screen', async () => {
      vi.unstubAllGlobals()
      holder()
      await frame()
      document.querySelector('[data-planner-screen] h2')!.textContent = 'Workouts'
      await frame()
      expect(copies()).toHaveLength(0)
      for (const wrapper of mounted.splice(0)) wrapper.unmount()
      touchScreen()
      document.querySelector('main')!.innerHTML =
        '<section data-planner-screen><h2>Food</h2></section>'
      holder()
      await frame()
      expect(copies()).toHaveLength(0)
    })

    it('keeps the copies made while a sprint runs for its landing', async () => {
      holder()
      await frame()
      sprintTo(1600)
      document.querySelector('[data-planner-screen] h2')!.textContent = 'Workouts'
      await frame()
      expect(order().at(-1)).toBe('copy of Exercises')
      window.dispatchEvent(new Event('scrollend'))
      expect(order().at(-1)).toBe('copy of Exercises') // still sprinting
      vi.advanceTimersByTime(slideMs(1600, 800) + 50) // a touch slide (K357)
      window.dispatchEvent(new Event('scroll'))
      vi.advanceTimersByTime(REST_MS)
      expect(order().at(-1)).toBe('copy of Workouts')
    })
  })

  describe('on a touch screen a slow drag turns after a fifth of the window (K103)', () => {
    /**
     * Exercises 2000px tall, then Cardio and Food 800px, in an 800px window with no band, the
     * copies beyond each end the same: the copy of Food 0–800, Exercises 800–2800 with its stops
     * at 1440 and at its foot, 2000 (K101), Cardio 2800–3600, Food 3600–4400 and the copy of
     * Exercises 4400–6400. A drag turns inside a tall screen: on a screen that fits, every touch
     * up or down is the edge push's pull (K345), and the tests below send moves the browser
     * already scrolls (not cancelable), as it does once a touch is its own.
     */
    function layout(): void {
      document.body.innerHTML =
        '<main><section data-planner-screen><h2>Exercises</h2></section>' +
        '<section data-planner-screen><h2>Cardio</h2></section>' +
        '<section data-planner-screen><h2>Food</h2></section></main>'
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        // A stop sits its offset down its screen (K101).
        const stop = this.dataset.snapStop
        const of = stop === undefined ? this : this.parentElement!
        let top = -window.scrollY
        for (const el of document.querySelectorAll('[data-planner-screen], [data-snap-copy]')) {
          const height = el.querySelector('h2')!.textContent === 'Exercises' ? 2000 : 800
          if (el === of && stop !== undefined) {
            const at = top + Number(stop)
            return { top: at, bottom: at + 1, height: 1 } as DOMRect
          }
          if (el === of) return { top, bottom: top + height, height } as DOMRect
          top += height
        }
        return { top: 0, bottom: 0, height: 0 } as DOMRect
      })
    }
    const snap = () => document.documentElement.style.scrollSnapType
    const touch = (type: string, y: number) =>
      window.dispatchEvent(
        Object.assign(new Event(type), {
          touches: [{ clientY: y }],
          changedTouches: [{ clientY: y }],
        }),
      )
    /**
     * A finger dragging the page by `by` pixels in `steps` moves `ms` apart, the page following it.
     * Down the page is a finger going up.
     */
    function drag(by: number, steps: number, ms: number): void {
      const from = window.scrollY
      for (let k = 1; k <= steps; k++) {
        vi.advanceTimersByTime(ms)
        Object.defineProperty(window, 'scrollY', {
          configurable: true,
          value: from + (by * k) / steps,
        })
        window.dispatchEvent(new Event('scroll'))
        touch('touchmove', 500 - (by * k) / steps)
      }
    }
    /** The page arrives where it was sent, and rests. */
    function arrive(): void {
      window.dispatchEvent(new Event('scroll'))
      vi.advanceTimersByTime(REST_MS)
    }

    beforeEach(async () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn<(q: string) => MediaQueryList>(
          (q) => ({ matches: q.includes('pointer: coarse') }) as unknown as MediaQueryList,
        ),
      )
      // jsdom has `scrollend`, which these tests never send: the page rests by the timer, as in a
      // browser without it (K100), whichever tests ran before.
      Reflect.deleteProperty(window, 'onscrollend')
      layout()
      holder()
      await Promise.resolve()
      vi.advanceTimersByTime(20)
      scrollTo.mockClear() // the page is on Exercises, under the copy of Food
    })
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('turns to the next stop when a slow drag lets go past a fifth', () => {
      touch('touchstart', 500)
      drag(180, 9, 100) // 20px every 100ms
      expect(snap()).toBe('none') // the browser won't pull it back first
      touch('touchend', 320)
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 1440, behavior: 'smooth' })
      expect(snap()).toBe('none')
      arrive()
      expect(snap()).toBe('') // snapping again once it has landed
    })

    it('gives the browser the snap back when a second finger comes down on a slow drag', () => {
      touch('touchstart', 500)
      drag(180, 9, 100)
      expect(snap()).toBe('none')
      window.dispatchEvent(
        Object.assign(new Event('touchstart'), {
          touches: [{ clientY: 320 }, { clientY: 400 }],
          changedTouches: [{ clientY: 400 }],
        }),
      )
      expect(snap()).toBe('')
      touch('touchend', 320)
      vi.advanceTimersByTime(REST_MS)
      expect(snap()).toBe('')
      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('turns back up to the stop before', () => {
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 2000 }) // the foot
      touch('touchstart', 500)
      drag(-180, 9, 100)
      touch('touchend', 680)
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 1440, behavior: 'smooth' })
    })

    it('leaves a shorter drag to the browser, which snaps it back', () => {
      touch('touchstart', 500)
      drag(140, 7, 100)
      expect(snap()).toBe('')
      touch('touchend', 360)
      vi.advanceTimersByTime(REST_MS)
      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('leaves a fling to the browser', () => {
      touch('touchstart', 500)
      drag(300, 5, 16)
      expect(snap()).toBe('')
      touch('touchend', 200)
      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('turns after a fast drag the finger then held still', () => {
      touch('touchstart', 500)
      drag(300, 5, 16)
      expect(snap()).toBe('')
      vi.advanceTimersByTime(SPEED_MS)
      expect(snap()).toBe('none')
      touch('touchend', 200)
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 1440, behavior: 'smooth' })
    })

    it('gives the browser the snap back when a slow drag speeds up', () => {
      touch('touchstart', 500)
      drag(180, 9, 100)
      expect(snap()).toBe('none')
      drag(150, 3, 16)
      expect(snap()).toBe('')
    })

    it('stops a turn where it is when a finger comes down on the page', () => {
      scrollTo.mockImplementation(() => {}) // the glide is still on its way
      touch('touchstart', 500)
      drag(180, 9, 100)
      touch('touchend', 320)
      touch('touchstart', 320)
      expect(snap()).toBe('')
    })

    it('snaps again after a while, even if the turn never arrives', () => {
      scrollTo.mockImplementation(() => {})
      touch('touchstart', 500)
      drag(180, 9, 100)
      touch('touchend', 320)
      arrive()
      expect(snap()).toBe('none') // short of where it was going: still on its way
      vi.advanceTimersByTime(GLIDE_MS)
      expect(snap()).toBe('')
    })

    it('jumps rather than glides when motion is reduced', () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn<(q: string) => MediaQueryList>(
          (q) => ({ matches: /coarse|reduce/.test(q) }) as unknown as MediaQueryList,
        ),
      )
      touch('touchstart', 500)
      drag(180, 9, 100)
      touch('touchend', 320)
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 1440, behavior: 'auto' })
    })

    it('never turns past the edges of the screen it began on: a drag past one glides back (K345)', () => {
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 1440 }) // a stop
      touch('touchstart', 500)
      drag(700, 35, 100) // past the foot (2000), Cardio's top 640px into the window
      touch('touchend', -200)
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 2000, behavior: 'smooth' })
      arrive()
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 800 }) // the top
      touch('touchstart', 500)
      drag(-200, 10, 100) // above it, into the copy of Food
      touch('touchend', 700)
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 800, behavior: 'smooth' })
    })

    it('moves on from a drag past the edge of the screen it began on by a pull’s distance (K345)', () => {
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 1440 }) // a stop
      touch('touchstart', 500)
      drag(840, 42, 100) // past the foot (2000) by 280px: past 0.32 of the window, 256px
      touch('touchend', -340)
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 2800, behavior: 'smooth' }) // Cardio's top
      arrive()
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 800 }) // the top
      touch('touchstart', 500)
      drag(-300, 15, 100) // above it, into the copy of Food
      touch('touchend', 800)
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' }) // the copy's top
    })

    it('brings a fling the browser took past the edge back to it, its snap off', () => {
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 1440 }) // a stop
      touch('touchstart', 500)
      drag(700, 5, 16) // past the foot (2000) by 140px, still going
      expect(snap()).toBe('')
      touch('touchend', -200)
      expect(snap()).toBe('none') // the snap would bring it to whichever point iOS chose
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 2000, behavior: 'smooth' })
      arrive()
      expect(snap()).toBe('')
    })

    it('leaves a mouse or trackpad alone', () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn<(q: string) => MediaQueryList>(() => ({ matches: false }) as MediaQueryList),
      )
      touch('touchstart', 500)
      drag(180, 9, 100)
      expect(snap()).toBe('')
    })
  })

  describe('a screen taller than the window has stops inside it on a touch screen (K101)', () => {
    /** Exercises 1300px tall in an 800px window, Food 800px under it, the copies 800px each. */
    function layout(): void {
      document.body.innerHTML =
        '<main><section data-planner-screen><h2>Exercises</h2></section>' +
        '<section data-planner-screen><h2>Food</h2></section></main>'
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        let top = -window.scrollY
        for (const el of document.querySelectorAll('[data-planner-screen], [data-snap-copy]')) {
          const height = el.querySelector('h2')!.textContent === 'Exercises' ? 1300 : 800
          if (el === this) return { top, bottom: top + height, height } as DOMRect
          top += height
        }
        return { top: 0, bottom: 0, height: 0 } as DOMRect
      })
    }
    function touchScreen(): void {
      vi.stubGlobal(
        'matchMedia',
        vi.fn<(q: string) => MediaQueryList>(
          (q) => ({ matches: q.includes('pointer: coarse') }) as unknown as MediaQueryList,
        ),
      )
    }
    function stops(selector = '[data-planner-screen]'): string[] {
      return [...document.querySelectorAll<HTMLElement>(`${selector} > [data-snap-stop]`)].map(
        (stop) => `${stop.dataset.snapStop}@${stop.style.top}`,
      )
    }
    async function frame(): Promise<void> {
      await Promise.resolve()
      vi.advanceTimersByTime(20)
    }

    beforeEach(() => {
      touchScreen()
      layout()
    })
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('rests the window’s foot on the screen’s, hidden from a screen reader and never printed', async () => {
      holder()
      await frame()
      expect(stops()).toEqual(['500@500px']) // only Exercises is taller than the window
      const stop = document.querySelector<HTMLElement>('[data-snap-stop]')!
      expect(stop.getAttribute('aria-hidden')).toBe('true')
      expect(stop.hasAttribute('data-noprint')).toBe(true)
      expect(stops('[data-snap-copy]')).toEqual([]) // a copy has none: it is only passed through
    })

    it('leaves stops that are already right alone, and moves them when the window changes', async () => {
      holder()
      await frame()
      const first = document.querySelector('[data-planner-screen] > [data-snap-stop]')
      document.querySelector('main')!.append(document.createElement('section'))
      window.dispatchEvent(new Event('resize'))
      await frame()
      expect(document.querySelector('[data-planner-screen] > [data-snap-stop]')).toBe(first)
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 700 })
      window.dispatchEvent(new Event('resize'))
      await frame()
      expect(stops()).toEqual(['600@600px']) // Food is taller than 700px too, but not shown
    })

    it('keeps the stops to the screen the page shows, so a swipe up lands on a screen’s top (K102)', async () => {
      holder()
      await frame()
      expect(stops()).toEqual(['500@500px'])
      const copiesBefore = [...document.querySelectorAll('[data-snap-copy]')]
      // Down onto Food: the copy of Food (800) and Exercises (1300) above it.
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 2100 })
      window.dispatchEvent(new Event('scroll'))
      vi.advanceTimersByTime(REST_MS)
      expect(stops()).toEqual([]) // Exercises' stops gone; Food fits
      await frame()
      // Laying stops is no change to a screen: the copies stay as they were.
      expect([...document.querySelectorAll('[data-snap-copy]')]).toEqual(copiesBefore)
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 800 })
      window.dispatchEvent(new Event('scroll'))
      vi.advanceTimersByTime(REST_MS)
      expect(stops()).toEqual(['500@500px']) // back on Exercises' top
    })

    it('frees a tall screen above for a touch from a screen’s top, and snaps it again at rest (K118)', async () => {
      holder()
      await frame()
      const [exercises, food] = [...document.querySelectorAll<HTMLElement>('[data-planner-screen]')]
      // On Food's top: the copy of Food (800) and Exercises (1300, taller than the window) above it.
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 2100 })
      const finger = (type: string) => {
        const event = new Event(type) as Event & Record<string, unknown>
        Object.assign(event, {
          [type === 'touchstart' ? 'touches' : 'changedTouches']: [{ clientY: 300 }],
        })
        window.dispatchEvent(event)
      }
      finger('touchstart')
      expect(exercises!.hasAttribute('data-snap-free')).toBe(true)
      expect(food!.hasAttribute('data-snap-free')).toBe(false)
      finger('touchend')
      window.dispatchEvent(new Event('scroll'))
      window.dispatchEvent(new Event('scrollend'))
      vi.advanceTimersByTime(REST_MS)
      expect(exercises!.hasAttribute('data-snap-free')).toBe(false)
    })

    it('takes the stops away where the browser doesn’t snap', async () => {
      const enabled = ref(true)
      holder(enabled)
      await frame()
      expect(stops()).toHaveLength(1)
      enabled.value = false
      await nextTick()
      await frame()
      expect(stops()).toEqual([])
    })

    it('follows a screen that changes size with nothing changed inside it', async () => {
      let resized: () => void = () => {}
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            resized = callback
          }
          observe(): void {}
          disconnect(): void {}
        },
      )
      holder()
      await frame()
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 })
      resized()
      await frame()
      expect(stops()).toEqual(['300@300px'])
      vi.unstubAllGlobals()
      resized() // a mouse or trackpad now: nothing to lay
      await frame()
      expect(stops()).toEqual([])
    })
  })

  describe('only the current tracker shows (K356)', () => {
    /** The trackers whose screens aren't marked hidden (main.css hides those), in order. */
    const shown = (): string[] =>
      [
        ...new Set(
          [...document.querySelectorAll<HTMLElement>('[data-tracker]')]
            .filter((el) => !el.hasAttribute('data-tracker-off'))
            .map((el) => el.dataset.tracker!),
        ),
      ].sort()
    /** Whether a switch now would fade: no screen is marked to show at once. */
    const fades = () => !document.querySelector('[data-tracker-jump]')
    beforeEach(() => {
      const [ex, food] = document.querySelectorAll<HTMLElement>('[data-planner-screen]')
      ex!.dataset.tracker = 'ex'
      food!.dataset.tracker = 'food'
    })

    it('is the tracker on show at rest, and changes where that does in a scroll no one sprints', () => {
      holder()
      followCurrent()
      expect(currentTracker.value).toBe('ex')
      expect(shown()).toEqual(['ex'])
      scrollToY(400) // a scrollbar drag: Exercises still shows most
      expect(currentTracker.value).toBe('ex')
      scrollToY(1000) // Food shows most
      expect(currentTracker.value).toBe('food')
      expect(shown()).toEqual(['food'])
      expect(fades()).toBe(true)
    })

    it('is the tracker a sprint goes to from its start, whatever shows most on the way, until it lands', () => {
      holder()
      followCurrent()
      wheel()
      scrollToY(540) // Food's top a step in: a sprint to it starts
      expect(sprinting()).toBe(true)
      expect(currentTracker.value).toBe('food') // at once, while Exercises still shows most
      expect(shown()).toEqual(['food'])
      vi.advanceTimersByTime(16)
      window.dispatchEvent(new Event('scroll'))
      expect(currentTracker.value).toBe('food')
      expect(landed()).toBe(1300)
      expect(currentTracker.value).toBe('food')
    })

    it('goes back to the tracker on show when a sprint stops halfway', () => {
      holder()
      followCurrent()
      sprintTo(1300)
      expect(currentTracker.value).toBe('food')
      vi.advanceTimersByTime(32) // a few frames: still mostly on Exercises
      stopSprint()
      expect(currentTracker.value).toBe('ex')
    })

    it('swaps at once in a sprint when motion is reduced', () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn<(q: string) => MediaQueryList>(
          (q) => ({ matches: q.includes('reduce') }) as unknown as MediaQueryList,
        ),
      )
      holder()
      followCurrent()
      sprintTo(1300)
      expect(scrollTo.mock.lastCall).toEqual([{ top: 1300, behavior: 'auto' }])
      expect(currentTracker.value).toBe('food')
      expect(sprinting()).toBe(false)
    })

    it('makes the tracker keyboard focus goes into current at once, and keeps it while it is in the window', () => {
      holder()
      followCurrent()
      const food = document.querySelectorAll<HTMLElement>('[data-planner-screen]')[1]!
      const button = food.appendChild(document.createElement('button'))
      // Out of the window: Tab's focus, which the browser then scrolls into view. Food is current
      // once it shows, at once.
      button.focus()
      expect(currentTracker.value).toBe('ex')
      scrollToY(600) // Food 100px in, Exercises showing most
      expect(currentTracker.value).toBe('food')
      expect(shown()).toEqual(['food'])
      expect(fades()).toBe(false) // shown at once, no fade
      vi.advanceTimersByTime(20)
      expect(fades()).toBe(true) // the fade back on for the next switch
      scrollToY(0) // Food gone from the window: the tracker on show again
      expect(currentTracker.value).toBe('ex')
      scrollToY(600)
      expect(currentTracker.value).toBe('ex') // the hold has gone with it
      // In the window, the focus makes it current there and then.
      button.blur()
      button.focus()
      expect(currentTracker.value).toBe('food')
      expect(fades()).toBe(false)
    })

    it('never hides the tracker on show for a focus that leaves its screen out of the window', () => {
      holder()
      followCurrent()
      const food = document.querySelectorAll<HTMLElement>('[data-planner-screen]')[1]!
      food.appendChild(document.createElement('button')).focus({ preventScroll: true })
      expect(currentTracker.value).toBe('ex')
      expect(shown()).toEqual(['ex'])
      window.dispatchEvent(new Event('resize'))
      expect(currentTracker.value).toBe('ex')
    })

    describe('a move takes keyboard focus along to the tracker it goes to', () => {
      beforeEach(() => {
        for (const [i, screen] of document
          .querySelectorAll<HTMLElement>('[data-planner-screen]')
          .entries()) {
          const heading = screen.appendChild(document.createElement('h2'))
          heading.id = `heading-${i}`
          screen.setAttribute('aria-labelledby', heading.id)
          screen.appendChild(document.createElement('button')).dataset.testid = `mark-${i}`
        }
      })
      const mark = (i: number) => document.querySelector<HTMLElement>(`[data-testid="mark-${i}"]`)!

      it('to its heading, for the while the heading holds it, so Space can’t press a mark no one sees', () => {
        holder()
        followCurrent()
        mark(0).focus()
        sprintTo(1300) // on to Food: Exercises hidden
        const heading = document.getElementById('heading-1')!
        expect(document.activeElement).toBe(heading)
        expect(heading.getAttribute('tabindex')).toBe('-1')
        expect(
          scrollTo.mock.calls.every(([o]) => (o as ScrollToOptions).behavior !== 'smooth'),
        ).toBe(true)
        expect(landed()).toBe(1300)
        expect(currentTracker.value).toBe('food')
        mark(1).focus()
        expect(heading.hasAttribute('tabindex')).toBe(false)
      })

      it('leaves focus outside the screens, or on the tracker the move stays on, where it is', () => {
        holder()
        followCurrent()
        const outside = document.body.appendChild(document.createElement('button'))
        outside.focus()
        sprintTo(1300)
        expect(document.activeElement).toBe(outside)
        expect(landed()).toBe(1300)
        mark(1).focus()
        sprintTo(1500) // further down Food
        expect(document.activeElement).toBe(mark(1))
      })
    })

    it('hides nothing while the current tracker has no screen on the page, as when it was just deleted', () => {
      holder()
      followCurrent()
      expect(shown()).toEqual(['ex'])
      showTracker('gone')
      expect(shown()).toEqual(['ex', 'food'])
    })

    it('makes the tracker current at once where the app rests the page or names it', () => {
      holder()
      followCurrent()
      const food = document.querySelectorAll<HTMLElement>('[data-planner-screen]')[1]!
      restOnScreen(food)
      expect(currentTracker.value).toBe('food')
      expect(fades()).toBe(false)
      showTracker('ex')
      expect(currentTracker.value).toBe('ex')
    })
  })

  describe('on a touch screen the edge push is a pull (K345)', () => {
    /**
     * Exercises 1300px tall and Food 800px in an 800px window with no band, the copies beyond each
     * end the same: the copy of Food 0–800, Exercises 800–2100 (its foot rests at 1300), Food
     * 2100–2900 and the copy of Exercises 2900–4200. Each screen's grid fills it, and its day
     * names, NAMES tall, stick under the band (K344): at the window's top, as the browser stands
     * them for where the page has scrolled, never past the grid's foot.
     */
    const NAMES = 60
    function layout(): void {
      const grid =
        '<table data-week-grid><thead><tr style="position: sticky; top: 0px"></tr></thead></table>'
      document.body.innerHTML =
        `<main><section data-planner-screen data-tracker="ex"><h2>Exercises</h2>${grid}` +
        '<span data-slot="row-grip"></span></section>' +
        `<section data-planner-screen data-tracker="food"><h2>Food</h2>${grid}</section></main>`
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        let top = -window.scrollY
        for (const el of document.querySelectorAll('[data-planner-screen], [data-snap-copy]')) {
          const height = el.querySelector('h2')!.textContent === 'Exercises' ? 1300 : 800
          if (el === this || (el.contains(this) && this.matches('table')))
            return { top, bottom: top + height, height } as DOMRect
          if (el.contains(this) && this.matches('tr, [data-slot="day-names-copy"]')) {
            const at = stuckAt(top, top + height - NAMES, 0)
            return { top: at, bottom: at + NAMES, height: NAMES } as DOMRect
          }
          top += height
        }
        return { top: 0, bottom: 0, height: 0 } as DOMRect
      })
    }
    const snap = () => document.documentElement.style.scrollSnapType
    const all = () => [
      ...document.querySelectorAll<HTMLElement>('[data-planner-screen], [data-snap-copy]'),
    ]
    const exercises = () => document.querySelector<HTMLElement>('[data-planner-screen]')!
    const names = (screen = exercises()) => screen.querySelector<HTMLElement>('tr')!
    /** How far each screen and copy is moved, in page order. */
    const moved = (els = all()) =>
      els.map((el) => Number(/translateY\((.+)px\)/.exec(el.style.transform)?.[1] ?? 0))
    function at(y: number): void {
      Object.defineProperty(window, 'scrollY', { configurable: true, value: y })
    }
    /**
     * A finger at (`x`, `y`), on `on` (the page when not given). A move is cancelable unless the
     * browser already scrolls (`cancelable` false), as it does once a touch is its own.
     */
    function finger(type: string, y: number, x = 200, on?: Element, cancelable = true): Event {
      const point = { clientX: x, clientY: y }
      const lifted = type === 'touchend' || type === 'touchcancel'
      const event = Object.assign(new Event(type, { cancelable, bubbles: true }), {
        touches: lifted ? [] : [point],
        changedTouches: [point],
      })
      ;(on ?? window).dispatchEvent(event)
      return event
    }
    /**
     * A finger at the page's foot pulling `by` pixels down the page (moving up the window), held
     * still before it lifts, so its distance alone decides (a quick one moves on sooner,
     * FLICK_SPEED).
     */
    function pull(by: number, lift = 'touchend'): void {
      finger('touchstart', 600)
      for (let k = 1; k <= 4; k++) finger('touchmove', 600 - (by * k) / 4)
      vi.advanceTimersByTime(SPEED_MS)
      finger(lift, 600 - by)
    }
    /** The page arrives where it was sent, and rests. */
    function arrive(): void {
      window.dispatchEvent(new Event('scroll'))
      vi.advanceTimersByTime(REST_MS)
    }

    beforeEach(async () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn<(q: string) => MediaQueryList>(
          (q) => ({ matches: q.includes('pointer: coarse') }) as unknown as MediaQueryList,
        ),
      )
      Reflect.deleteProperty(window, 'onscrollend') // the page rests by the timer (K103's tests)
      layout()
      holder()
      await Promise.resolve()
      vi.advanceTimersByTime(20)
      scrollTo.mockClear()
      at(1300) // at Exercises' foot
    })
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('takes the first move past a tall tracker’s foot, and the screens follow it, damped', () => {
      finger('touchstart', 600)
      expect(finger('touchmove', 590).defaultPrevented).toBe(true)
      expect(snap()).toBe('none') // the browser can't snap to the moved screens
      expect(finger('touchmove', 400).defaultPrevented).toBe(true)
      for (const px of moved()) expect(px).toBeCloseTo(-rubberBand(200, 800), 1)
      expect(moved()).toHaveLength(4) // the copies too, so the copy past an end comes in
      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('after a tap where the browser has scrollend, a short pull still lowers the day names’ copy it raised, and the page is placed again', async () => {
      Object.defineProperty(window, 'onscrollend', { configurable: true, value: null })
      // Exercises' copy of its day names (TrackerGrid), sticky with them, in its grid's place.
      const copy = document.createElement('div')
      copy.dataset.slot = 'day-names-copy'
      copy.style.position = 'sticky'
      copy.style.top = '0px'
      exercises().querySelector('table')!.append(copy)
      // A tap: nothing scrolls, and the browser sends no scrollend.
      finger('touchstart', 600)
      finger('touchend', 600)
      // A short pull: the copy goes over the grid's own names while the screens move, and back
      // under them once they have sprung back, so TrackerGrid's own order holds again.
      finger('touchstart', 600)
      for (const y of [580, 560, 540]) finger('touchmove', y)
      expect(copy.style.zIndex).toBe('4')
      vi.advanceTimersByTime(SPEED_MS)
      finger('touchend', 540)
      vi.advanceTimersByTime(SPRING_MS + 40)
      expect(moved()).toEqual(all().map(() => 0))
      expect(copy.style.zIndex).toBe('')
      // And the page is placed again when a screen changes: the copy of Exercises beyond the
      // last tracker is made afresh with what changed.
      const note = document.createElement('p')
      note.dataset.probe = 'new'
      exercises().append(note)
      await Promise.resolve()
      vi.advanceTimersByTime(40)
      expect(document.querySelector('[data-snap-copy] [data-probe="new"]')).not.toBeNull()
    })

    it('holds the day names stuck under the band in place while the screens move (K344)', () => {
      finger('touchstart', 600)
      finger('touchmove', 400)
      expect(moved([names()])[0]).toBeCloseTo(rubberBand(200, 800), 1)
      finger('touchend', 400)
      vi.advanceTimersByTime(SPRING_MS + 20)
      expect(names().style.transform).toBe('')
      // At Exercises' top they sit in their place, and move with it.
      at(800)
      finger('touchstart', 300)
      finger('touchmove', 500)
      expect(names().style.transform).toBe('')
    })

    it('springs a short pull back, frame by frame, then snaps again, the copies as they were', async () => {
      const copies = [...document.querySelectorAll('[data-snap-copy]')]
      pull(250) // short of 0.32 of 800, 256px
      expect(scrollTo).not.toHaveBeenCalled()
      expect(snap()).toBe('none')
      // From where the pull left the screens, eased in and out over SPRING_MS (K357): slow to
      // start, halfway at half the time, slow to a stop, never past its place; each frame set in
      // script (no CSS transition), so the day names follow (stretch).
      const track: number[] = []
      for (let t = 0; t < SPRING_MS; t += 16) {
        track.push(moved()[0]!)
        vi.advanceTimersByTime(16)
      }
      const from = -rubberBand(250, 800)
      expect(track[0]).toBeCloseTo(from, 1)
      expect(track[3]! / from).toBeGreaterThan(0.95) // 48ms in: barely begun
      // About half way at half the time (the first frame comes a little before 16ms).
      expect(track[12]! / from).toBeGreaterThan(1 - slideEase(0.5))
      expect(track[12]! / from).toBeLessThan(1 - slideEase(0.42))
      expect(track.at(-1)! / from).toBeLessThan(0.01) // stopping
      for (let i = 1; i < track.length; i++) expect(track[i]!).toBeGreaterThanOrEqual(track[i - 1]!)
      expect(Math.max(...track)).toBeLessThanOrEqual(0)
      expect(new Set(moved())).toHaveProperty('size', 1) // all together
      expect(all().map((el) => el.style.transition)).toEqual(['', '', '', ''])
      await Promise.resolve()
      vi.advanceTimersByTime(50)
      expect(all().map((el) => el.getAttribute('style') ?? '')).toEqual(['', '', '', ''])
      expect(snap()).toBe('')
      expect([...document.querySelectorAll('[data-snap-copy]')]).toEqual(copies)
      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('moves on from a pull of 0.32 of the window: the stretch becomes scroll, then sprints on', () => {
      pull(260)
      // Nothing jumps: the screens stay where the pull left them, now by scroll.
      expect(scrollTo.mock.calls).toEqual([
        [{ top: 1300 + rubberBand(260, 800), behavior: 'auto' }],
      ])
      expect(moved()).toEqual([0, 0, 0, 0])
      expect(snap()).toBe('none')
      expect(sprinting()).toBe(true)
      vi.advanceTimersByTime(TOUCH_SLIDE_MS - 50) // 679px: a touch slide's half second (K357)
      expect(sprinting()).toBe(true)
      vi.advanceTimersByTime(100)
      expect(at_()).toBe(2100) // Food's top
      expect(snap()).toBe('') // snapping again once it has landed
    })

    it('hands the stretch to the scroll with the browser’s snap off until the sprint lands, so nothing snaps back (K345)', () => {
      // The browser snaps the page to its nearest snap point whenever it lays the page out with
      // snapping on, and reading the scroll position lays it out (Chrome, 2026-12-20).
      let y = 1300
      const points = [0, 800, 1300, 2100, 2900]
      Object.defineProperty(window, 'scrollY', {
        configurable: true,
        get: () => {
          if (snap() !== 'none')
            y = points.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a))
          return y
        },
      })
      scrollTo.mockImplementation((o) => {
        y = o.top!
      })
      pull(260)
      vi.advanceTimersByTime(TOUCH_SLIDE_MS + 50)
      const tops = scrollTo.mock.calls.map(([o]) => o.top!)
      const handed = 1300 + rubberBand(260, 800) // where the stretch left the screens
      expect(tops[0]).toBe(handed)
      expect(Math.min(...tops)).toBe(handed) // never back from there
      expect(tops.at(-1)).toBe(2100)
    })

    it('slides on eased in and out, in half a second, longer the further it goes, so no frame goes further than a sixth of the window (K357)', () => {
      expect(PULL_PACE).toBe(10)
      at(2100)
      const times: number[] = []
      scrollTo.mockImplementation((o) => {
        times.push(performance.now())
        at(o.top!)
      })
      finger('touchstart', 300)
      finger('touchmove', 650) // up from Food's top: on to Exercises' top, 1145px away
      const lift = performance.now()
      finger('touchend', 650)
      const from = scrollTo.mock.lastCall![0].top!
      vi.advanceTimersByTime(TOUCH_SLIDE_MS - 50)
      expect(sprinting()).toBe(true) // a laptop's sprint would have landed
      vi.advanceTimersByTime(100)
      const tops = scrollTo.mock.calls.map(([o]) => o.top!).slice(1)
      expect(tops.at(-1)).toBe(800)
      expect(sprinting()).toBe(false)
      const steps = tops.slice(1).map((top, i) => Math.abs(top - tops[i]!))
      expect(Math.max(...steps)).toBeLessThanOrEqual(800 / 6)
      // Slow at both ends, quickest in the middle: each frame's step to where slideEase has it.
      const n = steps.length
      expect(steps[0]!).toBeLessThan(steps[Math.floor(n / 2)]! / 10)
      expect(steps.at(-1)!).toBeLessThan(steps[Math.floor(n / 2)]! / 10)
      tops.forEach((top, i) => {
        const k = Math.min(1, (times[i + 1]! - lift) / TOUCH_SLIDE_MS)
        expect(top).toBeCloseTo(from + (800 - from) * slideEase(k), 0)
      })
      // Three windows away, it takes longer, at a sixth of the window a frame at most.
      at(2100)
      scrollTo.mockClear()
      sprintTo(-300)
      vi.advanceTimersByTime(TOUCH_SLIDE_MS + 50)
      expect(sprinting()).toBe(true)
      vi.advanceTimersByTime(slideMs(2400, 800) - TOUCH_SLIDE_MS)
      expect(at_()).toBe(-300)
      const far = scrollTo.mock.calls.map(([o]) => o.top!)
      const farSteps = far.slice(1).map((top, i) => Math.abs(top - far[i]!))
      expect(Math.max(...farSteps)).toBeLessThanOrEqual(800 / 6 + 1)
    })

    it('holds a finger that comes down while a pull moves on, and rests the page once both are done', () => {
      at(2100)
      pull(330) // past Food, the last: on to the copy of Exercises (K100)
      finger('touchstart', 400)
      expect(finger('touchmove', 300).defaultPrevented).toBe(true) // held still
      vi.advanceTimersByTime(1000)
      expect(at_()).toBe(2900) // landed on the copy, the finger still down
      finger('touchend', 300)
      expect(at_()).toBe(800) // then the same place on Exercises
      expect(moved()).toEqual([0, 0, 0, 0])
    })

    it('pulls up from a screen’s top to the top of the screen before (K116), Food fitting both ways', () => {
      at(2100)
      finger('touchstart', 300)
      expect(finger('touchmove', 310).defaultPrevented).toBe(true) // down the window: up the page
      finger('touchmove', 650)
      finger('touchend', 650)
      vi.advanceTimersByTime(1000)
      expect(at_()).toBe(800) // Exercises' top
      scrollTo.mockClear()
      at(2100)
      pull(330) // and down past Food, the last: onto the copy of Exercises (K100)
      vi.advanceTimersByTime(1000)
      expect(scrollTo.mock.calls.map(([o]) => o.top)).toContain(2900)
      expect(at_()).toBe(800) // then the same place on Exercises
    })

    it('leaves a first move into the tracker to the browser, and holds that swipe on it', () => {
      at(800) // Exercises' top: down the page is inside it
      finger('touchstart', 600)
      expect(finger('touchmove', 590).defaultPrevented).toBe(false)
      expect(snap()).toBe('')
      // No other screen or copy is a place to rest while it runs, so the snap brings a fling
      // past the foot back to it.
      const others = all().filter((el) => el !== exercises())
      expect(others.map((el) => el.style.scrollSnapAlign)).toEqual(['none', 'none', 'none'])
      expect(exercises().style.scrollSnapAlign).toBe('')
      expect(
        exercises().querySelector<HTMLElement>('[data-snap-stop]')!.style.scrollSnapAlign,
      ).toBe('')
      at(1500)
      window.dispatchEvent(new Event('scroll'))
      finger('touchend', 300)
      // Past the foot as it lifts, by less than a pull's distance: back to the foot.
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 1300, behavior: 'smooth' })
      expect(others[1]!.style.scrollSnapAlign).toBe('none') // until the page rests
      arrive()
      expect(all().map((el) => el.style.scrollSnapAlign)).toEqual(['', '', '', ''])
    })

    it('frees the screens to rest on again when a touch scrolled nothing', () => {
      finger('touchstart', 600)
      finger('touchmove', 600, 230) // sideways
      finger('touchend', 600, 230)
      expect(all().map((el) => el.style.scrollSnapAlign)).toEqual(['', '', '', ''])
    })

    it('stays on its tracker when the browser moves the page as the snap points come back', () => {
      // John's iPhone, 2026-12-22: after a sideways swipe on the last tracker, the page went from
      // 2623 to 0 as the other trackers' snap points were put back, and glided to the one before.
      let y = 2100 // Food's top
      let held = false
      Object.defineProperty(window, 'scrollY', {
        configurable: true,
        get: () => {
          const now = all().some((el) => el.style.scrollSnapAlign === 'none')
          if (held && !now) y = 0 // the layout that brings the points back
          held = now
          return y
        },
      })
      scrollTo.mockImplementation((o: ScrollToOptions) => void (y = o.top!))
      finger('touchstart', 300, 32)
      finger('touchmove', 303, 62)
      expect(all().map((el) => el.style.scrollSnapAlign)).toEqual(['none', 'none', '', 'none'])
      expect(window.scrollY).toBe(2100)
      finger('touchend', 303, 189)
      arrive()
      expect(scrollTo.mock.calls.map(([o]) => o)).toEqual([{ top: 2100, behavior: 'instant' }])
      expect(window.scrollY).toBe(2100)
    })

    it('decides on the first move alone, and leaves a sideways swipe to the week (K231)', () => {
      finger('touchstart', 600)
      expect(finger('touchmove', 598, 230).defaultPrevented).toBe(false)
      expect(finger('touchmove', 400, 260).defaultPrevented).toBe(false)
      finger('touchend', 400, 260)
      // A first move the browser already scrolls can't be taken either.
      finger('touchstart', 600)
      expect(finger('touchmove', 590, 200, undefined, false).defaultPrevented).toBe(false)
      expect(finger('touchmove', 400).defaultPrevented).toBe(false)
      finger('touchend', 400)
      expect(moved()).toEqual([0, 0, 0, 0])
    })

    it('leaves a row’s grip alone (K276), and a touch while a dialog is open', () => {
      const grip = document.querySelector('[data-slot="row-grip"]')!
      finger('touchstart', 600, 200, grip)
      expect(finger('touchmove', 590, 200, grip).defaultPrevented).toBe(false)
      finger('touchend', 590, 200, grip)
      const dialog = document.body.appendChild(document.createElement('div'))
      dialog.setAttribute('role', 'dialog')
      finger('touchstart', 600, 200, dialog)
      expect(finger('touchmove', 590, 200, dialog).defaultPrevented).toBe(false)
      finger('touchend', 590, 200, dialog)
      expect(moved()).toEqual([0, 0, 0, 0])
    })

    it('springs back from a cancelled touch, however far it pulled', () => {
      pull(500, 'touchcancel')
      expect(scrollTo).not.toHaveBeenCalled()
      expect(moved()[0]).toBeCloseTo(-rubberBand(500, 800), 1) // from where it was
      vi.advanceTimersByTime(SPRING_MS + 20)
      expect(moved()).toEqual([0, 0, 0, 0])
    })

    it('springs back frame by frame when a second finger comes down on a pull', () => {
      finger('touchstart', 600)
      for (let k = 1; k <= 4; k++) finger('touchmove', 600 - (300 * k) / 4)
      const from = moved()[0]!
      expect(from).toBeLessThan(-50)
      window.dispatchEvent(
        Object.assign(new Event('touchstart'), {
          touches: [
            { clientX: 200, clientY: 300 },
            { clientX: 200, clientY: 500 },
          ],
          changedTouches: [{ clientX: 200, clientY: 500 }],
        }),
      )
      expect(moved()[0]).toBeCloseTo(from, 1) // from where it was, not at once
      vi.advanceTimersByTime(SPRING_MS + 20)
      expect(moved()).toEqual([0, 0, 0, 0])
    })

    it('stands the day names where they would stick while the screens move, and as they spring back (K344)', () => {
      at(2100) // Food's top: Exercises' grid ends there, its names pushed up above the window
      finger('touchstart', 300)
      finger('touchmove', 310)
      // Down the window by less than a row of names: Exercises' come down with its grid's foot.
      finger('touchmove', 300 + 50 / 0.55)
      const px = moved()[0]!
      expect(px).toBeLessThan(NAMES)
      expect(moved([names()])[0]).toBe(0)
      // Further: they stop at the band's foot, while Exercises' rows above them come on down.
      finger('touchmove', 650)
      const far = moved()[0]!
      expect(far).toBeGreaterThan(NAMES)
      expect(-NAMES + far + moved([names()])[0]!).toBeCloseTo(0, 5) // at the window's top
      // Food's, in their place at its top, stay with Food. Its grid's foot is far below.
      expect(moved([names(all()[2])])[0]).toBe(0)
      // A cancelled touch springs back, frame by frame: each frame they stand where they'd stick.
      finger('touchcancel', 650)
      for (let t = 0; t < SPRING_MS; t += 16) {
        vi.advanceTimersByTime(16)
        const by = moved()[0]!
        const at = -NAMES + by + moved([names()])[0]!
        expect(at).toBeCloseTo(Math.min(0, -NAMES + by), 5)
      }
    })

    it('springs back at once and jumps on when motion is reduced', () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn<(q: string) => MediaQueryList>(
          (q) => ({ matches: /coarse|reduce/.test(q) }) as unknown as MediaQueryList,
        ),
      )
      pull(250)
      expect(all().map((el) => el.getAttribute('style') ?? '')).toEqual(['', '', '', ''])
      expect(snap()).toBe('')
      pull(260)
      expect(scrollTo.mock.calls.at(-1)).toEqual([{ top: 2100, behavior: 'auto' }])
      expect(sprinting()).toBe(false)
    })

    it('ends a spring still running when a finger comes down, and measures afresh', () => {
      pull(250)
      finger('touchstart', 600)
      expect(moved()).toEqual([0, 0, 0, 0])
      expect(finger('touchmove', 500).defaultPrevented).toBe(true) // still at the foot: a pull
    })

    it('leaves a mouse or trackpad’s touch alone', () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn<(q: string) => MediaQueryList>(() => ({ matches: false }) as MediaQueryList),
      )
      finger('touchstart', 600)
      expect(finger('touchmove', 590).defaultPrevented).toBe(false)
    })

    describe('a pull swaps to the tracker it would move on to at the threshold (K356)', () => {
      /** The trackers whose screens and copies aren't marked hidden, in order. */
      const shown = (): string[] =>
        [
          ...new Set(
            [...document.querySelectorAll<HTMLElement>('[data-tracker]')]
              .filter((el) => !el.hasAttribute('data-tracker-off'))
              .map((el) => el.dataset.tracker!),
          ),
        ].sort()
      /** A finger's move to `y`, `ms` after the last: 40ms a 10px step is 0.25px/ms, no flick. */
      function slowly(y: number, ms = 40): void {
        vi.advanceTimersByTime(ms)
        finger('touchmove', y)
      }
      /** The one tracker on show, as the band names it: only one ever is. */
      function only(): string {
        expect(shown()).toEqual([currentTracker.value])
        return currentTracker.value!
      }
      beforeEach(() => followCurrent())

      it('swaps back, and follows the page again, for a pull that came before any tracker was current', () => {
        forgetCurrent() // the week's screens just drawn again, nothing scrolled yet
        expect(currentTracker.value).toBe(null)
        finger('touchstart', 600)
        for (let y = 590; y >= 340; y -= 10) slowly(y) // 260px: Food
        expect(only()).toBe('food')
        slowly(360) // 240px: back, to the tracker on show
        expect(only()).toBe('ex')
        vi.advanceTimersByTime(SPEED_MS)
        finger('touchend', 360)
        vi.advanceTimersByTime(SPRING_MS + 40)
        expect(only()).toBe('ex')
        at(2100) // a scroll no one sprints, to Food: the page is followed again
        window.dispatchEvent(new Event('scroll'))
        expect(only()).toBe('food')
      })

      it('swaps once a slow pull gets to 0.32 of the window, back once it goes SWAP_SLACK_PX under, and never for a short pull', () => {
        expect(EDGE_TOUCH_SHARE * 800).toBe(256)
        expect(SWAP_SLACK_PX).toBe(8)
        expect(only()).toBe('ex') // at Exercises' foot
        finger('touchstart', 600)
        for (let y = 590; y >= 350; y -= 10) {
          slowly(y) // 250px: short of 256px
          expect(only()).toBe('ex')
        }
        slowly(340) // 260px: Food is current, the finger still down
        expect(only()).toBe('food')
        slowly(345) // 255px, 250px: within the slack, still Food
        expect(only()).toBe('food')
        slowly(350)
        expect(only()).toBe('food')
        slowly(355) // 245px: back
        expect(only()).toBe('ex')
        slowly(340)
        expect(only()).toBe('food')
        slowly(360)
        expect(only()).toBe('ex')
        vi.advanceTimersByTime(SPEED_MS)
        finger('touchend', 360) // a short pull: springs back, Exercises showing
        expect(only()).toBe('ex')
        vi.advanceTimersByTime(SPRING_MS + 20)
        expect(only()).toBe('ex')
      })

      it('holds the swap while the finger stays past the threshold, whatever a scroll event says', () => {
        finger('touchstart', 600)
        for (let y = 590; y >= 320; y -= 10) slowly(y)
        expect(only()).toBe('food')
        window.dispatchEvent(new Event('scroll')) // Exercises still fills the window
        window.dispatchEvent(new Event('resize'))
        vi.advanceTimersByTime(SPEED_MS * 3) // held still: its distance alone holds it
        expect(only()).toBe('food')
      })

      it('swaps from FLICK_SHARE while the pull goes quickly, and back once it is held still', () => {
        finger('touchstart', 600)
        for (const y of [580, 550, 520, 490]) slowly(y, 16) // 110px at about 2px/ms
        expect(only()).toBe('food')
        vi.advanceTimersByTime(SPEED_MS) // held still: it would spring back now
        expect(only()).toBe('ex')
        finger('touchend', 490)
        vi.advanceTimersByTime(SPRING_MS + 20)
        expect(only()).toBe('ex')
      })

      it('keeps a flick’s swap while it slows to FLICK_KEEP of FLICK_SPEED, and moves on if it lifts then', () => {
        expect(FLICK_SPEED * FLICK_KEEP).toBe(0.25)
        finger('touchstart', 600)
        for (const y of [580, 550, 520, 490]) slowly(y, 16)
        expect(only()).toBe('food')
        for (const y of [480, 470, 460, 450]) slowly(y, 30) // slowing: 0.33px/ms over the last 100ms
        expect(pullReach(150, 800, 0.33)).toBe(null) // too slow to swap…
        expect(pullReach(150, 800, 0.33, 'flick')).toBe('flick') // …not to stay swapped
        expect(only()).toBe('food')
        finger('touchend', 450)
        expect(sprinting()).toBe(true)
        expect(only()).toBe('food')
        vi.advanceTimersByTime(TOUCH_SLIDE_MS + 50)
        expect(at_()).toBe(2100)
      })

      it('keeps the tracker it swapped to current as the finger lifts past the threshold, through the slide', () => {
        finger('touchstart', 600)
        for (let y = 590; y >= 320; y -= 10) slowly(y)
        expect(only()).toBe('food')
        vi.advanceTimersByTime(SPEED_MS)
        finger('touchend', 320)
        expect(sprinting()).toBe(true)
        expect(only()).toBe('food')
        vi.advanceTimersByTime(TOUCH_SLIDE_MS / 2)
        window.dispatchEvent(new Event('scroll')) // Exercises still shows most
        expect(only()).toBe('food')
        vi.advanceTimersByTime(TOUCH_SLIDE_MS / 2 + 50)
        expect(at_()).toBe(2100)
        arrive()
        expect(only()).toBe('food')
      })

      it('hides the copy beyond an end with its tracker, and a swap makes no copy afresh (K100)', async () => {
        const copies = [...document.querySelectorAll<HTMLElement>('[data-snap-copy]')]
        expect(copies.map((c) => [c.dataset.tracker, c.hasAttribute('data-tracker-off')])).toEqual([
          ['food', true],
          ['ex', false],
        ])
        finger('touchstart', 600)
        for (let y = 590; y >= 320; y -= 10) slowly(y)
        expect(copies.map((c) => c.hasAttribute('data-tracker-off'))).toEqual([false, true])
        await Promise.resolve()
        vi.advanceTimersByTime(50)
        expect([...document.querySelectorAll('[data-snap-copy]')]).toEqual(copies)
      })

      it('swaps back when the touch is cancelled', () => {
        finger('touchstart', 600)
        for (let y = 590; y >= 300; y -= 10) slowly(y)
        expect(only()).toBe('food')
        finger('touchcancel', 300)
        expect(only()).toBe('ex')
        vi.advanceTimersByTime(SPRING_MS + 20)
        expect(only()).toBe('ex')
      })

      it('swaps to the copy’s tracker past an end, as the wrap round would bring it, and pulling down (K100)', () => {
        at(2100) // Food's top: up the page is Exercises; at its foot the copy of Exercises
        followCurrent()
        expect(only()).toBe('food')
        finger('touchstart', 300)
        for (let y = 310; y <= 600; y += 10) slowly(y) // down the window: up onto Exercises
        expect(only()).toBe('ex')
        finger('touchcancel', 600)
        vi.advanceTimersByTime(SPRING_MS + 20)
        expect(only()).toBe('food')
        finger('touchstart', 600) // Food fits: its foot is its top
        for (let y = 590; y >= 300; y -= 10) slowly(y) // up the window: on to the copy of Exercises
        expect(only()).toBe('ex')
        vi.advanceTimersByTime(SPEED_MS)
        finger('touchend', 300)
        expect(only()).toBe('ex')
      })
    })
  })

  describe('John’s iPhone, replayed (K345)', () => {
    /**
     * The phone as the recording has it once the address bar went: a window 783px tall under a
     * week band 76px tall, the first tracker 775px tall (68px taller than the window under the
     * band, its foot resting at 775), the others 707px, which fit. With the copies beyond each
     * end, each tracker rests at: the copy of the last 0, the first 707 (its stop and foot at
     * 775), the second 1482, the third 2189, the last 2896, the copy of the first 3603.
     */
    const HEIGHT = phone.window.height
    const BAND = phone.window.band
    function layout(): void {
      document.body.innerHTML =
        `<div data-slot="week-band" style="position: sticky"></div><main>` +
        ['First', 'Second', 'Third', 'Last']
          .map((name) => `<section data-planner-screen><h2>${name}</h2></section>`)
          .join('') +
        '</main>'
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        if (this.dataset.slot === 'week-band')
          return { top: 0, bottom: BAND, height: BAND } as DOMRect
        const stop = this.dataset.snapStop
        const of = stop === undefined ? this : this.parentElement!
        let top = BAND - window.scrollY
        for (const el of document.querySelectorAll('[data-planner-screen], [data-snap-copy]')) {
          const height = el.querySelector('h2')!.textContent === 'First' ? 775 : 707
          if (el === of && stop !== undefined) {
            const at = top + Number(stop)
            return { top: at, bottom: at + 1, height: 1 } as DOMRect
          }
          if (el === of) return { top, bottom: top + height, height } as DOMRect
          top += height
        }
        return { top: 0, bottom: 0, height: 0 } as DOMRect
      })
    }
    type Touch = (typeof phone.touches)[number]
    const touchAt = (at: number): Touch => phone.touches.find((t) => t.at === at)!
    function at(y: number): void {
      Object.defineProperty(window, 'scrollY', { configurable: true, value: y })
    }
    function finger(type: string, y: number, cancelable = true): Event {
      const point = { clientX: 200, clientY: y }
      const lifted = type === 'touchend'
      const event = Object.assign(new Event(type, { cancelable, bubbles: true }), {
        touches: lifted ? [] : [point],
        changedTouches: [point],
      })
      window.dispatchEvent(event)
      return event
    }
    /**
     * A touch from the recording, at its own pace, from where the page was when it came down.
     * Where the page took it, the page stays put while the finger moves; where the browser did,
     * the page follows the finger, and each move after the first is the browser's own (not
     * cancelable), as on the phone. What became of each move: whether the page cancelled it.
     */
    function replay(touch: Touch): boolean[] {
      at(touch.page)
      finger('touchstart', touch.y)
      let t = 0
      let browsers = false
      const cancelled: boolean[] = []
      for (const [ms, y] of touch.moves as [number, number][]) {
        vi.advanceTimersByTime(ms - t)
        t = ms
        if (browsers) {
          at(touch.page + touch.y - y)
          window.dispatchEvent(new Event('scroll'))
        }
        const event = finger('touchmove', y, !browsers)
        cancelled.push(event.defaultPrevented)
        if (!event.defaultPrevented && Math.abs(touch.y - y) >= 8) browsers = true
      }
      const [ms, y] = touch.lift as [number, number]
      vi.advanceTimersByTime(ms - t)
      finger('touchend', y)
      return cancelled
    }
    const snap = () => document.documentElement.style.scrollSnapType
    /** Where the page goes once whatever the lift began has run. */
    function goes(): number | undefined {
      vi.advanceTimersByTime(2000)
      return scrollTo.mock.lastCall?.[0].top
    }

    beforeEach(async () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn<(q: string) => MediaQueryList>(
          (q) => ({ matches: q.includes('pointer: coarse') }) as unknown as MediaQueryList,
        ),
      )
      Reflect.deleteProperty(window, 'onscrollend')
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: HEIGHT })
      layout()
      holder()
      await Promise.resolve()
      vi.advanceTimersByTime(20)
      scrollTo.mockClear()
    })
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('fits the recording: the second tracker fits the window, the first is 68px taller', () => {
      at(707)
      window.dispatchEvent(new Event('scroll'))
      vi.advanceTimersByTime(REST_MS)
      expect(bandHeight()).toBe(76)
      expect(
        [...document.querySelectorAll<HTMLElement>('[data-snap-stop]')].map(
          (s) => s.dataset.snapStop,
        ),
      ).toEqual(['68'])
    })

    it('moves on from the quick pulls that sprang back: 232px in 102ms, 171px in 119ms', () => {
      // 232px is 0.30 of the 783px window, short of 0.32 (250.6px); 171px, 0.22.
      expect(replay(touchAt(14157)).every(Boolean)).toBe(true)
      expect(goes()).toBe(2189) // the third tracker's top
      scrollTo.mockClear()
      expect(replay(touchAt(27700)).every(Boolean)).toBe(true)
      vi.advanceTimersByTime(2000)
      // On round the end: onto the copy of the first, then the first itself (K100).
      expect(scrollTo.mock.calls.map(([o]) => o.top)).toContain(3603)
    })

    it('still moves on from every pull that moved on, each to the next tracker’s top', () => {
      const went: Record<number, number> = {
        11088: 1482,
        17770: 2189,
        19386: 2896,
        21624: 2189,
        23437: 1482,
        24500: 2189,
        25649: 2896,
      }
      for (const [start, to] of Object.entries(went)) {
        scrollTo.mockClear()
        // Taken from the first move past a tap's jitter (TAP_SLOP_PX) on.
        const cancelled = replay(touchAt(Number(start)))
        expect(cancelled.slice(cancelled.indexOf(true)).every(Boolean)).toBe(true)
        expect(goes(), `the pull at ${start}ms`).toBe(to)
        window.dispatchEvent(new Event('scroll'))
        vi.advanceTimersByTime(REST_MS)
      }
    })

    it('springs back from a short pull the finger held still before lifting', () => {
      at(1482)
      finger('touchstart', 620)
      for (let k = 1; k <= 10; k++) {
        vi.advanceTimersByTime(30)
        finger('touchmove', 620 - 17 * k) // 170px in 300ms
      }
      vi.advanceTimersByTime(SPEED_MS)
      finger('touchend', 450)
      vi.advanceTimersByTime(2000)
      expect(scrollTo).not.toHaveBeenCalled()
      expect(snap()).toBe('')
    })

    it('leaves a tap’s jitter alone, so the tap still clicks (iOS clicks no button whose move was cancelled)', () => {
      // John’s taps on Mark that clicked nothing: his finger moved 4.6px and 2.4px.
      for (const start of [15556, 31296]) {
        expect(replay(touchAt(start)), `the tap at ${start}ms`).not.toContain(true)
        vi.advanceTimersByTime(2000)
      }
      expect(scrollTo).not.toHaveBeenCalled()
      // A move past the jitter is still the first that decides, and it can still be taken.
      at(1482)
      finger('touchstart', 600)
      expect(finger('touchmove', 596).defaultPrevented).toBe(false)
      expect(finger('touchmove', 580).defaultPrevented).toBe(true)
      finger('touchend', 580)
    })

    it('moves on from a drag the browser took past the tall first tracker’s foot by a pull’s distance', () => {
      // 533px from its top: past its foot (68px down) by more than 0.32 of the window. The phone
      // brought the page back to the foot, 68px from where it began, as if nothing had happened.
      expect(replay(touchAt(9299)).some(Boolean)).toBe(false)
      expect(goes()).toBe(1482) // the second tracker’s top
    })

    it('brings a swipe the browser took a little past the first tracker’s foot back to the foot', () => {
      // 276px from its top, past its foot by less than a pull’s distance. The phone went back to
      // the first tracker’s top.
      expect(replay(touchAt(5925)).some(Boolean)).toBe(false)
      expect(goes()).toBe(775) // the first tracker’s foot
    })

    it('carries a move on on from where it was when the phone draws late as the finger lifts, never jumping', () => {
      // The phone drew the first frame after every pull lifted 32–41ms late, and the page moved
      // 195–320px in it: a quarter to two fifths of the window.
      let now = performance.now()
      const frames: FrameRequestCallback[] = []
      vi.spyOn(performance, 'now').mockImplementation(() => now)
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => frames.push(cb))
      vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
      const paint = (ms: number) => {
        now += ms
        for (const cb of frames.splice(0)) cb(now)
      }
      at(1482)
      finger('touchstart', 650)
      for (let k = 1; k <= 8; k++) {
        now += 16
        finger('touchmove', 650 - 40 * k) // 320px in 128ms
      }
      now += 16
      finger('touchend', 330)
      const tops = () => scrollTo.mock.calls.map(([o]) => o.top!)
      paint(1) // the hand-over drawn
      paint(41) // the next frames late, as the phone drew them
      paint(31)
      for (let k = 0; k < 40; k++) paint(16.7)
      const steps = tops()
        .slice(1)
        .map((top, i) => Math.abs(top - tops()[i]!))
      expect(tops().at(-1)).toBe(2189)
      expect(Math.max(...steps)).toBeLessThanOrEqual(HEIGHT / 4)
    })
  })

  it('turns snapping off while it sprints, and back on when it lands or stops (K98)', () => {
    const html = document.documentElement
    sprintTo(1300)
    expect(html.style.scrollSnapType).toBe('none')
    vi.advanceTimersByTime(SPRINT_MS + 50)
    expect(html.style.scrollSnapType).toBe('')
    sprintTo(0)
    expect(html.style.scrollSnapType).toBe('none')
    stopSprint()
    expect(html.style.scrollSnapType).toBe('')
  })

  describe('the screens scroll the wheel themselves (K108)', () => {
    function step(init: WheelEventInit, target: EventTarget = window): WheelEvent {
      const event = new WheelEvent('wheel', { cancelable: true, bubbles: true, ...init })
      target.dispatchEvent(event)
      return event
    }

    it('cancels a step it lets through and scrolls it by script, so the next stays cancellable', () => {
      const wrapper = holder()
      scrollToY(200) // inside Exercises, whose foot rests at 500
      expect(step({ deltaY: 3 }).defaultPrevented).toBe(true)
      expect(scrollBy).toHaveBeenLastCalledWith({ top: 3, behavior: 'instant' })
      expect(step({ deltaY: -2 }).defaultPrevented).toBe(true) // turned round: through, by script
      expect(scrollBy).toHaveBeenLastCalledWith({ top: -2, behavior: 'instant' })
      // Lines and pages, as a mouse wheel may send them; a page's step only as far as the foot.
      vi.advanceTimersByTime(WHEEL_MS)
      step({ deltaY: 3, deltaMode: 1 })
      expect(scrollBy).toHaveBeenLastCalledWith({ top: 48, behavior: 'instant' })
      vi.advanceTimersByTime(WHEEL_MS)
      step({ deltaY: 1, deltaMode: 2 })
      expect(scrollBy).toHaveBeenLastCalledWith({ top: 300, behavior: 'instant' })
      wrapper.unmount()
    })

    it('swallows a swipe’s momentum after the sprint, so it never drifts into a second one', () => {
      const wrapper = holder()
      step({ deltaY: 3 })
      scrollToY(600) // the swipe crosses the line: a sprint to Food
      const scrolled = scrollBy.mock.calls.length
      // The momentum goes on arriving through the sprint and after it lands, never still for long.
      coast(SPRINT_MS + 50, 4)
      expect(at_()).toBe(1300)
      // Its tail, still dying away: held back, and never scrolled by script.
      for (let i = 0; i < 12; i++) {
        vi.advanceTimersByTime(16)
        expect(step({ deltaY: 1 }).defaultPrevented).toBe(true)
      }
      expect(scrollBy.mock.calls.length).toBe(scrolled)
      expect(at_()).toBe(1300)
      wrapper.unmount()
    })

    it('leaves a pinch, a sideways swipe and an uncancellable step to the browser', () => {
      const wrapper = holder()
      expect(step({ deltaY: 5, ctrlKey: true }).defaultPrevented).toBe(false)
      expect(step({ deltaX: 20, deltaY: 3 }).defaultPrevented).toBe(false)
      vi.advanceTimersByTime(WHEEL_MS)
      expect(step({ deltaY: 3, cancelable: false }).defaultPrevented).toBe(false)
      expect(scrollBy).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it('leaves a step over an area that can scroll that way to the browser', () => {
      const wrapper = holder()
      const area = document.createElement('div')
      area.style.overflowY = 'auto'
      Object.defineProperty(area, 'scrollHeight', { value: 400, configurable: true })
      Object.defineProperty(area, 'clientHeight', { value: 100 })
      const inner = document.createElement('p')
      area.append(inner)
      document.body.append(area)
      expect(step({ deltaY: 3 }, inner).defaultPrevented).toBe(false)
      // At its foot it can't go further down, so the page takes the step.
      area.scrollTop = 300
      vi.advanceTimersByTime(WHEEL_MS)
      expect(step({ deltaY: 3 }, inner).defaultPrevented).toBe(true)
      expect(step({ deltaY: -3 }, inner).defaultPrevented).toBe(false) // up, it can
      // An area set to scroll with nothing to scroll is the page's.
      Object.defineProperty(area, 'scrollHeight', { value: 100 })
      vi.advanceTimersByTime(WHEEL_MS)
      expect(step({ deltaY: -3 }, inner).defaultPrevented).toBe(true)
      wrapper.unmount()
    })

    describe('the edge push (K345)', () => {
      /**
       * Exercises 1300px tall from 0, so its foot rests at 500 in the 800px window; Cardio and
       * Food fitting it, from 1300 and 2100. The page follows each step the script scrolls.
       */
      beforeEach(() => {
        document.body.innerHTML = '<section data-planner-screen></section>'.repeat(3)
        const rect = (top: number, height: number) =>
          ({ top: top - window.scrollY, bottom: top + height - window.scrollY, height }) as DOMRect
        const [ex, cardio, food] = document.querySelectorAll<HTMLElement>('[data-planner-screen]')
        ex!.getBoundingClientRect = () => rect(0, 1300)
        cardio!.getBoundingClientRect = () => rect(1300, 800)
        food!.getBoundingClientRect = () => rect(2100, 800)
        scrollBy.mockImplementation((o) => scrollToY(window.scrollY + o.top!))
      })

      /** A mouse wheel's click, `wait` ms after the step before. */
      function click(deltaY = 100, wait = 200): WheelEvent {
        vi.advanceTimersByTime(wait)
        return step({ deltaY })
      }
      /** A trackpad's steps, 16ms apart. */
      function swipe(deltas: number[]): void {
        for (const deltaY of deltas) {
          vi.advanceTimersByTime(16)
          step({ deltaY })
        }
      }

      it('scrolls a step that would cross a tall screen’s foot only to it, and holds the rest of that gesture there', () => {
        const wrapper = holder()
        scrollToY(400)
        vi.advanceTimersByTime(REST_MS)
        expect(step({ deltaY: 30 }).defaultPrevented).toBe(true)
        expect(window.scrollY).toBe(430)
        step({ deltaY: 150 }) // would end at 580, past the foot
        expect(scrollBy).toHaveBeenLastCalledWith({ top: 70, behavior: 'instant' })
        expect(window.scrollY).toBe(500)
        // The same gesture going on, however long: held at the foot, and never moving on.
        const scrolled = scrollBy.mock.calls.length
        for (let i = 0; i < 40; i++) {
          vi.advanceTimersByTime(16)
          expect(step({ deltaY: 30 }).defaultPrevented).toBe(true)
        }
        expect(scrollBy.mock.calls.length).toBe(scrolled)
        vi.advanceTimersByTime(REST_MS + SPRINT_MS)
        expect(scrollTo).not.toHaveBeenCalled()
        expect(window.scrollY).toBe(500)
        wrapper.unmount()
      })

      it('from the foot, one click holds and the second moves on; a screen that fits needs two too (K436)', () => {
        const wrapper = holder()
        scrollToY(500)
        expect(click().defaultPrevented).toBe(true)
        expect(window.scrollY).toBe(500)
        expect(scrollTo).not.toHaveBeenCalled()
        click()
        expect(landed()).toBe(1300)
        const sprints = scrollTo.mock.calls.length
        vi.advanceTimersByTime(EDGE_RESET_MS)
        click()
        expect(scrollTo.mock.calls.length).toBe(sprints)
        expect(window.scrollY).toBe(1300)
        click()
        expect(landed()).toBe(2100)
        wrapper.unmount()
      })

      it('takes as many clicks as Labs says, a change counting from the next click (K420)', () => {
        const clicks = ref(5)
        const wrapper = holder(ref(true), clicks)
        scrollToY(500)
        for (let i = 0; i < 4; i++) click()
        expect(scrollTo).not.toHaveBeenCalled()
        click()
        expect(landed()).toBe(1300)
        clicks.value = 1
        vi.advanceTimersByTime(EDGE_RESET_MS)
        click()
        expect(landed()).toBe(2100)
        wrapper.unmount()
      })

      it('leaves the wheel to the browser while a modal is over the page, and moves nothing behind it', () => {
        const wrapper = holder()
        scrollToY(500)
        const ask = document.createElement('div')
        ask.setAttribute('role', 'alertdialog')
        ask.setAttribute('aria-modal', 'true')
        document.body.append(ask)
        for (let i = 0; i < 6; i++) expect(click().defaultPrevented).toBe(false)
        vi.advanceTimersByTime(SPRINT_MS)
        expect(scrollTo).not.toHaveBeenCalled()
        expect(scrollBy).not.toHaveBeenCalled()
        expect(window.scrollY).toBe(500)
        // Closed, the wheel is the screens' again: a push of two moves on.
        ask.remove()
        vi.advanceTimersByTime(EDGE_RESET_MS)
        for (let i = 0; i < 2; i++) click()
        expect(landed()).toBe(1300)
        wrapper.unmount()
      })

      it('starts the count again after a pause of more than 650ms', () => {
        const wrapper = holder()
        scrollToY(1300)
        click()
        click(100, EDGE_RESET_MS + 50) // the first click of a new push
        expect(scrollTo).not.toHaveBeenCalled()
        click()
        expect(landed()).toBe(2100)
        wrapper.unmount()
      })

      it('starts the count again when the wheel turns back', () => {
        const wrapper = holder()
        scrollToY(1300)
        click()
        click(-100) // up: the first click of a push up
        click()
        expect(scrollTo).not.toHaveBeenCalled()
        click()
        expect(landed()).toBe(2100)
        wrapper.unmount()
      })

      it('counts a click made inside the held momentum', () => {
        const wrapper = holder()
        scrollToY(400)
        swipe(Array<number>(12).fill(30)) // to the foot, and held there
        expect(window.scrollY).toBe(500)
        click(100, 100 + 20) // still inside the gesture's WHEEL_MS, but a click
        expect(scrollTo).not.toHaveBeenCalled()
        click()
        expect(landed()).toBe(1300)
        wrapper.unmount()
      })

      it('moves on once a trackpad has pushed 0.30 of the window, and the rest of the swipe never scrolls the screen it lands on', () => {
        const wrapper = holder()
        scrollToY(1300)
        // Up from Cardio: 11 steps of 20px hold, the 12th (240px) moves on to Exercises' top, as
        // going down does (K116 on every device: "Top, everywhere").
        swipe(Array<number>(11).fill(-20))
        expect(scrollTo).not.toHaveBeenCalled()
        swipe([-20])
        expect(sprinting()).toBe(true)
        coast(SPRINT_MS + 300, 20, -1)
        expect(at_()).toBe(0)
        expect(window.scrollY).toBe(0)
        expect(scrollBy).not.toHaveBeenCalled()
        wrapper.unmount()
      })

      /**
       * One big trackpad swipe down from Exercises' top, of the shape John made on Strength
       * (2026-12-20): fast all the way to the foot (500), then at the foot it slows below 70% of
       * its peak there and speeds up again, two steps 1.6 times the slowest and more, and runs on.
       */
      const fast = [10, 25, 45, 60, 70, 70, 65, 60, 55, 50] // 510px: to the foot, and held there
      const slowing = [45, 40, 30, 22, 18]
      const upAgain = [30, 34, 36, 38, 40, 40, 38, 35, 30, 25, 20, 15, 10, 6, 3, 1] // 441px
      const slightlyBad = [...fast, ...slowing, ...upAgain]

      it('holds one swipe at the foot however it runs: a swipe that slows and speeds up there never moves on (K345)', () => {
        const wrapper = holder()
        swipe(slightlyBad)
        expect(window.scrollY).toBe(500)
        vi.advanceTimersByTime(REST_MS + SPRINT_MS)
        expect(scrollTo).not.toHaveBeenCalled()
        expect(window.scrollY).toBe(500)
        wrapper.unmount()
      })

      /** A clean swipe down from Exercises' top: to the foot at the 17th step, then fading there. */
      const toTheFoot = [...Array<number>(20).fill(30), 24, 18, 12, 8, 4, 2, 1]

      it('takes a swipe after a silence of 90ms for a new push: 0.30 of the window moves on (K345)', () => {
        const wrapper = holder()
        swipe(toTheFoot)
        expect(window.scrollY).toBe(500)
        vi.advanceTimersByTime(SWIPE_GAP_MS - 16) // the next step comes 90ms after the last
        swipe(Array<number>(11).fill(20)) // 220px: held
        expect(scrollTo).not.toHaveBeenCalled()
        swipe([20]) // 240px of the 800px window
        expect(landed()).toBe(1300)
        wrapper.unmount()
      })

      it('moves on at the second of two small swipes 100ms apart, whose rest never scrolls on (K498)', () => {
        const wrapper = holder()
        const little = [1, 3, 6, 9, 12, 12, 10, 8, 6, 5, 4, 3, 2, 2, 1, 1, 1] // 86px of 240
        scrollToY(1300)
        vi.advanceTimersByTime(1000)
        swipe(little)
        vi.advanceTimersByTime(100)
        expect(scrollTo).not.toHaveBeenCalled()
        swipe(little)
        expect(landed()).toBe(2100)
        // One more alone stays, and so did the rest of the second.
        vi.advanceTimersByTime(1000)
        scrollTo.mockClear()
        swipe(little)
        vi.advanceTimersByTime(1000)
        expect(scrollTo).not.toHaveBeenCalled()
        wrapper.unmount()
      })

      it('counts a swipe of steps under a pixel, on a page resting short of the edge, as a push (K498)', () => {
        const wrapper = holder()
        // A zoomed browser sends part pixels, and a page rests on a whole one near the edge.
        const cardio = document.querySelectorAll<HTMLElement>('[data-planner-screen]')[1]!
        cardio.getBoundingClientRect = () => {
          const top = 1300.45 - window.scrollY
          return { top, bottom: top + 800, height: 800 } as DOMRect
        }
        scrollToY(1300)
        vi.advanceTimersByTime(1000)
        swipe([0.9, ...Array<number>(12).fill(20)])
        expect(landed()).toBe(2100)
        wrapper.unmount()
      })

      it('holds a step 70ms after the last, as a coasting’s last step comes, as the same swipe (K345)', () => {
        const wrapper = holder()
        swipe(toTheFoot)
        vi.advanceTimersByTime(70 - 16)
        swipe([1])
        swipe(Array<number>(4).fill(1))
        expect(window.scrollY).toBe(500)
        // A finger that rolls on slowly, with no silence and no build: the same swipe still.
        swipe(Array<number>(40).fill(2))
        vi.advanceTimersByTime(REST_MS + SPRINT_MS)
        expect(scrollTo).not.toHaveBeenCalled()
        wrapper.unmount()
      })

      it('takes a swipe begun inside the last one’s coasting for a new push (K345)', () => {
        const wrapper = holder()
        swipe(toTheFoot)
        expect(window.scrollY).toBe(500)
        // No silence: the coasting at a pixel a step builds again, as John's second swipe did.
        swipe([4, 20, 30]) // held: the new swipe is found at its third step
        expect(scrollTo).not.toHaveBeenCalled()
        swipe(Array<number>(7).fill(36)) // 34px and 216px more of it: 250px
        expect(landed()).toBe(1300)
        wrapper.unmount()
      })

      it('holds the rest of a swipe that moved on at the edge it lands on; the next swipe moves on again (K345)', () => {
        const wrapper = holder()
        scrollToY(500)
        swipe(Array<number>(12).fill(20)) // 240px from Exercises' foot: on to Cardio
        coast(SPRINT_MS + 50, 20)
        expect(at_()).toBe(1300)
        swipe(Array<number>(20).fill(2)) // its coasting still: held
        expect(at_()).toBe(1300)
        expect(window.scrollY).toBe(1300)
        vi.advanceTimersByTime(SWIPE_GAP_MS - 16)
        swipe(Array<number>(12).fill(20))
        expect(landed()).toBe(2100)
        wrapper.unmount()
      })

      it('holds a swipe’s steps back under 6px at the edge it reached, so the next one pushes from it (K345)', () => {
        const wrapper = holder()
        swipe(toTheFoot)
        expect(SETTLE_PX).toBe(6)
        // John's swipes held to a stop end like this: the finger settling, not a turn.
        swipe([-1, -1, -3, -2, -2, -2, -2, -1])
        expect(window.scrollY).toBe(500)
        vi.advanceTimersByTime(1000)
        swipe(Array<number>(12).fill(20))
        expect(landed()).toBe(1300)
        wrapper.unmount()
      })

      it('never stops a sprint for a swipe’s steps back under 6px; a bigger one turns round (K89, K345)', () => {
        const wrapper = holder()
        scrollToY(500)
        swipe(Array<number>(12).fill(20)) // on to Cardio
        expect(sprinting()).toBe(true)
        swipe([-1, -2, -3, -5])
        expect(landed()).toBe(1300)
        // The next swipe, on to Food; 6px back while it runs is the person turning round.
        vi.advanceTimersByTime(SWIPE_GAP_MS)
        swipe(Array<number>(12).fill(20))
        expect(sprinting()).toBe(true)
        swipe([-6])
        expect(landed()).toBe(1300)
        wrapper.unmount()
      })
    })

    describe('John’s trackpad, replayed (K345)', () => {
      /** The window John recorded in, 828px tall; no band, so the whole of it is the room. */
      const HEIGHT = 828

      /**
       * Four screens from the top of the page: the first `first`px tall (its foot resting at
       * `first - HEIGHT`), then three that fit the window. The page follows each step the script
       * scrolls.
       */
      function layout(first: number): number[] {
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: HEIGHT })
        document.body.innerHTML = '<section data-planner-screen></section>'.repeat(4)
        const heights = [first, HEIGHT, HEIGHT, HEIGHT]
        const tops = heights.map((_, i) => heights.slice(0, i).reduce((a, b) => a + b, 0))
        document.querySelectorAll<HTMLElement>('[data-planner-screen]').forEach((el, i) => {
          el.getBoundingClientRect = () =>
            ({
              top: tops[i]! - window.scrollY,
              bottom: tops[i]! + heights[i]! - window.scrollY,
              height: heights[i]!,
            }) as DOMRect
        })
        scrollBy.mockImplementation((o) => scrollToY(window.scrollY + o.top!))
        return tops
      }

      /** The page at `y`, at rest a second. */
      function restAt(y: number): void {
        scrollToY(y)
        vi.advanceTimersByTime(1000)
      }

      /**
       * Each recorded step at its recorded time and size, then a second for the last sprint to
       * land and the page to rest; how many times the page moved on.
       */
      function replay(steps: Step[]): number {
        let moves = 0
        let was = sprinting()
        let t = steps[0]![0]
        for (const [at, deltaY] of steps) {
          vi.advanceTimersByTime(at - t)
          t = at
          window.dispatchEvent(new WheelEvent('wheel', { deltaY, cancelable: true, bubbles: true }))
          if (sprinting() && !was) moves++
          was = sprinting()
        }
        vi.advanceTimersByTime(1000)
        return moves
      }

      /** How far a swipe takes the page at most, from where it starts. */
      function reach(steps: Step[]): number {
        let y = 0
        let most = 0
        for (const [, dy] of steps) most = Math.max(most, (y += dy))
        return most
      }

      describe('a bad swipe, from a tall screen’s top', () => {
        for (const [i, swipe] of bad.entries())
          for (const foot of [300, 600, 900, 1500])
            it(`holds bad swipe ${i} at the foot it reaches after ${foot}px, and never moves on`, () => {
              const wrapper = holder()
              layout(HEIGHT + foot)
              restAt(0)
              expect(replay(swipe)).toBe(0)
              expect(window.scrollY).toBe(foot)
              wrapper.unmount()
            })
      })

      describe('one swipe from an edge at rest', () => {
        const swipes = [
          ...bad.map((s, i) => [`bad swipe ${i}`, s] as const),
          ...single.map((s, i) => [`single swipe ${i}`, s] as const),
        ]
        for (const [name, swipe] of swipes) {
          it(`moves on once from a screen that fits: ${name}`, () => {
            const wrapper = holder()
            const tops = layout(HEIGHT)
            restAt(0)
            expect(replay(swipe)).toBe(1)
            expect(window.scrollY).toBe(tops[1])
            wrapper.unmount()
          })
          it(`moves on once from a tall screen’s foot: ${name}`, () => {
            const wrapper = holder()
            const tops = layout(HEIGHT + 500)
            restAt(500)
            expect(replay(swipe)).toBe(1)
            expect(window.scrollY).toBe(tops[1])
            wrapper.unmount()
          })
        }

        it('moves on twice for single burst 0, two swipes 107ms apart', () => {
          const wrapper = holder()
          const tops = layout(HEIGHT)
          restAt(0)
          expect(replay([...single[0]!, ...single[1]!])).toBe(2)
          expect(window.scrollY).toBe(tops[2])
          wrapper.unmount()
        })
      })

      it('takes no step of a swipe for a mouse wheel’s click, at one click a tracker (K421)', () => {
        for (const swipe of [...bad, ...single]) {
          const wrapper = holder(ref(true), ref(1))
          layout(HEIGHT + 500)
          restAt(0)
          // Held at the foot it reaches, as at any count: a click there would move on.
          expect(replay(swipe)).toBe(0)
          expect(window.scrollY).toBe(500)
          wrapper.unmount()
        }
      })

      describe('John’s mouse, replayed (K421)', () => {
        const wheel = mouse.trials as unknown as Record<'slow' | 'normal' | 'push', Step[]>

        it('moves on once, at the second click, for the three John changes tracker with (K436)', () => {
          const wrapper = holder()
          const tops = layout(HEIGHT)
          restAt(tops[2]!)
          expect(replay(wheel.normal.slice(0, 1))).toBe(0)
          vi.advanceTimersByTime(EDGE_RESET_MS)
          expect(replay(wheel.normal)).toBe(1)
          expect(window.scrollY).toBe(tops[1])
          wrapper.unmount()
        })

        it('moves on once, and no further, for a hard push of seven, at any count to three (K437)', () => {
          for (const needed of [1, 2, 3]) {
            const wrapper = holder(ref(true), ref(needed))
            const tops = layout(HEIGHT)
            restAt(tops[2]!)
            expect(replay(wheel.push), `${needed} clicks`).toBe(1)
            expect(window.scrollY).toBe(tops[1])
            wrapper.unmount()
          }
        })

        it('counts again once the wheel has paused after a move, or turned back (K437)', () => {
          const spin = Array.from({ length: 12 }, (_, i): Step => [i * 50, 80])
          const wrapper = holder()
          const tops = layout(HEIGHT)
          restAt(0)
          expect(replay(spin)).toBe(1) // 550ms without a pause
          expect(window.scrollY).toBe(tops[1])
          expect(replay([...spin, [750, 80], [950, 80]])).toBe(2) // then two slower clicks
          expect(replay([...spin.map(([t, dy]): Step => [t, -dy]), [600, 80], [650, 80]])).toBe(2)
          wrapper.unmount()
        })

        it('counts each click as Labs says, from one to three', () => {
          for (const needed of [1, 2, 3]) {
            const wrapper = holder(ref(true), ref(needed))
            const tops = layout(HEIGHT)
            restAt(tops[2]!)
            expect(replay(wheel.normal.slice(0, needed)), `${needed} clicks`).toBe(1)
            wrapper.unmount()
          }
        })

        it('holds a fast spin that scrolled the tracker at its edge, as before', () => {
          const wrapper = holder(ref(true), ref(1))
          layout(HEIGHT + 20)
          restAt(20)
          // Clicks 50ms apart: the second reaches the top, and the rest of the spin stays there.
          const spin = Array.from({ length: 12 }, (_, i): Step => [i * 50, -13])
          expect(replay(spin)).toBe(0)
          expect(window.scrollY).toBe(0)
          wrapper.unmount()
        })
      })

      describe('John’s mouse on Windows, replayed (K437)', () => {
        const wheel = windowsMouse.trials as unknown as Record<'slow' | 'normal' | 'fast', Step[]>
        /** Each turn of the wheel: a pause of more than 600ms ends one. */
        const turns = (steps: Step[]): Step[][] => {
          const out: Step[][] = []
          steps.forEach((s, i) => {
            if (i === 0 || s[0] - steps[i - 1]![0] > 600) out.push([])
            out.at(-1)!.push(s)
          })
          return out
        }

        it('has three turns of four clicks and three quick spins', () => {
          expect(turns(wheel.normal).map((t) => t.length)).toEqual([4, 4, 4])
          expect(turns(wheel.fast).map((t) => t.length)).toEqual([8, 6, 7])
        })

        it('moves on once for each turn and each spin, at two clicks and at three', () => {
          for (const needed of [2, 3])
            for (const turn of [...turns(wheel.normal), ...turns(wheel.fast)]) {
              const wrapper = holder(ref(true), ref(needed))
              const tops = layout(HEIGHT)
              restAt(0)
              expect(replay(turn), `${needed} clicks`).toBe(1)
              expect(window.scrollY).toBe(tops[1])
              wrapper.unmount()
            }
        })

        it('counts a quick spin’s clicks as many as Labs says, however close together', () => {
          for (const needed of [1, 2, 3, 4])
            for (const spin of turns(wheel.fast)) {
              const wrapper = holder(ref(true), ref(needed))
              layout(HEIGHT)
              restAt(0)
              const short = needed > 1 ? replay(spin.slice(0, needed - 1)) : 0
              expect(short, `${needed - 1} of ${needed}`).toBe(0)
              vi.advanceTimersByTime(EDGE_RESET_MS + 1)
              expect(replay(spin.slice(0, needed)), `${needed} of ${needed}`).toBe(1)
              wrapper.unmount()
            }
        })

        it('counts a spin whose first step holds two clicks sent as one', () => {
          const wrapper = holder(ref(true), ref(2))
          layout(HEIGHT)
          restAt(0)
          expect(
            replay([
              [0, 160],
              [16, 80],
            ]),
          ).toBe(1)
          wrapper.unmount()
        })

        it('still holds a quick spin that scrolled the tracker at its edge', () => {
          const wrapper = holder(ref(true), ref(1))
          layout(HEIGHT + 100)
          restAt(0)
          expect(replay(turns(wheel.fast)[0]!)).toBe(0)
          expect(window.scrollY).toBe(100)
          wrapper.unmount()
        })
      })

      describe('two swipes, the first reaching a tall screen’s foot', () => {
        for (let i = 0; i + 1 < double.length; i++)
          for (const share of [1, 0.5])
            it(`moves on once: double swipes ${i} and ${i + 1}, the first reaching the foot ${share === 1 ? 'as it ends' : 'halfway'}`, () => {
              const wrapper = holder()
              const foot = Math.round(reach(double[i]!) * share)
              const tops = layout(HEIGHT + foot)
              restAt(0)
              expect(replay([...double[i]!, ...double[i + 1]!])).toBe(1)
              expect(window.scrollY).toBe(tops[1])
              wrapper.unmount()
            })
      })
    })
  })

  it('swallows the wheel during a sprint and until it is quiet after', () => {
    const wrapper = holder()
    expect(wheeled()).toBe('through')
    scrollToY(600)
    expect(wheeled()).toBe('held')
    coast(SPRINT_MS + 50)
    expect(at_()).toBe(1300)
    expect(wheeled(1)).toBe('held') // the fling's momentum, still arriving
    vi.advanceTimersByTime(WHEEL_MS)
    expect(wheeled()).toBe('through')
    wrapper.unmount()
  })

  it('lets a wheel the other way through at once, during a sprint or after it (K89)', () => {
    const wrapper = holder()
    wheel()
    scrollToY(600) // down to Food
    expect(sprinting()).toBe(true)
    expect(wheeled(-10)).toBe('through') // turned round mid-sprint
    expect(sprinting()).toBe(false) // stopped where it was
    const held = scrollTo.mock.calls.length
    vi.advanceTimersByTime(SPRINT_MS)
    expect(scrollTo.mock.calls.length).toBe(held)
    // Down again: it sprints on to Food, and its momentum is swallowed.
    wheel()
    scrollToY(window.scrollY + 40)
    coast(SPRINT_MS + 50)
    expect(at_()).toBe(1300)
    expect(wheeled(1)).toBe('held')
    // The other way, while the wheel is still busy: not swallowed, but a push from Food's top
    // like any other (K345), which moves back to Exercises' top (K116) once it has gone 0.30 of
    // the window.
    expect(wheeled(-100)).toBe('held')
    expect(wheeled(-100)).toBe('held')
    expect(sprinting()).toBe(false)
    wheel(-100)
    expect(landed()).toBe(0)
    wrapper.unmount()
  })

  it('holds back a wheel with no way to it, as it does the sprint’s own way', () => {
    const wrapper = holder()
    scrollToY(200) // inside Exercises, where either way scrolls
    sprintTo(window.scrollY) // a sprint that goes nowhere: no way to turn back from
    expect(wheeled(0)).toBe('held')
    expect(wheeled(-10)).toBe('through')
    sprintTo(window.scrollY)
    expect(wheeled(10)).toBe('through')
    wrapper.unmount()
  })

  it('holds a finger still while a sprint runs', () => {
    const wrapper = holder()
    const move = () => {
      const event = new Event('touchmove', { cancelable: true })
      window.dispatchEvent(event)
      return event
    }
    expect(move().defaultPrevented).toBe(false)
    wheel()
    scrollToY(600)
    expect(move().defaultPrevented).toBe(true)
    landed()
    expect(move().defaultPrevented).toBe(false)
    wrapper.unmount()
  })

  it('sprints back up to the top of Exercises, at once when motion is reduced', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn<(q: string) => MediaQueryList>(
        (q) => ({ matches: q.includes('reduce') }) as unknown as MediaQueryList,
      ),
    )
    const wrapper = holder()
    scrollToY(1300)
    wheel()
    scrollToY(1100)
    expect(scrollTo).toHaveBeenCalledTimes(1)
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'auto' })
    wrapper.unmount()
  })

  it('settles a resize or rotation on the screen that fills more of the window', () => {
    const wrapper = holder()
    // A scroll down sets a direction; the resize after it clears it.
    scrollToY(100)
    vi.advanceTimersByTime(REST_MS)
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 600 })
    window.dispatchEvent(new Event('resize'))
    vi.advanceTimersByTime(REST_MS)
    expect(landed()).toBe(500)
    wrapper.unmount()
  })

  it('moves to a place in one eased sprint, then calls back', () => {
    const done = vi.fn<() => void>()
    sprintTo(1300, done)
    vi.advanceTimersByTime(SPRINT_MS / 2)
    const halfway = window.scrollY
    expect(halfway).toBeGreaterThan(1300 * 0.75) // eased out: most of the way by half time
    expect(done).not.toHaveBeenCalled()
    expect(landed()).toBe(1300)
    expect(done).toHaveBeenCalledOnce()
  })

  it('does nothing while switched off, and stops a pending sprint when it is', async () => {
    const enabled = ref(true)
    const wrapper = holder(enabled)
    scrollToY(520)
    enabled.value = false
    await nextTick()
    vi.advanceTimersByTime(REST_MS)
    scrollToY(700)
    vi.advanceTimersByTime(REST_MS)
    expect(scrollTo).not.toHaveBeenCalled()
    expect(wheeled()).toBe('browser')
    enabled.value = true
    await nextTick()
    wrapper.unmount()
    scrollToY(650)
    vi.advanceTimersByTime(REST_MS)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  /** The fixed week (K88): `sticky` as on the planner's screens, 80px tall. */
  function band(position = 'sticky'): void {
    const el = document.createElement('div')
    el.dataset.slot = 'week-band'
    el.style.position = position
    el.getBoundingClientRect = () => ({ height: 80 }) as DOMRect
    document.body.prepend(el)
  }

  it('keeps only the wheel’s last 70 steps, and sprints nowhere for a screen it can’t find', () => {
    const wrapper = holder()
    vi.advanceTimersByTime(WHEEL_MS)
    for (let i = 0; i < 80; i++) wheel(1) // far from an end: an ordinary scroll each time
    expect(scrollTo).not.toHaveBeenCalled()
    sprintToScreen('no-such-heading')
    expect(sprinting()).toBe(false)
    wrapper.unmount()
  })

  it('measures the fixed week only where it is fixed (K88)', () => {
    expect(bandHeight()).toBe(0)
    band('static')
    expect(bandHeight()).toBe(0)
    document.body.innerHTML = ''
    band()
    expect(bandHeight()).toBe(80)
  })

  it('measures Edit plan’s sticky bar where the week isn’t fixed (K99)', () => {
    const bar = document.createElement('header')
    bar.dataset.slot = 'bar'
    bar.style.position = 'fixed' // the week's screens: out of sight, over the page
    bar.getBoundingClientRect = () => ({ height: 108 }) as DOMRect
    document.body.prepend(bar)
    expect(bandHeight()).toBe(0)
    bar.style.position = 'sticky'
    band('static')
    expect(bandHeight()).toBe(108)
    document.querySelector<HTMLElement>('[data-slot="week-band"]')!.style.position = 'sticky'
    expect(bandHeight()).toBe(80)
  })

  it('rests each Edit plan screen just under the sticky bar (K99)', () => {
    const bar = document.createElement('header')
    bar.dataset.slot = 'bar'
    bar.style.position = 'sticky'
    bar.getBoundingClientRect = () => ({ height: 100 }) as DOMRect
    document.body.prepend(bar)
    const wrapper = holder()
    wheel()
    scrollToY(300)
    scrollToY(540) // Food's top is 660px down the window: past the bar, a step in
    expect(landed()).toBe(1200) // Food's top meets the bar's foot
    wrapper.unmount()
  })

  it('rests each screen just under the fixed week (K88)', () => {
    band()
    const wrapper = holder()
    wheel()
    scrollToY(300)
    scrollToY(540) // Food's top is 640px down the window: past the band, a step in
    expect(landed()).toBe(1220)
    vi.advanceTimersByTime(WHEEL_MS + 1)
    wheel()
    scrollToY(1180) // back up: Exercises' end comes a step into the screens' part
    // Its top under the week (K116 on every device): 80px above the page's top, which the
    // browser holds at 0.
    expect(landed()).toBe(-80)
    wrapper.unmount()
  })

  it('sprints an arrow’s screen to just under the fixed week (K42, K88)', () => {
    band()
    document
      .querySelectorAll('[data-planner-screen]')[1]!
      .setAttribute('aria-labelledby', 'tracker-diet-heading')
    sprintToScreen('tracker-diet-heading')
    expect(landed()).toBe(1220)
  })

  describe('wrapping round (K92)', () => {
    /**
     * The page as the browser lays it out: Exercises 1300px tall from 0, Food 800px from 1300, so
     * its foot is at 1300 in an 800px window. A wrap's copy goes after Food (down) or before
     * Exercises (up), and the rectangles follow it.
     */
    function layout(): void {
      Object.defineProperty(document.documentElement, 'scrollHeight', {
        configurable: true,
        get: () => 2100 + (document.querySelector('[data-wrap-copy]') ? copyHeight() : 0),
      })
      const [ex, food] = document.querySelectorAll<HTMLElement>('[data-planner-screen]')
      const shift = () => (copyFirst() ? copyHeight() : 0)
      ex!.getBoundingClientRect = () => rect(shift(), 1300)
      food!.getBoundingClientRect = () => rect(1300 + shift(), 800)
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        return rect(copyFirst() ? 0 : 2100, copyHeight())
      })
    }
    function copy(): HTMLElement | null {
      return document.querySelector<HTMLElement>('[data-wrap-copy]')
    }
    function copyFirst(): boolean {
      return copy()?.nextElementSibling?.hasAttribute('data-planner-screen') ?? false
    }
    function copyHeight(): number {
      return copyFirst() ? 800 : 1300
    }
    function rect(top: number, height: number): DOMRect {
      return { top: top - window.scrollY, bottom: top + height - window.scrollY, height } as DOMRect
    }
    function at(y: number): void {
      Object.defineProperty(window, 'scrollY', { configurable: true, value: y })
    }
    function touch(type: string, y: number): void {
      const event = new Event(type) as Event & Record<string, unknown>
      const list = [{ clientY: y }]
      Object.assign(event, type === 'touchstart' ? { touches: list } : { changedTouches: list })
      window.dispatchEvent(event)
    }
    /** A trackpad's push past an end, 40px steps 16ms apart: 240px, 0.30 of the window (K345). */
    function pushOn(way: 1 | -1): void {
      for (let i = 0; i < 6; i++) {
        vi.advanceTimersByTime(16)
        wheel(way * 40)
      }
    }

    beforeEach(() => {
      document.querySelectorAll('[data-planner-screen]')[0]!.setAttribute('id', 'ex')
      layout()
    })
    afterEach(() => {
      vi.restoreAllMocks()
      Reflect.deleteProperty(document.documentElement, 'scrollHeight')
    })

    it('knows the page’s ends', () => {
      at(0)
      expect(pageEnd()).toBe(-1)
      at(600)
      expect(pageEnd()).toBe(0)
      at(1300)
      expect(pageEnd()).toBe(1)
      Object.defineProperty(document.documentElement, 'scrollHeight', {
        configurable: true,
        value: 800,
      })
      expect(pageEnd()).toBe(0) // a page that doesn't scroll has no ends
    })

    it('brings the first screen up from below a copy, then rests on the real one', () => {
      at(1300)
      const done = vi.fn<() => void>()
      expect(wrapAround(1, done)).toBe(true)
      const c = copy()!
      expect(c.previousElementSibling?.hasAttribute('data-planner-screen')).toBe(true)
      expect(c.hasAttribute('data-planner-screen')).toBe(false)
      expect(c.getAttribute('aria-hidden')).toBe('true')
      expect(c.inert).toBe(true)
      expect(c.querySelector('[id]') ?? c.id).toBeFalsy()
      vi.advanceTimersByTime(SPRINT_MS / 2)
      expect(window.scrollY).toBeGreaterThan(1300) // moving onto the copy
      expect(landed()).toBe(0)
      expect(copy()).toBeNull()
      expect(done).toHaveBeenCalledOnce()
    })

    it('brings the last screen down from above, without the page jumping first', () => {
      at(0)
      wrapAround(-1)
      expect(copyFirst()).toBe(true)
      expect(scrollTo.mock.calls[0]?.[0].top).toBe(800) // follows the copy: nothing moves
      expect(landed()).toBe(1300)
      expect(copy()).toBeNull()
    })

    it('leaves no copy when another sprint takes a wrap’s place, down or up', () => {
      at(1300)
      wrapAround(1)
      vi.advanceTimersByTime(SPRINT_MS / 2)
      sprintTo(100)
      expect(landed()).toBe(100)
      expect(copy()).toBeNull()

      // Up: the copy stands over the page and pushes it down, so the page follows as it goes.
      at(0)
      wrapAround(-1)
      vi.advanceTimersByTime(SPRINT_MS / 2)
      expect(copyFirst()).toBe(true)
      sprintTo(1000) // with the copy's 800px over it, 200px down the page
      expect(landed()).toBe(200)
      expect(copy()).toBeNull()
    })

    it('can be turned round again once another sprint has taken a wrap’s place', () => {
      const wrapper = holder()
      at(1300)
      wrapAround(1)
      vi.advanceTimersByTime(SPRINT_MS / 2)
      sprintTo(window.scrollY + 100) // on down
      expect(sprinting()).toBe(true)
      wheel(-10)
      expect(sprinting()).toBe(false)
      wrapper.unmount()
    })

    it('needs two screens, and leaves no copy when stopped', () => {
      document.querySelectorAll('[data-planner-screen]')[1]!.remove()
      expect(wrapAround(1)).toBe(false)
      screens()
      layout()
      at(1300)
      wrapAround(1)
      stopSprint()
      expect(copy()).toBeNull()
    })

    it('wraps once a new wheel gesture at the foot has pushed 0.30 of the window on, and can’t be turned round (K345)', () => {
      const wrapper = holder()
      at(1300)
      const first = wheel(10)
      expect(first.defaultPrevented).toBe(true)
      for (const d of [40, 80, 100]) wheel(d)
      expect(copy()).toBeNull() // 230px: not yet a push
      wheel(10) // 240px of the 800px window
      expect(copy()).not.toBeNull()
      expect(wheeled(-10)).toBe('held') // a wrap runs to its end
      expect(landed()).toBe(0)
      wrapper.unmount()
    })

    it('takes a wheel turned round as a wrap lands as a push back, which wraps back once big enough (K89, K345)', () => {
      const wrapper = holder()
      at(1300)
      pushOn(1)
      coast(SPRINT_MS + 50, 30)
      expect(at_()).toBe(0)
      expect(wheeled(1)).toBe('held') // the wrap's own momentum, still swallowed
      // Turned round at the top: not swallowed, a push up from Exercises' top like any other.
      expect(wheeled(-120)).toBe('held')
      wheel(-120)
      expect(landed()).toBe(1300)
      wrapper.unmount()
    })

    it('moves one screen a gesture: the rest of it is swallowed, however it runs (K94)', () => {
      const wrapper = holder()
      at(1300)
      pushOn(1)
      coast(SPRINT_MS + 50, 30)
      expect(at_()).toBe(0) // wrapped to the top
      // The same gesture's momentum going on, however long: swallowed, no second screen.
      for (const d of [2, 2, 1, 1, 1, 1]) expect(wheeled(d)).toBe('held')
      expect(copy()).toBeNull()
      expect(sprinting()).toBe(false)
      wrapper.unmount()
    })

    it('takes a new gesture after the wheel was still as the next push (K94)', () => {
      const wrapper = holder()
      at(1300)
      // Three clicks of a mouse wheel: a push past the end (K345, K420).
      for (let i = 0; i < 2; i++) {
        vi.advanceTimersByTime(200)
        wheel(100)
      }
      expect(scrollTo).not.toHaveBeenCalled()
      vi.advanceTimersByTime(200)
      wheel(100)
      expect(landed()).toBe(0) // the wheel was still while it ran
      // A new notch: let through, and the page is not at the edge it goes past, so it scrolls.
      expect(wheeled(100)).toBe('through')
      expect(copy()).toBeNull()
      wrapper.unmount()
    })

    it('lets a push made mid-sprint go, and moves on only after (K96)', () => {
      const wrapper = holder()
      at(0)
      wheel()
      scrollToY(600) // down to Food
      expect(sprinting()).toBe(true)
      vi.advanceTimersByTime(100)
      expect(wheeled(40)).toBe('held') // a click mid-sprint: swallowed
      expect(landed()).toBe(1300) // Food, and no further
      expect(copy()).toBeNull()
      wrapper.unmount()
    })

    it('counts a push that began mid-sprint once it has landed, as it goes on (K96)', () => {
      const wrapper = holder()
      at(1300)
      pushOn(1)
      coast(SPRINT_MS - 100, 40) // momentum while the wrap runs
      for (const d of [2, 8, 14]) wheel(d) // a new swipe starting before it lands
      vi.advanceTimersByTime(150)
      expect(sprinting()).toBe(false)
      expect(wheeled(20)).toBe('through') // still growing, now landed: a new push
      wrapper.unmount()
    })

    it('lets a new swipe through inside the last one’s momentum once the sprint has landed (K95)', () => {
      const wrapper = holder()
      at(1300)
      pushOn(1)
      coast(SPRINT_MS + 50, 40)
      expect(at_()).toBe(0)
      // The coasting cut off by a new swipe: steps drop, then build, two steps running past the
      // slowest by a pixel a millisecond (SwipeWatch).
      for (const d of [2, 1, 8, 14, 20]) expect(wheeled(d)).toBe('held')
      expect(wheeled(24)).toBe('through') // a new push
      wrapper.unmount()
    })

    it('counts a wheel’s clicks in lines, and wraps up from the top at the second (K436)', () => {
      const wrapper = holder()
      at(0)
      const line = () =>
        window.dispatchEvent(
          new WheelEvent('wheel', { deltaY: -3, deltaMode: 1, cancelable: true }),
        )
      vi.advanceTimersByTime(200)
      line()
      expect(scrollTo).not.toHaveBeenCalled()
      vi.advanceTimersByTime(200)
      line()
      expect(landed()).toBe(1300)
      wrapper.unmount()
    })

    it('never wraps on momentum that reaches the foot mid-gesture, or a gesture the other way', () => {
      const wrapper = holder()
      at(1000)
      wheel(40) // the gesture starts above the foot
      at(1300)
      // It reached Food's foot, the page's end, mid-gesture: held there, however long it runs.
      expect(wheeled(40)).toBe('held')
      for (let i = 0; i < 20; i++) {
        vi.advanceTimersByTime(16)
        expect(wheeled(40)).toBe('held')
      }
      expect(copy()).toBeNull()
      vi.advanceTimersByTime(WHEEL_MS)
      expect(wheeled(-40)).toBe('held') // up from Food's top, which fits: a push, not yet enough
      wheel(0)
      expect(copy()).toBeNull()
      wrapper.unmount()
    })

    it('wraps on a swipe past an end, and scrolls as usual otherwise', () => {
      const wrapper = holder()
      at(1300)
      touch('touchstart', 500)
      touch('touchend', 480) // under a step
      expect(copy()).toBeNull()
      touch('touchstart', 500)
      touch('touchend', 400)
      expect(landed()).toBe(0)
      vi.advanceTimersByTime(WHEEL_MS)
      at(0)
      touch('touchstart', 400)
      touch('touchend', 500)
      expect(landed()).toBe(1300)
      wrapper.unmount()
    })
  })
})

describe('the page easing after Edit plan opens or closes (K210)', () => {
  afterEach(() => document.querySelector('main')?.remove())

  it('counts only while the page’s own animation runs, so the sprint waits for it', () => {
    expect(pageEasing()).toBe(false)
    const main = document.createElement('main')
    document.body.append(main)
    let state: AnimationPlayState = 'running'
    main.getAnimations = () => [{ playState: state } as Animation]
    expect(pageEasing()).toBe(true)
    state = 'finished'
    expect(pageEasing()).toBe(false)
  })
})

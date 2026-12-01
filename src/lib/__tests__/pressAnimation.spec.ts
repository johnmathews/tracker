import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  PRESS_ANIMATIONS,
  PRESS_ANIMATION_CHOICES,
  PRESS_ANIMATION_NAMES,
  animationPen,
  effectivePressAnimation,
  isPressAnimation,
  nextPressAnimation,
  pickAnimation,
  playPressAnimation,
} from '@/lib/pressAnimation'

describe('press animation choices (K204, K205)', () => {
  it('offers the nine, then Random and None, each with its name', () => {
    expect(PRESS_ANIMATIONS).toEqual([
      'pop',
      'wiggle',
      'stardust',
      'explosion',
      'fireworks',
      'whirlpool',
      'stamp',
      'splat',
      'ripple',
    ])
    expect(PRESS_ANIMATION_CHOICES.slice(-2)).toEqual(['random', 'none'])
    expect(PRESS_ANIMATION_CHOICES.map((c) => PRESS_ANIMATION_NAMES[c])).toEqual([
      'Pop',
      'Wiggle',
      'Stardust',
      'Explosion',
      'Fireworks',
      'Whirlpool',
      'Stamp',
      'Splat',
      'Ripple',
      'Random',
      'None',
    ])
  })

  it('knows its own choices and nothing else', () => {
    expect(isPressAnimation('fireworks')).toBe(true)
    expect(isPressAnimation('none')).toBe(true)
    expect(isPressAnimation('confetti')).toBe(false)
    expect(isPressAnimation(undefined)).toBe(false)
  })

  it('plays Pop unpicked, None under reduced motion, and a pick whatever the device asks', () => {
    expect(effectivePressAnimation(null, false)).toBe('pop')
    expect(effectivePressAnimation(null, true)).toBe('none')
    expect(effectivePressAnimation('splat', true)).toBe('splat')
    expect(effectivePressAnimation('none', false)).toBe('none')
  })
})

describe('when a press plays (K204)', () => {
  it('plays on one more set, in yellow below the sets and green at or past them', () => {
    expect(animationPen({ mark: null, count: 0 }, { mark: 'partial-solid', count: 1 }, 3)).toBe(
      'partial',
    )
    expect(
      animationPen({ mark: 'partial-solid', count: 2 }, { mark: 'great-solid', count: 3 }, 3),
    ).toBe('great')
    expect(
      animationPen({ mark: 'great-solid', count: 3 }, { mark: 'great-solid', count: 4 }, 3),
    ).toBe('great')
  })

  it('plays nothing when the count stays or falls: 20 sets, a step back, an empty', () => {
    expect(
      animationPen({ mark: 'great-solid', count: 20 }, { mark: 'great-solid', count: 20 }, 3),
    ).toBeNull()
    expect(
      animationPen({ mark: 'great-solid', count: 3 }, { mark: 'partial-solid', count: 2 }, 3),
    ).toBeNull()
    expect(animationPen({ mark: 'great-solid', count: 3 }, { mark: null, count: 0 }, 3)).toBeNull()
  })

  it('on a day without sets, plays only when a press lands on great', () => {
    expect(animationPen({ mark: null, count: 0 }, { mark: 'great', count: 0 }, 0)).toBe('great')
    expect(animationPen({ mark: 'missed', count: 0 }, { mark: 'great-hatch', count: 0 }, 0)).toBe(
      'great',
    )
    expect(animationPen({ mark: 'great', count: 0 }, { mark: 'partial', count: 0 }, 0)).toBeNull()
    expect(animationPen({ mark: 'partial', count: 0 }, { mark: 'missed', count: 0 }, 0)).toBeNull()
    expect(animationPen({ mark: 'missed-hatch', count: 0 }, { mark: null, count: 0 }, 0)).toBeNull()
    expect(animationPen({ mark: 'great', count: 0 }, { mark: 'great', count: 0 }, 0)).toBeNull()
  })
})

describe('picking one', () => {
  it('plays the choice itself, and nothing for None', () => {
    expect(pickAnimation('wiggle', null)).toBe('wiggle')
    expect(pickAnimation('none', 'pop')).toBeNull()
  })

  it('picks Random from the nine, never the last one again', () => {
    expect(pickAnimation('random', null, () => 0)).toBe('pop')
    expect(pickAnimation('random', 'pop', () => 0)).toBe('wiggle')
    expect(pickAnimation('random', 'ripple', () => 0.9999)).toBe('splat')
    for (let i = 0; i < 50; i++) {
      const last = PRESS_ANIMATIONS[i % 9]!
      expect(pickAnimation('random', last)).not.toBe(last)
    }
  })

  it('remembers the last one across boxes, so Random never repeats press to press', () => {
    expect(nextPressAnimation('pop')).toBe('pop')
    expect(nextPressAnimation('random', () => 0)).toBe('wiggle')
    expect(nextPressAnimation('random', () => 0)).toBe('pop')
    expect(nextPressAnimation('none')).toBeNull()
    expect(nextPressAnimation('random', () => 0)).toBe('wiggle')
  })
})

describe('playing one', () => {
  let host: HTMLButtonElement
  const calls: {
    el: Element
    frames: Keyframe[]
    options: KeyframeAnimationOptions
    animation: { onfinish: (() => void) | null }
  }[] = []

  beforeEach(() => {
    vi.useFakeTimers()
    calls.length = 0
    Element.prototype.animate = function (
      this: Element,
      frames: Keyframe[] | PropertyIndexedKeyframes | null,
      options?: number | KeyframeAnimationOptions,
    ) {
      const animation = { onfinish: null }
      calls.push({
        el: this,
        frames: frames as Keyframe[],
        options: options as KeyframeAnimationOptions,
        animation,
      })
      return animation as unknown as Animation
    }
    host = document.createElement('button')
    host.innerHTML = '<svg viewBox="0 0 36 36"></svg>'
    document.body.append(host)
  })

  afterEach(() => {
    vi.useRealTimers()
    delete (Element.prototype as { animate?: unknown }).animate
    host.remove()
  })

  const layer = () => host.querySelector<HTMLElement>('[data-slot="press-animation"]')

  it('does nothing where the Web Animations API is missing', () => {
    delete (Element.prototype as { animate?: unknown }).animate
    playPressAnimation(host, 'explosion', 'great')
    expect(layer()).toBeNull()
  })

  it.each(['pop', 'wiggle', 'stamp'] as const)(
    '%s moves the drawing alone, with no layer',
    (kind) => {
      playPressAnimation(host, kind, 'great')
      expect(layer()).toBeNull()
      expect(calls).toHaveLength(1)
      expect(calls[0]!.el).toBe(host.querySelector('svg'))
      expect(calls[0]!.options.duration).toBeLessThan(1300)
    },
  )

  it.each([
    ['stardust', 'star', 9],
    ['explosion', 'streak', 8],
    ['whirlpool', 'dot', 10],
    ['splat', 'blot', 6],
    ['ripple', 'ring', 2],
  ] as const)(
    '%s draws its particles in the pen, in a layer that ignores the pointer and goes',
    (kind, fx, n) => {
      playPressAnimation(host, kind, 'partial')
      const l = layer()!
      expect(l.getAttribute('aria-hidden')).toBe('true')
      expect(l.style.color).toBe('var(--pen-partial)')
      expect(l.querySelectorAll(`[data-fx="${fx}"]`)).toHaveLength(n)
      vi.advanceTimersByTime(1400)
      expect(layer()).toBeNull()
    },
  )

  it('fireworks: two sparks climb, each bursts into twelve, the spark goes when it lands', () => {
    playPressAnimation(host, 'fireworks', 'great')
    const l = layer()!
    expect(l.style.color).toBe('var(--pen)')
    expect(l.querySelectorAll('[data-fx="dot"]')).toHaveLength(2 + 24)
    const sparks = calls.filter((c) => c.options.duration === 320)
    expect(sparks).toHaveLength(2)
    const spark = sparks[0]!
    expect(spark.el.isConnected).toBe(true)
    spark.animation.onfinish?.()
    expect(spark.el.isConnected).toBe(false)
    vi.advanceTimersByTime(1400)
    expect(layer()).toBeNull()
  })

  it('explosion and whirlpool move the drawing as well as the particles', () => {
    playPressAnimation(host, 'explosion', 'great')
    playPressAnimation(host, 'whirlpool', 'great')
    const svg = host.querySelector('svg')
    expect(calls.filter((c) => c.el === svg)).toHaveLength(2)
  })
})

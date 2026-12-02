/**
 * The press animation (K204, K205): a short animation a DayMark plays when a press adds a set.
 * The choice is the device's, in Settings, Appearance; every animation draws only in the box's
 * pen after the press, in a layer over the box that never takes the pointer.
 */

/** The animations, in Settings' order (mockup 261201-press-animation). */
export const PRESS_ANIMATIONS = [
  'pop',
  'wiggle',
  'stardust',
  'explosion',
  'fireworks',
  'whirlpool',
  'stamp',
  'splat',
  'ripple',
] as const
export type PressAnimationKind = (typeof PRESS_ANIMATIONS)[number]

/** What Settings offers: an animation, Random (one per press) or None. */
export const PRESS_ANIMATION_CHOICES = [...PRESS_ANIMATIONS, 'random', 'none'] as const
export type PressAnimation = (typeof PRESS_ANIMATION_CHOICES)[number]

/** Settings' names for the choices. */
export const PRESS_ANIMATION_NAMES: Record<PressAnimation, string> = {
  pop: 'Pop',
  wiggle: 'Wiggle',
  stardust: 'Stardust',
  explosion: 'Explosion',
  fireworks: 'Fireworks',
  whirlpool: 'Whirlpool',
  stamp: 'Stamp',
  splat: 'Splat',
  ripple: 'Ripple',
  random: 'Random',
  none: 'None',
}

export function isPressAnimation(value: unknown): value is PressAnimation {
  return (PRESS_ANIMATION_CHOICES as readonly unknown[]).includes(value)
}

/**
 * What plays on this device (K205): the person's pick if they made one, whatever the device asks;
 * otherwise Pop, or None when the device asks for reduced motion.
 */
export function effectivePressAnimation(
  picked: PressAnimation | null,
  reducedMotion: boolean,
): PressAnimation {
  if (picked) return picked
  return reducedMotion ? 'none' : 'pop'
}

/** The pen a press leaves a box in: the one the animation draws in. */
export type AnimationPen = 'great' | 'partial'

/** A box's state either side of a press, as DayMark sees it. */
export interface BoxState {
  /** The day's mark, or null when empty ("great", "partial-hatch", …). */
  mark: string | null
  /** The counted sets (K198); 0 when the item does not count sets. */
  count: number
}

/**
 * Whether a press that went from `before` to `after` plays the animation, and in which pen
 * (K204): one more set on a counted day; on a day without sets, a press that lands on great. A
 * step back, an empty, a change that changed nothing, and a partial or missed step play nothing.
 * `sets` is the item's sets, which a counted day's pen is read against.
 */
export function animationPen(before: BoxState, after: BoxState, sets: number): AnimationPen | null {
  if (after.count > 0 || before.count > 0) {
    if (after.count <= before.count) return null
    return after.count >= sets ? 'great' : 'partial'
  }
  if (!after.mark || after.mark === before.mark) return null
  return after.mark.split('-')[0] === 'great' ? 'great' : null
}

/**
 * Random's deck (K208): the nine in a shuffled order (Fisher-Yates, by `rand`, 0 ≤ r < 1), dealt
 * one a press, so every nine presses play all nine. A new deck never starts with `last`, the one
 * dealt before it.
 */
export function shuffledDeck(
  last: PressAnimationKind | null,
  rand: () => number = Math.random,
): PressAnimationKind[] {
  const deck: PressAnimationKind[] = [...PRESS_ANIMATIONS]
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rand() * (i + 1)))
    ;[deck[i], deck[j]] = [deck[j]!, deck[i]!]
  }
  if (deck[0] === last) [deck[0], deck[deck.length - 1]] = [deck[deck.length - 1]!, deck[0]!]
  return deck
}

let deck: PressAnimationKind[] = []
let lastPlayed: PressAnimationKind | null = null

/**
 * The animation the next press on any box plays (K204, K208): the choice itself, nothing for None,
 * or for Random the next from its deck. Never the one played just before, even when a pick played
 * in between (the Settings sample): that one goes to the back of the deck.
 */
export function nextPressAnimation(
  choice: PressAnimation,
  rand: () => number = Math.random,
): PressAnimationKind | null {
  if (choice === 'none') return null
  if (choice !== 'random') return (lastPlayed = choice)
  // A deck down to the one just played by a pick starts afresh, so it never plays again next.
  if (!deck.length || (deck.length === 1 && deck[0] === lastPlayed)) {
    deck = shuffledDeck(lastPlayed, rand)
  }
  if (deck[0] === lastPlayed) deck.push(deck.shift()!)
  return (lastPlayed = deck.shift()!)
}

/** Starts Random afresh: a new deck and nothing played. For tests. */
export function resetRandomDeck(): void {
  deck = []
  lastPlayed = null
}

// ---------------------------------------------------------------------------------------------
// Playing one. Particles are small spans in currentColor inside a zero-size layer at the box's
// centre, moved with the Web Animations API and removed when done. The drawing itself (the SVG)
// is animated for the ones that move the mark. Where `animate` is missing (jsdom, very old
// browsers) nothing plays.

const PEN_COLOUR: Record<AnimationPen, string> = {
  great: 'var(--pen)',
  partial: 'var(--pen-partial)',
}

function rnd(a: number, b: number): number {
  return a + Math.random() * (b - a)
}

interface Stage {
  /** The drawing, for the animations that move the mark. */
  art: Element | null
  /** Makes a particle in the layer, `size` px across, with extra classes. */
  dot: (size: number, kind?: 'star' | 'streak' | 'blot' | 'ring' | 'wave') => HTMLElement
  /** Removes the layer after `ms`. */
  done: (ms: number) => void
}

function stage(host: HTMLElement, pen: AnimationPen): Stage {
  let layer: HTMLElement | null = null
  const ensure = (): HTMLElement => {
    if (layer) return layer
    layer = document.createElement('span')
    layer.dataset.slot = 'press-animation'
    layer.setAttribute('aria-hidden', 'true')
    layer.style.color = PEN_COLOUR[pen]
    host.append(layer)
    return layer
  }
  return {
    art: host.querySelector('svg'),
    dot(size, kind) {
      const d = document.createElement('span')
      d.dataset.fx = kind ?? 'dot'
      d.style.width = d.style.height = `${size}px`
      d.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`
      ensure().append(d)
      return d
    },
    done(ms) {
      const l = layer
      if (l) setTimeout(() => l.remove(), ms + 60)
    },
  }
}

type Player = (s: Stage) => void

const PLAYERS: Record<PressAnimationKind, Player> = {
  pop({ art }) {
    art?.animate(
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1.16)', offset: 0.4 },
        { transform: 'scale(1)' },
      ],
      { duration: 220, easing: 'ease-out' },
    )
  },
  wiggle({ art }) {
    art?.animate(
      [0, -9, 8, -6, 4, -2, 0].map((a) => ({ transform: `rotate(${a}deg)` })),
      { duration: 420, easing: 'ease-in-out' },
    )
  },
  stardust({ dot, done }) {
    for (let i = 0; i < 9; i++) {
      const s = dot(rnd(5, 9), 'star')
      const x = rnd(-24, 24)
      const y = rnd(-10, 22)
      s.animate(
        [
          { transform: `translate(${x}px, ${y}px) scale(0) rotate(0deg)`, opacity: 0 },
          {
            transform: `translate(${x * 1.1}px, ${y - 14}px) scale(1) rotate(45deg)`,
            opacity: 1,
            offset: 0.3,
          },
          {
            transform: `translate(${x * 1.25}px, ${y - 38}px) scale(0.3) rotate(120deg)`,
            opacity: 0,
          },
        ],
        { duration: rnd(650, 950), delay: i * 35, easing: 'ease-out', fill: 'backwards' },
      )
    }
    done(950 + 9 * 35)
  },
  explosion({ art, dot, done }) {
    art?.animate(
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1.1)', offset: 0.25 },
        { transform: 'scale(1)' },
      ],
      { duration: 260, easing: 'ease-out' },
    )
    const n = 16
    for (let i = 0; i < n; i++) {
      const deg = (i / n) * 360 + rnd(-8, 8)
      const streak = i % 2 === 0
      const p = dot(streak ? 3 : rnd(4, 6), streak ? 'streak' : undefined)
      if (streak) {
        p.style.width = '10px'
        p.style.margin = '-1.5px 0 0 -5px'
      }
      p.animate(
        [
          { transform: `rotate(${deg}deg) translateX(14px) scale(1)`, opacity: 1 },
          { transform: `rotate(${deg}deg) translateX(${rnd(40, 64)}px) scale(0.4)`, opacity: 0 },
        ],
        { duration: rnd(420, 560), easing: 'cubic-bezier(.15,.8,.3,1)' },
      )
    }
    done(560)
  },
  fireworks({ dot, done }) {
    const burst = (x: number, top: number, delay: number, size: number): void => {
      const spark = dot(4)
      spark.animate(
        [
          { transform: 'translate(0px, 10px)', opacity: 0 },
          { transform: 'translate(0px, 0px)', opacity: 1, offset: 0.15 },
          { transform: `translate(${x}px, ${top}px)`, opacity: 1 },
        ],
        { duration: 320, delay, easing: 'ease-out', fill: 'both' },
      ).onfinish = () => spark.remove()
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        const ex = x + Math.cos(a) * size
        const ey = top + Math.sin(a) * size
        dot(3.5).animate(
          [
            { transform: `translate(${x}px, ${top}px)`, opacity: 0 },
            { transform: `translate(${x}px, ${top}px)`, opacity: 1, offset: 0.01 },
            { transform: `translate(${ex}px, ${ey}px)`, opacity: 1, offset: 0.55 },
            { transform: `translate(${ex}px, ${ey + 12}px) scale(0.5)`, opacity: 0 },
          ],
          {
            duration: 700,
            delay: delay + 320,
            easing: 'cubic-bezier(.2,.7,.4,1)',
            fill: 'backwards',
          },
        )
      }
    }
    burst(-8, -58, 0, 22)
    burst(18, -42, 220, 14)
    done(220 + 320 + 700)
  },
  whirlpool({ art, dot, done }) {
    const n = 10
    const steps = 10
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2
      const frames: Keyframe[] = []
      for (let k = 0; k <= steps; k++) {
        const t = k / steps
        const r = 52 * (1 - t) + 4 * t
        const a = a0 + t * Math.PI * 1.6
        frames.push({
          transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px) scale(${1 - 0.6 * t})`,
          opacity: t < 0.1 ? t * 10 : 1 - Math.max(0, t - 0.75) * 4,
        })
      }
      dot(4.5).animate(frames, { duration: 600, easing: 'ease-in' })
    }
    art?.animate(
      [
        { transform: 'rotate(-40deg) scale(0.86)' },
        { transform: 'rotate(-40deg) scale(0.86)', offset: 0.55 },
        { transform: 'rotate(0deg) scale(1)' },
      ],
      { duration: 820, easing: 'cubic-bezier(.2,.8,.3,1.2)' },
    )
    done(620)
  },
  stamp({ art }) {
    art?.animate(
      [
        { transform: 'scale(1.35)', opacity: 0.25 },
        { transform: 'scale(0.92)', opacity: 1, offset: 0.55 },
        { transform: 'scale(1.03)', offset: 0.8 },
        { transform: 'scale(1)' },
      ],
      { duration: 280, easing: 'ease-in' },
    )
  },
  splat({ art, dot, done }) {
    for (let i = 0; i < 6; i++) {
      const a = rnd(0, Math.PI * 2)
      const r = rnd(32, 42)
      const b = dot(rnd(5, 10), 'blot')
      b.style.borderRadius = [0, 1, 2, 3].map(() => `${rnd(35, 65).toFixed(0)}%`).join(' ')
      const x = Math.cos(a) * r
      const y = Math.sin(a) * r
      b.animate(
        [
          { transform: `translate(${x * 0.6}px, ${y * 0.6}px) scale(0.2)`, opacity: 1 },
          { transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 1, offset: 0.2 },
          { transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 1, offset: 0.6 },
          { transform: `translate(${x}px, ${y}px) scale(0.9)`, opacity: 0 },
        ],
        { duration: 640, easing: 'ease-out' },
      )
    }
    art?.animate(
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1.08)', offset: 0.2 },
        { transform: 'scale(1)' },
      ],
      { duration: 200 },
    )
    done(640)
  },
  // K209 (mockup 261202-ripple-and-edit-bar, C): a soft wave of ink swells out of the box, then
  // two 4px rings follow it.
  ripple({ dot, done }) {
    dot(60, 'wave').animate(
      [
        { transform: 'scale(0.9)', opacity: 0.45 },
        { transform: 'scale(1.6)', opacity: 0 },
      ],
      // Held at its last frame (faded out) until the layer goes, not back to a solid square.
      { duration: 520, easing: 'ease-out', fill: 'forwards' },
    )
    for (const [delay, to] of [
      [160, 1.85],
      [300, 1.55],
    ] as const) {
      const ring = dot(60, 'ring')
      ring.style.borderWidth = '4px'
      ring.animate(
        [
          { transform: 'scale(0.95)', opacity: 1 },
          { transform: `scale(${to})`, opacity: 0 },
        ],
        { duration: 620, delay, easing: 'ease-out', fill: 'both' },
      )
    }
    done(300 + 620)
  },
}

/**
 * Plays `kind` on `host` (a DayMark's button: its SVG is the drawing) in `pen`. Does nothing where
 * the Web Animations API is missing.
 */
export function playPressAnimation(
  host: HTMLElement,
  kind: PressAnimationKind,
  pen: AnimationPen,
): void {
  if (typeof host.animate !== 'function') return
  PLAYERS[kind](stage(host, pen))
}

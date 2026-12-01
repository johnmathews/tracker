# Press animation

> Purpose: how the press animation (K204, K205) was decided and built, and what was learnt on the way.

## 1. The request

John asked for a subtle animation when a press adds a rep, chosen in Settings, Appearance, with
Random and None, and named six: Pop, Stardust, Explosion, Fireworks, Whirlpool, Wiggle.

## 2. The mockup

`brand/design-system/mockups/261201-press-animation` is a live prototype: a box per animation, the
week with the real presses (K201), and two Settings layouts. Three more were suggested in the
notebook's own terms (Stamp, Splat, Ripple). John kept all nine, picked Settings B (short rows in
two columns, one box to try), Pop as the default, and "as in the mockup" for when it plays.

The first round showed John nothing moving. His Chrome reports `prefers-reduced-motion: reduce`
(checked on the artifact page), and the page honoured it. The fix on the page was a "Play them
anyway" button. In the app, it became a decision of its own (K205): unpicked, the default is None
under reduced motion; an animation the person picks plays regardless.

## 3. The system rule it changes

The system said "Nothing celebrates" and listed confetti as an anti-goal. K204 amends both:
the box may answer a press, in its own pen only (no rainbow, no red), under 1.3s, in a layer that
never takes the pointer. Foundations, the README, the DayMark, RadioCard and SettingsPage cards and
`docs/brand.md` say so.

## 4. Build notes

- `src/lib/pressAnimation.ts` holds the nine players (Web Animations API, particles as spans in
  `currentColor`), when a press plays (`animationPen`) and Random's pick, which never repeats.
- DayMark reads its state, emits `toggle`, then waits a tick and compares. The first version read
  the state after awaiting `nextTick` but called it before the emit, so the tick resolved before the
  store's update was queued and nothing ever played. The unit test that applied the change after
  the press passed for the same reason; it now applies it in the toggle handler, as the store does.
- The reduced-motion query lives in App (`useMediaQuery`), not the store: a listener added in the
  store outlived the app, which the theme test's listener count caught.
- RadioCard gained `columns`: short rows in a grid, two to a row folded.

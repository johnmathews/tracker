# Press animation

**Question:** a small animation when a press adds a set, on top of the count going up. 1. Which
animations the app offers. 2. How Settings, Appearance offers them, with Random and None. The box,
the pens, the count, the presses (K201) and the week grid stay as they are.

**Status:** decided: all nine, Settings B, default Pop, plays as shown, reduced motion "off unless picked" (K204, K205).

**Link:** https://claude.ai/artifact/3PaTfKXSkeiPxooumTqhts

## Context

The design system says "Nothing celebrates" (foundations, Focus and motion) and lists confetti
among its anti-goals (README). This changes that rule. Every option keeps it calm: an animation
draws only in the box's own pen (green, or yellow before the goal), lasts under a second, never
takes the pointer, and plays nothing under `prefers-reduced-motion`.

## Options

### 1. The animations (live: press each box)

John's six:

- **Pop:** the mark swells to 116% and settles, 220ms.
- **Wiggle:** the box turns −9°, 8°, −6°, 4°, −2°, 420ms.
- **Stardust:** nine tiny four-point stars rise about 40px and fade, about 1s.
- **Explosion:** sixteen dots and streaks burst 40–64px out; the mark jolts to 110%, 560ms.
- **Fireworks:** two sparks climb above the box and burst into rings that drift down, about 1.2s.
- **Whirlpool:** ten dots spiral in from 52px and vanish into the box; the mark turns in after
  them, 820ms.

Three more, drawn from the notebook (suggested):

- **Stamp:** the mark lands like a rubber stamp, big and light, then down with a bounce, 280ms.
- **Splat:** six marker blots flick just past the box and dry away, 640ms.
- **Ripple:** two rings in the pen grow out of the box and fade, 700ms.

When it plays: a press that adds a set; on a day without sets, a press that lands on done
(green). A long press, a triple press, or a yellow or red step plays nothing. Random picks a
different animation from the last at each press.

### 2. Settings, Appearance

A new setting, "Press animation", between Marks and Theme; the device's choice, like Marks (K20).

- **A. A row each, with a box that plays** (RadioCard with a picture). Picking a row plays it in
  its own box. (Recommended: matches Marks above it, and each choice shows itself.)
- **B. Short rows in two columns, one box to try.** Half the height; one shared box under the list
  plays the chosen animation.

## Decision

John, 2026-12-01: "All nine (Recommended)", "B. Two columns, one box", "Pop (Recommended)", "As in
the mockup (Recommended)", and for reduced motion "Off unless picked (Recommended)". Recorded as
K204 (the animations and when they play) and K205 (the setting, its default and reduced motion) in
[decisions.md](../../../../docs/decisions.md).

## Rounds

- **1, 2026-12-01:** the nine animations live, the week with the real presses, and Settings A
  and B.
- **2, 2026-12-01:** John saw no animation: his Chrome reports `prefers-reduced-motion: reduce`,
  so the page played nothing, as built. Added "Play them anyway on this page" under the note.
  John picked Settings B ("B. Two columns, one box"), the default Pop ("Pop (Recommended)") and
  when it plays ("As in the mockup (Recommended)"). Option A left the page.
- **3, 2026-12-01:** John kept all nine and chose "Off unless picked" for reduced motion. Decided.

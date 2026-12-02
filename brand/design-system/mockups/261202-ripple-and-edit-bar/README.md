# A thicker ripple, and the Edit plan bar easing in

**Question:** 1. How Ripple looks: thicker and more ripply than now. 2. How the bar comes in when
Edit plan opens and goes when it closes, and its fade under reduced motion. The other animations,
the presses, the bar's contents and Edit plan itself stay as they are.

**Status:** decided: ripple C; bar A, slower (300ms in, 200ms out) (K209, K210).

**Link:** https://claude.ai/artifact/SEVLiqVp1xFKVvnvSGiZTi

## Options

### 1. Ripple (press a box, or Play all; every option under 1.3s, in the box's pen)

- **Now:** two 2.5px rings in the box's shape, 560ms, the second 140ms later. For comparison.
- **A. Three thick rings:** three 5px rings in the box's shape, 120ms apart, each spreading less
  far than the last; about 0.9s.
- **B. Water rings:** four round rings, 110ms apart, each 7px thinning to 1.5px as it spreads;
  about 1.1s. (Recommended: the most ripply, and thick where the eye catches it.)
- **C. A wave, then rings:** a soft wash of ink swells out, then two 4px rings; about 0.9s.

### 2. The bar (live prototype; `try.html` at full size)

Today the bar and the page under it jump 73px in one frame. Each option animates both from where
they were, after the layout switch (Web Animations), so nothing jumps; leaving plays backwards.

- **A. Slide together:** the bar slides down and the page eases down with it, 200ms in, 160ms out.
  (Recommended: quick, and the bar visibly pushes the page.)
- **B. Slide over, then settle:** the bar slides over the page in 220ms, then the page eases down,
  300ms in all.
- **C. Drop and fade:** the bar fades in from 16px up while the page eases down, 160ms in, 140ms out.

Reduced motion (John's pick, "fade under reduce"): the bar and the edit frame fade in 150ms and
nothing moves. A switch on the page previews it.

## Decision

John, 2026-12-02: ripple "C. A wave, then rings"; bar "Do A, but make it slower - 300ms in, 200ms
out". Reduced motion: the 150ms fade he chose earlier ("Slide; fade under reduce"). Recorded as K209
(the ripple) and K210 (the bar) in [decisions.md](../../../../docs/decisions.md).

## Rounds

- **1, 2026-12-02:** both questions, three options each, with Now beside the ripples.
- **2, 2026-12-02:** John picked C and A, slower. A on the page now runs 300ms in, 200ms out; both
  questions marked decided.

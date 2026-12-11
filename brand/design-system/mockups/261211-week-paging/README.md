# Trackpad swipe and a slower week slide

**Question:** how long the days slide when the week or the window moves (1), and what a device
that asks for reduced motion sees instead (2). John asked on 2026-12-11, on the laptop's Last 14
days: the ← and → keys move the window, "but swiping on the trackpad does nothing. also, the
animation to go from one week to the next is too fast. make it take twice as long". He also asked
for the view as an Artifact he can comment on, element by element.

The trackpad swipe is a gesture, not a look (as K231): it is on the page to try, with no options.
The grid, the marks, rest days, the band and the 7-day step stay as they are. A live prototype:
`proto.js` and `proto.css` draw the band and John's Strength & Mobility grid, from his screenshot of
2026-12-11, into each frame; `try.html` is the same at full size.

**Status:** decided (2026-12-11)

**Link:** https://claude.ai/artifact/MuosXwDQBzv5xw5jMggym7

The published artifact is the view alone (`ui.html`, published as its `index.html`), at full size
and real DOM so each element can take a comment, playing the picks; `#dark`, `#light`,
`#play-anyway` and `#now` (today's timings) are its variants. `index.html`, the options in scaled
frames, is published as `options.html`.

## Options

### 1. The slide (K249: 360ms, easing out)

- **A. 720ms, easing out,** the same curve. (Recommended: twice as long, as asked.)
- **B. 720ms, easing in and out** (`cubic-bezier(0.45, 0, 0.25, 1)`).
- **C. As now,** 360ms, to compare.

### 2. When the device asks for reduced motion (K250: a 140ms fade)

John's Chrome asked for reduced motion on 2026-12-01, so the fast change he sees may be the fade.

- **A. The fade, twice as long: 280ms.** (Recommended: still no movement, as the device asks.)
- **B. The slide plays anyway,** at question 1's timing.
- **C. As now,** a 140ms fade.

### 3. Edit plan's frame on a laptop (K112: 8px round all four edges)

`edit.html`, over a screenshot of Edit plan at 1280×800 (the e2e fixture's week) with the app's own
frame hidden; the artifact's `#edit-a`, `#edit-b` and `#edit-now` open it.

- **A. 8px along the top only.** (Recommended: the width the laptop has now, without the sides.)
- **B. 4px along the top only,** as on the phone (K162).

### The trackpad swipe (no options)

Two fingers sideways over the week move the window a week, the fingers moving left bringing in
the next. One swipe is one step: it counts after 40px sideways, more sideways than up or down; its
momentum is ignored until the wheel is still for 150ms or a new swipe starts inside it. The
browser's Back and Forward swipe stays off on the week. A swipe in something that scrolls sideways
itself, a field, a dialog or a popover is left alone.

## Decision

Decided by John on 2026-12-11:

- **1:** B, 720ms easing in and out: "B · 720ms ease-in-out" (K270).
- **2:** A, a 280ms fade: "A · Fade 280ms (Recommended)" (K271).

- **3:** A, 8px along the top only: "when in edit mode, i only want a blue bar at the top of the
  screen ... its too overwhelmin", then "A · 8px (Recommended)" (K273).

The trackpad swipe is K272.

## Rounds

- **1, 2026-12-11:** the first options, as a live prototype of John's view.
- **2, 2026-12-11:** the picks; the artifact republished as the view alone at full size, so each
  element can take a comment (as `261211-one-activity-page` learned).
- **3, 2026-12-11:** question 3, Edit plan's frame, added as `edit.html`; John picked A.

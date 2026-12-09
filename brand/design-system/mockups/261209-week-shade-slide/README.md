# Week shading and sliding days in the rolling views

**Question:** how the rolling views (Last 7 days and Last 14 days, K243) show where each week lies
as the window moves. John asked on 2026-12-09 for days of an even-numbered week to have a
subtly different background, and for the day columns to slide left or right when the window
moves while the activities' column stays still: "so that when scrolling you get a sense of the
columns moving left to right". Four questions: the shade (1), the slide (2), whether Mon–Sun
slides too (3), and what a device that asks for reduced motion sees (4).

The boxes, the marks, rest days, the heading (K245), the title (K246) and the 7-day step (K247)
stay as they are. A live prototype: `proto.js` and `proto.css` draw the band and the Strength
grid into each frame; `try.html` is the same at full size.

**Status:** decided (2026-12-09)

**Link:** https://claude.ai/artifact/WAQ4jJBkuejuptJDd4RSjc

## Options

### 1. The shade on an even week's days

- **A. `tile`, the whole column** (#f1ede4 light, #2b2926 dark). Also the hover colour.
- **B. A fainter shade, the whole column:** a new token `week-shade`, half way from `canvas` to
  `tile` (#f5f2ea light, #22211e dark). (Recommended.) A box's border reaches 3.45:1 on it in
  light and 4.59:1 in dark; ink-secondary 6.11:1 and 7.14:1.
- **C. The fainter shade on the heading only.**

A rest day's band wins over the shade. Folded, a name's line stays unshaded. Not printed.

### 2. How the days move

- **A. Slide the whole 7 days,** 260ms, easing out. (Recommended.)
- **B. A short nudge with a fade,** 180ms.

### 3. Mon–Sun

- **A. Slides too,** with no shade. (Recommended.)
- **B. Stays as now.**

### 4. When the device asks for reduced motion

- **A. A quick fade, 140ms, no movement.** (Recommended.)
- **B. No change:** the days swap at once.

## Decision

Decided by John on 2026-12-09:

- **1:** A, `tile` down the whole column: "A Tile column" (K248). On a shaded day the name's
  button takes a new `tile-hover` under the pointer, since `tile` is the hover elsewhere.
- **2:** A, slower: "Slide A, but a little slower." Built at 360ms in place of 260ms (K249).
- **3:** A, Mon–Sun slides too: "A Slides too" (K249).
- **4:** A, a 140ms fade: "A Quick fade" (K250).

## Rounds

- **1, 2026-12-09:** the first options, as a live prototype.

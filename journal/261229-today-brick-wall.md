# 2026-12-29: Today's panels fit together

> Purpose: why Today's tiles are placed by a script, and what was measured. The decision is K501 (mockup
> `261229-today-brick-wall`, B).

- John's Today had three tiles: a tall one, a short one beside it, and a third on a new line under the tall one.
  CSS wrapping can't use the space under the short one.
- `lib/brickWall.ts` works out the places, and `composables/hugTiles.ts`, which already measured the tiles, sets them.
- In the local app at 2304 × 1145 the block went from 1714px to 1185px tall.
- Trying every order is slow with many trackers: about 11ms for seven and 200ms for twenty-four, at each step of a
  window being resized. A limit of 2,000 tries covers every order of six. Beyond that, random tiles came out 1 to 3%
  taller than with ten times the tries, in a few milliseconds.
- Tab follows the trackers' order, not the places. Moving the tiles in the page to match would take the focus from
  the control in use.
- The tiles leave their list with no height until they are placed. App puts the page back on a tracker as Edit plan
  closes, before the first version had placed them, so the page landed on Today and glided down. The tiles are now
  placed as the block's ref is set, before any mounted hook or watcher.
- `position-dots.spec.ts` found it as one pixel. Chromium moves the page itself when what is above grows, and that
  hid the rest. The test for it turns that off (`overflow-anchor: none`) and turns motion on.

## Wrap-up

- Live since 22:42 CET, with GitHub's CI green on `6a3607c`. The site's script has the new code.
- A fresh reader compared the docs with K498 to K501 as shipped. The README still said two clicks for everyone, the
  Today spec still had tiles that wrap, and the PlannerScreen card had 24u for the dots in every tall window. All
  three are put right, and `docs/architecture.md` and `docs/development.md` have the entries they lacked.

## What is deliberately not done

- With seven trackers or more the wall may be a little taller than the shortest one possible. The search stops at
  2,000 tries so that resizing the window stays smooth.
- The tiles don't slide to their new places when the window's width changes.

# Where you are: dots down the side

**Question:** where the column of dots stands and how big the dots are. The rest was agreed in chat first (below).

**Status:** decided 2026-12-29: E, then D, then A, whichever fits first (K443, K444)

**Link:** https://claude.ai/artifact/JWQj3jfp9xLwuSoazztwZm (slug `8dc68c2d-93c5-43fe-a545-52904100ee6c`)

`index.html` is the planner at full size, laptop or phone by the window's width. `dots.js` draws it and
`dots.css` holds the proposed values (`--candidate-dot*`). The activities are sample data. The options are
plain hashes, `#d`, `#e`, `#a`, `#c`, with `-dark` or `-light` for a theme, and the switch in the page's corner
picks them too. With no pick, a window of 1600 × 800 or more opens on D and a smaller one on A.

## Agreed before the mockup

John, 2026-12-29: "we need a way to show the user where they currently are in the list", then "pressing a dot
should go to that tracker on a laptop. focussing should show its name. dots are black or white. on a phone they
only show position. they fill when the name changes."

- One dot for Today and one for each tracker, in order, centred down the window. Rings in `ink`, the current
  one filled with `ink`: never `pen`, which on a programme's chart means the goal was met, and never the
  tracker's colour, which is under its name.
- The name is the system's Tooltip, beside the dot: after 400ms of the pointer, at once for the keyboard.
- Proposed, and not in the mockup: no dots with one screen, on a short screen, in Edit plan (the grips stand
  in the same margin) or on paper.

## Options

- **A.** On the left, 10u across and 28u apart; on a phone 8px and 16px. (Recommended: John's own idea, clear of
  a scrollbar, and it leaves air beside the names.)
- **B.** (Ruled out in round 1, no longer drawn.) The same on the right.
- **C.** On the left and larger, 14u across and 32u apart; on a phone 10px and 18px. Seen sooner, closer to the
  names.

From round 2, for a window of at least 1600 × 800. Any smaller one has A's column:

- **D.** A row, centred under the name, in the gap already there: nothing on the page moves. (Recommended of
  the two.)
- **E.** The same row with 24u more room, so the week starts lower. Edit plan has no dots, so the week would
  move as it opens (against K306), unless Edit plan's bar kept the room too.

## Decision

John, 2026-12-29: "lets do E then D then A - this is the order of priorities. E when we have enough vertical
space (and edit mode should adjust also, so that the page doesnt jump when a user goes in and out of edit
mode), then we do D when we have enough space for D but not enough for E. then if we dont have enough space
for D we do A."

- **E** in an unfolded window 900px tall or more, **D** in a shorter unfolded one, **A** folded. C is out.
- Edit plan's bar keeps E's 24u, empty, so nothing moves as it opens.
- Changed in the app: the mockup had no hairline under the band. E's row stands midway between the name and the
  hairline, and D's 10u under it, where the mockup had 8u for both.

## Rounds

- **1, 2026-12-29:** the first options.
- **2, 2026-12-29:** B out, D and E in. John: "left is better than right. however on a large desktop screen where
  there is space, id like to experiment with putting them as a horizontal row just below the title element,
  above the tracker content (and day names)."
- **3, 2026-12-29:** a switch on the page. John: "probably #d - but the mockup doesnt change when i change the
  ending".

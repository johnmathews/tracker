# Today: panels that fit together

**Question:** how Today's panels fill the space under a shorter one. Each panel's width, height and look stay as
they are (K439), and so does Width of Today (K440). John: "i want them to be arranged to take as little vertical space
as possible, which in this case means that "food" could sit below "cardio". i want the "brick wall" effect where
panels try to teselate a bit, like on an real whiteboard."

**Status:** decided, 2026-12-29: B (K501)

**Link:** https://claude.ai/artifact/1fLJ5vNGCCc4RjNJ7Cfbog (slug `055a2769-d7e5-4dab-a500-e184c12e317b`)

`proto.js` and `proto.css` draw every window; `try.html` is one window at full size, with switches for the options, the
day and Width of Today. `pack()` in `proto.js` places the panels.

## Options

Each panel goes in the highest space it fits, and the leftmost of those. A phone keeps its one column.

- **A.** The panels are placed in the trackers' order. The first tracker is always top left.
- **B.** The panels are placed in the order that makes the list shortest. The trackers' own order stays unless a swap
  saves space. (Recommended: it is what John asked for, "as little vertical space as possible".)

| Height at u = 1, 1610 wide, 75% | Now | A | B |
| --- | --- | --- | --- |
| The local app's three panels | 1042 | 672 | 672 |
| A busier day, five trackers (sample) | 1055 | 1055 | 820 |

## Decision

John picked **B**: "B as you recommend." Built as `src/lib/brickWall.ts`, placed by `src/composables/hugTiles.ts`.

## Rounds

- **1, 2026-12-29:** the first options.

# Today: a tile for each tracker

**Question:** how Today uses a wide screen. John asked for no blank middle, a width that fits the content, and a
tile or column for each tracker with something due. What counts for each list, the marks and the band stay as they are.

**Status:** open

**Link:** https://claude.ai/artifact/WM4GmbNnBcpAdrE4hSbWiG (slug `eda5e9b4-2878-4fe6-a727-55b5db6d678d`)

`proto.js`, `proto.css` and `candidates.css` draw every window; `try.html` is one window at full size, with a
switch for the options, the layout as built (K438) and a busier day. The activities in it are sample data.

## Options

In all three the trackers stand side by side, wrap when the next doesn't fit, and are centred as one block. Any day
this week is laid out the same way, 48u under the plan.

- **A.** Tiles on `panel`, each as wide as its longest row.
- **B.** Tiles of one width, 480u, with the plan and how the week stands under the name. (Recommended: about half of
  John's screen with two due, four in one row, and the columns line up.)
- **C.** Columns on the page, with no tile: the tracker's name over a rule, 64u apart.

## Decision

Open.

## Rounds

- **1, 2026-12-29:** the first options.

# Add from the blank space under a tracker's list

**Question:** how the week offers Add exercise outside Edit plan, in the blank space under a tracker's last row; Add opens the new item page (`#/new/<tracker>`, K104). Edit plan's Add, E then A, the long press and the double-click into Edit plan (K80, K193) stay as they are, and a programme tracker gets no Add (spec §9.5).

**Status:** decided: A (K236)

**Link:** https://claude.ai/artifact/9Cxrb9JPZENvYPY7pDrGoz (slug `4274b66d-1fd6-4c46-8377-1d74816ad989`)

## Options

- **A.** Nothing shows until a press on the blank space under the last row. Then Edit plan's Add exercise button (Button, secondary) appears there, 16px under the row's line (12px folded), with a 120ms fade (none under reduced motion). A press anywhere else, a scroll or Esc hides it. The space is always at least one row tall (82px wide, 100px folded), so a long list keeps it at its foot. With a mouse, a double-click's first click shows the button and the second hides it and opens Edit plan. (Recommended: the screen stays as clean as now, like the bar and Edit plan.)
- **B.** "+ Add exercise" always under the last row, as a quiet row: `ink-secondary` (6.4:1 light, 7.7:1 dark), no frame, a 44px target. One press, and anyone can see it.
- **C.** As A. Until the first press on the space, it says "Tap here to add an exercise" ("Click" with a mouse) in the notes' italic serif, in `ink-secondary`; gone for good on that device once used.

Each frame is a live prototype (`proto.js`, `proto.css`), and `try.html?o=a|b|c&l=short|long&t=light|dark` draws it full size for a phone.

## Decision

A, 2026-12-07, the recommended option, chosen from the options in the question ("A"). Recorded as K236 in `docs/decisions.md`.

## Rounds

- **1, 2026-12-07:** the first options. John: "if there is blank space at the bottom of the list of activities, it is intuitive to tap or click there, and make a button appear that says "add an activity" or "add exercise"."

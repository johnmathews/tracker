# Recommended days: a coloured box until it’s done

**Question:** from John, 2026-12-28, on a screenshot of the Bodyweight programme, whose notes say
"Wed and Sat.": how the week shows the days an activity is recommended for. John: "i think it would
be better to have the "recommended days" for those activities shown by a different border color for
the boxes to tick". The colour goes when the day is done or the week's goal is met, "even if its on
a recommended day that is in the future". The colour is a Labs setting.

Stays as it is: the marks, the box's size and shape, and every box that isn't recommended.

**Status:** decided

**Link:** https://claude.ai/artifact/5WjWU5ig7sSxL7hhrhCYPb (slug `248b520b-6b83-4556-9ce1-2aba89126052`)

The page is `page.html`, written into `index.html` by `python3 gen.py`, which takes the box and the
zigzag from the app's `day-mark/index.ts`.

## Options

1. **The line.** **A** (recommended): coloured, and 2.5 units wide, from 1.75. The weight tells the
   day apart without the hue: in light, orange is 1.3:1 and amber 1.1:1 against the grey box.
   **B:** coloured only.
2. **The colours in Labs:** None, Orange (proposed for everyone to start with), Amber, Ink, Blue and
   Violet. No red (too difficult). Round 1 had no green either (done). Amber is near the partly done yellow.
3. **A recommended day that has passed.** **A** (recommended): the colour goes; only today and later
   are coloured. **B:** it stays until the goal is met, in past weeks too.
4. **Setting the days:** a programme carries them, and the activity's page has a "Recommended" line
   in its plan, with a button per day. One design, for a yes or a change.

## Contrast

Each colour on the page and on a sand rest day is at least 3:1 in both themes, the lowest 3.4:1
(amber, light, sand). The page measures them.

## Decision

2026-12-28, from John (`docs/decisions.md`, K415 to K418): the line **B**, coloured only; the colour
"violet. lets also add 2 shades of green."; a passed day **A**, the colour goes; setting the days,
**yes, both**.

## Rounds

- **1, 2026-12-28:** the first options.
- **2, 2026-12-28:** the decisions marked, Violet and the plain line in the live week, and Dark green
  (`#1d5234`, dark `#4fa06e`) and Light green (`#4f8a1f`, dark `#a9e07a`) added, at least 3.4:1 on
  every ground.

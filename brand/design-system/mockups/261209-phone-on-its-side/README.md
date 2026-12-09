# A phone on its side

**Question:** how big the week is on a phone held on its side. In landscape an iPhone leaves the
page about 750px wide, so the week folds as upright, but the type grows with the width (`--n`, up
to 1.25× there) and each day is a seventh of the width. John (2026-12-09): "the ui elements are
big and too far apart. in portrait mode the text can be made smaller and the columns can be closer
together" (he meant landscape; his screenshot is landscape).

Only a phone on its side changes (landscape, 540px tall or less, under 760px wide). Upright, an
iPad and a laptop stay as they are, and so do the boxes, the colours and the rest-day look. The
pictures in `shots/` are the real app at 750 × 340 with each option's CSS applied.

**Status:** decided (2026-12-09)

**Link:** https://claude.ai/artifact/R6gfYJGF2juhaQjJqZnVai

## Options

- **Today:** type at 1.25× a phone's, a day 102px wide; Last 14 days scrolls sideways.
- **A. Phone type, same columns:** `--n: 1px` (names and days 20px); a day still 102px.
- **B. Phone type, every day across:** A, and the window's days share the width
  (`--fold-day-w: (100vw − 2 × pad) / days`), so Last 14 days fits at 51px a day with no sideways
  scroll. (Recommended: smaller type and closer columns, both as asked, and the whole 14 days in
  view.)
- **C. Smaller type, every day across:** B with `--n: 0.9px` (18px) and 44px box rows.

## Decision

Decided by John on 2026-12-09: **C**, "option C" (K251). Built as shown: `--n: 0.9px`, 44px box
rows, the window's days sharing the width; the bar's arrows kept at 48px and Settings' marks at
44px so no target drops under 44px.

## Rounds

- **1, 2026-12-09:** the first options, as screenshots of the real app.

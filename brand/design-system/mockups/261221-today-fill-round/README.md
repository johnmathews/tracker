# Today's fill: rounded foot, even space round the name

**Question:** from John, 2026-12-21, on a laptop screenshot with Monday today. With Settings ›
Labs › Today's highlight on (K363), can today's filled day name have rounded corners at the
bottom, as it has at the top, and the same height of fill under the name as over it? John: "can
we make the orange highlighted day (monday, in the screenshot) have radiused corners at the
bottom like it does at the top, and the amount of highlighting (vertical distance) below the day
name should be equal to the amount of vertical highlighting (vertical distance) above the name."

Measured in the app (2026-12-21): on a 1440 × 900 laptop the fill has 17.5px over the name and
39.5px under it; on a 390-wide phone, 4px and 26px. The name's button keeps a second line free
for "rest" (K223), so a name never moves when its day is pressed. That free line is the extra
space under the name.

Stays as it is: the colours (K363), the fill's width (`--rest-inset` in from the column), the top
corners, the rest band, the heading's height and the rows.

**Status:** decided

**Built:** K364 (2026-12-21)

**Link:** https://claude.ai/artifact/4kQmGg2Fehu3WE4LmeFodJ (slug `1e5b0af0-71b0-4fc2-93c7-f522358a2af1`)

Each option draws a laptop heading with two rows, the same with today a rest day, and a phone
strip with and without rest, in light and dark. "Now" is drawn first, for comparison.

## Options

- **A. The fill stops under the name.** (Recommended: the only change is the fill, which is what
  was asked; no name moves.) The fill ends 17.5px under the name (4px on a phone), as far as it
  starts over it, rounded at 14px at the foot as at the top (8px on a phone, as now). That leaves
  22px of page over the rule. On a rest day "rest" takes the free line, so the fill reaches the
  rule, with the same even space. Costs: the fill is shorter on a plain day than on a rest day.
- **B. The name moves to the middle.** The fill keeps its full height, rounded at the foot, and
  every day's name moves 11px down to the middle of the heading (9px on a phone), with 28.5px of
  fill over and under today's. Costs: every day name moves; pressing a day for rest moves its name
  back up to make room for "rest", which K223 avoided; the round foot sits right on the rule.

## Contrast

No new pairing. Today's name on its fill stays 4.7:1 light, 8.5:1 dark (orange).

## Decision

2026-12-21, from John (`docs/decisions.md` §4.58): **A, the fill stops under the name**, and
**the phone too**, both as recommended. Built as **K364**.

## Rounds

- **1, 2026-12-21:** the first options, A and B, laptop and phone.

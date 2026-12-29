# Today, and a colour for each tracker

**Question:** two. Where a person sees what is planned for today across every tracker, and how a tracker
shows a colour of its own. The week's grid, its marks and the band stay as they are.

**Status:** decided, 2026-12-29: 1A (K432, K433) and 2A (K434, K435)

**Link:** https://claude.ai/artifact/NgcB4P6J42ZeALi75HCX4V (slug `af979864-3928-4ebf-b0c9-187d72bac73a`)

`proto.js`, `proto.css` and `candidates.css` draw every window; `try.html` is one window at full size, with
a switch for each question. The activities in it are sample data.

## Options

**What counts as today,** in every option of question 1:

- **Planned:** recommended today (K415), and the week's goal not met on the other days.
- **Any day this week:** no recommended days, or a recommended day has gone by and the ones left are too few
  for the goal.

**1. What do I need to do today?**

- **1A.** A Today screen before the first tracker, where the app opens. Rows marked in place. (Recommended:
  the answer is there with no press.)
- **1B.** A Today button at the band's end, with the number left, opening the same list in a panel.
- **1C.** A Today line under every tracker's name: the trackers with something planned, and how many are left.

**2. How does a tracker show its colour?** Seven colours or none, picked on Arrange trackers. No green or red,
which are a day's marks. Each reaches 3:1 on `canvas` and `panel` in both themes, so light's yellow is a mustard.

- **2A.** A 5px line under the name, as wide as it. (Recommended: John's own idea, and the quietest.)
- **2B.** A marker stroke behind the name.
- **2C.** The line, and index tabs down the page's edge, one a tracker.

## Decision

John picked both on 2026-12-29: "What do i need to do today - 1A" and "2A".

## Rounds

- **1, 2026-12-29:** the first options.

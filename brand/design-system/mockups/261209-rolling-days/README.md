# Last 7 days and Last 14 days in the week view

**Question:** how the WeekGrid reads as a rolling window that ends on today: a day column's date
and where a week starts (1), a day the item wasn't in that week's plan (2), and the band's title
(3). Settled with John on 2026-12-09, before the mockup:

- A Week view setting in Settings › Appearance: Mon–Sun, Last 7 days, Last 14 days, saved with
  the account like Week title.
- The rows are every item in the window: the union of the plans the window touches.
- On a phone held upright, Last 14 days scrolls sideways, opening with today at the right edge.
- The arrows and the swipe move the window 7 days at a time, in both views.

Marks, rest days, met days, Edit plan (Mon–Sun), Recent weeks, the item page and programmes stay
as they are. Print, first meant to keep the Mon–Sun week, prints the window on screen (John at the
plan, 2026-12-09).

**Status:** decided (2026-12-09)

**Link:** https://claude.ai/artifact/Rm1RMj9N5xZVqKMUnrcXPB

## Options

### 1. A day's column

- **A. The date under the name, and a rule before Monday:** "Thu" with "26" under it in
  ink-secondary (6.4:1 light, 7.7:1 dark), and a 2px ink rule down the left of each Monday's
  column. (Recommended: every column says its day, and the week's start shows at a glance.)
- **B. The date under the name, no rule.**
- **C. The name only, and a rule before Monday.**

### 2. A day the item wasn't in that week's plan

- **A. No box:** the cell is empty, and a screen reader hears "not in this week's plan".
  (Recommended: the grid shows when the item started and stopped.)
- **B. A dash** in ink-secondary.
- **C. A dashed box** outline in control-border (3.6:1 light, 5.0:1 dark), never filled.

### 3. The title over the window

- **A. The window's dates:** "3–9 December", "26 Nov – 9 Dec". (Recommended: true on every
  window.)
- **B. "Last 7 days" or "Last 14 days"** while the window ends today; the dates on any other.

Both: "View today" under the title on any other window.

## Decision

Decided by John on 2026-12-09:

- **1:** none of the three: "no rule, no date." The heading stays the day's name alone (K245).
- **2:** A, no box: "2A No box" (K244).
- **3:** B: "3B 'Last 7 days'" (K246).

The setting is K243; the paging, the phone's sideways scroll and print are K247.

## Rounds

- **1, 2026-12-09:** the first options.

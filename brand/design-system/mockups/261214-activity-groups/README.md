# Groups of variations: fold, open, make and reorder

**Question:** the colour of a folded group's box, which shows the day's sets added up over the
group's variations. Moving a row (1A), the open group (3A) and making a group (4C) are decided. The
rows, boxes and counts, Last 14 days, the phone's day strip (K252), Edit plan's bar and blue line
(K273) and the activity page (K259 to K269) stay as they are.

**Status:** decided: 1A, 2D, 3A, 4C (K276 to K280)

**Link:** https://claude.ai/artifact/EEwLBPhrHqdpyQpVL1NXNf (slug `6b38f43d-2721-4794-9bda-3eb656a1aec8`)

Already decided, not asked again: a heading folds a group shut; each variation is its own activity
with its own marks and its own times a week; a group has no goal; folded, the group shows its name,
the variations' names in small type and one box per day, and one press opens it; several
variations can be done on one day; a new activity lands at the top; rows move in Edit plan.

The data is John's Strength & Mobility tracker. Push Ups is a group of Push Ups, Sideways, Lizard
and Diamond; Hangs is a group of Dead hang and Active hang. Lizard, Diamond, Active hang and the
marks are made up. Active hang has no sets, so its days are plain marks (great, partial, missed).

## Options

### 2. A folded group's colour (decided: D)

A folded group's day is a normal-size DayMark box, as a counted set's (K198, K201, K207): the solid
fill in a pen, the number on it in paper. The number is the day's sets summed over the group's
variations; a plain mark adds 1, and so does a run. An empty day is the empty box. A press opens the
group and never marks. The question is the pen:

- **D.** The best mark of the day: `pen` if any variation met its sets (or was marked great), else
  `pen-partial` if any was partial, else `pen-missed`. (Recommended: the box says whether the
  exercise got done that day, as a single row's box does.)
- **E.** Always green: any work on the group that day is `pen`; the group has no goal to fall short of.
- **F.** The worst mark of the day: `pen-partial` if any variation done that day fell short,
  `pen-missed` if any was missed.

Round 1's A (dots), B (lighter boxes) and C (half-size boxes) were ruled out. The sum in paper on
`pen-missed` is new: 5.1:1 in light, 5.7:1 in dark.

### 1. Moving a row in Edit plan (decided: A)

A grip (44px) in the laptop's left margin and at the end of the phone's name line; drag with a
finger or mouse, auto-scroll at the edges; Space, arrows, Space or Escape on the keyboard.

### 3. An open group (decided: A)

The variations indented under the heading with a 3px line-colour rule down their left; the heading
drops its names and boxes.

### 4. Making a group (decided: C)

Both: a Group field on the activity page (type, pick an existing group or "New group"; the activity
joins at the top), and in Edit plan, a row dropped onto another row's middle ("Group with Deep
Squats").

## Decision

1A, 2D, 3A and 4C, picked by John on 2026-12-14: 1A, 3A and 4C in round 1, and 2D ("D · Best
mark of the day (Recommended)") in round 2, after his own idea of summed boxes. Recorded as K276
(moving a row), K277 (the group and its folded row), K278 (the box's colour), K279 (the open group)
and K280 (making a group) in `docs/decisions.md`.

## Rounds

- **1, 2026-12-14:** the first options. John asked to try many variations of an exercise (push-ups:
  Sideways, Lizard, Diamond, Archer, Pike) and track each one separately, without each variation
  taking a full row.
- **2, 2026-12-14:** John picked 1A, 3A and 4C. For 2 he chose none of A to C: "normal size boxes
  containing the sum of numbers from the activities in that group. same color style and size
  convention as normal boxes". Question 2 is now the box's colour: D, E or F.
- **3, 2026-12-14:** John picked D for question 2. The mockup is decided.

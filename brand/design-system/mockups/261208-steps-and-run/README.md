# Notes, Steps and Run on an activity

**Question:** three small looks for one change: how big Notes' open box is on a new activity, how
the form shows that Sets, Reps and Sides don't apply to a run, and how a run's day box reads.
The rest of the page, the week grid and the counted-set box (K198) stay as they are. Settled with
John on 2026-12-08, before the mockup:

- Measure offers Reps, Time, Steps and Run.
- Steps works exactly like Reps, under its own word ("3 × 20 steps"): walking lunges, crab
  crawl, bear crawl.
- A run keeps Weight (bodyweight by default) and Times a week.
- A run's box counts days of recovery: empty, 0, 1, 2, 3, empty. Every number is green.
- Programmes get Steps and Run too.

**Status:** decided: 1B, 2A, 3A, 4A (K237, K239, K240, K242).

**Link:** https://claude.ai/artifact/VRPdRMBohgC8kbmQFFL73A

## Options

### 1. Notes' open box

- **A. The full box.** The TextArea as it opens today after Add notes, about 8 lines (240px at
  the laptop size). (Recommended: nothing new to learn, and a long note fits.)
- **B. A short box.** About 3 lines (116px), closer to the fields around it; a long note scrolls.

### 2. Run on the form

- **A. Greyed out.** Sets, Reps and Sides stay in place at 40% (TextField's disabled state),
  empty and disabled. (Recommended: what John asked for, and the form keeps its shape.)
- **B. Greyed out, with a reason.** As A, plus one `ink-secondary` line under Measure: "A run
  counts the days of recovery it needs, so sets, reps and sides don't apply."

### 3. A run's day box

- **A. The number alone,** on the green solid fill, as a counted set. (Recommended: one look for
  every counted box; the Run chip says what the number means.)
- **B. The number with a small "d"** after it, for days.

### 4. The builder's Measure, with five options

The builder's ActivityCard has Reps, Time and Neither; Steps and Run make five. A run's card
drops its Sets line, as Neither drops Reps, and its Sides fade (question 2, A).

- **A. Five options in one SegmentedControl.** All five fit on one row at 375px; a narrower
  screen wraps the control to two rows. (Recommended: every option one press away, no new
  control.)
- **B. A button with a list.** Measure shows its choice on a Button; a press opens the five in
  the Menu card's style. Fits any width, but a change takes two presses.

## Decision

- **1. Notes: B, the short box.** John, 2026-12-08, picked "B. Short box".
- **2. Run on the form: A, greyed out.** John, 2026-12-08, picked "A. Greyed out (Recommended)".
- **3. A run's day box: A, the number alone.** John, 2026-12-08, picked "A. Number alone
  (Recommended)".
- **4. The builder's Measure: A, five options in one control,** with "Neither" relabelled.
  John, 2026-12-08: "Five in one control is good, but \"neither\" should become \"now\" to be
  grammatically correct", read as "None".

Recorded as K237 (Notes), K238 (Steps), K239 (Run on the form), K240 (a run's box), K241
(SegmentedControl's Disabled state) and K242 (the builder's Measure).

In the app the plan's column is narrower than the mockup's, so Measure's four options wrapped;
their padding went from 22u to 14u a side to keep one row (K238).

## Rounds

- **1, 2026-12-08:** the first options for questions 1 to 3. John picked 1B, 2A and 3A.
- **2, 2026-12-08:** questions 1 to 3 marked decided; question 4 (the builder's Measure) added
  at the top, after the impact map found the builder's own Measure control. John picked 4A.

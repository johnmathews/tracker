# Plan changes that count from a day

**Question:** how a plain tracker's plan change that counts from a day looks on a phone: where
the activity page says which day a change counts from, how the week view shows a changed week,
how the activity page shows the change in force and the week's goal, and where the Work chart sits
on a plain tracker, labelled by date. The week's rows and boxes, the counted-set box (K198), the
activity page's layout and plain fields (K259 to K269) and programme trackers stay as they are.

**Status:** decided (2026-12-16)

**Link:** https://claude.ai/artifact/BGkcUp5b2Acxi4LoixLTw1 (slug `532e6b79-a0e1-467c-9fcc-213df30d0fec`)

Already decided, from John's answers on 2026-12-16 (run `manual-20261216T192510Z`, plan §1 D1 to
D8): a change counts from today, with an earlier day of the week allowed; in another week, the
person picks a day in that week; sets, reps, time, steps, weight, each side and times a week
follow the day, and the name, group and measure stay weekly; a counted day is read against that
day's own sets; the week's goal is the sum of each day's goal over 7, rounded up; plain trackers
get the Work chart.

The data is a made-up Strength & Mobility tracker, today Wednesday 16 December 2026. Pull Ups is
2 × 12, three times a week, with 2 sets counted on Monday and Tuesday, changed to 15 reps from
Wednesday. It is drawn on its own, not in a group. Wall Squats going from 2 to 3 sets on
Wednesday, Times a week going from 3 to 5, this week's other marks and the eight weeks of work are
made up.

The page draws every screen with `proto.js` (one 390 × 844 phone per `.device`, from its
`data-cfg`) and `proto.css` (the cards' styles, folded, and every proposed value as a
`--candidate-*` property). Stills only: nothing here moves, so there is no `try.html`.

## Options

### 1. Where a change counts from (open)

On the activity page, under the plan's fields. The day applies to every change made on the page.
This week starts at today, and later days can't be picked. Another week starts at its Monday
(the whole week, as an edit does now), and any day of it can be picked.

- **A.** Seven day chips, Mon to Sun, "Counts from", today chosen, later days faded (40%,
  disabled). A line under them: "From today, Wed 16 Dec. Mon and Tue keep the plan they had."
- **B.** A "From" date field, as the ChangeSheet's, with the phone's date picker and a hint ("A
  day from Mon 14 Dec to today.").
- **C.** One line, "Changes count from today, Wed 16 Dec. Change day"; Change day opens a Popover
  with a radio row per day it can count from ("Today, Wed 16 Dec", "Tue 15 Dec", "Mon 14 Dec, the
  whole week"). (Recommended: today is right almost every time, so one quiet line says so and an
  earlier day is one press away; a row of seven days reads like a choice of training days.)

### 2. A changed week in the week view (open)

The boxes are the same in every option. A changed week's box names say the day's amount: "Push
Ups, Tuesday 15 December, 2 of 2 sets of 12 reps".

- **A.** The chip says the change, "2 × 12 → 15 from Wed": the old number in `ink-secondary` at
  400, the arrow, the new number in `ink` at 600, as the ProgrammeGrid's split week (K148). The
  arrow sits at the number that changed ("2 → 3 × 2 min from Wed"). (Recommended: old value, new
  value and day where the plan is already read, and the row keeps its height.)
- **B.** Each stretch of days with one plan says its amount under its boxes, under a
  `control-border` rule the stretch's width; a changed row has no chip. About 26px more a row.
- **C.** The chip shows today's plan, "2 × 15", and a 2px `ink-secondary` rule between Tuesday's
  and Wednesday's boxes marks the change.

### 3. The change on the activity page (open)

Reps shows 15, the plan in force today. The goal example: 3 → 5 from Wednesday gives
(3 + 3 + 5 × 5) / 7 = 4.4, rounded up to 5.

- **A.** One sentence under the fields: "From today, Wed 16 Dec: 15 reps. Mon and Tue keep 12."
  With 1C it takes 1C's line's place and ends in its Change day. A goal change adds "This week's
  goal is 5. Mon and Tue count at 3 a week, the other days at 5." (Recommended: covers any field,
  Sides and Weight included, in words, and is one line rather than two that both say Wed 16 Dec.)
- **B.** In the field, "12 → 15" with "from Wed" under it; the goal sentence as A's. Sides and
  Weight are switches and would need A's sentence anyway.
- **C.** A strip of the week: a column per day, a row per changed field, the first changed day in
  `ink` at 600; the goal sentence as A's.

### 4. The Work chart on a plain tracker (open)

Pull Ups' total reps, eight weeks, a column per week labelled by its Monday ("14 Dec") in place of
"Wk N", thinned to stay apart, this week's always shown. No weeks to come. This week's 85 reps
planned assumes the server plans a changed week day by day (Mon and Tue at 24 a session, the rest
at 30, three times); W7 decides.

- **A.** In This week's plan, under the fields and lines: "Work", its line, the legend and the
  200px chart, as a programme activity's page has it. (Recommended: the chart sits with the plan it
  measures, where programmes already put it, and needs nothing new.)
- **B.** A "Work" section of its own after This week's plan, which Arrange sections can hide or
  move.
- **C.** A, and a Work page for the tracker: every activity counted in reps added up, then a
  chart per activity. Most of Strength & Mobility counts time, so most of it is left out; it needs
  a new page and a way to it.

## Contrast

Every new pairing is measured on the page, in both themes, and every one passes (lowest: a day
chip's edge and 2B's rule, `control-border` on `canvas`, 3.6:1 light against 3:1; the done fill on
this week's band, `pen` on `tile`, 4.5:1 light against 3:1). 1A's later days are disabled at 40%,
with no target.

## For the build (W8)

- 1C brings a Popover back (its card says the app has none) with a radio row per day: a card for
  the from-day line and its panel. 1A would need a card of its own: seven options is past the
  SegmentedControl's two to five.
- 2A changes the Chip card (a change's old and new numbers, the arrow, "from Wed"); 2B adds a line
  to the WeekGrid card. Either way the DayMark card's "The pen follows the exercise's sets as they
  are now" becomes the day's own sets (D6), and its names gain the day's amount on a changed week.
- 3A adds the change line to the ItemPage card's plan section.
- 4 changes the WorkChart card's week labels for plain trackers (the Monday's date) and the
  ItemPage card's plan section (Work for a plain activity, no "Still to come" in its legend).

## Decision

John picked on 2026-12-16, in answer to the four questions sent with the link:

- **K286, question 1: C.** "C: a line + Change day (Recommended)". The plan shows "Changes count
  from today, Wed 16 Dec. Change day"; Change day opens a panel with a radio row for each day the
  change can count from (today and the earlier days of this week; every day of another week).
- **K287, question 2: A.** "A: the chip says it (Recommended)". The week view's chip says the
  change: "2 × 12 → 15 from Wed", the old number grey, the new in ink at 600.
- **K288, question 3: A.** "A: one sentence (Recommended)". The plan says the change in force in
  one sentence ("From today, Wed 16 Dec: 15 reps. Mon and Tue keep 12."), and a goal change adds
  the week's goal and how its days count.
- **K289, question 4: C.** "C: A plus a tracker total page". The Work chart sits inside This
  week's plan on a plain activity's page, as programmes', and a new page totals the tracker's work,
  naming the activities it leaves out. Weeks are labelled by their Monday's date.

Assumed, not asked: on another week, the from-day starts at its Monday (the whole week), as the
mockup draws it.

## Rounds

- **1, 2026-12-16:** the first options, four questions. Picked: 1C, 2A, 3A, 4C.

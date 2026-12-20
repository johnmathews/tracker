# How big may a box get on a tracker with few rows?

**Question:** John's point 3 of 2026-12-19. On a desktop, the boxes on Eating & Drinking (three
rows) are too big, and the boxes on Strength & Mobility (eight rows) are a good size. The largest
box should be a little smaller than today's. A few-row tracker's box may still be bigger than a
many-row tracker's box.

**Status:** decided: Q1 D, Q2 A (K347)

**Built:** K347 (2026-12-19/20), as drawn: `--grid-row-cap` is 74g inside `(hover: hover) and (pointer: fine)`, never under a two-line row; a touch screen keeps 82g. The e2e checks measure 75.3px at 1440 × 900, 54.4px at 1288 × 645 and 67.6px on an iPad held sideways. John on the local stack, 2026-12-20: "centered few-row boxes and activity names looks good".

**Link:** https://claude.ai/artifact/S8NeauvYvJp3GvAXdy7TqR (slug `cb7c0392-4d9e-472b-961c-ed8467dfa890`)

## What is being decided

A tracker with few rows stops growing its rows at a cap. The cap is the 82g term in
`--grid-row-max` (`src/styles/main.css`). g is the grid's scale: 1 on a 1280 × 800 window. The box
is the row less 8px (K341), so the cap on a row sets the largest box. The page draws the candidate
as `--candidate-row-cap`.

## What stays the same

- The box is the row less 8px (K341). The drawn square is the box less 12px. The count in a box
  stays at the pill's size (K342).
- A tracker with many rows keeps its rows. The window's share of the height, or the row's lines,
  sets those rows, not the cap. Strength & Mobility's boxes are the same in every option.
- The rows start at the top. The space a short tracker can't use goes at the screen's foot (K114).
- Edit plan follows the week's rows (K281).
- **A phone held upright doesn't change.** Its folded rows size their boxes from `--grid-box-h`.
  The research checked this at 390 × 844 for every cap.
- The 144px limit on a box and Last 14 days' limit by a day's width (K110) stay as they are.

## The page

- The windows are drawn by `proto.js` and `proto.css`. Both started from
  `mockups/261218-week-rows`. Each window is a size container, and every size inside it comes from
  the window's own box.
- The windows are 1288 × 645 (John's Mac laptop, as in his screenshots) and 1440 × 900. Each shows
  Strength & Mobility once, beside Eating & Drinking today (82g, for comparison) and with A, B,
  C and D. Light and dark panes are shown for each window.
- A set of close-ups draws the 1288 × 645 window 1:1, cut to two rows and two days.
- Every box size on the page is the research's measured number
  (`.engineering-team/runs/manual-20261219T193500Z/research/A-paging-and-boxes.md`, Point 3).
- Strength & Mobility draws at its measured row height, because the app's share of the height sets
  it. The page checks each drawn box against the measured number and logs a console error on a
  miss. No window misses.
- Strength & Mobility is drawn with its two notes (Back extensions, Crab Diagonals), so its rows
  are two lines. Its box with no note on show is in each caption.
- There is no `try.html`. The question is a size, not behaviour.

## 1. The cap on a row (decided: D)

The box you press, in px:

| | 1288 × 645 | 1288 × 690 | 1440 × 900 | 1920 × 1080 | 2560 × 1440 |
| --- | --- | --- | --- | --- | --- |
| Eating & Drinking, today (82g) | 58.1 | 62.7 | 84.3 | 102.7 | 139.6 |
| A. 78g | 54.9 | 59.3 | 79.8 | 97.3 | 132.4 |
| B. 74g | 51.7 | 55.8 | 75.3 | 91.9 | 125.2 |
| C. 70g | 48.4 | 52.4 | 70.8 | 86.5 | 118.0 |
| **D. 74g, two-line floor** | **54.4** | **56.2** | **75.3** | **91.9** | **125.2** |
| Strength & Mobility, two notes | 54.4 | 56.2 | 69.3 | 82.4 | 113.8 |
| Strength & Mobility, no note | 44 | 48 | 60.7 | 76.4 | 113.8 |

- **A. 78g.** The box is about 5% smaller than today's. It stays bigger than Strength & Mobility's
  on every desktop, by 0.5px at 1288 × 645. The change is hard to see.
- **B. 74g.** The box is about 10% smaller than today's. At 1440 × 900 and up, it sits between
  Strength & Mobility's box and today's. At 1288 × 645 it is 2.7px smaller than Strength &
  Mobility's box with notes, and 7.7px bigger than one with no note.
- **C. 70g.** The box is about 15% smaller than today's. At 1440 × 900 it is 1.5px bigger than
  Strength & Mobility's box with notes, so the two look the same. At 1288 × 645 it is 6px smaller.
- **D. 74g, never under a two-line row (recommended).** The cap is 74g, as in B. But a few-row
  tracker's row is never shorter than the least height of a row with a notes line: its name line,
  its notes line and 12px. So its box is never smaller than Strength & Mobility's box with notes.
  At 1288 × 645 the two are the same, 54.4px, 3.7px under today's 58.1px. At 1288 × 690 both are
  56.2px. From 1440 × 900 up the two-line floor is below 74g, so D is B. Recommended because it
  takes B's reduction wherever the screen has room. On a short screen it stops at the size of a
  many-row tracker's box. At 1288 × 645 D makes the two boxes equal, not the few-row one bigger.

What each option costs:

- The rows shrink with the boxes. Few-row trackers get more empty space at the foot: at
  1288 × 645, 182px today, 192px with A, 201px with B, 211px with C and 193px with D.
- At 1288 × 645, Strength & Mobility's rows are as tall as their two lines need. Its box is 54.4px,
  only 3.7px under today's few-row box. B and C put the few-row box under it there. D keeps the two equal.
  John's note says the few-row box may stay bigger. On his laptop only A keeps it bigger, by 0.5px.
- For A, B and C the change is one value, `calc(var(--g) * 82)` in `main.css`. The research
  suggests naming it `--grid-row-cap`.
- D adds one term to `--grid-row-max`: the two-line row's least height, whether or not the
  tracker shows a note.

  ```css
  --grid-row-max: max(
    var(--grid-row-min),
    calc(var(--row-name-lh) + var(--row-note-lh) + 12px),
    min(calc(var(--g) * 74), calc(var(--view-day-w) * 1.25))
  );
  ```

  D's sizes are worked out from the rule, not measured in the app. The two-line least height is
  62.4px at 1288 × 645, 64.2px at 1288 × 690, 77.3px at 1440 × 900, 90.4px at 1920 × 1080 and
  104.9px at 2560 × 1440. The page draws D with the same rule (`data-floor2` in `proto.css`), and its
  drawn boxes match those numbers.
- These go with the change: the e2e test of the 82g cap (`e2e/screens.spec.ts`, `≤ 82.5`), the
  comments that name 82g (`main.css`, `TrackerGrid.vue`), the WeekGrid and PlannerScreen cards, and
  a new K that amends K110 and K340.

## 2. A phone on its side and an iPad held sideways (decided: A)

A phone on its side and an iPad held sideways draw the week unfolded, as a desktop does. So the
cap reaches them too, unless the change is kept to desktops. The page draws both options with 1 D
on an iPad held sideways at 1180 × 820.

| Eating & Drinking's box, px | iPad held sideways, 1180 × 820 | Phone on its side, 844 × 390 |
| --- | --- | --- |
| Today (82g) | 67.6 | 53.5 |
| A. Desktops only | 67.6 | 53.5 |
| B. Every screen, with 1 D | 60.2 | 52.6 (worked out) |
| B. Every screen, with 1 B | 60.2 | 47.5 |

- **A. Desktops only (recommended).** The lower cap applies only under
  `@media (hover: hover) and (pointer: fine)`, where the main pointer is a mouse or a trackpad. A
  phone and an iPad keep today's boxes. Recommended because John's note is about the desktop, and a
  bigger box is easier to hit with a thumb. It costs one more rule in `main.css`.
- **B. Every screen.** The lower cap applies wherever the week is unfolded. The iPad's box drops
  from 67.6px to 60.2px with 1 B or 1 D. The phone on its side drops from 53.5px to 52.6px with
  1 D (worked out from the rule, not measured), or to 47.5px with 1 B. The page doesn't draw the phone
  on its side, because its short layout isn't in the prototype.

## Contrast

Neither question adds a colour pairing. The page measures the two pairings a box draws, for
reference: the box on the page, and a count on a met day.

## Rounds

- **1, 2026-12-19:** the first options. Question 1: A 78g, B 74g (recommended), C 70g, with today's
  82g drawn for comparison. Question 2: A desktops only (recommended), B every screen.
- **1b, 2026-12-19:** added 1 D, 74g never under a two-line row, as the recommended option. B is no
  longer recommended. Question 2 is now drawn with 1 D.


## Decision

2026-12-19. Q1 **D** (74g, never below a two-line row) and Q2 **A** (desktops only). John: "Box Cap: D", then "Desktops only (Recommended)". Recorded as K347.

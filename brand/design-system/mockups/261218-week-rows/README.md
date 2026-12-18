# Week rows: one height, bigger boxes, day names that stay

**Question:** John's notes 1, 2 and 3 of 2026-12-18, as three questions: how big a day's box is,
how a row shows its note while every row keeps one height, and whether a note John hid leaves a
mark in the week. Round 2 adds two: how much of the row the drawn box fills, and how wide the
name column gets. The rest of the week screen stays as it is: the band, the title line, the day
names' two-line buttons, the DayMark's drawings and the folded layout.

**Status:** decided (K340–K344)

**Link:** https://claude.ai/artifact/1o2JhKstm3UoLxU8vKE4LQ (slug `066d0488-b18c-4392-a22e-8ea18f47e159`)

The page draws every window with `proto.js` and `proto.css`. Each window is a size container, and
every size inside it comes from the window's own box (`cqw`, `cqh`), so the same code draws
3840 × 2160, 2560 × 1290, 1920 × 970, 1440 × 900, an iPad at 820 × 1180 and a phone at 390 × 844.
Each window scrolls inside itself, so the day names can be seen to stick. `try.html` draws one
window full size with John's picks, and a switch for each open question, the theme, the screen
and the list: `try.html?q4=a|b|r1&q5=a|b|r1&s=window|2560x1290|…&l=short|long&t=light|dark&hide=1`
(`r1` draws round 1's value). The data is John's Strength & Mobility tracker, week 51, with eight
more rows in the long list.

## The rule, decided

- Every row has one height: R = clamp(R_min, the height left ÷ the rows, 82g).
- g = clamp(0.75, min(W ÷ 1280, H ÷ 800), 2.4). The type stays on u, the same measure held
  between 0.75 and 1.6.
- R_min is what the row's lines need, and at least 56px.
- The rows start at the top. Space the rows can't take goes at the screen's foot (K114).
- The tight mode (K303) goes. No row's content changes the layout of the list.
- Folded, a row is its name lines over a line of boxes. That line is clamp(min(the day's box,
  44n) + 8px, the height left ÷ the rows less the name lines, the day's box + 8px). A change from
  the brief: with R_min alone, an iPad whose list runs past the window drew 44px boxes in 111px
  days. With 44n its boxes stay 60px.

## The same in every option (decided)

- The pill sits on the name's baseline, with no fill (`ink-secondary` on `canvas`), on one line.
- The number in a box is the pill's size (`--fs-chip`), drawn as text over the drawing.
- The day names stick under the band when the rows run past the window, on every screen. The
  phone's sideways strip needs a copy of them above it (F12); these windows draw Mon–Sun only.
- A name too long for its line next to its pills is cut with an ellipsis. With round 1's 320u
  column "Club swings" is cut on every unfolded screen, since its two pills take most of it
  (question 5).

## Options

Questions 4 and 5 are open. The sizes are measured from the page's windows with John's ten rows.

### 4. How much of the row the drawn box fills (open)

The drawn square is the box outline's outer edge, 28.75 of the drawing's 45.6 units. Round 1
drew it at the DayMark card's ratio (inset −6px on a 64px button), 75% of the button; the app
today draws about 36px in a 48px button. In both options the square never draws smaller than
round 1's, and the focus ring stays round the button. A scribble (K203) reaches at most about
0.2 × its square past the square, when its turn, tilt, shift and size all fall the worst way.

| Screen | Row | Box | Round 1 | A | B | Between squares, A / B |
| --- | --- | --- | --- | --- | --- | --- |
| 3840 × 2160 | 173 | 144 | 108 | 132 | 122 | 41 / 51 |
| 2560 × 1290 | 105 | 97 | 73 | 85 | 75 | 20 / 30 |
| 1920 × 970 | 82 | 74 | 56 | 62 | 56 | 20 / 26 |
| 1440 × 900 | 77 | 69 | 52 | 57 | 52 | 20 / 25 |
| iPad 820 × 1180 | 150 | 60 | 45 | 48 | 45 | 102 / 105 |
| Phone 390 × 844 | 112 | 44 | 33 | 33 | 33 | 79 / 79 |

- **A.** The drawn square is the box less 12px (`--candidate-draw-a`), so 6px of paper shows
  inside the button on each side and squares in neighbouring rows are 20px apart wherever the
  row sets the box. A scribble stays off the next row's square on rows up to 117px. (Recommended:
  the square takes the row.)
- **B.** The drawn square is the box less 22px (`--candidate-draw-b`), 10px smaller than A and
  30px apart. It is round 1's square at 1920 × 970 and smaller screens.

The 144px cap on the box holds only at 3840 × 2160. Both options keep it: with A's rule, a bigger
box there would let a scribble reach the next row's square.

### 5. How wide the name column gets (open)

The widest name line in John's ten rows is Club swings with "3 × 12 each side" and "5 kg". On a
phone and an iPad held upright the name line spans the seven days, so nothing changes there.

| Screen | Widest name line | Round 1 (320u) | A | B (400u) | A day: round 1 / A / B |
| --- | --- | --- | --- | --- | --- |
| 3840 × 2160 | 529 | 512 | 529 | 640 | 453 / 451 / 435 |
| 2560 × 1290 | 529 | 512 | 529 | 640 | 271 / 268 / 252 |
| 1920 × 970 | 402 | 388 | 402 | 485 | 202 / 200 / 188 |
| 1440 × 900 | 371 | 360 | 371 | 450 | 139 / 137 / 126 |

- **A.** The column is clamp(320u, the widest name line, 40% of the grid's width)
  (`--candidate-name-a`); the widest name line is a name, its pills, the gaps between them and
  the gap after them. A name line past 40% is still cut with an ellipsis. Each day gives up 2–3px.
  (Recommended: every name in John's tracker shows whole, and a tracker of short names keeps
  320u.) It costs one thing: each tracker measures its own names, so two trackers on one screen
  can put their days at different places.
- **B.** The column is a fixed 400u (`--candidate-name-b`). Each day gives up 13–19px, on every
  tracker.

### Decided in round 2

- **1. Box size: A.** The box (DayMark's button) is the row less 8px, between 44px and
  min(0.86 × the day's width, 144px): 144px at 3840 × 2160, 97px at 2560 × 1290, 74px at
  1920 × 970, 69px at 1440 × 900, 60px on the iPad, 44px on the phone. B (70% of the row) is off
  the page.
- **2. Rows with notes: A.** Every row is two lines: the name line, then the note cut to one line
  with an ellipsis; a row without a note keeps the line blank. A tracker with no note on show
  has one-line rows. B (the note after the pills on one line) is off the page.
- **3. A note John hid: B.** A NoteMark (the folded corner) follows the pills, `ink-secondary`; a
  press opens the note in a small panel ("Hidden in the week. Show it again on the activity's
  page."). A (nothing shows) is off the page.

## Decision

Q1 A (K341), Q2 A (K340), Q3 B (K340), round 2 Q4 A (K341), Q5 A (K343); the pill and count (K342) and the sticky day names (K344) were drawn in every option. 2026-12-18. John: "Box size A, Rows with Notes A and lets make the boxes take advantage of the wider rows, A hidden note B, Club swings yes widen the colum", then "Q5: a / Q4: a". Recorded in `docs/decisions.md` §4.54.

## Rounds

- **1, 2026-12-18:** the first options. John:
  1. "i loaded up my fitness tracker on a larger 4k monitor. the tracker had 10 rows on it and the
     app had made the ui elements smaller (as we want) but had gone too far and made them too
     small. the rows were very small vertically and even though there were 10 visible rows in the
     tracker, only about 2/3 of the vertical height was used. the bottom third was mostly empty.
     also the boxes to tick when an activity is done were very tiny - much too tiny. … in image
     #3, even though the vertical height of the tracker is ok overall, the size of the boxes is
     too small. they are the main thing that a user interacts with and that shows progress and
     they need to be the right size - a bit bigger. also we need every row of the tracker to be
     the same size, regardless of if it has notes or not, this will create a more harmonious and
     peaceful ux. the font size of the numbers in the boxes should be the same as the font size
     of the numbers next to the activity names."
  2. "when activites and day columns are visible, the name of the day columns (the day name)
     should always be visible. this means that if a tracker has more activities or rows than can
     fit on a screen and the user scrolls down to see the items at the bottom, the day names
     should behave like a sticky header and remain visible. all screen types."
  3. "this is an example activity from one of my trackers - [Image #4] - the `reps x sets` text
     is not verically at the same height as the activity name. i think it should be. also i dont
     think it needs a different background color."
- **2, 2026-12-18:** John picked Q1 A, Q2 A, Q3 B; his words: "Box size A, Rows with Notes A and
  lets make the boxes take advantage of the wider rows, A hidden note B, Club swings yes widen the
  colum". Round 2 asks how much of the row the box fills and how wide the name column gets.
- **3, 2026-12-18:** John picked Q4 A and Q5 A ("Q5: a", "Q4: a").

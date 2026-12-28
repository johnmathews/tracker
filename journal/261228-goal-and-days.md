# 2026-12-28: the goal and the recommended days

> Purpose: why a line under an activity's recommended days says what they and the goal mean together.
> The decision is K429.

## 1. What John saw

On Vegetables, John saw a goal of days a week above a row of day buttons: "i see a contradiction. i can
select "4 times a week" and then choose days of the week, what would it mean if i chose 6 days of the
week."

## 2. What the two mean

- The goal is how many days are needed. It is all that counts.
- The recommended days are the ones that suit best. They only colour the borders of empty boxes (K415).
- The page never said so, and each reads as a plan for the week.

## 3. What John chose

- A line that explains, over letting the days set the goal. Doing 5 of 6 days stays possible.
- No line when the two match, over a line whenever days are chosen (mockup `261228-goal-and-days`).

## 4. What changed

- With 6 days and a goal of 5 the page says "Any 5 of these 6 days." With 3 days it says "These 3 days,
  and any 2 others." With a goal of 7 it says "These 4 days, and the other 3.", since no choice is left.
- It is on every kind of tracker, a new item and a programme's activity, and follows both the goal and
  the days as they change.
- The days control's line is now one block with the days. In a label column it had started under the label,
  which only an error could show. A first try indented the line by the label's width, and a check at eight
  widths showed it out of place from 780px to 1040px, where the days drop under their label.
- The goal's label on a food or a habit is the size of the plan's other labels on a large window (K428).
  At 1280px the two sizes looked alike, so the check for it runs at 2240px.

## 5. Seen on the way, not fixed here

- A press on a day straight after typing a goal is lost on a laptop. Leaving the goal's box saves it, the
  text under the days grows, and the dialog, centred in the window, moves between the press and its
  release: 41px on an exercise and 97px on a food at 1280px. `main` without this change loses the press
  too, 6 times out of 6 in the browser. The tests press Enter first. Fixed the same evening
  ([a press that went nowhere](261228-lost-press.md)).

## 6. What is deliberately not done

- The programme builder keeps its own line, "Their boxes are coloured in the week." An activity's times a
  week can change from week to week there, so one line can't speak for all of them.
- The words for an activity that isn't in the week, "Wed and Sat", have no line: nothing there can be
  changed.

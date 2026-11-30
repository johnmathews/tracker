# Presses, a paper count and a scribble per box

> Purpose
>
> Records K201–K203, built 2026-11-30 in engineering-team run manual-20261130T210626Z: follow-ups
> to counted sets (K198), one day after it shipped.

## 1. The question

John asked for three things after using counted sets:

- a press should keep counting past the goal, a long press should take one set off, and a triple
  press should empty the box;
- the near-black number on the dark green fill "doesnt look great";
- every filled box was the same scribble, so the week looked stamped.

The mockup `261130-count-look-and-presses` showed three number colours and four kinds of
variation. It also had a live row, so the press timing could be tried on a phone before any code
changed. John picked paper on both pens (1C), turned and tilted (2D), the triple press as shown,
and the new presses on every box.

## 2. What changed

- **Presses** (K201). `src/lib/presses.ts` tells a press, a long press and a triple press apart
  from pointer events. A press acts as the finger lifts and is never delayed: the first two
  presses of a triple count, and the third empties the box. A long press acts as soon as it is
  500ms long. The pointer press's own click is ignored, so it is never counted twice. Any other
  click is a press: Enter, Space or a screen reader. Backspace steps back and Delete empties.
- **The store.** `toggle` takes the press. `nextCount` counts on up to 20. The new `fewerCount`
  takes one set off, and `prevMark` steps a mark back in its cycle.
- **Edit plan.** A long press anywhere used to open Edit plan (K79, K80). A pressable day box is
  now left out of that, since its long press is its own. Names, headers, margins and the handle
  still open it.
- **The count** (K202) is `canvas` on either pen, the stamped sets' rule. It is 4.9:1 on green in
  light (3.2:1 before), and the gate's existing `canvas`-on-pen pairs already cover it.
- **Scribbles** (K203). `markVariation` turns a drawing one of eight ways, then tilts, shifts and
  scales it a little. The seed is the item's id and the date, so a box never changes between
  loads, devices or counts. TrackerRow passes the seed; the Marks setting and Recent weeks pass
  none and draw the tracing as it is.

## 3. Things to know

- **Three quick presses on a box without sets.** Reaching "too difficult" in the squiggles takes
  three presses. Three quick ones now empty the box, so the third has to come more than 0.4s
  after the second. That follows from John's "every box" pick.
- **Server, export and MCP are unchanged.** `PUT /ticks` already took counts from 1 to 20, above
  the item's sets too. The work charts count min(count, sets), so sets past the goal add nothing
  to a session.
- **A parallel run** (`manual-20261130T210503Z`, JOH-14 and JOH-15) was changing Recent weeks and
  the tick API at the same time. This run left both alone.

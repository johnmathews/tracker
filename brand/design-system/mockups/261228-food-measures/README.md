# Foods: yes or no, a traffic light, or a count

**Question:** from John, 2026-12-28: "on the activity modal, for something that isnt an activity, i
need to choose if its "contable" "RAG" or "binary" - i.e. binary is a tick or a cross, rag is traffic
lights (good, bad, inbetween) and countable is a number with a target. we need to be able to say
"5 cups of water each day" is the target or "did you have enough vegetables" (rag)."

Read as: an item of any tracker that isn't exercise: Food, and a new kind. Its page gets Measure: Yes or no, Traffic light or Count. A
count has a number a day and a unit.

Stays as it is: exercises, mobility and cardio, the box, the pens, Times a week and the daily goal's
number. A food that exists today starts as Yes or no and keeps its marks.

**Status:** options 1 and 2 decided, the new kind's name open

**Link:** https://claude.ai/artifact/1VAfZJGvj1FW1dEbhJULaT (slug `03eec81c-b89c-4cb5-b77c-6a8126e96788`)

The page is `page.html`, written into `index.html` by `python3 gen.py`, which takes the box, the
fill, the tick and the wave from the app's `day-mark/index.ts`. The cross is new.

## Options

1. **The traffic light's box.** **A** (recommended): a colour and a symbol, so a day reads without
   the colour. **B:** the colour alone.
2. **What counts towards Times a week and the daily goal.** **A** (recommended): only green, so a
   target means something. **B:** green and yellow. A cross or a red day never counts in either.
   (On an exercise every mark counts, since a red day there was done and too difficult.)

3. **The new kind's name.** **Habits** (recommended), Daily or Check-ins.

## Contrast

The symbol is paper on the pen, as a stamped mark's is. On yellow in light it is 1.8:1, the app's
own ratio for a stamped mark (K23, K202). The page measures all three.

## Decision

2026-12-28, from John: "1. Just color 2. Green only 3. Any new kind of tracker that isn't exercise".
So the traffic light is **B**, what counts is **A**, and Measure is on Food and on a new kind.
The new kind is **Habits** (John, the same day: "Yes" to the recommended name).

## Rounds

- **1, 2026-12-28:** the first options, with a live week and plan.
- **2, 2026-12-28:** the picks marked, and the new kind on the New tracker page and in the live week.

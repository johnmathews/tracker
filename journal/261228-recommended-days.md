# 2026-12-28: recommended days

> Purpose: why an activity now says which days it is best done on, how the week shows it, and what
> was settled on the way. The decisions are K415 to K418, and the rule is in
> [the spec](../docs/specs/2026-12-28-recommended-days.md).

## 1. What John asked for

Three programmes said "Wed and Sat." in each activity's notes. John asked for the boxes of those days
to have a border in another colour instead, chosen in Labs, gone once the day is done or the week's
goal is met, a day still ahead included.

## 2. What was picked

- From the mockup: the colour alone, with no thicker line; Violet as the default, with two greens
  added to the list; no colour on a day that has passed; the days set on every activity's page as well
  as in programmes.
- In the build: a rest day has no colour, and a folded group's box has it while one of its activities
  is still to do that day.

## 3. Where the days live

They are in the activity's details, beside its notes. The week's plan was the other choice, but a
programme writes its own plans, so a running programme's days could then change only through a new
kind of programme change. In the details they sync, export and copy with a programme as notes do.

## 4. What the checks found

- axe refuses a button that shows "Mon" with an `aria-label` of "Monday". Each day's full name is
  hidden text instead.
- axe doesn't measure an SVG's stroke, so `e2e/recommended-days.spec.ts` works out each colour's
  contrast from the painted border.

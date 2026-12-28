# 2026-12-28: recommended days

> Purpose: why an activity now says which days it is best done on, how the week shows it, and what
> was settled on the way. The decisions are K415 to K419, and the rule is in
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

## 5. After it shipped: the review

The feature went live the same day (`0a40844`, migration 35), before a code review. The review then
found four faults. None was in the rule itself, and three are fixed under K419 and K417:

- **Confirmed, fixed.** On a programme, days the activity wasn't running on stayed coloured: before a
  start in the middle of the week, while paused, and after an end. The run's grid now names them.
- **Confirmed, fixed.** A tab still open on older code dropped an activity's days with its next note.
  The API now keeps days a write doesn't name. The first fix had the app always send the key. That
  failed for a note queued offline by older code, whose cached row never held the days, so the app
  now says when days were cleared instead.
- **Confirmed, fixed.** A programme's activity that isn't in the week didn't show its days.
- **Confirmed, not fixed.** See below.

A documentation check against the shipped code found 14 gaps, such as the days missing from the API
reference. They are filled, and the ActivityCard and ItemPage cards show the Recommended row.

## 6. What is deliberately not done

- Restarting a programme takes the days and notes from the run's own document, so ones changed on an
  activity's page are lost. Notes have always worked this way. Changing it is a choice about both,
  so it is JOH-66 and not part of this fix.
- Hiding a note from the week (`notesHidden`, K335) can be undone by an older tab in the same way the
  days could. That code is long replaced, so only the days are guarded.
- Two development packages have security advisories (JOH-67). They were there before, and nothing
  the app ships contains them.

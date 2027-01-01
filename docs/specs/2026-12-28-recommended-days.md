# Recommended days

> Purpose
>
> How an activity says which days of the week it is best done on, and how the week shows the ones
> still to do. It is the authority for K415 to K418, and for K429.

**Status:** approved by John on 2026-12-28, on the mockup
[`261228-recommended-days`](../../brand/design-system/mockups/261228-recommended-days/README.md).

**Amended by** [the order of the programmes](2027-01-01-programme-order.md) (K517, K518): which days keep the colour, and what
Today lists.

## 1. The problem

A programme's notes say "Wed and Sat." on each activity. A reader has to match the words to the
columns, row by row, and nothing shows which of those days are left.

## 2. The rule

An activity can have **recommended days**, any of Monday to Sunday. An empty box takes the
recommended colour when all of these hold:

- its weekday is one of the activity's recommended days;
- it is today or later;
- the week's goal is not met: the marks in that week, on any days, are fewer than the goal;
- the goal is above 0, so an exception week's rest has none;
- the day is not marked as a rest day;
- on a programme, the activity runs that day: not before the start, while paused, or after an end
  (K419). The run's grid names the other days in `off`.

Any mark counts as done, as it does for the goal. A mark on another day counts too: two marks on
Monday and Tuesday meet a goal of 2, so Wednesday and Saturday lose their colour. Each column of
Last 7 days and Last 14 days reads its own week.

A folded group's box is coloured when it is empty and one of its activities is still to do that day.

## 3. The look

The border keeps its weight and changes colour. The colour is **Settings › Labs › Recommended
days**: None, Violet (the default), Orange, Amber, Ink, Blue, Dark green or Light green. Paper keeps
the plain box. A box's spoken name adds "recommended", so the colour is not the only sign of it.

## 4. Where the days are kept

- **An activity's details** hold `recommendedDays`, a list of `mon` to `sun` in week order, beside its
  notes. They follow the notes' rule: an edit counts from the week on screen, and earlier weeks keep
  theirs. No table changes for this. A write that doesn't name the days keeps them, so a tab on
  older code can't wipe them; an empty list clears them (K419).
- **A programme's activity** may have `recommendedDays`. Starting a programme, or adding an activity
  to a run, copies them into the activity's details as it copies notes. A document without the key
  is as valid as before.
- **The Labs colour** is `settings.recommended_colour`, a new nullable column. Empty reads as Violet.

## 5. Where they are set

- The activity's page: a **Recommended** line of seven day buttons under the plan, on every kind of
  tracker, and under a programme activity's chart. When the number of days differs from the goal, a
  line under them says what the two mean together (K429): "Any 5 of these 6 days." or "These 3 days,
  and any 2 others." With a goal of 7: "These 4 days, and the other 3." There is none when they match, with no day chosen, or with a goal of 0.
- The programme builder: the same line in each activity.
- MCP: `recommended_days` on `add_item` and `update_item`, and in a programme's document.

## 6. Approaches

- **In the details (chosen).** Notes already work this way: they are copied at a start, stay editable
  on a running programme, sync, export and need no migration.
- **In the week's plan.** A programme writes its own plans, so a running programme's days could only
  change through a new kind of programme change.
- **Read from the notes' words.** It would guess, and break when a note is reworded.

## 7. Not included

No reminders, no rescheduling of a missed day, and no effect on goals, insights or marks.

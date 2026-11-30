# A press counts a set

> Purpose
>
> Records K198, built 2026-11-30 in engineering-team run manual-20261130T160750Z: on a strength
> or mobility tracker, each press on an exercise with sets counts one set.

## 1. The question that started it

John has Push-ups at 2 sets of 10. He wanted to press today's box once per set, and see a 1 that
isn't green, then a green 2 once both sets are done. He settled the rules before the mockup:

- a press on the full count empties the box ("Back to empty");
- red is gone from exercises with sets ("Drop red there");
- mobility counts sets too ("Strength and mobility");
- option B of the mockup `261130-set-counting`: the count on a box filled amber, then green;
- a work chart counts 1 of 2 sets as half the session ("Count 10, by sets");
- a day marked before the change empties on the next press ("Empty it").

## 2. What changed

- **Storage.** A counted day keeps an ordinary mark, `partial-solid` or `great-solid`, set at
  the press. The count is stored beside it. Every reader that knows only marks stays correct:
  insights, goals, the streaks, older tabs and an older API.
- **API.** Migration 21 adds `ticks.counts` (seven 5-bit counts) and `mark_events.sets`. Both
  are additive, so an older API reads the database unchanged. `PUT /ticks` takes an optional
  `sets`. `/state` and the export carry `counts`, an optional key, so the export stays at
  version 7. Import keeps a marked day's count and fills an empty day from the file.
- **MCP.** `mark_day` takes `sets` and sets the mark from it. `mark` stays required, so an agent
  that forgets it is refused rather than clearing the day. The readers report `counts`.
- **Work charts.** A counted day counts min(count, sets) ÷ sets of the day's session.
- **Web.** `toggle` looks up the item's sets and steps the count. The cache and outbox move to
  `-v8`. DayMark draws the solid fill whatever the mark set, with the count in `ink` or
  `on-ink`. The style guide, the DayMark card and `brand.md` show it.

## 3. Left as it is

- `PUT /ticks` and a file import accept a count on any marked day. The app sends counts only
  for items with 2 or more sets, and `mark_day` checks the item. Other clients could store a
  count the app never makes.
- Recent weeks on the item page draws a counted day as its plain mark, without the number.

# The K198 follow-ups: Recent weeks shows the count, and the API keeps counts where they belong

> Purpose
>
> Records K199 and K200, built 2026-11-30 in engineering-team run manual-20261130T210503Z: the
> two Linear issues K198 left behind (JOH-14 and JOH-15).

## 1. What John chose

- JOH-14: "B. Bigger number (Recommended)", from the mockup
  `brand/design-system/mockups/261130-recent-weeks-count`.
- JOH-15: "Keep mark, drop count (Recommended)".

## 2. What changed

- **Recent weeks draws the count (K199, JOH-14).** `itemHistory` takes the tracker's counts and
  gives a week with a counted day its seven counts and the item's sets in that week's plan.
  `RecentWeeks` passes each count to `DayMarkDrawing`, and its screen-reader line says
  "Monday (2 of 3 sets)". The first render showed the week's half-height number at about 8px in a
  24px box, near-black on green at 3.2:1 in light. That failed the handover's test ("if the count
  reads at that size"), so it went to a mockup. `DayMarkDrawing` takes `small`, which draws the
  count at 27 of 36 units.
- **Counts only where they count (K200, JOH-15).** `validate.counted_sets` is the rule, shared by
  `mark_day` (`COUNTED_KINDS`), the tick write and the import. `set_tick` reads the item from the
  plan the week shows (`_week_item`, `plan_source`'s rule in SQL) and drops a count on any other
  item, keeping the mark. `import_data` filters the merged counts with `keep_counted`, against
  the account's plan for a week it has, else the file's. `plan_source` moved from `insights.py`
  to `validate.py`, so `data.py` can use it without an import cycle; `insights` re-exports it.
- **Tests.** The K198 API tests now plan Push-ups at 3 sets first: they had counted sets on the
  default items, which have none.

## 3. Context

- A second session (`eng-press-gestures`) is changing how presses count past the goal and the
  number's colour on the fill. Its colour pick applies to Recent weeks too, since both draw
  through `DayMarkDrawing`.
- The app's parse of an export file (`transfer.ts`) and its parity mirror `mergeTracked` stay as
  they are: the app imports through the API, so the rule lives there alone, and no shared fixture
  changed.

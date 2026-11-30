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
  item, keeping the mark. `import_data` filters the file's counts with `keep_counted` before the
  merge, against the account's plan for a week it has, else the file's. (The first push filtered
  the merged counts; the /done review caught that, below.) `plan_source` moved from `insights.py`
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

## 4. The /done review (same evening)

- **Code review** (a fresh subagent, from an `origin/main` snapshot): nothing important. One nit
  was real: the import filtered the account's own counts too. A count stored before a plan cut
  the item to 1 set was cleared by importing a file whose log touched that row, which broke
  "import never deletes". Fixed: only the file's counts are filtered. Confirmed by
  `test_import_never_drops_a_count_the_account_holds`, which fails on the first push's code.
- Two other points were left on purpose. Recent weeks draws any stored count, as the week view
  does (`TrackerSection.vue` `countsFor`), so the two agree. A plan edit that lowers an item's
  sets leaves its counts, which K198 chose: the count empties on the next press.
- **Docs audit** (a fresh subagent): one stale claim, in `docs/api.md`'s tick section ("The server
  stores any count with any mark"), and six gaps in the module table, the import paragraph, the
  test listings and `architecture.md`. All fixed.
- The first CI run on main failed on `touch.spec.ts:78`, a fling test that also failed on main at
  `1d29f2a` earlier today, a commit that changed only the design system's index. The next run
  passed. Graded `strongly supported` as a runner flake, not this change's. Recorded on the open
  GitHub issue #75, which already tracked the test.

## 5. What is deliberately not done

- No migration to clear counts that K198's first hours may have stored on items that don't count
  sets: only a direct API call or a hand-edited import could write one, and the week view and
  Recent weeks both show such a count as "2 sets".
- The app's own file parse (`transfer.ts`) and its parity mirror `mergeTracked` keep no rule: the
  app imports through the API.

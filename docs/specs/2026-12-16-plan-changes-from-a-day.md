# Plan changes from a day

> Purpose
>
> How a change to a plain tracker's plan counts from a day of the week, so the days before keep
> the values they had. It covers the rules, the screens, Ask and the MCP tools, the Work chart on
> a plain tracker, and storage and sync. It is the authority for the build. The request and
> response shapes are in [api.md](../api.md), and this spec points there for them.

**Status:** asked for by John on 2026-12-16: "if I change sets from 12 to 15 today, mid week, i
want the app to know this for the purposes of any metrics tracking, ai discussions, charting or
calculations". Answers taken from John the same day: a change counts from today, with an earlier
day as an option. Sets, reps, time, steps, weight, each side and the times-a-week goal follow the
day. On a week that's over, the person picks a day in it. Plain trackers get the Work chart too.
Screens picked on mockup
[261216-plan-changes-from-a-day](../../brand/design-system/mockups/261216-plan-changes-from-a-day/README.md):
1C, 2A, 3A, 4C (K286–K289). The browser's cache move is K290, and the Work page's link K291. Built.

## 1. The problem

John's Push Ups were 3 × 12, and on Wednesday 16 December he raised them to 15 reps. A plain
tracker's plan belonged to the whole week, so the edit changed Monday and Tuesday to 15 as well.
Every reader then saw 15 for those two days: the week view's counted sets, the week's goal, Ask,
the MCP tools and the calculations. Earlier weeks kept 12.

A programme tracker already worked by day: its plan rows hold Sunday's values, and its run knows
which days came before a change (programmes spec §6.2, K163). This feature gives a plain tracker
the same rule.

## 2. Terms

- **Plain tracker:** a tracker with no programme.
- **Day values:** a week's values for Monday to Saturday, where they differ from the week's items.
  Each is one field of one item on one day.
- **From-day:** the day a change counts from. That day and the days after it to Sunday take the new
  value.
- **Week goal:** an item's times-a-week goal for the whole week, from each day's goal (D3).
- **Carried week:** a week with no plan of its own, which shows the latest earlier week's plan
  ([architecture.md](../architecture.md) §2, Weekly plans).

## 3. Rules

- **D1. Sunday's values in the items, the earlier days beside them.** A week's plan row keeps
  `items` at the values in force at the end of the week, Sunday's, as programme rows do. The column
  `plans.days_json` holds Monday to Saturday (days 0 to 5), and only the fields that differ, by
  item: `{"0": {"pu": {"reps": 12}}, "1": {"pu": {"reps": 12}}}`. A week with none stores NULL. A
  programme tracker's rows never hold day values. Carrying a plan forward doesn't change.
- **D2. Which fields follow the day.** Each kind has its own:
  - strength: sets, reps, time (`duration`), each side (`perSide`), weight and the times-a-week goal
    (`target`)
  - mobility: the same without weight
  - cardio: time, distance and the goal
  - food: the goal

  Steps are reps with a `measure`, so they follow the day as reps do. An item's name, group and
  measure stay the week's whatever the day. Adding or removing an item is weekly too, so an item is
  in all seven days of a week or in none.
- **D3. The week goal** is each day's goal added up, over 7, rounded up, in whole numbers. A week
  with one goal all week keeps it. A goal of 3 changed to 5 from Wednesday gives 5, and 3 changed to
  0 from Wednesday gives 1. It is the programmes' rule (K163), held in one place on each side:
  `validate.week_goal_of` and `weekGoal` (`src/lib/tracker.ts`).
- **D4. A plan write without `days` keeps them.** A tab on older code, or an MCP tool that sends no
  day values, can't erase a change. The kept values are read again against the new items, so an
  item the write removes loses its day values. A write with `days: {}` clears them.
- **D5. From which day.**
  - In the current week the from-day is today by default, and any earlier day of the week can be
    picked. A later day can't.
  - In any other week the from-day is Monday by default, and any day of that week can be picked.
  - Monday means the whole week: the change clears that field's day values.
  - A change from day D sets days D to Sunday. It replaces a later change that week to the same
    field.
  - Reps and seconds move together, so no day holds both.
  - Later weeks with no plan of their own carry Sunday's values, as before.
- **D6. Counted sets per day.** A day's counted sets (K198) are judged against that day's own sets,
  everywhere: the week view's boxes, Recent weeks, the tick write (`set_tick`), `mark_day` and
  import. With sets raised from 3 to 4 from Wednesday, 3 counted on Monday fill Monday's box green.
- **D7. The AI readers see each day's amounts.** `week_summary`, `weeks` and `item_history` give
  each exercise's amounts as on Sunday, and a `changes` list only on a week whose values change
  during it (§5).
- **D8. The server computes a plain tracker's Work** from the same per-day shape it uses for a
  programme's (work charts spec §7). The app draws it after sync, as it does a programme's.

A carried week has no day values of its own: each day reads the carried plan's Sunday values.

## 4. The app

The four screens are John's picks on the mockup
[261216-plan-changes-from-a-day](../../brand/design-system/mockups/261216-plan-changes-from-a-day/README.md).
K286 to K288 are in [decisions.md](../decisions.md) §4.48.

- **The from-day line (K286).** On an activity's page, under the plan's fields, one line says which
  day a change counts from: "Changes count from today, Wed 16 Dec." in the current week, and
  "Changes count from Mon 7 Dec, the whole week." on another. **Change day** opens a Popover,
  "Count changes from", with a radio row per day the change can count from (D5). Every change on
  the page then counts from the day picked: the fields, Sides, Weight and Times a week. The pick
  lasts while the page shows that week. The design system's card is FromDay.
- **The changed week's chip (K287).** In the week view, a week whose plan changed on a day says it
  in the item's chip: "2 × 12 → 15 from Wed", the old number grey and the new in ink at 600. With
  changes on more than one day, the chip shows the last one. Times a week has no chip. Each box is
  judged against its own day's sets (D6), and a counted box's accessible name says that day's
  amount. The next week, with no change of its own, has the plain chip.
- **The plan's sentence (K288).** Once a week's plan has changed on a day, the activity's page says
  it in one sentence in place of K286's line: "From today, Wed 16 Dec: 15 reps. Mon and Tue keep
  12." A goal change adds the week goal and how its days count: "This week's goal is 5. Mon and
  Tue count at 3 a week, the other days at 5." The sentence ends in Change day, which moves the
  change to the day picked.
- **The Work chart on a plain tracker (K289).** A plain activity's page shows its Work chart inside
  This week's plan, as a programme activity's does. A Work page for the tracker shows its total and
  names the activities the total leaves out, at `#/work/<tracker>`. "Work" at the end of the
  tracker's title line opens it (K291). The link is left out in Edit plan, for food and programme
  trackers, and on a phone on its side. Weeks are labelled by their Monday's date ("14 Dec").
  The rules are the [work charts spec](2026-11-19-work-charts.md) §7.
- **Recent weeks** on an activity's page reads each week's goal by D3 and each day's own sets.

The words come from pure functions in `src/lib/words.ts` (`fromDayLine`, `changeSentence`,
`goalSentence`) and `src/lib/trackerTypes.ts` (`chipText`, `changedDetails`).

## 5. Ask and the MCP tools

- **The read tools** (`week_summary`, `weeks`, `item_history`) give each exercise's `sets`, then
  `seconds`, `steps` or `reps`, then `per_side` and `weight_kg`, as on Sunday. A run gives only its
  weight. On a week whose values change during it, the item has `changes`: the week cut into
  stretches of days with the same values, each with its `from` and `to` dates. A stretch's
  `target` is the goal those days count at, and the item's `target` is the week goal (D3).
- **`goals`** gives each item's week goal by D3.
- **`update_item`** takes `from_date`, a day of the call's week: by default today in the current
  week and Monday in any other. A date outside the week is refused with a sentence naming the
  week. The result adds `from` and `week_goal`, and its `item`, `before` and `after` are as they
  stand on `from`. To undo a change, send the fields at their `before` values with the same
  `from_date`.
- **`add_item` and `remove_item`** stay weekly, and keep the week's day values (D4).
- **Ask** reads through the same tools. Its system prompt says what `changes` means, so it can
  answer "12 reps on Monday and Tuesday, 15 from Wednesday". Eight weeks of `weeks` stay under
  Ask's 20 KB cap because only changed weeks carry `changes`.

The shapes are in [api.md](../api.md) §1.1 (the readers), §3.1 (the MCP tools) and §3.2 (Ask). How
an agent uses them is in [mcp.md](../mcp.md) §1.

## 6. Storage and sync

- **Migration 27** adds `plans.days_json`, nullable. Every stored plan reads as before: the same
  values all week. Rolling the code back leaves the column unused. [api.md](../api.md) §2 says how
  to clear it before rolling forward again.
- **`PUT /plans/{section}/{week}`** takes `{items, rev, days?}`. A bad `days` gets 400 `invalid`
  with each problem's JSON path, such as `days.6`. A stale `rev` gets 409 with the server's
  `{items, rev, days}`, `days` being `{}` for none. Two writes with equal items and different day
  values conflict.
- **`GET /state`** gives each tracker's `days` by week, beside `plans`, only for weeks that have
  any.
- **The browser** keeps day values as `days`, a map by week beside each tracker's plans. Its plan
  write sends `{items, days, rev}`, and always sends `days`: `{}` clears them. A 409 adopts the
  server's `days` with its items.
- **The cache and outbox keys** moved from `-v10` to `-v11` (K290, [decisions.md](../decisions.md)
  §4.47). A tab still open on `-v10` code would rewrite the cache without day values, and its next
  plan write would then clear the change on the server. A `-v10` cache moves at sign-in and reads
  as having no day values. A plan write moved from an older outbox goes without `days`
  (`keepDays`), so the server keeps the day values that code's cache had dropped; an edit on this
  code replaces it with a write that sends them.
- **Export and import** carry `planDays`, each week with any to its day values. An import adds them
  only with a week it adds, so an account's own week keeps its own. The export version didn't
  change.
- **The quota** counts the day values' bytes with the plans'.

The shapes are in [api.md](../api.md) §3 (Plans and Day values, State, Export and import).

## 7. Not in this version

- No change to programme trackers. JOH-40 records that a programme's week view judges earlier days
  by Sunday's sets after a mid-week sets change.
- Adding or removing an item from a day. Both stay weekly.
- A list of changes or an audit log for a plain tracker. The plan shows the change in force and its
  day.
- A field- or day-level merge of sync conflicts. A conflict still replaces the whole week. JOH-41
  records that a mark on one device can turn a mid-week plan edit on another into a lost conflict.
- A Work total across trackers. K289 adds one tracker's total only.

## 8. Where it lives

- API: `api/src/tracker_api/validate.py` (`DAY_FIELDS`, `normalise_plan_days`, `day_items`,
  `week_goal_of`), `data.py` (`load_plan_days`, `load_week_days`, `put_plan_locked`), `db.py`
  (migration 27), `insights.py` (`amounts_of`, `changes_of`), `edits.py` (`update_item`'s
  `from_date`), `mcp_server.py`, `ask.py`, `work.py` (`work_for_weeks`) and `app.py`.
- Web: `src/lib/plans.ts` (`dayItems`, `changeFrom`, `planChanges`, `normalisePlanDays`),
  `src/lib/tracker.ts` (`weekGoal`), `src/stores/trackers.ts`, `src/stores/sync.ts`,
  `src/lib/history.ts`, `src/lib/transfer.ts`, and the FromDay primitive
  (`src/components/ui/from-day/`).
- Design system: the FromDay card, and the Chip, DayMark, Popover, ItemPage and WorkChart cards.
- Tests: `fixtures/plan-days/`, read by `api/tests/test_parity.py` and
  `src/lib/__tests__/plan-days-parity.spec.ts`. Then `api/tests/test_plan_days.py`,
  `api/tests/test_plain_work.py` and `e2e/plan-changes.spec.ts`.

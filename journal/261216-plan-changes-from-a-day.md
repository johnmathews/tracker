# Plan changes that count from a day

> Purpose
>
> Records how a mid-week plan change came to count from the day it was made (K286 to K291,
> 2026-12-16 and 17): why, what was built, what was checked, and what was left.

## 1. The question that started it

John was raising Push Ups from 12 to 15 reps on Wednesday 16 Dec and asked whether Monday and
Tuesday would keep 12. They would not. A plain tracker held one plan per week, so an edit changed
the whole visible week; earlier weeks kept 12. His live data confirmed it: the `exercise` tracker's
week of 14 Dec had its own plan, Push Ups marked great on Monday and Tuesday with 2 sets counted.

He asked for the app to know about a mid-week change for every metric, Ask, charts and
calculations. His answers set the scope: today by default with an earlier day on offer; sets,
reps, time, steps, weight, each side and the times-a-week goal; on a past week, a day in that week;
and the Work chart for plain trackers too.

## 2. The model

- The plan row keeps `items` at Sunday's values, so every reader that knew nothing of days stays
  right for the end of the week. A new `plans.days_json` (migration 27) holds Monday to Saturday,
  only the fields that differ.
- A PUT without `days` keeps the saved ones (an older tab can't erase a change); `{}` clears them.
- The week's goal is the day targets' sum over 7, rounded up, the rule programmes already used
  (K163). Counted sets read each day's own sets.
- Name, group and measure never split. Reps and seconds move together, so no day holds both.
- The browser's cache and outbox keys moved to `-v11` (K290), because a tab on older code would
  rewrite the cache without day values and its next plan write would clear the change.

## 3. What was built

Eleven units, each with its tests seen red first:

1. Storage and the plan write's contract (400 `invalid` with each problem's path, as every other
   bad body; the first draft used 422).
2. Shared rules in Python and TypeScript, held together by `fixtures/plan-days/`.
3. Mockups; John picked 1C (a from-day line with Change day), 2A (the chip says the change), 3A
   (one sentence) and 4C (the Work chart plus a tracker Work page).
4. The browser store, sync, the grid's per-column sets and Recent weeks' per-day sets.
5. Ask and the MCP readers: amounts on every exercise, and `changes` stretches on a week that
   changed. Closes JOH-18. Ask's 8-week read grew from about 15.6 KB to 16.9 KB, under its 20 KB cap.
6. MCP `update_item` takes `from_date` (`from` is a Python keyword), and undoes by `before` with
   the same day.
7. `GET /api/trackers/{id}/work` for plain trackers.
8. The UI picks: FromDay, the chip, the sentence (K286 to K288).
9. An end-to-end check of the Push Ups case on a running copy (all seven checks passed).
10. Docs and the spec `docs/specs/2026-12-16-plan-changes-from-a-day.md`.
11. The Work chart on an activity and the tracker Work page at `#/work/<tracker>`; "Work" on the
    tracker's title line (K291), left out on a phone on its side, where it pushed the title over.

## 4. Found along the way

- W6 found the browser's `changeFrom` could store reps and seconds both after a reps change on a
  week timed from Friday (confirmed by a scratch probe); fixed by moving the two together.
- The e2e cache seed still used `-v10`, so every browser test had started without a cache since
  the key moved. Moving it exposed a missing mock reply. Recorded on JOH-24.
- The Vue test clock: a frozen `Date.now()` makes Vue skip a parent's listener (confirmed in
  Vue's source; FromDay attaches its row listeners directly). Filed as JOH-44.

## 5. The /done review

An independent review found two Medium problems, both confirmed and fixed with tests seen red:

- Change day, with two changes in a week, moved the earlier one too (reps 15 from Tuesday and a
  goal from Wednesday; moving the goal to Monday took Monday's reps to 15). It now moves only the
  fields that change on that day.
- A plan write queued offline on the old code would send `days: {}` after the update and wipe the
  server's day values. A write moved from an older outbox now goes without `days` (`keepDays`).

Two Low ones were fixed: the Work chart re-reads when only a day's counted sets change, and a bad
`days` names its first 50 problems (a 1 MB body had answered 10 MB). The docs audit found six gaps
in catalogues and indexes, all fixed.

## 6. Checks

Before the push, every CI step ran locally on the final tree: lint, format, type-check, the unit
tests with coverage, the build, the design-system, token and icon checks, the full e2e suite, and
the API's ruff, mypy, coverage run and dependency audit. The numbers are in the session summary.
John looked at the local preview (a copy of his data at migration 27) and said "Deploy".

## 7. What is deliberately not done

- Programme trackers still write only Sunday's values, so their week view judges earlier days by
  Sunday's sets after a mid-week sets change: JOH-40.
- A mark on one device can turn a mid-week plan edit on another into a lost conflict: JOH-41.
- A measure change after a mid-week switch to seconds makes the later days 0 steps: JOH-42.
- A programme tracker's "Week 4 of 8" may collide on a phone on its side: JOH-43, unverified.
- No Work total across trackers; K289 is one tracker's page.
- Programme problems in `POST /programmes` are still uncapped, as `days` problems were.
- Three calls John left as built when he said "Deploy": the Work link's place, a total in kg
  when any activity has a weight (else reps), and the chip's label weight.

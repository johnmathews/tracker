# Notes and Details belong to weeks

> Purpose
>
> Records K194, built 2026-11-29 and 30 in engineering-team run manual-20261129T165137Z: an
> item's Notes and Details are kept per week, so editing them never changes past weeks.

## 1. The question that started it

John asked whether renaming an activity in November also renames it in October. It doesn't:
names and plans were already per week. Notes and Details were not. They were one document per
item, shared by every week. He asked for them to be locked to their weeks as well.

His choices were these:

- existing notes show on every week at release ("Today's notes everywhere");
- an edit on a past week changes only that week ("Only that week");
- option B of the mockup `261129-week-notes`: one line under the item's name says whose notes
  these are.

## 2. What changed

- **API.** Migration 20 rebuilds `item_details` with `week` in its key. It puts each document at
  its tracker's first plan or tick Monday, so every week shows what it showed before.
  `REVERT_WEEK_DETAILS` undoes it. A new route, `PUT /api/details/{section}/{item}/{week}`, writes
  one week. `GET /state` adds `detailsByWeek` and `detailRevsByWeek`, and keeps the old keys as
  the current week's, so an open tab on the old app goes on working. Export is version 7. The
  MCP and Ask note writes the asker's current week. Every reader takes each week's own row.
- **Web.** `detailsSource` reads its own week's row, else the latest earlier row, else the
  earliest. `editWeek` (`src/lib/weekDetails.ts`) works out what an edit writes, including the
  pins: neighbouring weeks written with what they showed, so the edit doesn't spread. The cache
  and outbox move to `-v7`.
- **Item page.** One line under the name: "Notes and details for this week. An edit carries on
  into the weeks after it." On an earlier week it says "An edit changes only that week." An item
  not in the week's plan shows read-only notes from the week its plan comes from.
- **Docs.** K194 amends P26 and P30. There is a new `docs/deployment.md` §3.2 (update the API
  first, and how to roll back). README, api, architecture, mcp and development are updated.

## 3. Found and fixed in /done

- **A first note leaked into past weeks.** The independent review found it. K194 as first built
  pinned the week before only for an edit on a past week, and an item's first note pinned
  nothing. The "else the earliest row" fallback then carried a note written this week back to
  every earlier week. That included the case John asked about, a note added in November showing
  in October. Now any edit pins the week before when no row is earlier, with what it showed:
  `{}` for a first note. `editWeek` does this in the app, and `set_notes_locked` does it in the
  API. A new item's details still pin nothing, since no earlier plan holds the item. A note typed
  in pauses writes one pin, then none, because the week before has its row by then. This is
  confirmed by unit tests in both languages (`weekDetails.spec.ts`, `test_edits.py`,
  `test_mcp.py`) and by the full local CI.
- **A false comment.** Migration 20's comment said a re-run "copies its rows onto themselves".
  That is false once an item has two rows. It can't happen, because the step commits with the
  version bump, so the comment and the test's docstring now say so.
- **Stale docs.** The docs audit found 9 statements that notes are one copy for every week, in
  README, development, decisions and the NoteEditor card. All are fixed.

## 4. Verified

- **Migration.** Confirmed on a copy of John's data: 116 tracker-weeks compared before and after
  migration 20, with no differences.
- **A past-week edit.** Confirmed on the same copy in the real stack (5174/8001): the edit wrote
  that week and pinned the next week with the old note.
- **Local CI.** Every `ci.yml` step passed locally before the review fix: web 2,333 tests, API
  suite, ruff, mypy, pip-audit, the design-system gate and 181 e2e. It was run again after the
  fix (see the commit).

## 5. What is deliberately not done

- **Server-side pins** (JOH-9). The browser works out pins from its own cache. A device offline
  across two week changes can pin the current week with an old note. That needs a long offline
  spell and a second device. The fix moves pinning into the server's transaction, which is a
  design change, not a patch.
- **The device's week against the server's week** (JOH-10). Near Sunday midnight in another
  time zone they can disagree.
- **Renames before the first saved plan** (JOH-10). A week before the earliest plan shows that
  plan, so a rename there reaches back. Plans were not in scope. Notes now pin around it.
- **Naming** (JOH-11). `DetailsMap` means different things in TypeScript and Python, and an API
  helper defaults to the server's clock.
- **"Latest plan" on an old week** (JOH-12). It can name a later week.

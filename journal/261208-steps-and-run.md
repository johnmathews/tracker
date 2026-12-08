# Notes open, Steps and Run

> Purpose
>
> Records K237 to K242, built 2026-12-08 in engineering-team run manual-20261208T214350Z: Notes is
> open on the new item page, and Measure gains Steps and Run, whose day box counts days of
> recovery.

## 1. The request

John asked for two things on the Add activity page:

- Notes should be a text box ready to type in, like Equipment and Works, not an Add notes button.
- Measure should offer Steps and Run beside Reps and Time. A run's box on the week counts the days
  of recovery the run needs, from 0 (an easy run), and every number is green. Sets, reps and sides
  mean nothing for a run.

He settled the rules before the mockup:

- **Top number:** 3 days. The press after 3 empties the box.
- **Steps:** "any exercise like walking lunges, crab crawl, bear crawl, where you measure steps":
  reps under another word.
- **What a run keeps:** Times a week and Weight, bodyweight by default.
- **Programmes:** "Everything at once", so programmes get both too.
- **Kinds:** "Both on both", strength and mobility.

## 2. The mockup

`brand/design-system/mockups/261208-steps-and-run`, two rounds on one link. John picked:

- **1B, the short Notes box (K237):** 3 lines, over the 8-line box recommended.
- **2A, greyed out in place (K239):** Sets, Reps and Sides at 40%, empty.
- **3A, the number alone (K240):** green fill, as a counted set.
- **4A, five options in the builder (K242):** Reps, Time, Steps, Run and None. He asked for "now"
  in place of "Neither", read as "None".

The impact map found the builder's own Measure control after round 1, so question 4 came in
round 2.

## 3. What changed

- **Storage.** Items take an optional `measure`, `"steps"` or `"run"`. Without it an item reads as
  before. No migration and no export version (K198's precedent). The web cache and outbox move to
  `-v10`.
- **A run's count.** A run counts as one set, so `counted()` always gives `great-solid`. The count
  is stored as days + 1 (1 to 4), since 0 means no count. One helper on each side takes the one
  away: `recoveryDays` in the web, `validate.recovery_days` in the API.
- **API and MCP.** `mark_day` takes `recovery_days`; `add_item` and `update_item` take `measure`.
  The readers give a run's `recovery_days` in place of `counts`. `fixtures/counted-sets.json`
  gains steps and run cases and a `recovery` block, run by both sides.
- **Programmes.** An activity takes `measure`; a run allows only `target` and `weight`. The schema
  was regenerated; the format stays `tracker-programme/1`.
- **Work charts.** A run is left out, with its own line ("counts days of recovery, not work").
  Steps get a `steps` measure.
- **Web.** PlanFields greys a run's fields; switching back restores the last values, or one set of
  one. SegmentedControl's Disabled state now fades its label (K241). The seed adds Walking lunges
  and a Park run.
- **Copy.** The new tracker page's kind lines name steps and runs.

## 4. Left as it is

- The existing item page keeps its read view and Edit notes; only the new item page opens Notes.
- The work charts' left-out line is chosen in the web from the names the API sends, since the API's
  `leftOut` holds names only.

## 5. How it was built

- W1 (API, MCP, programmes) and W2 (web data, counting, the week) ran as parallel subagents in one
  worktree, with disjoint files and the contract in the plan. W3 (forms, builder) followed W2.
  The lead did the cards, docs, decisions, e2e and checks.
- The worktree's isolation kept the session from writing the run directory in the main checkout,
  so the run's report and plan were kept in the session's scratchpad until the end.

## 6. Checks and wrap-up

- **Local CI, before the push (confirmed).** Every step passed: lint, format, type-check, 2767 Vitest
  tests with coverage, build, the design gate, tokens, the app icon, ruff, mypy, and pytest at 99%
  coverage. The full e2e run found one axe failure in the style guide: the 0-day name "Easy run,
  no recovery" left out the "0" drawn on the box (label-content-name-mismatch). The name became
  "Easy run, 0 days of recovery", and the rerun passed 208 e2e tests.
- **John's look.** He tried the stack at localhost:5173 and said "looks good". On the new item
  page Measure wrapped Run onto a second row in the plan's narrower column, so its segments went
  from 22u to 14u a side (K238).
- **Shipped by direct push** as ba02fe4, then 5fc73d2, which records the design system's
  `lastChange` as published (version 124).
- **`/done` ran after the push**, not before it, which is the wrong order. Its docs audit found
  five stale lines:
  - the builder card's preview and spec still said "Neither";
  - ValueField's card said "Neither" too;
  - architecture's sentence on what an exercise stores lacked steps and runs;
  - development named `-v8` as the current cache key.

  The ticks paragraph now says a run's counts come back as stored.
- **The code review found nothing serious.** One finding was fixed: the app drew a run's stray
  count above 4 as "8 days of recovery", where the API drops it. `shownCount` now shows it as no
  count, in the box, its name and Recent weeks.

## 7. What is deliberately not done

- **A day's counts survive a change to or from Run** (JOH-30). The same gap exists today when an
  item's sets go to none, and fixing it means pruning on a plan edit on both sides.
- **No shared fixture holds the web and API normalisers to the same Steps and Run fields**
  (JOH-31). Both sides agree today, by their own tests.
- **`update_item(measure="time")` asks for `seconds` even when the item already has them.** The
  rule is documented and simple, so it stays.

# Presses: the documentation audit

> Purpose
>
> Records the documentation audit of K201–K203 (shipped as 3a38738), run after John asked
> whether the docs were fresh and complete, and what it fixed.

## 1. How it was checked

An agent read origin/main at 8cbbb22 through `git show` and checked the docs, the design-system
cards and the code comments against the shipped code. It was given the change's surfaces and the
old behaviours to look for, not the author's view of the docs. It reported 14 findings. One was
a code bug; the rest were stale or missing text.

## 2. The code bug

- **Print drew the count near-black.** `src/styles/main.css` still set the count's print colour
  to `ink`, the K198 rule. K202 made the count paper on either pen, and the docs said print took
  the light canvas. Printed, the count was near-black on green (confirmed by reading the rule;
  not printed). The rule now gives the light canvas, as the stamped symbol's does. A new test in
  `print.spec.ts` checks both rules against `canvas` in `tokens.json`.

## 3. The text

- **"A long press anywhere opens Edit plan"** stood without the day-box exception in the README,
  the Header and PlannerScreen cards, `AppNavbar.vue`, `barReveal.ts`'s heading and
  `architecture.md`. Each now names it. A locked day's box takes no press, so a long press there
  still opens Edit plan; the DayMark card now says so.
- **The PlannerScreen card's preview** started an Edit plan hold on a day box too. It now skips
  `.mark`, as the app does.
- **Keys.** The WeekGrid card and the style guide's grid keys named only Space and Enter on a day
  cell. Both now list Backspace and Delete. `brand.md`'s Presses paragraph names the keys and the
  Edit plan exception.
- **The WeekGrid card's "You provide"** described a press handler with no press and no `seed`.
- **The README** still said a counted press goes back to empty after the last set.
- **The decisions log.** K198 now says it was amended by K201 and K202, and both say they amend it.
- **`development.md`** described the old long-press test and grid emit. It gains entries for
  `presses.spec.ts`, `counts.spec.ts` and `syncCounts.spec.ts`, and the counting and long-press
  e2e tests.
- **`architecture.md`'s module list** gains `src/lib/presses.ts`.

## 4. What is deliberately not done

- Recent weeks still draws each scribble upright. K203 says the variation is for the week, and
  the audit found nothing that claims otherwise.
- `docs/decisions.md` tables are not re-padded; the project formats nothing under `docs/`.

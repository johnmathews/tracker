# Rest days

> Purpose: why a tracker's week can now mark a rest day, what changed across the API, the app and
> the design system, and what was decided and found along the way (K218–K230). Linear JOH-19.

## 1. Why

A rest day taken to recover or avoid an injury broke the run of met days, exactly like a skipped
day. So the app discouraged healthy rest. John asked for a rest day that reads as a win. The
look was settled in a two-round mockup (`brand/design-system/mockups/261205-rest-day`), then
built as an engineering-team run of 8 units (run `manual-20261205T212631Z`, 2026-12-05 to
2026-12-06).

## 2. What changed

- **The API** (migration 25):
  - The `rest_days` table holds a 7-bit mask per tracker and week, Monday as bit 0.
  - The settings gain `rest_look` (`band` or `name`) and `rest_colour` (green, blue, violet,
    sand). A request that leaves one out keeps the saved value.
  - `PUT /api/rest/{section}/{week}/{day}` sets or clears a day, under the quota. On a programme
    tracker it follows the marks' lock: today and yesterday only.
  - Export and import carry rest days and both settings.
- **Insights, MCP and Ask**:
  - `consistency` counts a day as kept when it is met or rest, in the run and the rate (K219),
    and reports `rest_days`. `week_summary`'s `met` stays marks-only.
  - The new MCP tool `set_rest_day` sets a rest day. Ask's prompt knows rest days.
- **The app**:
  - The cache and outbox move to v9. A v8 cache is read as is.
  - A `rest` outbox op: a 404 keeps it queued, and a 409 `locked-day` shows a notice and reads
    the week again.
  - Settings › Appearance has Rest days (Band or Name only) and Rest day colour (four swatches).
  - The day's name in the week's heading is a button that marks and unmarks the rest day. It
    joins the grid's keyboard model: Up from the first row reaches it, and Space toggles it.
- **The design system**:
  - Tokens `rest-<colour>`, `rest-band-<colour>` and `rest-hover-<colour>`, with 36 contrast
    pairs in the gate.
  - The WeekGrid, RadioCard and SettingsPage cards, and the style guide.
- **Docs**: api.md, mcp.md, architecture.md, brand.md, the README, and K218–K230.

## 3. Decisions and what we learned

- **The decision numbers collided** (confirmed). While this branch was open, the visitor demo
  took K212–K217, §4.39 and migration 24 on main. The branch's decisions were rewritten to
  K218–K229, §4.40 and migration 25 with `git filter-branch`, then rebased. The memory note
  "Decision IDs collide" predicted this.
- **axe does not measure text over a gradient** (confirmed, W7, K228). axe-core 4.14 files such
  text as `incomplete` (`bgGradient`). It does the same for an ink that equals its background
  (`equalRatio`). The suite's helper reads only `violations`, so both pass silently. The paused
  row's text over the band now has an e2e that computes the ratio itself. The token gate holds
  every ink on every band and hover.
- **The 12% hover failed contrast** (confirmed). Green's ink on a 12% hover was 4.39:1. John
  chose 8% for every colour (K229), as hex tokens the gate measures.
- **John's answers:**
  - A rest day adds 1 to the run.
  - Paper prints no band.
  - The hover is 8%.
- **Where the band ends was settled by John trying it** (K230), in two rounds on the local
  preview:
  - On a desktop, the foot first reached below the last row's rule by half the space above the
    name, then by three quarters (13px at 1440 wide).
  - On a phone, a continuous band looked cramped against the name lines and rules. Each rest
    day became a rounded box in each cell, with room round it.
  - The foot and the phone boxes are pseudo-elements on day cells, which hold no words. So the
    print guard test was narrowed: the band stays screen-only, and a pseudo-element may sit only
    on a day cell (`src/styles/__tests__/print.spec.ts`).
- **A unit test caught my own regression** (confirmed). After K230 I ran only the component
  tests and missed that the print guard failed. The full `test:coverage` run caught it. The full
  suite is the check, not a subset.

## 4. Verification

All observed on the branch, 2026-12-06:

- API: ruff, format, mypy, `coverage run -m pytest` and the coverage report all exited 0.
  `pip-audit` found no known vulnerabilities.
- Web: lint, format, type-check and build passed. `test:coverage` ran 2666 tests in 120 files,
  all passing, with 99.63% statements covered.
- Design gate, tokens.css current and the app icon check all passed.
- e2e: 199 passed. The touch fling test flaked once and passed on rerun, a known flake.
- John tried the build on the local preview, on a copy of his data at schema 25, and said "it
  looks good".
- A fresh review of the whole diff found no defects at 80% confidence.

## 5. What is deliberately not done

- **A weekly rest goal.** It was decided against in the mockup: rest is a choice, not a target.
- **The band on paper** (John: "No band on paper").
- **A paused row's band on a phone** stays a strip across the row, not boxes. A paused row on a
  rest day is rare.
- **Low follow-ups** were filed, not fixed:
  - [JOH-24](https://linear.app/johnmathews/issue/JOH-24): three e2e blind spots.
  - [JOH-25](https://linear.app/johnmathews/issue/JOH-25): stale token notes, §4.38's order,
    and a hover held by source order.
  - [JOH-26](https://linear.app/johnmathews/issue/JOH-26): the import summary's zero counts.
  - [JOH-27](https://linear.app/johnmathews/issue/JOH-27): two rare edge cases in the rest
    write.

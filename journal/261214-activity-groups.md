# Moving rows and activity groups

> Purpose
>
> Records how Edit plan's rows came to move by a grip (K276, 2026-12-14), and the calls made
> where the decisions and the mockup `261214-activity-groups` left a gap.

## 1. The work

John decided K274 to K280 on the mockup (docs/decisions.md §4.44, §4.45). This entry covers the
build in two units: W3 moves rows in Edit plan (K276), and W4 adds groups (K277 to K280).

## 2. Moving rows (K276)

Each row of an ordinary tracker's grid in Edit plan has a 44px grip: in the page's left margin on
a laptop, at the end of the name's line on a phone. The mockup's measures carried over: the lift
in `panel` with the overlay shadow, the other rows sliding 160ms to open the gap, 240ms per arrow
press, 160ms to settle, and the page scrolling 8px a frame within 56px of the window's edges.

The grid is a `<table>` whose rows are `display: contents` on screen, so a row can't be moved as a
box. The drag translates the row's cells instead (`--row-dy`), and the lift is a separate overlay
sized to the union of the cells. The arrangement itself is plain data (`src/lib/rowOrder.ts`), so
the tests cover every move without a layout.

The order is the week's plan order, saved through the trackers store's `arrange` like any plan
change. A week with no plan of its own carries it (K127).

### Calls made

- **Focus leaving a carried row puts it down where it is.** The mockup did not say. Putting it
  back would lose the moves a person made before tabbing away; putting it down keeps them, and the
  live region says so.
- **A mouse drag doesn't focus the grip.** Focusing it drew the focus ring after every drag.
- **Picking up another row puts the first one down.** Only one row is carried at a time.
- **The grip on a phone sits at the top of the name line** (`self-start`), so a two-line name
  doesn't push it down to the middle.

## 3. Checks

Vitest covers the arrangement (`rowOrder.spec.ts`), the store's `arrange`, the grid's keyboard
and pointer paths with measured rows (`TrackerGridArrange.spec.ts`) and the section's live region.
The e2e (`e2e/arrange.spec.ts`) moves a row by keyboard and by mouse on a laptop, and measures the
phone's grip.

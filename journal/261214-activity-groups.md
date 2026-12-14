# Moving rows and activity groups

> Purpose
>
> Records how Edit plan's rows came to move by a grip (K276) and how activities came to fold into
> groups (K277 to K280), on 2026-12-14, and the calls made where the decisions and the mockup
> `261214-activity-groups` left a gap.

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

## 3. Groups (K277 to K280)

A strength or mobility item may carry `group`, a name of 1 to 40 characters. Items with the same
group sit together in the plan, where the first of them is, and fold under one heading row in the
week. Folded, the heading shows the group's name, its items' names and a box a day with the day's
sets added up, in the best mark's pen. A press opens it, and its items follow, in from it with a
rule. Each device keeps its own open groups; a group starts folded.

A group is made two ways: in Edit plan, by letting a row go over another row's middle ("Group with
Deep Squats", "Add to Push Ups"), and on the activity page, by the Group field. The API stores the
group inside the plan's JSON, so no migration was needed, and `add_item` and `update_item` take it.

### Calls made

- **"4 activities", not the mockup's "variations",** in the Group field's list: a group can hold
  activities that aren't variations of one exercise (Dead hang and Active hang).
- **The keys move rows but don't group them.** The Group field is the keyboard's way to make a
  group, and it says in words what grouping does. A member at its group's edge leaves the group by
  the arrow keys, as a dragged one does.
- **Group names match whatever the case.** "push ups" joins "Push Ups" and takes its spelling.
- **A group named after a row is cut to 40 characters,** since an item's name can be 80.
- **The folded boxes are hidden from screen readers,** as the mockup had it. The heading's button
  names the group and its items, the words on show first ("Push Ups: Push Ups, Sideways. A group
  of 2."), and opening it reads each item's days. The " · " between the names is drawn by CSS, so
  the text matches the button's name (axe's label-in-name rule).
- **A group's name counts code points,** as the API does, so 40 emoji fit on both sides.
- **The cache kept its `-v10` name.** An older tab that wrote the cache back would drop the groups
  and nothing else; the earlier bumps guarded marks, which an old tab could empty.
- **Only strength and mobility.** A programme's plan is its programme's, so it has no groups;
  cardio and food have none.

## 4. Checks

Vitest covers the arrangement (`rowOrder.spec.ts`), the store's `arrange`, the grid's keyboard
and pointer paths with measured rows (`TrackerGridArrange.spec.ts`) and the section's live region.
The e2e (`e2e/arrange.spec.ts`) moves a row by keyboard and by mouse on a laptop, and measures the
phone's grip.

For groups, Vitest covers the group rules and moves (`rowOrder.spec.ts`), the day's summary
(`groupDay.spec.ts`), the open state (`openGroups.spec.ts`), the store's `setGroup` and sync
(`trackers.spec.ts`, `syncGroups.spec.ts`), the folded and open rows with drops onto a row
(`TrackerGridGroups.spec.ts`), the Group field (`GroupField.spec.ts`, `ItemPage.spec.ts`) and the
export's parity case (`fixtures/transfer/parse/groups.json`). Pytest covers the API's check, the
MCP tools and the reports. The e2e (`e2e/groups.spec.ts`) groups two activities by a drag, folds
and opens the group, runs axe on a folded group in both themes, measures its numbers on each pen,
and measures the phone's indent and rule.

# Edit plan at the view's size, renaming a group, and the ring after a press

> Purpose
>
> Records the fixes John asked for after trying groups on the live site (K281 to K283, 2026-12-14),
> how each was found, and the calls made where his words left a gap.

## 1. Edit plan at the view's size (K281)

On a laptop in Last 14 days the view's rows are about 77px at 1280×800 and its boxes 53px: the
tallest a row may be is 1.25 × a day's width, and fourteen days make a day narrow. Edit plan shows
the Mon–Sun week, and outside the planner's screens main.css gave every row a fixed max(76px, 100u),
100px at 1280×800, with seven wide days, so its boxes grew to 85px and rows fell off the screen.

Measured with Playwright across Mon–Sun, Last 7 and Last 14 days, 0 to 12 extra rows, at a laptop,
a larger laptop, a narrow window, an iPad held upright, a phone upright and a phone on its side:

- Folded (phones, an iPad upright) the sizes already matched: the day columns are a week's width
  in both, and the box row's height is fixed.
- Unfolded, the view's row is the least of three: its tallest (82u, or 1.25 × a day's width), a
  share of the screen, and at least the height of its own content. Edit plan now takes the same
  rules, with the tallest worked out from the view's day count (`--view-days` on the root, set from
  `windowLength`), and its screens fill the same way (`edit:` beside `full:`). Its boxes stop at 86%
  of the view's day width (`--mark-max`).
- That matched every case but one: a tracker of five or six rows that share the screen on a larger
  laptop came out 1 to 3px shorter, since Edit plan's bar, title controls and foot leave less of
  the screen than the week's band. Rather than restyle Edit plan's spacing, the view's row height
  is measured per tracker as Edit plan opens (`src/lib/viewRows.ts`, from App's sync watcher on
  `configMode`, before anything re-renders) and held there. With that, all 168 cases matched.

### Calls made

- **A change of width in Edit plan forgets the measured rows,** and the rules size them again: the
  measurement was for the old width. A change of height alone keeps them, so a phone's toolbar
  coming and going moves nothing.
- ~~A phone on its side at 760px or wider matches too, through the measured rows.~~ Wrong, and
  so was "all 168 cases matched": the probe measured one row's day cell, not the rows' pitch, so
  it missed a folded row's name line, and Chromium holds a grid row at its `max-height` where
  content overflows it. Section 4 has what John's phone showed and the fix (K284).

## 2. Renaming a group (K282)

John picked the approach: the heading's name becomes the activity page's TitleField in Edit plan.
The heading's button can't hold an editable field, so in Edit plan the button holds the chevron
alone and keeps its name ("Bear Crawls: Push Ups, Lizard. A group of 2."), and the activities'
names under it are `aria-hidden`. A press on the name edits; a press anywhere else on the row still
opens or folds the group.

The rename goes through the trackers store's `arrange`, as the Group field's `setGroup` does: the
week on show's plan gets every item of the group renamed, and later weeks carry it forward. Sync,
export and the API see the new `group` values like any plan change.

### Calls made

- **A taken name joins the two groups.** It is what typing that name in the Group field does, so it
  needs no new rule or message. The merged group keeps the other group's spelling, with the renamed
  activities at its top.
- **A name past 40 characters keeps its first 40,** as a group named after a dropped-onto activity
  does, rather than showing an error inside a row.
- **An empty name puts the old one back,** on Enter and on a click away: a group can't be unnamed
  from its heading (the Group field takes an activity out of its group).
- **The name is a free Tab stop,** like the grips, rather than a control parked behind F2: it is
  what Edit plan is for, and its arrows must move the cursor.
- **Enter and Escape put focus on the heading's button,** so a keyboard user stays on the row; a
  click away leaves focus where the click put it.
- **A renamed group stays open or folded** on this device, by moving its open state to the new key.
- **No MCP tool:** `update_item` already sets `group` on each activity, so a rename over MCP is one
  call per activity. A rename tool can come if it's wanted.

## 3. The ring after a press (K283)

Reproduced in Chromium with Playwright. A mouse click on the heading leaves focus on its button
without the ring, as it should, and neither a re-render, Edit plan opening by a long press nor a
wheel brings it up. A key does: E (Edit plan) pressed with focus on the heading rings it, and in
Edit plan the heading keeps focus, so the ring showed on the folded week, the open week and Edit
plan. A DayMark and a day's name have the same problem.

`useShortcuts` now notes the element a pointer press focused and blurs it when a shortcut runs.
Focus that a key moved is left alone, so Tab and the grid's arrows still show the ring.

Left as it is: with focus on a folded group's heading, ← and → stay in the grid, which has no cell
to move to along that row, so they do nothing (and the ring shows, since a key was pressed). The
week moves by ← and → only when focus is outside a grid (K133).

## 4. Edit plan on a phone on its side (K284) and the page's title there (K285)

John tried the build on his iPhone on its side, in Last 14 days. Edit plan's rows were taller than
the view's: each item's chips and note were back under its name (the view's `short:` hid them, but
`short:` only reached the week's screens), the whole bar sat at the top, and the title line with
Delete tracker took the rest, about 40% of the screen. Measured in Chromium at 750×340 (folded, as
an iPhone leaves the page): a row was 79px in Edit plan, 102 with a note, against the view's 66.5,
and the bar and title took 243 of 340px. The name line was also 1.5px taller in Edit plan
everywhere folded, from the grip's 44px target reaching 10px past a 22.5px line.

- `short:` now covers Edit plan's screens too; the grid's corner title moved to `corner:`, which
  stays the week's only. The grip reaches 11px past its line. Row pitch is now equal, view and Edit
  plan, at 750×340, 667×375 and 844×390, with chips, notes, a group and the programme tracker, and
  on a laptop, a narrow window, an iPad and an upright phone (e2e `short-screen.spec.ts`,
  `edit-size.spec.ts`, `programmes.spec.ts`). WebKit on the Mac agrees.
- The bar stays out of sight in Edit plan on a short screen. The handle, "Week and actions" there,
  brings it down over the screen; a press outside it or Esc puts it back.
- First try: the title line kept the view's and the daily target, Add and Delete tracker went on
  a line under it. John: "Edit mode is still too big": two rows on the first screen against the
  view's three. So the line is now the view's alone: the pen, Add and More as 44px icons reaching
  past it, and More's Menu holds the daily target (kept open as it steps) and Delete tracker. I
  put the target behind More rather than on the line: at 667px the first tracker's half for its
  page title can't hold "− 3 per day +" beside a long date. Where the week doesn't fold (≥760px)
  the header lies over the grid's corner as the view's title does.
- Measuring the first row's top, not just the pitch, found one more: at 844×390 the view itself
  pushed the days' names 11px off the top. Fourteen narrow days made a row's tallest (49px) less
  than its least (52px), the grid's max-height counted rows at 49, and the grid, centred in it,
  overflowed upward. `--grid-row-max` is now held at least `--grid-row-min`. The first row now
  stands at the same y in view and Edit plan at 844×390, 750×340 and 667×375, with Strength first
  and with a programme tracker first, and as many rows show (e2e).
- Reka's Menu presses an item again on the pointerup after a select that kept the menu open, so a
  step went 3 → 5; the stepping items mark their pointerup handled.
- John's "Week 51 on the second tracker": that screen above Strength was the wrap copy of the
  last tracker, Beginner 5×5 (K92, K100); Strength is his first.

**K285 (John's option A).** The first tracker's line ends with the bar's title, `barLabel`, so it
follows the strip live and in Edit plan says the week. It is in the section title's type, 21.6px
there; the longest, "31 Dec – 13 Jan 2027", fits beside the handle down to 568px. It is
`aria-hidden`, since the bar's title, out of sight but in the tree, stays the page's. The tracker's
name stops 52px short of the middle and is cut with an ellipsis if it must be. Where the week
doesn't fold (≥760px) the title sits in the grid's corner and there is no line for it, so no copy:
a call for John if an Android phone that wide wants one.

**Week 50.** Not reproduced. From the strip, Edit plan edits the week holding the strip's last day
on show (`stripLive`, K252). At the strip's end on a Monday that is today's week, opened on its
side or turned from upright, in Chromium and WebKit; an e2e holds it. Week 50 means the strip had
rested on Sunday 13 December or earlier when Edit plan opened (strips rest on one shared day, and
come back to it after Edit plan or an item's page), and with the title out of sight nothing said
so. K285 now shows it.

Found on the way: the planner's wrap copies (K92's `data-wrap-copy`) are `[data-planner-screen]`
too, so `measureViewRows` now skips them, and the e2e helpers count only real screens.


## Wrap-up review fixes

A code review of this work found four bugs. Each is confirmed by a test that fails without the fix
and passes with it.

1. **A row carried by keyboard outlived Edit plan.** Space and ↓ on a grip, then E, left the
   unsaved order and the lift on the week. The next Space on a grip in Edit plan saved that old
   order, even after another week came on show or a sync brought a newer plan, and put the old
   fields back (a weight, a name). Two fixes. `useRowArrange` has a `cancel()` that puts a carried
   row back unsaved, by key or by pointer, and TrackerGrid calls it when Edit plan closes, when
   another week comes on show, and when the items change from outside. Items that come again as
   the same objects (a recompute) keep the carry. And `trackers.arrange` now takes only the order
   and each item's group from the list it is given: every other field is the week's own item, by
   id, so a stale list can't revert a field. Vitest: `TrackerGridArrange.spec.ts` (Edit plan
   closed, another week, a sync, an unchanged recompute, a pointer's drag) and `trackers.spec.ts`.
2. **Tab out of a renamed group's name dropped focus to the page.** The rename changes the row's
   key (`g:<name>`), Vue draws the row again, and the grip Tab had reached is gone. TitleField's
   `blur` now carries its `FocusEvent`. When focus went to another control in the same row,
   GroupRow sends that control's `data-slot` with `rename`, and TrackerGrid focuses the same
   control in the new row. Vitest, and an e2e in `groups.spec.ts`: Tab from the name lands on the
   grip, which keeps focus after the rename.
3. **A stale rename target sent focus to the wrong group.** `renamedTo` was module state that only
   Enter and Escape cleared, so a click-away rename of Alpha to Gamma, then Escape in Beta's name,
   put focus on Gamma. The target now travels with the event (`rename`'s `follow`), and Escape or
   an unchanged Enter focuses its own heading. Vitest.
4. **The API trimmed group names differently from the app.** Python's `str.strip()` keeps U+FEFF
   and takes U+0085 and U+001C to U+001F; JavaScript's `trim()` does the opposite. `js_trim` in
   `validate.py` trims exactly JavaScript's set (checked against Node over every code point), and
   `normalise_group`, `_group_problems`, the edits' `group` field and `_group_key` use it. The
   shared `fixtures/transfer/parse/groups.json` has a case of each kind, read by both Vitest and
   pytest; pytest also covers `js_trim` and `update_item`.

No decision ID: these restore what K276 and K282 already say. What John can notice is that a row
carried by keyboard when Edit plan closes is put back, and focus no longer drops after a Tab-away
rename.

## Wrap-up: docs audit and follow-ups

- **Docs audit (confirmed, by reading the docs against the shipped code).** The `group` field was
  missing from the item shapes in `docs/architecture.md` and `docs/api.md`, from `week_summary`'s
  and `item_history`'s fields and from the MCP field list; `tracker-open-groups-v1` was missing
  from the storage table; today's specs and the `groups.json` fixture were missing from
  `docs/development.md`; the README had no bullets for new activities on top, grips or groups; and
  the Header and PlannerScreen cards didn't mention K274. All fixed in the wrap-up's docs commit.
- **CI on `main` for the morning's push failed once (confirmed, CI log).** Every test passed, but
  Vitest exited 1 on five unhandled `scrollIntoView` errors from the Group field's arrow keys, which
  jsdom lacks; the local run had exited 0. A stub in the Group field's spec fixed it (1264826).
- **Follow-ups filed on Linear, all Low:** JOH-35 (the GroupRow card's preview spills sideways at
  375px), JOH-36 (Edit plan keeps the view's row height after a height-only window change) and
  JOH-37 (a phone wider than 760px on its side never names the days on show).

## What is deliberately not done

- The Week 50 report: Edit plan opening on the week before today's could not be reproduced in
  Chromium or WebKit, so nothing was changed for it. A test covers the Monday case; the best
  explanation (suspected) is that the strip had stopped on the Sunday before, with no title on
  screen to say so, which K285 now shows.
- The daily target and Delete tracker sit behind More only on a phone on its side; elsewhere the
  title line keeps its worded buttons.
- No new MCP tool for renaming a group: `update_item` with `group` on each member already does it.

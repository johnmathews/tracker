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
- The title line keeps the view's. The daily target, Add and Delete tracker moved to a line under
  it at 44px, words kept. **Call John hasn't made:** one line holding everything runs under the
  handle at 667px unless Add and Delete become bare icons; I kept the words and the second line
  (about 52px). At 750×340 the header now takes 104px and the bar none, against 243px before.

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


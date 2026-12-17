# Edit, Work and Add by the week

> Purpose
>
> Records how Edit plan came to open from a button by the week, and Work and Add moved onto the
> week's line, with the even-week shade made a setting and a long list tightened (K292 to K303),
> then John's rounds two to five on the week's icons, Edit plan, the modals and a compact activity
> page with a Labs choice of section look (K304 to K331), all on 2026-12-17: why, what was built,
> what was found, and what is still open. Final: shipped to main in one push.

## 1. The request

John, on 17 December: "we need to change how the user goes in and out of edit mode on both
dekstop and mobile. i want to remove the "long press" feature and just have a normal button/icon
to toggle edit/normal mode." The toggle "can sit at the same height as the week number". The
"work" link "should also be at the same height as the week number, and should be an icon -
probably a graph going "up and to the right"". The hidden Add under the last row was to go, for
"an "add activity" icon (probably a `+`) at the top of the screen at the same horizontal level as
the week number".

On a phone on its side he sent a screenshot of the stripes: "i dont like the horizontal stripes".
They came from the even-week shade (K248), so he asked to "remove that rule for now (or add it as
a ui option in settings) but by default lets have all weeks having the same background shade".
He also asked for a list taller than the screen to tighten, since scrolling "feels like it
shouldnt be necessary".

## 2. The answers and the picks

Four questions came before the mockup:

1. The double-click on empty space and the grab bar, which also opened Edit plan: "Remove both
   (Recommended)".
2. The shade: "Settings switch, off".
3. A programme tracker's "Week 3 of 8 ›": "Same up-trend icon (Recommended)".
4. Which screens tighten: "Any screen that overflows (Recommended)".

The mockup `261217-week-header-icons` asked three more, and John took the recommended option of
each: 1A (the edit toggle on the left of the week, Work and Add on the right), 2A (the same
toggle, pressed, at the start of Edit plan's bar) and 3A (how much a long list tightens).

After the first unit, a phone on its side 760px or wider still drew its title in the grid's
corner, and John chose "Title line above grid (Recommended)", as on the narrower short screens.

## 3. What was built

- **W1, the edit toggle** (K292 to K295). The long press, the double-click and both handles went
  from `barReveal.ts`, which now keeps only Escape out of the floating bar and the bar's shared
  state. The toggle is an IconButton with a new pressed state. On a phone on its side it starts
  each tracker's line, and in Edit plan each line ends with "Week 51 ⌄", which brings the bar
  down.
- **W2, Work and Add by the week** (K296 to K300). The band's right end carries the tracker on
  show's Work and Add, from one source (`trackerLinks.ts`) shared with a short screen's title
  line. IconButton gained a link form. The blank-space Add and its spec went. Every short screen
  now has the title line above the grid, and the bar brought down there wraps in two rows.
- **W3, Shade even weeks** (K301). A portable setting, migration 28 (`settings.shade_weeks`,
  nullable, 0 or 1), left out until set and read as off. The Switch sits under Week view on
  Settings' Appearance tab.
- **W5, focus back** (K302). A test proved that, with Add in the band, Back from the new item page
  left focus on the page's body without App's new lookup. Back from an overview the band's Work
  opened now lands on that icon too.
- **W4, the tightening** (3A, K303). `tightList.ts` marks a tracker's screen `data-tight` when its
  list, measured untightened, runs past the window under the band. Upright, 4px above each name
  and 52px lines of boxes: seven of nine rows whole at 390 × 844, against five. On its side, 46px
  rows: five whole and most of a sixth at 844 × 390. On a laptop the 48px floor moved nothing,
  since a row's own content holds it taller, so round two asked again (W10).
- **W6**, this record: the decisions, the docs, the design system's cards and the style guide.

## 4. Round two: John at the preview

John tried the first build on his laptop and sent seven notes:

1. "the size of the new icons at the top left and top right seems a bit small compared to the
   scale of other elements on the page"
2. "when i click + id like the add activity screen to be a modal, and `esc` should close the
   modal."
3. "the edit and + buttons should be next to each other because they are conceptually similar.
   the `work` link should be separate."
4. "the `back to the week` link is awkward - lets replace it with a back arrow or something that
   is well designed. maybe "view tracker" is better than "back to week"."
5. "when i click the edit button and im in edit mode the size of the elements in the navbar seems
   too big. ... the size of the icons in the navbar in edit mode should always be harmonious with
   the size of ui elements in the main section of the view."
6. "in edit mode, lets make the "add exercise" and "delete tracker" buttons icons like all the
   other buttons on the view."
7. "in edit mode, the pencil button next to the trackers title is not necessary because the
   design language of the entire app now is in-line editing."

The mockup `261217-edit-plan-icons` (https://claude.ai/artifact/WsHw8wwjDs4z14ESwqpRk3) asked seven
questions. John picked Q1 A (✎ and + together on the left, Work alone on the right), Q2 A (one
icon size; the bar keeps 14px names and takes the band's height), Q3 A (+ and a bin on Edit
plan's line), Q4 B (Add in a panel from the right, the week still in sight), Q5 A (an activity's
page in the same panel), Q6 A (an arrow icon with a tooltip as the way back) and Q7 B (a long list
on a laptop sizes each row to its content).

What was built:

- **W7, the week's icons, the bar and the tracker's line** (K304 to K310). The band starts with ✎
  and + and ends with Work. IconButton gained a `week` size, 30px in 48px targets on a laptop and
  a phone's 26px in 44px, which the band, Edit plan's bar, the title lines and the arrows back
  share. The bar is the band's height (85px at 1280 × 800, 108px before), its names 14px, so
  the days' row no longer moves as Edit plan opens. Edit plan's line ends with + and a bin, and
  the title is a TitleField: no pen. The daily target now follows the title on a laptop, because
  the arrow back took the line's middle. `edit-plan-line.spec.ts` is new.
- **W9, the way back** (K311, K312). A Tooltip component, its card and its style guide section,
  then an arrow icon link with a tooltip on Settings, Profile, Programmes, an overview (two
  names, "Back to the week" and "Back to programmes"), Ask, New tracker and Work.
  `back-arrow.spec.ts` is new.
- **W10, a long laptop list** (K303, with W4). In a tight list on a laptop or an iPad, each row is
  its own content's height down to 48px, with 2px round a name, and every box the floor's size:
  nine of nine rows show at 1280 × 800, against six. `tight-list.spec.ts` covers W4 and W10.
- **W8, Add and an activity's page as a side sheet** (Q4 B, Q5 A, K313). John asked for the add
  screen as a modal that `esc` closes. A SideSheet component (its card, a style guide section,
  `src/components/ui/side-sheet/`, Reka UI's Dialog from the right, with a clear layer instead of a
  scrim) now holds the new item page and an item's page over the week: 480px, the window's height,
  scrolling inside, the week in sight and not moving. Esc, × and a press on the week close it, and
  focus goes back to the band's +, Edit plan's line + or the activity's name. A phone and an
  upright iPad get a full-screen sheet. The page's sections stack, Arrange sections sits beside ×,
  and Back to the week and Cancel are gone. App notes the page under the sheet on its history
  entry (`trackerPanelOver`), so a reload, Back and a link from outside work. `item-panel.spec.ts`
  and `SideSheet.spec.ts` are new, and ItemPage's and `item-page.spec.ts`'s specs changed.

### Round three (W11)

At the second preview John wrote "everything else looks good!" and asked for three changes to Edit
plan: "lets remove the blue bar when in edit mode"; "when in edit mode lets not have the "Edit
icon" filled in it can be the same as when in normal mode"; and "the trash (delete tracker) and
the "add activity" can go up into the navbar. add activity can go next to add tracker". He named
the look, so there was no mockup.

- **K314.** The blue line along the top is gone on every screen. The `edit` token stays in
  tokens.json, marked retired, so tokens.css is unchanged.
- **K315.** The pressed toggle draws as on the week, ink-secondary with the tile on hover. It keeps
  `aria-pressed="true"`. IconButton's pressed look is gone; nothing else used it.
- **K316.** The bar holds Add ("Add exercise") and Delete tracker right after Add tracker, for the
  tracker on show. `useTrackerOnShow` follows the tracker, and WeekHeader and AppNavbar share it.
  `useDeleteTracker` asks the question for the bar and for a short screen's More menu.
  - After a delete, the page rests on the tracker that takes the screen, and focus stays on
    Delete tracker.
  - The new item sheet puts focus back on the bar's Add when it closes.
  - A short screen's bar holds neither, since it is out of sight there, so each line keeps its +
    and More.
  - The name "Delete Strength" from the brief failed axe's label-in-name rule once the bar showed
    "Delete tracker", so the name is "Delete tracker, Strength".
- **K317.** At 390px, Edit plan's seven actions shrank to 47px each and their names ran together.
  An action is now never narrower than its name, and the actions wrap onto a second row, so the
  bar is 213px tall instead of 140px. The same change fixed 375px with Ask on, where Programmes
  ran past its box before W11. On a laptop the nine actions pushed Profile 68px past the window
  at 1280 × 800 with Ask. In Edit plan a laptop's actions are now as wide as their names, at least
  48u, so they keep one row there. Under about 1240px with Ask (1150px without), or on another
  week, they wrap onto a second row.
- **A test artifact.** Playwright's `click()` on the sticky bar scrolls first, which on the
  screens moves the page to another tracker and so changes what the bar's actions are for. A
  pointer click doesn't. The tests press the bar's actions by their coordinates, or use the
  keyboard to change the week.

### Round four, W12 (K318)

John's fourth-round notes 2 and 4. He called two help lines on the activity page superfluous, and
said Edit plan's bar doesn't need "Add exercise", since the + at the top left of the tracker adds
an activity.

- The activity page loses "Activities with the same group fold together under its name in the
  week." for good, and with it the Group field's `aria-describedby`. It loses "Notes and details
  for this week. An edit carries on into the weeks after it." on this week and on a later one. The
  line stays on an earlier week, where an edit changes only that week, and on the new page, after
  an add and for an item not in the week, which say other things.
- Edit plan's bar loses Add. It holds Add tracker, Delete tracker, then the rest: seven actions,
  eight with Ask. The A key in Edit plan opens the new item page for the tracker on show, as the
  week's + does, and closing it puts focus on the edit toggle in the bar. Back from the new
  tracker page, focus goes to Add tracker. A short screen's lines keep their + and More.
- K317's fit has more room: on this week the actions keep one row down to about 1070px with Ask
  (980px without), measured in Chrome, where it was about 1240px (1150px). Another week wraps
  under about 1360px with Ask.
- The unit tests went red first (12 failing). The e2e specs were edited after the code and then
  run green.
- In Edit plan on a laptop the band, and so its +, is out of sight under the bar, so the A key is
  the one way to add there. John to confirm that is what he wants.

### Round four, W13 (K319–K322)

The mockup `261217-modals-and-fields` asked three questions, and John picked Q1 C, Q2 A and Q3 A.
On Q1 he added: "C, and the layout of the elements in the modal should make good use of the width
of the modal. in this exaple - i dont like the empty space under the "this weeks plan" title."

- An activity's page, the new activity page and New tracker open in one centred modal over the
  dimmed view on a laptop: PageDialog, the Dialog card's new Page size (K319). It is 960u wide
  and the window's height less 48u at each end. The kind is its title, in its head beside Arrange
  sections and ×. `trackerPanelOver` keeps Back and a reload working, as with the side sheet.
- The SideSheet went from the app, the system, checks.json, the style guide and the docs.
- John's amendment became two-column rows (K320). C's 240px heading column went: each heading
  sits above its content. A section is full, wide or half, and `sectionRows` pairs them in their
  arranged order. Measure (272px at 1280) does not fit beside its label in a half column, so the
  plan with Work takes a full row, the fields 8 parts and Work 5. A new exercise's plan is wide,
  beside Notes. A container query starts the two columns at a body 800px wide.
- Q2 A is the label column (K321). ItemPage provides `LABEL_COLUMN`, and TextField,
  SegmentedControl and GroupField then lay the label at the left. On a phone only Measure wraps
  under its label at 390px.
- Q3 A is New tracker's list (K322). A modal on a laptop, `#/new-tracker` is an overlay address
  there; folded it stays a page, with the list under the form. Escape closes it on the page too.
- Tests went red first: 46 unit tests failed in 8 files, and the new `e2e/modals.spec.ts` failed
  13 of 20. The 7 that passed cover closing and axe, which the side sheet already did.
- Two calls are the build's, not John's. The modal is named by its title ("Exercise"), not by the
  activity's name. New tracker's modal is as tall as its content, not the window's height, to
  avoid a large empty area under the short form. John to confirm both.

### Round five, W16 (K323, K324), 2026-12-17

John's fifth-round notes 1 and 6. Note 1: "the add activity view - remove the "Name it to add ..
saves as you go." phrase." Note 6: "I want <esc> button to be like a back button, going back the
tracker view." Asked which pages, he picked "Every page".

- The new activity page has no line under its name (K324). The line after an add, an earlier
  week's line and the line for an item not in the week stay.
- Esc goes back from Settings, Profile, Ask, Programmes, an overview, the builder and a Work page
  (K323). `useEscapeBack` presses the page's own Back, marked `data-page-back`, so Esc and Back
  share the history step and the focus return. A nested page goes back one level: an overview
  opened from Programmes goes back there, and the builder asks "Leave without saving?" first when
  it has changes. An open menu, popover, dialog or confirm takes the first Esc. A tooltip does
  not, since it goes with the page; K312's test now checks that Escape hides it as the page goes.
- Ask keeps a typed question in its store while the app is open, so Esc from the question box
  loses nothing. A reload still loses it, as before.
- Tests went red first: the composable's spec failed to load, with no module yet, and 2 tests
  failed on the removed line. The e2e specs came with the code. One run of the Settings case failed under load:
  Esc came before the page had drawn. The test now waits for the heading.

### Round five, W17 (K325), 2026-12-17

Shown three ways to set the activity modal's sections apart (A tiles, B dividers, C header bands),
John answered: "lets make a "labs" tab in the  settings view, where a user can choose between these
three options in the app and see it in real life."

- Settings has a Labs tab, last, with one row: Activity sections, Tiles | Dividers | Bands (K325).
  The pick is the account's `sectionLook`, added as migration 29 (`settings.section_look`, NULL
  until set) and carried as `shadeWeeks` is: left out until set, an unknown value keeps the saved
  one, and the export and import carry it. The planner store has `sectionLook` and
  `sectionLookKnown`; the activity page (W15) reads the store.
- The other tabs have no lede, so Labs has none either.
- Tests went red first: pytest for the migration, the validation and the round trip, then Vitest
  for the store, the tab list and the Labs tab, then `e2e/labs.spec.ts`, which picks Dividers,
  waits for the write and reloads.
- The preview's API runs on a copy of the data and needs a restart to run migration 29.

### Round five, W15 (K326–K331), 2026-12-17

John's notes 2, 3 and 5 went to the mockup `261217-compact-activity-modal`. His picks: all three
looks, chosen in Labs (W17); "A Table (Recommended)"; "A Two lists (Recommended)"; and "Keep both
(Recommended)" for the name and Group in the head and Remove under the plan.

- The activity modal is compact (K330): text 16u, headings 18u, the name 28u, controls 36u, a 112u
  label column. On a laptop the kind, the name and Group sit in the modal's head, and the modal is
  as tall as its content. PageDialog gained `compact` and `sectionLook`, and two more places for
  the content to teleport into, `name` and `beside`. The teleports defer only when the head is the
  target, so a page without a dialog (the style guide, unit tests) mounts at once.
- The sections sit in two columns, each a list (K327). Arrange sections shows one list per column,
  with a move across. The arrangement keeps the left column as `left`. The order alone can't hold
  the columns (24 orders against 120 two-column arrangements). The API's normaliser keeps only
  `order` and `hidden`, so a column move holds until a reload. That needs an API change, which
  the brief said to report before making. `itemPage.ts` lost `sectionRows` and its spec.
- The plan's numbers are a table (K328). Weight's kg is a box with "kg" in it (K329). Remove sits
  under the plan with no heading (K331). The three looks are drawn in main.css from
  `data-section-look` (K326). A met count on a tile is `ink` with a `pen` underline.
- Fit at 1280 × 800, need against 704px: tiles 427 (new) and 700 (Squats with Work and eight
  weeks); dividers 371 and 655; bands 397 and 663. The Work chart kept its 16px labels at 158px.
- Tests: the two-column helpers went red first in `itemSections.spec.ts`. ItemPage, ItemPageNew,
  TrackerSection, App, PageDialog and GroupField specs follow the new places. The new
  `e2e/activity-modal.spec.ts` measures the fit, the looks, the contrast, the two lists and the
  phone sheet; item-page, item-panel, modals and steps-and-run were updated.
- W18: the API keeps `left` (K327), so a column move survives a reload. `item_sections.py` and the shared fixture follow the client; `e2e/item-page.spec.ts` checks the columns after a reload against the mock, and `api/tests/test_api.py` covers the real normaliser.

- Before the push, the full Vitest run failed three print tests: W15 had added a second
  `@media print` block above main.css's own, and `print.spec.ts` reads the first. W15's print rules
  now sit in the one print block.

- CI on main then failed one browser test, twice: on an upright phone, "22–28 September 2025"
  set a size smaller ran 4.5px under the Work icon. Linux hints glyphs, so text narrows less than
  in proportion to its size, and the title was scaled once by room over width. It now measures
  again until it fits (K300's fit, `WeekHeader.vue`), with a unit test that narrows the way Linux
  did. The Mac drew it to fit, so the local run passed.
- The second run on main was cancelled at the e2e job's 15-minute limit, at test 328 of 381: the
  suite had taken 13.5 minutes on the first run, and a slower runner went over. The limit is now
  25 minutes.

## 5. Found along the way

- Edit plan's bar, brought down at 844 × 390, was 922px of content in one row, and the toggle
  added 40px. Laying it out as folded on every short screen fixed it (K299).
- A press that focused a control in the pinned band scrolled a touch screen up onto the copy of
  the last screen. The band's and the bar's controls no longer take focus from a pointer.
- Tab into the band made Chrome scroll the page back towards the first screen; the band now puts
  the page back where it was.
- At 390px a long week, last year's "22–28 September 2025", ran under the icons. It now moves
  over and shrinks just enough (K300).
- One full e2e run failed `axe › the overview's Work tab, light` once and passed on rerun. Watch
  it in the full local CI run; by the project's rule, a test that flakes again is removed.
- TitleField's keyboard focus ring never drew: `outline-none` also sets the outline's style to
  none, which `outline-2` doesn't undo. The ring now names its style (`outline-solid`).
- The tight mark was decided again when the screen or the grid changed size, but a laptop's
  screen as tall as its list kept both sizes in a taller window, so the mark stayed on. It now
  decides again on the window's resize too (W10).
- Edit plan measured and held each tracker's rows as it opened (K281). A tight laptop list's rows
  are each their own height, so `viewRows.ts` leaves them alone.
- A Tooltip teleported to the end of the page sat outside every landmark, which axe reports; it
  renders next to its control.

## 6. Still open

Shipped to main in 132b2c7 after John's look at the preview ("looks great. lets ship it",
2026-12-17), with every CI step run locally first. What is left:

- **Filed in Linear:** JOH-46 (Edit plan on the last tracker may jump to the one before it when
  the week changes), JOH-47 (the A key sometimes opens Ask when an add is expected) and JOH-48 (the
  open activity's row isn't marked behind the modal). JOH-43 is closed: its "Week 4 of 8" link is
  gone (K296).
- **Labs** holds three section looks (K325, K326) until John settles on one; then the other two
  and their code go.
- **Calls John has not commented on:** the long title at phone width (K300), a tight laptop
  list's smaller boxes (K303), the daily target after the title (K309), the arrow back's place,
  round three's bar layout (K316, K317), a new row appearing when its name is entered (K259), and
  in round five Esc in a plain field going back and a tooltip not taking the first Esc (K323).
- **Tests to watch:** two axe checks (`e2e/a11y.spec.ts:186` and `:195`) failed once early in a
  full run and passed alone. The dev server logs "ResizeObserver loop completed with undelivered
  notifications" during e2e runs; no test fails on it.
- **The `edit` token** is retired but still in tokens.json (W11).

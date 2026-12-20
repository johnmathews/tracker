# The activity modal on a portrait phone

Two questions about the activity modal on a phone held upright. Question 2, the controls' height,
is open. Question 1, the plan's numbers, is decided: A, stacked rows.

**Status:** decided: Q1 A (K348), Q2 B (K349)

**Built:** K348 and K349 (2026-12-19/20). Three changes in the build. The rows come from the page's measured content width (under 440px), not a container query, so the rows' own height never feeds back. The × is 36px with a 4px touch strip round it. An iPad held upright keeps the table, whose boxes stay 44px, since its content is wider than 440px and the table would clip a strip.

**Link:** https://claude.ai/artifact/9HgnZj49nd3hh9gNKrMoDH (slug `431d8741-5aa0-44f0-bfd4-9b2996ced470`)

The page draws each phone with `proto.js` and `proto.css`, adapted from the mockup
261218-activity-modal: the ItemPage card's style block, the modal folded in the tiles look, and
the plan's fields as `PlanFields.vue` lays them out. Each phone is 390 × 844 (or 320 × 693,
Display Zoom) at real size, scaled to fit, in a light and a dark pane. Kettlebell halos is an
exercise just added (3 × 10 each side, In kg 12, three times a week; the screen John sent), Cycling
is 30 min with no distance, twice a week, and Vegetables seven times a week. `try.html` is one
phone at full size for John's iPhone, with switches for the height, the touch areas, the plan
(today's table or the rows), the kind, the theme and the width
(`?ctl=36&touch=1&kind=cardio&theme=dark&w=320`). Its boxes take typing and the choices press.

## 2. How tall should the modal's controls be on a phone? (decided: B)

**Question:** one height for every control in the folded modal: the plan's number boxes, Measure,
Sides and Weight, the kg box, Arrange sections and ×, and the foot's Add another and Delete. Today
each is 44px (K330; the TextField card's 44px; SegmentedControl folded). The words stay 16px and
the sides keep their padding. Group and the Details fields are plain words on a 28px line with no
box today, so they stay as they are. Drawn on question 1's rows at 390, for all three kinds.

John's words, 2026-12-19: "the height of each text field or button on the "add activity" view is
unnecesarily tall. lets make the padding around the text ("run", "Reps", "Each side", "In kg",
etc) between the text and the border to the button the text is on, a little less in the vertical
direction"

**In every option the touch area stays 44px:** a `::before` on each control reaches
(44 − h) / 2 above and below it, unseen (`--ctl-out`). The plan's rows of boxes keep a gap of
max(8px, 44 − h), so no two touch areas overlap. A close-up on the page shades the touch areas.

| Height (`--candidate-control-h`) | Kettlebell halos' plan tile | Whole modal content | Cycling's plan | Vegetables' plan | Gap between boxes |
| --- | --- | --- | --- | --- | --- |
| Today, 44px | 501px | 1060px | 466px | 151px | 8px |
| A, 40px | 477px (−24) | 1028px (−32) | 454px (−12) | 147px (−4) | 8px (strips 2px) |
| B, 36px | 453px (−48) | 996px (−64) | 442px (−24) | 143px (−8) | 8px (strips 4px: they meet) |
| C, 32px | 437px (−64) | 972px (−88) | 438px (−28) | 139px (−12) | 12px (strips 6px) |

Measured in Chromium at 390 × 844.

- **A. 40px.** 2px less above and below the words. The smallest step; it looks much as today.
- **B. 36px.** (Recommended: it is the "little less" John asked for, the words still have room,
  and it matches the laptop modal's 36px, K330.) 4px less above and below. The 4px strips fill the
  plan's 8px gap exactly, so the touch areas meet without overlapping.
- **C. 32px.** 6px less above and below. Its 6px strips need a 12px gap between boxes, 4px more
  than today, which gives back part of the saving. The words sit close to the edges.

Code, whichever is picked: the folded `--set-control` (main.css) and the SegmentedControl,
Button and TextField cards' folded heights, plus a touch-area rule for each. The e2e checks that
assert 44px targets measure the touch area instead.

## 1. How should the plan's numbers lay out on a portrait phone? (decided: A)

**Question:** on a narrow page, what replaces the plan's table of numbers (Sets, Reps, Times a
week; Minutes, Distance in km, Times a week; a food's Times a week) so nothing runs past the tile?
Everything else in the activity modal stays as it is. A laptop keeps the table John picked on
2026-12-17 (K328, mockup 261217-compact-activity-modal Q2 A).

**Decision:** A, stacked rows. John, 2026-12-19: "How should the plan’s numbers lay out on a
portrait phone? - A." B and C are off the page and recorded below as ruled out. Recorded as K348.

### Today

The table's columns are fixed (84, 84 and 124px; cardio 124 × 3) and it never shrinks
(`PlanFields.vue:67-71`, `w-max` at `:223`). Cardio's runs past the tile on every phone (46px at
390), and strength's at 355px or less. The body then scrolls sideways. Food's plan is a one-cell
table. At 320px the kg box drops under Bodyweight | In kg, against K329.

### Settled in every option

- The switch is a container query on the page's content width, below 440px, not on the device.
  ItemPage's root is already `@container`. A narrow iPad split view gets the narrow layout too,
  and a laptop or a phone on its side keeps the table. Cardio's table needs 404px with its tile.
- The kg box stays on In kg's line: it shrinks from 92px to no less than 64px
  (`--candidate-kg-min`). At 320 it is 84px.
- Food's plan is no longer a lone cell. A gives it one row, B the same card every kind has, and C
  the line "7× a week".
- On a narrow page, cardio's numbers read "Time" with "min" in the box and "Distance" with "km".
  Empty, a box says "Add" in ink-secondary, short for the app's "Add a distance" and "Add
  minutes", and C's line leaves the number out ("30 min · 2× a week"). The table keeps
  "Minutes", "Distance in km" and their hints. The kg box keeps its "0" (K329, as built).
- 16px text in every box, so iOS doesn't zoom in, and 44px targets. The keypads, the whole-number
  rule (K269) and save-on-leave (K259) stay.

### Options (B and C ruled out)

- **A. Stacked rows.** Each number on a line of its own, the way Details lays out its fields: the
  label in the 112px label column, a 96px box right of it in the kg box's look (K329), with the
  unit inside (`--candidate-row-box`). Measure, Sides and Weight follow, each label over its choice.
  It is 220px wide, so it can't run off at any width or zoom, and it gives each box a plain
  `<label for>`. It costs three lines for one, about 100px more in the plan's tile, and it drops
  K328's grouped table on a phone.
- **B. Field cards, two to a row.** Ruled out 2026-12-19. (It was recommended: it keeps K328's grouping and headings over the
  numbers, and it fits every kind from 320px up.) The table's skin split into cards in a two-column
  grid, 8px apart (`--candidate-card-gap`). Each card is a `<label>` holding its heading
  (`--candidate-card-pad`) over a 44px number with the unit inside, on the panel with a
  control-border edge. A press anywhere on a card focuses its box. Sets and Reps share the first
  row. **Times a week sits alone under Sets, at half width.** Alone, every box is the same width,
  the numbers line up in one column, and Food's one card is the same card every kind has.
  Spanning both columns would give one digit a box the tile's full width, and Times a week would
  change shape from kind to kind. At 320 each card is 125px and "Times a week" still fits on one
  line. It costs about 80px more than the table, an empty place beside Times a week, and a new
  card in the system (a second look beside the label column).
- **C. A line that opens a sheet.** Ruled out 2026-12-19. The plan in one line, as the week's chips say it: "3 × 10 reps
  each side · 12 kg · 3× a week", "30 min · 2× a week", "7× a week", with a chevron. It is a
  `button` with `aria-expanded` and the name "Plan: …. Edit". A press opens a bottom sheet
  (`--candidate-sheet-radius`) with every field, each label over a full-width box, then Measure,
  Sides and Weight. The line follows as you type. Done, the scrim or Escape closes it. The tidiest
  at rest, and it can't run off. It costs a press for every edit and hides a new activity's
  numbers behind one, against K260. A sentence was offered on 2026-12-17 (Q2 B) and not picked. A
  sheet nested in the full-screen modal needs its own focus trap, Escape order and keyboard
  handling. It is the largest change.

### What changes in the code

- `PlanFields.vue`: a narrow branch under `@max-[440px]:` on the page's container, beside the table.
- The ItemPage card: its line "The plan's table keeps its row" (folded) changes.
- A: the ItemPage card describes the rows; no new card is needed (they are the label column
  and the kg box's look).
- e2e: open cardio and food at 320 and 390. Today's `expectNoSidewaysScroll` skips scrolling boxes
  (`e2e/support.ts:654`), so it has to measure the plan's tile.

### To check on John's phone, after this (F13)

A new activity focuses its name at once (`ItemPage.vue:303`), so on an iPhone the keyboard opens
over the lower half of the modal. It may cover the plan's lower fields and the foot (Add another,
Delete). The sheet is full height and doesn't follow `visualViewport`, and the number keypad has
no Return key. No option here solves that. It needs a look on John's iPhone and a question of its
own.

### Contrast

No option adds a colour. The page measures the pairings it reuses in new places (ink and
ink-secondary on the panel, ink on the tile, control-border and the focus ring on the tile and the
panel). All of them pass in both themes.

## Rounds

- **1, 2026-12-19:** question 1's first options, from John's note 7 of 19 December, word for word:
  "the add activity modal on a phone screen looks terrible - the "reps, sets, times-a-week" table
  overflows the borders, and on a screen this narrow we shouldnt try to have a wide table like
  that. show me options. the add activity screen on a portrait phone should be nicely formatter
  and laid out." Then: an empty box says "Add", not "0".
- **2, 2026-12-19:** John picked question 1: "How should the plan’s numbers lay out on a portrait
  phone? - A." B and C came off the page. Question 2 added, from his words: "the height of each
  text field or button on the "add activity" view is unnecesarily tall. lets make the padding
  around the text ("run", "Reps", "Each side", "In kg", etc) between the text and the border to
  the button the text is on, a little less in the vertical direction".


## Decision

2026-12-19. Q1 **A** (stacked rows, label beside a short box) and Q2 **B** (36px controls with a 44px touch area). John: "How should the plan’s numbers lay out on a portrait phone? - A.", then "control-height question: B". Recorded as K348 and K349.

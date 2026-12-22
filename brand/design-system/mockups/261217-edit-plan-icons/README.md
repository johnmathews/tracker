# The week's icons, Edit plan and the add page, round 2

**Question:** John's second round of notes on the week's icons, after the first build of
`261217-week-header-icons` (K292–K302): where the edit, + and Work icons sit; one icon size for
the band, Edit plan's bar and the tracker's line on a laptop; Delete tracker on the tracker's line;
the add page as a modal, and an activity's page with it; the way back from Work and the other pages;
and how many rows of a long list fit on a laptop. The rows, chips, boxes, the bar's six actions and
their order, the E key and Edit plan's blue line stay as they are.

**Status:** decided 2026-12-17

**Link:** https://claude.ai/artifact/WsHw8wwjDs4z14ESwqpRk3 (slug f1dea52c-e5a5-48d4-921d-f4c48d9058f8)

The page draws every window with `proto.js` (a 1280 × 800 laptop and a 390 × 844 phone) and
`proto.css` (the cards' styles, every proposed value a `--candidate-*` property), each in a light
and a dark pane side by side. `try.html` is one live window: + opens the add modal, Escape and ×
close it, the edit icon turns Edit plan on and off, with a switch for each option and the theme.

## John's notes, word for word (2026-12-17)

1. "the size of the new icons at the top left and top right seems a bit small compared to the
   scale of other elements on the page"
2. "when i click + id like the add activity screen to be a modal, and `esc` should close the
   modal."
3. "the edit and + buttons should be next to each other because they are conceptually similar. the
   `work` link should be separate."
4. "the `back to the week` link is awkward - lets replace it with a back arrow or something that is
   well designed. maybe "view tracker" is better than "back to week"."
5. "when i click the edit button and im in edit mode the size of the elements in the navbar seems
   too big. ... the size of the icons in the navbar in edit mode should always be harmonious with
   the size of ui elements in the main section of the view."
6. "in edit mode, lets make the "add exercise" and "delete tracker" buttons icons like all the
   other buttons on the view."
7. "in edit mode, the pencil button next to the trackers title is not necessary because the design
   language of the entire app now is in-line editing. a user can simply click on the title to begin
   editing it like they can with individual activities."

Decided by notes 6 and 7, drawn in both options of question 3: Add exercise and Delete tracker
become icons; the pencil goes; the tracker's title is its field in Edit plan (TitleField card,
K257, K262: a text cursor under the pointer and no fill, the focus ring by keyboard, the caret
alone while editing; Enter or a press away saves, Escape puts the old name back).

## Options

### 1. Where the icons sit (note 3)

- **A.** The edit icon and + together at the band's left, Work alone at the right. In Edit plan the
  edit icon stays in place, pressed, and + moves to each tracker's line. (Recommended: the edit
  icon never moves.)
- **B.** Work at the left, + and the edit icon together at the right. In Edit plan the pressed edit
  icon is at the bar's end, after Profile.

### 2. One icon size for the week (notes 1, 5, 6)

On a laptop the band's icons, Edit plan's bar and the tracker's line share 30px icons in 48px
targets (today 26px in 44px; the bar 32px over 16px labels). Edit plan's week takes the band's
40px (today 44px). The bar becomes the band's height, 85px (today 109px), so the grid no longer
moves down when Edit plan opens (the days' row at 169px in both, against 201px today). Phones keep
26px in 44px.

- **A.** The bar keeps its labels, at 14px under the icons. (Recommended: every action still says
  what it does.)
- **B.** The bar shows icons only, each named for a screen reader and in a tooltip under the
  pointer, on one line at the title's height. Needs a new Tooltip card.

### 3. The tracker's line in Edit plan (notes 6, 7)

- **A.** + (Add exercise) and a bin (Delete tracker) as icon buttons at the line's end, the
  question 2 size. (Recommended: both one press away, and the line matches the band.)
- **B.** + at the line's end, and Delete tracker in a More (⋯) menu, as on a short screen today.

### 4. The add page as a modal (note 2)

The modal holds what the page holds today (New exercise, the name, Group, This week's plan, Notes,
Arrange sections). Escape and × close it; focus stays inside and returns to +. On a phone both are
a full-screen sheet with × at the top.

- **A.** A dialog in the middle, 640px wide, at most 85% of the window high, scrolling inside,
  over a scrim.
- **B.** A panel from the right, 480px wide and full height, scrolling inside; the week stays in
  sight on the left, not dimmed, and the new row shows on a tile at the list's end as it is named.
  (Recommended: you see the new row take shape.)

### 5. An activity's page (opened from its name in Edit plan)

- **A.** Opens in the same modal as question 4. (Recommended: adding and changing look and work
  the same.)
- **B.** Stays a page of its own.

### 6. The way back (note 4), on every page with "Back to the week" today

Work, a programme's overview, Settings, Profile, Programmes, Ask, New tracker and an activity's
page.

- **A.** An arrow icon (ArrowLeft, the question 2 size, ink-secondary) at the window's top left,
  where the edit icon sits on the week, named "Back to the week" for a screen reader and in a
  tooltip. (Recommended: it matches the week's icons.)
- **B.** "← View tracker" as a link in ink-secondary, no underline; ink and underlined under the
  pointer.
- **C.** The place it goes as the link: "← Strength" on a tracker's pages, "← Week 51" on the
  others; B's look.

### 7. A long list on a laptop (left open from round 1)

Measured on the page at 1280 × 800 with nine exercises (a note under Side leg raises):

- **A.** No change: every row the tallest row’s height (79px here; about 73–77px in the app), a name 8px above and below.
  Six of nine rows fit whole. (Recommended: a laptop has room to scroll, and even rows read as a
  table.)
- **B.** When the list runs past the window, each row its own height down to 48px, a name 2px
  above and below; a row with a second line stays tall. All nine fit.

### To check (no options)

The phone band with question 1's option A: "Week 51" fits at 30px; "21–27 September" is set at
28px and "28 Dec – 3 Jan 2027" at 26px to fit beside the icons (K300).

## Contrast (measured on the page)

Light / dark, each passing its minimum: band and line icons, the arrow back (ink-secondary on
canvas) 6.4 / 7.7:1; the pressed edit icon 15.8 / 14.4:1; the bar's icons and 14px labels
15.8 / 14.4:1; a tooltip's words 15.8 / 14.4:1; an icon on its hover tile 5.9 / 6.4:1; the focus
ring 8.1 / 8.7:1; the modal's words, × and the menu item 16.7 / 13.1:1; the modal's hints
6.8 / 7.1:1; the new row's name on its tile 14.4 / 12.0:1 and its boxes 3.3 / 4.1:1; the way back
as a link 6.4 / 7.7:1. The panel's fill against the page is 1.1:1 in both; its line border and,
in light, its shadow mark the edge.

## Decision

John's picks, 2026-12-17: **Q1 A** (✎ and + together at the band's left, ↗ Work alone at the right), **Q2 A** (30px icons in 48px targets at laptop width for the band, the bar and the tracker's line; the bar keeps its names at 14px and takes the band's height), **Q3 A** (+ and 🗑 icons at the end of the tracker's line in Edit plan; no pencil, the title renames on click), **Q4 B** (Add opens a panel from the right; the week stays visible; Esc and × close it), **Q5 A** (an activity's own page opens in the same panel), **Q6 A** (an arrow icon at the top left replaces "Back to the week", named for screen readers and in a tooltip), **Q7 B** (on a laptop, a list that runs past the window sizes each row to its own content).

The decisions are in `docs/decisions.md` §4.51 (and K303 in §4.50):

- **K304, Q1 A.** ✎ and + together at the band's left, ↗ alone at the right; on a short screen's
  line ✎ and + start it, ↗ ends it.
- **K305, Q2 A.** One size for the week's icons: 30px in 48px targets on a laptop, a phone's 26px
  in 44px.
- **K306, Q2 A.** Edit plan's bar is the band's height, its names 14px under the icons.
- **K307, Q3 A.** + and a bin end Edit plan's title line.
- **K308** (notes 6 and 7, in both of question 3's options): no pen; the title renames on a click.
- **K309, K310** (the build's): the daily target follows the title on a laptop; Edit plan's 48px
  top only on a phone.
- **K311, Q6 A.** An arrow icon with a tooltip is the way back.
- **K312** (Q6 A's tooltip): the Tooltip component.
- **K303, Q7 B.** A long list on a laptop: each row its own height, at least 48px.
- **K313, Q4 B and Q5 A.** The add page and an activity's page open in a side sheet from the right
  (SideSheet card): 480px, full height, scrolling inside, no scrim, the week in sight. Esc, × and a
  press on the week close it, focus goes back to what opened it, and a phone or an upright iPad
  gets a full-screen sheet. Built as drawn, except that the open row in the week isn't highlighted
  as the page draws it, and the new row appears when the name is entered (Enter or a click away,
  K259), not per letter.

## Rounds

- **1, 2026-12-17:** the first options, from John's seven notes on the first build.

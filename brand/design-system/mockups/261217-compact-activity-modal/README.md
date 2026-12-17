# A compact activity modal (the week's icons, round 5)

**Question:** John's fifth round of notes, on the activity's modal (dark theme, on a MacBook).
The modal keeps what it holds and how it saves. Everything in it gets smaller and closer
together, so a new exercise and one with its Work and eight recent weeks fit a 1280 × 800 window
without scrolling. Three questions remain: how the sections are told apart, how the plan's
numbers are grouped, and how Arrange sections matches the two columns.

**Status:** decided 2026-12-17

**Link:** https://claude.ai/artifact/KRqUc6Nzatv45ksGwrNfu5 (slug 953c3881-6d13-4e51-8480-edbeb78b35fc)

The page draws every window with `proto.js` (a 1280 × 800 laptop and a 390 × 844 phone) and
`proto.css` (the cards' styles, every proposed value a `--candidate-*` property), each in a light
and a dark pane side by side. "Today" is drawn from the app as built (`ItemPage.vue`,
`PlanFields.vue`, `PageDialog.vue`, `itemPage.ts`'s `sectionRows`, main.css's `--set-*` sizes).
Each laptop modal is measured as it is drawn: its caption gives the height its content needs
against the 704px the window allows (800 less 48px above and below), and a Fit table collects
them. `try.html` is one live window, in dark by default. + opens a new exercise and Squats' name
opens its page. Arrange sections arranges: Show, the moves and Q3 A's move across work. Measure,
Sides and Weight switch, and Escape, × and the dimmed week close the modal. It has a switch for
each question, the look (the options or today), the window and the theme. The address takes the
same switches (`?q1=a&q2=a&q3=a&shape=laptop&theme=dark&modal=item&arrange=1`), and `bare=1`
draws the window alone at its real size.

## How the notes were read (stated at the top of the page for John to correct)

The modal keeps what it holds and how it saves. Everything in it gets smaller and closer
together. The aim is no scrolling on a laptop, for a new exercise and for one with its Work and
eight recent weeks. Note 5's three-way experiment is question 1. Note 3's table is question 2.
Note 2's point about Arrange sections is question 3. A phone keeps its full-screen sheet, with
the same sizes and choices, and still scrolls.

## John's notes, word for word (2026-12-17)

1. "the add activity view - remove the "Name it to add .. saves as you go." phrase."
2. "why is the "Add to group" text so small? lets keep font size standardized and consistent. the
   arrange sections tool lets you move sections up and down a ranked list but the modal is two
   columns wide (on a desktop) which makes ordering difficult"
3. ""sets" "reps" and "Times a week" could perhaps be combined into some sort of grouped element,
   like a table perhaps. The modal is generally very big with lots of space between ui elemnts and
   the ui elements themselves are very big. lets make the ui elements in the modal somewhat
   smaller so taht the user doesnt have to scroll."
5. "the "Weight" field lets the user input a number for "in kg" but ... the position of the number
   ("30" in this case) is not at all well spaced out. for this modal, lets consider adding dividers
   or tiles between each section of the ui ("this weeks plan", "notes", "details", "recent weeks")
   so that a user can see the structure. we can experiment with dividers, with tiles, and something
   else."

His screens: the New exercise modal, with the Name placeholder as its title, then the line "Name
it to add it to this week's plan. The rest saves as you go.", then Group with "Add to a group"
smaller than the labels. This week's plan (Sets 1, Reps 1, Times a week 3, each a tall row of its
own) sat beside Notes ("Add notes"). Details sat beside the plan, its hints cut to "Add equipm…"
and "Add muscle …". Measure and Sides were large segmented controls. Weight [Bodyweight | In kg]
was followed by "30" and "kg", loosely spaced, with no visible field round 30.

## Settled, and drawn in every option

- A new exercise loses its line "Name it to add it to this week's plan. The rest saves as you go."
- One body size, 16px, for "Add to a group", every label and value, the notes and the lines.
  Today the Group field's input is the plain field's `text-base` (16px) while the page's labels
  and values are 19px (`--set-label`, `--set-text`).
- Details' hints are never cut. Today they are cut when Arrange sections puts Details beside a new
  exercise's plan, on the narrow 5fr side of the row.
- Weight's number is a real field with a visible box, right after In kg, with "kg" inside it as
  its suffix.

## The sizes, the same in every option

Headings 18px (today 27px), the name 28px (40px), controls 36px tall (60px; 44px on a phone, for a
thumb). The label column 112px (176px) with 12px to the value. A line of words is 28px tall, a
line with a control the control's height. The modal's padding 24px (32px). On a laptop the name
moves into the modal's head, under its kind, with Group beside it, so it stays as the body
scrolls. Remove loses its heading and sits under the plan. Numbers get boxes, as Weight's does;
words stay plain (K262). On a phone the three choices go under their labels, so Weight's box stays
on the line with In kg.

## Options

### 1. Telling the sections apart (note 5)

Drawn with Q2 A and Q3 A.

- **A. Tiles.** Each section on its own tile: the `tile` fill, a `line` edge, `radius-lg`, 10px
  14px 12px inside, 10px between tiles. The heading leads it, inside. The number boxes keep the
  panel's fill. A met week's count turns `ink` on a tile, its underline staying the pen (the pen is
  a hair under 4.5:1 on a light tile). (Recommended: each section is a shape you can see, in dark
  too, and two columns of tiles read as two columns. It costs the most height, and Squats still
  fits.)
- **B. Dividers.** Each heading on a `line` hairline that runs on to the column's edge, and a
  hairline down between the columns. Lightest; in dark the hairline is 1.3:1 on the panel.
- **C. Header bands.** Each heading on a band of the `tile` fill across its column, like a
  ledger's headed columns; the content on the panel with no box. A ledger margin of headings was
  the other idea, left out because round 4 showed it leaves empty space under each heading.

### 2. The plan's numbers (note 3)

Drawn with Q1 A and Q3 A.

- **A. A table.** One bordered table: Sets, Reps (Seconds or Steps, following Measure) and Times
  a week as headings, one row of boxes under them (84, 84 and 124px). Measure, Sides and Weight
  follow in the label column. (Recommended: the numbers line up under their names, and it reads
  the same for every kind of tracker: a cardio activity's would be Minutes, Distance in km and
  Times a week.)
- **B. A sentence.** "[3] sets of [15] reps, [4] times a week", each number in a 52px box, a
  hairline under the sentence, then Measure, Sides and Weight, each label before its control. On
  a phone the sentence breaks onto a second line.

### 3. Arrange sections and the columns (note 2)

Drawn with Q1 A and Q2 A. Each starts with the plan, then Notes, Details and Recent weeks. A phone
has one column and one list.

- **A. Two columns, two lists.** Each column is its own stack, top to bottom (by default the plan
  on the left; Notes, Details and Recent weeks on the right). Arrange sections shows the two
  columns side by side, each a list; up and down move a section in its column, and an arrow moves
  it to the other one. On a phone the left list comes first. (Recommended: what you arrange is
  what you see, and Squats fits.)
- **B. One column.** A 720px modal, one column; the order reads top to bottom as the list does,
  the plan's Work beside its fields. A new exercise fits; Squats scrolls 313px.
- **C. The plan on the left, one list on the right.** The plan always has the left column and can
  only be hidden; Arrange sections ranks Notes, Details and Recent weeks, in the right column.

## Fit at 1280 × 800 (measured in Chromium, the most the modal can be is 704px)

| Drawn with | A new exercise | Squats |
| --- | --- | --- |
| Today, as built | 1146px, scrolls 442px | 1670px, scrolls 966px |
| 1 A, 2 A, 3 A (recommended) | 425px | 698px |
| 1 B dividers | 369px | 642px |
| 1 C header bands | 395px | 644px |
| 2 B a sentence | 425px | 698px |
| 3 B one column | 686px | 1017px, scrolls 313px |
| 3 C the plan on the left | 425px | 698px |
| 1 B with 3 B | 614px | 953px, scrolls 249px |

## Contrast (measured on the page)

No new colour. Light / dark: words on a tile 14.4 / 12.0:1; hints on a tile 5.9 / 6.4:1; a box's
or a segmented control's edge on a tile 3.3 / 4.1:1, on the panel 3.8 / 4.5:1; a number in its box
16.7 / 13.1:1; "kg" in its box 6.8 / 7.1:1; a chosen segment 15.8 / 14.4:1; the focus ring on a
tile 7.4 / 7.2:1; the pen on a tile 4.5 / 7.4:1 (a hair under 4.5:1 in light as text, so a met
count is ink there, and 3:1 or more as a mark). No minimum: a tile against the panel 1.2 / 1.1:1,
its edge 1.1 / 1.2:1, a divider on the panel 1.3 / 1.3:1.

## Picks

John, 2026-12-17, word for word:

- **Q1, the sections:** "lets make a "labs" tab in the  settings view, where a user can choose
  between these three options in the app and see it in real life." So all three (A tiles, B
  dividers, C header bands) are built. A new Labs tab in Settings chooses between them, saved with
  the account. Tiles is the default.
- **Q2, the numbers:** "A Table (Recommended)"
- **Q3, Arrange sections:** "A Two lists (Recommended)"
- **The extras** (name and Group in the modal's head on a laptop; Remove under the plan with no
  heading): "Keep both (Recommended)"

## Rounds

- **1, 2026-12-17:** the first options, from John's four notes on the round 4 build (K319–K322).

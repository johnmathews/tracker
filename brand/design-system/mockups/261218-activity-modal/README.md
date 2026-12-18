# The activity modal: Add another, Delete, a notes switch and arranging by dragging

**Question:** three questions about the activity's modal. Question 1 is its new foot, with Add
another and Delete. Question 2 is arranging its sections by dragging their tiles. Question 3 is
the switch that hides an activity's notes line in the week. The modal keeps its compact sizes,
its tiles, its two columns, and the way every field saves as you leave it.

**Status:** decided: Q1 A, Q2 A, Q3 A (K332–K335)

**Link:** https://claude.ai/artifact/TfjgXHGm1qx9BWSEYbkDkC (slug `d7f62bf9-8948-45e5-a405-54d04672f771`)

The page draws every window with `proto.js` and `proto.css`, built from the ItemPage card's
preview markup and its whole style block. Each window is a 1280 × 800 laptop or a 390 × 844
phone, at real size and scaled to fit, in a light and a dark pane. Every proposed value is a
`--candidate-*` property. Each laptop modal is measured as it is drawn: its caption gives the
height its content needs against the 704px the window allows, and a Fit table collects them.
`try.html` is one live window. Enter in a new name adds it and moves focus to Add another.
Arrange sections shows the grips, and a tile drags with a mouse, a finger or the keyboard (Space
lifts, the arrows move, Space drops, Escape puts it back, each step announced). The address takes
the same switches (`?q1=a&q2=a&q3=a&shape=laptop&theme=dark&act=back&arrange=1`), and `bare=1`
draws the window alone. A "Play the motion anyway" switch plays the slides under reduced motion.

## Settled, and drawn in every option

- A new activity hides Recent weeks and its Work chart while both are empty. They show once a
  week has marks.
- Delete leaves its place under the plan for the modal's foot. Its words change from "Remove from
  this week on" to "Delete". What it does stays the same.
- The foot shows once the activity exists. A new activity has no foot until its name adds it.
- Arranging hides the foot, as it hides Remove today.
- The confirm dialog's button says "Delete".

## Options

### 1. The foot

A foot bar ends the modal with a hairline over it. Its right end holds Add another (only on an
activity just added; focus moves to it after Enter), then Delete with its trash can. The foot
costs height: Back extensions needs 726px of 704px at 1280 × 800 with question 3 A, so it scrolls
22px. Both options give Delete a colour of its own, which amends the "ink is the one colour for
acting" rule and the ConfirmDialog card's "No red button". Delete's tooltip reads "Takes it off
this week and the weeks after. Earlier weeks keep it, with its marks and notes." John's wording,
"does not delete saved activities", promises a library the app doesn't have.

- **A. A pale red fill.** Error-ink word and icon on `--candidate-danger-fill` (#f9e4e1, dark
  #3a2220), deepening under the pointer to `--candidate-danger-fill-hover` (#f3d3ce, dark
  #4a2a27). Contrast 6.45:1 light and 6.04:1 dark, 5.63:1 and 5.23:1 under the pointer.
  (Recommended: it is John's ask, and the colour warns before the word is read. It costs two
  tokens.)
- **B. A red outline.** No fill: a 1px error-ink edge with error-ink word and icon, taking the tile
  fill under the pointer. Contrast 7.81:1 light and 6.55:1 dark, 6.74:1 and 5.97:1 under the
  pointer. It adds no colour, and is quieter, but a red outline also reads like a field with an
  error.

### 2. Arranging by dragging

Arrange sections puts a grip and a Show switch on each tile's heading line. Tiles stay in their
two columns. A lifted tile follows the pointer with a control-border edge, a dashed slot marks
where it lands, and the other tiles slide aside (160ms, 240ms for a key move). Hidden sections
show as faded tiles with a dashed edge.

- **A. Tiles keep their full size.** (Recommended: you see the modal you are arranging, so a tile
  lands where it will show. It costs room: Back extensions scrolls 19px while you arrange, and on
  a phone the plan's tile is taller than half the screen.)
- **B. Tiles shrink to their heading lines** (grip, heading and Show) while you arrange. All four
  fit in a short block (303px) and are quicker to drag. The modal jumps in height as you start and
  finish, and a tile no longer shows how much room it takes.

### 3. The notes line in the week

- **A. A switch "Show in the week"** on the Notes heading line, on by default, saving at once.
  (Recommended: its state shows at a glance, like every other switch on the page. It costs room
  on the heading line. While you arrange, that line holds the section's own Show switch instead.)
- **B. A quiet text button under the notes,** "Hide from the week" / "Show in the week". It takes
  no room on the heading. The state shows only in the button's words, long notes push it further
  down, and Back extensions scrolls 68px.

## Decision

Q1 A (a pale red fill, K333), the tooltip as recommended (K332), Q2 A (tiles keep their size, K334), Q3 A (a switch on the Notes heading, K335). 2026-12-18. John: "Delete A, tooltip wording - as you recommend, arranging A, Notes switch A". Recorded in `docs/decisions.md` §4.54.

## Rounds

- **1, 2026-12-18:** the first options, from John's notes of 18 December, word for word:
  4. "id like to be able to hide and unhide the "notes" row that is currently below an activitys
     name [Image #5]." (question 3)
  5. "adding an activity - when i am using the "add an activity" modal and press enter, lets add
     an "add another" to the bottom of the modal next to the delete button. lets put the delete
     button at the bottom right and give it a pale red background to show its dangerous. lets
     change the delete buttons wording to "Delete". the hover text can say "Remove from the
     tracker, does not delete saved activities". Also, if adding an activity, then "Recent weeks"
     will always be empty, so lets hide it when its empty. same for the "work" section."
     (question 1, and settled)
  6. "When rerranging elements in the modal, can we make the "arrange sections" button make "grip
     icons" appear, so that a user can drag elements around the modal (up or down, left or right)
     and see the modals tiles rearrange themselves? this is nicer than the abstraction we have
     currently." (question 2)
- **2, 2026-12-18:** John picked. Q1 A (a pale red fill, K333), the tooltip as recommended (K332), Q2 A (tiles keep their size, K334), Q3 A (a switch on the Notes heading, K335).

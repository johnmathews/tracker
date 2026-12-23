# A calmer activity modal: switches, the plan table and the group

**Question:** three questions about the activity modal. Question 1 is how heavy the chosen switch
segment is. Question 2 is the plan table's size. Question 3 is the two group layouts that Labs will
offer. The modal's tiles, columns, foot and the way fields save stay as they are.

**Status:** decided, 2026-12-23: Q1 A, Q2 B, Q3 Option 1 A, Option 2 as drawn (K404 to K408)

**Link:** https://claude.ai/artifact/U1Szapje5p8Ykq6wzNoT8A (slug `dab6c330-9240-42b5-a3ab-b98e0c5c2567`)

`gen.py` writes `index.html` from `page.html`, and `proto.css` draws every modal. Each modal is the
ItemPage card's compact markup at u = 1, zoomed to its screen: 1.35 for a 1920 × 1080 desktop,
where today's table headings stay 16px while the labels grow to 21.6px (measured in the app,
2026-12-23), and 1 for a 1280 × 800 laptop. Every proposed value is a `--candidate-*` property.

## Settled, and drawn in every option

- No × in the head (John: "lets remove the `x` in the top right corner"). Save, Escape or a click
  outside the modal closes it.
- Question 1 changes the SegmentedControl, which the app uses everywhere, Settings and Labs too.
- An activity is in one group at most.

## Options

### 1. The chosen switch segment

- **A. A quiet chosen segment.** The switch sits on the panel, as the table does. The chosen
  segment is a pale fill (`--candidate-seg-fill`, tile-hover) inside a 1.5px ink ring
  (`--candidate-seg-ring`), with ink words. Words 12.3:1 light and 9.6:1 dark, the ring 16.7:1 and
  13.1:1 on the panel. (Recommended: the switch then carries the same weight as the table, and
  the ring still marks the choice past 3:1.)
- **B. Ink kept, shorter.** Segments 26px (`--candidate-seg-h`) instead of 34px. Words 15.8:1 and 14.4:1.
- **C. A softer ink.** The chosen segment ink-secondary (`--candidate-seg-soft`) with on-ink
  words. Words 6.4:1 and 7.7:1, the segment 6.8:1 and 7.1:1 on the panel.

### 2. The plan table

- **A. The table at the labels' size.** Headings follow `--set-label`, as Measure does. The lines
  inside turn the line colour (`--candidate-table-inner`), and the control-border edge stays
  (3.3:1 light, 4.1:1 dark on the tile). (Recommended: it fixes the size John saw and keeps the
  table's shape.)
- **B. A box for each number.** No table: each number has its own box with its label over it,
  as In kg's box is drawn.

### 3. The group, Option 1 and Option 2 (both in Labs, Option 1 the default)

- **Option 1 A.** No Group label. "Push-ups (Upper body)", the group in the name's serif at its
  size (`--candidate-group-size`, 28px at u = 1) in ink-secondary, 6.8:1 and 7.1:1. A press on it
  edits it, with the groups offered under it. With no group, "Add to a group" sits there.
  (Recommended: it reads as one line.)
- **Option 1 B.** The same, with the group in the sans at the text size.
- **Option 2.** A section headed Group, at the size of Notes, first in the right column (Options
  › Arrange moves or hides it). Its field changes the group or makes a new one. Remove from group
  sits on the heading line, as Notes' switch does. Under the field, the group's other activities.
- **Labs.** Activity group: Name line (Option 1, chosen) or Section (Option 2).

## Decision

John, 2026-12-23: question 1 A, the quiet chosen segment. Question 2 B, a box for each number,
not the recommended table. Question 3: Option 1 A, the group at the name's size, and Option 2 "as
drawn". Labs offers Name line (Option 1, the default) and Section (Option 2).

## Rounds

- **1, 2026-12-23:** the first options.

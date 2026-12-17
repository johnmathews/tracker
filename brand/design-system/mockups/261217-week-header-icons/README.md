# Edit, Work and Add by the week

**Question:** where the Edit plan toggle, the Work icon and the Add icon sit on the week number's
line; how the toggle looks while Edit plan is on; and how much a week tightens when its list is
taller than the window. The rows, chips, boxes, Edit plan's bar and its actions, a long press on a
day's box or a day's name, and the E key stay as they are.

**Status:** decided (2026-12-17)

**Link:** https://claude.ai/artifact/GpX1dG9qf81Ud3RjPaoXR9 (slug `801b8829-eb81-4aae-a5eb-3f0564049630`)

Already decided, from John's answers on 2026-12-17 (run `manual-20261217T105303Z`): long press,
a mouse's double-click on empty space and the grab bar no longer open Edit plan; the hidden Add
under the last row goes; a programme tracker's "Week 3 of 8 ›" becomes the same Work icon; the
even-week shade goes, with a "Shade even weeks" switch in Settings, off by default; a list taller
than the window tightens on any screen.

The page draws every window with `proto.js` (a 1280 × 800 laptop, a 390 × 844 phone upright and
an 800 × 380 phone on its side, as in John's screenshot) and `proto.css` (the cards' styles, and
every proposed value as a `--candidate-*` property). Stills only.

## Options

### 1. Where the icons sit (decided: A)

- **A.** Edit on the left of the week, Work and Add on the right. (Recommended: the left end is
  for the whole page, the right for the tracker on screen.)
- **B.** All three on the right: Work, Add, Edit.
- **C.** Work and Add on the left, Edit on the right.

### 2. The edit icon in Edit plan (decided: A)

- **A.** The same icon at the same place, pressed: an ink square with the icon in on-ink.
  (Recommended: one control in one place, nothing moves.)
- **B.** A framed "Done" button with a check mark.

The edit icon is Lucide's square-pen, so it is not taken for the bare pen that renames. On a phone
on its side, Edit plan's bar stays out of sight and "Week 51 ⌄" on the title line brings it down,
in place of the grab bar.

### 3. How much a long list tightens (decided: A)

- **A.** 4px above each name, 52px lines of boxes upright (46px on its side); boxes keep 32px.
  Seven of nine fit upright instead of six. (Recommended.)
- **B.** 2px above each name, 46px lines (42px on its side); boxes 26px. Eight fit.

The page draws 800 × 380 folded, each row's name on a line over its boxes. The app doesn't fold
there: a phone on its side 760px wide or more keeps the week's columns, under a title line (K298).
So at 800 × 380 and 844 × 390 the tightened row is one 46px line, the name beside the boxes, rather
than a 46px line of boxes under a name line. Where the app does fold on its side (667 × 375,
750 × 340), the line of boxes is 44px already, under 46px, and nothing changes. On a laptop, where
4px less above a name moved nothing (a row's content holds it taller), round two of
`261217-edit-plan-icons` asked again (question 7).

## Decision

John picked on 2026-12-17: 1 "A (Recommended)", 2 "A (Recommended)", 3 "A (Recommended)".
The decisions are in `docs/decisions.md` §4.50:

- **K292** (from the answers before the mockup): no long press, double-click or handle opens
  Edit plan.
- **K293, question 1: A.** The edit toggle at the week's left end.
- **K294, question 2: A.** Pressed in Edit plan, at the start of the bar.
- **K295** (the note on 2A): on a phone on its side, each tracker's line starts with the toggle,
  and in Edit plan its "Week 51 ⌄" brings the bar down.
- **K296, question 1: A.** Work and Add at the week's right end, for the tracker on show.
- **K297** (from the answers): nothing under the last row.
- **K298** (John, after the first build: "Title line above grid (Recommended)"): a short screen
  760px or wider has the title line above the grid too.
- **K299, K300, K302:** the build's (the bar brought down laid out as folded, the band's title
  kept clear of the icons, focus back on the band's icons).
- **K301** (from the answers): Shade even weeks, a setting, off by default.
- **K303, question 3: A** (with round two's question 7, B, for a laptop): a list taller than the
  window tightens.

## Rounds

- **1, 2026-12-17:** the first options.

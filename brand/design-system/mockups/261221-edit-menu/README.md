# Edit as a menu, the name centred, and the rule over the first row

**Question:** three calls left from John's six points of 2026-12-21 (the request is quoted below):
how far the day names' rule rises over the first row, whether Edit's menu has lines, and where the
tracker's name sits on the week now that Edit plan centres it in the gap.

Decided before the mockup, and drawn the same in every window:

- Edit (the gear) moves to the band's right end, after Work, and is named "Edit" (point 3).
- The band's + is named "Add" on every tracker. Its accessible name stays "Add exercise to
  Strength & Mobility" (point 4).
- Edit always opens a menu, on the week and in Edit plan (John, 2026-12-21: "Always a menu"). Its
  first item is "Edit plan", or "Done" in Edit plan, then Profile, Ask, Work, Full screen, Print…,
  Settings, Programmes, Add tracker and Delete tracker, in John's order (point 6). Edit plan's bar
  holds only Add, the name and Edit. Its eight BarActions and the phone's second line go.
- The Add exercise page loses its "New exercise" kicker (point 2). It is not drawn.
- In Edit plan the name is centred in the gap between Add and Edit, and slides there over 240ms as
  Edit plan opens and closes, with no slide under reduced motion (point 5).

Stays as it is: the rows, the boxes, the keys (E, P, S, F), today's fill, short screens, and the
bar with Settings › Labs › Tracker name as the title off.

**Status:** decided (John, 2026-12-21), built as K366 to K370 (decisions §4.60)

**Link:** https://claude.ai/artifact/WHnQUq4UEWSsfxVaRKfhsp (slug `ed30e736-9865-4c95-89f1-c95edaa5d473`)

The page draws every window with `proto.js` and `proto.css` (every proposed value a
`--candidate-*` property, or a per-window setting in `proto.js`), each in a light and a dark pane.
Every window is live: Edit opens its menu, and its first item opens or closes Edit plan. `try.html`
draws one window at full size, with a panel for the screen, the theme and each question.

## Options

### 1. The rule over the first row (laptop, 1440 × 900)

Today the rule is 11.8px over the first box, and each box is 24.1px from the next. The space is
added between the rule and the first row, so the rows keep their height. A phone, whose first row
starts with a name line, stays as it is.

- **A.** As it is, 11.8px.
- **B.** +6px, 17.8px.
- **C.** +12.3px, 24.1px, the same as box to box. (Recommended: it is the gap the request measured
  against.)

### 2. Lines in Edit's menu

The system's Menu, 288px wide, under Edit with right edges aligned.

- **A.** A line under Edit plan and one over Add tracker. (Recommended: the tracker's own items sit
  apart, and Delete tracker is not next to Programmes.)
- **B.** No lines.

### 3. The name on the week

- **A.** Centred on the page while it fits, as built (K365), otherwise centred in the gap. On a
  laptop it moves a few pixels as Edit plan opens. On a phone "Strength & Mobility" is cut on the
  week and slides 19px right to show in full. (Recommended: keeps K365, which John asked for on
  2026-12-20.)
- **B.** Centred in the gap in both modes, so it sits left of the page's centre on the week and
  slides right as Edit plan opens.

## Decision

John, 2026-12-21, each the recommended option:

- **1. C,** the rule as far above the first box as box to box (K366).
- **2. A,** a line under Edit plan and one over Add tracker (K369).
- **3. A,** centred on the page on the week, centred in the gap between Add and Edit in Edit plan,
  sliding between the two in 240ms (K365 kept, K370).

With point 6's answer, "Always a menu", and points 2 to 4 as asked (K367, K368).

## Rounds

- **1, 2026-12-21:** the first options.

## The request (2026-12-21)

> 3. lets try putting the "edit plan" button on the right hand side to the right of "work". lets
> rename "edit plan" to just "edit".
> 4. lets rename "add exercise" to just "add"
> 5. in edit mode the tracker name will move to the left if it needs to, lets move it to the
> center of the gap between the buttons on the left hand side and right hand side of the navbar.
> lets have it slide into position.
> 6. … lets turn the edit button … into a menu. click it opens a menu and the menu contains: (top
> to bottom) "profile", "ask", "work", "full screen", "print", "settings", "programmes", "add
> tracker", "delete tracker". these buttons should be in the menu only and not also in the navbar
> when in edit mode.

Points 1 and 2 are in the run's request: the rule "a little higher above the box it sits on top
of", and no "new exercise" text above Name.

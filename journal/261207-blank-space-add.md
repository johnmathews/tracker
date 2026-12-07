# Add from the blank space

> Purpose: why a press on the space under a tracker's list now shows Add, which option John
> picked from the mockup, and how it is built and tested (K236).

## 1. The request

John: "if there is blank space at the bottom of the list of activities, it is intuitive to tap or
click there, and make a button appear that says "add an activity" or "add exercise". once the
button is visible, it can be clicked or taped to go to the #/new/exercise view."

Until now Add lived only in Edit plan, on the title line (K113). Adding an item from the week took
three steps: open Edit plan, press Add, fill in the page.

## 2. What fits and what clashes

- Each tracker fills its own screen (K123), so a short list leaves blank space under its last row.
- Empty space already has two gestures: a long press and a mouse double-click both toggle Edit
  plan (K80, K193). A single press did nothing, so it was free.
- A long list has no blank space, so a screen taller than the window keeps one row of it at its
  foot.
- A programme tracker has no Add (spec §9.5), so it gets no blank space either.

## 3. The mockup

`brand/design-system/mockups/261207-blank-space-add`, a live prototype at 1280×800 and 390×844,
in light and dark, with a short and a long list:

- **A:** a press on the space shows Edit plan's Add button there.
- **B:** a quiet Add row that is always there.
- **C:** A, with a hint until the first use.

John picked A, the recommended option: the screen stays as clean as before, like the bar and
Edit plan.

## 4. What was built

- `useBlankSpaceAdd` (`src/composables/blankSpaceAdd.ts`) decides when Add shows.
  - **What counts:** a press on empty space (`isEmptySpace`, now exported from `barReveal.ts` so
    K193 and K236 share one definition) below the grid's foot.
  - **What hides it:** a press elsewhere, a wheel, a finger scrolling or Esc. `TrackerSection`
    also hides it on a new week or on Edit plan.
  - **Why no `scroll` listener:** a plain `scroll` would fire on the page's own scroll. After the
    new item page, `focusOnScreen` scrolls the page to rest on the tracker, and that scroll would
    hide the button it had just focused.
- `TrackerSection.vue` draws the blank space after the grid:
  - **Height:** none on a screen that fits the window, until the button shows. A screen taller
    than the window keeps a row (`--grid-row-max`; 96px folded). `tall` comes from a
    `ResizeObserver` and is measured without that row, so the row never keeps a screen tall.
  - **The button:** Edit plan's Button, fading in with `starting:opacity-0` (no fade under reduced
    motion).
  - **`data-add`:** App's way back from the new item page finds the button by this attribute and
    puts focus on it (K104).
  - **Showing again on the way back:** `rememberBlankAdd` makes the button show again when the
    week mounts.
- The wrap-round copies of a screen (K92, K100) clone the space too. They are inert, so they take
  no press.

## 5. A first version that moved the screens

The first build gave every screen a fixed row of space. The full e2e suite caught it: the mocked
five-row Strength screen ran 6px past 1280×800. A wheel up from Cardio then stopped at its foot,
not its top, and three tests in `screens.spec.ts` failed. The rows don't shrink below their
content, so the row came out of the window. Now only a screen that already runs past the window
gets the row.

## 6. Tests

- `TrackerSection.spec.ts`: six tests covering the K236 rules, from nothing showing to Edit plan,
  and the row at a tall screen's foot through a stubbed `ResizeObserver`.
- `ProgrammeWeek.spec.ts`: a programme tracker has no blank space.
- `e2e/blank-space-add.spec.ts`: the real layout on a desktop by mouse and a phone by touch. The
  e2e checks where the space starts and how tall it is, where the button sits, the double-click
  into Edit plan, and a long list.

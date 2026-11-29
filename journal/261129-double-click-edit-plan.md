# Double-click toggles Edit plan

> Purpose
>
> Records K193, added 2026-11-29: a mouse's double-click on empty space toggles Edit plan, as E
> and a long press do.

## 1. What changed

- **A new way in and out.** `useBarReveal` listens for `dblclick` on the document, next to the
  long press. It counts where a long press counts, on the planner's screens and in Edit plan.
  `AppNavbar` hands both gestures the same `toggleEditPlan` that E uses.
- **Mouse only.** The composable remembers the last `pointerdown`'s `pointerType`. A finger's
  or pen's double-tap is left to the browser, which zooms.
- **Empty space only.** Controls, fields, popovers, dialogs and the bar are skipped (the
  selector is `NOT_A_DOUBLE_CLICK` in `src/composables/barReveal.ts`). Headings and plain
  text count. The selected word is cleared.
- **Tests** in `src/components/__tests__/PlannerScreen.spec.ts`: on and off by double-click,
  and a day cell, a bar button, a field and a finger left alone.

## 2. Why empty space only

- A double-click arrives after its two clicks. On a day cell those clicks have already moved the
  mark twice, and on a button they have already pressed it twice.
- Allowing it anywhere would mean holding every single click for about 300ms to rule out a
  second. Marking days would feel slow, which costs more than the shortcut is worth.
- A gesture on an existing screen needs no mockup, as with K80.

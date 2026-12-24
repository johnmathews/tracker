# 2026-12-24: no focus ring after a keyboard shortcut

> Purpose: why Menu sometimes had a ring after Q or M, and the one rule that replaced the earlier
> fixes for single cases. The decision is K409.

## 1. What John saw

Q or M sometimes left Menu with the blue ring and its "Menu" tooltip, and sometimes not.

## 2. The cause

- S, T, A, L, P, C and H each end with focus on Menu once their dialog or page is left. The browser
  rings any element focused by code when a key was the last input.
- Q and M put focus back where it was (K376). With focus nowhere they left no ring. With focus on
  Menu, after any key above, they ringed it every time.
- The same rule ringed the open tab in Settings after S, and Cancel in the Delete question after D.

## 3. The fix

- A shortcut now holds the ring back in the whole app, until Tab or an arrow moves focus.
- Focus was not moved or dropped instead: Tab and a screen reader still go on from Menu.
- S, Tab, Escape was the case a plain on and off switch missed: Tab brought the ring back, and Escape
  then ringed Menu. The ring brought back inside a dialog now ends with that dialog.
- Someone who moves by Tab, Enter and Escape alone keeps the ring throughout.

## 4. How it was checked

`e2e/focus-ring.spec.ts` runs 18 sequences of keys in Chromium, and three on what must stay. 17 of its
21 tests failed before the fix.

The full browser suite failed one other test, in `e2e/week-icons.spec.ts`, at both sizes. `main`'s own
code failed it too. The test pressed Escape once the address had changed, before the activity dialog
was drawn, so nothing closed. It now waits for the dialog, and passed 16 times out of 16.

## 5. Shipped

John tried it on the local stack and approved it. It went to `main` in one push.

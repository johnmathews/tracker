# 2026-12-28: the order of the trackers

> Purpose: how a person sets the order of their trackers, and so the one the app opens on. The decision
> is K431.

## 1. What John asked for

John wanted to set the order of the trackers, and to say which is first. The app opened on a tracker
John didn't want first.

## 2. What was there

- Each tracker had a `position`, and the API took a new one. No screen set it.
- The app already opened on the first tracker, and H went to it.
- So one order answers both questions, with no setting for the first tracker.

## 3. What was built

- Arrange trackers, from the sidebar or R: a dialog on a laptop, a page on a phone (mockup
  `261228-arrange-trackers`, A).
- A row moves by its grip, with a mouse, a finger or the keyboard. A move is saved as the row is put
  down.

## 4. What was found on the way

- New tracker's list left out every tracker with an end week. A running programme holds the week it
  ends in, so none was listed. Both lists now take the trackers that are not over yet.
- The week behind the dialog showed another tracker once the order changed. It now stays on the one
  that was on show, and rests on it again after closing, because the browser's Back puts the old scroll
  position back.
- A tracker made offline and then put first would have gone last once it was saved, since the device
  took the server's place for it. It now keeps the place it was given.
- The browser suite's mock server ignored a new position.

## 5. What is deliberately not done

- An ended tracker is not listed. In the weeks that still show it, it comes after the others.
- The connected apps (MCP) can't set the order.

**CI caught two things after the first push.** The menu's item count is checked in `phone.spec.ts`
and `phone-header.spec.ts` too, and neither had been run locally. The style guide also scrolled
sideways on a phone: `[data-page-column]`'s rule gives each direct child the column's width, and it
did so to the line only a screen reader hears. The rule now leaves `.sr-only` out. A change to a
shared part, such as the menu, needs every spec that names its `data-slot`.

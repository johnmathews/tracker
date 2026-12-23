# 2026-12-23: the builder no longer asks before a dialog opens over it

> Purpose: what JOH-63 changed in how the programme builder guards unsaved changes, and the three
> faults the obvious fix would have brought with it.

## 1. What changed

- Settings, Profile and New tracker open over the builder on a laptop without "Leave without saving?".
- Adding a tracker there still asks, because the week opens next. The question comes up over New
  tracker. Cancel closes New tracker and keeps the builder and its draft. Leave opens the week on the
  new tracker.
- The tracker is added before the question, so Cancel keeps it. The question is about the programme.
- Closing the tab still warns, with a dialog open too.

## 2. What the build turned up

Letting every dialog address through was one line. The new tests failed on it in three places:

- **A half-open New tracker.** The guard put the builder's address back but left the dialog up, with
  its close already used. The question now comes before the address changes.
- **A dialog over another page.** Back can reach Settings over the week, which takes the builder away
  and lost the draft with no question. The guard now gets the address of the page under the dialog.
- **An item address naming no item.** It looks like a dialog's address and opens the week.

A screenshot of the question showed a fourth: New tracker, still open behind it, listed the new
tracker twice. The list now leaves out the one just added until the page goes.

## 3. Shipped

John tried it on the local stack and said to push it to `main`.

# 2026-12-29: the small choices the review left

> Purpose: what changed after John answered the web review's open questions.

## 1. Built

- **Today** lists an activity whose recommended days can no longer meet its goal (K478).
- **The programme builder** says nothing about weeks before it has any (K479).
- **A link the notes can't use** gets a message under its field (K480). The first version let the bar
  grow down over the selected words. NotesEditor now places the bar again whenever its size changes, and
  a browser test fails without that.
- **Week title**, in Settings, says where the title shows (K482). The first plan was to hide the setting on a
  laptop. Looking for the title on every screen showed that printed weeks use it, so it stays.
- **The notes editor** stays in the main script (K481).

## 2. A swipe test that failed now and then

`rolling-days.spec.ts` lifted its finger while it was still moving, so the days glided on by a day or
two more, and the days it expected weren't always the ones on show. The finger now stops before it lifts.

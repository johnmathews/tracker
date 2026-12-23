# 2026-12-23: smaller names and sidebar text on a laptop, and three keys

> Purpose: why the text sizes on a laptop became a setting, and what the build turned up. The
> decisions are K391 to K396.

## 1. What changed

- The activity names are 90% of their old size on a laptop or desktop, and the sidebar's text 75%.
- The sidebar is narrower there.
- Settings › Labs opens with a Stepper for each, in steps of 5%.
- The email at the foot of the sidebar shows whole letters.
- Q and X close the dialog on top, and L opens Settings on Labs. Forward, which had L, has no key.

The sidebar had grown only the day before (K382), from a fixed 16px to the size of the labels. On a
large window that proved too big.

## 2. What the build turned up

- **The clipped email had a simple cause.** The text grew with the window, but its line stayed 22px.
  From a window about 1100px tall the text was taller than its line, and the cut for long emails
  took the foot off a g. The new test failed at 1440 × 900 and 2576 × 1281 before the fix.
- **Shrinking the shared sizes would have shrunk the boxes.** A tight list's least row is worked out
  from the name's and the note's lines. The text got sizes of its own, and the rows kept the old ones.
- **The count in a box had to follow.** It was left at full size at first. `name-line.spec.ts` failed,
  and K342 has John's words: the numbers in the boxes match the numbers beside the names.

- **An always-present list blocked Q and X.** The Group field keeps its closed list in the page, so a
  check for any list held the keys back over an activity. Only a menu or a popover does now.
- **A fault that was only in the test.** This entry first said that in a production build the arrow
  keys move the focus along Settings' tabs without opening them. The app has no such fault: the
  live site opens each tab. The check ran with the e2e suite's frozen clock (`docs/development.md`
  §3.3). With the clock running, the same build opens every tab.

## 3. How it was checked locally

The migration ran on a copy of the local database, in
`~/.local/share/tracker/desktop-text-size-preview`, so `api/.data` stayed at schema 31.

## 4. Shipped

John tried the build locally, chose the sizes and the sidebar's width, and said to ship it. K391 to
K396 went to `main` at 12:10 CET (a8debc3). CI passed, the Docker workflow published both images, and
the live site had the new version at 12:19 CET. The design system artifact was updated with the
changed cards.

`e2e/labs-header.spec.ts` still pinned the sidebar's old width and failed on the last local run. It now
expects the width from K394.

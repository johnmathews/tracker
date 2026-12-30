# 261230: Today, shorter

John, on the Today released the same afternoon: "there is too much wasted space and i have to scroll to see stuff". Mockup:
`brand/design-system/mockups/261230-today-shorter`. Pick: C, with B in Labs. Decisions K508 and K509.

## 1. Built

- **The heading over what is planned is gone**, with its count. A screen reader still gets "Planned for today".
- **Each plan is beside its name** in those tiles, and rows and boxes are shorter in every tile.
- **Settings › Labs › Columns of Today** puts four or more planned activities in two columns.
- `plannedText` and `doneToday` went with the count. Nothing on Today says "done" in words now, so that half of JOH-40 is
  left to the week grid.

## 2. How the columns fit

CSS can't ask whether a tile as wide as its words would fit its list. `useHugTiles` measures it already, so it tries two
columns first and goes back to one when they are too wide. The rows stay one list, so the reading order is the order of the
plan.

## 3. The window John has

The mockup drew the screen at a scale of 1. The app's scale follows the window and the account's Interface size. John's
screenshot measures as 90% in a window about 2576 by 1303, and there the day fits without scrolling. At 100% the same
day in one column runs a little past the window, and two columns fit.

# 2026-12-23: an open group on one screen, and a calmer activity modal

> Purpose: why touch stops now know about groups, why the activity modal lost its × on a laptop,
> and how its switches, plan numbers and group were made calmer. The decisions are K403 to K408.

## 1. What changed

- **Group stops (K403).** On a phone or iPad, an open group that fits in the window has a scroll
  stop that shows its heading and every member. A laptop's scrolling is unchanged: its wheel and
  trackpad already stop anywhere.
- **No × on a laptop (K404).** Save, Escape, Q, X and a press outside close the activity modal. A
  phone keeps its ×, since the modal covers the screen there.
- **A quiet switch (K405).** The chosen segment of every SegmentedControl is a pale fill inside a
  thin ink ring, on the panel, instead of a solid ink block.
- **A box for each number (K406).** The plan's Sets, Reps and Times a week are separate boxes with
  labels over them, at the labels' size. The old table's headings stayed 16px on a large screen.
- **Group layouts in Labs (K407, K408).** "Activity group" offers Name line, the default, where the
  group shows as "(Upper body)" after the name, and Section, a Group section like Notes.

## 2. What the work turned up

- **The stops knew only the tracker's height.** `stopOffsets(height, room)` stepped 80% at a time,
  so a group of four was cut in two on a 390 × 844 phone. It now takes the open groups' spans. A
  step that would cut one comes back to the group's top.
- **An account setting is a column, not a blob.** The plan assumed the group layout needed no
  migration. Each setting has its own column in `settings`, so it took migration 33. John approved
  it, and the local preview ran on a copy of `api/.data`.
- **A phone has no way out without ×.** The modal covers the screen, and a new activity's Save asks
  for a name first. John chose to keep × on phones.
- **Q and X pressed the ×.** With no × they did nothing on a laptop. They now send Escape there.
- **Old section arrangements had no Group.** A missing key used to go last. It now goes before the
  next key in the default order, so Group lands first in the right column.

## 3. How it was checked

- CI's steps ran locally: 3,812 unit tests, the API's 3,091 tests, lint, types, the build and the
  design-system gate. The e2e for the 25 changed screens, 381 tests, ran locally; GitHub ran the rest.
- Migration 33 ran on a copy of `api/.data`, so the real data stayed at schema 32 until the release.
- Group stops ran in Chromium's touch emulation. They were not tried on a real iPhone before the
  push: John asked for the merge first.

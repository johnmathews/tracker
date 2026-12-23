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
- **Q and X pressed the ×.** With no × they did nothing on a laptop. They now press an unseen
  close in its place. Sending Escape, the first fix, took two presses under an open tooltip, which
  the wrap-up's review found.
- **A page with no Save had no visible way out.** A programme's activity, or one not in the week
  shown, has no Save, so without the × only Escape, Q, X or the scrim closed it. It keeps its ×.
- **Old section arrangements had no Group.** A missing key used to go last. It now goes before the
  next key in the default order, so Group lands first in the right column.

## 3. How it was checked

- CI's steps ran locally: 3,812 unit tests, the API's 3,091 tests, lint, types, the build and the
  design-system gate. The e2e for the 25 changed screens, 381 tests, ran locally; GitHub ran the rest.
- Migration 33 ran on a copy of `api/.data`, so the real data stayed at schema 32 until the release.
- Group stops ran in Chromium's touch emulation. They were not tried on a real iPhone before the
  push: John asked for the merge first.

## 4. Shipped

- Commit `1d041ad` went straight to `main` at 18:28 CET. CI on `main` passed (`check`, four `e2e`
  shards, `api`), and the Docker workflow published `tracker` and `tracker-api`. Confirmed.
- What's Up Docker pulled both by 18:43 CET. Production runs images labelled with `1d041ad`, its
  database is at schema 33, and the live bundle holds the Activity group code. Confirmed.

## 5. The wrap-up's review

- A fresh review read the shipped diff. It found two faults, fixed in a second commit:
  - A programme's activity, or one not in the week shown, has no Save, so on a laptop it had no
    visible way out. It keeps its × now (`keepClose`). Confirmed by unit tests.
  - Q and X sent Escape, which closed an open tooltip first, so they took two presses. They press
    an unseen close of the dialog's own now. Confirmed: the new e2e test fails without it.
- The review also confirmed the synthetic Escape reached Reka's top layer only, and that the
  front-end and API section rules give the same result.
- A docs audit found 15 stale lines (the table, the ×, the labelled Group) in the README,
  `development.md`, `architecture.md` and older decisions' amendment notes. All fixed.

## 6. What is deliberately not done

- **An iPhone check of the group stops.** John asked for the merge first. The stops ran only in
  Chromium's touch emulation, so how they feel on iOS is unconfirmed.
- **An old open tab resetting Group's place** in the Section layout. Filed as JOH-64.
- **Removing the dialog's unused place beside the name and Group's labelled form.** Filed as JOH-65.

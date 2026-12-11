# One page to add and edit an activity

**Question:** how the new activity page (`#/new/<section>`) and an activity's own page
(`#/item/<section>/<id>`) become one page: how a new activity is saved, and what it shows before
it exists. Stays as it is: the rows and their order, the fields and their sizes, the name as its
own field (K257, K258), the notes formatted while you type (K254), arranging (K66), and an
activity not in the week staying read-only.

John, 2026-12-11: "i want the edit activity and create activity views to be essentially the same
and i want to work on this view first."

**Status:** decided and built (K259 to K269)

**Link:** https://claude.ai/artifact/Ak9v7iKuMDQ8Lr6gankCcM

## Options

The published artifact is the page alone (`ui.html`, published as its `index.html`): the
activity page at the viewer's own width, in normal flow, so each element can take a comment. It
opens as a new exercise with 1A and 2A; the other variants are plain hashes: `#existing`,
`#option-1b`, `#option-1c`, `#option-2b`. `index.html` (the options side by side, scaled frames,
both themes, with today's screenshots `today-new.png` and `today-item.png`) and `try.html` stay
in the folder for rendering. No new colour, size or token is proposed.

### 1. How a new activity is saved

- **A. Saved as you go, from the name.** The head is the same on both (Back to the week, Arrange
  sections); no Add or Cancel. Enter in the name, or a click away, adds it to this week's plan, and
  the page becomes its page in place: "Exercise", "Added to this week's plan. An edit carries on
  into the weeks after it.", Recent weeks and Remove. Back before a name adds nothing.
  (Recommended: one page, one way of saving, as the existing page and Linear work. Cost: no
  Cancel once named; Remove undoes it.)
- **B. Add and Cancel in the head,** in Arrange sections' place, as today; nothing saved until
  Add, which goes back to the week. Everything below the head is the same page.
- **C. Add and Cancel at the bottom,** in Remove's place; the head is the same on both. Add is
  below the fold on a laptop; Enter in the name still adds.

### 2. What a new activity shows before it exists

- **A. Every row, empty where there is nothing yet:** a line under the name on how it is saved ("Name it to add it to this week's plan. The rest
  saves as you go.", or with 1B/1C "Adds to this week's plan and the weeks after it."), Recent
  weeks with "Nothing marked yet. Each week's marks show here." (Recommended: the page you fill in
  is the page you come back to; nothing jumps.)
- **B. Leave them out until it exists,** as today.

## Decision

- **1. Saving: A, as you go,** on leaving each field. John, 2026-12-11: "1A savings as you go,
  whenever you defocus an element any changes to it are saved". K259.
- **2. Before it exists: A, every row.** John, 2026-12-11: "2a - yes". K260.
- Rounds 3 to 9 from comments on the page: K261 (no chips), K262 (text fields like the title),
  K263 (Muscle groups), K264 (no notes hint), K265 (the plan in three rows).
- **Measure, Sides and Times a week keep their controls** (Times a week amended in round 11: typed, K266) (SegmentedControl, Stepper), over plain
  words with a menu (recommended) or a click that steps. John, 2026-12-11: "Keep the controls".
  K266.
- **The notes in the sans,** upright, like the details, over keeping the `note` serif italic
  (recommended). John, 2026-12-11: "Sans, like details". K267.

## Rounds

- **1, 2026-12-11:** the first options for questions 1 and 2, as a page of scaled frames.
- **2, 2026-12-11:** the artifact became the page alone, at full size, after John: "with the view
  embedded into the artifact i cannot isolate individual ui elements to comment on. i need to be
  able to have just the ui as the artifact". The options are unchanged.
- **3, 2026-12-11:** the chips beside the name ("1 × 1", "3 × 15", "16 kg") are gone from the
  page, new and existing alike. John, on the "1 × 1" chip: "why does it say 1x1 next to the title?
  remove the 1x1 thing". The plan they sum up sits right under the name, so on this page they only
  repeat it. The item page is the only place the app draws them
  (`type.details`, `ItemPage.vue`), so they go from the app altogether.
- **4, 2026-12-11:** every text field takes the title's pattern. John, on the name: "the ui
  pattern for the title should be copied to as many other editable elements as possible - there is
  no shading or different background, the user will learn to click on what they want to change."
  Sets, Reps, Weight in kg, the notes and the details are plain words under their labels: no box,
  no fill, no border, at rest, under the pointer or while typing; a click puts the cursor there.
  The title loses its `tile` fill under the pointer and while typing (K257's) to match. Empty ones
  show a hint in `ink-secondary`: "Bodyweight" (as before), "Add notes", "Add equipment", "Add the
  muscles it works", "Add a link". The keyboard keeps the 2px focus ring. Measure, Sides and Times
  a week keep their controls for now (asked on the thread).
- **5, 2026-12-11:** John, on the notes: "the text entry areas for notes and details (equipment,
  works, link etc) should be the same. there is no need or reason to have two different types of
  box with different background colors". Round 4 had already made them one kind of field (no box,
  no fill). Asked on the thread whether the notes keep the `note` style (serif italic,
  recommended) or take the details' sans.
- **6, 2026-12-11:** the Works detail reads "Muscle groups" ("Add muscle groups" when empty).
  John: ""works" is ambiguous. "muscle groups" is clearer". The label only: the stored key stays
  `works` (`src/lib/trackerTypes.ts`), so details, exports and the MCP are unchanged.
- **7, 2026-12-11:** the notes' hint ("Select words to format them. …") goes. John: "we can
  remove this "helper text" line." The FormatBar still shows over selected words (K255).
- **8, 2026-12-11:** Sets and Reps share a row, side by side in the plan's first column, with
  Measure beside them; Weight in kg and Sides follow, then Times a week. On a phone they stay side
  by side. John: "sets and reps are both small ui elements and are closely related … lets put the
  "sets" and "reps" items on the same row."
- **9, 2026-12-11:** the plan in three rows on a laptop: Sets, Reps and Times a week; Measure and
  Sides; Weight in kg. Replaces round 8's layout. On a phone each row wraps where it must. John:
  "sets, reps and times a week should be on the same row (on a desktop ui). the second row should
  be "measure" and "sides" and on the last row should be "weight"".
- **10, 2026-12-11:** the notes in the sans, upright (K267); the controls kept (K266).
- **11, 2026-12-11:** two comments left out of rounds 3 to 10. Times a week is a number typed like
  Sets and Reps, 1 to 7, with no − and + (John: "this picker should be the same as for sets and
  reps, just a box that you type a number in to. no need for the + and - buttons."). Weight is a
  switch like Sides: Bodyweight, the default, or In kg with the number beside it; Bodyweight clears
  the weight, and In kg left empty says "Enter a weight." (John: "can we turn this into a binary
  switch similar to what we have for the "sides" element, where one side of the switch is
  "bodyweight" and the other side is a box you must type in a number ... the default value should
  be bodyweight"; "do as you suggest"). Amends K266: Measure and Sides keep their controls. K268.
- **After round 11, in chat:** how the number fields take what is typed (K269), decided without a
  mockup: letters dropped, whole numbers where a count is meant ("Enter a whole number."), Times a
  week 0 to 7. Built with the rest on 2026-12-11.

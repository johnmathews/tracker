# Modals on a laptop, and key and value on one line (the week's icons, round 4)

**Question:** John's fourth round of notes. On a laptop, an activity's page, a new activity and
New tracker open as one centred modal in place of the side sheet (K313). Escape and × close each
one back to the view it came from. The activity's fields put each label and its value on one
line, and New tracker shows the account's trackers. What the activity's page holds and how it
saves (as you go, with no Save button), Arrange sections, the week behind, the band's icons and
the phone's screens (apart from notes 2 and 3) stay as they are.

**Status:** decided 2026-12-17

**Link:** https://claude.ai/artifact/CdaTmzraX6hM8HBnv6gAJR (slug 5e2fec26-0d9c-4341-ad91-917d6a3bb9fe)

The page draws every window with `proto.js` (a 1280 × 800 laptop and a 390 × 844 phone) and
`proto.css` (the cards' styles, every proposed value a `--candidate-*` property), each in a light
and a dark pane side by side. Q2 also draws each modal unrolled, at its whole height. `try.html` is
one live window. + opens a new activity, a row's name opens its page, and the edit icon turns Edit
plan on. Add tracker opens New tracker, where a typed name and a kind join the list. Escape, × and
Cancel close each one. It has a switch for each question, the window (laptop or phone) and the
theme.

## How the notes were read (stated at the top of the page for John to correct)

On a laptop the side sheet goes. An activity's page, a new activity (from +) and New tracker
(from Edit plan's Add tracker) all open the same way: as a modal in the middle of the window,
over the view they came from, which dims behind it. Escape and × close each one, back to the
week or to Edit plan. An iPad on its side counts as a laptop. A phone, and an iPad held upright,
keep today's full-screen sheet (the activity) and page (New tracker), with only notes 2 and 3
applied.

## John's notes, word for word (2026-12-17)

1. "on my macbook display, i want the modal not the sidebar for editing an activity" (with a
   screenshot of Push-ups' page in the 480px side sheet over the week, dark theme)
2. "on the edit an activity modal the following text is superfluous and should be removed -
   "Notes and details for this week. An edit carries on into the weeks after it." and
   "Activities with the same group fold together under its name in the week.""
3. "where possible i want the edit activity modal to have "key": "value" on the same line, not
   have the "value" on the line after the key" (screenshot: Group / Upper body; This week's plan:
   Sets 3, Reps 12, Times a week 4, each value under its label; then Measure, Sides and Weight
   segmented controls under their labels)
4. "in edit mode ... remove [Add exercise] from the navbar when in edit mode."
5. "lets make the edit tracker view also a modal (like "add activity") and lets show a list of
   the existing trackers, so a user can see the context. lets let the escape key close the "add
   tracker|activity" view and go back to the previous view." (screenshot: today's full-page New
   tracker)

Decided by notes 2 and 4, and drawn in every option: the activity's page loses its week line and
the Group field's hint. Edit plan's bar loses Add exercise, so it reads Ask, Add tracker, Delete
tracker, Settings, Programmes, Print…, Full screen and Profile (being built separately).

## Options

### 1. The modal on a laptop (notes 1 and 5)

The Dialog card's look: panel fill, a line border, `radius-lg`, `shadow-overlay`, over the scrim
at 40%. The head (the kind, "Exercise" or "New exercise", then Arrange sections and ×) stays put
while the body scrolls. The activity's page has no Save or Cancel, since it saves as you go
(ItemPage card, K259). × is the way out, and so is a press on the dimmed week. New tracker keeps
Cancel and Add tracker, at the modal's foot. The page also draws today's side sheet, for
comparison.

- **A.** 720px wide (the Dialog card's md, max(416px, 720u)). It is as tall as its content, up to
  the window less 48px above and below (704px of 800), and scrolls inside past that.
  (Recommended: it is the system's dialog unchanged, and it has room for Q2's label column.)
- **B.** 560px wide, the same height rule. More of the week shows, but Measure's four choices
  drop under their label.
- **C.** 960px wide and always the window's height less 48px. Each section's heading takes a
  240px column, with its fields beside it (the page's Layout A, K65, from before the sheet). You
  scroll less, but little of the week shows.

### 2. Key and value on one line (note 3)

Each option applies to Group, the plan's fields (Sets, Reps, Times a week, Measure, Sides, Weight)
and the Details (Equipment, Muscle groups, Link). Section headings stay over their sections.
Notes, the work chart, Recent weeks and Remove have no key and value, so they stay as they are.

- **A.** A label column: each label in a 176px column (124px on a phone), its value or control to
  the right, one pair to a line. A control too wide for the room beside its label goes under it:
  on a phone that is Measure only. (Recommended: it reads as a table, it works the same for every
  kind of tracker, and only the widest control drops on a phone.)
- **B.** Pairs side by side: each label with its value right after it, the short pairs sharing a
  line ("Sets 3 · Reps 12 · Times a week 4"), each choice control on a line of its own. The
  controls don't line up with one another.
- **C.** The value with its unit: "3 sets", "12 reps", "4 times a week", as the week's chips
  read. The number is the field and the word after it is its label. The choice controls lose
  their visible labels; a screen reader still hears them. Group and the Details are as in B.

### 3. The trackers in New tracker (note 5)

New tracker becomes a modal, headed "New tracker" with ×, with Cancel and Add tracker at its
foot. The list shows the account's trackers in their order, each with its kind and size
("Strength · 7 activities", "Strength · a programme, week 3 of 12"). The new one is at the end,
where Add tracker puts it, on `tile`. Its name fills in as it is typed, and its kind follows the
Kind control. On a phone New tracker stays a page, as today, with the list on it too.

- **A.** A column at the left, 264px, the form to its right, a line between them. The modal is
  880px wide. On a phone the list goes under the form, as in B. (Recommended: every tracker and
  the new one sit beside the name being typed, and the form doesn't move as the list grows.)
- **B.** Under the form, after a line, in two columns on a laptop, at Q1's width. With five
  trackers the modal is already as tall as the window allows, so the list's end scrolls.
- **C.** Above the form. The list is read first, and the cursor still starts in Name, lower
  down. With five trackers the kind's line scrolls out of sight.

### To check (no options)

- The week line's other wordings, which note 2 didn't name. On an earlier week it says "Notes
  and details for the week of 7 December. An edit changes only that week." Proposed: it goes too,
  since the plan's heading names the week and Change day's line says which days count.
- A new activity keeps "Name it to add it to this week's plan. The rest saves as you go." Once
  it is named, the line reads "Added to this week's plan." (without the sentence note 2 removes).
  The new row now appears behind the scrim, so this line is the only sign it was added.
- An activity that isn't in the week keeps its line ("Push-ups isn't in this week's plan. Its
  plan, notes and details are from the week of 7 December."), since it says why nothing can be
  changed.
- With Add exercise gone from Edit plan's bar, Edit plan on a laptop has no way to add an
  activity: the band's + shows only outside Edit plan. That is for the build of note 4 to settle.

## Contrast (measured on the page)

No new colour is proposed. Light / dark, each passing its minimum: the modal's words on `panel`
16.7 / 13.1:1; `ink-secondary` on `panel` (the kind, empty fields, "Your trackers", a tracker's
kind) 6.8 / 7.1:1; a chosen segment and Add tracker (`on-ink` on `ink`) 15.8 / 14.4:1; a
segmented control's edge and the Name box (`control-border` on `panel`) 3.8 / 4.5:1; the focus
ring on `panel` 8.5 / 7.9:1; the new tracker's name on `tile` 14.4 / 12.0:1, and its kind
5.9 / 6.4:1; the phone page's `ink-secondary` on `canvas` 6.4 / 7.7:1. The modal's fill against
the page is 1.1:1 in both themes: the scrim, the line border and (in light) the shadow mark its
edge.

## Decision

Pending. When John picks: the options, his words, the date, and the decision IDs in
`docs/decisions.md`.

## Rounds

- **1, 2026-12-17:** the first options, from John's five notes on the round 3 build (K313–K317).

## John's picks, 2026-12-17

- **Q1 C**, with John's note, word for word: "C, and the layout of the elements in the modal should
  make good use of the width of the modal. in this exaple - i dont like the empty space under the
  "this weeks plan" title." (His screenshot: option C's 240px heading column, with "This week's
  plan" alone at the left and its fields to the right.) So the build keeps C's 960px, full-height
  modal but drops the heading column: each section's heading sits above its own content, and the
  sections flow into two columns in their arranged order, so the width carries content rather
  than empty space.
- **Q2 A**: a label column with the value or control to its right.
- **Q3 A**: the trackers in a column at New tracker's left.
- Edit plan keeps no Add on a laptop (the A key still adds); adding happens outside Edit plan
  with the + by the edit icon.

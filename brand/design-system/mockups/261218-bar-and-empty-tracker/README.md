# The bar: icons only, Ask before Print, the Edit plan icon, and Add on an empty tracker

**Question:** three calls from John's points 7, 8 and 9 of 2026-12-18: which icon the Edit plan
toggle shows in its three places (the band, Edit plan's bar and a short screen's tracker line);
where the Labs switch that puts names under the bar's icons is saved, now that the bar is icons
only; and how a new, empty tracker offers its first Add, on the week and in Edit plan. Already
decided and drawn in every window: Ask moves to just before Print… (the bar's order is Add
tracker, Delete tracker, Settings, Programmes, Ask, Print…, Full screen, Profile), and the bar is
icons only in both modes, each icon with a Tooltip. The rows, the boxes, the bar's height, where
each icon sits, the keys (E, A, S, P, F) and the accessible names stay as they are.

**Status:** decided: Q1 A, Q2 A, Q3 B (K336–K338)

**Link:** https://claude.ai/artifact/4kTUiPRPaZs9jGhmkeLXma (slug `1e5cb733-4962-438c-83ef-b58400f1e479`)

The page draws every window with `proto.js` (a 1440 × 900 laptop, where the planner's scale u is
1.125, and a 390 × 844 phone, folded) and `proto.css` (the cards' styles, every proposed value a
`--candidate-*` property), each in a light and a dark pane side by side. Dashed frames are parts of
a window at real size. Every icon is Lucide 1.61's own shape, copied from
`node_modules/@lucide/vue/dist/esm/icons`. Questions 2 and 3 draw question 1's option A.

## Options

### 1. The Edit plan icon (point 9)

The toggle is one control in three places; each option changes it in all three.

- **A.** A gear (Lucide `settings`) for Edit plan, and Settings in the bar moves to
  `sliders-horizontal`; its name, place and S key stay. (Recommended: it is the icon John named,
  and each icon then means one thing.) Costs: two icons change at once, and the gear stops
  meaning Settings, as it does in most apps.
- **B.** `settings-2` (two sliders) for Edit plan; Settings keeps its gear. Costs: sliders also
  mean settings in many apps, so Edit plan's bar shows two settings-like icons.
- **C.** `pencil-ruler` for Edit plan; Settings keeps its gear. Costs: six strokes, the busiest at
  a phone's 26px, and not the gear John asked for.
- **D.** Today's `square-pen`, for comparison. Costs: John found it unclear, and Ask uses it for
  New conversation.

### 2. Names on the bar's icons (point 7)

Drawn, as decided: the bar is icons only, each an IconButton at the week's size (34px in 54px on
this laptop, 26px in 44px on a phone) in `ink`, its name in a Tooltip under the pointer after
400ms and at once on keyboard focus. On a phone Edit plan's six actions then fit one line (the bar
117px tall as drawn). With a new Labs switch on, "Names under the icons", every icon in the bar
and the band shows its name under it (14px on a laptop, 16px on a phone), the Edit plan toggle, +
("Add exercise") and Work included: all or nothing. The bar's names are `ink`, the band's take
their icon's `ink-secondary`. The week's arrows stay bare either way. On a phone with names on,
the toggle's name pushes the week right of centre and the actions take two lines (194px as drawn).
The switch sits in Settings › Labs under Activity sections, with the hint "Shows each icon's name
under it, in the bar and beside the week. Off, an icon shows its name when you point at it."

The open question is where its value is saved; nothing on screen differs:

- **A.** Saved with the account, like Activity sections: one choice on every device, synced like
  Week view. (Recommended: knowing the app doesn't change from one device to the next, and Labs'
  other setting works this way.) Costs: an API change, a column and its sync, about 15 files.
- **B.** Kept on each device, like Theme. Costs: no API change, but a new device or browser starts
  with icons only and the switch has to be found again.

### 3. Add on an empty tracker (point 8)

A tracker with no rows shows an Add under its day names, on the week and in Edit plan, until its
first row is added. The words are the app's own per kind ("Add exercise" for strength and
mobility, "Add cardio", "Add food"), not "Add activity" or "Add item". A programme tracker never
shows it. Today the empty tracker shows only its day names, and in Edit plan on a laptop no Add is
on screen at all.

- **A.** A secondary Button with the plus icon and the kind's words, centred in the space one row
  would take: 54px tall on this laptop, 44px on a phone, the size of View current week.
  (Recommended: a framed button reads as the next thing to do, the same in both modes.) Costs: the
  WeekGrid card gains an empty state with a Button, and centred it sits apart from the name column.
- **B.** A quiet row in the first row's place: "+ Add exercise" in `ink-secondary` in the row
  name's type, left-aligned under the name column, a 44px target, a hairline under it. Costs:
  easier to miss, and it could read as a row named "Add exercise".

## Contrast (measured on the page)

Light / dark, each passing its minimum: a bar icon on its own (`ink` on `canvas`) 15.8 / 14.4:1;
the Edit plan toggle, + and Work, a band icon's name with Labs on, the quiet row (B) and the
switch's hint (`ink-secondary` on `canvas`) 6.4 / 7.7:1; an icon or a name under the pointer
(`ink` on `tile`) 14.4 / 12.0:1; a Tooltip's words (`on-ink` on `ink`) 15.8 / 14.4:1; a bar icon's
name with Labs on and the Button's words (A) 15.8 / 14.4:1; the Button's frame (`control-border`
on `canvas`) 3.6 / 5.0:1; the focus ring 8.1 / 8.7:1. No misses.

## Decision

Q1 A (a gear for Edit plan, Settings moves to sliders-horizontal, K337), Q2 icons only with the Labs switch saved with the account (A, K336), Q3 B (a quiet "+ Add exercise" row, K338). 2026-12-18. John: "Edit plan icon A, labels siwtch in labs A, Empty tracker B". Recorded in `docs/decisions.md` §4.54.

## Rounds

- **1, 2026-12-18:** the first options, from John's points 7, 8 and 9, word for word:
  - 7: "in the navbar - [Image #6] - lets put the `ask` item to the left of the `print` item. and
    lets ensure that in the navbar, all elements are either with text labels or without. the
    toggle to select can be a labs feature."
  - 8: "when i add a tracker using the "add tracker" modal, i can add a tracker just fine, and
    when the modal closes i get an empty tracker. if the tracker is empty, i want a button on it
    saying "Add activity|item" (it depends on the type of tracker weather its an activity or
    item) so that i can add something to it straigh away. at the moment i need to exit edit mode,
    then click add activity, which is too many clicks."
  - 9: "the "navbar area" in normal mode is nice but still a bit unclear - [Image #7] - lets try
    making the "go into edit mode" icon a gear cog or something."
  - Asked which should be the default for point 7, with a Labs switch for the other, John
    answered: "Icons only, both modes".
- **2, 2026-12-18:** John picked. Q1 A (a gear for Edit plan, Settings moves to sliders-horizontal, K337), Q2 icons only with the Labs switch saved with the account (A, K336), Q3 B (a quiet "+ Add exercise" row, K338).

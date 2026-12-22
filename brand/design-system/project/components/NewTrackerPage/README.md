New tracker, what Edit plan's Add tracker opens at `#/new-tracker`: a name, a kind with a line on what you log, and the trackers already there (K124, K128, K322). On a laptop it is the Dialog card's Page size over Edit plan (K319, mockup `261217-modals-and-fields`, Q3 A); folded it is a page of its own, framed like the new item page (ItemPage, K104).

## Use

- **Opening it:** the Sidebar's "New tracker" (`layers-plus`, in its Manage trackers group, key T, K369, K375), on the week and in Edit plan. It opens with the cursor in Name.
- **On a laptop (K322):** a modal, the Dialog card's Page size, 960u wide and as tall as its content, over Edit plan under the scrim. Its head holds its title, "New tracker" in `title-2`, and ×. Its body is two columns: the trackers list at the left, 264u wide with a `line` rule at its right, then the form 32u further on: Name, up to 560u wide, then Kind, its label (`label` `ink`) over the control. Its foot, under a `line` rule, holds Cancel (a quiet Button) and "Add tracker" (the primary Button), right-aligned. Esc, ×, a press on the scrim and the browser's Back close it.
- **The trackers list (Q3 A):** "Your trackers" in `label` `ink-secondary`, then the account's trackers in the week's order, deleted ones left out. Each is its name in the page's text at 600, then a line in `caption` `ink-secondary`: the kind and its size in the week on show ("Strength · 7 activities", "Food · 1 activity", "Cardio · no activities"), or for a programme's tracker where its run is ("Strength · a programme, week 3 of 12"; "…, not started"; "…, ended"). The last entry is the new tracker on `tile`: "New tracker" in `ink-secondary` until a name is typed, then the name; under it the chosen kind and "new" ("Mobility · new"). It is a preview, hidden from assistive technology.
- **Folded (a phone, an iPad held upright):** a page of its own, with no bar, like Settings and an item's page (K52), the layout below, and the list under the form, a `line` rule above it.
- **The page's head,** folded, on the page's margins: at its left the arrow back (K311): an IconButton link, Lucide's `arrow-left` at the week's size (30px in a 48px target on a laptop, 26px in 44px on a phone) in `ink-secondary` (`ink` on hover), named "Back to the week", with a Tooltip that says so, and at its right Cancel (a quiet Button) and "Add tracker" (the primary Button), so Add tracker is in view while the page fills. Then "New tracker" in `label` `ink-secondary`, the page's `<h1>`, over a TextField labelled "Name", up to 560u wide, 28u above the first row.
- **The rows,** folded, like an item's page (Layout A, K65): a `line` rule above each, its heading in `title-2` over its content.
  - **Kind:** a SegmentedControl with the registry's kinds in its order, Strength first and chosen, then Cardio, Food and Mobility. It has no visible label: the row's heading, "Kind", names it (K128). It is as wide as its kinds, never the row. Under it, in `body` `ink` at the page's text size, one plain sentence for the chosen kind, with no label: what you log. Strength: "Log sets, reps, time and weight." Cardio: "Log time and distance." Food: "Log portions." Mobility: "Log sets, reps or hold time, each side." The line are a polite live region, so a screen reader hears it change. A kind added to the registry (`src/lib/trackerTypes.ts`, its `settings` and `marks`) joins the control with its own line. On a phone the control may wrap onto two lines, as any SegmentedControl may.
- **Add tracker,** or Enter in Name, adds the tracker after every other, empty, with its kind's daily target, starting in the week on screen. New tracker closes, back to the week, still in Edit plan, with focus on Add tracker in the bar, which shows the new tracker. Cancel, Esc and the arrow back add nothing and put focus back on Add tracker.
- **The name** is trimmed and holds up to 60 characters (the field stops there). An empty name shows the TextField's error, "Enter a name.", adds nothing and puts focus in Name. An account holds at most 100 trackers, deleted ones included; past that the error says "An account holds at most 100 trackers, deleted ones included."
- The sizes are the item page's (main.css): labels and text 19u, every control 60u tall. Folded, the head's buttons wrap under Back where they must.

## States

| State | Look |
| --- | --- |
| Opened | Name empty and focused, Strength chosen, its line under the control; the list's last entry "New tracker", "Strength · new" |
| Named | the list's last entry says the name |
| A kind chosen | that segment in `ink` with `on-ink` words, its line under the control |
| No name | the Name field's error, "Enter a name." |
| Folded | a page: Back, Cancel and Add tracker at its top, the list under the form |

## Accessibility

- On a laptop a modal dialog named by its title, "New tracker" (`aria-labelledby`), the page behind hidden to assistive technology; focus goes to Name as it opens and back to Add tracker on close. Folded, one `<h1>`, "New tracker". Kind and the list are each a `<section aria-labelledby>` on their heading.
- The list's new entry is `aria-hidden`: the form already says what it holds.
- The SegmentedControl is a single-choice toggle group named "Kind" by `aria-label`, since the row's heading is its visible name; the kind's line is `aria-live="polite"`.
- Add tracker is the form's submit button (in the modal's foot, tied to it by `form`), so Enter in Name adds.

## You provide

The kinds and their lines (the tracker-type registry), the account's trackers with their sizes and runs, and what Add tracker, Cancel and Back do.

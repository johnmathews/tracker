# Programme days and their order

**Question:** how planned days look on a phone, and how to set the order programmes run in. John: "the recommended
days do have their different border color, but its not obvious enough at all", and "we should probably arrange plans in
order and let the user set the order and the rest days".

**Status:** decided, 2027-01-01: 1 A and 2 A

**Link:** https://claude.ai/artifact/S5YjrjwobA85tV2vE7LaE6 (slug `cb17005a-dfde-45f3-b26c-e2b0482284d3`)

`proto.js` and `proto.css` draw every window, live, with John's own week (Mon 28 Dec 2026 to Sun 3 Jan 2027, on Fri 1 Jan).

## Settled before the mockup (John, 2027-01-01)

- Planned days keep their colour once they have passed: "so that i can look at a current week and see that there are
  'scheduled days' in place".
- A missed session moves the whole order along: "otherwise i could do less of one programme than another. shifting keeps it
  even". Rest days move too.
- Under what is planned, Today lists what was missed in the last 7 days, or else tomorrow's. Activities with no days of
  their own are always in the first list.
- "Edit plan" becomes "Edit programme". "Plan" stays the word for an activity's sets and reps.

## Options

**1. The order**, in a new Order tab on the Programmes page:

- **A.** A list of the seven places, from today, each with its next date. (Recommended: the order is what is being set, and
  it is the same on a phone.)
- **B.** A calendar of this week and next, where dragging swaps two days.

**2. Planned days on a phone:**

- **A.** A border of 3.25 units (3.7px, from 2px) on every planned day, marked ones too. (Recommended: it shows the whole
  week's plan.)
- **B.** The same border, and a marked day goes back to grey.
- **C.** As A, with an 18% fill of the colour in the empty boxes.

**3. Today** has no options. It draws the answers above, for John to check.

## Assumed in the drawings

- A session counts as done when at least half of its activities are marked. What was left out of it is then missed. (First
  drawn as any activity; John's Tuesday push-ups showed that one is too few.)
- A session done out of turn counts, and its next place is passed over once.
- An activity of a programme with days that aren't its sessions' (the 5 km run) keeps its own days, outside the order.
- Kettlebells' two sessions differ (get-up in one, squat in the other) and take turns.

## Decision

John, 2027-01-01: "1. A 2. A". The list for the order, and the thick border on every planned day on a phone, marked ones
too. John was asked to check the two Today screens and raised nothing. Recorded as K513 to K521 in
[decisions.md](../../../../docs/decisions.md).

## Rounds

- **1, 2027-01-01:** the first options.

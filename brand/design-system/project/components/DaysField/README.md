The seven days of the week as toggles in one row, any number chosen, for an activity's recommended days.

## Use

- On the activity page, **Recommended**, on every kind of tracker and on a programme's activity (ItemPage, K417). In the programme builder, **Recommended days**, in each ActivityCard, with the hint "Their boxes are coloured in the week."
- Seven boxes of their own, 6u apart, 344u across in all at most, narrowing with a phone rather than wrapping. Beside their label they narrow to 270u before they drop under it. Each is 36u tall with a 1px `control-border` edge, `radius-sm`, on `panel`, its day's three letters at 16u in `ink`. Each size is at least that many pixels, and follows the page as the other controls do (K330, K410).
- **A chosen day** is quiet, as a SegmentedControl's chosen segment is (K405): a `tile-hover` fill inside an inset 1.5px `ink` ring, its letters at 600. Never `pen`: pen means done. Never the Labs colour: that belongs to the box in the week.
- **The hint:** one line in `caption`, `ink-secondary`, 4px under the days. It is one block with the days, so it starts level with the first day beside the label, and goes under the label with them where there is no room.
- **The goal and the days (K429):** on the activity page the hint says what the two mean together when they differ: "Any 5 of these 6 days.", "These 3 days, and any 2 others.", "This day, and any 1 other." With a goal of 7 no choice is left: "These 4 days, and the other 3." No line when they match, when no day is chosen, or with a goal of 0. The goal alone counts, so the line explains and never changes it. Its numbers are figures, as the goal's box has.
- **The order's sessions** (programme order spec §3): on the page of a programme's activity, while its programme is in the order, the hint says which sessions it is in: "In the order: first session.", "In the order: first and third sessions.", "In the order: every session." or "Not in the order." What the goal and the days say follows it on the same line. No order, or a programme outside it: nothing is added.
- **Label:** in `label` style over the days, or at their left in a page's label column (K321). Folded it is over them there too.
- One choice of several is a SegmentedControl or a RadioCard, and an on or off setting is a Switch. This is only for days of the week.

## States

- Hover on a day not chosen: `tile` fill. Colour changes take 120ms, none under reduced motion.
- Focus: a solid 2px `focus` outline at 2px offset on the day, drawn above its neighbours.
- Error: one line under the days in `error-ink`, in the hint's place, saying why they can't be saved.
- None chosen is a normal state: the activity has no recommended days.

## Accessibility

- Built on Reka UI's ToggleGroup (`type="multiple"`): a `role="group"` named by the label, of `<button aria-pressed>` days. Each day's name is its full word, "Wednesday", as hidden text beside the three letters, which are hidden from screen readers.
- Keyboard: Tab enters the group on one day and Tab again leaves it; the arrow keys move between days; Space or Enter adds the day or takes it away.
- Folded, each day keeps a 44px tall touch area, an unseen strip 5px above and below its box (K349).

## You provide

- `label`, the days as `v-model` (codes from `mon` to `sun`, handed back in week order), and a `hint` or an `error` when there is one.

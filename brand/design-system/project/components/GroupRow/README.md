A group of activities in the week (K277 to K280): folded, one row with the group's name, its activities' names and one box a day; open, the activities in from the heading with a rule down their left.

## Use

- **What a group is (K277):** a name on strength and mobility activities, such as Push Ups on Push Ups, Sideways, Lizard and Diamond. Each activity keeps its own marks and its own times a week; the group has no goal. Activities with the same group (case aside) sit together in the week, where its first activity is. A group's name is 1 to 40 characters.
- **Folded (the default):** the heading in the row's name type (body-large 600) with a chevron (Lucide, 22px, `ink-secondary`) after it, pointing down. Under it, the activities' names joined by " · ", in caption type (16px on 22px), `ink-secondary`, never cut. Then a box per day, a DayMark box at the normal size, drawn as a counted day is (K198): the solid fill in a pen, with the number on it in the serif at 700 in paper (`canvas`).
- **The number:** the day's sets added up over the group's activities. A day marked without a count (great, partial or missed) adds 1, and so does a run. A day with nothing marked is the empty box. In a rolling window, a day whose week plans none of the group's activities has no box (K244).
- **The pen (K278):** the best mark of the day. `pen` when any activity met its sets or was marked great, else `pen-partial` when any was partial, else `pen-missed`.
- **A press:** anywhere on a folded row opens the group, and never marks a day. The boxes are a summary, not buttons. A press on the open heading folds it again. Each device keeps its own groups open or folded (localStorage); a group starts folded.
- **Open (K279):** the heading keeps its name, the chevron points up, and it drops the names and the boxes, on a shorter line (max(48px, 56u)). On a phone it keeps the rule under it. Each activity's row follows, its name in by 28u (16px on a phone), with a 3px `line` rule down the left: at 30% of the indent on a laptop, 3px in on a phone, where it runs down the name's line and the boxes' line and stays at the left edge while the days scroll. The activities' boxes stay in their day columns and mark as any row's do.
- **In Edit plan (RowGrip card):** the heading has a grip that carries the whole group; each open activity has its own, and moves inside the group or out of it. A row let go over another row's middle half groups with it: "Group with Deep Squats" makes a group named after that row, the dropped one first; "Add to Push Ups" puts it at the top of the group. The activity page's Group field (GroupField card) does the same by name.
- **Where:** strength and mobility trackers. A programme tracker's plan is its programme's, so it has no groups. Cardio and food have none.

## States

Folded; folded with the pointer on it (the name underlines, 2px, 3px offset); open; focus on the heading's button (the 2px focus ring).

## Accessibility

- The heading is a `<button>` in the row's header cell, with `aria-expanded`, named for the group and its activities, the words on show first so a voice command that says them names it (WCAG 2.5.3): "Push Ups: Push Ups, Sideways, Lizard, Diamond. A group of 4." It is its cell's stop in the grid's keys (WeekGrid card): Enter or Space opens it.
- The folded boxes are `aria-hidden`; the button's name lists the activities, and opening the group reads each one's days.
- The number in paper on each pen: 5.1:1 on `pen-missed` in light and 5.7:1 in dark, as a counted day's. The names in `ink-secondary` on `canvas` meet 4.5:1 in both themes.

## You provide

The group (its name and activities, in plan order), whether it is open, and each day's box: the number and the best mark's kind, or none.

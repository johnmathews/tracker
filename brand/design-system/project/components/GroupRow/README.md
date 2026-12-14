A group of activities in the week (K277 to K280): folded, one row with the group's name, its activities' names and one box a day; open, the activities in from the heading with a rule down their left.

## Use

- **What a group is (K277):** a name on strength and mobility activities, such as Push Ups on Push Ups, Sideways, Lizard and Diamond. Each activity keeps its own marks and its own times a week; the group has no goal. Activities with the same group (case aside) sit together in the week, where its first activity is. A group's name is 1 to 40 characters.
- **Folded (the default):** the heading in the row's name type (body-large 600) with a chevron (Lucide, 22px, `ink-secondary`) after it, pointing down. Under it, the activities' names joined by " · ", in caption type (16px on 22px), `ink-secondary`, never cut. Then a box per day, a DayMark box at the normal size, drawn as a counted day is (K198): the solid fill in a pen, with the number on it in the serif at 700 in paper (`canvas`).
- **The number:** the day's sets added up over the group's activities. A day marked without a count (great, partial or missed) adds 1, and so does a run. A day with nothing marked is the empty box. In a rolling window, a day whose week plans none of the group's activities has no box (K244).
- **The pen (K278):** the best mark of the day. `pen` when any activity met its sets or was marked great, else `pen-partial` when any was partial, else `pen-missed`.
- **A press:** anywhere on a folded row opens the group, and never marks a day. The boxes are a summary, not buttons. A press on the open heading folds it again. Each device keeps its own groups open or folded (localStorage); a group starts folded.
- **Open (K279):** the heading keeps its name, the chevron points up, and it drops the names and the boxes, on a shorter line (max(48px, 56u)). On a phone it keeps the rule under it. Each activity's row follows, its name in by 28u (16px on a phone), with a 3px `line` rule down the left: at 30% of the indent on a laptop, 3px in on a phone, where it runs down the name's line and the boxes' line and stays at the left edge while the days scroll. The activities' boxes stay in their day columns and mark as any row's do.
- **In Edit plan (RowGrip card):** the heading has a grip that carries the whole group; each open activity has its own, and moves inside the group or out of it. A row let go over another row's middle half groups with it: "Group with Deep Squats" makes a group named after that row, the dropped one first; "Add to Push Ups" puts it at the top of the group. The activity page's Group field (GroupField card) does the same by name.
- **Renaming in Edit plan (K282):** the heading's name is its field, with the activity page's click-to-edit look (TitleField card, K257, K262): a click puts the cursor in the name where it landed, in the row's name type (body-large 600), with no box and no fill; the cursor alone shows it. The chevron, the activities' names and the boxes still open the group or fold it; outside Edit plan the whole heading does, as above. Enter or a click away saves the name, trimmed; Escape puts it back. An empty or unchanged name saves nothing, and a name past 40 characters keeps its first 40. The new name goes on every activity of the group, in the week on show, and carries forward into the weeks after it, as a change to the Group field does (K127, K280). The group stays open or folded as it was.
- **A name another group has (K282):** the two become one group, as choosing that group in the Group field would: spelled as the other group is, the renamed group's activities at the top of it, where it stands. Case aside, so "push ups" joins Push Ups.
- **A group just made by a drop (K282):** "Group with Deep Squats" opens the new heading's name with all of it selected, so typing replaces it at once. Enter or a click away keeps whatever it says.
- **Where:** strength and mobility trackers. A programme tracker's plan is its programme's, so it has no groups. Cardio and food have none.

## States

Folded; folded with the pointer on it (the name underlines, 2px, 3px offset); open; focus on the heading's button (the 2px focus ring, only when the keyboard put it there, K283); renaming in Edit plan (the cursor in the name, no fill; the keyboard's 2px ring at 2px offset when Tab reached it); a group just made by a drop (its name selected).

## Accessibility

- The heading is a `<button>` in the row's header cell, with `aria-expanded`, named for the group and its activities, the words on show first so a voice command that says them names it (WCAG 2.5.3): "Push Ups: Push Ups, Sideways, Lizard, Diamond. A group of 4." It is its cell's stop in the grid's keys (WeekGrid card): Enter or Space opens it.
- The folded boxes are `aria-hidden`; the button's name lists the activities, and opening the group reads each one's days.
- In Edit plan the name is a `contenteditable` `role="textbox"` named "Group name, Push Ups", and the button holds the chevron alone, keeping its name, a 44px target round the 22px chevron that takes no more room than it; the activities' names under it are `aria-hidden`, since the button's name says them. Like the grips, the name keeps its own place in the Tab order and its own keys (WeekGrid card, Accessibility), so Tab reaches it, the arrows move the cursor in it, and the grid's arrows and the grip's Space work as before. Enter saves and puts focus on the heading's button; Escape puts the name back and does the same.
- The number in paper on each pen: 5.1:1 on `pen-missed` in light and 5.7:1 in dark, as a counted day's. The names in `ink-secondary` on `canvas` meet 4.5:1 in both themes.

## You provide

The group (its name and activities, in plan order), whether it is open, and each day's box: the number and the best mark's kind, or none. In Edit plan, that its name is a field, whether to open that field with the name selected (a group a drop just made), and what to do with a new name.

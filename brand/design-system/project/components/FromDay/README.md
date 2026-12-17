One line under an activity's plan that says which day a change to the plan counts from, ending in "Change day", which opens a Popover of the days it can count from (K286, mockup `261216-plan-changes-from-a-day`, option 1C).

## Use

- **Where:** on the ItemPage, in the plan section, under the plan's fields, for an activity in the week the page shows (not a programme's, not a new one). The day applies to every change made on the page: the fields, Sides, Weight and Times a week. The name, the group and the measure are the whole week's and never count from a day.
- **The line,** in `body` `ink-secondary` at the page's text size, the day in `ink` at 600:
  - This week, before a pick: "Changes count from today, **Wed 16 Dec**." Today is the default.
  - Another week, before a pick: "Changes count from **Mon 7 Dec**, the whole week." Its Monday is the default, so an edit covers the whole week, as it did before K286.
  - After a pick: "Changes count from **Tue 15 Dec**.", or "… from **Mon 14 Dec**, the whole week." for a Monday, and "… from today, **Wed 16 Dec**." for today.
  - Then **Change day**, a TextLink's look on a button (it opens a panel, it goes nowhere): `ink`, a 1px underline at 3px offset, 2px while its panel is open and under the pointer.
- **The change in force (K288):** once the week has a change in its plan, the ItemPage's sentence takes the line's place, "From today, **Wed 16 Dec**: 15 reps. Mon and Tue keep 12.", and ends in the same Change day. There a pick moves the change to the day picked: the new values count from it, and the days before keep the old ones.
- **The panel** is a Popover (its card) anchored under Change day, left edges aligned, 8px below, kept on screen with a 16px margin: `panel`, 1px `line`, `radius-lg`, `shadow-overlay`, `space-4` padding, 296px wide. Its title, "Count changes from", is in `label` (the Popover's short-choice title), then a radio row per day:
  - **This week:** today first, then each earlier day, back to Monday: "Today, Wed 16 Dec", "Tue 15 Dec", "Mon 14 Dec, the whole week". Later days are not offered.
  - **Another week:** every day, Monday first: "Mon 7 Dec, the whole week", "Tue 8 Dec" … "Sun 13 Dec".
  - ", the whole week" is in `ink-secondary`; the rest of a row is `ink`.
  - A row is at least 48px tall, its words in `body` (18/24), 12px after a 22px radio: a 1.5px `control-border` ring, and chosen, filled `ink` with an 8px `on-ink` dot. Under the pointer a row takes no fill: the dot is the target's cue, and the whole row is pressable.
- **A pick closes the panel,** focus goes back to Change day, and the line names the day. Picking the day already chosen just closes it.
- The chosen day lasts while the page shows that week; another week, or leaving the page, starts again at the default.
- Doesn't print: the plan section doesn't.

## States

| State | Look |
| --- | --- |
| This week | "Changes count from today, **Wed 16 Dec**. Change day" |
| Another week | "Changes count from **Mon 7 Dec**, the whole week. Change day" |
| A day picked | the line names it: "Changes count from **Tue 15 Dec**. Change day" |
| Open | Change day's underline at 2px; the panel under it with today (or Monday) chosen |
| A change in force | the ItemPage's sentence in the line's place, ending in Change day (K288) |
| Focus | the global solid 2px `focus` outline round Change day, and round the focused row in the panel |

## Accessibility

- Change day is a `<button type="button">` with `aria-haspopup="dialog"`, `aria-expanded` and `aria-controls` (Reka UI's Popover). Its words say what it does; the line before it says the day now.
- The panel is a `role="dialog"` labelled by its title. Inside, the rows are a `role="radiogroup"` labelled by the same title, each row a `role="radio"` button with `aria-checked` (Reka UI's RadioGroup), named by its words ("Mon 14 Dec, the whole week").
- On open, focus goes to the chosen row. The arrow keys move between rows and check each as they go, as a radio group does, and the panel stays open. A day takes effect when it is picked: Space, Enter or a press on a row picks it, closes the panel and puts focus back on Change day. Escape closes it with the day as it was and returns focus to Change day; Tab past the last row, or a press outside, closes it with the day as it was too (Popover card, F14).
- Ids are stable and say what they are: the line `<id>`, Change day `<id>-change`, the rows' group `<id>-days`, each row `<id>-day-<0–6>` (0 is Monday). The ItemPage's `<id>` is `item-from-day`.
- Contrast: the line is `ink-secondary` on `canvas` with the day in `ink`; the rows are `ink` and `ink-secondary` on `panel`; the ring is `control-border` on `panel`, 3:1, all measured by the gate.

## You provide

- The line's words before Change day, as parts with the day marked strong (`fromDayLine` in `src/lib/words.ts` writes them; the ItemPage's sentence comes from `changeSentence`).
- The rows: each day's number (0 for Monday) and words (`fromDayOptions`).
- The chosen day, and its change handler.
- An `id` for the line, unique on the page.

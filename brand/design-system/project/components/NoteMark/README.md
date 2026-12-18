A folded corner that says a note is there: in a day's cell, the person wrote a note for that day; after a week row's chips, the activity's note is hidden from the week and a press opens it.

## Use

- **In a day's cell:** a right triangle, 10 × 10px, filled with `ink-secondary`, its right angle flush in the top-right corner of the DayMark cell. In CSS: a 10px box with `clip-path: polygon(0 0, 100% 0, 100% 100%)`.
  - It sits on an empty day's cell or a marked one's alike (great, partial or missed). It never touches the DayMark's box or its fill, even where a drawing runs past the box's edge.
  - It doesn't press: the DayMark around it does.
- **After a week row's chips: a hidden note (K335, K340; mockup `261218-week-rows`, Q3 B).** An activity whose note is hidden from the week keeps no note line (WeekGrid, Two lines a row). In its place the same corner follows the chips on the name's line, `max(10px, 10u)` square, 0.3 of the name's line below the line's top, and the name line's gap before it. It is a button: a press opens the note in a Popover titled with the activity's name, the note as the week's note popover shows it, then one line in `caption` `ink-secondary`: "Hidden in the week. Show it again on its page." A press anywhere else, Escape or a second press closes it.
  - Its target is 44 × 44px, centred on the corner, as an icon-only button's is (foundations). The target takes no room: the name line counts the drawn corner alone.
  - The target never takes a press from a box or the name: where it reaches them, they keep their own. On a phone in a tracker whose rows are one line, the name's cell is 36px tall, so the target is 44 × 35 there.
  - The panel covers everything under it, the boxes included, on a phone and a tablet held upright too. While it is open, the corner alone closes it.
  - It counts in the name line's width, which sets the name column's (K343).
  - The switch that hides the note is on the activity's page (ItemPage, Show in the week).
- Only where a note exists. Never a placeholder corner, an "add note" hint or a count of notes. A hidden activity with no note shows no corner.
- **Print:** a day's corner prints in the light theme's `ink-secondary`, like the rest of the sheet. A hidden note's corner stays off paper, as the note does.

## Why a folded corner

- **It is a notebook's own sign** for "something on this page": a turned-down corner. It fits the brand without imitating paper.
- **It sits apart from the session's mark.** The DayMark is a box in the middle of the cell, filled with a marker drawing; the corner is a small solid triangle at the cell's edge, outside the box, in `ink-secondary`, so it can't be mistaken for a session of any kind, at any size, in any pen, or in print.
- **It needs no font and no language.** The mockup's italic "n" was a letter: it reads as an abbreviation only in English, could be mistaken for a figure, and depends on the serif loading. A short serif stroke was the other candidate; at 10px it reads as a tick or a stray pen mark.
- **It stays out of the way.** In the corner, it never overlaps the DayMark's box or the focus ring, and it is `ink-secondary`, so the marks stay the strongest thing in the grid.
- **One sign for one meaning.** After the chips it still means "a note is here", one the week doesn't spell out, so the row keeps its one line and the note stays a press away.

## States

| State | Look |
| --- | --- |
| In a day's cell | present; it doesn't change on hover or focus, the DayMark around it does |
| After the chips, at rest | the corner in `ink-secondary` |
| After the chips, under the pointer or open | the corner in `ink` |
| After the chips, keyboard focus | the system's solid 2px focus ring round the corner |

## Accessibility

- In a day's cell: `aria-hidden="true"`. "has a note" in the DayMark's accessible name carries it ("Squats, Thursday 22 October, today, has a note").
- After the chips: a `<button>` named "Push-ups: a hidden note", with `aria-haspopup="dialog"` and `aria-expanded`. In the week's grid it is one of the name cell's other controls: F2 reaches it and Escape leaves it, as the note line's button (WeekGrid, Accessibility). The open panel is labelled by its title, the activity's name.
- `ink-secondary` meets 3:1 as a mark on `canvas` in both themes (4.5:1, measured by the gate).

## You provide

- In a day's cell: whether the day has a note. Place it inside the positioned DayMark cell.
- After the chips: the activity's name and its hidden note, in markdown.

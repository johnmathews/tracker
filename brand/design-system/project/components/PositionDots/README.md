A ring for each screen in a list, the one on show filled, so it is plain where you are in the list (K443, mockup `261229-position-dots`).

## Use

- **When:** screens that are shown one at a time, in an order, as the week's trackers are (PlannerScreen). One dot for Today while it shows, then one for each tracker. With one screen there are none.
- **A dot:** a ring max(8px, 10u) across, its line max(1.5px, 1.5u), in `ink`, so black in light and white in dark. The one on show is filled with `ink`. Never `pen`, which means done, and never a tracker's colour, which is under its name.
- **Its room:** max(24px, 28u) along the row and max(24px, 24u) across it, which is also what a press takes. In a phone's column 8px dots stand 16px apart.
- **It fills as the title changes,** as a move starts, not when it lands.
- **Where it stands** is the page's choice, by the window and never by the tracker, so the dots keep their place from one tracker to the next. On the week, the first of these that fits:

| Window | Place |
| --- | --- |
| Unfolded, 900px tall or more | a row in the band, in 24u of its own, 36u from 1100px, midway between the tracker's colour line and the hairline (K499). Edit plan's bar has the same room, empty |
| Unfolded, shorter | a row in the gap between the band's hairline and the day names, which stay where they were |
| Folded | a column in the left margin, in the middle of the window |

- **Not** in Edit plan, on a short screen, which has no band, or on paper.

## States

| State | Look |
| --- | --- |
| Not on show | a ring, `canvas` inside it |
| On show | filled with `ink`, over 150ms, at once when motion is reduced |
| Hover (not on show) | a second ring, 2px outside it; the name in a Tooltip after 400ms |
| Keyboard focus | solid 2px `focus` outline at 2px offset around the target; the name in a Tooltip at once |
| Only showing the position | the same dots, taking no press |
| Forced colours (high contrast) | the browser drops every background, so the line of the one on show thickens to fill it |

## Accessibility

- With a mouse or trackpad and an unfolded page it is a `<nav>` named "Trackers", each dot a `<button>` named by its tracker, the one on show `aria-current="true"`. Tab reaches each, and Enter goes there.
- On a touch screen, and folded, the dots only show the position: a finger needs a bigger target than the space has. They are hidden from a screen reader there, as each screen's heading names it.
- The dot on show differs by its fill, not by colour. `ink` on `canvas` is far over 3:1 in both themes.

## You provide

The screens in order as `{ id, label }`, the id of the one on show, a name for the group, a row or a column, whether the dots can be pressed, and where to go when one is.

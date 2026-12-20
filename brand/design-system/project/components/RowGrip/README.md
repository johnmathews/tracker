A grip that carries what it leads, by pointer or by keyboard: a row of the week's plan in Edit plan, as a 44px button (K276); on a phone at the end of the row's name line, level with the name, in the middle where a row without a note centres its name (K354, K361), or a section's tile on an activity's page while it is arranged (K334).

## Use

- **Where (K276):** every row of an ordinary tracker's WeekGrid in Edit plan has one. On a laptop it sits in the page's left margin, left of the name and clear of it, centred on the row, so nothing in the row moves. On a phone it sits at the end of the name's line, its 44px reaching 10px past the line above and below. The week itself has none, and neither has a programme tracker, whose plan comes from its programme. On paper it doesn't print.
- **Look:** Lucide's grip (six dots) at 24px and a 1.5 stroke, in `ink-secondary`, on nothing. Under the pointer and while its row is carried, the icon is `ink` on a `tile` fill, `radius-sm`. The cursor is a grab hand, and a closed one while dragging.
- **A drag:** the grip takes the press itself (`touch-action: none`), so a finger drags from it at once while the rest of the row still scrolls the page. After 4px the row lifts: its cells take `panel`, with a 1px `line` edge and the overlay shadow round it, and it follows the pointer. The other rows slide apart (160ms, `cubic-bezier(0.2, 0.7, 0.2, 1)`) to show where it will land. Near the window's top (under the bar) or its foot the page scrolls under it. Let go, it settles into its place (160ms) and the plan is saved in the new order, like any change to it; plans carry forward (K127). Escape, or a cancelled touch, puts it back.
- **A group's heading** (GroupRow card) carries the whole group with it. An item of a group moves inside the group, and leaves it when let go above the heading's middle or below the group. Let go over another row's middle half, a row groups with it (K280): that row takes a `tile` with a 2px `ink` edge, the carried row lets it show through at 72%, and a tag on the carried row says "Group with Deep Squats", or "Add to Push Ups" over a group. The tag is `label` type at 600 in `on-ink` on `ink`, `radius-sm`.
- **The keyboard:** Tab reaches every grip, one per row, in the rows' order. Space (or Enter) picks the row up: it lifts as a dragged row does and the grip shows pressed. ↑ and ↓ move it a place, sliding the rows (240ms); a group hops whole, and an item of a group steps out of it past its first or last item. Space puts it down and saves; Escape puts it back and saves nothing, and leaves Edit plan open. Focus leaving a carried row puts it down where it is.
- **Reduced motion:** nothing slides or settles. The rows jump to their places.
- **A tile's grip (K334, ItemPage card, Arranging):** it leads each section's heading line while an activity's page is arranged, before the `<h2>`, with the section's Show at the line's end. It is 32 by 36px with a 20px icon, its edge drawn 8px into the tile's padding so the heading keeps its place; folded, 40 by 44px with a 22px icon. Under the pointer and while carried, the icon is `ink` on `panel`, since the tile under it is the `tile` fill. A drag lifts the tile after 4px onto `panel` with a `control-border` edge and the overlay shadow, a dashed `control-border` slot shows where it lands in either column, and the other tiles slide (160ms). Near the modal body's top or foot, the body scrolls under it. The keyboard is the row's, with ← and → for the other column: Space lifts it in place, the arrows move it (240ms), Space puts it down and saves, Escape puts it back.

## States

Default, hover, focus (the 2px focus ring), carried (pressed: `ink` on `tile`, on `panel` for a tile's grip). A lifted row, over another row's middle, shows the tag. A lifted tile shows its slot.

## Accessibility

- A `<button>` named "Move Push-ups" (or "Move Push Ups" for a group's heading, "Move Notes" for a tile), with `aria-pressed` saying whether the keyboard carries its row or tile. `aria-describedby` points at one hidden line per grid: "Space picks the row up. Up and Down move it. Space puts it down; Escape puts it back." A page's tiles have their own: "Space picks the section up. The arrow keys move it. Space puts it down; Escape puts it back." ("Up and Down move it" folded).
- Each step is said in a polite live region: "Squats picked up, 3 of 5. Up and Down move it.", "Squats, 1 of 5.", "Sideways, 2 of 4 in Push Ups.", "Squats put down.", "Squats put back.", and after a drop onto a row, "Club swings is in Deep Squats now." A tile's: "Notes picked up, 1 of 3 in the right column. The arrow keys move it.", "Notes, 1 of 2 in the left column.", "Notes put down.", "Notes put back."
- The grid's one tab stop (WeekGrid card, Accessibility) leaves the grips alone: they keep their own place in the Tab order and their own keys.
- `ink-secondary` on `canvas` and on `tile` meets 4.5:1 in both themes; the 44px target, and a tile's 32 by 36px, meet 2.5.8.

## You provide

The row's or section's name for the label, its key, and `tile` for a tile's grip. The grid, or the page's columns, place the grip and listen to it.

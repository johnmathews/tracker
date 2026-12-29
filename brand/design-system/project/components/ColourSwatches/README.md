A row of colour discs, None first and exactly one chosen, for giving a thing one of the system's measured colours where a labelled list would take too much room (K435, mockup `261229-today-and-colours`).

## Use

- **When:** a colour picked on a row that already names the thing, as each tracker on CustomiseTrackersPage. A colour that is a setting of its own, with room for its name, is a RadioCard with a swatch.
- **A swatch:** a disc of max(24px, 24u), filled with the colour, in a target max(40px, 40u) wide and max(44px, 44u) tall. The targets touch, so there is no dead space between them.
- **None:** a ring of the same size, 1.5px in `control-border`, struck through from corner to corner. It comes first.
- **Folded:** the row is as wide as its place, and its targets share it, each at most 56px wide: 43px at 375px.
- **The colours:** tokens measured at 3:1 or more on the ground they sit on, never a free picker. Real use: `tracker-blue`, `tracker-teal`, `tracker-violet`, `tracker-pink`, `tracker-orange`, `tracker-yellow` and `tracker-brown` (K434).
- A pick takes effect at once. There is no Save.

## States

| State | Look |
| --- | --- |
| Not chosen | the disc alone |
| Hover (not chosen) | a 1.5px `control-border` ring, 2px outside the disc; the colour's name in a tooltip |
| Chosen | a 2px `ink` ring, 3px outside the disc |
| Keyboard focus | solid 2px `focus` outline at 2px offset around the target |

## Accessibility

- Built on Reka UI's RadioGroup: a `role="radiogroup"` named for what the colour is for ("Colour for Kettlebells"), each swatch a `role="radio"` with `aria-checked`, named by its colour ("Blue", "None").
- Keyboard: Tab enters the group on the chosen swatch and Tab again leaves it; the arrow keys move to the next or previous one and choose it.
- The chosen swatch differs by its `ink` ring, not by colour.

## You provide

The group's name, the options as `{ value, label, tint }` (no `tint` for None), and the chosen value (`v-model`).

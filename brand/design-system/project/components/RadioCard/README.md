A list of choices, exactly one chosen, each a bordered row with a radio dot, its name and a picture of what it chooses or a line saying what it means, for a choice best decided by seeing or reading the options.

## Use

- **When:** four or more options, or options whose difference is a look rather than a word: the **Marks** setting, where each row shows its set's three marks. Also two or three options that each need a sentence to say what they mean, where the choice matters enough to read: what an app may do on the connect screen (ConnectPage). Two or three short words are a SegmentedControl; a single on/off is a Switch.
- **The list:** a visible label above it in `label` style ("Marks"), then the rows `space-2` apart, as wide as the column.
- **A row:** at least 76px tall, padding `space-1` by `space-3`, `radius-md`, a 1px `control-border` outline. In it, `space-3` apart: the radio dot (20px, a 1px `control-border` ring), the option's name in `body` `ink`, and the picture on the right (for Marks, the set's great, partly done and too difficult marks as DayMarks, `space-3` apart, drawn as the day's marks are and not pressable).
- **Chosen:** a 2px `ink` outline and dot ring, and a 10px `ink` dot in the ring. Never `pen`: pen means done.
- **With a line each:** in place of a picture, a `caption` line in `ink-secondary` under the name, which takes weight 600; the row's padding is `space-3` all round and the dot sits beside the name, not the middle of the row. Real use: **What Claude can do** on the connect screen, "Read only" ("See your plans, marks and notes.", chosen by default) and "Read and change" ("Also mark days, and add and edit items.").
- **Short rows in columns** (`columns`, K205): for many choices that are a word each, with no line. The rows sit in a grid `space-2` apart, as many to a row as fit at 150px (150u in Settings) and two to a row on a phone; each row is at least 44px tall. Real use: **Press animation** in Settings, Appearance, eleven choices.
- **A swatch in columns** (K218): a short row may end in a small picture of its choice, a swatch, when the choice is a colour. The swatch is 52px square (44px on a phone), `radius-lg`, filled with the colour's band, with "Wed" (15/18, 600) over "rest" (Source Serif 4 italic, 14/16) in the colour's ink, and `aria-hidden`. Rows with a swatch fit as many to a row as fit at 170px (170u in Settings), one to a row on a phone, and stay on one line. Real use: **Rest day colour** in Settings, Appearance: Green (the default), Blue, Violet and Sand, each swatch `rest-band-<colour>` with its words in `rest-<colour>`. Only a colour the system measured is offered, never a free picker.
- **A today swatch in columns** (K363): the same short rows for today's highlight, each colour's row ending in a little day's name, "Sat" (15/18, 600), filled with the colour and in the colour's `-on`, as today's name is in the week, with no line, 52px square (44px on a phone) at 10px corners, `aria-hidden`; the None row has no swatch. Real use: **Today's highlight** in Settings, Labs: None (the default), Orange, Pale red, Ink, Violet and Sand, each swatch `today-<colour>` with its words in `today-<colour>-on` (RadioCardTodaySwatch).
- **A recommended swatch in columns** (K416): the same short rows for Recommended days, each colour's row ending in an empty day's box with its border in the colour, as the week draws it, 52px square (44px on a phone), `aria-hidden`. None's row has none.
- **Phone:** below 640px the picture moves under the name, lined up with it, so the row never squeezes the marks or their ink.
- Real use: **Marks** in Settings, Appearance: Squiggles, Filled in, Ticks, Stamped ticks, Faces, Stamped faces (K20, K141). Names in sentence case, short enough for one line.

## States

| State | Look |
| --- | --- |
| Unchosen | 1px `control-border` outline, an empty dot ring |
| Hover (unchosen) | `tile` fill |
| Chosen | 2px `ink` outline, the ring 2px `ink` with a 10px `ink` dot |
| Keyboard focus | solid 2px `focus` outline at 2px offset around the row |
| With a swatch | the swatch keeps its colours in every state; only the outline, the dot and the fill change |

Colour changes take 120ms at most, and none under `prefers-reduced-motion`. Settings take effect at once; there is no Save.

## Accessibility

- Built on Reka UI's RadioGroup: a `role="radiogroup"` labelled by the visible label (`aria-labelledby`), and each row a `role="radio"` button with `aria-checked`. Its name is the option's name; the picture is `aria-hidden`, and a line, when there is one, is the row's description (`aria-describedby`).
- Keyboard: Tab enters the group on the chosen row and Tab again leaves it; the arrow keys move to the next or previous row and choose it, as radio buttons do.
- The chosen row differs from the others by its outline's weight and the filled dot, not by colour.

## You provide

The label, `columns` for short rows in a grid (with the `picture` slot for a swatch), the options as `{ value, label }` (with `hint`, the line, when the row says what it means), the chosen value (`v-model`), and the picture for each option (the `picture` slot, given the option).

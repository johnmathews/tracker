One day of one exercise or food: a box drawn as if on a whiteboard, empty or marked in green (great), yellow (partial) or red (missed) in the device's mark set, and the button that steps between them.

## Use

- **The box:** drawn by hand, a little uneven, about 45px across: a 60px SVG on a 36-unit square, its path stroked 1.75 units in `control-border` with round caps and joins. Marking a day never changes the box; a planned day's has a colour (below).
- **The marks:** a marked day fills the box in its pen, with one of three drawings. Each is the outline of the owner's own marker ink, lifted from a photo, straightened onto the box and traced (K17), so it is filled, not stroked, with `fill-rule: evenodd` for the paper between strokes:

  | Drawing | Look |
  | --- | --- |
  | Open zigzag | back-and-forth strokes with a sharp "N" turn at the top right and paper showing between them |
  | Solid | the box coloured in, with a ragged edge just past it |
  | Dense hatch | close diagonal strokes with slivers of paper between them |

  | Mark | Pen |
  | --- | --- |
  | Great | `pen` (green) |
  | Partial | `pen-partial` (sunny yellow) |
  | Missed ("too difficult") | `pen-missed` (red) |

  The pen says which kind a day is; the drawing carries no meaning. The person chooses it by pressing (below), and it is saved with the day, so a day keeps its drawing everywhere: in the week and in an export. A mark is written `great`, `partial` or `missed` for the zigzag, and with the drawing after it for the others: `great-solid`, `missed-hatch`.

  The box is drawn over the fill, as a pen line shows through marker. The ink runs past the box's edges, as if scribbled quickly by hand, so the SVG is `overflow: visible`. The paths are `BOX_PATH` and `MARK_DRAWINGS` in the app's `day-mark/index.ts`; the previews draw the same ones (`data-drawing` picks one, the open zigzag by default).
- **Each box its own scribble** (K203): in the week, every marker drawing (the zigzag, the hatch and the solid fill, stamped sets' included) turns and tilts by its row and day, so neighbouring boxes never look stamped from one die. It is one of eight ways round (quarter turns, flipped or not), then a tilt of up to 7° either way, a shift of up to 1 unit of 36 and a scale from 95% to 105%, as an SVG transform about the square's centre. The `seed` (the item's id and the date) decides it alone, so a box keeps its scribble on every load and device and as its count changes. The box, a count and a tick or face symbol stay upright. Without a seed (the Marks setting, the previews' other rows) the drawing is drawn as traced. `markVariation` in `day-mark/index.ts`.
- **Mark sets** (K20): Settings' **Marks** chooses how a marked day is drawn on this device. **Squiggles**, the default, are the zigzag and the hatch; a day saved with the solid fill shows as the zigzag. **Filled in** draws every marked day with the solid fill (K141). The other four draw a symbol per kind, with partial and too difficult sharing one, told apart by the pen. A red day was too difficult, not skipped, so it is never a cross or a sad face (K134, K135, K137):

  | Set | Great | Partial | Missed |
  | --- | --- | --- | --- |
  | Ticks | a tick | a wave (~) | a wave (~) |
  | Faces | a happy face | a so-so face | a so-so face |

  **Ticks** and **Faces** stroke the symbol in the pen at a marker's width (4.5 units, round ends), with the box drawn over it; the tick's long stroke runs past the box's corner. **Stamped ticks** and **Stamped faces** fill the box with the solid drawing in the pen and draw the symbol in paper (`canvas`, 3.25 units) on it. The paths are `MARK_SYMBOLS` and `markLook` in `day-mark/index.ts`. A set changes only the look: a stored `great-solid` is a tick in Ticks and the solid squiggle again in Squiggles (K21).
- **Empty:** the box alone. A day not marked is an empty box, never a dash or a grey mark.
- Each pen means its mark and nothing else: `pen-partial` is never a warning (that is `caution-ink`), and `pen-missed` is never an error (`error-ink`); a missed day is a record, not a fault.
- **What counts.** On an exercise tracker great, partial and missed all count towards the week and towards a day reaching the daily pick: the person showed up. On a food or habit tracker only a green day counts (K425): a yes, a good day, or a count at its target.
- **Pressing steps the mark, drawing first** (K17). In the squiggles an exercise goes empty → great, partial, missed in the zigzag → the same three in the hatch → empty: six marks, then empty (K141). Filled in steps the solid fill's kinds once: an exercise empty → great → partial → missed → empty. In a tick or face set there is one drawing per kind (K21): an exercise goes empty → great → partial → missed → empty; a drawing another set chose steps on from its kind.
- **Counted sets** (K198, K201, K207): on a strength or mobility tracker, an exercise with 1 set or more counts one set a press: empty → 1 → 2 → … → its sets, and on past them up to 20, where a press changes nothing. The day is the solid fill in its pen, `pen-partial` below the exercise's sets and `pen` at them and past them, whatever the mark set, and the count sits on it: the serif at 700 in paper (`canvas`) on either pen, as a stamped set draws its symbol (K202). Red is never reached on such an exercise, and an exercise of 1 set goes straight to green. Its name says "1 of 2 sets", or "1 of 1 set" and "2 of 1 set" on one set. A day marked before counting, with no count, empties on the next press, and the press after counts 1. The pen and the name follow that day's own sets: when the plan changes on a day of the week (K286), each day reads against the sets it had, so the same 2 sets are `pen` on a Monday of 2 sets and `pen-partial` on a Wednesday of 3.
- **The count** (K342, amends K202): in a DayMark the number is the pill's size, `--detail-text` (it shrinks with the names on a laptop, K392), the size of the chips beside the row's name, so the number in a box and the numbers by the name are one size on every screen: 30.4px at 2560×1290, 23px at 1920×970, 19px at 1280×800, and 18px on a phone and on paper. It is HTML text centred over the drawing, not part of the SVG, since a drawing's own text can only scale with the drawing (it was half the drawing's height, 18 of its 36 units, so 52px on a 3840×2160 screen's box against 30px chips). A folded group's box draws its number the same way (GroupRow). Drawn alone, as the Marks setting shows a counted day, the count stays in the drawing at 18 of its 36 units; Recent weeks keeps its small one at 27 (K199).
- **A run's days of recovery** (K240): on a run (`measure: "run"`, K239) a press counts the days of recovery the run needs: empty → 0 → 1 → 2 → 3 → empty. It counts as one set, always met, so the box is the solid fill in `pen` with the number on it in paper, exactly as a counted set (K198, K202); the number is the stored count less one (`recoveryDays`), since 0 is no count. A long press takes a day off, and empties from 0. A count above 3 days, left from when the item counted sets, shows as no count: the plain mark. Its name says the days: "Easy run, 0 days of recovery", "1 day of recovery", "3 days of recovery", so the number on the box is in the name.
- **A food's or a habit's day** (K424): its `measure` decides the box, the solid fill in every mark set. **Yes or no** goes empty → yes → no → empty: `pen` with a paper tick, `pen-missed` with a paper cross, the symbols 3.25 units in `canvas` as a stamped set's are. The cross belongs here alone; an exercise's red day was too difficult, so it never has one. **Traffic light** goes empty → good → in between → bad → empty, the pen alone with no symbol. **Count** is a counted day, against the item's target for the day (`perDay`): empty → 1 → 2 and on to 20, `pen-partial` below the target and `pen` at it. A food marked before measures, in any drawing, shows by its pen. An empty box means nothing was logged, never a no.
- **Presses** (K201): a press steps the day on (the next mark, or one set more) as the finger or button comes up. A long press, held 500ms without moving more than 10px, steps it back (the mark before, or one set fewer, and empty from the first) the moment it is long enough; letting go adds nothing. Three presses in a row, each within 400ms of the last, empty the day: the first two step it on as they land, so a quick 2 → 3 → 4 → empty is what shows. A press that turns into a scroll does nothing. A long press on a box is the box's own, and its context menu, text selection and callout are kept back. No long press opens Edit plan (Header card, K292). A locked day takes none of them, so a long press on its box does nothing. `pressHandlers` in the app's `lib/presses.ts`. An exercise with no sets or one, cardio and a food keep the cycles above. The mark is stored as `partial-solid` or `great-solid`, and the count beside it, from 1 to 20.
- **Press animation** (K204, K205): a press that adds a set plays the account's press animation (K206) on the box, as the count changes. On a day without sets it plays only when the press lands on great. A long or triple press, a press that changes nothing, a partial or missed step, and a change that arrives from another device play nothing. Each is drawn in the box's pen after the press (`pen`, or `pen-partial` below the sets), in a layer over the box that never takes the pointer, and lasts under 1.3s:

  | Animation | Look |
  | --- | --- |
  | Pop | the mark swells to 116% and settles, 220ms |
  | Wiggle | the box turns −9°, 8°, −6°, 4°, −2° and back, 420ms |
  | Stardust | nine tiny four-point stars rise about 40px and fade |
  | Explosion | sixteen dots and streaks burst 40–64px out; the mark jolts to 110% |
  | Fireworks | two sparks climb above the box and burst into rings that drift down |
  | Whirlpool | ten dots spiral in and vanish into the box; the mark turns in after them |
  | Stamp | the mark lands like a rubber stamp, big and light, then down with a bounce, 280ms |
  | Splat | six marker blots flick just past the box and dry away |
  | Ripple | a soft wave of ink swells out of the box, then two 4px rings follow it and fade, about 0.9s (K209) |

  **Random** deals from a shuffled deck of the nine, so every nine presses play all nine, never the same one twice running (K208); **None** plays nothing. Settings, Appearance chooses it, saved with the account (SettingsPage, K206). Unpicked it is Pop, and None when the device asks for reduced motion; one the person picks plays whatever the device asks. The ink may cross the row's rules and neighbouring boxes for that moment; the grid's layout never moves.
- **Filling a cell** (K24, K341): on screen the WeekGrid makes each day cell a size container. The button is the cell's height less 8px, from 44px up to 86% of the cell's width or 144px, whichever is less, so it grows with its row. Edit plan holds it under 86% of the view's day width as well (`--mark-max`, K281). The drawn square (the box's outline, 28.75 of the drawing's 36 units) is the button less 12px, and never smaller than before, three quarters of the button (the drawing at 94% of it): 6px of paper shows inside the button on each side, and the squares of neighbouring rows are 20px apart, which keeps a scribble (K203) off the next row's square on rows up to 117px. At 2560×1290 with ten rows that is a 97px button and an 85px square; at 1920×970, 74px and 62px; on a phone, 44px and 33px. The rest of the cell is quiet space, so neither the ink past the box nor the focus ring touches a neighbour.
- **The fixed size:** a 64 × 64px button centred in a 76px square cell, with a 60px drawing. Paper uses it, and so does a mark drawn outside a grid (the Marks setting's rows).
- **Today:** the mark looks as on any day, and its name says "today". By default nothing marks today on screen (K36). With Settings › Labs › Today's highlight on a colour, the WeekGrid fills today's day name only; the box looks as on any day, with no line round it (WeekGrid, Today's highlight, K363).
- **A planned day** (K415, K416, K518; `docs/specs/2027-01-01-programme-order.md` §6, mockup `270101-programme-order`, 2A): the box's border takes the account's colour from Settings › Labs › Recommended days (`recommended-<colour>`, Violet by default) in place of `control-border`, and its name adds "recommended". It keeps the colour once marked, so a past week still shows its plan. Folded, this border is 3.25 units, 3.7px on a phone; elsewhere it is the box's 1.75. A day that isn't planned keeps the plain 1.75 everywhere. The WeekGrid says which boxes are planned. Paper keeps the plain border.
- **On a rest day** (K218): the box and its marks sit on the rest day's band, when the account's look is Band, and draw exactly as on any day. A rest day changes nothing about the button: it presses, counts and animates as usual, and its name doesn't mention rest (the day's name in the heading says it, WeekGrid).
- **Note:** a NoteMark (a 10px folded corner in `ink-secondary`) in the cell's top-right corner, flush to the corner. It sits outside the box, never on it.
- The same DayMark sits in the Exercises, Cardio and Food grids, in every layout.
- **Print:** the light theme's colours on white paper, from either theme: the box and the marks keep their light colours (K16). A stamped symbol and a count take the light `canvas`, since the canvas itself goes transparent. See WeekGrid.

## States

| State | Look |
| --- | --- |
| Empty | the `control-border` box |
| Empty, hover | the box darkens to `ink` |
| Planned, empty or marked | the box in `recommended-<colour>`, 3.25 units folded |
| Great | the box filled in `pen` |
| Partial | the box filled in `pen-partial` |
| Missed | the box filled in `pen-missed` |
| In a tick or face set | the kind's symbol in its pen, or stamped: the box solid in its pen, the symbol in paper |
| Counted, below the sets | the box solid in `pen-partial`, the count on it in paper (`canvas`), in every mark set |
| Counted, at or past the sets | the box solid in `pen`, the count on it in paper (`canvas`), in every mark set |
| A food's or a habit's yes, no | the box solid in `pen` with a paper tick, in `pen-missed` with a paper cross |
| A food's or a habit's traffic light | the box solid in `pen`, `pen-partial` or `pen-missed`, no symbol |
| Today | any of the above, named "…, today" |
| On a rest day's band | any of the above, unchanged, on `rest-band-<colour>` |
| Has a note | any of the above plus the folded corner |
| Keyboard focus | solid 2px `focus` outline at 2px offset around the 64px button, never clipped |

A marked box doesn't change on hover. A press draws the next mark at once; the box's hover colour changes in 120ms at most, and not at all under `prefers-reduced-motion`. Nothing celebrates, except the account's press animation when a press adds a set (above, K204). No confetti.

## Accessibility

- A `<button type="button">` with `aria-pressed`, true for any mark, so a screen reader announces the change when a day is marked or cleared. The name says which day of which row; it adds the kind only for partial and missed, since pressed already says a great day is marked. A counted day says its count against the exercise's sets in the kind's place:

  | Cell | Accessible name | State |
  | --- | --- | --- |
  | Push-ups, Monday, great | "Push-ups, Monday 19 October" | pressed |
  | Squats, today, great | "Squats, Thursday 22 October, today" | pressed |
  | Squats, today, partial | "Squats, Thursday 22 October, today, partly done" | pressed |
  | Squats, today, missed | "Squats, Thursday 22 October, today, too difficult" | pressed |
  | Squats, today, partial, with a note | "Squats, Thursday 22 October, today, has a note, partly done" | pressed |
  | Push-ups (2 sets), today, 1 set counted | "Push-ups, Thursday 22 October, today, 1 of 2 sets" | pressed |
  | Push-ups (2 sets), Monday, 2 sets counted | "Push-ups, Monday 19 October, 2 of 2 sets" | pressed |
  | Push Ups, 2 × 12 to Tuesday and 15 reps from Wednesday, Tuesday, 2 sets counted (K287) | "Push Ups, Tuesday 15 December, 2 of 2 sets of 12 reps" | pressed |
  | Park run, today, 0 days | "Park run, Thursday 22 October, today, Easy run, 0 days of recovery" | pressed |
  | Park run, Monday, 2 days | "Park run, Monday 19 October, 2 days of recovery" | pressed |
  | Fish, Monday, yes (K424) | "Fish, Monday 19 October, yes" | pressed |
  | Fish, Tuesday, no | "Fish, Tuesday 20 October, no" | pressed |
  | Vegetables, Monday, in between ("good", "bad") | "Vegetables, Monday 19 October, in between" | pressed |
  | Water, Monday, 3 of its 5 cups | "Water, Monday 19 October, 3 of 5 cups" | pressed |
  | Fish, Saturday, empty | "Fish, Saturday 24 October" | not pressed |
  | Push-ups (2 sets), Monday, planned, 2 sets counted | "Push-ups, Monday 19 October, recommended, 2 of 2 sets" | pressed |

  VoiceOver reads the fifth as "Squats, Thursday 22 October, today, has a note, partly done, toggle button, selected". Write the weekday and the month in full in the name; the visible header can stay "Thu 22".
- Today's mark says so twice: `aria-current="date"` on the button, and "today" in its name. The name carries it for every screen reader; `aria-current` lets assistive tech and the grid's keyboard model (WeekGrid) find today's mark without parsing words. Nothing on the box itself marks today: by default nothing on screen does (K36), and Today's highlight is the grid's, on the day's name (K363).
- The NoteMark is `aria-hidden`; "has a note" in the name carries it.
- Enter and Space step the mark on, Backspace steps it back and Delete empties it (K201); the button names Backspace and Delete in `aria-keyshortcuts`. A screen reader's activation is a press. Inside a WeekGrid the mark is one cell of a roving-tabindex grid (see WeekGrid); on its own it is an ordinary tab stop.
- Contrast, measured by the gate in both themes: `pen` reaches 4.5:1 on `canvas` and `panel` (it is also the text of a met total) and 3:1 on `tile`; `pen-missed` reaches 3:1 on `canvas`, `panel` and `tile`; the box is `control-border`, 3:1 on `canvas`, `panel` and `tile`; so is each `recommended-<colour>`. `pen-partial` is the exception, by the owner's choice (K18): a sunny yellow is 1.5–1.9:1 on the light grounds, and the gate holds it to 1.5:1 so it can't fade further; in dark it is above 7:1. The box drawn over it keeps a yellow mark findable. The kinds are told apart by their pens, the owner's call (K15): a fill of any kind differs from the empty box by shape, and the accessible name says "partly done" or "too difficult", but someone who can't tell green from red sees only "marked" in the squiggles. The tick and face sets give great its own shape, but partial and too difficult share the wave or the so-so face, told apart by the pen alone, by the owner's choice (K135, K137). A stamped set's paper symbol on `pen-partial` is 1.8:1 in light, by the owner's choice (K23), held to 1.5:1 by the gate; on `pen` and `pen-missed` it reaches 3:1 in both themes. A count is the pill's size at 700 in paper (K202, K342): from 18px on a phone and on paper, which is under large text's 18.7px at 700, to 30px on a large screen. On `pen` it is 4.9:1 in light and 8.8:1 in dark, so it reaches 4.5:1 as body text too, and on `pen-partial` 10.8:1 in dark and 1.8:1 in light, the stamped sets' ratio there, by the owner's choice; the gate holds it to 1.5:1. Its number says the count without colour, and the name says it against the sets. On each rest day's band (`rest-band-green`, `-blue`, `-violet`, `-sand`), the gate holds the box (`control-border`), `pen` and `pen-missed` to 3:1 and `pen-partial` to 1.5:1, in both themes (K225); Sand's light band leaves `pen-partial` the least room, at 1.51:1.

## You provide

The row's name, the full date, whether it's today and whether it's planned (`recommended`), the day's mark (`null`, or a kind with its drawing: `'great'`, `'partial-solid'`, `'missed-hatch'` and so on; `Mark` in `lib/storage.ts`), whether it has a note, the device's mark set (`set`, `MarkSet` in `lib/storage.ts`; the squiggles when not given), on a counted day its count (`count`, 0 for none) and the exercise's sets that day (`sets`) for the name, on a food or a habit what its day records (`measure`, with a count's `unit`; its target for the day goes in `sets`), and in a week whose amount changed on a day the day's amount (`amount`, "12 reps", "2 min"), which the name adds after the sets, the `seed` for its scribble (the item's id and the date, `"<id>|<YYYY-MM-DD>"`), and the press handler. The button emits `toggle` with the press (`add`, `back` or `empty`, `Press` in `lib/tracker.ts`), and the handler steps the row's cycle (`nextMark` or `prevMark` with `cycleFor(item, set)`), or on an exercise with 1 set or more its count (`nextCount` or `fewerCount` with the sets from `countedSets`). The pens are fixed tokens. `DayMarkDrawing` draws the mark alone, without the button, for a picture of a mark (the Marks setting, and Recent weeks). Drawn small, as Recent weeks draws it at 24px, `small` makes the count three quarters of the drawing's height (27 of its 36 units), so it still reads (K199). `chipCount` leaves the number out of the drawing and sets it over it as HTML at `--detail-text` (K342, K392): DayMark and a folded group's box use it, and the drawing's parent is `relative`, with the drawing centred in it.

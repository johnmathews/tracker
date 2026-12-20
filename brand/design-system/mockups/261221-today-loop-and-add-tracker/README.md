# Today's loop on a phone, and Add tracker's icon

**Question:** two calls from John on his iPhone (390 × 844, upright), 2026-12-21.

1. **Today's loop.** With Settings › Labs › Today's border on (Orange), should a phone draw one
   loop round all of today's column, as the laptop does, instead of a box round today's name and
   each of today's boxes (K352)? If so, what happens where a row's name line crosses the loop?
   John: "When I 'show the current day' using the orange border, can we have one big loop around
   all the activities for day, instead of each individual activity on today's column being in its
   own box?"
2. **Add tracker's icon.** In Edit plan on a phone, the band's + (Add exercise) sits right above
   the bar's + (Add tracker, the first icon of [Add tracker, Delete tracker], K351). John asked
   to see alternatives for Add tracker's icon.

Stays as it is: the laptop's loop (K352), the colours and Fill today's name (K353), the rows (K340,
K354), the band (K350), the bar's groups (K351) and the band's +.

**Status:** decided

**Built:** K362, K363 (2026-12-21)

**Link:** https://claude.ai/artifact/4dH83fFGQvCjkBF7LNz5HD (slug `1d5c207d-82c3-460c-85ca-f38e4b3828d4`)

The page draws every window with `proto.js` and `proto.css` (every proposed value a
`--candidate-*` property), each in a light and a dark pane. The gear in any window toggles Edit
plan. `try.html` draws one window at full size. Its panel picks the loop, Add tracker's icon, the
day that is today (Sunday or Wednesday), the colour, Fill today's name, a rest day today, Edit
plan, Names under the icons, the screen (phone or laptop) and the theme.

## Options

### 1. Today's loop on a phone

Each loop runs from the top of today's name to 6px under the last row's rule, 3px in from the
column's edges (as a rest day's box is), with 8px corners (`--candidate-loop-r`) and the 2.25px
line as built. Fill today's name fills the name's cell out to the loop and down to the day names'
rule, in every option. Today is drawn on Sunday (only long lines and the note reach it) and on
Wednesday (almost every line crosses it).

- **A. Over the words.** One continuous loop, drawn on top of the name lines. Costs: an orange
  stroke through letters wherever a line reaches today; midweek it crosses most rows twice.
- **B. Steps behind the words.** The same loop, drawn under the name lines. Each line's run of
  words has the page under it, 4px either side (`--candidate-knockout-pad`), so the loop stops at
  the words and carries on after them. No word is cut, faded or moved. (Recommended: it is the one
  loop asked for, and every word stays whole and clear of the line.) Costs: midweek the loop has a
  gap at most name lines. Its top, its foot and its run down the boxes still hold the column
  together. In Edit plan a row's grip knocks the loop out too.
- **C. A tinted column.** The loop with the border's colour at 8% over the page inside it
  (`--candidate-today-tint`), the words over both. Costs: a second colour on the week. The orange
  tint is 1.0:1 from the green rest band in light. A met day's name in pen is 4.45:1 on it in
  light (a miss). The line still shows between letters.
- **D. Names stop short.** The name lines end 8px before the loop, their last 20px faded. Costs:
  words go missing. Midweek a line gets about 95px, so "Kettlebell halos" loses most of its name
  and both chips. The same plan reads differently on each day of the week.

### 2. Add tracker's icon

Lucide 1.61 (the app's `@lucide/vue`), the shapes copied from `node_modules`. Each is drawn with
Names under the icons off and on (K336).

- **A. `list-plus`.** Costs: it says "add an item to the list", which is what the band's + (Add
  exercise) does.
- **B. `square-plus`.** Costs: still a +, only boxed. A square is also the week's day box.
- **C. `copy-plus`.** Costs: the app already uses it for "Copy to library" (ProgrammesPage,
  SharedPreviewDialog), and it says "duplicate".
- **D. `layers-plus`.** (Recommended: trackers are a stack of screens, and this adds one to the
  stack. Its outline is unlike a bare +, and nothing else in the app uses it.) Costs: the busiest
  of the four at 26px; the + is small.

## Contrast (measured on the page)

Only Q1 C adds a pairing. On the orange tint, light / dark: a name (ink) 14.26 / 12.50; a chip or
note (ink-secondary) 5.80 / 6.71; a met day's name (pen) **4.45** / 7.69, a miss in light; an
empty box (control-border) 3.27 / 4.31; the orange loop 4.23 / 7.35. The other colours' loops on
their own tints: pale red 3.22 / 7.51, violet 6.02 / 7.20, sand 5.61 / 8.49, ink 13.54 / 11.76.
The green rest band beside the orange tint: 1.01 / 1.12. A, B and D use the line and the fill as
built (K352, K353). Q2 changes only shapes; the bar's icons stay `ink-secondary` on `canvas`
(6.44 / 7.72).

## Decision

2026-12-21, from John on his iPhone (`docs/decisions.md` §4.57).

1. **Today's loop: none of the options.** John: "Let's remove the loop option entirely and just
   have the current day highlighted as with existing options. It's very clear which day is
   "today" with only the day of the week highlighted with its particular background color". Asked
   where, he answered "Everywhere": no line on any screen, laptop or phone; the chosen colour
   fills today's day name; the separate Fill today's name switch goes. Built as **K363**, which
   supersedes K352's line and K353's switch. Labs calls the setting Today's highlight; its key is
   still `todayBorder`.
2. **Add tracker's icon: D, `layers-plus`,** for the reason given as recommended: trackers are a
   stack of screens and this adds one to the stack; it looks nothing like a bare +; nothing else
   uses it. Built as **K362**.

## Rounds

- **1, 2026-12-21:** the first options. Q1 swaps in B, the loop stepping behind the words, for
  the suggested "clip or fade the words" (which is drawn as D, to show what clipping costs
  midweek). Q2 adds the reason each icon is or isn't a fit, from the app's own icon use.

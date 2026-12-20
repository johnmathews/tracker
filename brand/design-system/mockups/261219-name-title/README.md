# The tracker's name as the title, today's column, and Edit plan's icons

**Question (round 2):** two calls left for John's points 4, 5 and 6 of 2026-12-19, one experiment
behind Settings › Labs: how the Labs section sets the experiment up, and which colours today's
border offers. Decided in round 1, and drawn in every window:

- **No week line** (decided). Nothing shows which week is on screen, on the week or in Edit plan.
  On another week "View current week" (K130) follows the name as a quiet link. The band is as tall
  as today's (95.5px at 1440) and the title line under it goes, so the day names start 76px higher
  at 1440 (60px at 1288). The heading still says "Strength & Mobility, Week 51" to a screen
  reader. On a phone, on another week, the link cuts "Strength & Mobility" to 22px and an ellipsis.
- **Today's column** (decided): a border, max(2px, 3u), rounded at the top, in a colour picked in
  Labs, orange by default. **Fill today's name**, a switch, fills the day's name cell in the
  border's colour out to the border at the left, right and top, down to the day names' rule, its
  words in the colour's own ink; a met day keeps its underline. Folded, the border goes round
  today's box in each row and the fill fills the day's name box. Amends K36 under the switch.
- **Edit plan's groups** (decided): [Add tracker, Delete tracker] [Programmes, Ask] [Settings,
  Print…, Full screen, Profile], 32u apart (36px at 1440). Work shows on the week only, at the far
  right, and goes in Edit plan. The groups are laid out unseen on the week, so the name has the
  same room in both modes. A phone leaves out Print… and Full screen and puts the groups on a line
  under the band.
- The name is the band's title in the week's type, just after + (centred in the band as built, John 2026-12-20: "the tracker name should be centered"); Edit plan changes only the right
  end; the name is a TitleField in Edit plan; a long name drops to the section title's size, then
  is cut. In Edit plan the daily target moves into the grid's corner on a laptop.

Stays as it is: the rows, the boxes, the keys, the week swipe, short screens and paper.

**Status:** decided: no week line; today's border in five Labs colours plus Fill today's name; three separate Labs settings; Edit plan groups [Add tracker, Delete tracker] [Programmes, Ask] [Settings, Print, Full screen, Profile], Work in normal mode only (K350–K353). The border and Fill today's name were superseded on 2026-12-21 by K363 (mockup `261221-today-loop-and-add-tracker`): no line, today's name filled

**Built:** K350 (Tracker name as the title), K351 (Edit plan's three groups, also with the switch off), K352 (Today's border) and K353 (Fill today's name), 2026-12-19/20. Two changes in the build. The "Back to" chevron (K42) goes under the switch (John, 2026-12-20: "Drop it under the switch (Recommended)"). The name is centred in the band, as the week title is, not started after the + as drawn here (John, 2026-12-20, after trying it: "the tracker name should be centered").

**Link:** https://claude.ai/artifact/1zaBYy7pKPEipZ9msqKpgP (slug `0809d80e-97fc-4d4e-8ef9-c7af18090e98`)

The page draws every window with `proto.js` and `proto.css` (every proposed value a
`--candidate-*` property), each in a light and a dark pane; the gear in any window toggles Edit
plan. `try.html` draws one window at full size; its panel picks the page (the week or Settings ›
Labs), the Labs option, today's colour, Fill today's name, Edit plan, the week, Saturday's state,
the tracker, Names under the icons, the screen and the theme. On the Settings page the colour rows
and the switches work, and switching the experiment off draws the week as it is today.

## Options

### 1. The Labs section (decided: B, separate settings)

After Activity sections and Names under the icons.

- **A.** One Switch, "Tracker name as the title", hint "Shows the tracker’s name at the top in
  place of the week, with a line round today. Edit plan then adds only the icons on the right."
  While it is on, under it, set in 24u with a rule: **Today's border**, a RadioCard with a swatch
  in each row (as Rest day colour), and **Fill today's name**, a Switch, hint "Fills the day’s
  name in the border’s colour, out to the border." (Recommended: the border is part of the
  experiment John asked for, so one switch turns the look on and off, and the colours show only
  when they do something.) Costs: no border without the name title; the section changes height.
- **B.** Three settings of their own; Today's border adds None, the default, hint "A line round
  today’s column. None keeps the week as it is." Costs: three settings to read, and Fill today's
  name does nothing while the border is None.

### 2. Today's colours (decided: all five)

Each a `--candidate-today-<colour>` with a `-on` for the fill's words. Violet and Sand take the rest
inks' values for a role of their own, as `paused-ink` takes `error-ink`'s.

- **A.** Five: **Orange** (the default) `#b5530e` / `#ff9d57`, words `on-ink`; **Pale red**
  `#c46b63` / `#f4a29a`, words `ink` light and `on-ink` dark; **Ink**, words `on-ink`; **Violet**
  `rest-violet`; **Sand** `rest-sand`, words `on-ink`. (Recommended: John's three plus two quiet
  ones from the system.) Risks: dark Orange is as light as the yellow pen (1.3:1 apart); Pale red
  is 1.5:1 from `pen-missed` and could read as a missed day, and in light it sits at both limits
  (3.0:1 on tile and bands, 4.5:1 for its words); Ink is the heaviest line, the same as the day
  names' rule; Violet and Sand repeat the rest ink when Rest day colour is the same, and Violet is
  1.2:1 from `focus` in lightness (35° apart in hue). Left out: green, yellow (the partial pen),
  blue (focus and Rest day colour Blue), teal.
- **B.** Only Orange, Pale red and Ink. Costs: no quiet choice, and John asked for some from the
  system.

## Contrast (measured on the page)

Light / dark, the lowest of canvas, tile and the four rest bands (needs 3:1), then the fill's words
(needs 4.5:1): Orange 4.0 / 6.4, words 4.7 / 8.5; Pale red 3.0 / 6.6, words 4.5 / 8.7; Ink
13.6 / 11.0, words 15.8 / 14.4; Violet 5.8 / 6.3, words 6.8 / 8.3; Sand 5.4 / 7.6, words 6.3 / 10.0.
View current week (`ink-secondary` on `canvas`) 6.4 / 7.7; the name (`ink` on `canvas`)
15.8 / 14.4. No misses; Pale red has no margin in light.

## Rounds

- **1, 2026-12-19:** the first options, from John's points 4, 5 and 6 (request.md, word for
  word on the page), his answers "Labs switch (Recommended)" and "Show me options" for the week,
  and on Print and Work: "We need to keep both. That was an oversight from me. Show me in the
  mockup".
- **2, 2026-12-19:** John's answers (picks.md, word for word). The week: "we dont need it. once i
  start scrolling the day names are replaced with dates and i have a button to click to go "back
  to today", and today is always highlighted, so therefore i can always get back to today."
  Today's column: "We want a border, let the user choose a few colors in their lab settings. i
  think a warm orange, a pale red, ink, would be some good colors to let the user choose from.
  also let them toggle highlighting the day also like in "try C" but let the highlight extend all
  the way to the border on the left, right and top", and "no green, orange default, use the
  design-system to add some other suggested colors to the available options too." Print and Work:
  "work joins the second group, print joins the third", then "good point. its available in normal
  mode so we dont need to show it in edit mode. dont show `work` in edit mode". Applied: the week
  line removed (options B and C of the week and of Print and Work taken off), the colours and the
  fill drawn, and the Labs section and the colours opened as questions 1 and 2.


## Decision

2026-12-19. Round 2 answers: colours "All five (Recommended)" (orange, pale red, ink, violet, sand); Labs layout "Separate settings" (B: three settings, Today's border with a None choice, usable without the name as the title). Earlier answers are in Rounds. Recorded as K350–K353.

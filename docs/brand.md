# Brand and design system

> Purpose
>
> Where Tracker's brand lives, what its colours, type and marks mean, how the design
> system is kept, and how to change it. Read it before designing or building any screen.

## 1. The direction

The brand is **Notebook**: a paper fitness tracker made durable. It borrows the whiteboard's focus
on now (today and this week get one bold, obvious place), the restraint of Apple Notes, the quality
of a Moleskine without its nostalgia, and the star chart's mark per session made by hand. Two
layers keep the tension apart: **Now** (the week filling the screen) and
**Record** (months and years, quiet and dense). The reasons, goals, anti-goals and the calls K1–K8
are in the [brand design](specs/2026-10-24-brand-design.md), and the rulings in
[decisions.md](decisions.md) §4.

## 2. The design system

The design system is a claude.ai Design System artifact:
<https://claude.ai/artifact/9pkE17ugXFGGyBirapyCgH>. It holds the brand book, the tokens in a light
and a dark theme, every component with a live preview and its guidelines (Basics, Forms, Overlays, Planner,
Feedback, Screens, Ask), the cover and the assets. The artifact is private to its owner until it is shared, so
other readers work from the source below. Agents designing for Tracker read its README
first.

Its source lives in this repository, at the same paths the artifact uses:

| Path                                             | Contents                                                                     |
| ------------------------------------------------ | ---------------------------------------------------------------------------- |
| `brand/design-system/SYSTEM.md`                  | The artifact's URL                                                           |
| `brand/design-system/checks.json`                | The gate's settings: required components, extra contrast pairs, banned words |
| `brand/design-system/project/design-system.json` | The index: title, asset records (upload ids)                                 |
| `brand/design-system/project/tokens.json`        | Every colour, type style, space, radius and shadow                           |
| `brand/design-system/project/*.md`               | The brand book: README, `foundations.md`, `voice.md`                         |
| `brand/design-system/project/components/<Name>/` | Each component's `README.md` and `preview.html`                              |
| `brand/design-system/project/assets/`, `fonts/`  | The wordmark, app icon and icon SVGs (uploaded), and the self-hosted fonts   |

`scripts/check_design_system.py` is the gate. It measures every contrast pair in both themes, checks
the token shapes and the banned words, and with `--complete` fails when a required component has no
card. `python3 scripts/design_preview.py brand/design-system` builds an offline gallery into the
git-ignored `brand/design-system/preview/`.

## 3. Colour roles

Every colour on screen comes from a role. The ten standard roles carry the screens: `canvas` (the
page), `panel` (dialogs, the popover), `tile` (quiet fills, hover, chips), `line` (hairline rules,
never a control border), `control-border` (inputs, outlined buttons, the day's box), `ink`
(text, icons, the primary button's fill), `on-ink` (text on an `ink` fill), `ink-secondary` (dates,
goals, hints), `error-ink` (form errors) and `focus` (the focus ring). `scrim` dims the page behind a
dialog. Six more belong to controls:

- `tile-hover`: a chosen SegmentedControl segment or DaysField day, inside its `ink` ring (K405), and a day's
  name under the pointer in the week's heading.
- `danger-fill` and `danger-fill-hover`: the danger Button's fill, under `error-ink` words (K333).
- `save-fill`, `save-fill-hover` and `save-ink`: the save Button's fill and words (K377).

Eleven project roles each mean one thing, and nothing else may use them:

| Role          | Means                                                                                                                                                                                                                                                                                                                 | Never                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `pen`         | Great: a day's mark, a day that met the daily pick (its name, underlined), a met week's count in Recent weeks (underlined, K64), the app icon's ground (K139), and on a programme a met week: the underline of its count in the overview (the count itself in `ink`, K143) and its dot on the activity's chart (K145) | Links, buttons, decoration  |
| `pen-partial` | Partly done: a day's mark                                                                                                                                                                                                                                                                                             | Over the pick, warnings     |
| `pen-missed`  | Too difficult: a day's mark                                                                                                                                                                                                                                                                                           | Errors                      |
| `caution-ink` | A caution, always with words; nothing on the planner uses it (K28). The consent screen's warning does (K73)                                                                                                                                                                                                           | Errors                      |
| `paused-ink`  | A pause, at weight 600: "Paused until …" in the programme overview's grid (K166), and the lead of the week view's paused row and of the item page's lede, "Paused until Mon 28 Dec." or "Paused." (K169). It has `error-ink`'s values but not its meaning: a pause is a plan, not a fault                             | Errors, a too-difficult day |
| `edit`        | Retired (K314): it drew the line along the window's top while Edit plan showed (K112, K117, K162, K273), and Edit plan has no line now; the bar says it is on. The token stays in tokens.json until it is removed with a regenerated tokens.css | Anything |
| `rest-<colour>` | A rest day: its name in the week's heading and "rest" under it, and a Rest day colour swatch's words (K218). One of `rest-green` (the default), `rest-blue`, `rest-violet` and `rest-sand`, by the account's Rest day colour | A met day, links, buttons, decoration |
| `rest-band-<colour>` | A rest day's band down its column, behind the heading and the boxes, or on a phone a rounded box in each cell, when Rest days is Band (K218, K224, K230), and the swatch. Paired with its `rest-<colour>` | Surfaces, hover, marking today, paper |
| `rest-hover-<colour>` | A rest day's name under the pointer, when Rest days is Band: the fill of the day's name button in place of `tile` (K229). The rest ink at 8% over its band, worked out as a hex | A band, surfaces, a day at rest |
| `today-<colour>` and `today-<colour>-on` | Today's highlight, when Settings › Labs › Today's highlight is one of `today-orange`, `today-pale-red`, `today-ink`, `today-violet` or `today-sand`: the fill of today's day name, its words in the `-on` token, with no line anywhere (K363), and the Labs swatch | A met day, a rest day, links, buttons, paper |
| `recommended-<colour>` | A planned day, past, marked or to come (K415, K518), when Settings › Labs › Recommended days is one of `recommended-violet`, `recommended-orange`, `recommended-amber`, `recommended-ink`, `recommended-blue`, `recommended-dark-green` or `recommended-light-green` (K416): the border of its box, at the box's own weight or 3.25 units on a phone, and the Labs swatch | A mark, text, links, buttons, paper |
| `tracker-<colour>` | A tracker's colour, picked on Customise trackers (K434, K435): the line under its name in the band, Edit plan's bar and a short screen's title line, under its name on Today, and there under its name in the list, and the swatch. One of `tracker-blue`, `tracker-teal`, `tracker-violet`, `tracker-pink`, `tracker-orange`, `tracker-yellow` or `tracker-brown`; None, the default, uses none | A mark, text, links, buttons, paper |

The primary action is `ink`, not a brand colour (K8): one colour for "act", the pens for "done".
The rest colours are the one colour a person picks, in Settings › Appearance › **Rest day colour**:
four measured pairs, never a free picker (K218). Each colour is three tokens, its ink, band and
hover, 12 in all. Each ink reaches 4.5:1 on `canvas`, on its band and on its hover (K229); on the
band a paused row's `ink-secondary` and `paused-ink` reach 4.5:1, the box, `pen` and `pen-missed`
3:1, and `pen-partial` is held to 1.5:1, in both themes, and the gate measures all 36 pairs (K225).
The app maps the chosen colour to `--rest`, `--rest-band` and `--rest-hover` through
`data-rest-colour` on the root, since `npm run tokens` writes only the themes.
Today's highlight works the same way (K352, K363): five measured colours and None, the default,
never a free picker. Each colour reaches 3:1 on `canvas`, `tile`, `panel` and every rest band, and
its `-on` 4.5:1 on it, in both themes: 40 pairs the gate measures. The 3:1 pairs were set for
K352's line; the fill keeps them, so it stands apart from a rest band. The app maps the choice to
`--today-line` (the fill) and `--today-on` through `data-today-border` on the root.
Recommended days work the same way (K416): seven measured colours, Violet by default, and None. Each
reaches 3:1 on `canvas`, `tile`, `panel` and every rest band in both themes, 49 pairs the gate
measures. The app maps the choice to `--recommended` through `data-recommended-colour` on the root.
The two greens differ from `pen` in lightness or hue, and only ever draw a box's border.
A tracker's colour works the same way (K434): seven measured colours and None, the default. Each
reaches 3:1 on `canvas` and `panel` in both themes, 14 pairs the gate measures. There is no green and
no red, which a mark uses. The app sets it as `--tracker` on the element that shows it, since each
tracker has its own. The colour is never the only cue: the name is always beside it.
Outside the day's mark, no meaning rests on colour alone: a met day's name and a met week's count
are underlined as well as green (K60, K64), a rest day says "rest" under its name (K218), a programme's met week is a count underlined in `pen` or a filled dot beside an empty ring (K143, K145), and today adds "today" to the name, and a planned day adds "recommended" (K415, K518). The day's mark is the one exception, by the
owner's choice (K15): its pen alone tells great, partial and missed apart on screen, and the
accessible name says "partly done" or "too difficult".

## 4. The three pens

A day's mark comes in three kinds, like the green, yellow and red markers by a whiteboard (K9, K10,
K15, K18). The pens are fixed: there is no Ink setting any more.

| Pen           | Mark                    | Light     | Dark      |
| ------------- | ----------------------- | --------- | --------- |
| `pen`         | Great: the box filled   | `#2e7a4c` | `#3fd273` |
| `pen-partial` | Partial: the box filled | `#f2b300` | `#ffc21a` |
| `pen-missed`  | Missed: the box filled  | `#c0392b` | `#ff5c4d` |

`pen` reaches 4.5:1 as text on `canvas` and `panel` (a met day's name, a met week's count), and `pen` and `pen-missed` reach
3:1 as a mark on `canvas`, `panel` and `tile` in both themes; the gate measures every
pair. `pen-partial` is a sunny marker yellow by the owner's choice (K18): 1.5–1.9:1 on the light
grounds, below the 3:1 a mark should reach, and above 7:1 in dark. The dark pens are vivid, a grass
green, a sunflower yellow and a tomato red (K22). The gate holds it to 1.5:1 so it
can't fade further, and the box drawn over every mark keeps a yellow day findable. Today has no band
for being today (K36), though a rest day's band shows on today as on any day (K218); `control-border` (`#888175`) keeps the box at 3:1 on every ground.
`pen-missed` is not `error-ink`: a missed day is a record, not a fault, and `pen-partial` is not
`caution-ink`.

**The stored accent stays.** The API, the export file and the shared fixtures still carry the old
setting as `accent`, any `#rrggbb`, with `#30d158` as the default (K3a). Nothing draws it now and
nothing in the app changes it; it is kept so older data and exports round-trip unchanged.

## 5. Type

The type is set for the gym, not the desk (K19): big enough to read at arm's length, never
delicate. Source Serif 4 sets the display date, section titles, the wordmark and notes (italic) where
they are read, as in the week's popover; on the activity page, where they are typed, the notes are
in the sans, upright, like every field there (K267).
Source Sans 3 sets everything else, numbers included, with tabular figures (K4). Both are
self-hosted from the Fontsource variable packages, because the CSP allows fonts only from `'self'`.

One narrow exception (K75): the system's own monospace stack, `--font-mono`, sets text that is read
character by character and copied. That is a token and its prefix, the MCP address and the commands
in Settings › Connections, and nothing else: never numbers, labels or prose. It is not downloaded, so the
CSP is unchanged.

| Class        | Size and weight                     | Use                                                                            |
| ------------ | ----------------------------------- | ------------------------------------------------------------------------------ |
| `display`    | 44/48 serif 600 (36/40 below 640px) | The week heading, on paper only                                                |
| `title-1`    | 30/36 serif 600                     | Section titles                                                                 |
| `title-2`    | 22/28 sans 600                      | Dialog, popover and prompt titles                                              |
| `body-large` | 20/28                               | Summary lines, row names (600)                                                 |
| `body`       | 18/26                               | Running text, inputs, buttons                                                  |
| `caption`    | 16/22                               | Goals, hints, dates                                                            |
| `label`      | 16/22 600                           | Field labels, chips (18 in a row, K46); day names at the rows' name size (K60) |
| `note`       | 18/26 serif italic                  | A person's note, as read (not on the activity page, K267)                      |

Labels are sentence case, never uppercase with letter-spacing.

## 6. The marks

| Mark    | Look                                                      | Also carried by                            |
| ------- | --------------------------------------------------------- | ------------------------------------------ |
| Great   | The hand-drawn box filled in `pen`, in a 64px button      | `aria-pressed="true"`                      |
| Partial | The box filled in `pen-partial`                           | `aria-pressed="true"`, "partly done"       |
| Missed  | The box filled in `pen-missed`                            | `aria-pressed="true"`, "too difficult"    |
| Empty   | The empty hand-drawn box, about 45px, in `control-border`, or in the Labs colour (`recommended-violet` and the rest) on a planned day (K415, K518) | `aria-pressed="false"`; "recommended" in the name on such a day |
| Today   | Nothing on screen (K36); with Labs › Today's highlight, its day name filled in the chosen colour, and no line (K363) | "today" in the name, `aria-current="date"` |
| Rest day | The day's name and "rest" in the rest ink, and with Band a soft band down the column (K218) | `aria-pressed="true"` on the day's name, named "…, rest day" |
| Note    | A 10px folded corner in `ink-secondary` (NoteMark)        | "has a note" in the name                   |

A marked box is filled with one of three marker drawings, each the outline of the owner's own
marker ink traced from a photo (K17): an open zigzag, a solid fill and a dense hatch. The drawing
carries no meaning; the person chooses it by pressing, and it is saved with the day. In the squiggles a
press steps an exercise's day drawing first: great, partial and missed in the zigzag, then in the
hatch, then back to empty. The
solid fill has a set of its own (K141). The box is drawn over the fill, and the ink runs a little past the box, as a quick hand does. On an exercise every mark counts towards the week and the day's count against the daily pick.

**A food's or a habit's day** (K424, K425) is the solid fill in every mark set. Yes or no is a paper
tick on green or a paper cross on red. A traffic light is green, yellow or red alone, for good, in
between and bad. A count is its number, on yellow below the target for the day and on green at it.
Only a green day counts there. The cross is used nowhere else: an exercise's red day was too
difficult, not a no.

**Rest days** (K218, K219). Pressing a day's name in a tracker's week marks it as a rest day, and
pressing it again unmarks it. Settings › Appearance › **Rest days** picks the look: **Band** (the
default), a soft band down the day's column behind its boxes (on a phone, a rounded box in each
cell, K230), or **Name only**. Marks still work on a
rest day, and a rest day whose marks meet the daily pick shows as rest. A rest day counts as a kept
day in the run of met days and the rate. The mockup is `brand/design-system/mockups/261205-rest-day`.

**Counted sets** (K198, K201, K207). On a strength or mobility tracker, an item with 1 or more
sets counts one set per press: empty → 1 → … → its sets, and on past them up to 20. A counted day is the
solid fill in `pen-partial` below the sets and in `pen` at them and past them, whatever the mark
set. The count sits on the fill in the serif at weight 700, in paper (`canvas`), as a stamped set
draws its symbol (K202): 4.9:1 on green and 1.8:1 on yellow in light. Its name says "1 of 2 sets", or "1 of 1 set".
Red is not reachable on such an item. Recent weeks
on the item page draws a counted day the same way, at 24px, with the count three quarters of the
drawing's height, not half, so it reads at that size (K199).

**Presses** (K201). A press steps a day on. A long press steps it back: one set fewer, or the mark
before. Three quick presses empty it. On the keyboard, Enter or Space steps it on, Backspace back
and Delete empties it. A long press on a day's box is the box's own. No long press opens Edit
plan: the sidebar's Edit tracker does, or Edit programme on a programme (K292, K373, K519). Each box turns and tilts its scribble its own way, by its row
and day, so a week of marks looks drawn by hand rather than stamped (K203).

**Mark sets** (K20, K21). Settings' **Marks** chooses how marked days are drawn on this device:
Squiggles (the zigzag and the hatch, the default; a day saved with the solid fill shows as the
zigzag), Filled in (the solid fill alone, K141), Ticks (a tick, then a wave in yellow or red), Stamped ticks,
Faces (happy, then so-so in yellow or red) and Stamped faces. Ticks and faces are a marker stroke in the pen with
the box drawn over it; a stamped set colours the box solid in the pen and leaves the symbol in
paper (`canvas`, the light canvas in print). In light, paper on `pen-partial` is 1.8:1, below 3:1,
by the owner's choice (K23); the gate holds it to 1.5:1. A set changes only the look: the stored
mark stays, so a squiggle drawing comes back on switching back. In a tick or face set a press steps
an exercise great, partial, missed, then empty. Great has its own shape
in both. Partial and too difficult share the wave or the so-so face and differ by pen alone, by
the owner's choice (K135, K137).

**Press animation** (K204, K205). A press that adds a set plays a short animation on its box, in
its pen after the press: Pop, Wiggle, Stardust, Explosion, Fireworks, Whirlpool, Stamp, Splat or
Ripple, each under 1.3s, or Random (a shuffled deck: all nine once in every nine presses, never the same twice running, K208) or None. On a day without sets it
plays only when a press lands on great. Settings, Appearance chooses it, saved with the account (K206); unpicked it is
Pop, or None when the device asks for reduced motion. Ripple is a soft wave of ink then two 4px
rings (K209). The mockups are `brand/design-system/mockups/261201-press-animation` and, for
Ripple and the Edit plan bar, `261202-ripple-and-edit-bar`.

**The Edit plan bar eases in** (K210): opening Edit plan, the bar slides down from above, 300ms;
closing, it goes back up, 200ms. On a laptop the bar is the week band's height and takes its place,
so the page under it stays put (K306); folded, the page eases down under it and back up with it.
Under reduced motion the bar fades, 150ms, and nothing moves.

**The app icon** (K139) is a stamped tick: the icon in `pen` green, the box and tick in paper.
It is the favicon (which follows the browser's light or dark theme), the iPhone home-screen icon and
the manifest's icons. `scripts/app_icon.py` draws them all from the DayMark's paths and the tokens,
and CI fails when they are stale. It is the one place `pen` stands outside a day: it still stamps a
day done well. `assets/AppIcon` in the system has the README.

Print is the light theme on white paper, from either theme (K16): words, boxes and marks keep their
light colours, the surfaces go transparent and chips are outlined. Icons are Lucide outline at 1.5px stroke, never Unicode glyphs or emoji. Colour transitions
last 120ms at most and stop under `prefers-reduced-motion`. Nothing celebrates, except that a press
that adds a set may play the press animation picked for the account on its box, in its own pen (K204, K205, K206).

## 7. Voice

Plain, calm and brief, in the second person. Small numbers in running sentences are words ("Two of
three. One to go."), and figures stay figures in data ("10 of 12 this week"). No exclamation marks,
no hype, no guilt: facts, then the next step. A confirmation names the thing and uses the verb
("Remove Push-ups?", Remove), never OK or Yes. `voice.md` in the system has the rules and examples,
and its corrected copy is the source for screen strings. Its "Signing in and creating an account" section
sets the account screens' words: every account is an email, the sign-in field is "Email", a failed
sign-in names both and blames neither, creating an account asks for an email and a password (twice) under
"Create account", and where the planner sends email, "confirm" (never "verify") and "Forgot your
password?" join them. Its "Email" section sets the two emails' words: a subject naming the one
thing, one sentence, one button, how long the link works, and what to do if it wasn't you. The
gate rejects the banned words in
`checks.json`. The app's name, "Tracker" since 2026-10-26 (K44), is held in one constant,
`APP_NAME` in `src/lib/app.ts`.

## 8. In the app

The tokens reach the app as `src/styles/tokens.css`, generated by `npm run tokens`, and
`src/styles/main.css` maps each role to a Tailwind utility (`bg-canvas`, `text-ink-secondary`).
Components are built from the primitives in `src/components/ui/`, which follow the cards, and the
`/styleguide` route (never in production) renders them in both themes. The planner opens on a Today screen
(K432; the TodayScreen card), then has a screen per tracker, the
week filling each (K24–K27, K123; the PlannerScreen card). Edit plan's Add tracker opens
New tracker (the NewTrackerPage card, K124, K322), and the sidebar's Customise trackers
puts them in order (the CustomiseTrackersPage card, K431). The sidebar's Delete tracker
acts on the tracker on screen (Sidebar card, K316, K373). On a laptop, an activity's page, a new
activity and New tracker open in the Dialog card's Page size, 960u wide over the scrim (K319);
Customise trackers opens in the narrow one, 720u. Folded they cover the screen. On an activity's page the sections sit in rows of two columns
(K320), and each field's label sits in a column at its left, `--label-col` wide (K321). The Kind control lists the registry's kinds:
Strength, Cardio, Food, Mobility and Habits; main.css's `screen:`, `full:`, `folded:` and
`short:` variants and its `--u` sizes carry that layout, and `low:`, the short screen on every page,
carries the sidebar's columns (K441). The week's icons (the band's, Edit plan's
bar, a tracker's title line and the pages' Menu) share one size, IconButton's `week`: 30px in
48px targets on a laptop, a phone's 26px in 44px (K305). An icon-only control whose name is worth
showing gets a Tooltip (K312).

The bar and the activity's page changed on 2026-12-18 (decisions §4.54). The bar's controls are
icons only in both modes, each with a Tooltip that names it (K336); Settings › Labs has Names under
the icons for the other way. Since K373 the bar holds Menu and, in Edit plan, Save (K377); the sidebar's Settings keeps the sliders icon (K337). An activity's page ends in a foot: Options at its start (K385), Add another on a just-added activity, and
Remove, the red button its question has too (K384), a `danger` Button with `error-ink` on a pale fill (K332,
K333), and Save at the corner, its pale green twin (K377). Options puts a grip on each tile's heading line and the tiles move when dragged
(K334); the Notes heading carries a Show in the week switch (K335). A tracker with no rows shows an
Add row under its day names (K338). Settings and Profile open as dialogs on a laptop and stay
pages folded (K339). Rows, boxes and sticky day names are K340 to K344, in the WeekGrid card.

The week and the activity's page changed again on 2026-12-19 (decisions §4.55). Moving between
trackers takes a fresh push from a tracker's edge (K345, the PlannerScreen card), and A adds to the
tracker on show (K346). With a mouse or trackpad a few-row tracker's rows stop at 74g, never under
a two-line row (K347). Folded, the activity modal's controls are 36px with a 44px touch area, and
under 440px of content the plan's numbers are stacked rows (K348, K349). The bar's actions sat in
three groups (K351, gone with K373). Settings › Labs held the header experiment: Tracker name as
the title, the name centred in the band (K350, everyone's since K373), and Today's highlight, today's day name filled in one of the
`today-*` colours with no line anywhere (K363, which replaced K352's border and K353's switch),
the fill even round the name and rounded at every corner (K364). Since 2026-12-28 it also holds
Recommended days' colour (K416, mockup `261228-recommended-days`).
A row without a note centres its name, and a run has no "Run" chip (K354). In Edit plan, Add
tracker's icon is Lucide's `layers-plus` (K362).
On 2026-12-21 (decisions §4.60, mockups `261221-edit-menu` and `261221-sidebar`) the rule under
the day names moved up to sit as far above the first row's boxes as boxes sit apart (K366), and
the new item page lost its "New exercise" kicker (K367). The band holds Menu alone at its start
(K368), which opens the Sidebar from the left over the week:
the tracker's actions, Trackers, and the person's at its foot; the bar has no groups (K369). M
opens and closes it, and Close sits at its top left (K372). In Edit plan
the name is centred between Menu and Done, and slides there in 240ms (K370). Done is IconButton's
`done` variant, a filled `pen` square with an `on-ink` tick (K371).
On 2026-12-22 this header became everyone's: Labs lost its switch, and the old band and the bar's
groups went (K373). A phone on its side keeps each tracker's title line, with Menu alone at its
start and Done at its end in Edit plan, and the Sidebar there is 700px wide (K382), a column per group
(K374, mockup `261222-landscape-sidebar`).
Later that day (K375 to K380, mockup `261222-save-grips-grouping`) Done became Save, the `save`
Button in a pale green, and the activity modal got the same one. A dragged row groups only when it
slides right. A phone's grips moved in front of the names. The Sidebar's groups are the tracker's,
Manage trackers and the person's, further apart, and Q opens it as M does.
A second round that day (K381 to K385, mockup `261222-margins-keys-dialogs`) halved the page's side
margins, put Menu and the sidebar's Close in one place, and moved a laptop's grips in front of the
names. The sidebar's text is the size of the pages' labels. A question that takes something away
ends with the red Remove, in the activity modal's frame, and that modal's Options went to its foot.
C, T and D joined the keys, and ? lists them all.
On 2026-12-23 (K391 to K396, mockup `261223-desktop-text-size`) the activity names went to 90% and the
sidebar's text to 75% on a laptop or desktop, tuned in Settings › Labs, and the sidebar got narrower
there. Q and X close a dialog, and L opens Labs.
Later that day (K397 to K402, mockup `261223-ask-and-page-heads`) every other page got the tracker's own top
line (the PageHead card): Menu, the way back by the tracker's name, and the title in the middle. The
Sidebar opens on every page, H goes to the first screen, and ? greys what doesn't work on the page.
Ask is one centred column with wider answers, and Programmes uses the tracker's sizes.
On 2026-12-28 (K410, K411, mockup `261228-ui-scale`) Settings › Labs got Interface size, which scales
everything but the rows and day boxes on a laptop or desktop, and Settings took the activity modal's
sizes there.
The same day (K431, mockup `261228-arrange-trackers`) the sidebar got Arrange trackers (Customise trackers since K442), where the
order of the trackers is set.
On 2026-12-29 (K432, K433, mockup `261229-today-and-colours`) the planner got its first screen, Today:
what is planned for today across the trackers, and what was missed in the last 7 days or is for tomorrow, each marked
with the tracker's own DayMark. The app opens on it, and H goes to it.
Each tracker with something there has a tile, as wide as its longest row (K439, mockup
`261229-today-tiles`). The tiles are left uneven, as notes on a whiteboard are, and fit together as bricks
do, so the list is short (K501, mockup `261229-today-brick-wall`).
The same day (K434, K435, mockup `261229-today-and-colours`) each tracker could have a colour, a line
under its name, picked from the ColourSwatches on Customise trackers.
The same day (K441, K442, mockup `261229-sidebar-steady`) the sidebar's Manage trackers got one height on
every screen, and Arrange trackers became Customise trackers.
On 2026-12-30 (K502, K503, K505 to K507, mockup `261230-today-and-activity-modal`) a row on Today got its plan
in words under the name, "2 sets of 15", and each of its lists is centred by itself. A programme's activity got
the page every other activity has, its numbers saved as they are typed, with Undo. Charts end that page.
The same day (K508, K509, mockup `261230-today-shorter`) what is planned for today lost its heading and its count,
each plan there moved beside its name, and rows got shorter. Labs has a second column for those who want it.
On 2027-01-01 (K513 to K519, mockup `270101-programme-order`) the Programmes page got its Order tab, where the running
programmes take turns through seven places. Today's second list became what was missed in the last 7 days, or else tomorrow's.
Every planned day keeps its coloured border, past and marked too, and it is thicker on a phone.
[architecture.md](architecture.md) §6 describes the pipeline, and [development.md](development.md)
§3 the rules for writing components.

## 9. Changing a token

1. Edit `brand/design-system/project/tokens.json`.
2. Run the gate. It must exit 0 in both themes:

   ```bash
   python3 scripts/check_design_system.py brand/design-system --complete
   ```

3. Regenerate the app's tokens, then run the tests:

   ```bash
   npm run tokens && npm test
   ```

   A new role also needs its `--color-<role>` line in `main.css`'s `@theme inline` block, and a
   print value in its `@media print` block.

4. Publish the changed files to the artifact with `root: brand/design-system`. Send
   `design-system.json` only when its own keys change, and last.

Edits made on the artifact page itself are not in the repository. Read the changed files back
before editing here.

## 10. Adding a component

1. **The card first.** Write `project/components/<Name>/README.md` (the first sentence is the
   summary, then use, states, accessibility and what the consumer provides) and `preview.html`
   (line 1 is the `<!-- @dsCard group="…" height=N -->` marker, then a small page using only
   `var(--token)` and the type classes, in real copy). Add the name to `checks.json`
   `required_components`, run the gate, and render the previews at 375px with the
   design-system skill's `render_previews.mjs`: only the Cover may overflow.
2. **Then the Vue primitive,** in `src/components/ui/<name>/` (`<Name>.vue` and an `index.ts`). Start
   from shadcn-vue on Reka UI wherever the component has behaviour (focus, keyboard, overlays),
   style it with role utilities and type classes only, and add a spec in
   `src/components/ui/__tests__/`.
3. **Then the style guide section,** `src/styleguide/sections/<Name>Section.vue`, with one entry in
   `src/styleguide/sections.ts`, showing every state from the card.
4. Publish the card to the artifact as in §9.

PlannerScreen is a layout, not a primitive, so it has no Vue primitive or style guide section.
Its class lists are `src/lib/screens.ts`, its preview draws the layout live, and the app is where
it is checked. TodayScreen is a layout too: it is built from DayMark, SectionHeader and
IconButton in `src/components/TodayScreen.vue` and `TodayGroup.vue`.

Step 3 is checked: `src/styleguide/__tests__/complete.spec.ts` fails while a folder in
`src/components/ui/` has no section whose id is `sg-` and the folder's name.

The EmailLayout card is the other exception to steps 1 to 3: its preview reverses step 1's rule, with
the light theme's values written inline and no `var(--token)` (email clients read neither; the gate
checks it), and an email is not app UI, so it has no Vue primitive or style guide section. Its code is `api/src/tracker_api/emails.py`, which
writes the card's preview; a test fails when the two differ.

## 11. Mockups

A visual change starts as a mockup and waits for John's pick before any code changes. Each
question gets a folder in `brand/design-system/mockups/<yymmdd>-<slug>/`:

| File         | Contents                                                                                                                |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `index.html` | The options, built from the system's tokens, fonts and card CSS, each in light and dark side by side, contrast measured |
| `README.md`  | The question, the options, the decision (and its ID in [decisions.md](decisions.md)) and the private artifact's link    |
| `dist/`      | The build that is published and rendered; git-ignored                                                                   |

The design-system skill's `references/mockups.md` has the loop and its commands: `mockup.py new`
starts one, `mockup.py build` and `render_mockup.mjs` render it at desktop and phone width in both
themes, and the build is published as a private artifact that John picks from and comments on.
The first one, `261025-pen-partial-yellow`, records the choice of yellow (K18), and
`261025-full-screen-week` the full-screen planner (K24–K26).

Five decided mockups were removed on 2026-12-22: `261214-activity-groups`,
`261218-week-rows`, `261219-box-cap`, `261219-edge-push` and `261219-name-title`. The decisions,
cards and code comments still name them, and the decisions hold what was picked.

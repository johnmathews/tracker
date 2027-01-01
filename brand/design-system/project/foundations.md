## Colour

Ten standard roles carry every screen: `canvas` (the page), `panel` (dialogs, popovers, cards), `tile` (quiet fills and hover), `line` (hairline rules, never a control border), `control-border` (inputs, outlined buttons, the day's box), `ink` (text, icons and the primary button's fill), `on-ink`, `ink-secondary` (dates, goals, hints), `error-ink` and `focus`.

Six more belong to controls:

- `tile-hover`: a chosen SegmentedControl segment or DaysField day, inside its `ink` ring (K405), and a day's name under the pointer in the WeekGrid's heading.
- `danger-fill` and `danger-fill-hover`: the danger Button's fill, under `error-ink` words (K333).
- `save-fill`, `save-fill-hover` and `save-ink`: the save Button's fill and words (K377).

Eleven project roles each mean exactly one thing:

| Role | Means | Never |
| --- | --- | --- |
| `pen` | Great: a day's fill, the year strip's dots, a day that met the daily pick (its name, underlined, K60), a week that met an item's goal (its count in RecentWeeks, underlined, K64), the app icon's ground, under its stamped tick (K139), and on a programme a met week: the underline of its count in the ProgrammeGrid (the count itself in `ink`, K143) and its dot in the ProgrammeChart (K145) | Links, buttons, decoration |
| `pen-partial` | Partly done: a day's fill | Over the pick, warnings |
| `pen-missed` | Too difficult: a day's fill | Errors |
| `caution-ink` | A caution, always with words; nothing on the planner uses it since the Picked row went (K28) | Errors |
| `paused-ink` | A pause, at 600: "Paused until …" in the ProgrammeGrid (K166), and the lead of the week view's paused row and of the item page's lede, "Paused until Mon 28 Dec." or "Paused." (K169). `error-ink`'s values, its own meaning: a pause is a plan, not a fault | Errors, a too-difficult day |
| `edit` | Retired (K314): it drew Edit plan's line along the window's top (K112, K117, K162, K273), which is gone. Kept until it is removed with a regenerated tokens.css | Anything |
| `rest-<colour>` | A rest day: its name in the WeekGrid's heading and "rest" under it, and a Rest day colour swatch's words (K218). One of four, `rest-green` (the default), `rest-blue`, `rest-violet` and `rest-sand`, by the account's Rest day colour; the app maps it to `rest` | A met day, links, buttons, decoration |
| `rest-band-<colour>` | A rest day's band down its column, behind the heading and the boxes, or on a phone a rounded box in each cell, when Rest days is Band (K218, K224, K230), and a Rest day colour swatch. Paired with its `rest-<colour>`; the app maps it to `rest-band` | Surfaces, hover, marking today, paper |
| `rest-hover-<colour>` | A rest day's name under the pointer, with Rest days on Band: the fill of the day's name button in place of `tile` (K229). The rest ink at 8% over its band, worked out as a hex; the app maps it to `rest-hover` | A band, a surface, a day at rest |
| `today-<colour>`, `today-<colour>-on` | Today's highlight, a Settings › Labs choice (K363): today's day name filled with it, its words in the `-on` token, and no line anywhere; and the Labs swatch. One of five, `today-orange` (listed first), `today-pale-red`, `today-ink`, `today-violet` and `today-sand`; None, the default, uses none. Each at least 3:1 on `canvas`, `tile`, `panel` and every rest band (measured for K352's line, and kept so the fill stands apart from a rest band), its `-on` 4.5:1 on it | A met day, a rest day, links, buttons, paper |
| `recommended-<colour>` | A planned day, a Settings › Labs choice (K415, K416, K518): the border of its box, past and marked too, at the box's own weight or 3.25 units on a phone, and the Labs swatch. One of seven, `recommended-violet` (the default), `recommended-orange`, `recommended-amber`, `recommended-ink`, `recommended-blue`, `recommended-dark-green` and `recommended-light-green`; None uses none. Each at least 3:1 on `canvas`, `tile`, `panel` and every rest band; the app maps it to `recommended` | A mark, text, links, buttons, decoration, paper |
| `tracker-<colour>` | A tracker's colour, picked on Customise trackers (K434, K435): the line under its name, max(5px, 5u) thick in the band and Edit plan's bar and 3px on Customise trackers, under its name on Today (max(2px, 3u)), and the swatch on Customise trackers. One of seven, `tracker-blue`, `tracker-teal`, `tracker-violet`, `tracker-pink`, `tracker-orange`, `tracker-yellow` and `tracker-brown`; None, the default, uses none. Each at least 3:1 on `canvas` and `panel`; the app maps it to `tracker` | A mark, text, links, buttons, paper |

**The three pens** are fixed, like the green, yellow and red markers by a whiteboard; nobody picks them. The pen is what tells the three kinds apart on screen (K15); the accessible name says "partly done" or "too difficult". `pen` reaches 4.5:1 as text on `canvas` and `panel`, and `pen` and `pen-missed` reach 3:1 as a mark on `canvas`, `panel` and `tile`, in both themes. `pen-partial` is a sunny yellow by the owner's choice (K18): 1.5–1.9:1 on the light grounds, held to 1.5:1 by the gate, and above 7:1 in dark. The box drawn over every mark keeps it findable. In dark the pens are vivid, a grass green, a sunflower yellow and a tomato red (K22).

**The rest colours** are the one colour a person picks: Settings' **Rest day colour** offers four measured pairs of ink and band, never a free picker, so the boxes and the marks stay readable on every band (K218). Each colour is three tokens, `rest-`, `rest-band-` and `rest-hover-<colour>`, 12 in all. The ink reaches 4.5:1 on `canvas`, on its band and on its hover; on the band, `ink-secondary` and `paused-ink` (a paused row's words) reach 4.5:1, `control-border`, `pen` and `pen-missed` 3:1, and `pen-partial` is held to 1.5:1, in both themes: nine pairs a colour, 36 in all. Green, the default, sits near `pen`: a rest day says "rest" and has no underline, so it never reads as a met day.

**Today** has no band for being today (K36): every day looks alike, and only the accessible name says "today". A rest day's band shows on today as on any day (K218). Settings › Labs › Today's highlight can fill today's day name in one of five measured colours, None by default, and draws no line (K363).

**Print** is the light theme on white paper, from either theme: words, boxes and marks keep their light colours, the surfaces go transparent and chips are outlined (K16).

## Type

The type is set for the gym, not the desk: big enough to read at arm's length from a phone propped on a bench (K19). Nothing is delicate.

**Source Serif 4** for the display date, section titles, the wordmark and notes (italic). **Source Sans 3** for everything else, numbers included, always with `font-variant-numeric: tabular-nums`. Both self-hosted.

**Monospace** (`--font-mono`, the system's own monospace face, nothing downloaded) only for text read character by character and copied: a token and its prefix, the MCP address and the commands in Settings › Connections. Never for numbers, labels or anything else.

| Style | Size | Use |
| --- | --- | --- |
| `display` | 44/48 serif 600 (36/40 below 640px) | The week's date, on paper only (visually hidden on screen, K54) |
| `title-1` | 30/36 serif 600 | Section titles |
| `title-2` | 22/28 sans 600 | Dialog titles |
| `body-large` | 20/28 | Larger running text, row names (600) |
| `body` | 18/26 | Running text, inputs, buttons |
| `caption` | 16/22 | Goals, hints, dates in `ink-secondary` |
| `label` | 16/22 600 | Field labels, chips (a WeekGrid row's at 18, K46). Day names ("Mon") take the weight at the rows' name size, max(20px, 27u) (K60). Sentence case. |
| `note` | 18/26 serif italic | A person's note |

## The marks

- **Empty:** the box, drawn by hand in `control-border`. On screen it fills 86% of its cell, up to 144px (128px folded; K24); on paper it is about 45px across in a 76px cell.
- **Great, partial, missed:** the box filled in `pen`, `pen-partial` or `pen-missed` with one of three marker drawings traced from the owner's own ink (an open zigzag, a solid fill, a dense hatch). The box is drawn over the fill. The ink runs a little past the box, as a quick hand does, and every kind counts towards the week.
- **A press** chooses both, drawing first (K17): in the squiggles an exercise's day goes great, partial and missed in the zigzag, then in the hatch, then back to empty. A food or a habit goes yes, no, then empty, or green, yellow, red, then empty as a traffic light, in every set (K424). The drawing is saved with the day. On a strength or mobility item with 1 or more sets a press counts one set instead, the count on the solid fill (DayMark, K198, K207).
- **Mark sets:** Settings' **Marks** chooses how a marked day is drawn on this device (K20): **Squiggles** (the zigzag and the hatch; a solid fill saved earlier shows as the zigzag), **Filled in** (the solid fill alone, K141), **Ticks** (a tick, then a wave in yellow or red), **Faces** (happy, then so-so in yellow or red), or either **Stamped**, the box coloured in solid with the symbol in paper. Ticks and faces are a marker stroke in the pen, the box drawn over it. A set changes only the look; in Filled in, a tick or a face set a press steps great, partial, missed, then empty (K21, K141).
- **Today:** "today" in the accessible name; nothing on screen (K36), or with Labs › Today's highlight its day name filled (K363).
- **A rest day** (K218): chosen by pressing the day's name in the WeekGrid's heading, per tracker. The name and "rest" under it, in serif italic, take the rest ink; with Rest days on **Band**, a soft band of the rest colour runs down the column behind the boxes. Marks still work on it, and it counts as a kept day in the run of met days (K219). A rest day whose marks also meet the daily pick shows as rest. No weekly rest goal.
- **Note:** a small `ink-secondary` mark in the cell's top-right corner; "has a note" in the accessible name.
- **A day that meets the daily pick:** its name in `pen`, underlined (K30, K60). Nothing else marks it, and a rest day never shows it.

## Shape and depth

Hairline `line` rules, almost no shadow. Radius `radius-sm` 4px (fields, tiles, chips), `radius-md` 6px (buttons), `radius-lg` 10px (panels), `radius-full` (the Switch, the year strip); a day mark is drawn by hand, with no radius token. `shadow-overlay` on dialogs and the popover in light; none in dark. Spacing on a 4px base, `space-1` to `space-16`.

## Focus and motion

Every interactive element shows a solid 2px `focus` outline at 2px offset, never clipped, while a person moves by Tab or the arrows. A shortcut never brings the outline up: it stays away until the next Tab or arrow, except on a text field (K409). Colour transitions last 120ms at most and stop under `prefers-reduced-motion`. Nothing celebrates, with one exception: a press that adds a set may play the account's press animation on its box (K204, K206), under 1.3s, in the box's own pen only, in a layer that never takes the pointer. Unpicked it is Pop, and None under `prefers-reduced-motion`; one the person picks in Settings plays (K205).

## Icons

Lucide outline icons at 1.5px stroke, 20px in buttons and 16px beside text, in `currentColor`. An icon-only button always has an accessible label and a 44px hit area.

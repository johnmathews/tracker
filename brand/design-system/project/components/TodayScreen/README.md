The planner's first screen: what is for today across the trackers, and under it what was missed in the last 7 days or else what tomorrow has, each activity with its own mark for today.

## Use

- **A planner screen like the trackers'** (K432, mockup `261229-today-and-colours`, 1A; PlannerScreen). It comes before the first tracker, and the app opens on it. The band names it "Today". The edge push, the wrap round, the snaps on touch and the arrow at its foot treat it as one more screen. It shows while the days on show include today and at least one tracker shows, so another week and Edit plan have the trackers alone.
- **Two lists** (K517; `docs/specs/2027-01-01-programme-order.md` §5), one over the other (K438), 32u apart, 32px folded.
  - **Planned for today** has the session the order of the programmes has for today, the activities recommended today, and those with no days. A food or a habit with no days is there every day. Any other activity outside the order leaves once the other days meet its goal.
  - **Missed in the last 7 days** has what was left out of a session that was done, and each activity whose recommended day went by with that week's goal not met. Any later mark clears it.
  - **Tomorrow** takes its place when nothing was missed: tomorrow's session and the activities recommended tomorrow, to do early. It is left out when today or tomorrow is a rest day in the order.
  - An activity is in one list, the first it fits. None has an activity with a goal of 0, on its tracker's rest day, or one a programme isn't running today.
- **The lists are as the day began.** A mark made today moves no row to another list, or off one.
- **A tile for each tracker** (K439, mockup `261229-today-tiles`, A), in both lists: `panel`, a 1px `line`, `radius-lg`, 20u of padding, 4px under the last row. A tile is as wide as its longest row, no wider. Their widths and heights are never evened out: the uneven fit is the look, as notes on a whiteboard.
- **The tiles fit together as a brick wall** (K501, mockup `261229-today-brick-wall`, B), so each list is as short as it can be. A tile goes in the highest place it fits, and the leftmost of those, 20u from the others: a small one stands under another small one, beside a tall one. The trackers' own order stays unless another order makes the list shorter.
- **Each list is centred on the page by itself** (K503), as wide as its own tiles reach, so one small tile stands in the middle at any Width of Today. **At most** a list takes 50%, 75% or 100% of the page: Settings › Labs › Width of Today (K440), 75% until the account has a pick. On a small screen that is never less than 520u, so a tile has room for its rows.
- **Folded**, the tiles are one column as wide as the page, 12px apart, whatever the setting.
- **The second list has a heading**, "Missed in the last 7 days" or "Tomorrow", one line in `ink-secondary` at max(16px, 18u), 18px folded, with no rule under it, from its first tile's left edge. **Planned has none in sight** (K508): it is the first thing on a screen called Today, and a screen reader still gets "Planned for today". No date and no count of what is done stands over it.
- **A tracker's name** is at the top of its tile: `title-1` at max(20px, 26u), 24n folded. It is a button that goes to the tracker's screen, as the arrows go. It is underlined 3u thick in the tracker's colour, and has no line without one (K434). An activity in a group of its tracker is listed on its own.
- **A row** is today's DayMark, the name, and the plan in words (K502): "2 sets of 15", "1 set of 2 minutes", then the weight, "16 kg". The words are `--detail-text` in `ink-secondary`. A 1px `line` runs under every row but the tile's last. The week's count isn't here: the tracker's own screen has it. A missed row says "Planned for Mon" after the plan, naming the last day it was missed. The name links to the activity's page. Rows are at least 56u tall, with a 46u DayMark, never under 44px. Folded they are 72px, with a 44n DayMark.
- **Planned for today, a plan is beside its name** (K508, mockup `261230-today-shorter`, C), 28u after the longest name, so every plan starts on one line. In the second list it is under the name, where a weight and a missed day follow it and three tiles still fit side by side. Folded, it is under the name in both.
- **Two columns** (K509, the mockup's B): Settings › Labs › Columns of Today, One until the account has a pick. With Two, a planned tile of four activities or more has them in two columns, 48u apart, read down the first and then the second. It keeps one column where two are wider than the list may be, and folded.
- **A tile is never under 340u wide**, or the page's width when that is less, so a short name doesn't make a sliver.
- **The DayMark is the tracker's own:** the same press, count, keys, press animation, mark set and recommended colour. A mark made here shows in the tracker, and one made there shows here. Under Missed and Tomorrow the border is plain, since today isn't the day they are planned.
- **Messages** (Banner) stand at the top of this screen while it shows (PlannerScreen).
- **No tracker is on show here.** The Sidebar leaves out the tracker's own group and Delete tracker, and A and D do nothing. In that group's place is one named "Today", with Ask in it, so Manage trackers stays where it is (K441). E opens Edit plan on the first tracker.
- **Not printed.** Paper has the trackers.

## States

| State | Look |
| --- | --- |
| Something planned | the tiles, with no heading in sight |
| Nothing planned | "Nothing planned for today." in `ink-secondary` |
| Nothing missed, and nothing for tomorrow or a rest day | the second list is left out, and Planned stands alone |
| A row done | its DayMark filled; the row keeps its place and its words |
| Short (540px tall or less) | no band, so "Today" is on a line of its own after Menu (SectionHeader); no arrow |
| Folded | one column of tiles, the plan under each name |

## Accessibility

- A `<section>` named by its `<h2>`, "Today", which only a screen reader gets off a short screen. Each list is a `<section>` named by its `<h3>`, Planned's for a screen reader alone, and each tracker's name an `<h4>` holding its button. The rows are one `<ul>`, in two columns too, and Tab goes down the first and then the second.
- Tab goes through a row as it reads: the mark, then the name. The page follows it down a long Today and back up, the control in sight. The mark's name is the week's: "Push-ups, Tuesday 29 December, today, recommended, empty".
- "Skip to today" goes to the first mark here.
- The tiles are in the trackers' order for Tab and a screen reader, wherever they stand (K501).
- The tracker's colour adds no meaning: its name is always there in words.
- A tracker's button has a 44px target.
- When Today goes, with another week or Edit plan, focus that was in it moves to the first tracker's heading.

## You provide

- Today's date, and each tracker's activities in each list, in the planner's order: the activity, its plan, today's mark and count, and the day each missed one was planned for.
- The first tracker, for the arrow, and the messages to show, if any.

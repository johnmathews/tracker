# Today, and a colour for each tracker

> Purpose
>
> The Today screen, which lists what is planned today across every tracker, and the colour a tracker
> can have. It is the authority for K432 to K435, K439 and K440, and has K501, which changed how
> the tiles are placed.

**Status:** John picked 1A and 2A on 2026-12-29, on the mockup
[`261229-today-and-colours`](../../brand/design-system/mockups/261229-today-and-colours/README.md).

**Amended by** [the order of the programmes](2027-01-01-programme-order.md) (K517, K518): which days keep the colour, and what
Today lists.

## 1. The problem

Several programmes run at once, each with activities on its own days. To see what is due today, a
person scrolls through every tracker and matches the days by eye.

## 2. The Today screen (K432)

- Today is the planner's first screen, before the first tracker. The app opens on it, and H goes to
  it. It moves, wraps and prints nothing differently for the other screens; Today itself isn't printed.
- It shows while the days on show include today and at least one tracker shows. Another week, and Edit
  plan, have the trackers alone.
- The band names it "Today", with no colour. No tracker is on show there, so the sidebar leaves out the
  tracker's own group, and the keys that act on a tracker do nothing, except E: Edit plan opens on the
  first tracker.
- What is **planned for today** is over **Any day this week** (K438). It has no heading in sight (K508).
- In each list a tracker has a tile, as wide as its longest row (K439). Tiles fit together as
  a brick wall, so each list is as short as it can be (K501), and each list is centred by itself (K503). Tab and a screen reader
  keep the trackers' order. Settings › Labs › Width of Today is the most of the page a
  list takes: 50%, 75% or 100% (K440). Folded, the tiles are one column.
- A tile has the tracker's name over its activities, a button that goes to that tracker's
  screen. An activity in a group of its tracker is listed on its own.
- A row is today's DayMark, the name (a link to the activity's page), and its plan in words, "2 sets of
  15" (K502): beside the name in what is planned for today, under it in Any day and on a phone (K508).
  Settings › Labs › Columns of Today puts four or more planned activities in two columns (K509). The
  DayMark is the tracker's own: the same press, count, keys, animation and store action, so a mark made in either place shows in both.
- Nothing planned: "Nothing planned for today." with no guilt and no suggestion to do more. An empty Any
  day list is left out.
- The messages at the top of the first screen (demo, sync, email, import) move to Today when it shows.

## 3. What is listed (K433)

Neither list has an activity with a goal of 0, on its tracker's rest day, or, on a programme, on a day it
isn't running.

- **Planned:** today is one of its recommended days, and the week's goal isn't met by the other days.
- **Any day this week:** the goal isn't met by the other days, and either it has no recommended days, or
  fewer are left after today than the goal still needs, whether or not one has gone by (K478). When one
  went by without a mark, the row names the last of them: "Planned for Mon".

"The other days" leave today out, so a row stays in place once it is marked. A row is done when today's
mark is full: every set of a counted activity, a food's or a habit's great day, or any mark on the rest.

## 4. A tracker's colour (K434)

- One of blue, teal, violet, pink, orange, yellow and brown, or none, which every tracker starts with.
- It draws a line under the tracker's name and nothing else: 5px at u = 1 in the band, 3px under the name
  on Today and in Customise trackers. The name stays in `ink`, and no meaning rests on the colour alone.
- Each colour is a token, `tracker-<colour>`, with a light and a dark value, at least 3:1 on `canvas` and
  `panel`. The gate measures them. Green and red are left out, since they are a day's marks.
- It is `trackers.colour`, a nullable column, written by `PATCH /api/trackers/{id}` and carried by the
  export file. A file or a client without it is as valid as before.

## 5. Where the colour is picked (K435)

Customise trackers has eight swatches on each row, None first, as one radio group named "Colour for
Kettlebells". A pick saves at once. Today now comes first, so the "Opens first" tag goes and the page says:
"Today comes first, then your trackers in this order."

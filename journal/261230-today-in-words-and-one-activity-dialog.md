# 2026-12-30: Today in words, and one activity dialog

> Purpose: what changed on Today and in an activity's dialog, and what was learnt on the way.

John asked for three things: fewer numbers on Today, tiles centred at any width, and the same dialog for an activity
whether or not a programme has it. The picks are in mockup `261230-today-and-activity-modal`, and the decisions are K502 to
K507.

## 1. Built

- **Today** says the plan in words under each name, and no longer says how the week stands.
- **Each list on Today** is centred by itself. One block used to hold both, and it centred only the wider one.
- **A programme's activity** has the ordinary page. Its numbers are in boxes, and Increase is a line of its own.
- **A number saves as its box is left.** A line says the weeks it made, with Undo.
- **Charts** end the page, for every activity.
- **Notes** lost the days of the week, in the library's programmes and in John's running trackers. The MCP server
  tells agents to leave them out.

## 2. What the engine does with a deload

A Set value change doesn't reach a deload, or a week set by hand. Typing 4 sets in a deload would have saved a change that
showed nothing. The page reads the preview first. When the week on show wouldn't take the number, it sends an Edit week
instead, and the line says "in week 4 only".

## 3. Faults the tests found

- An activity missing from the week on show still had boxes to type in, under "Latest plan". It has words now.
- Pressing Save while a box was still saving sent the same number twice.
- With four buttons the foot took two lines on a phone. The buttons are closer together there.
- The fit tests held the whole dialog to one 1280 by 800 window. They now hold everything above Charts to it.

## 4. Faults the review found after the release

A review of the pushed change found eight faults. Each has a test that fails on the released code. Two were older than the
change: the run kept from the day before, and the overview's Undo.

- **After midnight** an open app still counted from yesterday, so every number was refused. The run is read again once the
  server's today moves on. Its `rev` doesn't change with the day.
- **Undo before a programme starts** was dated today, and the server refuses a change from before the start. It counts from
  the start now, on the overview too.
- **Increase** showed the change made last, though the engine goes by the day a change counts from.
- **An old number typed again** while the first save was under way was dropped as unchanged.
- **Today** said a later day's numbers, because a programme's plan row holds its week's last.
- **A refusal about a cardio time** was in seconds under a box in minutes.
- **An end set for a later day** left boxes that couldn't save. The plan is in words, with a line that says why.
- **A save refused after the page closed** said nothing. The sync notice says it now.

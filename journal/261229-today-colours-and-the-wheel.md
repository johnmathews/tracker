# 2026-12-29: Today, a colour for each tracker, and a lighter wheel

> Purpose: what John asked for, what was built, and what the measuring showed. The decisions are
> K432 to K438. The rules for Today and the colours are in
> [the spec](../docs/specs/2026-12-29-today-and-tracker-colours.md).

## 1. What John asked for

- With several programmes running, one place that answers "what do i need to do today".
- A colour for each tracker, as the underline of its title.
- A little less effort to change tracker with the mouse, on a new Windows desktop.

## 2. The picks

The mockup `261229-today-and-colours` had options for the first two. John picked 1A, a Today screen
before the first tracker, and 2A, a line under the name.

## 3. Today

- The app opens on it, and H goes to it. It is one more planner screen, so the wheel, the snaps and
  the arrows needed no rules of their own.
- **Planned** comes from the recommended days. **Any day this week** holds the rest of what is still
  short of its goal. An activity with no recommended days can only be in the second list.
- A row names a missed day ("planned for Mon") only when that day has no mark. The first version named
  Monday even when Monday was done.
- Tab was trapped between Today and the first tracker, because the page settled away from the focused
  control. A scroll made by focus now rests on that control's screen.

- **The two lists** were side by side at first. John's view on trying it: "the main purpose of the
  "today" view is the "planned for <today>" content". Planned is now at full width with Any day under
  it (K438). The mockup `261229-today-sections` had three ways to set the rows. John took two of them, to
  compare in Settings › Labs › Today screen: each tracker's name beside its rows (the default) or above.

## 4. Colours

Seven fixed colours, each at least 3:1 on the page in both themes. Yellow is close to mustard on the
light theme for that reason. Green and red are a day's marks, so they are left out.

## 5. The wheel

John recorded the mouse on a test page: 80px a click, most of a quick spin's clicks 13ms to 23ms apart.

- The old rule needed 25ms of quiet before a click, so most of a spin didn't count. A spin took five or
  six clicks to move on.
- Two clicks is the new default. A spin's clicks are now known by their size.
- At two clicks, the hard push recorded on John's Mac moved two trackers, since its last clicks came
  after the slide. The rest of a turn is now held until the wheel pauses for 150ms.
- The trackpad's recorded swipes move as before, with stutters of 30ms and 60ms added too.

## 6. Worth knowing

- Most browser tests assumed the first screen is a tracker. `openApp` now goes on to the first tracker
  unless a test asks for Today.
- The tests ran for an hour while the laptop's sessions were held at background priority. Timing tests
  then failed with wrong positions, not only timeouts. All but one passed at normal speed, and that one
  passed 42 repeats.
- The Menu button's Tooltip doesn't show on keyboard focus unless the page is at its top. It was so
  before this work, on every tracker but the first. It is not fixed here: it is JOH-68.

## 7. The review before the push

A review of the whole branch found faults that the tests had missed. Each has a test now:

- Leaving Edit plan after scrolling down in it could end on the next tracker. Two rules placed the page,
  one after the other. Confirmed in a browser.
- H from another page, opened from Edit plan, went back to Edit plan and not to Today.
- "Confirm your email" offered to send the link again once the banner had moved to another screen.
- A quick spin whose first step held two clicks took about four steps to move on, not two.

## 8. What is deliberately not done

- Today's menu has no Edit plan. E opens it there, on the first tracker.
- A programme's paused activity can be listed on Today until the programme has loaded (JOH-69). That is
  read from the code, and not tried offline.
- A colour picked in the minutes between the new web app and the new API going live is lost, since the
  older API ignores it. Picking it again works.

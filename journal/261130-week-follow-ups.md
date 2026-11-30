# The K194 follow-ups: server pins, the item page's week, and two left as they are

> Purpose
>
> Records K195 to K197, built 2026-11-30 in engineering-team run manual-20261130T112600Z: the
> four Linear issues K194 left behind (JOH-9 to JOH-12), each fixed or closed by John's choice.

## 1. What John chose

- JOH-9: "Server writes pins (Recommended)".
- JOH-10b: "Leave as is (Recommended)".
- JOH-12: "Closest earlier (Recommended)".

JOH-10a and JOH-11 had no choice to make.

## 2. What changed

- **Server pins (K195, JOH-9).** The app's details write sends `"pin": true`, and
  `data.put_details` writes the pins in the edit's transaction from the server's rows. The reply
  lists them. The app still pins in the browser for the screen, but no
  longer sends those rows as writes. It takes the server's pins, and reads the state when they
  differ from its own. A reply without `pins` (an API from before this, mid-deploy) makes the app
  send its own pins as before. `set_notes_locked` (MCP and Ask notes) shares the helper.
- **The week that decides the pins (K195, JOH-10a).** The write carries `current`, the week the
  device showed as this week when the edit was made, and the server pins by it. The first build
  used the server's week when the write arrived. The /done review found that an edit of this week
  saved at Sunday midnight, or made offline and synced on Monday, then stopped at its week
  instead of carrying forward. John chose "Week of the edit (Recommended)". What is stored now
  matches what the screen said, so JOH-10a's two clocks no longer disagree about it. The planner
  keeps the device's week for the screen.
- **The item page's week (K196, JOH-12).** `latestPlanWith(plans, id, week)` takes the latest
  plan holding the item at or before the open week, else the earliest after it.
- **Names (JOH-11).** The API's item-to-document type is `DetailsByItem` and its
  item-to-week-to-document type is `DetailsMap`, as in the app. `data.put_details`,
  `data.load_tracked` and `data.this_week` take their week (or clock) from the caller, with no
  default that ignores the configured zone.
- **Weeks before the first plan (K197, JOH-10b).** Left as they are. Any change to a week gives
  it its own plan first, so those weeks hold nothing, and a pin there would add an empty week to
  the item's history.

## 3. Why conditional pins were not enough

Dropping a stale pin on the server would still let the stale edit land on last week. This week
has no row of its own, so it would then follow last week's edit, and the newer note would stay
hidden. Only the server knows what each week shows at the moment of the edit.

## 4. What is deliberately not done

- A tab still running the old app sends its own pins until it reloads, as before K195. If an
  old tab and a new one share a browser's outbox during the deploy, the old one can send a new
  tab's edit without `pin`, and that edit's pins are then written nowhere. The window is one
  deploy, so it was left (strongly supported by reading the code; not reproduced).
- An edit whose week has no write queued (it came back to what the server holds before the
  watcher ran) still sends its pins as plain writes, as before K195. Reaching it needs an edit
  and its revert inside one tick.
- No per-account time zone (GitHub #82).

## 5. Verified

- John tried the three cases on the local stack before the /done review: an edit on last week
  staying there, an edit this week carrying forward, and the item page naming 9 November for
  "deep squats" opened from 2 November (confirmed by John: "its good").
- The week-of-the-edit change came after that try-out and is covered by tests only: API
  `test_an_edit_sent_after_the_week_changed_pins_by_the_week_it_was_made_in` and the sync spec's
  "carries an edit of this week into the next when it reaches the server after the week changed",
  each seen red before the fix.

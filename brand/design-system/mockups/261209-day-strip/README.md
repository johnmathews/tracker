# The days as one strip

**Question:** on a phone, whether the week moves as one strip of days that scrolls sideways under
the finger, in place of the week swipe. John (2026-12-09), after the swipe kept going back or
forward in the browser on his iPhone: "lets avoid the left and right swipe entirely, and just let
the activities continue to scroll left or right, instead of being bounded by 14 days (or 7
days)". His answers to the first questions: phone only for now; stop at today; snap to a day
boundary; "lets see if we can keep the free flowing scrolling even for mon-sun".

What the prototype does, in every view on a phone:

- No week swipe. The days scroll sideways inside each tracker's grid, the names still at the left,
  and snap to a day's edge.
- The strip ends on today (Last 7 and Last 14 days) or on this Sunday (Mon–Sun), opens there, and
  loads 12 more weeks whenever the scroll rests near its start, so there is no end going back.
- Upright a week's worth of days is on show (K247); on its side Last 14 days shows all fourteen
  (K251).
- Every tracker's strip follows the one that moved once it rests.
- The title reads "Last 7 days" or "Last 14 days" while today is at the right, and the days on
  show otherwise; Mon–Sun always reads the days on show. View today (View current week) and the
  ‹ › arrows (7 days, a smooth scroll) stay.
- An even ISO week is shaded in Mon–Sun too (K248 left Mon–Sun unshaded, one week at a time).

A laptop keeps today's week at a time.

**Status:** decided, A (K252, K253)

**Link:** https://claude.ai/artifact/JrhfwXCssynhzqe4VNWUR3 (and on the local network, the Mac's Tailscale address, port 5182, while the server runs)

## Options

The one open question, Mon–Sun:

- **A. A day at a time:** it snaps to any day's edge, like the rolling views.
- **B. A week at a time:** it rests only with a Monday at the left, so a whole week always shows.

## Decision

**A, a day at a time** (K253), and the strip itself (K252). John (2026-12-09) on the prototype:
"its good", then "A. A day at a time" for Mon–Sun. In the app the strip holds four weeks at
first and loads four more as it nears its start, not 12: a longer strip made the page heavy
enough to cost vertical flings their momentum (journal `261209-rolling-days.md` §6).

## Rounds

- **1, 2026-12-09:** a live prototype, phone-sized. John: "its good"; Mon–Sun option A.

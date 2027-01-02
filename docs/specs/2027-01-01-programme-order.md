# The order of the programmes

> Purpose
>
> How the running programmes take turns through the days, what happens when a day is missed, and what
> Today and the week show because of it. It is the authority for the build.

**Status:** approved by John on 2027-01-01 ("approved, plan it and build it") and built as K513 to K521, and amended by K523
([decisions.md](../decisions.md)). John's picks are on the mockup
[`270101-programme-order`](../../brand/design-system/mockups/270101-programme-order/README.md): 1 A and 2 A, 2027-01-01.

## 1. The problem

- John runs three programmes, two sessions a week each. Their days are fixed weekdays, so a session done a day late leaves
  the rest of the week wrong: "otherwise i could do less of one programme than another. shifting keeps it even".
- A recommended day loses its colour once it has passed or the week's goal is met. On Fri 1 Jan, Kettlebells had no colour
  at all. On a phone the border is 2px and hard to see.
- Today's second list forgets what was missed every Monday.

## 2. The order

- **Seven places that repeat.** Each holds one running programme or a rest day. There is one order for the account.
- **Each day has the first place.** It moves on when its session is done. A day with nothing done leaves it there, so every
  later place, rest days included, comes a day later. A rest day always moves on.
- **A session is done** on the day that at least half of its activities have been marked since the programme's last session,
  whatever the marks. With fewer, it stays for the next day, with the activities still to do. Push-ups alone on Tuesday are
  one of Bodyweight's six, so they aren't a session.
- **Out of turn:** a session done on another programme's day counts. That programme's next place is passed over once.
- **Making up a missed activity isn't a session.** A mark on an activity that was missed (§5), and isn't in today's session,
  only clears the miss. Ticking the get-up on Friday doesn't use up a Kettlebells turn.
- **A session with nothing to do** that day (the programme not started, paused, ended or in a rest week, or each of its
  activities paused) makes its place a rest day. One with every activity already done early uses up its place. Restarting a programme gives its places to the new run.
- **A rest day marked on a tracker** moves its session to the next day, as a day with nothing done does.
- **Changing the order, or an activity's days,** counts from today. Earlier days keep what was planned on them. Places already
  passed over stay so, and the sessions go on taking turns from where they were.
- **Goals and programme weeks don't move.** They stay Monday to Sunday, so a session that slides past Sunday has the next
  week's sets and reps and counts to that week's goal.

**Example, John's week:** the order is Kettlebells, Heavy Clubs, Bodyweight, the same again, rest.

| Day | Planned | Done |
| --- | --- | --- |
| Mon | Kettlebells | nothing |
| Tue | Kettlebells | Kettlebells |
| Wed | Heavy Clubs | Bodyweight |
| Thu | Heavy Clubs | Heavy Clubs, Bodyweight |
| Fri, Sat, Sun | Kettlebells, Heavy Clubs, rest | |

## 3. Which activities a session has

An activity's recommended days say which sessions it is in, so nothing new is set per activity.

- **The programme's session days** are the recommended days most of its activities share; on a tie, the longer list. For
  Kettlebells that is Mon and Thu: its first and second session.
- An activity whose days are all session days is in those sessions: the get-up (Mon) is in the first, the squat (Thu) in the
  second. The sessions take turns.
- An activity with any other day stays **out of the order** and keeps its weekdays. The 5 km run (Tue, Thu, Sat) does.
- An activity with no days is in every session. A programme with no days at all has one session, with everything in it.
- **A running programme with no place** in the order keeps its weekdays, and the Order tab says "Heavy Clubs isn't in the order."
- On an activity's page, the line under its days says "In the order: first session.", or "Not in the order."

## 4. The Order tab

- On the Programmes page, after Started: seven rows, starting with today's. Each has a grip, the programme with its tracker
  colour, the session's activities, and its next date or "Done Thu 31 Dec".
- A drag or the grip's keys move a row (RowGrip). Pressing a name picks a running programme or Rest. Each change saves at once.
- A line under the list says when a programme's places don't match its goal: "Heavy Clubs has one session here. Its goal is
  two a week."
- **Before there is an order,** the tab offers one made from the recommended days. It can be moved and picked at
  once: the first change starts it, and **Use this order** starts it as it is (K523). It
  counts from this week's Monday, so what was done this week has its place. Until then everything stays on its weekdays.

## 5. Today

- **First list:** today's session, activities on their own weekdays that are planned today, and activities outside the order
  with no days. Foods and habits with no days are there every day. As now, any other activity outside the order leaves once
  the other days meet its goal.
- **Missed in the last 7 days:** an activity left out of a session that was done, or whose own weekday went by with the week's
  goal not met. Any later mark clears it. It isn't listed when it is in the first list.
- **Tomorrow:** shown only when nothing was missed, and when neither today nor tomorrow is a rest day.
- In the order, a mark made before an activity's session counts for that session, so the squat done on Tuesday isn't in
  Friday's list.
- "Any day this week" goes. Rows stay in place for the day once they are marked.

## 6. The week

- **Every planned day has the coloured border**, past, marked and after the goal is met. Days to come show where the order
  would put them. Days before the order began show the recommended days.
- Days a programme isn't running, rest days and paper have none.
- On a phone the border is 3.25 units of the drawing, 3.7px. Elsewhere it keeps its weight. Labs still sets the colour.

## 7. Words

"Edit plan" becomes "Edit programme" on a programme, and a change's messages say "programme" for it. "Plan" stays for an
activity's sets and reps.

## 8. How it is built

- **Where the order is worked out:** on the server, as the programmes' weeks are. It stores one row for each account: the order as it stood on a start
  day, and the changes since. It replays the marks from that day. Once days are too old to mark, their plan is stored and
  the start day moves up. The app shows the result.
  - *In the app and the server:* it would be right offline at once, and two copies of the rule could disagree.
  - *Writing new recommended days on every miss:* there would be no new storage, and a missed day would rewrite John's settings.
- **Offline**, the app shows the last order it was sent, which assumes that each day is done. It corrects itself on the next sync.
- **Export and import** carry the order. An order whose trackers don't all come in is left out, and the import says so.
- **MCP and Ask** read the order and each activity's planned days. One tool sets the order, with a preview first.
- **Tests:** the example above from John's real marks, evenness under random misses (never more than one session apart when
  each programme has the same number of places), and each rule in §2, §3 and §5.

## 9. Not included

More than one programme in a place, orders longer or shorter than seven, moving goals or programme weeks with the order, and
reminders.

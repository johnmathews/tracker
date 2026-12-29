# 2026-12-29: limits on what one request can use

> Purpose: what changed in how the API reads a request, and what was measured. The decisions
> are K463 to K467.

## 1. What was asked

The review of the codebase on 29 December looked at how much memory one request can take. John asked for its findings
to be fixed.

## 2. What changed

- **A write needs its session before its body is read.** The writes open to anybody, such as signing in, take 8 KiB.
- **Other bodies take 512 KiB**, where they took 1 MiB. The largest programme is 128 KiB.
- **Bodies over 32 KiB take turns**, an agent's calls included. An agent's turn starts once its token is checked and its
  whole body has arrived.
- **An import has a limit on its size once parsed**, estimated from the text before parsing it.
- **Dates have a last day**: 52 weeks ahead for a start, and 208 for a change, an end or a re-open (K464).
- **The replay shares the days that are the same.** A preview on a programme of 30 activities over 156 weeks takes 2 s and
  peaks at 135 MiB, where it took 19 s and 181 MiB. 800 random change logs gave the same days before and after.
- **The programme check** stops at the format's own counts and gives at most 200 problems.
- **An activity and the whole programme paused together**: resumed in the same week, the activity comes back at the week
  its pause showed. It came back a week earlier. A pause of the programme wiped the note that the activity had already
  sat out that programme week.
- **An activity paused from the run's first day** comes back at its week 1. It came back at week 2, with week 1 never
  done: a run's first week didn't count as one the activity sat out.
- **A week's plan holds 200 items at most** (K465), and a Work chart reads each activity in its own weeks only. A plan of
  200 items over 156 weeks peaks at 152 MiB. 1,500 random plans gave the same charts before and after.
- **Four programme changes that did something other than they said** are refused, or work (K466).
- **A run's activities are counted on every day** a change reaches (K467).
- **Programmes, imports, Work charts and agents' calls share one turn**, taken once the body is read and the account is
  known, and given back before the answer is sent. Page loads have a line of their own. An account waits for at most 5
  of these answers, and all accounts together for 20, and 15 page loads.
- **A week's plan and a week's notes count 64 bytes each** towards the storage limit besides their text, as a mark does.
- **A replay looks up a week's edits by activity, field and week**, so a long log costs little more than a short one. The
  800 random logs gave the same days again.
- **An import stops reading a run at the first day it doesn't fit**, and logs why a run was passed over.
- **An import keeps the counted sets of an activity that has ended since.** They were dropped, so undoing the end after
  an import counted the day as a whole session.
- **The shared fixtures run the live code.** The merge cases go through a real import, and the expansion cases through
  the replay. The functions only the tests called are deleted. The first-day pause above came out of that: the deleted
  copy worked its week out another way.
- **The replay's day has two steps**: `_settle` moves each activity's state and `_emit` reads it, so leaving a day's output
  out can't change a later day. The same 800 logs gave the same days.

## 3. Worth knowing

- **Parsed JSON is much larger than its text**, up to about 25 times for nested lists, so a limit on bytes alone isn't
  enough.
- **A refused request's exception keeps its parsed body** until a garbage collection. Each large turn starts with one.
- **Measured in a container with 192 MiB and no swap.** The API rests at about 119 MiB there, twice what
  [deployment.md](../docs/deployment.md) says, so 192 MiB leaves little room.

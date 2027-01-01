# Connecting an agent

> Purpose
>
> How to connect your own Claude or ChatGPT to the tracker's MCP server: what the server offers, how
> to sign in from claude.ai, Claude Code and ChatGPT, how to create a token for clients that use
> one, and what to do when a call fails. The endpoint's rules and every tool argument are in
> [api.md](api.md) §3.1, and the sign-in's in §3.3. The programme tools' results and refusals are
> in §1.1 below, and the programme format in [programmes.md](programmes.md).

## 1. What the server offers

The server lives at `/api/mcp` and lets an agent read the training log and, with a write token,
change it. Each token or connection belongs to one account and acts only as that account.

The log holds your trackers. Each has an id, a name and a kind:

- **strength**: exercises, with sets, reps or seconds, each side, and weight;
- **cardio**: sessions such as cycling or running, with a time in seconds and a distance in km,
  either, both or neither, and no daily target;
- **food**: foods, each yes or no, a traffic light, or a count a day (below);
- **habit**: anything else, such as sleep or reading, by the same rules as food;
- **mobility**: stretches and holds, with sets, then reps or seconds (a hold), each side, and
  no weight. `weight_kg` is refused for one.

Every account starts with three trackers: `exercise` (named Strength), `cardio` and `diet` (named
Food). Trackers you add in the app get random ids. `list_trackers` gives every tracker's id.

The tools that act on one tracker take `tracker`: its id, or its name in any case. A name that
two trackers share is refused, with their ids. With no `tracker`, a tool acts on `exercise`.
Older clients may still send `section` with `exercise`, `cardio` or `diet`; it works as
`tracker` does.

A tracker shows from the week it was created in. A deleted tracker shows in no week from the week
it was deleted in, but its earlier weeks keep it, with their marks and notes. The tools follow
the same rule: a week that doesn't show the tracker is refused, or left out of a range. Only the
first Strength and Food trackers show default items while nothing is planned. Every other tracker
starts empty.

**Read tools** answer questions about the log. A `read` or a `write` token may call them.

| Tool            | Answers                                                                            |
| --------------- | ---------------------------------------------------------------------------------- |
| `whoami`        | Which account and scope the token has. Use it to test the link.                    |
| `list_trackers` | Every tracker: id, name, kind, daily target, start and end weeks.                  |
| `week_summary`  | How one week of one tracker went, item by item: each item's amounts, `changes` when they change during the week, its marks against its goal, and each day's `rest`. |
| `weeks`         | Several weeks of one tracker side by side, for a trend, each as `week_summary` gives it. |
| `item_history`  | One item over the last weeks, with its goal, amounts and `changes` each week, and this week's whole note. |
| `goals`         | This week's goals and daily target per tracker, and the goals and limits notes. A goal changed during the week counts each day's. |
| `consistency`   | The share of days and goals met in one tracker, the current runs, and `rest_days`. A rest day counts as met. |

The goals and limits notes are the person's own words, from Your goals and Your limits on Profile:
what they are working towards, and what they have to work around. Any agent connected to the account reads them through `goals`, as
Ask does in the app.

**Write tools** change plans, items' notes, marks, rest days and daily targets as the app does. Only a `write` token or a Read and change connection may call them.

| Tool                | Does                                                                        |
| ------------------- | --------------------------------------------------------------------------- |
| `add_item`          | Adds an item to the top of a week's plan, in any tracker (K275).            |
| `update_item`       | Changes the fields given on one item, from a day of the week (`from_date`), its note or its recommended days. |
| `remove_item`       | Takes one item out of a week's plan.                                        |
| `mark_day`          | Marks one item on one date, or clears the day.                              |
| `set_rest_day`      | Makes one date a rest day in one tracker, or clears it.                     |
| `set_daily_targets` | Sets how many items a day make a day count, for a strength, food, mobility or habit tracker. |

`set_rest_day` takes `rest` (true makes the day a rest day, false clears it; required), `tracker`
(default `exercise`) and `date` (`YYYY-MM-DD`, default today). A rest day is a day you chose to
rest, so the body can recover: it is not a missed day. The result has `tracker`, `date`, `week`,
`day` (0 is Monday), `before` and `after` (whether the day was and is a rest day) and `rest`, the
week's seven days, Monday first. The call is idempotent: the same call again changes nothing. It
needs a write token or a Read and change connection, as every write tool does. A later date can be
set, to plan a rest day ahead, and the call never changes a week's plan. Marks on a rest day still
count.

Rest days reach the readers (K221). `week_summary` and `weeks` give each day `rest`, true or false.
A day's `met` and the week's `days_met` count marks only, as the app's met days do. `consistency`
counts a rest day as met in `days_met`, `met_day_rate` and `met_day_streak` (K219): a rest day adds
1 to the run of met days, today's counts at once, and a future day stays out. It also gives
`rest_days`, the rest days among the days counted. With Daily goal off, and on a cardio tracker,
the met fields stay null, and `rest` and `rest_days` are still given.

`set_daily_targets` takes `tracker` and `daily_target`, 1 to 8. Its older form still works:
`exercises_a_day` sets the `exercise` tracker's target and `foods_a_day` the `diet` tracker's.

A food or a habit has a `measure` (K424), which `add_item` and `update_item` set:

| `measure` | A day | What `mark_day` takes |
| --------- | ----- | --------------------- |
| `yes`, the default | yes or no | `great` for yes, `missed` for no |
| `light` | good, in between or bad | `great`, `partial` or `missed` |
| `count` | a number against `per_day` (1 to 20), of a `unit` such as cups | the number, as `sets`, with `mark` null |

Other marks are refused, and so are `per_day` and `unit` without a count. The readers leave `measure`
out for yes or no. A `unit` is a word: "3" is refused (K428). On these two kinds only a `great` day counts towards a goal or a daily target
(K425); on the others every mark counts. A change of measure keeps the marks and is the whole week's.

`mark_day` can count sets (K198, K207), as a press does in the app. Give `sets`, 1 to 20, for an
item on a strength or mobility tracker with 1 or more sets on that day in that week's plan. The count sets the mark:
`great-solid` once it reaches the item's sets that day, and `partial-solid` below them, so `mark` can be
null. `mark` is still required: a call without it is refused. A `mark` given beside the count
must be that mark, or the call is refused with a sentence naming both. A food or a habit that is a
count takes its number as `sets` too (the table above). Any other item refuses `sets`. A mark without `sets` keeps no count for the day, so it clears one the day had.

A run (`measure: "run"`, K239, K240) counts days of recovery instead: give `recovery_days`, 0
to 3, and the day is `great-solid` with that count. A run refuses `sets`, and any other item
refuses `recovery_days`. `add_item` and `update_item` take `measure`: `reps`, `time`, `steps`
(counted as reps, in steps, K238) or `run`. Setting `run` clears sets, reps, seconds and
per-side, and refuses any of them given in the same call; `time` needs `seconds`.

`add_item` and `update_item` take `recommended_days`, the days an item is best done on (K418): a list
from `mon` to `sun`, or an empty list on `update_item` for none. The app colours those days' boxes.
They are kept and dated as a note is, change no goal, and `week_summary`,
`weeks`, `item_history` and `goals` return them when an item has some.

Those four also give `planned_days` on an activity that the order of the programmes plans (§1.1): the
days of that week the order plans it, past and to come, from `mon` to `sun`, and `[]` for a week with
none. `item_history` and `goals` give the current week's. An activity outside the order has only its
`recommended_days`, and so has every week before the order began.

`add_item` and `update_item` take `group` too, for a strength or mobility item (K277, K280): up
to 40 characters. Items with the same group, case aside, fold together under its name in the
app's week, the way Push Ups, Sideways and Lizard sit under Push Ups. Joining a group puts the item
at the top of it; a group the week doesn't have yet starts where the item is. On `update_item` an
empty `group` takes the item out of its group, to just after it. `week_summary`, `weeks` and
`item_history` give an item's `group` when it has one.

`week_summary`, `weeks`, `item_history` and `mark_day`'s result give a run's days as
`recovery_days` (null for a day without one) in place of `counts`, and an item's `measure` when
it has one. Otherwise they give an item's `counts` when any day of the week has
counted sets: seven numbers, Monday first, 0 for a day without a count. The marks and every
other number read as before, and a counted day counts as one marked day.

`week_summary`, `weeks` and `item_history` give each item's amounts as they stand on the week's
last day, Sunday, each only when the item has one:

- an exercise, strength or mobility: `sets`, then `seconds` (a set's) for a timed exercise or a
  hold, `steps` for one measured in steps (`update_item` takes them as `reps`), or else `reps`,
  then `per_side` and `weight_kg`
- a run: `weight_kg` only
- a cardio item: `seconds` (the whole session's) and `distance_km`
- a food or a habit: `measure` when it is `light` or `count`, and a count's `per_day` and `unit`

A plan can change during the week from a chosen day (`update_item`, below, or the app). The days
before the change keep their own values. On such a week the item also has `changes`: the week cut
into stretches of days in a row with the same values, Monday first. Each stretch has its `from`
and `to` dates and the fields that change in the week. A field the item leaves out on those days
reads 0, or false for `per_side`. A stretch's `target` is the goal those days count at. The item's
`target` is the week's goal: each day's goal added up, over 7, rounded up. A goal of 3 changed to 5
from Wednesday gives 5. Push Ups at 3 × 12 on Monday and Tuesday and 3 × 15 from Wednesday, in the
week of 14 December, read:

```json
{
  "sets": 3,
  "reps": 15,
  "changes": [
    { "from": "2026-12-14", "to": "2026-12-15", "reps": 12 },
    { "from": "2026-12-16", "to": "2026-12-20", "reps": 15 }
  ]
}
```

A week whose values hold all week has no `changes` key, and neither has a week that carries an
earlier week's plan forward. `goals` gives each item's goal for the week by the same rule, and no
amounts. `mark_day` judges counted sets against that day's own sets: with sets raised from 3 to 4
from Wednesday, 3 sets counted on Monday make Monday `great-solid`.

`update_item` counts a change from a day, `from_date` (`YYYY-MM-DD`, a day of `week`):

- Left out, `from_date` is today in the current week and Monday in any other week. Monday changes
  the whole week.
- The fields given that follow the day take their new values from that day to Sunday: sets, reps,
  seconds, per-side, weight, distance, `per_day` and `times_a_week`. The days before keep theirs, so 15 reps
  from a Wednesday leaves Monday's and Tuesday's 12.
- A field the call leaves out keeps each day's own value, so a change made earlier in the week from
  another day stays.
- Giving `reps` sets seconds to 0 from that day, and giving `seconds` sets reps to 0, so no day has
  both.
- The name, group, measure and unit are the week's whatever the day, and a note goes to the current
  week. A change of measure makes `per_day` the whole week's too.
- A date outside the week is refused with the week's dates: `from_date: 2026-10-26 is not in the
  week of 2026-10-19 to 2026-10-25; give a day from 2026-10-19 (Monday, the whole week) to
  2026-10-25, or leave from_date out`.

The result adds `from`, the day the change counts from, and `week_goal`, the item's goal for the
week by the rule above. Its `item`, `before` and `after` are as they stand on `from`. To undo the
change, send the fields it changed at their `before` values with `from_date` set to that `from`.
A change from a day also replaces a later change that week to the same field, and that undo
doesn't bring the later one back: `week_summary`'s `changes` shows any such change before the
call. A week holds at most 200 items (K465): past that `add_item` is refused with `week: a week holds at most 200 items. Remove one first`. `add_item` and `remove_item` stay weekly, and the week's other items keep their day values.

An item's note belongs to weeks, as its plan does. It is the note the item's row and its page show
in the app for that week. A `note` sent to `add_item` or `update_item` goes to the current week,
whatever week the call names. The weeks after it show the new note too, unless they have a note of
their own. Earlier weeks keep the note they had, none included: an item's first note doesn't
reach the weeks before it. A new item's note from `add_item` is its first week's. Changing a note changes no week's plan. A note runs to 20,000
characters. `week_summary`, `weeks` and `goals` give each week's own note, the first 500 characters
of it, and a longer note ends in "…" there. `item_history` gives the current week's whole note. A
`note` replaces the whole note, so read it with `item_history` before writing it back.

[api.md](api.md) §3.1 lists the arguments and results of every tool.

### 1.1 Programmes

A programme is a plan of several weeks, written as one JSON document in the
`tracker-programme/1` format ([programmes.md](programmes.md)). An agent can write one, save it to
your library, start it, change it, end it, restart it and re-open it. It can arrange the order the
running programmes take turns in
([the order's spec](specs/2027-01-01-programme-order.md)). It can also browse the
shared library and copy a programme from it into your library. A started programme is a tracker of its own, a
**programme tracker**, whose weekly plans the server writes from the programme.

| Tool                     | Scope | Does                                                                                      |
| ------------------------ | ----- | ----------------------------------------------------------------------------------------- |
| `programme_format`       | read  | The format's JSON Schema, a worked example, each type of change, and how to use them.     |
| `list_programmes`        | read  | Your library, every run with its status and week, and the order of the programmes.        |
| `get_programme`          | read  | One library programme with its document, or a run: its clock, log, coming weeks and work. |
| `list_shared_programmes` | read  | The shared library's programmes, or one shared programme with its document.               |
| `save_programme`         | write | Checks a document and adds it to the library, or replaces one. Lists every problem.       |
| `copy_programme`         | write | Copies a shared programme into your library and returns the copy.                         |
| `start_programme`        | write | Starts a library programme as a new tracker, from today or a later day.                   |
| `change_programme`       | write | Previews one change to a run, then applies it when confirmed with the preview's `rev`.    |
| `end_programme`          | write | Previews ending a run from a day, then ends it when confirmed with the preview's `rev`.   |
| `restart_programme`      | write | Previews a new run of a run's programme from week 1, then starts it when confirmed.       |
| `reopen_programme`       | write | Previews carrying on a run End programme stopped, then re-opens it when confirmed.        |
| `set_programme_order`    | write | Previews the seven places the programmes take turns in, then saves them when confirmed.   |

**What each returns:**

- `programme_format()` returns `{format, schema, example, changes, notes}`. `schema` is the one
  `GET /api/programme.schema.json` serves. `changes` lists each change type as
  `{type, keys, does}`. `notes` and edit-week's `does` say how a rest behaves: a target of 0,
  in an exception week or by edit-week, stops the progression for that week, and the week after
  picks up at the setting before it (K192).
- `list_programmes()` returns `{programmes, runs, order, this_week, today}`. Each programme is
  `{id, name, description, kind, weeks, activities, rev, createdAt, updatedAt}`, without its
  document. Each run is `{tracker, trackerName, programmeId, name, status, week, weeks, start, end,
  pausedSince, pausedUntil, pauseReason, rev}`, ended runs included. A run the server can't read
  is left out, and the others still list. `status` is `upcoming`, `running`, `paused` or
  `ended`. `order` is the seven places the programmes take turns in, today's first, or null when
  there is none or it can't be read. Each is `{place, tracker, activities, rest, day, date, done}`:
  - `place` is the programme's tracker by name, or `rest`, and `tracker` its id, null for a rest day.
  - `activities` are its session's, by name.
  - `rest` is true for a rest day, and for a programme with nothing to do then, such as a paused one.
  - `day` (`mon` to `sun`) and `date` are when it comes next, if each session is done on its day.
  - `done` is the day its session was done on another programme's day, or null. That place is passed
    over once, so its `day` and `date` are null.
- `get_programme(programme=…)` returns `{programme, run: null}`, the programme with its `doc`.
  `get_programme(tracker=…)` returns `{programme: null, run}`, the run as
  [api.md](api.md) §3.4 describes it, with the grid's weeks from this one on. Its `work` has
  every week from the first: the work planned and done, in kg over the weighted activities and in
  each activity's own measure (K179). `tracker` is the programme tracker's id, or its name in any
  case.
- `list_shared_programmes(programme?)` reads the shared library: programmes anyone with an
  account can copy, which an admin publishes in the app ([api.md](api.md) §3.5). Without
  `programme` it returns `{programmes, programme: null}`, each programme `{id, name, description,
kind, weeks, activities, updatedAt}`, the newest publish first. With `programme`, a shared
  programme's id, it returns `{programmes: null, programme}`, that one with its `doc`. Nothing in
  either names who published it.
- `save_programme(doc, programme?, rev?)` returns `{programme}`, the stored programme with its `id`
  and `rev`. Without `programme` it adds the document; with `programme` and its `rev` it replaces
  that one. Runs already started keep their own copy.
- `copy_programme(programme)` copies a shared programme into your library and returns
  `{programme}`, as `save_programme` does: a new library programme with its own `id`, at `rev` 1,
  with the shared programme's name. The copy is yours. It keeps no link to the shared programme,
  and a later publish doesn't change it. An agent adjusts it with `save_programme` and starts it
  with `start_programme`, as any library programme. Each call adds another copy. The tools can't
  publish: publishing is in the app only, for an admin.
- `start_programme(programme, start?, params?, name?)` returns `{tracker, run}`. `start` is
  `YYYY-MM-DD`, today or later, up to 52 weeks ahead (K464), today by default. `params` sets parameters by key, such as
  `{"squat": 50}`; the others keep their defaults. `name` is the tracker's, up to 60 characters.
- `change_programme(tracker, change, from_date?, reason?, confirm?, rev?)` takes one change body
  ([programmes.md](programmes.md) §8), such as
  `{"type": "pause-activity", "activity": "squat", "weeks": 2}`, from `from_date` (today by
  default, up to 208 weeks ahead) with an optional reason in the person's words. Without `confirm` it returns a preview:
  `{preview: true, stale: false, message, rev, change, cells, blocking, endsShort, undoes,
  deletes}`, and nothing changes. Show the person the preview, then send the same call with
  `confirm: true` and the preview's `rev`. That returns `{preview: false, stale: false, message,
  change, run}`, with `message` "Changed from 2026-11-18.". The preview's `rev` confirms that
  change alone: it covers the run's log, the change body (`dropHandEdits` included), `from_date`
  and `reason`. If the run changed since the preview, or the confirm sends another change, day or
  reason, or the run's own `rev` from `get_programme`, the result is a fresh preview of the change
  sent with `stale: true`, and nothing changed.
- `end_programme(tracker, from_date?, reason?, confirm?, rev?)` ends a run as End programme does
  in the app: from `from_date`, today by default or a later day up to 208 weeks ahead, with an optional reason in the
  person's words. Without `confirm` it returns a preview: `{preview: true, stale: false, message,
  rev, end}`, and nothing changes. `end` is `{from, reason, lastWeek}`. `lastWeek` is the Monday
  of the last week the tracker shows, or null when it then shows in no week. `message` says the
  rest in sentences: the marks, weeks, notes and log stay, days from `from` on aren't sealed, and
  the run takes no more changes. Show the person the preview, then send the same call with
  `confirm: true` and the preview's `rev`. That returns `{preview: false, stale: false, message,
  tracker, run}`, with `message` "Ended from 2026-11-18.". The preview's `rev` covers the run's
  log, `from_date` and `reason`. If the run changed since, or the confirm sends another day or
  reason, the result is a fresh preview with `stale: true`, and nothing changed.
- `restart_programme(tracker, start?, name?, confirm?, rev?)` starts a run again from week 1 as a
  new tracker (K164). `start` is `YYYY-MM-DD`, today or later, up to 52 weeks ahead, today by default. `name` is the new
  tracker's, up to 60 characters, the old tracker's by default. The new run starts from the old
  run's own copy of the programme and the parameters it started with, so it works after the
  library programme is edited or deleted. Without `confirm` it returns a preview:
  `{preview: true, stale: false, message, rev, restart}`, and nothing changes. `restart` is
  `{name, start, firstWeek, weeks, end, oldEndsFrom}`: the new tracker's name, its first day, week
  1's `{from, to}`, the programme's weeks, the new run's last day, and the day the old run ends
  from. `oldEndsFrom` is the new start when the old run is still going then, and null when it has
  ended by then. Show the person the preview, then send the same call with `confirm: true` and the
  preview's `rev`. That returns `{preview: false, stale: false, message, tracker, run, old}`: the
  new tracker, its run, and the old tracker with its `endWeek`. `message` reads "Restarted from
  2026-11-18.". The preview's `rev` covers the old run's log, `start`, `name` and the account's
  trackers. If the run changed since, a tracker was added, or the confirm sends another day or
  name, the result is a fresh preview with `stale: true`, and nothing changed. A confirm sent twice
  previews again.
- `reopen_programme(tracker, from_date?, reason?, confirm?, rev?)` carries on a run that End
  programme stopped part way (K165). `from_date` is today by default, or a later day up to 208 weeks ahead, and no
  earlier than the end's own day. A run a restart ended is refused: the new run replaces it
  (K167). The days from the end to the day before `from_date` count as a
  pause of the whole programme, and the run resumes at the programme week it stopped in. Without
  `confirm` it returns a preview: `{preview: true, stale: false, message, rev, reopen}`, and
  nothing changes. `reopen` is `{from, reason, week, paused, end, lastWeek}`: the re-open's day and
  reason, the programme week it resumes at, the paused days as `{from, to}` (null when it re-opens
  on the end's own day), the run's new last day, and the Monday of its new last week. Show the
  person the preview, then send the same call with `confirm: true` and the preview's `rev`. That
  returns `{preview: false, stale: false, message, tracker, run}`, with `message` "Re-opened from
  2026-11-18." and the run's `ended` null again. The preview's `rev` covers the run's log,
  `from_date` and `reason`. If the run changed since, or the confirm sends another day or reason,
  the result is a fresh preview with `stale: true`, and nothing changed.
- `set_programme_order(places, confirm?, rev?)` arranges the order, as the Order tab does in the
  app. `places` is all seven, each a programme's tracker by name (in any case) or id, or `"rest"`,
  such as `["Kettlebells", "Heavy Clubs", "rest", "Kettlebells", "Heavy Clubs", "rest", "rest"]`.
  The first place is today's, and earlier days keep what was planned. An account's first order
  counts from this week's Monday instead, so its first place is Monday's. A programme that has ended
  can keep a place it has, and can't be given one. A name that a running and an ended programme
  share, as after a restart, is the running one's. Without `confirm` it returns a preview:
  `{preview: true, stale: false, message, rev, order}`, and nothing changes. `order` is the places
  as `list_programmes` would give them, from today's. Show the person the preview, then send the
  same call with `confirm: true` and the preview's `rev`. That returns `{preview: false, stale:
  false, message, order}`, with `message` "Saved the order.". The preview's `rev` covers the places,
  the order they replace and the day. If the order changed since, or the confirm sends other places,
  the result is a fresh preview with `stale: true`, and nothing changed.

**Refusals** come back as tool errors whose first word names the argument:

| Refusal                                                                                                                                                                                    | Means                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `doc: the programme has 3 problems, so nothing was saved. Fix each one and send it again.` then one line each, `- weeks: give a whole number from 1 to 156.`                               | The document has problems; each line has its JSON path. Nothing was stored.                                                                                                                                               |
| `doc: is not a JSON object; send the object itself`                                                                                                                                        | The document came as JSON text, not an object.                                                                                                                                                                            |
| `rev: give the programme's rev, from list_programmes or get_programme, to replace it`                                                                                                      | A replace needs the programme's `rev`.                                                                                                                                                                                    |
| `rev: the programme changed since rev 2; it is at rev 3 now. …`                                                                                                                            | Someone saved it since. Read it again with `get_programme`, then send the document with that rev.                                                                                                                         |
| `doc: the library holds 100 programmes, the most it can; delete one in the app first`                                                                                                      | The library is full.                                                                                                                                                                                                      |
| `programme: no programme x… in the library; list_programmes lists them`                                                                                                                    | No library programme has that id.                                                                                                                                                                                         |
| `programme: no programme x… in the shared library; list_shared_programmes lists them`                                                                                                      | `list_shared_programmes` or `copy_programme` named no shared programme.                                                                                                                                                   |
| `programme: the library holds 100 programmes, the most it can; delete one in the app first`                                                                                                | A copy would take the library past its cap.                                                                                                                                                                               |
| `programme: the programme has 1 problem, so nothing was copied. …`                                                                                                                         | A shared programme stored under an older format no longer passes the check. Nothing was copied.                                                                                                                           |
| `programme: give programme (a library id) or tracker (a running one), not both`                                                                                                            | `get_programme` takes exactly one of the two.                                                                                                                                                                             |
| `programme: the start has 1 problem, so nothing was started. …` then `- start: a programme starts today or later.`                                                                         | A start date, name or parameter that doesn't fit.                                                                                                                                                                         |
| `tracker: the account has 100 trackers, the most it can hold; delete one in the app first`                                                                                                 | A start or a restart would add a tracker past the cap.                                                                                                                                                                    |
| `tracker: Yoga is not a programme tracker; list_programmes lists the runs`                                                                                                                 | `get_programme`, `change_programme`, `end_programme`, `restart_programme` or `reopen_programme` named an ordinary tracker.                                                                                                |
| `change: the change has 1 problem, so nothing was changed. …` then `- change.activity: deadlift is already paused on Wed 7 Oct.`                                                           | The change doesn't fit the run on its from day. A from day before today reads `from_date: a change starts today or later.`                                                                                                |
| `tracker: Beginner 5×5 has ended, so its programme takes no more changes. restart_programme starts it again as a new run from week 1, and reopen_programme carries it on where it stopped` | The run was ended with End programme.                                                                                                                                                                                     |
| `tracker: Beginner 5×5 has ended, or already has an end day, so there is nothing to end. …` then the tools that carry on it: `restart_programme` and `reopen_programme`                    | `end_programme` named a run that ran to its last week, or one End programme has ended.                                                                                                                                    |
| `tracker: the end has 1 problem, so nothing was ended. …` then `- from_date: the programme ends today or later.`                                                                           | An end from a day before today, a long reason, or a confirm without a `rev`.                                                                                                                                              |
| `tracker: the restart has 1 problem, so nothing was restarted. …` then `- start: a programme starts today or later.`                                                                       | A start before today, a name that doesn't fit, or a confirm without a `rev`.                                                                                                                                              |
| `tracker: Beginner 5×5 hasn't been ended, so there is nothing to re-open`                                                                                                                  | `reopen_programme` named a run that is still going, with no End programme.                                                                                                                                                |
| `tracker: Beginner 5×5 ran to its end, or was ended before it started, so there is nothing to re-open. restart_programme starts it again from week 1`                                      | `reopen_programme` named a run End programme didn't stop part way.                                                                                                                                                        |
| `tracker: Beginner 5×5 was restarted from week 1 as a new tracker, which replaces this run, so there is nothing to re-open`                                                                | `reopen_programme` named a run a restart ended (K167).                                                                                                                                                                    |
| `tracker: the re-open has 1 problem, so nothing was re-opened. …` then `- from_date: the programme re-opens today or later.`                                                               | A day before today or before the end's own day, a long reason, or a confirm without a `rev`.                                                                                                                              |
| `places: the order has 1 problem, so nothing was saved. …` then `- rev: give the rev of the preview.`                                                                                      | `set_programme_order` was sent places the account can't have, or `confirm: true` without the preview's `rev`. Nothing changed.                                                                                            |
| `places: the order has 1 problem, so nothing was saved. …` then `- places[0]: no programme has the id or name 'Kettlebels'; send Kettlebells or Heavy Clubs, or "rest" for a rest day.`    | A place names no programme of the account's. The line says what can have a place.                                                                                                                                         |
| The same, then `- places[0]: Strength is a tracker without a programme, so it can't have a place; …` or `- places[0]: Kettlebells has ended, so it can't have a place; …`                  | Only a programme that is running, paused or yet to start can be given a place.                                                                                                                                            |
| The same, then `- places[0]: 2 programmes are named Kettlebells; send the id of one: x…, x….`                                                                                              | Two programmes share the name. Send the id.                                                                                                                                                                               |
| The same, then `- places: the order has seven places, and this has 5; …`                                                                                                                   | Send all seven places, with `"rest"` for each rest day.                                                                                                                                                                   |
| `quota: the account is full, so nothing was saved` (or copied, started, changed, restarted or re-opened)                                                                                   | The account's 5 MiB are used.                                                                                                                                                                                             |
| `tracker: Beginner 5×5's programme can't be read right now, so nothing was changed. The fault is the server's and is logged; the other trackers still answer. Try again later.`            | `get_programme` (without "so nothing was changed"), `change_programme` or `end_programme` met a stored run that fails to load or replay, and so did `restart_programme` or `reopen_programme`. The server logs the cause. |

**A programme tracker's own rules:**

- `add_item`, `update_item` and `remove_item` refuse it and name `change_programme`, since its plan
  comes from its programme: `tracker: Beginner 5×5 is a programme tracker: its plan comes from its
  programme, so its items can't be added, changed or removed one week at a time. Use
  change_programme instead …`. `update_item` still sets an item's note or its recommended days alone, since neither is
  part of a plan.
- `set_rest_day` follows the same lock (K220): today's and yesterday's rest days can be set or
  cleared, and an earlier day's can't (`date: 2026-11-16 is locked. …`). A later day can be set.
  It records no mark event.
- `mark_day` follows the lock. Days before today are a record: today's and yesterday's marks can
  be set or cleared, and an earlier day's can't (`date: 2026-11-16 is locked. …`). A mark for
  yesterday is recorded as late, and the result has `late`. A later day can be marked, as on any
  tracker. A counted day's sets go into the record beside its mark.
- Every mark and change an agent makes records the connection as its source: the token's name, or
  the app's name for an OAuth connection ("Claude"). The run's log keeps it with each change.
- The read tools (`week_summary`, `weeks`, `item_history`, `goals`, `consistency`) read a programme
  tracker as any other, since its weeks are ordinary plans.
- `end_programme` ends a run as End programme does in the app, after a preview. Days before the
  end stay as they are, and an ended run takes no more changes.
- `restart_programme` starts a run again from week 1 as a new tracker, after a preview. A run
  still going on the new start day ends from it in the same confirm, its history kept. Either way
  the old run can't be re-opened afterwards.
- `reopen_programme` carries on a run End programme stopped part way, after a preview. Days before
  the end stay as they are, and the days from the end read as a programme pause.

**Ask** in the app reads the order and each activity's `planned_days` too. It only reads, so it can't
arrange the order.

## 2. Two ways to connect

**Sign in with OAuth** (claude.ai, Claude Code and ChatGPT). You paste the address and the app opens
a tracker page where you sign in and choose what the app may do. Nothing is copied by hand. The
connection lasts 90 days, then you connect again. You can remove it earlier in Settings.

**Use a token** (Claude Code, Claude Desktop and scripts). You create a token in Settings and give
it to the client in a header. A token works until you remove it.

Both act only as your account, and either can be read only or read and change.

### 2.1 Creating a token

Open the tracker, then **Settings › Connections**. Under **Tokens**:

1. Choose **Create token**.
2. Give the token a name, such as `laptop` or `phone`. Give each client its own.
3. Choose **Read only** or **Read and change**. A write token also reads.
4. Choose **Create token** again. The page shows the token once, with a Copy button. Copy it now.
   The server stores only a hash, so nobody can show it to you again.

The list shows each token's first characters (`trk_AbCd1234…`), its access, when it was created
and when it was last used. **Remove** ends a token at once, after you confirm. An account can hold
20 tokens. A password reset, `disable` or `revoke-sessions` ends all of them.

An admin can do the same from the server, which also works for an account that cannot sign in.
Run `tracker-admin` in the API container. Locally, run it from `api/` with the same environment
as the API (`DATA_DIR=./.data`).

```sh
# Production
docker compose exec fitness-api tracker-admin token create <email> --name <name> [--write]
docker compose exec fitness-api tracker-admin token list <email>
docker compose exec fitness-api tracker-admin token revoke <email> trk_AbCd1234
docker compose exec fitness-api tracker-admin token revoke <email> --all

# Local
uv run tracker-admin token create <email> --name <name> --write
```

The CLI prints the token once and has no limit on how many it makes. On John's home server, the API
runs on the `infra` VM, in the compose project in `/srv/infra` (home-server
`documentation/infra_vm.md`, "Tracker"):

```sh
ssh infra 'cd /srv/infra && docker compose exec fitness-api tracker-admin token create <email> --name laptop --write'
```

## 3. Which URL

Use the public HTTPS URL: `https://<public host>/api/mcp`. Replace `<public host>` with the host
in `PUBLIC_ORIGIN`. On John's home server that is `https://tracker.itsa-pizza.com/api/mcp`.
Settings › Connections shows the address for your site, with a Copy button. Without a token the
endpoint answers 401, which shows it is up.

- **Skip the LAN port.** It serves plain HTTP, so anyone on the network can read the token. The
  server also answers 421 for the LAN address.
- **Send a token in the `Authorization` header only.** A token in the URL gets 400.
- **Locally, use `http://localhost:8000/api/mcp`.** The server accepts a `Host` of `localhost` or
  `127.0.0.1` with any port, whatever `PUBLIC_ORIGIN` says. An agent sends no `Origin` header, so
  the browser guard does not apply. A token is the simple way to use a local server. claude.ai
  cannot reach it at all. Claude Code can sign in to it only when you use the address in
  `PUBLIC_ORIGIN` and the server can fetch Claude's client document from `claude.ai`.

## 4. Connecting each client

### 4.1 claude.ai (web, desktop and phone)

claude.ai connects by URL and asks you to sign in. You need no token.

1. In claude.ai, open **Settings › Connectors** and choose **Add custom connector**.
2. Enter a name, such as `Tracker`, and paste `https://<public host>/api/mcp`. Leave the advanced
   settings empty: the tracker needs no client ID or secret. Choose **Add**.
3. Choose **Connect**. claude.ai opens the tracker in your browser.
4. On the tracker's page, check that the app is Claude, enter your email and password, and choose
   what Claude may do. **Read only** is picked. Choose **Read and change** only if you want Claude
   to mark days and edit plans. Choose **Connect**.
5. The browser returns to claude.ai, and the connector shows as connected. In a conversation, turn
   the Tracker tools on from the tools menu and ask a question (§5).

The page asks for your password even when you are signed in to the tracker. It does not sign you
in to the tracker in that browser. Choose **Cancel** to refuse.

The connection appears in Settings › Connections under **Apps**, with its access, when it was
approved, when it was last used and when it ends (90 days after approval). A connection from the
last 24 hours is marked **New**. **Remove** ends it at once, and claude.ai then asks you to
connect again. To change a connection from read only to read and change, remove it and connect
again.

If claude.ai says it cannot connect, see §6. The usual cause is Cloudflare blocking Anthropic's
servers before they reach the tracker ([deployment.md](deployment.md) §5).

### 4.2 Claude Code

**By URL, with OAuth sign-in.** Add the server, then sign in from Claude Code:

```sh
claude mcp add --transport http tracker https://<public host>/api/mcp
```

Start `claude`, run `/mcp`, choose **tracker** and choose **Authenticate**. Claude Code opens your
browser on the tracker's page. Sign in and choose what Claude may do, as in §4.1. The browser
sends the result back to Claude Code on your own computer, so the browser and Claude Code must run
on the same machine. Run `/mcp` again to see the server as connected.

**With a token.** Create a token (§2.1), then add the server with a header. The command saves the
entry without checking the token.

```sh
claude mcp add --transport http tracker https://<public host>/api/mcp \
  --header "Authorization: Bearer <token>"
```

To keep the token out of a file, put it in an environment variable and reference it from
`.mcp.json`. Claude Code expands `${TRACKER_MCP_TOKEN}` when it loads the file.

```json
{
  "mcpServers": {
    "tracker": {
      "type": "http",
      "url": "https://<public host>/api/mcp",
      "headers": {
        "Authorization": "Bearer ${TRACKER_MCP_TOKEN}"
      }
    }
  }
}
```

Set `TRACKER_MCP_TOKEN` in the shell that starts `claude`. An entry with a `url` and no `type`
counts as a stdio server, so keep `"type": "http"`. Source: <https://code.claude.com/docs/en/mcp>.

### 4.3 Claude Desktop

Claude Desktop reaches the server through the `mcp-remote` bridge with a token. Add this entry to
`claude_desktop_config.json`, then restart Claude Desktop.

```json
{
  "mcpServers": {
    "tracker": {
      "command": "npx",
      "args": [
        "mcp-remote",
        "https://<public host>/api/mcp",
        "--header",
        "Authorization: Bearer ${TRACKER_MCP_TOKEN}"
      ],
      "env": { "TRACKER_MCP_TOKEN": "<token>" }
    }
  }
}
```

On Windows, Claude Desktop does not escape a space inside `args`. Move the scheme into the
environment instead: set the header argument to `Authorization:${TRACKER_MCP_AUTH}` and `env` to
`{ "TRACKER_MCP_AUTH": "Bearer <token>" }`. Source: the `mcp-remote` README,
<https://github.com/geelen/mcp-remote>. The npm page, <https://www.npmjs.com/package/mcp-remote>,
returned 403 when checked.

### 4.4 ChatGPT (web)

ChatGPT connects by URL and asks you to sign in, as claude.ai does. You need no token, client ID
or secret: the tracker reads ChatGPT's own client document from `chatgpt.com`.

1. In ChatGPT on the web, open **Plugins** (`https://chatgpt.com/plugins`), choose **+** and then
   **Add custom MCP server**.
2. Enter a name, such as `Tracker`, and paste `https://<public host>/api/mcp` as the URL.
3. For authentication, choose **OAuth**. Leave the advanced OAuth settings as ChatGPT finds them:
   the client registration is the client ID metadata document, and the callback URL is
   `https://chatgpt.com/connector_platform_oauth_redirect`. Leave the scopes as discovered.
   ChatGPT asks for both, `read write`; the access is chosen on the tracker's page.
4. Accept the risk warning and choose **Create as a plugin**. Connecting opens the tracker's page,
   which names ChatGPT, from chatgpt.com. Sign in and choose what ChatGPT may do, as in §4.1.
5. Start a new chat, type `@`, choose the tracker and ask a question (§5).

The connection appears under **Apps** in Settings › Connections as "ChatGPT · chatgpt.com" and
ends, lasts and is removed as in §4.1.

To change ChatGPT from read only to read and change, remove the plugin in ChatGPT, add it again
(steps 1 to 4), and choose **Read and change** on the tracker's page. Removing the plugin also
ends its connection in the tracker: ChatGPT revokes it, so it leaves the **Apps** list. If it is
still listed, choose **Remove** there.

What OpenAI says about it, from its auth guide
(<https://developers.openai.com/plugins/build/auth>, read 2026-11-04) and its connect guide
(<https://developers.openai.com/plugins/deploy/connect-chatgpt>):

- Custom MCP servers work in ChatGPT on the web, not in the phone app. The desktop app's **MCPs**
  tab is for the coding agent and is a different thing.
- Which plans can add one is set by OpenAI and by a workspace's admins. OpenAI's help article
  (<https://help.openai.com/en/articles/12584461>, as read on 2026-11-03 for family-finances)
  names Business and Enterprise/Edu with write tools and Pro with read tools only, and does not
  name Plus. If **Add custom MCP server** is missing, the account's plan or workspace does not
  offer it.
- Everything a tool returns goes to OpenAI. On Free, Plus and Pro, OpenAI may train on the
  conversation unless **Improve the model for everyone** is off in ChatGPT's data controls.

If ChatGPT says it cannot connect, see §6.

## 5. Trying it

After connecting, ask a question that needs the log:

- "Which trackers do I have?"
- "How is my training going this week?"
- "Compare the last four weeks of Yoga."
- "How are my squats going?"
- "Am I consistent? What is my streak?"

With a write token or a Read and change connection, ask for a change:

- "Add 3×10 lunges, twice a week."
- "Raise push ups to 15 reps from today." (The days before today keep their reps.)
- "Mark squats as done today."
- "Set my daily target to 3 exercises."
- "Add a note to squats: knees out."
- "Add a 5 km run to cardio, twice a week."
- "Set my Snacks tracker to two a day."
- "Write me an eight-week beginner strength programme and save it to my library."
- "Start Beginner 5×5 next Monday with the squat at 50 kg."
- "Pause the deadlift for two weeks: my back is sore." (The agent shows the preview first.)
- "Take turns: Kettlebells, Heavy Clubs, rest, the same again, rest." (A preview first, too.)

The item, mark, rest-day and daily-target tools return what they changed as it was (`before`) and as it
is now (`after`): a week's items with their notes in the current week, a day's mark, whether a day was a
rest day, or each daily target. To undo such a change, ask the agent to restore the `before` values, or
edit the plan in the app. The programme tools return no `before`: `change_programme`,
`end_programme` and `set_programme_order` show a preview first, and an agent reads a programme with `get_programme` before
`save_programme` replaces it. An `update_item` change is undone
from the same day, its result's `from` (§1).

## 6. Troubleshooting

| Symptom                                                                              | Cause and fix                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 401                                                                                  | The token is wrong, revoked or belongs to a disabled account, or the OAuth connection has ended or passed its 90 days. Remove the token or connection in Settings and make a new one.                                                                                                                                     |
| 400 `token-in-url`                                                                   | The URL carries a `token` or `access_token`. Move the token to the `Authorization` header.                                                                                                                                                                                                                                |
| 403 `origin`                                                                         | The request has an `Origin` header, as a browser page sends. Connect from an agent.                                                                                                                                                                                                                                       |
| 421                                                                                  | The `Host` is not the public host. Change the URL from the LAN address to `https://<public host>/api/mcp`.                                                                                                                                                                                                                |
| "this connection is read-only"                                                       | A write tool needs a write token or a Read and change connection. Create a write token in Settings › Connections, or remove the connection and connect again with Read and change.                                                                                                                                        |
| 413 `too-large`                                                                      | The request body is over 512 KiB.                                                                                                                                                                                                                                                                                         |
| 400 "Invalid Content-Type header"                                                    | The `Content-Type` is not `application/json`. MCP clients send it; a hand-made `curl` must too.                                                                                                                                                                                                                           |
| "doesn't show it" in a tool error                                                    | The tracker was deleted from that week on, or starts after it. Its earlier weeks still take reads and changes. `list_trackers` gives each tracker's `start_week` and `end_week`.                                                                                                                                          |
| `tracker` in a tool error                                                            | No tracker has that id or name, or two trackers share the name. The error lists the ids; send one.                                                                                                                                                                                                                        |
| "is locked" in a `mark_day` or `set_rest_day` error                                  | The tracker follows a programme, and its days before yesterday are a record. Only today's, yesterday's and later days take a mark or a rest day.                                                                                                                                                                                        |
| "is a programme tracker" in an item tool's error                                     | Its plan comes from its programme. Change it with `change_programme`, which previews the change first.                                                                                                                                                                                                                    |
| `stale: true` from `change_programme` or another programme tool                      | The programme changed since the preview, so nothing changed. Show the fresh preview, then confirm with its `rev`.                                                                                                                                                                                                         |
| `quota` in a tool error                                                              | The account is full (5 MiB). Delete old Ask conversations or library programmes in the app, or shorten long notes, then retry.                                                                                                                                                                                                                                            |
| 405                                                                                  | The client sent a GET or a `DELETE`. The server accepts POST only, so use a client that supports it.                                                                                                                                                                                                                      |
| 503 `busy`                                                                           | The server could not check the token because its database was busy or failing. This is not a bad token. Retry in a few seconds; the API log has the error. |
| `the server is busy, so nothing was done. Send this call again in a few seconds.` | Too many calls are waiting, 12 for one account or 20 for all (K467). Send fewer at once. The log has no error for this.                                                                                                                                                                |
| claude.ai, Claude Code or ChatGPT cannot connect                                     | Cloudflare may block the sign-in requests before the tracker sees them. From outside your network, `curl -i https://<public host>/.well-known/oauth-authorization-server` must answer JSON, not a Cloudflare error page ([deployment.md](deployment.md) §5). claude.ai keeps its copy of these documents about 5 minutes. |
| "error code: 1010" from `curl`                                                       | Cloudflare refused a client that is not a browser. Anthropic's servers need the custom rule in [deployment.md](deployment.md) §5.1, and OpenAI's need it too if Cloudflare's Security Events show them challenged (§5.2).                                                                                                 |
| The page a refused app gets ends with "(unreachable)" or "(status)"                  | The API could not fetch the asking app's document: its egress proxy must allow `claude.ai:443`, `claude.com:443` and `chatgpt.com:443` ([deployment.md](deployment.md) §5.3).                                                                                                                                             |
| A page says the app can't be checked                                                 | The sign-in link did not come from Claude or ChatGPT: the app's host is not on the tracker's list (`OAUTH_CLIENT_HOSTS`, default `claude.ai`, `claude.com` and `chatgpt.com`), its metadata could not be fetched, or its redirect is not one it registered. Start again from the app.                                     |
| "This link has expired"                                                              | The page was open more than 10 minutes, or was already used. Start the connection again from the app.                                                                                                                                                                                                                     |
| The page says the password is wrong                                                  | Enter the account's email and password. Five wrong passwords in 15 minutes lock that account for 15 minutes for the network address that sent them, as at sign-in.                                                                                                                                                                                                |
| "You have ten connections"                                                           | An account can hold 10 connections. Remove one in Settings › Connections, then connect again.                                                                                                                                                                                                                             |
| "You have 20 tokens"                                                                 | An account can hold 20 tokens. Remove one in Settings › Connections, then create the new one.                                                                                                                                                                                                                             |

If a call still fails, run the `whoami` tool first. It separates a bad connection from a bad call.

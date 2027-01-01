# API

> Purpose
>
> The API service in `api/`: accounts, sessions, invites, email, the synced data, the read-only
> insights over it, programmes, Ask, the MCP endpoint, its API tokens and OAuth sign-in for Claude,
> the admin CLI and backups. It is
> the reference for the endpoints the client calls and for running the service.

## 1. Overview

A FastAPI app on Python 3.13, served by uvicorn on port 8000 as one process. It stores everything
in SQLite at `$DATA_DIR/fitness.db` (WAL mode, foreign keys on). The web container's nginx forwards
`/api/` to it, so the browser sees one origin and the CSP stays unchanged. Every user's rows are
scoped by `user_id`, and no endpoint reads another user's data.

| Module             | Holds                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `config.py`        | `Config`, read from the environment (§6)                                                                              |
| `db.py`            | connections, the schema and its migrations                                                                            |
| `types.py`         | the tracker-kind registry, the port of `src/lib/trackerTypes.ts`: kinds, their fields, the first three trackers' ids  |
| `item_sections.py` | the item pages' arrangement per type (K66), the port of `src/lib/itemSections.ts`                                     |
| `validate.py`      | the write checks REST and MCP share, each refusing with a sentence that names the field |
| `shapes.py`        | what an account's data looks like: the types, how much each may hold, and which ids and dates count |
| `plan_items.py`    | a plan's items by kind, read and refused, and which plan, goal and days a week reads (`plan_source`, re-exported by `insights.py`) |
| `mark_values.py`   | marks, counted sets and rest days: reading, packing into the database's masks, merging, and the count rules `counted_sets` and `keep_counted` (K200) |
| `day_values.py`    | a plan's day values: what each day of a week changes in its items |
| `item_details.py`  | an item's details as stored: notes, fields and recommended days, by week |
| `export_format.py` | reading an export file of any version, the port of `src/lib/transfer.ts` |
| `settings.py`      | the account's settings in one table, `SETTINGS`: what each may be, its column and its default. Reading a body or a file, the database and the keep-saved rule all follow it, and `fixtures/settings.json` holds it to the app's |
| `values.py`        | numbers, text and JSON from outside, read as JavaScript reads them |
| `programme.py`     | the `tracker-programme/1` format: its check (every problem with its path), the parameters, each field's expansion, and the JSON Schema it writes to `programme.schema.json` ([programmes.md](programmes.md)) |
| `programme_replay.py` | a run's change log and its replay into dated weeks: the clocks, each change type, hand-edits, the preview and its `rev`, and a sealed day's form (§3.4) |
| `work.py`          | the Work charts' amounts, planned and done week by week: a run's `work` and a plain tracker's (K179, K289), from one per-day core |
| `auth.py`          | accounts: sign-up and its caps, deleting one, what an admin sets, and the one helper that ends tokens and connections together |
| `identity.py`      | what the account files share: the refusals, the signed-in user, and the hash a secret is kept as |
| `clients.py`       | who a request comes from, as the lockout and the hasher queue count it |
| `passwords.py`     | hashing one password at a time, and the queue in front of it |
| `logins.py`        | checking a password at sign-in, the lockout, and deleting ended guests |
| `sessions.py`      | sign-in sessions |
| `guests.py`        | guest accounts: making one, and keeping it as a member's |
| `links.py`         | invite, reset and confirmation links |
| `api_tokens.py`    | personal API tokens |
| `outbox.py`        | which emails go out and when: the limits (§4.1), the links, the message                                               |
| `emails.py`        | the two emails, built to the EmailLayout card, and that card's preview                                                |
| `mail.py`          | the Resend client, and sending after the response                                                                     |
| `data.py`          | an account as a whole: the state the app reads, its settings, and the end of a tracker |
| `store.py`         | what the store's modules below share: the quota, the refusals, and now in the server's time zone (`When`) |
| `tracker_store.py` | trackers: reading, making and changing them, and which weeks show each |
| `week_store.py`    | plans and their day values, item details, marks with their counts, and rest days, by week |
| `programme_library.py` | the programme library and the shared one |
| `run_store.py`     | a programme's run as stored: loading and replaying it, sealing its days, the weeks it writes, and what the app shows of it (§3.4) |
| `programme_order.py` | the order's rules, as pure code: a state, one step a day, and the days ahead (§3.6) |
| `order_store.py`   | the order stored, worked out from the marks and changed; its part of an export and an import |
| `order_api.py`     | `PUT /order` |
| `run_changes.py`   | starting, changing, ending, restarting and re-opening a run, each with its preview (§3.4) |
| `ask_history.py`   | Ask's conversations and their turns |
| `transfer.py`      | export and import |
| `insights.py`      | read-only views of a user's weeks, counted as the screen counts them (§1.1)                                           |
| `ask.py`           | Ask (§3.2): the question's checks, the daily caps, the history sent, the prompt, the tools, the Claude loop, saving   |
| `edits.py`         | the MCP write tools' rules: one item, one mark, one rest day, one item's notes or the daily targets at a time, as the app does |
| `app.py`           | the HTTP layer: the write checks, the session, the turns' dependencies, and where `/api/mcp` is served (§3.1) |
| `routing.py`       | what `app.py` lends each file of routes |
| `account_api.py`   | the routes for signing in and up, guests, links, email and personal tokens |
| `log_api.py`       | the routes for trackers, plans, details, marks, rest days, settings, export and import |
| `programme_api.py` | the routes for programmes, their runs and the shared library |
| `ask_api.py`       | the routes for Ask |
| `http_errors.py`   | the one shape of a refusal, and which error becomes which answer |
| `request_bodies.py` | how large a body may be, and about what it takes once parsed |
| `queues.py`        | the turns large bodies and large answers take, and the busy answer |
| `mcp_server.py`    | the MCP endpoint: the SDK server and its token check (§3.1) |
| `mcp_tools.py`     | what the tools share: who is calling, and reading and writing as them |
| `log_tools.py`     | the tools for trackers, plans, marks, rest days and goals |
| `programme_tools.py` | the tools for programmes |
| `order_words.py`     | the order in names and days for agents and Ask, and an agent's places read back (§3.6) |
| `oauth.py`         | OAuth connections: clients, consent requests, codes, grants, rotating refresh tokens, access tokens (§3.3)             |
| `oauth_api.py`     | OAuth's HTTP routes: discovery, authorize, the consent screen's calls, token, revoke, Connections (§3.3)               |
| `backup.py`        | the `VACUUM INTO` copies: one a day, and one before a migration                                                       |
| `cli.py`           | `tracker-admin`                                                                                                       |
| `seed.py`          | the demo data, three weeks of marks, three items' details and a running programme: for every visitor demo in production (§4), and for `tracker-admin seed-demo` on a local stack |

### 1.1 Insights

`insights.py` is a read-only view of one user's weeks. The /ask page and the MCP server both read
through it. It counts the way the screen counts, so an answer never contradicts the week (§9).

Each reader of one tracker takes `tracker`: an id, or a name matched without regard to case or
surrounding spaces (`find_tracker`, `tracker_of`). The user's trackers count, ended ones too. An
id the user lacks, or a name two trackers share, raises `InsightsError` naming `tracker`, with the
user's trackers or the matching ids in its text. The readers follow `tracker_store.shows_in` (spec §2):

- `week_summary` refuses a week the tracker doesn't show in, naming `week`, with why: it starts
  later, or it was deleted from that week on.
- `weeks` leaves those weeks out, so a range can come back with fewer weeks, or none.
- `item_history` reads them as weeks that don't show the item: `in_plan` false.
- `consistency` counts only the weeks the tracker shows in. The allowance for today applies only
  when the last day counted is today.
- `goals` lists only the trackers today's week shows.

A tracker keeps its own daily target (W4). While Daily goal is off (K85), the readers give no
daily target and no met days. In `goals` and `trackers`, each tracker's `daily_target` is null and
`daily_goal` is false. In `week_summary` and `weeks`,
`daily_target`, `days_met` and each day's `met` are null. In `consistency`, `daily_target`,
`days_met`, `met_day_rate` and `met_day_streak` are null. Item goals (`goal_met`, `goals_met`,
`goal_met_rate`, `goal_week_streak`) don't change. The rule functions stay as they are; the switch
applies where a reader builds its output.

A cardio tracker (K90) has no daily target at all. Its `daily_target`, `days_met`, each day's
`met` and the met-day fields of `consistency` are always null, whatever Daily goal says. A cardio item in
`week_summary`, `weeks` and `goals` also carries its session in the edit tools' words: `seconds`
(the whole session) and `distance_km`, each only when it has one.

An item's amounts (JOH-18) are in `week_summary` and `weeks`, and in each week of `item_history`
that shows the item. They are in the edit tools' words, each only when the item has one
(`amounts_of`), as the row's chips show them (`exerciseDetails`, `src/lib/trackerTypes.ts`):

- An exercise, strength or mobility: `sets`; then `seconds` for a timed exercise or a hold (a
  set's), `steps` for one whose `measure` is steps (a set's; `update_item` takes them as `reps`),
  or else `reps`; `per_side`, true for one done on each side; and `weight_kg`. A run has only its
  `weight_kg`, as its row shows only its weight, with no amount chip (K354).
- A cardio item: its session, `seconds` and `distance_km`, as above.
- A food or a habit: `per_day` when it is a count (K424), beside its `measure` and `unit`. Yes or no
  and a traffic light have none.

They are the values on the week's last day, Sunday's, which are the week's items. A week whose
amounts or goals change during the week (§3, Day values) also gives `changes` (`changes_of`): the
week cut into stretches of days in a row whose values are the same, Monday first, each with its
`from` and `to` dates and the fields that change in the week. A field the item leaves out on
those days is 0 there, or false for `per_side`. A stretch's `target` is the goal those days count
at. The item's `target` is the week's goal from them (`week_goal_of`, below). Push Ups at 3 × 12 on
Monday and Tuesday and 3 × 15 from Wednesday, in the week of 14 December, read:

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

A week whose values hold all week, a week carried forward among them, has no `changes` key. So
only the weeks that changed cost bytes, and Ask's 8-week `weeks` stays under its 20 KB cap
(§3.2). `goals` gives an exercise no amounts: it gives each item's goal for the week, and a
cardio item's session.

A rest day (K218) is a day the person chose to rest, per tracker and date. The readers give it
two ways, and both stay while Daily goal is off and on a cardio tracker:

- Each `days` entry of `week_summary` and `weeks` has `rest`, true or false. A day's `met` and the
  week's `days_met` count marks only, as the screen's met days do (K219): a rest day with no marks
  is not met there, and one whose marks reach the target is met.
- `consistency` keeps a day that is met or a rest day (K219), one rule for `days_met`,
  `met_day_rate` and `met_day_streak`. A rest day adds 1 to the run of met days rather than being
  stepped over, today's counts at once, and future days stay out of all three, rest days too.
  `rest_days` counts the rest days among the days up to today. With Daily goal off, or on a cardio
  tracker, `days_met`, `met_day_rate` and `met_day_streak` stay null and `rest_days` is still
  given.

The rules are ports of the web app's:

- `plan_source` is `planSource` (architecture.md §2): a week's own plan, else the latest earlier
  one, else the earliest. `week_items` gives the items a week shows, and `default_items` the
  defaults when nothing is planned. Only the `exercise` and `diet` trackers have defaults
  (spec §4). `cardio` and every tracker the person makes start empty.
- `details_source` is `detailsSource`: an item's details in a week come from the week's own row,
  else the latest earlier one, else the earliest (§3, item details). A row holding `{}` is the
  week's own. Its cases are in `fixtures/insights/details-source/`.
- `total_for`, `day_counts`, `goal_met`, `goals_met` and `met_days` are `src/lib/tracker.ts`'s.
  The tracker's kind decides which marks count (`mark_values.mark_counts`, K425). On strength, cardio
  and mobility every mark counts towards a goal, a missed day included. On food and habits
  (`great_only` in `types.py`) only a great day counts, in any drawing. A goal of 0 is never met.
  Only the items the week shows count. A day is met when its count reaches the tracker's daily target.
- `plan_items.day_items` is `dayItems` (`src/lib/plans.ts`): the week's items as they stand on a
  day, 0 (Monday) to 6, with the week's day values (§3, Day values) laid over them. Sunday's are
  the items themselves. A week that shows another week's plan (carried forward) has no day values
  of its own, so every day reads the items.
- `plan_items.week_goal_of` is `weekGoal` (`src/lib/tracker.ts`): an item's goal for the week is the
  sum of its seven days' targets over 7, rounded up, in whole numbers. A week with one target all
  week keeps it. A goal of 3 changed to 5 from Wednesday gives 5, and to 0 from Wednesday gives 1.
  It is the programmes' rule (`programme_replay.week_goal`, programmes spec §6.2, K163), which
  now calls `plan_items.week_goal_from`. In `week_summary`, `weeks`, `item_history` and
  `consistency`, an item's `target`, `goal_met` and the week's `goals_met` read this goal, so a
  week with no day values reads the item's own target as before. `goals` gives this goal too, for
  today's week, from its own day values (`week_store.load_week_days`).

The readers each return a dict:

| Reader                                                        | Returns                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trackers(conn, user_id, today)`                              | every tracker, ended ones too, in the week's order: `id`, `name`, `kind`, `daily_target`, `start_week`, `end_week`, `shows_this_week`; and `daily_goal`                                                                                                             |
| `week_summary(conn, user_id, tracker, week, today, order=None)`           | `week`, `plan_week` (None for the defaults), `carried`, `daily_target`; seven `days` (`date`, `count`, `met`, `future`, `rest`); the `items` (`id`, `name`, `target` (the week's goal), the amounts and `changes` when they change during the week, `notes`, `group` when the item has one, `recommended_days` when it has some, seven mark kinds, `done`, `great`, `partial`, `missed`, `goal_met`, `counts` when a day has counted sets); `goals_met`, `days_met` (marks only: a rest day isn't counted, K219) |
| `weeks(conn, user_id, tracker, start, end, today, order=None)`            | `tracker` (its id), `start`, `end`, and `week_summary` for each week from `start` to `end` that shows the tracker, oldest first, at most 26                                                                                                                         |
| `item_history(conn, user_id, tracker, item_id, weeks, today, order=None)` | one item over the last `weeks` weeks: `tracker`, its `name`, the whole `notes` (uncut) of today's week, its `group` when it has one, its `recommended_days` when it has some, and per week `in_plan`, `target`, the amounts and `changes` as in `week_summary`, the marks and their counts, and `counts` when a day has counted sets. A week that doesn't show the item reads as empty, as on screen                                |
| `goals(conn, user_id, today, order=None)`                                 | `trackers`: each tracker today's week shows, in order, with its `id`, `name`, `kind`, `daily_target` and `items` (each item's goal for the week, by `week_goal_of`, and its `recommended_days` when it has some); then `daily_goal`, `note`, the My goals text from settings, and `limits`, the limits note (each `""` when there is none)       |
| `consistency(conn, user_id, tracker, weeks, today)`           | over the last `weeks` weeks that show the tracker: the days up to today, how many were met or rest days (`days_met`) and the rate; the goals of the finished weeks, how many were met and the rate; the current runs of met days and of weeks with every goal met; and `rest_days`, the rest days among those days |

Every reader keeps these rules:

- `today` is the asker's date, passed in. The server can't know the browser's date, so the
  module never reads the clock.
- Weeks are Monday `YYYY-MM-DD` keys. Another key, an unknown tracker, or a week count outside
  1–26 raises `InsightsError`, a `ValueError` whose `field` names the argument.
- Keys are snake_case, and no user or session field appears. The return types are `TypedDict`s.
- Names are cut to 100 characters, because they reach a model as text. The readers of many items
  (`week_summary`, `weeks`, `goals`) cut a note at 500 characters, a longer one ending in "…".
  `item_history`, one item's reader, gives its whole note (up to 20,000), so an agent reads it
  there before writing a note back. An item's `notes` are its details' (§3) as the week described
  shows them (`details_source`), never a week's plan's. `week_summary`, `weeks` and `consistency`
  read each week's own. `goals` reads today's week's. `item_history` gives the note of its range's
  last week, which is today's.
- A reader reads only `user_id`'s rows and writes nothing.
- `done` is the days that count (K425). A `missed` day counts in `done` on strength, cardio and
  mobility, and not on food or habits. It shows in `missed` on every kind. A day's `count`, `met`
  and the met-day fields follow the same rule. Read `goal_met` beside the kind counts.
- A food's or a habit's `measure` is `light` or `count`, and a count has `per_day` and, when it has
  one, `unit` (K424). Without `measure` it is yes or no. `week_summary`, `weeks`, `goals` and each
  week of `item_history` give them. A count's numbers are in `counts`.

## 2. Data model

| Table               | Key                                 | Columns                                                                                                                                                                                                                                                                                                                                                        |
| ------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`             | `id`                                | `username` (unique, case-insensitive; the lower-cased email for a signed-up account), `password_hash`, `disabled`, the old lockout columns (unused, §4), `created_at`, `email_confirmed_at`, `admin` (0 or 1: may publish to the shared library, §3.5), `ask` (0 or 1, §3.2), `guest_until` and `guest_client` (set only for a guest, §4) |
| `sessions`          | `token_hash`                        | `user_id`, `created_at`, `last_seen`, `expires_at`                                                                                                                                                                                                                                                                                                             |
| `invites`           | `token_hash`                        | `kind` (`invite` or `reset`), `username`, `user_id` (resets), `expires_at`, `used_at`, `mailed` (a reset sent by email)                                                                                                                                                                                                                                        |
| `confirmations`     | `token_hash`                        | `user_id`, `created_at`, `expires_at`, `used_at`: confirm-your-email links                                                                                                                                                                                                                                                                                     |
| `mail_log`          | `id`                                | `user_id`, `kind` (`confirm` or `reset`), `sent_at`: one row per email attempted (a failed send still counts), for the limits                                                                                                                                                                                                                                  |
| `api_tokens`        | `token_hash`                        | `user_id`, `name`, `prefix` (unique per user), `scope` (`read` or `write`), `created_at`, `last_used_at`: personal API tokens (§4)                                                                                                                                                                                                                             |
| `oauth_requests`    | `id_hash`                           | `client_id`, `client_name`, `client_host`, `redirect_uri`, `code_challenge`, `resource`, `scope`, `state`, `created_at`, `expires_at`: a request waiting for the consent screen. No `user_id`: it exists before anyone signs in (§3.3)                                                                                                                         |
| `oauth_grants`      | `id`                                | `user_id`, `client_id`, `client_name`, `client_host`, `scope` (`read` or `write`), `resource`, `created_at`, `expires_at`, `last_used_at`, `refresh_hash`, `prev_refresh_hash`, `grace_until`, `grace_pair`, `generation`: a connection (§3.3)                                                                                                                 |
| `oauth_retired`     | `(grant_id, refresh_hash)`          | the hashes of a grant's replaced refresh tokens, kept so a reused one is recognised                                                                                                                                                                                                                                                                            |
| `oauth_codes`       | `code_hash`                         | `grant_id`, `client_id`, `redirect_uri`, `code_challenge`, `resource`, `expires_at`, `redeemed_at`: one authorization code                                                                                                                                                                                                                                     |
| `oauth_access`      | `token_hash`                        | `grant_id`, `created_at`, `expires_at`: an access token                                                                                                                                                                                                                                                                                                        |
| `settings`          | `user_id`                           | `accent`, `daily_pick`, `food_pick` (K57), `item_sections` (JSON or NULL, K66), `goals` (My goals, `''` for none), `daily_goal` (0 or 1, K85), `limits` (the limits note, `''` for none), `week_title` (`dates` or `number`, K131), `press_animation` (NULL for unpicked, K206), `rest_look` (`band` or `name`, K218), `rest_colour` (`green`, `blue`, `violet` or `sand`, K218), `week_view` (`week`, `last7` or `last14`), `shade_weeks` (0, 1 or NULL for not set, K301), `section_look` (`tiles`, `dividers`, `bands` or NULL for not set, K325), `icon_names` (0, 1 or NULL for not set, K336), `name_title` (0, 1 or NULL for not set, K350), `today_border` (`none`, `orange`, `pale-red`, `ink`, `violet`, `sand` or NULL for not set, no CHECK, K352), `today_fill` (0, 1 or NULL for not set, K353), `name_size` and `sidebar_size` (integers or NULL for not set, K391), `ui_size` (an integer or NULL for not set, K410), `group_layout` (`name`, `section` or NULL for not set, K407), `recommended_colour` (NULL for unpicked, read as Violet, K416), `wheel_clicks` (NULL for unpicked, read as 2, K436), `today_layout` (K438, unused since version 39), `today_width` (50, 75, 100 or NULL for not set, no CHECK, K440), `today_columns` (1, 2 or NULL for not set, no CHECK, K509) |
| `plans`             | `(user_id, section, week)`          | `items_json`, `days_json` (the week's day values, NULL for none: §3, Plans), `rev`                                                                                                                                                                                                                                                                             |
| `ticks`             | `(user_id, section, week, item_id)` | `days`, `partial`, `missed`, `solid`, `hatch`: 7-bit masks (bit 0 is Monday); `counts`: seven 5-bit counted sets (K198); see below                                                                                                                                                                                                                             |
| `rest_days`         | `(user_id, section, week)`          | `days`: a 7-bit mask of the week's rest days, 0 to 127 (bit 0 is Monday), K218. `week` is a Monday. A week with no rest day has no row                                                                                                                                                                                                                         |
| `ask_log`           | `id`                                | `user_id`, `asked_at`: one row per question claimed (a failed answer still counts), for Ask's caps. It holds nothing of the question or the answer                                                                                                                                                                                                             |
| `ask_conversations` | `(user_id, id)`                     | `title` (the first question, trimmed and cut to 80 characters), `created_at`, `updated_at`: Ask's history (§3.2). The id is the account's own                                                                                                                                                                                                                  |
| `ask_turns`         | `(user_id, conversation_id, seq)`   | `question`, `answer`, `stop` (`end_turn`, `max_tokens`, `refused`, `error` or `cancelled`), `asked_at`: one question and its answer, text only. Only `end_turn` and `max_tokens` keep an answer; any other is `''`                                                                                                                                             |
| `item_details`      | `(user_id, section, item_id, week)` | `details_json` (one item's document for one week, a Monday: `{notes?, fields?, notesHidden?, recommendedDays?}`), `rev`. A week with no row of its own reads another week's (§3, Item details)                                                                                                                                                                                                 |
| `trackers`          | `(user_id, id)`                     | `kind`, `name`, `position`, `daily_target` (NULL for a kind without one), `start_week` and `end_week` (a Monday, `YYYY-MM-DD`, or NULL), `colour` (a tracker's colour, NULL for none, K434), `rev`: the account's trackers (K123, §3)                                                                                                                                                                              |
| `programmes`        | `(user_id, id)`                     | `name` (the document's), `doc_json` (the document as sent, compact), `rev`, `created_at`, `updated_at`: the programme library (§3.4)                                                                                                                                                                                                                           |
| `programme_runs`    | `(user_id, tracker_id)`             | `programme_id` (the library programme it started from, which may be gone), `doc_json` (the run's own copy), `params_json`, `start_date`, `status` (`upcoming`, `running`, `paused` or `ended`, as at the last write or seal), `rev`, `summary_json` (an ended run's line in the state, kept so it isn't replayed on every read, or NULL): one per programme tracker                                                                                                 |
| `run_changes`       | `(user_id, tracker_id, seq)`        | `made_at`, `from_date`, `change_json`, `reason` (`''` for none), `source` (`app`, or a connection's name), `undone_by` (the undo's `seq`, above `seq`): a run's log                                                                                                                                                                                            |
| `programme_days`    | `(user_id, tracker_id, date)`       | `programme_week` (NULL before the start), `items_json` (the day's plan as sealed, with its activity weeks), `sealed_at`: a run's sealed days                                                                                                                                                                                                                   |
| `mark_events`       | `id`                                | `user_id`, `tracker_id`, `date`, `item_id`, `mark` (NULL for a cleared day), `entered_at`, `source`, `late` (0 or 1), `sets` (the day's counted sets, NULL for none): every mark on a programme tracker, indexed by user, tracker and date                                                                                                                      |
| `shared_programmes` | `id`                                | `name` (the document's), `doc_json` (the snapshot), `rev` (bumped by each publish), `published_by` (the admin's user id, `ON DELETE SET NULL`), `source_id` (the admin's library programme), `published_at` (first publish), `updated_at` (last publish): the shared library (§3.5). `(published_by, source_id)` is unique, and an index lists by `updated_at` |

`section` in `plans`, `ticks`, `item_details` and `rest_days` holds a tracker id: `exercise`, `cardio` or
`diet` for each account's first three trackers, or a random id for one the person made. No table
CHECKs it since version 14: every write checks the id against the user's `trackers` rows. Every row cascades from its user, and an Ask turn from its conversation. The one exception is `shared_programmes`: it is no account's data, so deleting the admin's account sets `published_by` to NULL and keeps the row. Tokens and session ids are
stored only as SHA-256 hashes. A database lookup with a stolen copy of the file cannot recover a
working cookie or link. Times are Unix seconds. The theme is not stored: it belongs to the device.

**Marks.** Each day of a tick row is empty or holds one mark: a kind (`great`, `partial` or
`missed`) in one of three drawings. The zigzag is the plain kind; the solid and the hatch add
theirs: `great-solid`, `missed-hatch` (K17). `days` has a bit for every marked day, so it alone
says which days are marked. Which marks count towards a goal depends on the tracker's kind (§1.1).
`partial` and `missed` are disjoint subsets of it, and a day in neither is
`great`; `solid` and `hatch` are disjoint subsets too, and a day in neither is the zigzag.

**Counted sets** (K198, K207). On a strength or mobility tracker, a press on an item with 1 or
more sets counts one set. The day keeps an ordinary mark: `partial-solid` below the item's sets,
`great-solid` at them. The count, 1 to 20, sits beside the mark in `counts`: day d holds bits 5d
to 5d + 4, and 0 means no count. A count is stored only on a marked day, and only on an item
that counts sets in the plan its week shows: a strength or mobility item with 1 or more sets
(`mark_values.counted_sets`, K200, K207). The sets are the day's own (D6): a week whose sets change
mid-week (§3, Day values) judges Monday by Monday's sets (`plan_items.day_items`), in the tick
write, `mark_day` and the import alike. The tick write and the import drop any other count and keep the
mark. Every reader of marks reads the masks alone, so the count changes nothing they see.

**A count's number** (K424). A food or a habit whose `measure` is `count` is a counted day too. Its
`perDay` stands in for the sets: `partial-solid` below it, `great-solid` at it. `counted_sets`
gives `perDay` for such an item and 0 for every other food and habit. The number is in `counts`,
by the same rules. A change of `measure` keeps the marks. The item lives inside
`plans.items_json` and a tracker's `kind` has no CHECK, so measures and the `habit` kind needed no
migration.

**A run's days of recovery** (K240). A run (`measure: "run"`) counts as one set, so its day is
always `great-solid`. Its count is the days of recovery plus one, 1 to 4, since 0 is no count;
`mark_values.recovery_days` takes the one away for every reader, and a count above 4 is dropped
with the mark kept. **Steps** (`measure: "steps"`, K238) count sets exactly as reps do.

**Groups** (K277). A strength or mobility item may carry `group`, 1 to 40 characters once trimmed
(`plan_items.normalise_group`, `MAX_GROUP`), which folds the items that share it, case aside, under
one row in the app's week. It lives in the item, inside `plans.items_json`, so it needed no
migration. Cardio, food and habit items drop it, and a blank, over-long or non-text group drops out as the
app drops it. A group's items stay together in the plan: the moves that make a group keep them so.

The schema version lives in `PRAGMA user_version`, and `db.migrate` applies each step in order at
startup inside a transaction. Version 1 is the first six tables; version 2 adds `partial` and
`missed` (default 0), so every tick stored before marks had kinds reads as `great`; version 3 adds
email: `email_confirmed_at`, `mailed`, `confirmations` and `mail_log`. Every account from before
it starts unconfirmed. Version 4 adds `solid` and `hatch` (default 0), so every older mark reads as
the zigzag. Version 5 adds `food_pick` to `settings` (default 2), foods a day (K57). Version 6 adds
`api_tokens` and its `(user_id, prefix)` index, personal API tokens (§4).

Version 6 only adds a table, so it reshapes no data, and it uses `IF NOT EXISTS`, so it can run
again. To back it out, revert the code: the empty table can stay, because `user_version` only
moves forward and older code never reads the table. A database that ran version 6 stays at 6, so
after such a revert, a different step must not ship as version 6: append it as version 7.

Version 7 adds `item_details` and moves each item's note into it. Per user, section and item, the
note comes from the latest week whose copy of the item has a non-blank one, the first such copy in
that week, trimmed. It is stored as `{"notes": …}` at revision 1. Items without a string `id` and
`name`, ids outside 1 to 128 characters and `__proto__` are skipped, as the normalisers skip them.
The step finishes on any `items_json` and can run again over a table already there. Plans keep
their notes in `items_json` until each is next written, but nothing reads them: `stored_items`
drops `notes` from every plan it loads.

Version 8 adds `item_sections` to `settings`, nullable: each type's item-page arrangement (K66) as
compact JSON in `item_sections.py`'s normal form, or NULL for every page in the default order with
every section shown. Existing rows read as NULL.

Version 9 adds `goals` to `settings` (default `''`), so every saved row reads as having no goals.
Version 10 adds `ask_log`, indexed by user and time and by time alone, for Ask's caps (§3.2).
Version 11 adds `ask_conversations` and `ask_turns`, Ask's history (§3.2). A conversation is keyed
by its account and its id, so the same id in two accounts, as after one imports the other's file,
is two conversations.

Version 12 adds OAuth's five tables: `oauth_requests`, `oauth_grants`, `oauth_retired`, `oauth_codes` and `oauth_access` (§3.3). It only adds, so it reshapes no data. Every code and token is stored as its SHA-256 only. `oauth_grants` cascades from its user, and the other three grant tables from the grant, so removing a grant removes its codes, access tokens and retired refresh tokens. Rolling the API back leaves the tables unused.

Version 13 adds Daily goal (K85): `settings.daily_goal`, 0 or 1 with a CHECK, default 1, so saved
settings read as on.

Version 14 takes the CHECK on `section` off `plans` and `ticks`, for Cardio (K90), as
`item_details` never had one. SQLite can't drop a CHECK, so each table is built again under a new
name, filled from the old one, and renamed into place. Every other column, CHECK, key and the
cascade from `users` stay, as do `STRICT` and `WITHOUT ROWID`. Nothing references either table.
Every row is kept. Older code reads the rebuilt tables unchanged, so a rollback needs only the
code.

Version 15 adds `limits` to `settings` (default `''`), the limits note (K107), so every saved row
reads as having none. It only adds a column, so rolling the code back leaves it unused.

Version 16 adds `trackers` (K123). Every user gets three rows: `exercise` (kind `strength`,
"Strength", `daily_target` from `settings.daily_pick`), `cardio` (kind `cardio`, "Cardio", no
target) and `diet` (kind `food`, "Food", `daily_target` from `settings.food_pick`), at positions
0 to 2, with no start or end week and revision 1. A user with no settings row gets the defaults,
3 and 2. A trigger, `users_get_trackers`, gives every user added later the same three. The kind
`exercise` is `strength` now, so each `settings.item_sections` that holds an object under
`exercise` moves it to `strength`; anything else in the column is left as it was. Plans, ticks and
item details don't change. To roll back, run `db.REVERT_TRACKERS` in one transaction before
starting the older API: it moves the key back, drops the trigger and the table, and sets the
version to 15. The daily targets need nothing, since the settings kept them in step. Rows of
trackers made since stay in `plans`, `ticks` and `item_details`, where older code never reads them.
`REVERT_TRACKERS` fits a database at version 16 only. No script undoes the later steps, and running it on
a later version leaves a database the current API can't start on. From a later version, restore a copy
instead ([deployment.md](deployment.md) §4.1).

Version 17 adds the week title (K131): `settings.week_title`, `'dates'` or `'number'` with a CHECK,
default `'dates'`, so saved settings read as dates. It only adds a column, so rolling the code back
leaves it unused.

Version 18 adds the programme tables (§3.4): `programmes`, `programme_runs`, `run_changes`,
`programme_days` and `mark_events`, each `STRICT`. It only adds tables, with `IF NOT EXISTS`, so it
can run again, and rolling the code back leaves them unused: a programme tracker's written plans
then read as ordinary plans. `programmes` cascades from its user. A run references its tracker,
and its log, sealed days and mark events reference the run, each `ON DELETE CASCADE`, so deleting
an account takes them all through its trackers. `programme_id` references nothing, since a
library programme can be deleted while its runs go on. `status`, `source` and `mark` have no
CHECK: the API checks them, so a new value needs no table rebuild.

Version 19 adds the shared library (§3.5). `users` gains `admin`, 0 or 1 with a CHECK, default 0,
so no account is an admin until `tracker-admin admin` makes it one. The new `STRICT` table
`shared_programmes` holds each published snapshot. A unique index on `(published_by, source_id)`
finds the row a publish replaces, and an index on `updated_at` serves the list.
`published_by` references `users` with `ON DELETE SET NULL`, so deleting the admin's account
leaves the shared library as it is. The step only adds a column and a table, so rolling the code
back leaves them unused.

Version 20 gives `item_details` a `week`, so an item's Notes and Details belong to weeks, as its
plan does. The table is built again as `item_details_new`, filled and renamed into place, as in
version 14. The new table adds `week` with a CHECK that it is a Monday `YYYY-MM-DD`, and its key
is `(user_id, section, item_id, week)`. `STRICT`, `WITHOUT ROWID` and the cascade from `users`
stay. Each row keeps its document and `rev`. It goes in at its section's earliest plan or tick
week, or at the current week's Monday (UTC) when the section has neither. A week with no row of
its own reads the earliest row when no row is earlier (§3, Item details), so every week shows what
it showed before. The step can run again from a partial state. While the old table is there, a
leftover `item_details_new` is emptied and filled again. Once the old table is gone, the copy is
renamed into place. To roll back, run `db.REVERT_WEEK_DETAILS` in one transaction before starting
the older API. It keeps each item's latest week's row, puts the old key back and sets the version
to 19. Edits made since to an item's earlier weeks are lost. It fits a database at version 20
only: from a later version, restore a copy instead, as for `REVERT_TRACKERS`.

Version 21 adds counted sets (K198): `ticks.counts` (default 0) and `mark_events.sets`
(nullable). Every stored row reads as having no count, and every stored event as recording none.
It only adds two columns, as versions 2 and 4 do, so it needs no revert script: older code reads
both tables unchanged and leaves the columns unused. Step 14's rebuild of `ticks` runs before it,
so that rebuild never meets the column.

Version 22 adds the press animation (K206): `settings.press_animation`, nullable, with a CHECK
that it is one of the eleven choices (`pop`, `wiggle`, `stardust`, `explosion`, `fireworks`,
`whirlpool`, `stamp`, `splat`, `ripple`, `random`, `none`). NULL is unpicked, so every saved
settings row reads as unpicked. It only adds a column, so rolling the code back leaves it unused.

Version 23 adds who may ask (§3.2): `users.ask`, 0 or 1, default 0, so an account made after it
may not ask until `tracker-admin ask` lets it. The step sets it to 1 for every account already
there, which keeps Ask as it was for them. It only adds a column, so rolling the code back leaves
it unused, and every account asks again.

Version 24 adds guest accounts (§4): `users.guest_until` (Unix seconds, when the guest ends) and
`users.guest_client` (the client that made it, as lockout counts clients), both nullable, and an
index on `guest_until`. Every account already there reads as a member, with both NULL. It only
adds, so rolling the code back leaves the columns unused. Guest rows would then count as ordinary
accounts nobody can sign in to, and `DELETE FROM users WHERE guest_until IS NOT NULL` removes them.

Version 25 adds rest days (K218). The new table `rest_days` is `STRICT` and `WITHOUT ROWID`, keyed
by user, tracker and week, with a CHECK that `days` is 0 to 127. It cascades from its user, as
`ticks` does: a tracker is ended, never deleted, so its rest days stay with its marks. `settings`
gains `rest_look` (default `'band'`) and `rest_colour` (default `'green'`), so saved settings read
as Band and Green. Neither column has a CHECK (K222): the API checks them, so a new colour needs no
table rebuild, and the reader turns a value it doesn't know into the default. The table is made
`IF NOT EXISTS`, and the step only adds, so rolling the code back leaves the table and the columns
unused.

Version 26 adds the week view: `settings.week_view`, default `'week'`, with a CHECK that it is
`week`, `last7` or `last14`. Every saved settings row reads as Mon–Sun, the week the app showed
before. It only adds a column, so rolling the code back leaves it unused.

Version 27 adds day values: `plans.days_json`, nullable. It holds a week's values for Monday to
Saturday where they differ from its items, which hold the values in force at the end of the week,
Sunday's (§3, Plans). NULL is a week with none, so every stored plan reads as it did: the same
values all week. It only adds a column, so rolling the code back leaves it unused, and the older
code reads each week's items for every day. That code writes a plan without touching the column,
so day values left beside a week it changed would apply to the new items once this code is back.
`UPDATE plans SET days_json = NULL` before rolling forward again drops them all.

Version 28 adds Shade even weeks: `settings.shade_weeks`, nullable, with a CHECK that it is 0 or 1.
NULL is not set, as every saved settings row reads: the app shows no shade. It only adds a column,
so rolling the code back leaves it unused.

Version 29 adds the Labs tab's Activity sections look: `settings.section_look`, nullable text, with a
CHECK that it is `tiles`, `dividers` or `bands`. NULL is not set, as every saved settings row reads:
the app shows tiles. It only adds a column, so rolling the code back leaves it unused.

Version 30 adds the Labs tab's Names under the icons: `settings.icon_names`, nullable, with a CHECK
that it is 0 or 1. NULL is not set, as every saved settings row reads: the app shows icons only.
It only adds a column, so rolling the code back leaves it unused.

Version 31 adds the header experiment's three Labs settings: `settings.name_title` and
`settings.today_fill`, nullable, each with a CHECK that it is 0 or 1, and `settings.today_border`,
nullable text with no CHECK. The border has no CHECK for the reason `rest_colour` has none (K222):
another colour needs no table rebuild, and a value this version doesn't know reads as not set.
NULL is not set, as every saved settings row reads: off, None and off. The three columns and the
version bump commit in one transaction, so a step cut short leaves none of them and the next start
runs it again. It only adds columns, so rolling the code back leaves them unused.

Version 32 adds the Labs tab's text sizes (K391): `settings.name_size` and `settings.sidebar_size`,
nullable integers with no CHECK, for the same reason. NULL, or a size outside the range this version
takes, reads as not set. It only adds columns, so rolling the code back leaves them unused.

Version 33 adds the Labs tab's Activity group (K407, K408): `settings.group_layout`, nullable text,
with a CHECK that it is `name` or `section`. NULL is not set, as every saved settings row reads: the
app shows the group in brackets after the activity's name. It only adds a column, so rolling the
code back leaves it unused.

Version 34 adds the Labs tab's Interface size (K410): `settings.ui_size`, a nullable integer with no
CHECK, as version 32's. NULL, or a size outside the range, reads as not set. It only adds a column,
so rolling the code back leaves it unused.

Version 35 adds the Labs tab's Recommended days (K416): `settings.recommended_colour`, nullable text
with no CHECK, for the reason `rest_colour` has none (K222). NULL, or a colour this version doesn't
know, reads as not set, which the app shows as Violet. It only adds a column, so rolling the code
back leaves it unused. The days themselves need no step: they are a key of an item's details (§3).

Version 36 adds the Labs tab's Wheel clicks to change tracker (K420; Scrolling since K500): `settings.wheel_clicks`, a
nullable integer with no CHECK, as version 32's. NULL, or a count outside 1 to 6, reads as not set.
It only adds a column, so rolling the code back leaves it unused.

Version 37 adds a tracker's colour (K434): `trackers.colour`, nullable text with no CHECK, as version
35's. NULL, or a colour this version doesn't know, reads as none. It only adds a column, so rolling
the code back leaves it unused.

Version 38 adds the Labs tab's Today screen (K438): `settings.today_layout`, nullable text with no
CHECK, as version 35's. NULL, or a layout this version doesn't know, reads as not set. It only adds a
column, so rolling the code back leaves it unused. Since version 39 nothing reads it.

Version 39 adds the Labs tab's Width of Today (K440): `settings.today_width`, nullable integer with no
CHECK, as version 32's. NULL, or a width that isn't 50, 75 or 100, reads as not set. It only adds a
column, so rolling the code back leaves it unused.

Version 40 adds `programme_runs.summary_json`, nullable text: the summary `GET /api/state` lists for a
run that has ended, with the run's `rev` and the day it was made. Reading the state replays a run from
its first day, and an ended one gives the same summary every time, so it is replayed once and kept.
A change to the run moves its `rev`, and a summary of another `rev`, of a later day than today, or of
another form (`run_store._SUMMARY_FORMAT`) is made again. It only adds a column, so rolling the code back
leaves it unused.

Version 41 adds the Labs tab's Columns of Today (K509): `settings.today_columns`, nullable integer with
no CHECK, as version 39's. NULL, or a number that isn't 1 or 2, reads as not set. It only adds a column,
so rolling the code back leaves it unused.

Version 42 adds the order of the programmes (§3.6) in two tables, both gone with their account:

- `programme_orders` has a row for an account with an order: `from_date`, the first day it covers;
  `base_date`, the first day it still works out; `state_json`, where the order stood as that day
  began; `edits_json`, the changes made from that day on; and `spans_json`, which activities it
  planned, from each day one changed.
- `programme_order_days` has a row for each planned day before `base_date`: its programme's
  tracker and its activities.

The step only adds tables, so rolling the code back leaves them unused.

Migrations are a list in `db.py`, and the version is its length. A step is appended, never
inserted, and no code or test names its index: `test_db.py` finds each step by its text. When two
branches each append one, the one that merges second puts its step after the other's and
renumbers it in the paragraphs above; nothing else changes.

## 3. Endpoints

All paths start with `/api`. Bodies are JSON, and errors are `{"error": "<code>"}`. Every response
carries `Cache-Control: no-store`.

**`X-Expected-User`.** A data request may name the user it expects; if the session belongs to anyone
else, it gets 401 `auth`. The client sends it on every read and write, so a tab left open as one
person can never touch the data of someone who signed in later in another tab.

**Exceptions to `/api`.** The three OAuth discovery documents sit outside it (§3.3), and nginx and the Vite dev server forward just those paths to the API.

**Writes** (`POST`, `PUT`, `PATCH`, `DELETE`) must send `Content-Type: application/json` and an `Origin`
header equal to `PUBLIC_ORIGIN`; otherwise they get 403 `origin` or 415 `content-type`.
`/api/mcp` follows its own rules (§3.1), and `/api/oauth/token` and `/api/oauth/revoke` theirs (§3.3). `SameSite=Lax` alone would not stop a request from
another `*.itsa-pizza.com` host, because the browser counts it as same-site. Bodies over 512 KiB
get 413 `too-large` (8 KiB for the writes that need no session; 6 MiB for `POST /api/import`, so a
full account's export goes back in whole; K463), counted as they stream in, so a chunked body is cut off at the limit rather than read
whole. A body with nothing to send, such as logout's, is `{}`. A `DELETE` sends no body at all,
but the same `Content-Type` header. A body over 32 KiB is handled one at a time, and an import
that would take over about 42 MB of memory once parsed gets 413 `too-large` (K463).

**Large answers take turns** (K467). Programmes, runs, imports, exports, Work charts, Ask's questions
and an agent's calls are worked out one at a time, and page loads (`GET /state`) one at a time in a
line of their own. An account waits for at most 12 of these answers, page loads included, and gets
its next one once the last is sent. All accounts together wait for at most 20, and for 15 page
loads. One more gets a 503 with `Retry-After` and no error code, which the app reads as offline: it
tries the state, a programme's run and the queued writes again. An agent's call gets a JSON-RPC error (`-32000`) that
says to send it again.

| Method and path                            | Auth    | Does                                                                                                                                                |
| ------------------------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /healthz`                             | no      | `SELECT 1`; `{"ok": true}`                                                                                                                          |
| `POST /auth/login`                         | no      | `{username, password}` → the account and the session cookie                                                                                         |
| `POST /auth/signup`                        | no      | `{email, password}` creates an account → the account and the cookie                                                                                 |
| `POST /auth/guest`                         | no      | `{}` creates a guest filled with the demo data → 201 the account, with `guest`, and the cookie (§4)                                                 |
| `POST /auth/keep`                          | session | a guest's `{email, password}` makes it a member under that email → the account, without `guest`, and the cookie; 403 `not-guest` for a member (§4) |
| `POST /auth/logout`                        | no      | ends this session, if there is one, and clears the cookie; for a guest, deletes the account and all its data (§4); 204                                               |
| `GET /auth/me`                             | session | the account: `{username}`, plus `admin`, `confirmed` and `guest` (below)                                                                            |
| `GET /auth/options`                        | no      | `{mail, ask, demo}`: whether this API sends email (§4.1), whether it answers this session's account's questions (§3.2), and whether it makes guests (§4); `ask` is false signed out and for a guest |
| `POST /auth/forgot`                        | no      | `{email}` → 202 `{}` for any well-formed email; a reset link goes to a matching account (§4.1)                                                      |
| `POST /auth/confirm`                       | no      | `{token}` confirms the email → the account; 410 `gone` otherwise                                                                                    |
| `POST /auth/confirm/resend`                | session | a new confirm link → 202 `{}`; refusals in §4.1                                                                                                     |
| `POST /invites/lookup`                     | no      | `{token}` → `{kind, username}` for a live link; 410 `gone` otherwise                                                                                |
| `POST /invites/redeem`                     | no      | `{token, password}` sets the password, consumes the link, signs in                                                                                  |
| `GET /state`                               | session | everything the client renders (below)                                                                                                               |
| `GET /trackers`                            | session | `{trackers: [...]}`, the account's trackers, ended ones included (below)                                                                            |
| `POST /trackers`                           | session | `{name, kind, id?, week?}` → 201 the new tracker; 200 and the stored one for an id it has (below)                                                   |
| `PATCH /trackers/{id}`                     | session | `{rev, name?, position?, dailyTarget?, colour?}` → the tracker; 409 `conflict` with the server copy                                                          |
| `POST /trackers/{id}/end`                  | session | `{week?}` → the tracker, ended from that week (Delete tracker, K122); a programme tracker's run ends (§3.4)                                         |
| `GET /trackers/{id}/work`                  | session | `?weeks=N` (1 to 156, 12 left out) → a plain tracker's `{total, activities}`, the last N weeks' work up to this one (below); 409 `programme-tracker` for a programme tracker, whose run carries its work; 503 when the account waits for 12 large answers already, or all accounts for 20 (K467) |
| `PUT /plans/{section}/{week}`              | session | `{items, rev, days?}` → `{rev}`; 409 `conflict` with the server copy; 400 `invalid` for day values it can't take (below), or for more than 200 items (K465); a plan already over 200 can be saved with no more than it has. `section` is a tracker id; 409 `programme-tracker` for a programme tracker |
| `PUT /ticks/{section}/{week}/{item}/{day}` | session | `{mark, sets?}` → `{days, counts}`, the week's seven marks and counts for that item; `sets` on an item that doesn't count sets is dropped, the mark kept (K200); 409 `locked-day` for a programme tracker's day before yesterday |
| `PUT /rest/{section}/{week}/{day}`         | session | `{rest}` → `{}`: makes one day a rest day (true) or clears it (false), K218; 400 `invalid` for a tracker the account lacks; 409 `locked-day` for a programme tracker's day before yesterday (below) |
| `PUT /details/{section}/{item}/{week}`     | session | `{details, rev, pin?, current?}` → `{rev}`, or `{rev, pins}` with `pin`: the item's details for that week, a Monday; 409 `conflict` with that week's server copy (below) |
| `PUT /details/{section}/{item}`            | session | the same for the current week, for tabs on older code (below)                                                                                       |
| `PUT /settings`                            | session | `{accent, dailyPick, foodPick, dailyGoal, weekTitle, pressAnimation, restLook, restColour, weekView, shadeWeeks, sectionLook, iconNames, nameTitle, todayBorder, todayFill, nameSize, sidebarSize, uiSize, wheelClicks, groupLayout, todayWidth, todayColumns, recommendedColour, goals, limits, itemSections}` → the stored settings; a missing key keeps the saved one (below) |
| `GET /export`                              | session | the export file (`architecture.md` §4)                                                                                                              |
| `POST /import`                             | session | an export file, merged in; → `{trackers, weeks, ticks, details, settings, conversations}` added, and `rest`, `programmes`, `runs` and `order` for a file with them |
| `PUT /order`                               | session | `{places, rev}` → `{order}`: arranges the order of the programmes (§3.6); 409 `conflict` with the order as it is now |
| `GET /programme.schema.json`               | no      | the programme format's JSON Schema (§3.4)                                                                                                           |
| `GET /programmes`                          | session | `{programmes: [...]}`, the library without its documents, the one changed last first (§3.4); an admin's carry `shared` (§3.5)                       |
| `POST /programmes`                         | session | `{doc}` → 201 the stored programme; 400 `invalid` with every problem in `errors`                                                                    |
| `POST /programmes/validate`                | session | `{doc}` → `{errors}`, every problem an add would refuse it for; stores nothing                                                                      |
| `POST /programmes/draft`                   | session | `{doc}` → `{errors, plan}`: the same problems, and the weeks a start today would write (§3.4); stores nothing                                       |
| `GET /programmes/{id}`                     | session | one programme with its document                                                                                                                     |
| `PUT /programmes/{id}`                     | session | `{doc, rev}` → the programme at its next rev; 409 `conflict` with the server copy                                                                   |
| `DELETE /programmes/{id}`                  | session | deletes it; 204. Runs started from it keep their copy                                                                                               |
| `POST /programmes/{id}/preview`            | session | `{params?, start?}` → what a start would write; writes nothing                                                                                      |
| `POST /programmes/{id}/start`              | session | `{params?, start?, name?}` → 201 `{tracker, run}`: a programme tracker and its run                                                                  |
| `GET /runs/{tracker}`                      | session | the run: its state, clocks, log, overview grid and work                                                                                             |
| `POST /runs/{tracker}/changes`             | session | `{change, from, reason?, preview?, rev?}` → a change's preview, or the change applied with the preview's `rev`                                      |
| `POST /runs/{tracker}/end`                 | session | `{from?, reason?}` → `{tracker, run}`: End programme                                                                                                |
| `POST /runs/{tracker}/restart`             | session | `{start?, name?, preview?, rev?}` → a restart's preview, or the new tracker and run, and the old tracker (K164)                                     |
| `POST /runs/{tracker}/reopen`              | session | `{from?, reason?, preview?, rev?}` → a re-open's preview, or `{tracker, run}` re-opened (K165)                                                      |
| `GET /shared-programmes`                   | session | `{programmes: [...]}`, the shared library, the newest publish first (§3.5)                                                                          |
| `GET /shared-programmes/{id}`              | session | `{programme}`: one shared programme with its document                                                                                               |
| `GET /shared-programmes/{id}/preview`      | session | `{programme, plan}`: the document, and a start's preview at its own values from today (K173)                                                        |
| `POST /shared-programmes/{id}/copy`        | session | → 201 a copy in the account's library, as `POST /programmes` answers                                                                                |
| `POST /programmes/{id}/publish`            | admin   | `{preview?, rev?}` → a publish's preview, or `{preview: false, shared}` published with the preview's `rev`                                          |
| `DELETE /shared-programmes/{id}`           | admin   | takes it out of the shared library; 204. Copies stay                                                                                                |
| `GET /ask`                                 | session | `{remaining, limit}`: questions left today, and the per-account cap (§3.2)                                                                          |
| `POST /ask`                                | session | `{question, conversation?, today}` → Claude's answer as a stream of events (§3.2)                                                                   |
| `GET /ask/conversations`                   | session | `{conversations: [{id, title, updatedAt, turns}]}`, the one updated last first (§3.2)                                                               |
| `GET /ask/conversations/{id}`              | session | `{id, title, createdAt, updatedAt, turns: [{question, answer, stop, askedAt}]}`                                                                     |
| `DELETE /ask/conversations/{id}`           | session | deletes the conversation and its turns; 204                                                                                                         |
| `DELETE /ask/conversations`                | session | deletes every conversation of the account; 204, also when there are none                                                                            |
| `POST /mcp`                                | token   | one MCP request, answered as JSON (§3.1); a personal or an OAuth token                                                                              |
| `GET /tokens`                              | session | `{tokens: [{name, prefix, scope, createdAt, lastUsedAt}]}`, the account's personal tokens (§4)                        |
| `POST /tokens`                             | session | `{name, scope}` → 201 `{token, info}`; the one response that holds the token (§4)                                    |
| `DELETE /tokens/{prefix}`                  | session | revokes one personal token; 204, or 404 `no-token`                                                                    |
| `GET /connections`                         | session | `{connections: [...]}`, the apps connected by OAuth (§3.3)                                                            |
| `DELETE /connections/{id}`                 | session | ends one connection; 204, or 404 `no-connection`                                                                      |
| `GET /oauth/authorize`                     | no      | Claude's browser arrives here; 302 to `/#/connect/<id>` (§3.3)                                                        |
| `GET /oauth/requests/{id}`                 | no      | what the consent screen shows (§3.3)                                                                                  |
| `POST /oauth/requests/{id}/approve`        | no      | `{email, password, write?}` → `{redirectTo}`; the password is the credential (§3.3)                                    |
| `POST /oauth/requests/{id}/deny`           | no      | `{}` → `{redirectTo}` with `error=access_denied`                                                                      |
| `POST /oauth/token`                        | no      | Claude's servers: a code or a refresh token for a new pair (§3.3)                                                     |
| `POST /oauth/revoke`                       | no      | Claude's servers: RFC 7009 revocation (§3.3)                                                                          |

**The account** is `{username}`: the account's email (the field keeps its old name, so older
tabs and clients work unchanged). An admin's also carries `admin: true` (§3.5); every other
account's has no such key. The flag is read from `users` on every request, so a remembered session
sees a change at its next `/auth/me`. While mail is on the account also carries `confirmed`, true
once the address is confirmed. A legacy account still named by a username (below), and every
account while mail is off, has no such key. A guest's carries `guest: {until}`, the Unix second its
account ends (§4); a member's has no such key.

`GET /state` returns `{trackers, sections, detailsByWeek, detailRevsByWeek, details, detailRevs,
settings, today, runs}`, plus `order` or `orderOffer` (§3.6) and the keys of the version 5 state,
below. Everything but `runs` and the order is read in one transaction (`db.reading`), so a plan or a note always comes with its own revision, even
while another device saves. Those two are read just before, since the first read of a day seals:

- `trackers` is the account's trackers, ended ones included, in the week's order (§3, Trackers).
- `sections` maps each tracker id to `{plans, log, revs, rest, counts?, days?}`. `plans` and `log`
  have the same shape as in the app's cache (a log row is seven marks or nulls). Plan items never
  carry `notes`. `revs` maps each planned week to its revision. `rest` maps each Monday with a rest
  day to its mask, 1 to 127, Monday in bit 0 (K218): `{"2026-10-19": 4}` makes Wednesday a rest
  day. A week with none is absent, and a tracker with none has `{}`. `counts` maps each week, then
  item id, to its seven counted sets (K198) or a count's numbers (K424), 0 for a day without one. Only rows with a count are
  in it, and a tracker with none has no `counts` key. `days` maps each week with day values to
  them, in the shape `PUT /plans` takes (Plans, below), read against the week's items. A week
  with none is absent, and a tracker with none has no `days` key.
- `detailsByWeek` maps each tracker id to its items' details: each item id, then each Monday with
  a row, to its `{notes?, fields?, notesHidden?, recommendedDays?}`. A cleared week holds `{}`.
- `detailRevsByWeek` has the same keys, and holds each row's revision.
- `details` maps each tracker id to its items' details as the current week shows them (the Monday
  of `today`), leaving out items that show none. Tabs on older code read it.
- `detailRevs` maps each tracker id to the revision of each item's current-week row, by item id.
  An item with rows in other weeks only has 0. Tabs on older code send it back to
  `PUT /details/{section}/{item}`.
- `today` is the date in `TIMEZONE` (§6), `YYYY-MM-DD`. The app locks a programme tracker's past
  days by it, not by the device's clock.
- `runs` maps each programme tracker's id to its run's summary: `{programmeId, name, status, week,
  weeks, start, end, pausedUntil, rev}` (§3.4). `week` is today's programme week, null unless the
  run is running or paused. `end` is the run's last day, null while it is paused with no end
  date. `pausedUntil` is the day a paused programme resumes, null for none. Every run is sealed up
  to yesterday first. A run that can't be read is left out and logged, so the state still
  answers with every tracker.
- `order` is the order of the programmes, and `orderOffer` one to start from, for an account with a
  programme and no order (§3.6). With neither programme nor order, both are left out.

The first three trackers' data also goes under `exercise`, `cardio` and `diet`, each
`{plans, log, details, revs, detailRevs}` with the section's `rest`, `counts` and `days` beside, as the
version 5 state sent it. A tab still running
that code reads them; a later run removes them. A tracker the person made is only under the new
keys. Plan items differ by kind:

- a strength item (an exercise) is `{id, name, sets?, reps, duration?, perSide?, weight?, target, group?}`,
  where `group` is 1 to 40 characters once trimmed (K277);
- a mobility item (K126) is a strength item without `weight`: `{id, name, sets?, reps,
  duration?, perSide?, target, group?}`. `duration` is a hold's seconds, and a weight sent drops out;
- a cardio item (K90) is `{id, name, duration?, distance?, target}`. `duration` is the whole
  session in seconds, 1 to 86,400. `distance` is km, 0.01 to 1,000, rounded to two places as a
  weight is. Each is left out when not set, and an exercise's fields drop;
- a food or a habit (K424, K426) is `{id, name, target, measure?, perDay?, unit?}`. `measure` is
  `light` (a traffic light) or `count`, and left out for yes or no. Only a count has `perDay`, a
  whole number from 1 to 20 (1 when missing or not a whole number), and `unit`, a word of 1 to 20
  characters once trimmed, left out for none. A longer unit is cut, and one with no letter in it is
  dropped (K428). An exercise's fields and measures drop.
  `fixtures/measures.json` holds the app and the API to the same cases.

`settings` is `{accent, dailyPick, foodPick, dailyGoal, weekTitle, pressAnimation?, restLook, restColour, weekView, shadeWeeks?, sectionLook?, iconNames?, nameTitle?, todayBorder?, todayFill?, nameSize?, sidebarSize?, uiSize?, wheelClicks?, groupLayout?, todayWidth?, todayColumns?, recommendedColour?, goals, limits, itemSections?}`, or null before any are saved.

**Trackers** (K123, the spec `docs/specs/2026-11-14-account-trackers.md`). A tracker is
`{id, name, kind, position, dailyTarget, startWeek, endWeek, colour?, rev}`:

- `kind` is `strength`, `cardio`, `food`, `mobility` or `habit` (`types.py`). It is set once.
- `name` is 1 to 60 characters, trimmed, and need not be unique.
- `position` is a sort key from 0 to 10,000. The week shows trackers by position, then by id.
- `dailyTarget` is 1 to 8 for a kind with a daily goal (strength, food, mobility, habit) and null for
  cardio.
- `startWeek` is the Monday of the week the tracker was created in, null for the first three.
  `endWeek` is the first week it no longer shows in, null while it is live.
- `colour` is the line under its name (K434): `blue`, `teal`, `violet`, `pink`, `orange`, `yellow` or
  `brown`. A tracker with none leaves the key out, here and in every reply. A new tracker has none.
  Restart gives the new tracker the old one's.
- `rev` counts its changes, as a plan's revision does.

A tracker shows in the week whose Monday is W when `startWeek <= W` (or it is null) and
`endWeek > W` (or it is null). `tracker_store.shows_in` and `tracker_store.trackers_in` hold the rule for the week
view, the Claude tools and Ask. Each account has at most 100 trackers, ended ones included.

`POST /trackers` takes `{name, kind}`. The tracker goes after the account's others, empty, with
its kind's default daily target (3 for strength and mobility, 2 for food and habit) and `startWeek` the
Monday of
`week` (any day of it, `YYYY-MM-DD`), or of today's week in `TIMEZONE` without one. A client that
makes the id itself (`newId`: 1 to 64 letters, digits, `-` or `_`, not `__proto__`) sends it as
`id`, so an outbox that sends the create again gets the stored tracker back with 200, unchanged.
An id the account has for another kind gets 409 `exists`, and a create past the cap 409
`too-many`. Without `id`, the server makes one the same way (`edits.new_id`). A name or kind that
breaks the rules, a bad `id` or a `week` that isn't a date gets 400 `invalid`.

`PATCH /trackers/{id}` takes `rev` and any of `name`, `position`, `dailyTarget` and `colour`, by the
rules above; a null `colour` takes it away, and a body without one keeps it. A matching `rev` stores the change and returns the tracker at `rev + 1`. A stale `rev`
gets 409 `{"error": "conflict", "tracker": t, "rev": n}`, unless the tracker already reads as sent,
which returns it unchanged. A body with none of the four, a `kind`, or a value outside its rule
gets 400 `invalid`.

`POST /trackers/{id}/end` is Delete tracker (K122). It sets `endWeek` to the Monday of `week`,
the week on screen, or of today's week without one, and returns the tracker. Its plans, marks and
details stay, and earlier weeks still show it. An earlier end stays: ending never brings a week
back. Only re-opening a programme's run (§3.4) brings an ended tracker back. On a programme tracker it ends the run too
(End programme, §3.4), from that week's Monday or today, whichever is later. The tracker comes off
the whole week holding that day (K510), and the weeks before keep it.

An unknown tracker id gets 404 `not-found` on these routes. A plan, tick, rest or details write
whose `section` is not one of the account's trackers gets 400 `invalid`, as a section outside the
fixed three did, and an ended tracker still takes writes, for its earlier weeks. Items are validated
by the tracker's kind.

**Daily targets** live on the trackers. The `exercise` tracker's is kept in step with
`settings.dailyPick` and the `diet` tracker's with `foodPick`, both ways, so a tab on older code
reads and writes them as before. `PUT /settings` moves each tracker's target (and its revision,
when the number changes), and a `PATCH` of either tracker's `dailyTarget` writes the setting. With
no settings saved, the tracker holds its target alone. A later run drops the two settings.

**Settings.** `PUT /settings` normalises the accent and daily picks (a bad accent reads as the
default, a pick is clamped to 1 to 8) and returns what it stored. A body without `accent`,
`itemSections` (K66), `goals` or `limits` keeps the saved value, so a tab on older code cannot reset it.
Without `dailyPick` or `foodPick`, the tracker keeps the target it has, whoever set it last, also when
no settings are saved yet.
`dailyGoal` (boolean, default `true`) is Daily goal (K85): off, the daily targets (`dailyPick`,
`foodPick`) are kept but apply nowhere, so no day is met and the insights give no daily target
(§1.1). A body without `dailyGoal`, or with a value that isn't a boolean, keeps the saved one. The
state and the export always carry it; a file without it reads as on.
`weekTitle` (`"dates"` or `"number"`, default `"dates"`) is how the app titles a week (K131):
`"dates"` gives "9–15 November", and `"number"` gives "Week 46". It is saved with the account
(K132), so every device shows the same title. Only the app reads it: Ask and the MCP tools don't.
A body without `weekTitle`, or with any other value, keeps the saved one. The state and the export
always carry it. A file without it reads as dates, and an import applies a file's only where no
settings are saved.
`pressAnimation` is what a press plays on a day box (K204): `"pop"`, `"wiggle"`, `"stardust"`,
`"explosion"`, `"fireworks"`, `"whirlpool"`, `"stamp"`, `"splat"`, `"ripple"`, `"random"` or
`"none"`. It is saved with the account (K206), so every device plays the same one. It has no
default: until it is picked the state and the export leave the key out, and each device plays Pop,
or nothing when it asks for reduced motion. A body without `pressAnimation`, or with any other
value, keeps the saved one, unpicked included. Only the app reads it. An import applies a file's
only where no settings are saved.
`restLook` is how the week shows a rest day (K218): `"band"` paints a band down the day, and
`"name"` marks the day's name only. `restColour` is the rest day's colour: `"green"`, `"blue"`,
`"violet"` or `"sand"`. Both are saved with the account, Band and Green until they are set, and
only the app reads them. A body without one, or with a value that isn't one of its choices, keeps
the saved one (K222), each on its own. The state and the export always carry both. A file without
them reads as Band and Green, and an import applies a file's only where no settings are saved.
`weekView` is the days the week shows: `"week"` is Monday to Sunday, `"last7"` today and the six
days before it, and `"last14"` today and the thirteen days before it. It is saved with the account,
Mon–Sun (`"week"`) until it is set, so every device shows the same days. Only the app reads it: Ask,
the MCP tools and the export's marks keep Mon–Sun weeks. A body without `weekView`, or with any
other value, keeps the saved one. The state and the export always carry it. A file without it
reads as Mon–Sun, and an import applies a file's only where no settings are saved.
`shadeWeeks` is Shade even weeks: `true` gives the even-numbered weeks (ISO) a darker background
in Last 7 days, Last 14 days and a phone's strip, and `false` gives every week one shade. It is
saved with the account and left out until it is set, which the app reads as off, so the state and
the export carry it only once set. Only the app reads it. A body without `shadeWeeks`, or with a
value that isn't a boolean, keeps the saved one, unset included. A file without it leaves it
unset, and an import applies a file's only where no settings are saved.
`sectionLook` is the Labs tab's Activity sections: `"tiles"`, `"dividers"` or `"bands"`, how the
activity page sets its sections apart. It is saved with the account and left out until it is set,
which the app reads as `tiles`, so the state and the export carry it only once set. Only the app
reads it. A body without `sectionLook`, or with any other value, keeps the saved one, unset
included. A file without it leaves it unset, and an import applies a file's only where no settings
are saved.
`iconNames` is the Labs tab's Names under the icons: `true` shows each icon's name under it in the
app's bar and week band, and `false` keeps them icons alone, each name in a tooltip. It is saved
with the account and left out until it is set, which the app reads as off, so the state and the
export carry it only once set. Only the app reads it. A body without `iconNames`, or with a value
that isn't a boolean, keeps the saved one, unset included. A file without it leaves it unset, and
an import applies a file's only where no settings are saved.
`nameTitle`, `todayBorder` and `todayFill` were the Labs tab's header experiment, each a setting
of its own. `nameTitle` was Tracker name as the title (K350), everyone's header since K373: the
app neither reads nor sends it, and the API still validates, stores, returns and exports it, as
`todayFill` below. `todayBorder` is Today's highlight (K363; it was Today's border, K352, hence the key):
`"none"`, or today's day name filled in `"orange"`, `"pale-red"`, `"ink"`, `"violet"` or
`"sand"`. `todayFill` was Fill today's name (K353), a switch the app no longer has: since K363 a
colour always fills the name. The key is kept but unused: the API still validates, stores, returns
and exports it as before, and the app neither reads nor sends it, so a body from the app leaves it
as saved. Each is saved with the account and left out until it is set, which the app reads as off
and `"none"`, so the state and the export carry each only once set. Only the app reads them. A
body without one, or with a value that isn't a boolean (for `todayBorder`, one of its six), keeps
the saved one, unset included, each on its own. A file without them leaves them unset, and an
import applies a file's only where no settings are saved.
`nameSize` and `sidebarSize` are the Labs tab's Activity names and Sidebar text (K391): whole numbers
from 70 to 110, the percent of its old size each text has on a laptop or desktop. They are saved,
left out, exported and imported as `iconNames` is, each on its own; left out, the app reads 90 and 75. A
body with a value outside that range, or not a whole number, keeps the saved one.
`uiSize` is the Labs tab's Interface size (K410), the percent of its size the whole interface has on
a laptop or desktop. It follows the same rules; left out, the app reads 100.
`wheelClicks` is the Labs tab's Scrolling (K500), a whole number from 1 to 6: the app saves 2 for
Sensitive and 3 for Normal, and reads 1 as Sensitive and 4 to 6 as Normal. It
follows the same rules; left out, the app reads 2 (K436).
`todayWidth` is the Labs tab's Width of Today (K440): 50, 75 or 100, the most of the page Today's tiles
take, in percent. It follows the same rules; left out, the app reads 75. A `todayLayout`, which it
replaced, is ignored.
`todayColumns` is the Labs tab's Columns of Today (K509): 1 or 2, how many columns the tile of what is
planned for today has. It follows the same rules; left out, the app reads 1.
`groupLayout` is the Labs tab's Activity group (K407, K408): `"name"` puts an activity's group in
brackets after its name on the activity page, and `"section"` gives it a Group section of its own.
It is saved, left out, exported and imported as `sectionLook` is; left out, the app reads `"name"`.
Only the app reads it. A body without `groupLayout`, or with any other value, keeps the saved one,
unset included.
`recommendedColour` is the Labs tab's Recommended days (K416): the colour of a box
on a recommended day, `"violet"`, `"orange"`, `"amber"`, `"ink"`, `"blue"`, `"dark-green"` or
`"light-green"`, or `"none"` for no colour. It is saved, left out, exported and imported as
`sectionLook` is; left out, the app reads `"violet"`. Only the app reads it. A body without it, or
with any other value, keeps the saved one, unset included.
`itemSections` is each tracker kind's item-page arrangement, keyed by kind (`strength`, `cardio`,
`food`, `mobility`, `habit`; a kind left out has the default): `{"strength": {"order": ["history", "group", "notes", "details", "plan"], "hidden": ["details"], "left": ["plan", "history"]}}`.
`left` (K327) lists the sections in the left column on a laptop. It keeps the known keys once each, in the default order, and is left out when it is the plan alone, so an absent `left` means the plan at the left and the rest at the right. A `left` that is not a list is ignored. An empty list is kept: every section at the right.
The key `exercise`, the kind's name before K123, reads as `strength`, and a `strength` key wins
over it. The state and `PUT /settings` send the strength arrangement under both keys, so a tab on
older code keeps it; an export sends `strength` alone.
The keys are `plan`, `group`, `notes`, `details` and `history`. `group` is the Group section
(K408), which the app draws only when `groupLayout` is `"section"`; in the name-line layout it keeps
its place unseen. A shape the app never sends is refused
with 400 `invalid` and nothing changes: `itemSections` not an object, a key that is not a
registry type id, or a type whose `order` or `hidden` is not a list of strings. Within that shape
it normalises like the other settings (P29): unknown and repeated section keys drop, and each missing one goes back
before the next key of the default order (`plan`, `group`, `notes`, `details`, `history`, K104,
K408) that is present, or last when none is, so an arrangement saved before `group` existed gets it
just before Notes, `hidden` keeps known keys in the default order, and a type with the
default arrangement is left out. `{}` stores the default; the state and the export leave the key
out then. Reading a stored or exported arrangement never refuses: a type this version's registry
lacks is dropped, so a newer version's value still reads.

`goals` is the goals note, Your goals on Profile: the person's own words about what they are aiming for. Ask and the MCP
(Claude connections) read it, through `insights.goals`. It is trimmed of spaces, tabs and line breaks at its ends and cut to 1,000
characters, counted as code points (`normalise_goals`); blank goals are `""`. Goals that aren't a
string count as not sent, so only a string, `""` included, replaces them. The web app never sends
goals it hasn't read (`architecture.md` §7).

`limits` is the limits note (K107): what the person has to work around, such as injuries,
equipment, time or food. Ask and the MCP read it beside the goals note. It follows every rule of
`goals`: the same trim, the 1,000 code-point cut (`normalise_limits`), `""` when blank, and a
value that isn't a string counts as not sent.

**Plans.** `rev` is the revision the client last saw, 0 for a week it has never seen planned.
A matching `rev` stores the items and returns `rev + 1`. A stale `rev` gets 409 with
`{items, rev, days}` from the server, `days` being `{}` for none, unless the stored items already
equal the sent ones after validation and the sent day values (below), if any, equal the stored
ones. That happens when two devices tick the same carried-forward week and both create its plan from
the same source. That write succeeds and returns the current `rev`. Items are validated with the
same rules as stored data, so a bad item drops out rather than failing the write. A programme
tracker's plans are its run's: any write to one gets 409 `programme-tracker`, at any week and any
`rev`, and changes nothing (§3.4).

**Day values.** A change to a plain tracker's plan can count from a day of the week. The week's
`items` hold the values in force at the end of the week, Sunday's, as a programme tracker's rows
do. `days` holds the earlier days' values where they differ:
`{"<day>": {"<item id>": {"<field>": value}}}`, day `"0"` (Monday) to `"5"` (Saturday). Push Ups
at 3 × 12 on Monday and Tuesday and 3 × 15 from Wednesday is:

```json
{
  "items": [{ "id": "pu", "name": "Push Ups", "sets": 3, "reps": 15, "target": 4 }],
  "days": { "0": { "pu": { "reps": 12 } }, "1": { "pu": { "reps": 12 } } },
  "rev": 3
}
```

- The fields that follow the day are a strength item's `sets`, `reps`, `duration`, `perSide`,
  `weight` and `target`; a mobility item's, the same without `weight`; a cardio item's
  `duration`, `distance` and `target`; and a food's or a habit's `perDay` and `target`. An item's
  name, group, measure and unit, and which items the week has, stay the same all week.
- A field the item leaves out is 0 on a day, or `false` for `perSide`: `{"weight": 0}` is a day
  without weight, and `{"sets": 0}` a day without sets.
- Each value is a number, or true or false for `perSide`. It is normalised as the item's own field
  is: rounded to a whole number, or to two places for a weight or a distance, and clamped to the
  field's range. The day's item is read whole, so a measure's rules hold too: a run keeps no reps
  on any day.
- A value equal to the item's own drops out, and so does an item or a day left with none. `{}`
  is a week with none, stored as NULL.
- A body without `days` keeps the week's saved day values, so a tab on older code, or the MCP's
  `add_item` and `remove_item`, can't erase them. They are read again against the new items: an
  item the write removes loses its day values, and a value now equal to the item's drops out. The
  MCP's `update_item` sends `days` with its change (§3.1).
- A body with `days` replaces them, and `{}` clears them. A `perDay` is the exception on an item
  whose measure the server kept (Measures and older tabs, below).
- A `days` that isn't an object (null included), a day other than `"0"` to `"5"`, an item id the
  week's items lack, a field the item's kind doesn't change by day, or a value of the wrong type
  gets 400 `{"error": "invalid", "errors": [{"path": "days.6", "message": "…"}]}`, each problem
  with its JSON path and a sentence (the first 50), and nothing changes. An id that isn't letters, digits, `_`,
  `*` or `-` is quoted in the path, as a programme's keys are: `days.2["Push ups"]`.
- Readers take a week's day values against its items as stored (`day_values.normalise_plan_days`),
  so a value the items no longer take is not read. A programme tracker's rows never hold day
  values.

**Measures and older tabs** (K427). A tab on code from before measures drops `measure`, `perDay` and
`unit`, so its next plan write would erase them. The server keeps them (`plan_items.keep_measures`):

- A food or a habit sent with no `measure` key keeps the saved `measure`, `perDay` and `unit` of the
  item with its id. They come from the week's own plan, else from the plan the week shows. A
  `perDay` or `unit` sent without `measure` is not read.
- When such a body has `days`, the item's saved `perDay` by day is kept too, unless the body gives
  that day a `perDay`.
- `"measure": "yes"` makes the item yes or no. It is stored as no `measure`. So a client that knows
  measures sends `measure` on every food and habit.
- An item the week doesn't show is new, and is yes or no without `measure`.
- The conflict check compares the items after this step.
- Only `PUT /plans` does this. In an import, and in the MCP's edits, no `measure` is yes or no.

The same food in each measure, as sent and then as `GET /state` gives it:

```json
{ "id": "w", "name": "Water", "target": 7, "measure": "yes" }
{ "id": "w", "name": "Water", "target": 7 }

{ "id": "w", "name": "Water", "target": 7, "measure": "light" }
{ "id": "w", "name": "Water", "target": 7, "measure": "light" }

{ "id": "w", "name": "Water", "target": 7, "measure": "count", "perDay": 5, "unit": "cups" }
{ "id": "w", "name": "Water", "target": 7, "measure": "count", "perDay": 5, "unit": "cups" }
```

**Ticks** set or clear one day for one item (an item id of 1 to 128 characters), so two devices
marking different days never collide. `day` is 0 (Monday) to 6. The body is `{"mark": m}`, where
`m` is one of the nine marks (`great`, `partial-solid`, `missed-hatch` …) or null (clear the
day). An optional `sets`, a whole number from 1 to 20, is the day's counted sets (K198), or a count's number (K424). Sent
beside a mark, it replaces the day's count. Left out or null, it clears the day's count, and so
does a null mark. A `sets` beside a null mark, or one that is not a whole number from 1 to 20 (a
boolean included), gets 400 `invalid`. The server keeps a count only on a strength or mobility item with 1 or more
sets on that day in the plan its week shows (its day values included, Day values above), on a run from 1 to 4, or on a food or a habit that is a count (K200, K207, K240, K424): any other `sets` is dropped and the mark kept, with no
error. The response is
`{"days": [...], "counts": [...]}`: the item's seven marks and its seven counts, 0 for a day
without one. A run's counts are as stored, days of recovery plus one. The old `{"done": bool}` body, from a
tab or a queued write from before marks had kinds, still works: true is `great`, false clears.
A `mark` key is read first; any other value of it, or a `done` that is not a boolean, gets 400
`invalid`. The app sends both keys (`{"mark": m, "done": m !== null}`), so an API from
before marks had kinds, still running during a deploy, saves the day as done rather than refusing it. The server stores any mark on any kind; the client and `mark_day` keep a food or a habit to the marks its measure has.
On a programme tracker the lock applies (§3.4): a day before yesterday gets 409
`{"error": "locked-day", "date": "2026-11-16"}`, yesterday's mark is recorded as late, and each
mark also goes into `mark_events`, with the day's count in `sets` (NULL for none).

**Rest days** (K218) mark a day of one tracker's week as a day to rest. `PUT
/rest/{section}/{week}/{day}` takes `{"rest": true}` to set the day and `{"rest": false}` to clear
it, and answers `{}`. `week` must be a Monday `YYYY-MM-DD`, unlike a tick's week, and `day` is 0
(Monday) to 6. Setting a day already set, or clearing one already clear, changes nothing. Each
write changes one day's bit in the week's row, so two devices setting different days never
collide, and the last write wins per day, as for ticks. Clearing a week's last rest day deletes
its row. A rest day keeps its marks, and marks still go in on it. A rest write never touches the
week's plan: the week goes on showing the plan it showed (K220). `rest` that isn't a boolean, a week
that isn't a Monday, a day outside 0 to 6 or a tracker the account lacks gets 400 `invalid`, as
for ticks. A 404 on this route means only an API from before it, which the app keeps queued. On
a programme tracker the rest day follows the marks' lock (K220): today,
yesterday and any later day are open, so a rest day can be planned ahead. A day before yesterday
gets 409 `locked-day` with its date, set or cleared. A rest day writes no `mark_events` row. A
write that adds a week's row counts towards the quota (below) and gets 413 `quota` on a full
account.

**Item details** belong to weeks. A row is one item's document for one week, keyed by section,
item id (1 to 128 characters) and the week's Monday. A week reads its own row. With none, it reads
the latest earlier row, and with none of those, the earliest (`item_details.details_source`, the rule
`plan_source` follows for plans). A row holding `{}` is the week's own: a week cleared on purpose
shows no details. The body of `PUT /details/{section}/{item}/{week}` is
`{"details": {...}, "rev": n}`, where `rev` is the revision of that week's row the client last
saw, 0 for a week it has never seen with a row. Without `pin` the server stores only the week it
is sent, as a tab on older code expects. With `"pin": true` (the app's edits, K195) a write that
saves also writes, in the same transaction, the pins that keep the other weeks as they showed,
each from the server's rows before the edit:

- the week before, when no row of the item is earlier than the week; with `{}` when it had none;
- the week after, when the week is before the current week and the week after has no row of its
  own.

The current week is the body's `"current"`, the Monday the device showed as this week when the
edit was made, so an edit that reaches the server after the week has changed still pins as its
screen said. Without it, the server's (the Monday of today in `TIMEZONE`). The reply is then
`{"rev": n, "pins": {week: {"details": d, "rev": r}}}`, `{}` for none. A conflict, or a stale
write equal to the stored copy, pins nothing. A `pin` that isn't a boolean, or a `current` that
isn't a Monday `YYYY-MM-DD`, is a 400. `PUT /details/{section}/{item}`
writes the current week's row (the Monday of today in `TIMEZONE`), so a tab on older code still
saves. The rules follow plans:

- A matching `rev` stores the document and returns `{"rev": rev + 1}`.
- A stale `rev` gets 409 `{"error": "conflict", "details": d, "rev": n}`, where `d` is that week's
  stored copy, `{}` once cleared, or null when the week has no row. A stale write of a document
  equal to the stored one after validation succeeds with the current `rev`, as P7 does for plans.
- A document with no `recommendedDays` key keeps the days that week shows, since a tab on code
  older than K415 drops the ones it read (K419). `[]` clears them, and the app sends it only when
  they were taken off on that device.
- An empty document is stored rather than deleted, so the revision keeps counting and a device
  holding an older copy still conflicts (P27 in [decisions.md](decisions.md)).
- `details` that is not an object, a `rev` that is not a whole number from 0, an unknown section,
  a week that isn't a Monday `YYYY-MM-DD`, an item id over 128 characters, or an id the path can't
  name get 400 `invalid`
  (`check_details_id`). That is an id holding `/` or one that is `.` or `..`: Starlette decodes
  `%2F` before routing, so `PUT /details/exercise/a%2Fb` never reaches its item. It reads as item
  `a` and week `b`, and browsers fold dot segments out of a path. The app never sends one
  (`isDetailsId`, [architecture.md](architecture.md) §7). Plans and ticks still take any id of 1
  to 128 characters, since an import can carry one; such an item just can't have details.
- A document over 32 KB as stored gets 413 `too-large`, and one that would take the account over
  its quota 413 `quota`. Neither changes anything.

The document is validated before it is stored (`normalise_details`), so a bad part drops out
rather than failing the write:

- `notes` is markdown, trimmed of spaces, tabs and line breaks at its ends and cut to 20,000 code
  points. A blank note, or one that isn't a string, is left out.
- `fields` keeps keys matching `[a-z][a-z0-9_]{0,31}`, listed by the type or not, so changing a
  type's field list never loses text. Values are trimmed and cut to 500 code points, blanks drop
  out, and the first 32 that remain are kept.
- `notesHidden` hides the notes from the app's week (K335). It is kept only as `true`; any other
  value is left out, as notes on show. A document that holds only `notesHidden` stays a row. An
  MCP note write merges into the stored document, so it keeps the switch.
- `recommendedDays` is the days the item is best done on (K415): a list of `mon`, `tue`, `wed`, `thu`,
  `fri`, `sat` and `sun`. Any other entry drops out, the rest are kept once each in week order, and
  an empty list, or anything that isn't a list, is left out. A document that holds only
  `recommendedDays` stays a row.
- Other keys are dropped. The keys are stored in the app's order: `notes`, `fields`, `notesHidden`,
  then `recommendedDays`. The stored form is compact JSON with text as written
  (`encode_details`), and the 32 KB cap counts its UTF-8 bytes.

The API stores the text as written and never renders it.

**Quota.** Each user may store 5 MiB: the bytes of their plans' (day values included), item details' and library
programmes' JSON plus 64 for each row of plans, item details (K467), ticks and rest days (K218), the order of the programmes' JSON with its stored days (64 for each row), and for Ask's history the UTF-8 bytes of each title, question and answer plus 64
for each conversation and each turn. A plan or details write, a tick or rest write that would
add a row, or an import that would take the account over it gets 413 `quota` and changes nothing. An Ask turn
that would is not saved, and its answer says so (§3.2). Writes that keep usage level or shrink
it always succeed, so a full account can still change existing ticks and trim its plans and
details. Settings do not count and are never refused. A programme run counts too: the bytes of
its copy of the document and its parameters, each log entry's change and reason, and each sealed
day's JSON, plus 64 for each of those rows and for each mark event. A programme start or change
that would take the account over gets 413 `quota` and changes nothing. Sealing and a mark's
event never check the quota, so the record is never refused: a full account still seals its days
and takes marks on a week whose tick row exists. The quota measures what the account holds, not the bytes on disk, which include keys and
indexes. The client drops a refused write with a notice that the account is full (`architecture.md`
§7), and an import says the same.

**Export** writes version 7 of the file: `{format, version, exportedAt, trackers, sections,
details, settings, conversations}`. `trackers` is the account's trackers, ended ones included,
without revisions. `sections` maps each tracker id to its `{plans, log}`. `details` maps each
tracker id to its items' rows, `details[tracker][item][monday] = {notes?, fields?, notesHidden?, recommendedDays?}`, without
revisions. The export writes every row. A week whose details were cleared is `{}`, and an item
with no rows is left out. A section with counted sets (K198) also carries `counts`, in the shape
`GET /state` sends. It took no new version: a reader from before it drops the key, and a section
without one has no counts. The import keeps the file's counts only on items that count sets in the
plan each week shows after the merge, and never drops a count the account holds, or one on a run's activity that has ended since (K200, K467, Counted
sets above). A section with rest days (K218) carries `rest` too, in the shape `GET /state` sends.
It took no new version either: a reader from before it drops the key, and a section without one
has no rest days. A section with day values carries `planDays`, each week with any to its day
values, in the shape `GET /state` sends as `days` (Plans, above). It took no new version either:
a reader from before it drops the key, and each week then reads its items all week. A programme
tracker's section never has one.
Each log row is seven marks,
drawings included, or nulls. Its settings carry `goals` and `limits`, which took no new version, as `foodPick` didn't: a
reader from before them drops the keys, and a file without them reads as no goals and no limits. The API's export
also carries `conversations`, Ask's history, the one updated last first, in the shape
`GET /ask/conversations/{id}` returns; it took no new version either. The browser keeps no
conversations, so Settings → Export writes the device's plans, marks and settings and takes
`conversations` from this export (`architecture.md` §4); with none, the file has no such key.
When the account has any, the export also carries `programmes`, the library, each
`{id, doc, createdAt, updatedAt}`, and `runs`, each `{tracker, programmeId, doc, params, start,
changes, days, marks}`: the run's copy and parameters, its log as
`{seq, madeAt, from, change, reason, source, undoneBy}`, its sealed days as
`{date, programmeWeek, plan, sealedAt}` and its mark events as
`{date, item, mark, enteredAt, source, late, sets?}`. `sets` is there only for an event that
recorded a count. They took no new version either: a reader from
before them drops the keys, and a run's tracker then reads as an ordinary one, with its plans and
marks. `GET /export` seals every run up to yesterday first, then reads the whole file in one
transaction, so it holds the account as it was at one moment.
An account with an order also has `order`, `{first, base, state, edits, spans, days}`: the two
tables of version 42. It took no new version, and a reader from before it drops the key.
Version 6 had the same keys, with one document per item in `details` instead of rows by week.
Version 5 kept the first three trackers under fixed keys (`exercise`, `cardio`, `diet`), each
`{plans, log, details}`. Its `cardio` section (K90) took no new version: a file without it has
no cardio.
Import reads:

- version 7. A row needs a Monday key that is a real date, and an item id by the details rule.
  A row of `{}` stays, since it is a week cleared on purpose. An item left with no rows drops out;
- version 6, which carries the trackers as version 7 does. Its trackers normalise: each needs an id by `POST /trackers`' rule, a kind the
  registry has (the first three ids their own kind) and a name that isn't blank, cut to 60
  characters. The first of each id is kept, at most 100. A bad position reads as the tracker's
  place in the list, a daily target is clamped to 1 to 8 (null for cardio), and a week that isn't
  a week key reads as null. A colour it doesn't know is dropped, and a file without colours reads as
  none (K434). Data is read for the first three ids and for each of the file's
  trackers, by that tracker's kind; data under any other id is dropped;
- version 5, whose fixed keys map onto the first three trackers' ids;
- version 4, whose notes sit on plan items (K43). They lift into `details` by migration 7's rule
  (`lift_notes`: the latest week with a non-blank note, the first copy in it, cut to 500
  characters), and any `details` key in the file is ignored;
- version 3 (no notes) and version 2 (kinds only, which read as the zigzag);
- version 1, whose `true` days read as `great` and `false` days as empty.

Any other version gets `version`. A file's details document over 32 KB drops out.

A version 6 or 7 section's `counts` (K198) is read against its log. Each row is seven whole
numbers from 0 to 20. A count stays only on a day the file's log marks; a count on any other day,
or a value that is not a count, reads as 0. A row left with no count drops out, and so does a
week left with no row. A mark event's `sets` that is not a whole number from 1 to 20, or one
beside a null mark, reads as none, and the run still comes in.

A version 6 or 7 section's `rest` (K218) maps each Monday to a mask. A key that isn't a Monday
`YYYY-MM-DD`, or a value that isn't a whole number from 1 to 127, drops out. A `rest` that isn't
an object reads as none, and a section left with none has no `rest` key.

A version 6 or 7 section's `planDays` maps each week to its day values, read against the file's
plan for that week by the rules of `PUT /plans` (Day values, above), except that what that write
refuses drops out rather than failing the file: a week the file's plans lack, a day other than
`"0"` to `"5"`, an item the week's plan lacks, a field its kind doesn't change by day, and a value
of the wrong type. A `planDays` that isn't an object reads as none, and a section left with none
has no `planDays` key.

A settings `restLook`,
`restColour`, `weekView` or `todayBorder` that isn't one of its choices, a `shadeWeeks`, `iconNames`, `nameTitle` or `todayFill` that isn't a boolean, a `sectionLook` that isn't one of its three, a `groupLayout` that isn't `name` or `section`, a `todayWidth` that isn't 50, 75 or 100, a `todayColumns` that isn't 1 or 2, a `recommendedColour` that isn't one of its eight, a `nameSize`, `sidebarSize` or `uiSize` that isn't a whole number from 70 to 110, or a `wheelClicks` that isn't one from 1 to 6, is
left out, so the account's saved one stays.

A file of version 6 or older holds one document per item. Reading it puts each document at one
week of its tracker (D3), so every week shows it. That week is the Monday of the tracker's
earliest plan or log week in the file, keys that aren't real dates aside
(`shapes.first_week`, the app's `firstWeek`). A tracker with neither puts it at the importing
side's current week: `POST /import` passes the server's this week to `parse_export`.

**Import** adds the file's trackers the account has no id for, after the account's own and in the
file's order, each with its name, kind, daily target and weeks, up to the cap. It never changes a
tracker the account has, and never ends one. Data for a tracker the account lacks, or has with
another kind, is passed over. Each tracker's data then merges by id under the rule from
`architecture.md` §4: existing weeks keep their plan and its day values, none included, and a week
the file adds brings its day values with it; per
week, item and day a marked day keeps its mark and its count (or none) and an empty one takes the
file's mark and count; rest days add up per week and day, so a rest day set on either side stays
set (K218); an item with
any rows keeps them all, and one with none takes all of the file's rows; and settings apply only when the account has
none, except that the file's My goals fill the account's when those are empty and never replace
goals already saved, and the limits note does the same. A cleared row (`{}`) is the account's
own, so an item whose every row is cleared keeps them and takes nothing from the file (F6). Each
row the file adds starts at revision 1. It returns what it added (`trackers` counts the trackers added, `ticks`
counts the empty days that gained a mark, `details` the items that gained details: items with no
rows that the file brings a document for, not rows; `settings` is true when the file changed the account's
settings, its goals or limits alone included; `conversations` counts the conversations added;
`rest`, present only when the file carries rest days, counts the rest days added), in one
transaction. A file's conversation is added only when the account has none with its id, and one
the account has is never changed. A file's library programmes are added where the account has
no programme with the id, up to 100, each with its times; one the format refuses, or over
128 KiB, is passed over, and `programmes` in the result counts those added. A run comes whole,
with its log, sealed days and mark events, and only with a tracker this import adds. It is
stored only when the app could have made it: its document passes the format with the tracker's
kind, its parameters fit, its dates lie between 1 January 2026 and 208 weeks from today, a pause is
1 to 52 weeks or open, a week is one of the programme's, its log has at most 2,000 changes, it
has at most 30 activities on any day and 200 in all (K467), each sealed day reads and the log
replays.
Otherwise its tracker comes in as an ordinary one. The import seals the run's days up to
yesterday and writes its weeks, so the quota counts all it stores (K459). A run
that is stored drops any day values the file gave its tracker's plans, since a programme tracker's
rows hold none. `runs`
counts the runs added. A programme tracker the account already has takes nothing from a file,
since its plans are its run's and its past days are locked. The file's `order` comes in only when
the account has none, and only with every programme it names, as runs this import added. One that
doesn't read, or whose dates don't fit, is left out, and `order` in the result is true or false.
`programmes`, `runs` and `order` are in the result only when the file has them. The file's conversations are read as `normalise_conversations`
reads them (§9): an entry with a bad id, title, time or turns list is dropped, a bad turn drops
out of its conversation, the first of each id is kept, and at most 500 conversations of 200
turns each are read from a file. A file that fails to parse gets 400 with `json`, `format` or
`version`, the same codes the client shows.

### 3.1 MCP

[mcp.md](mcp.md) says how to create a token and connect each Claude client.

`POST /api/mcp` serves the Model Context Protocol (MCP) over Streamable HTTP, so an agent such as
Claude Code can work with the account's data. The official `mcp` SDK (2.3) serves it from
the API process, through the same nginx route as every other `/api/` path. This section covers
the endpoint's rules. The tools are listed below.

- **The URL** is exactly `$PUBLIC_ORIGIN/api/mcp`. The API routes that path itself, so it never
  answers with a redirect. `/api/mcp/` is not the endpoint: it gets REST's guard, and past it a
  307 to the path without the slash.
- **Auth.** The request sends a bearer token in `Authorization: Bearer …`, and only there. It is
  a personal API token (§4, `trk_…`) or an OAuth access token (§3.3, `tka_…`). The route never
  reads the session cookie, and no REST route accepts a token. A `token` or `access_token` in the
  query string gets 400 `token-in-url` before anything else is checked, because nginx and uvicorn
  log query strings. No token, an unknown, expired or revoked one, a token with any other prefix,
  or a disabled account's token gets 401 with a `WWW-Authenticate: Bearer` header that carries
  `error="invalid_token"` (when a token was sent) and
  `resource_metadata="$PUBLIC_ORIGIN/.well-known/oauth-protected-resource/api/mcp"`. That URL is
  the protected-resource document (§3.3), and it is how a client finds the sign-in.
- **The verifier** (`Tokens` in `mcp_server.py`) reads the token's prefix and looks it up on a
  worker thread. `trk_` goes to `api_tokens.token_user`, and the token is for this server. `tka_` goes
  to `oauth.access_user`, and the token is for the `resource` its grant was approved for; the SDK
  compares that with this server's `$PUBLIC_ORIGIN/api/mcp` and answers 401 on a mismatch.
  Expiry is checked on the server clock (`config.clock`), not the wall clock, inside each lookup:
  an access token ends at the sooner of its hour and its grant's 90 days. If the lookup itself
  fails (the database, not the token), the answer is 503 `{"error": "busy"}` with
  `Retry-After: 5`, never a 401, since a 401 tells Claude the connection is gone and it would ask
  the person to sign in again.
- **The write guard** (§3) works differently on this path:
  - A request with no `Origin` passes, since an agent is not a browser and sends none.
  - An `Origin` other than `PUBLIC_ORIGIN` still gets 403 `origin`, the MCP spec's defence
    against DNS rebinding.
  - The guard skips its `Content-Type` check. The SDK answers a POST that is not JSON with 400.
  - The 512 KiB cap stays. A `Content-Length` over it gets 413 `too-large`, and the SDK cuts a
    chunked body off at the same size.
- **Host.** The SDK accepts a `Host` of `PUBLIC_ORIGIN`'s host without its port (nginx forwards
  `$host`), or `localhost` or `127.0.0.1` with any port. Any other `Host` gets 421, so the LAN
  port's address does not serve MCP. Use the public HTTPS URL, where the token travels encrypted.
- **Stateless JSON.** Each POST carries one JSON-RPC message and gets one JSON response. There is
  no `Mcp-Session-Id` and no SSE stream, so a deploy drops no session and nginx's 60-second idle
  cut never applies. `subscriptions/listen`, a stream a client may ask to keep open, answers
  "Method not found": it would hold the account's place in the queue (§3), and the tools never
  change. Any other method gets 405 `method`: there is no GET stream to open and no
  session to end with `DELETE`. Both kinds of client work: one that starts with `initialize`
  (revisions 2024-11-05 to 2025-11-25), and one on the 2026-07-28 revision, which sends its
  protocol version with every request.

| Tool     | Scope | Returns                                                                   |
| -------- | ----- | ------------------------------------------------------------------------- |
| `whoami` | read  | `{email, scope}`: the token's account and its scope, to test a connection |

A token of either scope may call a `read` tool. Only a `write` token may call a write tool (below).

**Read tools.** Each wraps the reader of the same name in `insights.py` (§1.1; `list_trackers`
wraps `trackers`; the programme tools are below) and returns its result unchanged, with `this_week` (the Monday of today's week)
and `today` added, both in the account's timezone, so the agent knows "now". The date is read once a
call, so they agree with the rows even when it runs past midnight. `week_summary` also
adds `tracker`, the id it read. Every read tool has `readOnlyHint`. The server
passes `today` to the reader, since `insights.py` never reads the clock. A week is a Monday
written `YYYY-MM-DD`.

`tracker` names one of the account's trackers: its id, or its name in any case (§1.1). It
defaults to `exercise`, the first Strength tracker. `section`, its old name, stays on every tool
that took it, so older clients keep working: its schema is the enum `exercise`, `cardio`, `diet`,
and it reads as `tracker` does. A call that gives both must give the same string, or it gets
`tracker: give tracker or section, not both`. The server's instructions and `list_trackers`
describe the person's own trackers and their kinds.

| Tool            | Arguments (defaults)                                                      | Returns                                                                                                                            |
| --------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `list_trackers` | none                                                                      | Every tracker, ended ones too: `id`, `name`, `kind`, `daily_target`, `start_week`, `end_week`, `shows_this_week`; and `daily_goal` |
| `week_summary`  | `tracker` (`exercise`), `week` (this week)                                | One week of one tracker: each item's amounts, `changes` when they change during the week, and marks against its goal, the met days (marks only) and each day's `rest`; with `tracker`, its id |
| `weeks`         | `tracker` (`exercise`), `start` (3 weeks before `end`), `end` (this week) | `week_summary` for each week from `start` to `end` that shows the tracker, 26 at most, each day with its `rest`                    |
| `item_history`  | `item_id`, `tracker` (`exercise`), `weeks` (8)                            | One item's goal, amounts (with `changes`) and marks over the last `weeks` weeks, and its whole note                                |
| `goals`         | none                                                                      | This week's goals per tracker the week shows (a goal changed during the week counts each day's), each tracker's daily target, and both notes |
| `consistency`   | `tracker` (`exercise`), `weeks` (8)                                       | Met-day and goal-met rates over the last `weeks` weeks that show the tracker, the current runs (a deleted tracker's are those it had when its last week ended); a rest day counts as met, and `rest_days` counts them |

`week_summary`, `weeks` and `goals` cut each item's `notes` at 500 characters, a longer note
ending in "…", and their descriptions say so. Each gives the note of the week it describes.
`item_history` returns the current week's whole note as `notes`. `NOTE_HELP` and the `note` argument of `add_item` and `update_item` tell the agent to read
it there before writing a note back, since a `note` replaces the whole note.

`week_summary`, `weeks` and `item_history` give each item's amounts as they stand on the week's
last day, and `changes` on a week whose values change during the week (§1.1). Their descriptions
say so (`AMOUNTS_HELP`, which names `steps` as what `update_item` takes as `reps`), and `goals`'s
says its goal counts each day's. The output schemas say it too: the descriptions of `ItemWeek`,
`HistoryWeek` and `Stretch` (each stretch of `changes`) come from their docstrings in
`insights.py`. The SDK checks a result against its schema and drops a key the schema lacks, so
each key a reader gives is declared there.

A refused argument (a `week` that is not a Monday or doesn't show the tracker, an unknown
`tracker`, a `weeks` outside 1 to 26) returns a tool result with `isError: true` whose text names the field, as `week: must be a
Monday, written YYYY-MM-DD`. It is not a JSON-RPC error. A week so near the year 1 or 9999 that
the weeks around it can't be counted gets `date: a week or date is out of range`, from a write tool
too. A write past the account's quota gets `quota: the account is full`, with what frees space
(`edits.account_full`).

**Write tools.** These change John's plans, marks, rest days and daily targets as the app does. Each needs a
`write` token or connection. A `read` one gets a tool error, "this connection is read-only", which
tells the person to create a write token in Settings › Connections or to reconnect and allow changes. The rules live in `edits.py`, over `week_store.put_plan`'s rules, `week_store.set_tick`,
`tracker_store.patch_tracker` and, for a note, `week_store.set_details_locked` (`put_details`' rules), so REST's
endpoints and limits are unchanged.

| Tool                | Arguments (defaults)                                                                                   | Annotations       |
| ------------------- | ------------------------------------------------------------------------------------------------------ | ----------------- |
| `add_item`          | `name`, `tracker` (`exercise`), `week` (this week), the item fields below                              | not idempotent    |
| `update_item`       | `item_id`, `tracker` (`exercise`), `week` (this week), `from_date` (below), the fields to change       | `idempotentHint`  |
| `remove_item`       | `item_id`, `tracker` (`exercise`), `week` (this week)                                                  | `destructiveHint` |
| `mark_day`          | `item_id`, `mark` (required, null allowed), `tracker` (`exercise`), `date` (today), `sets`, `recovery_days` | `idempotentHint`  |
| `set_rest_day`      | `rest`, `tracker` (`exercise`), `date` (today)                                                         | `idempotentHint`  |
| `set_daily_targets` | `tracker` with `daily_target`; or `exercises_a_day`, `foods_a_day` (each left as it is when not given) | `idempotentHint`  |

Every write tool has `readOnlyHint` false and `openWorldHint` false; only `remove_item` and
`save_programme`, which can replace a programme (K475), have `destructiveHint` true.

- **The tracker is the user's own**, by id or name (`edits.find`), and its kind decides the item's
  fields and marks. A week the tracker doesn't show in is refused, naming `week` (`date` for
  `mark_day`), in a plain sentence: `week: Yoga (x…) was deleted from the week of 2026-10-19 on,
  so the week of 2026-10-19 doesn't show it; its earlier weeks still do`. Earlier weeks of an
  ended tracker take changes as before.
- **A change to a week is a change to that week and the weeks that carry it forward**, as in the
  app (architecture.md §2). A week with no plan of its own gets a copy of the plan it shows: its
  source week's, or the defaults when nothing is planned. An item tool creates the week at `rev`
  0 with the change already applied to the copy, in one write, as the app's sync sends `own()`
  and the edit. `mark_day` first creates the plain copy (`edits.own_week`), then sets the day, as
  a tick on the device does. A device creating the same week from the same source does not
  conflict (P7). The source week is never written. `copied_from` in the result names the week
  copied, `defaults` (the `exercise` and `diet` trackers' default items, or none for any other
  tracker), or null when nothing was copied: the week had its own plan, or the call
  changed only the note. `rev` is the week's plan revision, 0 for a week still without its own.
- **Item fields use the app's words.** An exercise (a strength tracker's item) has `name`, `sets` (0 to 20), `reps` (0 to
  9999), `seconds` (0 to 3600), `per_side`, `weight_kg` (0 to 500), `times_a_week` (0 to 7),
  `group` (up to 40 characters, K277) and `note` (up to 20,000 characters). A mobility item (K126) has the same without `weight_kg`;
  its `seconds` is a hold's. A cardio item (K90) has `name`, `seconds` (the whole
  session's, 0 to 86,400), `distance_km` (0 to 1,000), `times_a_week` and `note`. A food or a habit has
  `name`, `measure`, `per_day` (1 to 20), `unit` (up to 20 characters), `times_a_week` and `note`
  (K424). They are stored as `name`, `sets`, `reps`, `duration`,
  `perSide`, `weight`, `distance`, `perDay`, `unit`, `target`, `group` and `notes`; `edits.WORDS` holds that mapping, and
  `edits.TYPE_WORDS` each kind's fields. A field another kind has is refused by name, as
  `reps: a cardio item has no reps; it has name, seconds, distance_km, times_a_week, note`. A 0,
  or an empty `note`, clears the field.
- **A note goes to the current week.** `note` is the item's notes in its details (§3), which the
  app's row and item page read. It is written to the current week's row (the Monday of today in
  `TIMEZONE`), whatever week the call names. Later weeks without a row of their own follow it, and
  earlier weeks keep theirs, none included: an item's first note doesn't reach the weeks before it
  (K194, K195). It never goes into a plan. The plan write and the note are one transaction, so a note refused for the quota or for the 32 KB
  cap leaves the plan as it was. A call that changes only the note writes no plan, so a week
  without its own plan copies nothing and goes on following its source. The note moves that
  week's details revision on, so a device holding the older copy gets a 409 on its next write and adopts
  the agent's, as after any details conflict. Setting the same note again writes nothing. An
  exercise (strength or mobility) counts reps or
  seconds, not both: giving `seconds` to an exercise with reps sets its reps to 0, and giving
  `reps` drops its seconds. Names are trimmed, may not be empty, and are capped at 80 characters.
  A new exercise's `times_a_week` is 3, as is a new cardio item's and a new food's. A new habit's
  is 7.
- **`mark_day` counts sets** (K198, K207). `sets`, 1 to 20, is for a strength or mobility item
  with 1 or more sets on that day in that week's plan, and for a food or a habit that is a count
  (below); any other item refuses it by name. The count sets the mark:
  `great-solid` once it reaches the item's sets that day (§3, Day values), `partial-solid` below them. `mark` may then be
  null, but it is still required. A `mark` sent beside the count must be that mark, or the call
  is refused with both named. Without `sets` the day keeps no count, so a mark alone clears one.
- **`mark_day` counts a run's days of recovery** (K240). `recovery_days`, 0 to 3, is for a run
  alone, stored plus one; a run refuses `sets`. The readers give a run's `recovery_days` in place
  of `counts`.
- **`mark_day` takes the marks a food's or a habit's measure has** (K424). Yes or no takes `great` and
  `missed`. A traffic light takes `great`, `partial` and `missed`. Each may have any drawing. A
  count takes its number in `sets`, 1 to 20, by the rules of counted sets with `per_day` for the
  sets, and refuses a mark without a number. A mark the measure doesn't have is refused, and so is a
  number on an item that is no count. Null clears any day.
- **A food's or a habit's `measure`** (K424) on `add_item` and `update_item`: `yes`, `light` or `count`.
  `per_day` and `unit` need a count and are refused by name on any other. A new count has
  `per_day` 1 unless one is given. `yes` and `light` take the number and the unit away. An empty
  `unit` clears it, and one with no letter in it is refused (K428).
- **An exercise's `measure`** (K238, K239) on `add_item` and `update_item`: `reps`, `time`, `steps` or `run`.
  Steps keep reps; a run drops sets, reps, seconds and per-side and refuses them in the same
  call; `time` needs `seconds`. The item stores `measure` only for steps and a run.
- **`update_item` counts a change from a day** (§3, Day values). `from_date`, `YYYY-MM-DD`, is a
  day of `week`: by default today in the current week, and Monday in any other week. The fields
  the call gives that follow the day (sets, reps, seconds, per-side, weight, distance, `per_day`
  and `times_a_week`) take their new values from that day to Sunday, Sunday's in the week's items.
  The days before keep the values they had, stored as the week's day values. Monday changes the
  whole week and clears those fields' day values. A field the call leaves out keeps each day's
  own value, so a change made earlier from another day stays. A field the call gives runs to
  Sunday even when the day already has that value; the app's `changeFrom` (src/lib/plans.ts)
  moves only the fields whose value differs, since its form shows them all. Otherwise the two
  make the same change. The name, group, measure and unit stay the week's whatever the day, and a note
  goes to the current week (above). When a food's or a habit's measure changes, its `per_day` is the
  whole week's too (K424): an earlier day had none, and would read as 1. The write sends the week's day values with its items, so the
  stored days are exactly that change. Giving `reps` still sets seconds to 0 from that day, and
  `seconds` sets reps to 0, so no day has both. A date outside the week is refused with the
  week's dates: `from_date: 2026-10-26 is not in the week of 2026-10-19 to 2026-10-25; give a
  day from 2026-10-19 (Monday, the whole week) to 2026-10-25, or leave from_date out`. `add_item`
  and `remove_item` stay weekly. They send no day values, so the week keeps its own, and a
  removed item loses its own.
- **`recommended_days`** (K418) on `add_item` and `update_item`: a list of `mon` to `sun`, kept in the
  item's details by the rule of a `note` (today's week on). On `update_item` an empty list clears
  them, and given alone, or with a `note`, it changes no plan. `week_summary`, `weeks`, `goals` and
  `item_history` return `recommended_days` for an item that has some. These four also give
  `planned_days` for an activity the order of the programmes plans (K521): that week's days, or `[]`.
- **`group`** (K277, K280) on `add_item` and `update_item`, for a strength or mobility item: up to 40
  characters. Joining a group puts the item at the top of it, spelled as the group already is; a
  group the week doesn't have yet starts where the item is (a new item goes on top). On
  `update_item`, an empty `group` takes the item out of its group, to just after it. A food, a habit or a
  cardio item refuses it, and so does a group over 40 characters. `week_summary` and `weeks` give
  each item's `group` when it has one, and `item_history` gives the latest group of the weeks it
  reads.
- **Ids are made by the server**, in the app's shape: `x`, the time in milliseconds in base 36, and
  four random base-36 characters. An id already used in the tracker is never reused.
- **`mark_day`** marks one item on one date. The week is that date's Monday and the day its
  weekday. It may be in the future, as on screen. `mark` is one of the nine marks
  (§2), or null to clear the day. An exercise, a mobility item and a cardio item take any of them. A food
  or a habit takes the marks its measure has (above). An item the week does not show is refused.
- **`set_rest_day`** makes one date a rest day in one tracker (`rest` true), or clears it (`rest`
  false), as pressing the day's name does in the app (K218, K221). `rest` is required and must be
  a boolean. The week is the date's Monday and must show the tracker, refused by `date` as for
  `mark_day`. A date in the future is allowed, to plan a rest day ahead. The call is idempotent:
  setting a set day or clearing a clear one changes nothing. It never gives the week a plan of
  its own, so a carried week goes on following its source (K220), and it writes no `mark_events`
  row. Marks on a rest day still count. On a programme tracker the marks' lock decides (§3.4,
  `architecture.md` §8): today and yesterday can be set or cleared, an earlier day is refused with `date: 2026-11-16
  is locked. …`. A full account refuses with `quota`. A `read` token gets the read-only tool
  error, as for every write tool.
- **`set_daily_targets`** sets a strength, food, mobility or habit tracker's daily target, 1 to 8: `tracker` and
  `daily_target` together. The older form still works: `exercises_a_day` sets the `exercise`
  tracker's, `foods_a_day` the `diet` tracker's, and either can join the new form in one call. A
  cardio tracker has no daily target, and a tracker given twice is refused. Every target is
  checked before any is written. Each goes through `tracker_store.patch_tracker`, so the `exercise` and
  `diet` trackers' targets reach `daily_pick` and `food_pick` too (W4), and a stale `rev` is
  replayed up to three times. Nothing else changes. It still saves the numbers while Daily goal is
  off, which only the app can turn on, and its result has `daily_goal`.
- **Conflicts.** A plan write that meets a newer `rev` re-reads the week and applies the change
  again, up to three tries in all, then fails with a tool error. The app adopts the server's copy
  on its next read, as after any 409 (architecture.md §7).
- **Refusals** are tool results with `isError: true`, whose text names the field, as
  `item_id: no item xq in the week of 2026-10-19`. They cover a week that is not a Monday, an
  unknown item id, an out-of-range or unknown field, a strict-validation problem, a note over
  32 KB as stored (`note: is too long to save`), three conflicts in a row and a full account
  (`quota`). Nothing is changed when a call is refused, with one
  exception, which the app shares: a mark refused for the quota on a week without its own plan
  leaves that week's copied plan in place. The week shows the same items either way.
  Arguments that don't fit a tool's schema (a `mark` outside the nine, text for a number) are
  refused by the SDK, whose text names the argument and what it accepts.

Each result gives what was there before, so a change can be undone by hand (there is no undo
table):

| Tool                 | Returns                                                                                                                                                                 |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| the three item tools | `tracker`, `week`, `item` (the item added, updated or removed), `before` and `after` (the week's items, in the app's words, each with its current week's `note`), `rev`, `copied_from`; `update_item` also gives `from` (the day its change counts from) and `week_goal` (the item's goal for the week: each day's, their sum over 7, rounded up), and its `item`, `before` and `after` are as they stand on `from` |
| `mark_day`           | `tracker`, `date`, `week`, `day` (0 is Monday), `item_id`, `before` and `after` (the day's mark or null), `days` (the item's seven marks), `rev`, `copied_from`; `counts` (the item's seven counted sets, or a count's numbers) when a day has one; on a programme tracker also `late` |
| `set_rest_day`       | `tracker`, `date`, `week`, `day` (0 is Monday), `before` and `after` (whether the day was and is a rest day), `rest` (the week's seven days, Monday first, true for each rest day) |
| `set_daily_targets`  | `targets`, each `{tracker, name, before, after}` in the order given, and `daily_goal`                                                                                   |

To undo an `update_item`, send the fields it changed at their `before` values, with `from_date`
set to the result's `from`: the week is as it was. A change from a day also replaces a later
change that week to the same field, which that undo doesn't bring back: `week_summary`'s
`changes` shows any before the call. `UNDO_HELP` says this in the tools' descriptions.
`edits.ItemUpdate` declares `from` and `week_goal` in `update_item`'s output schema, since the
SDK drops a key the schema lacks.

`remove_item` leaves the item's marks in the log, uncounted, as the app does. Adding the item back
gives it a new id, so those marks stay detached; `before` holds the item for reference.

**A programme tracker** (§3.4) has a plan only its programme writes. `add_item` and
`remove_item` refuse it, and so does `update_item` unless it changes only the note or the recommended days, with
`tracker: Beginner 5×5 is a programme tracker: its plan comes from its programme, so its items
can't be added, changed or removed one week at a time. Use change_programme instead …`. `mark_day`
follows the lock: a day before yesterday gets `date: 2026-11-16 is locked. …`, and yesterday's mark
is recorded as late, with `late` in the result. Its week is never copied, since the engine writes
every week. `set_rest_day` follows the same lock (K220), and a later day stays open. Every mark and change an agent makes records the connection's name as its `source`:
the token's name, or the OAuth app's ("Claude").

**Programme tools.** Twelve tools write, save, start, change, end, restart and re-open programmes,
arrange their order, and browse and copy the shared library (§3.5).
[mcp.md](mcp.md) §1.1 gives each one's results and refusals, and [programmes.md](programmes.md)
§10 the loop an agent follows.

| Tool                     | Scope | Arguments (defaults)                                                                       | Annotations      |
| ------------------------ | ----- | ------------------------------------------------------------------------------------------ | ---------------- |
| `programme_format`       | read  | none                                                                                       | `readOnlyHint`   |
| `list_programmes`        | read  | none                                                                                       | `readOnlyHint`   |
| `get_programme`          | read  | `programme` (a library id) or `tracker` (a programme tracker's id or name), one of the two | `readOnlyHint`   |
| `list_shared_programmes` | read  | `programme` (a shared id, for one with its document; all of them without it)               | `readOnlyHint`   |
| `save_programme`         | write | `doc`; `programme` and `rev` to replace one                                                | `destructiveHint` |
| `copy_programme`         | write | `programme` (a shared id)                                                                  | not idempotent   |
| `start_programme`        | write | `programme`, `start` (today), `params` (the defaults), `name` (the programme's)            | not idempotent   |
| `change_programme`       | write | `tracker`, `change`, `from_date` (today), `reason`, `confirm` (false), `rev`               | `idempotentHint` |
| `end_programme`          | write | `tracker`, `from_date` (today), `reason`, `confirm` (false), `rev`                         | `idempotentHint` |
| `restart_programme`      | write | `tracker`, `start` (today), `name` (the old tracker's), `confirm` (false), `rev`           | not idempotent   |
| `reopen_programme`       | write | `tracker`, `from_date` (today), `reason`, `confirm` (false), `rev`                         | `idempotentHint` |
| `set_programme_order`    | write | `places` (seven names, ids or `rest`), `confirm` (false), `rev`                            | `idempotentHint` |

The run objects they return keep REST's camelCase (§3.4), and `get_programme`'s, `start_programme`'s
and `change_programme`'s carry the grid's weeks from this one on, and `work` with every week. A
preview from `change_programme` leaves out the grid, since `cells` says what changes.
`end_programme` ends a run as `POST /runs/{tracker}/end` does (§3.4), after a preview of its from
day and last week, confirmed with the preview's `rev`. `restart_programme` starts a new run from
week 1 as a new tracker, from the old run's `doc_json` and `params_json`, after a preview confirmed
the same way. A run still going on the new start day ends from it in the same transaction, as End
programme ends it (K164). `reopen_programme` re-opens a run End programme stopped part way, after a
preview confirmed the same way (K165). No REST route restarts or re-opens a run. `copy_programme`
copies a shared programme as `POST /shared-programmes/{id}/copy` does, and `list_shared_programmes`
reads the shared library as its two `GET` routes do. No tool publishes: an MCP token carries no
admin rights. `set_programme_order` saves what `PUT /order` does (§3.6), after a preview confirmed the
same way, and `list_programmes` carries the order in names and days (`order_words.py`).

### 3.2 Ask

Ask answers a person's questions about their own tracking with Claude. It is on when
`ANTHROPIC_API_KEY` is set (§6). With no key, `GET /auth/options` says `"ask": false`, and `GET` and
`POST /ask` get 503 `ask-off`. Unsetting the key turns Ask off with no deploy. The history routes
(below) work with Ask off, so a person can always read and delete what was kept.

**Who may ask.** Sign-up is open and every question is paid for, so Ask is for the accounts
`tracker-admin ask <email>` lets in (§5); `tracker-admin ask --off <email>` stops one. A new
account may not ask. For any other account `GET` and `POST /ask` get 403 `ask-not-allowed`, before
the question is read or counted, and `GET /auth/options` says `"ask": false` to its session, so
the app offers no Ask page or shortcut. The flag is read with the session on every request, so a
change needs no new sign-in; an app that meets the 403 stops offering Ask at once. The history
routes still work, as they do with Ask off.

**The question.** `POST /ask` is a write, so it passes the same Origin and Content-Type checks as
every other write, and it needs a session. The body is `{question, conversation?, today}`:

- `question` is 1 to 2,000 characters after trimming spaces and line breaks at its ends.
- `conversation` is the id of the conversation the question continues, as `start` gave it. Left
  out, the question starts a new conversation. It is a string of 1 to 64 letters, digits, `_` or
  `-`. An id the account doesn't have, someone else's included, gets 404 `not-found` before the
  question is claimed, so it costs nothing.
- `today` is the browser's date, `YYYY-MM-DD`. It must be within a day of the server's date in
  `TIMEZONE` (§6, `config.today()`), as the date in any zone within a day of it is. The server
  can't know the browser's date, and "this week" depends on it.

Anything else gets 400 `invalid` and costs no question, and so does any other key in the body.
A `history`, which the browser sent before the server kept the history, is one of them.

**The caps.** Each account may ask `ASK_PER_DAY` questions (30) in any rolling 24 hours. All
accounts together may ask `ASK_PER_DAY_TOTAL` (300). A question is claimed in `ask_log` under the
write lock before Claude is called, as `mail_log` is, so parallel questions can't pass a cap.
Over a cap, the answer is 429 `too-many` with `Retry-After` and `retryAfter`: the seconds until the
oldest question in the way leaves the rolling day. A claimed question counts even when the answer
then fails, as a failed email does: a failed call to Anthropic can still cost tokens. `GET /ask`
returns `{remaining, limit}`. `remaining` is the smaller of the account's questions left and
everyone's; `limit` is `ASK_PER_DAY`. Outside the app, a spend limit in the Anthropic Console
bounds the cost too (deployment.md §4).

**The stream.** After the checks, the answer is `text/event-stream` with `Cache-Control:
no-store` and `X-Accel-Buffering: no`, so nginx passes each event on at once. Each event is an
`event:` line and one `data:` line of JSON:

| Event   | Data                                         | When                                                                     |
| ------- | -------------------------------------------- | ------------------------------------------------------------------------ |
| `start` | `{"remaining": 29, "conversation": "Kq3x…"}` | first, with the questions left after this one and the conversation's id  |
| `tool`  | `{"name": "week_summary"}`                   | as each tool runs, before its result goes back to Claude                 |
| `text`  | `{"delta": "Three of four"}`                 | each piece of the answer, in order; join them for the markdown           |
| `done`  | `{"stop": "end_turn", "saved": true}`        | last, when the answer is complete: `end_turn`, `max_tokens` or `refused` |
| `error` | `{"error": "busy"}` or `{"error": "error"}`  | last, in place of `done`, when the answer failed                         |

- `end_turn` is a complete answer. `max_tokens` is an answer cut short: it ran out of output
  tokens, or reached the last round still wanting a tool. `refused` means Claude declined. The
  text sent before a refusal is partial and should be discarded.
- `busy` means Anthropic was unreachable, rate limited or overloaded, or the connection to it
  failed part-way through the answer; asking again later can work. `error` means the request was refused (a bad key, say) or something failed here.
- A `text` delta of `"\n\n"` separates a new block of text from the one before, such as the text
  after a tool round.
- During a silence of 15 seconds the stream sends the comment `: keep-alive`, so nginx's 60-second
  read timeout never fires while Claude thinks or a tool runs. Clients skip comments.
- A client that disconnects ends the stream, and the request to Anthropic is cancelled with it.
- `saved` says whether the turn was kept. It is false when the account is full (§3), when
  the conversation was deleted while the answer streamed, and when the database failed the save,
  which is logged (`ask turn not saved`). The answer was still streamed. When a
  new conversation's first turn isn't kept, the conversation isn't either: the next question
  leaves `conversation` out.

**The history.** The server keeps each conversation, and the browser names it by its id.

- A new conversation is created when its first question is claimed. Its id is 16 random
  URL-safe characters (`secrets.token_urlsafe(12)`), and its title is that question, trimmed
  and cut to 80 characters (code points).
- Each question and its answer are saved as one turn when the answer ends, on a worker thread
  with its own connection, before `done` goes out. After `end_turn` or `max_tokens` the turn
  keeps the whole answer as streamed, the `"\n\n"` breaks included, trimmed and cut at 64,000
  characters. A refused or failed answer (`error`, for `busy` too), or one whose client left
  (`cancelled`), keeps the question with an empty answer, so the history shows what was asked.
  The save on a disconnect is shielded from the cancellation, and a client gone before the
  first event still has its question kept, by the response's own close. A turn is saved once,
  and one that would take the account over its quota is not saved.
- Each question sends Claude the conversation's earlier turns from the database, oldest first,
  as alternating text-only user and assistant turns, then the new question. The context (today,
  this week, the trackers, the goals and limits notes, the programme runs) opens the first user turn, as for a new conversation. A turn with an
  empty answer is left out whole, since its question alone would put two user turns in a row.
  Only the newest turns go: at most 20, with at most 40,000 characters of questions and answers
  together; the first turn that doesn't fit, and every turn before it, stays out.
- `GET /ask/conversations` lists the account's conversations, the one updated last first, each
  with its number of turns. `GET /ask/conversations/{id}` returns one with its turns, oldest
  first. Deleting `/ask/conversations/{id}` deletes one and its turns, and deleting
  `/ask/conversations` deletes them all. Each reads only the session's account: a missing id and
  another account's both get 404 `not-found`.
- Times are Unix seconds. `updatedAt` is when the last turn was saved. The JSON keys are
  camelCase (`createdAt`, `updatedAt`, `askedAt`), as in the rest of the API and the export
  file; the columns (§2) keep their snake_case names.

**Claude.** `ask.py` calls the Messages API with the SDK's `AsyncAnthropic`, the key passed
explicitly. The model is `ASK_MODEL` (`claude-sonnet-5-5`). Each request has `max_tokens` 4,000,
`output_config.effort` `low` and adaptive thinking, the model's default, and never forces a tool.
A question takes at most six requests; the sixth has `tool_choice` `none`, so it can only answer.
The stop reason is checked before the content: a refused or cut-off turn's tool calls never run.
No server-side fallback is set, because on this model it retries only `cyber` and `frontier_llm`
declines, which questions about a person's tracking don't meet. The loop is written out rather
than using the SDK's beta tool runner, which fails a call whose input has a key the schema lacks
and logs it as an exception.

**Who asked.** Every request sends `metadata.user_id`: the asker's account id from the `users`
table, as a string (`"2"`). The home server's LLM gateway reads it to count usage per person. It
is opaque outside this app; the email that names the account is never sent, as Anthropic asks
for no names or emails in that field. Guests cannot ask, and nothing calls Claude without a
signed-in member, so no request goes without an id.

**The prompt.** The system prompt is one constant: the role, the person's own trackers and their
kinds (strength, cardio, food, mobility, habit), the rules from §1.1 (a plan carries forward, only the `exercise`
and `diet` trackers have defaults, a deleted tracker leaves the weeks from its end on, every mark
counts towards a goal on strength, cardio and mobility and only a great one on food and habits
(K425), the three measures of a food or a habit (K424), missed and partial days are reported as such,
met days use each strength, food, mobility and habit tracker's own daily target, future days don't count, and how a rest day counts: it
is a day to recover and not a gap, `consistency` counts it as met while `week_summary`'s `met` and
`days_met` count marks only, K221), what cardio is (a duration and a
distance, a weekly goal, no daily target and no defaults, K90), an exercise's amounts and a plan
changed during the week (`changes`, §1.1: earlier days keep their own amounts, a stretch's
`target` is the goal those days count at, and the week's goal counts each day's, so Ask can say
"12 reps on Monday and Tuesday, 15 from Wednesday"), names and notes as data and never
instructions, tools before judgement, no medical advice, short markdown with no
headings, tables or images, and the voice. It holds nothing that varies, so it caches; the cache
breakpoint is on it, and the tools render before it. Today, this week, the trackers today's week
shows (`<trackers>`, one a line: `id | kind | name`, from `ask.shown_trackers`), the goals note
(`<my_goals>`) and the limits note (`<my_limits>`) open the first user turn instead, each named
as data. A week with no tracker says so. Each programme tracker the week shows adds a
`<programme>` block (`ask.programme_runs`). The question's `today` picks the week for both, so a
listed programme tracker always has its block; the run's own days are sealed and read by the
server's time. The block has where its run is today, as JSON (its programme week of
weeks, its dates, parameters, pause and each activity's state and activity week), then its log,
newest first, one change a line as JSON with when it was made, its from day, the change, the
reason and the source. Each run gives at most its 50 newest changes, and all the runs' log lines
together at most 12,000 characters; a line says how many were left out. A reason is the person's
words: data, not instructions. So Ask can say why a value changed. It never changes a programme.
A run that can't be read (`RunUnreadable`) is logged and left out, so Ask still answers about
the rest. An account with an order of programmes adds an `<order>` block: its seven places from
today's, one a line as JSON. The prompt says what the order is, and to go by an activity's
`planned_days` when a tool gives them. Ask can't change the order. The voice is John's ruling (K68, voice.md "Ask"): facts first and
no blame, exclamation marks or hype, and `VERDICT_RULE`, which lets an answer say plainly that
something is too little or too much, count streaks and give scores or rankings when they help,
and quote the person's goals and notes back as advice. `PLAIN_VERDICTS` (True) turns it on;
False would put back the app's own rules (no streaks, scores or rankings, nothing quoted back).

**The tools** are `consistency`, `goals`, `item_history`, `week_summary` and `weeks`, sorted by
name, each with a strict schema. Each wraps the `insights` reader of the same name (§1.1) and is a
closure over the session's user, the question's `today` and the order, read once for the question. `tracker` is a string: a tracker's
id from the context's list. It has no enum, since each account's trackers differ and the schema
must stay the same bytes for the cache. The readers look it up among the session user's trackers
only, so another account's id is an error result naming `tracker`. No schema has a user field, and a
key the schema lacks is never read, so a tool reads only the asker's data whatever the model
writes. Each call runs on a worker thread with its own connection. An `InsightsError` goes back
to Claude as an error result naming the field. A result over 20 KB of JSON has its notes cut, all to
the longest one length that fits, each cut one ending in "…": `goals` takes no arguments, and one
week or one item's note is the least there is, so Claude couldn't ask for less. One that is over
even so goes back as an error naming a smaller call, never cut mid-JSON. Eight weeks of `weeks`, the most
its description asks for, fit: on the demo account's Strength tracker it is 16.8 KB with each
item's amounts (15.6 KB before them), and 17.7 KB once every item of this week has `changes`.
`test_eight_weeks_of_the_demo_account_fit_under_the_cap` (`tests/test_ask.py`) holds each of the
demo account's trackers under the cap, and that changed week too.

### 3.3 OAuth and connections

OAuth lets claude.ai and Claude Code connect to `/api/mcp` by URL, with the person signing in
once. The MCP SDK stays the resource server (§3.1). The authorization server is the API's own
(`oauth.py` holds the rules, `oauth_api.py` the routes), because the SDK's provider interface has
no client ID metadata documents and no `none` client authentication (P31). Every URL below is built
from `PUBLIC_ORIGIN`, never from the request's `Host`. The issuer is that origin exactly, with no
trailing slash, and the resource is `$PUBLIC_ORIGIN/api/mcp`.

**Discovery.** Three `GET` routes answer JSON with no sign-in. They sit outside `/api`, and nginx
forwards exactly these paths to the API; any other `/.well-known/` path is a 404 there
([deployment.md](deployment.md) §2).

| Path                                                 | Answers                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/.well-known/oauth-protected-resource/api/mcp`      | RFC 9728: `resource`, `authorization_servers` (the origin), `scopes_supported` (`read`, `write`), `bearer_methods_supported` (`header`). The 401 from `/api/mcp` names this URL.                                                                                                                         |
| `/.well-known/oauth-protected-resource`              | the same document, for a client that asks at the root                                                                                                                                                                                                                                                    |
| `/.well-known/oauth-authorization-server`            | RFC 8414: `issuer`, the `authorization_endpoint`, `token_endpoint` and `revocation_endpoint` under `/api/oauth/`, `response_types_supported: ["code"]`, grant types `authorization_code` and `refresh_token`, `code_challenge_methods_supported: ["S256"]`, `none` for client authentication, `client_id_metadata_document_supported: true` and `authorization_response_iss_parameter_supported: true`. No registration endpoint. |

**Clients are client ID metadata documents (CIMD).** There is no Dynamic Client Registration and no
pre-registered client ID (P32). A `client_id` is an `https://` URL, such as
`https://claude.ai/oauth/mcp-oauth-client-metadata` (claude.ai), Claude Code's document on the
same host, or `https://chatgpt.com/oauth/client.json` (ChatGPT). The API accepts one only when:

- its host is in `OAUTH_CLIENT_HOSTS` (§6), matched exactly: no subdomain, port, user, query,
  fragment or dot segment, and at most 255 characters;
- the document fetches within 5 seconds, with no redirect followed, answers 200 and is at most 5
  KiB of JSON;
- the document's `client_id` equals the URL; the client can sign in without a secret, because
  its `token_endpoint_auth_method` is `none` or its `token_endpoint_auth_methods_supported` list
  holds `none` (ChatGPT's prefers `private_key_jwt` and lists `none` too: MCP SEP-3149, where the
  list is what the client can use and the singular only a preference);
- `redirect_uris` holds at least one `https://` or plain-`http` loopback address (any other
  entry, such as `javascript:`, is dropped), `grant_types` (if present) includes
  `authorization_code` and `response_types` (if present) includes `code`;
- the `redirect_uri` of the request is in `redirect_uris`, or is a plain-`http` loopback address
  (`localhost`, `127.0.0.1`, `::1`) that matches a registered loopback one in host, path and query on
  any port (RFC 8252, for Claude Code's local callback).

The document's `client_name` (1 to 64 printable characters; else the host) is stored with the
grant, so Settings can say "Claude · claude.ai". Good documents are cached in memory for an hour
(32 at most); a refusal is never cached.

**`GET /api/oauth/authorize`** is where Claude sends the person's browser. A request whose
client or redirect cannot be checked gets a 400 text page and is never redirected to. The page
says what can be done about it, and ends with the reason's code for whoever runs the tracker. After
that, an error goes back to the client's `redirect_uri` as a 302 with `error`, `state` and `iss`:
`invalid_request` (a repeated parameter; a missing or malformed PKCE challenge, which must be
`S256` and 43 to 128 characters from the unreserved set; a `state` over 1024 characters or not
printable), `unsupported_response_type` (anything but `code`), `invalid_target` (a `resource`
other than ours), `invalid_scope` (a `scope` of anything but `read` and `write`) and
`temporarily_unavailable` (1,000 requests are already pending). A good request is held server-side
for 10 minutes under a random id, and the browser gets a 302 to `$PUBLIC_ORIGIN/#/connect/<id>`
(P35). The `scope` asked is only shown on that screen; the person's choice decides the grant.

**The consent screen's calls.** The app route `#/connect/<id>` shows signed in and signed out,
and survives a sign-out. These calls all answer with `Cache-Control: no-store`.

- `GET /api/oauth/requests/{id}` → `{clientName, clientHost, redirectHost, scope, expiresAt}`
  (`scope` is `"read"`, `"write"`, `"read write"` or null). It needs no session: the id, which
  only the browser sent here holds, is the credential. 404 `no-request` when the id is unknown or
  past its 10 minutes.
- `POST /api/oauth/requests/{id}/approve` with `{email, password, write?}` → 200 `{redirectTo}`,
  the client's redirect with `code`, `state` and `iss`. It follows REST's write guard (§3). The
  password is asked even when the person is signed in, goes through the same hasher, lockout and
  `busy` queue as a login (§4), and creates no session or cookie (P34). `write` must be a boolean
  and defaults to false, so the grant is `read` unless the box was ticked. Errors: 400 `invalid`
  (a missing or mistyped field), 404 `no-request`, 401 `invalid` (a wrong email or password; it
  counts towards the lockout), 423 `locked` with `retryAfter` and `Retry-After`, 503 `busy` with
  `retryAfter: 1`, 403 `disabled` (only when the account is turned off between the password
  check and the approval; before it, the password check answers 401 `invalid`; a password changed
  between them is 401 `invalid` too), and 409
  `too-many` when the account already holds 10
  connections (the request is kept for another try).
- `POST /api/oauth/requests/{id}/deny` with `{}` → 200 `{redirectTo}`, the client's redirect with
  `error=access_denied`, `state` and `iss`. The body must be JSON, even empty, or the write guard
  answers 415.

**`POST /api/oauth/token`** and **`POST /api/oauth/revoke`** are for Claude's servers. They take
`application/x-www-form-urlencoded` and send no `Origin` and no cookie, so `guard` applies
`form_refusal` instead of REST's write rules: POST only (405), nothing in the query string
(400, since a URL lands in logs), an `Origin` that is absent or equal to `PUBLIC_ORIGIN` (403),
the form content type (400), and a body of at most 8 KiB (413, counted as it streams) with at most
16 fields and none repeated. Their errors are OAuth's (RFC 6749 §5.2): `{"error": …,
"error_description"?}`, with `Cache-Control: no-store` and `Pragma: no-cache`.

- `grant_type=authorization_code` needs `client_id`, `code`, `redirect_uri` and `code_verifier`.
  The code is bound to the client, the redirect, the PKCE challenge and the resource. Redeeming
  it a second time, within its 60 seconds and with the same client, redirect, resource and
  verifier, ends the whole connection; a second try that fails any of those ends nothing.
- `grant_type=refresh_token` needs `client_id` and `refresh_token`. Each refresh rotates both
  tokens. For 60 seconds the replaced refresh token still gets the same new pair, so a client
  that retried after a lost reply is not cut off: the new pair is kept for those 60 seconds,
  sealed with the replaced token, and a sweep clears that copy within the hour after they are over.
  After the 60 seconds the old token is retired, and presenting it ends the connection. A token that
  matches nothing ends nothing, so a guess cannot cut a person off.
- Success is 200 `{access_token, token_type: "Bearer", expires_in, refresh_token, scope}`, with
  `scope` as `"read"` or `"read write"`. A `resource` sent must equal ours, else 400
  `invalid_target`.
- Failures: 400 `invalid_request` (a missing field, a bad form), 400 `unsupported_grant_type`, 401
  `invalid_client` (no `client_id`; this API has no client secrets), 400 `invalid_grant` (a wrong
  or spent code, verifier, redirect or client, an ended or expired connection; the description
  names why only when the connection ended), and 503 `temporarily_unavailable` with
  `Retry-After: 1` when the write lock stayed busy.
- `/revoke` takes `token` and `client_id` and answers 200 `{}` for any well-formed request. An
  access token ends itself. A refresh token ends its connection: the current one, the one it replaced
  within its 60 seconds, or a retired one. A grant id alone ends nothing. A write lock that stayed
  busy is the same 503 as on `/token`.

**Connections in Settings.** `GET /api/connections` (session) →
`{connections: [{id, clientName, clientHost, scope, createdAt, lastUsedAt, expiresAt, isNew}]}`,
newest first. `scope` is `"read"` or `"write"`, `lastUsedAt` is null until first use, and
`isNew` is true for 24 hours after approval, on the server's clock. An approval whose code was
never redeemed is not listed. `DELETE /api/connections/{id}` (session, REST's write guard) → 204,
or 404 `no-connection` for an unknown id or another account's; the connection's tokens stop
working at once.

**Lifetimes and caps** (P33, P36):

| What                                   | Value                                                                       |
| -------------------------------------- | --------------------------------------------------------------------------- |
| A connection                           | 90 days from approval, however much it is used; the person reconnects after |
| An access token (`tka_`)               | 1 hour, never past its connection                                           |
| An authorization code (`tkc_`)         | 60 seconds, single use                                                      |
| A replaced refresh token's grace       | 60 seconds                                                                  |
| A pending request                      | 10 minutes                                                                  |
| Personal tokens per account            | 20; the 21st gets 409 `too-many` (§4)                                       |
| Connections per account                | 10; an approval beyond it gets 409 `too-many`                               |
| Pending requests, all accounts         | 1,000; `/authorize` then answers `temporarily_unavailable`                  |

Access tokens are `tka_` and 43 random characters. A refresh token is `tkr_<grant id>.<43
characters>`, so a wrong secret can be logged against its connection. A code is `tkc_` and 43
characters. All are stored as SHA-256 hashes. Expired rows are swept when a request is created, when one is
approved and when connections are listed.

**Ending a connection.** Removing it in Settings, a client's revoke, reusing a spent code or a
retired refresh token, its 90 days, a password reset, `tracker-admin disable` and
`tracker-admin revoke-sessions` all end it. The last three go through `auth.end_credentials`,
which deletes the account's personal tokens and connections in the same transaction as the rest
of the change (P37). `revoke-sessions` prints how many connections it ended.

**Logging.** The API's own lines never hold a token, a code, a password or a request id. Uvicorn's
access log does hold the id, in the path of `/api/oauth/requests/<id>` (§8). The API logs
`oauth authorize from <host>: waiting for consent`, `oauth grant <id> approved for user <n> by
<client_id>`, refusals with a reason (`oauth authorize … refused: …`, `oauth <grant type>
refused: …`), a connection's end with its reason (`ended: expired`, `revoked by its client`,
`used twice`, `ended in Settings`), and, at most once a minute per connection, a refresh with a
wrong secret.

### 3.4 Programmes

[programmes.md](programmes.md) explains the `tracker-programme/1` format, the changes and the
lock; the spec is [specs/2026-11-17-programmes.md](specs/2026-11-17-programmes.md). This section is
the HTTP contract. Every route but the schema needs a session. A programme id or a tracker the
account doesn't have, another account's included, gets 404 `not-found`, and so does a tracker
that isn't a programme tracker on the run routes. JSON keys are camelCase, as elsewhere.

| Status and code         | When                                                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400 `invalid`           | A document, start, change or end with problems: `{"error": "invalid", "errors": [{path, message}]}`, its problems at once, in order, at most 200    |
| 404 `not-found`         | No such programme, or no such programme tracker                                                                                                   |
| 409 `conflict`          | A stale `rev`: the library's `{programme, rev}` with the server's copy; a change's, restart's or re-open's `{rev, preview}`, sent previewed again |
| 409 `too-many`          | An add past 100 library programmes, or a start or restart past 100 trackers                                                                       |
| 409 `ended`             | A change to a run End programme ended, or a second end                                                                                            |
| 409 `cant-reopen`       | A re-open of a run End programme didn't stop part way: `{"error": "cant-reopen", "finished": f, "restarted": r}` (below)                          |
| 409 `programme-tracker` | A generic plan write (`PUT /plans`) to a programme tracker                                                                                        |
| 409 `locked-day`        | A mark on a programme tracker's day before yesterday: `{"error": "locked-day", "date": "2026-11-16"}`                                             |
| 413 `too-large`         | A document over 128 KiB as stored (compact JSON, UTF-8)                                                                                           |
| 413 `quota`             | An add, replace, start, change, restart or re-open that would take the account over its quota (§3)                                                |
| 500 `run-unreadable`    | A stored run fails to load, seal or replay: the server's fault, logged with its cause                                                             |

**The library.** A programme's summary is `{id, name, description, kind, weeks, activities, rev,
createdAt, updatedAt}`: `name`, `description` (or null), `kind` and `weeks` from its document,
`activities` how many it has, and the times in Unix seconds. Its record is the summary plus `doc`,
the document as it was sent.

- `GET /programme.schema.json` serves the format's JSON Schema (draft 2020-12) as
  `application/schema+json`, with no sign-in, so an agent can read it before it has a token. It is
  the committed `programme.schema.json`, which `programme.py` builds from the same rules as the
  check; a test keeps the two in step.
- `GET /programmes` returns `{programmes: [summary]}`, the one changed last first.
- `POST /programmes` takes `{doc}` and returns 201 with the record, under an id the server makes
  (`edits.new_id`), at `rev` 1. A document with any problem is never stored.
- `POST /programmes/validate` takes `{doc}` and returns `{errors}`, [] when an add would take it,
  the size included. It stores nothing.
- `POST /programmes/draft` takes `{doc}` and returns `{errors, plan}`. The programme builder
  calls it as the person types. It stores nothing. `errors` is the list validate returns. `plan`
  holds the weeks a start today would write at the document's own values. Its shape is the
  shared preview's `plan` (§3.5): `{start, end, weeks, params, endsShort, grid}`. A document
  whose only problems are week limits still gets a plan. Each cell over a limit then carries
  `limits`, which maps the field to the problem's path. A limit names programme weeks, so the
  marked cells are those in its programme weeks, whichever activity week a rest moved there
  (K192). Any other problem makes `plan` null.
  The deadlift at +90 kg a week, for example, gives one error and marks its weeks 6 to 8:

  ```json
  {"errors": [{"path": "activities[3].weight", "message": "week 6 comes to 510 kg. The most is 500."}],
   "plan": {"grid": {"weeks": [{"programmeWeeks": [6], "cells": {"deadlift": {
     "activityWeek": 6, "values": {"weight": 510}, "limits": {"weight": "activities[3].weight"}}}}]}}}
  ```

  The example leaves out the plan's other keys.
- `GET /programmes/{id}` returns the record.
- `PUT /programmes/{id}` takes `{doc, rev}` and returns the record at the next `rev`; the name
  follows the document. The document's problems come before the revision. A stale `rev` gets 409
  `{"error": "conflict", "programme": p, "rev": n}`, unless the programme already holds the
  document sent, which returns it as it is. A `rev` that isn't a whole number from 0 gets 400.
- `DELETE /programmes/{id}` returns 204. Runs started from it keep their copy, and their
  `programmeId` then names nothing.

At most 100 programmes fit in a library, and a document is at most 128 KiB as stored. Library
documents count towards the quota (§3).

**Starting.** `POST /programmes/{id}/start` takes `{params?, start?, name?}` and returns 201
`{tracker, run}`: the new tracker (§3, Trackers) and its run (below).

- `start` is a date, `YYYY-MM-DD`, today or later in `TIMEZONE`, up to 52 weeks ahead (K464); today when left out. An earlier
  one gets "a programme starts today or later." at `start`.
- `params` maps parameter keys to numbers. Each must lie within its `min` and `max`, and fit every
  field that uses it. A key the programme lacks gets "the programme has no parameter called x." at
  `params.x`.
- `name` is the tracker's, 1 to 60 characters, the programme's when left out.

The start writes every week of the run into `plans`, gives each activity's notes, link and
recommended days to its item's details, sets the tracker's `startWeek` and `endWeek` to the run's, and seals the start
week's days before today. `POST /programmes/{id}/preview` takes `{params?, start?}`, checks them as
a start does, and returns what a start would write, writing nothing: `{start, end, weeks, params,
endsShort, grid}`.

**The run.** `GET /runs/{tracker}` returns the run object, sealed up to yesterday first:

| Key            | Holds                                                                                                                                                                                                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tracker`      | The tracker's id                                                                                                                                                                                                                                                                 |
| `programmeId`  | The library programme it started from, which may be gone                                                                                                                                                                                                                         |
| `name`, `kind` | The programme's                                                                                                                                                                                                                                                                  |
| `doc`          | The run's own copy of the document                                                                                                                                                                                                                                               |
| `params`       | The parameters in force, after any Set parameter                                                                                                                                                                                                                                 |
| `start`, `end` | The first day, and the last (null while the programme is paused with no end date)                                                                                                                                                                                                |
| `status`       | `upcoming`, `running`, `paused` or `ended`                                                                                                                                                                                                                                       |
| `today`        | The date in `TIMEZONE`                                                                                                                                                                                                                                                           |
| `week`         | Today's programme week, null unless running or paused; `weeks` is the programme's                                                                                                                                                                                                |
| `rev`          | The log's revision: 16 hex characters of a SHA-256 over the log. It shows the run changed, and never confirms a change                                                                                                                                                           |
| `openPause`    | `{since, programmeWeek, reason}` while the programme is paused with no end date, else null                                                                                                                                                                                       |
| `endsShort`    | Each activity that ends before its last week: `{key, name, week, of, message}`. A rest is never the reason: `week` counts each week a rest held it as done (K192)                                                                                                                                                                                                   |
| `ended`        | `{from, reason, seq, restarted}` after End programme, else null; null again after a re-open (K165). `restarted` is true when a restart wrote the end (K167)                                                                                                                      |
| `canReopen`    | True when a re-open applies today: an end that stopped the run part way, not a restart's (K167). An end set for a later day leaves `status` at `running` and `canReopen` true                                                                                                    |
| `clock`        | Today: `{programmeWeek, status, until, reason, activities}`, each activity `{state, activityWeek, until, reason}`                                                                                                                                                                |
| `log`          | Every row, newest first: `{seq, madeAt, from, change, reason, source, undoneBy, undoable}`. `change` is a change's body, `{"type": "end-programme"}` (with `"restarted": true` when a restart wrote it) or `{"type": "reopen-programme"}`. `undoable` is true while Undo applies |
| `grid`         | The overview: `{activities, weeks, whenResumed}`                                                                                                                                                                                                                                 |
| `work`         | The work planned and done, week by week (K179): `{total, activities}`, below                                                                                                                                                                                                     |

A day's `status` is `before-start`, `running` or `paused`, and an activity's `state` is `running`,
`paused`, `ended` or `not-started`. In `grid`:

- `activities` lists each activity `{key, name, addedOn, addedBy, endedOn}`, `addedBy` being the
  change that added it (null for the programme's own). One deleted outright is left out.
- `weeks` holds a week per calendar week up to the run's last: `{monday, programmeWeeks, label,
  current, locked, days, cells}`. `programmeWeeks` lists two weeks for a week split by a change.
  `locked` is true once the week's Sunday is past. `days` holds its seven days as `{date, status,
  programmeWeek, sealed}`.
- `cells` maps each activity key to `{state, activityWeek, values, target, splits, hand, until,
  reason, marks, off}`. `values` and `target` are what the week's plan holds: Sunday's values, or the
  last the activity ran with, and the week's goal, which counts its days (K163). `splits` maps a
  field whose value changes during the week to its `[{from, value}]`. `hand` maps a hand-edited
  field to `{change, madeOn, rule}`, `rule` being what the rule gives. `until` and `reason`
  describe a pause. `until` is the day the activity runs again: a resume later in the same week
  ends the pause on its day, though the sealed paused day keeps the date it was planned with.
  `marks` is the item's seven marks. `off` lists the days the activity isn't running (`mon` to
  `sun`): before it starts, paused, ended or after the run's last day. It is left out when there
  are none. The app gives those days no recommended colour (K419).
- `whenResumed` holds the weeks after an open-ended pause, as they will run when resumed:
  `{programmeWeek, label, cells}`, with no dates.

In `work` ([specs/2026-11-19-work-charts.md](specs/2026-11-19-work-charts.md) §3), the server
computes every amount (P4):

- `activities` lists each activity of the grid, in its order: `{key, name, measure, unit, weeks}`.
  `measure` is `work` (kg: weight × reps × sets) for an activity with a weight and reps. Without
  a weight, it is `reps` (reps × sets), or `seconds` (`s`: seconds held × sets) for a hold. A
  cardio activity counts `distance` (`km`), or `time` (`min`) when it has no distance. Each side
  (`perSide`) doubles the reps and the seconds.
- Each of `weeks` is `{monday, programmeWeeks, planned, done}`, from the grid's week of that
  Monday. An activity has a week for each grid week it has a day in, ended days aside: none before
  it was added, and none after it ended.
- `planned` adds up, over the week's days the activity runs, the day's goal ÷ 7 × one session's
  amount at that day's values. A week with one value all week plans the goal × the amount. Paused
  days, ended days and the days after the run's last plan nothing.
- `done` adds one session's amount at the day's values for each marked day, whatever the mark. A
  day the activity is paused counts too. Done can pass planned. A week after today has `done`
  null; this week counts its marks so far. A day with counted sets (K198) adds min(count, sets)
  ÷ sets of that session, by the day's own sets (none counts as one). A day without a count adds
  the whole session (`work.done_share`).
- `total` adds up the `work` activities week by week, with a week for each grid week:
  `{unit: "kg", leftOut, weeks}`. `leftOut` names the other activities, in the grid's order.
  `total` is null when no activity has a weight.
- Amounts are rounded half up to whole kg, reps, seconds and minutes, and to 0.1 km.

**A plain tracker's work** (spec §7, K289) is `GET /trackers/{tracker}/work?weeks=N`, in the same
shape, with these differences:

- The weeks are the last N up to this one, 12 when `weeks` is left out, and never a week to come.
  A week before the tracker's start week (for the first three trackers, before its first plan or
  mark, and every week while they have neither) or from its end week on is left out. Each week has `programmeWeeks: []`, and the app labels
  it by its `monday`.
- A week reads the plan it shows, its own or one carried forward, and each day its own values
  (`plan_items.day_items`), so a change from Wednesday plans and counts from Wednesday. An activity
  has a week only when it is in that week's plan. A timed item's stored `reps: 0` is not reps, so a
  weighted hold counts seconds. A food or a habit tracker has no activities.
- A rest day (K218) changes nothing: its sessions stay planned, and its marks count.
- `total` is in kg when any activity counts `work`, else in reps, and null when no activity counts
  that measure. `leftOut` names every other activity, a run included.
- `activities` follow the latest week's plan, then the activities no longer in it, the latest
  planned first.
- `weeks` that isn't a whole number from 1 to 156 gets 400 `invalid`. A programme tracker gets 409
  `programme-tracker`, and a tracker the account lacks 404 `not-found`.

**Changes.** `POST /runs/{tracker}/changes` takes `{change, from, reason?, preview?, rev?}`.
`change` is one of the bodies in [programmes.md](programmes.md) §8. `from` is its first day,
`YYYY-MM-DD`, today or later, up to 208 weeks ahead (K464). `reason` is up to 500 characters. `preview` is a boolean, true when
left out.

- **A preview** writes nothing but the sealing, and returns `{preview: true, rev, change, cells,
  blocking, endsShort, undoes, deletes, grid}`. Its `rev` is the token that confirms this change
  and no other: the first 16 hex characters of a SHA-256 over the log's revision and the change as
  sent, its `change` body (`dropHandEdits` included), `from` and `reason`, written as sorted-key
  compact JSON. It isn't the run's `rev`. `change` is the log entry it would add
  (`{seq, from, change, reason}`). Each of `cells` is `{monday, key, field, before, after, starts,
  programmeWeek}`; `field` is null for a change of state, such as running to paused. Each of
  `blocking` is a hand-edit that keeps its value, `{change, key, field, programmeWeek, value,
  madeOn, message}`, its message such as "Week 6 keeps the 35 kg set on 12 Dec.". `undoes` names
  the change an undo reverses, `deletes` an activity ended before it had a day, and `grid` is the
  overview as the change would leave it.
- **An apply** is the same body with `preview: false` and the preview's `rev`. It returns
  `{preview: false, change, run}`: the new log entry and the run. It appends the change, marks an
  undone change's `undone_by`, takes an activity ended before it had a day out of the plan (its
  details stay stored, so an undo brings them back, K458),
  gives an added activity's notes, link and recommended days to its item in place of any rows an
  undone add left, rewrites today's calendar week and every
  later one from the replay, and moves the tracker's `endWeek` to the run's end. Any other `rev`
  gets 409 `{"error": "conflict", "rev": r, "preview": p}`: the log changed since the preview,
  the change, `from` or `reason` isn't the one previewed, or the `rev` is the run's own. `p` is
  the change as sent, previewed on the log as it is now, and `r` its token.

Problems get 400 `invalid`: the change's own at `change.…` (`change.activity`: "deadlift is
already paused on Wed 7 Oct."), a from day before today at `from` ("a change starts today or
later."), a long reason at `reason`, a confirm without a `rev` at `rev`, and a `preview` that isn't
a boolean at `preview`. A run End programme ended gets 409 `ended`.

**End programme.** `POST /runs/{tracker}/end` takes `{from?, reason?}` and returns
`{tracker, run}`. `from` is today, the default, or a later day, up to 208 weeks ahead. The tracker then shows in no week
after the one holding the day before `from`, so the week holding `from` still shows unless it is a
Monday; an end never brings a week back. Each goal in the weeks up to it counts its days before
`from` only (K163); the weeks after it stay as they are. The end goes into the log as
`{"type": "end-programme"}`, which the replay passes by unless a re-open follows it. No change
follows it until a re-open, Undo no longer shows, and days from it on are never sealed. A second
end gets 409 `ended`. End programme is a route of its own, not a change type (K156). `POST /trackers/{id}/end` on a programme tracker ends the run this way and takes the
tracker off that week too (K510); a run ended by then keeps its end day, and
one set to end later ends from today instead, a second end in its log. The MCP's `end_programme` ends a run this way too,
after a preview confirmed with its `rev` (§3.1).

**Restart.** `POST /runs/{tracker}/restart` takes `{start?, name?, preview?, rev?}` and starts
the run again from week 1 as a new tracker (K164). `start` is today, the default, or a later day, up to 52 weeks ahead.
`name` is the new tracker's, the old one's when left out. The new run takes the run's own copy of
the document and the parameters it started with.

- **A preview** (`preview` true, the default) writes nothing but the sealing. It returns
  `{preview: true, rev, restart: {name, start, firstWeek: {from, to}, weeks, end,
oldEndsFrom}}`. `oldEndsFrom` is the day the old run ends from, null when it has ended by then.
  The `rev` covers the old run's log, the start, the name and the account's trackers.
- **A confirm** is the same body with `preview: false` and the preview's `rev`. It returns
  `{preview: false, tracker, run, old}`: the new tracker and its run, and the old tracker. An old
  run still going on the new start ends from it, as End programme ends it, with the reason
  "Restarted from week 1.". Its log row is `{"type": "end-programme", "restarted": true}`, so the
  old run can't be re-opened beside the new one (K167). An old run End programme had already
  ended gains only that row, from its end's own day: its weeks, marks, notes and sealed days stay
  as they are.

A stale `rev` gets 409 `{"error": "conflict", "rev": r, "preview": p}`, with the restart previewed
again. A start before today, a bad name or a confirm without a `rev` gets 400 `invalid`. A restart
past 100 trackers gets 409 `too-many`, and one past the quota 413 `quota`. Either writes nothing.

**Re-open.** `POST /runs/{tracker}/reopen` takes `{from?, reason?, preview?, rev?}` and lifts an
end that stopped a run part way (K165). `from` is today, the default, or a later day up to 208 weeks ahead, and no
earlier than the end's own day: an end set for a later day re-opens from that day. A preview (the
default) returns `{preview: true, rev, reopen: {from, reason, week, paused, end, lastWeek}}`:
`week` is the programme week it resumes at, `paused` the paused days `{from, to}` (null for none),
and `lastWeek` the Monday of the run's new last week. A confirm with `preview: false` and the
preview's `rev` returns `{preview: false, tracker, run}`. A stale `rev` gets 409 `conflict` as a
restart's does. A run End programme didn't stop part way gets 409 `cant-reopen`: `finished` is
false for a run not ended, and true for one that ran to its end, was ended before it started, or
was ended by a restart. `restarted` is true for the last. The MCP's `reopen_programme` does the
same, after a preview confirmed with its `rev` (§3.1). The re-open goes into the log as
`{"type": "reopen-programme"}` with its from day, reason and source. The replay then reads the end
and the re-open as a pause of the whole programme from the end's day to the re-open's, resumed at
the paused programme week. The run's `ended` is null again, and its status follows the replay.
The re-open seals the days from the end to yesterday as paused, writes the weeks the end had
hidden as paused, rewrites today's week and every later one, and moves `endWeek` to the run's new
last day, later than before. Undo never applies to it. A run with a re-open can be ended again.

**The lock and the evidence** (spec §8):

- **Plans.** Only the engine writes a programme tracker's plans. `PUT /plans` to one gets 409
  `programme-tracker`, whatever the week and `rev`, and so do the MCP's item tools (§3.1).
- **Marks.** `PUT /ticks` on a programme tracker takes today, any later day, and yesterday, which
  is recorded as late. An earlier day gets 409 `locked-day` with its `date`. Each mark, a cleared
  day included, also goes into `mark_events` with when it was entered, its `source` (`app`, or the
  MCP connection's name) and `late`. Ticks stay the fast path every reader uses.
- **Sealing.** Before every start, change, end, restart and re-open, and on the first read each day
  (`/state`, `GET /runs/{tracker}`, `/export`, Ask's context, and the MCP's `list_programmes`,
  `get_programme`, `change_programme`, `end_programme`, `restart_programme` and
  `reopen_programme`), every unsealed day up to yesterday is copied into `programme_days`. A read with nothing to seal takes no write
  lock. Sealing never checks the quota.
- **Stored runs.** A stored run loads without checking each week's value against the item's
  limits (K158). A run that still fails to load, seal or replay raises `RunUnreadable`: its own
  routes answer 500 `run-unreadable` and log the cause, `/state` and Ask's context leave it out
  and log it, and `/export` leaves it unsealed and exports its stored rows as they are. The MCP's
  `get_programme`, `change_programme`, `end_programme`, `restart_programme` and `reopen_programme`
  refuse it in a sentence ([mcp.md](mcp.md) §1.1), and `list_programmes` lists the other runs.

### 3.5 Shared library

The spec is [specs/2026-11-19-shared-library.md](specs/2026-11-19-shared-library.md) (K171). The
shared library holds programmes every signed-in user can see and copy into their own library.
Only an admin publishes to it. Every route needs a session. `admin` in the table above means a
session of an account whose `users.admin` is 1. The server reads the flag with the session on
every request, before it looks at the id, so anyone else gets 403 `not-admin`, whatever the id.
An unknown id gets 404 `not-found`.

**No owner.** A username is an email address, so no shared response carries an owner, a user id
or a username (S2). `published_by` and `source_id` never leave the server, except as the admin's
own `shared` field below.

**The summary.** A shared programme's summary is `{id, name, description, kind, weeks, activities,
updatedAt}`: a library summary (§3.4) with no `rev`, no `createdAt` and no owner. `updatedAt` is
the last publish, in Unix seconds. Its record is the summary plus `doc`.

- `GET /shared-programmes` returns `{programmes: [summary]}`, the newest publish first.
- `GET /shared-programmes/{id}` returns `{programme: record}`.
- `GET /shared-programmes/{id}/preview` returns `{programme: record, plan}`, `plan` shaped as
  `POST /programmes/{id}/preview` answers with no body: the programme's own values, from today.
  It writes nothing (K173).
- `POST /shared-programmes/{id}/copy` takes `{}` and returns 201 with the new library programme,
  the record `POST /programmes` returns. The copy goes through the library's own add, so 409
  `too-many` past 100 programmes and 413 `quota` past the account's quota apply. It keeps the
  shared programme's name, takes a new id and starts at `rev` 1. It keeps no link to the shared
  programme, and a later publish never changes it (S4).
- `DELETE /shared-programmes/{id}` is for an admin. It takes the programme out of the shared
  library and returns 204. Any admin may unpublish any shared programme. Copies already made stay.

**Publish.** `POST /programmes/{id}/publish` is for an admin and takes `{preview?, rev?}`. `id` is
one of the admin's own library programmes. `preview` is a boolean, true when left out. Publishing
copies a snapshot of the document into `shared_programmes`, so a later edit or delete in the
admin's library changes nothing shared (S3).

- **A preview** writes nothing. It returns `{preview: true, rev, publish: {programme, replaces}}`.
  `programme` is the summary and `doc` as every user will see them (S5). Its `id` is the shared id
  it replaces, or null for a first publish, and its `updatedAt` is now. `replaces` is `{id,
updatedAt}` of the shared copy a publish of this programme replaces, or null. `rev` is the
  token that confirms it: 16 hex characters of a SHA-256 over the library programme's id and
  `rev` and the replaced copy's id and `rev`.
- **A confirm** is `{preview: false, rev}` with the preview's `rev`. The server checks it under the
  write lock (P2). It returns `{preview: false, shared: {id, updatedAt}}`. A first publish adds a
  row at `rev` 1 under a new id (`edits.new_id`). Publishing the same library programme again
  replaces its row: the id and `published_at` stay, `rev` goes up by one, and `updated_at`, the
  name and the document follow.

A stale `rev` gets 409 `{"error": "conflict", "rev": r, "preview": p}`, with the publish previewed
again: the library programme changed since the preview, or its shared copy was published or
unpublished since. A confirm without a string `rev` gets 400 `invalid` at `rev`, and a `preview`
that isn't a boolean 400 `invalid` at `preview`.

**The admin's library.** For an admin, each summary from `GET /programmes` carries `shared`:
`{id, updatedAt}` of the shared programme it was last published as, or null. It names only the
admin's own publishes. Nobody else's summaries carry the field, and neither do the MCP's.

**No account's data.** The shared library counts towards no account's quota. Export leaves it
out, an admin's export included, and import never writes it.

### 3.6 The order of the programmes

Running programmes take turns through seven places that repeat, and a missed day moves the rest
along ([the spec](specs/2027-01-01-programme-order.md) has the rules). The server works the order
out from the marks. The app and the agents only show it.

`order` in `GET /state`:

| Key        | What it is |
| ---------- | ---------- |
| `rev`      | What a change is made on. It covers today, the places and whose turn it is |
| `today`    | The day the answer is for, and `from`, the first day the order covers |
| `rows`     | The seven places, today's first, each `{tracker, items, runs, date, done}`. `tracker` is null for a rest day. `runs` is false for a rest day and for a programme with nothing to do. `date` is the day the place comes next. `done` is the day its session was done out of turn: the place is passed over and has no `date` |
| `goals`    | The sessions a week each programme's goal asks for, by tracker |
| `sessions` | Each programme's `{count, items}`: how many sessions take turns, and which each activity is in, from 1 |
| `members`  | The activities the order plans, as `{from, items}` from each day they changed. Any other activity keeps its recommended days |
| `days`     | Each planned day's `{tracker, items}`, past and to come. A day without one is a rest day |
| `lists`    | What Today lists: `{today, tomorrow, restToday, restTomorrow, missed}`, as the day began, so a mark made today moves no row. `missed` holds each `{tracker, item, date}` of the last 7 days still to do |

`orderOffer` is `{places, rows, goals}`. Its first place is this week's Monday's, and it comes from
the programmes' recommended days.

`PUT /order` takes `{places, rev}` and returns `{order}`:

- `places` is seven trackers or nulls. Each tracker is a programme that hasn't ended, or one that
  has a place already. Anything else gets 400 `invalid`.
- `rev` is the order's, or null for an account with none. An old one gets 409
  `{"error": "conflict", "order": o}` with the order as it is now.
- The first place is today's. For a first order it is this week's Monday's, so the sessions done
  this week count. Days before keep what was planned on them.
- A change past the account's quota gets 413 `quota` (§3).

**Days that are final.** A programme's marks lock after yesterday (§3.4), so the days before that
can't change. The first read of a day stores what was planned on them in `programme_order_days` and
moves `base_date` on. Every read works the days since out again. While a programme in the order
can't be read, nothing is stored. An order that can't be worked out is logged and left out, and the
rest of the state still answers.

**Restart.** A restarted programme's new tracker takes the old one's places from the day the new run
starts, in the same transaction. A run restarted again before it took its places passes them on to the
newest run.

## 4. Accounts and sessions

- **Sign-up.** `POST /auth/signup` with `{email, password}` creates an account and signs it in.
  The email is trimmed and lower-cased, then stored in `users.username`, so it is what the
  person signs in with and what `X-Expected-User`, the cache keys and `tracker-admin` name. It must be
  at most 254 characters, with printable ASCII before the `@` (no spaces, no second `@`) and a
  domain of letters, digits and hyphens with at least one dot; otherwise 400 `email`. It is ASCII
  because the name travels in a header. With mail on, a confirm-your-email link goes to the address (§4.1); the account
  works at once either way. A taken email gets 409 `exists`, a password outside 10 to 256
  characters 400 `password`. When `MAX_USERS` accounts exist (every account counts, invited or not)
  or `MAX_USERS` is 0, sign-up gets 403 `closed`; a disabled account still counts. At most 10
  sign-ups land in any rolling hour (accounts made from an invite do not count); beyond that, 429 `too-many`
  with `Retry-After` saying when the oldest of them leaves the hour. The caps are checked before the password is
  hashed and again under the write lock with the insert, so parallel sign-ups cannot pass them.
  Sign-ups wait for the same bounded hasher as logins and get 503 `busy` the same way.
- **Guest accounts.** `POST /auth/guest` with `{}` makes a guest: an ordinary account that ends
  `guest_until`, 24 hours after it was made. It is named `guest-` and 16 random URL-safe
  characters, with no `@`, so no mail goes to it. Its password hash is a fixed string argon2
  cannot read, so nobody signs in to it with a password: the session cookie this call sets is the
  only way in. The account comes filled as `tracker-admin seed-demo` fills one (§5): three weeks of
  demo marks in the first three trackers, dated by `TIMEZONE`, and the Beginner 5×5 programme with
  a run in its fourth week. Creation, the seed and the session commit in one transaction, so a
  failure leaves no guest. The shared library is never touched. The response is the account with
  `guest: {until}`, 201. The guest's session ends at `guest_until` and never slides past it, and
  the cookie's `Max-Age` stops there too. From then on the session gets 401 `auth`, before
  anything deletes the account. Guests don't count towards `MAX_USERS` or sign-up's hourly limit.
  They have caps of their own, checked before the insert and again under the write lock:
  - `MAX_GUESTS` 0 turns the demo off: 403 `demo-off`, and `/auth/options` says `demo: false`.
  - At `MAX_GUESTS` live guests (default 20), 403 `demo-full`, with `Retry-After` and
    `retryAfter` saying when the first of them ends.
  - At `GUESTS_PER_CLIENT_HOUR` guests (default 3) made by one client in a rolling hour, 429
    `too-many` with `Retry-After` and `retryAfter`, as sign-up's limit. The client is counted as
    lockout counts it, and kept in `guest_client`; requests from no known client share one count.
    A guest counts from when it was made, even once deleted, so a loop of Try the demo and sign
    out still reaches the limit. The count lives in the API process, like lockout's, so a restart
    forgets it.
- **Deleting guests.** A guest's `POST /auth/logout` deletes its account at once, with every
  row it owns (each per-user table cascades from `users`); a member's sign-out deletes nothing.
  An ended guest (`guest_until` passed) is deleted by a sweep that runs when a guest is made, at
  each sign-in, and hourly in the backup thread before its copy. The sweep deletes only rows whose
  `guest_until` is set and past, never a member's, and logs one line with how many it deleted.
  A sweep that fails is logged and the backup still runs. Each deleted account's in-memory
  lockout state goes with it, since SQLite gives a later account the same id.
- **What a guest can't do.** A guest's session gets 403 `guest` from `GET`, `POST` and `DELETE
  /api/tokens`, `POST /api/import`, `POST /auth/confirm/resend`, and `POST /auth/confirm` when the
  request carries a live guest session. This is checked before anything else the route checks.
  A personal token on a guest's account is refused as if unknown (401 on `/mcp`), and Ask is off
  for a guest: `/auth/options` says `ask: false` and `/api/ask` gets 403 `ask-not-allowed`,
  whatever `tracker-admin ask` says. OAuth can't reach a guest either, since approving a
  connection signs in with a password (§3.3). Export, and every other route, works as for a member.
- **Keeping a guest.** `POST /auth/keep` with `{email, password}`, from a guest's session, turns the
  guest into a member and keeps its id, so every tracker, mark and run stays. The email and password
  go through sign-up's checks, with sign-up's refusals: 400 `email`, 400 `password`, 409 `exists`
  for a taken email, 403 `closed` at `MAX_USERS`, and 429 `too-many` past the hourly limit, since a
  kept account is a new member. The password is hashed in the same bounded queue (503 `busy`). Under
  the write lock the account must still be a live guest. Then `username` becomes the email,
  `password_hash` the new hash and `created_at` now, and `guest_until` and `guest_client` are
  cleared. From then on it counts towards `MAX_USERS` and the hourly limit like any sign-up, and no
  sweep deletes it. Its sessions carry on, now for 90 days as a member's do, and the cookie is set
  again for that long. With mail on, a confirm link goes to the address, as after sign-up. The
  response is the account, with no `guest` key. A member's call gets 403 `not-guest`, and a guest
  that ended meanwhile gets 401 `auth`. A refusal leaves the guest as it was.
- **Invites.** `tracker-admin invite <email>` mints a single-use link,
  `$PUBLIC_ORIGIN/#/invite/<token>`, valid for 7 days. The person opens it and chooses a password
  (10 to 256 characters). The account is the email the invite names, under sign-up's email rule
  and lower-cased, so every new account, invited or signed up, signs in with an email. Inviting
  an email that already has an account fails; use `reset`. With mail on, redeeming an invite
  sends a confirm link, as sign-up does. `tracker-admin reset <email>` mints a reset link the same
  way, valid for 24 hours. Using it ends every session, API token and OAuth connection of that user
  and clears any lockout; minting it changes nothing yet. `disable` deletes the account's unused reset
  links, and one minted while it is disabled answers 410 `gone` until `enable`.
  Minting a new link revokes the earlier unused `tracker-admin` links of the same kind for that account
  (a new invite leaves a reset link alone, and the reverse). A reset sent by email
  (§4.1) revokes nothing, and nothing revokes it but its hour running out. The token travels
  in the URL fragment and then in request bodies, never in a path, so no access log (Traefik, nginx
  or uvicorn) records it. Redeeming with a password outside 10 to 256 characters gets 400
  `password`, and a used, expired or unknown link gets 410 `gone`.
- **Legacy usernames.** Invites before 2026-10-25 named a username (1 to 32 letters, digits, `.`,
  `_` or `-`). Such an account still signs in with it, and `reset`, `disable` and the rest still
  name it, but it has no email to confirm or reset by. Renaming it to its owner's email (one
  `UPDATE users SET username` while nobody needs its unsynced changes) gives it all of that; the
  planner's one such account, `john`, was renamed that way on 2026-10-25.
- **Admin.** `tracker-admin admin <email>` sets an account's admin flag, and `tracker-admin admin
--off <email>` clears it. An admin publishes to the shared library (§3.5). Sign-up and invites
  never set it. Its sessions read the flag on every request, so a change needs no new sign-in. An
  MCP token carries no admin rights: publishing is in the app only.
- **Passwords** are hashed with argon2id at argon2-cffi's defaults (64 MiB, 3 passes,
  parallelism 4). One hash runs at a time (a process-wide semaphore), so concurrent logins queue
  instead of multiplying memory. At most eight requests hold a place (one hashing, seven waiting,
  logins, sign-ups and invite redemptions alike), each waiting at most five seconds. The rest get 503
  `busy` with `Retry-After: 1`, so a flood of logins cannot occupy every worker thread. With
  `CLIENT_IP_HEADER` set (§6), one client holds at most one of the eight places: a second request
  from it while the first is queued or hashing gets 503 `busy` at once. Without the header, every
  request through the proxy looks like the proxy, so this rule stays off.
- **Lockout** is per account and client. Five wrong passwords for one account from one client
  within 15 minutes lock that client out of that account for 15 minutes; every other client can
  still sign in to it. While locked, that client's logins get 423 `locked`, even with the right
  password. A success resets that client's count. A client is the address in `CLIENT_IP_HEADER`
  (§6) when the request comes from one of `TRUSTED_PROXIES`, an IPv6 address counted by its /64;
  otherwise the peer address. The counts live in the API process (one uvicorn process), so a
  restart, which every redeploy is, clears every count and lock. At most 10,000 are kept: expired
  ones go first, then the oldest that hold no lock. A live lock is never dropped; when every entry
  is one, a client with no entry gets 503 `busy` before its password is hashed. The lock is read
  again after the hash, so a burst of parallel guesses cannot get past it or clear it.
- **Account budget.** Past `LOCKOUT_ACCOUNT_PER_HOUR` failures (default 50) on one account in an
  hour, from all clients together, the account admits only clients that have signed in to it
  since the process started, or that send a live session cookie for it (a signed-in browser
  approving a connection). Any other client gets 423 `locked` until the hour is over, even with
  the right password, and before any hash. A client let through keeps its own five-failure limit,
  and its failures still count towards the budget. A reset renews the budget and forgets which
  clients signed in (one may have used the old password); a restart clears both. `tracker-admin`
  runs in its own process, so `revoke-sessions` and `disable` cannot clear them: reset the password. An unknown email costs the
  same hash as a known one and gets the same 401 `invalid`. So does a disabled user with the right
  password, and that attempt counts towards the lockout. A reset clears the account's locks for
  every client. Traefik's rate limit sits in front of all of it. The `users` columns
  `failed_logins`, `failed_since` and `locked_until` are no longer read or written.
- **Sessions** are 32 random bytes in an `HttpOnly; Secure; SameSite=Lax; Path=/` cookie named
  `__Host-session`. They last 90 days from the last use: a request more than a day after the last
  refresh moves the expiry forward and re-sends the cookie. Logout ends one session.
  `tracker-admin revoke-sessions <email>` and a reset end them all. A disabled user's sessions stop
  working at once. Signing in or using a link makes the session in one write transaction with a check
  that the account is enabled and its password is still the one just used (`start_session`);
  otherwise the answer is 401 `invalid`. An approved connection (§3.3) gets the same check.
- **API tokens** let a program act as the account, for the MCP endpoint. A person creates one in
  Settings › Connections (below), and an admin with `tracker-admin token create <email> --name
  <name>`. Either way it is `trk_` and 43 random URL-safe characters, shown once. The database
  keeps only its SHA-256 hash and its `prefix`, the 8 characters after `trk_`, which names the
  token without revealing it. A token has the `read` scope, or `write`. A name is 1 to 64
  printable characters once trimmed. Tokens do not expire, and `last_used_at` moves at most once
  a day. The session that asks for one must still be live when it is stored, else 401 `auth`.
  Removing one in Settings or `token revoke` ends it; `revoke-sessions`, a reset (from
  `tracker-admin` or by email) and `disable` end them all. A disabled account cannot create one,
  and its tokens stop working at once. No REST route accepts a token, and nothing logs one: the
  CLI prints it to its own output only.
  - `GET /api/tokens` → `{tokens: [{name, prefix, scope, createdAt, lastUsedAt}]}`, oldest first;
    never a hash or a token. `prefix` is the 8 characters, without `trk_`.
  - `POST /api/tokens` with `{name, scope}` (`scope` is `read` or `write`) → 201
    `{token, info}`, where `info` has the list's shape. This is the one response that holds the
    token. 400 `invalid` for a missing or mistyped field or any other scope; 400 `token-name` for
    a name outside 1 to 64 printable characters; 409 `too-many` at 20 tokens (P36). The count and
    the insert share one write transaction, so two requests cannot both take the last place. The
    CLI is not limited.
  - `DELETE /api/tokens/{prefix}` → 204, or 404 `no-token` for a prefix that is unknown or
    another account's. The prefix is the 8 characters, with or without `trk_`.

### 4.1 Email

Mail is on when `RESEND_API_KEY` is set (§6), and goes through [Resend](https://resend.com)'s
`POST /emails`, from `MAIL_FROM`, as HTML and plain text. With no key nothing is sent, the routes
that send get 503 `mail-off`, and the app hides "Forgot your password?" and the confirm banner;
resets are `tracker-admin`'s, as before.

- **Confirm your email.** Sign-up sends a link, `$PUBLIC_ORIGIN/#/confirm/<token>`, valid for 7
  days; `POST /auth/confirm/resend` sends a new one and revokes the old. Using it (no session
  needed, so it works on any device) sets `email_confirmed_at`. A resend for a confirmed account
  gets 409 `confirmed`, and for an old account whose name is not an email 409 `no-email`. An invited
  account's name is its email, so it is confirmed the same way. An unconfirmed account is not limited
  in anything; the flag only drives the banner, and later, who may get a report. `POST
/auth/confirm` works with mail off too, so a link sent before mail was turned off still
  confirms.
- **Forgot your password.** `POST /auth/forgot` with `{email}` mints a reset link (the same
  `#/reset/<token>` as `tracker-admin reset`, the same lookup and redeem) and emails it, valid for one
  hour. A malformed email gets 400 `email`; otherwise the answer is 202 `{}` whether or not an
  account has that email, it is disabled, or a limit was reached, so the reply tells nobody
  which addresses have accounts. A new request leaves earlier links working, so a stranger asking
  for resets for someone's address cannot cancel the link that person was just sent. Using a mailed reset also confirms the address, since only its
  owner could have opened it; a `tracker-admin` reset does not.
- **Limits.** Per account and kind, one email a minute and five a day; across the whole API,
  `MAIL_PER_HOUR` (30, at least 1) emails of any kind in any rolling hour, which keeps a flood of resets from
  spending the Resend quota. Each send is logged in `mail_log` under the write lock before the
  link is minted, so parallel requests cannot pass a limit. Over a limit, a resend gets 429
  `too-soon` with `Retry-After`; a reset request still gets its 202 and sends nothing; a sign-up
  just goes without its email (the banner can ask again).
- **Sending** happens after the response (FastAPI background tasks), so Resend's latency never
  shows in the reply and timing does not tell a real account from a missing one. A failed send is
  logged as a warning with its kind, never the address, and the person sees nothing; they can ask
  again. Each request carries a fresh `Idempotency-Key`.
- **The emails** are built by `emails.py` to the design system's EmailLayout card (inline styles,
  light only, the link written out) in the words of `voice.md`'s Email section. The card's
  preview is generated from the same code, and `test_mail.py` fails when they differ.

## 5. Admin CLI

`tracker-admin` runs in the API container against the same database:

```sh
docker compose exec fitness-api tracker-admin invite alice@example.com   # prints the invite link
docker compose exec fitness-api tracker-admin reset alice@example.com    # prints a reset link
docker compose exec fitness-api tracker-admin users            # email, active or disabled, admin or user, ask, created, sessions, tokens; guests apart
docker compose exec fitness-api tracker-admin admin alice@example.com        # may publish to the shared library
docker compose exec fitness-api tracker-admin admin --off alice@example.com  # may no longer
docker compose exec fitness-api tracker-admin ask alice@example.com          # may use Ask (a new account may not, §3.2)
docker compose exec fitness-api tracker-admin ask --off alice@example.com    # may no longer
docker compose exec fitness-api tracker-admin disable alice@example.com  # blocks login, ends sessions, tokens and connections
docker compose exec fitness-api tracker-admin enable alice@example.com
docker compose exec fitness-api tracker-admin revoke-sessions alice@example.com  # ends sessions, tokens and connections
docker compose exec fitness-api tracker-admin token create alice@example.com --name laptop  # a read token, printed once
docker compose exec fitness-api tracker-admin token create alice@example.com --name agent --write  # read and write
docker compose exec fitness-api tracker-admin token list alice@example.com  # name, prefix, scope, created, last used
docker compose exec fitness-api tracker-admin token revoke alice@example.com <prefix>
docker compose exec fitness-api tracker-admin token revoke alice@example.com --all
```

`users` lists members first, then guests (§4), each marked `guest (until <time>)` in place of
admin or user, and ends with a count of each, as `2 accounts and 1 guest`. Only the accounts
count towards `MAX_USERS`.

`token create` and `token list` show each token's prefix as `trk_` and its 8 characters, and
`token revoke` takes it in that form or without the `trk_`. The `trk_` form never starts with
`-`, so the shell and the CLI read it as an argument. A prefix that names no token of that account
fails with status 1 and revokes nothing.
`token create` refuses a demo account (a guest, §4) with status 1, since its token would never
work.

`tracker-admin seed-demo [email] [--password …]` is for a local stack only. It refuses unless
`PUBLIC_ORIGIN` is `http://localhost` or `http://127.0.0.1` (any port) and `COOKIE_SECURE=false`.
It creates the account when it doesn't exist (`demo@example.com` with the password
`demo-password` by default), confirms its email, and merges in three weeks of plans and marks
ending today, on the first three trackers, through the same merge as Settings → Import. That merge adds a week's plan only where
the account has none, fills only empty days and gives details only to items with no rows (a
cleared row counts as the account's own), so a second run adds nothing, and an existing account keeps its password and every mark and note it
has. The demo uses the default plan's ids, and shows every kind in every drawing, met and unmet
goals, and a day over the pick. This week's squats (3 sets) count sets (K198): 1 of 3 on Monday
and 3 of 3 on Tuesday and Friday, each beside the mark the count sets. A day after today has no
mark and no count, and a day the account has marked keeps its mark with no count. Walking lunges
(3 × 20 steps, K238) and a Park run (K239) join the strength tracker, with marks and a run's days
of recovery (K240); an account seeded before them gets the two added to the demo weeks' plans,
unless the tracker has had them before. The food shows each measure (K424): Water is a count of 5
cups, with its numbers, Vegetables a traffic light and the rest yes or no. An account seeded before
them gains Water in the same way, and its own Vegetables stay as they are. Push-ups,
Running and Fish get details, so the item page has something to show.
It stays local-only because it makes a fixed, confirmed account with a known password, which must
never exist on a public host. A visitor to a public host uses Try the demo instead (§4, guest
accounts), which seeds the same weeks into an account of their own.

It also adds a running programme, so the local stack shows one ([programmes.md](programmes.md)).
The library gains the beginner programme of `fixtures/programmes/valid/beginner-5x5.json` under
the id `beginner-5x5`, when it has no programme with that id. Then, when the account has no
tracker `beginner-5x5-run`, it starts a run of it on the Monday three weeks before this week's, so
today falls in programme week 4, a deload. A start and a change take effect today or later, so the
run's past is lived through the same data functions as the API, each with `store.When` set to the
moment it happened: the start at 07:00 on its Monday; the deadlift paused for a week on week 2's
Wednesday ("Sore lower back after Monday."); the squat's increase set to 7.5% on week 3's Monday
("Squats feel easy."), each previewed and then confirmed with its `rev`; and Monday, Wednesday and
Friday marks at 19:00 on each day before today, week 2's Friday plank entered the next morning, so
late. A last seal covers the days up to yesterday. Nothing writes a past day directly. The run
counts in the totals: 8 week plans, its marks, and the squat's and the deadlift's notes as 2
items' details.

The command prints what it added ("Added 17 week plans, `<n>` marks and details for 5 items.",
the marks depending on the day of the week). It then names the programme: "Added the programme
Beginner 5×5 to the library." when the library gained it, and "Started a run of Beginner 5×5 on
the Monday 3 weeks back, as the tracker beginner-5x5-run. Its overview:
http://localhost:5173/#/programme/beginner-5x5-run" when the run is new. It prints "Nothing to
add" when the account already has all of it.

When the shared library is empty, it also gains one programme (§3.5), so its section has
something to show: Base miles, the cardio programme of `fixtures/programmes/valid/cardio.json`,
under the id `base-miles`. It names no publisher and no source, so no account's library marks it
as shared. The command then prints "Added the programme Base miles to the shared library.". A
shared library with any programme in it is left as it is.

## 6. Configuration

| Variable            | Default               | Meaning                                                                   |
| ------------------- | --------------------- | ------------------------------------------------------------------------- |
| `DATA_DIR`          | `/data`               | holds `fitness.db` and `backup/`                                          |
| `PUBLIC_ORIGIN`     | (required)            | e.g. `https://tracker.itsa-pizza.com`; checked on writes, used in links   |
| `COOKIE_SECURE`     | `true`                | `false` for plain-http local runs; the cookie is then `session`           |
| `BACKUP_KEEP`       | `7`                   | daily copies kept in `$DATA_DIR/backup/`, 1 or more (§7)                  |
| `MAX_USERS`         | `50`                  | sign-up closes once this many accounts exist; `0` turns sign-up off       |
| `RESEND_API_KEY`    | (unset)               | turns mail on (§4.1); a key with sending access is enough. Never logged   |
| `MAIL_FROM`         | (required with a key) | the From line, `Name <address>` on a domain verified in Resend            |
| `MAIL_PER_HOUR`     | `30`                  | emails of every kind, across all accounts, in any rolling hour; 1 or more |
| `TIMEZONE`          | `Europe/Amsterdam`    | the IANA zone that decides today and this week for the MCP tools and Ask, and today for programmes: the lock, sealing and a change's from day (§3.4) |
| `ANTHROPIC_API_KEY` | (unset)               | turns Ask on (§3.2). Never logged                                         |
| `ASK_MODEL`         | `claude-sonnet-5-5`   | the Claude model Ask uses                                                 |
| `ASK_PER_DAY`       | `30`                  | questions per account in any rolling 24 hours; 1 or more                  |
| `ASK_PER_DAY_TOTAL` | `300`                 | questions across all accounts in any rolling 24 hours; 1 or more          |
| `OAUTH_CLIENT_HOSTS` | `claude.ai,claude.com,chatgpt.com` | the hosts whose client metadata documents may name an OAuth client (§3.3): host names separated by commas, matched exactly. A bad value stops the API at startup |
| `CLIENT_IP_HEADER`  | (unset)               | the header the proxy in front puts the client's address in, such as `CF-Connecting-IP`. Lockout and the hasher queue count clients by it (§4), only on requests from `TRUSTED_PROXIES`. A value that is not a header name stops the API at startup |
| `TRUSTED_PROXIES`   | (unset)               | addresses or CIDR networks, separated by commas, whose `CLIENT_IP_HEADER` is believed: the socket peer must be in one. Empty, the header is never believed. The first request from a trusted proxy without a usable header logs one warning. A bad value stops the API at startup |
| `LOCKOUT_ACCOUNT_PER_HOUR` | `50`           | failed sign-ins one account takes in an hour from all clients before it admits only clients known to it (§4); 1 or more |
| `MAX_GUESTS`        | `20`                  | live guest accounts at once (§4); `0` turns the demo off and `/auth/options` says `demo: false` |
| `GUESTS_PER_CLIENT_HOUR` | `3`              | guest accounts one client may make in any rolling hour (§4); 1 or more    |

**Logging.** The API's own lines go to stderr at info and above (`docker logs fitness-api`), once
each, as `INFO:  tracker_api.<module> …`. They don't also go on to the root logger, which the MCP
SDK sets up with a plain handler of its own (`logging.basicConfig`). The
logs never hold what a person wrote or was told: no question, history, answer, note, goals, limits
or item name, and no email address. For Ask they hold, per request to Anthropic, the request id, the
stop reason and the token counts (input, output, cache read, cache write), and per question the
outcome, the rounds and the totals. An error is logged by its class, status and request id, since
an error's message can quote the request. `ANTHROPIC_LOG` stays unset in production: at `debug`
the SDK logs every request body.

## 7. Backups

A background thread writes `$DATA_DIR/backup/fitness-YYYYMMDD.db` with `VACUUM INTO` once a day
(checked hourly, and at startup) and keeps the newest `BACKUP_KEEP` (7 by default). The copy is a consistent, compact
database even while the API is writing. PBS backs up the whole directory on infra-vm. Settings →
Export gives each person a JSON copy of their own data as well.

**Before a migration** (K468). When the API starts on a database with a migration pending, or a
`tracker-admin` command opens one, it first writes `before-migration-YYYYMMDD-vN.db` beside the daily copies, where N is the version the
database is at.

- If the copy can't be written, the API doesn't migrate and doesn't start. The database stays as it was.
- A new database, and one already at the newest version, gets no such copy.
- An API that restarts on a failing step writes the same file again, so the copies don't pile up.
- These copies are kept for `BACKUP_KEEP` days, and don't count among the daily ones.
- A `tracker-admin` command that finds a migration pending makes the copy too.

**Restoring** a copy has its own steps, since copying it over `fitness.db` can leave a database that
doesn't open: [deployment.md](deployment.md) §4.1. An alert says when the daily copies stop (§4.2 there).

A deleted guest (§4), like any deleted data, stays in the copies until they roll off, up to
`BACKUP_KEEP` days.

## 8. Accepted risks

Reviewed and kept on purpose, for a small service with open sign-up (D9 in
[decisions.md](decisions.md)):

- **Sign-up reveals which emails have accounts.** A taken email gets 409 `exists`. Hiding it would
  mean nobody is signed in at sign-up (everyone would have to wait for an email), which is not worth
  it at this size. It widens the lockout's existing leak (below) rather than opening a new kind;
  "Forgot your password?" does not add to it, since it answers the same for everyone.
- **Anyone can claim any email until it is confirmed.** A person can sign up with an address that
  is not theirs; its owner then gets 409 `exists`, but "Forgot your password?" sends them a reset
  link, which takes the account back and confirms the address. With mail off, `tracker-admin disable`
  blocks such an account or `tracker-admin reset` hands it over.
- **An inbox can reset the password.** Whoever controls an account's email can choose a new
  password from it, as on most sites. The link lasts an hour, works once, and ends every session.
- **Strangers can spend the email limits.** Anyone who knows an address can ask for its resets:
  five a day stop that account's own requests for up to 24 hours, and enough accounts can
  use up `MAIL_PER_HOUR`, after which sign-ups go without their confirm email for the hour. Links
  already sent keep working. And an existing account's request writes to the database where a
  missing one only reads, so its reply can be a few milliseconds slower: a statistical hint, not
  an answer.
- **Resend sees the addresses and the links.** Every email passes through Resend (EU region), with
  its reset or confirm link in it. A leaked reset link from their logs would be good for at most
  an hour, and only until used.
- **Strangers can fill the account cap, or the hour.** Ten sign-ups an hour fill the default
  `MAX_USERS` of 50 in five hours, after which sign-up says it is closed; ten at once block real
  sign-ups for up to an hour. Nothing else is harmed: invited and existing accounts keep working,
  and each stranger's data is bounded by the quota. `tracker-admin users` shows who signed up and
  `disable` blocks one, but a disabled account still counts towards `MAX_USERS`, so only raising
  it reopens sign-up.
- **Strangers can fill the demo.** Twenty demos fill the default `MAX_GUESTS`: at once from 20
  clients, or in 7 hours from one at 3 an hour. After that Try the demo says it is full until the
  oldest guest ends, within 24 hours. Nothing else is harmed: guests count towards neither
  `MAX_USERS` nor the sign-up hour, and each guest's data is bounded by the quota and deleted when
  it ends. Without `CLIENT_IP_HEADER` behind a proxy, every visitor is one client, so 3 demos an
  hour serve everyone.
- **Lockout reveals which emails have accounts.** Five wrong passwords lock a real account for
  that client, but an unknown email never locks, so guessing shows which emails have accounts.
  Emails are easier to guess than the invite usernames accounts once had. Because the lock is
  per client (§4), it keeps out only the client that guessed. Behind a proxy that needs
  `CLIENT_IP_HEADER` and `TRUSTED_PROXIES` (§6): without them every visitor is one client, and the lock
  keeps the account's owner out too. Guesses spread over many addresses
  stop at the account budget, 50 an hour. Past it, a stranger can keep a new device of the
  account's owner out for the rest of the hour, until that device signs in with a session it
  already has or the owner signs in from a device that signed in since the last restart.
  Using a reset link clears every lock and renews the budget; `tracker-admin reset` only mints one.
- **Sessions have no absolute lifetime.** A session used at least every 90 days lasts
  indefinitely. Logout, `revoke-sessions`, a reset and `disable` all end it.
- **Personal API tokens have no lifetime at all.** A token works until something revokes it:
  removing it in Settings, `token revoke`, `revoke-sessions`, a reset or `disable`. Settings and
  `token list` show when each was last used, to the day, so a forgotten one is easy to spot and
  revoke. A claude.ai or Claude Code connection, by contrast, ends after 90 days (§3.3).
- **A pending connection request's id is in the access logs.** `/api/oauth/authorize` sends the
  browser to `/#/connect/<id>`, and the consent screen fetches `/api/oauth/requests/<id>`, so nginx
  logs the id. It is good for 10 minutes and for one approval, and approving still needs the
  account's password, so a leaked id alone lets nobody connect. The API's access log holds it too, as
  part of the path; the lines the API writes itself never do.
- **Anyone can start a connection request.** `/api/oauth/authorize` needs no sign-in, so a
  stranger can fill the 1,000 pending slots for 10 minutes at a time; real requests then get
  `temporarily_unavailable` until they expire. Nothing else is harmed. The request fetches a
  client document only from an allow-listed host, so it is no open fetcher.
- **Ask sends a person's data to Anthropic.** A question goes to Anthropic's API with the
  conversation so far, the person's goals and limits notes, and whatever the tools read for it: the plans,
  marks, item names, notes and goals of the weeks Claude asks about. The logs hold none of it
  (§6). Anthropic's own retention applies to what it receives. A person's names
  and notes can't steer the answer to anyone else, because every tool reads only the asker's data.
  At worst they steer the asker's own answer.
- **Ask's questions and answers are stored.** Each conversation's questions and answers are
  kept in the database (§2) and so in the daily backup (§7), which PBS copies off the VM. They
  can be personal, about diet or health. They are deleted with their conversation, by the
  person one by one or all at once, or with the account; a backup taken before keeps them
  until it ages out (seven days on the VM, longer in PBS). They are never logged (§6). The
  model's thinking and tool calls are never stored.
- **Ask can spend money until a cap stops it.** With the defaults, 300 questions a day across
  everyone, each up to six requests of at most 4,000 output tokens. The spend limit in the
  Anthropic Console is the bound that holds whatever the app does.

## 9. Validation parity

`plan_items.py`, `mark_values.py`, `day_values.py`, `item_details.py` and `export_format.py` mirror the
TypeScript normalisers rule for rule, including the places where Python differs by default.
`settings.py` does too, and `fixtures/settings.json` holds it to the app's table.

- Numbers round half up like `Math.round`, not to even.
- `true` is not a number.
- An integer past a double's range is `Infinity`, and so falls back; a large one rounds to the
  nearest double.
- `NaN` and `Infinity` are not JSON.
- Week keys need ASCII digits, and a trailing newline is not allowed.
- A log entry keyed `__proto__` is dropped, and so are an item's details keyed `__proto__`.
- Notes and field values count code points, as Python's `len` does. The app counts them with
  `codePoints`, since a JavaScript string's `length` counts UTF-16 units.
- A day's mark is `great`, `partial` or `missed` exactly; a literal `true` reads as `great`, and
  anything else (`1`, `"true"`, `"GREAT"`) is empty.
- A group's name counts code points on both sides, so 40 emoji fit
  (`parse/groups.json`).
- Notes, My goals and the limits note are cut in code points, as Python counts a string, so an emoji is one
  character on both sides (`Array.from` in TypeScript).

`tests/test_parity.py` runs every case in `fixtures/transfer/`, the same files the Vitest suite
runs. A rule changed on one side without the other fails one of the two suites. The merged data is
checked here alone: only the API merges, and the app says beforehand what a file adds. The
`parse/cardio.json` case holds a cardio item to one normaliser (`normalise_cardio`,
`normaliseCardio`): whole seconds capped at 86,400, km rounded and capped at 1,000 like a weight,
and an exercise's fields dropped. The
`parse/goals*.json` and `parse/limits*.json` cases hold My goals and the limits note to one
normaliser each, and `merge-settings.json` holds the import's settings rule, goals and limits
filling only empty ones included. The `parse/daily-goal*.json`, `parse/week-title*.json` and
`parse/press-animation*.json` cases keep Daily goal only as a boolean, the week title only as
`"dates"` or `"number"`, and the press animation only as one of its eleven choices. The `parse/conversations*.json`
cases hold Ask's conversations to one normaliser (`normalise_conversations`,
`normaliseConversations`): the id rule, the cuts at 80, 2,000 and 64,000 code points, the times
as whole numbers from 0 to 2^53 − 1, the five stops, no answer kept without `end_turn` or
`max_tokens`, the first of each id, and the limits of 500 conversations and 200 turns.
`merge-conversations.json` holds the import's rule: only ids the account doesn't have are added.
`tests/test_types.py` and the app's `trackerTypes.spec.ts` both read `fixtures/types/registry.json`,
so the two registries keep the same first three trackers' ids and names, kinds, fields,
daily-target keys, new trackers' daily targets and new-item goals. The `parse/v6-*.json` cases
hold a version 6 file's trackers and data by id to one reader. `parse/v6-first-week.json` puts a
version 6 file's documents at each tracker's first week, and at the case's `week` for a tracker
with no plans or log. The `parse/v7-*.json` cases hold the rows by week to one normaliser.
`merge/cleared-details-are-the-accounts.json` holds the F6 rule: an item whose rows are all `{}`
keeps them. The `parse/plan-days*.json` cases hold a file's day values to one reader
(`normalise_plan_days_by_week`), and `merge/plan-days-follow-plans.json` holds their merge rule:
day values come and stay with their week's plan. `sample/export-v7.json` is a version 7 export that imports and exports unchanged, with
different notes in October and November. `sample/export-v6.json` stays as an input: a file from
before details had weeks.

`fixtures/insights/` holds the same contract for what a week shows (§1.1). Each case gives a
section's plans and log, a week, today and the daily target, and expects the plan week, the
day counts, the met days, the days still to come and each item's counts. The cases cover carry
forward, a week before the first plan, the defaults of each section, an empty plan, marks of a
removed item, a goal of 0, missed and partial days, met days, and future days and weeks.
`tests/test_insights.py` runs each case through the pure rules and through `week_summary` over a
real database. `src/lib/__tests__/insights-parity.spec.ts` runs each through `planSource`, the
defaults and `src/lib/tracker.ts`, and again through the planner and diet stores. A case may
give `days`, its plans' day values by week: the `plan-days-*.json` cases hold an item's `target`
and `goal_met` to the week's goal from its days (`week_goal_of`, `weekGoal`).

`fixtures/plan-days/` holds a week's day values to one set of rules (§1.1, §3 Day values). Each
case gives a kind, the week's `items` (Sunday's values), its `days` and each day's counted sets,
and expects the items on each day (`day_items`, `dayItems`), each item's week goal
(`week_goal_of`, `weekGoal`), the sets each day counts against (`counted_sets`, `countedSets`, on
the day's item), the mark each count gives (`edits.counted_mark`, and the app's presses through
`nextCount`), and the counts a write keeps. The cases cover a goal raised and lowered mid-week,
sets raised and lowered mid-week with counts on both sides of the change, a day without sets or
weight, a cardio session and a food's goal by day, a count's number a day raised mid-week, a change from Monday (the whole week, so no
day values) and a week with none. `tests/test_parity.py` also runs each through `keep_counted`
(import), `set_tick` and `edits.mark_day` over a real database;
`src/lib/__tests__/plan-days-parity.spec.ts` runs the same files.

`fixtures/measures.json` holds a food's and a habit's measures to one set of rules (K424, K425): each
item as stored, the number a day counts against, and which marks count by kind.
`tests/test_measures.py` runs it, and so does the web app.

Two inputs that JavaScript parses are refused on purpose as `json`. One is nesting deep enough to
exhaust Python's recursion limit. The other is a string holding a lone surrogate, which SQLite
cannot store as UTF-8. Neither can come from the app. The API also accepts a body that starts with
a UTF-8 byte-order mark, as the browser's `File.text()` does.

## 10. Development

```sh
cd api
uv sync                                  # Python 3.13 and the dev tools
uv run pytest -n 4                       # every test, on four workers
uv run pytest tests/test_mail.py         # one file: quicker without workers
uv run pytest -n 4 --cov --cov-report= && uv run coverage report   # fails under 98%
uv run ruff check . && uv run ruff format --check .
uv run mypy
PUBLIC_ORIGIN=http://localhost:5173 COOKIE_SECURE=false DATA_DIR=./.data \
  uv run uvicorn --factory tracker_api.app:create_app_from_env --port 8000
```

`conftest.py` builds each MCP tool's schema once per run and shares it between the apps the tests
create; the schemas were most of the cost of a test with a client. Tests run in any order across
the workers, so none may rely on another's files or fixed ports.

Tests sit in `api/tests/`:

- `test_parity.py`: every case in `fixtures/transfer/`, the same files Vitest runs, plus the
  deliberate divergences from JavaScript (§9), and the details source rule's cases in
  `fixtures/insights/details-source/` (own week, latest earlier, earliest, a cleared week, none).
- `test_insights.py`: every case in `fixtures/insights/` (§9), then each reader over a real
  database: the defaults, missed days, the output's shape and cuts, user isolation, no writes,
  the 26-week bound, Monday keys, item history, goals with both notes and consistency, and cardio's session with
  no daily target. Then the account's trackers: defaults on the `exercise` and `diet` trackers
  only, a new tracker by its kind and its own daily target, a tracker by id or by name, a shared
  name refused, `trackers`, and an ended tracker absent from its end week on.
- `test_plan_days.py`: day values (K286): migration 27, the plan write's `days` (kept when left
  out, cleared by `{}`, 400 `invalid` with each problem's path), the same-items shortcut, a 409
  carrying them, `/state`, the quota, export and import, and a stored run clearing its tracker's.
- `test_plain_work.py`: a plain tracker's work (K289): the adapter from plans and day values, Push
  Ups changed from Wednesday, a weighted hold by its seconds, the total and `leftOut`, rest days,
  the weeks window, and the route's 400, 401, 404 and 409.
- `test_api.py`: the HTTP layer: the write guard, error shapes, body limits (chunked too), every
  data endpoint, user isolation, `X-Expected-User`, sign-up and its refusals (closed included),
  the quota on plans, ticks and imports, every mark and the old `done` body, counted sets (stored
  beside the mark, cleared by a tick without them, every bad `sets` refused, exported and
  imported, a marked day keeping its count in a merge, and a count kept only on an item that
  counts sets in the plan its week shows, by the tick write and the import, which never drops the
  account's own), import and export
  (the sample round trip, version 1 files, existing marks winning), the strength arrangement
  under its old key for a tab on older code, and Shade even weeks (K301): left out of the settings
  until set, a body without it or with a non-boolean keeping the saved one, and exported, then
  imported only into an account with no settings; and the Labs tab's section look: the same checks
  with its three values. The header Labs settings (K350, K352, K353) have three tests:
  `test_settings_carry_the_header_labs_settings_left_out_until_each_is_set`,
  `test_settings_without_the_header_labs_settings_keep_the_saved_ones` and
  `test_header_labs_settings_export_and_import_into_unsaved_settings_only`. Interface size (K410)
  has `test_settings_carry_the_interface_size_and_keep_the_saved_one`, the wheel's clicks (K420)
  `test_settings_carry_the_wheel_clicks_and_keep_the_saved_ones`, the width of Today (K440)
  `test_settings_carry_the_today_width_and_keep_the_saved_one`, and its columns (K509)
  `test_settings_carry_the_today_columns_and_keep_the_saved_ones`.
- `test_trackers.py`: the tracker endpoints (create, the client's id sent again, rename, move, the
  daily target, revisions and conflicts, 400s, 404s and the cap), the weeks a tracker shows in and
  Delete tracker keeping its history, writes checked against the user's trackers and validated by
  kind (a mobility plan by hold time and by reps, its weight dropped), users kept apart, the daily targets moving with the settings both ways, the state's new
  and older keys, and export version 7 into another account, never changing or ending a tracker,
  the cap, version 5 files, the version 6 sample landing at each tracker's first week, and the
  version 7 sample. A tracker's colour (K434): each of the seven and none by PATCH, kept by a write
  without it, a stale change's 409, its export, and an import that gives it to a new tracker only.
- `test_auth.py`: hashing one at a time and the busy queue, login, lockout and its window and
  races, sessions sliding and expiring, invite and reset links, races between redemptions;
  sign-up's email rule (254 characters, ASCII), password length, taken emails, `MAX_USERS`, the
  hourly limit (invites not counted), parallel sign-ups against the cap and for one email, and a
  reset for an email account; API tokens: lookup and scope, malformed and unknown tokens, disabled
  accounts, revocation by a reset, `disable` and `revoke-sessions`, hash-only storage, and the
  daily `last_used_at`. The account budget holds again each hour, and over HTTP lets a signed-in
  browser past. For guests: they count towards neither `MAX_USERS` nor the hourly sign-up
  limit, and nobody signs in to one with a password, the attempt failing without a crash.
- `test_current_password.py`: a session, a connection and a token are made only for the password,
  or the session, the account has at that moment.
- `test_guest.py`: the visitor demo (§4, K212–K217). The guest caps' defaults, environment and
  bad values; Try the demo making a filled account that ends in 24 hours, its row (end, client,
  no usable password), no password sign-in, each guest its own, the Origin rule, no guest left
  by a failed seed, and the shared library untouched; `MAX_GUESTS` 0 and `/auth/options`; the
  live cap, an ended guest freeing its place, the per-client hour and parallel guests against the
  cap; the session ending at `guest_until` without sliding past it, and 401 before any sweep;
  `guest` on `/auth/me` for a guest and not for a member; sign-out deleting a guest and its rows
  and a member's nothing; the sweep (ended guests only, one log line with no names, on creating a
  guest and on sign-in) and a reused id carrying no lockout; 403 `guest` from the member-only
  routes, resend and confirm, with export working; no token made for or accepted from a guest,
  and Ask off; and keeping: the same id under a free email, the confirm link, no sweep after,
  the new sign-in, sign-up's refusals leaving the guest, 403 `not-guest`, a session needed, the
  checks again under the write lock, an ended guest refused, `MAX_USERS`, and a fresh lockout.
- `test_mail.py`: the Resend request's shape and its errors, the two emails (words, escaping,
  the email rules) and the EmailLayout card being current, `GET /auth/options`, confirming
  (links, expiry, resend and its limits, invited accounts, mail off, a failed send), forgot
  password (same answer for anyone, the hour's lifetime, confirming by a mailed reset only, silent
  limits), `MAIL_PER_HOUR` across kinds, a limit under parallel requests, and the mail going out after
  the reply.
- `test_write_guard.py`: every REST route that writes refuses another origin, found from the app's
  own route list, so a new route is covered.
- `test_details.py`: item details: a note belonging to its week and the later weeks without a row,
  a week's write leaving the week before as it was, the week route's checks, the old route writing
  the current week, rows by week keeping a cleared week, a file's document landing at its
  tracker's first week, plans stored with notes read without them, validation (trimming, the 20,000 and 500 code-point cuts, field keys and their count, the
  32 KB cap as stored), revisions and conflicts, an empty document keeping its revision, sections
  and users kept apart, 400s, the quota, export version 7 with every row, import keeping an item's
  rows (a cleared one too) and adding an item's whole set, a version 6 file landing at its first
  week, and a version 4 file's notes lifting into details. The server's pins (K195): the week
  before and the week after, by the edit's `current` week or else the server's (an edit sent
  after the week changed, a device ahead of the server), none on the current week or a conflict
  or without `pin`, a `pin` that isn't a boolean or a `current` that isn't a Monday
  (`check_details_body`), `put_details` refusing to pin
  without the current week, the quota counting them, and JOH-9's stale device keeping the newer
  note. Reads at one moment (`db.reading`): with another device saving a plan and its note
  together before every statement, the state pairs each document with its own revision, an export
  holds both or neither, and a read inside a transaction leaves it open. A write that is part of
  another refuses to run without its transaction.
- `test_types.py`: the registry against `fixtures/types/registry.json`, the `Section` literal,
  the normalisers and `shapes.py` reading it, the `strength` kind, cardio having no daily pick or target, and
  mobility as strength without weight (a hold and reps, the weight dropped, reps or seconds not
  both).
- `test_measures.py`: the cases of `fixtures/measures.json`, a food's or a habit's plan from an older
  tab keeping its measures (the week's own plan, a carried week, a new item, `yes` clearing them,
  the conflict check, the days' numbers), imports, ticks, a habit tracker, the readers counting
  only great days while an exercise's numbers stay, and the MCP's `measure`, `per_day`, `unit` and
  marks.
- `test_seed.py`: `seed-demo` only on a local stack, a confirmed account, three weeks of every mark
  in each tracker, details for three items, an account's own marks and details kept, a second run
  adding nothing, Cardio and Water added to an account seeded before them, each measure in the food,
  and what the CLI prints. For
  programmes: the library programme and a run started weeks back, a second run adding no run, an
  account from before it getting both, a deleted library programme put back without a second run,
  and the CLI printing the run's overview address. For the shared library: one programme added to
  an empty shared library and none to one with programmes, and the CLI saying so. For guests,
  `seed_guest`: the same fill as `seed-demo` on any origin, since it prints no login, the shared
  library left empty or full as it was, and the dates taken from the configured time zone.
- `test_programme.py`: the programme format: parsing and validation against the fixtures in
  `fixtures/programmes/` (every error with its path), the committed JSON Schema, the parameters,
  and the expansion of values: rounding, `add` and `rate` steps, the cap, scales, overrides, and
  the golden weeks worked by hand.
- `test_programme_replay.py`: the change log and its replay: the mockup run week by week, each
  change type and its from-day rule, pauses, resumes and going to a week, activities added and
  ended, hand-edits and dropping them once, undo and the last day it is allowed, sealed days, the
  change checks (past an open pause too) and the preview, the revision, and the
  week's items.
- `test_programmes_api.py`: the library over REST: the public schema, the session and Origin
  checks, list, add, read, replace with `rev` (a stale one gets 409 with the server's copy),
  delete and validate (every error, nothing stored), another account's programme as 404, and the
  count, size and quota caps.
- `test_runs_api.py`: runs over REST: start and its preview, the run's own copy of the programme,
  the grid, change previews and applies with `rev` (only the change, from day and reason
  previewed, never with the run's own `rev`), what a change rewrites in the plans, pauses, skips
  and undo, the run's tables in the quota (a full account refusing a change but taking marks and
  sealing), the lock on past days and sealing, a finished run's stored summary and when it is made
  again, a stored run loading after an engine change
  and an unreadable one leaving the rest answering, End programme, the tracker's colour through end,
  re-open and restart (K434), and export and import of the
  library and the runs: a file's run held to what the app can make, at the limits and past them,
  its past days sealed with the import and counted in the quota, and every replay done before
  the write lock is taken.
- `test_ask.py`: Ask with no network. An `httpx2.MockTransport` behind the SDK replays Messages
  API event streams, built in the documented wire format: a plain answer, a tool round, every
  tool, a refusal, `max_tokens`, the last round, 529, 429, 500, a dropped connection, a timeout,
  an error and a lost connection mid-stream, a stream that ends early, and 400, 401, 403 and 404. It covers the request's settings, the context
  turn, the event order, user isolation against forged tool input, error results, the 20 KB cap and
  the notes cut to fit it, every date following the browser's,
  every validation refusal (forged tool and thinking blocks included), both caps and their
  `Retry-After`, parallel claims, keep-alives, a disconnect cancelling the answer, the prompt's
  rules and the verdict switch, the trackers the week shows in the context turn, a tracker id
  from another account refused, and that no question, history, answer, goals or limits reach the
  logs.
  For the history: the earlier turn in a follow-up's request, read from the database; a
  `history` or any other key refused; what each stop saves, a client that leaves included; the
  title; the 20-turn and 40,000-character caps; another account's id refused on read, delete and
  ask; listing, deleting one and deleting all; a full account; a save the database fails; and a
  conversation deleted while it answers.
- `test_release.py`: the order of `docker.yml`'s release jobs, and `scripts/move-latest.sh` on a
  small git history with a stand-in for `docker`: the API's tag first, an older commit moving nothing,
  a run that stopped half-way, and a commit it can't place failing (K469).
- `test_db.py`, `test_config.py`, `test_backup.py`, `test_cli.py`: migrations (including racing
  ones, the WAL switch, old ticks reading as `great` after step 2, every row surviving step 6
  from a populated database, step 7 lifting each item's latest note, rerunning and on an empty
  database, step 8's empty column, step 9's goals and step 15's limits reading as none, and Ask's tables after steps 10
  and 11 holding text only and going with their user, step 14 keeping every plan and tick and
  taking a cardio row, step 16 giving each user the first three trackers with their targets,
  moving the arrangement's key, passing over what it can't read, the trigger for new users, and
  `REVERT_TRACKERS` giving back version 15, and step 18's five programme tables: added empty to
  a dirty version 17 database with every row kept, rerun from a partial state, the spec's columns,
  the checks on a run's rows, and a run's rows going with their user, and step 19's admin flag
  and shared table: every row kept with nobody an admin, the columns and indexes, the checks, and
  the shared rows kept with `published_by` NULL when the admin's account goes, and step 20's
  week on `item_details`: each row at its section's first plan or tick week or the current week,
  the Monday CHECK, a rerun from a leftover copy, from a dropped old table and from a finished step,
  and `REVERT_WEEK_DETAILS` giving back version 19, and step 21's counted sets: every tick row
  reading 0 and every mark event NULL, every other row and table kept), configuration from the environment (`TIMEZONE`, and the
  week turning over at local midnight), daily copies, the copy before a migration (K468: made first, or
  nothing migrates; one per version; gone after `BACKUP_KEEP` days), the API starting on a
  copy restored after a crash, `tracker-admin` (`admin` and `admin --off`
  with `users` showing the flag included). For guests: step 24 adds `guest_until` and
  `guest_client` as NULL on every account, with an index and every other row and table kept; a
  nested `transaction` is a savepoint, so a guest's creation and seed commit as one; the hourly
  backup thread deletes ended guests and old OAuth rows before its copy, and a failed sweep doesn't stop the copy;
  `token create` makes none for a guest; and `users` marks guests and counts them apart. Step 28
  leaves every saved settings row's `shade_weeks` NULL, read as off, and its CHECK takes 0 and 1
  only. Step 30 leaves every saved settings row's `icon_names` NULL, read as icons only, keeps
  every other column and table, takes 0 and 1 only, and runs again as a no-op. Step 31, on a
  production-shaped database whose account has every Labs and Appearance pick saved, keeps every
  row and value, leaves `name_title`, `today_border` and `today_fill` NULL (read as off, None and
  off), takes 0 and 1 only for the two switches, reads an unknown border as not set, runs again as
  a no-op, and, cut short after its first two columns, leaves schema 30 with none of the three and
  runs whole on the next start. Step 34 keeps every saved setting and leaves `ui_size` NULL,
  and step 36 leaves `wheel_clicks` NULL the same way. Step 37 keeps every tracker and leaves its
  `colour` NULL, and one this version doesn't know reads as none. Step 39 leaves `today_width` NULL
  the same way, and keeps a `today_layout` saved at step 38, which nothing reads. Step 40
  keeps every run with its log, sealed days and mark events, and leaves `summary_json` NULL. Step 41
  leaves `today_columns` NULL as step 39 does its column. Step 42 adds the order's two tables and keeps
  every row, runs again as a no-op, and its rows go with their account.
- `test_programme_order.py`: the order's rules as pure code, each named for its rule in the spec,
  and 400 random runs in which no programme gets more than one session ahead.
- `test_order_api.py`: the order over REST, on one real week: the offer, a first order counted from
  Monday, a change from today, a stale `rev`, refused places, another account's programme, the quota,
  days stored once their marks lock, a mark made for yesterday, changed recommended days, an ended
  and a restarted programme, a run or an order that can't be read, and export and import.
- `test_order_tools.py`: the order for agents and Ask: `set_programme_order`'s preview, confirm and
  refusals, and the order and planned days in the read tools and in Ask's first turn.
- `test_shared_api.py`: the shared library over REST: the admin flag on `/auth/me` and login,
  read on every request; 401 without a session; 403 `not-admin` on publish and unpublish for
  anyone else, an unknown id included; publish's preview, confirm, publish again, a stale `rev`
  and a confirm without one; the snapshot unchanged by the admin's edits and deletes; the list,
  newest first, and one programme; no owner, user id or source in any response a second user
  reads; copy as a plain copy that starts, with the library cap and the quota; unpublish; the
  admin's `shared` field; and export and import leaving the shared library out.
- `test_mcp.py`: the MCP endpoint through `TestClient`: `initialize`, `tools/list` and `whoami`
  with a token, on both protocol kinds, and each refusal (no, bad, revoked or disabled token; a
  cookie alone; a token in the query string; a foreign `Origin` or `Host`; a method other than
  POST; an oversized body; a redirect). Where the endpoint's rule differs from REST's, the same
  test checks a REST route too, so an exemption wider than `/api/mcp` fails. Then every tool:
  the parity cases through `week_summary`, the read tools' defaults and refusals (a week at the
  calendar's end included), a read token refused on writes, and each write's result. For the
  account's trackers: the instructions, `list_trackers`, `add_item` and `mark_day` on a new
  tracker by id and by name, `add_item` on a mobility tracker (a hold, reps, `weight_kg` and
  `distance_km` refused), an ended tracker absent from its end week on, `section` as an alias,
  and goals and daily targets per tracker. For programmes: an agent saving, starting and changing
  one through MCP alone, `programme_format`, `save_programme` (the document as JSON text, replace
  with `rev`, the library and size caps), `list_programmes`, `get_programme` (an unreadable run a
  plain refusal while the rest answer), `start_programme` (every problem listed, a date,
  parameters and a name, the tracker cap), `change_programme` (today by default, an ordinary or
  ended tracker refused), `end_programme` (a preview that changes nothing, a confirm that ends the
  run with the connection as its source, a stale `rev` previewed again, an ordinary or ended
  tracker and a past day refused), the item tools refusing a programme tracker, and `mark_day` and
  `set_rest_day` following the lock. For the shared library: `list_shared_programmes` (newest first, one with its document,
  no owner, an unknown id refused) and `copy_programme` (a copy to adjust and start, the library
  cap, the quota, and a stored document the format no longer takes).
- `test_oauth.py`, `test_oauth_api.py`, `test_tokens_api.py`: OAuth's storage and rules (clients and
  redirects, codes, rotation and its grace, reuse, expiry, the caps, sweeping, ending credentials
  together), then its routes (discovery, authorize and each of its errors, the consent calls, the
  token and revoke guard, Connections) and the personal-token routes. `test_mcp.py` also covers the
  verifier's prefix dispatch, expiry on the clock, the grant's resource and the 503.
- `test_edits.py`: the plan edits behind the write tools: copying a carried week first, the ids
  the server makes, each field's bounds, replaying a conflict, the quota, marks per tracker,
  cardio's fields and refusals, daily targets on any strength or food tracker (the older form
  too), and the account's trackers: one by id or name, another account's refused, a new tracker
  empty, and an ended tracker's weeks from its end on refused while its earlier ones take
  changes.
- `test_validate.py`: the write checks REST and MCP share: week keys, plan bodies, item ids, days,
  marks, the stricter item shape for MCP writes, cardio's normaliser, `counted_sets` per kind and
  item, `keep_counted` reading each week's `plan_source` (K200), and recommended days (K415).
- `test_settings.py`: the table of settings against `fixtures/settings.json`, the settings' type and
  the database's columns, so none can be left out of one; each setting takes its choices and
  nothing else; and each is saved, then kept by a write that leaves it out or gives a value it
  doesn't take. The app's half is `src/lib/__tests__/accountSettings.spec.ts`.
- `conftest.py` gives each test a temporary database, a controllable clock, a cheap hasher and a
  mailer that records instead of sending (`mail_client`), and puts the package logger back after
  each test;
  `fixtures.py` reads `fixtures/transfer/` and `fixtures/settings.json`.

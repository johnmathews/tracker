"""SQLite connections, the schema, and its migrations (docs/api.md §2)."""

import sqlite3
import time
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

# One entry per schema version, applied in order; never edit one that has shipped.
MIGRATIONS = [
    """
    CREATE TABLE users (
        id INTEGER PRIMARY KEY,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        disabled INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1)),
        failed_logins INTEGER NOT NULL DEFAULT 0,
        failed_since INTEGER,
        locked_until INTEGER,
        created_at INTEGER NOT NULL
    ) STRICT;

    CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        last_seen INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX sessions_by_user ON sessions (user_id);

    CREATE TABLE invites (
        token_hash TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK (kind IN ('invite', 'reset')),
        username TEXT NOT NULL COLLATE NOCASE,
        user_id INTEGER REFERENCES users (id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        used_at INTEGER,
        CHECK ((kind = 'reset') = (user_id IS NOT NULL))
    ) STRICT;
    CREATE INDEX invites_by_username ON invites (username);

    CREATE TABLE settings (
        user_id INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
        accent TEXT NOT NULL,
        daily_pick INTEGER NOT NULL
    ) STRICT;

    CREATE TABLE plans (
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        section TEXT NOT NULL CHECK (section IN ('exercise', 'diet')),
        week TEXT NOT NULL,
        items_json TEXT NOT NULL,
        rev INTEGER NOT NULL CHECK (rev > 0),
        PRIMARY KEY (user_id, section, week)
    ) STRICT, WITHOUT ROWID;

    CREATE TABLE ticks (
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        section TEXT NOT NULL CHECK (section IN ('exercise', 'diet')),
        week TEXT NOT NULL,
        item_id TEXT NOT NULL,
        days INTEGER NOT NULL CHECK (days BETWEEN 0 AND 127),
        PRIMARY KEY (user_id, section, week, item_id)
    ) STRICT, WITHOUT ROWID;
    """,
    # Marks have kinds. `days` stays the mask of every marked day; `partial` and `missed` are
    # disjoint subsets of it, and a marked day in neither is `great`, as every older tick reads.
    """
    ALTER TABLE ticks ADD COLUMN partial INTEGER NOT NULL DEFAULT 0
        CHECK (partial BETWEEN 0 AND 127);
    ALTER TABLE ticks ADD COLUMN missed INTEGER NOT NULL DEFAULT 0
        CHECK (missed BETWEEN 0 AND 127);
    """,
    # Email: a confirmed address, confirmation links, whether a reset link was mailed (which
    # proves the address too), and a log of sends for the rate limits.
    """
    ALTER TABLE users ADD COLUMN email_confirmed_at INTEGER;
    ALTER TABLE invites ADD COLUMN mailed INTEGER NOT NULL DEFAULT 0 CHECK (mailed IN (0, 1));

    CREATE TABLE confirmations (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        used_at INTEGER
    ) STRICT;
    CREATE INDEX confirmations_by_user ON confirmations (user_id);

    CREATE TABLE mail_log (
        id INTEGER PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK (kind IN ('confirm', 'reset')),
        sent_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX mail_log_by_time ON mail_log (sent_at);
    CREATE INDEX mail_log_by_user ON mail_log (user_id, kind, sent_at);
    """,
    # Marks have drawings (K17). `solid` and `hatch` are disjoint subsets of `days`; a marked day
    # in neither is the zigzag, as every older tick reads.
    """
    ALTER TABLE ticks ADD COLUMN solid INTEGER NOT NULL DEFAULT 0
        CHECK (solid BETWEEN 0 AND 127);
    ALTER TABLE ticks ADD COLUMN hatch INTEGER NOT NULL DEFAULT 0
        CHECK (hatch BETWEEN 0 AND 127);
    """,
    # Food has a daily target too (K57). Saved settings take the default, as a file without one
    # reads.
    """
    ALTER TABLE settings ADD COLUMN food_pick INTEGER NOT NULL DEFAULT 2;
    """,
    # Personal API tokens, for the MCP endpoint. Stored hashed, as sessions are; `prefix` names one
    # in `tracker-admin token` without revealing it, and is unique per user so a revoke hits one.
    # Only adds a table, and IF NOT EXISTS lets it run again.
    """
    CREATE TABLE IF NOT EXISTS api_tokens (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        prefix TEXT NOT NULL,
        scope TEXT NOT NULL CHECK (scope IN ('read', 'write')),
        created_at INTEGER NOT NULL,
        last_used_at INTEGER
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS api_tokens_by_user ON api_tokens (user_id, prefix);
    """,
    # Item details: one document per item for every week (D2), revised like plans. No CHECK on
    # the section (F3): the API checks it against the registry, so a new tracker needs no rebuild.
    # Each item's note moves in from the latest week whose copy has one (D3), the first such copy
    # in that week, as `export_format.lift_notes` reads a version 4 file. Plans keep their notes
    # until next written. Written to finish on anything `items_json` may hold, and to run again over
    # a table already there: the CASEs keep every json_* call on an array or an object, since SQLite
    # may evaluate a WHERE's terms in any order.
    """
    CREATE TABLE IF NOT EXISTS item_details (
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        section TEXT NOT NULL,
        item_id TEXT NOT NULL,
        details_json TEXT NOT NULL,
        rev INTEGER NOT NULL CHECK (rev > 0),
        PRIMARY KEY (user_id, section, item_id)
    ) STRICT, WITHOUT ROWID;

    INSERT OR IGNORE INTO item_details (user_id, section, item_id, details_json, rev)
    WITH items AS (
        SELECT p.user_id, p.section, p.week, j.key AS pos,
            CASE WHEN j.type = 'object' THEN j.value END AS item
        FROM plans AS p, json_each(
            CASE WHEN json_valid(p.items_json) THEN
                CASE WHEN json_type(p.items_json) = 'array' THEN p.items_json END
            END
        ) AS j
    ),
    noted AS (
        SELECT user_id, section, week, pos,
            CASE WHEN json_type(item, '$.id') = 'text' THEN json_extract(item, '$.id') END
                AS item_id,
            CASE WHEN json_type(item, '$.notes') = 'text'
                THEN trim(json_extract(item, '$.notes'), ' ' || char(9, 10, 13)) END AS note,
            json_type(item, '$.name') AS name_type
        FROM items
    ),
    ranked AS (
        SELECT user_id, section, item_id, note,
            row_number() OVER (
                PARTITION BY user_id, section, item_id ORDER BY week DESC, pos
            ) AS n
        FROM noted
        WHERE name_type = 'text' AND length(item_id) BETWEEN 1 AND 128
            AND item_id <> '__proto__' AND note <> ''
    )
    SELECT user_id, section, item_id, json_object('notes', note), 1 FROM ranked WHERE n = 1;
    """,
    # The item pages' arrangement per tracker type (K66, P29): JSON as `item_sections.py`
    # normalises it, NULL for every page in the default order with every section shown.
    """
    ALTER TABLE settings ADD COLUMN item_sections TEXT;
    """,
    # My goals: the person's own words about what they are aiming for. Ask and the MCP (Claude
    # connections) read it. Saved settings start with none.
    """
    ALTER TABLE settings ADD COLUMN goals TEXT NOT NULL DEFAULT '';
    """,
    # Ask's daily caps: one row per question claimed (a failed answer still counts), holding who
    # asked and when. Nothing of the question or the answer is stored.
    """
    CREATE TABLE ask_log (
        id INTEGER PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        asked_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX ask_log_by_user ON ask_log (user_id, asked_at);
    CREATE INDEX ask_log_by_time ON ask_log (asked_at);
    """,
    # Ask's history: each account's conversations, and their turns as text only (never a tool
    # call or a thinking block). An id is the account's own, so an import can't meet another
    # account's. A turn that didn't end with an answer keeps its question alone.
    """
    CREATE TABLE ask_conversations (
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        id TEXT NOT NULL,
        title TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, id)
    ) STRICT, WITHOUT ROWID;
    CREATE INDEX ask_conversations_by_time ON ask_conversations (user_id, updated_at);

    CREATE TABLE ask_turns (
        user_id INTEGER NOT NULL,
        conversation_id TEXT NOT NULL,
        seq INTEGER NOT NULL CHECK (seq >= 0),
        question TEXT NOT NULL,
        answer TEXT NOT NULL,
        stop TEXT NOT NULL
            CHECK (stop IN ('end_turn', 'max_tokens', 'refused', 'error', 'cancelled')),
        asked_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, conversation_id, seq),
        FOREIGN KEY (user_id, conversation_id)
            REFERENCES ask_conversations (user_id, id) ON DELETE CASCADE,
        CHECK (stop IN ('end_turn', 'max_tokens') OR answer = '')
    ) STRICT, WITHOUT ROWID;
    """,
    # OAuth connections (oauth.py). Every code and token is stored as its SHA-256 only. A pending
    # request comes before anyone signs in, so it has no user; everything else hangs off a grant,
    # which hangs off its user. `grace_pair` is the newest access and refresh secrets sealed
    # under the refresh token they replaced, for a racing twin within the grace. Only adds tables.
    """
    CREATE TABLE oauth_requests (
        id_hash TEXT PRIMARY KEY,
        client_id TEXT NOT NULL,
        client_name TEXT NOT NULL,
        client_host TEXT NOT NULL,
        redirect_uri TEXT NOT NULL,
        code_challenge TEXT NOT NULL,
        resource TEXT NOT NULL,
        scope TEXT,
        state TEXT,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX oauth_requests_by_time ON oauth_requests (expires_at);

    CREATE TABLE oauth_grants (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        client_id TEXT NOT NULL,
        client_name TEXT NOT NULL,
        client_host TEXT NOT NULL,
        scope TEXT NOT NULL CHECK (scope IN ('read', 'write')),
        resource TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        last_used_at INTEGER,
        refresh_hash TEXT UNIQUE,
        prev_refresh_hash TEXT,
        grace_until INTEGER,
        grace_pair BLOB,
        generation INTEGER NOT NULL DEFAULT 0 CHECK (generation >= 0)
    ) STRICT;
    CREATE INDEX oauth_grants_by_user ON oauth_grants (user_id);
    CREATE INDEX oauth_grants_by_time ON oauth_grants (expires_at);

    CREATE TABLE oauth_retired (
        grant_id TEXT NOT NULL REFERENCES oauth_grants (id) ON DELETE CASCADE,
        refresh_hash TEXT NOT NULL,
        PRIMARY KEY (grant_id, refresh_hash)
    ) STRICT, WITHOUT ROWID;

    CREATE TABLE oauth_codes (
        code_hash TEXT PRIMARY KEY,
        grant_id TEXT NOT NULL REFERENCES oauth_grants (id) ON DELETE CASCADE,
        client_id TEXT NOT NULL,
        redirect_uri TEXT NOT NULL,
        code_challenge TEXT NOT NULL,
        resource TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        redeemed_at INTEGER
    ) STRICT;
    CREATE INDEX oauth_codes_by_grant ON oauth_codes (grant_id);

    CREATE TABLE oauth_access (
        token_hash TEXT PRIMARY KEY,
        grant_id TEXT NOT NULL REFERENCES oauth_grants (id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX oauth_access_by_grant ON oauth_access (grant_id);
    """,
    # Daily goal (K85): whether the daily targets apply. Saved settings take it on, as the app
    # showed them, and as a file without one reads; turned off, the targets are kept.
    """
    ALTER TABLE settings ADD COLUMN daily_goal INTEGER NOT NULL DEFAULT 1
        CHECK (daily_goal IN (0, 1));
    """,
    # A third tracker, Cardio (K90). Plans and ticks lose the CHECK on their section, as
    # item_details never had one (F3): the API checks a section against the registry, so the next
    # tracker needs no rebuild. SQLite can't drop a CHECK, so each table is built again under a new
    # name with every other column and constraint as it was, filled, and renamed into place.
    # Nothing references either table, so dropping the old one cascades nowhere.
    """
    CREATE TABLE plans_new (
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        section TEXT NOT NULL,
        week TEXT NOT NULL,
        items_json TEXT NOT NULL,
        rev INTEGER NOT NULL CHECK (rev > 0),
        PRIMARY KEY (user_id, section, week)
    ) STRICT, WITHOUT ROWID;
    INSERT INTO plans_new (user_id, section, week, items_json, rev)
        SELECT user_id, section, week, items_json, rev FROM plans;
    DROP TABLE plans;
    ALTER TABLE plans_new RENAME TO plans;

    CREATE TABLE ticks_new (
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        section TEXT NOT NULL,
        week TEXT NOT NULL,
        item_id TEXT NOT NULL,
        days INTEGER NOT NULL CHECK (days BETWEEN 0 AND 127),
        partial INTEGER NOT NULL DEFAULT 0 CHECK (partial BETWEEN 0 AND 127),
        missed INTEGER NOT NULL DEFAULT 0 CHECK (missed BETWEEN 0 AND 127),
        solid INTEGER NOT NULL DEFAULT 0 CHECK (solid BETWEEN 0 AND 127),
        hatch INTEGER NOT NULL DEFAULT 0 CHECK (hatch BETWEEN 0 AND 127),
        PRIMARY KEY (user_id, section, week, item_id)
    ) STRICT, WITHOUT ROWID;
    INSERT INTO ticks_new (user_id, section, week, item_id, days, partial, missed, solid, hatch)
        SELECT user_id, section, week, item_id, days, partial, missed, solid, hatch FROM ticks;
    DROP TABLE ticks;
    ALTER TABLE ticks_new RENAME TO ticks;
    """,
    # The limits note (K107): what the person has to work around (injuries, equipment, time,
    # food), in their own words. Ask and the MCP (Claude connections) read it beside My goals.
    # Saved settings start with none.
    """
    ALTER TABLE settings ADD COLUMN limits TEXT NOT NULL DEFAULT '';
    """,
    # Trackers are the account's own (K123). Each user gets the first three, keyed by today's
    # section names, with the daily targets from their settings (3 and 2 without any, as
    # DEFAULT_DAILY_PICK and DEFAULT_FOOD_PICK). A trigger gives every later user the same three.
    # The kind `exercise` is `strength` now, so each stored item-page arrangement moves its key.
    # The CASEs keep every json_* call on valid JSON, as in step 7. REVERT_TRACKERS undoes it.
    """
    CREATE TABLE trackers (
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        id TEXT NOT NULL,
        kind TEXT NOT NULL,
        name TEXT NOT NULL,
        position INTEGER NOT NULL CHECK (position >= 0),
        daily_target INTEGER,
        start_week TEXT,
        end_week TEXT,
        rev INTEGER NOT NULL CHECK (rev > 0),
        PRIMARY KEY (user_id, id)
    ) STRICT, WITHOUT ROWID;

    INSERT INTO trackers (user_id, id, kind, name, position, daily_target, rev)
    WITH firsts (id, kind, name, position) AS (
        VALUES ('exercise', 'strength', 'Strength', 0), ('cardio', 'cardio', 'Cardio', 1),
            ('diet', 'food', 'Food', 2)
    )
    SELECT u.id, f.id, f.kind, f.name, f.position,
        CASE f.id
            WHEN 'exercise' THEN max(1, min(8, coalesce(s.daily_pick, 3)))
            WHEN 'diet' THEN max(1, min(8, coalesce(s.food_pick, 2)))
        END,
        1
    FROM users AS u CROSS JOIN firsts AS f LEFT JOIN settings AS s ON s.user_id = u.id;

    CREATE TRIGGER users_get_trackers AFTER INSERT ON users BEGIN
        INSERT INTO trackers (user_id, id, kind, name, position, daily_target, rev)
        VALUES (NEW.id, 'exercise', 'strength', 'Strength', 0, 3, 1),
            (NEW.id, 'cardio', 'cardio', 'Cardio', 1, NULL, 1),
            (NEW.id, 'diet', 'food', 'Food', 2, 2, 1);
    END;

    UPDATE settings
    SET item_sections = json_set(
        json_remove(item_sections, '$.exercise'),
        '$.strength',
        json(json_extract(item_sections, '$.exercise'))
    )
    WHERE CASE WHEN json_valid(item_sections) THEN
        CASE WHEN json_type(item_sections) = 'object' THEN
            json_type(item_sections, '$.exercise') IN ('object', 'array')
        END
    END;
    """,
    # The week title (K131): each week titled by its dates or by its ISO week number, saved with
    # the account (K132). Saved settings take dates, as the app showed them, and as a file
    # without one reads.
    """
    ALTER TABLE settings ADD COLUMN week_title TEXT NOT NULL DEFAULT 'dates'
        CHECK (week_title IN ('dates', 'number'));
    """,
    # Programmes (docs/specs/2026-11-17-programmes.md §11.1). Only adds tables, and IF NOT
    # EXISTS lets it run again. The library is the account's own. A run hangs off its programme
    # tracker, and its change log, sealed days and mark events off the run, so deleting an
    # account takes them all through its trackers. A run keeps its own copy of the document,
    # and `programme_id` names the library programme it came from, which may be gone, so it
    # references nothing. Status, source and mark have no CHECK (F3): the API checks them, so a
    # new value needs no table rebuild. A sealed day before the run's start has no programme
    # week. Mark events are a log, many a day, so they keep a rowid and an index by day.
    """
    CREATE TABLE IF NOT EXISTS programmes (
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        id TEXT NOT NULL,
        name TEXT NOT NULL,
        doc_json TEXT NOT NULL,
        rev INTEGER NOT NULL CHECK (rev > 0),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, id)
    ) STRICT, WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS programmes_by_time ON programmes (user_id, updated_at);

    CREATE TABLE IF NOT EXISTS programme_runs (
        user_id INTEGER NOT NULL,
        tracker_id TEXT NOT NULL,
        programme_id TEXT,
        doc_json TEXT NOT NULL,
        params_json TEXT NOT NULL,
        start_date TEXT NOT NULL,
        status TEXT NOT NULL,
        rev INTEGER NOT NULL CHECK (rev > 0),
        PRIMARY KEY (user_id, tracker_id),
        FOREIGN KEY (user_id, tracker_id) REFERENCES trackers (user_id, id) ON DELETE CASCADE
    ) STRICT, WITHOUT ROWID;

    CREATE TABLE IF NOT EXISTS run_changes (
        user_id INTEGER NOT NULL,
        tracker_id TEXT NOT NULL,
        seq INTEGER NOT NULL CHECK (seq >= 0),
        made_at INTEGER NOT NULL,
        from_date TEXT NOT NULL,
        change_json TEXT NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL,
        undone_by INTEGER CHECK (undone_by > seq),
        PRIMARY KEY (user_id, tracker_id, seq),
        FOREIGN KEY (user_id, tracker_id)
            REFERENCES programme_runs (user_id, tracker_id) ON DELETE CASCADE
    ) STRICT, WITHOUT ROWID;

    CREATE TABLE IF NOT EXISTS programme_days (
        user_id INTEGER NOT NULL,
        tracker_id TEXT NOT NULL,
        date TEXT NOT NULL,
        programme_week INTEGER CHECK (programme_week >= 1),
        items_json TEXT NOT NULL,
        sealed_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, tracker_id, date),
        FOREIGN KEY (user_id, tracker_id)
            REFERENCES programme_runs (user_id, tracker_id) ON DELETE CASCADE
    ) STRICT, WITHOUT ROWID;

    CREATE TABLE IF NOT EXISTS mark_events (
        id INTEGER PRIMARY KEY,
        user_id INTEGER NOT NULL,
        tracker_id TEXT NOT NULL,
        date TEXT NOT NULL,
        item_id TEXT NOT NULL,
        mark TEXT,
        entered_at INTEGER NOT NULL,
        source TEXT NOT NULL,
        late INTEGER NOT NULL CHECK (late IN (0, 1)),
        FOREIGN KEY (user_id, tracker_id)
            REFERENCES programme_runs (user_id, tracker_id) ON DELETE CASCADE
    ) STRICT;
    CREATE INDEX IF NOT EXISTS mark_events_by_day ON mark_events (user_id, tracker_id, date);
    """,
    # The shared library (docs/specs/2026-11-19-shared-library.md §3, §4). An account with
    # `admin` publishes a snapshot of one of its programmes; publishing the same one again
    # replaces it, by (published_by, source_id). The snapshot is no account's data: deleting the
    # admin's account keeps it, with `published_by` NULL.
    """
    ALTER TABLE users ADD COLUMN admin INTEGER NOT NULL DEFAULT 0 CHECK (admin IN (0, 1));

    CREATE TABLE shared_programmes (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        doc_json TEXT NOT NULL,
        rev INTEGER NOT NULL CHECK (rev > 0),
        published_by INTEGER REFERENCES users (id) ON DELETE SET NULL,
        source_id TEXT,
        published_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
    ) STRICT;
    CREATE UNIQUE INDEX shared_programmes_by_source ON shared_programmes (published_by, source_id);
    CREATE INDEX shared_programmes_by_time ON shared_programmes (updated_at);
    """,
    # Item details by week (D1): an item's notes and details belong to weeks, as its plan does.
    # The table is built again, as in step 14, with `week` in its key and a CHECK that it is a
    # Monday `YYYY-MM-DD`. Each row keeps its document and revision. It goes in at its section's
    # first plan or tick week, as that week's Monday (a key that isn't a date doesn't count), or
    # at this week's Monday (UTC) for a section with neither (D3). A week with no row of its own
    # reads the earliest when none is earlier, so every week shows what it showed before.
    #
    # It runs again from whatever a run outside its transaction could leave. While the old table
    # is there, a leftover copy is emptied and filled again, since older code may have written the
    # old table since. Once the old table is gone, the copy holds every row: an empty stand-in
    # lets the copy statement run, and is dropped. A finished step is not run again: it commits
    # with the version bump. Run over its own result, it would copy each row onto itself while
    # every item has one row, and fail on its key, changing nothing, once an item has rows in two
    # weeks. REVERT_WEEK_DETAILS undoes it.
    """
    CREATE TABLE IF NOT EXISTS item_details_new (
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        section TEXT NOT NULL,
        item_id TEXT NOT NULL,
        week TEXT NOT NULL CHECK (date(week) IS week AND strftime('%w', week) = '1'),
        details_json TEXT NOT NULL,
        rev INTEGER NOT NULL CHECK (rev > 0),
        PRIMARY KEY (user_id, section, item_id, week)
    ) STRICT, WITHOUT ROWID;
    DELETE FROM item_details_new
    WHERE EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'item_details');
    CREATE TABLE IF NOT EXISTS item_details (
        user_id INTEGER NOT NULL,
        section TEXT NOT NULL,
        item_id TEXT NOT NULL,
        details_json TEXT NOT NULL,
        rev INTEGER NOT NULL
    ) STRICT;

    INSERT INTO item_details_new (user_id, section, item_id, week, details_json, rev)
    SELECT d.user_id, d.section, d.item_id,
        coalesce(
            (
                SELECT date(min(w.week), '-6 days', 'weekday 1')
                FROM (
                    SELECT week FROM plans WHERE user_id = d.user_id AND section = d.section
                    UNION ALL
                    SELECT week FROM ticks WHERE user_id = d.user_id AND section = d.section
                ) AS w
                WHERE date(w.week) IS w.week
            ),
            date('now', '-6 days', 'weekday 1')
        ),
        d.details_json, d.rev
    FROM item_details AS d;

    DROP TABLE item_details;
    ALTER TABLE item_details_new RENAME TO item_details;
    """,
    # Counted sets (K198): a strength or mobility item with sets, 1 or more (K207), counts one set
    # a press. The day keeps its mark, so every reader goes on reading the masks; the count sits
    # beside it in `counts`, seven 5-bit counts, day d in bits 5d to 5d + 4. Each mark event
    # records the day's count in `sets`, NULL for none. Both only add a column, so every stored
    # row reads as having no count, and older code reads the tables unchanged.
    """
    ALTER TABLE ticks ADD COLUMN counts INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE mark_events ADD COLUMN sets INTEGER;
    """,
    # The press animation (K206), saved with the account. NULL is unpicked, and every saved row
    # reads so: each device then plays Pop, or None under reduced motion (K205). It only adds a
    # column, so older code reads the table unchanged.
    """
    ALTER TABLE settings ADD COLUMN press_animation TEXT
        CHECK (press_animation IN ('pop', 'wiggle', 'stardust', 'explosion', 'fireworks',
            'whirlpool', 'stamp', 'splat', 'ripple', 'random', 'none'));
    """,
    # Who may ask (docs/api.md §3.2). Sign-up is open and Ask is paid for, so an account asks
    # only once `tracker-admin ask` lets it. Every account there before this step keeps Ask, as
    # it had it; every account made after it starts without. It only adds a column, so older
    # code reads the table unchanged.
    """
    ALTER TABLE users ADD COLUMN ask INTEGER NOT NULL DEFAULT 0 CHECK (ask IN (0, 1));
    UPDATE users SET ask = 1;
    """,
    # Guest accounts, the visitor demo (docs/api.md §4): `guest_until` is when the guest ends,
    # `guest_client` the client that made it, as lockout counts clients, for the per-client
    # limit. Both NULL for a member, as every account already here reads. It only adds, so older
    # code reads the table unchanged.
    """
    ALTER TABLE users ADD COLUMN guest_until INTEGER;
    ALTER TABLE users ADD COLUMN guest_client TEXT;
    CREATE INDEX users_by_guest_until ON users (guest_until);
    """,
    # Rest days (K218): per tracker and week, a 7-bit mask of the days marked as rest, Monday in
    # bit 0. A row goes with its user, as ticks do (a tracker is ended, never deleted), and a week
    # with no rest day has no row. Rest days (Band or Name only) and Rest day colour are saved
    # with the account: saved settings read Band and Green, as the app shows them before a pick.
    # The two columns have no CHECK (K222): the API checks them, so a new colour needs no table
    # rebuild. The table is made IF NOT EXISTS, and the step only adds, so older code reads every
    # table unchanged.
    """
    CREATE TABLE IF NOT EXISTS rest_days (
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        section TEXT NOT NULL,
        week TEXT NOT NULL,
        days INTEGER NOT NULL CHECK (days BETWEEN 0 AND 127),
        PRIMARY KEY (user_id, section, week)
    ) STRICT, WITHOUT ROWID;
    ALTER TABLE settings ADD COLUMN rest_look TEXT NOT NULL DEFAULT 'band';
    ALTER TABLE settings ADD COLUMN rest_colour TEXT NOT NULL DEFAULT 'green';
    """,
    # The week view: the days the week shows, Mon-Sun (`week`), Last 7 days (`last7`) or Last 14
    # days (`last14`), saved with the account. Saved settings take Mon-Sun, the week the app
    # showed, as a file without one reads. It only adds a column, so older code reads the table
    # unchanged.
    """
    ALTER TABLE settings ADD COLUMN week_view TEXT NOT NULL DEFAULT 'week'
        CHECK (week_view IN ('week', 'last7', 'last14'));
    """,
    # A plan's day values (docs/api.md §3, Day values): for Monday to Saturday, the fields of each
    # item whose value that day differs from the item's own in `items_json`, which holds the
    # values in force at the end of the week, Sunday's. NULL is a week with none, as every stored
    # plan reads: the same all week. It only adds a column, so older code reads the table
    # unchanged.
    """
    ALTER TABLE plans ADD COLUMN days_json TEXT;
    """,
    # Shade even weeks, saved with the account: 1 shades the even-numbered weeks in Last 7 days,
    # Last 14 days and the phone's strip, 0 does not. NULL is not set, as every account already
    # here reads: the app shows no shade. It only adds a column, so older code reads the table
    # unchanged.
    """
    ALTER TABLE settings ADD COLUMN shade_weeks INTEGER CHECK (shade_weeks IN (0, 1));
    """,
    # How the activity page sets its sections apart, saved with the account (the Labs tab):
    # tiles, dividers or bands. NULL is not set, as every account already here reads: tiles. It
    # only adds a column, so older code reads the table unchanged.
    """
    ALTER TABLE settings ADD COLUMN section_look TEXT
        CHECK (section_look IN ('tiles', 'dividers', 'bands'));
    """,
    # Names under the icons, saved with the account (the Labs tab): 1 shows each icon's name
    # under it in the bar and the week band, 0 does not. NULL is not set, as every account already
    # here reads: icons only. It only adds a column, so older code reads the table unchanged.
    """
    ALTER TABLE settings ADD COLUMN icon_names INTEGER CHECK (icon_names IN (0, 1));
    """,
    # The header experiment, saved with the account (the Labs tab, K350, K352, K353): Tracker name
    # as the title and Fill today's name, each 1 on and 0 off, and Today's border, `none` or a
    # colour. NULL is not set, as every account already here reads: off, None and off. The
    # border has no CHECK, as `rest_colour` has none (K222): another colour needs no table
    # rebuild, and a value this version doesn't know reads as not set. The three columns and the
    # version bump commit together, so a step cut short leaves none of them. It only adds
    # columns, so older code reads the table unchanged.
    """
    ALTER TABLE settings ADD COLUMN name_title INTEGER CHECK (name_title IN (0, 1));
    ALTER TABLE settings ADD COLUMN today_border TEXT;
    ALTER TABLE settings ADD COLUMN today_fill INTEGER CHECK (today_fill IN (0, 1));
    """,
    # The text sizes, saved with the account (the Labs tab, K391): the activity names' and the
    # sidebar's, each a share in percent of the size they had. NULL is not set, as every account
    # already here reads: the app's own default. Neither has a CHECK, as `today_border` has none:
    # another range needs no table rebuild, and a size outside this version's reads as not set.
    # It only adds columns, so older code reads the table unchanged.
    """
    ALTER TABLE settings ADD COLUMN name_size INTEGER;
    ALTER TABLE settings ADD COLUMN sidebar_size INTEGER;
    """,
    # Where the activity page shows an activity's group, saved with the account (the Labs tab,
    # K407, K408): `name`, in brackets after its name, or `section`, a Group section of its own.
    # NULL is not set, as every account already here reads: the name line. It only adds a column,
    # so older code reads the table unchanged.
    """
    ALTER TABLE settings ADD COLUMN group_layout TEXT
        CHECK (group_layout IN ('name', 'section'));
    """,
    # The size of the whole interface on a laptop or desktop, saved with the account (the Labs tab,
    # K410): a whole percent of its size. NULL is not set, as every account already here reads:
    # the app uses 100. No CHECK, as the text sizes (step 32). It only adds a column, so older code
    # reads the table unchanged.
    """
    ALTER TABLE settings ADD COLUMN ui_size INTEGER;
    """,
    # Recommended days' colour, saved with the account (the Labs tab, K416): `none` or a colour.
    # NULL is not set, as every account already here reads: Violet. It has no CHECK, as
    # `today_border` has none (K222). The days themselves are a key of `item_details`' documents
    # (K415), which needs no step. It only adds a column, so older code reads the table unchanged.
    """
    ALTER TABLE settings ADD COLUMN recommended_colour TEXT;
    """,
    # How many clicks of a mouse wheel, at a tracker's edge, move on to the next, saved with the
    # account (the Labs tab, K420). NULL is not set, as every account already here reads: the app
    # uses its own default (K436: 2). No CHECK, as the text sizes (step 32). It only adds a column,
    # so older code reads the table unchanged.
    """
    ALTER TABLE settings ADD COLUMN wheel_clicks INTEGER;
    """,
    # A tracker's colour (K434): the line under its name, one of `shapes.TRACKER_COLOURS`. NULL is
    # none, as every tracker already here reads. No CHECK, as `recommended_colour` (step 35):
    # another colour needs no table rebuild, and a value this version doesn't know reads as none.
    # It only adds a column, so older code reads the table unchanged.
    """
    ALTER TABLE trackers ADD COLUMN colour TEXT;
    """,
    # Where the Today screen has each tracker's name, saved with the account (the Labs tab, K438):
    # `beside` its activities or `above` them. NULL is not set, as every account already here reads:
    # the app uses its own default. No CHECK, as `recommended_colour` (step 35). It only adds a
    # column, so older code reads the table unchanged.
    """
    ALTER TABLE settings ADD COLUMN today_layout TEXT;
    """,
    # How much of the page Today's tiles may take, saved with the account (the Labs tab, K440): 50,
    # 75 or 100 percent. NULL is not set, as every account already here reads: the app uses 75. No
    # CHECK, as the text sizes (step 32). Nothing reads step 38's `today_layout` any more; it stays,
    # so the code before this one can run again on the same database.
    """
    ALTER TABLE settings ADD COLUMN today_width INTEGER;
    """,
    # A finished run's summary, so that a read of the state doesn't replay the run
    # (`run_store._kept_summary`). NULL is not kept yet: the next read makes it. Code from before
    # this step can run on the same database, since a change it makes moves the run's `rev`, and a
    # summary of another `rev` isn't read.
    """
    ALTER TABLE programme_runs ADD COLUMN summary_json TEXT;
    """,
    # How many columns the Today screen's planned tile has, saved with the account (the Labs tab,
    # K509): 1 or 2. NULL is not set, as every account already here reads: the app uses one. No
    # CHECK, as `today_width` (step 39). It only adds a column, so older code reads the table
    # unchanged.
    """
    ALTER TABLE settings ADD COLUMN today_columns INTEGER;
    """,
    # 42: the order of the programmes (docs/specs/2027-01-01-programme-order.md). A row an
    # account: the order as `base_date` begins and the changes from that day on, and a row for
    # each planned day before it. Only new tables, so older code runs beside them.
    """
    CREATE TABLE IF NOT EXISTS programme_orders (
        user_id INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
        from_date TEXT NOT NULL,
        base_date TEXT NOT NULL,
        state_json TEXT NOT NULL,
        edits_json TEXT NOT NULL,
        spans_json TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS programme_order_days (
        user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        tracker_id TEXT NOT NULL,
        items_json TEXT NOT NULL,
        PRIMARY KEY (user_id, date)
    ) STRICT, WITHOUT ROWID;
    """,
]
SCHEMA_VERSION = len(MIGRATIONS)

#: Undoes step 16, the trackers, for a rollback to the code before it: run it in one
#: transaction, then start the older API. The daily targets need nothing, since the settings
#: kept them in step. Rows of trackers made since stay in plans, ticks and item_details, where
#: older code never reads them. `tests/test_db.py` checks it gives back the schema and rows of
#: version 15. It undoes step 16 only: a database past it has each later step undone first.
REVERT_TRACKERS = """
UPDATE settings
SET item_sections = json_set(
    json_remove(item_sections, '$.strength'),
    '$.exercise',
    json(json_extract(item_sections, '$.strength'))
)
WHERE CASE WHEN json_valid(item_sections) THEN
    CASE WHEN json_type(item_sections) = 'object' THEN
        json_type(item_sections, '$.strength') IN ('object', 'array')
    END
END;
DROP TRIGGER users_get_trackers;
DROP TABLE trackers;
PRAGMA user_version = 15;
"""

#: Undoes step 20, details by week, for a rollback to the code before it: run it in one
#: transaction, then start the older API. Each item keeps its latest week's row, its document and
#: revision, a cleared one included, under the old key. An item's other weeks are lost, so edits
#: made since to its earlier weeks are gone. `tests/test_db.py` checks it gives back the schema
#: and rows of version 19. It undoes step 20 only: a database past it has each later step undone
#: first.
REVERT_WEEK_DETAILS = """
ALTER TABLE item_details RENAME TO item_details_by_week;
CREATE TABLE item_details (
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    section TEXT NOT NULL,
    item_id TEXT NOT NULL,
    details_json TEXT NOT NULL,
    rev INTEGER NOT NULL CHECK (rev > 0),
    PRIMARY KEY (user_id, section, item_id)
) STRICT, WITHOUT ROWID;
INSERT INTO item_details (user_id, section, item_id, details_json, rev)
SELECT user_id, section, item_id, details_json, rev
FROM (
    SELECT *, row_number() OVER (
        PARTITION BY user_id, section, item_id ORDER BY week DESC
    ) AS n
    FROM item_details_by_week
)
WHERE n = 1;
DROP TABLE item_details_by_week;
PRAGMA user_version = 19;
"""


def connect(path: Path) -> sqlite3.Connection:
    """A connection in autocommit mode: writes that must be atomic use `transaction`."""
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, timeout=5, autocommit=True, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 5000")
    conn.execute("PRAGMA synchronous = NORMAL")
    return conn


@contextmanager
def transaction(conn: sqlite3.Connection) -> Iterator[sqlite3.Connection]:
    """BEGIN IMMEDIATE, so a read-check-write sequence holds the write lock from its first read.

    Inside a transaction already, a savepoint instead: its work commits with the outer
    transaction, and a failure undoes its own work and goes on up. So a caller can make several
    writes that each open one commit as one, as a guest's creation and its seed do (§4)."""
    if conn.in_transaction:
        conn.execute("SAVEPOINT nested")
        try:
            yield conn
        except BaseException:
            conn.execute("ROLLBACK TO nested")
            conn.execute("RELEASE nested")
            raise
        conn.execute("RELEASE nested")
        return
    conn.execute("BEGIN IMMEDIATE")
    try:
        yield conn
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    conn.execute("COMMIT")


def need_transaction(conn: sqlite3.Connection) -> None:
    """Refuse a write that must be part of its caller's `transaction`: in autocommit mode each of
    its statements would be saved on its own, and a failure half-way would leave the first ones."""
    if not conn.in_transaction:
        raise RuntimeError("this write needs its caller's transaction")


@contextmanager
def reading(conn: sqlite3.Connection) -> Iterator[sqlite3.Connection]:
    """One read transaction, so every statement in it sees the database at the same moment. In
    autocommit mode each statement sees its own, and another device's save can land between two.
    It takes no write lock, so nothing waits for it. It is for reads only: a write that must follow
    a read belongs in `transaction`. Inside a transaction already, the reads are part of that
    one."""
    if conn.in_transaction:
        yield conn
        return
    conn.execute("BEGIN")
    try:
        yield conn
    finally:
        conn.execute("ROLLBACK")  # it wrote nothing: this only lets go of the snapshot


def _use_wal(conn: sqlite3.Connection, attempts: int = 50) -> None:
    """Switch the file to WAL. The switch needs an exclusive lock that the busy timeout does not
    wait for, so a connection racing another one at startup retries briefly."""
    for attempt in range(attempts):
        try:
            if conn.execute("PRAGMA journal_mode = WAL").fetchone()[0] == "wal":
                return
        except sqlite3.OperationalError as e:
            if "locked" not in str(e) or attempt == attempts - 1:
                raise
        time.sleep(0.05)
    raise sqlite3.OperationalError("could not switch the database to WAL")


def migrate(conn: sqlite3.Connection) -> None:
    """Bring the schema to SCHEMA_VERSION; each step and its version bump commit together.

    The version is read under the write lock, so the API and `tracker-admin` starting at the same
    time cannot both apply a step.
    """
    _use_wal(conn)
    while True:
        with transaction(conn):
            version: int = conn.execute("PRAGMA user_version").fetchone()[0]
            if version >= len(MIGRATIONS):
                return
            # Outside LEGACY_TRANSACTION_CONTROL, executescript leaves the transaction open.
            conn.executescript(f"{MIGRATIONS[version]}; PRAGMA user_version = {version + 1};")

import json
import sqlite3
from pathlib import Path

import pytest

from tracker_api.db import SCHEMA_VERSION, connect, migrate, transaction

from .fixtures import setting_values


def test_migrates_a_fresh_database_once(tmp_path: Path) -> None:
    c = connect(tmp_path / "f.db")
    migrate(c)
    migrate(c)  # a second run is a no-op
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    tables = {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    tables_wanted = {"users", "sessions", "invites", "settings", "plans", "ticks"}
    assert tables_wanted | {"api_tokens", "item_details"} <= tables
    c.close()


def _step_of(marker: str) -> int:
    """The index of the one step whose SQL holds `marker`, wherever a merge has put it."""
    from tracker_api import db

    (step,) = [i for i, sql in enumerate(db.MIGRATIONS) if marker in sql]
    return step


TOKENS_STEP = "CREATE TABLE IF NOT EXISTS api_tokens"
DETAILS_STEP = "INSERT OR IGNORE INTO item_details"
SECTIONS_STEP = "ADD COLUMN item_sections"
GOALS_STEP = "ADD COLUMN goals"
ASK_LOG_STEP = "CREATE TABLE ask_log"
ASK_HISTORY_STEP = "CREATE TABLE ask_conversations"
OAUTH_STEP = "CREATE TABLE oauth_grants"
DAILY_GOAL_STEP = "ADD COLUMN daily_goal"
SECTION_CHECK_STEP = "CREATE TABLE plans_new"
LIMITS_STEP = "ADD COLUMN limits"
TRACKERS_STEP = "CREATE TABLE trackers"
WEEK_TITLE_STEP = "ADD COLUMN week_title"
PROGRAMMES_STEP = "CREATE TABLE IF NOT EXISTS programmes"
SHARED_STEP = "CREATE TABLE shared_programmes"
WEEK_DETAILS_STEP = "CREATE TABLE IF NOT EXISTS item_details_new"
COUNTS_STEP = "ADD COLUMN counts"
PRESS_ANIMATION_STEP = "ADD COLUMN press_animation"
ASK_ACCESS_STEP = "ADD COLUMN ask INTEGER"
GUEST_STEP = "ADD COLUMN guest_until"
REST_DAYS_STEP = "CREATE TABLE IF NOT EXISTS rest_days"
WEEK_VIEW_STEP = "ADD COLUMN week_view"
PLAN_DAYS_STEP = "ADD COLUMN days_json"
SHADE_WEEKS_STEP = "ADD COLUMN shade_weeks"
SECTION_LOOK_STEP = "ADD COLUMN section_look"
ICON_NAMES_STEP = "ADD COLUMN icon_names"
HEADER_LABS_STEP = "ADD COLUMN name_title"
TEXT_SIZES_STEP = "ADD COLUMN name_size"
GROUP_LAYOUT_STEP = "ADD COLUMN group_layout"
UI_SIZE_STEP = "ADD COLUMN ui_size"
RECOMMENDED_COLOUR_STEP = "ADD COLUMN recommended_colour"
WHEEL_CLICKS_STEP = "ADD COLUMN wheel_clicks"
TRACKER_COLOUR_STEP = "ALTER TABLE trackers ADD COLUMN colour"
TODAY_LAYOUT_STEP = "ADD COLUMN today_layout"
TODAY_WIDTH_STEP = "ADD COLUMN today_width"
RUN_SUMMARY_STEP = "ADD COLUMN summary_json"
TODAY_COLUMNS_STEP = "ADD COLUMN today_columns"
ORDER_STEP = "CREATE TABLE IF NOT EXISTS programme_orders"


def migrate_through(c: sqlite3.Connection, marker: str, monkeypatch: pytest.MonkeyPatch) -> None:
    """Migrate `c` up to and including the step holding `marker`, and no further."""
    from tracker_api import db

    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(marker) + 1])
    db.migrate(c)
    monkeypatch.undo()


def test_steps_are_numbered_as_the_docs_say() -> None:
    """Schema 6 adds API tokens, 7 item details, 8 the item pages' arrangement, 9 My goals,
    10 Ask's caps, 11 Ask's history, 12 OAuth connections, 13 Daily goal, 14 plans and ticks
    without a CHECK on the section, for Cardio, 15 the limits note, 16 the trackers, 17 the
    week title, 18 the programmes, 19 the shared library, 20 item details by week, 21 counted
    sets, 22 the press animation, 23 who may ask, 24 guest accounts, 25 rest days, 26 the
    week view, 27 the plans' day values, 28 Shade even weeks, 29 the section look, 30 Names
    under the icons, 31 the header experiment's three Labs settings, 32 the text sizes, 33
    the group layout, 34 the interface's size, 35 recommended days' colour, 36 the wheel's
    clicks, 37 the trackers' colours, 38 the Today screen's layout, 39 its
    tiles' width, 40 a finished run's summary, 41 the columns of Today's planned tile and 42
    the programmes' order (docs/api.md §2)."""
    assert SCHEMA_VERSION == 42
    steps = (
        TOKENS_STEP,
        DETAILS_STEP,
        SECTIONS_STEP,
        GOALS_STEP,
        ASK_LOG_STEP,
        ASK_HISTORY_STEP,
        OAUTH_STEP,
        DAILY_GOAL_STEP,
        SECTION_CHECK_STEP,
        LIMITS_STEP,
        TRACKERS_STEP,
        WEEK_TITLE_STEP,
        PROGRAMMES_STEP,
        SHARED_STEP,
        WEEK_DETAILS_STEP,
        COUNTS_STEP,
        PRESS_ANIMATION_STEP,
        ASK_ACCESS_STEP,
        GUEST_STEP,
        REST_DAYS_STEP,
        WEEK_VIEW_STEP,
        PLAN_DAYS_STEP,
        SHADE_WEEKS_STEP,
        SECTION_LOOK_STEP,
        ICON_NAMES_STEP,
        HEADER_LABS_STEP,
        TEXT_SIZES_STEP,
        GROUP_LAYOUT_STEP,
        UI_SIZE_STEP,
        RECOMMENDED_COLOUR_STEP,
        WHEEL_CLICKS_STEP,
        TRACKER_COLOUR_STEP,
        TODAY_LAYOUT_STEP,
        TODAY_WIDTH_STEP,
        RUN_SUMMARY_STEP,
        TODAY_COLUMNS_STEP,
        ORDER_STEP,
    )
    assert [_step_of(m) + 1 for m in steps] == [*range(6, 43)]


def test_section_check_step_keeps_plans_and_ticks_and_takes_cardio(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 14 builds plans and ticks again without the CHECK on their section (K90): every row
    and every other constraint stays, and a cardio row, refused before, goes in."""
    from tracker_api import db

    c = connect(tmp_path / "f.db")
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(SECTION_CHECK_STEP)])
    db.migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 13
    c.executescript(
        """
        INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0);
        INSERT INTO plans VALUES (1, 'exercise', '2026-10-19', '[{"id":"pu"}]', 3),
            (1, 'diet', '2026-10-19', '[]', 1);
        INSERT INTO ticks (user_id, section, week, item_id, days, partial, missed, solid, hatch)
            VALUES (1, 'exercise', '2026-10-19', 'pu', 7, 2, 4, 1, 2),
            (1, 'diet', '2026-10-26', 'veg', 1, 0, 0, 0, 0);
        """
    )
    with pytest.raises(sqlite3.IntegrityError):
        c.execute("INSERT INTO plans VALUES (1, 'cardio', '2026-10-19', '[]', 1)")

    def rows() -> dict[str, list[tuple[object, ...]]]:
        return {
            t: sorted(tuple(r) for r in c.execute(f"SELECT * FROM {t}"))  # noqa: S608
            for t in ("plans", "ticks")
        }

    before = rows()
    migrate_through(c, SECTION_CHECK_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 14
    assert rows() == before
    c.execute("INSERT INTO plans VALUES (1, 'cardio', '2026-10-19', '[]', 1)")
    c.execute("INSERT INTO ticks VALUES (1, 'cardio', '2026-10-19', 'cy', 1, 0, 0, 0, 0)")
    # The other checks stay: a rev of 0, a mask past seven days, a kind outside the days' range.
    for bad in (
        "INSERT INTO plans VALUES (1, 'cardio', '2026-10-26', '[]', 0)",
        "INSERT INTO ticks VALUES (1, 'cardio', 'w', 'x', 128, 0, 0, 0, 0)",
        "INSERT INTO ticks VALUES (1, 'cardio', 'w', 'y', 1, 0, 0, 0, -1)",
        "INSERT INTO plans VALUES (1, 'cardio', '2026-10-19', '[]', 2)",
    ):
        with pytest.raises(sqlite3.IntegrityError):
            c.execute(bad)
    # They still go with their user, and stay strict and without rowid.
    sql = {
        r[0]: r[1] for r in c.execute("SELECT name, sql FROM sqlite_master WHERE type = 'table'")
    }
    for table in ("plans", "ticks"):
        assert "STRICT" in sql[table] and "WITHOUT ROWID" in sql[table]
        assert "section IN" not in sql[table]
    assert "plans_new" not in sql and "ticks_new" not in sql
    c.execute("DELETE FROM users WHERE id = 1")
    assert rows() == {"plans": [], "ticks": []}
    c.close()


OAUTH_TABLES = ("oauth_requests", "oauth_grants", "oauth_retired", "oauth_codes", "oauth_access")


def test_oauth_migration_keeps_every_row_of_a_populated_database(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A database at schema 11 with accounts, sessions, tokens, plans and Ask history keeps every
    row through step 12, which only adds the OAuth tables, empty."""
    from tracker_api import db

    c = connect(tmp_path / "f.db")
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(OAUTH_STEP)])
    db.migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 11
    c.executescript(
        """
        INSERT INTO users (id, username, password_hash, created_at, email_confirmed_at, disabled)
            VALUES (1, 'a@example.com', 'h', 0, 5, 0), (2, 'john', 'h2', 1, NULL, 1);
        INSERT INTO sessions (token_hash, user_id, created_at, last_seen, expires_at)
            VALUES ('s1', 1, 0, 0, 99), ('s2', 2, 0, 0, 99);
        INSERT INTO api_tokens VALUES ('t1', 1, 'laptop', 'abcdefgh', 'write', 3, 4),
            ('t2', 2, 'agent', 'ijklmnop', 'read', 5, NULL);
        INSERT INTO settings (user_id, accent, daily_pick, food_pick, item_sections, goals)
            VALUES (1, '#30d158', 3, 4, NULL, 'Run a 10k');
        INSERT INTO plans (user_id, section, week, items_json, rev)
            VALUES (1, 'exercise', '2026-10-19', '[{"id":"pu","name":"Push-ups"}]', 3);
        INSERT INTO ticks (user_id, section, week, item_id, days, partial, missed, solid, hatch)
            VALUES (1, 'exercise', '2026-10-19', 'pu', 7, 2, 4, 1, 2);
        INSERT INTO item_details VALUES (1, 'exercise', 'pu', '{"notes":"slow"}', 2);
        INSERT INTO ask_log (user_id, asked_at) VALUES (1, 10);
        INSERT INTO ask_conversations VALUES (1, 'c1', 'How was my week?', 10, 20);
        INSERT INTO ask_turns VALUES (1, 'c1', 0, 'How was it?', 'Fine.', 'end_turn', 10);
        """
    )
    tables = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    assert not set(OAUTH_TABLES) & set(tables)

    def snapshot() -> dict[str, list[tuple[object, ...]]]:
        return {
            t: sorted(tuple(r) for r in c.execute(f"SELECT * FROM {t}"))  # noqa: S608
            for t in tables
        }

    before = snapshot()
    assert sum(len(rows) for rows in before.values()) == 13
    # Up to step 12 alone: a later step may add a column to a row (13 does to settings).
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(OAUTH_STEP) + 1])
    db.migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 12
    assert snapshot() == before
    for table in OAUTH_TABLES:
        assert c.execute(f"SELECT count(*) FROM {table}").fetchone()[0] == 0  # noqa: S608
    c.close()


def test_oauth_tables_hold_hashes_and_go_with_their_user(conn: sqlite3.Connection) -> None:
    """Every OAuth row but a pending request hangs off a grant, which hangs off a user; deleting
    either takes the rest. A grant's scope is one of two, as a token's is."""
    columns = {
        t: [r["name"] for r in conn.execute(f"PRAGMA table_info({t})")] for t in OAUTH_TABLES
    }
    assert columns == {
        "oauth_requests": [
            "id_hash",
            "client_id",
            "client_name",
            "client_host",
            "redirect_uri",
            "code_challenge",
            "resource",
            "scope",
            "state",
            "created_at",
            "expires_at",
        ],
        "oauth_grants": [
            "id",
            "user_id",
            "client_id",
            "client_name",
            "client_host",
            "scope",
            "resource",
            "created_at",
            "expires_at",
            "last_used_at",
            "refresh_hash",
            "prev_refresh_hash",
            "grace_until",
            "grace_pair",
            "generation",
        ],
        "oauth_retired": ["grant_id", "refresh_hash"],
        "oauth_codes": [
            "code_hash",
            "grant_id",
            "client_id",
            "redirect_uri",
            "code_challenge",
            "resource",
            "expires_at",
            "redeemed_at",
        ],
        "oauth_access": ["token_hash", "grant_id", "created_at", "expires_at"],
    }
    conn.execute(
        "INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)"
    )
    grant = (
        "INSERT INTO oauth_grants (id, user_id, client_id, client_name, client_host, scope,"
        " resource, created_at, expires_at) VALUES (?, ?, 'c', 'n', 'h', ?, 'r', 0, 9)"
    )
    for bad in [("g", 2, "read"), ("g", 1, "admin")]:
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(grant, bad)
    conn.execute(grant, ("g", 1, "read"))
    conn.execute("INSERT INTO oauth_retired VALUES ('g', 'r1')")
    conn.execute("INSERT INTO oauth_codes VALUES ('c', 'g', 'c', 'u', 'x', 'r', 9, NULL)")
    conn.execute("INSERT INTO oauth_access VALUES ('a', 'g', 0, 9)")
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("INSERT INTO oauth_access VALUES ('b', 'nope', 0, 9)")
    conn.execute("DELETE FROM users WHERE id = 1")
    for table in ("oauth_grants", "oauth_retired", "oauth_codes", "oauth_access"):
        assert conn.execute(f"SELECT count(*) FROM {table}").fetchone()[0] == 0  # noqa: S608


def before_details(path: Path, monkeypatch: pytest.MonkeyPatch) -> sqlite3.Connection:
    """A database migrated to schema 6, the last one before item details, with two users."""
    from tracker_api import db

    c = connect(path)
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(DETAILS_STEP)])
    db.migrate(c)
    monkeypatch.undo()
    for uid in (1, 2):
        c.execute(
            "INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, 'h', 0)",
            (uid, f"u{uid}"),
        )
    return c


def add_plan(c: sqlite3.Connection, uid: int, section: str, week: str, items: object) -> None:
    text = items if isinstance(items, str) else json.dumps(items)
    c.execute("INSERT INTO plans VALUES (?, ?, ?, ?, 1)", (uid, section, week, text))


def details_rows(c: sqlite3.Connection) -> list[tuple[int, str, str, object, int]]:
    return sorted(
        (r[0], r[1], r[2], json.loads(r[3]), r[4])
        for r in c.execute("SELECT user_id, section, item_id, details_json, rev FROM item_details")
    )


# Shaped like the plans a real database holds, plus everything a hand-edit or an old bug could
# have left in `items_json`: the migration must finish and take each item's latest note.
DIRTY_PLANS: list[tuple[int, str, str, object]] = [
    (
        1,
        "exercise",
        "2026-10-05",
        [
            {"id": "pu", "name": "Push-ups", "reps": 10, "target": 4, "notes": "old"},
            {"id": "sq", "name": "Squats", "reps": 15, "target": 4, "notes": "squat note"},
            {"id": "kh", "name": "Halos", "reps": 8, "target": 2, "notes": "halos"},
        ],
    ),
    (
        1,
        "exercise",
        "2026-10-12",
        [
            {"id": "pu", "name": "Push-ups", "reps": 10, "target": 4, "notes": "  new \n\t"},
            "not an object",
            42,
            None,
            ["pu"],
            {"name": "No id", "notes": "orphan"},
            {"id": 7, "name": "Numeric id", "notes": "numeric"},
            {"id": "", "name": "Empty id", "notes": "empty id"},
            {"id": "x" * 129, "name": "Long id", "notes": "too long"},
            {"id": "nn", "notes": "no name"},
            # Blank, missing and non-string notes give way to an older week's.
            {"id": "sq", "name": "Squats", "reps": 15, "target": 4, "notes": " \n "},
            {"id": "kh", "name": "Halos", "reps": 8, "target": 2},
            {"id": "pl", "name": "Pull-ups", "reps": 3, "target": 3, "notes": 12},
            {"id": "be", "name": "Back", "reps": 3, "target": 3, "notes": {"text": "x"}},
            {"id": "be", "name": "Back", "reps": 3, "target": 3, "notes": None},
            # Duplicate ids in one week: the first with a note wins.
            {"id": "dup", "name": "A", "reps": 1, "target": 1, "notes": ""},
            {"id": "dup", "name": "B", "reps": 1, "target": 1, "notes": "second"},
            {"id": "dup", "name": "C", "reps": 1, "target": 1, "notes": "third"},
        ],
    ),
    # The latest week has no notes at all: the week before still counts.
    (1, "exercise", "2026-10-19", [{"id": "pu", "name": "Push-ups", "reps": 10, "target": 4}]),
    (1, "exercise", "2026-10-26", []),
    (1, "diet", "2026-09-28", [{"id": "veg", "name": "Vegetables", "target": 7, "notes": "Raw"}]),
    # Plans that are not an array of items are passed over, not read as items.
    (1, "diet", "2026-10-05", '{"veg": {"id": "veg", "name": "V", "notes": "an object"}}'),
    (1, "diet", "2026-10-12", '"a string"'),
    (1, "diet", "2026-10-19", "not json ["),
    (1, "diet", "2026-10-26", "null"),
    # Another user's same item id is their own row.
    (2, "exercise", "2026-10-12", [{"id": "pu", "name": "Push-ups", "notes": "bob's"}]),
]


def test_details_migration_lifts_each_items_latest_note(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from tracker_api.data import state

    c = before_details(tmp_path / "f.db", monkeypatch)
    for plan in DIRTY_PLANS:
        add_plan(c, *plan)
    migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    assert details_rows(c) == [
        (1, "diet", "veg", {"notes": "Raw"}, 1),
        (1, "exercise", "dup", {"notes": "second"}, 1),
        (1, "exercise", "kh", {"notes": "halos"}, 1),
        (1, "exercise", "pu", {"notes": "new"}, 1),
        (1, "exercise", "sq", {"notes": "squat note"}, 1),
        (2, "exercise", "pu", {"notes": "bob's"}, 1),
    ]
    # The plans themselves are untouched: their notes stay until each is next written.
    assert c.execute("SELECT count(*) FROM plans").fetchone()[0] == len(DIRTY_PLANS)
    # User 2's plans are clean, so the state reads (user 1's invalid items_json would not).
    # Step 20 puts the note at the section's first plan week, which every week reads.
    s = state(c, 2)
    assert s["exercise"]["details"] == {"pu": {"notes": "bob's"}}
    assert s["detailsByWeek"]["exercise"] == {"pu": {"2026-10-12": {"notes": "bob's"}}}
    assert s["detailRevsByWeek"]["exercise"] == {"pu": {"2026-10-12": 1}}
    c.close()


def test_details_migration_reruns_from_a_partial_state(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The table may already exist with rows in it: they are kept, and the rest are added."""
    from tracker_api import db

    c = before_details(tmp_path / "f.db", monkeypatch)
    add_plan(c, 1, "exercise", "2026-10-19", [{"id": "pu", "name": "P", "notes": "file"}])
    add_plan(c, 1, "exercise", "2026-10-12", [{"id": "sq", "name": "S", "notes": "squats"}])
    step = db.MIGRATIONS[_step_of(DETAILS_STEP)]
    c.executescript(step)  # a first run, without the version bump
    c.execute('UPDATE item_details SET details_json = \'{"notes":"edited"}\', rev = 4')
    c.execute("DELETE FROM item_details WHERE item_id = 'sq'")
    migrate(c)
    assert details_rows(c) == [
        (1, "exercise", "pu", {"notes": "edited"}, 4),
        (1, "exercise", "sq", {"notes": "squats"}, 1),
    ]
    c.executescript(step)  # and once more changes nothing
    assert len(details_rows(c)) == 2
    c.close()


def test_details_migration_on_an_empty_database(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    c = before_details(tmp_path / "f.db", monkeypatch)
    migrate(c)
    assert details_rows(c) == []
    c.close()


def test_item_sections_migration_adds_an_empty_column(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Migration 8: saved settings gain `item_sections`, NULL (every page as K65 lays it out)."""
    from tracker_api import db
    from tracker_api.data import load_settings

    c = connect(tmp_path / "f.db")
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(SECTIONS_STEP)])
    db.migrate(c)
    monkeypatch.undo()
    c.execute("INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)")
    c.execute("INSERT INTO settings VALUES (1, '#30d158', 4, 3)")
    db.migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    columns = {r["name"]: r for r in c.execute("PRAGMA table_info(settings)")}
    assert columns["item_sections"]["type"] == "TEXT"
    assert columns["item_sections"]["notnull"] == 0
    assert c.execute("SELECT item_sections FROM settings").fetchone()[0] is None
    assert load_settings(c, 1) == {
        "accent": "#30d158",
        "dailyPick": 4,
        "foodPick": 3,
        "goals": "",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    c.close()


def test_marks_migration_reads_existing_ticks_as_great(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A database at schema 1 keeps its ticks through step 2, and every one of them is `great`."""
    from tracker_api import db
    from tracker_api.week_store import load_tracked

    c = connect(tmp_path / "f.db")
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[:1])
    db.migrate(c)
    c.execute("INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)")
    c.execute("INSERT INTO ticks VALUES (1, 'exercise', '2026-10-19', 'pu', 5)")
    c.execute("INSERT INTO ticks VALUES (1, 'exercise', '2026-10-19', 'sq', 0)")
    monkeypatch.undo()
    db.migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    rows = [
        tuple(r)
        for r in c.execute("SELECT item_id, days, partial, missed, solid, hatch FROM ticks")
    ]
    assert sorted(rows) == [("pu", 5, 0, 0, 0, 0), ("sq", 0, 0, 0, 0, 0)]
    assert load_tracked(c, 1, "exercise", "2026-10-19")["log"] == {
        "2026-10-19": {
            "pu": ["great", None, "great", None, None, None, None],
            "sq": [None] * 7,
        }
    }
    c.close()


def test_goals_migration_gives_saved_settings_none(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Settings saved before My goals keep every value, and read as having no goals."""
    from tracker_api import db
    from tracker_api.data import load_settings

    c = connect(tmp_path / "f.db")
    # Found by its text, not its index, so a rebase that renumbers it needs no edit here.
    before = next(i for i, m in enumerate(db.MIGRATIONS) if "ADD COLUMN goals" in m)
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[:before])
    db.migrate(c)
    c.execute("INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)")
    c.execute(
        "INSERT INTO settings (user_id, accent, daily_pick, food_pick) VALUES (1, '#0a84ff', 5, 4)"
    )
    monkeypatch.undo()
    db.migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    assert load_settings(c, 1) == {
        "accent": "#0a84ff",
        "dailyPick": 5,
        "foodPick": 4,
        "goals": "",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    with pytest.raises(sqlite3.IntegrityError):
        c.execute("UPDATE settings SET goals = NULL")
    c.close()


def test_limits_migration_gives_saved_settings_none(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Settings saved before the limits note (K107) keep every value, My goals included, and read
    as having no limits note."""
    from tracker_api import db
    from tracker_api.data import load_settings

    c = connect(tmp_path / "f.db")
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(LIMITS_STEP)])
    db.migrate(c)
    monkeypatch.undo()
    c.execute("INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)")
    c.execute(
        "INSERT INTO settings (user_id, accent, daily_pick, food_pick, goals, daily_goal)"
        " VALUES (1, '#bf5af2', 6, 5, 'Run 5 km.', 0)"
    )
    db.migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    columns = {r["name"]: r for r in c.execute("PRAGMA table_info(settings)")}
    assert columns["limits"]["type"] == "TEXT"
    assert columns["limits"]["notnull"] == 1
    assert load_settings(c, 1) == {
        "accent": "#bf5af2",
        "dailyPick": 6,
        "foodPick": 5,
        "goals": "Run 5 km.",
        "limits": "",
        "dailyGoal": False,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    with pytest.raises(sqlite3.IntegrityError):
        c.execute("UPDATE settings SET limits = NULL")
    c.close()


def test_daily_goal_migration_turns_it_on_for_saved_settings(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Settings saved before Daily goal (K85) keep every value, and read with it on, as the app
    showed them: the targets and the met days."""
    from tracker_api import db
    from tracker_api.data import load_settings

    c = connect(tmp_path / "f.db")
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(DAILY_GOAL_STEP)])
    db.migrate(c)
    monkeypatch.undo()
    c.execute("INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)")
    c.execute(
        "INSERT INTO settings (user_id, accent, daily_pick, food_pick, goals)"
        " VALUES (1, '#bf5af2', 6, 5, 'Run 5 km.')"
    )
    db.migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    assert c.execute("SELECT daily_goal FROM settings").fetchone()[0] == 1
    assert load_settings(c, 1) == {
        "accent": "#bf5af2",
        "dailyPick": 6,
        "foodPick": 5,
        "goals": "Run 5 km.",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    for bad in ("NULL", "2", "'yes'"):
        with pytest.raises(sqlite3.IntegrityError):
            c.execute(f"UPDATE settings SET daily_goal = {bad}")  # noqa: S608
    c.close()


def test_week_title_migration_gives_saved_settings_dates(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Settings saved before the week title (K131) keep every value, and read as dates, the title
    the app showed. The CHECK takes "dates" and "number" only."""
    from tracker_api import db
    from tracker_api.data import load_settings

    c = connect(tmp_path / "f.db")
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(WEEK_TITLE_STEP)])
    db.migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 16
    c.execute("INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)")
    c.execute(
        "INSERT INTO settings (user_id, accent, daily_pick, food_pick, goals, limits, daily_goal)"
        " VALUES (1, '#bf5af2', 6, 5, 'Run 5 km.', 'Knees.', 0)"
    )
    db.migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    assert c.execute("SELECT week_title FROM settings").fetchone()[0] == "dates"
    assert load_settings(c, 1) == {
        "accent": "#bf5af2",
        "dailyPick": 6,
        "foodPick": 5,
        "goals": "Run 5 km.",
        "limits": "Knees.",
        "dailyGoal": False,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    c.execute("UPDATE settings SET week_title = 'number'")
    number = load_settings(c, 1)
    assert number is not None and number["weekTitle"] == "number"
    for bad in ("NULL", "'weeks'", "'Number'", "1"):
        with pytest.raises(sqlite3.IntegrityError):
            c.execute(f"UPDATE settings SET week_title = {bad}")  # noqa: S608
    c.close()


def test_a_fresh_database_gives_new_settings_dates(conn: sqlite3.Connection) -> None:
    """On a fresh schema the column is there, TEXT and NOT NULL, and a settings row written
    without it reads as dates."""
    columns = {r["name"]: r for r in conn.execute("PRAGMA table_info(settings)")}
    assert columns["week_title"]["type"] == "TEXT"
    assert columns["week_title"]["notnull"] == 1
    assert columns["week_title"]["dflt_value"] == "'dates'"
    conn.execute(
        "INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)"
    )
    conn.execute("INSERT INTO settings (user_id, accent, daily_pick) VALUES (1, '#30d158', 3)")
    assert conn.execute("SELECT week_title FROM settings").fetchone()[0] == "dates"


def test_ask_log_holds_times_only_and_goes_with_its_user(tmp_path: Path) -> None:
    """The Ask cap's log: who asked and when, and nothing of what was asked."""
    c = connect(tmp_path / "f.db")
    migrate(c)
    columns = [r["name"] for r in c.execute("PRAGMA table_info(ask_log)")]
    assert columns == ["id", "user_id", "asked_at"]
    indexes = {r["name"] for r in c.execute("PRAGMA index_list(ask_log)")}
    assert {"ask_log_by_user", "ask_log_by_time"} <= indexes
    c.execute("INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)")
    c.execute("INSERT INTO ask_log (user_id, asked_at) VALUES (1, 100)")
    c.execute("DELETE FROM users WHERE id = 1")
    assert c.execute("SELECT COUNT(*) FROM ask_log").fetchone()[0] == 0
    c.close()


def test_ask_history_is_text_per_account_and_goes_with_its_user(tmp_path: Path) -> None:
    """Ask's history: conversations keyed by account and id, and text-only turns that go with
    their conversation, which goes with its user."""
    c = connect(tmp_path / "f.db")
    migrate(c)
    conversation = [r["name"] for r in c.execute("PRAGMA table_info(ask_conversations)")]
    assert conversation == ["user_id", "id", "title", "created_at", "updated_at"]
    turn = [r["name"] for r in c.execute("PRAGMA table_info(ask_turns)")]
    assert turn == ["user_id", "conversation_id", "seq", "question", "answer", "stop", "asked_at"]
    for uid in (1, 2):
        c.execute(
            "INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, 'h', 0)",
            (uid, f"u{uid}"),
        )
    # The same id in two accounts is two conversations: an import never meets another's.
    for uid in (1, 2):
        c.execute(
            "INSERT INTO ask_conversations VALUES (?, 'c1', 'How was my week?', 10, 20)", (uid,)
        )
        c.execute(
            "INSERT INTO ask_turns VALUES (?, 'c1', 0, 'How was it?', 'Fine.', 'end_turn', 10)",
            (uid,),
        )
    bad = [
        # No answer is kept with a turn that didn't end with one.
        "INSERT INTO ask_turns VALUES (1, 'c1', 1, 'q', 'Half an answer', 'cancelled', 11)",
        "INSERT INTO ask_turns VALUES (1, 'c1', 1, 'q', '', 'thinking', 11)",
        "INSERT INTO ask_turns VALUES (1, 'c1', 0, 'q', '', 'error', 11)",  # the same seq
        "INSERT INTO ask_turns VALUES (1, 'c2', 0, 'q', '', 'error', 11)",  # no such conversation
        "INSERT INTO ask_turns VALUES (1, 'c1', -1, 'q', '', 'error', 11)",
        "INSERT INTO ask_conversations VALUES (3, 'c1', 't', 0, 0)",  # no such user
    ]
    for sql in bad:
        with pytest.raises(sqlite3.IntegrityError):
            c.execute(sql)
    c.execute("INSERT INTO ask_turns VALUES (1, 'c1', 1, 'q', '', 'refused', 11)")
    c.execute("DELETE FROM ask_conversations WHERE user_id = 1")
    assert [tuple(r) for r in c.execute("SELECT user_id FROM ask_turns")] == [(2,)]
    c.execute("DELETE FROM users WHERE id = 2")
    for table in ("ask_conversations", "ask_turns"):
        assert c.execute(f"SELECT count(*) FROM {table}").fetchone()[0] == 0  # noqa: S608
    c.close()


def _api_tokens_step() -> int:
    """The index of the step that adds `api_tokens`, wherever a rebase has put it."""
    from tracker_api import db

    return next(i for i, sql in enumerate(db.MIGRATIONS) if "api_tokens" in sql)


def _snapshot(c: sqlite3.Connection) -> dict[str, list[tuple[object, ...]]]:
    tables = [
        r[0]
        for r in c.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name != 'api_tokens'"
        )
    ]
    return {
        t: sorted(tuple(r) for r in c.execute(f"SELECT * FROM {t}"))  # noqa: S608
        for t in tables
    }


def test_api_tokens_step_keeps_every_row(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """A populated database at the step before `api_tokens` keeps every row through it, and the
    step can run a second time."""
    from tracker_api import db

    step = _api_tokens_step()
    c = connect(tmp_path / "f.db")
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[:step])
    db.migrate(c)
    c.executescript(
        """
        INSERT INTO users (id, username, password_hash, created_at, email_confirmed_at)
            VALUES (1, 'a@example.com', 'h', 0, 5), (2, 'john', 'h2', 1, NULL);
        INSERT INTO sessions (token_hash, user_id, created_at, last_seen, expires_at)
            VALUES ('s1', 1, 0, 0, 99), ('s2', 2, 0, 0, 99);
        INSERT INTO invites (token_hash, kind, username, user_id, created_at, expires_at, mailed)
            VALUES ('i1', 'reset', 'john', 2, 0, 9, 1),
                   ('i2', 'invite', 'b@example.com', NULL, 0, 9, 0);
        INSERT INTO confirmations (token_hash, user_id, created_at, expires_at)
            VALUES ('c1', 1, 0, 9);
        INSERT INTO mail_log (user_id, kind, sent_at) VALUES (1, 'confirm', 3);
        INSERT INTO settings (user_id, accent, daily_pick, food_pick) VALUES (1, '#30d158', 3, 4);
        INSERT INTO plans (user_id, section, week, items_json, rev)
            VALUES (1, 'exercise', '2026-10-19', '[{"id":"pu","name":"Push-ups"}]', 3);
        INSERT INTO ticks (user_id, section, week, item_id, days, partial, missed, solid, hatch)
            VALUES (1, 'exercise', '2026-10-19', 'pu', 7, 2, 4, 1, 2);
        """
    )
    before = _snapshot(c)
    assert sum(len(rows) for rows in before.values()) == 11
    assert "api_tokens" not in {r[0] for r in c.execute("SELECT name FROM sqlite_master")}
    # Up to the token step only: later steps add tables and columns of their own.
    monkeypatch.undo()
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: step + 1])
    db.migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == step + 1
    assert _snapshot(c) == before
    assert c.execute("SELECT count(*) FROM api_tokens").fetchone()[0] == 0
    c.executescript(db.MIGRATIONS[step])  # re-runnable: IF NOT EXISTS throughout
    assert _snapshot(c) == before
    c.close()


def test_connections_use_wal_and_foreign_keys(tmp_path: Path) -> None:
    c = connect(tmp_path / "f.db")
    migrate(c)
    assert c.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
    assert c.execute("PRAGMA foreign_keys").fetchone()[0] == 1
    c.close()


def test_deleting_a_user_cascades_to_their_rows(conn: sqlite3.Connection) -> None:
    conn.execute(
        "INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)"
    )
    conn.execute("INSERT INTO settings (user_id, accent, daily_pick) VALUES (1, '#30d158', 3)")
    conn.execute("INSERT INTO plans VALUES (1, 'exercise', '2026-10-19', '[]', 1, NULL)")
    conn.execute("INSERT INTO ticks VALUES (1, 'diet', '2026-10-19', 'veg', 5, 0, 0, 0, 0, 0)")
    conn.execute("INSERT INTO sessions VALUES ('t', 1, 0, 0, 0)")
    conn.execute("INSERT INTO confirmations VALUES ('c', 1, 0, 0, NULL)")
    conn.execute("INSERT INTO mail_log (user_id, kind, sent_at) VALUES (1, 'confirm', 0)")
    conn.execute("INSERT INTO item_details VALUES (1, 'exercise', 'pu', '2026-10-19', '{}', 1)")
    conn.execute("INSERT INTO api_tokens VALUES ('t', 1, 'laptop', 'abcdefgh', 'read', 0, NULL)")
    conn.execute("DELETE FROM users WHERE id = 1")
    tables = ("settings", "plans", "ticks", "sessions", "confirmations", "mail_log")
    tables_too = ("item_details", "api_tokens")
    for table in tables_too:
        assert conn.execute(f"SELECT count(*) FROM {table}").fetchone()[0] == 0  # noqa: S608
    for table in tables:
        assert conn.execute(f"SELECT count(*) FROM {table}").fetchone()[0] == 0  # noqa: S608


def test_constraints_reject_bad_rows(conn: sqlite3.Connection) -> None:
    conn.execute(
        "INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'Ann', 'h', 0)"
    )
    bad = [
        # Usernames are unique regardless of case.
        "INSERT INTO users (username, password_hash, created_at) VALUES ('ann', 'h', 0)",
        "INSERT INTO plans VALUES (1, 'exercise', '2026-10-19', '[]', 0, NULL)",
        "INSERT INTO ticks VALUES (1, 'diet', '2026-10-19', 'veg', 128, 0, 0, 0, 0, 0)",
        "INSERT INTO ticks VALUES (1, 'diet', '2026-10-19', 'veg', 1, 128, 0, 0, 0, 0)",
        "INSERT INTO ticks VALUES (1, 'diet', '2026-10-19', 'veg', 1, 0, -1, 0, 0, 0)",
        "INSERT INTO ticks VALUES (1, 'diet', '2026-10-19', 'veg', 1, 0, 0, 128, 0, 0)",
        "INSERT INTO ticks VALUES (1, 'diet', '2026-10-19', 'veg', 1, 0, 0, 0, -1, 0)",
        "INSERT INTO ticks VALUES (1, 'diet', '2026-10-19', 'veg', 1, 'x', 0, 0, 0, 0)",  # STRICT
        "INSERT INTO ticks VALUES (1, 'diet', '2026-10-19', 'veg', 1, 0, 0, 0, 0, NULL)",
        "INSERT INTO ticks VALUES (2, 'diet', '2026-10-19', 'veg', 1, 0, 0, 0, 0, 0)",  # no user
        # A reset link names its user; an invite does not.
        "INSERT INTO invites VALUES ('t', 'reset', 'Ann', NULL, 0, 0, NULL, 0)",
        "INSERT INTO invites VALUES ('t', 'invite', 'bob', 1, 0, 0, NULL, 0)",
        "INSERT INTO invites VALUES ('t', 'reset', 'Ann', 1, 0, 0, NULL, 2)",
        # Mail is logged against a user, as one of the two kinds.
        "INSERT INTO mail_log (user_id, kind, sent_at) VALUES (1, 'report', 0)",
        "INSERT INTO mail_log (user_id, kind, sent_at) VALUES (2, 'reset', 0)",
        "INSERT INTO confirmations VALUES ('c', 2, 0, 0, NULL)",
        # Item details: a positive revision, text JSON, a real user, a Monday.
        "INSERT INTO item_details VALUES (1, 'exercise', 'pu', '2026-10-19', '{}', 0)",
        "INSERT INTO item_details VALUES (1, 'exercise', 'pu', '2026-10-19', x'7b7d', 1)",
        "INSERT INTO item_details VALUES (2, 'exercise', 'pu', '2026-10-19', '{}', 1)",
        "INSERT INTO item_details VALUES (1, 'exercise', 'pu', NULL, '{}', 1)",
        # A token has one of two scopes and a name, belongs to a user, and its prefix is unique
        # per user.
        "INSERT INTO api_tokens VALUES ('t2', 1, 'n', 'p2', 'admin', 0, NULL)",
        "INSERT INTO api_tokens VALUES ('t2', 2, 'n', 'p2', 'read', 0, NULL)",
        "INSERT INTO api_tokens VALUES ('t2', 1, 'n', 'p1', 'write', 0, NULL)",
        "INSERT INTO api_tokens VALUES ('t2', 1, NULL, 'p2', 'read', 0, NULL)",
    ]
    conn.execute("INSERT INTO api_tokens VALUES ('t1', 1, 'n', 'p1', 'read', 0, NULL)")
    for sql in bad:
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(sql)


def test_item_details_take_any_section(conn: sqlite3.Connection) -> None:
    """F3: no CHECK on the section, so a fourth tracker needs no table rebuild; the API checks the
    section against the registry instead. Plans and ticks have none since step 14 either."""
    conn.execute(
        "INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)"
    )
    conn.execute("INSERT INTO item_details VALUES (1, 'stretching', 'hip', '2026-10-19', '{}', 1)")
    assert conn.execute("SELECT section FROM item_details").fetchone()[0] == "stretching"
    conn.execute("INSERT INTO plans VALUES (1, 'stretching', '2026-10-19', '[]', 1, NULL)")
    conn.execute(
        "INSERT INTO ticks VALUES (1, 'stretching', '2026-10-19', 'hip', 1, 0, 0, 0, 0, 0)"
    )


def test_a_nested_transaction_is_a_savepoint(conn: sqlite3.Connection) -> None:
    """Inside a transaction, `transaction` holds a savepoint: its work commits with the outer
    one, a failure inside it undoes only its own work, and the outer rollback undoes it all. So
    a guest's creation and its seed, whose steps each open one, commit as one (docs/api.md §4)."""
    conn.execute("CREATE TABLE t (x INTEGER) STRICT")
    with transaction(conn):
        conn.execute("INSERT INTO t VALUES (1)")
        with transaction(conn):
            conn.execute("INSERT INTO t VALUES (2)")
        with pytest.raises(RuntimeError), transaction(conn):
            conn.execute("INSERT INTO t VALUES (3)")
            raise RuntimeError
        assert conn.in_transaction
    assert [r[0] for r in conn.execute("SELECT x FROM t ORDER BY x")] == [1, 2]
    with pytest.raises(RuntimeError), transaction(conn):
        conn.execute("INSERT INTO t VALUES (4)")
        with transaction(conn):
            conn.execute("INSERT INTO t VALUES (5)")
        raise RuntimeError
    assert [r[0] for r in conn.execute("SELECT x FROM t ORDER BY x")] == [1, 2]
    assert not conn.in_transaction


def test_transaction_commits_or_rolls_back(conn: sqlite3.Connection) -> None:
    with transaction(conn):
        conn.execute("INSERT INTO users (username, password_hash, created_at) VALUES ('a', 'h', 0)")
    with pytest.raises(RuntimeError), transaction(conn):
        conn.execute("INSERT INTO users (username, password_hash, created_at) VALUES ('b', 'h', 0)")
        raise RuntimeError
    assert [r[0] for r in conn.execute("SELECT username FROM users")] == ["a"]


def test_a_failed_migration_leaves_the_version(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from tracker_api import db

    c = connect(tmp_path / "f.db")
    monkeypatch.setattr(db, "MIGRATIONS", ["CREATE TABLE a (x); CREATE TABLE a (x);"])
    with pytest.raises(sqlite3.OperationalError):
        db.migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 0
    assert c.execute("SELECT count(*) FROM sqlite_master WHERE name = 'a'").fetchone()[0] == 0
    c.close()


def test_concurrent_migrations_apply_each_step_once(tmp_path: Path) -> None:
    import threading

    conns = [connect(tmp_path / "f.db") for _ in range(4)]
    barrier = threading.Barrier(len(conns))
    errors: list[BaseException] = []

    def go(c: sqlite3.Connection) -> None:
        barrier.wait()
        try:
            migrate(c)
        except BaseException as e:
            errors.append(e)

    threads = [threading.Thread(target=go, args=(c,)) for c in conns]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert errors == []
    assert conns[0].execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    for c in conns:
        c.close()


class FakeConn:
    """Stands in for a connection whose WAL switch keeps meeting another connection's lock."""

    def __init__(self, failures: int, error: str = "database is locked", mode: str = "wal") -> None:
        self.failures = failures
        self.error = error
        self.mode = mode
        self.calls = 0

    def execute(self, sql: str) -> "FakeConn":
        self.calls += 1
        if self.calls <= self.failures:
            raise sqlite3.OperationalError(self.error)
        return self

    def fetchone(self) -> tuple[str]:
        return (self.mode,)


def test_wal_switch_retries_while_locked(monkeypatch: pytest.MonkeyPatch) -> None:
    from tracker_api import db

    monkeypatch.setattr("tracker_api.db.time.sleep", lambda _: None)
    fake = FakeConn(failures=3)
    db._use_wal(fake)  # type: ignore[arg-type]
    assert fake.calls == 4
    with pytest.raises(sqlite3.OperationalError, match="locked"):
        db._use_wal(FakeConn(failures=99), attempts=3)  # type: ignore[arg-type]
    with pytest.raises(sqlite3.OperationalError, match="disk I/O"):
        db._use_wal(FakeConn(failures=1, error="disk I/O error"))  # type: ignore[arg-type]
    with pytest.raises(sqlite3.OperationalError, match="could not switch"):
        db._use_wal(FakeConn(failures=0, mode="memory"), attempts=2)  # type: ignore[arg-type]


def before_trackers(path: Path, monkeypatch: pytest.MonkeyPatch) -> sqlite3.Connection:
    """A database at schema 15, the last one before trackers, holding three users: one with
    settings and an arranged exercise page, one with settings and no arrangement, one with no
    settings at all; and plans, ticks and details in each section."""
    from tracker_api import db

    c = connect(path)
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(TRACKERS_STEP)])
    db.migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 15
    arranged = {
        "exercise": {"order": ["history", "plan", "notes", "details"], "hidden": ["details"]},
        "food": {"order": ["notes", "plan", "details", "history"], "hidden": []},
    }
    c.executescript(
        """
        INSERT INTO users (id, username, password_hash, created_at)
            VALUES (1, 'a', 'h', 0), (2, 'b', 'h', 0), (3, 'c', 'h', 0);
        INSERT INTO settings (user_id, accent, daily_pick, food_pick, item_sections)
            VALUES (2, '#0a84ff', 1, 8, NULL);
        INSERT INTO plans VALUES (1, 'exercise', '2026-10-19', '[{"id":"pu"}]', 3),
            (1, 'cardio', '2026-10-19', '[]', 1), (1, 'diet', '2026-10-19', '[]', 2),
            (3, 'diet', '2026-10-26', '[]', 1);
        INSERT INTO ticks (user_id, section, week, item_id, days)
            VALUES (1, 'exercise', '2026-10-19', 'pu', 7), (3, 'diet', '2026-10-26', 'veg', 1);
        INSERT INTO item_details VALUES (1, 'exercise', 'pu', '{"notes":"slow"}', 2);
        """
    )
    c.execute(
        "INSERT INTO settings (user_id, accent, daily_pick, food_pick, item_sections)"
        " VALUES (1, '#30d158', 5, 4, ?)",
        (json.dumps(arranged),),
    )
    return c


def table_rows(c: sqlite3.Connection, *tables: str) -> dict[str, list[tuple[object, ...]]]:
    """Every row of each table. A tracker's row leaves out a NULL `colour`, its last column since
    step 37: rows from before that step equal the same rows after it, and a colour still shows."""

    def row(r: sqlite3.Row) -> tuple[object, ...]:
        columns = r.keys()
        return tuple(r)[:-1] if "colour" in columns and r["colour"] is None else tuple(r)

    return {
        t: sorted(row(r) for r in c.execute(f"SELECT * FROM {t}"))  # noqa: S608
        for t in tables
    }


def tracker_rows(c: sqlite3.Connection) -> list[tuple[object, ...]]:
    return [
        tuple(r)
        for r in c.execute(
            "SELECT user_id, id, kind, name, position, daily_target, start_week, end_week, rev"
            " FROM trackers ORDER BY user_id, position"
        )
    ]


def test_trackers_migration_gives_each_user_the_first_three(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 16 backfills three trackers per user, named and kinded as the spec says, with the
    daily targets from their settings (the defaults without any). Plans, ticks and details stay
    as they were, and an arranged exercise page moves to the `strength` key."""
    from tracker_api import db

    c = before_trackers(tmp_path / "f.db", monkeypatch)
    data_tables = ("plans", "ticks", "item_details")
    before = table_rows(c, *data_tables)
    # Up to step 16 alone: step 20 gives item_details a week.
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(TRACKERS_STEP) + 1])
    migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 16
    assert tracker_rows(c) == [
        (1, "exercise", "strength", "Strength", 0, 5, None, None, 1),
        (1, "cardio", "cardio", "Cardio", 1, None, None, None, 1),
        (1, "diet", "food", "Food", 2, 4, None, None, 1),
        (2, "exercise", "strength", "Strength", 0, 1, None, None, 1),
        (2, "cardio", "cardio", "Cardio", 1, None, None, None, 1),
        (2, "diet", "food", "Food", 2, 8, None, None, 1),
        (3, "exercise", "strength", "Strength", 0, 3, None, None, 1),
        (3, "cardio", "cardio", "Cardio", 1, None, None, None, 1),
        (3, "diet", "food", "Food", 2, 2, None, None, 1),
    ]
    assert table_rows(c, *data_tables) == before
    stored = {
        r[0]: None if r[1] is None else json.loads(r[1])
        for r in c.execute("SELECT user_id, item_sections FROM settings")
    }
    assert stored == {
        1: {
            "food": {"order": ["notes", "plan", "details", "history"], "hidden": []},
            "strength": {"order": ["history", "plan", "notes", "details"], "hidden": ["details"]},
        },
        2: None,
    }
    c.close()


def test_trackers_migration_passes_over_arrangements_it_cannot_read(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """An `item_sections` that isn't JSON, isn't an object or has no object under `exercise` is
    left as it was, and the step still finishes."""
    c = before_trackers(tmp_path / "f.db", monkeypatch)
    odd = ["not json {", "[1, 2]", '"text"', '{"exercise": "x"}', '{"food": {}}']
    for i, text in enumerate(odd, start=10):
        c.execute(
            "INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, 'h', 0)",
            (i, f"u{i}"),
        )
        c.execute(
            "INSERT INTO settings (user_id, accent, daily_pick, item_sections)"
            " VALUES (?, '#30d158', 3, ?)",
            (i, text),
        )
    migrate(c)
    stored = [
        r[0] for r in c.execute("SELECT item_sections FROM settings WHERE user_id >= 10 ORDER BY 1")
    ]
    assert sorted(stored) == sorted(odd)
    assert c.execute("SELECT count(*) FROM trackers").fetchone()[0] == 3 * 8
    c.close()


def test_every_new_user_gets_the_first_three_trackers(conn: sqlite3.Connection) -> None:
    """The trigger: a user added after step 16 has the same three, with the default targets,
    and they go with the user."""
    conn.execute(
        "INSERT INTO users (id, username, password_hash, created_at) VALUES (7, 'n', 'h', 0)"
    )
    assert tracker_rows(conn) == [
        (7, "exercise", "strength", "Strength", 0, 3, None, None, 1),
        (7, "cardio", "cardio", "Cardio", 1, None, None, None, 1),
        (7, "diet", "food", "Food", 2, 2, None, None, 1),
    ]
    for bad in (
        "INSERT INTO trackers VALUES (7, 'exercise', 'strength', 'A', 3, 3, NULL, NULL, 1, NULL)",
        "INSERT INTO trackers VALUES (7, 'x1', 'strength', 'S', -1, 3, NULL, NULL, 1, NULL)",
        "INSERT INTO trackers VALUES (7, 'x2', 'strength', 'S', 3, 3, NULL, NULL, 0, NULL)",
        "INSERT INTO trackers VALUES (8, 'x3', 'strength', 'S', 3, 3, NULL, NULL, 1, NULL)",
    ):
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(bad)
    conn.execute("DELETE FROM users WHERE id = 7")
    assert tracker_rows(conn) == []


def test_revert_trackers_gives_back_version_15(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """REVERT_TRACKERS, run after step 16, gives back the schema and every row of version 15,
    the arranged exercise page under its old key included."""
    from tracker_api import db
    from tracker_api.db import REVERT_TRACKERS

    c = before_trackers(tmp_path / "f.db", monkeypatch)
    tables = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    schema = sorted(tuple(r) for r in c.execute("SELECT type, name, sql FROM sqlite_master"))
    before = table_rows(c, *tables)
    # Up to step 16 alone: REVERT_TRACKERS undoes that step, and a later one is undone first.
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(TRACKERS_STEP) + 1])
    migrate(c)
    with transaction(c):
        c.executescript(REVERT_TRACKERS)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 15
    assert sorted(tuple(r) for r in c.execute("SELECT type, name, sql FROM sqlite_master")) == (
        schema
    )
    after = table_rows(c, *tables)
    # json_set writes compact JSON, so the arrangement compares as data.
    for rows in (before, after):
        rows["settings"] = [
            tuple(json.loads(v) if isinstance(v, str) and v.startswith("{") else v for v in row)
            for row in rows["settings"]
        ]
    assert after == before
    # And the step runs again from there.
    migrate(c)
    monkeypatch.undo()
    assert c.execute("SELECT count(*) FROM trackers").fetchone()[0] == 9
    c.close()


# --- step 18: programmes (docs/specs/2026-11-17-programmes.md §11.1) ------------------------------

PROGRAMME_TABLES = ("programmes", "programme_runs", "run_changes", "programme_days", "mark_events")


def before_programmes(path: Path, monkeypatch: pytest.MonkeyPatch) -> sqlite3.Connection:
    """A database at schema 17, the last one before programmes, shaped like production and
    dirty: three accounts (one disabled, one without settings), the first three trackers each
    plus made ones, an ended tracker and one that starts later, plans with odd items_json, marks
    of every kind, details, sessions, a token, Ask's history and an OAuth connection."""
    from tracker_api import db

    c = connect(path)
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(PROGRAMMES_STEP)])
    db.migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 17
    c.executescript(
        """
        INSERT INTO users (id, username, password_hash, created_at, email_confirmed_at, disabled)
            VALUES (1, 'john@example.com', 'h1', 0, 5, 0), (2, 'ann', 'h2', 1, NULL, 1),
                (7, 'bob@example.com', 'h3', 2, NULL, 0);
        INSERT INTO settings (user_id, accent, daily_pick, food_pick, item_sections, goals,
                limits, daily_goal, week_title)
            VALUES (1, '#30d158', 4, 3, '{"strength":{"order":["plan"],"hidden":[]}}',
                'Squat 100 kg', 'Left knee', 0, 'number'),
            (2, '#0a84ff', 3, 2, NULL, '', '', 1, 'dates');
        INSERT INTO trackers VALUES
            (1, 'xlegs0001', 'strength', 'Legs', 3, 2, '2026-09-07', '2026-10-12', 4),
            (1, 'xhips0002', 'mobility', 'Hips', 4, 3, '2026-10-19', NULL, 1),
            (1, 'xlater003', 'cardio', 'Bike', 5, NULL, '2026-12-07', NULL, 1),
            (7, 'xbobs0004', 'strength', 'Upper', 3, 8, NULL, NULL, 2);
        UPDATE trackers SET end_week = '2026-10-05', rev = 2 WHERE user_id = 2 AND id = 'cardio';
        INSERT INTO plans VALUES
            (1, 'exercise', '2026-10-12', '[{"id":"pu","name":"Push-ups","reps":10}]', 3),
            (1, 'exercise', '2026-10-19', '[{"id":"pu","name":"Push-ups","notes":"old note"}]', 1),
            (1, 'xlegs0001', '2026-09-07', '[{"id":"sq","name":"Squat","weight":40.5}]', 2),
            (1, 'xhips0002', '2026-10-19', '[]', 1),
            (1, 'diet', '2026-10-19', 'not json [', 1),
            (2, 'cardio', '2026-09-28', '[{"id":"run","name":"Run","distance":5}]', 1),
            (7, 'gone-tracker', '2026-10-19', '[{"id":"a","name":"A"}]', 1);
        INSERT INTO ticks (user_id, section, week, item_id, days, partial, missed, solid, hatch)
            VALUES (1, 'exercise', '2026-10-12', 'pu', 127, 2, 4, 1, 8),
            (1, 'xlegs0001', '2026-09-07', 'sq', 5, 0, 0, 0, 0),
            (1, 'diet', '2026-10-19', 'veg', 0, 0, 0, 0, 0),
            (2, 'cardio', '2026-09-28', 'run', 64, 0, 64, 0, 0),
            (7, 'gone-tracker', '2026-10-19', 'a', 1, 1, 0, 0, 1);
        INSERT INTO item_details VALUES (1, 'exercise', 'pu', '{"notes":"slow"}', 2),
            (1, 'xlegs0001', 'sq', '{}', 3), (7, 'xbobs0004', 'x', '{"link":"https://e.x"}', 1);
        INSERT INTO sessions VALUES ('s1', 1, 0, 0, 99), ('s2', 7, 0, 0, 99);
        INSERT INTO invites (token_hash, kind, username, user_id, created_at, expires_at, mailed)
            VALUES ('i1', 'invite', 'new@example.com', NULL, 0, 9, 1);
        INSERT INTO api_tokens VALUES ('t1', 1, 'laptop', 'abcdefgh', 'write', 3, 4);
        INSERT INTO ask_log (user_id, asked_at) VALUES (1, 10), (1, 11);
        INSERT INTO ask_conversations VALUES (1, 'c1', 'How was my week?', 10, 20);
        INSERT INTO ask_turns VALUES (1, 'c1', 0, 'How was it?', 'Fine.', 'end_turn', 10),
            (1, 'c1', 1, 'And?', '', 'cancelled', 11);
        INSERT INTO oauth_grants (id, user_id, client_id, client_name, client_host, scope,
                resource, created_at, expires_at)
            VALUES ('g1', 1, 'https://claude.ai/c', 'Claude', 'claude.ai', 'write', 'r', 0, 99);
        INSERT INTO oauth_access VALUES ('a1', 'g1', 0, 99);
        """
    )
    return c


def all_rows(c: sqlite3.Connection) -> dict[str, list[tuple[object, ...]]]:
    """Every row of every table but the new ones, and the schema of everything already there."""
    names = [
        r[0]
        for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
        if r[0] not in PROGRAMME_TABLES
    ]
    rows = table_rows(c, *names)
    rows["sqlite_master"] = sorted(
        tuple(r)
        for r in c.execute("SELECT type, name, tbl_name, sql FROM sqlite_master")
        if r[2] not in PROGRAMME_TABLES
    )
    return rows


def test_programmes_migration_keeps_every_row_of_a_dirty_database(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 18 only adds the five programme tables, empty: every row and every table, index and
    trigger already there stays as it was, and the state still reads."""
    from tracker_api import db
    from tracker_api.store import usage
    from tracker_api.tracker_store import load_trackers

    c = before_programmes(tmp_path / "f.db", monkeypatch)
    before = all_rows(c)
    assert sum(len(v) for k, v in before.items() if k != "sqlite_master") == 44
    # Up to step 18 alone: step 19 adds a column to `users` (its own test below).
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(PROGRAMMES_STEP) + 1])
    migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 18
    assert all_rows(c) == before
    for table in PROGRAMME_TABLES:
        assert c.execute(f"SELECT count(*) FROM {table}").fetchone()[0] == 0  # noqa: S608
    assert c.execute("PRAGMA foreign_key_check").fetchall() == []
    assert c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    # The new code reads the file once it is migrated to the end: usage counts no programmes
    # yet (plans, details, ticks and Ask's text for account 1), and an ended tracker still reads
    # as ended.
    migrate(c)
    plans = sum(
        len(r[0].encode()) for r in c.execute("SELECT items_json FROM plans WHERE user_id = 1")
    )
    details = sum(
        len(r[0].encode())
        for r in c.execute("SELECT details_json FROM item_details WHERE user_id = 1")
    )
    ask_text = len(b"How was my week?") + len(b"How was it?Fine.And?")
    rows = sum(
        c.execute(f"SELECT count(*) FROM {t} WHERE user_id = 1").fetchone()[0]  # noqa: S608
        for t in ("plans", "item_details")
    )
    assert usage(c, 1) == plans + details + rows * 64 + 3 * 64 + ask_text + 64 + 2 * 64
    assert [t["endWeek"] for t in load_trackers(c, 1)][3] == "2026-10-12"
    c.close()


def test_programmes_migration_reruns_from_a_partial_state(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The step runs inside the version bump's transaction; if it ever ran without one, a second
    run over tables already there keeps their rows (IF NOT EXISTS throughout)."""
    from tracker_api import db

    c = before_programmes(tmp_path / "f.db", monkeypatch)
    step = db.MIGRATIONS[_step_of(PROGRAMMES_STEP)]
    c.executescript(step)  # a first run, without the version bump
    c.execute(
        "INSERT INTO programmes VALUES (1, 'xp1', 'Beginner', '{}', 2, 10, 20)",
    )
    before = all_rows(c)
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(PROGRAMMES_STEP) + 1])
    migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 18
    assert all_rows(c) == before
    assert table_rows(c, "programmes")["programmes"] == [(1, "xp1", "Beginner", "{}", 2, 10, 20)]
    c.executescript(step)  # and once more changes nothing
    assert c.execute("SELECT count(*) FROM programmes").fetchone()[0] == 1
    c.close()


def columns_of(c: sqlite3.Connection, table: str) -> list[tuple[str, str, int]]:
    """Each column's name, type and NOT NULL flag."""
    return [(r["name"], r["type"], r["notnull"]) for r in c.execute(f"PRAGMA table_info({table})")]


def test_programme_tables_have_the_specs_columns(conn: sqlite3.Connection) -> None:
    """The columns of spec §11.1, keyed for the reads the runs make: runs, changes and sealed
    days by their primary keys, mark events by an index on (user, tracker, date)."""
    assert columns_of(conn, "programmes") == [
        ("user_id", "INTEGER", 1),
        ("id", "TEXT", 1),
        ("name", "TEXT", 1),
        ("doc_json", "TEXT", 1),
        ("rev", "INTEGER", 1),
        ("created_at", "INTEGER", 1),
        ("updated_at", "INTEGER", 1),
    ]
    assert columns_of(conn, "programme_runs") == [
        ("user_id", "INTEGER", 1),
        ("tracker_id", "TEXT", 1),
        ("programme_id", "TEXT", 0),
        ("doc_json", "TEXT", 1),
        ("params_json", "TEXT", 1),
        ("start_date", "TEXT", 1),
        ("status", "TEXT", 1),
        ("rev", "INTEGER", 1),
        ("summary_json", "TEXT", 0),
    ]
    assert columns_of(conn, "run_changes") == [
        ("user_id", "INTEGER", 1),
        ("tracker_id", "TEXT", 1),
        ("seq", "INTEGER", 1),
        ("made_at", "INTEGER", 1),
        ("from_date", "TEXT", 1),
        ("change_json", "TEXT", 1),
        ("reason", "TEXT", 1),
        ("source", "TEXT", 1),
        ("undone_by", "INTEGER", 0),
    ]
    assert columns_of(conn, "programme_days") == [
        ("user_id", "INTEGER", 1),
        ("tracker_id", "TEXT", 1),
        ("date", "TEXT", 1),
        ("programme_week", "INTEGER", 0),
        ("items_json", "TEXT", 1),
        ("sealed_at", "INTEGER", 1),
    ]
    assert columns_of(conn, "mark_events") == [
        ("id", "INTEGER", 0),
        ("user_id", "INTEGER", 1),
        ("tracker_id", "TEXT", 1),
        ("date", "TEXT", 1),
        ("item_id", "TEXT", 1),
        ("mark", "TEXT", 0),
        ("entered_at", "INTEGER", 1),
        ("source", "TEXT", 1),
        ("late", "INTEGER", 1),
        ("sets", "INTEGER", 0),
    ]

    def primary_key(table: str) -> list[str]:
        cols = [r for r in conn.execute(f"PRAGMA table_info({table})") if r["pk"]]
        return [r["name"] for r in sorted(cols, key=lambda r: r["pk"])]

    assert primary_key("programmes") == ["user_id", "id"]
    assert primary_key("programme_runs") == ["user_id", "tracker_id"]
    assert primary_key("run_changes") == ["user_id", "tracker_id", "seq"]
    assert primary_key("programme_days") == ["user_id", "tracker_id", "date"]
    assert primary_key("mark_events") == ["id"]
    sql = {r[0]: r[1] for r in conn.execute("SELECT name, sql FROM sqlite_master")}
    for table in PROGRAMME_TABLES:
        assert "STRICT" in sql[table]
        assert ("WITHOUT ROWID" in sql[table]) == (table != "mark_events")
    index = [r["name"] for r in conn.execute("PRAGMA index_info(mark_events_by_day)")]
    assert index == ["user_id", "tracker_id", "date"]
    index = [r["name"] for r in conn.execute("PRAGMA index_info(programmes_by_time)")]
    assert index == ["user_id", "updated_at"]


def seed_run(conn: sqlite3.Connection) -> None:
    """User 1 with a library programme and a programme tracker whose run has a change log, a
    sealed day and a mark event."""
    conn.executescript(
        """
        INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0);
        INSERT INTO trackers VALUES (1, 'xrun', 'strength', 'Beginner 5x5', 3, 2,
            '2026-11-16', NULL, 1, NULL);
        INSERT INTO programmes VALUES (1, 'xp', 'Beginner 5x5', '{}', 1, 0, 0);
        INSERT INTO programme_runs VALUES (1, 'xrun', 'xp', '{}', '{}', '2026-11-18',
            'running', 1, NULL);
        INSERT INTO run_changes VALUES (1, 'xrun', 1, 5, '2026-11-18', '{}', '', 'app', 2),
            (1, 'xrun', 2, 6, '2026-11-18', '{}', 'Knee', 'Claude', NULL);
        INSERT INTO programme_days VALUES (1, 'xrun', '2026-11-18', 1, '[]', 7);
        INSERT INTO mark_events (user_id, tracker_id, date, item_id, mark, entered_at, source,
            late) VALUES (1, 'xrun', '2026-11-18', 'squat', 'great', 8, 'app', 0),
            (1, 'xrun', '2026-11-18', 'squat', NULL, 9, 'app', 1);
        """
    )


def test_programme_rows_are_checked(conn: sqlite3.Connection) -> None:
    """A run hangs off its tracker, and a change, a sealed day and a mark event off their run.
    Revisions are positive, a change is undone only by a later one, a mark is late or not, a
    programme week starts at 1, and every column is strictly typed."""
    seed_run(conn)
    bad = [
        "INSERT INTO programmes VALUES (1, 'xp', 'Again', '{}', 1, 0, 0)",  # the same id
        "INSERT INTO programmes VALUES (1, 'xq', 'P', '{}', 0, 0, 0)",
        "INSERT INTO programmes VALUES (2, 'xq', 'P', '{}', 1, 0, 0)",  # no such user
        "INSERT INTO programmes VALUES (1, 'xq', NULL, '{}', 1, 0, 0)",
        "INSERT INTO programmes VALUES (1, 'xq', 'P', x'7b7d', 1, 0, 0)",  # STRICT
        # A run needs its tracker, and only one run a tracker.
        "INSERT INTO programme_runs VALUES (1, 'nope', NULL, '{}', '{}', 'd', 'running', 1, NULL)",
        "INSERT INTO programme_runs VALUES (1, 'xrun', NULL, '{}', '{}', 'd', 'running', 1, NULL)",
        "INSERT INTO programme_runs VALUES (1, 'diet', NULL, '{}', '{}', 'd', 'running', 0, NULL)",
        # The rest need their run.
        "INSERT INTO run_changes VALUES (1, 'diet', 1, 0, 'd', '{}', '', 'app', NULL)",
        "INSERT INTO run_changes VALUES (1, 'xrun', 1, 0, 'd', '{}', '', 'app', NULL)",
        "INSERT INTO run_changes VALUES (1, 'xrun', -1, 0, 'd', '{}', '', 'app', NULL)",
        "INSERT INTO run_changes VALUES (1, 'xrun', 3, 0, 'd', '{}', '', 'app', 3)",
        "INSERT INTO run_changes VALUES (1, 'xrun', 3, 0, 'd', '{}', NULL, 'app', NULL)",
        "INSERT INTO programme_days VALUES (1, 'diet', '2026-11-19', 1, '[]', 0)",
        "INSERT INTO programme_days VALUES (1, 'xrun', '2026-11-18', 2, '[]', 0)",
        "INSERT INTO programme_days VALUES (1, 'xrun', '2026-11-19', 0, '[]', 0)",
        "INSERT INTO mark_events (user_id, tracker_id, date, item_id, mark, entered_at, source,"
        " late) VALUES (1, 'diet', 'd', 'veg', 'great', 0, 'app', 0)",
        "INSERT INTO mark_events (user_id, tracker_id, date, item_id, mark, entered_at, source,"
        " late) VALUES (1, 'xrun', 'd', 'squat', 'great', 0, 'app', 2)",
    ]
    conn.execute(
        "INSERT INTO users (id, username, password_hash, created_at) VALUES (3, 'c', 'h', 0)"
    )
    for sql in bad:
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(sql)
    # A run's library programme may be gone: deleting it leaves the run and its copy.
    conn.execute("DELETE FROM programmes WHERE id = 'xp'")
    assert conn.execute("SELECT programme_id FROM programme_runs").fetchone()[0] == "xp"
    # A day before the run's start has no programme week.
    conn.execute("INSERT INTO programme_days VALUES (1, 'xrun', '2026-11-16', NULL, '[]', 7)")


def test_programme_rows_go_with_their_user(conn: sqlite3.Connection) -> None:
    """Deleting an account takes its library, its runs (through their trackers) and every
    change, sealed day and mark event, and leaves another account's alone."""
    seed_run(conn)
    conn.executescript(
        """
        INSERT INTO users (id, username, password_hash, created_at) VALUES (2, 'b', 'h', 0);
        INSERT INTO trackers VALUES (2, 'xrun', 'cardio', 'C25K', 3, NULL, NULL, NULL, 1, NULL);
        INSERT INTO programmes VALUES (2, 'xp', 'C25K', '{}', 1, 0, 0);
        INSERT INTO programme_runs VALUES (2, 'xrun', 'xp', '{}', '{}', 'd', 'paused', 1, NULL);
        INSERT INTO run_changes VALUES (2, 'xrun', 1, 5, 'd', '{}', '', 'app', NULL);
        INSERT INTO mark_events (user_id, tracker_id, date, item_id, mark, entered_at, source,
            late) VALUES (2, 'xrun', 'd', 'run', 'great', 8, 'app', 0);
        """
    )
    conn.execute("DELETE FROM users WHERE id = 1")
    counts = {
        t: conn.execute(f"SELECT user_id, count(*) FROM {t} GROUP BY user_id").fetchall()  # noqa: S608
        for t in PROGRAMME_TABLES
    }
    assert {t: [tuple(r) for r in rows] for t, rows in counts.items()} == {
        "programmes": [(2, 1)],
        "programme_runs": [(2, 1)],
        "run_changes": [(2, 1)],
        "programme_days": [],
        "mark_events": [(2, 1)],
    }


# --- step 19: the shared library (docs/specs/2026-11-19-shared-library.md §3, §4) ---------------


def before_shared(path: Path, monkeypatch: pytest.MonkeyPatch) -> sqlite3.Connection:
    """`before_programmes`' dirty database brought to schema 18, with a library programme."""
    from tracker_api import db

    c = before_programmes(path, monkeypatch)
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(SHARED_STEP)])
    db.migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 18
    c.execute("INSERT INTO programmes VALUES (1, 'xp1', 'Beginner', '{}', 2, 10, 20)")
    return c


def schema_but(c: sqlite3.Connection, *tables: str) -> list[tuple[object, ...]]:
    """Every table, index and trigger's SQL but those of `tables`."""
    return sorted(
        tuple(r)
        for r in c.execute("SELECT type, name, tbl_name, sql FROM sqlite_master")
        if r[2] not in tables
    )


def test_shared_migration_keeps_every_row_and_makes_nobody_an_admin(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 19 adds `users.admin` (0 for every account there) and an empty `shared_programmes`;
    every other row, table, index and trigger stays as it was."""
    from tracker_api import db

    c = before_shared(tmp_path / "f.db", monkeypatch)
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    rows = table_rows(c, *names)
    schema = schema_but(c, "users")
    # Up to step 19 alone: step 20 gives item_details a week (its own tests below).
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(SHARED_STEP) + 1])
    migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 19
    after = table_rows(c, *names)
    # Each account's row gains admin = 0 at its end; nothing else in it changes.
    assert after.pop("users") == [(*row, 0) for row in rows.pop("users")]
    assert after == rows
    assert schema_but(c, "users", "shared_programmes") == schema
    assert c.execute("SELECT count(*) FROM shared_programmes").fetchone()[0] == 0
    assert c.execute("PRAGMA foreign_key_check").fetchall() == []
    assert c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    c.close()


def test_shared_table_has_the_specs_columns(conn: sqlite3.Connection) -> None:
    assert columns_of(conn, "users")[-4:-2] == [("admin", "INTEGER", 1), ("ask", "INTEGER", 1)]
    assert columns_of(conn, "shared_programmes") == [
        # A STRICT table's primary key is NOT NULL.
        ("id", "TEXT", 1),
        ("name", "TEXT", 1),
        ("doc_json", "TEXT", 1),
        ("rev", "INTEGER", 1),
        ("published_by", "INTEGER", 0),
        ("source_id", "TEXT", 0),
        ("published_at", "INTEGER", 1),
        ("updated_at", "INTEGER", 1),
    ]

    def columns(index: str) -> list[str]:
        return [i["name"] for i in conn.execute(f"PRAGMA index_info({index})")]

    indexes = {
        r["name"]: (r["unique"], columns(r["name"]))
        for r in conn.execute("PRAGMA index_list(shared_programmes)")
        if not r["name"].startswith("sqlite_autoindex")
    }
    assert indexes == {
        "shared_programmes_by_source": (1, ["published_by", "source_id"]),
        "shared_programmes_by_time": (0, ["updated_at"]),
    }


def test_shared_rows_are_checked(conn: sqlite3.Connection) -> None:
    conn.execute(
        "INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)"
    )
    assert conn.execute("SELECT admin FROM users").fetchone()[0] == 0
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("UPDATE users SET admin = 2")
    conn.execute("INSERT INTO shared_programmes VALUES ('xs1', 'B', '{}', 1, 1, 'xp1', 5, 5)")
    for bad in [
        "('xs2', 'B', '{}', 1, 1, 'xp1', 5, 5)",  # the same library programme twice
        "('xs2', 'B', '{}', 0, 1, 'xp2', 5, 5)",  # rev 0
        "('xs2', 'B', '{}', 1, 9, 'xp2', 5, 5)",  # no such user
        "('xs1', 'B', '{}', 1, 1, 'xp2', 5, 5)",  # the id taken
    ]:
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(f"INSERT INTO shared_programmes VALUES {bad}")  # noqa: S608
    # Rows whose admin is gone may share a source: NULLs are distinct in a unique index.
    conn.execute("INSERT INTO shared_programmes VALUES ('xs3', 'B', '{}', 1, NULL, 'xp1', 5, 5)")
    conn.execute("INSERT INTO shared_programmes VALUES ('xs4', 'B', '{}', 1, NULL, 'xp1', 5, 5)")


def test_deleting_the_admins_account_keeps_the_shared_library(conn: sqlite3.Connection) -> None:
    """`ON DELETE SET NULL` fires with the connection's foreign keys on: the snapshot stays,
    named by no one, and the admin's own library goes."""
    conn.executescript(
        """
        INSERT INTO users (id, username, password_hash, created_at, admin)
            VALUES (1, 'a', 'h', 0, 1), (2, 'b', 'h', 0, 0);
        INSERT INTO programmes VALUES (1, 'xp1', 'Beginner', '{}', 1, 0, 0);
        INSERT INTO shared_programmes VALUES ('xs1', 'Beginner', '{}', 3, 1, 'xp1', 5, 9);
        """
    )
    conn.execute("DELETE FROM users WHERE id = 1")
    assert table_rows(conn, "shared_programmes")["shared_programmes"] == [
        ("xs1", "Beginner", "{}", 3, None, "xp1", 5, 9)
    ]
    assert conn.execute("SELECT count(*) FROM programmes").fetchone()[0] == 0
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []


# --- step 20: item details by week ----------------------------------------------------------------


def this_monday_utc() -> str:
    """The Monday SQLite's `date('now', '-6 days', 'weekday 1')` gives: today's week, in UTC."""
    from datetime import UTC, datetime, timedelta

    today = datetime.now(UTC).date()
    return (today - timedelta(days=today.weekday())).isoformat()


def before_week_details(path: Path, monkeypatch: pytest.MonkeyPatch) -> sqlite3.Connection:
    """A database at schema 19, the last one before details by week, with details in sections of
    every shape: plans and ticks (the plans first), a tick before the first plan, neither, plan
    weeks that aren't Mondays or aren't dates, a cleared document, and a second user."""
    from tracker_api import db

    c = connect(path)
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(WEEK_DETAILS_STEP)])
    db.migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 19
    c.executescript(
        """
        INSERT INTO users (id, username, password_hash, created_at)
            VALUES (1, 'a', 'h', 0), (2, 'b', 'h', 0);
        INSERT INTO plans VALUES (1, 'diet', '2026-10-19', '[]', 1),
            (1, 'xlegs', '2026-10-27', '[]', 1), (1, 'xlegs', '2026-13-40', '[]', 1),
            (1, 'xlegs', '2026-11-09', '[]', 1);
        INSERT INTO ticks (user_id, section, week, item_id, days)
            VALUES (1, 'exercise', '2026-10-19', 'pu', 7), (1, 'diet', '2026-10-05', 'veg', 1);
        INSERT INTO item_details VALUES (1, 'exercise', 'pu', '{"notes":"A"}', 3),
            (1, 'exercise', 'sq', '{}', 2), (1, 'diet', 'veg', '{"notes":"Raw"}', 1),
            (1, 'cardio', 'ru', '{"fields":{"link":"https://e.x"}}', 1),
            (1, 'xlegs', 'sq', '{"notes":"legs"}', 1), (2, 'exercise', 'pu', '{"notes":"bob"}', 1);
        """
    )
    pu = json.dumps([{"id": "pu", "name": "Push-ups", "reps": 10, "target": 4}])
    for uid, week, rev in (
        (1, "2026-10-19", 2),
        (1, "2026-10-12", 1),
        (1, "2026-11-02", 1),
        (2, "2026-09-28", 1),
    ):
        c.execute("INSERT INTO plans VALUES (?, 'exercise', ?, ?, ?)", (uid, week, pu, rev))
    return c


def week_rows(c: sqlite3.Connection) -> list[tuple[object, ...]]:
    return [
        (r[0], r[1], r[2], r[3], json.loads(r[4]), r[5])
        for r in c.execute(
            "SELECT user_id, section, item_id, week, details_json, rev FROM item_details"
            " ORDER BY user_id, section, item_id, week"
        )
    ]


def week_rows_wanted() -> list[tuple[object, ...]]:
    """`before_week_details`' rows after step 20: each at its section's first plan or tick week,
    as a Monday, or at this week's Monday for a section with neither (D3)."""
    return [
        (1, "cardio", "ru", this_monday_utc(), {"fields": {"link": "https://e.x"}}, 1),
        (1, "diet", "veg", "2026-10-05", {"notes": "Raw"}, 1),
        (1, "exercise", "pu", "2026-10-12", {"notes": "A"}, 3),
        (1, "exercise", "sq", "2026-10-12", {}, 2),
        # A Tuesday's plan counts in its Monday's week; a key that isn't a date doesn't count.
        (1, "xlegs", "sq", "2026-10-26", {"notes": "legs"}, 1),
        (2, "exercise", "pu", "2026-09-28", {"notes": "bob"}, 1),
    ]


def test_week_details_migration_puts_each_row_at_its_sections_first_week(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 20 keeps every document and revision, at D3's week. Every other table stays."""
    c = before_week_details(tmp_path / "f.db", monkeypatch)
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    others = [n for n in names if n != "item_details"]
    rows = table_rows(c, *others)
    schema = schema_but(c, "item_details")
    migrate_through(c, WEEK_DETAILS_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 20
    assert week_rows(c) == week_rows_wanted()
    assert table_rows(c, *others) == rows
    assert schema_but(c, "item_details") == schema
    assert c.execute("PRAGMA foreign_key_check").fetchall() == []
    assert c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    c.close()


def test_week_details_rows_are_keyed_and_checked_by_week(conn: sqlite3.Connection) -> None:
    """An item has a row per week, each week a Monday `YYYY-MM-DD`. The table stays strict and
    without rowid, and its rows go with their user."""
    assert columns_of(conn, "item_details") == [
        ("user_id", "INTEGER", 1),
        ("section", "TEXT", 1),
        ("item_id", "TEXT", 1),
        ("week", "TEXT", 1),
        ("details_json", "TEXT", 1),
        ("rev", "INTEGER", 1),
    ]
    conn.execute(
        "INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)"
    )
    row = "INSERT INTO item_details VALUES (1, 'exercise', 'pu', ?, '{}', 1)"
    conn.execute(row, ("2026-10-19",))
    conn.execute(row, ("2026-10-26",))
    for bad in ("2026-10-19", "2026-10-20", "2026-02-30", "2026-13-01", "2026-10-19 ", "w", ""):
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(row, (bad,))
    sql = conn.execute("SELECT sql FROM sqlite_master WHERE name = 'item_details'").fetchone()[0]
    assert "STRICT" in sql and "WITHOUT ROWID" in sql
    tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    assert "item_details_new" not in tables
    conn.execute("DELETE FROM users WHERE id = 1")
    assert conn.execute("SELECT count(*) FROM item_details").fetchone()[0] == 0


def test_week_details_migration_reruns_over_a_leftover_copy(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A run that died while copying left `item_details_new` beside the old table, and older code
    went on writing the old table. The step empties the copy and fills it again from the old
    table, so no stale row survives."""
    from tracker_api import db

    c = before_week_details(tmp_path / "f.db", monkeypatch)
    step = db.MIGRATIONS[_step_of(WEEK_DETAILS_STEP)]
    create = step[: step.index(";")]
    assert WEEK_DETAILS_STEP in create
    c.executescript(create)
    c.execute("INSERT INTO item_details_new VALUES (1, 'exercise', 'pu', '2026-10-12', '{}', 1)")
    c.execute("INSERT INTO item_details_new VALUES (1, 'exercise', 'x', '2026-10-12', '{}', 1)")
    c.execute('UPDATE item_details SET details_json = \'{"notes":"A2"}\', rev = 4 WHERE rev = 3')
    migrate(c)
    wanted = week_rows_wanted()
    wanted[2] = (1, "exercise", "pu", "2026-10-12", {"notes": "A2"}, 4)
    assert week_rows(c) == wanted
    tables = {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    assert "item_details_new" not in tables
    c.close()


def test_week_details_migration_reruns_after_the_old_table_went(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A run that died after dropping the old table but before the rename left every row in
    `item_details_new` alone. The step keeps that copy and renames it into place."""
    from tracker_api import db

    c = before_week_details(tmp_path / "f.db", monkeypatch)
    c.executescript(db.MIGRATIONS[_step_of(WEEK_DETAILS_STEP)])  # without the version bump
    c.execute("ALTER TABLE item_details RENAME TO item_details_new")
    migrate_through(c, WEEK_DETAILS_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 20
    assert week_rows(c) == week_rows_wanted()
    tables = {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    assert "item_details_new" not in tables
    c.close()


def test_week_details_migration_reruns_after_a_finished_step(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The step runs inside the version bump's transaction; if it ever finished without one, it
    runs again over the new table and changes nothing, while each item has one row (a later
    edit's second row would make the re-run fail on its key, inside a transaction)."""
    from tracker_api import db

    c = before_week_details(tmp_path / "f.db", monkeypatch)
    step = db.MIGRATIONS[_step_of(WEEK_DETAILS_STEP)]
    c.executescript(step)  # a first run, without the version bump
    schema = schema_but(c)
    migrate_through(c, WEEK_DETAILS_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 20
    assert week_rows(c) == week_rows_wanted()
    c.executescript(step)  # and once more changes nothing
    assert week_rows(c) == week_rows_wanted()
    assert schema_but(c) == schema
    c.close()


def test_week_details_migration_shows_each_note_in_every_week(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """D3: "Today's notes everywhere". After step 20 the state shows note A in a week before the
    stored week, in it and after it, as every week showed it before. The older keys carry the
    revision of the current week's own row, 0 without one."""
    from datetime import UTC, datetime

    from tracker_api.data import state
    from tracker_api.store import When

    c = before_week_details(tmp_path / "f.db", monkeypatch)
    migrate(c)
    for day, own in ((7, False), (14, True), (35, False)):
        noon = datetime(2026, 10, 1, 12, tzinfo=UTC).timestamp() + (day - 1) * 86_400
        s = state(c, 1, When(int(noon), UTC))
        assert s["details"]["exercise"] == {"pu": {"notes": "A"}}
        assert s["detailRevs"]["exercise"] == ({"pu": 3, "sq": 2} if own else {"pu": 0, "sq": 0})
        assert s["detailsByWeek"]["exercise"] == {
            "pu": {"2026-10-12": {"notes": "A"}},
            "sq": {"2026-10-12": {}},
        }
        assert s["detailRevsByWeek"]["exercise"] == {
            "pu": {"2026-10-12": 3},
            "sq": {"2026-10-12": 2},
        }
        assert s["exercise"]["details"] == s["details"]["exercise"]
        assert s["exercise"]["detailRevs"] == s["detailRevs"]["exercise"]
    c.close()


def test_revert_week_details_gives_back_version_19(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """REVERT_WEEK_DETAILS, run after step 20, gives back version 19's schema and rows. An item
    with rows in several weeks keeps its latest week's, a cleared one included."""
    from tracker_api.db import REVERT_WEEK_DETAILS

    c = before_week_details(tmp_path / "f.db", monkeypatch)
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    before = table_rows(c, *names)

    def schema() -> list[tuple[object, ...]]:
        """Each table, index and trigger's SQL, its spacing aside."""
        return [(*row[:3], " ".join(str(row[3]).split())) for row in schema_but(c)]

    at_19 = schema()
    migrate_through(c, WEEK_DETAILS_STEP, monkeypatch)
    later = "INSERT INTO item_details VALUES (1, ?, ?, ?, ?, ?)"
    c.execute(later, ("exercise", "pu", "2026-11-02", '{"notes":"B"}', 1))
    c.execute(later, ("diet", "veg", "2026-11-09", "{}", 5))
    with transaction(c):
        c.executescript(REVERT_WEEK_DETAILS)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 19
    assert schema() == at_19
    after = table_rows(c, *names)
    details = {(r[0], r[1], r[2]): r for r in before.pop("item_details")}
    details[(1, "exercise", "pu")] = (1, "exercise", "pu", '{"notes":"B"}', 1)
    details[(1, "diet", "veg")] = (1, "diet", "veg", "{}", 5)
    assert after.pop("item_details") == sorted(details.values())
    assert after == before
    # And the step runs again from there.
    migrate_through(c, WEEK_DETAILS_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 20
    assert c.execute("SELECT count(*) FROM item_details").fetchone()[0] == 6
    c.close()


# --- step 21: counted sets ------------------------------------------------------------------------


def test_counts_migration_reads_every_row_as_uncounted(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 21 (K198) adds `ticks.counts`, 0 on every stored row, and `mark_events.sets`, NULL on
    every stored event. Every other column, row, table and index stays, and the readers see the
    same marks with no counts."""
    from tracker_api import db
    from tracker_api.week_store import load_counts, load_log

    c = connect(tmp_path / "f.db")
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(COUNTS_STEP)])
    db.migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 20
    c.executescript(
        """
        INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0);
        INSERT INTO ticks (user_id, section, week, item_id, days, partial, missed, solid, hatch)
            VALUES (1, 'exercise', '2026-11-23', 'pu', 7, 2, 4, 1, 2),
            (1, 'diet', '2026-11-23', 'veg', 1, 0, 0, 0, 0);
        INSERT INTO programme_runs VALUES (1, 'exercise', NULL, '{}', '{}', '2026-11-23',
            'running', 1);
        INSERT INTO mark_events (user_id, tracker_id, date, item_id, mark, entered_at, source,
            late) VALUES (1, 'exercise', '2026-11-23', 'pu', 'great', 5, 'app', 0),
            (1, 'exercise', '2026-11-24', 'pu', NULL, 6, 'Claude', 1);
        """
    )
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    before = table_rows(c, *names)
    schema = schema_but(c, "ticks", "mark_events")
    log = load_log(c, 1, "exercise")
    # Up to step 21 alone: a later step may change other tables.
    migrate_through(c, COUNTS_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 21
    after = table_rows(c, *names)
    assert after.pop("ticks") == [(*r, 0) for r in before.pop("ticks")]
    assert after.pop("mark_events") == [(*r, None) for r in before.pop("mark_events")]
    assert after == before
    assert schema_but(c, "ticks", "mark_events") == schema
    assert ("counts", "INTEGER", 1) in columns_of(c, "ticks")
    assert columns_of(c, "mark_events")[-1] == ("sets", "INTEGER", 0)
    assert load_log(c, 1, "exercise") == log
    assert load_counts(c, 1, "exercise") == {}
    assert c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    c.close()


# --- step 22: the press animation -----------------------------------------------------------------


def test_press_animation_migration_leaves_saved_settings_unpicked(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 22 (K206) adds `settings.press_animation`, NULL on every saved row: unpicked, so each
    device still plays Pop, or None under reduced motion. Every other value stays, the reader
    leaves the key out, and the CHECK takes the eleven choices and NULL only."""
    from tracker_api import db
    from tracker_api.data import load_settings

    c = connect(tmp_path / "f.db")
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[: _step_of(PRESS_ANIMATION_STEP)])
    db.migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 21
    c.execute("INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)")
    c.execute(
        "INSERT INTO settings (user_id, accent, daily_pick, food_pick, goals, limits, daily_goal,"
        " week_title) VALUES (1, '#bf5af2', 6, 5, 'Run 5 km.', 'Knees.', 0, 'number')"
    )
    db.migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    assert c.execute("SELECT press_animation FROM settings").fetchone()[0] is None
    assert load_settings(c, 1) == {
        "accent": "#bf5af2",
        "dailyPick": 6,
        "foodPick": 5,
        "goals": "Run 5 km.",
        "limits": "Knees.",
        "dailyGoal": False,
        "weekTitle": "number",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    assert ("press_animation", "TEXT", 0) in columns_of(c, "settings")
    for choice in ("pop", "ripple", "random", "none"):
        c.execute("UPDATE settings SET press_animation = ?", (choice,))
        picked = load_settings(c, 1)
        assert picked is not None and picked["pressAnimation"] == choice
    c.execute("UPDATE settings SET press_animation = NULL")
    for bad in ("'confetti'", "'Pop'", "''", "1"):
        with pytest.raises(sqlite3.IntegrityError):
            c.execute(f"UPDATE settings SET press_animation = {bad}")  # noqa: S608
    c.close()


def test_ask_access_migration_lets_every_existing_account_ask_and_no_new_one(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 23: the accounts there before it keep Ask; one made after it may not ask until
    `tracker-admin ask` lets it in. The flag is 0 or 1."""
    c = connect(tmp_path / "f.db")
    migrate_through(c, PRESS_ANIMATION_STEP, monkeypatch)
    c.executescript(
        """
        INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0);
        INSERT INTO users (id, username, password_hash, created_at, disabled)
            VALUES (2, 'b', 'h', 0, 1);
        """
    )
    migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    rows = [tuple(r) for r in c.execute("SELECT id, ask FROM users ORDER BY id")]
    assert rows == [(1, 1), (2, 1)]
    c.execute("INSERT INTO users (id, username, password_hash, created_at) VALUES (3, 'c', 'h', 0)")
    assert c.execute("SELECT ask FROM users WHERE id = 3").fetchone()[0] == 0
    with pytest.raises(sqlite3.IntegrityError):
        c.execute("UPDATE users SET ask = 2 WHERE id = 3")
    c.close()


def test_guest_migration_reads_every_account_as_a_member(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 24 (docs/api.md §4) adds `users.guest_until` and `users.guest_client`, nullable, NULL
    on every account already there, and an index on `guest_until`. Every other column, row,
    table and index stays."""
    c = connect(tmp_path / "f.db")
    migrate_through(c, ASK_ACCESS_STEP, monkeypatch)
    c.executescript(
        """
        INSERT INTO users (id, username, password_hash, created_at, admin, ask)
            VALUES (1, 'a@example.com', 'h', 5, 1, 1);
        INSERT INTO users (id, username, password_hash, created_at, disabled)
            VALUES (2, 'b', 'h', 6, 1);
        """
    )
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    before = table_rows(c, *names)
    schema = schema_but(c, "users")
    migrate_through(c, GUEST_STEP, monkeypatch)
    after = table_rows(c, *names)
    assert after.pop("users") == [(*r, None, None) for r in before.pop("users")]
    assert after == before
    assert schema_but(c, "users") == schema
    assert columns_of(c, "users")[-2:] == [
        ("guest_until", "INTEGER", 0),
        ("guest_client", "TEXT", 0),
    ]
    indexes = {
        r["name"]: r["sql"]
        for r in c.execute(
            "SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'users'"
        )
    }
    assert "guest_until" in indexes["users_by_guest_until"]
    with pytest.raises(sqlite3.IntegrityError):
        c.execute("UPDATE users SET guest_until = 'soon' WHERE id = 1")
    c.execute("UPDATE users SET guest_until = 9, guest_client = '10.0.0.1' WHERE id = 2")
    assert c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    c.close()


def before_rest_days(path: Path, monkeypatch: pytest.MonkeyPatch) -> sqlite3.Connection:
    """The production-shaped database of `before_programmes`, migrated to schema 24, the last one
    before rest days, with saved settings of every kind and a counted mark on top."""
    c = before_programmes(path, monkeypatch)
    migrate_through(c, GUEST_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 24
    c.executescript(
        """
        UPDATE settings SET press_animation = 'ripple' WHERE user_id = 1;
        INSERT INTO ticks VALUES (1, 'xhips0002', '2026-10-19', 'cat', 3, 0, 0, 3, 0, 33);
        """
    )
    return c


#: The plans columns from before step 27, in order.
PLANS_V26 = "user_id, section, week, items_json, rev"

#: The settings columns from before step 25, in order.
SETTINGS_V23 = (
    "user_id, accent, daily_pick, item_sections, goals, food_pick, daily_goal, limits,"
    " week_title, press_animation"
)


def test_rest_days_migration_keeps_every_row_of_a_production_shaped_database(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 25 (K218) adds the empty `rest_days` table and two settings columns. Every row of every
    other table stays as it was, the saved settings read Band and Green, and a second run of the
    migration changes nothing."""
    from tracker_api.data import load_settings
    from tracker_api.week_store import load_log, load_rest, load_tracked

    c = before_rest_days(tmp_path / "f.db", monkeypatch)
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    # Later steps add a column to settings (26) and to plans (27): those two compare by the
    # columns they had.
    others = [n for n in names if n not in ("settings", "plans")]
    before = table_rows(c, *others)
    plans_before = sorted(tuple(r) for r in c.execute(f"SELECT {PLANS_V26} FROM plans"))  # noqa: S608
    settings_before = sorted(tuple(r) for r in c.execute(f"SELECT {SETTINGS_V23} FROM settings"))  # noqa: S608
    assert sum(len(v) for v in before.values()) + len(plans_before) > 40
    assert len(settings_before) == 2
    migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    assert table_rows(c, *others) == before
    assert sorted(tuple(r) for r in c.execute(f"SELECT {PLANS_V26} FROM plans")) == plans_before  # noqa: S608
    assert sorted(tuple(r) for r in c.execute(f"SELECT {SETTINGS_V23} FROM settings")) == (  # noqa: S608
        settings_before
    )
    assert [tuple(r) for r in c.execute("SELECT rest_look, rest_colour FROM settings")] == [
        ("band", "green"),
        ("band", "green"),
    ]
    assert c.execute("SELECT count(*) FROM rest_days").fetchone()[0] == 0
    assert c.execute("PRAGMA foreign_key_check").fetchall() == []
    assert c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    saved = load_settings(c, 1)
    assert saved is not None
    assert (saved["restLook"], saved["restColour"], saved["pressAnimation"]) == (
        "band",
        "green",
        "ripple",
    )
    # The new code reads the migrated file: no tracker has rest days yet, and the marks and
    # counts read as before.
    assert load_rest(c, 1, "exercise") == {}
    hips = load_tracked(c, 1, "xhips0002", "2026-10-19")
    assert (hips["rest"], hips["counts"]) == ({}, {"2026-10-19": {"cat": [1, 1, 0, 0, 0, 0, 0]}})
    assert load_log(c, 1, "exercise")["2026-10-12"]["pu"][0] == "great-solid"
    # Run again, the migration is a no-op.
    after = table_rows(c, *names, "rest_days")
    migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    assert table_rows(c, *names, "rest_days") == after
    c.close()


def test_rest_days_migration_reruns_over_a_table_already_there(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The table is made IF NOT EXISTS: a `rest_days` left by a run outside the version bump's
    transaction keeps its rows."""
    from tracker_api import db

    c = before_rest_days(tmp_path / "f.db", monkeypatch)
    table = db.MIGRATIONS[_step_of(REST_DAYS_STEP)].split(";")[0]
    c.execute(table)
    c.execute("INSERT INTO rest_days VALUES (1, 'exercise', '2026-10-19', 4)")
    migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    assert table_rows(c, "rest_days")["rest_days"] == [(1, "exercise", "2026-10-19", 4)]
    c.close()


def test_rest_days_table_is_keyed_checked_and_goes_with_its_user(
    conn: sqlite3.Connection,
) -> None:
    """One row per user, tracker and week, a 7-bit mask of days, strict and without rowid. It
    goes with its user, as ticks do: a tracker is ended, never deleted. The settings columns take
    any text, so a new look or colour needs no table rebuild (K222)."""
    assert columns_of(conn, "rest_days") == [
        ("user_id", "INTEGER", 1),
        ("section", "TEXT", 1),
        ("week", "TEXT", 1),
        ("days", "INTEGER", 1),
    ]
    sql = conn.execute("SELECT sql FROM sqlite_master WHERE name = 'rest_days'").fetchone()[0]
    assert "STRICT" in sql and "WITHOUT ROWID" in sql
    conn.execute(
        "INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)"
    )
    conn.execute(
        "INSERT INTO users (id, username, password_hash, created_at) VALUES (2, 'b', 'h', 0)"
    )
    conn.execute("INSERT INTO rest_days VALUES (1, 'exercise', '2026-10-19', 127)")
    conn.execute("INSERT INTO rest_days VALUES (1, 'exercise', '2026-10-26', 0)")
    conn.execute("INSERT INTO rest_days VALUES (2, 'exercise', '2026-10-19', 1)")
    for bad in (
        "INSERT INTO rest_days VALUES (1, 'exercise', '2026-10-19', 1)",  # the key
        "INSERT INTO rest_days VALUES (1, 'diet', '2026-10-19', 128)",
        "INSERT INTO rest_days VALUES (1, 'diet', '2026-10-19', -1)",
        "INSERT INTO rest_days VALUES (1, 'diet', '2026-10-19', 'x')",  # STRICT
        "INSERT INTO rest_days VALUES (1, 'diet', NULL, 1)",
        "INSERT INTO rest_days VALUES (3, 'diet', '2026-10-19', 1)",  # no user
    ):
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(bad)
    conn.execute(
        "INSERT INTO settings (user_id, accent, daily_pick, rest_look, rest_colour)"
        " VALUES (1, '#30d158', 3, 'stripe', 'teal')"
    )
    conn.execute("DELETE FROM users WHERE id = 1")
    assert table_rows(conn, "rest_days")["rest_days"] == [(2, "exercise", "2026-10-19", 1)]
    assert conn.execute("SELECT count(*) FROM settings").fetchone()[0] == 0


#: The settings columns from before step 26, in order.
SETTINGS_V25 = f"{SETTINGS_V23}, rest_look, rest_colour"


def test_week_view_migration_gives_saved_settings_mon_to_sun(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 26 adds `settings.week_view`. A production-shaped database at schema 25 keeps every row
    of every table and every saved setting, each saved settings row reads as Mon-Sun (`week`), the
    week the app showed, and a second run changes nothing. The CHECK takes the three views only."""
    c = before_rest_days(tmp_path / "f.db", monkeypatch)
    migrate_through(c, REST_DAYS_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 25
    c.execute("UPDATE settings SET rest_look = 'name', rest_colour = 'sand' WHERE user_id = 1")
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    others = [n for n in names if n != "settings"]
    before = table_rows(c, *others)
    settings_before = sorted(tuple(r) for r in c.execute(f"SELECT {SETTINGS_V25} FROM settings"))  # noqa: S608
    assert len(settings_before) == 2
    migrate_through(c, WEEK_VIEW_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 26
    assert table_rows(c, *others) == before
    assert sorted(tuple(r) for r in c.execute(f"SELECT {SETTINGS_V25} FROM settings")) == (  # noqa: S608
        settings_before
    )
    assert [r[0] for r in c.execute("SELECT week_view FROM settings")] == ["week", "week"]
    assert ("week_view", "TEXT", 1) in columns_of(c, "settings")
    assert c.execute("PRAGMA foreign_key_check").fetchall() == []
    assert c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    assert tuple(
        c.execute(
            "SELECT week_view, rest_look, press_animation FROM settings WHERE user_id = 1"
        ).fetchone()
    ) == ("week", "name", "ripple")
    for view in ("last7", "last14", "week"):
        c.execute("UPDATE settings SET week_view = ? WHERE user_id = 1", (view,))
        assert c.execute("SELECT week_view FROM settings WHERE user_id = 1").fetchone()[0] == view
    for bad in ("NULL", "'Week'", "'last'", "'last21'", "''", "7"):
        with pytest.raises(sqlite3.IntegrityError):
            c.execute(f"UPDATE settings SET week_view = {bad}")  # noqa: S608
    # Run again, the migration is a no-op.
    after = table_rows(c, *names)
    migrate_through(c, WEEK_VIEW_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 26
    assert table_rows(c, *names) == after
    c.close()


def test_a_fresh_database_gives_new_settings_mon_to_sun(conn: sqlite3.Connection) -> None:
    """On a fresh schema `week_view` is there, TEXT and NOT NULL with `week` as its default, and a
    settings row written without it reads as Mon-Sun."""
    from tracker_api.data import load_settings

    columns = {r["name"]: r for r in conn.execute("PRAGMA table_info(settings)")}
    assert columns["week_view"]["type"] == "TEXT"
    assert columns["week_view"]["notnull"] == 1
    assert columns["week_view"]["dflt_value"] == "'week'"
    conn.execute(
        "INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)"
    )
    conn.execute("INSERT INTO settings (user_id, accent, daily_pick) VALUES (1, '#30d158', 3)")
    assert conn.execute("SELECT week_view FROM settings").fetchone()[0] == "week"
    saved = load_settings(conn, 1)
    assert saved is not None and saved["weekView"] == "week"
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("UPDATE settings SET week_view = 'fortnight'")


def test_plan_days_migration_keeps_every_row_and_reads_each_plan_the_same_all_week(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 27 adds `plans.days_json`, nullable. A production-shaped database at schema 26 keeps
    every row of every table, each stored plan reads with no day values (NULL), so the same all
    week as before, and a second run changes nothing."""
    from tracker_api.week_store import load_plan_days, load_tracked

    c = before_rest_days(tmp_path / "f.db", monkeypatch)
    migrate_through(c, WEEK_VIEW_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 26
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    others = [n for n in names if n not in ("plans", "settings")]
    before = table_rows(c, *others)
    plans_before = table_rows(c, "plans")["plans"]
    assert plans_before, "the production-shaped database has plans"
    migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION == 42
    assert table_rows(c, *others) == before
    assert (
        sorted(
            tuple(r) for r in c.execute("SELECT user_id, section, week, items_json, rev FROM plans")
        )
        == plans_before
    )
    assert ("days_json", "TEXT", 0) in columns_of(c, "plans")
    assert c.execute("SELECT count(*) FROM plans WHERE days_json IS NOT NULL").fetchone()[0] == 0
    sections = {(r[0], r[1]) for r in c.execute("SELECT user_id, section FROM plans")}
    assert len(sections) > 2
    for user_id, section in sections:
        assert load_plan_days(c, user_id, section, "strength", {}) == {}
    # A plan reads as before, Squat's weight included: the same values all week.
    legs = load_tracked(c, 1, "xlegs0001", "2026-10-19")["plans"]
    assert legs == {"2026-09-07": [{"id": "sq", "name": "Squat", "weight": 40.5}]}
    assert c.execute("PRAGMA foreign_key_check").fetchall() == []
    assert c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    # Run again, the migration is a no-op.
    after = table_rows(c, *names)
    migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    assert table_rows(c, *names) == after
    c.close()


def test_a_fresh_database_stores_a_plan_without_day_values_as_null(
    conn: sqlite3.Connection,
) -> None:
    """On a fresh schema `days_json` is there, TEXT and nullable, and a plan row written without
    it, as the programme engine and older code write them, holds NULL."""
    columns = {r["name"]: r for r in conn.execute("PRAGMA table_info(plans)")}
    assert columns["days_json"]["type"] == "TEXT"
    assert columns["days_json"]["notnull"] == 0
    assert columns["days_json"]["dflt_value"] is None
    conn.execute(
        "INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'a', 'h', 0)"
    )
    conn.execute(
        "INSERT INTO plans (user_id, section, week, items_json, rev)"
        " VALUES (1, 'exercise', '2026-10-19', '[]', 1)"
    )
    assert conn.execute("SELECT days_json FROM plans").fetchone()[0] is None


def test_shade_weeks_migration_leaves_saved_settings_unset(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 28 adds `settings.shade_weeks`, nullable. A production-shaped database at schema 27
    keeps every row of every table, each saved settings row reads with no `shadeWeeks` (off), a
    second run changes nothing, and the CHECK takes 0 and 1 only."""
    from tracker_api.data import load_settings

    c = before_rest_days(tmp_path / "f.db", monkeypatch)
    migrate_through(c, PLAN_DAYS_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 27
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    others = [n for n in names if n != "settings"]
    before = table_rows(c, *others)
    settings_before = sorted(tuple(r) for r in c.execute(f"SELECT {SETTINGS_V25} FROM settings"))  # noqa: S608
    migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION == 42
    assert table_rows(c, *others) == before
    assert sorted(tuple(r) for r in c.execute(f"SELECT {SETTINGS_V25} FROM settings")) == (  # noqa: S608
        settings_before
    )
    assert ("shade_weeks", "INTEGER", 0) in columns_of(c, "settings")
    assert [r[0] for r in c.execute("SELECT shade_weeks FROM settings")] == [None, None]
    saved = load_settings(c, 1)
    assert saved is not None and "shadeWeeks" not in saved
    for value, shade in ((1, True), (0, False)):
        c.execute("UPDATE settings SET shade_weeks = ? WHERE user_id = 1", (value,))
        picked = load_settings(c, 1)
        assert picked is not None and picked["shadeWeeks"] is shade
    for bad in ("2", "-1", "'yes'"):
        with pytest.raises(sqlite3.IntegrityError):
            c.execute(f"UPDATE settings SET shade_weeks = {bad}")  # noqa: S608
    assert c.execute("PRAGMA foreign_key_check").fetchall() == []
    assert c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    after = table_rows(c, *names)
    migrate(c)
    assert table_rows(c, *names) == after
    c.close()


def test_section_look_migration_leaves_saved_settings_unset(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 29 adds `settings.section_look`, nullable. A database at schema 28 keeps every row of
    every table, each saved settings row reads with no `sectionLook` (tiles), a second run
    changes nothing, and the CHECK takes the three looks only."""
    from tracker_api.data import load_settings

    c = before_rest_days(tmp_path / "f.db", monkeypatch)
    migrate_through(c, SHADE_WEEKS_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 28
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    others = [n for n in names if n != "settings"]
    before = table_rows(c, *others)
    migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION == 42
    assert table_rows(c, *others) == before
    assert ("section_look", "TEXT", 0) in columns_of(c, "settings")
    assert [r[0] for r in c.execute("SELECT section_look FROM settings")] == [None, None]
    saved = load_settings(c, 1)
    assert saved is not None and "sectionLook" not in saved
    for look in ("tiles", "dividers", "bands"):
        c.execute("UPDATE settings SET section_look = ? WHERE user_id = 1", (look,))
        picked = load_settings(c, 1)
        assert picked is not None and picked["sectionLook"] == look
    for bad in ("'rows'", "'Tiles'", "1", "''"):
        with pytest.raises(sqlite3.IntegrityError):
            c.execute(f"UPDATE settings SET section_look = {bad}")  # noqa: S608
    assert c.execute("PRAGMA foreign_key_check").fetchall() == []
    assert c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    after = table_rows(c, *names)
    migrate(c)
    assert table_rows(c, *names) == after
    c.close()


def test_icon_names_migration_leaves_saved_settings_unset(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 30 adds `settings.icon_names`, nullable. A database at schema 29 keeps every row of
    every table and every value of its settings, each saved settings row reads with no
    `iconNames` (icons only), a second run changes nothing, and the CHECK takes 0 and 1 only."""
    from tracker_api.data import load_settings

    c = before_rest_days(tmp_path / "f.db", monkeypatch)
    migrate_through(c, SECTION_LOOK_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 29
    c.execute("UPDATE settings SET shade_weeks = 1, section_look = 'bands' WHERE user_id = 1")
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    others = [n for n in names if n != "settings"]
    before = table_rows(c, *others)
    settings_before = table_rows(c, "settings")["settings"]
    migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION == 42
    assert table_rows(c, *others) == before
    # Every row and value as it was, the new column (and step 31's three after it) NULL on each.
    assert [r[: len(r) - 13] for r in table_rows(c, "settings")["settings"]] == settings_before
    assert ("icon_names", "INTEGER", 0) in columns_of(c, "settings")
    assert [r[0] for r in c.execute("SELECT icon_names FROM settings")] == [None, None]
    saved = load_settings(c, 1)
    assert saved is not None and "iconNames" not in saved
    assert (saved["shadeWeeks"], saved["sectionLook"]) == (True, "bands")
    for value, named in ((1, True), (0, False)):
        c.execute("UPDATE settings SET icon_names = ? WHERE user_id = 1", (value,))
        picked = load_settings(c, 1)
        assert picked is not None and picked["iconNames"] is named
    for bad in ("2", "-1", "'yes'"):
        with pytest.raises(sqlite3.IntegrityError):
            c.execute(f"UPDATE settings SET icon_names = {bad}")  # noqa: S608
    assert c.execute("PRAGMA foreign_key_check").fetchall() == []
    assert c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    after = table_rows(c, *names)
    migrate(c)
    assert table_rows(c, *names) == after
    c.close()


#: Step 31's columns on `settings`, in order: Tracker name as the title, Today's border and Fill
#: today's name (K350, K352, K353).
HEADER_LABS_COLUMNS = [
    ("name_title", "INTEGER", 0),
    ("today_border", "TEXT", 0),
    ("today_fill", "INTEGER", 0),
]


def before_header_labs(path: Path, monkeypatch: pytest.MonkeyPatch) -> sqlite3.Connection:
    """The production-shaped database of `before_rest_days`, migrated to schema 30, the last one
    before the header experiment, with every Labs and Appearance pick saved on user 1 (the one
    with an account's worth of rows) and user 2's settings left as they were."""
    c = before_rest_days(path, monkeypatch)
    migrate_through(c, ICON_NAMES_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 30
    c.execute(
        "UPDATE settings SET shade_weeks = 1, section_look = 'dividers', icon_names = 1,"
        " week_view = 'last14', rest_look = 'name', rest_colour = 'violet' WHERE user_id = 1"
    )
    return c


def test_header_labs_migration_keeps_every_saved_setting_and_leaves_the_new_ones_unset(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 31 adds `settings.name_title`, `today_border` and `today_fill`, nullable. A
    production-shaped database at schema 30, with an account's saved settings, keeps every row of
    every table and every value of its settings; each saved settings row reads with none of the
    three keys (off, None, off); a second run changes nothing; the switches' CHECK takes 0 and 1
    only, and the border's column has no CHECK (as `rest_colour`, K222), an unknown value reading
    as not set."""
    from tracker_api.data import load_settings

    c = before_header_labs(tmp_path / "f.db", monkeypatch)
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    others = [n for n in names if n != "settings"]
    before = table_rows(c, *others)
    settings_before = table_rows(c, "settings")["settings"]
    assert len(settings_before) == 2
    migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION == 42
    assert table_rows(c, *others) == before
    # Every row and value as it was, the three new columns (then steps 32's two, 33's and 34's)
    # NULL on each.
    assert [r[:-12] for r in table_rows(c, "settings")["settings"]] == settings_before
    assert columns_of(c, "settings")[-12:-9] == HEADER_LABS_COLUMNS
    new_columns = c.execute("SELECT name_title, today_border, today_fill FROM settings")
    assert [tuple(r) for r in new_columns] == [(None, None, None), (None, None, None)]
    saved = load_settings(c, 1)
    assert saved is not None and not {"nameTitle", "todayBorder", "todayFill"} & set(saved)
    # The account's other picks read as they were saved.
    assert {k: saved[k] for k in ("shadeWeeks", "sectionLook", "iconNames", "weekView")} == {
        "shadeWeeks": True,
        "sectionLook": "dividers",
        "iconNames": True,
        "weekView": "last14",
    }
    assert (saved["restLook"], saved["restColour"]) == ("name", "violet")
    for value, on in ((1, True), (0, False)):
        c.execute(
            "UPDATE settings SET name_title = ?, today_fill = ? WHERE user_id = 1", (value, value)
        )
        picked = load_settings(c, 1)
        assert picked is not None and (picked["nameTitle"], picked["todayFill"]) == (on, on)
    for border in ("none", "orange", "pale-red", "ink", "violet", "sand"):
        c.execute("UPDATE settings SET today_border = ? WHERE user_id = 1", (border,))
        picked = load_settings(c, 1)
        assert picked is not None and picked["todayBorder"] == border
    # A colour a later version adds reads as not set here, rather than failing the read.
    c.execute("UPDATE settings SET today_border = 'teal' WHERE user_id = 1")
    picked = load_settings(c, 1)
    assert picked is not None and "todayBorder" not in picked
    for column in ("name_title", "today_fill"):
        for bad in ("2", "-1", "'yes'"):
            with pytest.raises(sqlite3.IntegrityError):
                c.execute(f"UPDATE settings SET {column} = {bad}")  # noqa: S608
    assert c.execute("PRAGMA foreign_key_check").fetchall() == []
    assert c.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    after = table_rows(c, *names)
    migrate(c)
    assert table_rows(c, *names) == after
    c.close()


def test_header_labs_migration_reruns_from_a_partial_state(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 31's three columns and its version bump commit as one: a step that fails after its
    first ALTER leaves the database at schema 30 with none of the three columns and every saved
    setting as it was, and the next start runs the whole step again."""
    from tracker_api import db

    c = before_header_labs(tmp_path / "f.db", monkeypatch)
    columns_before = columns_of(c, "settings")
    rows_before = table_rows(c, "settings")["settings"]
    step = _step_of(HEADER_LABS_STEP)
    assert step == 30
    sql = db.MIGRATIONS[step]
    # Fail between the step's second and third ALTER: the first two columns are in, the third not.
    first, second, third = (s for s in sql.split(";") if s.strip())
    broken = f"{first};{second}; SELECT * FROM no_such_table;{third};"  # noqa: S608
    monkeypatch.setattr(db, "MIGRATIONS", [*db.MIGRATIONS[:step], broken])
    with pytest.raises(sqlite3.OperationalError):
        db.migrate(c)
    monkeypatch.undo()
    assert c.execute("PRAGMA user_version").fetchone()[0] == 30
    assert columns_of(c, "settings") == columns_before
    assert table_rows(c, "settings")["settings"] == rows_before
    migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    assert columns_of(c, "settings")[-12:-9] == HEADER_LABS_COLUMNS
    assert [r[:-12] for r in table_rows(c, "settings")["settings"]] == rows_before
    c.close()


def test_text_sizes_migration_keeps_every_saved_setting_and_leaves_the_sizes_unset(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 32 adds `settings.name_size` and `sidebar_size` (K391), nullable. A database at schema
    31 keeps every row of every table, saved settings read with neither size, and a size outside
    the range this version takes reads as not set."""
    from tracker_api.data import load_settings

    c = before_header_labs(tmp_path / "f.db", monkeypatch)
    migrate_through(c, HEADER_LABS_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 31
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    others = [n for n in names if n != "settings"]
    before = table_rows(c, *others)
    settings_before = table_rows(c, "settings")["settings"]
    migrate(c)
    migrate(c)  # a second run changes nothing
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION == 42
    assert table_rows(c, *others) == before
    # Every row and value as it was, the two new columns (then steps 33's to 35's) NULL on each.
    assert [r[:-9] for r in table_rows(c, "settings")["settings"]] == settings_before
    assert columns_of(c, "settings")[-9:-7] == [
        ("name_size", "INTEGER", 0),
        ("sidebar_size", "INTEGER", 0),
    ]
    saved = load_settings(c, 1)
    assert saved is not None and not {"nameSize", "sidebarSize"} & set(saved)
    c.execute("UPDATE settings SET name_size = 85, sidebar_size = 100 WHERE user_id = 1")
    picked = load_settings(c, 1)
    assert picked is not None and (picked["nameSize"], picked["sidebarSize"]) == (85, 100)
    c.execute("UPDATE settings SET name_size = 60, sidebar_size = 120 WHERE user_id = 1")
    outside = load_settings(c, 1)
    assert outside is not None and not {"nameSize", "sidebarSize"} & set(outside)
    c.close()


def test_group_layout_migration_keeps_every_saved_setting_and_leaves_the_layout_unset(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 33 adds `settings.group_layout` (K407, K408), nullable. A database at schema 32 keeps
    every row of every table, saved settings read with no `groupLayout` (the name line), each
    layout reads back once set, a second run changes nothing, and the CHECK refuses any other."""
    from tracker_api.data import load_settings

    c = before_header_labs(tmp_path / "f.db", monkeypatch)
    migrate_through(c, TEXT_SIZES_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 32
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    others = [n for n in names if n != "settings"]
    before = table_rows(c, *others)
    settings_before = table_rows(c, "settings")["settings"]
    assert len(settings_before) == 2
    migrate(c)
    migrate(c)  # a second run changes nothing
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION == 42
    assert table_rows(c, *others) == before
    assert [r[:-7] for r in table_rows(c, "settings")["settings"]] == settings_before
    assert columns_of(c, "settings")[-7] == ("group_layout", "TEXT", 0)
    assert [r[0] for r in c.execute("SELECT group_layout FROM settings")] == [None, None]
    saved = load_settings(c, 1)
    assert saved is not None and "groupLayout" not in saved
    for layout in ("section", "name"):
        c.execute("UPDATE settings SET group_layout = ? WHERE user_id = 1", (layout,))
        picked = load_settings(c, 1)
        assert picked is not None and picked["groupLayout"] == layout
    for bad in ("'Section'", "'tiles'", "''", "1"):
        with pytest.raises(sqlite3.IntegrityError):
            c.execute(f"UPDATE settings SET group_layout = {bad}")  # noqa: S608
    c.close()


def test_ui_size_migration_keeps_every_saved_setting_and_leaves_the_size_unset(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 34 adds `settings.ui_size` (K410), nullable. A database at schema 33 keeps every row of
    every table, saved settings read with no `uiSize` (100% in the app), a size reads back once
    set, a second run changes nothing, and a size out of range reads as not set."""
    from tracker_api.data import load_settings

    c = before_header_labs(tmp_path / "f.db", monkeypatch)
    migrate_through(c, GROUP_LAYOUT_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 33
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    others = [n for n in names if n != "settings"]
    before = table_rows(c, *others)
    settings_before = table_rows(c, "settings")["settings"]
    assert len(settings_before) == 2
    migrate(c)
    migrate(c)  # a second run changes nothing
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION == 42
    assert table_rows(c, *others) == before
    assert [r[:-6] for r in table_rows(c, "settings")["settings"]] == settings_before
    assert columns_of(c, "settings")[-6] == ("ui_size", "INTEGER", 0)
    saved = load_settings(c, 1)
    assert saved is not None and "uiSize" not in saved
    c.execute("UPDATE settings SET ui_size = 75 WHERE user_id = 1")
    picked = load_settings(c, 1)
    assert picked is not None and picked["uiSize"] == 75
    c.execute("UPDATE settings SET ui_size = 60 WHERE user_id = 1")
    outside = load_settings(c, 1)
    assert outside is not None and "uiSize" not in outside
    c.close()


def test_recommended_colour_migration_keeps_every_saved_setting_and_leaves_it_unset(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 35 adds `settings.recommended_colour` (K416), nullable and with no CHECK. A database at
    schema 34 keeps every row of every table, saved settings read with no `recommendedColour`
    (Violet), each colour reads back once set, and one this version doesn't know is not set."""
    from tracker_api.data import load_settings

    c = before_header_labs(tmp_path / "f.db", monkeypatch)
    migrate_through(c, UI_SIZE_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 34
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    others = [n for n in names if n != "settings"]
    before = table_rows(c, *others)
    settings_before = table_rows(c, "settings")["settings"]
    assert len(settings_before) == 2
    migrate(c)
    migrate(c)  # a second run changes nothing
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION == 42
    assert table_rows(c, *others) == before
    assert [r[:-5] for r in table_rows(c, "settings")["settings"]] == settings_before
    assert columns_of(c, "settings")[-5] == ("recommended_colour", "TEXT", 0)
    saved = load_settings(c, 1)
    assert saved is not None and "recommendedColour" not in saved
    for colour in setting_values("recommendedColour"):
        c.execute("UPDATE settings SET recommended_colour = ? WHERE user_id = 1", (colour,))
        picked = load_settings(c, 1)
        assert picked is not None and picked["recommendedColour"] == colour
    c.execute("UPDATE settings SET recommended_colour = 'teal' WHERE user_id = 1")
    unknown = load_settings(c, 1)
    assert unknown is not None and "recommendedColour" not in unknown
    c.close()


def test_wheel_clicks_migration_keeps_every_saved_setting_and_leaves_the_clicks_unset(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 36 adds `settings.wheel_clicks` (K420), nullable and with no CHECK. A database at schema
    35 keeps every row of every table, saved settings read with no `wheelClicks` (the app's
    default), a count reads back once set, and one out of range reads as not set."""
    from tracker_api.data import load_settings

    c = before_header_labs(tmp_path / "f.db", monkeypatch)
    migrate_through(c, RECOMMENDED_COLOUR_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 35
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    others = [n for n in names if n != "settings"]
    before = table_rows(c, *others)
    settings_before = table_rows(c, "settings")["settings"]
    assert len(settings_before) == 2
    migrate(c)
    migrate(c)  # a second run changes nothing
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION == 42
    assert table_rows(c, *others) == before
    assert [r[:-4] for r in table_rows(c, "settings")["settings"]] == settings_before
    assert columns_of(c, "settings")[-4] == ("wheel_clicks", "INTEGER", 0)
    saved = load_settings(c, 1)
    assert saved is not None and "wheelClicks" not in saved
    c.execute("UPDATE settings SET wheel_clicks = 2 WHERE user_id = 1")
    picked = load_settings(c, 1)
    assert picked is not None and picked["wheelClicks"] == 2
    c.execute("UPDATE settings SET wheel_clicks = 7 WHERE user_id = 1")
    outside = load_settings(c, 1)
    assert outside is not None and "wheelClicks" not in outside
    c.close()


def test_tracker_colour_migration_keeps_every_tracker_and_gives_none_a_colour(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 37 adds `trackers.colour` (K434), nullable and with no CHECK. A database at schema 36
    keeps every row of every table, each tracker reads with no `colour`, each colour reads back once
    set, a second run changes nothing, and one this version doesn't know reads as none."""
    from tracker_api.shapes import TRACKER_COLOURS
    from tracker_api.tracker_store import load_tracker, load_trackers

    c = before_header_labs(tmp_path / "f.db", monkeypatch)
    migrate_through(c, WHEEL_CLICKS_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 36
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    before = table_rows(c, *names)
    assert len(before["trackers"]) > 3
    migrate(c)
    migrate(c)  # a second run changes nothing
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION == 42
    after = table_rows(c, *names)
    after["settings"] = [r[:-3] for r in after["settings"]]  # steps 38, 39 and 41's
    assert after == before
    assert columns_of(c, "trackers")[-1] == ("colour", "TEXT", 0)
    trackers = load_trackers(c, 1)
    assert trackers and all("colour" not in t for t in trackers)
    first = trackers[0]["id"]
    for colour in TRACKER_COLOURS:
        c.execute("UPDATE trackers SET colour = ? WHERE user_id = 1 AND id = ?", (colour, first))
        picked = load_tracker(c, 1, first)
        assert picked is not None and picked["colour"] == colour
    c.execute("UPDATE trackers SET colour = 'green' WHERE user_id = 1 AND id = ?", (first,))
    unknown = load_tracker(c, 1, first)
    assert unknown is not None and "colour" not in unknown
    c.close()


def test_today_width_migration_keeps_every_saved_setting_and_leaves_it_unset(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 39 adds `settings.today_width` (K440), nullable and with no CHECK. A database at schema
    38 keeps every row of every table, a saved `today_layout` among them, which nothing reads now.
    Saved settings read with no `todayWidth` (the app's default), each width reads back once set,
    and an unknown one reads as not set."""
    from tracker_api.data import load_settings

    c = before_header_labs(tmp_path / "f.db", monkeypatch)
    migrate_through(c, TODAY_LAYOUT_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 38
    c.execute("UPDATE settings SET today_layout = 'above' WHERE user_id = 1")
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    others = [n for n in names if n != "settings"]
    before = table_rows(c, *others)
    settings_before = table_rows(c, "settings")["settings"]
    assert len(settings_before) == 2
    migrate(c)
    migrate(c)  # a second run changes nothing
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION == 42
    assert table_rows(c, *others) == before
    assert [r[:-2] for r in table_rows(c, "settings")["settings"]] == settings_before
    assert columns_of(c, "settings")[-2] == ("today_width", "INTEGER", 0)
    saved = load_settings(c, 1)
    assert saved is not None and not {"todayLayout", "todayWidth"} & set(saved)
    for width in setting_values("todayWidth"):
        c.execute("UPDATE settings SET today_width = ? WHERE user_id = 1", (width,))
        picked = load_settings(c, 1)
        assert picked is not None and picked["todayWidth"] == width
    c.execute("UPDATE settings SET today_width = 60 WHERE user_id = 1")
    unknown = load_settings(c, 1)
    assert unknown is not None and "todayWidth" not in unknown
    c.close()


def test_today_columns_migration_keeps_every_saved_setting_and_leaves_it_unset(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 41 adds `settings.today_columns` (K509), nullable and with no CHECK. A database at
    schema 40 keeps every row of every table, a picked width of Today among them. Saved settings
    read with no `todayColumns` (the app's default), each choice reads back once set, and an unknown
    one reads as not set."""
    from tracker_api.data import load_settings

    c = before_header_labs(tmp_path / "f.db", monkeypatch)
    migrate_through(c, RUN_SUMMARY_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 40
    c.execute("UPDATE settings SET today_width = 100 WHERE user_id = 1")
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    others = [n for n in names if n != "settings"]
    before = table_rows(c, *others)
    settings_before = table_rows(c, "settings")["settings"]
    assert len(settings_before) == 2
    migrate(c)
    migrate(c)  # a second run changes nothing
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION == 42
    assert table_rows(c, *others) == before
    assert [r[:-1] for r in table_rows(c, "settings")["settings"]] == settings_before
    assert columns_of(c, "settings")[-1] == ("today_columns", "INTEGER", 0)
    saved = load_settings(c, 1)
    assert saved is not None and saved["todayWidth"] == 100 and "todayColumns" not in saved
    for columns in setting_values("todayColumns"):
        c.execute("UPDATE settings SET today_columns = ? WHERE user_id = 1", (columns,))
        picked = load_settings(c, 1)
        assert picked is not None and picked["todayColumns"] == columns
    c.execute("UPDATE settings SET today_columns = 3 WHERE user_id = 1")
    unknown = load_settings(c, 1)
    assert unknown is not None and "todayColumns" not in unknown
    c.close()


def test_a_fresh_database_leaves_the_header_labs_settings_unset(conn: sqlite3.Connection) -> None:
    """A new account's saved settings carry none of the three until each is picked."""
    from tracker_api.data import load_settings, put_settings

    conn.execute("INSERT INTO users (username, password_hash, created_at) VALUES ('a', 'h', 0)")
    put_settings(conn, 1, {"accent": "#30d158", "dailyPick": 3})
    saved = load_settings(conn, 1)
    assert saved is not None and not {"nameTitle", "todayBorder", "todayFill"} & set(saved)
    row = conn.execute("SELECT name_title, today_border, today_fill FROM settings").fetchone()
    assert tuple(row) == (None, None, None)


def test_run_summary_migration_keeps_every_run_and_its_log(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 40 adds `programme_runs.summary_json`, nullable. A database at schema 39 with a run, its
    log, a sealed day and a mark event keeps every row, the run has no summary kept, and a second
    run of the migration changes nothing."""
    c = before_header_labs(tmp_path / "f.db", monkeypatch)
    migrate_through(c, TODAY_WIDTH_STEP, monkeypatch)
    assert c.execute("PRAGMA user_version").fetchone()[0] == 39
    c.executescript(
        """
        INSERT INTO programme_runs VALUES (1, 'exercise', NULL, '{}', '{}', '2026-11-23',
            'ended', 3);
        INSERT INTO run_changes VALUES (1, 'exercise', 1, 5, '2026-11-24', '{}', '', 'app', NULL);
        INSERT INTO programme_days VALUES (1, 'exercise', '2026-11-23', 1, '{}', 6);
        INSERT INTO mark_events (user_id, tracker_id, date, item_id, mark, entered_at, source,
            late) VALUES (1, 'exercise', '2026-11-23', 'pu', 'great', 5, 'app', 0);
        """
    )
    names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
    before = table_rows(c, *names)
    migrate(c)
    migrate(c)  # a second run changes nothing
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION == 42
    after = table_rows(c, *names)
    after["settings"] = [r[:-1] for r in after["settings"]]  # step 41's column
    assert after.pop("programme_runs") == [(*r, None) for r in before.pop("programme_runs")]
    assert after == before
    assert columns_of(c, "programme_runs")[-1] == ("summary_json", "TEXT", 0)
    assert c.execute("PRAGMA foreign_key_check").fetchall() == []
    c.close()


def test_order_migration_adds_its_tables_beside_every_row_and_reruns(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Step 42 (docs/specs/2027-01-01-programme-order.md) only adds tables: a programme's rows stay
    as they were, and a run over a table already there finishes."""
    c = connect(tmp_path / "t.db")
    migrate_through(c, TODAY_COLUMNS_STEP, monkeypatch)
    c.execute("INSERT INTO users (username, password_hash, created_at) VALUES ('a', 'x', 0)")
    had = [tuple(r) for r in c.execute("SELECT * FROM trackers ORDER BY id")]
    migrate(c)
    assert c.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
    assert [tuple(r) for r in c.execute("SELECT * FROM trackers ORDER BY id")] == had
    c.execute("PRAGMA user_version = 41")
    migrate(c)
    c.execute("INSERT INTO programme_orders VALUES (1, 'a', 'b', '{}', '[]', '[]')")
    c.execute("INSERT INTO programme_order_days VALUES (1, '2027-01-01', 'x', '[]')")
    c.execute("DELETE FROM users WHERE id = 1")
    for table in ("programme_orders", "programme_order_days"):
        assert c.execute(f"SELECT count(*) FROM {table}").fetchone()[0] == 0  # noqa: S608
    c.close()

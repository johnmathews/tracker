import json
import sqlite3
from dataclasses import replace
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest

from tracker_api import auth, clients, guests, links, logins, seed
from tracker_api.cli import main
from tracker_api.config import Config
from tracker_api.export_format import parse_export
from tracker_api.programme_library import delete_programme, load_programme
from tracker_api.run_store import read_run
from tracker_api.store import When
from tracker_api.tracker_store import load_tracker
from tracker_api.transfer import export_file, import_data
from tracker_api.types import SECTION_TYPES, Section
from tracker_api.week_store import put_details, set_tick

from .conftest import Clock

LOCAL = "http://localhost:5173"
FIXTURE = (
    Path(__file__).resolve().parents[2] / "fixtures" / "programmes" / "valid" / "beginner-5x5.json"
)
#: What the demo run adds: a plan for each of its 8 weeks, and the notes of the squat and the
#: deadlift as their items' details.
RUN_WEEKS, RUN_DETAILS = 8, 2


@pytest.fixture
def local(config: Config) -> Config:
    return replace(config, public_origin=LOCAL, cookie_secure=False)


def today(config: Config) -> date:
    return datetime.fromtimestamp(config.clock()).date()


def user_id(conn: sqlite3.Connection, email: str) -> int:
    return int(conn.execute("SELECT id FROM users WHERE username = ?", (email,)).fetchone()["id"])


def tracked(conn: sqlite3.Connection, local: Config, uid: int, tracker_id: str) -> dict[str, Any]:
    """One tracker's plans, log and details from the account's export."""
    exported = export_file(conn, uid, local.clock())
    return {**exported["sections"][tracker_id], "details": exported["details"][tracker_id]}


@pytest.mark.parametrize(
    ("origin", "secure"),
    [
        ("https://fitness.example.com", True),
        ("http://fitness.example.com", False),
        ("http://localhost:5173", True),
        ("https://localhost:5173", False),
    ],
)
def test_refuses_anything_but_a_local_stack(
    config: Config, conn: sqlite3.Connection, origin: str, secure: bool
) -> None:
    deployed = replace(config, public_origin=origin, cookie_secure=secure)
    with pytest.raises(seed.NotLocal):
        seed.seed(conn, deployed, seed.DEMO_EMAIL, None)
    assert conn.execute("SELECT count(*) FROM users").fetchone()[0] == 0


@pytest.mark.parametrize("origin", ["http://localhost:5173", "http://127.0.0.1:8000"])
def test_accepts_localhost_and_the_loopback_address(
    config: Config, conn: sqlite3.Connection, origin: str
) -> None:
    seed.require_local(replace(config, public_origin=origin, cookie_secure=False))


def test_creates_a_confirmed_demo_account_that_signs_in(
    local: Config, conn: sqlite3.Connection
) -> None:
    result = seed.seed(conn, local, seed.DEMO_EMAIL, None)
    assert result["created"]
    uid = user_id(conn, seed.DEMO_EMAIL)
    assert logins.login(conn, local, seed.DEMO_EMAIL, seed.DEMO_PASSWORD).user_id == uid
    # No mail on a local stack, so the account starts confirmed.
    assert links.confirmed(conn, uid) is True


def test_fills_three_weeks_ending_today_with_every_kind_and_drawing(
    local: Config, conn: sqlite3.Connection
) -> None:
    result = seed.seed(conn, local, seed.DEMO_EMAIL, None)
    # Three weeks of plans in each section, and the demo run's weeks.
    assert result["weeks"] == 9 + RUN_WEEKS
    exported = export_file(conn, user_id(conn, seed.DEMO_EMAIL), local.clock())
    data = parse_export(json.dumps(exported))
    weeks = sorted(data["sections"]["exercise"]["plans"])
    assert len(weeks) == 3
    assert date.fromisoformat(weeks[-1]).weekday() == 0
    marks = {
        m
        for section in ("exercise", "cardio", "diet")
        for week in data["sections"][section]["log"].values()
        for days in week.values()
        for m in days
        if m is not None
    }
    assert {"great", "partial", "missed", "great-solid", "great-hatch"} <= marks
    assert result["ticks"] > 40
    assert exported["settings"] == {
        "accent": "#30d158",
        "dailyPick": 3,
        "foodPick": 2,
        "goals": "",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }


def test_gives_demo_items_details_for_the_item_page(
    local: Config, conn: sqlite3.Connection
) -> None:
    seed.seed(conn, local, seed.DEMO_EMAIL, None)
    uid = user_id(conn, seed.DEMO_EMAIL)
    demo: tuple[tuple[Section, str], ...] = (("exercise", "pu"), ("cardio", "ru"), ("diet", "fish"))
    for section, item_id in demo:
        exported = tracked(conn, local, uid, section)
        # One row, at the first demo week, so every week shows it (D3).
        ((week, details),) = exported["details"][item_id].items()
        assert week == min(exported["plans"])
        assert details["fields"]
        # Every demo field is one the type lists, so the page shows it.
        keys = {f.key for f in SECTION_TYPES[section].fields}
        assert set(details["fields"]) <= keys


@pytest.mark.parametrize("mine", [{"notes": "My own push-up note."}, {}])
def test_keeps_an_accounts_own_details(
    local: Config, conn: sqlite3.Connection, mine: dict[str, Any]
) -> None:
    """The account's own row stays as it is, a cleared one (`{}`) too (F6)."""
    uid = auth.signup(conn, local, "alice@example.com", "her own password")
    week = "2026-10-19"
    put_details(conn, uid, "exercise", "pu", mine, 0, quota=local.user_quota_bytes, week=week)
    result = seed.seed(conn, local, "alice@example.com", None)
    details = tracked(conn, local, uid, "exercise")["details"]
    assert details["pu"] == {week: mine}
    # Running and Fish gain theirs; Push-ups doesn't.
    assert result["details"] == 2 + RUN_DETAILS


def test_leaves_the_days_after_today_empty(local: Config, conn: sqlite3.Connection) -> None:
    seed.seed(conn, local, seed.DEMO_EMAIL, None)
    log = tracked(conn, local, user_id(conn, seed.DEMO_EMAIL), "exercise")["log"]
    day = today(local)
    this_week = max(log)
    for days in log[this_week].values():
        assert all(m is None for m in days[day.weekday() + 1 :])


def test_a_second_run_changes_nothing(local: Config, conn: sqlite3.Connection) -> None:
    seed.seed(conn, local, seed.DEMO_EMAIL, None)
    before = export_file(conn, user_id(conn, seed.DEMO_EMAIL), local.clock())
    again = seed.seed(conn, local, seed.DEMO_EMAIL, None)
    assert again == {
        "created": False,
        "weeks": 0,
        "ticks": 0,
        "details": 0,
        "programmes": 0,
        "runs": 0,
        "shared": 0,
    }
    assert export_file(conn, user_id(conn, seed.DEMO_EMAIL), local.clock()) == before


def test_an_existing_account_keeps_its_password_and_its_own_marks(
    local: Config, conn: sqlite3.Connection
) -> None:
    uid = auth.signup(conn, local, "alice@example.com", "her own password")
    this_monday = today(local).toordinal() - today(local).weekday()
    week = date.fromordinal(this_monday).isoformat()
    # Push-ups on Monday: the demo marks it great; hers says missed and must stay.
    set_tick(conn, uid, "exercise", week, "pu", 0, "missed", quota=local.user_quota_bytes)
    result = seed.seed(conn, local, "alice@example.com", "ignored password")
    assert not result["created"]
    assert logins.login(conn, local, "alice@example.com", "her own password").user_id == uid
    log = tracked(conn, local, uid, "exercise")["log"]
    assert log[week]["pu"][0] == "missed"


def test_counts_this_weeks_squat_sets(local: Config, conn: sqlite3.Connection) -> None:
    """K198: this week's squats (3 sets) count 1 of 3 and 3 of 3 beside the marks the counts
    set; the earlier weeks have none, and a second run adds none."""
    seed.seed(conn, local, seed.DEMO_EMAIL, None)
    uid = user_id(conn, seed.DEMO_EMAIL)
    section = tracked(conn, local, uid, "exercise")
    week = max(section["log"])
    assert today(local).weekday() >= 4  # the test clock's Friday, so every counted day is past
    assert section["counts"][week]["sq"] == [1, 3, 0, 0, 3, 0, 0]
    # The steps and the run count each week; the squats this week only.
    assert [sorted(rows) for rows in section["counts"].values()] == [
        ["lunges", "parkrun"],
        ["lunges", "parkrun"],
        ["lunges", "parkrun", "sq"],
    ]
    assert section["log"][week]["sq"][:5] == [
        "partial-solid",
        "great-solid",
        "missed",
        None,
        "great-solid",
    ]
    seed.seed(conn, local, seed.DEMO_EMAIL, None)
    assert tracked(conn, local, uid, "exercise")["counts"] == section["counts"]


def test_counts_only_the_days_an_account_left_empty(
    local: Config, conn: sqlite3.Connection
) -> None:
    """An account seeded before K198 marked this week's Tuesday squats without a count: that day
    keeps its mark and stays uncounted, and the empty Monday takes the demo's mark and count."""
    uid = auth.signup(conn, local, "alice@example.com", "her own password")
    monday = today(local) - timedelta(days=today(local).weekday())
    week = monday.isoformat()
    set_tick(conn, uid, "exercise", week, "sq", 1, "great", quota=local.user_quota_bytes)
    seed.seed(conn, local, "alice@example.com", None)
    section = tracked(conn, local, uid, "exercise")
    assert section["log"][week]["sq"][:2] == ["partial-solid", "great"]
    assert section["counts"][week]["sq"] == [1, 0, 0, 0, 3, 0, 0]


def test_a_counted_day_after_today_stays_empty() -> None:
    """The demo file blanks a count after today with its mark, so Monday's file counts only
    Monday, and a row with no count left drops out."""
    monday = date(2026, 11, 30)
    file = json.loads(seed.demo_file(monday))
    counts = file["sections"]["exercise"]["counts"]
    assert counts[monday.isoformat()] == {"sq": [1, 0, 0, 0, 0, 0, 0]}


def test_the_demo_has_steps_and_a_run_with_recovery_days(
    local: Config, conn: sqlite3.Connection
) -> None:
    """K238-K241: Walking lunges count steps, 3 sets of 20, and the Park run's days store
    recovery days + 1, each `great-solid`."""
    seed.seed(conn, local, seed.DEMO_EMAIL, None)
    section = tracked(conn, local, user_id(conn, seed.DEMO_EMAIL), "exercise")
    week = max(section["plans"])
    items = {it["id"]: it for it in section["plans"][week]}
    assert items["lunges"] == {
        "id": "lunges",
        "name": "Walking lunges",
        "measure": "steps",
        "sets": 3,
        "reps": 20,
        "target": 2,
    }
    assert items["parkrun"] == {
        "id": "parkrun",
        "name": "Park run",
        "measure": "run",
        "reps": 0,
        "target": 2,
    }
    assert section["counts"][week]["parkrun"] == [0, 4, 0, 0, 0, 0, 0]  # Saturday is to come
    runs = [m for days in section["log"].values() for m in days["parkrun"] if m is not None]
    assert set(runs) == {"great-solid"}


def test_adds_steps_and_a_run_to_an_account_from_before_them(
    local: Config, conn: sqlite3.Connection
) -> None:
    """An account seeded before K238-K241 has the demo weeks' own plans without the lunges and
    the run: a seed now appends them, and the import fills their days and counts. A second run
    changes nothing, and an item the person removed from one week stays removed."""
    seed.seed(conn, local, seed.DEMO_EMAIL, None)
    uid = user_id(conn, seed.DEMO_EMAIL)
    rows = conn.execute(
        "SELECT week, items_json FROM plans WHERE user_id = ? AND section = 'exercise'", (uid,)
    ).fetchall()
    for row in rows:
        items = [
            it for it in json.loads(row["items_json"]) if it["id"] not in ("lunges", "parkrun")
        ]
        conn.execute(
            "UPDATE plans SET items_json = ? WHERE user_id = ? AND section = 'exercise'"
            " AND week = ?",
            (json.dumps(items), uid, row["week"]),
        )
    conn.execute("DELETE FROM ticks WHERE item_id IN ('lunges', 'parkrun')")
    again = seed.seed(conn, local, seed.DEMO_EMAIL, None)
    assert (again["weeks"], again["ticks"] > 0) == (0, True)
    section = tracked(conn, local, uid, "exercise")
    for items in section["plans"].values():
        assert [it["id"] for it in items][-2:] == ["lunges", "parkrun"]
    week = max(section["plans"])
    assert section["counts"][week]["parkrun"] == [0, 4, 0, 0, 0, 0, 0]  # Saturday is to come
    # Taken out of this week by hand: a seed leaves it out, since the tracker has had it.
    this_week = [it for it in section["plans"][week] if it["id"] != "parkrun"]
    conn.execute(
        "UPDATE plans SET items_json = ? WHERE user_id = ? AND section = 'exercise' AND week = ?",
        (json.dumps(this_week), uid, week),
    )
    assert seed.seed(conn, local, seed.DEMO_EMAIL, None)["ticks"] == 0
    after = tracked(conn, local, uid, "exercise")["plans"][week]
    assert [it["id"] for it in after] == [it["id"] for it in this_week]


def test_the_demos_food_shows_each_measure(local: Config, conn: sqlite3.Connection) -> None:
    """K424: water is a count of 5 cups, green at 5 and yellow below; vegetables a traffic light;
    the rest yes or no. Each water count sits beside the mark the count sets."""
    seed.seed(conn, local, seed.DEMO_EMAIL, None)
    food = tracked(conn, local, user_id(conn, seed.DEMO_EMAIL), "diet")
    week = min(food["plans"])
    items = {it["id"]: it for it in food["plans"][week]}
    water = {"measure": "count", "perDay": 5, "unit": "cups"}
    assert items["water"] == {"id": "water", "name": "Water", "target": 7, **water}
    assert items["veg"]["measure"] == "light"
    assert [i for i, it in items.items() if "measure" not in it] == ["fruit", "fish", "nuts"]
    for at, rows in food["counts"].items():
        for n, mark in zip(rows["water"], food["log"][at]["water"], strict=True):
            assert mark == (None if n == 0 else "great-solid" if n >= 5 else "partial-solid")


def test_adds_water_to_an_account_from_before_it_and_leaves_its_vegetables(
    local: Config, conn: sqlite3.Connection
) -> None:
    """An account seeded before K424 gains the water in its own demo weeks, with its counts. The
    vegetables it has stay yes or no: a seed never changes an item the account has."""
    seed.seed(conn, local, seed.DEMO_EMAIL, None)
    uid = user_id(conn, seed.DEMO_EMAIL)
    before = [{"id": "veg", "name": "Vegetables", "target": 7}]
    conn.execute(
        "UPDATE plans SET items_json = ? WHERE user_id = ? AND section = 'diet'",
        (json.dumps(before), uid),
    )
    conn.execute("DELETE FROM ticks WHERE item_id = 'water'")
    again = seed.seed(conn, local, seed.DEMO_EMAIL, None)
    assert (again["weeks"], again["ticks"] > 0) == (0, True)
    food = tracked(conn, local, uid, "diet")
    for items in food["plans"].values():
        assert (items[:-1], items[-1]["id"]) == (before, "water")
    assert food["counts"][min(food["plans"])]["water"] == [5, 3, 5, 0, 6, 5, 2]
    assert seed.seed(conn, local, seed.DEMO_EMAIL, None)["ticks"] == 0


def test_cli_prints_the_login_and_what_it_added(
    local: Config, capsys: pytest.CaptureFixture[str]
) -> None:
    env = {"DATA_DIR": str(local.data_dir), "PUBLIC_ORIGIN": LOCAL, "COOKIE_SECURE": "false"}
    assert main(["seed-demo"], env, clock=Clock()) == 0
    out = capsys.readouterr().out
    assert f"Created {seed.DEMO_EMAIL} with the password '{seed.DEMO_PASSWORD}'." in out
    assert f"Added {9 + RUN_WEEKS} week plans, " in out
    assert f" marks and details for {3 + RUN_DETAILS} items." in out
    assert f"Sign in at {LOCAL}/" in out
    assert main(["seed-demo"], env, clock=Clock()) == 0
    out = capsys.readouterr().out
    assert "already exists; its password is unchanged." in out
    assert "Nothing to add: the demo weeks are already there." in out


def test_cli_prints_the_programme_and_the_run_it_added(
    local: Config, conn: sqlite3.Connection, capsys: pytest.CaptureFixture[str]
) -> None:
    env = {"DATA_DIR": str(local.data_dir), "PUBLIC_ORIGIN": LOCAL, "COOKIE_SECURE": "false"}
    name = seed.PROGRAMME["name"]
    assert main(["seed-demo"], env, clock=Clock()) == 0
    out = capsys.readouterr().out
    assert f"Added the programme {name} to the library." in out
    assert (
        f"Started a run of {name} on the Monday 3 weeks back, as the tracker "
        f"{seed.DEMO_RUN}. Its overview: {LOCAL}/#/programme/{seed.DEMO_RUN}" in out
    )
    # A library programme deleted since comes back on its own: the run is still there.
    assert delete_programme(conn, user_id(conn, seed.DEMO_EMAIL), seed.DEMO_PROGRAMME)
    assert main(["seed-demo"], env, clock=Clock()) == 0
    out = capsys.readouterr().out
    assert f"Added the programme {name} to the library." in out
    assert "Started a run" not in out
    assert "Nothing to add" not in out


def test_cli_reports_details_added_to_weeks_already_there(
    local: Config, conn: sqlite3.Connection, capsys: pytest.CaptureFixture[str]
) -> None:
    env = {"DATA_DIR": str(local.data_dir), "PUBLIC_ORIGIN": LOCAL, "COOKIE_SECURE": "false"}
    assert main(["seed-demo"], env, clock=Clock()) == 0
    # An account seeded before item details: its weeks and marks are there, its details aren't.
    conn.execute("DELETE FROM item_details")
    capsys.readouterr()
    assert main(["seed-demo"], env, clock=Clock()) == 0
    out = capsys.readouterr().out
    assert "Added details for 3 items." in out
    assert "Nothing to add" not in out


def test_cli_refuses_a_deployed_config(config: Config, capsys: pytest.CaptureFixture[str]) -> None:
    env = {"DATA_DIR": str(config.data_dir), "PUBLIC_ORIGIN": "https://fitness.example.com"}
    assert main(["seed-demo"], env, clock=Clock()) == 1
    assert "runs only on a local stack" in capsys.readouterr().err


def test_adds_cardio_to_an_account_from_before_it(local: Config, conn: sqlite3.Connection) -> None:
    """K90: an account seeded before Cardio has its exercise and food weeks; a run now adds
    Cycling (30 min) and Running (5 km) and their marks, and nothing else."""
    seed.seed(conn, local, seed.DEMO_EMAIL, None)
    uid = user_id(conn, seed.DEMO_EMAIL)
    for table in ("plans", "ticks", "item_details"):
        conn.execute(f"DELETE FROM {table} WHERE section = 'cardio'")  # noqa: S608
    before = {s: tracked(conn, local, uid, s) for s in ("exercise", "cardio", "diet")}
    assert before["cardio"] == {"plans": {}, "log": {}, "details": {}}
    again = seed.seed(conn, local, seed.DEMO_EMAIL, None)
    assert (again["weeks"], again["details"]) == (3, 1)
    after = {s: tracked(conn, local, uid, s) for s in ("exercise", "cardio", "diet")}
    assert {k: after[k] for k in ("exercise", "diet")} == {
        k: before[k] for k in ("exercise", "diet")
    }
    this_week = max(after["cardio"]["plans"])
    assert after["cardio"]["plans"][this_week] == [
        {"id": "cy", "name": "Cycling", "duration": 1800, "target": 2},
        {"id": "ru", "name": "Running", "distance": 5, "target": 2},
    ]
    assert seed.seed(conn, local, seed.DEMO_EMAIL, None)["weeks"] == 0


def test_starts_a_running_programme_weeks_back(local: Config, conn: sqlite3.Connection) -> None:
    """The demo account has the beginner programme in its library and a run of it, started
    three weeks before this week's Monday, so today falls in its week 4. Its log holds a pause
    and a change, each made on its own day; the days before today are sealed, and the past weeks
    are marked."""
    result = seed.seed(conn, local, seed.DEMO_EMAIL, None)
    assert (result["programmes"], result["runs"]) == (1, 1)
    uid = user_id(conn, seed.DEMO_EMAIL)
    record = load_programme(conn, uid, seed.DEMO_PROGRAMME)
    assert record is not None
    assert record["doc"] == json.loads(FIXTURE.read_text())
    tracker = load_tracker(conn, uid, seed.DEMO_RUN)
    assert tracker is not None
    assert (tracker["kind"], tracker["name"]) == ("strength", "Beginner 5\u00d75")

    when = When(local.clock(), local.timezone)
    run = read_run(conn, uid, seed.DEMO_RUN, when)
    assert run is not None
    monday = when.today - timedelta(days=when.today.weekday())
    assert run["start"] == (monday - timedelta(weeks=3)).isoformat()
    assert (run["status"], run["week"], run["weeks"]) == ("running", 4, 8)

    changes = {entry["change"]["type"]: entry for entry in run["log"]}
    assert set(changes) == {"pause-activity", "set-increase"}
    assert changes["pause-activity"]["change"] == {
        "type": "pause-activity",
        "activity": "deadlift",
        "weeks": 1,
    }
    assert changes["set-increase"]["change"] == {
        "type": "set-increase",
        "activity": "squat",
        "field": "weight",
        "rate": 7.5,
    }
    for entry in run["log"]:
        assert entry["from"] < when.today.isoformat()
        assert entry["source"] == "app"
        assert entry["reason"]
        assert not entry["undoable"]

    # Every day from the start to yesterday is sealed: the past weeks are a record.
    sealed = conn.execute(
        "SELECT count(*) FROM programme_days WHERE user_id = ? AND tracker_id = ?",
        (uid, seed.DEMO_RUN),
    ).fetchone()[0]
    assert sealed == (when.today - date.fromisoformat(run["start"])).days
    past = [w for w in run["grid"]["weeks"] if w["locked"]]
    assert len(past) == 3
    for week in past:
        assert any(m is not None for cell in week["cells"].values() for m in cell["marks"])
    # The deadlift was paused in week 2, and came back in week 3.
    assert past[1]["cells"]["deadlift"]["reason"]
    assert past[2]["cells"]["deadlift"]["state"] == "running"
    # One mark was entered the day after the day it marks.
    late = conn.execute(
        "SELECT count(*) FROM mark_events WHERE user_id = ? AND tracker_id = ? AND late = 1",
        (uid, seed.DEMO_RUN),
    ).fetchone()[0]
    assert late == 1


def test_adds_the_programme_to_an_account_from_before_it(
    local: Config, conn: sqlite3.Connection
) -> None:
    """An account seeded before programmes has its demo weeks; a run now adds the library
    programme and its run, with the run's weeks, marks and details, and nothing else."""
    uid = auth.signup(conn, local, seed.DEMO_EMAIL, seed.DEMO_PASSWORD)
    old = parse_export(seed.demo_file(today(local)))
    import_data(conn, uid, old, quota=local.user_quota_bytes)
    result = seed.seed(conn, local, seed.DEMO_EMAIL, None)
    assert (result["programmes"], result["runs"]) == (1, 1)
    assert (result["weeks"], result["details"]) == (RUN_WEEKS, RUN_DETAILS)
    marks = conn.execute(
        "SELECT count(*) FROM mark_events WHERE user_id = ? AND tracker_id = ?",
        (uid, seed.DEMO_RUN),
    ).fetchone()[0]
    assert result["ticks"] == marks > 0


SHARED_FIXTURE = FIXTURE.with_name("cardio.json")


def shared_rows(conn: sqlite3.Connection) -> list[tuple[object, ...]]:
    return [tuple(r) for r in conn.execute("SELECT * FROM shared_programmes ORDER BY id")]


def test_adds_one_shared_programme_to_an_empty_shared_library(
    local: Config, conn: sqlite3.Connection
) -> None:
    """Shared library §9: so the shared section has something to show locally. It names no one,
    and a second run adds nothing."""
    assert json.loads(SHARED_FIXTURE.read_text()) == seed.SHARED_PROGRAMME
    result = seed.seed(conn, local, seed.DEMO_EMAIL, None)
    assert result["shared"] == 1
    (row,) = conn.execute("SELECT * FROM shared_programmes").fetchall()
    assert dict(row) == {
        "id": seed.DEMO_SHARED,
        "name": "Base miles",
        "doc_json": json.dumps(seed.SHARED_PROGRAMME, ensure_ascii=False, separators=(",", ":")),
        "rev": 1,
        "published_by": None,
        "source_id": None,
        "published_at": local.clock(),
        "updated_at": local.clock(),
    }
    before = shared_rows(conn)
    assert seed.seed(conn, local, "alice@example.com", None)["shared"] == 0
    assert shared_rows(conn) == before


def test_leaves_a_shared_library_that_has_programmes_alone(
    local: Config, conn: sqlite3.Connection
) -> None:
    conn.execute(
        "INSERT INTO shared_programmes VALUES ('xs1', 'Mine', ?, 4, NULL, NULL, 1, 2)",
        (json.dumps(seed.PROGRAMME),),
    )
    before = shared_rows(conn)
    assert seed.seed(conn, local, seed.DEMO_EMAIL, None)["shared"] == 0
    assert shared_rows(conn) == before


def test_cli_prints_the_shared_programme_it_added(
    local: Config, capsys: pytest.CaptureFixture[str]
) -> None:
    env = {"DATA_DIR": str(local.data_dir), "PUBLIC_ORIGIN": LOCAL, "COOKIE_SECURE": "false"}
    assert main(["seed-demo"], env, clock=Clock()) == 0
    assert "Added the programme Base miles to the shared library." in capsys.readouterr().out
    assert main(["seed-demo"], env, clock=Clock()) == 0
    assert "shared library" not in capsys.readouterr().out


def test_puts_back_a_deleted_library_programme_without_a_second_run(
    local: Config, conn: sqlite3.Connection
) -> None:
    seed.seed(conn, local, seed.DEMO_EMAIL, None)
    uid = user_id(conn, seed.DEMO_EMAIL)
    assert delete_programme(conn, uid, seed.DEMO_PROGRAMME)
    again = seed.seed(conn, local, seed.DEMO_EMAIL, None)
    assert (again["programmes"], again["runs"], again["weeks"], again["ticks"]) == (1, 0, 0, 0)
    runs = conn.execute("SELECT count(*) FROM programme_runs WHERE user_id = ?", (uid,))
    assert runs.fetchone()[0] == 1


# --- the guest seed (docs/api.md §4) ------------------------------------------------------------


def guest(conn: sqlite3.Connection, config: Config) -> int:
    token = clients.CLIENT.set(clients.Client("10.0.0.1", vouched=False))
    try:
        return guests.create_guest(conn, config)
    finally:
        clients.CLIENT.reset(token)


def test_seed_guest_fills_a_guest_as_seed_demo_does_on_any_origin(
    config: Config, conn: sqlite3.Connection
) -> None:
    """A deployed config: the guest seed has no local-only guard, since it prints no login."""
    assert config.public_origin.startswith("https://")
    uid = guest(conn, config)
    result = seed.seed_guest(conn, config, uid)
    assert result["weeks"] == 9 + RUN_WEEKS
    assert (result["programmes"], result["runs"], result["shared"]) == (1, 1, 0)
    assert result["ticks"] > 40
    assert load_programme(conn, uid, seed.DEMO_PROGRAMME) is not None
    assert load_tracker(conn, uid, seed.DEMO_RUN) is not None


def test_seed_guest_leaves_the_shared_library_empty(
    config: Config, conn: sqlite3.Connection
) -> None:
    seed.seed_guest(conn, config, guest(conn, config))
    assert shared_rows(conn) == []


def test_seed_guest_leaves_a_full_shared_library_as_it_was(
    config: Config, conn: sqlite3.Connection
) -> None:
    conn.execute(
        "INSERT INTO shared_programmes VALUES ('xs1', 'Mine', ?, 4, NULL, NULL, 1, 2)",
        (json.dumps(seed.SHARED_PROGRAMME),),
    )
    before = shared_rows(conn)
    seed.seed_guest(conn, config, guest(conn, config))
    assert shared_rows(conn) == before


def test_seed_guest_dates_the_demo_by_the_configs_time_zone(
    config: Config, conn: sqlite3.Connection, clock: Clock
) -> None:
    """F13: Sunday noon in UTC is already Monday in Kiritimati (UTC+14), so the demo weeks end in
    the config's new week, whatever zone the process runs in."""
    from zoneinfo import ZoneInfo

    clock.now = int(datetime(2026, 11, 1, 12, tzinfo=ZoneInfo("UTC")).timestamp())
    config = replace(config, timezone=ZoneInfo("Pacific/Kiritimati"))
    uid = guest(conn, config)
    seed.seed_guest(conn, config, uid)
    weeks = sorted(
        r[0]
        for r in conn.execute(
            "SELECT week FROM plans WHERE user_id = ? AND section = 'exercise'", (uid,)
        )
    )
    assert weeks == ["2026-10-19", "2026-10-26", "2026-11-02"]

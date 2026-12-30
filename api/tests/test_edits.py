"""The MCP write rules in edits.py, over a real database: one item, one mark or the daily targets
at a time, as the app changes them (docs/api.md §3.1)."""

import itertools
import json
import re
import sqlite3
import time
from collections.abc import Callable
from dataclasses import replace
from datetime import date, timedelta
from typing import Any

import pytest

from tracker_api import data, edits, insights, store, tracker_store, week_store
from tracker_api.config import Config
from tracker_api.data import load_settings, put_settings
from tracker_api.plan_items import day_items
from tracker_api.shapes import MAX_ITEM_ID, Item, PlanDays
from tracker_api.types import Section
from tracker_api.week_store import PlanConflict, PlanSaved, load_tracked

from .conftest import START, Clock
from .test_insights import add_user

# The conftest clock is Friday 23 October 2026, in the week of Monday 19 October.
SOURCE = "2026-10-12"
WEEK = "2026-10-19"
LATER = "2026-11-02"
FRIDAY = date(2026, 10, 23)
SQUATS: Item = {"id": "sq", "name": "Squats", "reps": 15, "target": 3}
PLANKS: Item = {"id": "pk", "name": "Plank", "reps": 0, "duration": 60, "target": 2}
SQUATS_WORDS = {"id": "sq", "name": "Squats", "reps": 15, "times_a_week": 3}
PLANKS_WORDS = {"id": "pk", "name": "Plank", "reps": 0, "seconds": 60, "times_a_week": 2}
ID_RE = re.compile(r"x[0-9a-z]+")


@pytest.fixture
def uid(conn: sqlite3.Connection) -> int:
    return add_user(conn)


def plan(conn: sqlite3.Connection, uid: int, week: str, items: list[Item], **kw: Any) -> int:
    """Store a week's plan as a device would, at rev 0; its new rev."""
    section: Section = kw.get("section", "exercise")
    saved = week_store.put_plan(conn, uid, section, week, items, 0, quota=10**9)
    assert isinstance(saved, PlanSaved)
    return saved.rev


def stored(conn: sqlite3.Connection, uid: int, week: str, section: str = "exercise") -> Any:
    """The week's row exactly as stored: `(items_json, rev)`, or None."""
    row = conn.execute(
        "SELECT items_json, rev FROM plans WHERE user_id = ? AND section = ? AND week = ?",
        (uid, section, week),
    ).fetchone()
    return None if row is None else (row["items_json"], row["rev"])


def plans(conn: sqlite3.Connection, uid: int, section: str = "exercise") -> dict[str, Any]:
    return load_tracked(conn, uid, section, WEEK)["plans"]


def set_notes(
    conn: sqlite3.Connection, uid: int, item_id: str, notes: str, section: Section = "exercise"
) -> int:
    """Give an item notes as the app's item page does, keeping its other details; the new rev."""
    current = details_row(conn, uid, item_id, section)
    rev = 0 if current is None else current[1]
    doc = {} if current is None else current[0]
    saved = week_store.put_details(
        conn, uid, section, item_id, {**doc, "notes": notes}, rev, quota=10**9, week=WEEK
    )
    assert isinstance(saved, week_store.DetailsSaved)
    return saved.rev


def details_row(
    conn: sqlite3.Connection, uid: int, item_id: str, section: str = "exercise"
) -> tuple[dict[str, Any], int] | None:
    """An item's details document and rev as stored, or None."""
    row = conn.execute(
        "SELECT details_json, rev FROM item_details"
        " WHERE user_id = ? AND section = ? AND item_id = ?",
        (uid, section, item_id),
    ).fetchone()
    return None if row is None else (json.loads(row["details_json"]), row["rev"])


def detail_weeks(
    conn: sqlite3.Connection, uid: int, item_id: str, section: str = "exercise"
) -> dict[str, tuple[dict[str, Any], int]]:
    """An item's details rows as stored: each week's document and rev."""
    return {
        r["week"]: (json.loads(r["details_json"]), r["rev"])
        for r in conn.execute(
            "SELECT week, details_json, rev FROM item_details"
            " WHERE user_id = ? AND section = ? AND item_id = ?",
            (uid, section, item_id),
        )
    }


def note_at(conn: sqlite3.Connection, uid: int, item_id: str, week: str, text: str) -> None:
    """Give an item a note of `week`'s own, as the app's item page does on that week."""
    saved = week_store.put_details(
        conn, uid, "exercise", item_id, {"notes": text}, 0, quota=10**9, week=week
    )
    assert isinstance(saved, week_store.DetailsSaved)


def add(conn: sqlite3.Connection, config: Config, uid: int, **fields: object) -> edits.PlanEdit:
    week = str(fields.pop("week", WEEK))
    tracker = str(fields.pop("section", "exercise"))
    return edits.add_item(conn, config, uid, tracker, week, fields)


def error(exc: pytest.ExceptionInfo[edits.EditError]) -> tuple[str, str]:
    return exc.value.field, str(exc.value)


# --- the app's words ----------------------------------------------------------------------------


def test_words_map_to_the_stored_keys_and_back() -> None:
    assert edits.WORDS == {
        "name": "name",
        "measure": "measure",
        "sets": "sets",
        "reps": "reps",
        "seconds": "duration",
        "per_side": "perSide",
        "weight_kg": "weight",
        "distance_km": "distance",
        "per_day": "perDay",
        "unit": "unit",
        "times_a_week": "target",
        "group": "group",
        "note": "notes",
        "recommended_days": "recommendedDays",
    }
    item = {
        "id": "a",
        "name": "Rows",
        "sets": 3,
        "reps": 0,
        "duration": 30,
        "perSide": True,
        "weight": 12.5,
        "target": 2,
        "notes": "slow",
    }
    assert edits.in_words(item) == {
        "id": "a",
        "name": "Rows",
        "sets": 3,
        "reps": 0,
        "seconds": 30,
        "per_side": True,
        "weight_kg": 12.5,
        "times_a_week": 2,
        "note": "slow",
    }
    assert edits.in_words({"id": "veg", "name": "Veg", "target": 7}) == {
        "id": "veg",
        "name": "Veg",
        "times_a_week": 7,
    }


def test_new_ids_are_in_the_apps_shape_and_never_reused(monkeypatch: pytest.MonkeyPatch) -> None:
    for _ in range(50):
        new = edits.new_id(set())
        assert ID_RE.fullmatch(new)
        assert len(new) <= MAX_ITEM_ID
    monkeypatch.setattr(time, "time_ns", lambda: 1_000_000 * 36**3)  # base 36: "1000"
    suffixes = iter(["aaaa", "aaaa", "bbbb"])
    monkeypatch.setattr(edits, "_suffix", lambda: next(suffixes))
    assert edits.new_id({"x1000aaaa"}) == "x1000bbbb"


# --- owning a week ------------------------------------------------------------------------------


def test_own_week_keeps_a_weeks_own_plan(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    rev = plan(conn, uid, WEEK, [SQUATS])
    owned = edits.own_week(conn, config, uid, "exercise", WEEK)
    assert owned == {"items": [SQUATS], "rev": rev, "copied_from": None}


def test_own_week_copies_the_carried_plan_and_is_safe_to_repeat(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, SOURCE, [SQUATS])
    source_row = stored(conn, uid, SOURCE)
    owned = edits.own_week(conn, config, uid, "exercise", WEEK)
    assert owned == {"items": [SQUATS], "rev": 1, "copied_from": SOURCE}
    assert stored(conn, uid, SOURCE) == source_row
    again = edits.own_week(conn, config, uid, "exercise", WEEK)
    assert again == {"items": [SQUATS], "rev": 1, "copied_from": None}


def test_own_week_copies_the_defaults_on_an_empty_account(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    owned = edits.own_week(conn, config, uid, "diet", WEEK)
    assert owned["items"] == insights.default_items("diet")
    assert owned["copied_from"] == "defaults"
    assert plans(conn, uid, "diet") == {WEEK: insights.default_items("diet")}


def test_own_week_is_never_another_accounts(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """Both accounts have an `exercise` tracker, and only the first has planned the week."""
    plan(conn, uid, WEEK, [SQUATS])
    owned = edits.own_week(conn, config, add_user(conn, "bob"), "exercise", WEEK)
    assert owned["copied_from"] == "defaults"
    assert owned["items"] == insights.default_items("exercise")
    assert plans(conn, uid) == {WEEK: [SQUATS]}


def test_own_week_adopts_a_copy_another_device_made_meanwhile(
    conn: sqlite3.Connection, config: Config, uid: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The phone creates the week between the read and the write: its plan is the week's now."""
    plan(conn, uid, SOURCE, [SQUATS])
    real = week_store.put_plan_locked

    def phone_first(*args: Any, **kw: Any) -> PlanSaved | PlanConflict:
        if not stored(conn, uid, WEEK):
            real(conn, uid, "exercise", WEEK, [SQUATS, PLANKS], 0, quota=10**9)
        return real(*args, **kw)

    monkeypatch.setattr(week_store, "put_plan_locked", phone_first)
    owned = edits.own_week(conn, config, uid, "exercise", WEEK)
    assert owned == {"items": [SQUATS, PLANKS], "rev": 1, "copied_from": None}


# --- add, update and remove ---------------------------------------------------------------------


def test_add_to_a_week_with_its_own_plan(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, [SQUATS])
    out = add(conn, config, uid, name="  Lunges ", reps=12, per_side=True, times_a_week=2)
    new = out["item"]
    assert ID_RE.fullmatch(new["id"])
    assert new == {
        "id": new["id"],
        "name": "Lunges",
        "reps": 12,
        "per_side": True,
        "times_a_week": 2,
    }
    assert out["before"] == [SQUATS_WORDS]
    assert out["after"] == [new, SQUATS_WORDS]
    assert (out["tracker"], out["week"], out["rev"], out["copied_from"]) == (
        "exercise",
        WEEK,
        2,
        None,
    )
    assert plans(conn, uid)[WEEK][0] == {
        "id": new["id"],
        "name": "Lunges",
        "reps": 12,
        "perSide": True,
        "target": 2,
    }


def test_add_gives_new_items_the_apps_defaults(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    exercise = add(conn, config, uid, name="Dips")["item"]
    assert (exercise["reps"], exercise["times_a_week"]) == (0, 3)
    food = add(conn, config, uid, section="diet", name="Beans", note="  any kind ")["item"]
    assert food == {"id": food["id"], "name": "Beans", "times_a_week": 3, "note": "any kind"}


def test_add_never_reuses_an_id_the_section_has_used(
    conn: sqlite3.Connection, config: Config, uid: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A removed item's marks stay in the log, so its id stays taken (F16)."""
    conn.execute(
        "INSERT INTO ticks (user_id, section, week, item_id, days) VALUES (?, 'exercise', ?, ?, 1)",
        (uid, SOURCE, "xold1"),
    )
    ids = itertools.cycle(["xold1", "sq", "xnew1"])
    monkeypatch.setattr(edits, "_candidate", lambda: next(ids))
    plan(conn, uid, WEEK, [SQUATS])
    assert add(conn, config, uid, name="Dips")["item"]["id"] == "xnew1"


def test_update_changes_only_the_fields_given(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, [{**SQUATS, "weight": 20}, PLANKS])
    set_notes(conn, uid, "sq", "deep")
    out = edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"times_a_week": 5})
    assert out["item"] == {**SQUATS_WORDS, "weight_kg": 20, "note": "deep", "times_a_week": 5}
    assert out["before"][0]["times_a_week"] == 3
    assert out["after"] == [out["item"], PLANKS_WORDS]
    assert out["rev"] == 2


def test_update_switches_between_reps_and_seconds_and_clears_fields(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, [{**SQUATS, "sets": 3, "weight": 20, "perSide": True}])
    set_notes(conn, uid, "sq", "deep")

    def update(**fields: object) -> dict[str, Any]:
        return edits.update_item(conn, config, uid, "exercise", WEEK, "sq", fields)["item"]

    timed = update(seconds=45)
    assert (timed["reps"], timed["seconds"]) == (0, 45)
    counted = update(reps=8)
    assert (counted["reps"], "seconds" in counted) == (8, False)
    cleared = update(sets=0, weight_kg=0, note="", per_side=False)
    assert cleared == {
        "id": "sq",
        "name": "Squats",
        "reps": 8,
        "per_side": False,
        "times_a_week": 3,
    }


def test_update_renames_a_food(conn: sqlite3.Connection, config: Config, uid: int) -> None:
    out = edits.update_item(conn, config, uid, "diet", WEEK, "veg", {"name": "Greens"})
    assert out["item"] == {"id": "veg", "name": "Greens", "times_a_week": 7}
    assert out["copied_from"] == "defaults"


def test_remove_returns_the_removed_item_in_before(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, [SQUATS, PLANKS])
    out = edits.remove_item(conn, config, uid, "exercise", WEEK, "sq")
    assert out["item"] == SQUATS_WORDS
    assert SQUATS_WORDS in out["before"]
    assert out["before"] == [SQUATS_WORDS, PLANKS_WORDS]
    assert out["after"] == [PLANKS_WORDS]
    assert plans(conn, uid)[WEEK] == [PLANKS]


EDITS: dict[str, Callable[[sqlite3.Connection, Config, int, str], edits.PlanEdit]] = {
    "add": lambda c, cfg, u, week: edits.add_item(c, cfg, u, "exercise", week, {"name": "Dips"}),
    "update": lambda c, cfg, u, week: edits.update_item(
        c, cfg, u, "exercise", week, "sq", {"reps": 20}
    ),
    "remove": lambda c, cfg, u, week: edits.remove_item(c, cfg, u, "exercise", week, "sq"),
}


@pytest.mark.parametrize("name", EDITS)
def test_an_edit_to_a_carried_week_leaves_its_source_byte_identical(
    conn: sqlite3.Connection, config: Config, uid: int, name: str
) -> None:
    """F4: the edit copies the source's plan into the week first, and later unplanned weeks then
    follow the edited week, as in the app."""
    plan(conn, uid, SOURCE, [SQUATS, PLANKS])
    source_before = stored(conn, uid, SOURCE)
    assert insights.plan_source(plans(conn, uid), LATER) == SOURCE

    out = EDITS[name](conn, config, uid, WEEK)

    assert stored(conn, uid, SOURCE) == source_before
    assert out["copied_from"] == SOURCE
    assert out["before"] == [SQUATS_WORDS, PLANKS_WORDS]
    assert out["rev"] == 1  # one create, the copy with the edit applied, as the app sends it
    now = plans(conn, uid)
    assert insights.plan_source(now, LATER) == WEEK
    assert insights.week_items("exercise", now, LATER) == now[WEEK]
    assert [edits.in_words(it) for it in now[WEEK]] == out["after"]


@pytest.mark.parametrize("name", EDITS)
def test_an_edit_on_an_empty_account_copies_the_defaults_first(
    conn: sqlite3.Connection, config: Config, uid: int, name: str
) -> None:
    defaults = insights.default_items("exercise")
    assert defaults[2]["id"] == "sq"  # the defaults' squats, which update and remove change
    out = EDITS[name](conn, config, uid, WEEK)
    assert out["copied_from"] == "defaults"
    assert out["before"] == [edits.in_words(it) for it in defaults]
    assert out["rev"] == 1
    assert set(plans(conn, uid)) == {WEEK}
    assert [edits.in_words(it) for it in plans(conn, uid)[WEEK]] == out["after"]


# --- conflicts and the quota --------------------------------------------------------------------


def test_a_conflict_is_replayed_on_the_newer_plan(
    conn: sqlite3.Connection, config: Config, uid: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The phone saves the week between the tool's read and its write: the tool re-reads and
    applies its change to the phone's plan, keeping both."""
    plan(conn, uid, WEEK, [SQUATS])
    real = week_store.put_plan_locked
    calls: list[int] = []

    def phone_between(*args: Any, **kw: Any) -> PlanSaved | PlanConflict:
        calls.append(args[5])
        if len(calls) == 1:
            assert real(conn, uid, "exercise", WEEK, [SQUATS, PLANKS], 1, quota=10**9) == PlanSaved(
                2
            )
        return real(*args, **kw)

    monkeypatch.setattr(week_store, "put_plan_locked", phone_between)
    out = add(conn, config, uid, name="Dips")
    assert calls == [1, 2]
    assert out["before"] == [SQUATS_WORDS, PLANKS_WORDS]
    assert [it["name"] for it in out["after"]] == ["Dips", "Squats", "Plank"]
    assert out["rev"] == 3
    assert stored(conn, uid, WEEK)[1] == 3


def test_three_conflicts_in_a_row_fail_with_a_clear_error(
    conn: sqlite3.Connection, config: Config, uid: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    plan(conn, uid, WEEK, [SQUATS])
    calls: list[int] = []

    def always_newer(*args: Any, **kw: Any) -> PlanConflict:
        calls.append(1)
        return PlanConflict([SQUATS], 99)

    monkeypatch.setattr(week_store, "put_plan_locked", always_newer)
    with pytest.raises(edits.EditError) as e:
        add(conn, config, uid, name="Dips")
    assert len(calls) == edits.MAX_TRIES == 3
    field, text = error(e)
    assert field == "week"
    assert "3 times" in text
    assert "try again" in text


def test_a_change_over_the_quota_is_refused_and_changes_nothing(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, [SQUATS])
    row = stored(conn, uid, WEEK)
    full = replace(config, user_quota_bytes=store.usage(conn, uid))
    with pytest.raises(edits.EditError) as e:
        edits.add_item(conn, full, uid, "exercise", WEEK, {"name": "Dips", "note": "x" * 400})
    field, text = error(e)
    assert field == "quota"
    assert "full" in text
    assert stored(conn, uid, WEEK) == row
    # A change that shrinks the plan still passes on a full account.
    assert edits.remove_item(conn, full, uid, "exercise", WEEK, "sq")["after"] == []


@pytest.mark.parametrize("cause", ["quota", "conflicts"])
def test_a_refused_edit_to_a_carried_week_leaves_it_following_its_source(
    conn: sqlite3.Connection,
    config: Config,
    uid: int,
    monkeypatch: pytest.MonkeyPatch,
    cause: str,
) -> None:
    """The copy and the change are one write, so a refusal leaves no copy behind: a copy alone
    would stop the week following its source's later edits."""
    plan(conn, uid, SOURCE, [SQUATS])
    room = store.usage(conn, uid) + len(b'{"id": "sq", "name": "Squats", "reps": 15, "target": 3}')
    if cause == "conflicts":
        real = week_store.put_plan_locked

        def lose_the_edit(*args: Any, **kw: Any) -> PlanSaved | PlanConflict:
            if len(args[4]) == 2:  # the copy with Dips added
                return PlanConflict([SQUATS], 99)
            return real(*args, **kw)

        monkeypatch.setattr(week_store, "put_plan_locked", lose_the_edit)
    # Room for the copy, but not for the copy with a long note.
    tight = replace(config, user_quota_bytes=room + 100)
    with pytest.raises(edits.EditError):
        edits.add_item(conn, tight, uid, "exercise", WEEK, {"name": "Dips", "note": "x" * 300})
    assert set(plans(conn, uid)) == {SOURCE}


def test_a_mark_refused_for_the_quota_keeps_the_weeks_copy(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """The one refusal that leaves a write behind, as the app's does: the copy fits, the new
    tick row doesn't. The week shows the same items either way."""
    plan(conn, uid, SOURCE, [SQUATS])
    just_the_copy = replace(config, user_quota_bytes=2 * store.usage(conn, uid))
    with pytest.raises(edits.EditError) as e:
        edits.mark_day(conn, just_the_copy, uid, "exercise", FRIDAY, "sq", "great")
    assert e.value.field == "quota"
    assert plans(conn, uid) == {SOURCE: [SQUATS], WEEK: [SQUATS]}
    assert load_tracked(conn, uid, "exercise", WEEK)["log"] == {}


def test_copying_a_week_over_the_quota_is_refused(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    tiny = replace(config, user_quota_bytes=10)
    with pytest.raises(edits.EditError) as e:
        edits.own_week(conn, tiny, uid, "exercise", WEEK)
    assert e.value.field == "quota"
    with pytest.raises(edits.EditError):
        edits.mark_day(conn, tiny, uid, "exercise", FRIDAY, "sq", "great")
    assert plans(conn, uid) == {}
    assert load_tracked(conn, uid, "exercise", WEEK)["log"] == {}


def test_a_new_tick_row_over_the_quota_is_refused(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, [SQUATS])
    full = replace(config, user_quota_bytes=store.usage(conn, uid))
    with pytest.raises(edits.EditError) as e:
        edits.mark_day(conn, full, uid, "exercise", FRIDAY, "sq", "great")
    assert e.value.field == "quota"


# --- notes: the item's details, from today's week on ---------------------------------------------


def test_a_note_lands_in_todays_week_and_the_weeks_after(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """The app reads an item's note from its details, so that is where an agent's goes: never
    into a week's plan, but into today's week's row (the asker's week, by `config`). The weeks
    after it follow; an earlier week with a note of its own keeps it."""
    plan(conn, uid, SOURCE, [SQUATS])
    plan(conn, uid, WEEK, [SQUATS, PLANKS])
    note_at(conn, uid, "sq", SOURCE, "Old.")
    out = edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"note": " Knees out. "})
    assert out["item"] == {**SQUATS_WORDS, "note": "Knees out."}
    # This week carried the October row's note until now.
    assert out["before"] == [{**SQUATS_WORDS, "note": "Old."}, PLANKS_WORDS]
    assert out["after"] == [out["item"], PLANKS_WORDS]
    assert detail_weeks(conn, uid, "sq") == {
        SOURCE: ({"notes": "Old."}, 1),
        WEEK: ({"notes": "Knees out."}, 1),
    }
    assert "notes" not in stored(conn, uid, WEEK)[0]
    for week, text in ((SOURCE, "Old."), (WEEK, "Knees out."), (LATER, "Knees out.")):
        items = insights.week_summary(conn, uid, "exercise", week, FRIDAY)["items"]
        assert items[0]["notes"] == text, week
    # A note alone changes no plan: the week keeps its rev, and the details theirs.
    assert out["rev"] == 1
    assert stored(conn, uid, WEEK)[1] == 1


def test_a_note_goes_to_todays_week_whatever_week_the_call_names(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """An earlier week named in the call keeps its note, and so does a later week with a note
    of its own. `before` and `after` give today's week's notes, the ones the note replaced."""
    plan(conn, uid, SOURCE, [SQUATS])
    note_at(conn, uid, "sq", SOURCE, "October's.")
    note_at(conn, uid, "sq", WEEK, "This week's.")
    note_at(conn, uid, "sq", LATER, "November's.")
    out = edits.update_item(conn, config, uid, "exercise", SOURCE, "sq", {"note": "Knees out."})
    assert out["week"] == SOURCE
    assert out["before"] == [{**SQUATS_WORDS, "note": "This week's."}]
    assert out["after"] == [{**SQUATS_WORDS, "note": "Knees out."}]
    assert detail_weeks(conn, uid, "sq") == {
        SOURCE: ({"notes": "October's."}, 1),
        WEEK: ({"notes": "Knees out."}, 2),
        LATER: ({"notes": "November's."}, 1),
    }
    shown = {
        week: insights.week_summary(conn, uid, "exercise", week, FRIDAY)["items"][0]["notes"]
        for week in (SOURCE, WEEK, "2026-10-26", LATER)
    }
    assert shown == {
        SOURCE: "October's.",
        WEEK: "Knees out.",
        "2026-10-26": "Knees out.",
        LATER: "November's.",
    }


def test_a_note_alone_on_a_carried_week_copies_nothing(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """No plan is copied, and the note is today's week's row: the details row has a week. The
    item's first note pins the week before with what it showed, nothing, so earlier weeks keep
    showing none (K194)."""
    plan(conn, uid, SOURCE, [SQUATS])
    out = edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"note": "Slow."})
    assert (out["rev"], out["copied_from"]) == (0, None)
    assert set(plans(conn, uid)) == {SOURCE}
    assert detail_weeks(conn, uid, "sq") == {SOURCE: ({}, 1), WEEK: ({"notes": "Slow."}, 1)}


def test_a_note_keeps_the_items_fields_and_clears_alone(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, [SQUATS])
    week_store.put_details(
        conn,
        uid,
        "exercise",
        "sq",
        {"notes": "old", "fields": {"equipment": "Rack"}},
        0,
        quota=10**9,
        week=WEEK,
    )
    edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"note": "new"})
    old = ({"notes": "old", "fields": {"equipment": "Rack"}}, 1)
    # The week was the earliest row, so the week before keeps the old note (K194).
    assert detail_weeks(conn, uid, "sq") == {
        SOURCE: old,
        WEEK: ({"notes": "new", "fields": {"equipment": "Rack"}}, 2),
    }
    out = edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"note": ""})
    assert "note" not in out["item"]
    assert out["before"] == [{**SQUATS_WORDS, "note": "new"}]
    cleared = {SOURCE: old, WEEK: ({"fields": {"equipment": "Rack"}}, 3)}
    assert detail_weeks(conn, uid, "sq") == cleared
    # The same note again writes nothing, so the revision holds.
    edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"note": ""})
    assert detail_weeks(conn, uid, "sq") == cleared


def test_a_note_keeps_the_notes_hidden_from_the_week(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """K335: an agent's note writes into the week's document, so a switch that hides the notes
    from the app's week stays as the app left it, through a new note and a cleared one. The agent
    still reads the note: it is hidden from the week, not deleted."""
    plan(conn, uid, WEEK, [SQUATS])
    week_store.put_details(
        conn,
        uid,
        "exercise",
        "sq",
        {"notes": "old", "notesHidden": True},
        0,
        quota=10**9,
        week=WEEK,
    )
    out = edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"note": "new"})
    assert out["item"]["note"] == "new"
    assert detail_weeks(conn, uid, "sq")[WEEK] == ({"notes": "new", "notesHidden": True}, 2)
    edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"note": ""})
    assert detail_weeks(conn, uid, "sq")[WEEK] == ({"notesHidden": True}, 3)
    # The week before was pinned with what it showed, switch and all (K194).
    assert detail_weeks(conn, uid, "sq")[SOURCE] == ({"notes": "old", "notesHidden": True}, 1)


def test_recommended_days_go_to_the_details_from_the_current_week(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """K415: the days are the item's from today's week on, beside its note, which stays. Given
    alone they write no plan; [] clears them."""
    plan(conn, uid, WEEK, [SQUATS])
    edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"note": "Slow."})
    days = {"recommended_days": ["sat", "wed"]}
    out = edits.update_item(conn, config, uid, "exercise", WEEK, "sq", days)
    assert out["item"] == {**SQUATS_WORDS, "note": "Slow.", "recommended_days": ["wed", "sat"]}
    assert out["before"] == [{**SQUATS_WORDS, "note": "Slow."}]
    assert out["rev"] == 1  # the plan was not written
    assert detail_weeks(conn, uid, "sq")[WEEK][0] == {
        "notes": "Slow.",
        "recommendedDays": ["wed", "sat"],
    }
    assert "recommendedDays" not in detail_weeks(conn, uid, "sq")[SOURCE][0]
    cleared = edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"recommended_days": []})
    assert "recommended_days" not in cleared["item"]
    assert detail_weeks(conn, uid, "sq")[WEEK][0] == {"notes": "Slow."}
    added = edits.add_item(
        conn, config, uid, "exercise", WEEK, {"name": "Rows", "recommended_days": ["mon"]}
    )
    assert added["item"]["recommended_days"] == ["mon"]
    for bad in ("wed", ["Wed"], ["wed", "wed"], ["wed", 3], {"wed": True}):
        with pytest.raises(edits.EditError, match="recommended_days: must be a list of days"):
            edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"recommended_days": bad})


def test_a_device_holding_the_old_notes_conflicts(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """An agent's note moves the revision on, so the app's next write from the old copy gets a
    409 with the agent's version, as two devices do."""
    plan(conn, uid, WEEK, [SQUATS])
    seen = set_notes(conn, uid, "sq", "from the phone")
    edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"note": "from the agent"})
    result = week_store.put_details(
        conn, uid, "exercise", "sq", {"notes": "edited offline"}, seen, quota=10**9, week=WEEK
    )
    assert result == week_store.DetailsConflict({"notes": "from the agent"}, seen + 1)


def test_add_with_a_note_gives_the_new_item_details(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    out = add(conn, config, uid, section="diet", name="Beans", note="Any kind.")
    new = out["item"]["id"]
    assert details_row(conn, uid, new, "diet") == ({"notes": "Any kind."}, 1)
    assert "notes" not in plans(conn, uid, "diet")[WEEK][-1]


def test_a_note_over_the_quota_changes_nothing(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """The plan and the note are written in one transaction: a refused note leaves no item."""
    plan(conn, uid, WEEK, [SQUATS])
    row = stored(conn, uid, WEEK)
    room = store.usage(conn, uid) + 200
    tight = replace(config, user_quota_bytes=room)
    with pytest.raises(edits.EditError) as e:
        add(conn, tight, uid, name="Dips", note="x" * 400)
    assert error(e)[0] == "quota"
    assert stored(conn, uid, WEEK) == row
    with pytest.raises(edits.EditError) as e:
        edits.update_item(conn, tight, uid, "exercise", WEEK, "sq", {"note": "x" * 400})
    assert error(e)[0] == "quota"
    assert details_row(conn, uid, "sq") is None


def test_a_note_too_large_to_store_is_refused(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """20,000 code points can be over the 32 KB a document may take as stored (D2)."""
    plan(conn, uid, WEEK, [SQUATS])
    with pytest.raises(edits.EditError) as e:
        edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"note": "🥕" * 20_000})
    field, text = error(e)
    assert field == "note"
    assert "too long" in text
    assert details_row(conn, uid, "sq") is None


# --- refusals -----------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("fields", "field", "words"),
    [
        ({"name": "   "}, "item", "name is empty"),
        ({"name": "x" * 81}, "item", "over 80"),
        ({"name": "Burpees", "reps": 10, "seconds": 30}, "item", "reps or seconds"),
        ({"name": 3}, "name", "text"),
        ({"name": "Dips", "colour": "red"}, "colour", "not a field"),
        ({"name": "Dips", "times_a_week": 8}, "times_a_week", "0 to 7"),
        ({"name": "Dips", "times_a_week": -1}, "times_a_week", "0 to 7"),
        ({"name": "Dips", "times_a_week": True}, "times_a_week", "whole number"),
        ({"name": "Dips", "times_a_week": 2.5}, "times_a_week", "whole number"),
        ({"name": "Dips", "sets": 21}, "sets", "0 to 20"),
        ({"name": "Dips", "reps": 10_000}, "reps", "0 to 9999"),
        ({"name": "Dips", "reps": -3}, "reps", "0 to 9999"),
        ({"name": "Dips", "seconds": 3601}, "seconds", "0 to 3600"),
        ({"name": "Dips", "weight_kg": 501}, "weight_kg", "0 to 500"),
        ({"name": "Dips", "weight_kg": float("nan")}, "weight_kg", "0 to 500"),
        ({"name": "Dips", "weight_kg": "heavy"}, "weight_kg", "number"),
        ({"name": "Dips", "weight_kg": False}, "weight_kg", "number"),
        ({"name": "Dips", "per_side": "yes"}, "per_side", "true or false"),
        ({"name": "Dips", "note": 5}, "note", "text"),
        # An item's notes are its details, which take 20,000 code points (D2), as its page does.
        ({"name": "Dips", "note": "🥕" * 20_001}, "note", "20,000"),
    ],
)
def test_add_refuses_a_bad_field_by_name(
    conn: sqlite3.Connection,
    config: Config,
    uid: int,
    fields: dict[str, object],
    field: str,
    words: str,
) -> None:
    plan(conn, uid, SOURCE, [SQUATS])
    with pytest.raises(edits.EditError) as e:
        add(conn, config, uid, **fields)
    assert e.value.field == field
    assert str(e.value).startswith(f"{field}: ")
    assert words in str(e.value)
    # Nothing changed: the week still follows its source.
    assert set(plans(conn, uid)) == {SOURCE}


def test_add_refuses_exercise_fields_on_a_food(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    with pytest.raises(edits.EditError) as e:
        add(conn, config, uid, section="diet", name="Beans", reps=3)
    assert e.value.field == "reps"
    assert (
        str(e.value)
        == "reps: a food has no reps; it has name, measure, per_day, unit, times_a_week, note, "
        "recommended_days"
    )
    # An exercise field left out (None) is no field at all, as the tools send it.
    out = add(conn, config, uid, section="diet", name="Beans", reps=None, seconds=None)
    assert out["item"]["name"] == "Beans"


def test_add_needs_a_name(conn: sqlite3.Connection, config: Config, uid: int) -> None:
    with pytest.raises(edits.EditError) as e:
        add(conn, config, uid, times_a_week=2)
    assert e.value.field == "item"
    assert "name is empty" in str(e.value)


def test_none_means_not_given(conn: sqlite3.Connection, config: Config, uid: int) -> None:
    out = add(conn, config, uid, name="Dips", sets=None, note=None)
    assert "sets" not in out["item"]
    with pytest.raises(edits.EditError) as e:
        edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"name": None})
    assert "nothing to change" in str(e.value)


@pytest.mark.parametrize("name", ["update", "remove"])
def test_an_unknown_item_is_refused_and_changes_nothing(
    conn: sqlite3.Connection, config: Config, uid: int, name: str
) -> None:
    plan(conn, uid, SOURCE, [PLANKS])
    with pytest.raises(edits.EditError) as e:
        EDITS[name](conn, config, uid, WEEK)
    assert e.value.field == "item_id"
    assert f"no item sq in the week of {WEEK}" in str(e.value)
    assert "week_summary" in str(e.value)
    assert set(plans(conn, uid)) == {SOURCE}


def test_update_refuses_a_change_that_breaks_the_item(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, [SQUATS])
    with pytest.raises(edits.EditError) as e:
        edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"reps": 5, "seconds": 5})
    assert "reps or seconds" in str(e.value)
    with pytest.raises(edits.EditError) as e:
        edits.update_item(conn, config, uid, "exercise", WEEK, "sq", {"name": ""})
    assert "name is empty" in str(e.value)
    assert plans(conn, uid)[WEEK] == [SQUATS]


@pytest.mark.parametrize("week", ["2026-10-20", "2026-02-30", "soon", "2026-10-19\n"])
def test_a_week_that_is_not_a_monday_is_refused(
    conn: sqlite3.Connection, config: Config, uid: int, week: str
) -> None:
    for run in EDITS.values():
        with pytest.raises(edits.EditError) as e:
            run(conn, config, uid, week)
        assert e.value.field == "week"
    with pytest.raises(edits.EditError):
        edits.own_week(conn, config, uid, "exercise", week)
    assert plans(conn, uid) == {}


def test_an_unknown_tracker_is_refused(conn: sqlite3.Connection, config: Config, uid: int) -> None:
    """A tracker id or name the user lacks, another user's included, is refused by name for
    every write, which lists the user's own."""
    other = add_user(conn, "bob")
    tracker_store.create_tracker(conn, other, "xbobs1", "Sleep", "strength", WEEK)
    runs: list[Callable[[str], object]] = [
        lambda t: edits.add_item(conn, config, uid, t, WEEK, {"name": "Nap"}),
        lambda t: edits.update_item(conn, config, uid, t, WEEK, "sq", {"name": "Nap"}),
        lambda t: edits.remove_item(conn, config, uid, t, WEEK, "sq"),
        lambda t: edits.mark_day(conn, config, uid, t, FRIDAY, "sq", "great"),
        lambda t: edits.set_rest_day(conn, config, uid, t, FRIDAY, True),
        lambda t: edits.own_week(conn, config, uid, t, WEEK),
        lambda t: edits.set_daily_targets(conn, uid, {t: 3}),
    ]
    for run in runs:
        for ref in ("sleep", "xbobs1", ""):
            with pytest.raises(edits.EditError) as e:
                run(ref)
            assert e.value.field == "tracker"
            if ref:
                assert str(e.value) == (
                    f"tracker: no tracker has the id or name {ref!r}; the trackers are "
                    "exercise (Strength), cardio (Cardio), diet (Food)"
                )
    assert plans(conn, uid) == {}
    assert rest_rows(conn) == []


# --- marks --------------------------------------------------------------------------------------


def test_mark_day_on_an_unplanned_week_creates_its_plan_first(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, SOURCE, [SQUATS])
    source_row = stored(conn, uid, SOURCE)
    out = edits.mark_day(conn, config, uid, "exercise", FRIDAY, "sq", "great")
    assert out == {
        "tracker": "exercise",
        "date": "2026-10-23",
        "week": WEEK,
        "day": 4,
        "item_id": "sq",
        "before": None,
        "after": "great",
        "days": [None, None, None, None, "great", None, None],
        "rev": 1,
        "copied_from": SOURCE,
    }
    assert plans(conn, uid)[WEEK] == [SQUATS]
    assert stored(conn, uid, SOURCE) == source_row
    assert load_tracked(conn, uid, "exercise", WEEK)["log"][WEEK]["sq"][4] == "great"


def test_mark_day_on_an_empty_account_copies_the_defaults(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    out = edits.mark_day(conn, config, uid, "diet", date(2026, 10, 25), "veg", "great-solid")
    assert (out["week"], out["day"], out["copied_from"]) == (WEEK, 6, "defaults")
    assert plans(conn, uid, "diet")[WEEK] == insights.default_items("diet")


def test_mark_day_changes_and_clears_a_mark(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, [SQUATS])
    edits.mark_day(conn, config, uid, "exercise", FRIDAY, "sq", "great")
    again = edits.mark_day(conn, config, uid, "exercise", FRIDAY, "sq", "partial-hatch")
    assert (again["before"], again["after"], again["copied_from"]) == (
        "great",
        "partial-hatch",
        None,
    )
    cleared = edits.mark_day(conn, config, uid, "exercise", FRIDAY, "sq", None)
    assert (cleared["before"], cleared["after"]) == ("partial-hatch", None)
    assert cleared["days"] == [None] * 7
    repeat = edits.mark_day(conn, config, uid, "exercise", FRIDAY, "sq", None)
    assert (repeat["before"], repeat["after"]) == (None, None)


def test_a_mark_on_a_removed_item_is_refused(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, [SQUATS, PLANKS])
    edits.remove_item(conn, config, uid, "exercise", WEEK, "sq")
    with pytest.raises(edits.EditError) as e:
        edits.mark_day(conn, config, uid, "exercise", FRIDAY, "sq", "great")
    assert e.value.field == "item_id"
    assert "no item sq" in str(e.value)
    assert load_tracked(conn, uid, "exercise", WEEK)["log"] == {}


def test_a_refused_mark_does_not_copy_the_week(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, SOURCE, [SQUATS])
    with pytest.raises(edits.EditError):
        edits.mark_day(conn, config, uid, "exercise", FRIDAY, "nope", "great")
    assert set(plans(conn, uid)) == {SOURCE}


@pytest.mark.parametrize(
    ("section", "item_id", "mark", "field"),
    [
        ("exercise", "sq", "done", "mark"),
        ("exercise", "sq", "GREAT", "mark"),
        ("diet", "veg", "partial", "mark"),
        ("diet", "veg", "partial-solid", "mark"),
        ("exercise", "", "great", "item_id"),
        ("exercise", "x" * 129, "great", "item_id"),
    ],
)
def test_mark_day_refuses_a_bad_mark_or_id(
    conn: sqlite3.Connection,
    config: Config,
    uid: int,
    section: Section,
    item_id: str,
    mark: Any,
    field: str,
) -> None:
    with pytest.raises(edits.EditError) as e:
        edits.mark_day(conn, config, uid, section, FRIDAY, item_id, mark)
    assert e.value.field == field
    assert plans(conn, uid, section) == {}


def test_a_runs_count_is_its_recovery_days_plus_one(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """K238-K241: `recovery` 0 to 3 is stored as 1 to 4, beside `great-solid`; the result gives
    `recovery_days`, never the stored count. A count no run keeps is refused by name."""
    run: Item = {"id": "pr", "name": "Park run", "measure": "run", "reps": 0, "target": 2}
    plan(conn, uid, WEEK, [run, SQUATS])
    out = edits.mark_day(conn, config, uid, "exercise", FRIDAY, "pr", None, recovery=2)
    assert (out["after"], out["recovery_days"], "counts" in out) == (
        "great-solid",
        [None, None, None, None, 2, None, None],
        False,
    )
    assert load_tracked(conn, uid, "exercise", WEEK)["counts"] == {
        WEEK: {"pr": [0, 0, 0, 0, 3, 0, 0]}
    }
    tracker: Any = {"id": "exercise", "name": "Strength", "kind": "strength"}
    for bad in (0, 5, True, "2"):
        with pytest.raises(edits.EditError) as e:
            edits.counted_mark(tracker, run, bad, None)
        assert e.value.field == "recovery_days"
    with pytest.raises(edits.EditError) as e:
        edits.mark_day(conn, config, uid, "exercise", FRIDAY, "pr", None, recovery=True)
    assert error(e) == ("recovery_days", "recovery_days: must be a whole number from 0 to 3")
    # A run on a cardio tracker is no run: its items have no measure.
    cardio: Any = {"id": "cardio", "name": "Cardio", "kind": "cardio"}
    with pytest.raises(edits.EditError) as e:
        edits.counted_mark(cardio, run, 1, None)
    assert e.value.field == "sets"


def test_add_refuses_a_measure_that_is_none(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    with pytest.raises(edits.EditError) as e:
        add(conn, config, uid, name="Lunges", measure="walk")
    assert error(e) == ("measure", "measure: must be one of reps, time, steps, run")


def test_a_food_takes_the_great_marks(conn: sqlite3.Connection, config: Config, uid: int) -> None:
    for mark in ("great", "great-solid", "great-hatch"):
        assert edits.mark_day(conn, config, uid, "diet", FRIDAY, "veg", mark)["after"] == mark


@pytest.mark.parametrize(
    ("text", "ok"),
    [("2026-10-23", True), ("2026-02-30", False), ("23/10/2026", False), ("2026-10-23\n", False)],
)
def test_parse_date(text: str, ok: bool) -> None:
    if ok:
        assert edits.parse_date(text) == FRIDAY
    else:
        with pytest.raises(edits.EditError) as e:
            edits.parse_date(text)
        assert e.value.field == "date"


# --- rest days (K218, K220) ----------------------------------------------------------------------


def rest_rows(conn: sqlite3.Connection) -> list[tuple[Any, ...]]:
    """Every rest_days row as stored: `(user_id, section, week, days)`."""
    return [tuple(r) for r in conn.execute("SELECT * FROM rest_days ORDER BY user_id, section")]


def test_set_rest_day_sets_and_clears_a_day_and_says_so(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """The week is the date's Monday and the day its weekday; a second call with the same
    arguments changes nothing (idempotent), and clearing the last day drops the row."""
    out = edits.set_rest_day(conn, config, uid, "exercise", date(2026, 10, 21), True)
    assert out == {
        "tracker": "exercise",
        "date": "2026-10-21",
        "week": WEEK,
        "day": 2,
        "before": False,
        "after": True,
        "rest": [False, False, True, False, False, False, False],
    }
    assert rest_rows(conn) == [(uid, "exercise", WEEK, 0b100)]
    again = edits.set_rest_day(conn, config, uid, "Strength", date(2026, 10, 21), True)
    assert again == {**out, "before": True}
    assert rest_rows(conn) == [(uid, "exercise", WEEK, 0b100)]
    sunday = edits.set_rest_day(conn, config, uid, "exercise", date(2026, 10, 25), True)
    assert (sunday["day"], sunday["rest"]) == (6, [False, False, True, False, False, False, True])
    cleared = edits.set_rest_day(conn, config, uid, "exercise", date(2026, 10, 21), False)
    assert (cleared["before"], cleared["after"]) == (True, False)
    assert cleared["rest"] == [False] * 6 + [True]
    edits.set_rest_day(conn, config, uid, "exercise", date(2026, 10, 25), False)
    assert rest_rows(conn) == []
    repeat = edits.set_rest_day(conn, config, uid, "exercise", date(2026, 10, 25), False)
    assert (repeat["before"], repeat["after"], repeat["rest"]) == (False, False, [False] * 7)


def test_a_rest_day_never_gives_the_week_a_plan_or_a_mark_event(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """F9, K220: unlike a mark, a rest day doesn't own the week, so a carried week goes on
    following its source; and it is no item's mark, so no evidence row and no tick."""
    plan(conn, uid, SOURCE, [SQUATS])
    source_row = stored(conn, uid, SOURCE)
    edits.set_rest_day(conn, config, uid, "exercise", FRIDAY, True)
    assert set(plans(conn, uid)) == {SOURCE}
    assert stored(conn, uid, SOURCE) == source_row
    assert stored(conn, uid, WEEK) is None
    for table in ("ticks", "mark_events"):
        assert conn.execute(f"SELECT count(*) FROM {table}").fetchone()[0] == 0  # noqa: S608


def test_a_future_rest_day_can_be_set(conn: sqlite3.Connection, config: Config, uid: int) -> None:
    """K220: a rest day can be planned ahead, weeks after today's."""
    out = edits.set_rest_day(conn, config, uid, "diet", date(2026, 11, 3), True)
    assert (out["week"], out["day"], out["after"]) == (LATER, 1, True)
    assert insights.week_summary(conn, uid, "diet", LATER, FRIDAY)["days"][1]["rest"] is True


def test_set_rest_day_refuses_and_writes_nothing(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """A week the tracker doesn't show, a rest that isn't true or false, and a new row over the
    quota are each refused by name, and nothing is stored."""
    tracker_store.create_tracker(conn, uid, "xsleep1", "Sleep", "strength", LATER)
    with pytest.raises(edits.EditError) as e:
        edits.set_rest_day(conn, config, uid, "Sleep", FRIDAY, True)
    assert error(e) == (
        "date",
        f"date: Sleep (xsleep1) starts in the week of {LATER}, so the week of {WEEK} doesn't "
        "show it",
    )
    with pytest.raises(edits.EditError) as e:
        edits.set_rest_day(conn, config, uid, "exercise", FRIDAY, "yes")
    assert error(e) == (
        "rest",
        "rest: must be true to make the day a rest day, or false to clear it",
    )
    full = replace(config, user_quota_bytes=store.usage(conn, uid))
    with pytest.raises(edits.EditError) as e:
        edits.set_rest_day(conn, full, uid, "exercise", FRIDAY, True)
    assert error(e) == (
        "quota",
        "quota: the account is full, so nothing was changed. To free space, delete old Ask "
        "conversations or library programmes in the app, or shorten long notes",
    )
    assert rest_rows(conn) == []


# --- daily targets ------------------------------------------------------------------------------


def targets(conn: sqlite3.Connection, uid: int) -> dict[str, int | None]:
    return {t["id"]: t["dailyTarget"] for t in tracker_store.load_trackers(conn, uid)}


def test_set_daily_targets_keeps_the_accent_and_the_other_target(
    conn: sqlite3.Connection, uid: int
) -> None:
    """The older form: exercises a day and foods a day are the `exercise` and `diet` trackers'
    targets, which the settings keep in step (W4)."""
    put_settings(
        conn, uid, {"accent": "#123456", "dailyPick": 3, "foodPick": 4, "goals": "Run 5 km."}
    )
    out = edits.set_daily_targets(conn, uid, exercises_a_day=5)
    assert out == {
        "targets": [{"tracker": "exercise", "name": "Strength", "before": 3, "after": 5}],
        "daily_goal": True,
    }
    assert load_settings(conn, uid) == {
        "accent": "#123456",
        "dailyPick": 5,
        "foodPick": 4,
        "goals": "Run 5 km.",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    out = edits.set_daily_targets(conn, uid, foods_a_day=1)
    assert out["targets"] == [{"tracker": "diet", "name": "Food", "before": 4, "after": 1}]
    assert load_settings(conn, uid) == {
        "accent": "#123456",
        "dailyPick": 5,
        "foodPick": 1,
        "goals": "Run 5 km.",
        "limits": "",
        "dailyGoal": True,
        "weekTitle": "dates",
        "restLook": "band",
        "restColour": "green",
        "weekView": "week",
    }
    assert targets(conn, uid) == {"exercise": 5, "cardio": None, "diet": 1}


def test_set_daily_targets_keeps_daily_goal_off(conn: sqlite3.Connection, uid: int) -> None:
    """K85: the targets change while Daily goal is off, which stays off; the result says so."""
    put_settings(conn, uid, {"dailyPick": 3, "foodPick": 4, "dailyGoal": False})
    out = edits.set_daily_targets(conn, uid, {"Food": 6})
    assert out == {
        "targets": [{"tracker": "diet", "name": "Food", "before": 4, "after": 6}],
        "daily_goal": False,
    }
    stored = load_settings(conn, uid)
    assert stored is not None and (stored["foodPick"], stored["dailyGoal"]) == (6, False)


def test_set_daily_targets_starts_from_the_defaults(conn: sqlite3.Connection, uid: int) -> None:
    """With no settings saved the trackers hold the targets alone (W4)."""
    out = edits.set_daily_targets(conn, uid, exercises_a_day=8, foods_a_day=1)
    assert [(t["before"], t["after"]) for t in out["targets"]] == [(3, 8), (2, 1)]
    assert out["daily_goal"] is True
    assert targets(conn, uid) == {"exercise": 8, "cardio": None, "diet": 1}
    # The same numbers again change nothing.
    revs = {t["id"]: t["rev"] for t in tracker_store.load_trackers(conn, uid)}
    again = edits.set_daily_targets(conn, uid, exercises_a_day=8, foods_a_day=1)
    assert [(t["before"], t["after"]) for t in again["targets"]] == [(8, 8), (1, 1)]
    assert {t["id"]: t["rev"] for t in tracker_store.load_trackers(conn, uid)} == revs


def test_set_daily_targets_on_any_strength_or_food_tracker(
    conn: sqlite3.Connection, uid: int
) -> None:
    """A tracker the person made keeps its own target: by its id or its name, and the settings
    don't change."""
    put_settings(conn, uid, {"dailyPick": 3, "foodPick": 2})
    tracker_store.create_tracker(conn, uid, "xyoga1", "Yoga", "strength", WEEK)
    tracker_store.create_tracker(conn, uid, "xsnack1", "Snacks", "food", WEEK)
    out = edits.set_daily_targets(conn, uid, {"yoga": 6, "xsnack1": 4}, exercises_a_day=2)
    assert out["targets"] == [
        {"tracker": "xyoga1", "name": "Yoga", "before": 3, "after": 6},
        {"tracker": "xsnack1", "name": "Snacks", "before": 2, "after": 4},
        {"tracker": "exercise", "name": "Strength", "before": 3, "after": 2},
    ]
    assert targets(conn, uid) == {
        "exercise": 2,
        "cardio": None,
        "diet": 2,
        "xyoga1": 6,
        "xsnack1": 4,
    }
    saved = load_settings(conn, uid)
    assert saved is not None and (saved["dailyPick"], saved["foodPick"]) == (2, 2)


def test_set_daily_targets_replays_a_conflict(
    conn: sqlite3.Connection, uid: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Another device's change since the read: the target is set again on the newer copy."""
    real = tracker_store.patch_tracker
    calls: list[int] = []

    def racing(*args: Any) -> Any:
        if not calls:
            # Another device renames the tracker first.
            real(conn, uid, "exercise", {"name": "Lifts"}, 1)
        calls.append(1)
        return real(*args)

    monkeypatch.setattr(tracker_store, "patch_tracker", racing)
    out = edits.set_daily_targets(conn, uid, {"exercise": 5})
    assert len(calls) == 2
    assert out["targets"] == [{"tracker": "exercise", "name": "Strength", "before": 3, "after": 5}]
    stored = tracker_store.load_tracker(conn, uid, "exercise")
    assert stored is not None
    assert (stored["name"], stored["dailyTarget"], stored["rev"]) == ("Lifts", 5, 3)


def test_set_daily_targets_gives_up_after_a_run_of_conflicts(
    conn: sqlite3.Connection, uid: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    stored = tracker_store.load_tracker(conn, uid, "exercise")
    assert stored is not None
    monkeypatch.setattr(
        tracker_store, "patch_tracker", lambda *_: tracker_store.TrackerConflict(stored)
    )
    with pytest.raises(edits.EditError) as e:
        edits.set_daily_targets(conn, uid, {"exercise": 5})
    assert error(e) == (
        "tracker",
        "tracker: another device changed Strength 3 times while this edit ran; nothing was "
        "changed, so try again",
    )


@pytest.mark.parametrize(
    ("args", "kw", "field", "words"),
    [
        (None, {"exercises_a_day": 0}, "exercises_a_day", "1 to 8"),
        (None, {"exercises_a_day": 9}, "exercises_a_day", "1 to 8"),
        (None, {"foods_a_day": -1}, "foods_a_day", "1 to 8"),
        (None, {"foods_a_day": True}, "foods_a_day", "1 to 8"),
        (None, {"exercises_a_day": 3, "foods_a_day": 9}, "foods_a_day", "1 to 8"),
        (None, {}, "daily_target", "give a tracker"),
        ({}, {}, "daily_target", "give a tracker"),
        ({"exercise": 9}, {}, "daily_target", "1 to 8"),
        ({"diet": "two"}, {}, "daily_target", "1 to 8"),
        ({"cardio": 2}, {}, "tracker", "Cardio is a cardio tracker: it has no daily target"),
        ({"Strength": 2}, {"exercises_a_day": 3}, "exercises_a_day", "Strength is given twice"),
        ({"sleep": 2}, {}, "tracker", "no tracker has the id or name 'sleep'"),
    ],
)
def test_set_daily_targets_refuses_and_writes_nothing(
    conn: sqlite3.Connection,
    uid: int,
    args: dict[str, object] | None,
    kw: dict[str, Any],
    field: str,
    words: str,
) -> None:
    put_settings(conn, uid, {"accent": "#123456", "dailyPick": 3, "foodPick": 2})
    before = tracker_store.load_trackers(conn, uid)
    with pytest.raises(edits.EditError) as e:
        # The first of two is checked before the second writes anything.
        edits.set_daily_targets(conn, uid, {"diet": 5, **(args or {})} if args else args, **kw)
    assert e.value.field == field
    assert words in str(e.value)
    assert tracker_store.load_trackers(conn, uid) == before
    assert load_settings(conn, uid) == {
        "accent": "#123456",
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


# --- cardio (K90) --------------------------------------------------------------------------------


def test_cardio_takes_a_session_and_a_distance(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """A cardio item's `seconds` is the whole session's, up to a day, and `distance_km` its km;
    with no cardio plan anywhere, the week starts from none (no defaults)."""
    out = add(conn, config, uid, section="cardio", name="Cycling", seconds=86_400)
    assert (out["before"], out["copied_from"]) == ([], "defaults")
    cycling = out["item"]
    assert cycling == {"id": cycling["id"], "name": "Cycling", "seconds": 86_400, "times_a_week": 3}
    out = add(conn, config, uid, section="cardio", name="Running", distance_km=5)
    assert out["item"]["distance_km"] == 5
    out = edits.update_item(
        conn, config, uid, "cardio", WEEK, cycling["id"], {"seconds": 1800, "distance_km": 0}
    )
    # 0 clears a distance, as a weight of 0 is bodyweight.
    assert out["item"] == {**cycling, "seconds": 1800}
    out = edits.update_item(
        conn, config, uid, "cardio", WEEK, cycling["id"], {"distance_km": 12.345}
    )
    assert out["item"]["distance_km"] == 12.35
    assert [it["name"] for it in plans(conn, uid, "cardio")[WEEK]] == ["Running", "Cycling"]


@pytest.mark.parametrize(
    ("fields", "field", "words"),
    [
        ({"name": "Rowing", "seconds": 86_401}, "seconds", "0 to 86400"),
        ({"name": "Rowing", "distance_km": 1001}, "distance_km", "0 to 1000 km"),
        ({"name": "Rowing", "distance_km": -1}, "distance_km", "0 to 1000 km"),
        ({"name": "Rowing", "distance_km": float("inf")}, "distance_km", "0 to 1000 km"),
        ({"name": "Rowing", "distance_km": "far"}, "distance_km", "number of km"),
        ({"name": "Rowing", "distance_km": True}, "distance_km", "number of km"),
        (
            {"name": "Rowing", "sets": 3},
            "sets",
            "a cardio item has no sets; it has name, seconds, distance_km, times_a_week, note, "
            "recommended_days",
        ),
        ({"name": "Rowing", "weight_kg": 10}, "weight_kg", "a cardio item has no weight_kg"),
    ],
)
def test_cardio_refuses_a_bad_field_by_name(
    conn: sqlite3.Connection,
    config: Config,
    uid: int,
    fields: dict[str, object],
    field: str,
    words: str,
) -> None:
    with pytest.raises(edits.EditError) as e:
        add(conn, config, uid, section="cardio", **fields)
    assert e.value.field == field
    assert words in str(e.value)
    assert plans(conn, uid, "cardio") == {}


@pytest.mark.parametrize("section", ["exercise", "diet"])
def test_a_distance_is_for_cardio_only(
    conn: sqlite3.Connection, config: Config, uid: int, section: Section
) -> None:
    with pytest.raises(edits.EditError) as e:
        add(conn, config, uid, section=section, name="Dips", distance_km=3)
    assert e.value.field == "distance_km"
    assert "has no distance_km" in str(e.value)


def test_an_empty_cardio_update_names_cardios_fields(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    with pytest.raises(edits.EditError) as e:
        edits.update_item(conn, config, uid, "cardio", WEEK, "cy", {})
    assert str(e.value) == (
        "item: nothing to change; give one of name, seconds, distance_km, times_a_week, note, "
        "recommended_days"
    )


def test_cardio_takes_every_mark(conn: sqlite3.Connection, config: Config, uid: int) -> None:
    """A cardio item is marked as an exercise is: great, partial or missed in any drawing."""
    plan(
        conn,
        uid,
        WEEK,
        [{"id": "ru", "name": "Running", "distance": 5, "target": 3}],
        section="cardio",
    )
    for mark in ("partial", "missed-hatch", "great-solid"):
        assert edits.mark_day(conn, config, uid, "cardio", FRIDAY, "ru", mark)["after"] == mark
    with pytest.raises(edits.EditError) as e:
        edits.mark_day(conn, config, uid, "cardio", FRIDAY, "cy", "great")
    assert e.value.field == "item_id"


# --- the account's own trackers (spec §1, §2) -------------------------------------------------


def test_add_and_mark_on_a_new_tracker_by_id_and_by_name(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """A tracker the person made starts empty, takes its kind's fields and marks, and is named
    by its id or by its name in any case. The result names it by id."""
    tracker_store.create_tracker(conn, uid, "xsnack1", "Snacks", "food", SOURCE)
    out = edits.add_item(conn, config, uid, "xsnack1", WEEK, {"name": "Nuts", "times_a_week": 4})
    assert (out["tracker"], out["before"], out["copied_from"]) == ("xsnack1", [], "defaults")
    nuts = out["item"]
    out = edits.add_item(conn, config, uid, "SNACKS", WEEK, {"name": "Dates"})
    assert out["tracker"] == "xsnack1"
    assert [it["name"] for it in out["after"]] == ["Dates", "Nuts"]
    # A food tracker's kind: no sets, and no `partial` marks on a yes or no (K424).
    with pytest.raises(edits.EditError) as e:
        edits.add_item(conn, config, uid, "Snacks", WEEK, {"name": "Figs", "sets": 2})
    assert error(e) == (
        "sets",
        "sets: a food has no sets; it has name, measure, per_day, unit, times_a_week, note, "
        "recommended_days",
    )
    with pytest.raises(edits.EditError) as e:
        edits.mark_day(conn, config, uid, "snacks", FRIDAY, nuts["id"], "partial")
    assert e.value.field == "mark"
    marked = edits.mark_day(conn, config, uid, "snacks", FRIDAY, nuts["id"], "great")
    assert (marked["tracker"], marked["after"]) == ("xsnack1", "great")
    assert load_tracked(conn, uid, "xsnack1", WEEK)["log"][WEEK][nuts["id"]][4] == "great"
    # Update and remove find it the same way.
    out = edits.update_item(conn, config, uid, "Snacks", WEEK, nuts["id"], {"times_a_week": 5})
    assert out["item"]["times_a_week"] == 5
    out = edits.remove_item(conn, config, uid, "xsnack1", WEEK, nuts["id"])
    assert [it["name"] for it in out["after"]] == ["Dates"]
    # The first trackers' defaults stay theirs.
    assert plans(conn, uid) == {}


def test_a_new_strength_tracker_has_no_defaults(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    tracker_store.create_tracker(conn, uid, "xyoga1", "Yoga", "strength", WEEK)
    out = edits.add_item(conn, config, uid, "Yoga", WEEK, {"name": "Plank", "seconds": 60})
    assert out["before"] == []
    assert out["item"] == {**out["item"], "reps": 0, "seconds": 60}
    with pytest.raises(edits.EditError) as e:
        edits.mark_day(conn, config, uid, "Yoga", FRIDAY, "sq", "great")
    assert e.value.field == "item_id"


def test_an_ended_tracker_takes_no_change_from_its_end_week_on(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """Spec §2: deleted this week, a tracker shows in no week from this one on, so a change
    there is refused in plain words. Its earlier weeks still take changes."""
    tracker_store.create_tracker(conn, uid, "xyoga1", "Yoga", "strength", SOURCE)
    plan(conn, uid, SOURCE, [SQUATS], section="xyoga1")
    data.end_tracker(conn, uid, "xyoga1", WEEK)
    message = (
        "Yoga (xyoga1) was deleted from the week of 2026-10-19 on, so the week of 2026-10-19 "
        "doesn't show it; its earlier weeks still do"
    )
    for run, field in (
        (lambda: edits.add_item(conn, config, uid, "Yoga", WEEK, {"name": "Dips"}), "week"),
        (lambda: edits.update_item(conn, config, uid, "Yoga", WEEK, "sq", {"name": "S"}), "week"),
        (lambda: edits.remove_item(conn, config, uid, "Yoga", WEEK, "sq"), "week"),
        (lambda: edits.own_week(conn, config, uid, "Yoga", WEEK), "week"),
        (lambda: edits.mark_day(conn, config, uid, "Yoga", FRIDAY, "sq", "great"), "date"),
    ):
        with pytest.raises(edits.EditError) as e:
            run()
        assert error(e) == (field, f"{field}: {message}")
    later = date(2026, 11, 4)
    with pytest.raises(edits.EditError, match="the week of 2026-11-02 doesn't show it"):
        edits.mark_day(conn, config, uid, "Yoga", later, "sq", "great")
    assert list(plans(conn, uid, "xyoga1")) == [SOURCE]
    assert load_tracked(conn, uid, "xyoga1", WEEK)["log"] == {}
    # The week before its end still takes changes.
    out = edits.add_item(conn, config, uid, "Yoga", SOURCE, {"name": "Dips"})
    assert [it["name"] for it in out["after"]] == ["Dips", "Squats"]
    marked = edits.mark_day(conn, config, uid, "Yoga", date(2026, 10, 12), "sq", "great")
    assert marked["after"] == "great"


def test_a_week_before_a_tracker_starts_takes_no_change(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    tracker_store.create_tracker(conn, uid, "xyoga1", "Yoga", "strength", WEEK)
    with pytest.raises(edits.EditError) as e:
        edits.add_item(conn, config, uid, "Yoga", SOURCE, {"name": "Dips"})
    assert error(e) == (
        "week",
        "week: Yoga (xyoga1) starts in the week of 2026-10-19, so the week of 2026-10-12 "
        "doesn't show it",
    )
    assert plans(conn, uid, "xyoga1") == {}


def test_a_shared_name_is_refused_with_the_ids(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    tracker_store.create_tracker(conn, uid, "xyoga1", "Yoga", "strength", WEEK)
    tracker_store.create_tracker(conn, uid, "xyoga2", "yoga", "food", WEEK)
    with pytest.raises(edits.EditError) as e:
        edits.add_item(conn, config, uid, "Yoga", WEEK, {"name": "Dips"})
    assert error(e) == (
        "tracker",
        "tracker: 2 trackers are named 'Yoga': xyoga1 (Yoga), xyoga2 (yoga); give its id",
    )
    assert edits.add_item(conn, config, uid, "xyoga2", WEEK, {"name": "Dips"})["tracker"] == (
        "xyoga2"
    )


# --- groups (K277, K280) ------------------------------------------------------------------------


def _ex(item_id: str, name: str, group: str | None = None) -> Item:
    item: Item = {"id": item_id, "name": name, "reps": 10, "target": 3}
    if group is not None:
        item["group"] = group
    return item


GROUPED = [
    _ex("be", "Back extensions"),
    _ex("pu", "Push Ups", "Push Ups"),
    _ex("sw", "Sideways", "Push Ups"),
    _ex("ds", "Deep Squats"),
]


def _order(conn: sqlite3.Connection, uid: int) -> list[tuple[str, str | None]]:
    return [(it["id"], it.get("group")) for it in plans(conn, uid)[WEEK]]


def test_add_with_a_group_the_week_has_goes_to_its_top(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, GROUPED)
    out = add(conn, config, uid, name="Lizard", reps=8, group=" push ups ")
    new = out["item"]
    # Spelled as the group is.
    assert new["group"] == "Push Ups"
    assert _order(conn, uid) == [
        ("be", None),
        (new["id"], "Push Ups"),
        ("pu", "Push Ups"),
        ("sw", "Push Ups"),
        ("ds", None),
    ]


def test_add_with_a_new_group_goes_to_the_top_and_starts_it(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, GROUPED)
    new = add(conn, config, uid, name="Dead hang", seconds=30, group="Hangs")["item"]
    assert _order(conn, uid)[0] == (new["id"], "Hangs")
    assert add(conn, config, uid, name="Plank", seconds=30, group="")["item"].get("group") is None


def test_update_moves_an_item_into_a_group_and_out_of_it(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, GROUPED)
    out = edits.update_item(conn, config, uid, "exercise", WEEK, "ds", {"group": "PUSH UPS"})
    assert out["item"]["group"] == "Push Ups"
    assert _order(conn, uid) == [
        ("be", None),
        ("ds", "Push Ups"),
        ("pu", "Push Ups"),
        ("sw", "Push Ups"),
    ]
    # Empty takes it out, to just after its group.
    out = edits.update_item(conn, config, uid, "exercise", WEEK, "ds", {"group": "  "})
    assert "group" not in out["item"]
    assert _order(conn, uid) == [
        ("be", None),
        ("pu", "Push Ups"),
        ("sw", "Push Ups"),
        ("ds", None),
    ]
    # A new group starts where the item is; the last item out ends its group where it was.
    edits.update_item(conn, config, uid, "exercise", WEEK, "be", {"group": "Backs"})
    assert _order(conn, uid)[0] == ("be", "Backs")
    edits.update_item(conn, config, uid, "exercise", WEEK, "be", {"group": ""})
    assert _order(conn, uid)[0] == ("be", None)


def test_update_keeps_a_group_and_its_place_when_other_fields_change(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, GROUPED)
    out = edits.update_item(conn, config, uid, "exercise", WEEK, "sw", {"reps": 12})
    assert out["item"]["group"] == "Push Ups"
    assert [it["id"] for it in out["after"]] == ["be", "pu", "sw", "ds"]
    # Already in the group: it stays where it is.
    edits.update_item(conn, config, uid, "exercise", WEEK, "sw", {"group": "push ups"})
    assert [i for i, _ in _order(conn, uid)] == ["be", "pu", "sw", "ds"]


def test_a_group_name_is_trimmed_as_the_app_trims_it(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, GROUPED)
    # JavaScript's trim takes U+FEFF and U+3000; Python's strip() would keep the U+FEFF.
    out = edits.update_item(
        conn, config, uid, "exercise", WEEK, "ds", {"group": "\ufeffpush ups\u3000"}
    )
    assert out["item"]["group"] == "Push Ups"
    # Blank as JavaScript sees it takes the item out of its group.
    out = edits.update_item(conn, config, uid, "exercise", WEEK, "ds", {"group": "\ufeff\u00a0"})
    assert "group" not in out["item"]
    # U+0085 and U+001F stay: JavaScript's trim keeps them, so the app keeps them too.
    out = edits.update_item(
        conn, config, uid, "exercise", WEEK, "ds", {"group": "\u0085Legs\u001f"}
    )
    assert out["item"]["group"] == "\u0085Legs\u001f"


def test_a_group_is_refused_when_too_long_not_text_or_on_a_food(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan(conn, uid, WEEK, GROUPED)
    with pytest.raises(edits.EditError) as exc:
        add(conn, config, uid, name="Lizard", reps=8, group="x" * 41)
    assert error(exc) == ("group", "group: is over 40 characters")
    with pytest.raises(edits.EditError) as exc:
        add(conn, config, uid, name="Lizard", reps=8, group=7)
    assert error(exc)[0] == "group"
    with pytest.raises(edits.EditError) as exc:
        add(conn, config, uid, section="diet", name="Kale", group="Greens")
    assert error(exc)[0] == "group"
    assert _order(conn, uid) == [(it["id"], it.get("group")) for it in GROUPED]


# --- a change from a day (W6, D5) ---------------------------------------------------------------

#: Wednesday 21 October 2026, 08:00 UTC: two days before the conftest clock, in the same week.
WEDNESDAY = START - 2 * 86_400
#: Push Ups at 3 x 12 all week, as the run's case starts.
PU_12: Item = {"id": "pu", "name": "Push Ups", "sets": 3, "reps": 12, "target": 4}
PU_12_WORDS = {"id": "pu", "name": "Push Ups", "sets": 3, "reps": 12, "times_a_week": 4}
#: The app's `changeFrom` cases' items (src/lib/__tests__/plans.spec.ts).
PU: Item = {"id": "pu", "name": "Push Ups", "sets": 3, "reps": 15, "target": 4}
SQ: Item = {"id": "sq", "name": "Squats", "sets": 3, "reps": 5, "weight": 60, "target": 3}
TWELVE_MON_TUE: PlanDays = {"0": {"pu": {"reps": 12}}, "1": {"pu": {"reps": 12}}}


def plan_with_days(
    conn: sqlite3.Connection, uid: int, week: str, items: list[Item], days: PlanDays
) -> int:
    """Store a week's plan and its day values as the app would, at rev 0; its new rev."""
    saved = week_store.put_plan(conn, uid, "exercise", week, items, 0, quota=10**9, raw_days=days)
    assert isinstance(saved, PlanSaved)
    return saved.rev


def stored_week(conn: sqlite3.Connection, uid: int, week: str) -> tuple[str, str | None] | None:
    """The week's items and day values exactly as stored: `(items_json, days_json)`, or None."""
    row = conn.execute(
        "SELECT items_json, days_json FROM plans"
        " WHERE user_id = ? AND section = 'exercise' AND week = ?",
        (uid, week),
    ).fetchone()
    return None if row is None else (row["items_json"], row["days_json"])


def stored_days(conn: sqlite3.Connection, uid: int, week: str) -> PlanDays:
    return week_store.load_week_days(conn, uid, "exercise", "strength", week)


def each_day(conn: sqlite3.Connection, uid: int, week: str, item_id: str) -> list[Item]:
    """The item as it stands on each day of the week, Monday first, as the readers see it."""
    items = plans(conn, uid)[week]
    days = stored_days(conn, uid, week)
    return [next(it for it in day_items(items, days, d) if it["id"] == item_id) for d in range(7)]


def update(
    conn: sqlite3.Connection,
    config: Config,
    uid: int,
    fields: dict[str, object],
    from_day: object = None,
    *,
    week: str = WEEK,
    item_id: str = "pu",
) -> edits.ItemUpdate:
    return edits.update_item(
        conn, config, uid, "exercise", week, item_id, fields, from_day=from_day
    )


def test_reps_raised_on_a_wednesday_leave_monday_and_tuesday_at_12(
    conn: sqlite3.Connection, config: Config, uid: int, clock: Clock
) -> None:
    """The run's case: Push Ups 3 x 12 go to 15 on Wednesday. With no `from` the change counts
    from today, so Monday and Tuesday keep 12; `before` and `after` are Wednesday's."""
    clock.now = WEDNESDAY
    plan(conn, uid, WEEK, [PU_12])
    out = update(conn, config, uid, {"reps": 15})
    assert (out["from"], out["week_goal"]) == ("2026-10-21", 4)
    assert out["before"] == [PU_12_WORDS]
    assert out["after"] == [out["item"]] == [{**PU_12_WORDS, "reps": 15}]
    assert (out["tracker"], out["week"], out["rev"], out["copied_from"]) == (
        "exercise",
        WEEK,
        2,
        None,
    )
    assert plans(conn, uid)[WEEK] == [{**PU_12, "reps": 15}]
    assert stored_days(conn, uid, WEEK) == TWELVE_MON_TUE
    assert [it["reps"] for it in each_day(conn, uid, WEEK, "pu")] == [12, 12, 15, 15, 15, 15, 15]


def test_from_monday_changes_the_whole_week(
    conn: sqlite3.Connection, config: Config, uid: int, clock: Clock
) -> None:
    """Monday is the whole week: the field's day values are cleared. A field the call gives runs
    to Sunday even at the value Monday already has, so 12 from Monday makes the week 12 (the
    app's form, which shows every field, moves only the ones that differ)."""
    clock.now = WEDNESDAY
    plan_with_days(conn, uid, WEEK, [PU], TWELVE_MON_TUE)
    out = update(conn, config, uid, {"reps": 20}, WEEK)
    assert (out["from"], out["before"][0]["reps"], out["item"]["reps"]) == (WEEK, 12, 20)
    assert plans(conn, uid)[WEEK] == [{**PU, "reps": 20}]
    assert stored_week(conn, uid, WEEK) == (json.dumps([{**PU, "reps": 20}]), None)
    plan_with_days(conn, uid, LATER, [PU], TWELVE_MON_TUE)
    update(conn, config, uid, {"reps": 12}, LATER, week=LATER)
    assert stored_week(conn, uid, LATER) == (json.dumps([PU_12]), None)


@pytest.mark.parametrize(
    ("given", "why"),
    [
        ("2026-10-26", "is not in the week of 2026-10-19 to 2026-10-25"),
        ("2026-10-18", "is not in the week of 2026-10-19 to 2026-10-25"),
        ("2026-10-32", "must be a real date, written YYYY-MM-DD"),
        ("Wednesday", "must be a real date, written YYYY-MM-DD"),
        (20261021, "must be a real date, written YYYY-MM-DD"),
    ],
)
def test_a_from_day_outside_the_week_is_refused_naming_the_week(
    conn: sqlite3.Connection, config: Config, uid: int, given: object, why: str
) -> None:
    plan_with_days(conn, uid, WEEK, [PU], TWELVE_MON_TUE)
    row = stored(conn, uid, WEEK)
    week = stored_week(conn, uid, WEEK)
    with pytest.raises(edits.EditError) as exc:
        update(conn, config, uid, {"reps": 20}, given)
    field, text = error(exc)
    assert field == "from_date"
    assert why in text
    if "not in the week" in why:
        assert text == (
            f"from_date: {given} is not in the week of 2026-10-19 to 2026-10-25; give a day "
            "from 2026-10-19 (Monday, the whole week) to 2026-10-25, or leave from_date out"
        )
    assert (stored(conn, uid, WEEK), stored_week(conn, uid, WEEK)) == (row, week)


def _undo(out: edits.ItemUpdate, item_id: str) -> dict[str, object]:
    """What UNDO_HELP tells an agent to send: each field the change moved, at its `before`
    value on `from` (a field the item leaves out is 0, or false for `per_side`)."""
    (before,) = [it for it in out["before"] if it["id"] == item_id]
    (after,) = [it for it in out["after"] if it["id"] == item_id]

    def none(word: str) -> object:
        return False if word == "per_side" else 0

    words = (set(before) | set(after)) - {"id", "note"}
    return {
        w: before.get(w, none(w)) for w in words if before.get(w, none(w)) != after.get(w, none(w))
    }


@pytest.mark.parametrize(
    "fields",
    [
        {"reps": 15},
        {"reps": 15, "times_a_week": 5},
        {"seconds": 45},
        {"weight_kg": 0},
        {"per_side": False, "sets": 0},
        {"times_a_week": 0},
    ],
)
def test_undo_by_before_and_from_restores_the_week_exactly(
    conn: sqlite3.Connection, config: Config, uid: int, fields: dict[str, object]
) -> None:
    """A week already split once (the weight raised from Wednesday) takes a change from Thursday;
    sending the changed fields' `before` values with the same `from` stores the week as it was,
    items and day values byte for byte."""
    sunday = {**PU_12, "perSide": True, "weight": 25}
    plan_with_days(
        conn, uid, WEEK, [sunday, SQ], {"0": {"pu": {"weight": 20}}, "1": {"pu": {"weight": 20}}}
    )
    original = stored_week(conn, uid, WEEK)
    out = update(conn, config, uid, fields, "2026-10-22")
    assert stored_week(conn, uid, WEEK) != original
    back = update(conn, config, uid, _undo(out, "pu"), out["from"])
    assert stored_week(conn, uid, WEEK) == original
    assert back["after"] == out["before"]
    assert back["from"] == out["from"] == "2026-10-22"


@pytest.mark.parametrize(
    ("items", "days", "fields", "day", "want_items", "want_days"),
    [
        # 12 -> 15 from Wednesday: Monday and Tuesday keep 12.
        ([PU_12], {}, {"reps": 15}, 2, [PU], TWELVE_MON_TUE),
        # From Monday the whole week, clearing the field's day values.
        ([PU], TWELVE_MON_TUE, {"reps": 20}, 0, [{**PU, "reps": 20}], {}),
        # Only the fields given move: a field split on other days stays split.
        ([PU], TWELVE_MON_TUE, {"sets": 4}, 0, [{**PU, "sets": 4}], TWELVE_MON_TUE),
        (
            [PU],
            TWELVE_MON_TUE,
            {"sets": 4},
            3,
            [{**PU, "sets": 4}],
            {
                "0": {"pu": {"sets": 3, "reps": 12}},
                "1": {"pu": {"sets": 3, "reps": 12}},
                "2": {"pu": {"sets": 3}},
            },
        ),
        # A change from Tuesday replaces Wednesday's too: Monday alone keeps 12.
        ([PU], TWELVE_MON_TUE, {"reps": 13}, 1, [{**PU, "reps": 13}], {"0": {"pu": {"reps": 12}}}),
        # From Sunday only Sunday changes.
        (
            [PU],
            {},
            {"reps": 20},
            6,
            [{**PU, "reps": 20}],
            {str(d): {"pu": {"reps": 15}} for d in range(6)},
        ),
        # The name is the week's, whatever the day.
        ([PU], {}, {"name": "Press-ups"}, 2, [{**PU, "name": "Press-ups"}], {}),
        # Turning timed keeps reps or seconds on each day, never both.
        (
            [PU],
            {},
            {"seconds": 30},
            2,
            [{"id": "pu", "name": "Push Ups", "sets": 3, "reps": 0, "duration": 30, "target": 4}],
            {
                "0": {"pu": {"reps": 15, "duration": 0}},
                "1": {"pu": {"reps": 15, "duration": 0}},
            },
        ),
        # A goal from Thursday, and the other items' day values left alone.
        (
            [PU, SQ],
            {"0": {"sq": {"weight": 55}}},
            {"times_a_week": 6},
            3,
            [{**PU, "target": 6}, SQ],
            {
                "0": {"pu": {"target": 4}, "sq": {"weight": 55}},
                "1": {"pu": {"target": 4}},
                "2": {"pu": {"target": 4}},
            },
        ),
    ],
)
def test_the_same_change_as_the_apps_change_from(
    conn: sqlite3.Connection,
    config: Config,
    uid: int,
    items: list[Item],
    days: PlanDays,
    fields: dict[str, object],
    day: int,
    want_items: list[Item],
    want_days: PlanDays,
) -> None:
    """The cases of `changeFrom (D5)` in src/lib/__tests__/plans.spec.ts, through update_item:
    the same week, the same change from the same day, the same items and day values stored."""
    plan_with_days(conn, uid, LATER, items, days)
    from_day = (date.fromisoformat(LATER) + timedelta(days=day)).isoformat()
    update(conn, config, uid, fields, from_day, week=LATER)
    assert load_tracked(conn, uid, "exercise", WEEK)["plans"][LATER] == want_items
    assert stored_days(conn, uid, LATER) == want_days


def test_a_reps_change_never_gives_a_day_reps_and_seconds_both(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """Push Ups at 12 reps to Thursday turned 30-second holds from Friday. 15 reps from
    Wednesday sets Wednesday to Sunday's seconds to 0 as it sets their reps: Sunday is 15 reps,
    not 15 reps and 30 seconds, which the app would have refused."""
    timed: Item = {
        "id": "pu",
        "name": "Push Ups",
        "sets": 3,
        "reps": 0,
        "duration": 30,
        "target": 4,
    }
    to_thursday: PlanDays = {str(d): {"pu": {"reps": 12, "duration": 0}} for d in range(4)}
    plan_with_days(conn, uid, WEEK, [timed], to_thursday)
    out = update(conn, config, uid, {"reps": 15}, "2026-10-21")
    assert out["item"] == {**PU_12_WORDS, "reps": 15}
    assert plans(conn, uid)[WEEK] == [{**PU_12, "reps": 15}]
    week = each_day(conn, uid, WEEK, "pu")
    assert [(it["reps"], it.get("duration", 0)) for it in week] == [(12, 0)] * 2 + [(15, 0)] * 5


def test_a_field_left_alone_keeps_sundays_none(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """Push Ups with 20 kg to Tuesday and bodyweight from Wednesday take 4 sets from Monday:
    Sunday stays bodyweight, with no weight at all, and Monday and Tuesday keep their 20 kg."""
    plan_with_days(
        conn, uid, WEEK, [PU], {"0": {"pu": {"weight": 20}}, "1": {"pu": {"weight": 20}}}
    )
    out = update(conn, config, uid, {"sets": 4}, WEEK)
    assert out["item"] == {**edits.in_words(PU), "sets": 4, "weight_kg": 20}
    assert plans(conn, uid)[WEEK] == [{**PU, "sets": 4}]
    assert stored_days(conn, uid, WEEK) == {
        "0": {"pu": {"weight": 20}},
        "1": {"pu": {"weight": 20}},
    }


def test_week_goal_counts_each_days_goal(
    conn: sqlite3.Connection, config: Config, uid: int, clock: Clock
) -> None:
    """A goal of 3 raised to 5 from Wednesday is 5 for the week; lowered to 0, it is 1."""
    clock.now = WEDNESDAY
    plan(conn, uid, WEEK, [SQUATS])
    raised = update(conn, config, uid, {"times_a_week": 5}, item_id="sq")
    assert (raised["item"]["times_a_week"], raised["week_goal"]) == (5, 5)
    assert raised["before"][0]["times_a_week"] == 3
    lowered = update(conn, config, uid, {"times_a_week": 0}, item_id="sq")
    assert (lowered["item"]["times_a_week"], lowered["week_goal"]) == (0, 1)
    assert insights.week_summary(conn, uid, "exercise", WEEK, FRIDAY)["items"][0]["target"] == 1


def test_a_food_goal_counts_from_a_day_too(
    conn: sqlite3.Connection, config: Config, uid: int, clock: Clock
) -> None:
    clock.now = WEDNESDAY
    out = edits.update_item(conn, config, uid, "diet", WEEK, "veg", {"times_a_week": 0})
    assert (out["from"], out["week_goal"], out["copied_from"]) == ("2026-10-21", 2, "defaults")
    assert week_store.load_week_days(conn, uid, "diet", "food", WEEK) == {
        "0": {"veg": {"target": 7}},
        "1": {"veg": {"target": 7}},
    }


def test_any_other_week_counts_from_its_monday_by_default(
    conn: sqlite3.Connection, config: Config, uid: int, clock: Clock
) -> None:
    clock.now = WEDNESDAY
    for week in (SOURCE, LATER):
        plan(conn, uid, week, [PU_12])
        out = update(conn, config, uid, {"reps": 15}, week=week)
        assert out["from"] == week
        assert stored_week(conn, uid, week) == (json.dumps([PU]), None)


def test_a_from_day_change_to_a_carried_week_copies_it_with_its_day_values(
    conn: sqlite3.Connection, config: Config, uid: int, clock: Clock
) -> None:
    """The copy and the split are one create at rev 0; the source week is never written."""
    clock.now = WEDNESDAY
    plan(conn, uid, SOURCE, [PU_12])
    source = stored_week(conn, uid, SOURCE)
    out = update(conn, config, uid, {"reps": 15})
    assert (out["copied_from"], out["rev"], out["from"]) == (SOURCE, 1, "2026-10-21")
    assert stored_week(conn, uid, SOURCE) == source
    assert stored_days(conn, uid, WEEK) == TWELVE_MON_TUE


def test_name_and_group_never_split_a_week(
    conn: sqlite3.Connection, config: Config, uid: int, clock: Clock
) -> None:
    clock.now = WEDNESDAY
    plan_with_days(conn, uid, WEEK, [PU], TWELVE_MON_TUE)
    out = update(conn, config, uid, {"name": "Press-ups", "group": "Push"})
    assert out["from"] == "2026-10-21"
    assert [it["name"] for it in each_day(conn, uid, WEEK, "pu")] == ["Press-ups"] * 7
    assert {it.get("group") for it in each_day(conn, uid, WEEK, "pu")} == {"Push"}
    assert stored_days(conn, uid, WEEK) == TWELVE_MON_TUE


def test_pin_add_and_remove_stay_weekly_and_keep_the_day_values(
    conn: sqlite3.Connection, config: Config, uid: int, clock: Clock
) -> None:
    """Pin: add_item and remove_item change the whole week and send no day values, so the week
    keeps its own; a removed item loses its own. Their results name no from-day."""
    clock.now = WEDNESDAY
    days: PlanDays = {"0": {"pu": {"reps": 12}, "sq": {"weight": 55}}, "1": {"pu": {"reps": 12}}}
    plan_with_days(conn, uid, WEEK, [PU, SQ], days)
    added = add(conn, config, uid, name="Dips")
    assert "from" not in added and "week_goal" not in added
    assert stored_days(conn, uid, WEEK) == days
    removed = edits.remove_item(conn, config, uid, "exercise", WEEK, "sq")
    assert "from" not in removed
    assert removed["item"] == edits.in_words(SQ)
    assert stored_days(conn, uid, WEEK) == TWELVE_MON_TUE


def test_pin_update_item_keeps_its_published_keys(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    """Pin: the output schema is a public API, so the keys before W6 stay, with two added."""
    plan(conn, uid, WEEK, [PU_12])
    out = update(conn, config, uid, {"reps": 15})
    assert set(out) == {
        "tracker",
        "week",
        "item",
        "before",
        "after",
        "rev",
        "copied_from",
        "from",
        "week_goal",
    }


def test_a_note_alone_with_a_from_day_writes_no_plan(
    conn: sqlite3.Connection, config: Config, uid: int
) -> None:
    plan_with_days(conn, uid, WEEK, [PU], TWELVE_MON_TUE)
    row = stored_week(conn, uid, WEEK)
    out = update(conn, config, uid, {"note": "Slow down."}, "2026-10-20")
    assert stored_week(conn, uid, WEEK) == row
    assert (out["from"], out["week_goal"]) == ("2026-10-20", 4)
    assert out["before"] == [{**PU_12_WORDS}]
    assert out["after"] == [{**PU_12_WORDS, "note": "Slow down."}]


def test_a_conflict_replays_a_from_day_change_on_the_newer_day_values(
    conn: sqlite3.Connection, config: Config, uid: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The phone raises the weight from Wednesday between the tool's read and its write: the
    tool re-reads the week, day values included, and adds its change from Thursday to it."""
    plan(conn, uid, WEEK, [{**PU, "weight": 25}])
    real = week_store.put_plan_locked
    calls: list[int] = []

    def phone_between(*args: Any, **kw: Any) -> PlanSaved | PlanConflict:
        calls.append(args[5])
        if len(calls) == 1:
            phone = real(
                conn,
                uid,
                "exercise",
                WEEK,
                [{**PU, "weight": 25}],
                1,
                quota=10**9,
                raw_days={"0": {"pu": {"weight": 20}}, "1": {"pu": {"weight": 20}}},
            )
            assert phone == PlanSaved(2)
        return real(*args, **kw)

    monkeypatch.setattr(week_store, "put_plan_locked", phone_between)
    out = update(conn, config, uid, {"sets": 4}, "2026-10-22")
    assert calls == [1, 2]
    assert out["rev"] == 3
    assert [(it.get("sets"), it.get("weight")) for it in each_day(conn, uid, WEEK, "pu")] == [
        (3, 20),
        (3, 20),
        (3, 25),
        (4, 25),
        (4, 25),
        (4, 25),
        (4, 25),
    ]
